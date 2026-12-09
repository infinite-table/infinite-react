---
title: Error Codes
description: The codes of the Infinite Table warnings and errors in the console - what each one means, and how to fix it
vue: true
angular: true
layout: API
---

When Infinite Table finds a likely mistake, it writes a message with one of these codes to the console.

<FrameworkContent not="angular">

`CSS001`, `DS002`, `LAYOUT001` and `PROP001` are checked **in development only**: the checks are in a separate development build of the package, so they don't make your production bundle larger. Vite, webpack, Next.js, Nuxt and the other bundlers that set the `development` condition load that build while you develop, with nothing to set up. In other setups:

- esbuild: build with `--conditions=development,module`.
- Jest: add `'development'` to [`customExportConditions`](https://jestjs.io/docs/configuration#testenvironmentoptions-object).
- no bundler: load `index.dev.mjs` instead of `index.mjs`.

</FrameworkContent>

<FrameworkContent framework="angular">

`CSS001`, `DS002` and `LAYOUT001` are checked **in development only**: like Angular's own checks, they are removed from an optimized build.

</FrameworkContent>

## Muting the warnings, or sending them elsewhere

Each development warning is also a message of the `debug` logger that the package exports, on the channel `IT:DebugID=<debugId>:DevWarning:<code>`, like the other channels of the grid (see [Debug Logging](/docs/learn/debug-logging)). `<debugId>` is the <PropLink name="debugId" /> of the grid, or `undefined` for a grid without one: `IT:DebugID=undefined:DevWarning:LAYOUT001`.

`debug.onLogIntent` adds a listener that gets every warning before it is printed. To keep one out of the console, call `preventDefault()` on it:

```tsx file="error-codes.snippet.tsx" region="mute-a-warning"
```

`IT:*:DevWarning:*` matches all the warnings, and `IT:DebugID=orders:DevWarning:*` the ones about the grid with the `debugId` `"orders"`.

The listener gets the message in `intent.args[0]`: the same text as the console, with the code and the link to this page. The element of the grid, or the rows with the same key, which the console shows after the message, aren't passed to listeners.

To send the warnings to your own logger instead of the console:

```tsx file="error-codes.snippet.tsx" region="send-the-warnings-elsewhere"
```

`onLogIntent` returns a function that removes the listener. The listeners are called in the order they were added, and all of them get the warning, also after one has called `preventDefault()`: they can tell from `intent.defaultPrevented`. The DevTools extension gets the warnings too.

In a test, collect the warnings and check that there are none:

```tsx file="error-codes.snippet.tsx" region="collect-the-warnings-in-a-test"
```

<PropTable sort openLinked>

<Prop name="CSS001">

> The CSS file of the grid isn't loaded.

Without it the grid has no layout: it can't tell which rows are in view, so it renders **all of them**. With thousands of rows, that blocks the page for a long time.

<FrameworkContent not="angular">

Import the file once, for example where your app starts:

</FrameworkContent>

<FrameworkContent framework="angular">

Add the file to the global styles of your application:

</FrameworkContent>

```tsx file="error-codes.snippet.tsx" region="css-import"
```

The other themes have their own file, which you load next to this one: see [Theming](/docs/learn/theming).

</Prop>

<Prop name="LAYOUT001">

> The grid has no height, so most of its rows don't fit.

The grid doesn't grow with its rows: it renders the ones that fit in its height, and scrolls to the others. Without a height it is as small as its `--infinite-min-height`, 100px by default, which is the header and about one row.

Give it a height:

```tsx file="error-codes.snippet.tsx" region="grid-with-a-height" title="DO: a height for the grid"
```

Or let it fill an element that has one:

```tsx file="error-codes.snippet.tsx" region="grid-that-fills-its-parent" title="DO: fill an element with a height"
```

With `height: 100%`, every element up to the one with a height needs `height: 100%` too. If one of them has no height, the grid has none either.

</Prop>

<Prop name="DS002">

> Two rows have the same primary key, or the rows have none.

The grid finds rows by their <DataSourcePropLink name="primaryKey" />. When two rows share one, it can't tell them apart: selecting one selects both, and an update by key reaches only one of them. In a tree, the key has to be unique among the children of a node.

If the message says that the key is `undefined`, the rows don't have the field that `primaryKey` names. Check the spelling: `"ID"` isn't `"id"`.

When no single field is unique, use a function that combines several:

```tsx file="error-codes.snippet.tsx" region="composite-primary-key" title="DO: combine fields into a unique key"
```

</Prop>

<FrameworkContent not="angular">

<Prop name="PROP001">

> A prop is on the wrong component, which ignores it.

The data, and what is done with it, belongs to `<DataSource />`: <DataSourcePropLink name="data" />, <DataSourcePropLink name="primaryKey" />, <DataSourcePropLink name="groupBy" />, <DataSourcePropLink name="sortInfo" />, <DataSourcePropLink name="filterValue" />, <DataSourcePropLink name="rowSelection" />. How it looks belongs to `<InfiniteTable />`: <PropLink name="columns" />, <PropLink name="rowHeight" />, <PropLink name="columnOrder" />.

```tsx file="error-codes.snippet.tsx" region="props-in-the-right-place" title="DO: sorting and grouping on the DataSource"
```

TypeScript reports this mistake too, except when the props are spread: `<InfiniteTable {...props} />`.

</Prop>

</FrameworkContent>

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