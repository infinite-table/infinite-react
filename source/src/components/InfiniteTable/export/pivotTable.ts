// A client-side pivot as a native Excel PivotTable: a Data sheet with the
// leaf rows, and a table over it whose row fields are the grid's groupBy,
// whose column fields are its pivotBy and whose data fields are the
// aggregations Excel reproduces exactly.
//
// The table holds no values of ours, so a wrong field or function would show
// numbers the grid doesn't. Every aggregation is therefore recomputed from
// the cells of the Data sheet with each candidate function and compared with
// the grid's value for every group at every level and every pivot key. The
// cells an aggregation reads can come from more than one column (an exported
// column of the grid, or a column of its own values): the first that one of
// the functions reproduces is used. An aggregation that none reproduces is
// left out; when none is left, or the keys can't be told apart in Excel, the
// pivot is written as fixed cells.
//
// Collapsed groups: a PivotTable can hold an item collapsed, when the file
// lists the field's items. So the row fields that can be collapsed (every
// group field but the last, which has nothing under it) get their real
// items, in the grid's order. A PivotTable collapses an item wherever it
// appears, while the grid collapses a group under one parent: an item is
// written collapsed when the grid has it collapsed under every parent.

import { cutCellText } from '../../../utils/xlsx/escape';
import type {
  XlsxCell,
  XlsxColumn,
  XlsxPivotDataField,
  XlsxPivotFunction,
  XlsxPivotItem,
  XlsxRow,
  XlsxSheet,
} from '../../../utils/xlsx/types';
import type { InfiniteTableComputedColumn } from '../types/InfiniteTableColumn';
import {
  addToStats,
  chooseAggregation,
  createStats,
  matchesAsPivot,
  type AggregationCheckCase,
  type AggregationStats,
} from './aggregations';
import { pivotColumnText } from './buildExportHeader';
import {
  buildExportModel,
  EXCEL_MAX_COLUMNS,
  EXCEL_MAX_ROWS,
} from './buildExportModel';
import type { NumberFormatResolver } from './numberFormats';
import type { ExportSnapshot } from './snapshot';
import type { ExcelAggregation, ExcelExportOptions } from './types';
import type { WarningCollector } from './warnings';

export type NativePivot = {
  /**
   * The sheet with the PivotTable, then the Data sheet it reads.
   */
  sheets: [XlsxSheet, XlsxSheet];
  /**
   * The leaf rows on the Data sheet.
   */
  rowCount: number;
};

const CONTROL_CHARACTERS = /[\x00-\x1F￾￿]/g;
const SURROGATES = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g;
const MAX_SAFE_DIGITS = 999999999999999;

const PIVOT_FUNCTIONS: Record<ExcelAggregation, XlsxPivotFunction> = {
  sum: 'sum',
  average: 'average',
  // a PivotTable's Count counts the non-blank cells, Count Numbers the numbers
  count: 'countNums',
  countA: 'count',
  min: 'min',
  max: 'max',
};

const FUNCTION_CAPTIONS: Record<XlsxPivotFunction, string> = {
  sum: 'Sum',
  count: 'Count',
  countNums: 'Count',
  average: 'Average',
  max: 'Max',
  min: 'Min',
};

function keepPairs(match: string): string {
  return match.length === 2 ? match : '';
}

/**
 * A field name as both the header cell and the cache definition can hold
 * it: no control characters, trimmed, at most 32,767 characters.
 */
function cleanName(text: string): string {
  return cutCellText(
    text.replace(CONTROL_CHARACTERS, ' ').replace(SURROGATES, keepPairs).trim(),
  ).trim();
}

/**
 * Names Excel can't tell apart: it compares field names without case. Both
 * folds are kept, since which one Excel uses isn't documented.
 */
class NameSet {
  private lower = new Set<string>();
  private upper = new Set<string>();

  has(name: string) {
    return (
      this.lower.has(name.toLowerCase()) || this.upper.has(name.toUpperCase())
    );
  }

  add(name: string) {
    this.lower.add(name.toLowerCase());
    this.upper.add(name.toUpperCase());
  }
}

/**
 * The value a cell of a key or value column is written with: a primitive or
 * a Date; null for a blank cell.
 */
function writtenValue(
  value: unknown,
  textForObjects: boolean,
): XlsxCell['value'] {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return value;
    case 'number':
      return Number.isFinite(value) ? value : null;
    case 'bigint': {
      const n = Number(value);
      return Math.abs(n) <= MAX_SAFE_DIGITS ? n : String(value);
    }
  }
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }
  if (!textForObjects) {
    return null;
  }
  try {
    return String(value) || null;
  } catch {
    return null;
  }
}

/**
 * What Excel sees of a key cell. Two grid keys with the same signature would
 * be one item in the PivotTable.
 */
function keySignature(cell: XlsxCell['value']): string {
  if (cell === null || cell === undefined) {
    return '';
  }
  if (typeof cell === 'string') {
    return 's' + cell.toLowerCase();
  }
  if (cell instanceof Date) {
    return 'd' + cell.getTime();
  }
  return typeof cell + String(cell);
}

type KeyColumn<T> = {
  /**
   * The name before it is made unique.
   */
  baseName: string;
  getKey: (data: T) => unknown;
  /**
   * signature → the grid key first written with it.
   */
  seen: Map<string, unknown>;
};

type ValueSource<T> =
  | { kind: 'user'; modelIndex: number }
  | { kind: 'getter'; baseName: string; get: (data: T) => unknown }
  | { kind: 'field'; baseName: string; field: keyof T }
  | { kind: 'rowCount'; baseName: string };

/**
 * One way to give a reducer's value field: a reducer can have several, tried
 * in order, and the first one that gives the grid's values is written.
 */
type ReducerPlan<T> = {
  key: string;
  name: string;
  /**
   * The position of the reducer among the reducers.
   */
  reducerIndex: number;
  source: ValueSource<T>;
  explicit: ExcelAggregation | undefined;
  cases: AggregationCheckCase[];
  /**
   * The grid has a group the Data sheet's rows don't make.
   */
  mismatch: boolean;
};

type PivotNode = {
  stats: AggregationStats[];
  children: Map<unknown, PivotNode> | undefined;
};

type GroupNode = {
  pivot: PivotNode;
  children: Map<unknown, GroupNode> | undefined;
};

type KeyEntry<T> = {
  field?: keyof T;
  groupField?: string;
  valueGetter?: (params: { data: T; field?: keyof T }) => unknown;
  toKey?: (value: unknown, data: T) => unknown;
};

/**
 * The text of a column's header, when the column has one as text.
 */
function columnHeaderText<T>(
  column: InfiniteTableComputedColumn<T> | undefined,
): string {
  if (!column) {
    return '';
  }
  for (const text of [column.header, column.name] as unknown[]) {
    if (typeof text === 'string' || typeof text === 'number') {
      const name = cleanName(String(text));
      if (name) {
        return name;
      }
    }
  }
  return '';
}

/**
 * The name of a key column: the header of the grid's column for the entry's
 * field (or groupField, as a field or a column id), else the field itself.
 */
function keyColumnName<T>(
  entry: KeyEntry<T>,
  position: number,
  userColumns: {
    map: Map<string, InfiniteTableComputedColumn<T>>;
    order: string[];
  },
): string {
  const { field, groupField } = entry;
  const hasField = field !== undefined && field !== null;
  const findByField = (name: unknown) => {
    for (const id of userColumns.order) {
      const column = userColumns.map.get(id);
      if (column && column.field === name && !column.groupByForColumn) {
        return column;
      }
    }
    return undefined;
  };
  let column = hasField ? findByField(field) : undefined;
  if (!column && groupField) {
    column = findByField(groupField) ?? userColumns.map.get(groupField);
  }
  return (
    columnHeaderText(column) ||
    (hasField ? cleanName(String(field)) : '') ||
    cleanName(groupField || '') ||
    'key ' + position
  );
}

function createKeyColumn<T>(
  entry: KeyEntry<T>,
  baseName: string,
): KeyColumn<T> {
  const { field, valueGetter, toKey } = entry;
  const params: { data: T; field?: keyof T } = {
    data: undefined as unknown as T,
    field,
  };
  return {
    baseName,
    // the same steps as the grid's own grouping
    getKey: (data: T) => {
      let value: unknown = field ? data[field] : null;
      if (valueGetter) {
        params.data = data;
        value = valueGetter(params);
      }
      return toKey ? toKey(value, data) : value;
    },
    seen: new Map(),
  };
}

/**
 * Reports the pivot headers a native table can't carry over: a changed
 * header, a hidden pivot group, and a group the generator didn't make.
 */
function reportDroppedHeaders<T>(
  snapshot: ExportSnapshot<T>,
  warnings: WarningCollector,
) {
  const singleReducerPivot =
    Object.keys(snapshot.reducers ?? {}).length === 1 &&
    !snapshot.showSeparatePivotColumnForSingleAggregation;
  const groups = snapshot.computedColumnGroups as Record<string, any>;
  const visited = new Set<string>();

  snapshot.computedColumnsMap.forEach((column) => {
    if (!column.pivotColumn) {
      return;
    }
    const expected = pivotColumnText(column, singleReducerPivot);
    const header = column.header as unknown;
    if (
      typeof header !== 'string' ||
      (expected !== undefined && header.trim() !== expected.trim())
    ) {
      warnings.add('pivot-header-dropped', { columnId: column.id });
    }
    let groupId = column.columnGroup as string | undefined;
    while (groupId && !visited.has(groupId)) {
      visited.add(groupId);
      const group = groups[groupId];
      if (!group) {
        break;
      }
      const generated = Array.isArray(group.pivotGroupKeys);
      const text = generated
        ? String(group.pivotGroupKey) +
          (group.pivotTotalColumnGroup ? ' total' : '')
        : undefined;
      if (
        !generated ||
        typeof group.header !== 'string' ||
        group.header.trim() !== text!.trim() ||
        snapshot.columnGroupVisibility[groupId] === false
      ) {
        warnings.add('pivot-header-dropped', { columnGroupId: groupId });
      }
      groupId = group.columnGroup;
    }
  });
}

/**
 * The Data sheet and the PivotTable of a pivoted grid, or undefined when the
 * fixed layout is to be written instead (reported as `pivot-fallback` when
 * the native table was possible to ask for and couldn't be written).
 */
export function buildNativePivot<T>(
  snapshot: ExportSnapshot<T>,
  options: ExcelExportOptions<T>,
  warnings: WarningCollector,
  resolveFormat: NumberFormatResolver,
): NativePivot | undefined {
  const rowsOption = options.rows ?? 'visible';
  if (
    !options.pivotTable ||
    !snapshot.pivotBy ||
    rowsOption === 'all' ||
    Array.isArray(rowsOption) ||
    options.cells !== undefined
  ) {
    // not a pivot layout at all: nothing to report
    return undefined;
  }
  const fallback = () => {
    warnings.add('pivot-fallback');
    return undefined;
  };

  const data = snapshot.postSortDataArray;
  const deepMap = snapshot.groupDeepMap;
  const reducers = snapshot.reducers;
  const reducerKeys = reducers ? Object.keys(reducers) : [];
  if (
    rowsOption !== 'visible' ||
    snapshot.isLazy ||
    !data ||
    !deepMap ||
    !reducerKeys.length ||
    !data.length ||
    data.length > EXCEL_MAX_ROWS - 1
  ) {
    return fallback();
  }

  // ---- the key columns: one per group field, then one per pivot field.
  // Each is named by the header of the grid's column for its field.
  const groupBy = snapshot.groupBy as KeyEntry<T>[];
  const pivotBy = snapshot.pivotBy as KeyEntry<T>[];
  const groupCount = groupBy.length;
  const pivotCount = pivotBy.length;
  const gridColumns = snapshot.getUserColumns();
  const keyColumns: KeyColumn<T>[] = [...groupBy, ...pivotBy].map(
    (entry, index) =>
      createKeyColumn<T>(entry, keyColumnName(entry, index + 1, gridColumns)),
  );
  const keyCount = keyColumns.length;

  // ---- the user's own columns, through the same path as a flat sheet, the
  // `cell` callback included, so the table reads the values the app writes.
  // Its warnings are held back until the native table is certain (the fixed
  // layout reports its own), and the check pass reports none: the write pass
  // meets the same cells again.
  let phase: 'build' | 'check' | 'write' = 'build';
  const held: [any, any][] = [];
  const userWarnings = {
    add(code: any, info?: any) {
      // the key columns are there even when no user column is exported
      if (code === 'no-columns' || phase === 'check') {
        return;
      }
      if (phase === 'build') {
        held.push([code, info]);
      } else {
        warnings.add(code, info);
      }
    },
  } as unknown as WarningCollector;
  const model = buildExportModel(
    snapshot,
    {
      rows: data,
      columns: options.columns,
      columnWidth: options.columnWidth,
      numberFormat: options.numberFormat,
      cell: options.cell,
      headers: 'leaf',
      outline: false,
      grandTotal: false,
      // Excel computes the table's values from these cells
      columnExportFunctions: false,
      // the key columns come first on the Data sheet
      firstColumn: keyCount,
    },
    'excel',
    userWarnings,
  );
  phase = 'check';
  const userColumns = model.columns;
  const userCount = userColumns.length;

  // ---- what each aggregation can read, in order: the exported column its
  // pivot columns inherit from, the exported column of its field, then its
  // own values (the getter's or the field's) in a column of their own
  const aggregations = options.aggregations ?? {};
  const dropped: string[] = [];
  const plans: ReducerPlan<T>[] = [];
  const planReducers: string[] = [];
  for (const key of reducerKeys) {
    const reducer = reducers![key];
    const explicit = aggregations[key];
    if (explicit === false || typeof reducer.reducer !== 'function') {
      dropped.push(key);
      continue;
    }
    const reducerIndex = planReducers.push(key) - 1;
    const name = cleanName(String(reducer.name || key)) || key;
    const add = (source: ValueSource<T>) =>
      plans.push({
        key,
        name,
        reducerIndex,
        source,
        explicit,
        cases: [],
        mismatch: false,
      });
    const addUser = (modelIndex: number) => {
      if (
        modelIndex !== -1 &&
        !plans.some(
          (plan) =>
            plan.reducerIndex === reducerIndex &&
            plan.source.kind === 'user' &&
            plan.source.modelIndex === modelIndex,
        )
      ) {
        add({ kind: 'user', modelIndex });
      }
    };
    const field = reducer.field;
    const hasField = field !== undefined && field !== null;
    if (reducer.getter || hasField) {
      const pivotColumn = reducer.pivotColumn as
        | { inheritFromColumn?: unknown }
        | undefined;
      const inherit =
        pivotColumn && typeof pivotColumn === 'object'
          ? pivotColumn.inheritFromColumn
          : undefined;
      if (typeof inherit === 'string') {
        addUser(userColumns.findIndex((mc) => mc.id === inherit));
      }
    }
    if (reducer.getter) {
      const getter = reducer.getter;
      add({
        kind: 'getter',
        baseName: cleanName(key) || 'value',
        get: (item: T) => getter(item) ?? null,
      });
    } else if (hasField) {
      addUser(
        userColumns.findIndex(
          (mc) => mc.column.field === field && !mc.column.valueGetter,
        ),
      );
      add({
        kind: 'field',
        baseName: cleanName(String(field)) || 'value',
        field: field as keyof T,
      });
    } else {
      add({ kind: 'rowCount', baseName: name });
    }
  }
  if (!plans.length) {
    return fallback();
  }
  const planCount = plans.length;

  // ---- the check pass: what Excel would compute from the Data sheet
  const createPivotNode = (): PivotNode => {
    const stats: AggregationStats[] = new Array(planCount);
    for (let i = 0; i < planCount; i++) {
      stats[i] = createStats();
    }
    return { stats, children: undefined };
  };
  const createGroupNode = (): GroupNode => ({
    pivot: createPivotNode(),
    children: undefined,
  });
  const root = createGroupNode();
  const keys: unknown[] = new Array(keyCount);
  const keyCells: XlsxCell['value'][] = new Array(keyCount);
  const values: XlsxCell['value'][] = new Array(planCount);

  /**
   * Reads the keys and the aggregated values of one row. False when two
   * keys of a field would be one item in Excel.
   */
  const readRow = (item: T, cells: ArrayLike<{ cell: XlsxCell }>) => {
    for (let k = 0; k < keyCount; k++) {
      const column = keyColumns[k];
      const key = column.getKey(item);
      const cell = writtenValue(key, true);
      keys[k] = key;
      keyCells[k] = cell;
      const signature = keySignature(cell);
      if (!column.seen.has(signature)) {
        column.seen.set(signature, key);
      } else {
        const first = column.seen.get(signature);
        // the grid tells keys apart as a Map does
        if (first !== key && !(first !== first && key !== key)) {
          return false;
        }
      }
    }
    for (let p = 0; p < planCount; p++) {
      const source = plans[p].source;
      switch (source.kind) {
        case 'user':
          values[p] = writtenValue(cells[source.modelIndex].cell.value, false);
          break;
        case 'getter':
          values[p] = writtenValue(source.get(item), false);
          break;
        case 'field':
          values[p] = writtenValue(item[source.field], false);
          break;
        default:
          values[p] = 1;
      }
    }
    return true;
  };

  const addTo = (group: GroupNode) => {
    let node = group.pivot;
    for (let depth = 0; ; depth++) {
      for (let p = 0; p < planCount; p++) {
        addToStats(node.stats[p], values[p]);
      }
      if (depth === pivotCount) {
        return;
      }
      const key = keys[groupCount + depth];
      if (!node.children) {
        node.children = new Map();
      }
      let next = node.children.get(key);
      if (!next) {
        next = createPivotNode();
        node.children.set(key, next);
      }
      node = next;
    }
  };

  let index = 0;
  for (const row of model.rows()) {
    if (!readRow(data[index++], row.cells as any)) {
      return fallback();
    }
    let group = root;
    addTo(group);
    for (let level = 0; level < groupCount; level++) {
      const key = keys[level];
      if (!group.children) {
        group.children = new Map();
      }
      let next = group.children.get(key);
      if (!next) {
        next = createGroupNode();
        group.children.set(key, next);
      }
      group = next;
      addTo(group);
    }
  }

  // ---- compare with the grid: every group, every pivot key
  const collect = (
    node: PivotNode | undefined,
    results: Record<string, unknown> | undefined,
  ) => {
    for (let p = 0; p < planCount; p++) {
      const plan = plans[p];
      if (!node) {
        plan.mismatch = true;
        continue;
      }
      plan.cases.push({
        stats: node.stats[p],
        gridValue: results ? results[plan.key] : undefined,
      });
    }
  };
  const findGroup = (path: unknown[]) => {
    let node: GroupNode | undefined = root;
    for (let i = 0; node && i < path.length; i++) {
      node = node.children ? node.children.get(path[i]) : undefined;
    }
    return node;
  };
  const findPivot = (group: GroupNode | undefined, path: unknown[]) => {
    let node: PivotNode | undefined = group ? group.pivot : undefined;
    for (let i = 0; node && i < path.length; i++) {
      node = node.children ? node.children.get(path[i]) : undefined;
    }
    return node;
  };
  const compareGroup = (value: any, path: unknown[]) => {
    const group = findGroup(path);
    collect(group ? group.pivot : undefined, value.reducerResults);
    if (value.pivotDeepMap) {
      value.pivotDeepMap.visitDepthFirst(
        (
          pivotValue: any,
          pivotPath: unknown[],
          _index: number,
          next?: () => void,
        ) => {
          collect(findPivot(group, pivotPath), pivotValue.reducerResults);
          next?.();
        },
      );
    }
  };
  if (groupCount) {
    // the grand totals, then each group
    collect(root.pivot, snapshot.reducerResults as any);
    deepMap.visitDepthFirst((value, path, _index, next) => {
      if (path.length) {
        compareGroup(value, path);
      }
      next?.();
    });
  } else {
    const all = deepMap.get([]);
    if (all) {
      compareGroup(all, []);
    } else {
      collect(root.pivot, snapshot.reducerResults as any);
    }
  }

  // ---- the data fields: for each reducer, the first way that passed
  type Verified = { plan: ReducerPlan<T>; fn: XlsxPivotFunction };
  const verified: Verified[] = [];
  const passed = new Array<boolean>(planReducers.length).fill(false);
  for (const plan of plans) {
    if (passed[plan.reducerIndex]) {
      continue;
    }
    let fn: XlsxPivotFunction | undefined;
    if (!plan.mismatch && plan.cases.length) {
      if (plan.source.kind === 'rowCount') {
        // a reducer that reads no value: only a row count can be told
        if (plan.cases.every((c) => c.gridValue === c.stats.leaves)) {
          fn = 'count';
        }
      } else {
        const chosen = chooseAggregation(
          plan.cases,
          plan.explicit,
          plan.key,
          matchesAsPivot,
        );
        fn = chosen ? PIVOT_FUNCTIONS[chosen] : undefined;
      }
    }
    if (fn) {
      passed[plan.reducerIndex] = true;
      verified.push({ plan, fn });
    }
  }
  planReducers.forEach((key, index) => {
    if (!passed[index]) {
      dropped.push(key);
    }
  });
  const pivotColumnCount = (() => {
    let count = 0;
    snapshot.computedColumnsMap.forEach((column) => {
      if (column.pivotColumn) {
        count++;
      }
    });
    return count;
  })();
  if (!verified.length || pivotColumnCount + groupCount > EXCEL_MAX_COLUMNS) {
    return fallback();
  }

  // ---- the value columns the data fields need, after the user's columns
  const valueColumns: Exclude<ValueSource<T>, { kind: 'user' }>[] = [];
  const fieldIndexes: number[] = [];
  for (const { plan } of verified) {
    const source = plan.source;
    if (source.kind === 'user') {
      fieldIndexes.push(keyCount + source.modelIndex);
      continue;
    }
    let position = -1;
    if (source.kind === 'field') {
      position = valueColumns.findIndex(
        (other) => other.kind === 'field' && other.field === source.field,
      );
    }
    if (position === -1) {
      position = valueColumns.push(source) - 1;
    }
    fieldIndexes.push(keyCount + userCount + position);
  }
  const valueCount = valueColumns.length;
  const columnCount = keyCount + userCount + valueCount;
  if (columnCount > EXCEL_MAX_COLUMNS) {
    return fallback();
  }

  // ---- the header names: unique ignoring case, never blank. The key and
  // value columns are named first, so the fields of the table keep theirs.
  const baseNames: string[] = new Array(columnCount);
  for (let k = 0; k < keyCount; k++) {
    baseNames[k] = keyColumns[k].baseName;
  }
  for (let u = 0; u < userCount; u++) {
    baseNames[keyCount + u] =
      cleanName(model.names[u] ?? '') ||
      cleanName(userColumns[u].id) ||
      'column ' + (u + 1);
  }
  for (let v = 0; v < valueCount; v++) {
    baseNames[keyCount + userCount + v] = valueColumns[v].baseName;
  }
  // a user column whose name repeats gets its column-group path
  const counts = new Map<string, number>();
  for (const name of baseNames) {
    const folded = name.toLowerCase();
    counts.set(folded, (counts.get(folded) || 0) + 1);
  }
  for (let u = 0; u < userCount; u++) {
    const at = keyCount + u;
    if ((counts.get(baseNames[at].toLowerCase()) || 0) > 1) {
      baseNames[at] = cleanName(model.paths[u] ?? '') || baseNames[at];
    }
  }
  const order: number[] = [];
  for (let k = 0; k < keyCount; k++) {
    order.push(k);
  }
  for (let v = 0; v < valueCount; v++) {
    order.push(keyCount + userCount + v);
  }
  for (let u = 0; u < userCount; u++) {
    order.push(keyCount + u);
  }
  const names: string[] = new Array(columnCount);
  const taken = new NameSet();
  for (let i = 0; i < order.length; i++) {
    const base = baseNames[order[i]];
    let name = base;
    if (taken.has(name)) {
      // a suffixed name must not take the name of a column still to come
      const pending = new NameSet();
      for (let j = i + 1; j < order.length; j++) {
        pending.add(baseNames[order[j]]);
      }
      for (let n = 2; ; n++) {
        const suffix = ' (' + n + ')';
        name = cutCellText(base.slice(0, 32767 - suffix.length)) + suffix;
        if (!taken.has(name) && !pending.has(name)) {
          break;
        }
      }
    }
    taken.add(name);
    names[order[i]] = name;
  }

  // ---- the data fields: a name no header and no other data field has
  const dataFields: XlsxPivotDataField[] = verified.map(({ plan, fn }, i) => {
    let name = plan.name;
    if (taken.has(name)) {
      const base = FUNCTION_CAPTIONS[fn] + ' of ' + plan.name;
      name = base;
      for (let n = 2; taken.has(name); n++) {
        name = base + n;
      }
    }
    taken.add(name);
    const field: XlsxPivotDataField = {
      name,
      field: fieldIndexes[i],
      function: fn,
    };
    if (plan.source.kind === 'user' && fn !== 'count' && fn !== 'countNums') {
      const column = userColumns[plan.source.modelIndex];
      const code =
        column.numberFormat !== undefined
          ? resolveFormat(column.numberFormat, column.id)
          : undefined;
      if (code !== undefined) {
        field.numberFormat = code;
      }
    }
    return field;
  });

  // ---- from here the native table is written
  held.forEach(([code, info]) => warnings.add(code, info));
  phase = 'write';

  // ---- what the native table can't carry over
  dropped.forEach((key) =>
    warnings.add('pivot-reducer-dropped', { reducerKey: key }),
  );
  if (options.outline === false || typeof options.outline === 'function') {
    warnings.add('outline-ignored');
  }
  reportDroppedHeaders(snapshot, warnings);

  // ---- the Data sheet
  const columns: XlsxColumn[] = new Array(columnCount);
  for (let c = 0; c < columnCount; c++) {
    const user = c >= keyCount && c < keyCount + userCount;
    columns[c] = user
      ? {
          id: userColumns[c - keyCount].id,
          width: userColumns[c - keyCount].width,
        }
      : {};
  }
  const userIds = userColumns.map((mc) => mc.id);
  const rows: Iterable<XlsxRow> = {
    [Symbol.iterator]() {
      const iterator = model.rows()[Symbol.iterator]();
      let i = 0;
      return {
        next(): IteratorResult<XlsxRow> {
          const next = iterator.next();
          if (next.done) {
            return { done: true, value: undefined as any };
          }
          const item = data[i++];
          const modelCells = next.value.cells;
          const cells: XlsxCell[] = new Array(columnCount);
          for (let k = 0; k < keyCount; k++) {
            cells[k] = {
              value: writtenValue(keyColumns[k].getKey(item), true),
            };
          }
          for (let u = 0; u < userCount; u++) {
            const cell = modelCells[u].cell;
            const out: XlsxCell = { value: cell.value };
            if (cell.numberFormat !== undefined) {
              const code = resolveFormat(cell.numberFormat, userIds[u]);
              if (code !== undefined) {
                out.numberFormat = code;
              }
            }
            cells[keyCount + u] = out;
          }
          for (let v = 0; v < valueCount; v++) {
            const source = valueColumns[v];
            cells[keyCount + userCount + v] = {
              value:
                source.kind === 'getter'
                  ? writtenValue(source.get(item), false)
                  : source.kind === 'field'
                  ? writtenValue(item[source.field], false)
                  : 1,
            };
          }
          return { done: false, value: { cells } };
        },
      };
    },
  };

  // ---- the items of the row fields that can be collapsed, in the order
  // the grid meets them, with the grid's collapsed state
  const groupRowsState = snapshot.groupRowsState;
  const fieldItems: { field: number; items: XlsxPivotItem[] }[] = [];
  for (let level = 0; level < groupCount - 1; level++) {
    // key -> collapsed under every parent it appears under
    const collapsedEverywhere = new Map<unknown, boolean>();
    const path: unknown[] = [];
    const visit = (node: GroupNode, depth: number) => {
      if (!node.children) {
        return;
      }
      node.children.forEach((child, key) => {
        path[depth] = key;
        if (depth < level) {
          visit(child, depth + 1);
          return;
        }
        const collapsed = groupRowsState
          ? groupRowsState.isGroupRowCollapsed(
              path.slice(0, depth + 1) as any[],
            )
          : false;
        collapsedEverywhere.set(
          key,
          collapsed && collapsedEverywhere.get(key) !== false,
        );
      });
    };
    visit(root, 0);

    const items: XlsxPivotItem[] = [];
    let listable = true;
    keyColumns[level].seen.forEach((key) => {
      const value = writtenValue(key, true);
      if (typeof value === 'string' || typeof value === 'number') {
        items.push(
          collapsedEverywhere.get(key) ? { value, collapsed: true } : { value },
        );
      } else {
        // a blank, boolean or date key: the app builds this field's items
        listable = false;
      }
    });
    if (listable && items.length) {
      fieldItems.push({ field: level, items });
    }
  }

  const labels = options.labels ?? {};
  const rowFields: number[] = [];
  const columnFields: number[] = [];
  for (let k = 0; k < keyCount; k++) {
    (k < groupCount ? rowFields : columnFields).push(k);
  }
  const captions: NonNullable<XlsxSheet['pivotTable']>['captions'] = {};
  if (typeof labels.grandTotal === 'string') {
    captions.grandTotal = cleanName(labels.grandTotal);
  }
  if (typeof labels.rowLabels === 'string') {
    captions.rowLabels = cleanName(labels.rowLabels);
  }
  if (typeof labels.columnLabels === 'string') {
    captions.columnLabels = cleanName(labels.columnLabels);
  }

  const mainSheet: XlsxSheet = {
    name: options.sheetName ?? 'Sheet1',
    columns: [],
    headerRows: [],
    rows: [],
    freeze: { rows: 0, columns: 0 },
    autoFilter: false,
    pivotTable: {
      sourceSheet: 1,
      rowFields,
      columnFields,
      dataFields,
      layout:
        snapshot.groupRenderStrategy === 'multi-column' ? 'outline' : 'compact',
      grandTotalRow: options.grandTotal !== false,
      grandTotalColumn: snapshot.pivotGrandTotalColumnPosition !== false,
      columnSubtotals: snapshot.pivotTotalColumnPosition !== false,
      captions,
      fieldItems,
    },
  };
  const dataSheet: XlsxSheet = {
    name: labels.dataSheet ?? 'Data',
    columns,
    headerRows: [names.map((value) => ({ value }))],
    rows,
    freeze: { rows: 1, columns: 0 },
    autoFilter: false,
  };

  return { sheets: [mainSheet, dataSheet], rowCount: data.length };
}
