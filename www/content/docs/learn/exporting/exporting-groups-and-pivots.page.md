---
title: Exporting Groups and Pivots
description: Export a grouped, tree or pivoted React Infinite Table DataGrid to Excel - as an Excel outline, with live SUBTOTAL formulas, a Grand Total row and the pivot's column groups
vue:
  description: Export a grouped, tree or pivoted Vue Infinite Table DataGrid to Excel - as an Excel outline, with live SUBTOTAL formulas, a Grand Total row and the pivot's column groups
angular:
  description: Export a grouped, tree or pivoted Angular Infinite Table DataGrid to Excel - as an Excel outline, with live SUBTOTAL formulas, a Grand Total row and the pivot's column groups
---

A grouped grid exports to Excel as an outline, the way Excel's own Subtotal command lays out a sheet: each group row is in the file above its rows, with a button in the margin that collapses and expands it. The aggregated values of the group rows are `SUBTOTAL` formulas, so they follow the numbers when you change them in Excel, and a Grand Total row closes the sheet. Tree grids and pivoted grids are exported as an outline too.

There's nothing to turn on: <ExportLink name="exportToExcel" /> does it for every grouped grid. This page explains what the file holds, and the options that change it - <ExportLink name="outline" />, <ExportLink name="aggregations" />, <ExportLink name="grandTotal" />, <ExportLink name="labels" /> and, for a pivoted grid, <ExportLink name="pivotTable" />. For the export functions themselves, start with [Excel Export](./excel-export).

<DemoDescription>

The grid is grouped by stack, then by language, and the frontend group starts collapsed. Export it: in Excel, frontend is collapsed - its rows are in the file, hidden - and the group rows hold `SUBTOTAL` formulas for the salaries (a sum) and the average ages. The count of countries can't be written as an Excel function, so it gets the grid's numbers, and the export reports a `reducer-fixed` warning, shown under the buttons. With plain rows, the Grand Total row isn't written.

</DemoDescription>

```tsx file="exporting-groups-outline-example.demo.tsx" title="A grouped grid as an Excel outline"
```

## The outline

- **Every group row is a row of the file,** above the rows of its group. The rows of a group are one outline level below its group row, so Excel's level buttons (`1`, `2`, `3`… in the top left corner) show the top groups only, the groups down to the next level, or every row.
- **Collapsed groups stay collapsed.** A group that is collapsed in the grid has its rows in the file, hidden - use the group's outline button to show them. The file says nothing more than that: spreadsheet apps disagree on which group a "collapsed" mark on a row belongs to, and some would hide rows of other groups. Without the mark, an app may draw the button of a collapsed group as `-` over its hidden rows (Google Sheets does): click it twice. To leave them out of the file instead, see [Which rows](./excel-export#which-rows).
- **Group rows are bold.** The group column holds the group's key, with the value rules of the grouped field's column: a number or a date key is a number or a date cell, with that column's [number format](./excel-export#number-formats). In a single group column, each key is indented one step per level (an Excel indent, so the cell holds the plain key).
- **No filter buttons:** a sheet with group rows gets no AutoFilter, which would sort and filter group rows as if they were data.
- **Nesting:** Excel has 7 outline levels. Rows nested deeper are written at level 7, and reported as `outline-clamped`.
- **Rows left out by `rows`:** when your <ExportLink name="rows" /> function rejects a group row, the rows of that group move up one level. The `'selected'` rows of a partly selected group are written without their group row.

To choose which groups the file opens with collapsed, pass a function as <ExportLink name="outline" />. It's called with each group row, and returns `'expanded'` or `'collapsed'`:

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="outline-function" neutral
```

## Aggregations as SUBTOTAL formulas

In a column that has an [aggregation reducer](../grouping-and-pivoting/group-aggregations), each group row's cell is a `SUBTOTAL` formula over the rows of its group - `=SUBTOTAL(9,E3:E14)` - with the grid's value stored as its result. Excel's `SUBTOTAL` skips the other `SUBTOTAL`s in its range, so the nested group rows aren't counted twice, and the totals change when you edit the numbers in Excel.

A column's reducer is the one whose key is the column's id, or else the one on the column's `field`. The export writes one of these functions:

| `ExcelAggregation` | Excel function | `SUBTOTAL` code |
| --- | --- | --- |
| `'sum'` | `SUM` | 9 |
| `'average'` | `AVERAGE` | 1 |
| `'count'` | `COUNT` - the cells that hold a number | 2 |
| `'countA'` | `COUNTA` - the cells that aren't empty | 3 |
| `'min'` | `MIN` | 5 |
| `'max'` | `MAX` | 4 |

### Which function

A reducer is code, so the export finds the function from the values:

- It computes the six functions over the cells about to be written, for every group, and keeps the one that gives the grid's value for each group and for the grid's grand total.
- When several of them give the same values - groups of one row, for example - the reducer's key decides, when the key is the name of a function: `sum`, `total`, `avg`, `average`, `count`, `countA`, `min` or `max`, in any case. Nothing is read out of a longer key (`salarySum`) or of the reducer's `name`, which is a label for your UI.
- When no function gives the grid's values, or several still do, the reducer is written as fixed values (the grid's own) and reported as `reducer-fixed`. A count of distinct values, a weighted average or a list of names are written this way.
- The check uses the values the file gets: a <ExportLink name="cell" /> callback that changes them changes what the formula must give.

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="reducer-names" neutral
```

To name the function yourself, use <ExportLink name="aggregations" />, by reducer key. It replaces the search, not the check: if the function doesn't give the grid's values, the reducer is still written as fixed values, with `reducer-fixed`. `false` writes the grid's values, with no warning.

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="aggregations-option" neutral
```

### Formats and the cell callback

- The column's [number format](./excel-export#number-formats) applies to sums, averages, minimums and maximums. Counts are written with Excel's General format.
- The <ExportLink name="cell" /> callback is called for a `SUBTOTAL` cell too, with the grid's value as `rawValue` and `cell.formula` set. A `numberFormat` and a `style` it returns apply, and the formula stays. A returned `value` is ignored, so the stored result always matches the formula; `null` writes an empty cell; a returned `formula` replaces the `SUBTOTAL`.

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="subtotal-cell" neutral
```

### When some rows of a group aren't exported

When <ExportLink name="rows" /> (or a selection) leaves out some rows of a group, the group's formula covers the rows that are in the file, and its stored result is computed from them: the file shows the total of the exported rows, not the grid's. A group with none of its rows in the file gets an empty cell. So does every partly exported group of a reducer written as fixed values, since the grid's value counts rows the file doesn't have. Both are reported as `total-empty`.

## The Grand Total row

A grouped grid's file ends with a Grand Total row:

- It's below the last row, outside the outline, and bold. Its label, `Grand Total`, is in the group column (or, with no group column, in the first column with no total).
- Each aggregated column gets a `SUBTOTAL` over all the rows, with the grid's grand total stored as its result - or the grid's grand total as a fixed value, for a reducer written as fixed values.
- The <ExportLink name="cell" /> callback is called for its cells with `isGrandTotal: true` and `rowInfo: null`.

<ExportLink name="grandTotal" /> leaves it out, and <ExportLink name="labels" /> changes its label:

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="grand-total" neutral
```

A grid with no `groupBy` has no group values to check a function against. Its file gets a Grand Total row when you name the function of at least one reducer in <ExportLink name="aggregations" /> - the DataSource still needs the <DPropLink name="aggregationReducers" />:

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="ungrouped-grand-total" neutral
```

## Plain rows

`outline: false` writes the group rows as plain rows: not bold, with no outline levels, no formulas and no Grand Total row. A plain group row holds the grid's value for the whole group - also when <ExportLink name="rows" /> left out some of its rows. Exports with <ExportLink name="cells" />, CSV files and <ExportLink name="getExportData" /> always write group rows this way.

To write the data rows only, with no group row, filter them out. That sheet has no group rows, so it gets Excel's filter buttons:

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="outline-false" neutral
```

## Tree grids

A [tree grid](../tree-grid/overview) is exported as an outline too: each node is one level below its parent node, and the tree column is indented by level.

- A collapsed node is collapsed in the file; the nodes under it are in the file, hidden. <ExportLink name="outline" /> as a function is called with each parent node (`rowInfo.isTreeNode` is `true`).
- There are no `SUBTOTAL` formulas and no Grand Total row: a parent node holds its own data, so a total of its subtree would count the nested parents too.
- `outline: false` writes a flat sheet: the tree column stays indented, and the sheet gets Excel's filter buttons.

## Pivoted grids

A [pivoted grid](../grouping-and-pivoting/pivoting/overview) is exported as you see it: the group rows on the left, as an outline, and a column for each generated pivot column. To write it as an Excel PivotTable instead, see [A native PivotTable](#a-native-pivottable).

<DemoDescription>

The grid is grouped by stack and language, and pivoted by whether the developers can design. Show the exported header, then pivot by hobby too or add the average age: the header of the file changes shape with the grid's. "Export to Excel" writes the pivot as fixed cells: the file gets a Grand Total row, labelled "All developers", and "Stack / Language" heads the group column. "Export as a PivotTable" writes [a native PivotTable](#a-native-pivottable) with the same labels, and a Developers sheet with the rows it reads.

</DemoDescription>

```tsx file="exporting-pivot-example.demo.tsx" title="A pivoted grid in Excel"
```

- **Header:** the pivot column groups are merged header cells, as [column groups](./excel-export#column-groups) are. The shape follows the pivot:

  | `pivotBy` fields | Reducers | Header rows | The last header row holds |
  | --- | --- | --- | --- |
  | 1 | 1 | 1 | the pivot keys |
  | 1 | 2 or more | 2: the keys, merged over their columns | the reducer names, under every key |
  | N ≥ 2 | 1 | N: the keys of the first N - 1 fields | the keys of the last field |
  | N ≥ 2 | 2 or more | N + 1: the keys of every field | the reducer names |

- **Totals** are next to their key's columns, never under its merged cell: `yes total` follows the `yes` group. Grand-total columns have no group: their header is on the last header row. The texts are the grid's.
- **Values** are the grid's, as fixed numbers. There are no leaf rows to total, so there are no `SUBTOTAL` formulas, and <ExportLink name="aggregations" /> doesn't apply (it does to [a native PivotTable](#value-fields)).
- **Rows:** the group rows are an outline, collapsed as in the grid or as your <ExportLink name="outline" /> function decides.
- **Grand Total row:** for a pivot computed in the browser, the export adds one, with the grid's reducers over all the rows. It follows <ExportLink name="grandTotal" /> and `labels.grandTotal`, and isn't written with `outline: false`.
- **Labels:** `labels.rowLabels` is the header of the group column, when the grid has one group column (<PropLink name="groupRenderStrategy">groupRenderStrategy</PropLink> `"single-column"`):

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="pivot-labels" neutral
```

`rows: 'all'` and an array of your own rows write the data rows with your columns, not the pivot. In CSV, each column header is the path of its pivot groups (see [CSV Export](./csv-export)).

## A native PivotTable

`pivotTable: true` writes a pivot computed in the browser - a DataSource with <DPropLink name="pivotBy" /> - as an Excel PivotTable, not as fixed cells: whoever opens the file can move its fields, filter it and change its functions. The option is off by default, and it's experimental.

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="pivot-table" neutral
```

The file has two sheets:

- **The PivotTable** is alone on the first sheet (<ExportLink name="sheetName" />, `Sheet1` by default), at cell `A3`.
- **The rows** are on a second sheet (`labels.dataSheet`, `Data` by default): one header row, then the leaf rows that pass the grid's filters, in the grid's sort order.

The file holds no pivot values. It has the rows and the definition of the table, and the spreadsheet app computes the table when it opens the file:

- An app or a previewer that doesn't rebuild pivot tables when it opens a file shows an empty first sheet. The Data sheet is still there.
- Excel asks to save the file when you close it, since it built the table.

The Data sheet has row-level values. An app that must not hand them out keeps `pivotTable: false`: that file has the aggregated values only.

### Fields, layout and totals

| In the grid | In the PivotTable |
| --- | --- |
| <DPropLink name="groupBy" /> | the row fields |
| <DPropLink name="pivotBy" /> | the column fields |
| <DPropLink name="aggregationReducers" /> | the value fields. Several reducers are side by side under each column key, as in the grid |
| <PropLink name="groupRenderStrategy" /> `"single-column"` | Excel's compact form: the row fields share a column |
| <PropLink name="groupRenderStrategy" /> `"multi-column"` | Excel's outline form: a column for each row field |
| <PropLink name="pivotTotalColumnPosition" /> | the subtotal columns of the outer pivot fields. `false` turns them off |
| <PropLink name="pivotGrandTotalColumnPosition" /> | the Grand Total column at the right, written when the prop is set (the grid shows none by default) |
| Collapsed groups | collapsed items, at every group level but the last (which has nothing under it). See below |

The Grand Total row at the bottom follows <ExportLink name="grandTotal" />. Excel puts totals at the end: a `'start'` position isn't carried over.

`labels.rowLabels`, `labels.columnLabels` and `labels.grandTotal` set the captions of the table. Without them, the app writes its own, in its own language.

**Collapsed groups.** The table opens with the grid's groups collapsed, as they are when you export. For that, the file lists the items of each row field that can be collapsed, in the grid's order, and marks the collapsed ones:

- A PivotTable collapses an item everywhere it appears. A group that is collapsed under one parent and expanded under another (`Mexico` under `frontend` only) can't be said: an item is written collapsed when the grid has it collapsed under every parent.
- The keys of the field have to be all text or all numbers. With boolean, date or empty keys, the app builds that field's items itself, in its own order, all expanded.
- The state is the grid's. An <ExportLink name="outline" /> function isn't called for a PivotTable.

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="pivot-table-options" neutral
```

### The Data sheet

Its columns, in this order:

1. **The keys:** a column for each `groupBy` entry, then for each `pivotBy` entry. It holds the key the grid groups by - after the entry's `valueGetter` and `toKey` - and is named by the header of the grid's column for the entry's `field`, or for its `groupField` (the column with that field or that id). Without such a column, or with a header that isn't text, it's named by the `field` or the `groupField`. Numbers, booleans and dates stay typed.
2. **The grid's own columns:** the ones <ExportLink name="columns" /> selects (the visible ones, by default), written as in a flat export, so <ExportLink name="numberFormat" />, <ExportLink name="columnWidth" /> and the <ExportLink name="cell" /> callback apply to them. The table reads the values `cell` returns: an app that turns text such as `'11.5'` into numbers there gets a table that sums them. Only the value and the number format of a cell are written: the Data sheet has no styles and no formulas.
3. **What a value field still needs,** when none of the grid's columns gives it (see [Value fields](#value-fields)): the values of a reducer's `getter` (named by the reducer key), the values of a reducer's `field` (named by the field) and, for a reducer with no `field` and no `getter` that counts rows, a column of 1s (named by the reducer's `name` or key).

Excel needs header names that are unique ignoring case. The key columns keep their names. One of the grid's columns whose name is taken gets its column-group path (`Group / Name`), then ` (2)`, ` (3)`: a grid grouped by `team`, with a "Team" column, gets the headers `Team` (the key) and `Team (2)`.

### Value fields

A PivotTable computes its own values, so each value field is checked against the grid. For each reducer, the export computes Sum, Average, Count, Count Numbers, Min and Max from the cells of the Data sheet, and compares the result with the grid's value for every group at every level and every pivot key. The function that gives the grid's values becomes the value field. A reducer key that is the name of a function breaks ties, as it does for `SUBTOTAL` formulas: see [Which function](#which-function).

- **The cells it reads:** the first of these whose cells give the grid's values:
  1. the exported column that the reducer's `pivotColumn.inheritFromColumn` names (a column id). A reducer whose values come from a `getter` can point at the column that shows them;
  2. for a reducer with a `field`, the exported column bound to that field (without a `valueGetter`);
  3. the reducer's own values, in a column of their own: see [the Data sheet](#the-data-sheet).
- **Naming the function:** an <ExportLink name="aggregations" /> entry names the function to check instead - `'count'` is Count Numbers, `'countA'` is Count. `false` leaves the reducer out of the table.
- **Reducers left out:** a reducer that no function reproduces is left out too. Every reducer left out, a `false` one included, is reported as `pivot-reducer-dropped`, with its key in `reducerKeys`.
- **Names:** a value field is named by the reducer's `name`, or its key. Excel allows no value field with the name of a Data sheet header or of another value field: such a field gets its function in front (`Sum of Salary`), then a number.
- **Formats:** a value field over one of the grid's columns takes that column's [number format](./excel-export#number-formats) - what <ExportLink name="numberFormat" /> returns for it, its `exportNumberFormat`, or its <PropLink name="columns.valueFormat">valueFormat</PropLink> given as data - for a sum, an average, a minimum or a maximum.
- **Blank cells:** where every source cell of a group is blank, a PivotTable shows an empty cell, and the grid shows 0 or the reducer's start value.

### The other options

| Option | With `pivotTable: true` |
| --- | --- |
| `rows: 'visible'` (the default) | the PivotTable |
| `rows` as a function, `rows: 'selected'` | the fixed layout, reported as `pivot-fallback` |
| `rows: 'all'`, `rows` as an array | the flat sheet of data rows, as always. Nothing is reported |
| <ExportLink name="cells" /> | the fixed layout, with no PivotTable. Nothing is reported |
| <ExportLink name="columns" /> | picks the grid's own columns on the Data sheet. The key columns and the fields the table needs are always written |
| <ExportLink name="cell" /> | called for the grid's own columns on the Data sheet: the table reads the values it returns |
| <ExportLink name="header" /> | not called |
| the columns' <PropLink name="columns.exportNumberFormat">exportNumberFormat</PropLink>, and their <PropLink name="columns.valueFormat">valueFormat</PropLink> given as data | used: the format of the value field, and of the column on the Data sheet |
| the columns' <PropLink name="columns.exportValueFormat">exportValueFormat</PropLink> and <PropLink name="columns.exportStyle">exportStyle</PropLink> | not used: Excel computes the table's values from the Data sheet |
| <ExportLink name="headers" /> | ignored: the Data sheet always has its header row |
| <ExportLink name="styles" />, <ExportLink name="theme" /> | ignored: the table has one of Excel's built-in pivot styles |
| <ExportLink name="outline" /> | `false` or a function is ignored, reported as `outline-ignored` |
| <ExportLink name="onProgress" /> | counts the rows of the Data sheet |

The option does nothing in a grid that isn't pivoted. <ExportLink name="exportToCsv" /> and <ExportLink name="getExportData" /> don't have it.

### When the fixed layout is written instead

The export writes the pivot as fixed cells, as it does without the option, and reports `pivot-fallback`, when:

- the pivot is computed on the server, or the source is lazy;
- there are no reducers, or none passes the check;
- `rows` is a function or `'selected'`;
- two keys of one field would be one item in Excel: the same text in another case (`usa` and `USA`), two different blank keys among `null`, `undefined` and `''`, or objects with the same text;
- there are no rows, or more than 1,048,575 (a sheet's rows, less the header row), or more columns than a sheet holds.

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="pivot-table-warnings" neutral
```

### What isn't carried over

Reported as `pivot-header-dropped`, with the `columnIds` and the `columnGroupIds`: a pivot column or a pivot column group whose header you changed, a pivot group hidden through <PropLink name="columnGroupVisibility" />, and `pivotColumnGroups` of your own.

Not reported:

- the grid's texts for the total columns (`yes total`): the app writes its own captions;
- the order of the items of the last row field and of the column fields, which is the app's own. The grid orders its groups by first appearance, and so does the file for the row fields that can be collapsed;
- sorting by a pivot column;
- a group collapsed under some of its parents only: see Collapsed groups, above.

## Lazy loading and server-side data

With [lazy loading](../working-with-data/lazy-loading), the browser holds the rows it has loaded, and the server computes the aggregations:

- The loaded group rows are an outline, with the server's aggregated values as fixed numbers: the export can't check a formula against rows it doesn't have. There's no Grand Total row.
- Rows that were never loaded are skipped, and a group whose rows were never loaded is written without them. Both are reported as `rows-not-loaded`.
- A server-side pivot is written the same way: the loaded rows, the server's values, no Grand Total row.

For a complete file, fetch the rows from your server and export them as a flat sheet: see [Exporting all the rows of a server-side source](./excel-export#exporting-all-the-rows-of-a-server-side-source).

## Warnings

These [warnings](./excel-export#warnings) are about groups and pivots:

| Code | Reported when |
| --- | --- |
| `reducer-fixed` | no Excel function gives a reducer's values: they were written as fixed values. `reducerKeys` names the reducers |
| `total-empty` | a total cell was left empty: the exported rows of its group differ from the grid's, and its value can't be computed from them |
| `outline-clamped` | rows nested deeper than Excel's 7 outline levels were written at level 7 |
| `rows-not-loaded` | a lazy source had rows that were never loaded: they were skipped |
| `pivot-fallback` | `pivotTable: true` couldn't write a [native PivotTable](#when-the-fixed-layout-is-written-instead): the pivot was written as fixed cells |
| `pivot-reducer-dropped` | reducers were left out of a native PivotTable: no Excel function gives their values, or their `aggregations` entry is `false`. `reducerKeys` names them |
| `pivot-header-dropped` | a native PivotTable writes its own header: a changed pivot header, a hidden pivot group or your own pivot column groups weren't carried over. `columnIds` and `columnGroupIds` name them |
| `outline-ignored` | `outline: false` or an `outline` function was given with a native PivotTable, which has no outline |

See the [Export Functions](/docs/reference/export-functions) reference for every option.
