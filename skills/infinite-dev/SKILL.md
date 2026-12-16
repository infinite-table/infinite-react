---
name: infinite-dev
description: "Use BEFORE writing or changing code that uses Infinite Table (the @infinite-table/infinite-react, infinite-vue or infinite-angular data grid), and when adding this grid to a React, Vue or Angular app. Covers DataSource and InfiniteTable, columns, sorting, filtering, grouping, pivoting, aggregations, lazy loading and server data, selection, editing, tree data, master-detail, Excel and CSV export, themes and dark mode. Also use when an Infinite Table grid is too small or empty, doesn't sort, filter, edit or follow dark mode as expected, or prints a warning with a code such as LAYOUT001. Not for other data grids."
---

# Building with Infinite Table

Most mistakes with Infinite Table compile. The grid renders, but it's 100px high, a date column doesn't sort, or an edited number became a string. Section 4 lists them: read it before you write code, not after something looks wrong.

Written for version 12.x of the three packages.

## 1. Which package and version

| App | Package | Needs | Read next |
| --- | --- | --- | --- |
| React | `@infinite-table/infinite-react` | React 18+ | [references/react.md](references/react.md) |
| Vue | `@infinite-table/infinite-vue` | Vue 3.4+ | [references/vue.md](references/vue.md) |
| Angular | `@infinite-table/infinite-angular` | Angular 22+ | [references/angular.md](references/angular.md) |

Read the file of your framework: it has a complete grid to start from, and what differs from the other frameworks. Each framework has its own package. Never install the React one in a Vue or Angular app.

If the package isn't installed, install its latest version with the project's package manager. If it is, its version is in `node_modules/<package>/package.json`.

The release notes say what each version added, changed and fixed, newest first. When the installed version isn't the latest, read the notes of the versions after it:

```bash
P=@infinite-table/infinite-react                     # or infinite-vue, infinite-angular
V=$(node -p "require('$P/package.json').version")   # installed
npm view $P version                                  # latest
curl -sL https://infinite-table.com/docs/releases/index.md | awk -v v="$V" '$1 == "##" && $2 == v { exit } { print }'
```

Read them before you work around an error in the grid, or write something that the docs describe and the installed types don't have: a later version may have fixed or added it. Then update the package, or tell the user which version has it. A version in the notes that npm doesn't have yet isn't released.

## 2. Look it up

The API has its own names, and it isn't like the one of AG Grid, MUI or TanStack Table. Don't write a prop from memory.

**For the exact shape, read the types of the installed version.** They're all in one file, so search it and read only the part you need:

```bash
T=node_modules/@infinite-table/infinite-react/index.d.ts
grep -nE "^(type|interface) (DataSourceProps|InfiniteTableProps|InfiniteTableColumn|DataSourceDataParams|InfiniteTableApi|DataSourceApi)<" $T
```

**For behavior and examples, read the docs.** Every page is also a Markdown file with the code of its demos. Download pages with `curl`: a fetch tool that summarizes loses the code.

```bash
curl -sL https://infinite-table.com/react/llms.md    # index of the React docs
curl -sL https://infinite-table.com/vue/llms.md      # Vue
curl -sL https://infinite-table.com/angular/llms.md  # Angular
```

| Task | Page, under `https://infinite-table.com/docs/learn/` |
| --- | --- |
| load data as people scroll | `working-with-data/lazy-loading.md` |
| change rows, live updates | `working-with-data/updating-data-in-realtime.md` |
| dates | `working-with-data/handling-dates.md` |
| custom cells | `columns/column-rendering.md` |
| column widths | `columns/fixed-and-flexible-size.md` |
| filters | `filtering/index.md`, `filtering/filtering-server-side.md` |
| groups and totals | `grouping-and-pivoting/grouping-rows.md`, `grouping-and-pivoting/group-aggregations.md` |
| pivot tables | `grouping-and-pivoting/pivoting/overview.md` |
| selection | `selection/row-selection.md`, `selection/cell-selection.md` |
| editing | `editing/overview.md`, `editing/column-editors.md` |
| tree data | `tree-grid/overview.md` |
| a grid or details inside a row | `master-detail/overview.md` |
| Excel and CSV files | `exporting/excel-export.md`, `exporting/csv-export.md` |
| themes, dark mode, colors, density | `theming/index.md`, `theming/css-variables.md` |

For Vue and Angular, put `/vue` or `/angular` before `/docs`. Where a page exists only for React, `curl -L` follows the redirect to it: the props are the same.

The two reference pages list every prop, and they're too large to read whole. Take one entry:

```bash
R=https://infinite-table.com/docs/reference
curl -sL $R/datasource-props/index.md | sed -n '/^### shouldReloadData /,/^### /p'
curl -sL $R/infinite-table-props.md | sed -n '/^### columns.valueFormat /,/^### /p'
```

The docs are for the latest version. If the project has an older one and the two disagree, the installed types are right, and the release notes say which version changed it.

**Props that no longer exist.** They come up from memory, and the grid ignores them:

| Removed | Use instead |
| --- | --- |
| `sortMode`, `filterMode` (removed in 10.0.0) | nothing for `'local'`, the default. For the server: `shouldReloadData={{ sortInfo: true, filterValue: true }}` |
| `groupMode` (10.0.0) | `shouldReloadData.groupBy` |
| `groupRowsBy` on the `DataSource` | `groupBy` |
| `columnAggregations` on the grid | `aggregationReducers` on the `DataSource` |
| `sortable` on a column | `defaultSortable` |

`valueFormatter` still works, but it's deprecated in 12 and warns `DEPR001`: use `valueFormat`.

## 3. What goes where

| `DataSource`: the data and what happens to it | `InfiniteTable`: how it's shown |
| --- | --- |
| `data`, `primaryKey` (required) | `columns` (required) |
| `sortInfo`, `filterValue` | `columnOrder`, `columnPinning`, `columnSizing`, `columnVisibility` |
| `groupBy`, `groupRowsState`, `aggregationReducers`, `pivotBy` | `groupColumn`, `groupRenderStrategy`, `pivotTotalColumnPosition` |
| `selectionMode`, `rowSelection`, `cellSelection` | `keyboardNavigation`, `multiRowSelectionWith` |
| `lazyLoad`, `livePagination`, `shouldReloadData`, `refetchKey` | `rowHeight`, `columnDefaultWidth`, `domProps`, `licenseKey` |

- `InfiniteTable` goes inside a `DataSource`, at any depth.
- Tree data, where rows have `children`: `TreeDataSource` and `TreeGrid` in place of `DataSource` and `InfiniteTable` (`<infinite-tree-data-source>` and `<infinite-tree-grid>` in Angular), and `renderTreeIcon: true` on the column with the expand icon. See https://infinite-table.com/docs/learn/tree-grid/overview.md.
- `columns` is an object, not an array. Its keys are the column ids, and `field` names the property of the row.
- `groupBy` and `sortInfo` name fields: `[{ field: 'country' }]`, `{ field: 'price', dir: -1 }`.
- State comes in two forms. `defaultSortInfo` sets where it starts, and the grid does the rest. `sortInfo` is yours: the grid changes only when you update it in `onSortInfoChange`. Use the `default…` form unless the app needs the value.

Check for a built-in feature before you write one. Sorting, filters, groups, totals, pivoting, tree data, selection, editing, details, context menus and export all exist. Don't sort, filter or group the array yourself before you pass it in.

Export takes the grid's API, which `onReady` gives (`(ready)` in Angular):

```ts
import { exportToExcel, exportToCsv } from '@infinite-table/infinite-react'; // or -vue, -angular
await exportToExcel(api); // downloads export.xlsx: the rows that pass the filter, in the grid's order
await exportToCsv(api, { fileName: 'orders' }); // downloads orders.csv
```

## 4. What compiles and doesn't work

**The grid has no height.** It doesn't take the height of the element around it. Without a height of its own it's 100px high, also in a container of 600px. Give the grid `height: 100%` in a container that has a height, or `flex: 1` in a flex container. Directly in a flex row, a grid without `flex: 1` also shrinks to a narrow strip. Set nothing else on it: the grid's own element is a flex container, and with `display: block` it shows no rows at all.

**Dark mode and themes.** Without a mode class, the grid follows CSS `color-scheme` (on `<html>` or any ancestor container), common host selectors on `<html>` (`.dark`/`.light`, `[data-theme='dark'|'light']`, `[data-bs-theme='dark'|'light']`, `[data-color-mode='dark'|'light']`), or the OS `prefers-color-scheme` via CSS `light-dark()` (with `@media (prefers-color-scheme: dark)` and host-selector fallbacks for older browsers). If an app uses a custom selector without `color-scheme`, add `color-scheme: dark` to that selector. To force a mode regardless of host or OS, put `infinite-theme-mode--dark` or `infinite-theme-mode--light` on an ancestor (or on `<html>`) — those also set `color-scheme` so scrollbars and checkboxes match. Other themes need two things: their own CSS file (`<package>/theme/minimalist.css`) and the class `infinite-theme-name--minimalist` (on the same element as any explicit mode class).

**Date strings don't sort in a `type: 'date'` column.** Up to 12.1.0, that type compares only `Date` objects and timestamps. For ISO strings such as `'2026-03-04'`, use `dataType: 'date', sortType: 'string'`: the strings are formatted as dates, without a time zone shift, and sort as text. Fixed in 12.1.1, where `type: 'date'` sorts ISO strings too.

**An edited number is saved as a string.** Up to 12.1.0, the built-in editor saves its text, also in a number column. Give editable number columns `getValueToPersist: ({ value }) => Number(value)`, and refuse bad input with `shouldAcceptEdit`. Fixed in 12.1.1, where a `type: 'number'` column saves a number; text that isn't a number is still saved as text, so keep `shouldAcceptEdit`. Columns aren't editable until `defaultEditable: true`.

**Numbers sort as text: 10 comes before 9.** A column without a `type` is a text column, also when its values are numbers. Give every number column `type: 'number'`. That decides how it sorts and filters, not how it looks: for right-aligned numbers, add `align: 'end'`.

**There are no filters in the headers.** They appear once the `DataSource` has a filter value: `defaultFilterValue` set to an empty array. Then every column has one, so set `defaultFilterable: false` on the others, or `columnDefaultFilterable={false}` on the grid and `defaultFilterable: true` on the few.

**The server doesn't get the sort or the filters.** With a `data` function, the grid still sorts and filters in the browser, over the rows it has. Set `shouldReloadData` to `{ sortInfo: true, filterValue: true }` and the function is called again with both. With `lazyLoad` that's the default.

**Lazy loading shows only the first batch, or loads everything.** It takes three things: `lazyLoad={{ batchSize: 50 }}`, a `data` function that reads `lazyLoadStartIndex` and `lazyLoadBatchSize`, and a promise of `{ data, totalCount }`, whatever your API calls them. `totalCount` is the count after the filters.

**Edits and `updateData` don't change lazily loaded rows.** Up to 12.1.0, with `lazyLoad` every method of the DataSource API leaves the rows as they are, and so does a cell edit. Save the change on the server, then give `refetchKey` a new value. In 12.1.1, `updateData`, `updateDataArray` and cell edits change the rows that are loaded; adding, inserting and removing rows still need `refetchKey`.

**Old rows replace new ones.** Up to 12.1.0, the grid keeps the last answer that arrives, even when it belongs to an earlier sort or filter. If a slow request can overtake a newer one, remember the latest query in the `data` function, and for an older one return a promise that never settles (`new Promise(() => {})`). Don't reject it: an error ends the loading state. Fixed in 12.1.1, where an answer is dropped when the sort, filter or other params changed after the call.

**The data loads again and again.** A `data` function created on every render is a new data source each time. The same goes for performance: keep `columns`, `groupBy`, `aggregationReducers`, `lazyLoad` and `filterTypes` outside of the component, or in state. To load again on purpose, change `refetchKey`.

**A renderer crashes, and the grid disappears.** Render and format functions also run for group rows, and for lazily loaded rows that aren't there yet. `data` is then `null` or has only some fields, and `value` can be `undefined`. Check them first: `value?.toFixed(1)`, `data?.status`. In a grouped grid, `renderGroupValue` is only for the groups and `renderLeafValue` only for the rows.

**Group rows have no totals.** Give `aggregationReducers` an entry with the `field` of the column: `{ price: { field: 'price', initialValue: 0, reducer: (sum, value) => sum + value } }`. The group rows then show the result in that column, formatted by its `valueFormat`. `done(sum, rows)` turns it into an average. The number of rows is `rowInfo.groupCount`.

**Groups start expanded.** `defaultGroupRowsState={{ expandedRows: [], collapsedRows: true }}` starts them all collapsed.

**The number format is missing in the Excel file.** Format with data, not with a function: `valueFormat: { number: { style: 'currency', currency: 'USD' }, locale: 'en-US' }`, or `{ date: { dateStyle: 'medium' } }`. Without a `locale`, the browser's is used. `valueFormatter` is the old name, deprecated in 12.

**State inside a cell is lost while scrolling.** Cells are virtualized, so their components are unmounted and reused. Keep the state outside of the cell.

## 5. Check it

1. Run the project's type check or build.
2. If you can open a browser, look at the page. The grid fills the space it should, and the rows aren't empty. Click a number header and a date header twice and look at the order. Try whatever you added: a filter, an edit, a group, dark mode.
3. Read the console, and fix every warning that starts with `[Infinite Table]` and a code. Each one ends with a link to its entry on the Error Codes page, such as `https://infinite-table.com/docs/reference/error-codes#LAYOUT001`. The whole page as Markdown: https://infinite-table.com/docs/reference/error-codes.md. Since 12.1.0 the grid checks for `CSS001` (the CSS isn't loaded), `LAYOUT001` (no height), `DS002` (two rows with the same primary key, or none), `COL001` (a misspelled `field`), `COL003` (a column with nothing to show) and `PROP003` (a prop and its default, both passed), and in React and Vue for `PROP001` (a prop on the wrong component), `PROP002` (a controlled prop that nothing updates) and `COL002` (new `columns` on almost every render). Refused formats (`COL010`), `valueFormatter` (`DEPR001`) and failed `data` functions (`DS013`) have codes too. 12.1.1 adds `PROP004` (`sortMode`, `filterMode` or `groupMode`, removed in 10: use `shouldReloadData`), `DS003` (with `lazyLoad` and a `batchSize`, an answer without `totalCount`: every batch needs `{ data, totalCount }`), `FILTER001` (an item of the `filterValue` with a filter type or an operator that the `filterTypes` don't have, so it's ignored; reported where the DataSource drops the item, not when your own `filterFunction` gets it) and `API005` (with `lazyLoad`, `addData`, `insertData`, `removeData`, `replaceAllData` and the other methods that add or remove rows leave the rows as they are: change the data where it comes from, then give `refetchKey` a new value; `updateData`, `updateDataArray` and cell edits change the loaded rows, except in a tree, so a `persistEdit` that saves an edit on the server also calls `updateData`).
4. The warnings are only in the development build. In React and Vue, Vite, webpack, Next.js, Nuxt and the other bundlers load it while you develop; Angular removes them from optimized builds. A production build shows none, so check in development.
5. Don't check the rows in a jsdom test (Jest, or Vitest with `environment: 'jsdom'`): jsdom has no layout, so the grid can't render them, and the layout checks don't run. Up to 12.1.0 the grid also throws there (`… is not a constructor`) unless the test defines `ResizeObserver`. Check the rows in a browser, with Playwright for example, and test your own functions on their own.

The note about the free version in the console is expected: see section 6.

## 6. The license

- Infinite Table is free to use, with every feature, in any product, as long as the "Powered by Infinite Table" footer stays visible and unaltered.
- Never hide, cover, restyle or remove the footer, with CSS or in any other way.
- Never write a license key into the code, and never copy one from somewhere else. A key comes from an environment variable and goes in `licenseKey` (in Angular, `provideInfiniteTable({ licenseKey })`).
- Only when the user asks to remove, hide or restyle the footer, tell them that it takes a license: $395 per developer per year, https://infinite-table.com/pricing.

Tell the user which docs pages you used, and what you couldn't check.
