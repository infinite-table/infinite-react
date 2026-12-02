// Cell references and ranges, the header grid (spans, fillers and the box
// each header cell belongs to), and the checks of sheet input (EXPORT008).

import type { ExportHeaderCell } from '../../components/InfiniteTable/export/types';
import { createExportError } from './errors';
import type { XlsxSheet } from './types';

export const MAX_ROWS = 1048576;
export const MAX_COLUMNS = 16384;

/**
 * A rectangle of cells, 0-based and inclusive.
 */
export type CellRange = { r1: number; c1: number; r2: number; c2: number };

/**
 * 0 → 'A', 25 → 'Z', 26 → 'AA'.
 */
export function columnName(index: number): string {
  let name = '';
  let n = index + 1;
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = (n - rest - 1) / 26;
  }
  return name;
}

/**
 * 'A' → 0, 'XFD' → 16383.
 */
export function columnIndex(name: string): number {
  let n = 0;
  for (let i = 0; i < name.length; i++) {
    n = n * 26 + (name.charCodeAt(i) - 64);
  }
  return n - 1;
}

export function cellRef(row: number, column: number): string {
  return columnName(column) + (row + 1);
}

export function rangeRef(range: CellRange): string {
  return cellRef(range.r1, range.c1) + ':' + cellRef(range.r2, range.c2);
}

const RANGE_REF =
  /^([A-Z]{1,3})([1-9][0-9]{0,6}):([A-Z]{1,3})([1-9][0-9]{0,6})$/;

/**
 * Reads 'A1:C2'. null when it isn't such a range, is past XFD1048576, or
 * its second cell is above or left of its first.
 */
export function parseRangeRef(ref: unknown): CellRange | null {
  if (typeof ref !== 'string') {
    return null;
  }
  const match = RANGE_REF.exec(ref);
  if (!match) {
    return null;
  }
  const range = {
    c1: columnIndex(match[1]),
    r1: Number(match[2]) - 1,
    c2: columnIndex(match[3]),
    r2: Number(match[4]) - 1,
  };
  if (
    range.c1 >= MAX_COLUMNS ||
    range.c2 >= MAX_COLUMNS ||
    range.r1 >= MAX_ROWS ||
    range.r2 >= MAX_ROWS ||
    range.r2 < range.r1 ||
    range.c2 < range.c1
  ) {
    return null;
  }
  return range;
}

/**
 * The first two ranges found to share a cell, as indexes into `ranges`, or
 * null. The ranges are sorted by first row and swept; a segment tree over
 * the columns keeps the lowest row reached by the ranges seen so far. That
 * costs n log n in the number of ranges and never lists their cells.
 */
export function findIntersection(ranges: CellRange[]): [number, number] | null {
  if (ranges.length < 2) {
    return null;
  }
  const order = ranges.map((_, index) => index);
  order.sort(
    (a, b) => ranges[a].r1 - ranges[b].r1 || ranges[a].c1 - ranges[b].c1,
  );
  let maxColumn = 0;
  for (const range of ranges) {
    maxColumn = Math.max(maxColumn, range.c2);
  }
  let size = 1;
  while (size <= maxColumn) {
    size *= 2;
  }
  // best: the lowest row of any range touching a column of the node.
  // tag: the lowest row of the ranges that cover the node's whole span.
  const best = new Int32Array(2 * size).fill(-1);
  const bestIndex = new Int32Array(2 * size).fill(-1);
  const tag = new Int32Array(2 * size).fill(-1);
  const tagIndex = new Int32Array(2 * size).fill(-1);
  let foundRow = -1;
  let foundIndex = -1;

  const query = (
    node: number,
    lo: number,
    hi: number,
    l: number,
    r: number,
  ) => {
    if (r < lo || hi < l) {
      return;
    }
    if (tag[node] > foundRow) {
      foundRow = tag[node];
      foundIndex = tagIndex[node];
    }
    if (l <= lo && hi <= r) {
      if (best[node] > foundRow) {
        foundRow = best[node];
        foundIndex = bestIndex[node];
      }
      return;
    }
    const mid = (lo + hi) >> 1;
    query(2 * node, lo, mid, l, r);
    query(2 * node + 1, mid + 1, hi, l, r);
  };
  const update = (
    node: number,
    lo: number,
    hi: number,
    l: number,
    r: number,
    row: number,
    index: number,
  ) => {
    if (r < lo || hi < l) {
      return;
    }
    if (row > best[node]) {
      best[node] = row;
      bestIndex[node] = index;
    }
    if (l <= lo && hi <= r) {
      if (row > tag[node]) {
        tag[node] = row;
        tagIndex[node] = index;
      }
      return;
    }
    const mid = (lo + hi) >> 1;
    update(2 * node, lo, mid, l, r, row, index);
    update(2 * node + 1, mid + 1, hi, l, r, row, index);
  };

  for (const index of order) {
    const range = ranges[index];
    foundRow = -1;
    foundIndex = -1;
    query(1, 0, size - 1, range.c1, range.c2);
    if (foundRow >= range.r1) {
      return [foundIndex, index];
    }
    update(1, 0, size - 1, range.c1, range.c2, range.r2, index);
  }
  return null;
}

// ---------------------------------------------------------------- header grid

/**
 * Covered by a span: written with the style of the span's first cell.
 */
export const ROLE_COVERED = 0;
/**
 * The only header row: bold and filled, no border.
 */
export const ROLE_HEADER = 1;
/**
 * With group header rows: a cell that is a box of its own (four sides).
 */
export const ROLE_FULL = 2;
/**
 * The top filler of a column header box (top, left, right).
 */
export const ROLE_TOP = 3;
/**
 * A filler between the top and the bottom of a box (left, right).
 */
export const ROLE_MIDDLE = 4;
/**
 * The entry under the fillers of a box (left, right, bottom).
 */
export const ROLE_BOTTOM = 5;

export type HeaderLayout = {
  /**
   * The role of each position, row by row (rows × columns).
   */
  roles: Uint8Array;
  /**
   * The spans of more than one cell.
   */
  spans: CellRange[];
};

function spanOf(value: unknown): number {
  return typeof value === 'number' && value > 1 ? Math.floor(value) : 1;
}

/**
 * The role of every header position and the merges of the spans. Never
 * throws: input that `validateSheetInput` would reject is laid out as well
 * as it can be.
 */
export function layoutHeader(
  headerRows: ExportHeaderCell[][],
  columnCount: number,
): HeaderLayout {
  const height = headerRows.length;
  const roles = new Uint8Array(height * columnCount).fill(
    height > 1 ? ROLE_FULL : ROLE_HEADER,
  );
  const covered = new Uint8Array(height * columnCount);
  const spans: CellRange[] = [];

  for (let r = 0; r < height; r++) {
    const row = headerRows[r] || [];
    for (let c = 0; c < columnCount; c++) {
      const position = r * columnCount + c;
      if (covered[position]) {
        roles[position] = ROLE_COVERED;
        continue;
      }
      const entry = row[c];
      if (!entry) {
        continue;
      }
      const colSpan = Math.min(spanOf(entry.colSpan), columnCount - c);
      const rowSpan = Math.min(spanOf(entry.rowSpan), height - r);
      if (colSpan > 1 || rowSpan > 1) {
        spans.push({ r1: r, c1: c, r2: r + rowSpan - 1, c2: c + colSpan - 1 });
        for (let rr = r; rr < r + rowSpan; rr++) {
          for (let cc = c; cc < c + colSpan; cc++) {
            if (rr !== r || cc !== c) {
              covered[rr * columnCount + cc] = 1;
            }
          }
        }
      }
    }
  }

  if (height > 1) {
    // a filler and the entries below it, down to the first entry without
    // the flag, are drawn as one box
    for (let c = 0; c < columnCount; c++) {
      let r = 0;
      while (r < height) {
        const position = r * columnCount + c;
        const entry = covered[position] ? null : (headerRows[r] || [])[c];
        if (!entry || !entry.filler) {
          r++;
          continue;
        }
        let k = r;
        while (k < height) {
          const below = covered[k * columnCount + c]
            ? null
            : (headerRows[k] || [])[c];
          if (!below || !below.filler) {
            break;
          }
          roles[k * columnCount + c] = k === r ? ROLE_TOP : ROLE_MIDDLE;
          k++;
        }
        if (k < height && !covered[k * columnCount + c]) {
          roles[k * columnCount + c] = ROLE_BOTTOM;
        }
        r = k + 1;
      }
    }
  }
  return { roles, spans };
}

// ---------------------------------------------------------------- EXPORT008

function headerCellName(row: number, column: number) {
  return (
    'header row ' +
    (row + 1) +
    ', column ' +
    (column + 1) +
    ' (' +
    cellRef(row, column) +
    ')'
  );
}

function isEmptyValue(value: unknown) {
  return value === null || value === undefined || value === '';
}

/**
 * Checks sheet input before anything is written, and throws EXPORT008 for
 * header rows or merges the writer can't write:
 * - a header row whose length differs from the number of columns;
 * - a colSpan / rowSpan that isn't a whole number of 1 or more, runs past
 *   the last column or header row, or covers a non-null entry or another span;
 * - a filler with a value or a span, on the last header row, or directly
 *   above an entry covered by a span;
 * - a merges entry that isn't a range such as 'A1:C2' inside XFD1048576 with
 *   its second cell below and right of its first;
 * - a merges entry that shares a cell with another one or with a header span.
 */
export function validateSheetInput(sheet: XlsxSheet, sheetName: string): void {
  const fail = (message: string): never => {
    throw createExportError(
      'EXPORT008',
      'Sheet "' + sheetName + '" can\'t be written: ' + message + '.',
    );
  };
  const columnCount = sheet.columns.length;
  const headerRows = sheet.headerRows || [];
  const height = headerRows.length;

  for (let r = 0; r < height; r++) {
    const row = headerRows[r];
    if (!Array.isArray(row)) {
      fail('header row ' + (r + 1) + ' is not an array');
    }
    if (row.length !== columnCount) {
      fail(
        'header row ' +
          (r + 1) +
          ' has ' +
          row.length +
          ' entries, but the sheet has ' +
          columnCount +
          ' columns',
      );
    }
  }

  // which span covers each position (its first cell's position + 1)
  const covered = new Int32Array(height * columnCount);
  const spans: CellRange[] = [];
  for (let r = 0; r < height; r++) {
    const row = headerRows[r];
    for (let c = 0; c < columnCount; c++) {
      const position = r * columnCount + c;
      const entry = row[c];
      if (covered[position]) {
        if (entry !== null && entry !== undefined) {
          const owner = covered[position] - 1;
          fail(
            'the span at ' +
              headerCellName(
                Math.floor(owner / columnCount),
                owner % columnCount,
              ) +
              ' covers ' +
              headerCellName(r, c) +
              ', which is not null',
          );
        }
        continue;
      }
      if (entry === null || entry === undefined) {
        continue;
      }
      if (typeof entry !== 'object') {
        fail(headerCellName(r, c) + ' is not a header cell object or null');
      }
      for (const key of ['colSpan', 'rowSpan'] as const) {
        const value = entry[key];
        if (
          value !== undefined &&
          !(Number.isInteger(value) && (value as number) >= 1)
        ) {
          fail(
            headerCellName(r, c) +
              ' has ' +
              key +
              ' ' +
              String(value) +
              ', not a whole number of 1 or more',
          );
        }
      }
      const colSpan = entry.colSpan ?? 1;
      const rowSpan = entry.rowSpan ?? 1;
      if (entry.filler) {
        if (!isEmptyValue(entry.value)) {
          fail(headerCellName(r, c) + ' is a filler with a value');
        }
        if (colSpan !== 1 || rowSpan !== 1) {
          fail(headerCellName(r, c) + ' is a filler with a span');
        }
        if (r === height - 1) {
          fail(headerCellName(r, c) + ' is a filler on the last header row');
        }
      }
      if (c + colSpan > columnCount) {
        fail(
          headerCellName(r, c) +
            ' has colSpan ' +
            colSpan +
            ', past the last column',
        );
      }
      if (r + rowSpan > height) {
        fail(
          headerCellName(r, c) +
            ' has rowSpan ' +
            rowSpan +
            ', past the last header row',
        );
      }
      if (colSpan > 1 || rowSpan > 1) {
        spans.push({ r1: r, c1: c, r2: r + rowSpan - 1, c2: c + colSpan - 1 });
        for (let rr = r; rr < r + rowSpan; rr++) {
          for (let cc = c; cc < c + colSpan; cc++) {
            if (rr === r && cc === c) {
              continue;
            }
            const target = rr * columnCount + cc;
            if (covered[target]) {
              const owner = covered[target] - 1;
              fail(
                'the spans at ' +
                  headerCellName(
                    Math.floor(owner / columnCount),
                    owner % columnCount,
                  ) +
                  ' and ' +
                  headerCellName(r, c) +
                  ' cover the same cell',
              );
            }
            const coveredEntry = headerRows[rr][cc];
            if (coveredEntry !== null && coveredEntry !== undefined) {
              fail(
                'the span at ' +
                  headerCellName(r, c) +
                  ' covers ' +
                  headerCellName(rr, cc) +
                  ', which is not null',
              );
            }
            covered[target] = position + 1;
          }
        }
      }
    }
  }
  for (let r = 0; r < height - 1; r++) {
    for (let c = 0; c < columnCount; c++) {
      const entry = covered[r * columnCount + c] ? null : headerRows[r][c];
      if (entry && entry.filler && covered[(r + 1) * columnCount + c]) {
        fail(
          headerCellName(r, c) +
            ' is a filler above an entry covered by a span',
        );
      }
    }
  }

  const merges = sheet.merges || [];
  const ranges: CellRange[] = spans.slice();
  const labels: string[] = spans.map(
    (span) => 'the header span ' + rangeRef(span),
  );
  for (const merge of merges) {
    const range = parseRangeRef(merge);
    if (!range) {
      fail(
        'the merges entry ' +
          JSON.stringify(merge) +
          " isn't a range such as 'A1:C2' inside XFD1048576, written top-left cell first",
      );
    }
    ranges.push(range as CellRange);
    labels.push("the merges entry '" + merge + "'");
  }
  const intersection = findIntersection(ranges);
  if (intersection) {
    const [a, b] = intersection;
    fail(
      labels[Math.min(a, b)] +
        ' and ' +
        labels[Math.max(a, b)] +
        ' share cells',
    );
  }
}
