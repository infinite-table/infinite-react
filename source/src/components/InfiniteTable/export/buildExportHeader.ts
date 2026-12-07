// Lays out the header rows of an export (Excel, CSV and getExportData) from
// the exported columns and the column groups.
//
// Module level holds only imports and function declarations, so apps that
// don't import the export functions drop this file.

import type { WarningSink } from '../../../utils/xlsx/types';
import type { InfiniteTableComputedColumn } from '../types/InfiniteTableColumn';
import type {
  InfiniteTableColumnGroup,
  InfiniteTableComputedColumnGroup,
} from '../types/InfiniteTableProps';
import type {
  ExportCell,
  ExportCellValue,
  ExportHeaderCell,
  ExportHeaderParams,
} from './types';

export type ExportHeaderColumn<T> = {
  column: InfiniteTableComputedColumn<T>;
  /**
   * Read from the grid's column pinning, not from `computedPinned`, which is
   * false for every hidden column.
   */
  pinned: 'start' | 'end' | false;
  /**
   * The exported width, in pixels.
   */
  width: number;
};

export type BuildExportHeaderParams<T> = {
  /**
   * The exported columns, in export order.
   */
  columns: ExportHeaderColumn<T>[];
  /**
   * The group map. undefined is read as {}.
   */
  columnGroups: Record<string, InfiniteTableColumnGroup> | undefined;
  columnGroupVisibility: Record<string, boolean> | undefined;
  /**
   * true: group header rows and the leaf header row. 'leaf': the leaf header
   * row only. false: no header row.
   */
  headers: boolean | 'leaf';
  header?: (params: ExportHeaderParams<T>) => ExportCell | null | undefined;
  labels?: {
    /**
     * In a pivoted grid, the default text of the one generated group column.
     */
    rowLabels?: string;
  };
  /**
   * Generated pivot columns have the single-reducer shape: one reducer, and
   * no separate pivot column for a single aggregation.
   */
  singleReducerPivot: boolean;
  /**
   * The grid is pivoted, so every CSV header field is a path.
   */
  isPivot: boolean;
  warn: WarningSink;
};

export type ExportHeaderResult = {
  /**
   * Dense: every array has one entry per exported column. One array per
   * header row, the last one being the leaf header row. [] when headers is false.
   */
  headerRows: ExportHeaderCell[][];
  /**
   * The length of the leading run of start-pinned exported columns; 0 when
   * that run is every column.
   */
  frozenColumns: number;
  /**
   * Per column: the text form of its column header cell, after `header`.
   */
  names: string[];
  /**
   * Per column: the texts of its group cells, top first, then its name,
   * joined with ' / '. Empty parts are left out.
   */
  paths: string[];
  /**
   * The CSV header line, one field per column. [] when headers is false.
   */
  csvHeader: string[];
  /**
   * Every group cell written: its header row, first column and the group
   * object the `header` callback receives.
   */
  groupCells: {
    depth: number;
    column: number;
    colSpan: number;
    columnGroup: InfiniteTableComputedColumnGroup;
  }[];
};

type DefaultText = {
  value: string | null;
  /**
   * The text is the column or group id, because nothing better was found.
   */
  fallback: boolean;
};

/**
 * The text a header value stands for in CSV, in names and in paths.
 */
export function exportHeaderTextForm(value: ExportCellValue | undefined) {
  if (value == null) {
    return '';
  }
  if (value instanceof Date) {
    return dateTextForm(value);
  }
  return String(value);
}

function pad(n: number, length: number) {
  let s = String(n);
  while (s.length < length) {
    s = '0' + s;
  }
  return s;
}

function dateTextForm(date: Date) {
  if (isNaN(date.getTime())) {
    return '';
  }
  const day =
    pad(date.getFullYear(), 4) +
    '-' +
    pad(date.getMonth() + 1, 2) +
    '-' +
    pad(date.getDate(), 2);
  const hasTime =
    date.getHours() !== 0 ||
    date.getMinutes() !== 0 ||
    date.getSeconds() !== 0 ||
    date.getMilliseconds() !== 0;
  if (!hasTime) {
    return day;
  }
  return (
    day +
    'T' +
    pad(date.getHours(), 2) +
    ':' +
    pad(date.getMinutes(), 2) +
    ':' +
    pad(date.getSeconds(), 2)
  );
}

function hasOwn(map: object, key: string) {
  return Object.prototype.hasOwnProperty.call(map, key);
}

function isTextual(value: unknown): value is string | number {
  return typeof value === 'string' || typeof value === 'number';
}

/**
 * Default text is trimmed; a text that is blank after trimming is an empty cell.
 */
function trimmed(text: string, fallback = false): DefaultText {
  const value = text.trim();
  return { value: value === '' ? null : value, fallback };
}

/**
 * The visible ancestor groups of a column, top first. Hidden groups are
 * skipped and the walk goes on through them; a falsy or unknown id ends it.
 * A group visited twice (a cyclic config) also ends it.
 */
function getChain(
  startId: string | undefined,
  groups: Record<string, InfiniteTableColumnGroup>,
  visibility: Record<string, boolean>,
) {
  const chain: string[] = [];
  let seen: Record<string, true> | undefined;
  let id = startId;

  while (id && hasOwn(groups, id) && groups[id]) {
    if (seen && seen[id]) {
      break;
    }
    seen = seen || {};
    seen[id] = true;

    if (visibility[id] !== false) {
      chain.push(id);
    }
    id = groups[id].columnGroup;
  }
  return chain.reverse();
}

function groupDefaultText(
  id: string,
  group: InfiniteTableColumnGroup,
): DefaultText {
  const header = group.header as unknown;

  if (isTextual(header)) {
    return trimmed(String(header));
  }
  if (header == null || typeof header === 'boolean') {
    return { value: null, fallback: false };
  }
  // a function or a framework element: never called or rendered
  const pivotGroup = group as InfiniteTableComputedColumnGroup;
  if (Array.isArray(pivotGroup.pivotGroupKeys)) {
    return trimmed(
      String(pivotGroup.pivotGroupKey) +
        (pivotGroup.pivotTotalColumnGroup ? ' total' : ''),
    );
  }
  return trimmed(id, true);
}

/**
 * The header text the grid generates for a pivot column.
 */
export function pivotColumnText<T>(
  column: InfiniteTableComputedColumn<T>,
  singleReducerPivot: boolean,
): string | undefined {
  const aggregator = column.pivotAggregator;
  const total = column.pivotTotalColumn ? ' total' : '';
  const keys = column.pivotGroupKeys;
  const reducerText = aggregator
    ? String(aggregator.name || aggregator.id)
    : undefined;

  if (column.pivotTotalColumn && (!keys || !keys.length)) {
    return reducerText === undefined ? undefined : reducerText + total;
  }
  if (singleReducerPivot) {
    return String(column.pivotGroupKey) + total;
  }
  return reducerText === undefined ? undefined : reducerText + total;
}

function columnDefaultText<T>(
  column: InfiniteTableComputedColumn<T>,
  singleReducerPivot: boolean,
): DefaultText {
  const header = column.header as unknown;
  if (isTextual(header)) {
    return trimmed(String(header));
  }
  if (column.pivotColumn === true) {
    const text = pivotColumnText(column, singleReducerPivot);
    if (text !== undefined) {
      return trimmed(text);
    }
  }
  const name = column.name as unknown;
  if (isTextual(name)) {
    return trimmed(String(name));
  }
  // the id is reported only when it replaces a header the export can't
  // write (a function or JSX); a column with no header at all just gets it
  const replacesSomething =
    (header !== undefined && header !== null) ||
    (name !== undefined && name !== null);
  return trimmed(String(column.id), replacesSomething);
}

/**
 * Applies what the `header` callback returned to the default cell.
 * `replaced` is false when the default was kept.
 */
function applyHeaderResult(
  defaultCell: ExportCell,
  result: ExportCell | null | undefined,
): { cell: ExportCell; replaced: boolean } {
  if (result === undefined) {
    return { cell: defaultCell, replaced: false };
  }
  if (result === null) {
    return { cell: { value: null }, replaced: true };
  }
  if (typeof result !== 'object') {
    return { cell: defaultCell, replaced: false };
  }
  const cell: ExportCell = {
    value: result.value === undefined ? null : result.value,
  };
  if (result.numberFormat !== undefined) {
    cell.numberFormat = result.numberFormat;
  }
  if (result.style !== undefined) {
    cell.style = result.style;
  }
  return { cell, replaced: true };
}

export function buildExportHeader<T>(
  params: BuildExportHeaderParams<T>,
): ExportHeaderResult {
  const {
    columns,
    headers,
    header: headerFn,
    warn,
    singleReducerPivot,
    isPivot,
  } = params;
  const groups = params.columnGroups || {};
  const visibility = params.columnGroupVisibility || {};
  const count = columns.length;

  // pinned sections: the leading run pinned at the start, the trailing run
  // pinned at the end, and the rest. A pinned column outside its run counts
  // as unpinned.
  let lead = 0;
  while (lead < count && columns[lead].pinned === 'start') {
    lead++;
  }
  let trail = count;
  while (trail > lead && columns[trail - 1].pinned === 'end') {
    trail--;
  }
  const section = (index: number) =>
    index < lead ? 0 : index >= trail ? 2 : 1;
  const frozenColumns = lead === count ? 0 : lead;

  const chains = columns.map((c) =>
    getChain(c.column.columnGroup, groups, visibility),
  );

  // in a pivoted grid, the one generated group column gets labels.rowLabels
  let rowLabelsColumnIndex = -1;
  const rowLabels = params.labels?.rowLabels;
  if (isPivot && typeof rowLabels === 'string') {
    for (let i = 0; i < count; i++) {
      if (columns[i].column.groupByForColumn) {
        rowLabelsColumnIndex = rowLabelsColumnIndex === -1 ? i : -2;
      }
    }
  }

  const reportedColumns: Record<string, true> = {};
  const reportedGroups: Record<string, true> = {};
  const reportFallback = (kind: 'column' | 'group', id: string) => {
    if (kind === 'column') {
      if (!reportedColumns[id]) {
        reportedColumns[id] = true;
        warn.add('header-fallback', { columnId: id });
      }
    } else if (!reportedGroups[id]) {
      reportedGroups[id] = true;
      warn.add('header-fallback', { columnGroupId: id });
    }
  };

  const groupDefaults: Record<string, DefaultText> = {};
  const getGroupDefault = (id: string) =>
    groupDefaults[id] || (groupDefaults[id] = groupDefaultText(id, groups[id]));

  // pathParts[i]: the texts of column i's group cells, top first
  const pathParts: string[][] = columns.map(() => []);
  const headerRows: ExportHeaderCell[][] = [];
  const groupCells: ExportHeaderResult['groupCells'] = [];

  const writeGroups = headers === true;
  const groupRowCount = writeGroups
    ? chains.reduce((max, chain) => Math.max(max, chain.length), 0)
    : 0;

  if (writeGroups && groupRowCount > 0) {
    const lefts: number[] = [0];
    for (let i = 0; i < count; i++) {
      lefts.push(lefts[i] + (columns[i].width || 0));
    }

    // cellStarts[i]: the first column of the group cell over column i, on
    // the row above the current one
    let cellStarts: number[] = [];

    for (let depth = 0; depth < groupRowCount; depth++) {
      const row: ExportHeaderCell[] = [];
      const rowCellStarts: number[] = [];
      let i = 0;

      while (i < count) {
        const chain = chains[i];
        if (depth >= chain.length) {
          row.push({ value: null, filler: true });
          rowCellStarts.push(-1);
          i++;
          continue;
        }
        const id = chain[depth];
        const currentSection = section(i);
        let j = i + 1;
        while (
          j < count &&
          chains[j][depth] === id &&
          section(j) === currentSection
        ) {
          j++;
        }
        const colSpan = j - i;
        const ids: string[] = [];
        for (let k = i; k < j; k++) {
          ids.push(columns[k].column.id);
          rowCellStarts.push(i);
        }

        const defaultText = getGroupDefault(id);
        let cell: ExportCell = { value: defaultText.value };
        let replaced = false;

        const parentStart = depth === 0 ? -1 : cellStarts[i];
        const columnGroup: InfiniteTableComputedColumnGroup = {
          ...groups[id],
          id,
          uniqueGroupId: [id, ...ids],
          depth,
          columns: ids,
          computedWidth: lefts[j] - lefts[i],
          groupOffset:
            parentStart >= 0 ? lefts[i] - lefts[parentStart] : lefts[i],
        };
        groupCells.push({ depth, column: i, colSpan, columnGroup });

        if (headerFn) {
          const applied = applyHeaderResult(
            cell,
            headerFn({ cell: { ...cell }, columnGroup, depth, colSpan }),
          );
          cell = applied.cell;
          replaced = applied.replaced;
        }
        if (defaultText.fallback && !replaced) {
          reportFallback('group', id);
        }

        const text = exportHeaderTextForm(cell.value);
        for (let k = i; k < j; k++) {
          pathParts[k].push(text);
        }

        const headerCell: ExportHeaderCell = cell;
        if (colSpan > 1) {
          headerCell.colSpan = colSpan;
        }
        row.push(headerCell);
        for (let k = i + 1; k < j; k++) {
          row.push(null);
        }
        i = j;
      }
      headerRows.push(row);
      cellStarts = rowCellStarts;
    }
  } else {
    for (let i = 0; i < count; i++) {
      const chain = chains[i];
      for (let d = 0; d < chain.length; d++) {
        pathParts[i].push(
          exportHeaderTextForm(getGroupDefault(chain[d]).value),
        );
      }
    }
  }

  // the leaf header row
  const names: string[] = [];
  const leafRow: ExportHeaderCell[] = [];
  const leafDepth = groupRowCount;
  const callColumnHeader = headers !== false && !!headerFn;

  for (let i = 0; i < count; i++) {
    const column = columns[i].column;
    const defaultText =
      i === rowLabelsColumnIndex
        ? trimmed(rowLabels as string)
        : columnDefaultText(column, singleReducerPivot);

    let cell: ExportCell = { value: defaultText.value };
    let replaced = false;
    if (callColumnHeader) {
      const applied = applyHeaderResult(
        cell,
        headerFn!({ cell: { ...cell }, column, depth: leafDepth, colSpan: 1 }),
      );
      cell = applied.cell;
      replaced = applied.replaced;
    }
    if (defaultText.fallback && !replaced && headers !== false) {
      reportFallback('column', column.id);
    }

    // a style returned for the column header cell belongs to the whole box,
    // so the fillers above it carry it too
    if (cell.style !== undefined) {
      for (let d = 0; d < headerRows.length; d++) {
        const above = headerRows[d][i];
        if (above && above.filler) {
          above.style = cell.style;
        }
      }
    }

    names.push(exportHeaderTextForm(cell.value));
    leafRow.push(cell);
  }

  if (headers !== false) {
    headerRows.push(leafRow);
  }

  const paths = names.map((name, i) => {
    const parts = pathParts[i];
    let path = '';
    for (let p = 0; p <= parts.length; p++) {
      const part = p < parts.length ? parts[p] : name;
      if (part !== '') {
        path = path ? path + ' / ' + part : part;
      }
    }
    return path;
  });

  let csvHeader: string[];
  if (headers === false) {
    csvHeader = [];
  } else if (headers === 'leaf') {
    csvHeader = names;
  } else if (isPivot) {
    csvHeader = paths;
  } else {
    const nameCounts: Record<string, number> = {};
    names.forEach((name) => {
      nameCounts[name] = hasOwn(nameCounts, name) ? nameCounts[name] + 1 : 1;
    });
    csvHeader = names.map((name, i) =>
      nameCounts[name] > 1 ? paths[i] : name,
    );
  }

  return {
    headerRows: headers === false ? [] : headerRows,
    frozenColumns,
    names,
    paths,
    csvHeader,
    groupCells: headers === true ? groupCells : [],
  };
}
