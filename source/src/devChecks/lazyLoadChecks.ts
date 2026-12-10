import { devWarning } from './devWarning';

/**
 * DS003: with `lazyLoad` and a `batchSize`, a response of the `data` function
 * without a `totalCount`. The DataSource then takes the number of rows in the
 * response as the number of all the rows (loadDataShared.ts), so the grid
 * shows only them and doesn't ask for more.
 *
 * Not reported:
 * - without `lazyLoad`, where `totalCount` isn't read;
 * - with `lazyLoad` and no `batchSize`, where each response has all the rows
 *   of its level, so their number is right;
 * - for `data` that isn't a function (an array: all the rows are there);
 * - for a first batch that has fewer rows than a batch: those are all the
 *   rows there are;
 * - for a response with more rows than a batch: the function doesn't load
 *   batches, which is another mistake (an array with all the rows works).
 */
export function checkLazyLoadTotalCount(params: {
  /** stands for the DataSource: the same object for as long as it lives */
  dataSource: object;
  /** the response is an array, not `{ data, totalCount }` */
  isArray: boolean;
  rowCount: number;
  start: number;
  batchSize: number;
  groupKeys: unknown[] | undefined;
  debugId: string | undefined;
}) {
  const { isArray, rowCount, start, batchSize, groupKeys } = params;
  if (rowCount > batchSize || (start === 0 && rowCount < batchSize)) {
    return;
  }
  const group = groupKeys?.length
    ? ` of the group ${JSON.stringify(groupKeys)}`
    : '';

  devWarning({
    code: 'DS003',
    message: `with "lazyLoad" and a "batchSize", the "data" function has to return { data, totalCount }: the rows of the batch, and the number of all the rows. The response for the rows ${start} to ${
      start + batchSize - 1
    }${group} ${
      isArray ? 'is an array' : 'has no "totalCount"'
    }, so the grid takes ${rowCount}, the number of rows in it, as the number of all the rows${
      start === 0
        ? `, and doesn't ask for the rows after them`
        : `, and shows only ${rowCount} rows`
    }.
Return the number of all the rows too, for example:

  return { data: rows, totalCount: 1000 };`,
    about: params.dataSource,
    debugId: params.debugId,
  });
}

/**
 * API005: a method of the DataSource api that changes the data (updateData,
 * addData, insertData, removeData, replaceAllData and the others) was called
 * for a lazy-loaded DataSource. Its changes are not applied: the reducer
 * applies them only without `lazyLoad`, and clears them either way
 * (state/reducer.ts). So no row changes. Some of the methods can also fail
 * before that, reading a row that isn't loaded: each method calls this check
 * first.
 *
 * The built-in cell editing saves an edit with updateData, unless the grid
 * has a `persistEdit`: the message says what to do for that too.
 */
export function checkDataChangeWithLazyLoad(
  /** the DataSource api: the same object for as long as the DataSource lives */
  dataSource: object,
  state: { lazyLoad?: unknown; data?: unknown; debugId?: string },
  /** the method that was called */
  method: string,
) {
  if (!state.lazyLoad) {
    return;
  }
  const dataIsFunction = typeof state.data === 'function';
  devWarning({
    code: 'API005',
    message: `"${method}" was called for a lazy-loaded DataSource, so no row changed: with "lazyLoad", the changes made with the DataSource api are not applied. updateData, addData, insertData, removeData, replaceAllData and the other methods that change the data leave the rows as they are.
${
  dataIsFunction
    ? `Make the change where the data comes from, then give "refetchKey" a new value: the DataSource loads the rows again. Cell edits are saved with updateData: give the grid a "persistEdit" that saves them where the data comes from, then change "refetchKey".`
    : `Pass a new array as "data" instead. Cell edits are saved with updateData: give the grid a "persistEdit" that passes a new array, with the edit, as "data".`
}`,
    about: dataSource,
    debugId: state.debugId,
  });
}
