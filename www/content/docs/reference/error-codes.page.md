---
title: Error Codes
description: Infinite Table Error Codes
layout: API
---

<PropTable sort>

<Prop name="DS001">

> The error happens when you pass a new `data` prop on every render.

```tsx file="error-codes.snippet.tsx" region="dont-dont-use-a-new-reference-of-the-data-prop" title="DONT: Dont use a new reference of the data prop on every render"
```

```tsx file="error-codes.snippet.tsx" region="do-use-the-same-reference-of-the-data" title="DO: Use the same reference of the data"
```

</Prop>

<Prop name="EXPORT001">

> The export has more rows than an Excel sheet holds: 1,048,576, the header rows included.

The export fails before it writes anything. Export fewer rows: filter the grid first, pass a <ExportLink name="rows" /> function or a smaller array, or split the rows over several sheets with `exportToExcel({ sheets })`. CSV has no row limit: <ExportLink name="exportToCsv" /> writes any number of rows.

</Prop>

<Prop name="EXPORT002">

> The export has more columns than an Excel sheet holds: 16,384.

The export fails before it writes anything. Pass the columns to export with the <ExportLink name="columns" /> option.

</Prop>

<Prop name="EXPORT003">

> The data source is still loading.

An export of the grid needs its data: export once the data has loaded (when the grid is no longer `loading`). The batches that lazy loading fetches while you scroll don't count as loading.

</Prop>

<Prop name="EXPORT004">

> The Excel file would be larger than 4 GB, the most it can hold.

A part of the file, or the file itself, is over the limit of the zip format the file uses. Export fewer rows or columns, or split them over several files.

</Prop>

<Prop name="EXPORT006">

> A download was asked for where there's no page to download from.

<ExportLink name="exportToExcel" /> and <ExportLink name="exportToCsv" /> download the file by default, and a download needs a page with a `document`. In a worker, a test or another environment without one, pass `download: false` and use the `Blob` the promise resolves with.

</Prop>

<Prop name="EXPORT007">

> The first argument of the export function isn't the api of a live grid.

Pass the grid api that <PropLink name="onReady" /> gives you. A copy made with a spread, or the api kept in a framework's reactive state, works too; an object built by hand, or a copy made through JSON, doesn't. The same error is reported when the grid of that api has been destroyed. To export data without a grid, pass sheet input: `{ sheets }` to `exportToExcel`, `{ sheet }` to `exportToCsv`.

</Prop>

<Prop name="EXPORT008">

> A sheet passed to `exportToExcel({ sheets })` has header rows or merged ranges that can't be written.

The message names the sheet and the cell. Check that:

- every header row has one entry per column;
- a `colSpan` or `rowSpan` is a whole number of 1 or more, stays inside the header, and the entries it covers are `null`;
- a `filler` has no value or span, and isn't on the last header row;
- each `merges` entry is a range like `'A1:C2'` inside the sheet, and doesn't share a cell with another range or a header span.

See <ExportLink name="ExcelSheet" /> and <ExportLink name="ExportHeaderCell" />.

</Prop>

<Prop name="EXPORT009">

> The CSV options can't be written.

- <ExportLink name="separator" /> must be one character, and not a double quote, a carriage return or a line feed.
- <ExportLink name="decimalSeparator" /> must be `'.'` or `','`.
- Both can't be `','`.

The export fails before it writes anything. See [Separators and the decimal mark](/docs/learn/exporting/csv-export#separators-and-the-decimal-mark).

</Prop>

</PropTable>