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

- With the grid api, it waits for the data updates the grid hasn't applied yet, then exports a snapshot of the grid: later changes don't reach the file. The options are <TypeLink name="ExcelExportOptions" />: <ExportLink name="rows" />, <ExportLink name="columns" />, <ExportLink name="cells" />, <ExportLink name="headers" />, <ExportLink name="cell" />, <ExportLink name="header" />, <ExportLink name="numberFormat" />, <ExportLink name="columnWidth" />, <ExportLink name="sheetName" />, <ExportLink name="fileName" />, <ExportLink name="download" />, <ExportLink name="signal" /> and <ExportLink name="onWarnings" />.
- With `{ sheets }` (see <ExportLink name="ExcelSheet" />), it writes those sheets, one per tab, and takes <ExportLink name="fileName" />, <ExportLink name="download" />, <ExportLink name="signal" /> and <ExportLink name="onWarnings" /> only.
- It works in small steps and lets the page respond in between. The `Blob` has the type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- It never throws: every failure rejects the promise, with an <ExportLink name="ExportError" /> or with the error your own callback threw. Nothing is downloaded then.

</Prop>

<Prop name="exportToCsv" type="(api | { sheet }, options?) => Promise<Blob>">

> Exports the grid, or a sheet you give it, as CSV. Resolves with the file as a `Blob` (UTF-8, with a byte order mark), and downloads it unless `download: false`.

```tsx file="export-functions.snippet.tsx" region="export-to-csv" neutral
```

```tsx file="/docs/learn/exporting/csv-export.snippet.tsx" region="as-text" neutral
```

- With the grid api, it takes the options of <TypeLink name="CsvExportOptions" />: the ones `exportToExcel` has, without the Excel-only <ExportLink name="numberFormat" />, <ExportLink name="columnWidth" /> and <ExportLink name="sheetName" />, plus <ExportLink name="separator" />, <ExportLink name="decimalSeparator" /> and <ExportLink name="escapeFormulas" />.
- With `{ sheet }`, it writes the last header row (or the column headers) and the rows of that sheet, and ignores its Excel-only parts.
- Values are raw: see [Raw values](/docs/learn/exporting/csv-export#raw-values). The `Blob` has the type `text/csv;charset=utf-8`; `blob.text()` returns the text without the byte order mark.
- It waits, yields and fails like `exportToExcel`.

</Prop>

<Prop name="getExportData" type="(api, options?) => ExportData">

> Returns what an Excel export of the grid would hold - the columns, the header rows, the frozen panes and the rows, with typed values - with no file format.

```tsx file="export-functions.snippet.tsx" region="get-export-data" neutral
```

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="flush" neutral
```

- It takes the options of <TypeLink name="ExportOptions" />: <ExportLink name="rows" />, <ExportLink name="columns" />, <ExportLink name="cells" />, <ExportLink name="headers" />, <ExportLink name="cell" />, <ExportLink name="header" /> and <ExportLink name="onWarnings" />. It ignores `signal`.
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
- An array: your own items, written with the grid's columns, value getters and formatters, in the order given.

</Prop>

<Prop name="columns" type="'visible' | 'all' | string[] | (column, { exportedByDefault }) => boolean" defaultValue="'visible'">

> Which columns to export, and in which order. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="columns-option" neutral
```

- `'visible'` and `'all'` (hidden columns too): in display order, without the columns that only render something (no `field`, `valueGetter` or `valueFormatter`).
- A list of ids: those columns, in that order. Unknown ids are skipped and reported as `columns-unknown`.
- A function: called for every column, hidden and render-only ones included. `exportedByDefault` is what `'visible'` would decide.
- With no column to export, the file is empty (`no-columns`): the export never falls back to other columns.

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

</Prop>

<Prop name="header" type="(params: ExportHeaderParams) => ExportCell | null | undefined">

> Changes the exported header cells. Called once for each written header cell: each column header and each column-group cell. For `exportToExcel`, `exportToCsv` and `getExportData`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="header-callback" neutral
```

Return `undefined` to keep the default cell, `null` for an empty one, or an <ExportLink name="ExportCell" />. It receives <ExportLink name="ExportHeaderParams" />. It isn't called for the blank cells above a column outside the deepest group, nor for the cells a merged group cell covers.

</Prop>

<Prop name="numberFormat" type="(column) => string | ExcelIntlFormat | undefined">

> The format of a column's number and date cells, in Excel. For `exportToExcel`.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="number-format" neutral
```

- Return an Excel format code (`'#,##0.00'`, `'0.0%'`, `'yyyy-mm-dd'`), or <ExportLink name="ExcelIntlFormat" /> options, translated into a format code. `undefined` keeps the default: General for numbers, Excel's regional date format for dates.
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

<Prop name="ExportCell" type="{ value?, numberFormat? }">

> A cell of the file: what <ExportLink name="cell" /> and <ExportLink name="header" /> return, and what a row of an <ExportLink name="ExcelSheet" /> holds.

- `value`: a `string`, `number`, `boolean`, `Date` or `null`. The type in the file comes from the JavaScript type: a string is always text. `null`, `undefined` and `''` are empty cells; `0` and `false` are values.
- `numberFormat`: an Excel format code or <ExportLink name="ExcelIntlFormat" /> options. Excel only.

</Prop>

<Prop name="ExportCellParams" generic>

> What the <ExportLink name="cell" /> callback receives.

- `cell`: the cell that would be written - spread it and change what you need.
- `rawValue`: the cell's starting value - the field or `valueGetter` value, or a group row's aggregation result.
- `formattedValue`: the column's `valueFormatter` result, computed when you read it.
- `column`: the column (`InfiniteTableComputedColumn`).
- `rowInfo` and `isGroupRow`: the row. For your own rows (`rows` as an array) and for `rows: 'all'`, `rowInfo` is built for the export, with the item as `data`.
- `isGrandTotal`: `false` in this version. When it's `true`, `rowInfo` is `null`, so check it before reading `rowInfo`.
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

> A number format given as `Intl` options, translated into an Excel format code.

- `{ number }`: the options of `Intl.NumberFormat` - fraction digits, grouping, `style: 'percent'`, `style: 'currency'` with `currencyDisplay` and `currencySign: 'accounting'`, `signDisplay`, scientific and engineering notation, units. `prefix` and `suffix` add literal text before and after.
- `{ date }`: the options of `Intl.DateTimeFormat`, including `dateStyle` and `timeStyle`.
- `locale` (default: the browser's) gives the currency symbol and the literal text. The decimal and thousands separators shown are those of the Excel that opens the file, and so are month and day names.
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
- `rows`: an iterable of rows. A row is an array of values, an array of <ExportLink name="ExportCell" />, or `{ kind, level, cells }`. In this version a row's `level` isn't written as an outline.
- `merges`: more merged ranges, like `'A1:C1'`. They can't overlap each other or a header span.
- `freeze`: `{ rows, columns }`. By default the header rows are frozen, and no column.
- `autoFilter`: Excel's filter buttons on the last header row. By default on when the sheet has header rows and no group rows.

Header rows or merges the export can't write reject with [`EXPORT008`](/docs/reference/error-codes#EXPORT008).

</Prop>

<Prop name="ExportWarning" type="{ code, message, count?, columnIds?, columnGroupIds? }">

> Something the export had to change to write the file, passed to <ExportLink name="onWarnings" />.

There's one warning per `code`: `count` adds up the rows or cells concerned, and `columnIds` / `columnGroupIds` name the columns and column groups. `message` says it in words. See the [list of codes](/docs/learn/exporting/excel-export#warnings).

</Prop>

<Prop name="ExportError" type="Error & { name: 'InfiniteTableExportError', code }">

> The error the export functions reject with (or `getExportData` throws).

A plain `Error`, with `name` set to `'InfiniteTableExportError'` and a `code`: `EXPORT001` to `EXPORT004`, or `EXPORT006` to `EXPORT009`. Its message ends with a link to the code's entry on the [Error Codes](/docs/reference/error-codes) page.

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="errors" neutral
```

</Prop>

</PropTable>

The option types - <TypeLink name="ExcelExportOptions" />, <TypeLink name="CsvExportOptions" />, <TypeLink name="ExportOptions" />, <TypeLink name="ExportFileOptions" /> and <TypeLink name="CsvFormatOptions" /> - are on the [Type Definitions](/docs/reference/type-definitions) page.
