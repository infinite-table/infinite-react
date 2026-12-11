import type {
  DataSourceMasterDetailContextValue,
  LazyGroupDataItem,
  LazyRowInfoGroup,
} from '..';
import { LAZY_ROOT_KEY_FOR_GROUPS } from '../../../utils/groupAndPivot';
import { ComponentStateGeneratedActions } from '../../hooks/useComponentState/types';
import { assignExcept } from '../../InfiniteTable/utils/assignFiltered';
import { cleanupEmptyFilterValues } from '../defaultFilterFunction';
import { enrichSortInfoFromGroupBy } from '../state/enrichSortInfoFromGroupBy';
import {
  DataSourceDataParams,
  DataSourceData,
  DataSourceFilterValueItem,
  DataSourceState,
  DataSourceRemoteData,
  DataSourceDataParamsChanges,
} from '../types';

import { getChangeDetect } from './getChangeDetect';
import { DeepMap } from '../../../utils/DeepMap';
import { raf } from '../../../utils/raf';
import { devWarning } from '../../../devChecks/devWarning';
import { checkLazyLoadTotalCount } from '../../../devChecks/lazyLoadChecks';
import { checkFilterValue } from '../../../devChecks/filterChecks';

/**
 * Framework-neutral data-loading logic, extracted from useLoadData.ts (which
 * keeps the React hooks and re-exports these). Used directly by the Vue
 * DataSource sibling.
 */

const CACHE_DEFAULT = true;

const SKIP_DATA_CHANGES_KEYS = {
  originalDataArray: true,
  changes: true,
};

const DATA_CHANGES_COMPARE_FUNCTIONS: Record<
  string,
  (a: any, b: any) => boolean
> = {
  filterValue: (a: any, b: any) => {
    return JSON.stringify(a) === JSON.stringify(b);
  },
  groupRowsState: (a: any, b: any) => {
    return JSON.stringify(a) === JSON.stringify(b);
  },
};

type DataSourceStateForDataParams<T> = Pick<
  DataSourceState<T>,
  | 'multiSort'
  | 'sortInfo'
  | 'originalDataArray'
  | 'refetchKey'
  | 'groupBy'
  | 'pivotBy'
  | 'filterValue'
  | 'aggregationReducers'
  | 'livePagination'
  | 'livePaginationCursor'
  | 'cursorId'
  | 'lazyLoad'
  | 'lazyLoadBatchSize'
  | 'groupRowsState'
  | 'dataParams'
  | 'filterMode'
  | 'filterTypes'
  | 'multiRowSelectionTarget'
  | 'selectionMode'
>;

export function buildDataSourceDataParams<T>(
  componentState: DataSourceStateForDataParams<T>,
  overrides?: Partial<DataSourceDataParams<T>>,
  masterContext?: {
    masterRowInfo: DataSourceMasterDetailContextValue<any>['masterRowInfo'];
  },
): DataSourceDataParams<T> {
  const resolvedSortInfo = enrichSortInfoFromGroupBy(
    componentState.sortInfo,
    componentState.groupBy,
  );
  const sortInfo = componentState.multiSort
    ? resolvedSortInfo
    : resolvedSortInfo?.[0] ?? null;

  const dataSourceParams: DataSourceDataParams<T> = {
    append: false,
    originalDataArray: componentState.originalDataArray,
    sortInfo,
    refetchKey: componentState.refetchKey,
    groupBy: componentState.groupBy,
    pivotBy: componentState.pivotBy,
    filterValue: componentState.filterValue,
    aggregationReducers: componentState.aggregationReducers,
  };

  if (masterContext) {
    dataSourceParams.masterRowInfo = masterContext.masterRowInfo;
  }

  if (dataSourceParams.groupBy) {
    dataSourceParams.groupRowsState = componentState.groupRowsState.getState();
  }

  if (componentState.livePagination !== undefined) {
    dataSourceParams.livePaginationCursor = componentState.livePaginationCursor;
    dataSourceParams.__cursorId = componentState.cursorId;
  }

  if (componentState.lazyLoad) {
    if (
      componentState.lazyLoadBatchSize != null &&
      componentState.lazyLoadBatchSize > 0
    ) {
      dataSourceParams.lazyLoadBatchSize = componentState.lazyLoadBatchSize;
      dataSourceParams.lazyLoadStartIndex = 0;
    }
    dataSourceParams.groupKeys = [];
    if (componentState.selectionMode === 'multi-row') {
      dataSourceParams.multiRowSelectionTarget =
        componentState.multiRowSelectionTarget;
    }
  }

  if (overrides) {
    Object.assign(dataSourceParams, overrides);
  }

  if (dataSourceParams.filterValue && dataSourceParams.filterValue.length) {
    const newFilterValue = computeFilterValueForRemote(
      dataSourceParams.filterValue,
      {
        filterMode: componentState.filterMode,
        filterTypes: componentState.filterTypes,
      },
    );
    if (newFilterValue && newFilterValue.length) {
      if (__DEV_CHECKS__ && componentState.filterMode !== 'local') {
        // FILTER001: the items with an unknown type were left out. When none
        // is left, the `data` function gets the filterValue as it is
        checkFilterValue(
          dataSourceParams.filterValue,
          componentState.filterTypes,
          'server',
        );
      }
      dataSourceParams.filterValue = newFilterValue;
    }
  }

  const changes: DataSourceDataParamsChanges<T> = {};

  const oldDataSourceParams: Partial<DataSourceDataParams<T>> =
    componentState.dataParams || {};

  for (const k in dataSourceParams) {
    //@ts-ignore
    if (dataSourceParams.hasOwnProperty(k) && !SKIP_DATA_CHANGES_KEYS[k]) {
      const key = k as keyof DataSourceDataParams<T>;
      const compareFn = DATA_CHANGES_COMPARE_FUNCTIONS[key];

      const a = dataSourceParams[key];
      const b = oldDataSourceParams[key];
      const equals = compareFn ? compareFn(a, b) : a === b;

      if (!equals) {
        //@ts-ignore
        changes[key] = true;
      }
    }
  }

  dataSourceParams.changes = changes;

  return dataSourceParams;
}

/**
 * Starts a new generation of lazily loaded data: the batches and group
 * levels loaded so far are forgotten, and the answers still on their way are
 * dropped when they arrive. Called when the sort, filter, group or pivot
 * change.
 */
export function resetLazyData<T>(componentState: DataSourceState<T>) {
  // clear the cache of loaded batches, as the changes in
  // sorting/filtering/grouping/pivoting need to reload new data,
  // but they won't if we don't clear the cache
  componentState.lazyLoadCacheOfLoadedBatches.clear();

  // it's crucial to also clear the originalLazyGroupData
  // as otherwise, previously loaded data will be kept in memory
  // eg - from another sort/group configuration
  // see #make-sure-old-lazy-data-is-cleared
  componentState.originalLazyGroupData.clear();

  // the rows that updateData finds go with them (LazyRowIndex.ts). An answer
  // dropped from now on fills nothing: it is dropped before its rows are read
  componentState.lazyRowIndex.clear();

  const requests = componentState.dataLoadRequests;
  requests.generation++;
  requests.lazy.clear();
}

/**
 * Drops the children of a lazily loaded group that is collapsed and not
 * cached: its rows, their entries in the index of the loaded rows
 * (LazyRowIndex.ts), and the requests for its batches, so an answer still on
 * its way is dropped when it arrives (see #stale-answers) - the group it was
 * for is gone. The groups inside it are kept, as `DeepMap.delete` keeps them.
 */
export function dropLazyGroup<T>(
  componentState: DataSourceState<T>,
  groupKeys: any[],
) {
  const dataKeys = [LAZY_ROOT_KEY_FOR_GROUPS, ...groupKeys];
  componentState.originalLazyGroupData.delete(dataKeys);
  componentState.lazyRowIndex.deleteGroup(dataKeys);

  // the batches of the group are [...groupKeys, lazyLoadStartIndex]
  const lazyRequests = componentState.dataLoadRequests.lazy;
  lazyRequests.getKeysStartingWith(groupKeys).forEach((keys) => {
    if (keys.length === groupKeys.length + 1) {
      lazyRequests.delete(keys);
    }
  });
}

type DataLoadRequests = DataSourceState<any>['dataLoadRequests'];
type DataLoadRequest = NonNullable<DataLoadRequests['loading']>;
type DataLoadSlotParams = DataLoadRequest['slot']['params'];

/**
 * Whether the params of the request are still the latest for its rows (the
 * request may still be older than an answer used since - see loadData)
 */
function isSlotCurrent(requests: DataLoadRequests, request: DataLoadRequest) {
  return (
    request.generation === requests.generation &&
    (request.key
      ? requests.lazy.get(request.key) === request.slot
      : requests.top === request.slot)
  );
}

/**
 * The params of `data` calls that don't change the answer, or are compared
 * on their own
 */
const SAME_PARAMS_SKIP_KEYS: Record<string, true> = {
  originalDataArray: true,
  changes: true,
  append: true,
  masterRowInfo: true,
};

const MAX_SAME_VALUE_DEPTH = 8;

/**
 * Compares the values of two params structurally: arrays, plain objects and
 * dates by their contents. Functions (eg the `valueGetter` of a `groupBy`
 * item, or an aggregation reducer) are not compared - an inline one is new
 * on every render, while it gives the same answer.
 */
function sameParamValue(a: unknown, b: unknown, depth: number): boolean {
  if (a === b || (a !== a && b !== b)) {
    return true;
  }
  if (typeof a === 'function' && typeof b === 'function') {
    return true;
  }
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    depth > MAX_SAME_VALUE_DEPTH
  ) {
    return false;
  }
  if (a instanceof Date || b instanceof Date) {
    return (
      a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
    );
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!sameParamValue(a[i], b[i], depth + 1)) {
        return false;
      }
    }
    return true;
  }
  const proto = Object.getPrototypeOf(a);
  if (
    proto !== Object.getPrototypeOf(b) ||
    (proto !== Object.prototype && proto !== null)
  ) {
    // not a plain object: only the same one is equal
    return false;
  }
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) {
    return false;
  }
  for (const k of keysA) {
    if (
      !Object.prototype.hasOwnProperty.call(b, k) ||
      !sameParamValue((a as any)[k], (b as any)[k], depth + 1)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Whether two calls of the `data` function ask for the same data: the same
 * sort, filter, group, pivot, refetch key, cursor, batch... - see
 * sameParamValue. The `data` function itself is not compared.
 *
 * Without lazyLoad, the rows are grouped in the browser, so `groupRowsState`
 * doesn't change the answer (and it changes with the `data` function - see
 * collapseGroupRowsOnDataFunctionChange).
 */
function sameDataParams<T>(
  a: Partial<DataSourceDataParams<T>>,
  b: Partial<DataSourceDataParams<T>>,
  options: { lazyLoad: boolean },
): boolean {
  if (a.masterRowInfo?.id !== b.masterRowInfo?.id) {
    return false;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (
      SAME_PARAMS_SKIP_KEYS[k] ||
      (k === 'groupRowsState' && !options.lazyLoad)
    ) {
      continue;
    }
    const key = k as keyof DataSourceDataParams<T>;
    if (!sameParamValue(a[key], b[key], 0)) {
      return false;
    }
  }
  return true;
}

export function loadData<T>(
  data: DataSourceData<T>,
  componentState: DataSourceState<T>,
  actions: ComponentStateGeneratedActions<DataSourceState<T>>,
  overrides?: Partial<DataSourceDataParams<T>>,
  masterContext?: DataSourceMasterDetailContextValue<any> | undefined,
  options?: {
    /**
     * The generation of the data the call was planned for (lazyLoadRange
     * waits a frame before each batch): when the data was reset since, the
     * call is not made.
     */
    generation?: number;
  },
) {
  const requests = componentState.dataLoadRequests;

  if (
    options?.generation !== undefined &&
    options.generation !== requests.generation
  ) {
    return Promise.resolve<any>(true);
  }

  const dataParams = buildDataSourceDataParams(
    componentState,
    overrides,
    masterContext,
  );
  const append = dataParams.append;

  if (componentState.lazyLoad) {
    const lazyGroupData = componentState.originalLazyGroupData;
    const key = [LAZY_ROOT_KEY_FOR_GROUPS, ...(dataParams.groupKeys || [])];
    const existingGroupRowInfo = lazyGroupData.get(key);

    if (!existingGroupRowInfo) {
      // same key as lazyLoadRange uses, which requests unbatched levels as batch 0
      const groupCacheKeys = [
        ...(dataParams.groupKeys || []),
        dataParams.lazyLoadStartIndex ?? 0,
      ];
      componentState.lazyLoadCacheOfLoadedBatches.set(groupCacheKeys, true);
    }

    if (existingGroupRowInfo && existingGroupRowInfo.cache && key.length > 1) {
      const items = existingGroupRowInfo.children;
      const len = items.length;
      let allLoaded = true;
      for (let i = 0; i < len; i++) {
        if (items[i] == null) {
          allLoaded = false;
          break;
        }
      }
      if (allLoaded) {
        return Promise.resolve<any>(true);
      }
    }

    if (existingGroupRowInfo) {
      // if there's a group row already, make sure it's marked as loading its children
      if (!existingGroupRowInfo.childrenLoading) {
        existingGroupRowInfo.childrenLoading = true;
      }
    } else {
      // there's no info for this group yet, so create it
      // #creategroupdatabeforeload
      lazyGroupData.set(key, {
        error: undefined,
        children: [],
        childrenLoading: true,
        childrenAvailable: false,
        cache: CACHE_DEFAULT,
        totalCount: 0,
      });
    }
    actions.originalLazyGroupDataChangeDetect = getChangeDetect();
  }

  // #stale-answers: an answer is only used while its params are the latest.
  // The requests with the same params share a slot: without lazyLoad, one
  // for the loads that replace the rows (an append, for livePagination, adds
  // to the rows of the current slot); with lazyLoad, one for each batch and
  // group level. A request with other params starts a new slot, and the
  // answers of the older one are dropped. In a slot, an answer is used
  // unless a newer one was used already - so a new `data` function with the
  // same params (eg an inline one) still shows the answers as they arrive.
  // With lazyLoad, all slots are dropped when the lazy data is reset (see
  // resetLazyData).
  const requestId = ++requests.lastId;
  const generation = requests.generation;
  const key = componentState.lazyLoad
    ? [...(dataParams.groupKeys || []), dataParams.lazyLoadStartIndex ?? 0]
    : null;
  // the request replaces the rows of its batch or level (not an append)
  const replaces = !!key || !append;

  let slot = key ? requests.lazy.get(key) : requests.top;
  if (
    !slot ||
    (replaces && !sameDataParams(slot.params, dataParams, { lazyLoad: !!key }))
  ) {
    // without the rows, which the slot would keep in memory
    const params = { ...dataParams } as DataLoadSlotParams;
    delete params.originalDataArray;
    delete params.changes;
    slot = { params, usedId: 0 };
    if (key) {
      requests.lazy.set(key, slot);
    } else {
      requests.top = slot;
    }
  }
  const request: DataLoadRequest = { id: requestId, generation, key, slot };

  const isCurrentRequest = () =>
    isSlotCurrent(requests, request) &&
    (!replaces || requestId > request.slot.usedId);

  if (typeof data === 'function') {
    try {
      data = data(dataParams);
    } catch (error) {
      data = Promise.reject(error);
    }
  }

  const dataIsPromise =
    //@ts-ignore
    typeof data === 'object' && typeof data.then === 'function';

  // with lazy loading, only a fresh load of the top level masks the grid: a batch
  // appends to rows already shown, and a group's children load while the group
  // row shows its own loading icon (childrenLoading)
  const togglesLoading =
    dataIsPromise &&
    (!componentState.lazyLoad || (!append && !dataParams.groupKeys?.length));

  if (togglesLoading) {
    requests.loading = request;
    actions.loading = true;
  }

  // the latest request that turned loading on turns it off, whether its
  // answer is used or dropped. An answer that is used also ends the loading
  // of a request with the same params (same slot), as the rows for them are
  // shown, or of one whose params are no longer the latest (its answer will
  // be dropped)
  const endLoading = (answerUsed: boolean) => {
    const loadingRequest = requests.loading;
    if (
      loadingRequest &&
      (loadingRequest.id === requestId ||
        (answerUsed &&
          ((replaces && loadingRequest.slot === request.slot) ||
            !isSlotCurrent(requests, loadingRequest))))
    ) {
      requests.loading = null;
      // if on the same raf as the actions.loading = true above
      // this could fail if #samevaluecheckfailswhennotflushed is present
      actions.loading = false;
    }
  };

  const onError = (error: unknown) => {
    if (!isCurrentRequest()) {
      // nobody waits for this answer anymore
      endLoading(false);
      return;
    }
    // the previous rows are kept; a failed batch or group level is requested
    // again the next time it is needed
    if (__DEV_CHECKS__) {
      devWarning({
        code: 'DS013',
        message: `the "data" function of the DataSource failed: it threw, or the promise it returned was rejected. The grid keeps the rows it had${
          componentState.lazyLoad
            ? ', and asks for the missing ones again when they are needed'
            : ''
        }. The error is below.`,
        details: [error],
        about: 'data',
        level: 'error',
        repeat: true,
        debugId: componentState.debugId,
      });
    } else {
      console.error('The DataSource "data" function failed:', error);
    }

    if (componentState.lazyLoad) {
      const groupKeys = dataParams.groupKeys || [];
      const groupInfo = componentState.originalLazyGroupData.get([
        LAZY_ROOT_KEY_FOR_GROUPS,
        ...groupKeys,
      ]);
      const message = error instanceof Error ? error.message : String(error);

      if (groupKeys.length && groupInfo && !groupInfo.childrenAvailable) {
        // a group expansion: the request stays marked as done, otherwise the
        // next render would request it again, in a loop. Without the cache,
        // collapsing and expanding the group requests the children again.
        groupInfo.childrenLoading = false;
        groupInfo.cache = false;
        groupInfo.error = message;
        actions.originalLazyGroupDataChangeDetect = getChangeDetect();
      } else {
        // a batch: it is requested again when its rows are rendered again.
        // Until then it stays in the cache - the load changed the data, and
        // a reload of the range on that change would request it again, in a loop
        const cache = componentState.lazyLoadCacheOfLoadedBatches;
        const cacheKey = [...groupKeys, dataParams.lazyLoadStartIndex ?? 0];
        if (cache.has(cacheKey)) {
          cache.set(cacheKey, 'failed');
        }
        if (groupInfo) {
          groupInfo.childrenLoading = false;
          groupInfo.error = message;
        }
      }
    }

    endLoading(false);
  };

  return Promise.resolve(data)
    .then((dataParam) => {
      if (!isCurrentRequest()) {
        // the params changed since the request: a newer one gives the rows
        endLoading(false);
        return;
      }
      // dataParam can either be an array or an object with a `data` array property
      let dataArray: T[] | LazyGroupDataItem<T>[] = [] as T[];
      let skipAssign = false;

      if (Array.isArray((dataParam as DataSourceRemoteData<T>).data)) {
        const remoteData = dataParam as DataSourceRemoteData<T>;
        dataArray = remoteData.data;

        if (remoteData.livePaginationCursor !== undefined) {
          actions.livePaginationCursor = remoteData.livePaginationCursor;
        }
        if (remoteData.mappings) {
          actions.pivotMappings = remoteData.mappings;
        }
        if (!componentState.lazyLoad) {
          actions.unfilteredCount =
            remoteData.totalCountUnfiltered ?? dataArray.length;
        }

        if (componentState.lazyLoad) {
          // #staleLazyGroupData
          // because cloning would make a copy of it and
          // multiple promised calls can be concurrent
          // they would act on clones of the data
          // and the last one will win and override
          // previous ones (in the same concurrency window)
          // therefore we use originalLazyGroupDataChangeDetect
          // to trigger re-renders and in hooks (useEffect, etc)
          // whenever we want to check if originalLazyGroupData has changed

          // const lazyGroupData = DeepMap.clone(
          //   componentState.originalLazyGroupData,
          // );

          const lazyGroupData = componentState.originalLazyGroupData;

          // the level with the data rows: the top level without grouping,
          // the last level of the groups with it. A pivot without groups has
          // only group rows. A lazy tree has none indexed: updates don't
          // change its nodes (API005)
          const { lazyRowIndex, toPrimaryKey, groupBy, pivotBy, isTree } =
            componentState;
          const rowsLevel =
            isTree || (pivotBy && !groupBy.length) ? -1 : groupBy.length;

          function resolveRemoteData(
            keys: any[],
            remoteData: DataSourceRemoteData<T>,
            parentKeys?: any[],
          ) {
            const theKey = [LAZY_ROOT_KEY_FOR_GROUPS, ...keys];
            const dataArray = remoteData.data as LazyGroupDataItem<T>[];
            const newGroupRowInfo: LazyRowInfoGroup<T> = {
              cache: remoteData.cache ?? CACHE_DEFAULT,
              childrenLoading: false,
              childrenAvailable: true,
              totalCount: remoteData.totalCount ?? dataArray.length,
              // set even when missing, so a previous response's values are not kept
              totalCountUnfiltered: remoteData.totalCountUnfiltered,
              totalChildrenCount: remoteData.totalChildrenCount,
              totalChildrenCountUnfiltered:
                remoteData.totalChildrenCountUnfiltered,
              children: dataArray,
              error: remoteData.error,
            };

            const childDatasets: {
              keys: KeyType[];
              dataset: DataSourceRemoteData<T>;
            }[] = [];

            // so updateData finds the loaded rows (LazyRowIndex.ts)
            const rowsOfLevel = keys.length === rowsLevel;

            if (dataParams.lazyLoadBatchSize && !parentKeys) {
              const existingGroupRowInfo = lazyGroupData.get(theKey);
              const isGroupNew = !existingGroupRowInfo;

              // make sure we update the existing info with what we received from the server
              // because the existing one was probably created artificially
              // even before the initial response is received - see #creategroupdatabeforeload
              // so the totalCount was not set correctly
              const currentGroupRowInfo = assignExcept(
                {
                  children: true,
                },
                existingGroupRowInfo || {},
                newGroupRowInfo,
              );

              if (isGroupNew) {
                currentGroupRowInfo.chidren = [];
              }

              currentGroupRowInfo.children.length =
                currentGroupRowInfo.totalCount;

              const start = dataParams.lazyLoadStartIndex ?? 0;
              const end = Math.min(
                remoteData.totalCount ?? dataArray.length,
                start + dataParams.lazyLoadBatchSize,
              );

              for (let i = start; i < end; i++) {
                const it = newGroupRowInfo.children[i - start];
                if (!it) {
                  throw `lazily loaded item not found at index ${i - start}`;
                }
                currentGroupRowInfo.children[i] = it;

                if (rowsOfLevel) {
                  lazyRowIndex.set(toPrimaryKey(it as any as T), theKey, i);
                }

                if (it.dataset) {
                  childDatasets.push({
                    keys: it.keys,
                    dataset: it.dataset,
                  });
                }
              }
              if (isGroupNew) {
                lazyGroupData.set(theKey, currentGroupRowInfo);
              }
            } else {
              // if (parentKeys) {
              newGroupRowInfo.children.forEach((child) => {
                if (child && child.dataset) {
                  childDatasets.push({
                    keys: child.keys,
                    dataset: child.dataset,
                  });
                }
              });

              // we need this assignment, in order to make the group
              // accomodate all children that will potentially be lazily loaded
              newGroupRowInfo.children.length = newGroupRowInfo.totalCount;
              // }

              lazyGroupData.set(theKey, newGroupRowInfo);

              if (rowsOfLevel) {
                const rows = newGroupRowInfo.children;
                for (let i = 0, len = rows.length; i < len; i++) {
                  if (rows[i] != null) {
                    lazyRowIndex.set(
                      toPrimaryKey(rows[i] as any as T),
                      theKey,
                      i,
                    );
                  }
                }
              }
            }

            let skipTriggerChangeAsAlreadyOriginalArrayWasUpdated = false;

            if (!keys || !keys.length) {
              const topLevelLazyGroupData = lazyGroupData.get([
                LAZY_ROOT_KEY_FOR_GROUPS,
              ]);

              //@ts-ignore
              actions.originalDataArray = [...topLevelLazyGroupData.children];
              skipTriggerChangeAsAlreadyOriginalArrayWasUpdated = true;
            }
            // actions.originalLazyGroupData = lazyGroupData;
            // see above #staleLazyGroupData
            if (!skipTriggerChangeAsAlreadyOriginalArrayWasUpdated) {
              actions.originalLazyGroupDataChangeDetect = getChangeDetect();
            }

            if (childDatasets.length) {
              const parentKeys = keys;
              childDatasets.forEach(({ keys, dataset }) => {
                resolveRemoteData(keys, dataset, parentKeys);
              });
            }
          }

          skipAssign = true;
          if (
            __DEV_CHECKS__ &&
            dataParams.lazyLoadBatchSize &&
            remoteData.totalCount == null &&
            typeof componentState.data === 'function'
          ) {
            checkLazyLoadTotalCount({
              dataSource: componentState.idToIndexMap,
              isArray: false,
              rowCount: dataArray.length,
              start: dataParams.lazyLoadStartIndex ?? 0,
              batchSize: dataParams.lazyLoadBatchSize,
              groupKeys: dataParams.groupKeys,
              debugId: componentState.debugId,
            });
          }
          resolveRemoteData(dataParams.groupKeys || [], remoteData);
        }
      } else {
        dataArray = dataParam as T[];
        if (
          __DEV_CHECKS__ &&
          componentState.lazyLoad &&
          dataParams.lazyLoadBatchSize &&
          typeof componentState.data === 'function' &&
          Array.isArray(dataArray)
        ) {
          checkLazyLoadTotalCount({
            dataSource: componentState.idToIndexMap,
            isArray: true,
            rowCount: dataArray.length,
            start: dataParams.lazyLoadStartIndex ?? 0,
            batchSize: dataParams.lazyLoadBatchSize,
            groupKeys: dataParams.groupKeys,
            debugId: componentState.debugId,
          });
        }
      }

      if (!skipAssign) {
        actions.originalDataArray = append
          ? componentState.originalDataArray.concat(dataArray as any as T[])
          : (dataArray as any as T[]);

        if (
          componentState.lazyLoad &&
          !componentState.isTree &&
          Array.isArray(dataArray)
        ) {
          // the `data` function returned an array (or `data` is one): the
          // rows are in originalDataArray, so updateData finds them there.
          // Not in a tree (see rowsLevel above)
          const { lazyRowIndex, toPrimaryKey } = componentState;
          const offset = append ? componentState.originalDataArray.length : 0;
          if (!append) {
            lazyRowIndex.clear();
          }
          for (let i = 0, len = dataArray.length; i < len; i++) {
            const row = dataArray[i] as any as T;
            if (row != null) {
              lazyRowIndex.set(toPrimaryKey(row), null, offset + i);
            }
          }
        }
      }

      if (replaces) {
        request.slot.usedId = requestId;
      }
      endLoading(true);
    })
    .catch(onError);
}

export function computeFilterValueForRemote<T>(
  filterValue: DataSourceState<T>['filterValue'],
  {
    filterTypes,
    filterMode,
  }: {
    filterTypes: DataSourceState<T>['filterTypes'];
    filterMode: DataSourceState<T>['filterMode'];
  },
) {
  if (filterMode === 'local') {
    // the items are kept as they are (empty ones included), but without the
    // value getters, which are not serializable
    if (!filterValue || !filterValue.some((item) => item.valueGetter)) {
      return filterValue;
    }
    return filterValue.map(withoutValueGetter);
  }

  return (cleanupEmptyFilterValues(filterValue, filterTypes) || []).map(
    // delete it as it's not serializable
    // and we want to make it easier for developers to send this filterValue
    // as is on the server
    withoutValueGetter,
  );
}

function withoutValueGetter<T>(item: DataSourceFilterValueItem<T>) {
  if (!item.valueGetter) {
    return item;
  }
  const value = { ...item };
  delete value.valueGetter;
  return value;
}

/**
 * Memoizes `computeFilterValueForRemote` on its inputs. It builds a new array
 * on every call, and the result is a data-loading dependency - so when only
 * `filterTypes` or `filterMode` changed (eg an inline `filterTypes` prop) and
 * the remote filter value is the same, the previous identity is kept.
 */
export function createRemoteFilterValueMemo<T>() {
  let prev:
    | {
        filterValue: DataSourceState<T>['filterValue'];
        filterTypes: DataSourceState<T>['filterTypes'];
        filterMode: DataSourceState<T>['filterMode'];
        result: DataSourceState<T>['filterValue'];
      }
    | undefined;

  return (
    filterValue: DataSourceState<T>['filterValue'],
    filterTypes: DataSourceState<T>['filterTypes'],
    filterMode: DataSourceState<T>['filterMode'],
  ) => {
    if (
      prev &&
      prev.filterValue === filterValue &&
      prev.filterTypes === filterTypes &&
      prev.filterMode === filterMode
    ) {
      return prev.result;
    }

    let result = computeFilterValueForRemote(filterValue, {
      filterTypes,
      filterMode,
    });

    if (
      prev &&
      prev.filterValue === filterValue &&
      JSON.stringify(prev.result) === JSON.stringify(result)
    ) {
      result = prev.result;
    }

    prev = { filterValue, filterTypes, filterMode, result };

    return result;
  };
}

const getRafPromise = () =>
  new Promise((resolve) => {
    raf(resolve);
  });

export function getDetailReady(
  masterContext: DataSourceMasterDetailContextValue | undefined,
  getDataSourceState: () => DataSourceState<any>,
) {
  const isDetail = !!masterContext;

  const { stateReadyAsDetails } = getDataSourceState();

  const isDetailReady = isDetail
    ? masterContext.shouldRestoreState
      ? stateReadyAsDetails
      : true
    : true;

  return {
    isDetail,
    isDetailReady,
  };
}

/**
 * Whether a batch of the top level is marked as requested in the batch cache -
 * after a lazy-range reload, the batches in view are requested, so the
 * top-level load of a non-append `loadData` call is not needed (it would
 * request the first batch, which might not even be in view).
 */
export function isRootLazyBatchRequested<T>(
  componentState: DataSourceState<T>,
) {
  const { lazyLoad, lazyLoadBatchSize, lazyLoadCacheOfLoadedBatches } =
    componentState;
  if (!lazyLoad || !lazyLoadBatchSize || lazyLoadBatchSize <= 0) {
    return false;
  }
  for (const keys of lazyLoadCacheOfLoadedBatches.keys()) {
    // top-level batches are keyed by their start index only
    if (keys.length === 1) {
      return true;
    }
  }
  return false;
}

/**
 * Removes the failed batches from the cache of loaded batches, so they are
 * requested again. Called when the render range changes.
 */
export function releaseFailedLazyBatches(
  cache: DeepMap<string, true | 'failed'>,
) {
  for (const [keys, value] of cache.entries()) {
    if (value === 'failed') {
      cache.delete(keys);
    }
  }
}

export function lazyLoadRange<T>(
  options: {
    startIndex: number;
    endIndex: number;
    lazyLoadBatchSize: number | undefined;
    componentState: DataSourceState<T>;
    componentActions: ComponentStateGeneratedActions<DataSourceState<T>>;
    dismissLoadedRows?: boolean;
  },
  cache?: DeepMap<string, true | 'failed'>,
) {
  const {
    startIndex,
    endIndex,
    lazyLoadBatchSize,
    componentState,
    componentActions,
    dismissLoadedRows,
  } = options;

  const { dataArray } = componentState;

  const isRowLoaded = dismissLoadedRows
    ? () => false
    : (index: number) => {
        const rowInfo = dataArray[index];

        return rowInfo.data != null;
      };

  type FnCall = {
    lazyLoadStartIndex: number;
    lazyLoadBatchSize: number | undefined;
    groupKeys: any[];
    append: boolean;
  };

  const append = !dismissLoadedRows;

  const perGroupFnCalls = new DeepMap<any, Record<any, FnCall>>();

  // TODO remove this hack when DeepMap supports empty arrays as keys
  const rootGroupKeys = ['_______xxx______'];

  /**
   * We're iterating on all rows from start to end indexes
   */
  for (let i = startIndex; i <= endIndex; i++) {
    const rowInfo = dataArray[i];
    if (!rowInfo) {
      continue;
    }
    const rowLoaded = isRowLoaded(i);
    const theGroupKeys =
      rowInfo.dataSourceHasGrouping && rowInfo.groupKeys
        ? [...rowInfo.groupKeys]
        : [];

    if (
      rowInfo.isGroupRow &&
      rowInfo.dataSourceHasGrouping &&
      rowInfo.groupKeys
    ) {
      theGroupKeys.pop();
    }
    const cacheKeys = theGroupKeys.length ? theGroupKeys : rootGroupKeys;
    const indexInGroup = rowInfo.dataSourceHasGrouping
      ? rowInfo.indexInGroup
      : rowInfo.indexInAll;

    if (
      rowInfo.isGroupRow &&
      !rowInfo.collapsed &&
      !rowInfo.childrenAvailable
    ) {
      // we might have expanded groups that have never been loaded
      // so we need to try load them as well - not their batch in the parent group
      // but rather the group they are expanding

      const currentFnCall: FnCall = {
        lazyLoadStartIndex: 0,
        lazyLoadBatchSize,
        groupKeys: rowInfo.groupKeys,
        append,
      };
      const cacheKeys = rowInfo.groupKeys;
      let cachedFnCalls = perGroupFnCalls.get(cacheKeys);

      if (!cachedFnCalls?.[rowInfo.id]) {
        const shouldSetFnCalls = !cachedFnCalls;

        cachedFnCalls = cachedFnCalls || {};

        if (!cachedFnCalls[rowInfo.id]) {
          cachedFnCalls[rowInfo.id] = currentFnCall;
        }

        if (shouldSetFnCalls) {
          perGroupFnCalls.set(cacheKeys, cachedFnCalls);
        }
      }
    }

    if (!rowLoaded && lazyLoadBatchSize != undefined) {
      let cachedFnCalls = perGroupFnCalls.get(cacheKeys);

      const batchStartIndexInGroup =
        Math.floor(indexInGroup / lazyLoadBatchSize) * lazyLoadBatchSize;
      const offset = indexInGroup - batchStartIndexInGroup;
      const absoluteIndexOfBatchStart =
        dataArray[rowInfo.indexInAll - offset].indexInAll;

      const batchStartRowLoaded = isRowLoaded(absoluteIndexOfBatchStart);
      const batchStartRowId = dataArray[absoluteIndexOfBatchStart].id;

      if (batchStartRowLoaded || cachedFnCalls?.[batchStartRowId]) {
        continue;
      }

      const shouldSetFnCalls = !cachedFnCalls;

      cachedFnCalls = cachedFnCalls || {};

      const currentFnCall: FnCall = {
        lazyLoadStartIndex: batchStartIndexInGroup,
        lazyLoadBatchSize,
        groupKeys: theGroupKeys,
        append,
      };

      if (!cachedFnCalls[batchStartRowId]) {
        cachedFnCalls[batchStartRowId] = currentFnCall;
      }

      if (shouldSetFnCalls) {
        perGroupFnCalls.set(cacheKeys, cachedFnCalls);
      }
    }
  }

  const initialPromise: Promise<any> = Promise.resolve(true);

  // the calls wait a frame each: those still waiting when the lazy data is
  // reset (eg the sort changed) are not made - see loadData
  const generation = componentState.dataLoadRequests.generation;

  const allFnCalls: FnCall[] = [];
  perGroupFnCalls.topDownValues().forEach((record) => {
    allFnCalls.push(...Object.values(record));
  });

  allFnCalls.reduce((promise, fnCall: FnCall) => {
    const cacheKey = [...fnCall.groupKeys, fnCall.lazyLoadStartIndex];

    if (cache && cache.has(cacheKey)) {
      return promise;
    }

    cache?.set(cacheKey, true);
    const args: [
      DataSourceData<T>,
      DataSourceState<T>,
      ComponentStateGeneratedActions<DataSourceState<T>>,
      Partial<DataSourceDataParams<T>>,
    ] = [componentState.data, componentState, componentActions, fnCall];

    // TODO make this whole function testable, so we can properly test multiple calls are not issued for the same batch (in the same group)
    // TODO should replace raf with setTimeout
    return promise
      .then(() => getRafPromise())
      .then(() => loadData(...args, undefined, { generation }));
  }, initialPromise);
}
