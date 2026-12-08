---
title: Cell Selection
description: InfiniteTable DataGrid component supports single and multiple cell selection.
vue: true
angular: true
---

To use multi-cell selection, you need to configure the `<DataSource />` component with `selectionMode="multi-cell"` - see <DPropLink name="selectionMode" /> for details. For selecting rows, see the [Row Selection](/docs/learn/selection/row-selection) page.

```tsx file="cell-selection.snippet.tsx" region="configuring-the-selection-mode" title="Configuring the selection mode"
```

<DemoDescription>

Click cells in the grid to add to the selection.

Use `Shift+Click` to select a range of cells and `Cmd/Ctrl+Click` to add single cells to the selection.

</DemoDescription>

```tsx file="cell-selection-default-example.demo.tsx" title="Multiple cell selection example"
```

## Using default selection

You can specify a default value for cell selection by using the <DPropLink name="defaultCellSelection" /> prop.

```tsx file="cell-selection.snippet.tsx" region="using-default-selection" title="Using default selection"
```

<Note>

Cell selection uses `[rowId, colId]` cell descriptors to identify cells to be marked as selected or deselected - read more in the [Cell selection format](#cell-selection-format).

</Note>

<DemoDescription>

By default some cells are already selected in the grid below, by using the <DPropLink name="defaultCellSelection" /> prop on the `<DataSource />` component.

</DemoDescription>

```tsx file="cell-selection-default-selection-example.demo.tsx" title="Multiple cell selection with a default selection value"
```

Whe you're using cell selection with or without any default value (via the <DPropLink name="defaultCellSelection" />), you're using an uncontrolled prop. This means that the selection state is managed by the `<DataSource />` component and not by you. If you want to control the selection state yourself, you can use the controlled <DPropLink name="cellSelection" /> prop instead - see [Using controlled selection](#using-controlled-selection) for details.

## Cell selection format

The <DPropLink name="cellSelection" /> prop is an object with the following shape:

- `defaultSelection` - `boolean` - whether or not cells are selected by default.
- either:
  - `selectedCells`: `[rowId, colId][]` - an array of cells that should be selected (this is combined with `defaultSelection: false`)
- or
  - `deselectedCells`: `[rowId, colId][]` - an array of cells that should be deselected (this is combined with `defaultSelection: true`)

<Note>

When `defaultSelection` is `true`, you will only need to specify the `deselectedCells` prop.

And when `defaultSelection` is `false`, you will only need to specify the `selectedCells` prop.

</Note>

In this way, you can either specify which cells should be selected or which cells should be deselected - and have a default that matches the most common case.

<Note>

The `selectedCells`/`deselectedCells` are arrays of `[rowId, colId]` tuples. The `rowId` is the `id` of the row (<DPropLink name="primaryKey" code={false}>the primary key</DPropLink>), and the `colId` is the `id` of the column (the identifier of the column in the <PropLink name="columns" /> prop).

</Note>

The following scenarios are all possible:

```tsx file="cell-selection.snippet.tsx" region="just-a-few-specified-cells-are-selected" title="Just a few specified cells are selected" neutral
```

```tsx file="cell-selection.snippet.tsx" region="everything-is-selected-except-a-few-cells" title="Everything is selected, except a few cells" neutral
```

### Using wildcards for selection

It's also possible to use wildcards for selecting cells. This is useful if you want to select all cells in a column, or all cells in a row.

```tsx file="cell-selection.snippet.tsx" region="selecting-all-cells-in-a-column" title="Selecting all cells in a column" neutral
```

```tsx file="cell-selection.snippet.tsx" region="selecting-all-cells-in-a-row" title="Selecting all cells in a row" neutral
```

```tsx file="cell-selection.snippet.tsx" region="selecting-everything-except-a-column" title="Selecting everything except a column" neutral
```

## Using controlled selection

<FrameworkContent not="angular">

When using the controlled <DPropLink name="cellSelection" /> you have to update the value of the property yourself, by listening to the <DPropLink name="onCellSelectionChange" /> event.

</FrameworkContent>

<FrameworkContent framework="angular">

The controlled <DPropLink name="cellSelection" /> is a model: bind it two-way to a signal, and the grid writes the selection the user makes back to your signal. To react to the change, use the <DPropLink name="onCellSelectionChange" /> output.

</FrameworkContent>

<DemoDescription>

<FrameworkContent not="angular">

This example shows how to use the <DPropLink name="onCellSelectionChange" /> callback prop to listen to changes to the controlled <DPropLink name="cellSelection" /> prop on the `<DataSource />` component.

</FrameworkContent>

<FrameworkContent framework="angular">

This example binds the <DPropLink name="cellSelection" /> model of the `<DataSource />` component two-way to a signal, and shows the current value of the signal above the grid.

</FrameworkContent>

</DemoDescription>

```tsx file="controlled-cell-selection-example.demo.tsx" height="large" title="Using controlled cell selection"
```

## Using the Cell Selection API

The `<DataSource />` component also exposes a [Cell Selection API](/docs/reference/cell-selection-api), which you can use to select and deselect cells programmatically.

```tsx file="/docs/reference/datasource-props/controlled-cell-selection-with-api-example.demo.tsx" title="Using the CellSelectionAPI to select a column" height="large"
```

## Exporting the selected cells

To export only the selected cells, or copy them to the clipboard, use `cells: 'selected'` with the [export functions](/docs/learn/exporting/excel-export#which-cells).
