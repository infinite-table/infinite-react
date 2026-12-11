---
title: Error Codes
description: The codes of the Infinite Table warnings and errors in the console - what each one means, and how to fix it
vue: true
angular: true
layout: API
---

When Infinite Table finds a likely mistake, it writes a message with one of these codes to the console.

<FrameworkContent not="angular">

`CSS001`, `DS002`, `LAYOUT001` and `PROP001` are [development warnings](/docs/learn/development-warnings): they are checked while you develop, and not in production. See that page for how to mute them or send them elsewhere.

</FrameworkContent>

<FrameworkContent framework="angular">

`CSS001`, `DS002` and `LAYOUT001` are [development warnings](/docs/learn/development-warnings): they are checked while you develop, and not in production. See that page for how to mute them or send them elsewhere.

</FrameworkContent>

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

<Prop name="DS003">

> With lazy loading in batches, a response of the `data` function has no `totalCount`.

With <DataSourcePropLink name="lazyLoad" /> and a `batchSize`, the grid asks the <DataSourcePropLink name="data" /> function for one batch of rows at a time. The function returns `{ data, totalCount }`: the rows of the batch, and the number of all the rows. The grid needs that number for the height of its scrollbar, and to know which rows to ask for next.

Without `totalCount`, or when the function returns an array, the grid takes the number of rows in the response as the number of all the rows: it shows the first batch, and never asks for the next one.

```ts file="error-codes.snippet.tsx" region="lazy-load-without-total-count" title="DON'T: return only the rows of the batch" neutral
```

```ts file="error-codes.snippet.tsx" region="lazy-load-with-total-count" title="DO: return the number of all the rows too" neutral
```

With a filter, `totalCount` is the number of rows that match it. With grouping, the response for a group has the number of rows, or groups, in that group: see [Server side grouping with lazy loading](/docs/learn/grouping-and-pivoting/grouping-rows#server-side-grouping-with-lazy-loading). Without a `batchSize`, each response has all the rows of its level, and `totalCount` can be left out.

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

> The `data` of the DataSource is a new array or function on almost every render.

Each new `data` is used again: a function is called again, and an array is sorted, filtered and grouped again. The warning shows when `data` changes 10 times in 200 ms, which happens when a component that re-renders often creates the `data` as it renders.

```tsx file="error-codes.snippet.tsx" region="dont-dont-use-a-new-reference-of-the-data-prop" title="DONT: Dont use a new reference of the data prop on every render"
```

```tsx file="error-codes.snippet.tsx" region="do-use-the-same-reference-of-the-data" title="DO: Use the same reference of the data"
```

</Prop>

<Prop name="DS010">

> The `data` function isn't called again when sorting or filtering changes.

With a `data` function, the DataSource sorts and filters the rows the function returned in the browser. That's what you want when the function returns all the rows. If your server should sort or filter, set <DataSourcePropLink name="shouldReloadData" /> to `{ sortInfo: true, filterValue: true }`: the function then gets the `sortInfo` and the `filterValue`, and is called again when they change.

As sorting in the browser is often what is wanted, this one isn't printed by default. To see it, set `localStorage.debug = 'IT:*:DevWarning:DS010'` and reload the page: see [Debug Logging](/docs/learn/debug-logging).

</Prop>

<Prop name="DS011">

> A filter function replaces the column filters.

A <DataSourcePropLink name="filterFunction" /> or a <DataSourcePropLink name="treeFilterFunction" /> replaces the built-in filtering. When there are column filters (<DataSourcePropLink name="filterValue" />), they are not applied: typing in a column filter changes nothing. To apply them too, call `defaultFilterFunction`, which the package exports, from your function: it gets the `filterValue` and the `filterTypes` it needs as parameters.

</Prop>

<Prop name="DS012">

> A `treeFilterFunction` changed the children of a node.

A <DataSourcePropLink name="treeFilterFunction" /> must not change the nodes it gets: the node keeps the children it had, and the tree shows the wrong ones. Return a new node instead: `filterTreeNode(data)`, which the function gets as a parameter, returns the node with its children filtered.

</Prop>

<Prop name="DS013">

> The `data` function failed.

The <DataSourcePropLink name="data" /> function threw, or the promise it returned was rejected. The error is logged after the message. The grid keeps the rows it had; with lazy loading, it asks for the missing rows again when they are needed.

A call that is no longer needed isn't logged when it fails: its params changed since (the sort changed again, for example), or a newer call already gave the rows.

In production builds, the error is logged too, without the code.

</Prop>

<Prop name="SORT001">

> The sort type isn't known.

A sort is by a `type` that isn't one of the <DataSourcePropLink name="sortTypes" />, so the values are sorted as text. Use one of the built-in types (`'string'`, `'number'`, `'date'`), or add yours to `sortTypes`, with the function that compares two values.

</Prop>

<Prop name="FILTER001">

> A filter of the `filterValue` has a filter type or an operator that the DataSource doesn't have, so it is ignored.

Each item of the <DataSourcePropLink name="filterValue" /> has a filter `type`, which has to be one of the <DataSourcePropLink name="filterTypes" />, and an `operator` of that type. The built-in types are `string`, with the operators `includes`, `eq`, `startsWith` and `endsWith`, and `number`, with `eq`, `neq`, `gt`, `gte`, `lt` and `lte`. The built-in filtering skips an item with another type or operator: no rows are filtered by it.

```tsx file="error-codes.snippet.tsx" region="unknown-filter-operator" title="DON'T: an operator the filter type doesn't have"
```

```tsx file="error-codes.snippet.tsx" region="known-filter-operator" title="DO: the operators of the filter types"
```

To filter with a type or an operator of your own, add it to the `filterTypes`: see [Extending existing filters](/docs/learn/filtering/extending-existing-filters).

When the server filters, with lazy loading, or with <DataSourcePropLink name="shouldReloadData" /> `{ filterValue: true }` or live pagination and no filter function, the `data` function gets the `filterValue` without the items with an unknown type. When no other item is left, it gets the `filterValue` as it is, and there is no warning. The operators aren't checked then: your server can have operators of its own.

Without lazy loading, a <DataSourcePropLink name="filterFunction" /> or a <DataSourcePropLink name="treeFilterFunction" /> gets every item and can handle types and operators of its own, so the items aren't checked then. When it calls `defaultFilterFunction`, that one skips the items it doesn't know.

</Prop>

<Prop name="COL001">

> The `field` of a column looks like a misspelled property of the rows.

None of the first 50 rows has the `field` of the column, not even with an empty value, so the cells of the column are empty. And the rows have a property with almost the same name - `firstName` for `firstname` or `first_name`, or one or two letters apart - which the message names. Field names are case-sensitive.

A field that looks like none of the properties isn't reported: the rows can get it later, from updates. Neither is a column with a `valueGetter`, `renderValue` or `render`, which can show something else, nor a lazy-loaded DataSource. In a tree, only the leaf nodes are checked.

</Prop>

<FrameworkContent not="angular">

<Prop name="COL002">

> `columns` is a new object on almost every render.

Each new `columns` object makes the grid compute its columns again. The warning shows when `columns` changes 10 times in 200 ms, which happens when a component that re-renders often creates the columns as it renders.

</Prop>

</FrameworkContent>

<Prop name="COL003">

> A column has nothing to show.

The column has no `field`, no `valueGetter`, and no `renderValue` or `render`, so its cells are empty. Give it the `field` of the rows it shows, or a `valueGetter` or `renderValue` that computes what to show. The types allow such a column, so TypeScript doesn't report it.

A column with a `style` or a `className` of its own isn't reported: it is often there for its look, as a spacer.

</Prop>

<Prop name="COL010">

> The `valueFormat` of a column was refused by `Intl`.

The options of the <PropLink name="columns.valueFormat" /> aren't valid for `Intl.NumberFormat` or `Intl.DateTimeFormat` - for example an unknown currency code - or the <PropLink name="locale" /> isn't valid. The values of the column are shown as they are. The message has the error `Intl` gave.

</Prop>

<Prop name="COL011">

> A column group is in a group that doesn't exist.

The `columnGroup` of a column group names a group that isn't in `columnGroups`, so the group is shown at the top level. Add the missing group, or check the spelling. See [Column Grouping](/docs/learn/columns/column-grouping).

</Prop>

<Prop name="DEPR001">

> `valueFormatter` is deprecated.

Rename it to <PropLink name="columns.valueFormat" />, which takes the same function. A column, or a column type, with both uses `valueFormat`.

</Prop>

<FrameworkContent not="angular">

<Prop name="PROP002">

> A change of a controlled prop was dropped, because nothing listens to it.

<FrameworkContent framework="react">

When you pass `sortInfo`, the component shows that value, and calls `onSortInfoChange` when it changes - when the user sorts by a column, for example. Without `onSortInfoChange`, nothing updates `sortInfo`, so the change has no effect. To keep the change, pass `onSortInfoChange` and update `sortInfo` with the value it gets. Or pass `defaultSortInfo` instead, and the component keeps the value itself.

</FrameworkContent>

<FrameworkContent framework="vue">

When you bind `:sortInfo`, the component shows that value, and emits `update:sortInfo` when it changes - when the user sorts by a column, for example. With a one-way binding nothing updates `sortInfo`, so the change has no effect. To keep the change, use `v-model:sortInfo`. Or pass `defaultSortInfo` instead, and the component keeps the value itself.

</FrameworkContent>

The same goes for the other props that the user changes: `groupBy`, `filterValue`, `rowSelection`, `cellSelection`, `groupRowsState`, `columnOrder`, `columnVisibility`, `columnSizing`, `columnPinning`, `activeRowIndex`, `activeCellIndex`, `rowDetailState` and the others like them. A value that shouldn't change is fine: then the warning only says that a change had no effect.

</Prop>

</FrameworkContent>

<Prop name="PROP003">

> A prop and its default are both passed.

`sortInfo` and `defaultSortInfo`, for example: the component uses `sortInfo`, and ignores `defaultSortInfo`. Pass one of them: the prop to keep the value yourself, or the default to let the component keep it.

</Prop>

<Prop name="PROP004">

> A prop that was removed in version 10 is passed, and ignored.

`sortMode`, `filterMode` and `groupMode` were removed in version 10. Code written for older versions still has them, and so does code generated from older docs. Without an error from TypeScript - in JavaScript, in a template, or when the props are spread - they are ignored.

- `sortMode`, `filterMode` or `groupMode` set to `"local"`: remove the prop. The DataSource sorts, filters and groups in the browser by default.
- `sortMode` set to `"remote"`: set <DataSourcePropLink name="shouldReloadData" /> to `{ sortInfo: true }`.
- `filterMode` set to `"remote"`: set `shouldReloadData` to `{ filterValue: true }`.
- `groupMode` set to `"remote"`: set `shouldReloadData` to `{ groupBy: true }`.

```tsx file="error-codes.snippet.tsx" region="removed-props" title="DON'T: a prop removed in version 10"
```

```tsx file="error-codes.snippet.tsx" region="should-reload-data" title="DO: shouldReloadData, to sort on the server"
```

With `shouldReloadData`, the `data` function gets the `sortInfo`, `filterValue` or `groupBy` in its params, and is called again when they change. The rows it returns are shown as they are. With <DataSourcePropLink name="lazyLoad" />, all three are done on the server by default, and with <DataSourcePropLink name="livePagination" /> sorting and filtering are. See [Sorting and Filtering the Data Yourself](/docs/learn/working-with-data/sorting-and-filtering-the-data-yourself).

</Prop>

<Prop name="EDIT001">

> The edited row is no longer in the data.

The data changed while a cell was being edited - a new `data`, a filter, or an update that removed the row - so the edit can't be saved. The callback named in the message isn't called.

</Prop>

<Prop name="API001">

> `getCellValues` found no column or row.

There is no column with the given id, or no row at the given index or with the given primary key, so it returned `null`.

</Prop>

<Prop name="API002">

> `getSelectedPrimaryKeys` was called for a lazy-loaded DataSource.

It can only return the keys of the rows that are loaded, which aren't all of them. Read the row selection itself instead: <DataSourcePropLink name="rowSelection" /> has the selected and the deselected keys and groups.

</Prop>

<Prop name="API003">

> A method of the row detail api did nothing: the grid has no row detail state.

`expandRowDetail` and `collapseRowDetail` change the <PropLink name="rowDetailState" />. Pass `rowDetailState` or `defaultRowDetailState` to the grid, with the rows that start expanded, if any.

</Prop>

<Prop name="API004">

> A method of the keyboard navigation api for rows was called while the grid navigates cells.

The <PropLink name="keyboardNavigation" /> of the grid isn't `"row"`, so the method did nothing. Set `keyboardNavigation` to `"row"`, or use the methods for cells.

</Prop>

<Prop name="API005">

> A method that adds or removes rows was called for a lazy-loaded DataSource.

With <DataSourcePropLink name="lazyLoad" />, the [DataSource API](/docs/reference/datasource-api) doesn't add, insert or remove rows: `addData`, `insertData`, `removeData`, `replaceAllData` and the other methods that add or remove rows leave the rows as they are. `updateData` and `updateDataArray` change the rows that are loaded (see [Changing the data](/docs/learn/working-with-data/lazy-loading#changing-the-data)), except in a tree, where no method changes the nodes.

Make the change where the data comes from, then give <DataSourcePropLink name="refetchKey" /> a new value: the DataSource loads the rows again. With an array as `data`, pass a new array instead.

</Prop>

<Prop name="API006">

> A row inserted next to a row that isn't there was not added.

<DApiLink name="insertData" /> and <DApiLink name="insertDataArray" /> with `position: 'before'` or `'after'` insert the rows next to the row with the given `primaryKey`. When no row has that primary key, the rows aren't added.

Check the key, and its type: the number `1` and the string `"1"` are different keys. To add rows that don't go next to a row, use `position: 'start'` or `'end'`.

It is checked when the changes are applied, at the end of the batch, so a row added earlier in the same batch is there. A row removed by an earlier call is gone, unless it was removed in the same batch: then the rows inserted before or after it take its place. When there are no rows at that point (none in the grid, or all of them removed earlier in the same batch), the rows are added at the end, without a warning.

In tree data, the same goes for a `primaryKey` that no node has, and for a `nodePath` with no node at it. A call with a `nodePath` waits for the node by default (`waitForNode`), and logs an error when it doesn't come in time, so for a `nodePath` the warning is about a call with `waitForNode: false`, or about a node under a node that an earlier call in the same batch removed. When there are no top-level nodes at that point, the nodes are added at the end, without a warning. To add nodes as the first or last children of a node, use `position: 'start'` or `'end'` with its `nodePath`.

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