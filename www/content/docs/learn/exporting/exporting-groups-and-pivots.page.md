---
title: Exporting Groups and Pivots
description: Export a grouped, tree or pivoted React Infinite Table DataGrid to Excel - as an Excel outline, with live SUBTOTAL formulas, a Grand Total row and the pivot's column groups
vue:
  description: Export a grouped, tree or pivoted Vue Infinite Table DataGrid to Excel - as an Excel outline, with live SUBTOTAL formulas, a Grand Total row and the pivot's column groups
angular:
  description: Export a grouped, tree or pivoted Angular Infinite Table DataGrid to Excel - as an Excel outline, with live SUBTOTAL formulas, a Grand Total row and the pivot's column groups
---

A grouped grid exports to Excel as an outline, the way Excel's own Subtotal command lays out a sheet: each group row is in the file above its rows, with a button in the margin that collapses and expands it. The aggregated values of the group rows are `SUBTOTAL` formulas, so they follow the numbers when you change them in Excel, and a Grand Total row closes the sheet. Tree grids and pivoted grids are exported as an outline too.

There's nothing to turn on: <ExportLink name="exportToExcel" /> does it for every grouped grid. This page explains what the file holds, and the options that change it - <ExportLink name="outline" />, <ExportLink name="aggregations" />, <ExportLink name="grandTotal" /> and <ExportLink name="labels" />. For the export functions themselves, start with [Excel Export](./excel-export).

<DemoDescription>

The grid is grouped by stack, then by language, and the frontend group starts collapsed. Export it: in Excel, frontend is collapsed - its rows are in the file, hidden - and the group rows hold `SUBTOTAL` formulas for the salaries (a sum) and the average ages. The count of countries can't be written as an Excel function, so it gets the grid's numbers, and the export reports a `reducer-fixed` warning, shown under the buttons. With plain rows, the Grand Total row isn't written.

</DemoDescription>

```tsx file="exporting-groups-outline-example.demo.tsx" title="A grouped grid as an Excel outline"
```

## The outline

- **Every group row is a row of the file,** above the rows of its group. The rows of a group are one outline level below its group row, so Excel's level buttons (`1`, `2`, `3`… in the top left corner) show the top groups only, the groups down to the next level, or every row.
- **Collapsed groups stay collapsed.** A group that is collapsed in the grid is collapsed in the file. Its rows are in the file, hidden - click the group's `+` button in Excel to show them. To leave them out of the file instead, see [Which rows](./excel-export#which-rows).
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
- When several of them give the same values - groups of one row, for example - the reducer's `name`, then its key, decides: `'Average age'`, `avgAge` and `salarySum` all work.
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

A [pivoted grid](../grouping-and-pivoting/pivoting/overview) is exported as you see it: the group rows on the left, as an outline, and a column for each generated pivot column.

<DemoDescription>

The grid is grouped by stack and language, and pivoted by whether the developers can design. Show the exported header, then pivot by hobby too or add the average age: the header of the file changes shape with the grid's. The file gets a Grand Total row, labelled "All developers", and "Stack / Language" heads the group column.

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
- **Values** are the grid's, as fixed numbers. There are no leaf rows to total, so there are no `SUBTOTAL` formulas, and <ExportLink name="aggregations" /> doesn't apply.
- **Rows:** the group rows are an outline, collapsed as in the grid or as your <ExportLink name="outline" /> function decides.
- **Grand Total row:** for a pivot computed in the browser, the export adds one, with the grid's reducers over all the rows. It follows <ExportLink name="grandTotal" /> and `labels.grandTotal`, and isn't written with `outline: false`.
- **Labels:** `labels.rowLabels` is the header of the group column, when the grid has one group column (<PropLink name="groupRenderStrategy">groupRenderStrategy</PropLink> `"single-column"`):

```tsx file="exporting-groups-and-pivots.snippet.tsx" region="pivot-labels" neutral
```

`rows: 'all'` and an array of your own rows write the data rows with your columns, not the pivot. In CSV, each column header is the path of its pivot groups (see [CSV Export](./csv-export)).

## Lazy loading and server-side data

With [lazy loading](../working-with-data/lazy-loading), the browser holds the rows it has loaded, and the server computes the aggregations:

- The loaded group rows are an outline, with the server's aggregated values as fixed numbers: the export can't check a formula against rows it doesn't have. There's no Grand Total row.
- Rows that were never loaded are skipped, and a group whose rows were never loaded is written without them. Both are reported as `rows-not-loaded`.
- A server-side pivot is written the same way: the loaded rows, the server's values, no Grand Total row.

For a complete file, fetch the rows from your server and export them as a flat sheet: see [Exporting all the rows of a server-side source](./excel-export#exporting-all-the-rows-of-a-server-side-source).

## Warnings

These [warnings](./excel-export#warnings) are about groups:

| Code | Reported when |
| --- | --- |
| `reducer-fixed` | no Excel function gives a reducer's values: they were written as fixed values. `reducerKeys` names the reducers |
| `total-empty` | a total cell was left empty: the exported rows of its group differ from the grid's, and its value can't be computed from them |
| `outline-clamped` | rows nested deeper than Excel's 7 outline levels were written at level 7 |
| `rows-not-loaded` | a lazy source had rows that were never loaded: they were skipped |

See the [Export Functions](/docs/reference/export-functions) reference for every option.
