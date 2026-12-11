import type {
  InfiniteTableRowInfo,
  InfiniteTable_HasGrouping_RowInfoGroup,
  InfiniteTable_Tree_RowInfoParentNode,
} from '../../../utils/groupAndPivot';
import { group } from '../../../utils/groupAndPivot';
import { createExportError } from '../../../utils/xlsx/errors';
import { multisort, sortTreeLevels } from '../../../utils/multisort';
import { getValueFormatFn } from '../../../utils/valueFormat';
import { getGroupByColumnReference } from '../components/InfiniteTableRow/columnRendering';
import type { InfiniteTableComputedColumn } from '../types/InfiniteTableColumn';
import {
  addToStats,
  chooseAggregation,
  createStats,
  evaluateAggregation,
  foldStats,
  SUBTOTAL_CODES,
  type AggregationCheckCase,
  type AggregationStats,
} from './aggregations';
import { buildExportHeader } from './buildExportHeader';
import {
  createCellStylingParams,
  createRowStyleParams,
  getGridCellStyle,
  getGridGroupStyle,
  getGridHeaderStyle,
  getThemeElement,
  readThemeLook,
  type ThemeLook,
} from './gridStyles';
import {
  getColumnReducerKey,
  getStartingValue,
  joinPrimitiveArray,
  toDateValue,
} from './cellValues';
import {
  getColumnDataFormat,
  getColumnFormat,
  selectColumns,
  type ExportColumnEntry,
} from './exportColumns';
import { columnLetter } from './refs';
import type { ExportSnapshot } from './snapshot';
import type {
  ExcelAggregation,
  ExcelIntlFormat,
  ExcelLabels,
  ExcelOutlineOption,
  ExportCell,
  ExportCellParams,
  ExportCellStyle,
  ExportCellValue,
  ExportHeaderCell,
  ExportOptions,
  InfiniteTableColumnExportStyleFn,
  InfiniteTableColumnExportValueFormatFn,
} from './types';
import type { WarningCollector } from './warnings';

export type ExportFormat = 'excel' | 'csv' | 'data';

export const EXCEL_MAX_ROWS = 1048576;
export const EXCEL_MAX_COLUMNS = 16384;

export type ExportModelOptions<T> = ExportOptions<T> & {
  columnWidth?:
    | number
    | ((column: InfiniteTableComputedColumn<T>) => number | undefined);
  numberFormat?: (
    column: InfiniteTableComputedColumn<T>,
  ) => string | ExcelIntlFormat | undefined;
  labels?: ExcelLabels;
  outline?: ExcelOutlineOption<T>;
  aggregations?: Record<string, ExcelAggregation | false>;
  grandTotal?: boolean;
  styles?: boolean;
  theme?: boolean | { element?: HTMLElement };
  /**
   * Internal. false: the columns' `exportValueFormat` functions and their
   * `exportStyle` aren't used (the Data sheet of a native PivotTable).
   */
  columnExportFunctions?: boolean;
  /**
   * Internal. The sheet column of the first exported column (0 = A), for the
   * `ref` and `getRef` of the `cell` callback: the Data sheet of a native
   * PivotTable has its key columns first.
   */
  firstColumn?: number;
};

export type ModelColumn<T> = {
  id: string;
  column: InfiniteTableComputedColumn<T>;
  pinned: 'start' | 'end' | false;
  /**
   * In pixels.
   */
  width: number;
  reducerKey: string | undefined;
  isDate: boolean;
  numberFormat: string | ExcelIntlFormat | undefined;
  isTreeColumn: boolean;
  isGroupColumn: boolean;
  /**
   * The column's `exportValueFormat`, when it is a function.
   */
  valueFormatFn: InfiniteTableColumnExportValueFormatFn<T> | undefined;
  /**
   * The default value of a cell may be the text of the column's
   * `valueFormat` function.
   */
  formatterInDefault: boolean;
  exportStyle:
    | ExportCellStyle
    | InfiniteTableColumnExportStyleFn<T>
    | undefined;
};

export type ModelRowKind = 'row' | 'group' | 'grandTotal';

export type ModelRow<T> = {
  /**
   * null for the Grand Total row.
   */
  rowInfo: InfiniteTableRowInfo<T>;
  kind: ModelRowKind;
  level: number;
  /**
   * The group's or tree node's own collapsed state (in an outline, the state
   * the `outline` option gives).
   */
  collapsed: boolean;
  /**
   * In an outline: an exported ancestor is collapsed.
   */
  hidden: boolean;
  /**
   * Zero-based position among the exported body rows.
   */
  index: number;
  /**
   * One entry per exported column. `cell` is the final cell (after the `cell`
   * callback); `kept` is false for a cell the `cells` option left out.
   */
  cells: ModelCell[];
};

export type ModelCell = {
  cell: ExportCell;
  rawValue: unknown;
  kept: boolean;
  /**
   * The alignment indent of the group / tree column.
   */
  indent: number;
};

export type ExportModel<T> = {
  format: ExportFormat;
  columns: ModelColumn<T>[];
  headerRows: ExportHeaderCell[][];
  /**
   * The number of header rows (H).
   */
  headerRowCount: number;
  frozenColumns: number;
  names: string[];
  paths: string[];
  csvHeader: string[];
  /**
   * No group rows and no outline levels: the sheet gets AutoFilter.
   */
  flat: boolean;
  /**
   * Body rows, without the Grand Total row.
   */
  rowCount: number;
  isPivot: boolean;
  /**
   * The rows are written as an Excel outline.
   */
  outline: boolean;
  /**
   * The deepest outline level written.
   */
  maxLevel: number;
  /**
   * A Grand Total row follows the body rows.
   */
  hasGrandTotal: boolean;
  /**
   * Iterates the exported rows. Each call starts over; the yielded object and
   * its `cells` array are reused: copy what you keep.
   */
  rows(): Iterable<ModelRow<T>>;
};

type RowEntrySource<T> =
  | { kind: 'rowInfos'; rowInfos: InfiniteTableRowInfo<T>[]; meta: number[] }
  | { kind: 'data'; data: T[]; depths: number[] | undefined };

// meta bits: 0-3 level, 4 collapsed, 5 group row, 6 tree parent node
const META_LEVEL = 15;
const META_COLLAPSED = 16;
const META_GROUP = 32;
const META_PARENT_NODE = 64;
const MAX_OUTLINE_LEVEL = 7;

const EXPORT_CELL_KEYS = ['value', 'numberFormat', 'style', 'formula', 'link'];

/**
 * What a column's `exportValueFormat` returned is an `ExportCell`: a plain
 * object that is empty or has one of its keys (so not JSX and not an array).
 */
function isExportCell(value: object): value is ExportCell {
  if (Array.isArray(value)) {
    return false;
  }
  let empty = true;
  for (const key in value) {
    if (EXPORT_CELL_KEYS.indexOf(key) !== -1) {
      return !('$$typeof' in value) && !('__v_isVNode' in value);
    }
    empty = false;
  }
  return empty;
}

function isGroupRowInfo<T>(
  rowInfo: InfiniteTableRowInfo<T>,
): rowInfo is InfiniteTable_HasGrouping_RowInfoGroup<T> {
  return rowInfo.isGroupRow;
}

function isParentNode<T>(
  rowInfo: InfiniteTableRowInfo<T>,
): rowInfo is InfiniteTable_Tree_RowInfoParentNode<T> {
  return rowInfo.isTreeNode && rowInfo.isParentNode;
}

function isNotLoaded<T>(rowInfo: InfiniteTableRowInfo<T>) {
  if ((rowInfo as any).selfLoaded === false) {
    return true;
  }
  return !rowInfo.isGroupRow && rowInfo.data === undefined;
}

type WalkResult<T> = {
  rowInfos: InfiniteTableRowInfo<T>[];
  meta: number[];
};

/**
 * The rows as shown, rows inside collapsed groups included: the grid's row
 * array, without the horizontal layout's repeated group rows, with the
 * descendants of each collapsed group row emitted after it.
 */
function walkRows<T>(
  snapshot: ExportSnapshot<T>,
  accept: ((rowInfo: InfiniteTableRowInfo<T>) => boolean) | undefined,
  warnings: WarningCollector,
  onlyLeaves: boolean,
): WalkResult<T> {
  const rowInfos: InfiniteTableRowInfo<T>[] = [];
  const meta: number[] = [];
  const exported = new Set<InfiniteTableRowInfo<T>>();
  const inline = snapshot.groupRenderStrategy === 'inline';
  let notLoaded = 0;
  let groupsWithoutChildren = 0;
  const groupRowsState = snapshot.groupRowsState;

  const visit = (rowInfo: InfiniteTableRowInfo<T>) => {
    if ((rowInfo as any).duplicateOf !== undefined) {
      return;
    }
    if (isNotLoaded(rowInfo)) {
      notLoaded++;
      return;
    }
    if (isGroupRowInfo(rowInfo)) {
      if (
        snapshot.isLazy &&
        (rowInfo.directChildrenLoadedCount ?? 0) <
          (rowInfo.directChildrenCount ?? 0) &&
        !rowInfo.childrenAvailable
      ) {
        groupsWithoutChildren++;
      }
      if (inline || onlyLeaves) {
        return;
      }
    }
    if (accept && !accept(rowInfo)) {
      return;
    }

    let level = 0;
    let collapsed = false;
    if (
      isGroupRowInfo(rowInfo) ||
      (!rowInfo.isTreeNode && rowInfo.dataSourceHasGrouping)
    ) {
      const parents = (rowInfo as InfiniteTable_HasGrouping_RowInfoGroup<T>)
        .parents;
      for (let i = 0; i < parents.length; i++) {
        if (exported.has(parents[i])) {
          level++;
        }
      }
      if (isGroupRowInfo(rowInfo)) {
        collapsed = groupRowsState
          ? groupRowsState.isGroupRowCollapsed(rowInfo.groupKeys)
          : rowInfo.collapsed;
        exported.add(rowInfo);
      }
    } else if (rowInfo.isTreeNode) {
      const parents = rowInfo.parentNodes;
      for (let i = 0; i < parents.length; i++) {
        if (exported.has(parents[i])) {
          level++;
        }
      }
      if (isParentNode(rowInfo)) {
        collapsed = !rowInfo.selfExpanded;
        exported.add(rowInfo);
      }
    }
    rowInfos.push(rowInfo);
    meta.push(
      Math.min(level, META_LEVEL) |
        (collapsed ? META_COLLAPSED : 0) |
        (rowInfo.isGroupRow ? META_GROUP : 0) |
        (isParentNode(rowInfo) ? META_PARENT_NODE : 0),
    );
  };

  const array = snapshot.rowInfoArray;
  for (let i = 0; i < array.length; i++) {
    const rowInfo = array[i];
    visit(rowInfo);
    if (isGroupRowInfo(rowInfo) && rowInfo.collapsed && !rowInfo.duplicateOf) {
      // the topmost collapsed group of a branch: its descendants aren't in the
      // row array, but they are on its deepRowInfoArray
      const deep = rowInfo.deepRowInfoArray;
      for (let j = 0; j < deep.length; j++) {
        visit(deep[j]);
      }
    } else if (
      isParentNode(rowInfo) &&
      !rowInfo.nodeExpanded &&
      !rowInfo.duplicateOf
    ) {
      // the same for the topmost collapsed node of a tree branch
      const deep = rowInfo.deepRowInfoArray;
      for (let j = 0; j < deep.length; j++) {
        visit(deep[j]);
      }
    }
  }

  if (notLoaded || groupsWithoutChildren) {
    warnings.add('rows-not-loaded', {
      count: notLoaded + groupsWithoutChildren,
      groups: groupsWithoutChildren,
    } as any);
  }

  return { rowInfos, meta };
}

function sortedCopy<T>(snapshot: ExportSnapshot<T>, data: T[]): T[] {
  const sortInfo = snapshot.sortInfo;
  if (snapshot.sortMode !== 'local' || !sortInfo || !sortInfo.length) {
    return data;
  }
  if (snapshot.sortFunction) {
    return snapshot.sortFunction(sortInfo as any, [...data]);
  }
  const prevKnownTypes = multisort.knownTypes;
  multisort.knownTypes = { ...prevKnownTypes, ...snapshot.sortTypes };
  try {
    return multisort(sortInfo as any, [...data]);
  } finally {
    multisort.knownTypes = prevKnownTypes;
  }
}

/**
 * For `rows: 'all'` of tree data with the built-in local sort: the children
 * of every parent node in the order of the sort (the sort doesn't change the
 * data, so its order is not in the data). The top level stays in the order
 * of the data.
 */
function sortedTreeChildren<T>(
  snapshot: ExportSnapshot<T>,
  data: T[],
): Map<T, T[]> | undefined {
  const { sortInfo, nodesKey } = snapshot;
  if (
    snapshot.sortMode !== 'local' ||
    !sortInfo ||
    !sortInfo.length ||
    // a sortFunction sorts the top-level array it is given
    snapshot.sortFunction ||
    !nodesKey
  ) {
    return undefined;
  }
  const prevKnownTypes = multisort.knownTypes;
  multisort.knownTypes = { ...prevKnownTypes, ...snapshot.sortTypes };
  try {
    return sortTreeLevels(sortInfo as any, data, {
      isLeafNode: (item) => (item as any)[nodesKey] === undefined,
      getNodeChildren: (item) => (item as any)[nodesKey],
    }).children;
  } finally {
    multisort.knownTypes = prevKnownTypes;
  }
}

function flattenTreeData<T>(
  data: T[],
  nodesKey: string | undefined,
  sortedChildren?: Map<T, T[]>,
): { data: T[]; depths: number[] } {
  const result: T[] = [];
  const depths: number[] = [];
  const walk = (items: T[], depth: number) => {
    for (const item of items) {
      result.push(item);
      depths.push(depth);
      const children =
        sortedChildren?.get(item) ??
        (nodesKey ? (item as any)[nodesKey] : undefined);
      if (Array.isArray(children)) {
        walk(children, depth + 1);
      }
    }
  };
  walk(data, 0);
  return { data: result, depths };
}

/**
 * The reused rowInfo of a row the grid has no rowInfo for (rows: 'all' and
 * rows: T[]). Valid only during the callback that receives it.
 */
function createSyntheticRowInfo<T>(
  snapshot: ExportSnapshot<T>,
  readSelection: boolean,
) {
  const rowInfo: any = {
    id: undefined,
    data: undefined,
    value: undefined,
    indexInAll: 0,
    isGroupRow: false,
    isTreeNode: false,
    isParentNode: false,
    dataSourceHasGrouping: false,
    rowSelected: false,
    rowDisabled: false,
    selfLoaded: true,
    isCellSelected: (columnId: string) =>
      readSelection && snapshot.cellSelection
        ? snapshot.cellSelection.isCellSelectedUncached(rowInfo.id, columnId)
        : false,
    hasSelectedCells: (columnIds: string[]) =>
      columnIds.some((id: string) => rowInfo.isCellSelected(id)),
  };
  return {
    rowInfo: rowInfo as InfiniteTableRowInfo<T>,
    set(data: T, index: number) {
      let id: any;
      try {
        id = snapshot.toPrimaryKey(data);
      } catch {
        id = undefined;
      }
      rowInfo.id = id === undefined ? index : id;
      rowInfo.data = data;
      rowInfo.indexInAll = index;
      rowInfo.rowSelected = readSelection
        ? isRowSelected(snapshot, rowInfo.id)
        : false;
    },
  };
}

function isRowSelected<T>(snapshot: ExportSnapshot<T>, id: any): boolean {
  const selection = snapshot.rowSelection as any;
  if (selection == null) {
    return false;
  }
  if (
    typeof selection === 'object' &&
    typeof selection.isRowSelected === 'function'
  ) {
    try {
      return selection.isRowSelected(id) === true;
    } catch {
      return false;
    }
  }
  return selection === id;
}

/**
 * Builds the export model from a grid snapshot: the exported columns, the
 * header rows and a lazy iterator over the exported rows and their cells.
 * The same model feeds the xlsx writer, the CSV writer and getExportData.
 */
export function buildExportModel<T>(
  snapshot: ExportSnapshot<T>,
  options: ExportModelOptions<T>,
  format: ExportFormat,
  warnings: WarningCollector,
): ExportModel<T> {
  const rowsOption = options.rows ?? 'visible';
  const ownRows = rowsOption === 'all' || Array.isArray(rowsOption);
  const isPivot = !!snapshot.pivotBy && !ownRows;
  const isGrouped = snapshot.groupBy.length > 0 || !!snapshot.pivotBy;

  // ---- rows
  let source: RowEntrySource<T>;
  if (rowsOption === 'all') {
    if (snapshot.isLazy) {
      const walk = walkRows(snapshot, undefined, warnings, true);
      source = {
        kind: 'data',
        data: walk.rowInfos.map((r) => r.data as T),
        depths: undefined,
      };
    } else {
      if (snapshot.filterMode === 'remote') {
        warnings.add('all-equals-visible');
      }
      let data = snapshot.originalDataArray;
      let depths: number[] | undefined;
      if (snapshot.isTree) {
        const flat = flattenTreeData(
          data,
          snapshot.nodesKey,
          sortedTreeChildren(snapshot, data),
        );
        data = flat.data;
        depths = flat.depths;
      } else {
        data = sortedCopy(snapshot, data);
      }
      source = { kind: 'data', data, depths };
    }
  } else if (Array.isArray(rowsOption)) {
    source = {
      kind: 'data',
      data: snapshot.toRaw(rowsOption),
      depths: undefined,
    };
  } else {
    const accept =
      rowsOption === 'selected'
        ? (r: InfiniteTableRowInfo<T>) => r.rowSelected === true
        : typeof rowsOption === 'function'
        ? rowsOption
        : undefined;
    const walk = walkRows(snapshot, accept, warnings, false);
    source = { kind: 'rowInfos', rowInfos: walk.rowInfos, meta: walk.meta };
  }

  // ---- columns
  const useUserColumns = ownRows && isGrouped;
  let columnMap = snapshot.computedColumnsMap;
  let columnOrder = snapshot.computedColumnOrder;
  let isVisible = (c: InfiniteTableComputedColumn<T>) => c.computedVisible;
  if (useUserColumns) {
    const user = snapshot.getUserColumns();
    columnMap = user.map;
    columnOrder = user.order;
    const gridMap = snapshot.computedColumnsMap;
    const hiddenByGrouping: string[] = [];
    isVisible = (c) => {
      if (!c.computedVisible) {
        return false;
      }
      const inGrid = gridMap.get(c.id);
      if (inGrid && !inGrid.computedVisible) {
        if (hiddenByGrouping.indexOf(c.id) === -1) {
          hiddenByGrouping.push(c.id);
        }
        return false;
      }
      return true;
    };
    const entries = selectColumns({
      option: options.columns,
      map: columnMap,
      order: columnOrder,
      snapshot,
      isVisible,
      warnings,
      allowDefinitions: true,
    });
    hiddenByGrouping.forEach((id) =>
      warnings.add('columns-hidden', { columnId: id }),
    );
    return finishModel(entries);
  }

  const entries = selectColumns({
    option: options.columns,
    map: columnMap,
    order: columnOrder,
    snapshot,
    isVisible,
    warnings,
    // the fixed layout of a pivot has only the grid's own columns
    allowDefinitions: !isPivot,
  });
  return finishModel(entries);

  function finishModel(columnEntries: ExportColumnEntry<T>[]): ExportModel<T> {
    let entriesList = columnEntries;
    const reducers = snapshot.reducers;

    // ---- the cells option: pre-pass
    const cellsOption = options.cells;
    let keptRowIndexes: number[] | undefined;
    const readSelection = rowsOption === 'all';
    const synthetic = createSyntheticRowInfo(snapshot, readSelection);
    const rowCountBefore =
      source.kind === 'rowInfos' ? source.rowInfos.length : source.data.length;
    const rowInfoAt = (i: number): InfiniteTableRowInfo<T> => {
      if (source.kind === 'rowInfos') {
        return source.rowInfos[i];
      }
      synthetic.set(source.data[i], i);
      return synthetic.rowInfo;
    };
    // a column defined for the export has no cell the user could select
    const definitionIds = new Set<string>();
    for (const entry of entriesList) {
      if (entry.definition) {
        definitionIds.add(entry.id);
      }
    }
    const isSelectedCell = (
      rowInfo: InfiniteTableRowInfo<T>,
      columnId: string,
    ) => {
      if (Array.isArray(rowsOption) || definitionIds.has(columnId)) {
        return false;
      }
      const selection = snapshot.cellSelection;
      if (!selection) {
        return false;
      }
      return selection.isCellSelectedUncached(rowInfo.id, columnId);
    };

    let hasKeptGroupRow = false;
    if (cellsOption !== undefined) {
      keptRowIndexes = [];
      if (cellsOption === 'selected') {
        const selectedColumns = new Set<string>();
        for (let i = 0; i < rowCountBefore; i++) {
          const rowInfo = rowInfoAt(i);
          let any = false;
          for (const entry of entriesList) {
            if (isSelectedCell(rowInfo, entry.id)) {
              selectedColumns.add(entry.id);
              any = true;
            }
          }
          if (any) {
            keptRowIndexes.push(i);
            if (rowInfo.isGroupRow) {
              hasKeptGroupRow = true;
            }
          }
        }
        if (!keptRowIndexes.length) {
          warnings.add('no-selected-cells');
        } else {
          entriesList = entriesList.filter((e) => selectedColumns.has(e.id));
        }
      } else {
        const info = {
          get selected() {
            return isSelectedCell(currentRowInfo!, currentColumnId);
          },
        };
        let currentRowInfo: InfiniteTableRowInfo<T> | undefined;
        let currentColumnId = '';
        for (let i = 0; i < rowCountBefore; i++) {
          const rowInfo = rowInfoAt(i);
          currentRowInfo = rowInfo;
          let any = false;
          for (const entry of entriesList) {
            currentColumnId = entry.id;
            if (cellsOption(rowInfo, entry.column, info)) {
              any = true;
              break;
            }
          }
          if (any) {
            keptRowIndexes.push(i);
            if (rowInfo.isGroupRow) {
              hasKeptGroupRow = true;
            }
          }
        }
      }
    }

    // ---- flat sheet from a grouped grid: no group row is exported
    let hasGroupRows = false;
    if (source.kind === 'rowInfos') {
      if (keptRowIndexes) {
        hasGroupRows = hasKeptGroupRow;
      } else {
        for (let i = 0; i < source.meta.length; i++) {
          if (source.meta[i] & META_GROUP) {
            hasGroupRows = true;
            break;
          }
        }
      }
    }
    if (!hasGroupRows && !useUserColumns && isGrouped && !isPivot) {
      entriesList = entriesList.filter(
        (e) => !(e.column.groupByForColumn && e.column.field === undefined),
      );
    }

    if (!entriesList.length) {
      warnings.add('no-columns');
    }

    if (format === 'excel' && entriesList.length > EXCEL_MAX_COLUMNS) {
      throw createExportError(
        'EXPORT002',
        `The export has ${entriesList.length} columns; an Excel sheet holds at most ${EXCEL_MAX_COLUMNS}.`,
      );
    }

    // ---- columns of the model
    const columnExportFunctions = options.columnExportFunctions !== false;
    const columnWidthOption = options.columnWidth;
    const treeColumnIndex = entriesList.findIndex(
      (e) => !!e.column.renderTreeIcon,
    );
    const modelColumns: ModelColumn<T>[] = entriesList.map((entry, index) => {
      const column = entry.column;
      let width: number | undefined =
        typeof columnWidthOption === 'number'
          ? columnWidthOption
          : typeof columnWidthOption === 'function'
          ? columnWidthOption(column)
          : undefined;
      if (width === undefined || !(width > 0)) {
        width =
          column.computedWidth > 0
            ? column.computedWidth
            : snapshot.columnDefaultWidth;
      }
      const exportValueFormat = column.exportValueFormat;
      const valueFormatFn =
        columnExportFunctions && typeof exportValueFormat === 'function'
          ? exportValueFormat
          : undefined;
      return {
        id: entry.id,
        column,
        pinned: entry.pinned,
        width,
        reducerKey: getColumnReducerKey(column, reducers),
        isDate: column.computedDataType === 'date',
        numberFormat:
          format === 'csv'
            ? undefined
            : options.numberFormat?.(column) ??
              column.exportNumberFormat ??
              getColumnDataFormat(column),
        isTreeColumn: snapshot.isTree && index === treeColumnIndex,
        isGroupColumn: !!column.groupByForColumn,
        valueFormatFn,
        formatterInDefault:
          typeof getColumnFormat(column) === 'function' &&
          !column.pivotColumn &&
          exportValueFormat !== false &&
          !valueFormatFn,
        exportStyle:
          columnExportFunctions && format !== 'csv'
            ? column.exportStyle
            : undefined,
      };
    });

    // ---- header
    const singleReducerPivot =
      isPivot &&
      Object.keys(reducers ?? {}).length === 1 &&
      !snapshot.showSeparatePivotColumnForSingleAggregation;
    const headerResult = buildExportHeader<T>({
      columns: modelColumns.map((c) => ({
        column: c.column,
        pinned: c.pinned,
        width: c.width,
      })),
      columnGroups: useUserColumns
        ? snapshot.columnGroups
        : snapshot.computedColumnGroups,
      columnGroupVisibility: snapshot.columnGroupVisibility,
      headers: options.headers ?? true,
      header: options.header,
      labels: options.labels,
      singleReducerPivot,
      isPivot,
      warn: warnings,
    });
    // no exported column: no header row either
    const headerRows = modelColumns.length ? headerResult.headerRows : [];
    const headerRowCount = headerRows.length;

    // ---- the grid's styles (styles: true) and the theme's look (theme)
    const stylesOn = format === 'excel' && options.styles === true;
    let themeLook: ThemeLook | undefined;
    if (format === 'excel' && options.theme) {
      themeLook = readThemeLook(
        getThemeElement(options.theme, snapshot.gridElement),
      );
      if (!themeLook) {
        warnings.add('styles-dropped', { count: 1 });
      }
    }
    if ((stylesOn || themeLook) && headerRowCount) {
      const look: ExportCellStyle = themeLook
        ? { ...themeLook.header }
        : { fontWeight: 'bold', backgroundColor: '#F2F2F2' };
      if (headerRowCount > 1 && !look.border) {
        look.border = '1px solid #BFBFBF';
      }
      const last = headerRowCount - 1;
      modelColumns.forEach((mc, c) => {
        const own = stylesOn
          ? getGridHeaderStyle(mc.column, warnings)
          : undefined;
        if (!own && !themeLook) {
          return;
        }
        const style = { ...look, ...own };
        for (let r = 0; r <= last; r++) {
          const cell = headerRows[r][c];
          if (cell && (cell.filler || r === last) && cell.style === undefined) {
            cell.style = style;
          }
        }
      });
      for (const gc of headerResult.groupCells) {
        const own = stylesOn ? getGridGroupStyle(gc.columnGroup) : undefined;
        if (!own && !themeLook) {
          continue;
        }
        const cell = headerRows[gc.depth]?.[gc.column];
        if (cell && cell.style === undefined) {
          cell.style = { ...look, ...own };
        }
      }
    }

    const rowCount = keptRowIndexes ? keptRowIndexes.length : rowCountBefore;

    // ---- outline: levels, collapsed and hidden rows, group extents
    const outlineOption = options.outline;
    const isTreeSheet =
      snapshot.isTree && source.kind === 'rowInfos' && !useUserColumns;
    const outline =
      format === 'excel' &&
      outlineOption !== false &&
      cellsOption === undefined &&
      source.kind === 'rowInfos' &&
      (hasGroupRows || isTreeSheet);

    // per exported row: level, flags (1 collapsed, 2 hidden), and for group
    // rows the export index of their last descendant
    let rowLevels: Uint8Array | undefined;
    let rowFlags: Uint8Array | undefined;
    let groupEnd: Int32Array | undefined;
    let maxLevel = 0;
    if (outline && source.kind === 'rowInfos') {
      rowLevels = new Uint8Array(rowCount);
      rowFlags = new Uint8Array(rowCount);
      groupEnd = new Int32Array(rowCount).fill(-1);
      const stack: number[] = [];
      let clamped = 0;
      for (let i = 0; i < rowCount; i++) {
        const m = source.meta[i];
        const rowInfo = source.rowInfos[i];
        const level = m & META_LEVEL;
        while (stack.length > level) {
          groupEnd[stack.pop()!] = i - 1;
        }
        let hidden = false;
        for (let k = 0; k < stack.length; k++) {
          if (rowFlags[stack[k]] & 1) {
            hidden = true;
            break;
          }
        }
        let written = level;
        if (written > MAX_OUTLINE_LEVEL) {
          written = MAX_OUTLINE_LEVEL;
          clamped++;
        }
        let collapsed = false;
        if (m & (META_GROUP | META_PARENT_NODE)) {
          if (level < MAX_OUTLINE_LEVEL) {
            collapsed =
              typeof outlineOption === 'function'
                ? outlineOption(rowInfo as any) === 'collapsed'
                : (m & META_COLLAPSED) !== 0;
          }
          stack.push(i);
        }
        rowLevels[i] = written;
        rowFlags[i] = (collapsed ? 1 : 0) | (hidden ? 2 : 0);
        if (written > maxLevel) {
          maxLevel = written;
        }
      }
      while (stack.length) {
        groupEnd[stack.pop()!] = rowCount - 1;
      }
      if (clamped) {
        warnings.add('outline-clamped', { count: clamped });
      }
    }

    // ---- aggregations: SUBTOTAL formulas on group rows, the Grand Total row
    const aggregationsOption = options.aggregations ?? {};
    const isGroupedSheet =
      snapshot.groupBy.length > 0 && !isPivot && !useUserColumns;
    const formulas =
      outline && isGroupedSheet && !snapshot.isLazy && !snapshot.isTree;
    const aggregatedColumns: number[] = [];
    if (
      format === 'excel' &&
      cellsOption === undefined &&
      !snapshot.isLazy &&
      !snapshot.isTree &&
      !isPivot
    ) {
      modelColumns.forEach((mc, i) => {
        if (
          mc.reducerKey !== undefined &&
          !mc.isGroupColumn &&
          !mc.column.pivotColumn
        ) {
          aggregatedColumns.push(i);
        }
      });
    }
    // the fixed pivot layout of a client-side pivot gets its Grand Total row
    // from one more grouping pass with no groupBy
    const pivotGrandTotal =
      format === 'excel' &&
      isPivot &&
      outline &&
      !snapshot.isLazy &&
      snapshot.groupBy.length > 0 &&
      options.grandTotal !== false &&
      !!snapshot.postSortDataArray;
    const hasGrandTotal =
      pivotGrandTotal ||
      (options.grandTotal !== false &&
        aggregatedColumns.length > 0 &&
        (formulas ||
          (!isGrouped &&
            !useUserColumns &&
            aggregatedColumns.some((i) => {
              const fn = aggregationsOption[modelColumns[i].reducerKey!];
              return typeof fn === 'string';
            }))));

    const sheetRowCount = rowCount + headerRowCount + (hasGrandTotal ? 1 : 0);
    if (format === 'excel' && sheetRowCount > EXCEL_MAX_ROWS) {
      throw createExportError(
        'EXPORT001',
        `The export has ${sheetRowCount} rows with the header; an Excel sheet holds at most ${EXCEL_MAX_ROWS}.`,
      );
    }

    // a tree in an outline has levels, so no AutoFilter there
    const flat = !hasGroupRows && !(outline && isTreeSheet && maxLevel > 0);

    // ---- the per-cell pipeline
    const columnCount = modelColumns.length;
    const columnIndexById = new Map<string, number>();
    modelColumns.forEach((c, i) => columnIndexById.set(c.id, i));
    const firstColumn = options.firstColumn ?? 0;
    const letters = modelColumns.map((_c, i) => columnLetter(i + firstColumn));

    const fieldsToColumn = useUserColumns
      ? (() => {
          const map = new Map<keyof T, InfiniteTableComputedColumn<T>>();
          columnMap.forEach((c) => {
            if (c.field !== undefined && !map.has(c.field)) {
              map.set(c.field, c);
            }
          });
          return map;
        })()
      : snapshot.fieldsToColumn;

    const formatterParams: any = {
      rowInfo: undefined,
      isGroupRow: false,
      isTreeNode: false,
      isParentNode: false,
      nodeExpanded: false,
      data: undefined,
      rowDetailState: false,
      rowSelected: false,
      rowActive: false,
      value: undefined,
      rawValue: undefined,
      field: undefined,
    };

    // What the grid shows for a value of the column: the function the grid
    // computed for it, or, for a column that didn't go through the grid,
    // its format function or a function built from its data form.
    const formatFns = new Map<
      InfiniteTableComputedColumn<T>,
      InfiniteTableComputedColumn<T>['computedValueFormatFn']
    >();
    const getFormatFn = (column: InfiniteTableComputedColumn<T>) => {
      if (formatFns.has(column)) {
        return formatFns.get(column);
      }
      let formatFn = column.computedValueFormatFn;
      if (!formatFn) {
        const columnFormat = getColumnFormat(column);
        if (typeof columnFormat === 'function') {
          formatFn = columnFormat;
        } else {
          const dataFormat = getColumnDataFormat(column);
          if (dataFormat) {
            const formatValue = getValueFormatFn(dataFormat, {
              locale: snapshot.locale,
              parseDates: column.computedDataType === 'date',
            });
            formatFn = ({ value }) => formatValue(value) as any;
          }
        }
      }
      formatFns.set(column, formatFn);
      return formatFn;
    };

    const runFormatter = (
      column: InfiniteTableComputedColumn<T>,
      rowInfo: InfiniteTableRowInfo<T>,
      rawValue: unknown,
    ) => {
      const formatFn = getFormatFn(column);
      if (!formatFn) {
        return rawValue;
      }
      formatterParams.rowInfo = rowInfo;
      formatterParams.isGroupRow = rowInfo.isGroupRow;
      formatterParams.isTreeNode = rowInfo.isTreeNode;
      formatterParams.isParentNode = rowInfo.isTreeNode
        ? rowInfo.isParentNode
        : false;
      formatterParams.nodeExpanded = isParentNode(rowInfo)
        ? rowInfo.nodeExpanded
        : false;
      formatterParams.data = rowInfo.data;
      formatterParams.rowSelected = rowInfo.rowSelected;
      formatterParams.value = rawValue;
      formatterParams.rawValue = rawValue;
      formatterParams.field = column.field;
      return formatFn(formatterParams);
    };

    // the params of the `cell` callback: one reused object
    let currentColumn: ModelColumn<T> | undefined;
    let currentRowInfo: InfiniteTableRowInfo<T> | undefined;
    let currentRaw: unknown;
    let currentSheetRow = 0;
    let formattedComputed = false;
    let formattedCache: unknown;
    const cellParams: any = {
      format,
      cell: undefined,
      rawValue: undefined,
      column: undefined,
      ref: '',
      getRef: (columnId: string) => {
        if (format !== 'excel') {
          return '';
        }
        const index = columnIndexById.get(columnId);
        return index === undefined ? '' : `${letters[index]}${currentSheetRow}`;
      },
      isGrandTotal: false,
      rowInfo: undefined,
      isGroupRow: false,
    };
    Object.defineProperty(cellParams, 'formattedValue', {
      enumerable: true,
      get() {
        if (!formattedComputed) {
          formattedComputed = true;
          // the Grand Total row has no row of the grid behind it
          formattedCache = currentRowInfo
            ? runFormatter(currentColumn!.column, currentRowInfo, currentRaw)
            : currentRaw;
        }
        return formattedCache;
      },
    });

    const cellCallback = options.cell;

    // set by defaultCell: the number format it took for the cell's column
    // (a group row's label follows the grouped field's column), and whether
    // it left a `value-dropped` warning to the column's exportValueFormat
    let defaultNumberFormat: string | ExcelIntlFormat | undefined;
    let pendingDrop = false;

    const defaultCell = (
      mc: ModelColumn<T>,
      rowInfo: InfiniteTableRowInfo<T>,
      raw: unknown,
    ): ExportCell => {
      const column = mc.column;
      let isDate = mc.isDate;
      let numberFormat = mc.numberFormat;

      // a group row's label follows the grouped field's column
      if (rowInfo.isGroupRow && mc.isGroupColumn) {
        const reference = getGroupByColumnReference({
          groupRenderStrategy: snapshot.groupRenderStrategy,
          rowInfo,
          column,
          fieldsToColumn,
        });
        if (reference && reference !== column) {
          isDate = reference.computedDataType === 'date';
          if (numberFormat === undefined && format !== 'csv') {
            numberFormat =
              options.numberFormat?.(reference) ??
              reference.exportNumberFormat ??
              getColumnDataFormat(reference);
          }
        }
      }
      defaultNumberFormat = numberFormat;
      pendingDrop = false;

      let value: unknown = raw;

      if (format === 'csv') {
        // raw values; only non-primitives are turned into text
        if (Array.isArray(value)) {
          const joined = joinPrimitiveArray(value);
          value = joined !== undefined ? joined : safeStringify(value, mc.id);
        } else if (
          value !== null &&
          typeof value === 'object' &&
          !(value instanceof Date)
        ) {
          value = safeStringify(value, mc.id);
        }
        return { value: value as ExportCellValue };
      }

      // excel and data: typed values
      let dateParsed = false;
      if (isDate && value != null) {
        const date = toDateValue(value);
        if (date) {
          value = date;
          dateParsed = true;
        }
      }

      if (Array.isArray(value)) {
        const joined = joinPrimitiveArray(value);
        if (joined !== undefined) {
          value = joined;
        } else {
          const formatted = mc.formatterInDefault
            ? runFormatter(column, rowInfo, raw)
            : undefined;
          if (typeof formatted === 'string') {
            value = formatted;
          } else {
            value = null;
            if (mc.valueFormatFn) {
              pendingDrop = true;
            } else if (format === 'excel') {
              warnings.add('value-dropped', { count: 1, columnId: mc.id });
            }
          }
        }
      } else if (
        value !== null &&
        typeof value === 'object' &&
        !(value instanceof Date)
      ) {
        const formatted = mc.formatterInDefault
          ? runFormatter(column, rowInfo, raw)
          : undefined;
        if (typeof formatted === 'string') {
          value = formatted;
        } else {
          value = null;
          if (mc.valueFormatFn) {
            pendingDrop = true;
          } else if (format === 'excel') {
            warnings.add('value-dropped', { count: 1, columnId: mc.id });
          }
        }
      } else if (
        mc.formatterInDefault &&
        !dateParsed &&
        typeof value !== 'number' &&
        typeof value !== 'bigint' &&
        !(value instanceof Date)
      ) {
        // formatted text, for status labels and the like
        const formatted = runFormatter(column, rowInfo, raw);
        if (typeof formatted === 'string') {
          value = formatted;
        }
      }

      if (value === undefined) {
        value = null;
      }

      const cell: ExportCell = { value: value as ExportCellValue };
      if (
        numberFormat !== undefined &&
        (typeof value === 'number' ||
          typeof value === 'bigint' ||
          value instanceof Date)
      ) {
        cell.numberFormat = numberFormat;
      }
      return cell;
    };

    function safeStringify(value: unknown, columnId: string): string | null {
      try {
        const text = JSON.stringify(value);
        if (text === undefined) {
          warnings.add('value-dropped', { count: 1, columnId });
          return null;
        }
        return text;
      } catch {
        warnings.add('value-dropped', { count: 1, columnId });
        return null;
      }
    }

    const modelRow: ModelRow<T> = {
      rowInfo: undefined as any,
      kind: 'row',
      level: 0,
      collapsed: false,
      hidden: false,
      index: 0,
      cells: [],
    };
    const cells: ModelCell[] = [];
    for (let i = 0; i < columnCount; i++) {
      cells.push({ cell: {}, rawValue: undefined, kept: true, indent: 0 });
    }
    modelRow.cells = cells;

    const cellsInfo = {
      get selected() {
        return isSelectedCell(currentRowInfo!, currentColumn!.id);
      },
    };

    // group rows of an outline and the Grand Total row are bold by default
    let currentRowBold = false;
    let currentRowStyle: Record<string, any> | undefined;
    let currentRowIndex = 0;
    const exportedColumnIds = modelColumns.map((mc) => mc.id);

    /**
     * The row's base look: the theme's (odd / even fill), bold for group rows
     * of an outline and the Grand Total row.
     */
    const baseStyle = (): ExportCellStyle | undefined => {
      const theme = themeLook
        ? currentRowIndex % 2 === 1
          ? themeLook.oddBody
          : themeLook.body
        : undefined;
      if (!theme && !currentRowBold) {
        return undefined;
      }
      return currentRowBold ? { ...theme, fontWeight: 'bold' } : { ...theme };
    };

    /**
     * The default style of a body cell: the base look, then the grid's own
     * styles when `styles: true`.
     */
    const bodyStyle = (
      mc: ModelColumn<T>,
      rowInfo: InfiniteTableRowInfo<T>,
      raw: unknown,
    ): ExportCellStyle | undefined => {
      const base = baseStyle();
      if (!stylesOn) {
        return base;
      }
      const column = mc.column;
      const reference = getGroupByColumnReference({
        groupRenderStrategy: snapshot.groupRenderStrategy,
        rowInfo,
        column,
        fieldsToColumn,
      });
      const value = runFormatter(column, rowInfo, raw);
      const own = getGridCellStyle(
        currentRowStyle,
        snapshot.cellStyle,
        reference,
        column,
        createCellStylingParams(rowInfo, column, value, raw),
      );
      if (!own) {
        return base;
      }
      return { ...base, ...own };
    };

    const startRowStyles = (
      rowInfo: InfiniteTableRowInfo<T> | null,
      index: number,
    ) => {
      currentRowIndex = index;
      currentRowStyle = undefined;
      if (stylesOn && rowInfo && snapshot.rowStyle) {
        const rowStyle = snapshot.rowStyle as any;
        currentRowStyle =
          typeof rowStyle === 'function'
            ? rowStyle(createRowStyleParams(rowInfo, index, exportedColumnIds))
            : rowStyle;
      }
    };

    const setCellParams = (
      def: ExportCell,
      raw: unknown,
      mc: ModelColumn<T>,
      c: number,
      rowInfo: InfiniteTableRowInfo<T> | null,
    ) => {
      currentRaw = raw;
      formattedComputed = false;
      formattedCache = undefined;
      cellParams.cell = def;
      cellParams.rawValue = raw;
      cellParams.column = mc.column;
      cellParams.ref =
        format === 'excel' ? `${letters[c]}${currentSheetRow}` : '';
      cellParams.rowInfo = rowInfo;
      cellParams.isGroupRow = rowInfo ? rowInfo.isGroupRow : false;
      cellParams.isGrandTotal = rowInfo === null;
    };

    const runCellCallback = (
      def: ExportCell,
      raw: unknown,
      mc: ModelColumn<T>,
      c: number,
      rowInfo: InfiniteTableRowInfo<T> | null,
    ): ExportCell | null | undefined => {
      setCellParams(def, raw, mc, c, rowInfo);
      return cellCallback!(cellParams as ExportCellParams<T>);
    };

    /**
     * The column's own export settings on a cell: its `exportValueFormat`
     * function (when `withValue`), then its `exportStyle`. `columnFormat` is
     * the number format a number or date the function returns takes.
     */
    const applyColumnSettings = (
      def: ExportCell,
      raw: unknown,
      mc: ModelColumn<T>,
      c: number,
      rowInfo: InfiniteTableRowInfo<T> | null,
      columnFormat: string | ExcelIntlFormat | undefined,
      withValue: boolean,
    ): ExportCell => {
      let cell = def;
      let ownStyle = false;
      const dropPending = pendingDrop;
      pendingDrop = false;

      const fn = withValue ? mc.valueFormatFn : undefined;
      if (fn) {
        setCellParams(def, raw, mc, c, rowInfo);
        const result = fn(cellParams as ExportCellParams<T>);
        const isFormula = def.formula !== undefined;
        if (result === undefined) {
          if (dropPending && format === 'excel') {
            warnings.add('value-dropped', { count: 1, columnId: mc.id });
          }
        } else if (result === null) {
          cell = { value: null };
          if (def.style !== undefined) {
            cell.style = def.style;
          }
        } else if (
          typeof result !== 'object' ||
          (result as unknown) instanceof Date
        ) {
          // a plain value replaces only the value; a formula's value is its
          // result, so it is kept
          if (
            !isFormula &&
            (typeof result === 'string' ||
              typeof result === 'number' ||
              typeof result === 'bigint' ||
              typeof result === 'boolean' ||
              (result as unknown) instanceof Date)
          ) {
            cell = { ...def, value: result as ExportCellValue };
            if (
              columnFormat !== undefined &&
              (typeof result === 'number' ||
                typeof result === 'bigint' ||
                (result as unknown) instanceof Date)
            ) {
              cell.numberFormat = columnFormat;
            } else {
              delete cell.numberFormat;
            }
          } else if (!isFormula) {
            // a function, a symbol
            warnings.add('value-dropped', { count: 1, columnId: mc.id });
          }
        } else if (isExportCell(result)) {
          if (isFormula && result.formula === undefined) {
            // as the `cell` option on a SUBTOTAL cell: the format and the
            // style only
            cell = { ...def };
            if ('numberFormat' in result) {
              cell.numberFormat = result.numberFormat;
            }
            if ('style' in result) {
              cell.style = result.style;
              ownStyle = true;
            }
          } else {
            cell = result;
            ownStyle = 'style' in result;
          }
        } else {
          // JSX, an array, another object
          warnings.add('value-dropped', { count: 1, columnId: mc.id });
        }
      }

      const exportStyle = mc.exportStyle;
      if (exportStyle && !ownStyle) {
        let style: ExportCellStyle | undefined;
        if (typeof exportStyle === 'function') {
          setCellParams(cell, raw, mc, c, rowInfo);
          style = exportStyle(cellParams as ExportCellParams<T>);
        } else {
          style = exportStyle;
        }
        if (style) {
          cell = { ...cell, style: { ...cell.style, ...style } };
        }
      }
      return cell;
    };

    /**
     * The final cell of a body row: the default value, then the `cell`
     * callback. `level` is the row's outline level (for the tree indent of
     * rows without a rowInfo of the grid).
     */
    const computeCellInto = (
      target: ModelCell,
      c: number,
      rowInfo: InfiniteTableRowInfo<T>,
      level: number,
    ) => {
      const mc = modelColumns[c];
      currentColumn = mc;
      currentRowInfo = rowInfo;

      let indent = 0;
      if (mc.isTreeColumn) {
        indent =
          source.kind === 'rowInfos'
            ? rowInfo.isTreeNode
              ? rowInfo.treeNesting
              : 0
            : level;
      } else if (
        mc.isGroupColumn &&
        rowInfo.isGroupRow &&
        Array.isArray(mc.column.groupByForColumn)
      ) {
        indent = rowInfo.groupNesting - 1;
      }
      target.indent = indent;

      let kept = true;
      if (cellsOption !== undefined) {
        if (cellsOption === 'selected') {
          kept = isSelectedCell(rowInfo, mc.id);
        } else {
          kept = cellsOption(rowInfo, mc.column, cellsInfo);
        }
      }
      target.kept = kept;
      if (!kept) {
        target.cell = {};
        target.rawValue = undefined;
        return;
      }

      const raw = getStartingValue(mc.column, rowInfo, mc.reducerKey);
      target.rawValue = raw;
      let def = defaultCell(mc, rowInfo, raw);
      const columnFormat = defaultNumberFormat;
      const style = bodyStyle(mc, rowInfo, raw);
      if (style) {
        def.style = style;
      }
      if (mc.valueFormatFn || mc.exportStyle) {
        def = applyColumnSettings(def, raw, mc, c, rowInfo, columnFormat, true);
      }

      if (!cellCallback) {
        target.cell = def;
        return;
      }
      const result = runCellCallback(def, raw, mc, c, rowInfo);
      if (result === undefined) {
        target.cell = def;
      } else if (result === null) {
        target.cell = { value: null };
      } else {
        target.cell = result;
      }
    };

    // ---- the aggregation pre-pass: the exported leaf values of the
    // aggregated columns, the stats of every group, and the function of
    // each reducer, checked against the grid's values
    type ColumnAggregation = {
      column: number;
      key: string;
      fn: ExcelAggregation | undefined;
    };
    const columnAggregations: ColumnAggregation[] = [];
    let groupStats: (AggregationStats[] | undefined)[] | undefined;
    let rootStats: AggregationStats[] | undefined;
    let rootComplete = false;

    if (aggregatedColumns.length && (formulas || hasGrandTotal)) {
      const k = aggregatedColumns.length;
      groupStats = new Array(rowCount);
      rootStats = aggregatedColumns.map(() => createStats());
      const stack: { index: number; stats: AggregationStats[] }[] = [];
      const scratch: ModelCell = {
        cell: {},
        rawValue: undefined,
        kept: true,
        indent: 0,
      };
      const closeTop = () => {
        const top = stack.pop()!;
        const parent = stack.length
          ? stack[stack.length - 1].stats
          : rootStats!;
        for (let a = 0; a < k; a++) {
          foldStats(parent[a], top.stats[a]);
        }
      };
      for (let i = 0; i < rowCount; i++) {
        const sourceIndex = keptRowIndexes ? keptRowIndexes[i] : i;
        const rowInfo = rowInfoAt(sourceIndex);
        const level =
          source.kind === 'rowInfos'
            ? source.meta[sourceIndex] & META_LEVEL
            : 0;
        while (stack.length > level) {
          closeTop();
        }
        if (rowInfo.isGroupRow) {
          const stats = aggregatedColumns.map(() => createStats());
          groupStats[i] = stats;
          stack.push({ index: i, stats });
          continue;
        }
        currentSheetRow = headerRowCount + i + 1;
        const target = stack.length ? stack[stack.length - 1].stats : rootStats;
        for (let a = 0; a < k; a++) {
          computeCellInto(scratch, aggregatedColumns[a], rowInfo, level);
          addToStats(target[a], scratch.cell.value);
        }
      }
      while (stack.length) {
        closeTop();
      }

      const totalLeaves = snapshot.postSortDataArray
        ? snapshot.postSortDataArray.length
        : undefined;
      rootComplete =
        isGroupedSheet &&
        totalLeaves !== undefined &&
        rootStats.length > 0 &&
        rootStats[0].leaves === totalLeaves;

      for (let a = 0; a < k; a++) {
        const c = aggregatedColumns[a];
        const mc = modelColumns[c];
        const key = mc.reducerKey!;
        const option = aggregationsOption[key];
        if (option === false) {
          columnAggregations.push({ column: c, key, fn: undefined });
          continue;
        }
        const explicit = typeof option === 'string' ? option : undefined;

        if (!isGroupedSheet) {
          // no grid value to check against: the function must be given
          columnAggregations.push({ column: c, key, fn: explicit });
          continue;
        }

        const cases: AggregationCheckCase[] = [];
        for (let i = 0; i < rowCount; i++) {
          const stats = groupStats[i];
          if (!stats) {
            continue;
          }
          const rowInfo = rowInfoAt(keptRowIndexes ? keptRowIndexes[i] : i);
          if (!rowInfo.isGroupRow) {
            continue;
          }
          if (stats[a].leaves === rowInfo.groupCount) {
            cases.push({
              stats: stats[a],
              gridValue: rowInfo.reducerResults?.[key],
            });
          }
        }
        if (rootComplete) {
          cases.push({
            stats: rootStats[a],
            gridValue: snapshot.reducerResults?.[key],
          });
        }
        if (!cases.length) {
          // no complete group: identify the function on the grid's own
          // groups, from the raw values of their leaves
          for (let i = 0; i < rowCount; i++) {
            const rowInfo = rowInfoAt(keptRowIndexes ? keptRowIndexes[i] : i);
            if (!rowInfo.isGroupRow || !rowInfo.groupData) {
              continue;
            }
            const stats = createStats();
            for (const item of rowInfo.groupData) {
              const value = mc.column.valueGetter
                ? mc.column.valueGetter({
                    data: item,
                    field: mc.column.field,
                  } as any)
                : mc.column.field !== undefined
                ? (item as any)[mc.column.field]
                : undefined;
              addToStats(stats, value);
            }
            cases.push({ stats, gridValue: rowInfo.reducerResults?.[key] });
          }
        }
        const fn = chooseAggregation(cases, explicit, key);
        if (!fn) {
          warnings.add('reducer-fixed', { reducerKey: key });
        }
        columnAggregations.push({ column: c, key, fn });
      }
    }
    const aggregationByColumn = new Map<number, number>();
    columnAggregations.forEach((agg, a) =>
      aggregationByColumn.set(agg.column, a),
    );

    /**
     * A SUBTOTAL cell (group rows and the Grand Total row): the `cell`
     * callback may change its numberFormat and style and empty it; the value
     * always is the formula's cached result.
     */
    const subtotalCell = (
      def: ExportCell,
      raw: unknown,
      c: number,
      rowInfo: InfiniteTableRowInfo<T> | null,
    ): ExportCell => {
      if (!cellCallback) {
        return def;
      }
      const result = runCellCallback(def, raw, modelColumns[c], c, rowInfo);
      if (result === undefined) {
        return def;
      }
      if (result === null) {
        return { value: null };
      }
      if (result.formula !== undefined) {
        return result;
      }
      const cell: ExportCell = { ...def };
      if ('numberFormat' in result) {
        cell.numberFormat = result.numberFormat;
      }
      if ('style' in result) {
        cell.style = result.style;
      }
      return cell;
    };

    /**
     * A fixed cell of the Grand Total row through the `cell` callback.
     */
    const fixedCell = (
      def: ExportCell,
      raw: unknown,
      c: number,
    ): ExportCell => {
      if (!cellCallback) {
        return def;
      }
      const result = runCellCallback(def, raw, modelColumns[c], c, null);
      return result === undefined
        ? def
        : result === null
        ? { value: null }
        : result;
    };

    const columnNumberFormat = (
      mc: ModelColumn<T>,
      fn: ExcelAggregation | undefined,
    ) => (fn === 'count' || fn === 'countA' ? undefined : mc.numberFormat);

    const fillRow = (sourceIndex: number, exportIndex: number) => {
      const rowInfo = rowInfoAt(sourceIndex);
      let level = 0;
      let collapsed = false;
      let hidden = false;
      let kind: ModelRowKind = 'row';
      if (source.kind === 'rowInfos') {
        const m = source.meta[sourceIndex];
        level = m & META_LEVEL;
        collapsed = (m & META_COLLAPSED) !== 0;
        kind = m & META_GROUP ? 'group' : 'row';
      } else if (source.depths) {
        level = source.depths[sourceIndex];
      }
      if (rowLevels && rowFlags) {
        level = rowLevels[exportIndex];
        collapsed = (rowFlags[exportIndex] & 1) !== 0;
        hidden = (rowFlags[exportIndex] & 2) !== 0;
      }
      modelRow.rowInfo = rowInfo;
      modelRow.kind = kind;
      modelRow.level = level;
      modelRow.collapsed = collapsed;
      modelRow.hidden = hidden;
      modelRow.index = exportIndex;
      currentSheetRow = headerRowCount + exportIndex + 1;
      currentRowBold = outline && rowInfo.isGroupRow;
      startRowStyles(rowInfo, exportIndex);

      const stats = groupStats ? groupStats[exportIndex] : undefined;
      for (let c = 0; c < columnCount; c++) {
        const a = formulas && stats ? aggregationByColumn.get(c) : undefined;
        if (a === undefined || !rowInfo.isGroupRow) {
          computeCellInto(cells[c], c, rowInfo, level);
          continue;
        }
        // an aggregated cell of a group row in an outline
        const target = cells[c];
        const mc = modelColumns[c];
        const { key, fn } = columnAggregations[a];
        const st = stats![a];
        const gridValue = rowInfo.reducerResults?.[key];
        const complete = st.leaves === rowInfo.groupCount;
        target.kept = true;
        target.indent = 0;
        target.rawValue = gridValue;
        currentColumn = mc;
        currentRowInfo = rowInfo;
        let def: ExportCell;
        if (fn && st.leaves > 0) {
          const first = headerRowCount + exportIndex + 2;
          const last = headerRowCount + groupEnd![exportIndex] + 1;
          const cached = complete ? gridValue : evaluateAggregation(fn, st);
          def = {
            value:
              typeof cached === 'number' && Number.isFinite(cached)
                ? cached
                : null,
            formula: `SUBTOTAL(${SUBTOTAL_CODES[fn]},${letters[c]}${first}:${letters[c]}${last})`,
          };
        } else if (!fn && complete) {
          def = { value: (gridValue ?? null) as ExportCellValue };
        } else {
          warnings.add('total-empty', { count: 1, reducerKey: key });
          def = { value: null };
        }
        const numberFormat = columnNumberFormat(mc, fn);
        if (numberFormat !== undefined && def.value != null) {
          def.numberFormat = numberFormat;
        }
        def.style = bodyStyle(mc, rowInfo, gridValue) ?? { fontWeight: 'bold' };
        if (mc.valueFormatFn || mc.exportStyle) {
          def = applyColumnSettings(
            def,
            gridValue,
            mc,
            c,
            rowInfo,
            numberFormat,
            true,
          );
        }
        target.cell =
          def.formula !== undefined || def.value != null
            ? subtotalCell(def, gridValue, c, rowInfo)
            : def;
      }
      return modelRow;
    };

    const grandTotalLabel = options.labels?.grandTotal ?? 'Grand Total';
    const fillGrandTotalRow = () => {
      modelRow.rowInfo = null as any;
      modelRow.kind = 'grandTotal';
      modelRow.level = 0;
      modelRow.collapsed = false;
      modelRow.hidden = false;
      modelRow.index = rowCount;
      currentSheetRow = headerRowCount + rowCount + 1;
      currentRowInfo = undefined;
      currentRowBold = true;
      startRowStyles(null, rowCount);

      let labelColumn = modelColumns.findIndex((mc) => mc.isGroupColumn);
      if (labelColumn === -1) {
        labelColumn = modelColumns.findIndex(
          (_mc, c) => !aggregationByColumn.has(c),
        );
      }

      if (pivotGrandTotal) {
        return fillPivotGrandTotalRow(labelColumn);
      }

      for (let c = 0; c < columnCount; c++) {
        const target = cells[c];
        const mc = modelColumns[c];
        target.kept = true;
        target.indent = 0;
        target.rawValue = undefined;
        currentColumn = mc;
        const a = aggregationByColumn.get(c);
        if (a === undefined || !rootStats) {
          let def: ExportCell =
            c === labelColumn
              ? { value: grandTotalLabel, style: baseStyle() }
              : { value: null, style: baseStyle() };
          if (mc.exportStyle) {
            def = applyColumnSettings(
              def,
              undefined,
              mc,
              c,
              null,
              undefined,
              false,
            );
          }
          target.cell = fixedCell(def, undefined, c);
          continue;
        }
        const { key, fn } = columnAggregations[a];
        const st = rootStats[a];
        const gridValue = isGroupedSheet
          ? snapshot.reducerResults?.[key]
          : undefined;
        target.rawValue = gridValue;
        let def: ExportCell;
        if (fn && rowCount > 0) {
          const cached =
            rootComplete && gridValue !== undefined
              ? gridValue
              : evaluateAggregation(fn, st);
          def = {
            value:
              typeof cached === 'number' && Number.isFinite(cached)
                ? cached
                : null,
            formula: `SUBTOTAL(${SUBTOTAL_CODES[fn]},${letters[c]}${
              headerRowCount + 1
            }:${letters[c]}${headerRowCount + rowCount})`,
          };
        } else if (!fn && rootComplete && gridValue !== undefined) {
          def = { value: gridValue as ExportCellValue };
        } else {
          if (fn || isGroupedSheet) {
            warnings.add('total-empty', { count: 1, reducerKey: key });
          }
          def = { value: null };
        }
        const numberFormat = columnNumberFormat(mc, fn);
        if (numberFormat !== undefined && def.value != null) {
          def.numberFormat = numberFormat;
        }
        def.style = baseStyle();
        if (mc.valueFormatFn || mc.exportStyle) {
          def = applyColumnSettings(
            def,
            gridValue,
            mc,
            c,
            null,
            numberFormat,
            true,
          );
        }
        target.cell =
          def.formula !== undefined
            ? subtotalCell(def, gridValue, c, null)
            : fixedCell(def, gridValue, c);
      }
      return modelRow;
    };

    let pivotTotals: InfiniteTableRowInfo<T> | undefined;
    const fillPivotGrandTotalRow = (labelColumn: number) => {
      if (!pivotTotals) {
        const result = group<T>(
          {
            groupBy: [],
            pivot: snapshot.pivotBy as any,
            reducers: reducers as any,
          },
          snapshot.postSortDataArray!,
        );
        const root = result.deepMap.get([]);
        pivotTotals = {
          isGroupRow: true,
          isTreeNode: false,
          dataSourceHasGrouping: true,
          data: null,
          groupBy: [],
          groupKeys: [],
          parents: [],
          groupNesting: 0,
          pivotValuesMap: root?.pivotDeepMap,
          reducerResults: root?.reducerResults ?? result.reducerResults ?? {},
        } as any;
      }
      for (let c = 0; c < columnCount; c++) {
        const target = cells[c];
        const mc = modelColumns[c];
        target.kept = true;
        target.indent = 0;
        currentColumn = mc;
        let def: ExportCell;
        if (mc.column.pivotColumn) {
          const raw = getStartingValue(mc.column, pivotTotals!, undefined);
          target.rawValue = raw;
          def = { value: (raw ?? null) as ExportCellValue };
          if (mc.numberFormat !== undefined && typeof raw === 'number') {
            def.numberFormat = mc.numberFormat;
          }
        } else {
          target.rawValue = undefined;
          def = { value: c === labelColumn ? grandTotalLabel : null };
        }
        def.style = baseStyle();
        if (mc.valueFormatFn || mc.exportStyle) {
          def = applyColumnSettings(
            def,
            target.rawValue,
            mc,
            c,
            null,
            mc.numberFormat,
            !!mc.column.pivotColumn,
          );
        }
        target.cell = fixedCell(def, target.rawValue, c);
      }
      return modelRow;
    };

    const rows = (): Iterable<ModelRow<T>> => ({
      [Symbol.iterator]() {
        let i = 0;
        let grandTotalDone = !hasGrandTotal;
        return {
          next(): IteratorResult<ModelRow<T>> {
            if (i >= rowCount) {
              if (!grandTotalDone) {
                grandTotalDone = true;
                return { done: false, value: fillGrandTotalRow() };
              }
              return { done: true, value: undefined as any };
            }
            const sourceIndex = keptRowIndexes ? keptRowIndexes[i] : i;
            const row = fillRow(sourceIndex, i);
            i++;
            return { done: false, value: row };
          },
        };
      },
    });

    return {
      format,
      columns: modelColumns,
      headerRows,
      headerRowCount,
      frozenColumns: headerResult.frozenColumns,
      names: headerResult.names,
      paths: headerResult.paths,
      csvHeader: headerResult.csvHeader,
      flat,
      rowCount,
      isPivot,
      outline,
      maxLevel,
      hasGrandTotal,
      rows,
    };
  }
}
