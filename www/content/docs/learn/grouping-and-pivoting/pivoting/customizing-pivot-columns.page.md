---
title: Customizing Pivot Columns
vue: true
angular: true
---

There are a number of ways to customize the generated pivot columns and we'll cover each of them in this page. For a longer walkthrough with live demos, see [customizing generated pivot columns](/blog/2026/09/03/customizing-generated-pivot-columns).

You can pass a column object (or a function that returns one) in three places. Choose the one that matches the scope you want:

1. <PropLink name="pivotColumn" /> on `<InfiniteTable />` — every generated pivot column
2. <DataSourcePropLink name="pivotBy.column" /> — all columns in the group generated for that pivot field
3. <DataSourcePropLink name="aggregationReducers" nocode>aggregationReducers.pivotColumn</DataSourcePropLink> — only columns generated for that aggregation

Those objects have the same shape as a normal <PropLink name="columns">column</PropLink>, so you can set header, size, style, <PropLink name="columns.defaultSortable" nocode>defaultSortable</PropLink>, and so on.

## Global: the `pivotColumn` prop

<PropLink name="pivotColumn" /> is applied to **every** generated pivot column (leaf values and totals). Use it to override inherited column properties(sortability, width, headers, etc).

```tsx file="customizing-pivot-columns.snippet.tsx" region="global-the-pivotcolumn-prop"
```

You can also pass a function when the config should depend on the generated column — for example to make leaf columns sortable but keep totals unsortable:

```tsx file="customizing-pivot-columns.snippet.tsx" region="pivot-column-function"
```

## Per pivot field: `pivotBy.column`

<DataSourcePropLink name="pivotBy.column" /> applies to all pivot columns in the column group generated for that `field`. Use it when only one pivot level should be customized — for example, make every `canDesign` column sortable, without touching the `country` group.

```tsx file="customizing-pivot-columns.snippet.tsx" region="per-pivot-field-pivotby-column" neutral
```

A function receives the generated column, so you can vary the header (or any other property) per pivot value:

```tsx file="customizing-pivot-columns.snippet.tsx" region="pivot-by-column-function" neutral
```

## Per aggregation: `aggregationReducers.pivotColumn`

Each <DataSourcePropLink name="aggregationReducers">reducer</DataSourcePropLink> can define a `pivotColumn`. That config is applied only to columns generated for **that** aggregation — so you can make `salary` columns sortable and leave a `count` aggregation as it is.

```ts file="customizing-pivot-columns.snippet.tsx" region="per-aggregation-aggregationreducers-pivotcolumn" neutral
```

<DPropLink name="aggregationReducers.pivotColumn" /> on a reducer can also choose which original column to inherit from, or opt out of inheritance entirely — see below.

## Inheriting from initial columns

Pivoting is all about aggregations, so you need to specify the <DataSourcePropLink name="aggregationReducers">reducers</DataSourcePropLink> that will aggregate your data. Each reducer can have a `field` property that specifies the field that will be used for aggregation.

If the table <PropLink name="columns"/> collection already has a column bound to the `field` used in the aggregation, the column configuration will be inherited by the generated pivot column. Override that with <DPropLink name="aggregationReducers.pivotColumn.inheritFromColumn" /> — pass another column id to inherit from that column instead, or `false` to inherit from none. See the <DPropLink name="aggregationReducers.pivotColumn" /> reference for the full column config you can set on the reducer.

```ts file="customizing-pivot-columns.snippet.tsx" region="inheriting-from-initial-columns" neutral
```

```tsx file="pivot-column-inherit-example.demo.tsx" title="Pivot columns inherit from original columns bound to the same field"
```

### The format of the values

The <PropLink name="columns.valueFormat">valueFormat</PropLink> of the column is inherited when it's given as data (`Intl` options): the pivot columns that sum the salaries show their totals as the salaries are shown.

```ts file="customizing-pivot-columns.snippet.tsx" region="pivot-value-format" neutral
```

- **A `valueFormat` function isn't inherited:** it's written for the rows of its own column, and a pivot cell shows an aggregated value. Give the pivot columns their own, in `pivotColumn` - see below.
- **An aggregation that isn't in the unit of its field** - a count of the salaries isn't an amount - drops the inherited format with `pivotColumn: { valueFormat: undefined }`.

## The value of a pivot cell

In the functions of a pivot column - <PropLink name="columns.valueFormat">valueFormat</PropLink>, <PropLink name="columns.renderValue">renderValue</PropLink>, <PropLink name="columns.style">style</PropLink> and the others - `rawValue` is the value of the cell: the result of the column's reducer for the group of the row and the pivot keys of the column. `value` is that value after the column's `valueFormat`.

The result of a reducer for the whole row, across the pivot columns, is in `rowInfo.reducerResults`, under the key of the reducer:

```tsx file="customizing-pivot-columns.snippet.tsx" region="pivot-cell-value" neutral
```
