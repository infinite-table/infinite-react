// The internal input of the xlsx writer. The public sheet input (ExcelSheet)
// and the grid-driven export model are both turned into this shape.
//
// Bundle rule for every file in this folder, so apps that don't import the
// export functions drop all of it: at module level only imports, function
// declarations, classes without static members, `let` without a value and
// `const` set to a literal, a regex literal, an arrow function or an object /
// array of literals. No calls, `new`, enums, static members, object spread or
// template literals with `${}` at module level.

import type {
  ExportCellStyle,
  ExportHeaderCell,
  ExportWarningCode,
} from '../../components/InfiniteTable/export/types';

export type XlsxValue =
  | string
  | number
  | boolean
  | Date
  | bigint
  | null
  | undefined;

export type XlsxCell = {
  value?: XlsxValue;
  /**
   * An Excel format code, already translated from Intl options.
   */
  numberFormat?: string;
  /**
   * undefined: the default look of the cell's role.
   * null: no style at all (not even the default look).
   * an object: replaces the default look.
   */
  style?: ExportCellStyle | null;
  /**
   * A formula without the leading '='. `value` is its cached result.
   */
  formula?: string;
  link?: string;
  /**
   * The alignment indent of the group / tree column (one step per level).
   */
  indent?: number;
};

export type XlsxRowKind = 'row' | 'group' | 'grandTotal';

export type XlsxRow = {
  /**
   * cells[i] belongs to columns[i]. A missing entry is an empty cell.
   */
  cells: ArrayLike<XlsxCell | null | undefined>;
  /**
   * 'group' rows are bold when the sheet is an outline; 'grandTotal' rows are bold.
   */
  kind?: XlsxRowKind;
  /**
   * Outline level, 0..7.
   */
  level?: number;
  hidden?: boolean;
  collapsed?: boolean;
};

export type XlsxColumn = {
  /**
   * Used in warnings (columnIds).
   */
  id?: string;
  /**
   * In pixels.
   */
  width?: number;
  /**
   * The default format of the column's number and date cells.
   */
  numberFormat?: string;
};

export type XlsxPivotFunction =
  | 'sum'
  | 'count'
  | 'countNums'
  | 'average'
  | 'max'
  | 'min';

export type XlsxPivotDataField = {
  /**
   * Unique ignoring case, among the data fields and the source's field names.
   */
  name: string;
  /**
   * The index of the source column.
   */
  field: number;
  /**
   * 'count' counts the non-blank cells, 'countNums' the number cells.
   */
  function: XlsxPivotFunction;
  /**
   * An Excel format code.
   */
  numberFormat?: string;
};

export type XlsxPivotItem = {
  value: string | number;
  /**
   * The item's details are hidden: its row shows, the rows under it don't.
   */
  collapsed?: boolean;
};

/**
 * A native PivotTable on a sheet. The source is another sheet of the
 * workbook: exactly one header row, with texts that are non-blank and unique
 * ignoring case (they are the field names), and at least one row below it.
 */
export type XlsxPivotTable = {
  /**
   * The index of the source sheet.
   */
  sourceSheet: number;
  /**
   * Indexes of source columns. A column is used on one axis only.
   */
  rowFields: number[];
  columnFields: number[];
  dataFields: XlsxPivotDataField[];
  /**
   * 'compact': the row fields share one column. 'outline': one column each.
   */
  layout: 'compact' | 'outline';
  /**
   * The Grand Total row at the bottom. Default true.
   */
  grandTotalRow?: boolean;
  /**
   * The Grand Total column at the right. Default true.
   */
  grandTotalColumn?: boolean;
  /**
   * Subtotal columns for the outer column fields. Default true.
   */
  columnSubtotals?: boolean;
  captions?: {
    grandTotal?: string;
    rowLabels?: string;
    columnLabels?: string;
  };
  /**
   * The items of row or column fields, by source column, in the order the
   * table lists them, and whether each is collapsed. The values of a field
   * are all strings or all finite numbers, each one once (ignoring case).
   * A field that isn't listed gets a placeholder: the app finds its items,
   * orders them itself and shows them expanded.
   */
  fieldItems?: { field: number; items: XlsxPivotItem[] }[];
};

export type XlsxSheet = {
  /**
   * Cleaned and made unique by the writer.
   */
  name: string;
  columns: XlsxColumn[];
  /**
   * Dense: every array has columns.length entries. [] means no header row.
   */
  headerRows: ExportHeaderCell[][];
  rows: Iterable<XlsxRow>;
  /**
   * Extra merged ranges, 'A1:C1'.
   */
  merges?: string[];
  freeze?: { rows: number; columns: number };
  /**
   * true / false, or 'auto': the ExcelSheet default (header rows present, no
   * group row, no row above outline level 0, no rowSpan reaching the last header row).
   */
  autoFilter?: boolean | 'auto';
  /**
   * Write the rows as an Excel outline (outlinePr summaryBelow="0", levels,
   * collapsed / hidden flags, bold group rows).
   */
  outline?: boolean;
  /**
   * Sheet input: check headerRows and merges, and reject with EXPORT008.
   */
  validate?: boolean;
  /**
   * A native PivotTable, placed at A3. The sheet should have no cells there.
   */
  pivotTable?: XlsxPivotTable;
};

export type WarningInfo = {
  count?: number;
  columnId?: string;
  columnGroupId?: string;
  reducerKey?: string;
};

export type WarningSink = {
  add(code: ExportWarningCode, info?: WarningInfo): void;
};

export type XlsxWriteOptions = {
  signal?: AbortSignal;
  warnings: WarningSink;
  /**
   * Past this many distinct strings, the rest are written inline. Default 100,000.
   */
  sharedStringsCap?: number;
  /**
   * Test hooks: the 4 GiB limits.
   */
  partByteLimit?: number;
  fileByteLimit?: number;
  /**
   * Default 'auto': deflate when CompressionStream('deflate-raw') exists, else store.
   */
  compression?: 'auto' | 'deflate' | 'store';
};
