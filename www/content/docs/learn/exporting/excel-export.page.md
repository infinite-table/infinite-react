---
title: Excel Export
description: Export your React Infinite Table DataGrid to an Excel file - with typed numbers and dates, number formats, column groups, the filter and the sort of the grid, and the selection
vue:
  description: Export your Vue Infinite Table DataGrid to an Excel file - with typed numbers and dates, number formats, column groups, the filter and the sort of the grid, and the selection
angular:
  description: Export your Angular Infinite Table DataGrid to an Excel file - with typed numbers and dates, number formats, column groups, the filter and the sort of the grid, and the selection
---

Infinite Table exports the grid to Excel (`.xlsx`) and CSV with three functions you import from the package:

- <ExportLink name="exportToExcel" /> - builds an `.xlsx` file and downloads it.
- <ExportLink name="exportToCsv" /> - the same, as CSV. See [CSV Export](./csv-export).
- <ExportLink name="getExportData" /> - the header rows and the typed cells, with no file format, for your own destination.

They take the grid's api, the one <PropLink name="onReady" /> gives you. There's nothing to configure on the grid, and an app that doesn't import them ships none of the export code.

```tsx file="excel-export.snippet.tsx" region="getting-the-api"
```

```tsx file="excel-export.snippet.tsx" region="basic-calls" neutral
```

Both file functions return a promise of the file as a `Blob`, and download it unless you pass `download: false` (see [Running an export without a click](#running-an-export-without-a-click)). To download that `Blob` as an Excel file yourself, give it a URL and click a link to it. The file name needs its `.xlsx` extension here:

```tsx file="excel-export.snippet.tsx" region="save-blob" neutral
```

<DemoDescription>

Filter, sort or select some rows, then export. The file has the rows that pass the filter, in the grid's sort order; "Export selected rows" writes the checked rows only. The salaries are numbers in the file, and the two date columns are Excel dates.

</DemoDescription>

```tsx file="excel-export-example.demo.tsx" title="Exporting to Excel and CSV"
```

## What is exported

With no options, the file holds what the grid holds, as data:

- **Rows:** every row that passes the filter, in the grid's sort order. This isn't limited to the rows on screen: the rows inside collapsed groups are exported too.
- **Columns:** the visible columns, in their display order. A column that only renders something (no `field`, no `valueGetter` and no `valueFormat` function, like a column of action buttons) is left out.
- **Values:** typed cells. Numbers are numbers, booleans are `TRUE` / `FALSE` and `Date` objects are dates, so Excel can sum, sort and filter them. A string is always text, also when it looks like a number: `'00123'` keeps its leading zeros.
- **Formats:** a column's <PropLink name="columns.valueFormat">valueFormat</PropLink> reaches the file in the way that keeps its data usable.
  - Given as data (`Intl` options), it's the [number format](#number-formats) of the column in the file: the cells hold the numbers and the dates, and Excel shows them as the grid does. Such a column needs nothing more to be exported well.
  - Given as a function, its text is exported for a value that isn't a number or a date - a status label, for example. On a number or date column, the function only changes what the grid shows: the file gets the number, so Excel can still compute with it. To format those numbers in the file, give the column an <PropLink name="columns.exportNumberFormat">exportNumberFormat</PropLink> (see [Export settings on the column](#export-settings-on-the-column)) or use [number formats](#number-formats).
- **Date columns:** in a column with <PropLink name="columns.type">type: 'date'</PropLink> or <PropLink name="columns.dataType">dataType: 'date'</PropLink>, `Date` objects, timestamps in milliseconds, `'YYYY-MM-DD'` strings and ISO date-time strings are all written as Excel dates, in local time. A `'YYYY-MM-DD'` string is that calendar day, with no time zone shift. The column gets Excel's regional date format, or date and time when its values have a time part.
- **Headers:** each column's <PropLink name="columns.header">header</PropLink> when it's a string or a number, else its `name`, else its id. A header function isn't called, so its column gets the `name` or the id, with a `header-fallback` [warning](#warnings) for the id. Set the text with the [`header` callback](#changing-cells-and-headers).
- **Layout:** the column widths from the grid, frozen header rows, the columns pinned at the start frozen too, and Excel's filter buttons on the header row (on a sheet with no group rows). [Column groups](#column-groups) become merged header cells.
- **Look:** bold header cells on a light fill, and plain body cells - not the grid's styles, unless you ask for them. See [Export Styles](./export-styles).

<Note title="Grouped, tree and pivoted grids">

A grouped grid is exported as an Excel outline: its group rows hold `SUBTOTAL` formulas, collapsed groups open collapsed, and a Grand Total row closes the sheet. Tree grids and pivoted grids get an outline too, and a pivoted grid can be written as [a native PivotTable](./exporting-groups-and-pivots#a-native-pivottable). See [Exporting Groups and Pivots](./exporting-groups-and-pivots).

</Note>

### Value defaults per output

The three functions read the same values, but each output writes them its own way:

| The value in the grid | Excel | CSV | `getExportData` |
| --- | --- | --- | --- |
| a number | a number cell | the number as text, with the [locale's decimal mark](./csv-export#separators-and-the-decimal-mark) | the number |
| a `Date` | a date cell | `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm:ss` with a time part, in local time | the `Date` |
| a date string or a timestamp, in a date column | a date cell | as it is in the data | a `Date` |
| a string or boolean whose column has a `valueFormat` function that returns text | the function's text | the raw value | the function's text |
| a boolean | `TRUE` / `FALSE` | `true` / `false` | the boolean |
| an array of strings or numbers | the items, joined with `, ` | the items, joined with `, ` | the joined text |
| another object | the text of the column's `valueFormat` function, else an empty cell (`value-dropped`) | its JSON | the function's text, else `null` |
| `NaN`, `Infinity`, an invalid date | an empty cell (`value-dropped`) | an empty field (`value-dropped`) | `null` |
| `null`, `undefined`, `''` | an empty cell | an empty field | `null`, or `''` |

Dates before 1900 or after 9999 are written as their text, since Excel can't hold them as dates. A number with more than 15 significant digits is still written as a number, with a `digits-cut` warning: Excel keeps 15 digits.

## Which rows

The <ExportLink name="rows" /> option takes a shorthand, a function or your own rows:

```tsx file="excel-export.snippet.tsx" region="rows-option" neutral
```

- **`'visible'` (the default):** every row that passes the filter, in the grid's sort order, the rows in collapsed groups included.
- **`'all'`:** every row the data source holds, the filtered-out ones too, in the grid's sort order. It writes the data rows only: in a grouped grid, no group rows and no group columns. With [server-side filtering](../filtering/filtering-server-side) the browser only holds the filtered rows, so `'all'` writes the same rows as `'visible'`, and an `all-equals-visible` warning says so.
- **`'selected'`:** the selected rows that pass the filter - the rows whose `rowInfo.rowSelected` is `true`. A partly selected group exports its selected rows without the group row.
- **A function** is called for every row `'visible'` gives, group rows included, and keeps the rows it returns `true` for. Rejecting a group row doesn't drop its children.
- **An array** of your own items is written with the grid's columns, value getters and formats, in the order given: the grid doesn't sort or filter it.

The `rows`, `cells` and `cell` functions must be pure: they can run more than once for the same row or cell.

`'selected'` never reaches a row the filter hides, also when the grid's select-all selected it (see <DPropLink name="multiRowSelectionTarget" />). To export every selected row, pass them as an array:

```tsx file="excel-export.snippet.tsx" region="every-selected-row" neutral
```

And to export only the rows on screen, leaving out the ones inside collapsed groups:

```tsx file="excel-export.snippet.tsx" region="only-what-the-grid-shows" neutral
```

A file with no body row (a `rows` function that rejects every row, for example) still has its header rows.

## Which columns

The <ExportLink name="columns" /> option works the same way:

```tsx file="excel-export.snippet.tsx" region="columns-option" neutral
```

- **`'visible'` (the default)** and **`'all'`** export the columns in their display order; `'all'` adds the hidden ones, where the column order puts them. Both leave out the columns that only render something.
- **A list of ids** exports those columns, in that order. Ids that match no column are skipped, with a `columns-unknown` warning. In place of an id, the list can hold a column definition with its `id`, for a column the grid doesn't have: it's computed like the grid's columns and exported in that place.
- **A function** is called for every column, hidden and render-only ones included. Its second argument says what the default would do.

The export never falls back to other columns: with no column to export, the file is empty and a `no-columns` warning is reported.

## Which cells

With <ExportLink name="cells" />, you export a part of the grid, such as the selected cells (with <DPropLink name="selectionMode" code={false}>cell selection</DPropLink>):

```tsx file="excel-export.snippet.tsx" region="cells-option" neutral
```

- **`'selected'`** keeps the rows and the columns that hold at least one selected cell, in grid order. The other cells in that area are written empty, and the rows and columns between two selected ranges are left out. With nothing selected, the file has the header rows only, and a `no-selected-cells` warning is reported.
- **A function** blanks the cells it returns `false` for. A row with no cell left is skipped; the columns aren't trimmed, so pass `columns` for that.

`rows` and `columns` still apply, and narrow the export further.

## Export settings on the column

A column can say how it's exported in its own definition. Every export of the grid then agrees - a toolbar button, a context menu, a report that runs on its own - with no options to share between the calls:

```tsx file="excel-export.snippet.tsx" region="column-export-props" neutral
```

- **<PropLink name="columns.exportNumberFormat" />** gives the column's number and date cells a format in Excel: an Excel format code, or `Intl` options (see [Number formats](#number-formats)). The cells stay numbers. A column whose <PropLink name="columns.valueFormat">valueFormat</PropLink> is given as data doesn't need it: the file takes that format. Set it when the file should show the numbers another way than the grid does.
- **<PropLink name="columns.exportValueFormat" />** returns what a cell holds in the file: a string, a number, a boolean, a `Date`, or a whole cell with a `link`, a `formula` or a `numberFormat` of its own. It's called for Excel, CSV and `getExportData`, and `format` says which one. `false` exports the raw value and never the label of a `valueFormat` function.
- **<PropLink name="columns.exportStyle" />** styles the column's cells in Excel, as an object or as a function. It doesn't need the <ExportLink name="styles" /> option.

The two functions receive what the <ExportLink name="cell" /> callback receives (<ExportLink name="ExportCellParams" />), and they must be pure too: they can run more than once per cell.

For each cell, in this order:

1. **The default cell** ([What is exported](#what-is-exported)), with the column's number format: what <ExportLink name="numberFormat" /> returns for the column, else the column's `exportNumberFormat`, else its `valueFormat` when that is given as data.
2. **The column's `exportValueFormat`.** With it, a `valueFormat` function of the column isn't used for the file, and runs only if the function reads `formattedValue`.
3. **The column's `exportStyle`**, which sees the cell's final value.
4. **The `cell` callback** of the call, which receives the result and has the last word.

The three props can also come from a [column type](/docs/learn/columns/column-types), for every column of that type. A column that sets one of them replaces what its type gave:

```tsx file="excel-export.snippet.tsx" region="column-types-export-props" neutral
```

On group rows, totals and pivots:

- **Group rows:** the functions run on a group row's cells too. Check `isGroupRow` before you read `rowInfo.data`.
- **`SUBTOTAL` cells:** `exportValueFormat` can change the cell's `numberFormat` and `style`, empty it with `null`, or return its own `formula`. A plain value is ignored there: the cell's value is the result of its formula.
- **A function that changes the numbers** of a column (thousands, another unit) makes the `SUBTOTAL` formulas give other totals than the grid's. The export notices, writes the totals as values (a `reducer-fixed` [warning](#warnings)) and passes them through the same function.
- **The Grand Total row:** `exportValueFormat` runs on its totals, with `isGrandTotal: true` and `rowInfo: null`, and not on its label or its empty cells. `exportStyle` reaches all its cells.
- **Pivot columns** inherit the three props from the column bound to the aggregated field, like their other properties. For a [native PivotTable](./exporting-groups-and-pivots#a-native-pivottable), only `exportNumberFormat` is used: Excel computes the values.

## Changing cells and headers

The <ExportLink name="cell" /> callback is called for every exported cell. It receives the default cell (`cell`), the raw value, the column and the row, and returns:

- `undefined` to keep the default cell,
- `null` for an empty cell,
- or a cell: spread the default one and change what you need.

```tsx file="excel-export.snippet.tsx" region="cell-callback" neutral
```

A cell has a `value` - a string, number, boolean, `Date` or `null` - and, optionally, a `numberFormat` ([Number formats](#number-formats)), a `style` ([Export Styles](./export-styles)), a `formula` and a `link` ([Formulas and links](#formulas-and-links)). The type in the file comes from the JavaScript type of `value`. See <ExportLink name="ExportCellParams" /> for everything the callback receives.

The <ExportLink name="header" /> callback does the same for each header cell - the column headers and the [column group](#column-groups) cells:

```tsx file="excel-export.snippet.tsx" region="header-callback" neutral
```

<ExportLink name="headers" /> chooses the header rows: `true` (the default) writes the column-group rows and the column headers, `'leaf'` only the column headers, and `false` none.

```tsx file="excel-export.snippet.tsx" region="headers-option" neutral
```

### Export what the grid shows

By default the file holds data: numbers stay numbers, whatever text the grid shows for them. For a file with the grid's text in every cell, use the formatted value. `formattedValue` is computed when you read it, so this costs nothing for the cells you don't change:

```tsx file="excel-export.snippet.tsx" region="what-the-grid-shows" neutral
```

A formatted number is text in Excel: it can't be summed or sorted as a number. To keep numbers and still show them formatted, use [number formats](#number-formats).

The other way around, the raw value instead of the label of a `valueFormat` function:

```tsx file="excel-export.snippet.tsx" region="raw-values" neutral
```

For one column, <PropLink name="columns.exportValueFormat">exportValueFormat: false</PropLink> on the column does the same in every export.

### Forcing a column's type

Since the type comes from the value, the `cell` callback can change it. For dates, give the column `type: 'date'` (or `dataType: 'date'`) and the export reads its strings and timestamps as dates.

```tsx file="excel-export.snippet.tsx" region="forcing-a-type" neutral
```

### Formulas and links

A cell returned from `cell` can hold a `formula` - Excel's formula text, with or without the leading `=` - or a `link`. `ref` is the address of the cell being written (`'C12'`), and `getRef(columnId)` the address of another exported column's cell in the same row, so a formula can point at the cells next to it:

```tsx file="excel-export.snippet.tsx" region="formulas-and-links" neutral
```

- **`formula`:** written as you give it, in Excel's English function names and with `,` between arguments. The cell's `value` is stored with it as its result, for programs that read the file without computing it: spread `cell` to keep the default value, or set the value you expect. The export doesn't check the formula: try it in Excel.
- **`getRef`** returns `''` for a column that isn't exported, so check it before you build a formula with it.
- **`link`:** a URL, a `mailto:` address, or `#` and a place in the workbook (`#'Orders'!A1`). The cell shows its `value`, or the link itself when it has no value. A sheet holds at most 65,530 links of at most 2,079 characters: the others are written as text, reported as `links-dropped`.
- CSV writes the `value` only. <ExportLink name="getExportData" /> passes the cell you return through, and in both, `ref` and `getRef` are `''`.

In a [grouped grid](./exporting-groups-and-pivots#aggregations-as-subtotal-formulas), the group rows already hold `SUBTOTAL` formulas; a `formula` you return for such a cell replaces them.

A link to another sheet of a workbook you build from [sheets](#sheets-without-a-grid):

```tsx file="excel-export.snippet.tsx" region="internal-link" neutral
```

## Number formats

A number or a date cell is shown in Excel with the format of its column. The export takes it from the first of these that gives one:

1. **<ExportLink name="numberFormat" />**, an option of the call, for one export. It's called with each exported column.
2. **The column's <PropLink name="columns.exportNumberFormat">exportNumberFormat</PropLink>**, for every export of the grid.
3. **The column's <PropLink name="columns.valueFormat">valueFormat</PropLink>**, when it's given as data: the format the grid itself shows. A column formatted this way needs nothing more.

The first two take an Excel format code, or the `Intl` options you already pass to `Intl.NumberFormat` or `Intl.DateTimeFormat` - the same shape `valueFormat` takes. The export turns `Intl` options into an Excel format code. To keep a column's `valueFormat` out of the file, give it `exportNumberFormat: 'General'`.

```tsx file="excel-export.snippet.tsx" region="number-format" neutral
```

<DemoDescription>

The unit price, the discount and the total have a `valueFormat` given as `Intl` options, so the file shows them as the grid does. The order date has another format for the file, an Excel format code in `exportNumberFormat`, and the export call formats the quantities. In Excel, the cells are numbers and dates you can sum and sort.

</DemoDescription>

```tsx file="excel-export-number-format-example.demo.tsx" title="Number formats in the file"
```

- **The cell keeps its number.** The format changes how Excel shows it, not what it holds.
- **Separators follow the reader's Excel:** a format code's `.` and `,` are Excel's decimal and thousands placeholders, shown with the separators of the Excel that opens the file. With `Intl` options, only the symbols and the literal text (`€`, `%`, the currency's side) come from the locale: the `locale` of the format, else the <PropLink name="locale" /> of the grid, else the browser's.
- **Month and day names** are shown in the language of the Excel that opens the file.
- **What Excel can't show** - compact notation, significant digits, rounding modes, time zones, other calendars - is left out with a `format-dropped` warning, and the cell keeps its default format.
- **Text cells are not formatted**, and CSV and `getExportData` ignore number formats.

To format some cells of a column only, return `numberFormat` from the `cell` callback, which wins over the column's:

```tsx file="excel-export.snippet.tsx" region="number-format-per-cell" neutral
```

## Column groups

[Column groups](../columns/column-grouping) become header rows in the file: one row for each group level, then the row of column headers.

- A group is one merged cell over its columns, as in the grid.
- A column outside the deepest group gets blank cells above its header, so every column header sits on the last header row, where Excel puts its filter buttons.
- A group whose columns aren't next to each other - split by another column, by the edge of the pinned columns, or by the `columns` option - is written once per part, each with the group's text.
- A hidden group (see <PropLink name="columnGroupVisibility" />) isn't written: its columns and child groups move up one row. A group level no exported column uses gets no row.
- The columns pinned at the start are frozen in Excel, together with the header rows.

`headers: 'leaf'` writes the column headers only, with no group rows.

<DemoDescription>

Export, or show the header the file gets. Drag a column out of its group and show it again: the group is written once for each part. The pinned Id column stays frozen when you scroll the sheet in Excel.

</DemoDescription>

```tsx file="excel-export-column-groups-example.demo.tsx" title="Column groups in the file"
```

## File and sheet

```tsx file="excel-export.snippet.tsx" region="sheet-name" neutral
```

- <ExportLink name="fileName" /> is the name the file downloads as: `export.xlsx` by default. `.xlsx` is added when the name doesn't end with it.
- <ExportLink name="sheetName" /> names the sheet: `Sheet1` by default. Characters Excel doesn't allow are removed, and the name is cut to 31 characters. Excel's Accessibility Checker asks for sheets to have meaningful names: give it one, and that warning goes away.
- <ExportLink name="columnWidth" /> sets the column widths in pixels, as a number for every column or a function per column. By default each column gets its width on screen; a hidden flexible column gets <PropLink name="columnDefaultWidth" />.

A file name with a timestamp, in local time:

```tsx file="excel-export.snippet.tsx" region="file-name-timestamp" neutral
```

## A menu for exporting

There's no export menu in the grid unless you add one. The context menu is a good place: add the items in <PropLink name="getCellContextMenuItems" />, which receives the grid api. `hideMenuOnAction` closes the menu when the item is clicked; catch a failed export, since nothing else will.

```tsx file="excel-export.snippet.tsx" region="context-menu" neutral
```

An app that only needs CSV adds only the CSV item. It imports `exportToCsv` only, so it ships none of the Excel code:

```tsx file="excel-export.snippet.tsx" region="csv-only-menu" neutral
```

## Copy the selection to the clipboard

`exportToCsv` with a tab separator gives the text a spreadsheet pastes into cells. Write it from a click handler, with the promise inside the `ClipboardItem`: Safari only lets a page write to the clipboard during the user's click, and a promise that is awaited first would resolve too late.

```tsx file="excel-export.snippet.tsx" region="clipboard" neutral
```

The clipboard text turns `escapeFormulas` off: the quote that CSV files get in front of `=`, `+`, `-` and `@` (see [CSV Export](./csv-export#formula-escaping)) would be pasted into the cells too.

<DemoDescription>

Select some cells, right-click and pick "Copy selected cells", then paste into the text box or a spreadsheet. The other items export the selection or the whole grid. The items that need a selection are disabled when there's none.

</DemoDescription>

```tsx file="excel-export-context-menu-example.demo.tsx" title="Export and copy from the context menu"
```

## Exporting all the rows of a server-side source

With [lazy loading](../working-with-data/lazy-loading), the browser holds the rows it has loaded, and an export writes those: rows that were never loaded are skipped, with a `rows-not-loaded` warning. For a complete file, ask your server for every row of the grid's current query and pass them as `rows`:

```tsx file="excel-export.snippet.tsx" region="fetch-all" neutral
```

Keep the latest query from <DPropLink name="onDataParamsChange" />: it has the grid's sort and filter. Ask for the rows without paging or grouping - the server sends plain items, and the grid's columns, value getters and formats shape them in the browser. The file is a flat sheet.

## Running an export without a click

A download that doesn't follow a click is an automatic download, which browsers may ask about or block, from the second one on. A clipboard write needs a focused page. So an export that runs on a timer, or after a long task, takes the `Blob` with `download: false` and delivers it itself - an upload, an attachment - or keeps it for a later click:

```tsx file="excel-export.snippet.tsx" region="timed-export" neutral
```

An export waits for the data updates the grid hasn't applied yet. In a background tab it doesn't wait for the tab to come back: it starts within the browser's timer delay for background tabs.

To save the file on a later click, keep the `Blob` and pass it to the `saveBlob` function shown at <ExportLink name="download" />.

For CSV, let `exportToCsv` build the `Blob`: it starts it with the byte order mark Excel needs to read accents.

## Sheets without a grid

`exportToExcel` also takes sheets you build yourself, as `{ sheets }`. The data of a grid, from <ExportLink name="getExportData" />, is a valid sheet, so several grids can go in one workbook:

```tsx file="excel-export.snippet.tsx" region="sheets-input" neutral
```

A sheet has `columns`, `rows` (arrays of values, or arrays of cells) and, optionally, `headerRows` with merged cells, `freeze` and `autoFilter`. See <ExportLink name="ExcelSheet" />.

## getExportData

<ExportLink name="getExportData" /> returns what the file would hold: the columns, the header rows (with their spans), the frozen panes and the rows, with typed values. It uses the Excel value rules, and adds each cell's `rawValue`.

It is synchronous, so it reads the data the grid has already applied. After `updateData` or another update, wait for the grid first - with `flush()` on the DataSource api, which <PropLink name="onReady" /> gives you next to the grid api:

```tsx file="excel-export.snippet.tsx" region="flush" neutral
```

Its rows are read as you iterate over them, and can be iterated again; `Array.from(data.rows)` gives you an array.

## What each function does

| Function | Returns | Waits for pending data updates | Yields to the page, honours `signal` | Fails by |
| --- | --- | --- | --- | --- |
| `exportToExcel(api, options)` | `Promise<Blob>`, and downloads unless `download: false` | yes | yes | rejecting |
| `exportToExcel({ sheets }, options)` | `Promise<Blob>`, and downloads unless `download: false` | no grid | yes | rejecting |
| `exportToCsv(api, options)` | `Promise<Blob>`, and downloads unless `download: false` | yes | yes | rejecting |
| `exportToCsv({ sheet }, options)` | `Promise<Blob>`, and downloads unless `download: false` | no grid | yes | rejecting |
| `getExportData(api, options)` | `ExportData`, its rows read lazily | no: `await dataSourceApi.flush()` first | no | throwing |

The async functions work in small steps and let the page respond in between, so a large export doesn't freeze it. Only `getExportData` is synchronous: code that must not wait uses it, or puts the promise where the browser accepts one, as the [clipboard recipe](#copy-the-selection-to-the-clipboard) does.

Cancel a long export with an `AbortSignal`: the promise rejects with the signal's reason, and nothing is downloaded.

```tsx file="excel-export.snippet.tsx" region="abort" neutral
```

## Progress and cancelling

A large export takes a few seconds. <ExportLink name="onProgress" /> tells you how far it is, so you can show a progress bar, and <ExportLink name="signal" /> lets the user cancel it:

```tsx file="excel-export.snippet.tsx" region="progress" neutral
```

- `onProgress` receives an <ExportLink name="ExportProgress" />: `done`, the rows written so far, and `total`, the rows to write (the Grand Total row included).
- It's called once at the start, at most every 100 ms while the rows are written, and once at the end, with `done` equal to `total`. The same object is passed each time: copy the numbers you keep.
- With [sheets](#sheets-without-a-grid) whose rows aren't arrays, `total` is `undefined`: show the rows written instead of a bar.
- `exportToCsv` takes it too; `getExportData` doesn't, since it doesn't run in steps.

<DemoDescription>

The grid has 200,000 rows and 28 columns, generated in the browser: a few seconds of work. Export them, and the progress bar follows the rows written. Cancel stops the export, and nothing is downloaded.

</DemoDescription>

```tsx file="excel-export-progress-example.demo.tsx" title="A progress bar and a Cancel button"
```

## Warnings

Whatever an export had to change to write the file - a value Excel can't hold, a column id that doesn't exist, rows that weren't loaded - is reported once, at the end. Without <ExportLink name="onWarnings" />, the warnings are logged with one `console.warn`; with it, you get the list, and nothing is logged:

```tsx file="excel-export.snippet.tsx" region="warnings" neutral
```

Each <ExportLink name="ExportWarning" /> has a `code`, a `message` and, where it applies, a `count`, the `columnIds`, the `columnGroupIds` and the `reducerKeys`:

| Code | Reported when |
| --- | --- |
| `rows-not-loaded` | a lazy source had rows that were never loaded: they were skipped |
| `all-equals-visible` | `rows: 'all'` with server-side filtering: the browser only holds the filtered rows |
| `no-selected-cells` | `cells: 'selected'` with no selected cell: the file has the header rows only |
| `no-columns` | no column was exported: the file is empty |
| `columns-unknown` | ids in the `columns` list match no column |
| `columns-hidden` | a file with no group rows, from a grouped grid, left out columns that the grouping hides: pass them in `columns` to export them |
| `value-dropped` | values that a cell can't hold (`NaN`, `Infinity`, an invalid date, an object with no formatted text) were left empty |
| `digits-cut` | numbers have more than the 15 significant digits Excel keeps |
| `styles-dropped` | style values Excel can't show, or that couldn't be read, were left out; or a `headerStyle` function, which the export doesn't call (see [Export Styles](./export-styles)) |
| `links-dropped` | links over the 65,530 a sheet holds, or longer than 2,079 characters, were written as text |
| `reducer-fixed` | no Excel function gives a reducer's values: they were written as fixed values, not as `SUBTOTAL` formulas (see [Exporting Groups and Pivots](./exporting-groups-and-pivots#which-function)) |
| `total-empty` | a total cell was left empty: the exported rows of its group differ from the grid's, and its value can't be computed from them |
| `outline-clamped` | rows nested deeper than Excel's 7 outline levels were written at level 7 |
| `outline-ignored` | `outline: false` or an `outline` function was given with a [native PivotTable](./exporting-groups-and-pivots#a-native-pivottable), which has no outline |
| `pivot-fallback` | `pivotTable: true` couldn't write a native PivotTable: the pivot was written as fixed cells (see [when](./exporting-groups-and-pivots#when-the-fixed-layout-is-written-instead)) |
| `pivot-reducer-dropped` | reducers were left out of a native PivotTable: no Excel function gives their values, or their `aggregations` entry is `false` (see [Value fields](./exporting-groups-and-pivots#value-fields)) |
| `pivot-header-dropped` | a native PivotTable writes its own header: a changed pivot header, a hidden pivot group or your own pivot column groups weren't carried over |
| `format-dropped` | a number format has parts Excel can't show: they were left out |
| `text-cut` | text longer than the 32,767 characters an Excel cell holds was cut |
| `header-fallback` | a header is a function: the column id was written. Use the `header` callback for the text |

## Errors

The async functions reject, and `getExportData` throws, with an `Error` whose `name` is `'InfiniteTableExportError'` and whose `code` says what went wrong. Each code has an entry, with the fix, on the [Error Codes](/docs/reference/error-codes) page.

```tsx file="excel-export.snippet.tsx" region="errors" neutral
```

| Code | When |
| --- | --- |
| [`EXPORT001`](/docs/reference/error-codes#EXPORT001) | more rows than an Excel sheet holds (1,048,576) |
| [`EXPORT002`](/docs/reference/error-codes#EXPORT002) | more columns than an Excel sheet holds (16,384) |
| [`EXPORT003`](/docs/reference/error-codes#EXPORT003) | the data source is still loading |
| [`EXPORT004`](/docs/reference/error-codes#EXPORT004) | the file would be larger than 4 GB |
| [`EXPORT006`](/docs/reference/error-codes#EXPORT006) | a download where there's no page to download from |
| [`EXPORT007`](/docs/reference/error-codes#EXPORT007) | the first argument isn't the api of a live grid |
| [`EXPORT008`](/docs/reference/error-codes#EXPORT008) | sheet input with header rows or merges that can't be written |
| [`EXPORT009`](/docs/reference/error-codes#EXPORT009) | CSV options that can't be written |

An error thrown by your own callback - `rows`, `cells`, `cell`, `header` or a `valueFormat` function - comes through unchanged. A failed export writes and downloads nothing.

## Where to call the export functions

The export functions run in the browser, where the grid runs.

<FrameworkContent framework="react">

In a Next.js App Router project, call them from a Client Component - a module that starts with `'use client'`, like the one that renders the grid. They can't be imported from a Server Component.

```tsx file="excel-export-next.snippet.tsx" region="use-client" neutral
```

</FrameworkContent>

<FrameworkContent framework="vue">

Keep large data in a `shallowRef` (or a plain array), not in a deep `ref()`: a deep ref turns every row into a reactive proxy, and reading values through proxies makes the grid and the export much slower. An array of your own rows passed to `rows` is unwrapped once, so a deep ref there costs nothing per row.

```ts file="excel-export.snippet.vue" region="shallow-ref"
```

An api kept in a `ref()` or a `shallowRef` works with the export functions.

</FrameworkContent>

To build a file without a page (in a worker, or a test), pass `download: false`: a download needs a page, and fails with [`EXPORT006`](/docs/reference/error-codes#EXPORT006) without one.

See the [Export Functions](/docs/reference/export-functions) reference for every option.
