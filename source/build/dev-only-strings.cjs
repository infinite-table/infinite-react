/**
 * A piece of every message that only the development builds may contain (the
 * code behind `__DEV_CHECKS__`, see globals.d.ts).
 *
 * The package checks (build/check-package.mjs, check-angular-package.cjs)
 * look for each of them: it has to be in the development build, so this list
 * can't go stale, and in no production build. When you add a check, add a
 * piece of its message here, without quotes or `${...}` in it.
 */
module.exports = [
  // utils/valueFormat.ts
  'was refused by Intl',
  // InfiniteTable/utils/columnValueFormat.ts
  'is deprecated and will be removed in the next major version',
  'is used. Remove ',
  // InfiniteTable/state/computeColumnGroupsDepths.ts
  'Cannot find column group ',
  // DataSource/state/getInitialState.ts
  'function is not called again when sorting or filtering changes',
  // DataSource/state/reducer.ts
  'a filter function replaces the built-in column filtering',
];
