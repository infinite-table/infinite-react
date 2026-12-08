---
title: 'Infinite Table 12.0.0: export to Excel and CSV'
description: Infinite Table 12.0.0 exports the DataGrid to Excel and CSV in React, Vue and Angular - typed cells, number formats, grouped grids as Excel outlines with SUBTOTAL formulas, pivots as native PivotTables, and none of the code in your bundle unless you import it.
date: 2026-12-08
author: radu
tags: release, export, excel
---

Infinite Table `12.0.0` is out, adding support for exporting the grid to Excel and CSV, in all frameworks: React, Vue and Angular.

There are three functions, and you import them from the package:

- <ExportLink name="exportToExcel" /> builds an `.xlsx` file and downloads it.
- <ExportLink name="exportToCsv" /> does the same, as CSV.
- <ExportLink name="getExportData" /> gives you the header rows and the typed cells, with no file format, for a destination of your own.

They take the [grid's api](/docs/reference/api), the one <PropLink name="onReady" /> gives you, and there's nothing to configure on the grid:

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="getting-the-api"
```

<DemoDescription>

Filter, sort or select some rows, then export. The file has the rows that pass the filter, in the grid's sort order; "Export selected rows" writes the checked rows only.

</DemoDescription>

```tsx file="/docs/learn/exporting/excel-export-example.demo.tsx" title="Exporting to Excel and CSV"
```

## A file you can work with

An export is only useful if the file is good to work with once it's open in Excel. So by default, the file holds the grid's data, not a picture of the grid:

- **Typed cells.** Numbers are numbers, dates are Excel dates and booleans are `TRUE` / `FALSE`, so Excel can sum, sort and filter them. A string stays text, also when it looks like a number: `'00123'` keeps its leading zeros.
- **The rows of the grid, not of the screen.** Every row that passes the filter is written, in the grid's sort order, the rows inside collapsed groups included.
- **The grid's layout.** The column widths, the frozen header, the columns pinned at the start, Excel's filter buttons on the header row, and [column groups](/docs/learn/exporting/excel-export#column-groups) as merged header cells.

The <ExportLink name="rows" />, <ExportLink name="columns" /> and <ExportLink name="cells" /> options choose what goes in the file - the selected rows, the selected cells, the hidden columns too, or rows of your own. And the <ExportLink name="cell" /> callback has the last word on every cell: it can change the value, give it a number format or a style, or turn it into a formula or a link.

## Formats that reach the file: the new `valueFormat`

A formatted number is a problem for an export. A function that turns `1200.5` into `'€1,200.50'` gives the grid a string, and a string in Excel can't be summed.

So `12.0.0` adds <PropLink name="columns.valueFormat" />, which takes the format as data - the options you already pass to `Intl.NumberFormat` and `Intl.DateTimeFormat`:

```tsx file="/docs/learn/columns/column-rendering.snippet.tsx" region="value-format"
```

The grid shows the formatted text. The file gets the number, with the same format as an Excel number format: the cell reads `€1,200.50` and is still `1200.5`. Group labels and pivot columns follow such a format too, and the new <PropLink name="locale" /> prop sets the locale of the whole grid.

<PropLink name="columns.valueFormat">valueFormat</PropLink> also takes a function, the one <PropLink name="columns.valueFormatter">valueFormatter</PropLink> took - that prop is now deprecated, and renaming it is all there is to do.

When the file should differ from the grid, a column says so in its own definition, with <PropLink name="columns.exportNumberFormat" />, <PropLink name="columns.exportValueFormat" /> and <PropLink name="columns.exportStyle" />. Every export of the grid then agrees - a toolbar button, a context menu, a report that runs on its own:

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="column-export-props"
```

## Grouped grids become Excel outlines

A grouped grid is exported the way Excel's own Subtotal command lays out a sheet:

- **Each group row is in the file, above its rows,** with a button in the margin that collapses and expands it. The groups that are collapsed in the grid open collapsed in Excel.
- **The aggregated values are `SUBTOTAL` formulas** - `=SUBTOTAL(9,E3:E14)` - so the totals follow the numbers when somebody edits them in Excel.
- **A Grand Total row** closes the sheet.

Your aggregation reducers are code, so the export can't read a formula out of them. It finds it from the values: it computes Excel's functions over the cells it's about to write, and keeps the one that gives the grid's value for every group. A reducer that no Excel function reproduces - a count of distinct values, a weighted average - is written with the grid's own numbers, and the export tells you so with a warning.

<DemoDescription>

The grid is grouped by stack, then by language, and the frontend group starts collapsed. Export it: in Excel, frontend is collapsed, and the group rows hold `SUBTOTAL` formulas for the salaries and the average ages. The count of countries can't be written as an Excel function, so it gets the grid's numbers, and the warning is shown under the buttons.

</DemoDescription>

```tsx file="/docs/learn/exporting/exporting-groups-outline-example.demo.tsx" title="A grouped grid as an Excel outline"
```

Tree grids are exported as an outline too. See [Exporting Groups and Pivots](/docs/learn/exporting/exporting-groups-and-pivots) for all of it.

## Pivots, as you see them or as a PivotTable

A pivoted grid is exported as you see it: the group rows on the left, as an outline, a column for each generated pivot column, and the pivot's column groups as merged header cells.

With <ExportLink name="pivotTable" />, the pivot is written as a native Excel PivotTable instead:

```tsx file="/docs/learn/exporting/exporting-groups-and-pivots.snippet.tsx" region="pivot-table"
```

The file then has the rows on a second sheet and the definition of the table on the first. Whoever opens it can move the fields around, filter the table and change its functions. Your <DPropLink name="groupBy" /> fields are the row fields, the <DPropLink name="pivotBy" /> fields are the column fields and the reducers are the value fields - each one checked against the grid's values, like the `SUBTOTAL` formulas. This option is experimental, and it's off by default.

<DemoDescription>

The grid is grouped by stack and language, and pivoted by whether the developers can design. "Export to Excel" writes the pivot as fixed cells, and "Export as a PivotTable" writes a native PivotTable, with a Developers sheet for the rows it reads.

</DemoDescription>

```tsx file="/docs/learn/exporting/exporting-pivot-example.demo.tsx" title="A pivoted grid in Excel"
```

## The look of the file

The default file is plain: bold header cells on a light fill, and nothing else. When you want the file to look like the grid, two options carry the look over:

```tsx file="/docs/learn/exporting/export-styles.snippet.tsx" region="theme-option"
```

- <ExportLink name="styles" /> writes the grid's own styles - <PropLink name="rowStyle" />, the column <PropLink name="columns.style">style</PropLink> objects and functions, the alignments.
- <ExportLink name="theme" /> reads the grid's theme from its CSS variables, so a dark theme gives a dark file.

[Export Styles](/docs/learn/exporting/export-styles) has the details, and the list of what Excel can show.

## CSV that opens as columns

CSV has no fixed separator: Excel reads a CSV file with the separators of the user's locale. A file with `,` between the fields opens as one column of text in a German or a French Excel.

So the defaults of <ExportLink name="exportToCsv" /> follow the browser's locale - `;` and a decimal comma where Excel expects them - and a user's file opens in their Excel as columns of numbers. For a file another program reads, fix the format with <ExportLink name="separator" /> and <ExportLink name="decimalSeparator" />.

Two more defaults that matter in a file built from user data:

- **Formula escaping.** A text value that starts with `=`, `+`, `-` or `@` gets a single quote in front, so a spreadsheet shows it as text and doesn't run it.
- **A byte order mark,** so Excel on Windows reads accented characters correctly.

With a tab as the separator, `exportToCsv` also gives you the text a spreadsheet pastes into cells - the docs have a [copy to clipboard recipe](/docs/learn/exporting/excel-export#copy-the-selection-to-the-clipboard) built on it.

## Large exports

The file functions work in small steps and let the page respond in between, so a large export doesn't freeze it. <ExportLink name="onProgress" /> tells you how far the export is, and an `AbortSignal` cancels it:

```tsx file="/docs/learn/exporting/excel-export.snippet.tsx" region="progress"
```

Whatever the export had to change to write the file - a value Excel can't hold, rows a lazy source never loaded, a reducer written as fixed values - is reported once, at the end, as a list of [warnings](/docs/learn/exporting/excel-export#warnings) with a code each.

## Only in your bundle if you import it

The export code isn't part of the grid. The functions are separate exports of the package, and an app that doesn't import them ships none of it. An app that only needs CSV imports only `exportToCsv`, and ships none of the Excel code.

The Excel writer is our own, with no dependencies. Measured in a minified production build, `exportToExcel` adds about 39 kB (gzipped) to an app, and `exportToCsv` about 16 kB. Both numbers have a budget, and a build of any of the three packages fails when it goes over.

## How the files are checked

A spreadsheet file that looks fine in one app can be refused by another. So the test suite writes a few hundred files - flat grids, column groups, outlines, pivots, formulas, links, styles, values at the edge of what Excel can hold - and CI checks every one of them:

- against the Office Open XML schema, with the validator of Microsoft's Open XML SDK;
- by reading them back with two independent libraries, and comparing every cell with what the test expected;
- by opening them in LibreOffice;
- and, every night, by importing them into Google Sheets and reading the cells and the pivot tables back.

The same export tests run against the React, the Vue and the Angular grid.

## Upgrading

`12.0.0` is a major version because of two small changes:

- **<PropLink name="columns.valueFormatter" /> is deprecated.** It still works; rename it to <PropLink name="columns.valueFormat">valueFormat</PropLink>, which takes the same function.
- **On a pivot cell, `rawValue` is now the value of that cell.** It used to be the result of the row for the column's field, which you can still read from `rowInfo.reducerResults`. See [the value of a pivot cell](/docs/learn/grouping-and-pivoting/pivoting/customizing-pivot-columns#the-value-of-a-pivot-cell).

The three packages share their version, as always:

```sh
npm install @infinite-table/infinite-react@12
# or
npm install @infinite-table/infinite-vue@12
# or
npm install @infinite-table/infinite-angular@12
```

The docs have four new pages - [Excel Export](/docs/learn/exporting/excel-export), [CSV Export](/docs/learn/exporting/csv-export), [Exporting Groups and Pivots](/docs/learn/exporting/exporting-groups-and-pivots) and [Export Styles](/docs/learn/exporting/export-styles) - and a reference for the [export functions](/docs/reference/export-functions), all of them in the <a href="/vue/docs/learn/exporting/excel-export" data-framework-explicit="" className="text-link hover:underline underline-offset-5 hover:text-link/80">Vue</a> and the <a href="/angular/docs/learn/exporting/excel-export" data-framework-explicit="" className="text-link hover:underline underline-offset-5 hover:text-link/80">Angular</a> docs too.

If a file doesn't open the way you expect in your spreadsheet app, we want to know: open an issue on [GitHub](https://github.com/infinite-table/infinite-react/issues) and attach the file.
