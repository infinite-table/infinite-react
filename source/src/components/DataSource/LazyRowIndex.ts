import { LAZY_ROOT_KEY_FOR_GROUPS } from '../../utils/groupAndPivot';
import type { DataSourceCache, DataSourceMutation } from './DataSourceCache';
import type { DataSourceState, LazyRowInfoGroup } from './types';

type LazyRowLocation = {
  /**
   * The keys of the group the row is in, in `originalLazyGroupData`:
   * `[LAZY_ROOT_KEY_FOR_GROUPS, ...groupKeys]`. `null` for a row of
   * `originalDataArray`, when the `data` function returned an array.
   */
  keys: any[] | null;
  /** in the children of the group (in all of them, not in its batch) */
  index: number;
};

type LazyRowIndexState<T> = Pick<
  DataSourceState<T>,
  'originalLazyGroupData' | 'originalDataArray' | 'toPrimaryKey'
>;

/**
 * With `lazyLoad`: where each loaded row is, by its primary key, so the
 * DataSource api can find a loaded row (`getDataByPrimaryKey`), and
 * `updateData` can change it in its batch (applyUpdatesToLazyRows).
 *
 * The reducer doesn't index lazily loaded rows (the `Indexer` holds only the
 * leaf rows of a lazy grouping, and only until the next change): this index is
 * filled as the batches arrive (loadDataShared.ts), one entry for each row,
 * and cleared when the DataSource drops its lazy data (a sort, filter or
 * `refetchKey` change).
 *
 * An entry can be out of date - the batch was loaded again with other rows,
 * the group was collapsed and dropped - so `find` checks that the row is
 * still where the entry says.
 */
export class LazyRowIndex<T> {
  private locations = new Map<any, LazyRowLocation>();

  set = (primaryKey: any, keys: any[] | null, index: number) => {
    this.locations.set(primaryKey, { keys, index });
  };

  clear = () => {
    this.locations.clear();
  };

  find = (
    primaryKey: any,
    state: LazyRowIndexState<T>,
  ): {
    data: T;
    index: number;
    /** the group the row is in; undefined for a row of `originalDataArray` */
    group: LazyRowInfoGroup<T> | undefined;
  } | null => {
    const location = this.locations.get(primaryKey);
    if (!location) {
      return null;
    }
    const group = location.keys
      ? state.originalLazyGroupData.get(location.keys)
      : undefined;
    const rows = location.keys
      ? (group?.children as T[] | undefined)
      : state.originalDataArray;
    const data = rows?.[location.index];

    if (data == null || state.toPrimaryKey(data) !== primaryKey) {
      this.locations.delete(primaryKey);
      return null;
    }
    return { data, index: location.index, group };
  };
}

/**
 * With `lazyLoad`: changes the rows that are loaded, in their batch, as
 * `updateData` asked - the same merge as without `lazyLoad` (Indexer.ts). A
 * row that isn't loaded is left out. Adding, inserting and removing rows are
 * not applied with `lazyLoad` (see API005).
 *
 * A batch that the server sends again replaces the rows, local changes
 * included.
 *
 * Returns the updates that were applied, for `onDataMutations`.
 */
export function applyUpdatesToLazyRows<T>(
  state: LazyRowIndexState<T> & Pick<DataSourceState<T>, 'lazyRowIndex'>,
  cache: DataSourceCache<T, any>,
) {
  const applied = new Map<any, DataSourceMutation<T>[]>();
  const root = state.originalLazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS]);

  // each array with a changed row is copied, once: it can be the array that
  // the `data` function returned
  const copiedGroups = new Set<LazyRowInfoGroup<T>>();
  let dataArrayCopied = false;

  cache.getMutations().forEach((mutations, primaryKey) => {
    mutations.forEach((mutation) => {
      if (mutation.type !== 'update') {
        return;
      }
      const found = state.lazyRowIndex.find(primaryKey, state);
      if (!found) {
        return;
      }
      const { group, index } = found;
      const data = { ...found.data, ...mutation.data } as T;

      if (group) {
        if (!copiedGroups.has(group)) {
          copiedGroups.add(group);
          group.children = group.children.slice();
        }
        group.children[index] = data as any;
      } else {
        if (!dataArrayCopied) {
          dataArrayCopied = true;
          state.originalDataArray = state.originalDataArray.slice();
        }
        state.originalDataArray[index] = data;
      }

      const forKey = applied.get(primaryKey) || [];
      forKey.push(mutation);
      applied.set(primaryKey, forKey);
    });
  });

  if (root && copiedGroups.has(root)) {
    // without grouping, the rows are a copy of the children of the root, made
    // when a batch arrives (loadDataShared.ts)
    state.originalDataArray = [...root.children] as T[];
  }

  return applied;
}
