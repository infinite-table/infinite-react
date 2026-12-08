---
title: Column Rendering
description: Customize column rendering for Infinite Table DataGrid to match your app and use custom components. Column styling and formatting, conditional rendering...
vue: true
angular: true
---

Columns render the <PropLink name="columns.field">field</PropLink> value of the data they are bound to. This is the default behavior, which can be customized in a number of ways that we're exploring below.

<Note>

If you want to explicitly use the TypeScript type definition for columns, import the `InfiniteTableColumn` type

```
import { InfiniteTableColumn } from '@infinite-table/infinite-react'
```

Note that it's a generic type, so when you use it, you have to bind it to your `DATA_TYPE` (the type of your data object).
</Note>

<FrameworkContent framework="react">

<Note>

When using custom rendering or custom components for columns, make sure all your rendering logic is [controlled](https://reactjs.org/docs/forms.html#controlled-components) and that it doesn't have local/transient state.

This is important because `InfiniteTable` uses virtualization heavily, in both _column cells and column headers_, so **custom components can and will be unmounted and re-mounted multiple times**, during the virtualization process (triggered by user scrolling, sorting, filtering and a few other interactions).
</Note>

</FrameworkContent>

<FrameworkContent framework="vue">

<Note>

When using custom rendering or custom components for columns, make sure your rendering logic doesn't have local/transient state (a `ref` created in the `setup` of a custom component, for example) - what a cell renders should come from the cell information, or from state that lives outside the cell.

This is important because `InfiniteTable` uses virtualization heavily, in both _column cells and column headers_, so **custom components can and will be unmounted and re-mounted multiple times**, during the virtualization process (triggered by user scrolling, sorting, filtering and a few other interactions).
</Note>

</FrameworkContent>

<FrameworkContent framework="angular">

<Note>

When using custom rendering or custom components for columns, make sure your rendering logic doesn't have local/transient state (a signal of a custom component that copies the cell's value, for example) - what a cell renders should come from the cell information, or from state that lives outside the cell.

This is important because `InfiniteTable` uses virtualization heavily, in both _column cells and column headers_, so **custom components can and will be destroyed and created again multiple times**, during the virtualization process (triggered by user scrolling, sorting, filtering and a few other interactions).
</Note>

</FrameworkContent>

## Change the value using `valueGetter`

The simplest way to change what's being rendered in a column is to use the `valueGetter` prop and return a new value for the column.

```tsx file="column-rendering.snippet.tsx" region="change-the-value-using-valuegetter" neutral
```

<Note>

The <PropLink name="columns.valueGetter"/> prop is a function that takes a single argument - an object with `data` and `field` properties.

Note that the <PropLink name="columns.valueGetter"/> is only called for non-group rows, so the `data` property is of type `DATA_TYPE`.

</Note>

```tsx file="/docs/reference/column-valueGetter-example.demo.tsx" title="Column with custom valueGetter"
```

<FrameworkContent framework="react">

<Note>

The column value getter should not return JSX or other markup, because the value return by <PropLink name="columns.valueGetter"/> will be used when the column is sorted (when sorting is done client-side and not remotely). For more in-depth information on sorting see [the column sorting page](./column-sorting).

</Note>

</FrameworkContent>

<FrameworkContent framework="vue">

<Note>

The column value getter should not return VNodes or other markup, because the value returned by <PropLink name="columns.valueGetter"/> will be used when the column is sorted (when sorting is done client-side and not remotely). For more in-depth information on sorting see [the column sorting page](./column-sorting).

</Note>

</FrameworkContent>

<FrameworkContent framework="angular">

<Note>

The column value getter should not return a template, a component or other markup, because the value returned by <PropLink name="columns.valueGetter"/> will be used when the column is sorted (when sorting is done client-side and not remotely). For more in-depth information on sorting see [the column sorting page](./column-sorting).

</Note>

</FrameworkContent>

## Format the value using `valueFormat`

To change how a value reads - a number as currency, a date as a medium date, a code as a label - use the <PropLink name="columns.valueFormat" /> prop.

For numbers and dates, give it as data: the options you'd pass to `Intl.NumberFormat` or `Intl.DateTimeFormat`.

```ts file="column-rendering.snippet.tsx" region="value-format" neutral
```

- **Numbers and dates only:** a number format is applied to the numbers of the column, a date format to its dates. In a date column (<PropLink name="columns.type">type: 'date'</PropLink>), date strings and timestamps are read as dates. Other values are shown as they are.
- **The locale** is the `locale` of the format, else the <PropLink name="locale" /> prop of the grid, else the browser's.
- **It's data, so the grid can use it elsewhere:** the labels of the groups made of the column's values, the pivot columns that aggregate its field, and an [Excel export](/docs/learn/exporting/excel-export#number-formats), where the cells stay numbers and are shown with the same format.
- **Column types** can hold it, for every column of a type. See [Column Types](./column-types).

For anything else, give it as a function. It receives the value and the row, and returns what the cell shows:

```ts file="column-rendering.snippet.tsx" region="value-format-function" neutral
```

```tsx file="/docs/reference/column-valueFormat-example.demo.tsx" title="Columns with a valueFormat"
```

<Note>

`valueFormat` changes what a cell shows, not its value: sorting and filtering use the raw value, the one of the <PropLink name="columns.field">field</PropLink> or the <PropLink name="columns.valueGetter"/>.

`valueFormatter`, the older name of the function form, is deprecated: rename it to `valueFormat`.

</Note>

## Use <PropLink name="columns.renderValue">renderValue</PropLink> and <PropLink name="columns.render">render</PropLink> to display custom content

The next step in customizing the rendering for a column is to use the <PropLink name="columns.renderValue" /> or the <PropLink name="columns.render"/> props. In those functions, you have access to more information than in the <PropLink name="columns.valueGetter"/> function. For example, you have access to the current value of `groupBy` and `pivotBy` props.

<FrameworkContent framework="react">

<PropLink name="columns.renderValue">renderValue</PropLink> and <PropLink name="columns.renderValue">render</PropLink> can return any value that React can render.

</FrameworkContent>

<FrameworkContent framework="vue">

<PropLink name="columns.renderValue">renderValue</PropLink> and <PropLink name="columns.render">render</PropLink> can return any value that Vue can render: a string, a number, a VNode created with `h()`, or an array of those.

</FrameworkContent>

<FrameworkContent framework="angular">

<PropLink name="columns.renderValue">renderValue</PropLink> and <PropLink name="columns.render">render</PropLink> can return a string, a number, a template (a `TemplateRef`), a component (`renderComponent(MyCell)`), or an array of those.

A template gets the object the function is called with as its context - `let-data="data"`, `let-rowInfo="rowInfo"` - and the value as `let-value`. The columns are a plain object, so a template of your component goes in through the function: `renderValue: () => this.myTemplate()`, with `myTemplate = viewChild.required<TemplateRef<unknown>>('myTemplate')`.

</FrameworkContent>

The <PropLink name="columns.renderValue">renderValue</PropLink> and <PropLink name="columns.render">render</PropLink> functions are called with an object that has the following properties:

- `data` - the data object (of type `DATA_TYPE | Partial<DATA_TYPE> | null`) for the row.
- `rowInfo` - very useful information about the current row:
  - `rowInfo.collapsed` - if the row is collased or not.
  - `rowInfo.groupBy` - the current group by for the row
  - `rowInfo.indexInAll` - the index of the row in the whole data set
  - `rowInfo.indexInGroup` - the index of the row in the current group
  - `rowInfo.value` - the value (only for group rows) that will be rendered by default in group column cells.
  - ... there are other useful properties that we'll document in the near future
- `column` - the current column being rendered
- `columnsMap` - the `Map` of columns available to the table. Note these might not be all visible. The keys in this map will be column ids.
- `fieldsToColumn` a `Map` that links `DataSource` fields to columns. Columns bound to fields (so with <PropLink name="columns.field" /> specified) will be included in this `Map`.
- `api` - A reference to the [Infinite Table API](/docs/reference/api) object.

<Note title="Column renderValue vs render">

<PropLink name="columns.render"/> is the last function called in the rendering pipeline for a column cell, while <PropLink name="columns.renderValue"/> is called before render, towards the beginning of the [rendering pipeline (read more about this below)](#rendering-pipeline).

Avoid over-writing <PropLink name="columns.render"/> for special columns (like group columns) unless you know what you're doing. Special columns use the `render` function to render additional content inside the column (eg: collapse/expand tool for group rows). The <PropLink name="columns.render"/> function allows you to override this additional content. So if you specify this function, it's up to you to render whatever content, including the collapse/expand tool.

However, there are easier ways to override the collapse/expand group icon, like using <PropLink name="columns.renderGroupIcon"/>.

</Note>

<FrameworkContent framework="react">

<Note>

Inside the <PropLink name="columns.renderValue"/> and <PropLink name="columns.render"/> functions (and other rendering functions), you can use the <HookLink name="useInfiniteColumnCell"/> hook to retrieve the same params that are passed to the render functions.

This is especially useful when inside those functions you render a custom component that needs access to the same information.

```tsx file="column-rendering.snippet.tsx" region="use-rendervalue-and-render-to-display-custom"
```

</Note>

</FrameworkContent>

<FrameworkContent framework="vue">

<Note>

A component you render from the <PropLink name="columns.renderValue"/> and <PropLink name="columns.render"/> functions (and from the other rendering functions) can use the <HookLink name="useInfiniteColumnCell"/> composable to retrieve the same params that are passed to the render functions.

The composable returns a ref: read its `.value` in the render function of your component (or in a `computed`), not once in `setup`.

```tsx file="column-rendering.snippet.tsx" region="use-rendervalue-and-render-to-display-custom"
```

</Note>

</FrameworkContent>

<FrameworkContent framework="angular">

<Note>

A component you render from the <PropLink name="columns.renderValue"/> and <PropLink name="columns.render"/> functions (and from the other rendering functions) can use <HookLink name="useInfiniteColumnCell"/> to retrieve the same params that are passed to the render functions.

It returns a signal: read it in the template of your component (or in a `computed`), not once in the constructor.

```tsx file="column-rendering.snippet.tsx" region="use-rendervalue-and-render-to-display-custom"
```

</Note>

</FrameworkContent>

```tsx file="/docs/reference/column-renderValue-example.demo.tsx" title="Column with custom renderValue"
```

Changing the group icon using `render`. The icon can also be changed using <PropLink name="columns.renderGroupIcon" />.

<DemoDescription>

This snippet shows overriding the group collapse/expand tool via the <PropLink name="columns.render" /> function.

</DemoDescription>

```tsx file="/docs/reference/column-render-example.demo.tsx" title="Column with render - custom expand/collapse icon"
```

<DemoDescription>

This snippet shows how you can override the group collapse/expand tool via the <PropLink name="columns.renderGroupIcon" /> function.

</DemoDescription>

```tsx file="/docs/reference/column-renderGroupIcon-example.demo.tsx" title="Column with custom expand/collapse tool via renderGroupIcon"
```

<FrameworkContent framework="react">

## Using hooks for custom rendering

Inside the <PropLink name="columns.render" /> and <PropLink name="columns.renderValue" /> functions, you can use hooks - both provided by `InfiniteTable` and any other `React` hooks.

### Hook: <HookLink name="useInfiniteColumnCell"/>

When you're inside a rendering function for a column cell, you can use <HookLink name="useInfiniteColumnCell">useInfiniteColumnCell hook</HookLink> to get access to the current cell's rendering information - the argument passed to the <PropLink name="columns.render">render</PropLink> or <PropLink name="columns.renderValue">renderValue</PropLink> functions.

</FrameworkContent>

<FrameworkContent framework="vue">

## Using composables for custom rendering

The components you render from the <PropLink name="columns.render" /> and <PropLink name="columns.renderValue" /> functions can use composables - both the ones provided by `InfiniteTable` and any other Vue composables. Call them in the `setup` of the component: calling them directly in the `render` or `renderValue` function doesn't work.

### Composable: <HookLink name="useInfiniteColumnCell"/>

In a component rendered inside a column cell, you can use the <HookLink name="useInfiniteColumnCell">useInfiniteColumnCell composable</HookLink> to get access to the current cell's rendering information - the argument passed to the <PropLink name="columns.render">render</PropLink> or <PropLink name="columns.renderValue">renderValue</PropLink> functions - as a ref.

</FrameworkContent>

<FrameworkContent framework="angular">

## Using inject functions for custom rendering

The components you render from the <PropLink name="columns.render" /> and <PropLink name="columns.renderValue" /> functions (with `renderComponent`) are created with the cell's injector, so they can use the inject functions `InfiniteTable` provides. Call them in a field initializer or in the constructor of the component.

### Inject function: <HookLink name="useInfiniteColumnCell"/>

In a component rendered inside a column cell, you can use <HookLink name="useInfiniteColumnCell"/> to get access to the current cell's rendering information - the argument passed to the <PropLink name="columns.render">render</PropLink> or <PropLink name="columns.renderValue">renderValue</PropLink> functions - as a signal.

</FrameworkContent>

```tsx file="column-rendering.snippet.tsx" region="use-infinite-column-cell"
```

```tsx file="/docs/reference/column-render-hooks-example.demo.tsx" title="Column with render & useInfiniteColumnCell"
```

<FrameworkContent framework="react">

### Hook: <HookLink name="useInfiniteHeaderCell" />

For column headers, you can use <HookLink name="useInfiniteHeaderCell" /> hook to get access to the current header's rendering information - the argument passed to the <PropLink name="columns.header"/> function.

</FrameworkContent>

<FrameworkContent framework="vue">

### Composable: <HookLink name="useInfiniteHeaderCell" />

For column headers, a component rendered inside the header can use the <HookLink name="useInfiniteHeaderCell" /> composable to get access to the current header's rendering information - the argument passed to the <PropLink name="columns.header"/> function - as a ref.

</FrameworkContent>

<FrameworkContent framework="angular">

### Inject function: <HookLink name="useInfiniteHeaderCell" />

For column headers, a component rendered inside the header (with `renderComponent`) can use <HookLink name="useInfiniteHeaderCell" /> to get access to the current header's rendering information - the argument passed to the <PropLink name="columns.header"/> function - as a signal.

</FrameworkContent>

```tsx file="column-rendering.use-infinite-header-cell.snippet.tsx" region="use-infinite-header-cell"
```

```tsx file="/docs/reference/column-header-hooks-example.demo.tsx" title="Column Header with render & useInfiniteHeaderCell"
```

## Use <PropLink name="columns.components">column.components</PropLink> to customize the column

There are cases when custom rendering via the <PropLink name="columns.render" /> and <PropLink name="columns.renderValue" /> props is not enough and you want to fully control the column cell and render your own custom component for that.

For such scenarios, you can specify `column.components.HeaderCell` and `column.components.ColumnCell`, which will use those components to render the DOM nodes of the column header and column cells respectively.

```tsx file="column-rendering.use-column-components-to-customize-the-column.snippet.tsx" region="use-column-components-to-customize-the-column"
```

<FrameworkContent framework="react">

<Note>

When using custom components, make sure you get `domRef` from the corresponding hook (<HookLink name="useInfiniteColumnCell" /> for column cells and <HookLink name="useInfiniteHeaderCell" /> for header cells) and pass it on to the final `JSX.Element` that is the DOM root of the component.

```tsx file="column-rendering.snippet.tsx" region="use-column-components-to-customize-the-column"
```

Also you have to make sure you spread all other `props` you receive in the component, as they are `HTMLProps` that need to end-up in the DOM (eg: `className` for theming and default styles, etc).

Both <PropLink name="columns.components.ColumnCell">components.ColumnCell</PropLink> and <PropLink name="columns.components.HeaderCell">components.HeaderCell</PropLink> need to be declared with `props` being of type `HTMLProps<HTMLDivElement>`.

</Note>

</FrameworkContent>

<FrameworkContent framework="vue">

<Note>

A custom component needs a single root element, and the attributes the grid passes to the component have to end-up on that element (eg: `class` for theming and default styles, `style`, the event listeners, etc). Vue does this by default. If you declare the component with `inheritAttrs: false` - to merge the `style` yourself, for example - spread `attrs` on the root element.

```tsx file="column-rendering.snippet.tsx" region="use-column-components-to-customize-the-column"
```

The default content of the cell is passed as the default slot: render `slots.default?.()` where you want it.

You don't have to pass the `domRef` returned by the composables (<HookLink name="useInfiniteColumnCell" /> for column cells and <HookLink name="useInfiniteHeaderCell" /> for header cells) to the root element - the grid uses the root element of your component.

</Note>

</FrameworkContent>

<FrameworkContent framework="angular">

<Note>

A custom component is the cell (or the header cell) itself: give it an attribute selector on a `div` (`selector: 'div[myColumnCell]'`). The grid creates the cell element with your component on it and adds the class names, styles and event listeners of the cell to that element - the `host` styles and classes of your component are merged with them.

```tsx file="column-rendering.snippet.tsx" region="use-column-components-to-customize-the-column"
```

The default content of the cell is a renderable you get with `injectColumnCellChildren()` (`injectHeaderCellChildren()` for header cells): render it with `<ng-container [infiniteRender]="children()" />` where you want it.

There is no `domRef` to pass on - the host element of your component is the cell. The cell information is available through <HookLink name="useInfiniteColumnCell" /> (<HookLink name="useInfiniteHeaderCell" /> for header cells).

</Note>

</FrameworkContent>

```tsx file="/docs/reference/column-components-example.demo.tsx" title="Custom components"
```

<FrameworkContent framework="react">

<Note>

If you're using the <HookLink name="useInfiniteColumnCell" /> hook inside the <PropLink name="columns.render" /> or <PropLink name="columns.renderValue" /> functions (and not as part of a custom component in <PropLink name="columns.components.ColumnCell" />), you don't need to pass on the `domRef` to the root of the DOM you're rendering (same is true if you're using <HookLink name="useInfiniteHeaderCell" /> inside the <PropLink name="columns.header" /> function).

</Note>

</FrameworkContent>

If the above <PropLink name="columns.components" /> is still not enough, read about the rendering pipeline below.

## Rendering pipeline

The rendering pipeline for columns is a series of functions defined on the column that are called while rendering.

<Note>

All the functions that have the word `render` in their name will be called with an object that has a `renderBag` property, which contains values that will be rendered.

</Note>

The default <PropLink name="columns.render" /> function (the last one in the pipeline) ends up rendering a few things:

- a `value` - generally comes from the <PropLink name="columns.field">field</PropLink> the column is bound to
- a `groupIcon` - for group columns
- a `selectionCheckBox` - for columns that have <PropLink name="columns.renderSelectionCheckBox" /> defined (combined with row selection)

When the rendering process starts for a column cell, all the above end up in the `renderBag` object.

### Rendering pipeline - `renderBag.value`

As already mentioned, the `value` defaults to the value of the column <PropLink name="columns.field">field</PropLink> for the current row.

If the column is not bound to a field, you can define a <PropLink name="columns.valueGetter">valueGetter</PropLink>. The <PropLink name="columns.valueGetter">valueGetter</PropLink> only has access to `{data, field?}` in order to compute a value and return it.

After the <PropLink name="columns.valueGetter">valueGetter</PropLink> is called, the <PropLink name="columns.valueFormat">valueFormat</PropLink> is next in the rendering pipeline: `Intl` options the grid formats the value with, or a function.

The function is called with more details about the current cell

```tsx file="column-rendering.snippet.tsx" region="rendering-pipeline-renderbag-value" neutral
```

After <PropLink name="columns.valueGetter">valueGetter</PropLink> and <PropLink name="columns.valueFormat">valueFormat</PropLink> are applied, the resulting value is the actual value used for the cell. This value will also be assigned to `renderBag.value`

When <PropLink name="columns.renderValue">renderValue</PropLink> and <PropLink name="columns.render">render</PropLink> are called by `InfiniteTable`, both `value` and `renderBag` will be available as properties to the arguments object.

```tsx file="column-rendering.snippet.tsx" region="rendering-pipeline-renderbag-value-in-render"
```

<Note>

After the <PropLink name="columns.renderValue">renderValue</PropLink> function is called, the following are also called (if available):

- <PropLink name="columns.renderGroupValue">renderGroupValue</PropLink> - for group rows
- <PropLink name="columns.renderLeafValue">renderLeafValue</PropLink> - for leaf rows

You can think of them as an equivalent to <PropLink name="columns.renderValue">renderValue</PropLink>, but narrowed down to group/non-group rows.

Inside those functions, the `renderBag.value` refers to the value returned by the <PropLink name="columns.renderValue">renderValue</PropLink> function.

</Note>

### Rendering pipeline - `renderBag.groupIcon`

In a similar way to `renderBag.value`, the `renderBag.groupIcon` is also piped through to the <PropLink name="columns.render">render</PropLink> function.

```tsx file="column-rendering.snippet.tsx" region="rendering-pipeline-renderbag-groupicon"
```

<Note>

Inside <PropLink name="columns.renderGroupIcon" />, you have access to `renderBag.groupIcon`, which is basically the default group icon - so you can use that if you want, and build on that.

Also inside <PropLink name="columns.renderGroupIcon" />, you have access to `toggleGroupRow` so you can properly hook the collapse/expand behaviour to your custom group icon.

</Note>

### Rendering pipeline - `renderBag.selectionCheckBox`

Like with the previous properties of `renderBag`, you can customize the `selectionCheckBox` (used when multiple selection is configured) to be piped-through - for columns that specify <PropLink name="columns.renderSelectionCheckBox" />.

```tsx file="column-rendering.snippet.tsx" region="rendering-pipeline-renderbag-selectioncheckbox"
```

To recap, here is the full list of the functions in the rendering pipeline, in order of invocation:

1. <PropLink name="columns.valueGetter" /> - doesn't have access to `renderBag`
2. <PropLink name="columns.valueFormat" /> - doesn't have access to `renderBag`
3. <PropLink name="columns.renderGroupIcon" /> - can use all properties in `renderBag`
4. <PropLink name="columns.renderSelectionCheckBox" /> - can use all properties in `renderBag`
5. <PropLink name="columns.renderValue" /> - can use all properties in `renderBag`
6. <PropLink name="columns.renderGroupValue" /> - can use all properties in `renderBag`
7. <PropLink name="columns.renderLeafValue" /> - can use all properties in `renderBag`
8. <PropLink name="columns.render" /> - can use all properties in `renderBag`

Additionally, the <PropLink name="columns.components.ColumnCell" /> custom component does have access to the `renderBag` via <HookLink name="useInfiniteColumnCell" />
