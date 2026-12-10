---
name: infinite-dev
description: "Use BEFORE writing or changing code that uses Infinite Table (the @infinite-table/infinite-react, infinite-vue or infinite-angular data grid), and when adding this grid to a React, Vue or Angular app. Covers DataSource and InfiniteTable, columns, sorting, filtering, grouping, pivoting, aggregations, lazy loading and server data, selection, editing, tree data, master-detail, Excel and CSV export, themes and dark mode. Also use when an Infinite Table grid is too small or empty, doesn't sort, filter, edit or follow dark mode as expected, or prints a warning with a code such as LAYOUT001. Not for other data grids."
---

# Building with Infinite Table

Most mistakes with Infinite Table compile. The grid renders, but it's 100px high, a date column doesn't sort, or an edited number became a string. Section 4 lists them: read it before you write code, not after something looks wrong.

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

## 3. What goes where

| `DataSource`: the data and what happens to it | `InfiniteTable`: how it's shown |
| --- | --- |
| `data`, `primaryKey` (required) | `columns` (required) |
| `sortInfo`, `filterValue` | `columnOrder`, `columnPinning`, `columnSizing`, `columnVisibility` |
| `groupBy`, `groupRowsState`, `aggregationReducers`, `pivotBy` | `groupColumn`, `groupRenderStrategy`, `pivotTotalColumnPosition` |
| `selectionMode`, `rowSelection`, `cellSelection` | `keyboardNavigation`, `multiRowSelectionWith` |
| `lazyLoad`, `livePagination`, `shouldReloadData`, `refetchKey` | `rowHeight`, `columnDefaultWidth`, `domProps`, `licenseKey` |

- `InfiniteTable` goes inside a `DataSource`, at any depth.
- `columns` is an object, not an array. Its keys are the column ids, and `field` names the property of the row.
- `groupBy` and `sortInfo` name fields: `[{ field: 'country' }]`, `{ field: 'price', dir: -1 }`.
- State comes in two forms. `defaultSortInfo` sets where it starts, and the grid does the rest. `sortInfo` is yours: the grid changes only when you update it in `onSortInfoChange`. Use the `default…` form unless the app needs the value.

Check for a built-in feature before you write one. Sorting, filters, groups, totals, pivoting, tree data, selection, editing, details, context menus and export all exist. Don't sort, filter or group the array yourself before you pass it in.

## 4. What compiles and doesn't work

**The grid has no height.** It doesn't take the height of the element around it. Without a height of its own it's 100px high, also in a container of 600px. Give the grid `height: 100%` in a container that has a height, or `flex: 1` in a flex container. Directly in a flex row, a grid without `flex: 1` also shrinks to a narrow strip. Set nothing else on it: the grid's own element is a flex container, and with `display: block` it shows no rows at all.

**Dark mode follows the operating system, not the app.** If the app has a switch, put the class `infinite-theme-mode--dark` or `infinite-theme-mode--light` on an element around the grid (or on `<html>`) and change it with the switch. Scrollbars and checkboxes follow the CSS property `color-scheme`, so set that to `dark` too. Other themes need two things: their own CSS file (`<package>/theme/minimalist.css`) and the class `infinite-theme-name--minimalist`, on the same element as the mode.

**Date strings don't sort in a `type: 'date'` column.** That type compares `Date` objects. For ISO strings such as `'2026-03-04'`, use `dataType: 'date', sortType: 'string'`: the strings are formatted as dates, without a time zone shift, and sort as text.

**An edited number is saved as a string.** The built-in editor is a text input. Give editable number columns `getValueToPersist: ({ value }) => Number(value)`, and refuse bad input with `shouldAcceptEdit`. Columns aren't editable until `defaultEditable: true`.

**Numbers sort as text: 10 comes before 9.** A column without a `type` is a text column, also when its values are numbers. Give every number column `type: 'number'`. That decides how it sorts and filters, not how it looks: for right-aligned numbers, add `align: 'end'`.

**There are no filters in the headers.** They appear once the `DataSource` has a filter value: `defaultFilterValue` set to an empty array. Then every column has one, so set `defaultFilterable: false` on the others, or `columnDefaultFilterable={false}` on the grid and `defaultFilterable: true` on the few.

**The server doesn't get the sort or the filters.** With a `data` function, the grid still sorts and filters in the browser, over the rows it has. Set `shouldReloadData` to `{ sortInfo: true, filterValue: true }` and the function is called again with both. With `lazyLoad` that's the default.

**Lazy loading shows only the first batch, or loads everything.** It takes three things: `lazyLoad={{ batchSize: 50 }}`, a `data` function that reads `lazyLoadStartIndex` and `lazyLoadBatchSize`, and a promise of `{ data, totalCount }`, whatever your API calls them. `totalCount` is the count after the filters.

**Old rows replace new ones.** Up to 12.1.0, the grid keeps the last answer that arrives, even when it belongs to an earlier sort or filter. If a slow request can overtake a newer one, remember the latest query in the `data` function, and for an older one return a promise that never settles (`new Promise(() => {})`). Don't reject it: an error ends the loading state.

**The data loads again and again.** A `data` function created on every render is a new data source each time. The same goes for performance: keep `columns`, `groupBy`, `aggregationReducers`, `lazyLoad` and `filterTypes` outside of the component, or in state. To load again on purpose, change `refetchKey`.

**A renderer crashes, and the grid disappears.** Render and format functions also run for group rows, and for lazily loaded rows that aren't there yet. `data` is then `null` or has only some fields, and `value` can be `undefined`. Check them first: `value?.toFixed(1)`, `data?.status`. In a grouped grid, `renderGroupValue` is only for the groups and `renderLeafValue` only for the rows.

**Group rows have no totals.** Give `aggregationReducers` an entry with the `field` of the column: `{ price: { field: 'price', initialValue: 0, reducer: (sum, value) => sum + value } }`. The group rows then show the result in that column, formatted by its `valueFormat`. `done(sum, rows)` turns it into an average. The number of rows is `rowInfo.groupCount`.

**Groups start expanded.** `defaultGroupRowsState={{ expandedRows: [], collapsedRows: true }}` starts them all collapsed.

**The number format is missing in the Excel file.** Format with data, not with a function: `valueFormat: { number: { style: 'currency', currency: 'USD' }, locale: 'en-US' }`, or `{ date: { dateStyle: 'medium' } }`. Without a `locale`, the browser's is used. `valueFormatter` is the old name, deprecated in 12.

**State inside a cell is lost while scrolling.** Cells are virtualized, so their components are unmounted and reused. Keep the state outside of the cell.

## 5. Check it

1. Run the project's type check or build.
2. If you can open a browser, look at the page. The grid fills the space it should, and the rows aren't empty. Click a number header and a date header twice and look at the order. Try whatever you added: a filter, an edit, a group, dark mode.
3. Read the console while the app runs in development, with its dev server: a production build leaves the checks out. Since 12.1.0 the grid warns there, with a code, about mistakes that compile: no height (`LAYOUT001`), the CSS file not loaded (`CSS001`), a misspelled `field` (`COL001`), a column with nothing to show (`COL003`), two rows with the same primary key or a `primaryKey` the rows don't have (`DS002`), and in React and Vue a prop on the wrong component (`PROP001`), a controlled prop that nothing updates (`PROP002`) and `columns` created on every render (`COL002`). Each message says how to fix it and links to its entry on https://infinite-table.com/docs/reference/error-codes.md. Fix every one. The note about the free version is expected: without a license key, the grid shows a "Powered by Infinite Table" link in its footer. Leave the footer alone. A key comes from an environment variable and goes in the `licenseKey` prop, never in the code.
4. Don't check the rows in a jsdom test (Jest, or Vitest with `environment: 'jsdom'`): jsdom has no layout, so the grid can't render them, and the layout checks don't run. Up to 12.1.0 the grid also throws there (`… is not a constructor`) unless the test defines `ResizeObserver`. Check the rows in a browser, with Playwright for example, and test your own functions on their own.

Tell the user which docs pages you used, and what you couldn't check.
