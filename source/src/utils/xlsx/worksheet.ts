// Writes one worksheet part. Rows are streamed: the iterator is read one row
// at a time (the first 1,000 are buffered to choose the date format of each
// column), each row's XML goes to the zip entry, and the elements that come
// before <sheetData> but depend on the rows (the dimension, the outline
// depth) are put in front of the streamed bytes when the entry is closed.

import type {
  ExportCellStyle,
  ExportHeaderCell,
  ExportWarningCode,
} from '../../components/InfiniteTable/export/types';
import {
  dateHasTime,
  DATE_FORMAT_ID,
  DATE_TIME_FORMAT_ID,
  isDateInExcelRange,
  isInvalidDate,
  toExcelSerial,
} from './dates';
import { createExportError } from './errors';
import {
  cutCellText,
  escapeCellText,
  escapeXmlAttribute,
  textElement,
} from './escape';
import {
  CellRange,
  columnName,
  layoutHeader,
  MAX_ROWS,
  parseRangeRef,
  rangeRef,
  ROLE_BOTTOM,
  ROLE_COVERED,
  ROLE_FULL,
  ROLE_HEADER,
  ROLE_MIDDLE,
  ROLE_TOP,
} from './header';
import { isValidFormatCode } from './numfmt';
import { quoteSheetName } from './sheetNames';
import {
  BOLD_LOOK,
  HEADER_BOX_BOTTOM,
  HEADER_BOX_FULL,
  HEADER_BOX_MIDDLE,
  HEADER_BOX_TOP,
  HEADER_LOOK,
  mapCssStyle,
  StyleRegistry,
  withoutEdges,
} from './styles';
import type { XlsxCell, XlsxRow, XlsxSheet } from './types';
import {
  createEncodedCellValue,
  encodeCellValue,
  EncodedCellValue,
} from './values';
import type { ZipEntryWriter } from './zip';
import type { Yielder } from './yield';

const MAX_LINKS = 65530;
const MAX_LINK_LENGTH = 2079;
const MAX_OUTLINE_LEVEL = 7;
const DATE_SAMPLE_ROWS = 1000;
// characters a relationship target (an xsd:anyURI) can't hold as they are:
// spaces, non-ASCII, a few ASCII symbols, and a % that starts no escape
const LINK_UNSAFE =
  /[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\x21-\x7E]|["<>\\^`{|}]|%(?![0-9A-Fa-f]{2})/g;

/**
 * Distinct strings, written once in sharedStrings.xml and referenced by
 * index. Past the cap, new strings are written inline in the cell.
 */
export class SharedStrings {
  private indexes = new Map<string, number>();
  list: string[] = [];
  references = 0;
  private cap: number;

  constructor(cap: number) {
    this.cap = cap;
  }

  /**
   * The string's index, or -1 when it must be written inline.
   */
  indexOf(text: string): number {
    let index = this.indexes.get(text);
    if (index === undefined) {
      if (this.list.length >= this.cap) {
        return -1;
      }
      index = this.list.length;
      this.list.push(text);
      this.indexes.set(text, index);
    }
    this.references++;
    return index;
  }
}

export type CollectedWarning = {
  code: ExportWarningCode;
  count: number;
  columnId?: string;
};

export type WorkbookContext = {
  styles: StyleRegistry;
  strings: SharedStrings;
  yielder: Yielder;
  warnings: CollectedWarning[];
  /**
   * Format code → number format id, or -1 for a code Excel can't read.
   */
  formats: Map<string, number>;
};

export type WorksheetResult = {
  /**
   * The AutoFilter range as an absolute, quoted reference, for the
   * workbook's hidden _xlnm._FilterDatabase name.
   */
  filterDatabase: string | null;
  /**
   * External hyperlink relationships of the sheet.
   */
  links: { id: string; target: string }[];
  /**
   * The rows written, header rows included.
   */
  rowCount: number;
};

function encodeLinkTarget(target: string): string {
  return target.replace(LINK_UNSAFE, (char) => {
    if (
      char.length === 1 &&
      char.charCodeAt(0) >= 0xd800 &&
      char.charCodeAt(0) <= 0xdfff
    ) {
      return '%EF%BF%BD';
    }
    return encodeURIComponent(char);
  });
}

function formatId(ctx: WorkbookContext, code: unknown): number {
  if (typeof code !== 'string') {
    return -1;
  }
  let id = ctx.formats.get(code);
  if (id === undefined) {
    id = isValidFormatCode(code) ? ctx.styles.numFmtFor(code) : -1;
    ctx.formats.set(code, id);
  }
  return id;
}

function headerLookFor(role: number): ExportCellStyle {
  switch (role) {
    case ROLE_FULL:
      return HEADER_BOX_FULL;
    case ROLE_TOP:
      return HEADER_BOX_TOP;
    case ROLE_MIDDLE:
      return HEADER_BOX_MIDDLE;
    case ROLE_BOTTOM:
      return HEADER_BOX_BOTTOM;
    default:
      return HEADER_LOOK;
  }
}

/**
 * Pixels to Excel's column width for Calibri 11 (7 px per digit).
 */
export function pixelsToColumnWidth(px: number): number {
  const width = Math.trunc((px / 7) * 256) / 256;
  return width < 0 ? 0 : width > 255 ? 255 : width;
}

type ActiveMerge = { range: CellRange; xf: number };

export async function writeWorksheet(
  ctx: WorkbookContext,
  entry: ZipEntryWriter,
  sheet: XlsxSheet,
  sheetIndex: number,
  sheetName: string,
): Promise<WorksheetResult> {
  const { styles, strings, yielder } = ctx;
  const columns = sheet.columns;
  const columnCount = columns.length;
  const headerRows: ExportHeaderCell[][] = sheet.headerRows || [];
  const headerCount = headerRows.length;
  const outline = !!sheet.outline;
  const letters: string[] = new Array(columnCount);
  for (let c = 0; c < columnCount; c++) {
    letters[c] = columnName(c);
  }
  if (headerCount > MAX_ROWS) {
    throw rowLimitError(sheetName);
  }

  // ------------------------------------------------------------ warnings
  const counts = new Map<string, number>();
  const warn = (code: ExportWarningCode, column: number) => {
    const key = code + ' ' + column;
    counts.set(key, (counts.get(key) || 0) + 1);
  };

  // ------------------------------------------------------------ styles
  // registered up front, in this order, so the header formats get the same
  // ids in every file
  const plainStyle = (style: ExportCellStyle) => {
    const entry = styles.styleFor(style);
    return entry.id;
  };
  const headerStyleIds: number[] = [];
  if (headerCount) {
    headerStyleIds[ROLE_HEADER] = plainStyle(HEADER_LOOK);
    styles.xfFor(headerStyleIds[ROLE_HEADER], 0, 0);
    if (headerCount > 1) {
      for (const role of [ROLE_FULL, ROLE_TOP, ROLE_MIDDLE, ROLE_BOTTOM]) {
        headerStyleIds[role] = plainStyle(headerLookFor(role));
        styles.xfFor(headerStyleIds[role], 0, 0);
      }
    }
  }
  const boldStyleId = plainStyle(BOLD_LOOK);

  const userStyle = (style: ExportCellStyle, column: number): number => {
    const entry = styles.styleFor(style);
    if (entry.dropped) {
      warn('styles-dropped', column);
    }
    return entry.id;
  };
  const headerUserStyle = (
    style: ExportCellStyle,
    role: number,
    column: number,
  ) => {
    if (role !== ROLE_TOP && role !== ROLE_MIDDLE && role !== ROLE_BOTTOM) {
      return userStyle(style, column);
    }
    // inside a box the inner edges are never drawn
    const mapped = withoutEdges(
      mapCssStyle(style),
      role === ROLE_MIDDLE || role === ROLE_BOTTOM,
      role === ROLE_TOP || role === ROLE_MIDDLE,
    );
    const id = styles.styleForMapped(mapped);
    if (mapped.dropped || id < 0) {
      warn('styles-dropped', column);
    }
    return id < 0 ? 0 : id;
  };

  // ------------------------------------------------------------ formats
  const columnFormats = new Int32Array(columnCount);
  for (let c = 0; c < columnCount; c++) {
    const code = columns[c].numberFormat;
    columnFormats[c] =
      code === undefined || code === null || code === ''
        ? 0
        : formatId(ctx, code);
  }
  // per column: 0 undecided, else the date format of its Date cells that
  // have no format of their own
  const dateFormats = new Int32Array(columnCount);

  const explicitFormat = (
    cell: XlsxCell,
    column: number,
    valueKind: string,
  ): number => {
    const own = cell.numberFormat;
    if (own !== undefined && own !== null && own !== '') {
      const id = formatId(ctx, own);
      if (id > 0) {
        return id;
      }
    }
    if (
      valueKind === 'number' ||
      valueKind === 'date' ||
      (valueKind === 'empty' && cell.formula)
    ) {
      const id = columnFormats[column];
      if (id > 0) {
        return id;
      }
    }
    return 0;
  };

  // ------------------------------------------------------------ merges
  const layout = layoutHeader(headerRows, columnCount);
  const merges: CellRange[] = layout.spans.slice();
  for (const merge of sheet.merges || []) {
    const range = parseRangeRef(merge);
    if (range && (range.r1 !== range.r2 || range.c1 !== range.c2)) {
      merges.push(range);
    }
  }
  const lastHeaderRow = headerCount - 1;
  let leafRowMerged = false;
  for (const range of merges) {
    if (headerCount && range.r1 <= lastHeaderRow && range.r2 >= lastHeaderRow) {
      leafRowMerged = true;
    }
  }
  const pendingMerges: ActiveMerge[] = merges
    .slice()
    .sort((a, b) => a.r1 - b.r1 || a.c1 - b.c1)
    .map((range) => ({ range, xf: 0 }));
  let nextMerge = 0;
  let active: ActiveMerge[] = [];
  // for the current row: which merge covers a column (index + 1), and
  // whether the column is a merge's first cell
  const coveredBy = new Int32Array(columnCount);
  const coveredRow = new Int32Array(columnCount).fill(-1);
  const firstOf = new Int32Array(columnCount);
  const firstRow = new Int32Array(columnCount).fill(-1);

  const enterRow = (row: number): boolean => {
    while (
      nextMerge < pendingMerges.length &&
      pendingMerges[nextMerge].range.r1 <= row
    ) {
      active.push(pendingMerges[nextMerge++]);
    }
    if (!active.length) {
      return false;
    }
    active = active.filter((merge) => merge.range.r2 >= row);
    for (let i = 0; i < active.length; i++) {
      const range = active[i].range;
      const end = Math.min(range.c2, columnCount - 1);
      for (let c = range.c1; c <= end; c++) {
        if (row === range.r1 && c === range.c1) {
          firstOf[c] = i;
          firstRow[c] = row;
        } else {
          coveredBy[c] = i;
          coveredRow[c] = row;
        }
      }
    }
    return active.length > 0;
  };

  // ------------------------------------------------------------ links
  const linkIds = new Map<string, string>();
  const links: { id: string; target: string }[] = [];
  const hyperlinks: string[] = [];

  // ------------------------------------------------------------ cells
  const value: EncodedCellValue = createEncodedCellValue();

  // the cell format of the last cell written, which a merge's covered
  // cells take
  let lastXf = 0;

  const writeCell = (
    cell: XlsxCell,
    column: number,
    rowNumber: number,
    styleId: number,
    header: boolean,
  ): string => {
    const ref = letters[column] + rowNumber;
    encodeCellValue(cell.value, value);
    if (value.dropped) {
      warn('value-dropped', column);
    }
    if (value.digitsCut) {
      warn('digits-cut', column);
    }
    let kind = value.kind;
    let text = value.text;
    const hasFormula =
      cell.formula !== undefined &&
      cell.formula !== null &&
      cell.formula !== '';

    const link = cell.link;
    if (link !== undefined && link !== null && link !== '') {
      const target = String(link);
      if (target.length > MAX_LINK_LENGTH || hyperlinks.length >= MAX_LINKS) {
        warn('links-dropped', column);
      } else if (target.charAt(0) === '#') {
        hyperlinks.push(
          '<hyperlink ref="' +
            ref +
            '" location="' +
            escapeXmlAttribute(target.slice(1)) +
            '"/>',
        );
      } else {
        let id = linkIds.get(target);
        if (id === undefined) {
          id = 'rId' + (links.length + 1);
          linkIds.set(target, id);
          links.push({ id, target: encodeLinkTarget(target) });
        }
        hyperlinks.push('<hyperlink ref="' + ref + '" r:id="' + id + '"/>');
      }
      if (kind === 'empty' && !hasFormula) {
        // a link with no text shows its target
        kind = 'text';
        text = target;
      }
    }

    // the number format: the cell's own, else (for numbers and dates) the
    // column's, else for a Date the date default. A code Excel can't read is
    // left out and the next one applies.
    let numFmtId = 0;
    const own = cell.numberFormat;
    if (own !== undefined && own !== null && own !== '') {
      const id = formatId(ctx, own);
      if (id > 0) {
        numFmtId = id;
      } else {
        warn('format-dropped', column);
      }
    }
    if (
      !numFmtId &&
      (kind === 'number' || kind === 'date' || (kind === 'empty' && hasFormula))
    ) {
      const id = columnFormats[column];
      if (id > 0) {
        numFmtId = id;
      } else if (id < 0) {
        warn('format-dropped', column);
      }
    }
    if (!numFmtId && kind === 'date') {
      const date = value.date as Date;
      if (header) {
        numFmtId = dateHasTime(date) ? DATE_TIME_FORMAT_ID : DATE_FORMAT_ID;
      } else {
        if (!dateFormats[column]) {
          dateFormats[column] = dateHasTime(date)
            ? DATE_TIME_FORMAT_ID
            : DATE_FORMAT_ID;
        }
        numFmtId = dateFormats[column];
      }
    }

    let xf = styles.xfFor(styleId, numFmtId, cell.indent || 0);
    if (xf < 0) {
      warn('styles-dropped', column);
      xf = styles.xfFor(0, numFmtId, 0);
    }
    lastXf = xf;
    const start = '<c r="' + ref + '"' + (xf ? ' s="' + xf + '"' : '');

    let formula = '';
    if (hasFormula) {
      let f = String(cell.formula);
      if (f.charAt(0) === '=') {
        f = f.slice(1);
      }
      formula = '<f>' + escapeCellText(f) + '</f>';
    }

    switch (kind) {
      case 'number':
        return (
          start + '>' + formula + '<v>' + String(value.number) + '</v></c>'
        );
      case 'date':
        return (
          start +
          '>' +
          formula +
          '<v>' +
          String(toExcelSerial(value.date as Date)) +
          '</v></c>'
        );
      case 'boolean':
        return start + ' t="b">' + formula + '<v>' + value.number + '</v></c>';
      case 'text': {
        const cut = cutCellText(text);
        if (cut !== text) {
          warn('text-cut', column);
        }
        if (formula) {
          return (
            start +
            ' t="str">' +
            formula +
            '<v>' +
            escapeCellText(cut) +
            '</v></c>'
          );
        }
        const index = strings.indexOf(cut);
        if (index >= 0) {
          return start + ' t="s"><v>' + index + '</v></c>';
        }
        return start + ' t="inlineStr"><is>' + textElement(cut) + '</is></c>';
      }
      default:
        if (formula) {
          return start + '>' + formula + '</c>';
        }
        return xf || header ? start + '/>' : '';
    }
  };

  // ------------------------------------------------------------ rows
  let maxLevel = 0;
  let hasGroupRow = false;
  let hasNestedRow = false;
  let rowCount = headerCount;
  let lastFilterRow = headerCount;

  const writeHeaderRow = (r: number): string => {
    const rowNumber = r + 1;
    enterRow(r);
    const row = headerRows[r] || [];
    let xml = '<row r="' + rowNumber + '">';
    for (let c = 0; c < columnCount; c++) {
      const role = layout.roles[r * columnCount + c];
      if (role === ROLE_COVERED || coveredRow[c] === r) {
        const merge = coveredRow[c] === r ? active[coveredBy[c]] : undefined;
        const xf = merge ? merge.xf : 0;
        xml +=
          '<c r="' +
          letters[c] +
          rowNumber +
          '"' +
          (xf ? ' s="' + xf + '"' : '') +
          '/>';
        continue;
      }
      const entry = (row[c] || EMPTY_HEADER_CELL) as XlsxCell;
      const style = entry.style;
      const styleId =
        style === undefined
          ? headerStyleIds[role]
          : style === null
          ? 0
          : headerUserStyle(style, role, c);
      xml += writeCell(entry, c, rowNumber, styleId, true);
      if (firstRow[c] === r) {
        active[firstOf[c]].xf = lastXf;
      }
    }
    return xml + '</row>';
  };

  const writeBodyRow = (row: XlsxRow, r: number): string => {
    const rowNumber = r + 1;
    const merged = enterRow(r);
    const kind = row.kind;
    let attributes = '';
    if (kind === 'group') {
      hasGroupRow = true;
    }
    if (kind !== 'grandTotal') {
      lastFilterRow = rowNumber;
    }
    if (outline) {
      let level = row.level || 0;
      level =
        level < 0
          ? 0
          : level > MAX_OUTLINE_LEVEL
          ? MAX_OUTLINE_LEVEL
          : Math.floor(level);
      if (level > 0) {
        hasNestedRow = true;
        attributes += ' outlineLevel="' + level + '"';
        if (level > maxLevel) {
          maxLevel = level;
        }
      }
      // A collapsed group is written as its hidden rows alone. The
      // `collapsed` attribute, the marker of the row that shows the +, is
      // left out on purpose: with the group row above its rows
      // (summaryBelow="0"), LibreOffice applies it to the group that ends
      // above the marked row, and Google Sheets, for a nested group, to the
      // whole parent group. Both then hide rows that should show. Without it
      // every app hides exactly the hidden rows.
      if (row.hidden) {
        attributes += ' hidden="1"';
      }
    }
    const roleStyle =
      kind === 'grandTotal' || (kind === 'group' && outline) ? boldStyleId : 0;
    const cells = row.cells || [];
    const end = merged ? columnCount : Math.min(cells.length, columnCount);
    let content = '';
    for (let c = 0; c < end; c++) {
      if (merged && coveredRow[c] === r) {
        const merge = active[coveredBy[c]];
        const cell = cells[c];
        if (
          cell &&
          cell.value !== undefined &&
          cell.value !== null &&
          cell.value !== ''
        ) {
          warn('value-dropped', c);
        }
        if (merge.xf) {
          content +=
            '<c r="' + letters[c] + rowNumber + '" s="' + merge.xf + '"/>';
        }
        continue;
      }
      const cell = cells[c];
      if (!cell) {
        if (merged && firstRow[c] === r) {
          active[firstOf[c]].xf = 0;
        }
        continue;
      }
      const style = cell.style;
      const styleId =
        style === undefined
          ? roleStyle
          : style === null
          ? 0
          : userStyle(style, c);
      content += writeCell(cell, c, rowNumber, styleId, false);
      if (merged && firstRow[c] === r) {
        active[firstOf[c]].xf = lastXf;
      }
    }
    if (!content && !attributes) {
      return '';
    }
    return (
      '<row r="' +
      rowNumber +
      '"' +
      attributes +
      (content ? '>' + content + '</row>' : '/>')
    );
  };

  const write = async (xml: string) => {
    if (!xml) {
      return;
    }
    const flushed = entry.write(xml);
    if (flushed) {
      await flushed;
      yielder.check();
    }
  };

  // ------------------------------------------------------------ the walk
  const iterator = sheet.rows[Symbol.iterator]();
  let done = false;
  try {
    const sample: XlsxRow[] = [];
    while (sample.length < DATE_SAMPLE_ROWS) {
      const next = iterator.next();
      if (next.done) {
        done = true;
        break;
      }
      sample.push(next.value);
      if (headerCount + sample.length > MAX_ROWS) {
        throw rowLimitError(sheetName);
      }
      const tick = yielder.tick();
      if (tick) {
        await tick;
      }
    }
    // the date format of each column, from its first 1,000 rows: date and
    // time when any of its Date values has a time, so a column never mixes
    // the two
    for (const row of sample) {
      const cells = row.cells || [];
      const end = Math.min(cells.length, columnCount);
      for (let c = 0; c < end; c++) {
        const cell = cells[c];
        const date = cell && cell.value;
        if (
          !(date instanceof Date) ||
          isInvalidDate(date) ||
          !isDateInExcelRange(date)
        ) {
          continue;
        }
        if (explicitFormat(cell as XlsxCell, c, 'date')) {
          continue;
        }
        if (dateHasTime(date)) {
          dateFormats[c] = DATE_TIME_FORMAT_ID;
        } else if (!dateFormats[c]) {
          dateFormats[c] = DATE_FORMAT_ID;
        }
      }
    }

    for (let r = 0; r < headerCount; r++) {
      await write(writeHeaderRow(r));
    }
    for (let i = 0; i < sample.length; i++) {
      await write(writeBodyRow(sample[i], rowCount));
      sample[i] = EMPTY_ROW;
      rowCount++;
      const tick = yielder.tick();
      if (tick) {
        await tick;
      }
    }
    while (!done) {
      const next = iterator.next();
      if (next.done) {
        done = true;
        break;
      }
      if (rowCount + 1 > MAX_ROWS) {
        throw rowLimitError(sheetName);
      }
      await write(writeBodyRow(next.value, rowCount));
      rowCount++;
      const tick = yielder.tick();
      if (tick) {
        await tick;
      }
    }
  } finally {
    if (!done && typeof iterator.return === 'function') {
      try {
        iterator.return();
      } catch {
        // the original error matters more
      }
    }
  }

  // ------------------------------------------------------------ the tail
  const lastColumn = columnCount ? letters[columnCount - 1] : 'A';
  let tail = '</sheetData>';
  let filterDatabase: string | null = null;
  const autoFilterOption =
    sheet.autoFilter === undefined ? 'auto' : sheet.autoFilter;
  const autoFilter =
    headerCount > 0 &&
    columnCount > 0 &&
    (autoFilterOption === 'auto'
      ? !hasGroupRow && !(outline && hasNestedRow) && !leafRowMerged
      : !!autoFilterOption);
  if (autoFilter) {
    const ref = 'A' + headerCount + ':' + lastColumn + lastFilterRow;
    tail += '<autoFilter ref="' + ref + '"/>';
    filterDatabase =
      quoteSheetName(sheetName) +
      '!$A$' +
      headerCount +
      ':$' +
      lastColumn +
      '$' +
      lastFilterRow;
  }
  if (merges.length) {
    tail += '<mergeCells count="' + merges.length + '">';
    for (const range of merges) {
      tail += '<mergeCell ref="' + rangeRef(range) + '"/>';
    }
    tail += '</mergeCells>';
  }
  if (hyperlinks.length) {
    tail += '<hyperlinks>' + hyperlinks.join('') + '</hyperlinks>';
  }
  if (headerCount && columnCount) {
    tail +=
      '<ignoredErrors><ignoredError sqref="A1:' +
      lastColumn +
      headerCount +
      '" numberStoredAsText="1"/></ignoredErrors>';
  }
  tail += '</worksheet>';
  await write(tail);

  // ------------------------------------------------------------ the head
  const freezeRows = clampInt(
    sheet.freeze ? sheet.freeze.rows : headerCount,
    MAX_ROWS - 1,
  );
  const freezeColumns = clampInt(
    sheet.freeze ? sheet.freeze.columns : 0,
    16383,
  );
  let head =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
  if (outline) {
    head += '<sheetPr><outlinePr summaryBelow="0"/></sheetPr>';
  }
  head +=
    '<dimension ref="' +
    (rowCount && columnCount ? 'A1:' + lastColumn + rowCount : 'A1') +
    '"/>';
  head +=
    '<sheetViews><sheetView workbookViewId="0"' +
    (sheetIndex === 0 ? ' tabSelected="1"' : '');
  head += freezePane(freezeRows, freezeColumns);
  head += '</sheetViews>';
  head +=
    '<sheetFormatPr defaultRowHeight="15"' +
    (maxLevel ? ' outlineLevelRow="' + maxLevel + '"' : '') +
    '/>';
  head += columnsXml(sheet);
  head += '<sheetData>';

  for (const [key, count] of counts) {
    const space = key.indexOf(' ');
    const code = key.slice(0, space) as ExportWarningCode;
    const column = columns[Number(key.slice(space + 1))];
    ctx.warnings.push(
      column && column.id !== undefined
        ? { code, count, columnId: column.id }
        : { code, count },
    );
  }

  await entry.close(head);
  return { filterDatabase, links, rowCount };
}

const EMPTY_HEADER_CELL: XlsxCell = { value: null };
const EMPTY_ROW: XlsxRow = { cells: [] };

function rowLimitError(sheetName: string) {
  return createExportError(
    'EXPORT001',
    'Sheet "' +
      sheetName +
      '" has more rows than Excel holds: 1,048,576, header rows and the Grand Total row included.',
  );
}

function clampInt(value: unknown, max: number): number {
  const number =
    typeof value === 'number' && isFinite(value) ? Math.floor(value) : 0;
  return number < 0 ? 0 : number > max ? max : number;
}

/**
 * The end of the <sheetView> start tag and its frozen pane: xSplit only
 * with frozen columns, ySplit only with frozen rows, topLeftCell always, and
 * the active pane and selections Excel itself writes for each case.
 */
function freezePane(rows: number, columns: number): string {
  if (!rows && !columns) {
    return '/>';
  }
  const topLeft = columnName(columns) + (rows + 1);
  let xml =
    '><pane' +
    (columns ? ' xSplit="' + columns + '"' : '') +
    (rows ? ' ySplit="' + rows + '"' : '') +
    ' topLeftCell="' +
    topLeft +
    '"';
  if (rows && columns) {
    const topRight = columnName(columns) + '1';
    const bottomLeft = 'A' + (rows + 1);
    xml +=
      ' activePane="bottomRight" state="frozen"/>' +
      '<selection pane="topRight" activeCell="' +
      topRight +
      '" sqref="' +
      topRight +
      '"/>' +
      '<selection pane="bottomLeft" activeCell="' +
      bottomLeft +
      '" sqref="' +
      bottomLeft +
      '"/>' +
      '<selection pane="bottomRight"/>';
  } else if (columns) {
    xml +=
      ' activePane="topRight" state="frozen"/><selection pane="topRight"/>';
  } else {
    xml +=
      ' activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>';
  }
  return xml + '</sheetView>';
}

/**
 * <cols>, one <col> per run of neighbouring columns with the same width.
 */
function columnsXml(sheet: XlsxSheet): string {
  const columns = sheet.columns;
  let xml = '';
  let start = -1;
  let current = -1;
  const flush = (end: number) => {
    if (start >= 0) {
      xml +=
        '<col min="' +
        (start + 1) +
        '" max="' +
        (end + 1) +
        '" width="' +
        current +
        '" customWidth="1"/>';
    }
  };
  for (let c = 0; c < columns.length; c++) {
    const px = columns[c].width;
    const width =
      typeof px === 'number' && isFinite(px) ? pixelsToColumnWidth(px) : -1;
    if (width !== current || width < 0) {
      flush(c - 1);
      start = width < 0 ? -1 : c;
      current = width;
    }
  }
  flush(columns.length - 1);
  return xml ? '<cols>' + xml + '</cols>' : '';
}
