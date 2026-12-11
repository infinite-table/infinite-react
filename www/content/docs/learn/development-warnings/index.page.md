---
title: Development Warnings
description: While you develop, Infinite Table warns in the console about mistakes that make the grid look broken - no CSS, no height, two rows with the same primary key. Which warnings there are, why they cost nothing in production, and how to mute them or send them elsewhere.
vue: true
angular: true
---

Some mistakes make the grid look broken without an error: the CSS file isn't loaded, the grid has no height, two rows have the same primary key. While you develop, Infinite Table checks for them and writes a warning to the console, with a code, what to do about it, and a link to the entry of the code:

```txt
[Infinite Table] LAYOUT001: the grid has no height: it is only 100px tall, and most of its rows don't fit.
Give it a height, for example: ...

More about it: https://infinite-table.com/docs/reference/error-codes#LAYOUT001
```

A warning is written once for each grid, data source, column or prop it is about, and at most five times for each code.

## The warnings

<FrameworkContent not="angular">

### The grid looks broken

- [`CSS001`](/docs/reference/error-codes#CSS001): the CSS file of the grid isn't loaded. Without it the grid renders all its rows, which can block the page.
- [`LAYOUT001`](/docs/reference/error-codes#LAYOUT001): the grid has no height, so most of its rows don't fit.
- [`DS002`](/docs/reference/error-codes#DS002): two rows have the same primary key, or the rows have none.
- [`DS003`](/docs/reference/error-codes#DS003): with lazy loading in batches, a response of the `data` function has no `totalCount`, so the grid shows only the first batch.
- [`PROP001`](/docs/reference/error-codes#PROP001): a prop of `<DataSource />` is on `<InfiniteTable />`, or the other way around.

### The data

- [`DS001`](/docs/reference/error-codes#DS001): the `data` is a new array or function on almost every render.
- [`DS010`](/docs/reference/error-codes#DS010): the `data` function isn't called again when sorting or filtering changes. Not printed by default.
- [`DS011`](/docs/reference/error-codes#DS011): a filter function replaces the column filters.
- [`DS012`](/docs/reference/error-codes#DS012): a `treeFilterFunction` changed the children of a node.
- [`DS013`](/docs/reference/error-codes#DS013): the `data` function failed. Logged with `console.error`, every time, unless the call is no longer needed.
- [`SORT001`](/docs/reference/error-codes#SORT001): the sort type isn't known.
- [`FILTER001`](/docs/reference/error-codes#FILTER001): a filter of the `filterValue` has a filter type or an operator that the DataSource doesn't have, so it is ignored.

### The columns

- [`COL001`](/docs/reference/error-codes#COL001): the `field` of a column looks like a misspelled property of the rows.
- [`COL002`](/docs/reference/error-codes#COL002): `columns` is a new object on almost every render.
- [`COL003`](/docs/reference/error-codes#COL003): a column has nothing to show.
- [`COL010`](/docs/reference/error-codes#COL010): the `valueFormat` of a column was refused by `Intl`.
- [`COL011`](/docs/reference/error-codes#COL011): a column group is in a group that doesn't exist.
- [`DEPR001`](/docs/reference/error-codes#DEPR001): `valueFormatter` is deprecated.

### Props

- [`PROP002`](/docs/reference/error-codes#PROP002): a change of a controlled prop was dropped, because nothing listens to it.
- [`PROP003`](/docs/reference/error-codes#PROP003): a prop and its default are both passed.
- [`PROP004`](/docs/reference/error-codes#PROP004): a prop that was removed in version 10 is passed: `sortMode`, `filterMode` or `groupMode`.

### Editing and the api

- [`EDIT001`](/docs/reference/error-codes#EDIT001): the edited row is no longer in the data.
- [`API001`](/docs/reference/error-codes#API001): `getCellValues` found no column or row.
- [`API002`](/docs/reference/error-codes#API002): `getSelectedPrimaryKeys` was called for a lazy-loaded DataSource.
- [`API003`](/docs/reference/error-codes#API003): a method of the row detail api did nothing: the grid has no row detail state.
- [`API004`](/docs/reference/error-codes#API004): a method of the keyboard navigation api for rows was called while the grid navigates cells.
- [`API005`](/docs/reference/error-codes#API005): a method that adds or removes rows, like `addData` or `removeData`, was called for a lazy-loaded DataSource, so no row changed. In a tree, any method that changes the data warns too.
- [`API006`](/docs/reference/error-codes#API006): `insertData` or `insertDataArray` named a `primaryKey` that no row has, or a `nodePath` with no node at it, so the row wasn't added.

</FrameworkContent>

<FrameworkContent framework="angular">

### The grid looks broken

- [`CSS001`](/docs/reference/error-codes#CSS001): the CSS file of the grid isn't loaded. Without it the grid renders all its rows, which can block the page.
- [`LAYOUT001`](/docs/reference/error-codes#LAYOUT001): the grid has no height, so most of its rows don't fit.
- [`DS002`](/docs/reference/error-codes#DS002): two rows have the same primary key, or the rows have none.
- [`DS003`](/docs/reference/error-codes#DS003): with lazy loading in batches, a response of the `data` function has no `totalCount`, so the grid shows only the first batch.

### The data

- [`DS001`](/docs/reference/error-codes#DS001): the `data` is a new array or function on almost every render.
- [`DS010`](/docs/reference/error-codes#DS010): the `data` function isn't called again when sorting or filtering changes. Not printed by default.
- [`DS011`](/docs/reference/error-codes#DS011): a filter function replaces the column filters.
- [`DS012`](/docs/reference/error-codes#DS012): a `treeFilterFunction` changed the children of a node.
- [`DS013`](/docs/reference/error-codes#DS013): the `data` function failed. Logged with `console.error`, every time, unless the call is no longer needed.
- [`SORT001`](/docs/reference/error-codes#SORT001): the sort type isn't known.
- [`FILTER001`](/docs/reference/error-codes#FILTER001): a filter of the `filterValue` has a filter type or an operator that the DataSource doesn't have, so it is ignored.

### The columns

- [`COL001`](/docs/reference/error-codes#COL001): the `field` of a column looks like a misspelled property of the rows.
- [`COL003`](/docs/reference/error-codes#COL003): a column has nothing to show.
- [`COL010`](/docs/reference/error-codes#COL010): the `valueFormat` of a column was refused by `Intl`.
- [`COL011`](/docs/reference/error-codes#COL011): a column group is in a group that doesn't exist.
- [`DEPR001`](/docs/reference/error-codes#DEPR001): `valueFormatter` is deprecated.

### Props

- [`PROP003`](/docs/reference/error-codes#PROP003): a prop and its default are both passed.
- [`PROP004`](/docs/reference/error-codes#PROP004): a prop that was removed in version 10 is passed: `sortMode`, `filterMode` or `groupMode`.

### Editing and the api

- [`EDIT001`](/docs/reference/error-codes#EDIT001): the edited row is no longer in the data.
- [`API001`](/docs/reference/error-codes#API001): `getCellValues` found no column or row.
- [`API002`](/docs/reference/error-codes#API002): `getSelectedPrimaryKeys` was called for a lazy-loaded DataSource.
- [`API003`](/docs/reference/error-codes#API003): a method of the row detail api did nothing: the grid has no row detail state.
- [`API004`](/docs/reference/error-codes#API004): a method of the keyboard navigation api for rows was called while the grid navigates cells.
- [`API005`](/docs/reference/error-codes#API005): a method that adds or removes rows, like `addData` or `removeData`, was called for a lazy-loaded DataSource, so no row changed. In a tree, any method that changes the data warns too.
- [`API006`](/docs/reference/error-codes#API006): `insertData` or `insertDataArray` named a `primaryKey` that no row has, or a `nodePath` with no node at it, so the row wasn't added.

</FrameworkContent>

The [Error Codes](/docs/reference/error-codes) page explains each one, and how to fix it.

## In development only

<FrameworkContent not="angular">

The checks are in a separate development build of the package, so they don't make your production bundle larger. Vite, webpack, Next.js, Nuxt and the other bundlers that set the `development` condition load that build while you develop, with nothing to set up. In other setups:

- esbuild: build with `--conditions=development,module`.
- Node: set `NODE_ENV=development`. Vite and Next.js set it while you develop, so a server render that loads the package through Node gets the development build too.
- Jest: add `'development'` to [`customExportConditions`](https://jestjs.io/docs/configuration#testenvironmentoptions-object).
- no bundler: load `index.dev.mjs` instead of `index.mjs`.

Vitest loads the development build, so the warnings can show up in your tests too.

</FrameworkContent>

<FrameworkContent framework="angular">

Like Angular's own checks, they are removed from an optimized build.

</FrameworkContent>

Before version 12.1.0, a few of these messages - `DS012`, `SORT001`, `EDIT001` and the `API` ones - were printed in production too. Now only the failure of a `data` function (`DS013`) is, without its code.

## Muting the warnings, or sending them elsewhere

Each warning is also a message of the `debug` logger that the package exports, on the channel `IT:DebugID=<debugId>:DevWarning:<code>`, like the other channels of the grid (see [Debug Logging](/docs/learn/debug-logging)). `<debugId>` is the <PropLink name="debugId" /> of the grid, or `undefined` for a grid without one: `IT:DebugID=undefined:DevWarning:LAYOUT001`.

Unlike the other channels, the warnings are printed whatever `localStorage.debug` says. `debug.onLogIntent` adds a listener that gets every warning before it is printed. To keep one out of the console, call `preventDefault()` on it:

```ts file="index.snippet.tsx" region="mute-a-warning"
```

`IT:*:DevWarning:*` matches all the warnings, and `IT:DebugID=orders:DevWarning:*` the ones about the grid with the `debugId` `"orders"`.

The listener gets the message in `intent.args[0]`: the same text as the console, with the code and the link to its entry. The element of the grid, or the rows with the same key, which the console shows after the message, aren't passed to listeners.

To send the warnings to your own logger instead of the console:

```ts file="index.snippet.tsx" region="send-the-warnings-elsewhere"
```

`onLogIntent` returns a function that removes the listener. The listeners are called in the order they were added, and all of them get the warning, also after one has called `preventDefault()`: they can tell from `intent.defaultPrevented`.

In a test, collect the warnings and check that there are none:

```ts file="index.snippet.tsx" region="collect-the-warnings-in-a-test"
```

## In the DevTools

The [DevTools extension](/docs/devtools) gets the warnings too, also the ones you muted. For a grid with a <PropLink name="debugId" />, it shows the warnings about it in the Warnings section of the grid, and in its Logs.
