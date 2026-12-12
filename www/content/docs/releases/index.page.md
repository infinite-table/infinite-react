---
title: Releases
description: All releases | Infinite Table DataGrid for React
vue:
  description: All releases | Infinite Table DataGrid for Vue
angular:
  description: All releases | Infinite Table DataGrid for Angular
---

## 12.1.1

- With <ExportLink name="pivotTable" />, the <ExportLink name="cell" /> callback is called for the grid's own columns on the [Data sheet](/docs/learn/exporting/exporting-groups-and-pivots#the-data-sheet), and the PivotTable reads the values it returns. Before, those cells had the grid's values as they are: numbers held as text, which Excel doesn't sum, gave a table that couldn't match the grid, and the pivot was written as fixed cells.
- A value field of a native PivotTable reads the exported column that its reducer's `pivotColumn.inheritFromColumn` names, and takes that column's number format, when the column's cells give the grid's values. So a reducer with a `getter` can read the column that shows its values, without a column of its own on the Data sheet. A reducer whose column doesn't give the grid's values now reads its `field` or `getter` in a column of their own, instead of being left out.
- Changed: the key columns on the Data sheet of a native PivotTable are named by the headers of the grid's columns for their fields (`Country`, not `country`), so the fields of the PivotTable have the names the grid shows. A `groupBy` or `pivotBy` entry with a `valueGetter` and a `groupField` is named after the column with that id, when there is one.
- Fixed: `next build` failed for a page with the grid in Next.js apps with `cacheComponents`, which new Next.js 16 apps turn on. The grid read `Date.now()` while it rendered, which Next.js doesn't allow in a prerendered client component.
- Fixed: Angular server rendering logged `requestAnimationFrame is not defined`, `document is not defined` and `window is not defined` for every page with the grid, and the server HTML had only part of the grid.
- Fixed: in Vue server rendering, every render of the grid started a timer that was never stopped. A server collected them, and a script that rendered the grid didn't exit.
- Fixed: the types of the React and Vue packages had errors in apps that type-check their dependencies (`skipLibCheck: false`).
- Fixed: the grid threw an error where `ResizeObserver` isn't defined, as in jsdom tests.
- Fixed: `InfiniteTableActionType`, and in Vue and Angular also `DataSourceActionType` and `RowDetailCache`, were in the types but not exported, so code that used them got `undefined`.
- Fixed: in Vue and Angular, the `CSS001` message of the [DevTools extension](/docs/devtools) showed how to import the CSS of the React package, and it and the export errors linked to the React docs.
- Fixed: TypeScript 6 and 7 reported `import '@infinite-table/infinite-react/index.css'`, the same import in Vue and the theme imports as errors (TS2882) in apps that don't declare `*.css` files. The packages have types for their CSS files now.
- Fixed: the server render of a Vite app loaded the production build of the React and Vue packages in development, so it printed no development warnings. In Node, the packages now load the development build when `NODE_ENV` is `development`, which Vite and Next.js set while you develop.
- Fixed: a server-side pivot threw `Cannot read properties of undefined (reading 'values')` when a group row came from the server without `pivot`, as the rows do when there is no field to pivot by (`pivotBy={[]}`). Such a row now shows its aggregations.
- Fixed: when the `data` function answered late, its answer replaced the rows loaded for a newer sort, filter, grouping or pivot, with and without lazy loading. The header showed one sort and the rows another. An answer is now dropped when the params have changed since the call, and the grid keeps loading until the answer for the latest ones arrives. When only the `data` function is new and the params are the same, the answers are used as they arrive, but never after the answer of a newer call. A call that is no longer needed can also fail (be aborted, for example) without a warning.
- Fixed: a `type: 'date'` column sorted `Date` objects and timestamps, but not ISO date strings such as `'2026-03-04'`. It sorts ISO strings now. Empty values and values that aren't dates come first in ascending order, in the order they had.
- Fixed: in a `type: 'number'` column, the built-in editor saved what you typed as a string. A number is saved as a number now. Text that isn't a number, an empty one too, is saved as before. A column with <PropLink name="columns.getValueToPersist" />, or a grid with <PropLink name="persistEdit" />, still gets the text.
- Fixed: an update of a row added in the same batch was lost: `addDataArray([row])`, then `updateData({ id, ... })` before the batch was committed.
- Fixed: a removal of a row added in the same batch was lost: `addDataArray([row])`, then `removeData(row)` before the batch was committed. Rows inserted before or after that row take its place.
- New [development warnings](/docs/learn/development-warnings), each with an entry on [Error Codes](/docs/reference/error-codes): `PROP004` (`sortMode`, `filterMode` or `groupMode`, which were removed in version 10, is passed; the message names the <DPropLink name="shouldReloadData" /> to use instead), `DS003` (with <DPropLink name="lazyLoad" /> in batches, a response of the `data` function has no `totalCount`, so the grid shows only the first batch), `FILTER001` (a filter of the <DPropLink name="filterValue" /> has a filter type or an operator that the DataSource doesn't have, so it is ignored), `API005` (with <DPropLink name="lazyLoad" />, a method of the DataSource API that adds or removes rows, like `addData` or `removeData`, was called: it leaves the rows as they are, and the message says how to load them again with <DPropLink name="refetchKey" />) and `API006` (`insertData` or `insertDataArray` with `position: 'before'` or `'after'` and a `primaryKey` that no row has, so the row isn't added; it is checked when the batch is applied, so a row added earlier in the same batch is there, and rows inserted next to a row removed earlier in the same batch take its place without a warning).
- Fixed: with <DPropLink name="lazyLoad" />, `updateData`, `updateDataArray` and cell edits were ignored. They now change the rows that are loaded, in their batch: see [Changing the data](/docs/learn/working-with-data/lazy-loading#changing-the-data). Without grouping, `getDataByPrimaryKey` returned `null` for a loaded row, and with numeric primary keys `getRowInfoByPrimaryKey` could return a row that wasn't loaded yet in place of the loaded one: both return the loaded row now.
- Fixed: with lazily loaded groups that the server doesn't cache (`cache: false`), a group collapsed while a batch of its rows was loading logged a `DS013` error when the batch arrived, as if the `data` function had failed. The batch is now dropped with the group.
- Fixed: rows added with `addData` or `addDataArray` in one batch came out in reverse order: `addData(a)`, then `addData(b)` before the batch was committed, showed `b` before `a`. The same for `insertData` with `position: 'end'`.
- Fixed: two rows inserted before the same row in one batch came out in the wrong order: the second one went before the row above, or before the last row of the grid when they were inserted before the first row. The same for two inserts with `position: 'start'`.
- Fixed: `insertData(row, { position: 'before', primaryKey })`, then an `updateData` or a removal of the row with that primary key in the same batch, changed or removed the row above it instead.
- Fixed: rows added or inserted after `replaceAllData` in the same batch went at the end, wherever they were inserted.
- Fixed: a row inserted before a row removed earlier in the same batch went one row too high, or before the last row of the grid when the removed row was the first: `removeDataByPrimaryKey(2)`, then `insertData(row, { position: 'before', primaryKey: 2 })` before the batch was committed. It takes the place of the removed row now, as a row inserted after it already did. Committed one at a time, a row inserted next to a row that is already removed isn't added, as before.
- Fixed: `replaceAllData(rows)` showed the rows out of order when they included the grid's last row and it wasn't the last of them: on rows 1, 2, 3, `replaceAllData([1, 2, 3, 4])` showed 1, 4, 2, 3. Rows added or inserted in one batch into an empty grid could be out of order the same way.
- Fixed: in tree data, two nodes inserted before the same node in one batch came out in the wrong order, and one of them could go above the node before: `insertData(a, { position: 'before', nodePath: [3] })`, then the same for `b` before the batch was committed, showed `b`, the node above, `a`, then node 3. The same with `primaryKey`, and in the children of a node.
- Fixed: in tree data, two nodes inserted before the first top-level node in one batch threw `Cannot read properties of undefined (reading 'children')`. Other inserts in one batch threw the same error, such as `position: 'start'` after the first node was removed in the same batch.
- Fixed: in tree data, `insertData(node, { position: 'before', nodePath })`, then the removal of the node at that path in the same batch, moved the inserted node above the node before it. It takes the place of the removed node now.
- Fixed: in tree data, a node inserted next to a node removed earlier in the same batch went above the node before it, or threw an error. It takes the place of the removed node now, as rows do. Committed one at a time, a node inserted next to a node that is already removed isn't added, as before.
- Fixed: in tree data, changes to a node added or inserted in the same batch were lost: `addData(node)`, then `updateData`, `updateDataByNodePath` with `waitForNode: false`, a removal, or an insert next to it by `primaryKey`, before the batch was committed. The same for the children of a node added in the batch.
- Fixed: in tree data, the function given to `updateChildrenByNodePath` didn't get the children inserted earlier in the same batch, and those children went after the ones it returned.
- Fixed: in tree data, changes made after `replaceAllData` or `clearAllData` in the same batch were lost or went to the wrong place: an update of a node of the new data, a node inserted before one of them, a removal by primary key, nodes inserted with `position: 'start'`.
- Fixed: in tree data, `removeData(node)` of a node that isn't in the tree threw `Cannot read properties of null (reading 'length')` when the batch was committed, and the other changes of the batch were lost. It does nothing now, as `removeDataByPrimaryKey` does. It threw the same for a node filtered out by <DPropLink name="treeFilterFunction" />, which it removes now.
- Fixed: in tree data, `insertData` and `insertDataArray` with a `nodePath` changed the array you gave them: its last key was replaced by the key of an inserted node. A frozen array threw an error, and the node wasn't inserted. With a `primaryKey`, the node path of that node's row info changed the same way until the grid rendered again.
- Fixed: `waitForNode` given as a number of milliseconds waited one second, whatever the number.
- Fixed: in tree data, the methods that find a node by its primary key (`updateData`, `updateDataArray`, `insertData` and `insertDataArray` with `primaryKey`, `removeDataArray`, `removeDataByPrimaryKey`, `removeDataArrayByPrimaryKeys`) did nothing when the node was filtered out by <DPropLink name="treeFilterFunction" />. They change the node now, as they do for rows that aren't a tree.
- Fixed: in tree data, `addData`, `addDataArray`, and `insertData` and `insertDataArray` with `position: 'end'`, did nothing when the last top-level node was filtered out by <DPropLink name="treeFilterFunction" />. The same for `position: 'start'` when the first top-level node was filtered out. They add the nodes now.
- Fixed: in tree data, `replaceAllData(nodes)` showed the top-level nodes out of order when they included the last top-level node and it wasn't the last of them: on nodes 1, 2, 3, `replaceAllData([1, 2, 3, 4])` showed 1, 4, 2, 3.
- Fixed: in tree data, a change by node path to a node that is there (`insertData` and `insertDataArray` with a `nodePath`, `updateChildrenByNodePath`, `updateDataArrayByNodePath`) went into the batch only after a promise resolved, so `flush()` called right after it didn't commit it. It goes into the batch when it is called now, as the other changes do.
- The development warning `API006` is reported for tree data too: `insertData` or `insertDataArray` with `position: 'before'` or `'after'` and a `primaryKey` that no node has, or a `nodePath` with no node at it (with `waitForNode: false`, or under a node removed earlier in the same batch), so the nodes aren't added. See [Error Codes](/docs/reference/error-codes#API006).
- Fixed: in tree data, `onTreeDataMutations` reported a node added and then removed in the same batch as inserted, left out of its report the changes made in the batch to a node added in it and to the nodes under it (a node inserted under it was reported on its own), and reported a node inserted next to a node added in the batch, by `primaryKey`, with an empty node path. As `onDataMutations` does for rows, a node added and removed in one batch isn't reported now, a node added is reported once, with the data it has after the batch, and a node inserted next to a node added and then removed is reported in that node's place. A node added under a node that is removed, or whose children are replaced, later in the same batch isn't reported either.
- Fixed: in tree data, after `updateDataByNodePath` or `updateDataArrayByNodePath` with data that changes the primary key of a node, `getDataByPrimaryKey` and `getDataByNodePath` found the node only by its old primary key and node path, and the nodes under it by their old paths, until the next change indexed the data again. They find them by the new ones now, as the rows shown already had. The changes made after it in the same batch, by node path or by primary key, also found the node and the nodes under it only by the old ones. They find them by the new ones now, as when the changes are committed one at a time.
- The license footer follows the grid's dark mode: when the grid is dark (from the `infinite-theme-mode--dark` className, the OS setting or the theme), the "Powered by Infinite Table" footer and the footer for an invalid key are dark too. The license check also keeps more of the footer's styles: besides its colours and visibility, its position, size, transform, clipping, overflow, margin and z-index. When the footer element is removed from the page, or moved elsewhere, while the grid is still there, the license check puts it back in its place.
- Fixed: sorting tree data in the browser changed your data: the children array of every parent node was replaced with a sorted copy. So removing the sort (the third click on a column header, or `setSortInfo(null)`) put the top level back in the order of your data but left the child rows sorted. <DApiLink name="getOriginalDataArray" /> and the function given to <DApiLink name="updateChildrenByNodePath" /> had the children in the sorted order, a node inserted before or after another one went next to it in that order, and frozen data threw an error as soon as it was sorted. The sort now orders the rows only, and leaves your data as you passed it. An export with <ExportLink name="rows" /> `'all'` has the children of every node in the order of the current sort; before, they were in the order of the data under the parent nodes that a <DPropLink name="treeFilterFunction" /> copied, and in the order of the last sort after the sort was removed.
- Fixed: in React and Vue, the `renderTreeIconForParentNode` and `renderTreeIconForLeafNode` functions of a column were never called. A column with only them showed no tree icons, and with <PropLink name="columns.renderTreeIcon" /> too, `renderTreeIcon` rendered every node. They render their nodes now, before `renderTreeIcon`, as they did in Angular.

## 12.1.0

- [Development warnings](/docs/learn/development-warnings) about likely mistakes, each with a code and an entry on [Error Codes](/docs/reference/error-codes). New checks: `CSS001` (the CSS file isn't loaded), `LAYOUT001` (the grid has no height), `DS002` (two rows with the same primary key, or none), `COL001` (a misspelled column `field`), `COL003` (a column with nothing to show), `PROP003` (a prop and its default, both passed) and, in React and Vue, `PROP001` (a prop on the wrong component), `PROP002` (a change of a controlled prop that nothing listens to) and `COL002` (new `columns` on almost every render).
- The warnings that existed have a code and a docs entry now, and print in development: `DS001`, `DS011`, `DS012`, `DS013`, `SORT001`, `COL010`, `COL011`, `DEPR001`, `EDIT001` and `API001`-`API004`. `DS010` is printed only when its debug channel is turned on.
- Changed: `DS012`, `SORT001`, `EDIT001` and the `API` warnings are no longer printed in production builds. The failure of a `data` function still is.
- The React and Vue packages have a development build, which Vite, webpack, Next.js, Nuxt and the other bundlers that set the `development` condition load while you develop. The warnings are only in that build, so production bundles don't grow. In Angular they are removed from optimized builds, like Angular's own checks.
- A `debug.onLogIntent` listener can keep a message out of the console with `preventDefault()`, and tell from `defaultPrevented` that an earlier listener did. The development warnings are sent on the channels `IT:DebugID=<debugId>:DevWarning:<code>`, so they can be muted or sent elsewhere: see [Muting the warnings](/docs/learn/development-warnings#muting-the-warnings-or-sending-them-elsewhere).
- Fixed: the Logs of the [DevTools extension](/docs/devtools) stayed empty since 7.2.3. The warnings about a grid with a <PropLink name="debugId" /> also show in its Warnings section.
- New docs page: [Debug Logging](/docs/learn/debug-logging). Set `localStorage.debug = 'IT:*'` in the browser console to see what the grid logs, listen to the messages with `debug.onLogIntent`, or create loggers for your own app with the exported `debug` function.
- In a debug pattern, `**` stands for zero or more parts of a channel name: `app:**` is `app` and everything below it. A pattern can have more than one wildcard, and spaces around its tokens are ignored.
- Changed: `*` in the middle of a debug pattern stands for one or more whole parts. `app:*:save` no longer matches `app:save` or `app:orders:autosave` - use `app:**:save` for the first.
- Changed: when more than one token of a debug pattern matches a channel, the most specific one decides, whatever their order. `*,-app:*` now turns the channels below `app` off, as `-app:*,*` does.
- Fixed: logging `null` or `undefined` on a channel that is turned on threw an error.
- Fixed: an error thrown by a `debug.onLogIntent` listener reached the grid. It is now reported with `console.error`.
- Fixed: every logger that was created added a `storage` listener on `window`.
- Fixed: importing the grid threw where reading `localStorage` isn't allowed: in a sandboxed iframe without `allow-same-origin`, or when the browser blocks the storage of the site.
- `debug.enable` and `logger.enabled` can be set back to `undefined`.
- Changing the direction of a sort, as a click on the header of a sorted column does, reuses the order of the last sort and no longer sorts the rows again. With 1,000,000 rows that is several times faster. It also applies with more than one sort, whichever column changes direction. A big number column without empty values was already fast and is sorted as before.
- The <ExportLink name="columns" /> list of the export functions can hold a column definition with its `id` in place of a column id: a column the grid doesn't have, defined for the export only (<TypeLink name="ExportColumnDef" />).
- With `theme: { element }` in <ExportLink name="exportToExcel" />, the CSS colours of the exported cell and header styles are resolved under that element too, not under the grid. A `var()` colour then takes the value of the theme you pass.

## 12.0.0

- Export to Excel and CSV with <ExportLink name="exportToExcel" />, <ExportLink name="exportToCsv" /> and <ExportLink name="getExportData" /> - see [Excel Export](/docs/learn/exporting/excel-export). Grouped, tree and pivoted grids are exported too, and a pivot can be written as a native PivotTable.
- New <PropLink name="columns.valueFormat" />: `Intl` options for the numbers and dates of a column, or a function. A format given as `Intl` options is also used by group labels, pivot columns and the Excel export. The new <PropLink name="locale" /> prop sets the locale of the grid.
- A column can say how it's exported, with <PropLink name="columns.exportValueFormat" />, <PropLink name="columns.exportNumberFormat" /> and <PropLink name="columns.exportStyle" />.
- Deprecated: <PropLink name="columns.valueFormatter" />. Rename it to `valueFormat`, which takes the same function.
- Breaking: on a pivot cell, `rawValue` is now the value of that cell. It used to be the result of the row for the column's field; read that from `rowInfo.reducerResults`. The generated `pivotColumns` no longer have a `valueFormatter`.

## 11.1.0

- The column header can be used from the keyboard - see [keyboard navigation for the column header](/docs/learn/keyboard-navigation/navigating-the-header). Tab reaches it from before the grid, the arrow keys, Home and End move between column headers and column group headers, Enter toggles the sort and Alt+ArrowDown opens the column menu. With column filters, Tab goes header, filter, header, filter... in the order the columns are shown, ArrowDown goes from the header to its filter and on to the body, and ArrowUp from the first row of the body goes back to the filter (or to the header, without filters).
- A header focused from the keyboard gets the background of the active cell, and the `InfiniteHeaderCell--focused` (or `InfiniteHeaderGroup--focused`) className. It keeps focus when it is dragged to a new position.

## 11.0.3

- With no `licenseKey`, the console no longer shows a "no valid license" error - only a `console.info` note about the free version and its "Powered by Infinite Table" footer. An invalid or expired key still logs an error.

## 11.0.2

- The [DevTools extension](/docs/devtools) works with Vue and Angular grids too - give the grid a <PropLink name="debugId" />.

## 11.0.0

- First release of `@infinite-table/infinite-angular`, Infinite Table for Angular - see [Infinite Table 11.0.0 — now for Angular](/blog/2026/11/26/infinite-table-for-angular). React, Vue and Angular are released together and share the version number from now on.
 
## 10.2.1

- Scrolling vertically takes a quarter of the paint work it used to - see [Changing one line of CSS to save a quarter of the paint work](/blog/2026/11/24/one-line-of-css-a-quarter-of-the-paint-work).
- Sorting a large number column is about 3 times faster.

## 10.2.0

- An invalid `licenseKey` shows a pale red footer saying the license is invalid (see the console for details). A missing or expired license shows the "Powered by Infinite Table" footer, as before. See [licensing](/docs/learn/licensing).
- `licenseKey=""` means no license key - only an unspecified `licenseKey` falls back to `InfiniteTable.licenseKey`.
- Fix expired licenses not being detected, and keys with a `=` in a value being reported as invalid. The license footer is no longer hidden on codesandbox.io.
- Vue: the license footer and `InfiniteTable.licenseKey` work as in React. Add `DragList` and `DragDropProvider`, more exports (`alignNode`, `useInfinitePortalContainer`, `debug`, `useDataSourceState`), and cells are updated in place while scrolling.
- Vue fixes: <PropLink name="scrollTopKey" />, <PropLink name="autoSizeColumnsKey" />, the load mask text, controlled checkboxes, filter editors, density changes and master-detail rows.
- Themes: `shadcn` has a dark mode that follows the page's `dark` className, and `ocean`, `balsam` and `minimalist` no longer use colors from the default theme.
- Fix the header depth after leaving pivot mode, drag lists shared by two grids on a page, and drags getting stuck.

## 10.1.5

- Add three themes: `terminal`, `sheet` and `paper` - see [available themes](/docs/learn/theming#available-themes).
- Add a density setting: the `infinite-density--compact`, `infinite-density--comfortable` and `infinite-density--spacious` classNames scale the row height, paddings and font size, with any theme - see [density](/docs/learn/theming#density).
- Icons can be replaced via CSS variables (for example `--infinite-icon-sort-asc`) - see [icons](/docs/learn/theming#icons).
- Add the `--infinite-row-height`, `--infinite-font-size`, `--infinite-cell-padding-x` and `--infinite-cell-padding-y` [CSS variables](/docs/learn/theming/css-variables).
- Sorting a string column takes about 20% less time in browser locales such as `de-DE`, `fr-FR` or `en-AU`. The sort order is unchanged.

## 10.1.4

- Very large grids now scroll all the way to the last row. Browsers limit how tall or wide an element can be, so with around a million rows (or fewer, depending on the browser and row height) the scrollbar used to stop before the end. This also applies to <PropLink name="wrapRowsHorizontally" />, where the limit was reached with far fewer rows.
- Fix <PropLink name="wrapRowsHorizontally" /> showing no rows after a far jump with the scrollbar or the API.

## 10.1.3

Add the <PropLink name="menuPortalContainer" /> and <PropLink name="menuConstrainTo" /> props, to render the table menus outside the table and choose the area they are constrained to.

## 10.1.2

- With <DPropLink name="lazyLoad" />, expanding a group shows its loading icon instead of masking the whole grid.
- With multi-column grouping, a <PropLink name="columns.renderGroupIcon" /> from <PropLink name="groupColumn" /> now gets the default icon in `renderBag.groupIcon`, as with a single group column.

## 10.1.1

A partly selected group row or tree parent is painted with a lighter selection background. See [partly selected groups](/docs/learn/selection/row-selection#selecting-a-range-of-rows-with-groups).

## 10.1.0

- Add the <PropLink name="multiRowSelectionWith" /> prop: with `'checkbox'` (the default), rows are selected with the checkboxes while a visible column shows one; with `'click'`, clicking rows selects them too.
- Row clicks now select in grouped data and in tree data too - a group row or parent node selects its whole group, `cmd`/`ctrl` + click toggles it and `shift` + click selects a range (see [ranges with groups](/docs/learn/selection/row-selection#selecting-a-range-of-rows-with-groups) and [tree selection](/docs/learn/tree-grid/tree-selection#selecting-nodes-with-the-mouse-and-keyboard)).
- `shift` + a selection checkbox selects a range, and the spacebar works like a click (or a checkbox click) everywhere - clicks, checkboxes and the spacebar share the range's starting row.
- Clicking an expand/collapse icon no longer changes the selection, and a disabled row's checkbox no longer selects it.
- Fix a group row selection not shown right away with <DPropLink name="useGroupKeysForMultiRowSelection" />.
- Fix a failed <DPropLink name="lazyLoad" /> batch being requested over and over while its rows stay in view.

## 10.0.0

This release brings some changes and better clarity around sorting and filtering and where each of those operations happen. Everything is done in the browser unless you opt into reloading the data with <DPropLink name="shouldReloadData" />.

### Breaking changes

1. **Sorting and filtering happen in the browser by default.** A <DPropLink name="data" /> function no longer makes filtering remote, and a controlled <DPropLink name="sortInfo" /> no longer makes sorting remote. If your server sorts or filters - or you pass a controlled `sortInfo` / `filterValue` and sort or filter the data yourself - set <DPropLink name="shouldReloadData" />:

   ```tsx file="index.snippet.tsx" region="should-reload-data"
   ```

   With <DPropLink name="lazyLoad" />, sorting, filtering, grouping and pivoting still default to the server. With <DPropLink name="livePagination" />, sorting and filtering now default to the server (an uncontrolled sort change used to do nothing) and grouping stays in the browser - this also applies to array data with `livePagination`. In development, a warning is shown the first time the sorting or filtering changes for a `data` function without `shouldReloadData`. See [Sorting and filtering the data yourself](/docs/learn/working-with-data/sorting-and-filtering-the-data-yourself).

2. **A <DPropLink name="filterFunction" /> (or <DPropLink name="treeFilterFunction" />) decides the filtering on its own.** Before, the column filters (<DPropLink name="filterValue" />) were also applied after your function. Now your function gets the column filters in its param and does whatever filtering you want with them - to filter by them the same way as the built-in filtering, call the new `defaultFilterFunction`:

   ```tsx file="index.filterfunction.snippet.tsx" region="filter-function"
   ```

   In development, a warning is shown when a filter function is used with active column filters that it doesn't apply. The `filterDataArray` export follows the same rule, and no longer takes `operatorsByFilterType`.

3. **The deprecated `sortMode`, `filterMode` and `groupMode` props are removed.**

   - `sortMode="local"` / `filterMode="local"` - remove the prop; this is now the default.
   - `sortMode="remote"` - use `shouldReloadData={{ sortInfo: true }}`.
   - `filterMode="remote"` - use `shouldReloadData={{ filterValue: true }}`.
   - `groupMode` - use <DPropLink name="shouldReloadData.groupBy" />.

   Because of a bug, `sortMode="remote"` and `filterMode="remote"` (without `shouldReloadData`) used to sort and filter in the browser. With `shouldReloadData`, the sorting and filtering are now really left to the server.

4. **Column filters on tree data are applied to the leaf nodes.** Without a <DPropLink name="treeFilterFunction" />, the column filters used to be matched against the top-level nodes only. Now the leaf nodes are matched, and a parent node is kept when at least one of its descendants is kept - the fields of parent nodes are not matched. This is the new `defaultTreeFilterFunction`.

5. **A <DPropLink name="filterFunction" /> has no effect with <DPropLink name="lazyLoad" />.** The rows that are not loaded yet can't be filtered in the browser - with batching, using a `filterFunction` threw an error.

### Other changes

- `shouldReloadData.filterValue: true` together with a <DPropLink name="filterFunction" /> now reloads the data on every filter change and filters the returned rows in the browser - the reload was skipped before. Same as `shouldReloadData.sortInfo: true` with a <DPropLink name="sortFunction" />.
- New exports: `defaultFilterFunction` and `defaultTreeFilterFunction` (also from `@infinite-table/infinite-vue`, which now exports `multisort` and `multisortNested` too).
- The params of <DPropLink name="filterFunction" /> and <DPropLink name="treeFilterFunction" /> include `filterValue` and `filterTypes`; the params of `treeFilterFunction` include `isLeafNode`.
- When the <DPropLink name="data" /> function throws or returns a rejected promise, the grid no longer stays loading: the previous rows are kept and the error is logged. A failed batch with <DPropLink name="lazyLoad" /> is requested again when its rows are rendered again, and a failed group can be collapsed and expanded to request its children again.
- With local filtering, the `filterValue` in the <DPropLink name="data" /> params no longer includes the `valueGetter` functions.

## 9.4.2

Fix the `unfilteredCount` of the DataSource state with <DPropLink name="lazyLoad" />: it took the `totalCountUnfiltered` of any response, so loading the rows of a group replaced it with the count of that group. It's now the count that the top-level response sends without the filter - `totalChildrenCountUnfiltered` with grouping, `totalCountUnfiltered` without - or the row count, when the server doesn't send one.

## 9.4.1

With <DPropLink name="lazyLoad" /> and multi row selection, the group and header checkboxes now count the rows from the counts that the server sends, instead of estimating them:

- With the counts without the filter (`totalChildrenCountUnfiltered`, `totalCountUnfiltered`) and <DPropLink name="multiRowSelectionTarget" />`="all"`, a row or group that is selected or deselected on its own keeps its own selection, even when the filter hides it - deselecting a hidden row of a selected group leaves the group (and the header) partly selected.
- Otherwise, once all the rows of a group are loaded, a selected row that the filter hides is no longer counted, so it can't make a checkbox look checked.
- The top-level group response can include `totalChildrenCount`, the number of all leaf rows after the filter, which the header checkbox uses.

Fix the `filteredCount` of the DataSource state with <DPropLink name="lazyLoad" /> and grouping: it was the number of top-level groups. It's now the number of leaf rows - the `totalChildrenCount` of the top-level group response or, when it's missing, the sum of the `totalChildrenCount` of the top-level groups, once they are all loaded.

## 9.4.0

Fix changing <DPropLink name="groupBy" /> or <DPropLink name="pivotBy" /> at runtime with <DPropLink name="lazyLoad" />: the <DPropLink name="data" /> function was not called again, so the grid showed a single empty group row. With <DPropLink name="lazyLoad" />, <DPropLink name="shouldReloadData.groupBy" /> and <DPropLink name="shouldReloadData.pivotBy" /> now default to `true`.

## 9.3.0

With <DPropLink name="lazyLoad" /> and <DPropLink name="multiRowSelectionTarget" />`="all"`, the selection checkboxes can count the rows that the filter hides. The <DPropLink name="data" /> function can return `totalChildrenCountUnfiltered` on group items and on the top-level group response, and `totalCountUnfiltered` for rows - a selected group with hidden rows that are not selected then shows as partly selected. See [multi selection with lazy load](/docs/learn/selection/row-selection#multi-selection-with-lazy-load-and-grouping).

Fix the header selection checkbox with <DPropLink name="lazyLoad" />, a filter and <DPropLink name="multiRowSelectionTarget" />`="visible"`: it compared the selected rows with the count of rows without the filter, so selecting every row that passes the filter left it partly selected.

## 9.2.0

New <DPropLink name="multiRowSelectionTarget" /> DataSource prop. When some rows are filtered out, it decides which rows the header selection checkbox, the group row (or parent node) checkboxes and the select all/deselect all API methods act on: all the rows (`'all'`, the default) or only the rows that pass the filter (`'visible'`). With <DPropLink name="lazyLoad" />, the <DPropLink name="data" /> function receives `multiRowSelectionTarget` in its params, so the server can apply it.

Behaviour changes with client-side filtering and multi row selection:

- Fix the header selection checkbox on flat, filtered data. It used to compare the selected rows (including filtered out ones) with the count of visible rows, so it could show as checked or indeterminate in the wrong cases.
- With the default `'all'` target, group row and tree parent node checkboxes now count the rows that are filtered out. Selecting a filtered group already selected its hidden rows - the checkbox state now reflects that. To act only on the visible rows, use `multiRowSelectionTarget="visible"`. This also applies to the selection callback from `withSelectedLeafNodesOnly`.

Fix multi row selection with <DPropLink name="useGroupKeysForMultiRowSelection" /> and <DPropLink name="lazyLoad" />: selecting a group no longer deselects rows in sibling groups whose data is not loaded yet. With <DPropLink name="useGroupKeysForMultiRowSelection" />, the <DPropLink name="rowSelection" /> value now always lists leaf rows by their full path (group keys followed by the primary key).

## 9.1.5

The `Columns` and `Group by` submenus of the default column menu now use the custom <PropLink name="components.CheckBox" /> component, when one is specified.

## 9.1.3 

Fix DataSource: no duplicate first-batch load on sort in lazy mode, no refetch on inline filterTypes identity changes

## 9.1.2

Fix resizing a flex column when the fixed columns already overflow the viewport. The resized column now gets a fixed <PropLink name="columnSizing.width">width</PropLink> instead of a flex value in that case.

<PropLink name="columnSizing" /> now takes precedence over <PropLink name="columns.defaultFlex" /> — a `width` in `columnSizing` makes a `defaultFlex` column fixed.

## 9.1.1

Fix a crash in the edit lifecycle callbacks (<PropLink name="onEditPersistSuccess" />, `onEditPersistError`, <PropLink name="onEditAccepted" />, <PropLink name="onEditRejected" />, `onEditCancelled`) when the edit itself moves or removes the row — for example editing the value the grid is grouped by, so the row leaves a single-row group and the row count shrinks.
## 9.1.0 — 18.09.2026

New <PropLink name="repaintCellsKey" /> prop, also available per column as <PropLink name="columns.repaintCellsKey" />.

## 9.0.3

Pivot group columns bound to a `field` that is not a grouping key (including the pivot dimension) now show that value on nested group rows when every item in the group shares it.

## 9.0.2

Fix group columns bound to a `field` in pivoted grids.

## 9.0.1 — 08.09.2026

Generated pivot columns inherit sortability from the user column they inherit from — including <PropLink name="columns.defaultSortable" /> and <PropLink name="columnDefaultSortable" />. They are no longer unsortable.

## 9.0.0 — 07.09.2026

Read the [9.0.0 release blog post](/blog/2026/09/07/infinite-table-9-0-0).

Faster rendering: cell styling and CSS variable computation are now memoized and cell pooling skips redundant work, so column and viewport updates re-render less.

Sorting by a pivot column now works correctly — group rows are sorted by the aggregated value in the clicked pivot column, and group column sorting is inferred from `groupBy`.

Devtools: new theme builder in the [Infinite Table DevTools extension](https://chromewebstore.google.com/detail/infinite-table-devtools-e/jpipjljbfffijmgiecljadbogfegejfa), for live-editing CSS variables of the current theme.

Internal: the core has been made renderer-agnostic, paving the way for the upcoming Vue version of Infinite Table (published as a canary under `@infinite-table/infinite-vue`).

## 8.0.5 — 06.07.2026 

Fix [column drag issue](https://github.com/infinite-table/infinite-react/issues/288) 

## 8.0.4 — 08.04.2026 

Add `useDataSourceApi`, `useInfiniteTableApi` and `useInfiniteColumnApi` hooks

## 8.0.3 — 03.04.2026 

Improvements to the drag and drop implementation.

## 8.0.0

Perf improvements by refactoring the usage of React context.

Dramatically improve scrolling performance in horizontal layout scenarios, by avoiding React `flushSync` operations.

## 7.5.1

Minor fixes

## 7.5.0

Improve perf for data updates by 35% in certain scenarios.
Previously, updating a row would re-render the whole visible viewport.
Starting with this version, only the updated row will re-render.

Improve scrolling performance generally, by a lot, by doing async updates.
For scrolling in a horizontal layout configuration, the scrolling flushes cells synchronously.


## 7.4.2

Improve perf by leveraging React async flushing whenever possible.

## 7.4.1

Minor enhancement on the `debug` export
## 7.4.0

Add custom tracks in Chrome DevTools performance profiler. Read [our blogpost on custom tracks in Chrome DevTools performance profiler](/blog/2025/10/20/debugging-your-datagrid-performance-with-custom-tracks-in-chrome-devtools-performance-profiler)

## 7.3.6

Add `InfiniteTable.Body.rowHoverClassName` to allow customizing the CSS `className` applied to cells on hover.

## 7.3.3

Add CSS layer `infinite-table` to all CSS styles we provide in our CSS files.

## 7.3.2

Add support for `className` in `colTypes`.

## 7.3.1

Improve TreeSelectionState standalone usage by adding config for strict mode.

## 7.3.0

Fix DataGrid virtualization issues in React 18 and above, caused by batched updates
Improve tree selection when there is an external filter

Starting with this version, the minimum React version is `18`.

## 7.2.4 

Minor bugfixes

## 7.2.3

Fix listening to logs from the `debug` fn that Infinite exports, so we only listen to own logs. This avoids errors circular stringification errors of log messages.

## 7.2.2

Improve `TreeApi` with `getSelectedLeafNodePaths` method and other related methods.

## 7.2.1

Fix usage of React context, to be backwards compatible to React 18. This prevented the component from rendering in React 18 (affected version was 7.2.0).

## 7.2.0

Release GroupingToolbar - a new way to interact with your grouping.
Fix error that appeared when column pinning was used and no visible columns were available.

## 7.1.0

Support for React 19 - update source-code, fix tests and update typings to work with React 19

## 7.0.1

Bugfix related to devtools Uncaught TypeError: Cannot read properties of undefined (reading 'startsWith')

## 7.0.0

First version that supports Infinite Table devtools.

## 6.2.11

Improve performance on heavy scrolling by avoiding CSS vars for scroll pos.

## 6.2.10

Recompute DataSource repeat wrapped group rows when `wrapRowsHorizontally` changes.

## 6.2.9

Fix edge case where `repeatWrappedGroupRows` didn't work in trees for collapsed non-leaf nodes. When a non-leaf node was collapsed, if it was the first node in a column set, it didn't repeat its parents correctly.
Version `6.2.9` fixes this.

## 6.2.8

Minor bugfix.

## 6.2.6

Consolidate themes

## 6.2.2

Update shadcn theme to work well with the latest tailwind 4 colors.

## 6.2.0

Starting with this release, the CSS for each theme (other than the `"default"`) is not included in the root CSS file (`@infinite-table/infinite-react/index.css`) and has to be imported explicitly:

```ts file="index.snippet.tsx" region="theme-imports"
```

## 6.1.1

Fix performance regressions introduced in 6.1.0.

Add [Keyboard Navigation API](/docs/reference/keyboard-navigation-api)

## 6.1.0

This release includes a refactor of the core virtualization algorithm, which should result some performance improvements in certain scenarios.

@milestone id="142"

## 6.1.0-canary.0

Fix virtualization issues.

## 6.0.20


## 6.0.19

@milestone id="141"

## 6.0.18

@milestone id="140"

## 6.0.16

@milestone id="139"

## 6.0.15

@milestone id="138"

## 6.0.13

@milestone id="136"

## 6.0.12

@milestone id="135"

## 6.0.10

@milestone id="134"

## 6.0.9

@milestone id="133"

## 6.0.8

@milestone id="132"

## 6.0.5

@milestone id="131"

## 6.0.0

@milestone id="130"

## 5.0.5

@milestone id="129"

## 5.0.4

@milestone id="128"

## 5.0.1

@milestone id="127"

## 5.0.0

Add support for horizontal layout.

## 4.4.1

## 4.4.0

@milestone id="125"

## 4.3.7

@milestone id="124"

## 4.3.2

@milestone id="123"

## 4.3.0

Fix major lazy loading bugs and issues.

## 4.2.0

Replace `sortMode` with [shouldReloadData.sortInfo](https://infinite-table.com/docs/reference/datasource-props#shouldReloadData.sortInfo)
Replace `groupMode` with [shouldReloadData.groupBy](https://infinite-table.com/docs/reference/datasource-props#shouldReloadData.groupBy)

@milestone id="122"

## 4.1.0

@milestone id="121"

## 4.0.0

@milestone id="120"

## 3.3.4

@milestone id="119"

## 3.3.3

@milestone id="118"

## 3.3.0

@milestone id="117"

## 3.2.11

@milestone id="116"

## 3.2.6

@milestone id="115"

## 3.2.5

@milestone id="114"

## 3.2.3

@milestone id="112"

## 3.2.0

@milestone id="111"

## 3.1.5

@milestone id="109"

## 3.1.1

@milestone id="107"

## 3.1.0

@milestone id="106"

## 3.0.15

@milestone id="105"

## 3.0.12

@milestone id="104"

## 3.0.10

@milestone id="102"

## 3.0.9

@milestone id="101"

## 3.0.7

@milestone id="100"

## 3.0.4

@milestone id="99"

## 3.0.3

@milestone id="98"

## 3.0.1

@milestone id="97"

## 3.0.0

@milestone id="96"

## 2.0.8

@milestone id="95"

## 2.0.4 🚀

@milestone id="93"

## 2.0.3 🚀

@milestone id="92"

## 2.0.2 🚀

@milestone id="91"

## 2.0.0 🚀

This release, although a major one, does not introduce new major functionality, but rather improves on existing features and more specifically adds support for sorting group columns.

#### Improved group column sorting

Version `2.0.0` allows you to make group columns sortable, even when they are configured with `groupBy` fields that are not actually bound to columns.

```tsx file="index.snippet.tsx" region="improved-group-column-sorting"
```

### Updated column sortable behavior

We've also introduced a few new props and renamed `column.sortable` to <PropLink name="columns.defaultSortable" />.

Also, the behavior for the <PropLink name="sortable" /> prop has changed. The new <PropLink name="columnDefaultSortable" /> is now what <PropLink name="sortable" /> used to be, while the <PropLink name="sortable" /> prop overrides any sorting flags and is the ultimate source of truth for column sorting.

@milestone id="90"

## 1.3.23 🚀

@milestone id="89"

## 1.3.22 🚀

@milestone id="88"

## 1.3.21 🚀

@milestone id="87"

## 1.3.20 🚀

@milestone id="86"

## 1.3.17 🚀

@milestone id="85"

## 1.3.15 🚀

@milestone id="84"

## 1.3.12 🚀

@milestone id="83"

## 1.3.8 🚀

@milestone id="82"

## 1.3.7 🚀

@milestone id="81"

## 1.3.6 🚀

@milestone id="80"

## 1.3.4 🚀

@milestone id="79"

## 1.3.2 🚀

@milestone id="78"

## 1.3.0 🚀

@milestone id="77"

## 1.2.5 🚀

@milestone id="76"

## 1.2.4 🚀

@milestone id="75"

## 1.2.3 🚀

@milestone id="74"

## 1.2.2 🚀

@milestone id="73"

## 1.2.1 🚀

@milestone id="72"

## 1.2.0 🚀

@milestone id="71"

## 1.1.0 🚀

@milestone id="70"

## 1.0.0 🚀

@milestone id="69"

## 0.9.0 🚀

@milestone id="67"

## 0.8.1 🚀

@milestone id="66"

## 0.8.0 🚀

@milestone id="65"

## 0.7.3 🚀

@milestone id="64"

## 0.7.1 🚀

@milestone id="64"

## 0.7.0 🚀

@milestone id="63"

## 0.6.4 🚀

@milestone id="62"

## 0.6.3 🚀

@milestone id="61"

## 0.6.2 🚀

@milestone id="60"

## 0.6.1 🚀

@milestone id="59"

## 0.6.0 🚀

@milestone id="58"

## 0.4.12 🚀

@milestone id="56"

## 0.4.10 🚀

@milestone id="54"

## 0.4.9 🚀

@milestone id="53"

## 0.4.8 🚀

@milestone id="52"

## 0.4.7 🚀

@milestone id="51"

## 0.4.6 🚀

@milestone id="50"

## 0.4.5 🚀

@milestone id="49"

## 0.4.4 🚀

@milestone id="48"

## 0.4.3 🚀

@milestone id="47"

## 0.4.1 🚀

@milestone id="45"

## 0.4.0 🚀

@milestone id="44"

## 0.3.22 🚀

@milestone id="43"

## 0.3.21 🚀

@milestone id="42"

## 0.3.20 🚀

@milestone id="41"

## 0.3.19 🚀

@milestone id="40"

## 0.3.17 🚀

@milestone id="39"

## 0.3.16 🚀

@milestone id="38"

## 0.3.15 🚀

@milestone id="37"

## 0.3.14 🚀

@milestone id="36"

## 0.3.13 🚀

@milestone id="35"

## 0.3.12 🚀

@milestone id="34"

## 0.3.11 🚀

@milestone id="33"

## 0.3.10 🚀

@milestone id="32"

## 0.3.7 🚀

@milestone id="31"

## 0.3.6 🚀

@milestone id="30"

## 0.3.4 🚀

@milestone id="29"

## 0.3.3 🚀

@milestone id="28"

## 0.3.2 🚀

@milestone id="27"

## 0.3.1 🚀

@milestone id="26"

Rename `rowInfo.flatRowInfoArray` to `rowInfo.deepRowInfoArray`

## 0.3.0 🚀

@milestone id="25"

## 0.3.0-canary.0 🚀

New virtualization engine implemented for better performance.

## 0.2.20 🚀

@milestone id="24"

## 0.2.18 🚀

@milestone id="22"

## 0.2.17 🚀

@milestone id="21"

## 0.2.16 🚀

@milestone id="20"

## 0.2.15 🚀

@milestone id="19"

## 0.2.14 🚀

@milestone id="18"

## 0.2.13 🚀

@milestone id="17"

## 0.2.12 🚀

@milestone id="16"

## 0.2.11 🚀

@milestone id="15"

## 0.2.10 🚀

@milestone id="14"

## 0.2.9 🚀

@milestone id="13"

## 0.2.8 🚀

@milestone id="12"

## 0.2.7 🚀

@milestone id="11"

## 0.2.6 🚀

@milestone id="9"

## 0.2.5 🚀

@milestone id="8"

## 0.2.4 🚀

@milestone id="7"

## 0.2.0 🚀

- Implement initial support for [server-side pivoting](/docs/learn/grouping-and-pivoting/pivoting/overview)

## 0.1.0 🚀

This release introduces several breaking changes:

- `DataSource.groupRowsBy` has been renamed to <DataSourcePropLink name="groupBy"/>
- `InfiniteTable.columnAggregations` has been removed and you have to use <DataSourcePropLink name="aggregationReducers" />

@milestone id="5"

## 0.0.10 🚀

@milestone id="4"

## 0.0.9 🚀

@milestone id="3"

## 0.0.7 🚀

@milestone id="2"

## 0.0.5 🚀

@milestone id="1"
