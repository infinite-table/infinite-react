---
title: Infinite Table Type Definitions
description: TypeScript type definitions for Infinite Table
---

These are the public type definitions for `InfiniteTable` and related components, that you can import with named imports from the `@infinite-table/infinite-react` package.

```tsx file="index.snippet.tsx" region="importing-the-type-for-rowinfo" title="Importing the type for rowInfo"
```

<Note title="Naming convention ⚠️">

The types of all properties in the `InfiniteTable` and `DataSource` components respect the following naming convention: `<ComponentName>Prop<PropName>`

So, for example, the type for <DPropLink name="groupBy" /> is <TypeLink name="DataSourcePropGroupBy" />

</Note>

<PropTable searchPlaceholder="Type to filter type definitions" sort>

<Prop name="DataSourceState" generic>

> Represents the state of the whole `<DataSource />` component.

You can grab a reference to the `<DataSource />` component state via the <HookLink name="useDataSourceState" /> hook that Infinite exposes.

Available properties:

 - `dataArray` - array of <TypeLink name="InfiniteTableRowInfo" />

</Prop>
<Prop name="TreeSelectionValue">

> Represents the selection state of the tree nodes. See <DPropLink name="treeSelection" /> for more details.

```ts file="index.snippet.tsx" region="treeselectionvalue"
```

The selection value is an object with the following properties:

- `defaultSelection`: `boolean` - whether the tree nodes are selected by default or not.
- `selectedPaths?`: `NodePath[]` - the paths of the selected nodes. Mandatory if `defaultSelection` is `false`.
- `deselectedPaths`: `NodePath[]` - the paths of the deselected nodes. Mandatory if `defaultSelection` is `true`.

```tsx file="index.snippet.tsx" region="example-of-tree-selection-value" title="Example of tree selection value"
```

</Prop>

<Prop name="TreeExpandStateValue">

> Represents the expand/collapse state of the tree nodes. See <DPropLink name="treeExpandState" /> for more details.

```ts file="index.snippet.tsx" region="treeexpandstatevalue"
```

You can specify the expand/collapse state of the tree nodes in two ways:

1. With node paths (recommended)

When using node paths, the object should have the following properties:

- `defaultExpanded`: `boolean` - whether the tree nodes are expanded by default or not.
- `collapsedPaths`: `string[]` - when `defaultExpanded` is `true`, this is a mandatory prop.
- `expandedPaths`: `string[]` - when `defaultExpanded` is `false`, this is a mandatory prop.

```tsx file="index.snippet.tsx" region="example-of-treeexpandstate-with-node-paths" title="Example of treeExpandState with node paths"
```

2. With node ids

When using node ids, the object should have the following properties:

- `defaultExpanded`: `boolean` - whether the tree nodes are expanded by default or not.
- `collapsedIds`: `string[]` - when `defaultExpanded` is `true`, this is a mandatory prop.
- `expandedIds`: `string[]` - when `defaultExpanded` is `false`, this is a mandatory prop.


```tsx file="index.snippet.tsx" region="example-of-treeexpandstate-with-node-ids" title="Example of treeExpandState with node ids"
```

</Prop>

<Prop name="RowDetailState">

> Represents the collapse/expand state of row details - when [master-detail is configured](/docs/learn/master-detail/overview). Also see <PropLink name="rowDetailRenderer" /> for the most important property in the master-detail configuration.

This class can be instantiated and the value passed to the <PropLink name="rowDetailState" /> prop (or its uncontrolled variant, <PropLink name="defaultRowDetailState" />).

```tsx file="index.snippet.tsx" region="passing-an-instance-of-rowdetailstate-to-the" title="Passing an instance of RowDetailState to the InfiniteTable"
```

```tsx file="index.snippet.tsx" region="passing-an-object-literal-to-the-infinitetable" title="Passing an object literal to the InfiniteTable"
```

<Note>

The instance is only useful if you want to interrogate the object, with methods like `areAllCollapsed()`, `areAllExpanded()`, `isRowDetailsExpanded(rowId)` and so on.

When using the <PropLink name="onRowDetailStateChange" /> callback, it's called with an instance of this class - if you want to use the object literal, make sure you call `rowDetailState.getState()` to get the plain object.
</Note>

The <PropLink name="rowDetailState"/> and <PropLink name="defaultRowDetailState"/> accept both an object literal and an instance of this class.

The object literal has the following properties:

- `collapsedRows`: `boolean | any[]` - if `true`, all row details are collapsed. If an array, it contains the row ids of the rows that are collapsed.
- `expandedRows`: `boolean | any[]` - if `true`, all row details are expanded. If an array, it contains the row ids of the rows that are expanded.

You can create an instance using the object literal notation and you can get the object literal from the instance using the `getState` method:

```tsx file="index.snippet.tsx" region="rowdetailstate"
```

You can mark rows as expanded/collapsed even after creating the instance:

```tsx file="index.snippet.tsx" region="rowdetailstate-expand-collapse"
```

</Prop>

<Prop name="DataSourceDataParams" generic>

> The type for the object passed into the <DPropLink name="data" /> function prop of the `DataSource` component.

When the <DPropLink name="data" /> function is called, it will be called with an object of this type.

The following properties are available on this object:

- `sortInfo?` - <TypeLink name="DataSourcePropSortInfo" /> - the current sort info for the grid.
- `groupBy?` - an array of <TypeLink name="DataSourceGroupBy" /> - the current group by for the grid.
- `pivotBy?` - an array of <TypeLink name="DataSourcePivotBy" /> - the current pivot by for the grid.
- `filterValue?` - an array of <TypeLink name="DataSourceFilterValueItem" /> - the current filter value for the grid.
- `masterRowInfo?` - <TypeLink name="InfiniteTableRowInfo" /> - only available if the DataSource is a detail DataSource - meaning there is a master DataGrid, and the DataSource is used to load the detail DataGrid.
- `multiRowSelectionTarget?` - `'all' | 'visible'` - only available with <DPropLink name="lazyLoad" /> and multi row selection. The current <DPropLink name="multiRowSelectionTarget" /> value, so the server can work out which rows a stored multi row selection covers. For `'visible'`, a selected group (or `defaultSelection: true`) only covers the rows that pass `filterValue`.

</Prop>

<Prop name="DataSourceFilterValueItem">

> The type for the items in the <DPropLink name="filterValue" /> array prop of the `DataSource` component.

</Prop>

<Prop name="GroupRowsState">

> Describes the collapse/expand state for group rows, when [grouping is used](/docs/learn/grouping-and-pivoting/grouping-rows). 

This is a class, and instances of it can be used as a value for the <DPropLink name="groupRowsState" />/<DPropLink name="defaultGroupRowsState" /> props.

It's the sole argument available in the <DPropLink name="onGroupRowsStateChange" /> callback.

It gives you the following additional utility methods:

 - `getState()`
 - `areAllExpanded()`
 - `areAllCollapsed()`
 - `expandAll()`
 - `collapseAll()`
 - `isGroupRowExpanded(keys: any[][])`
 - `isGroupRowCollapsed(keys: any[][])`
 - `expandGroupRow(keys: any[][])`
 - `collapseGroupRow(keys: any[][])`
 - `toggleGroupRow(keys: any[][])`


To create an instance, pass a plain object that describes the <DPropLink name="groupRowsState" />/<DPropLink name="defaultGroupRowsState" /> value:


```tsx file="index.snippet.tsx" region="grouprowsstate"
```

<Note>

When you call those methods, be aware you're not updating the React state! So you'll have to clone the object, call the method on the clone and then update the React state - in the code below, notice the `onClick` code for the `Expand all`/`Collapse all` buttons.

```tsx file="using-group-rows-state-controlled-example.demo.tsx" title="Using the expandAll/collapseAll methods with cloning the GroupRowsState instance"
```

</Note>
</Prop>


<Prop name="DataSourcePivotBy" generic>

> Describes a pivot value for the grid.

This is the type for the items in the <DPropLink name="pivotBy" /> array prop of the `DataSource` component.

The most important property in this type is the `field` - which will be `keyof DATA_TYPE` - the field to pivot by.

Another important property in this type is the `column`. It will be used to configure the generated pivot columns:

- if it's an object literal, it will be applied to all generated columns
- if it's a function, it will be called for each generated column, and the return value will be used to configure the column.

```tsx file="index.snippet.tsx" region="datasourcepivotby"
```

</Prop>

<Prop name="InfiniteTableColumnHeaderParam" generic>

> Represents runtime information passed to rendering and styling functions called when rendering the column headers

This object is passed to <PropLink name="columns.headerClassName" />, <PropLink name="columns.headerStyle" />, <PropLink name="columns.header" /> and <PropLink name="columns.renderHeader" /> functions.

It is an object with the following properties:

- `column` - see <TypeLink name="InfiniteTableComputedColumn" /> for details
- `columnSortInfo` - the current sort info for the column. it will be an object of type <TypeLink name="DataSourceSingleSortInfo" /> or `null`.
- `filtered: boolean` - if the column is currently filtered or not
- `api` - [`InfiniteTableApi`](/docs/reference/api) - the api object.
- `columnApi` - [`InfiniteTableColumnApi`](/docs/reference/column-api) - the column api object.
- `renderBag` - an object with various JSX values, the default elements rendered by the Infinite Table for the column header. It contains the following properties:
  - `header` - the default column header text
  - `sortIcon` - the default sort icon
  - `menuIcon` - the default column menu icon
  - `filterIcon` - the default column filter icon
  - `selectionCheckBox` - the default column selection checkbox

```tsx file="index.snippet.tsx" region="example-column-renderheader-function" title="Example column.renderHeader function"
```

</Prop>

<Prop name="InfiniteTableColumnStylingFnParams" generic>

> Represents runtime information passed to many styling functions called when rendering the column cells

This object is passed at runtime during the rendering of column cells.

It is an object with the following properties:

- `column` - see <TypeLink name="InfiniteTableComputedColumn" /> for details
- `rowInfo` - see <TypeLink name="InfiniteTableRowInfo" /> for details
- `data` - the data object for the current row. The type of this object is `DATA_TYPE | Partial<DATA_TYPE> | null`. For regular rows, it will be of type `DATA_TYPE`, while for group rows it will be `Partial<DATA_TYPE>`. For rows not yet loaded (because of batching being used), it will be `null`.
- `value` - the underlying value of the current cell - will generally be `data[column.field]`, if the column is bound to a `field` property
- `inEdit`: `boolean`
- `editError`: `Error`
- `rowSelected`: `boolean | null;`
- `rowActive`: `boolean | null`
- `rowHasSelectedCells`: `boolean` - if the current row has selected cells or not

<Note>

The following functions all have this as first argument:

- <PropLink name="columns.style" />
- <PropLink name="columns.className" />

</Note>

</Prop>
<Prop name="InfiniteTableStylingFnParams" generic>

> Represents runtime information passed to many styling functions called when rendering rows/cells

This object is passed at runtime during the rendering of grid rows/cells.

It is an object with the following properties:

- `rowInfo` - see <TypeLink name="InfiniteTableRowInfo" /> for details
- `rowIndex`: `number` - the index of the row
- `rowHasSelectedCells`: `boolean` - if the current row has selected cells or not

<Note>

The following functions all have this as first argument:

- <PropLink name="rowStyle" />
- <PropLink name="rowClassName" />
- <PropLink name="rowProps" />

</Note>
</Prop>

<Prop name="DataSourceSingleSortInfo" generic>

> Represents information on a specific sort. Contains info about the field to sort by, the sort direction, and the sort type.

This is the referenced by the <DPropLink name="sortInfo" /> prop.

Basically the <DPropLink name="sortInfo" /> prop can be either an array of <TypeLink name="DataSourceSingleSortInfo" /> objects, or a single <TypeLink name="DataSourceSingleSortInfo" /> object (or null).

These are the type properties:

- `dir`: `1 | -1` - 1 means ascending sort order; -1 means descending sort order.
- `field?`: `keyof DATA_TYPE` - the field to sort by.
- `id?`: `string` - an id for the sort info. When a column is not bound to a `field`, use the column id as the `id` property of the sort info, if you need to specify a default sort order by that column. Note that columns have a <PropLink name="columns.valueGetter">valueGetter</PropLink>, which will be used when doing local sorting and the column is not bound to an exact field.
- `type?`: `string` - the sort type to apply. See <PropLink name="columns.sortType" /> for more details. For example, you can use `"string"` or `"number"` or `"date"`

</Prop>

<Prop name="DataSourcePropSortInfo" generic>

> The type of the <DPropLink name="sortInfo" /> DataSource prop.

Valid types for this prop are:

- `null`
- <TypeLink name="DataSourceSingleSortInfo" />
- <TypeLink name="DataSourceSingleSortInfo" />[]

</Prop>

<Prop name="DataSourcePropGroupBy" generic>

> The type of the <DPropLink name="groupBy" /> prop. Basically this type is an array of <TypeLink name="DataSourceGroupBy" />.

</Prop>

<Prop name="DataSourceApi" generic>

> The API of the `<DataSource />` component - for reading the data and the rows, and for changing the data.

You get a reference to it from the <DPropLink name="onReady" /> callback of the `DataSource`, from the <PropLink name="onReady" /> callback of the `InfiniteTable` (as `dataSourceApi`, next to the [InfiniteTable API](/docs/reference/api)), and in the params of many callbacks and render functions.

See the [DataSource API reference](/docs/reference/datasource-api) for its methods.

</Prop>

<Prop name="InfiniteTableColumn" generic>

> A column definition - the type of the values in the <PropLink name="columns" /> prop.

See the `columns.*` entries of the [InfiniteTable props](/docs/reference/infinite-table-props) for its properties - for example <PropLink name="columns.field" />, <PropLink name="columns.header" /> and <PropLink name="columns.valueGetter" />.

At runtime, the grid works with <TypeLink name="InfiniteTableComputedColumn" code={false}>computed columns</TypeLink>, which add computed information to the definition.

</Prop>

<Prop name="InfiniteTableComputedColumn" generic>

> This represents an enhanced column definition for a column. A computed column is basically a column with more information computed at runtime, based on everything Infinite Table can aggregate about it.

This type also includes the properties of the `InfinteTableColumn` type: <PropLink name="columns.id" />, <PropLink name="columns.field" />, <PropLink name="columns.valueGetter" />, etc.

Additional type properties:

- `id`: `string` - the id of the column. This is the same as the <PropLink name="columns.id" /> prop.
- `computedEditable`: `boolean| Function` - whether this column is ediable or not. See <PropLink name="columns.defaultEditable" /> for more details.
- `computedWidth`: `number` - the actual calculated width of the column (in pixels) that will be used for rendering. This is computed based on the <PropLink name="columns.defaultWidth" />, <PropLink name="columns.defaultFlex" /> and other min/max constraints.
- `computedPinned`: `false | "start" | "end"`
- `computedSortInfo`: <TypeLink name="DataSourceSingleSortInfo" /> or null - the sort info for this column.
- `computedSorted`: `boolean` - whether this column is currently sorted or not.
- `computedSortedAsc`: `boolean` - whether this column is currently sorted ascending or not.
- `computedSortedDesc`: `boolean` - whether this column is currently sorted descending or not.
- `computedFiltered`: `boolean` - whether this column is currently filtered or not.
- ... and more (docs coming soon)

</Prop>

<Prop  name="InfiniteTableColumnCellContextType" generic>

> The type for the parameter of <PropLink name="columns.renderValue"/> (and related rendering functions) and also for the object you get back when you call <HookLink name="useInfiniteColumnCell" />

These are the type properties:

- `isGroupRow`: `boolean` - whether the current row is a group row or not.
- `data`: `DATA_TYPE` | `Partial<DATA_TYPE>` | `null` - the data object for the current row.
  Because the DataSource can be grouped, the `data` object can be either the original data object, or a partial data object (containing the aggregated values - in case of a group row), or null. You can use `isGroupRow` to discriminate between these cases. If `isGroupRow` is `false`, then `data` is of type `DATA_TYPE`.
- `rowInfo`: <TypeLink name="InfiniteTableRowInfo" />. See that type for more details.
- `rawValue`: `string` | `number` | other - the raw value for the cell - as computed from the <PropLink name="columns.field" code={false}>column field</PropLink> or <PropLink name="columns.valueGetter">valueGetter</PropLink> function. For a cell of a pivot column, it's the aggregated value of that cell.
- `value`: `Renderable` - the current value to render for the cell. This is based on the `rawValue`, but if a <PropLink name="columns.valueFormat" code={false}>column valueFormat</PropLink> exists, it will be the result of that.
- `column`: <TypeLink name="InfiniteTableComputedColumn" /> - the (computed) column definition for the current cell.
- `columnsMap`: a map collection of <TypeLink name="InfiniteTableComputedColumn" /> objects, keyed by column id.
- `fieldsToColumn`: a map collection of <TypeLink name="InfiniteTableComputedColumn" /> objects, keyed by the column field. If a column is not bound to a field, it will not be included in this map.
- `align`: the computed value of the <PropLink name="columns.align">align</PropLink> prop for the current cell. This will be `"start"`, `"center"` or `"end"`.
- `api`: [`InfiniteTableApi`](/docs/reference/api) - the api object.
- `rowInfo`: <TypeLink name="InfiniteTableRowInfo" /> - the row info for the current row.
- `rowIndex`: `number` - the index of the current row.
- `renderBag`: See [column rendering](/docs/learn/columns/column-rendering#rendering-pipeline) for more details.
- `toggleCurrentGroupRow`: `() => void` - a function that can be used to toggle the current row, if it's a group row.
- `toggleCurrentTreeNode`: `() => void` - a function that can be used to toggle the expand/collapse state of the current tree node (only available when rendering [a tree grid](/docs/learn/tree-grid/overview)).
- `rootGroupBy`: <TypeLink name="DataSourceGroupBy" /> - the group by specified in the <DPropLink name="groupBy" /> prop of the `DataSource`.
- `groupByForColumn`: available for group columns. When <PropLink name="groupRenderStrategy" /> is `"multi-column"`, this will be a single <TypeLink name="DataSourcePropGroupBy" />, for each of the generated group columns. When <PropLink name="groupRenderStrategy" /> is `"single-column"`, this will be an array of <TypeLink name="DataSourcePropGroupBy" /> objects - it will be available only in the single group column that will be generated.

</Prop>

<Prop  name="InfiniteColumnEditorContextType" generic>

> The type for the object you get back when you call <HookLink name="useInfiniteColumnEditor" />

These are the type properties:

- `api`: [`InfiniteTableApi`](/docs/reference/api) - the api object.
- `initialValue`: `any` - the initial value for the editor.
- `value`: `any` - the current value for the editor. Initially will be the same as `initialValue`. If you use this value, then your editor is "controlled", so make sure that when the editor is changed, you call the `setValue` function with the new value.
- `setValue`: `(value: any) => void` - should be called to update the value in the cell editor. Calling this does not complete the edit.
- `confirmEdit`: a reference to <ApiLink name="confirmEdit"  code={false}>InfiniteTableApi.confirmEdit</ApiLink>. If you have called `setValue` while editing (meaning your editor was controlled), you don't have to pass any parameters to this function. - the last value of the editor will be used. If your editor is uncontrolled and you haven't called `setValue`, you need to call `confirmEdit` with the value that you want to confirm for the edit.

- `cancelEdit`: a reference to <ApiLink name="cancelEdit" code={false}>InfiniteTableApi.cancelEdit</ApiLink>. Call this to cancel the edit and close the editor. Doesn't require any parameters.
- `rejectEdit`: a reference to <ApiLink name="rejectEdit" code={false}>InfiniteTableApi.rejectEdit</ApiLink>. Call this to reject the edit and close the editor. You can pass an `Error` object when calling this function to specify the reason for the rejection.
- `readOnly`: `boolean` - whether the cell is read-only or not.

<Note>

Inside the <HookLink name="useInfiniteColumnEditor" /> hook, you can still call <HookLink name="useInfiniteColumnCell" /> to get access to the cell-related information.

</Note>

</Prop>

<Prop name="DataSourceGroupBy" generic>

> The type for the objects in the <DPropLink name="groupBy" /> array. See related <TypeLink name="DataSourcePropGroupBy" />

<Note>

The type is generic, and the generic type parameter is the type of the data in the grid. In this documentation, either `DATA_TYPE` or `T` will be used to refer to the generic type parameter.

</Note>

These are the type properties:

- `field` - `keyof DATA_TYPE`. The field to group by.
- `column`: `Partial<InfiniteTableColumn>`
- `toKey?`: `(value: any, data: DATA_TYPE) => any` - a function that can be used to decide the bucket where each data object from the data set will be placed. If not provided, the `field` value will be used.

</Prop>

<Prop name="InfiniteTableRowInfo" generic>

> Type for `rowInfo` object representing rows in the table. See [Using RowInfo](/docs/learn/rows/using-row-info) for more details.

<Note>

The type is generic, and the generic type parameter is the type of the data in the grid. In this documentation, either `DATA_TYPE` or `T` will be used to refer to the generic type parameter.

</Note>

Many methods in Infinite Table are called with `rowInfo` objects that are typed to <TypeLink name="InfiniteTableRowInfo" />. (see <PropLink name="columns.style" />, <PropLink name="rowStyle" />, <PropLink name="rowClassName" />, <PropLink name="persistEdit" />, <PropLink name="onEditAccepted" /> and many others)

This is a discriminated type, based on the `dataSourceHasGrouping` boolean property and the `isGroupRow` boolean property. This means that the type of the object will change based on the value of those properties.

```ts file="index.infinitetablerowinfo.snippet.tsx" region="infinitetablerowinfo"
```

The common properties of the type (in all discriminated cases) are:

- `id` - the primary key of the row, as retrieved using the <DPropLink name="primaryKey" /> prop.
- `indexInAll` - the index in all currently visible rows.
- `rowSelected` - whether the row is selected or not - `boolean | null`.
- `rowDisabled` - whether the row is disabled or not - `boolean`.

### InfiniteTable_NoGrouping_RowInfoNormal

This type has `dataSourceHasGrouping` set to `false` and `isGroupRow` set to `false`.

Additional properties to the ones already mentioned above:

- `data` - the data for the underlying row, of type `DATA_TYPE`.
- `isGroupRow` - `false`
- `isTreeNode` - `false`
- `dataSourceHasGrouping` - `false`
- `selfLoaded` - `boolean` - useful when lazy loading is configured.

### InfiniteTable_HasGrouping_RowInfoNormal

This type has `dataSourceHasGrouping` set to `true` and `isGroupRow` set to `false`. So we're in a scenario where grouping is configured via <DPropLink name="groupBy" />, but the current row is not a group row.

Additional properties this type exposes:

- `data` - the data for the underlying row, of type `DATA_TYPE`.
- `dataSourceHasGrouping` - `true`
- `isGroupRow` - `false`
- `isTreeNode` - `false`
- `indexInGroup` - type: `number`. The index of the row in its parent group.
- `groupKeys` - type: `any[]`, but usually it's actually `string[]`. For normal rows, the group keys will have all the keys starting from the topmost parent down to the last group row in the hierarchy (the direct parent of the current row).
- `groupBy` - type `(keyof T)[]`. Has the same structure as groupKeys, but it will contain the fields used to group the rows.
- `rootGroupBy` - type `(keyof T)[]`. The groupBy value of the DataSource component, mapped to the `groupBy.field`
- `parents` - a list of `rowInfo` objects that are the parents of the current row.
- `indexInParentGroups[]` - type: `number[]`. See below for an example
- `groupCount` - type: `number`. The count of leaf rows that the current group (in this case, the parent group) contains
- `groupNesting` - type `number`. The nesting of the parent group.
- `collapsed` - type `boolean`.
- `selfLoaded` - type: `boolean`. Useful in lazy-loading scenarios, when there is batching present. If you're not in such a scenario, the value will be `false`.

### InfiniteTable_HasGrouping_RowInfoGroup

This type has `dataSourceHasGrouping` set to `true` and `isGroupRow` set to `true`. So we're in a scenario where grouping is configured via <DPropLink name="groupBy" /> and the current row is a group row.

Additional properties this type exposes:

- `data` - the data for the underlying row, of type `Partial<DATA_TYPE> | null`. If there are [aggregations configured](/docs/learn/grouping-and-pivoting/group-aggregations), then `data` will be an object that contains those aggregated values (so the shape of the object will be `Partial<DATA_TYPE>`). When no aggregations, `data` will be `null`
- `dataSourceHasGrouping` - `true`
- `isGroupRow` - `true`
- `isTreeNode` - `false`
- `error` - type: `string?`. If there was an error while loading the group (when the group row is expanded), this will contain the error message. If the group row was loaded with the `cache: true` flag sent in the server response, the error will remain on the `rowInfo` object even when you collapse the group row, otherwise, if `cache: true` was not present, the `error` property will be removed on collapse.
- `indexInGroup` - type: `number`. The index of the row in the its parent group.
- `deepRowInfoArray` - an array of `rowInfo` objects. This array contains all the (uncollapsed, so visible) row infos under this group, at any level of nesting, in the order in which they are visible in the table.
- `reducerResults` - type `Record<string, AggregationReducerResult>`. The result of the <DataSourcePropLink name="aggregationReducers">aggregation reducers</DataSourcePropLink> for each field in the <DataSourcePropLink name="aggregationReducers" /> prop.
- `groupCount` - type: `number`. The count of leaf rows that the current group (in this case, the parent group) contains
- `groupData` - type: `DATA_TYPE[]`. The array of the data of all leaf nodes (normal nodes) that are inside this group.

### InfiniteTable_Tree_RowInfoBase

The base type for row nodes when using the `<TreeDataSource />` component.

- `nodePath`: `any[]` - the path for the current row info
- `isTreeNode`: `true`
- `isParentNode`: `boolean`
- `indexInParent`: `number`
- `treeNesting`: `number` - the nesting level of the current node.

### InfiniteTable_Tree_RowInfoParentNode

The type used for parent nodes in tree scenarios.

In addition to the properties already available via `InfiniteTable_Tree_RowInfoBase`,  it adds the following properties:

- `isParentNode` - `true`
- `isTreeNode` - `true`
- `totalLeafNodesCount` - `number`
- `collapsedLeafNodesCount` - `number`
- `deepRowInfoArray` - an array of `rowInfo` objects: every node under this node, at any level of nesting - parent nodes and leaf nodes, also the ones inside collapsed nodes - in display order.

### InfiniteTable_Tree_RowInfoLeafNode

The type used for leaf nodes in tree scenarios.

In addition to the properties already available via `InfiniteTable_Tree_RowInfoBase`,  it adds the following properties:

- `isParentNode` - `false`
- `isTreeNode` - `true`

</Prop>

<Prop name="InfiniteTableComputedColumnGroup">

> A column group with the information computed for one header cell. The <ExportLink name="header" /> callback of the export functions receives it as `columnGroup`.

It has the properties of the column group (`header`, `columnGroup` - the parent group's id - and `style`), and:

- `id`: `string` - the id of the column group, its key in the [column groups](/docs/learn/columns/column-grouping) of the grid.
- `depth`: `number` - the header row the cell is on, `0` for the top one.
- `columns`: `string[]` - the ids of the columns the cell covers. A group whose columns aren't next to each other has a cell for each part.
- `uniqueGroupId`: `string[]` - the group id followed by those column ids: it tells the cells of a split group apart.
- `computedWidth`: `number` - the width of the cell, in pixels.
- `groupOffset`: `number` - the horizontal offset of the cell, in pixels, from the start of its parent group's cell (or of the header, for a top-level group).

A group the grid generates for pivoting also has `pivotBy`, `pivotGroupKeys` and, for a total, `pivotTotalColumnGroup: true`.

</Prop>

<Prop name="ExcelExportOptions" generic>

> The options of <ExportLink name="exportToExcel" /> when it exports the grid.

<TypeLink name="ExportOptions" /> and <TypeLink name="ExportFileOptions" />, plus <ExportLink name="sheetName" />, <ExportLink name="columnWidth" />, <ExportLink name="numberFormat" />, <ExportLink name="outline" /> (<TypeLink name="ExcelOutlineOption" />), <ExportLink name="aggregations" />, <ExportLink name="grandTotal" />, <ExportLink name="pivotTable" />, <ExportLink name="labels" /> (<TypeLink name="ExcelLabels" />), <ExportLink name="styles" /> and <ExportLink name="theme" />.

</Prop>

<Prop name="CsvExportOptions" generic>

> The options of <ExportLink name="exportToCsv" /> when it exports the grid.

<TypeLink name="ExportOptions" />, <TypeLink name="ExportFileOptions" /> and <TypeLink name="CsvFormatOptions" />.

</Prop>

<Prop name="ExportOptions" generic>

> The options shared by the export functions, and the options of <ExportLink name="getExportData" />.

<ExportLink name="rows" /> (<TypeLink name="ExportRowsOption" />), <ExportLink name="columns" /> (<TypeLink name="ExportColumnsOption" />), <ExportLink name="cells" /> (<TypeLink name="ExportCellsOption" />), <ExportLink name="headers" />, <ExportLink name="cell" />, <ExportLink name="header" />, <ExportLink name="signal" />, <ExportLink name="onWarnings" /> and <ExportLink name="onProgress" />.

</Prop>

<Prop name="ExportFileOptions">

> The options of the export functions that write a file, with the grid or with sheet input.

<ExportLink name="download" />, <ExportLink name="fileName" />, <ExportLink name="signal" />, <ExportLink name="onWarnings" /> and <ExportLink name="onProgress" />.

</Prop>

<Prop name="CsvFormatOptions">

> The options of the CSV text format.

<ExportLink name="separator" />, <ExportLink name="decimalSeparator" /> and <ExportLink name="escapeFormulas" />.

</Prop>

<Prop name="ExportRowsOption" generic>

> The type of the <ExportLink name="rows" /> option: `'visible' | 'all' | 'selected' | ((rowInfo) => boolean) | T[]`.

</Prop>

<Prop name="ExportColumnsOption" generic>

> The type of the <ExportLink name="columns" /> option: `'visible' | 'all' | (string | ExportColumnDef<T>)[] | ((column, { exportedByDefault }) => boolean)`.

</Prop>

<Prop name="ExportColumnDef" generic>

> A column the grid doesn't have, defined for an export: a column definition (<TypeLink name="InfiniteTableColumn" />) with its `id`, as an entry of the <ExportLink name="columns" /> list.

</Prop>

<Prop name="ExportCellsOption" generic>

> The type of the <ExportLink name="cells" /> option: `'selected' | ((rowInfo, column, { selected }) => boolean)`.

</Prop>

<Prop name="ExportCell">

> A cell of an exported file: a `value`, and optionally a `numberFormat`, a `style` (<TypeLink name="ExportCellStyle" />), a `formula` and a `link`. See <ExportLink name="ExportCell" />.

</Prop>

<Prop name="ExportCellStyle">

> The style of an exported cell: the CSS properties Excel can show (colours, fill, font weight, style, decoration and size, alignment, wrapping, borders), with CSS values. See <ExportLink name="ExportCellStyle" />.

</Prop>

<Prop name="ExcelOutlineOption" generic>

> The type of the <ExportLink name="outline" /> option: `boolean`, or a function called with each group row (<TypeLink name="InfiniteTableRowInfo" nocode>InfiniteTable_HasGrouping_RowInfoGroup</TypeLink>) or tree parent node that returns `'expanded'` or `'collapsed'`.

</Prop>

<Prop name="ExcelAggregation">

> An Excel function for the `SUBTOTAL` formulas of an export: `'sum' | 'average' | 'count' | 'countA' | 'min' | 'max'`. The values of the <ExportLink name="aggregations" /> option. See <ExportLink name="ExcelAggregation" />.

</Prop>

<Prop name="ExcelLabels">

> The type of the <ExportLink name="labels" /> option: `grandTotal`, the label of the Grand Total row, and `rowLabels`, the header of a pivoted grid's group column. For a native PivotTable (<ExportLink name="pivotTable" />), they are captions of the table, with `columnLabels`, the caption above the column labels, and `dataSheet`, the name of the sheet with the rows.

</Prop>

<Prop name="ExportProgress">

> What <ExportLink name="onProgress" /> receives: `done`, the rows written so far, and `total`, the rows to write. See <ExportLink name="ExportProgress" />.

</Prop>

<Prop name="ExportCellValue">

> The value of an <TypeLink name="ExportCell" />: `string | number | boolean | Date | null`.

</Prop>

<Prop name="ExportCellParams" generic>

> What the <ExportLink name="cell" /> callback receives. See <ExportLink name="ExportCellParams" />.

</Prop>

<Prop name="ExportHeaderParams" generic>

> What the <ExportLink name="header" /> callback receives: the default `cell`, the `column` or the `columnGroup` (<TypeLink name="InfiniteTableComputedColumnGroup" />), the `depth` of the header row and the `colSpan`. See <ExportLink name="ExportHeaderParams" />.

</Prop>

<Prop name="ExportHeaderCell">

> A cell of a header row: an <TypeLink name="ExportCell" /> with `colSpan`, `rowSpan` and `filler`, or `null` where a span covers it. See <ExportLink name="ExportHeaderCell" />.

</Prop>

<Prop name="ExcelIntlFormat">

> A number format given as the options of `Intl.NumberFormat` (`{ number }`) or `Intl.DateTimeFormat` (`{ date }`), translated into an Excel format code. It's the same type as <TypeLink name="InfiniteTableColumnValueFormat" />. See <ExportLink name="ExcelIntlFormat" />.

</Prop>

<Prop name="InfiniteTableColumnValueFormat">

> The data form of a column's <PropLink name="columns.valueFormat" />: the options the grid formats the values of the column with.

- `{ number, locale?, prefix?, suffix? }` - `number` holds the options of `Intl.NumberFormat`; `prefix` and `suffix` are text written before and after the number.
- `{ date, locale? }` - `date` holds the options of `Intl.DateTimeFormat`.

`locale` defaults to the <PropLink name="locale" /> of the grid, then to the browser's.

The function form of `valueFormat` has the type `InfiniteTableColumnValueFormatFn`, and its argument `InfiniteTableColumnValueFormatFnParams`.

</Prop>

<Prop name="ExportData">

> What <ExportLink name="getExportData" /> returns: `columns` (<TypeLink name="ExportColumnInfo" />), `headerRows`, `freeze` and `rows` (<TypeLink name="ExportDataRow" />). See <ExportLink name="ExportData" />.

</Prop>

<Prop name="ExportColumnInfo">

> A column of an <TypeLink name="ExportData" />: its `id`, its `header` text and its `width` in pixels.

</Prop>

<Prop name="ExportDataRow">

> A row of an <TypeLink name="ExportData" />: an <TypeLink name="ExportRow" /> whose cells are <TypeLink name="ExportDataCell" />s.

</Prop>

<Prop name="ExportDataCell">

> A cell of an <TypeLink name="ExportData" /> row: an <TypeLink name="ExportCell" /> with the cell's `rawValue` (`undefined` for a cell the `cells` option left out).

</Prop>

<Prop name="ExportRow">

> A row of a sheet: `kind` (`'row'` or `'group'`), `level`, `collapsed`, `cells`, and `id` for a data row or `groupKeys` for a group row.

</Prop>

<Prop name="ExcelSheet">

> A sheet you build yourself, for `exportToExcel({ sheets })` and `exportToCsv({ sheet })`. See <ExportLink name="ExcelSheet" />.

</Prop>

<Prop name="ExcelSheetColumn">

> A column of an <TypeLink name="ExcelSheet" />: `id`, `header`, `width` in pixels and a default `numberFormat`.

</Prop>

<Prop name="ExcelSheetRowValue">

> A value in a row of an <TypeLink name="ExcelSheet" /> given as an array of values: `string | number | boolean | Date | null`.

</Prop>

<Prop name="ExcelSheetsInput">

> The sheet input of <ExportLink name="exportToExcel" />: `{ sheets: ExcelSheet[] }`.

</Prop>

<Prop name="CsvSheetInput">

> The sheet input of <ExportLink name="exportToCsv" />: `{ sheet: ExcelSheet }`.

</Prop>

<Prop name="ExportWarning">

> Something an export had to change to write the file: `code` (<TypeLink name="ExportWarningCode" />), `message`, `count`, `columnIds` and `columnGroupIds`. See <ExportLink name="ExportWarning" />.

</Prop>

<Prop name="ExportWarningCode">

> The `code` of an <TypeLink name="ExportWarning" />. The codes are listed on the [Excel Export](/docs/learn/exporting/excel-export#warnings) page.

</Prop>

<Prop name="ExportError">

> The error the export functions reject with: an `Error` with `name: 'InfiniteTableExportError'` and a `code` (<TypeLink name="ExportErrorCode" />). See <ExportLink name="ExportError" />.

</Prop>

<Prop name="ExportErrorCode">

> The `code` of an <TypeLink name="ExportError" />: `'EXPORT001'` to `'EXPORT004'` and `'EXPORT006'` to `'EXPORT009'`, each described on the [Error Codes](/docs/reference/error-codes) page.

</Prop>

</PropTable>
