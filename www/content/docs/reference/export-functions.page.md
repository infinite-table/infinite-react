---
title: Export Functions
description: Reference for exportToExcel, exportToCsv and getExportData - the functions and the options that export your React Infinite Table DataGrid to Excel and CSV
vue:
  description: Reference for exportToExcel, exportToCsv and getExportData - the functions and the options that export your Vue Infinite Table DataGrid to Excel and CSV
angular:
  description: Reference for exportToExcel, exportToCsv and getExportData - the functions and the options that export your Angular Infinite Table DataGrid to Excel and CSV
layout: API
---

The export functions are named exports of the package, the same in React, Vue and Angular. They take the grid api that <PropLink name="onReady" /> gives you, or sheets you build yourself. For a guide with demos, see [Excel Export](/docs/learn/exporting/excel-export) and [CSV Export](/docs/learn/exporting/csv-export).

## Functions

<PropTable>

<Prop name="exportToExcel" type="(api | { sheets }, options?) => Promise<Blob>">

> Exports the grid, or sheets you give it, as an Excel file (`.xlsx`). Resolves with the file as a `Blob`, and downloads it unless `download: false`.

```tsx file="export-functions.snippet.tsx" region="export-to-excel" neutral
```

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="basic-calls" neutral
```

- With the grid api, it waits for the data updates the grid hasn't applied yet, then exports a snapshot of the grid: later changes don't reach the file. The options are <TypeLink name="ExcelExportOptions" />: <ExportLink name="rows" />, <ExportLink name="columns" />, <ExportLink name="cells" />, <ExportLink name="headers" />, <ExportLink name="cell" />, <ExportLink name="header" />, <ExportLink name="numberFormat" />, <ExportLink name="columnWidth" />, <ExportLink name="sheetName" />, <ExportLink name="outline" />, <ExportLink name="aggregations" />, <ExportLink name="grandTotal" />, <ExportLink name="pivotTable" />, <ExportLink name="labels" />, <ExportLink name="styles" /> and <ExportLink name="theme" />, and the file options of <TypeLink name="ExportFileOptions" /> - <ExportLink name="fileName" />, <ExportLink name="download" />, <ExportLink name="signal" />, <ExportLink name="onProgress" /> and <ExportLink name="onWarnings" />.
- With `{ sheets }` (see <ExportLink name="ExcelSheet" />), it writes those sheets, one per tab, and takes the options of <TypeLink name="ExportFileOptions" /> only: <ExportLink name="fileName" />, <ExportLink name="download" />, <ExportLink name="signal" />, <ExportLink name="onProgress" /> and <ExportLink name="onWarnings" />.
- It works in small steps and lets the page respond in between. The `Blob` has the type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- It never throws: every failure rejects the promise, with an <ExportLink name="ExportError" /> or with the error your own callback threw. Nothing is downloaded then.

</Prop>

<Prop name="exportToCsv" type="(api | { sheet }, options?) => Promise<Blob>">

> Exports the grid, or a sheet you give it, as CSV. Resolves with the file as a `Blob` (UTF-8, with a byte order mark), and downloads it unless `download: false`.

```tsx file="export-functions.snippet.tsx" region="export-to-csv" neutral
```

```tsx file="/docs/learn/exporting/csv-export.snippet.tsx" region="as-text" neutral
```

- With the grid api, it takes the options of <TypeLink name="CsvExportOptions" />: the ones `exportToExcel` has, without the Excel-only <ExportLink name="numberFormat" />, <ExportLink name="columnWidth" />, <ExportLink name="sheetName" />, <ExportLink name="outline" />, <ExportLink name="aggregations" />, <ExportLink name="grandTotal" />, <ExportLink name="pivotTable" />, <ExportLink name="labels" />, <ExportLink name="styles" /> and <ExportLink name="theme" />, plus <ExportLink name="separator" />, <ExportLink name="decimalSeparator" /> and <ExportLink name="escapeFormulas" />.
- With `{ sheet }`, it writes the last header row (or the column headers) and the rows of that sheet, and ignores its Excel-only parts. It takes the options of <TypeLink name="ExportFileOptions" /> and <TypeLink name="CsvFormatOptions" />.
- Values are raw: see [Raw values](/docs/learn/exporting/csv-export#raw-values). The `Blob` has the type `text/csv;charset=utf-8`; `blob.text()` returns the text without the byte order mark.
- It waits, yields and fails like `exportToExcel`.

</Prop>

<Prop name="getExportData" type="(api, options?) => ExportData">

> Returns what an Excel export of the grid would hold - the columns, the header rows, the frozen panes and the rows, with typed values - with no file format.

```tsx file="export-functions.snippet.tsx" region="get-export-data" neutral
```

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="flush" neutral
```

- It takes the options of <TypeLink name="ExportOptions" />: <ExportLink name="rows" />, <ExportLink name="columns" />, <ExportLink name="cells" />, <ExportLink name="headers" />, <ExportLink name="cell" />, <ExportLink name="header" /> and <ExportLink name="onWarnings" />. It ignores `signal` and `onProgress`.
- It is synchronous: it reads the data the grid has already applied, so after an update, `await dataSourceApi.flush()` first. It throws an <ExportLink name="ExportError" /> where the other functions reject.
- The values follow the Excel rules, and each cell also has its `rawValue`. An `ExportData` is a valid <ExportLink name="ExcelSheet" />: pass it to `exportToExcel({ sheets })` or `exportToCsv({ sheet })`.

</Prop>

</PropTable>

## Options

<PropTable sort searchPlaceholder="Type to filter the options">

<Prop name="rows" type="'visible' | 'all' | 'selected' | (rowInfo) => boolean | T[]" defaultValue="'visible'">

> Which rows to export. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="rows-option" neutral
```

- `'visible'`: every row that passes the filter, in the grid's sort order, the rows in collapsed groups included.
- `'all'`: every row the data source holds, ignoring the filter, in the grid's sort order. Data rows only: in a grouped grid, no group rows and no group columns. With server-side filtering, the same rows as `'visible'` (reported as `all-equals-visible`); with lazy loading, the loaded rows.
- `'selected'`: the rows whose `rowInfo.rowSelected` is `true`, among the rows that pass the filter.
- A function: called for every `'visible'` row, group rows included; keeps the rows it returns `true` for. Rejecting a group row doesn't drop its children. It must be pure: it can run more than once per row.
- An array: your own items, written with the grid's columns, value getters and formats, in the order given.

</Prop>

<Prop name="columns" type="'visible' | 'all' | (string | ExportColumnDef)[] | (column, { exportedByDefault }) => boolean" defaultValue="'visible'">

> Which columns to export, and in which order. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="columns-option" neutral
```

- `'visible'` and `'all'` (hidden columns too): in display order, without the columns that only render something (no `field`, no `valueGetter` and no `valueFormat` function).
- A list of ids: those columns, in that order. Unknown ids are skipped and reported as `columns-unknown`.
- In the list, a column definition with its `id` (<TypeLink name="ExportColumnDef" />) adds a column the grid doesn't have, for the export only. It's computed like a column of the grid (`field`, `valueGetter`, `valueFormat`, `type`, `dataType`...), and its width is <ExportLink name="columnWidth" />, else its `defaultWidth`, else `columnDefaultWidth`. On a group row it shows the result of the reducer for its `field`. An id the grid has always means the grid's column. It holds no selected cell, so `cells: 'selected'` leaves it out. In the fixed layout of a pivot it's skipped (`columns-unknown`); on the Data sheet of a native PivotTable it's written.
- A function: called for every column, hidden and render-only ones included. `exportedByDefault` is what `'visible'` would decide.
- With no column to export, the file is empty (`no-columns`): the export never falls back to other columns.
- With a native PivotTable (<ExportLink name="pivotTable" />), it picks the grid's own columns on [the Data sheet](/docs/learn/exporting/exporting-groups-and-pivots#the-data-sheet); the key columns and the fields the table needs are always written.

</Prop>

<Prop name="cells" type="'selected' | (rowInfo, column, { selected }) => boolean">

> Which cells to export. The cells left out are written empty. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="cells-option" neutral
```

- `'selected'`: the rows and the columns that hold at least one selected cell (with cell selection), in grid order. With nothing selected, the header rows only, reported as `no-selected-cells`.
- A function: blanks the cells it returns `false` for; a row with no cell left is skipped. `selected` is what `'selected'` would decide for the cell. It must be pure.
- `rows` and `columns` still apply.

</Prop>

<Prop name="headers" type="boolean | 'leaf'" defaultValue="true">

> Which header rows to write. For `exportToExcel`, `exportToCsv` and `getExportData`.

- `true`: a row for each column-group level, then the column headers. In CSV, one line, with a group path in front of duplicate names.
- `'leaf'`: the column headers only.
- `false`: no header row.

</Prop>

<Prop name="cell" type="(params: ExportCellParams) => ExportCell | null | undefined">

> Changes the exported cells. Called for every exported cell. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="cell-callback" neutral
```

- Return `undefined` to keep the default cell, `null` for an empty cell, or an <ExportLink name="ExportCell" />: spread `params.cell` and change what you need.
- It receives <ExportLink name="ExportCellParams" />. The params object is reused: don't keep it after the call.
- It must be pure: it can run more than once per cell.
- CSV writes `value` only, and `getExportData` passes the cell through.
- It runs after the column's own <PropLink name="columns.exportValueFormat">exportValueFormat</PropLink> and <PropLink name="columns.exportStyle">exportStyle</PropLink>: `params.cell` holds their result.
- With a native PivotTable (<ExportLink name="pivotTable" />), it's called for the grid's own columns on [the Data sheet](/docs/learn/exporting/exporting-groups-and-pivots#the-data-sheet), and the table is checked against the values it returns. Only the `value` and the `numberFormat` are written there.

</Prop>

<Prop name="header" type="(params: ExportHeaderParams) => ExportCell | null | undefined">

> Changes the exported header cells. Called once for each written header cell: each column header and each column-group cell. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="header-callback" neutral
```

Return `undefined` to keep the default cell, `null` for an empty one, or an <ExportLink name="ExportCell" />. It receives <ExportLink name="ExportHeaderParams" />. It isn't called for the blank cells above a column outside the deepest group, nor for the cells a merged group cell covers. It isn't called for a [native PivotTable](/docs/learn/exporting/exporting-groups-and-pivots#the-other-options) either.

</Prop>

<Prop name="numberFormat" type="(column) => string | ExcelIntlFormat | undefined">

> The format of a column's number and date cells, in Excel. For `exportToExcel`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="number-format" neutral
```

- Return an Excel format code (`'#,##0.00'`, `'0.0%'`, `'yyyy-mm-dd'`), or <ExportLink name="ExcelIntlFormat" /> options, translated into a format code.
- `undefined` leaves the format to the column: its <PropLink name="columns.exportNumberFormat">exportNumberFormat</PropLink>, else its <PropLink name="columns.valueFormat">valueFormat</PropLink> when that is given as data, else the default - General for numbers, Excel's regional date format for dates.
- Text cells aren't formatted. A `numberFormat` returned from <ExportLink name="cell" /> wins over the column's.
- Options with no Excel equivalent are left out, reported as `format-dropped`.

</Prop>

<Prop name="columnWidth" type="number | (column) => number | undefined">

> The column widths in the file, in pixels. For `exportToExcel`.

By default, each column gets its width on screen, and a hidden flexible column gets <PropLink name="columnDefaultWidth" />. A function returning `undefined` keeps that default for the column.

</Prop>

<Prop name="sheetName" type="string" defaultValue="'Sheet1'">

> The name of the sheet. For `exportToExcel`.

The characters Excel doesn't allow (`\ / ? * [ ] :`) are removed, and the name is cut to 31 characters. With sheet input, each <ExportLink name="ExcelSheet" /> has its own `name`.

</Prop>

<Prop name="fileName" type="string" defaultValue="'export.xlsx' / 'export.csv'">

> The name the file downloads as. For `exportToExcel` and `exportToCsv`.

- `exportToExcel` adds `.xlsx` unless the name already ends with it.
- `exportToCsv` adds `.csv` unless the name ends with `.csv`, `.tsv` or `.txt`.
- An empty name uses the default. Used only when `download` is `true`.

</Prop>

<Prop name="download" type="boolean" defaultValue="true">

> Whether to download the file. For `exportToExcel` and `exportToCsv`.

With `false`, nothing is downloaded and the promise resolves with the `Blob` only - for an upload, an attachment, a worker or a test. A download needs a page: without one, it fails with [`EXPORT006`](/docs/reference/error-codes#EXPORT006).

To download the `Blob` yourself, later or under a name you choose then:

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="save-blob" neutral
```

</Prop>

<Prop name="signal" type="AbortSignal">

> Cancels an export. For `exportToExcel` and `exportToCsv`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="abort" neutral
```

The promise rejects with `signal.reason` (an `AbortError` by default), and nothing is downloaded. An already aborted signal rejects before any work. `getExportData` ignores it.

</Prop>

<Prop name="onWarnings" type="(warnings: ExportWarning[]) => void">

> Receives what the export had to change to write the file. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="warnings" neutral
```

Called once, before the promise resolves (or `getExportData` returns), and only when there is a warning. Without it, the warnings are logged with one `console.warn`. Nothing is reported for an export that fails. See <ExportLink name="ExportWarning" /> and the [list of codes](/docs/learn/exporting/excel-export#warnings).

</Prop>

<Prop name="outline" type="boolean | (row) => 'expanded' | 'collapsed'" defaultValue="true">

> How the group rows of a grouped, tree or pivoted grid are written. For `exportToExcel`.

```tsx file="/docs/learn/exporting/exporting-groups-and-pivots.snippet.tsx" region="outline-function" neutral
```

- `true`: as an Excel outline. Each group row is above its rows, which are one outline level below it; the groups collapsed in the grid are collapsed in the file, with their rows in the file, hidden. Group rows are bold, and get `SUBTOTAL` formulas (see <ExportLink name="aggregations" />).
- A function: the same, with the collapsed state it returns for each group row (an `InfiniteTable_HasGrouping_RowInfoGroup`) or tree parent node (an `InfiniteTable_Tree_RowInfoParentNode`).
- `false`: plain rows - no outline levels, no formulas, no Grand Total row. A group row holds the grid's value for the whole group.
- No outline is written with the <ExportLink name="cells" /> option. Excel has 7 outline levels: deeper rows are written at level 7, reported as `outline-clamped`.
- A [native PivotTable](/docs/learn/exporting/exporting-groups-and-pivots#the-other-options) has no outline: `false` or a function is ignored there, reported as `outline-ignored`.

See [Exporting Groups and Pivots](/docs/learn/exporting/exporting-groups-and-pivots#the-outline).

</Prop>

<Prop name="aggregations" type="Record<string, ExcelAggregation | false>">

> The Excel function of each aggregation reducer, by reducer key. For `exportToExcel`.

```tsx file="/docs/learn/exporting/exporting-groups-and-pivots.snippet.tsx" region="aggregations-option" neutral
```

- In an outline, the group rows of a column with a reducer hold `SUBTOTAL` formulas over the rows of their group. Without an entry, the export finds the function (<ExportLink name="ExcelAggregation" />) that gives the grid's values for every group and for the grand total, with the reducer's key breaking ties when it is the name of a function (`sum`, `avg`, `count`...). When none does, the reducer is written as fixed values, reported as `reducer-fixed`.
- An `ExcelAggregation` skips the search but not the check: a function that doesn't give the grid's values is written as fixed values too, with `reducer-fixed`.
- `false`: the grid's values as fixed numbers, with no warning.
- In a grid with no `groupBy`, an entry gives the file a <ExportLink name="grandTotal" nocode>Grand Total row</ExportLink> with that function.
- Not used for tree grids, pivoted grids, lazy sources, `outline: false` and <ExportLink name="cells" /> exports, which write fixed values.
- With a native PivotTable (<ExportLink name="pivotTable" />), an entry names the function of the reducer's [value field](/docs/learn/exporting/exporting-groups-and-pivots#value-fields), checked against the grid's values, and `false` leaves the reducer out of the table. A reducer left out is reported as `pivot-reducer-dropped`.

See [Aggregations as SUBTOTAL formulas](/docs/learn/exporting/exporting-groups-and-pivots#aggregations-as-subtotal-formulas).

</Prop>

<Prop name="grandTotal" type="boolean" defaultValue="true">

> Whether a Grand Total row ends the sheet. For `exportToExcel`.

```tsx file="/docs/learn/exporting/exporting-groups-and-pivots.snippet.tsx" region="grand-total" neutral
```

- In a grouped grid's outline: a bold row below the last one, labelled `labels.grandTotal`, with a `SUBTOTAL` over all the rows for each column with a reducer (or the grid's grand total, for a reducer written as fixed values).
- In a pivoted grid computed in the browser: the grid's reducers over all the rows, as fixed values.
- In a [native PivotTable](/docs/learn/exporting/exporting-groups-and-pivots#fields-layout-and-totals): the table's Grand Total row, at the bottom.
- In a grid with no `groupBy`: only for the reducers named in <ExportLink name="aggregations" />.
- Never with `outline: false`, the <ExportLink name="cells" /> option, a lazy source or a tree grid. The <ExportLink name="cell" /> callback receives its cells with `isGrandTotal: true` and `rowInfo: null`.

</Prop>

<Prop name="pivotTable" type="boolean" defaultValue="false">

> Writes a pivoted grid as a native Excel PivotTable, with its rows on a second sheet. Experimental. For `exportToExcel`.

```tsx file="/docs/learn/exporting/exporting-groups-and-pivots.snippet.tsx" region="pivot-table" neutral
```

- `false`: the pivot is written as fixed cells, as you see it in the grid.
- `true`, for a pivot computed in the browser (a DataSource with <DPropLink name="pivotBy" />): the first sheet (<ExportLink name="sheetName" />) holds a PivotTable only, and a second sheet (`labels.dataSheet`, `'Data'` by default) holds the leaf rows it reads. `groupBy` gives the row fields, `pivotBy` the column fields, and the aggregation reducers the value fields.
- The file holds no pivot values: the spreadsheet app computes the table when it opens the file. An app or a previewer that doesn't rebuild pivot tables on open shows an empty first sheet.
- Each value field is checked against the grid's values. A reducer that no Excel function reproduces is left out, reported as `pivot-reducer-dropped`; see <ExportLink name="aggregations" />.
- The groups collapsed in the grid are collapsed items in the table, at every group level but the last. An item is collapsed everywhere it appears, so a group collapsed under some of its parents only stays expanded.
- When a PivotTable can't be written - a server-side pivot, no reducer that passes the check, `rows` as a function or `'selected'`, keys Excel can't tell apart - the fixed cells are written, reported as `pivot-fallback`.
- No effect on a grid that isn't pivoted, with `rows: 'all'`, with `rows` as an array, or with <ExportLink name="cells" />.

See [A native PivotTable](/docs/learn/exporting/exporting-groups-and-pivots#a-native-pivottable).

</Prop>

<Prop name="labels" type="{ grandTotal?, rowLabels?, columnLabels?, dataSheet? }">

> Texts the export writes. For `exportToExcel`.

```tsx file="/docs/learn/exporting/exporting-groups-and-pivots.snippet.tsx" region="pivot-labels" neutral
```

- `grandTotal`: the label of the Grand Total row. Default `'Grand Total'`.
- `rowLabels`: in a pivoted grid with one group column (`groupRenderStrategy: 'single-column'`), the header of that column. Default: the column's own header.
- `columnLabels`: with a native PivotTable (<ExportLink name="pivotTable" />), the caption above the column labels.
- `dataSheet`: with a native PivotTable, the name of the sheet with the rows. Default `'Data'`.

In a native PivotTable, `grandTotal`, `rowLabels` and `columnLabels` are the captions of the table. Without them, the spreadsheet app writes its own, in its own language:

```tsx file="/docs/learn/exporting/exporting-groups-and-pivots.snippet.tsx" region="pivot-table-options" neutral
```

</Prop>

<Prop name="styles" type="boolean" defaultValue="false">

> Writes the grid's style objects and functions to the file. For `exportToExcel`.

```tsx file="/docs/learn/exporting/export-styles.snippet.tsx" region="styles-option" neutral
```

- Body cells: <PropLink name="rowStyle" />, `cellStyle`, the column `style`, `align` and `verticalAlign`. Header cells: `headerStyle` objects, `headerAlign` and the column groups' `style`. `headerStyle` functions aren't called (`styles-dropped`).
- Style and align functions receive `inExport: true`. `rowStyle` is called once per row, with `value`, `rawValue` and `field` undefined.
- Only what Excel can show is written (see <ExportLink name="ExportCellStyle" />); class names aren't read.
- A column's <PropLink name="columns.exportStyle">exportStyle</PropLink> doesn't need this option, and wins over the grid's styles for its column.
- Ignored for a [native PivotTable](/docs/learn/exporting/exporting-groups-and-pivots#the-other-options), which has one of Excel's built-in pivot styles.

See [Export Styles](/docs/learn/exporting/export-styles#the-grids-styles).

</Prop>

<Prop name="theme" type="boolean | { element?: HTMLElement }" defaultValue="false">

> Writes the look of the grid's theme instead of the default look. For `exportToExcel`.

```tsx file="/docs/learn/exporting/export-styles.snippet.tsx" region="theme-option" neutral
```

- The header's fill, text colour and borders, the rows' fill and text colour, the odd rows' fill and the cell borders, read from the theme's CSS variables as they apply to the grid. With `styles: true` too, the grid's styles go on top.
- `element`: read the variables under that element of the page instead of the grid's. The CSS colours of the cell and header styles (from <ExportLink name="styles" />, <ExportLink name="cell" />, <ExportLink name="header" /> or `exportStyle`), `var()` included, are resolved under it too. To export a light look from a dark page, pass an element that carries the light theme's variables.
- With no page to read from, the default look is written, reported as `styles-dropped`.
- Ignored for a [native PivotTable](/docs/learn/exporting/exporting-groups-and-pivots#the-other-options), like <ExportLink name="styles" />.

</Prop>

<Prop name="onProgress" type="(progress: ExportProgress) => void">

> Receives how many rows have been written. For `exportToExcel` and `exportToCsv`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="progress" neutral
```

Called with an <ExportLink name="ExportProgress" /> once at the start, at most every 100 ms while the rows are written, and once at the end. The same object is passed each time: copy the numbers you keep. `getExportData` ignores it. See [Progress and cancelling](/docs/learn/exporting/excel-export#progress-and-cancelling).

</Prop>

<Prop name="separator" type="string" defaultValue="',' or ';'">

> The field separator of the CSV. For `exportToCsv`.

One character, and not a double quote, a carriage return or a line feed. By default `;` when the decimal mark is `,`, and `,` otherwise - so it follows the browser's locale. See [Separators and the decimal mark](/docs/learn/exporting/csv-export#separators-and-the-decimal-mark). An invalid value rejects with [`EXPORT009`](/docs/reference/error-codes#EXPORT009).

</Prop>

<Prop name="decimalSeparator" type="'.' | ','" defaultValue="the browser locale's">

> The decimal mark of the numbers in the CSV. For `exportToCsv`.

By default the decimal mark of the browser's locale (`.` when it's neither `.` nor `,`), or `.` when you pass `separator: ','`. It can't be `','` when the separator is `','` too: that rejects with [`EXPORT009`](/docs/reference/error-codes#EXPORT009).

</Prop>

<Prop name="escapeFormulas" type="boolean" defaultValue="true">

> Puts a single quote in front of text that a spreadsheet would run as a formula. For `exportToCsv`.

It applies to text that starts with `=`, `+`, `-`, `@`, a tab, a carriage return, a line feed, or the full-width forms of the first four, the header line and the text returned by <ExportLink name="cell" /> included. Numbers, booleans and dates are never changed. See [Formula escaping](/docs/learn/exporting/csv-export#formula-escaping).

</Prop>

</PropTable>

## Types

<PropTable sort searchPlaceholder="Type to filter the types">

<Prop name="ExportCell" type="{ value?, numberFormat?, style?, formula?, link? }">

> A cell of the file: what <ExportLink name="cell" /> and <ExportLink name="header" /> return, and what a row of an <ExportLink name="ExcelSheet" /> holds.

- `value`: a `string`, `number`, `boolean`, `Date` or `null`. The type in the file comes from the JavaScript type: a string is always text. `null`, `undefined` and `''` are empty cells; `0` and `false` are values.
- `numberFormat`: an Excel format code or <ExportLink name="ExcelIntlFormat" /> options. Excel only.
- <ExportLink name="ExportCell.style">style</ExportLink>, <ExportLink name="ExportCell.formula">formula</ExportLink> and <ExportLink name="ExportCell.link">link</ExportLink>: Excel only, see below. The cells returned from <ExportLink name="header" /> take `value`, `numberFormat` and `style`.

</Prop>

<Prop name="ExportCell.style" type="ExportCellStyle | null">

> The style of the cell. Excel only.

```tsx file="/docs/learn/exporting/export-styles.snippet.tsx" region="cell-style" neutral
```

- It replaces the default style of the cell. In the <ExportLink name="cell" /> callback, `cell.style` is that default (the bold of a group row, the grid's styles with <ExportLink name="styles" />, the theme's with <ExportLink name="theme" />): spread it to add to it.
- `null` writes the cell with no style; leaving `style` out keeps the default.
- A header cell gets the default header look only when it has no style, so a style returned from <ExportLink name="header" /> replaces the whole look.
- Written with or without `styles: true`. See <ExportLink name="ExportCellStyle" /> for the properties.

</Prop>

<Prop name="ExportCell.formula" type="string">

> An Excel formula, with or without the leading `=`. Excel only.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="formulas-and-links" neutral
```

- In Excel's English function names, with `,` between arguments. The cell's `value` is stored as its result. Use `ref` and `getRef(columnId)` from <ExportLink name="ExportCellParams" /> for the addresses of the row's cells.
- On a `SUBTOTAL` cell of a group row or the Grand Total row, it replaces the `SUBTOTAL`.
- The export doesn't check it. CSV writes the `value` only.

</Prop>

<Prop name="ExportCell.link" type="string">

> A hyperlink on the cell. Excel only.

- A URL, a `mailto:` address, or `#` and a place in the workbook, like `#'Orders'!A1`.
- The cell shows its `value`, or the link when it has no value.
- A sheet holds at most 65,530 links of at most 2,079 characters: the others are written as text, reported as `links-dropped`.

</Prop>

<Prop name="ExportCellStyle" type="{ color?, backgroundColor?, fontWeight?, … }">

> The style of an exported cell: the CSS properties Excel can show, with CSS values.

- `color`, `backgroundColor` (a solid fill), `fontWeight` (bold from `600`), `fontStyle` (`italic`), `textDecoration` (`underline`, `line-through`), `fontSize` (px or pt; a number is px), `textAlign` (`left`, `center`, `right`, `justify`, `start`, `end`), `verticalAlign` (`top`, `middle`, `bottom`), `whiteSpace` (`normal`, `pre-wrap` and `pre-line` wrap the text).
- `border`, `borderTop`, `borderRight`, `borderBottom`, `borderLeft` and their `Width`, `Style` and `Color` longhands: up to `1px` is thin, up to `2px` medium, thicker is thick; `dashed`, `dotted` and `double` too.
- Colours in any CSS form, resolved in the grid: names, `hsl()`, `var(--my-colour)`. Excel has no transparency: a translucent fill is blended over white.
- Other properties and values that can't be read are left out, reported as `styles-dropped`. See [What Excel can show](/docs/learn/exporting/export-styles#what-excel-can-show).

</Prop>

<Prop name="ExcelAggregation" type="'sum' | 'average' | 'count' | 'countA' | 'min' | 'max'">

> An Excel function for the `SUBTOTAL` formulas of group rows and the Grand Total row: the values of <ExportLink name="aggregations" />.

| Value | Excel function | `SUBTOTAL` code |
| --- | --- | --- |
| `'sum'` | `SUM` | 9 |
| `'average'` | `AVERAGE` | 1 |
| `'count'` | `COUNT`: the cells that hold a number | 2 |
| `'countA'` | `COUNTA`: the cells that aren't empty | 3 |
| `'min'` | `MIN` | 5 |
| `'max'` | `MAX` | 4 |

In a native PivotTable (<ExportLink name="pivotTable" />), they are the functions of the value fields: `'count'` is Count Numbers, and `'countA'` is Count.

</Prop>

<Prop name="ExportProgress" type="{ done, total }">

> What <ExportLink name="onProgress" /> receives.

- `done`: the rows written so far.
- `total`: the rows to write, the Grand Total row included. `undefined` for sheet input whose rows aren't arrays.

The same object is passed to every call: copy the numbers you keep.

</Prop>

<Prop name="ExportCellParams" generic>

> What the <ExportLink name="cell" /> callback receives, and a column's <PropLink name="columns.exportValueFormat">exportValueFormat</PropLink> and <PropLink name="columns.exportStyle">exportStyle</PropLink> functions.

- `format`: which export is asking - `'excel'`, `'csv'` or `'data'` (`getExportData`).
- `cell`: the cell that would be written - spread it and change what you need.
- `rawValue`: the cell's starting value - the field or `valueGetter` value, or a group row's aggregation result.
- `formattedValue`: what the grid shows for the value - the result of the column's <PropLink name="columns.valueFormat">valueFormat</PropLink> - computed when you read it.
- `column`: the column (`InfiniteTableComputedColumn`).
- `rowInfo` and `isGroupRow`: the row. For your own rows (`rows` as an array) and for `rows: 'all'`, `rowInfo` is built for the export, with the item as `data`.
- `isGrandTotal`: `true` for the cells of the [Grand Total row](/docs/learn/exporting/exporting-groups-and-pivots#the-grand-total-row), whose `rowInfo` is `null`: check it before reading `rowInfo`.
- `ref`: the cell's address, like `'C12'`, and `getRef(columnId)`: the address of another column's cell in the same row (`''` for a column that isn't exported). Both are `''` in CSV and `getExportData`.

</Prop>

<Prop name="ExportHeaderParams" generic>

> What the <ExportLink name="header" /> callback receives.

- `cell`: the default header cell, `{ value: <the default text> }`.
- `column`: set for a column header cell.
- `columnGroup`: set for a column-group cell (see <TypeLink name="InfiniteTableComputedColumnGroup" />).
- `depth`: the header row, `0` for the top one. A column header is always on the last row.
- `colSpan`: how many exported columns the cell covers - `1` for a column header.

</Prop>

<Prop name="ExcelIntlFormat" type="{ number, locale?, prefix?, suffix? } | { date, locale? }">

> A number format given as `Intl` options, translated into an Excel format code. It's the type of a column's <PropLink name="columns.valueFormat">valueFormat</PropLink> given as data (`InfiniteTableColumnValueFormat`), under the name the export options use.

- `{ number }`: the options of `Intl.NumberFormat` - fraction digits, grouping, `style: 'percent'`, `style: 'currency'` with `currencyDisplay` and `currencySign: 'accounting'`, `signDisplay`, scientific and engineering notation, units. `prefix` and `suffix` add literal text before and after.
- `{ date }`: the options of `Intl.DateTimeFormat`, including `dateStyle` and `timeStyle`.
- `locale` gives the currency symbol and the literal text. It defaults to the <PropLink name="locale" /> of the grid, then to the browser's. The decimal and thousands separators shown are those of the Excel that opens the file, and so are month and day names.
- What has no Excel equivalent - compact notation, significant digits, rounding modes, `timeZone`, other calendars and numbering systems - is left out, reported as `format-dropped`.

</Prop>

<Prop name="ExportData" type="{ columns, headerRows, freeze, rows }">

> What <ExportLink name="getExportData" /> returns.

- `columns`: `{ id, header, width }` for each exported column - `header` is its column header text, `width` in pixels.
- `headerRows`: one array per header row, each with an entry per column (<ExportLink name="ExportHeaderCell" />). The last one holds the column headers.
- `freeze`: `{ rows, columns }`, the number of header rows and of frozen columns.
- `rows`: the rows (`{ kind, level, cells, id?, groupKeys? }`), read as you iterate and can be iterated again. `kind` is `'row'` or `'group'`; a data row has its primary key as `id`, a group row its `groupKeys`. Each cell is an <ExportLink name="ExportCell" /> with its `rawValue` too.

An `ExportData` is a valid <ExportLink name="ExcelSheet" />.

</Prop>

<Prop name="ExportHeaderCell" type="ExportCell & { colSpan?, rowSpan?, filler? } | null">

> A cell of a header row.

- `colSpan`: the columns the cell covers, `1` by default. The entries it covers to its right are `null`.
- `rowSpan`: the rows it covers, `1` by default. A grid export never sets it.
- `filler`: `true` for a blank cell above a column header, which belongs to that column.

</Prop>

<Prop name="ExcelSheet" type="{ name?, columns?, headerRows?, rows, merges?, freeze?, autoFilter? }">

> A sheet you build yourself, for `exportToExcel({ sheets })` and `exportToCsv({ sheet })`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="sheets-input" neutral
```

- `name`: the sheet's name (`Sheet1`, `Sheet2`… by default).
- `columns`: `{ id, header, width?, numberFormat? }` for each column. `width` is in pixels; `numberFormat` is the default format of the column's number and date cells.
- `headerRows`: the header rows, as <ExportLink name="ExportHeaderCell" /> arrays, with spans written as merged cells. By default one row, from the column headers; `[]` writes none.
- `rows`: an iterable of rows. A row is an array of values, an array of <ExportLink name="ExportCell" />, or `{ kind, level, collapsed, cells }`. `level` is the row's outline level (`0` to `7`); a `'group'` row with `collapsed: true` hides the deeper rows that follow it, and `'group'` rows are bold.
- `merges`: more merged ranges, like `'A1:C1'`. They can't overlap each other or a header span.
- `freeze`: `{ rows, columns }`. By default the header rows are frozen, and no column.
- `autoFilter`: Excel's filter buttons on the last header row. By default on when the sheet has header rows, no `'group'` row, no row above level `0` and no `rowSpan` that reaches the last header row.

Header rows or merges the export can't write reject with [`EXPORT008`](/docs/reference/error-codes#EXPORT008).

</Prop>

<Prop name="ExportWarning" type="{ code, message, count?, columnIds?, columnGroupIds?, reducerKeys? }">

> Something the export had to change to write the file, passed to <ExportLink name="onWarnings" />.

There's one warning per `code`: `count` adds up the rows, cells or links concerned, `columnIds` / `columnGroupIds` name the columns and column groups, and `reducerKeys` the aggregation reducers. `message` says it in words. See the [list of codes](/docs/learn/exporting/excel-export#warnings).

</Prop>

<Prop name="ExportError" type="Error & { name: 'InfiniteTableExportError', code }">

> The error the export functions reject with (or `getExportData` throws).

A plain `Error`, with `name` set to `'InfiniteTableExportError'` and a `code`: `EXPORT001` to `EXPORT004`, or `EXPORT006` to `EXPORT009`. Its message ends with a link to the code's entry on the [Error Codes](/docs/reference/error-codes) page.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="errors" neutral
```

</Prop>

</PropTable>

The option types - <TypeLink name="ExcelExportOptions" />, <TypeLink name="CsvExportOptions" />, <TypeLink name="ExportOptions" />, <TypeLink name="ExportFileOptions" /> and <TypeLink name="CsvFormatOptions" /> - are on the [Type Definitions](/docs/reference/type-definitions) page.
