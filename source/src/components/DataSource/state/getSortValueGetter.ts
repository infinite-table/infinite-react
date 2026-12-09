type ValueGetter<T> = (param: { data: T; field?: any }) => any;

const cache = new WeakMap<Function, Map<any, (item: any) => any>>();

/**
 * Sort infos take a value getter that is called with the data item, while
 * columns and groupBy items have one that is called with `{ data, field }`.
 * This gives the function to put in the sort info.
 *
 * The same value getter and field always give the same function. A sort is
 * recognised as the last sort with other directions by comparing functions
 * (see the `lastSort` option of multisort), so a new function for every click
 * on a column header would have the rows sorted again every time.
 */
export function getSortValueGetter<T>(
  valueGetter: ValueGetter<T>,
  field?: any,
): (item: T) => any {
  let byField = cache.get(valueGetter);
  if (!byField) {
    byField = new Map();
    cache.set(valueGetter, byField);
  }

  let sortValueGetter = byField.get(field);
  if (!sortValueGetter) {
    sortValueGetter = (item: T) => valueGetter({ data: item, field });
    byField.set(field, sortValueGetter);
  }

  return sortValueGetter;
}
