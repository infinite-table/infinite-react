/**
 * A piece of every message that only the development builds may contain (the
 * code behind `__DEV_CHECKS__`, see globals.d.ts).
 *
 * The package checks (build/check-package.mjs, check-angular-package.cjs)
 * look for each of them: it has to be in the development build, so this list
 * can't go stale, and in no production build. When you add a check, add a
 * piece of its message here, without quotes or `${...}` in it.
 *
 * `angular: false`: not in the Angular package.
 */
const STRINGS = [
  // utils/valueFormat.ts (COL010)
  'was refused by Intl',
  // InfiniteTable/utils/columnValueFormat.ts (DEPR001)
  'is deprecated and will be removed in the next major version',
  'is used. Remove ',
  // InfiniteTable/state/computeColumnGroupsDepths.ts (COL011)
  'it is shown at the top level',
  // DataSource/state/getInitialState.ts (DS010)
  'is not called again when sorting or filtering changes',
  // DataSource/state/reducer.ts (DS011, DS012)
  'a filter function replaces the built-in column filtering',
  'changed the children of a node instead of returning a new node',
  // DataSource/privateHooks/loadDataShared.ts (DS013)
  'failed: it threw, or the promise it returned was rejected',
  // utils/multisort/index.ts (SORT001)
  'the values are sorted as text',
  // InfiniteTable/utils/getEditingCellContext.ts (EDIT001)
  'is no longer in the data, so the edit can',
  // InfiniteTable/api (API001 - API004)
  'so it returned null',
  'was called for a lazy-loaded DataSource',
  'the grid has no row detail state',
  'a method of the keyboard navigation api for rows was called',
  // devChecks/insertChecks.ts (API006)
  'but no row has that primary key, so ',
  'but there is no node at that path, so ',
  // devChecks/gridLayoutChecks.ts (CSS001, LAYOUT001)
  'the CSS file of the grid isn',
  'the grid has no height: it is only ',
  // devChecks/duplicateKeys.ts (DS002)
  'two rows have the same primary key',
  'two nodes of the tree have the same path',
  // devChecks/dataChecks.ts (DS001)
  ', and each one is ',
  // devChecks/columnChecks.ts (COL001, COL002, COL003)
  ' rows has, so its cells are empty',
  { text: 'the grid computes its columns again every time', angular: false },
  'has nothing to show: no ',
  // devChecks/controlledProps.ts (PROP002, PROP003)
  'so it shows that value, and nothing listens to the change',
  'to keep the value yourself (',
  // devChecks/misplacedProps.ts (PROP001)
  { text: ', which ignores ', angular: false },
  // devChecks/removedProps.ts (PROP004)
  'was removed in version 10, so ',
  'sorts in the browser by default (on the server with ',
  // devChecks/lazyLoadChecks.ts (DS003)
  'the number of rows in it, as the number of all the rows',
  // devChecks/filterChecks.ts (FILTER001)
  'so the filter is ignored',
  // devChecks/lazyLoadChecks.ts (API005)
  'the DataSource api does not add, insert or remove rows',
  'leave the nodes of a tree as they are',
];

/** @param {{ angular: boolean }} options */
module.exports = ({ angular }) =>
  STRINGS.filter(
    (entry) => typeof entry === 'string' || !angular || entry.angular !== false,
  ).map((entry) => (typeof entry === 'string' ? entry : entry.text));
