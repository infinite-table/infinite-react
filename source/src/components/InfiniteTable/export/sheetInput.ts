import { formatLocalDate } from './csv';
import type {
  ExcelSheet,
  ExcelSheetColumn,
  ExportCell,
  ExportHeaderCell,
} from './types';

export type NormalizedSheetRow = {
  kind: 'row' | 'group';
  level: number;
  collapsed: boolean;
  cells: ExportCell[];
};

function isCellObject(value: unknown): value is ExportCell {
  return (
    value !== null && typeof value === 'object' && !(value instanceof Date)
  );
}

/**
 * A row of sheet input in one shape: an ExportRow, an array of cells, or an
 * array of plain values.
 */
export function normalizeSheetRow(row: unknown): NormalizedSheetRow {
  if (Array.isArray(row)) {
    return {
      kind: 'row',
      level: 0,
      collapsed: false,
      cells: row.map((v) => (isCellObject(v) ? v : { value: v as any })),
    };
  }
  if (row && typeof row === 'object' && Array.isArray((row as any).cells)) {
    const r = row as {
      kind?: 'row' | 'group';
      level?: number;
      collapsed?: boolean;
      cells: unknown[];
    };
    return {
      kind: r.kind === 'group' ? 'group' : 'row',
      level:
        typeof r.level === 'number' && r.level > 0 ? Math.floor(r.level) : 0,
      collapsed: !!r.collapsed,
      cells: r.cells.map((v) => (isCellObject(v) ? v : { value: v as any })),
    };
  }
  return { kind: 'row', level: 0, collapsed: false, cells: [] };
}

/**
 * The text form of a header value: a string as is, a number or boolean through
 * String(), a Date as local YYYY-MM-DD (with the time when it has one).
 */
export function headerText(value: unknown): string {
  if (value == null) {
    return '';
  }
  if (value instanceof Date) {
    if (isNaN(value.getTime())) {
      return '';
    }
    const withTime =
      value.getHours() !== 0 ||
      value.getMinutes() !== 0 ||
      value.getSeconds() !== 0 ||
      value.getMilliseconds() !== 0;
    return formatLocalDate(value, withTime);
  }
  return String(value);
}

export type PreparedSheet = {
  columns: ExcelSheetColumn[] | undefined;
  columnCount: number;
  headerRows: ExportHeaderCell[][];
  /**
   * The rows, normalized; the first one may have been read already to count
   * the columns.
   */
  rows: Iterable<NormalizedSheetRow>;
};

/**
 * Reads the shape of a sheet: how many columns it has, and its header rows
 * (one from columns[].header unless headerRows is given).
 */
export function prepareSheet(sheet: ExcelSheet): PreparedSheet {
  const columns = sheet.columns;
  const headerRows: ExportHeaderCell[][] =
    sheet.headerRows !== undefined
      ? sheet.headerRows
      : columns && columns.length
      ? [columns.map((c) => ({ value: c.header }))]
      : [];

  const source = sheet.rows ?? [];
  const iterator = source[Symbol.iterator]();
  let first = iterator.next();
  let firstRow: NormalizedSheetRow | undefined = first.done
    ? undefined
    : normalizeSheetRow(first.value);

  const columnCount = columns
    ? columns.length
    : headerRows.length
    ? headerRows[0].length
    : firstRow
    ? firstRow.cells.length
    : 0;

  let consumed = false;
  const rows: Iterable<NormalizedSheetRow> = {
    [Symbol.iterator]() {
      // the first pass reuses the iterator read above; later passes start over
      if (!consumed) {
        consumed = true;
        let pendingFirst = firstRow;
        let finished = !!first.done;
        return {
          next(): IteratorResult<NormalizedSheetRow> {
            if (pendingFirst) {
              const value = pendingFirst;
              pendingFirst = undefined;
              return { done: false, value };
            }
            if (finished) {
              return { done: true, value: undefined as any };
            }
            const next = iterator.next();
            if (next.done) {
              finished = true;
              return { done: true, value: undefined as any };
            }
            return { done: false, value: normalizeSheetRow(next.value) };
          },
        };
      }
      const again = source[Symbol.iterator]();
      return {
        next(): IteratorResult<NormalizedSheetRow> {
          const next = again.next();
          return next.done
            ? { done: true, value: undefined as any }
            : { done: false, value: normalizeSheetRow(next.value) };
        },
      };
    },
  };

  return { columns, columnCount, headerRows, rows };
}
