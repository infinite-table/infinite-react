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
