import type {
  InfiniteTableRowInfo,
  InfiniteTable_HasGrouping_RowInfoGroup,
  InfiniteTable_Tree_RowInfoParentNode,
} from '../../../utils/groupAndPivot';
import type {
  InfiniteTableColumn,
  InfiniteTableColumnValueFormat,
  InfiniteTableComputedColumn,
} from '../types/InfiniteTableColumn';
import type { InfiniteTableComputedColumnGroup } from '../types/InfiniteTableProps';

/**
 * A value an export cell can hold. The cell type in the file comes from the
 * JavaScript type of the value, never from its text.
 */
export type ExportCellValue = string | number | boolean | Date | null;

/**
 * The style subset Excel can show, in CSS property names.
 */
export type ExportCellStyle = {
  color?: string;
  backgroundColor?: string;
  fontWeight?: string | number;
  fontStyle?: string;
  textDecoration?: string;
  fontSize?: string | number;
  textAlign?: string;
  verticalAlign?: string;
  whiteSpace?: string;
  // border, borderTop / Right / Bottom / Left, and their Width / Style / Color longhands
  [border: `border${string}`]: string | number | undefined;
};

/**
 * Number format options taken from `Intl`, translated into an Excel format
 * code: the data form of a column's `valueFormat`.
 */
export type ExcelIntlFormat = InfiniteTableColumnValueFormat;

export type ExportCell = {
  value?: ExportCellValue;
  /**
   * An Excel format code ('#,##0.00', 'yyyy-mm-dd', ...) or `Intl` options.
   */
  numberFormat?: string | ExcelIntlFormat;
  /**
   * Replaces the default style of the cell. `null` writes the cell with no style.
   */
  style?: ExportCellStyle | null;
  /**
   * A formula, without the leading `=`. `value` is its cached result.
   */
  formula?: string;
  /**
   * A hyperlink target.
   */
  link?: string;
};

export type ExportHeaderCell =
  | (ExportCell & {
      /**
       * Default 1. The entries it covers to its right are null.
       */
      colSpan?: number;
      /**
       * Default 1. A grid export never sets it.
       */
      rowSpan?: number;
      /**
       * A blank cell that belongs to the column header below it.
       */
      filler?: true;
    })
  | null;

export type ExportRow = {
  kind: 'row' | 'group';
  /**
   * Outline level, 0 = top.
   */
  level: number;
  collapsed?: boolean;
  cells: ExportCell[];
  /**
   * kind 'row': the row's primary key.
   */
  id?: unknown;
  /**
   * kind 'group': the keys from the top group down to this one.
   */
  groupKeys?: unknown[];
};

export type ExportDataCell = ExportCell & {
  /**
   * The starting value of the cell, before any conversion. Undefined for a
   * cell that the `cells` option left out.
   */
  rawValue: unknown;
};

export type ExportDataRow = Omit<ExportRow, 'cells'> & {
  cells: ExportDataCell[];
};

export type ExportColumnInfo = {
  id: string;
  /**
   * The text of the column's leaf header cell.
   */
  header: string;
  /**
   * In pixels.
   */
  width?: number;
};

export type ExportData = {
  columns: ExportColumnInfo[];
  /**
   * One array per header row, each with `columns.length` entries.
   * The last array is the leaf header row and holds no null.
   */
  headerRows: ExportHeaderCell[][];
  /**
   * The number of header rows and of frozen columns.
   */
  freeze: { rows: number; columns: number };
  /**
   * Lazy and re-iterable.
   */
  rows: Iterable<ExportDataRow>;
};

export type ExcelSheetColumn = ExportColumnInfo & {
  /**
   * The default format of the column's number and date cells.
   */
  numberFormat?: string | ExcelIntlFormat;
};

export type ExcelSheetRowValue = string | number | boolean | Date | null;

/**
 * The sheet input of `exportToExcel({ sheets })` and `exportToCsv({ sheet })`.
 * An `ExportData` is a valid `ExcelSheet`.
 */
export type ExcelSheet = {
  name?: string;
  columns?: ExcelSheetColumn[];
  /**
   * Default: one row from `columns[].header`. `[]` writes no header row.
   * Spans are written as merges.
   */
  headerRows?: ExportHeaderCell[][];
  rows: Iterable<ExportRow | ExportCell[] | ExcelSheetRowValue[]>;
  /**
   * Extra merged ranges, 'A1:C1'.
   */
  merges?: string[];
  /**
   * Default: rows = the header rows, columns = 0.
   */
  freeze?: { rows?: number; columns?: number };
  /**
   * Default: true when the sheet has header rows, no group rows, no row at an
   * outline level above 0 and no rowSpan that reaches the last header row.
   */
  autoFilter?: boolean;
};

export type ExcelSheetsInput = { sheets: ExcelSheet[] };
export type CsvSheetInput = { sheet: ExcelSheet };

export type ExcelAggregation =
  | 'sum'
  | 'average'
  | 'count'
  | 'countA'
  | 'min'
  | 'max';

export type ExportWarningCode =
  | 'rows-not-loaded'
  | 'all-equals-visible'
  | 'no-selected-cells'
  | 'no-columns'
  | 'columns-unknown'
  | 'columns-hidden'
  | 'value-dropped'
  | 'digits-cut'
  | 'format-dropped'
  | 'text-cut'
  | 'links-dropped'
  | 'styles-dropped'
  | 'outline-clamped'
  | 'outline-ignored'
  | 'reducer-fixed'
  | 'total-empty'
  | 'pivot-fallback'
  | 'pivot-reducer-dropped'
  | 'pivot-header-dropped'
  | 'header-fallback';

export type ExportWarning = {
  code: ExportWarningCode;
  message: string;
  /**
   * How many rows, cells or links.
   */
  count?: number;
  columnIds?: string[];
  columnGroupIds?: string[];
  reducerKeys?: string[];
};

export type ExportErrorCode =
  | 'EXPORT001'
  | 'EXPORT002'
  | 'EXPORT003'
  | 'EXPORT004'
  | 'EXPORT006'
  | 'EXPORT007'
  | 'EXPORT008'
  | 'EXPORT009';

/**
 * The shape of every error the export functions throw or reject with.
 */
export type ExportError = Error & {
  name: 'InfiniteTableExportError';
  code: ExportErrorCode;
};

export type ExportRowsOption<T> =
  | 'visible'
  | 'all'
  | 'selected'
  | ((rowInfo: InfiniteTableRowInfo<T>) => boolean)
  | T[];

/**
 * A column the grid doesn't have, defined for the export only: a column
 * definition, as in the `columns` prop, with its id. It goes in the list
 * form of the `columns` option.
 */
export type ExportColumnDef<T> = InfiniteTableColumn<T> & { id: string };

export type ExportColumnsOption<T> =
  | 'visible'
  | 'all'
  /**
   * Grid column ids, in this order. In place of an id, a column definition
   * with its `id` adds a column the grid doesn't have. An id the grid has
   * always means the grid's column.
   */
  | (string | ExportColumnDef<T>)[]
  | ((
      column: InfiniteTableComputedColumn<T>,
      info: {
        /**
         * What `columns: 'visible'` decides for this column.
         */
        exportedByDefault: boolean;
      },
    ) => boolean);

export type ExportCellsOption<T> =
  | 'selected'
  | ((
      rowInfo: InfiniteTableRowInfo<T>,
      column: InfiniteTableComputedColumn<T>,
      info: {
        /**
         * What `cells: 'selected'` decides for this cell.
         */
        readonly selected: boolean;
      },
    ) => boolean);

export type ExportCellParams<T> = {
  /**
   * Which export is asking: `exportToExcel`, `exportToCsv` or `getExportData`.
   */
  format: 'excel' | 'csv' | 'data';
  /**
   * What would be written by default: spread it and change what you need.
   */
  cell: ExportCell;
  /**
   * The starting value of the cell (a pivot column's pivot value, a group
   * row's reducer result).
   */
  rawValue: unknown;
  /**
   * Lazy: the column's formatter runs on first read.
   */
  readonly formattedValue: unknown;
  column: InfiniteTableComputedColumn<T>;
  /**
   * This cell's address, e.g. 'C12'. '' in CSV and `getExportData`.
   */
  ref: string;
  /**
   * The address of another column in this row, for formulas.
   * '' for a column that isn't exported, and in CSV and `getExportData`.
   */
  getRef: (columnId: string) => string;
} & (
  | {
      isGrandTotal: false;
      rowInfo: InfiniteTableRowInfo<T>;
      isGroupRow: boolean;
    }
  | { isGrandTotal: true; rowInfo: null; isGroupRow: false }
);

/**
 * A column's `exportValueFormat` function: the value of the column's cells in
 * an exported file.
 * - a string, number, bigint, boolean or `Date` is the cell's value, and
 *   the cell keeps its style;
 * - `null` empties the cell, `undefined` keeps the default cell;
 * - an `ExportCell` replaces the default cell: spread `params.cell` to keep
 *   what you don't change.
 */
export type InfiniteTableColumnExportValueFormatFn<T> = (
  params: ExportCellParams<T>,
) => ExportCellValue | bigint | ExportCell | undefined;

/**
 * A column's `exportStyle` function. `params.cell` holds the cell's final
 * value.
 */
export type InfiniteTableColumnExportStyleFn<T> = (
  params: ExportCellParams<T>,
) => ExportCellStyle | undefined;

export type ExportHeaderParams<T> = {
  /**
   * The default header cell: `{ value: <the default text> }`.
   */
  cell: ExportCell;
  /**
   * Set for a column header cell.
   */
  column?: InfiniteTableComputedColumn<T>;
  /**
   * Set for a column-group header cell, merged or not.
   */
  columnGroup?: InfiniteTableComputedColumnGroup;
  /**
   * The header row, 0 = top. A column header cell is always on the last one.
   */
  depth: number;
  /**
   * Exported columns the cell covers. 1 for a column header cell.
   */
  colSpan: number;
};

export type ExportProgress = {
  /**
   * Rows written so far.
   */
  done: number;
  /**
   * The rows to write; undefined when sheet input rows aren't arrays.
   */
  total: number | undefined;
};

/**
 * Options shared by `exportToExcel`, `exportToCsv` and `getExportData`.
 */
export type ExportOptions<T> = {
  /**
   * Which rows. Default 'visible': every row that passes the filter.
   */
  rows?: ExportRowsOption<T>;
  /**
   * Which columns. Default 'visible'.
   */
  columns?: ExportColumnsOption<T>;
  /**
   * Which cells. Cells left out are written empty.
   */
  cells?: ExportCellsOption<T>;
  /**
   * Default true. 'leaf': the leaf header row only.
   */
  headers?: boolean | 'leaf';
  cell?: (params: ExportCellParams<T>) => ExportCell | null | undefined;
  header?: (params: ExportHeaderParams<T>) => ExportCell | null | undefined;
  signal?: AbortSignal;
  onWarnings?: (warnings: ExportWarning[]) => void;
  /**
   * Async functions only: called with the rows written so far, at most once
   * per 100 ms, and once at the start and at the end.
   */
  onProgress?: (progress: ExportProgress) => void;
};

/**
 * Options of the file functions, with the grid or with sheet input.
 */
export type ExportFileOptions = {
  /**
   * Default true. false: build and return the Blob only.
   */
  download?: boolean;
  /**
   * Default 'export.xlsx' / 'export.csv'. The extension is added when missing.
   */
  fileName?: string;
  signal?: AbortSignal;
  onWarnings?: (warnings: ExportWarning[]) => void;
  onProgress?: (progress: ExportProgress) => void;
};

export type CsvFormatOptions = {
  /**
   * One character. Default ',', or ';' when the decimal separator is ','.
   */
  separator?: string;
  /**
   * Default: the browser locale's decimal mark ('.' or ',').
   */
  decimalSeparator?: '.' | ',';
  /**
   * Default true. Prefixes a quote to text that starts like a formula.
   */
  escapeFormulas?: boolean;
};

export type ExcelOutlineOption<T> =
  | boolean
  | ((
      row:
        | InfiniteTable_HasGrouping_RowInfoGroup<T>
        | InfiniteTable_Tree_RowInfoParentNode<T>,
    ) => 'expanded' | 'collapsed');

export type ExcelLabels = {
  /**
   * Default 'Grand Total'.
   */
  grandTotal?: string;
  /**
   * The header of the label column of a pivoted grid. Default: the group
   * column's own header. In a native PivotTable: the caption above the row
   * labels (default: the app's own, 'Row Labels' in an English Excel).
   */
  rowLabels?: string;
  /**
   * A native PivotTable's caption above the column labels. Default: the
   * app's own ('Column Labels' in an English Excel).
   */
  columnLabels?: string;
  /**
   * The name of the sheet a native PivotTable reads its rows from. Default
   * 'Data'.
   */
  dataSheet?: string;
};

export type ExcelExportOptions<T> = ExportOptions<T> &
  ExportFileOptions & {
    /**
     * Default 'Sheet1'.
     */
    sheetName?: string;
    /**
     * Pixels. Default: the on-screen width.
     */
    columnWidth?:
      | number
      | ((column: InfiniteTableComputedColumn<T>) => number | undefined);
    /**
     * The default format of a column's number and date cells.
     */
    numberFormat?: (
      column: InfiniteTableComputedColumn<T>,
    ) => string | ExcelIntlFormat | undefined;
    /**
     * Groups and trees as an Excel outline. Default true.
     */
    outline?: ExcelOutlineOption<T>;
    /**
     * By reducer key.
     */
    aggregations?: Record<string, ExcelAggregation | false>;
    /**
     * Default true.
     */
    grandTotal?: boolean;
    /**
     * Write a client-side pivot as a native Excel PivotTable: a sheet with
     * the leaf rows (`labels.dataSheet`) and a PivotTable over it, which the
     * app builds when it opens the file. Default false: the pivot is written
     * as fixed cells. When a native table can't be written, the fixed cells
     * are, and `pivot-fallback` is reported.
     */
    pivotTable?: boolean;
    labels?: ExcelLabels;
    /**
     * Carry the grid's style objects and functions over (rowStyle,
     * cellStyle, column.style, headerStyle objects, column-group styles,
     * alignment). Default false.
     */
    styles?: boolean;
    /**
     * Write the grid theme's look (header and body fills, colours, the
     * odd-row fill, borders) instead of the default look, read from the
     * theme variables under `element` (default: the grid). Default false.
     * With an `element`, the CSS colours of cell and header styles
     * (`var()` included) are resolved under it too.
     */
    theme?: boolean | { element?: HTMLElement };
  };

export type CsvExportOptions<T> = ExportOptions<T> &
  ExportFileOptions &
  CsvFormatOptions;
