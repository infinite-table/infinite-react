import { composeFunctions } from '../../../utils/composeFunctions';
import { DataSourcePropTreeFilterFunction, DataSourceSetupState } from '..';
import { DeepMap } from '../../../utils/DeepMap';
import {
  InfiniteTableRowInfo,
  InfiniteTable_NoGrouping_RowInfoNormal,
  InfiniteTable_Tree_RowInfoNode,
  InfiniteTable_Tree_RowInfoParentNode,
  LAZY_ROOT_KEY_FOR_GROUPS,
  lazyGroup,
} from '../../../utils/groupAndPivot';
import {
  enhancedFlatten,
  group,
  tree,
  enhancedTreeFlatten,
} from '../../../utils/groupAndPivot';
import { getPivotColumnsAndColumnGroups } from '../../../utils/groupAndPivot/getPivotColumnsAndColumnGroups';
import {
  getSortedTreeNodeChildren,
  multisort,
  sortTreeLevels,
} from '../../../utils/multisort';
import { rowSelectionStateConfigGetter } from '../../InfiniteTable/api/getRowSelectionApi';
import { CellSelectionState } from '../CellSelectionState';
import { DataSourceCache, DataSourceMutation } from '../DataSourceCache';
import { getCacheAffectedParts } from '../getDataSourceApi';
import { applyUpdatesToLazyRows } from '../LazyRowIndex';
import { RowSelectionState } from '../RowSelectionState';
import type {
  DataSourceState,
  DataSourceDerivedState,
  LazyGroupDataDeepMap,
  LazyRowInfoGroup,
  DataSourcePropFilterFunction,
  DataSourcePropFilterValue,
  DataSourcePropFilterTypes,
} from '../types';
import {
  computeRowInfoReducersFor,
  finishRowInfoReducersFor,
  initRowInfoReducers,
} from './initRowInfoReducers';
import { TreeExpandState } from '../TreeExpandState';
import { getTreeSelectionState } from './getInitialState';
import { enrichSortInfoFromGroupBy } from './enrichSortInfoFromGroupBy';
import { sortGroupedRowInfosByPivotColumns } from './sortGroupedRowInfosByPivotColumns';

import {
  DevToolsMarker,
  getMarker,
  type PerfMarker,
} from '../../../utils/devTools';
import { notNullable } from '../../InfiniteTable/types/Utility';
import {
  cleanupEmptyFilterValues,
  defaultTreeFilterFunction,
  getActiveFilters,
  getDefaultFilterFunctionCalls,
  matchesActiveFilters,
} from '../defaultFilterFunction';
import { devWarning } from '../../../devChecks/devWarning';
import {
  checkDuplicateKey,
  startDuplicateKeyCheck,
} from '../../../devChecks/duplicateKeys';
import { warnAboutMissingInsertAnchor } from '../../../devChecks/insertChecks';
import { checkFilterValue } from '../../../devChecks/filterChecks';
import { now as getNow } from '../../../utils/now';

export { cleanupEmptyFilterValues };

const haveDepsChanged = <StateType>(
  state1: StateType,
  state2: StateType,
  deps: (keyof StateType)[],
) => {
  for (let i = 0, len = deps.length; i < len; i++) {
    const k = deps[i];
    const oldValue = (state1 as any)[k];
    const newValue = (state2 as any)[k];

    if (oldValue !== newValue) {
      return true;
    }
  }
  return false;
};

/**
 * Lazy load with grouping: the count of the leaf rows, as the server sent it -
 * for all the rows, or for each of the top-level groups, once they are all loaded
 */
function getLazyGroupedRowCount<T>(
  lazyGroupData: LazyGroupDataDeepMap<T>,
): number | undefined {
  const root = lazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS]);
  if (!root) {
    return undefined;
  }
  if (root.totalChildrenCount != null) {
    return root.totalChildrenCount;
  }
  let count = 0;
  for (let i = 0; i < root.children.length; i++) {
    const groupCount = root.children[i]?.totalChildrenCount;
    if (groupCount == null) {
      return undefined;
    }
    count += groupCount;
  }
  return count;
}

/**
 * Lazy load: the count of the leaf rows without the filter, as the server sent it
 * for the top level - a group level or a leaf response for a group only counts its own rows
 */
function getLazyUnfilteredRowCount<T>(
  lazyGroupData: LazyGroupDataDeepMap<T>,
  grouped: boolean,
): number | undefined {
  const root = lazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS]);
  if (!root) {
    return undefined;
  }
  return grouped
    ? root.totalChildrenCountUnfiltered
    : root.totalCountUnfiltered;
}

function returnFalse() {
  return false;
}

function toRowInfo<T>(
  data: T,
  id: any,
  index: number,
  isRowSelected?: (rowInfo: InfiniteTableRowInfo<T>) => boolean | null,
  isRowDisabled?: (rowInfo: InfiniteTableRowInfo<T>) => boolean,
  cellSelectionState?: CellSelectionState,
): InfiniteTable_NoGrouping_RowInfoNormal<T> {
  const rowInfo: InfiniteTable_NoGrouping_RowInfoNormal<T> = {
    dataSourceHasGrouping: false,
    isTreeNode: false,
    data,
    id,
    indexInAll: index,
    isGroupRow: false,
    selfLoaded: true,
    rowSelected: false,
    rowDisabled: false,
    isCellSelected: returnFalse,
    hasSelectedCells: returnFalse,
  };
  if (isRowSelected) {
    rowInfo.rowSelected = isRowSelected(rowInfo);
  }
  if (isRowDisabled) {
    rowInfo.rowDisabled = isRowDisabled(rowInfo);
  }

  if (cellSelectionState) {
    rowInfo.isCellSelected = (colId: string) => {
      return cellSelectionState!.isCellSelected(rowInfo.id, colId);
    };
    rowInfo.hasSelectedCells = (columnIds: string[]) => {
      return cellSelectionState.isCellSelectionInRow(rowInfo.id, columnIds);
    };
  }

  return rowInfo;
}

/** only called behind `__DEV_CHECKS__`, so production bundles drop it */
function warnAboutMutatingTreeFilter() {
  devWarning({
    code: 'DS012',
    message: `the "treeFilterFunction" of the DataSource changed the children of a node instead of returning a new node. The node keeps the children it had, and the tree shows the wrong ones.
Return a copy with the filtered children instead:

  treeFilterFunction: ({ data, filterTreeNode }) => {
    // not: data.children = data.children.filter(...)
    return filterTreeNode(data);
  }`,
    about: 'treeFilterFunction',
  });
}

function filterTreeDataSource<T>(params: {
  dataArray: T[];
  treeFilterFunction: NonNullable<DataSourcePropTreeFilterFunction<T>>;
  toPrimaryKey: FilterDataSourceParams<T>['toPrimaryKey'];
  getNodeChildren: NonNullable<FilterDataSourceParams<T>['getNodeChildren']>;
  isLeafNode: NonNullable<FilterDataSourceParams<T>['isLeafNode']>;
  nodesKey: NonNullable<FilterDataSourceParams<T>['nodesKey']>;
  filterValue: DataSourcePropFilterValue<T>;
  filterTypes: DataSourcePropFilterTypes<T>;
}) {
  const {
    dataArray,
    treeFilterFunction,
    toPrimaryKey,
    getNodeChildren,
    isLeafNode,
    nodesKey,
    filterValue,
    filterTypes,
  } = params;
  let treeDataArray: T[] = [];

  const isLeaf = (data: T) =>
    isLeafNode(data) || !Array.isArray(getNodeChildren(data));

  const filterTreeNode = (data: T) => {
    if (isLeaf(data)) {
      return data;
    }
    const newChildren = filterTreeDataSource({
      ...params,
      dataArray: getNodeChildren(data)!,
    });

    if (newChildren.length === 0) {
      return false;
    }
    data = {
      ...data,
      [nodesKey]: newChildren,
    };
    return data;
  };

  for (let i = 0, len = dataArray.length; i < len; i++) {
    const data = dataArray[i];
    const initialChildren = getNodeChildren(data);

    let res = treeFilterFunction({
      data,
      index: i,
      dataArray,
      primaryKey: toPrimaryKey(data, i),
      filterValue,
      filterTypes,
      filterTreeNode,
      isLeafNode: isLeaf(data),
    });

    if (!res) {
      continue;
    }

    if (res === true) {
      res = data;
    } else if (typeof res === 'object') {
      if (
        __DEV_CHECKS__ &&
        res === data &&
        initialChildren !== getNodeChildren!(res)
      ) {
        warnAboutMutatingTreeFilter();
      }
    }

    treeDataArray.push(res);
  }
  return treeDataArray;
}

type FilterDataSourceParams<T> = {
  marker?: PerfMarker;
  dataArray: T[];
  filterTypes: DataSourcePropFilterTypes<T>;
  filterFunction?: DataSourcePropFilterFunction<T>;
  filterValue?: DataSourcePropFilterValue<T>;
  toPrimaryKey: (data: T, index: number) => any;
  treeFilterFunction: undefined | DataSourcePropTreeFilterFunction<T>;
  isLeafNode: undefined | ((item: T) => boolean);
  getNodeChildren: undefined | ((item: T) => null | T[]);
  nodesKey: string | undefined;
};

const EMPTY_FILTER_VALUE: any[] = [];
const EMPTY_REDUCER_KEYS: any[] = [];

/**
 * Returns `state.idToIndexMap`, populating it lazily from `state.dataArray`
 * when the current `dataArray` has not been indexed yet.
 */
export function getIdToIndexMap<T>(
  state: DataSourceState<T>,
): Map<any, number> {
  const map = state.idToIndexMap;
  const dataArray = state.dataArray;
  if (state.idToIndexMapSyncedWithRef.current === dataArray) {
    return map;
  }
  map.clear();
  for (let i = 0, len = dataArray.length; i < len; i++) {
    const rowInfo = dataArray[i];
    if (rowInfo.data == null && !rowInfo.isGroupRow && map.has(rowInfo.id)) {
      // with lazyLoad, a row that isn't loaded yet has its index for an
      // id: it doesn't take the place of a loaded row with that key
      continue;
    }
    map.set(rowInfo.id, rowInfo.indexInAll);
  }
  state.idToIndexMapSyncedWithRef.current = dataArray;
  return map;
}

/**
 * Filters the data array locally.
 *
 * A `filterFunction` (or, for tree data, a `treeFilterFunction`) replaces the
 * built-in column filtering - compose it with `defaultFilterFunction` to keep
 * the column filters. Without a filter function, the column filters
 * (`filterValue`) are applied - on tree data, they are matched against the leaf
 * nodes and a parent is kept when any of its descendants is kept.
 */
export function filterDataArray<T>(params: FilterDataSourceParams<T>) {
  const {
    filterTypes,
    marker,
    filterFunction,
    toPrimaryKey,
    treeFilterFunction,
    getNodeChildren,
    nodesKey,
    isLeafNode,
  } = params;
  const filterValue: DataSourcePropFilterValue<T> =
    params.filterValue || EMPTY_FILTER_VALUE;

  let { dataArray } = params;

  marker?.start({
    details: [{ name: 'Count before', value: dataArray.length }],
  });

  if (__DEV_CHECKS__ && !filterFunction && !treeFilterFunction) {
    // FILTER001: only the built-in filtering skips these items. A filter
    // function of the user gets them all, and can handle them itself
    checkFilterValue(filterValue, filterTypes, 'browser');
  }

  const isTree = !!nodesKey && !!getNodeChildren && !!isLeafNode;
  const defaultCallsBefore = __DEV_CHECKS__
    ? getDefaultFilterFunctionCalls()
    : 0;

  if (isTree) {
    const userFilterFunction = filterFunction;
    const treeFn: DataSourcePropTreeFilterFunction<T> =
      treeFilterFunction ||
      (userFilterFunction
        ? (param) =>
            param.isLeafNode
              ? userFilterFunction(param)
              : param.filterTreeNode(param.data)
        : defaultTreeFilterFunction);

    dataArray = filterTreeDataSource({
      dataArray,
      treeFilterFunction: treeFn,
      toPrimaryKey,
      getNodeChildren: getNodeChildren!,
      nodesKey: nodesKey!,
      isLeafNode: isLeafNode!,
      filterValue,
      filterTypes,
    });
  } else if (filterFunction) {
    dataArray = dataArray.filter((data, index, arr) =>
      filterFunction({
        data,
        index,
        dataArray: arr,
        primaryKey: toPrimaryKey(data, index),
        filterValue,
        filterTypes,
      }),
    );
  } else {
    const activeFilters = getActiveFilters(filterValue, filterTypes);
    if (activeFilters.length) {
      dataArray = dataArray.filter((data, index, arr) =>
        matchesActiveFilters(activeFilters, {
          data,
          index,
          dataArray: arr,
          primaryKey: toPrimaryKey(data, index),
        }),
      );
    }
  }

  if (
    __DEV_CHECKS__ &&
    (filterFunction || treeFilterFunction) &&
    params.dataArray.length &&
    // rows got through, and none of them through the column filters. With
    // no rows left, the function may have stopped before it got to them
    // (`isActive(data) && defaultFilterFunction(...)`)
    dataArray.length &&
    getDefaultFilterFunctionCalls() === defaultCallsBefore &&
    getActiveFilters(filterValue, filterTypes).length
  ) {
    const functionName = treeFilterFunction
      ? 'treeFilterFunction'
      : 'filterFunction';
    devWarning({
      code: 'DS011',
      message: `the DataSource has a "${functionName}" and active column filters ("filterValue"), but the column filters are not applied: a filter function replaces the built-in column filtering.
Call "defaultFilterFunction" from your "${functionName}" to apply them too.`,
      about: functionName,
    });
  }

  marker?.end({
    details: [{ name: 'Count after', value: dataArray.length }],
  });
  return dataArray;
}

export function concludeReducer<T>(params: {
  previousState: DataSourceState<T> & DataSourceDerivedState<T>;
  state: DataSourceState<T> &
    DataSourceDerivedState<T> &
    DataSourceSetupState<T>;
}) {
  let marker: DevToolsMarker | undefined;

  const { state, previousState } = params;

  const debugId = state.debugId;

  let rootMarker: DevToolsMarker | undefined;
  if (debugId) {
    rootMarker = getMarker(debugId).track.DataSource.label.PrepareData.start();
  }

  const cacheAffectedParts = getCacheAffectedParts(state);

  const sortInfo = enrichSortInfoFromGroupBy(state.sortInfo, state.groupBy);
  // #sortMode_vs_shouldReloadData.sortInfo
  const sortMode = state.sortMode;
  let shouldSort = !!sortInfo?.length ? sortMode === 'local' : false;

  if (state.lazyLoad || state.livePagination) {
    shouldSort = false;
  }

  const refetchKeyChanged = haveDepsChanged(previousState, state, [
    'refetchKey',
  ]);

  let originalDataArrayChanged = haveDepsChanged(previousState, state, [
    'cache',
    'originalDataArray',
    'originalLazyGroupDataChangeDetect',
  ]);

  if (Array.isArray(state.data) && refetchKeyChanged) {
    originalDataArrayChanged = true;
  }

  // const dataSourceChange = previousState && state.data !== previousState.data;
  const lazyLoadGroupDataChange = false; // this is now handled by the useLoadData hook
  //   state.lazyLoad &&
  //   previousState &&
  //   (previousState.groupBy !== state.groupBy ||
  //     previousState.sortInfo !== state.sortInfo);

  // if (dataSourceChange) {
  //   lazyLoadGroupDataChange = true;
  // }

  if (lazyLoadGroupDataChange) {
    state.originalLazyGroupData = new DeepMap<string, LazyRowInfoGroup<T>>();
    originalDataArrayChanged = true;

    // TODO if we have defaultGroupRowsState in props (so this is uncontrolled)
    // reset state.groupRowsState to the value in props.defaultGroupRowsState
    // also make sure onGroupRowsState is triggered to notify the action to consumers
  }

  const cache = state.cache ? DataSourceCache.clone(state.cache) : undefined;
  if (cache && !cache.isEmpty()) {
    originalDataArrayChanged = true;
  }

  const toPrimaryKey = state.toPrimaryKey;
  const nodesKey = state.nodesKey;
  const isTree = state.isTree;

  const getNodeChildren = nodesKey
    ? (node: T) => {
        return node[nodesKey as keyof T] as any as T[] | null;
      }
    : undefined;
  const isLeafNode = nodesKey
    ? (node: T) => {
        return node[nodesKey as keyof T] === undefined;
      }
    : undefined;

  let mutations: Map<string, DataSourceMutation<T>[]> | undefined;
  let treeMutations: DeepMap<any, DataSourceMutation<T>[]> | undefined;
  const shouldIndex = originalDataArrayChanged;

  // live updates: when the changes only update rows, the rows that did not
  // change keep their place in the index, and (below) their rowInfo objects
  const dataArrayBeforeUpdates = state.originalDataArray;
  const rowUpdates =
    shouldIndex &&
    cache &&
    !cache.isEmpty() &&
    !isTree &&
    !state.lazyLoad &&
    !refetchKeyChanged
      ? state.indexer.updateIndexedArray(state.originalDataArray, {
          cache,
          primaryKey: state.primaryKey,
          toPrimaryKey,
        })
      : null;

  if (rowUpdates) {
    mutations = cache?.getMutations();
    state.originalDataArray = rowUpdates.array;
  } else if (shouldIndex) {
    state.indexer.clear();

    // with lazyLoad, the rows are in their batches (originalLazyGroupData),
    // and only updates are applied, to the rows that are loaded
    if (state.lazyLoad) {
      if (cache && !cache.isEmpty()) {
        mutations = applyUpdatesToLazyRows(state, cache);
      }
    } else {
      mutations = cache?.getMutations();
      treeMutations = cache?.getTreeMutations();
      if (__DEV_CHECKS__) {
        const indexer = state.indexer;
        indexer.onMissingInsertAnchor = (change) =>
          // the indexer lives as long as the DataSource
          warnAboutMissingInsertAnchor(indexer, change, debugId);
      }
      state.originalDataArray = state.indexer.indexArray(
        state.originalDataArray,
        {
          toPrimaryKey,
          cache,
          getNodeChildren,
          isLeafNode,
          nodesKey,
        },
      );
      if (!isTree) {
        state.indexer.setIndexedArray(
          state.originalDataArray,
          state.primaryKey,
        );
      }
      if (
        treeMutations &&
        getNodeChildren &&
        (state.onTreeDataMutations || state.onDataArrayChange)
      ) {
        // the nodes inserted, with the data they have in the tree: only for
        // what is reported (as DataSourceApi applyToRowsAddedInBatch)
        treeMutations = state.indexer.reportTreeInserts(treeMutations, {
          toPrimaryKey,
          getNodeChildren,
        });
      }

      if (isTree) {
        state.waitForNodePathPromises.visit(({ value }, keys) => {
          if (!value) {
            return;
          }

          if (state.indexer.getDataForNodePath(keys) !== undefined) {
            value.resolve(true);
          }
        });
      }
    }
  }
  if (cache) {
    cache.clear();
    state.cache = undefined;
  }

  const { filterFunction, treeFilterFunction, filterValue, filterTypes } =
    state;
  const shouldFilter =
    !!filterFunction ||
    !!treeFilterFunction ||
    (Array.isArray(filterValue) && filterValue.length);

  // lazily loaded data has placeholders for the rows not loaded yet,
  // so it is never filtered locally
  const filterLocally = state.filterMode === 'local' && !state.lazyLoad;

  const shouldFilterClientSide = shouldFilter && filterLocally;

  const filterDepsChanged = haveDepsChanged(previousState, state, [
    'filterFunction',
    'treeFilterFunction',
    'filterValue',
    'filterTypes',
  ]);
  const filterChanged = originalDataArrayChanged || filterDepsChanged;

  const sortInfoChanged = haveDepsChanged(previousState, state, ['sortInfo']);

  const sortDepsChanged =
    originalDataArrayChanged || filterDepsChanged || sortInfoChanged;

  const shouldFilterAgain =
    filterLocally && (filterChanged || !state.lastFilterDataArray);

  const shouldSortAgain =
    shouldSort &&
    (sortDepsChanged ||
      !state.lastSortDataArray ||
      cacheAffectedParts.sortInfo);

  const groupBy = state.groupBy;
  const pivotBy = state.pivotBy;

  const shouldGroup = !isTree && (groupBy.length > 0 || !!pivotBy);
  const shouldTree = isTree;

  const rowDisabledStateDepsChanged = haveDepsChanged(previousState, state, [
    'rowDisabledState',
    'isRowDisabled',
  ]);

  const selectionDepsChanged = haveDepsChanged(previousState, state, [
    'rowSelection',
    'cellSelection',
    'isRowSelected',
    'multiRowSelectionTarget',
    'originalLazyGroupDataChangeDetect',
  ]);

  const treeSelectionDepsChanged = haveDepsChanged(previousState, state, [
    'treeSelection',
    'cellSelection',
    'isNodeSelected',
    'multiRowSelectionTarget',
    'originalLazyGroupDataChangeDetect',
  ]);
  const groupsDepsChanged =
    originalDataArrayChanged ||
    sortDepsChanged ||
    haveDepsChanged(previousState, state, [
      'generateGroupRows',
      'originalLazyGroupData',
      'originalLazyGroupDataChangeDetect',
      'groupBy',
      'groupRowsState',
      'pivotBy',
      'aggregationReducers',
      'pivotTotalColumnPosition',
      'pivotGrandTotalColumnPosition',
      'showSeparatePivotColumnForSingleAggregation',
      'repeatWrappedGroupRows',
      'rowsPerPage',
    ]);

  const treeDepsChanged =
    originalDataArrayChanged ||
    sortDepsChanged ||
    haveDepsChanged(previousState, state, [
      'originalLazyGroupData',
      'originalLazyGroupDataChangeDetect',
      'treeExpandState',
      'isNodeExpanded',
      'isNodeCollapsed',
      'aggregationReducers',
      'repeatWrappedGroupRows',
      'rowsPerPage',
    ]);

  const rowInfoReducersChanged = haveDepsChanged(previousState, state, [
    'rowInfoReducers',
  ]);

  const shouldGroupAgain =
    (shouldGroup &&
      (groupsDepsChanged ||
        !state.lastGroupDataArray ||
        cacheAffectedParts.groupBy)) ||
    selectionDepsChanged ||
    rowDisabledStateDepsChanged ||
    rowInfoReducersChanged;

  const shouldTreeAgain =
    (shouldTree &&
      (treeDepsChanged ||
        cacheAffectedParts.tree ||
        !state.lastTreeDataArray)) ||
    treeSelectionDepsChanged ||
    rowDisabledStateDepsChanged ||
    rowInfoReducersChanged;

  const now = getNow();

  let dataArray = state.originalDataArray;

  if (shouldTree && shouldTreeAgain) {
    const treeParams = {
      marker: debugId
        ? getMarker(
            debugId,
          ).track.DataSource.label.TreeUnfilteredTreePaths.start()
        : undefined,
      isLeafNode: isLeafNode!,
      getNodeChildren: getNodeChildren!,
      toKey: toPrimaryKey,
    };

    state.unfilteredTreePaths = tree(treeParams, dataArray).treePaths;
  }

  if (!shouldFilter) {
    state.unfilteredCount = dataArray.length;
  }
  if (shouldFilterClientSide) {
    state.unfilteredCount = dataArray.length;

    let filterTimestamp = now;

    if (shouldFilterAgain) {
      if (state.devToolsDetected) {
        filterTimestamp = Date.now();
      }

      dataArray = filterDataArray({
        marker: debugId
          ? getMarker(debugId).track.DataSource.label.Filter.start()
          : undefined,
        // tree-related stuff
        getNodeChildren,
        isLeafNode,
        nodesKey,
        treeFilterFunction,
        // ---
        dataArray,
        toPrimaryKey,
        filterTypes,
        filterFunction,
        filterValue,
      });
      if (state.devToolsDetected) {
        state.debugTimings.set('filter', Date.now() - filterTimestamp);
      }
    } else {
      dataArray = state.lastFilterDataArray!;
    }

    state.lastFilterDataArray = dataArray;
    state.filteredAt = now;
  }

  state.filteredCount =
    (state.lazyLoad && groupBy.length
      ? getLazyGroupedRowCount(state.originalLazyGroupData)
      : undefined) ?? dataArray.length;

  if (state.lazyLoad) {
    state.unfilteredCount =
      getLazyUnfilteredRowCount(
        state.originalLazyGroupData,
        groupBy.length > 0,
      ) ?? state.filteredCount;
  }
  state.postFilterDataArray = dataArray;

  if (
    originalDataArrayChanged ||
    filterDepsChanged ||
    cacheAffectedParts.sortInfo
  ) {
    // the rows changed, so the last sort is not a sort of the current rows
    state.lastSortParams = undefined;
  }

  if (shouldSort) {
    const prevKnownTypes = multisort.knownTypes;
    multisort.knownTypes = { ...prevKnownTypes, ...state.sortTypes };

    if (shouldSortAgain) {
      const lastSortParams = state.lastSortParams;
      const lastSortTree = state.lastSortTree;
      const unsortedDataArray = dataArray;

      // when only sort directions changed (a column went from ascending
      // to descending), the order of the last sort is reused
      const lastSortOfSameRows =
        lastSortParams &&
        lastSortParams.dataArray === unsortedDataArray &&
        lastSortParams.sortTypes === state.sortTypes
          ? lastSortParams
          : undefined;

      state.lastSortParams = undefined;
      state.lastSortTree = undefined;
      let sortTimestamp = now;
      if (state.devToolsDetected) {
        sortTimestamp = Date.now();
      }
      if (debugId) {
        marker = getMarker(debugId).track.DataSource.label.Sort.start({
          details: [{ name: 'Count', value: dataArray.length }],
        });
      }
      if (state.sortFunction) {
        dataArray = state.sortFunction(sortInfo!, [...dataArray]);
        if (marker) {
          marker.end();
          marker = undefined;
        }
      } else {
        if (isTree) {
          // every level is sorted in a copy: the data, its children arrays
          // and their order stay as given (the data can be frozen). The tree
          // step below reads the children of a node from the sorted tree
          const sortedTree = sortTreeLevels(sortInfo!, dataArray, {
            marker,
            isLeafNode: isLeafNode!,
            getNodeChildren: getNodeChildren!,
            lastSort:
              lastSortOfSameRows && lastSortTree
                ? { sortInfo: lastSortOfSameRows.sortInfo, tree: lastSortTree }
                : undefined,
          });
          dataArray = sortedTree.array;
          state.lastSortTree = sortedTree;
        } else {
          const lastSort =
            lastSortOfSameRows && state.lastSortDataArray
              ? {
                  sortInfo: lastSortOfSameRows.sortInfo,
                  array: state.lastSortDataArray,
                }
              : undefined;

          dataArray = multisort(sortInfo!, [...dataArray], {
            marker,
            lastSort,
          });
        }

        state.lastSortParams = {
          sortInfo: sortInfo!,
          sortTypes: state.sortTypes,
          dataArray: unsortedDataArray,
        };
      }

      if (debugId) {
        marker?.end();
        marker = undefined;
      }
      if (state.devToolsDetected) {
        const sortDuration = Date.now() - sortTimestamp;
        state.debugTimings.set('sort', sortDuration);
      }
    } else {
      dataArray = state.lastSortDataArray!;
    }

    multisort.knownTypes = prevKnownTypes;

    state.lastSortDataArray = dataArray;
    state.sortedAt = now;
  } else {
    state.lastSortTree = undefined;
  }
  state.postSortDataArray = dataArray;

  let rowInfoDataArray: InfiniteTableRowInfo<T>[] = state.dataArray;

  const rowSelectionState =
    state.rowSelection instanceof RowSelectionState
      ? state.rowSelection
      : undefined;

  const treeExpandState =
    state.treeExpandState instanceof TreeExpandState
      ? state.treeExpandState
      : undefined;
  const cellSelectionState =
    state.cellSelection instanceof CellSelectionState
      ? state.cellSelection
      : undefined;

  if (rowSelectionState) {
    rowSelectionState.getConfig = rowSelectionStateConfigGetter(state);
  }
  //@ts-ignore
  rowSelectionState?.xcache();

  let isRowSelected:
    | ((rowInfo: InfiniteTableRowInfo<T>) => boolean | null)
    | undefined =
    state.selectionMode === 'single-row'
      ? (rowInfo) => {
          return rowInfo.id === state.rowSelection;
        }
      : state.selectionMode === 'multi-row'
      ? (rowInfo) => {
          const rowSelection = rowSelectionState as RowSelectionState;

          return rowInfo.isGroupRow
            ? rowSelection.getGroupRowSelectionState(rowInfo.groupKeys)
            : rowSelection.isRowSelected(
                rowInfo.id,
                rowInfo.dataSourceHasGrouping ? rowInfo.groupKeys : undefined,
              );
        }
      : undefined;

  if (state.isRowSelected && state.selectionMode === 'multi-row') {
    isRowSelected = (rowInfo) =>
      state.isRowSelected!(
        rowInfo,
        rowSelectionState as RowSelectionState,
        state.selectionMode as 'multi-row',
      );
  }

  let isNodeExpanded:
    | ((rowInfo: InfiniteTable_Tree_RowInfoParentNode<T>) => boolean)
    | undefined;

  if (state.isNodeExpanded) {
    isNodeExpanded = (rowInfo) =>
      state.isNodeExpanded!(rowInfo, treeExpandState!);
  }

  if (state.isNodeCollapsed) {
    isNodeExpanded = (rowInfo) =>
      !state.isNodeExpanded!(rowInfo, treeExpandState!);
  }

  if (!isNodeExpanded) {
    const defaultIsRowExpanded = (
      rowInfo: InfiniteTable_Tree_RowInfoParentNode<T>,
    ) => {
      return treeExpandState!.isNodeExpanded(rowInfo.nodePath);
    };

    isNodeExpanded = defaultIsRowExpanded;
  }

  const rowInfoReducers = state.rowInfoReducers;
  // a function is often written inline, so another one is not another key: the
  // rows would be built again each time the parent component renders
  const primaryKeyChanged =
    previousState.primaryKey !== state.primaryKey &&
    !(
      typeof previousState.primaryKey === 'function' &&
      typeof state.primaryKey === 'function'
    );
  const selectionModeChanged = haveDepsChanged(previousState, state, [
    'selectionMode',
  ]);

  if (shouldGroup) {
    state.lastFlatUnsortedRowInfoCache = undefined;
    if (shouldGroupAgain) {
      let groupTimestamp = now;
      if (state.devToolsDetected) {
        groupTimestamp = Date.now();
      }
      let aggregationReducers = state.aggregationReducers;

      const groupResult = state.lazyLoad
        ? lazyGroup(
            {
              groupBy,
              // groupByIndex: 0,
              // parentGroupKeys: [],
              pivot: pivotBy,
              mappings: state.pivotMappings,
              reducers: aggregationReducers,
              indexer: state.indexer,
              toPrimaryKey,
              cache,
              marker: debugId
                ? getMarker(debugId).track.DataSource.label.LazyGroup.start()
                : undefined,
            },
            state.originalLazyGroupData,
          )
        : group(
            {
              groupBy,
              pivot: pivotBy,
              reducers: aggregationReducers,
              marker: debugId
                ? getMarker(debugId).track.DataSource.label.Group.start()
                : undefined,
            },
            dataArray,
          );

      state.groupDeepMap = groupResult.deepMap;
      if (rowSelectionState) {
        rowSelectionState.getConfig = rowSelectionStateConfigGetter(state);
      }

      const rowInfoReducerKeys = rowInfoReducers
        ? (Object.keys(rowInfoReducers) as (keyof typeof rowInfoReducers)[])
        : EMPTY_REDUCER_KEYS;

      const rowInfoReducerResults = rowInfoReducers
        ? (initRowInfoReducers(rowInfoReducers) as Record<
            keyof typeof rowInfoReducers,
            any
          >)
        : undefined;

      const rowInfoReducersShape = rowInfoReducerResults
        ? {
            reducers: rowInfoReducers!,
            results: rowInfoReducerResults,
            reducerKeys: rowInfoReducerKeys,
            rowInfo: {} as InfiniteTableRowInfo<T>,
          }
        : undefined;

      const withRowInfoForReducers = rowInfoReducersShape
        ? (rowInfo: InfiniteTableRowInfo<T>) => {
            rowInfoReducersShape.rowInfo = rowInfo;
            computeRowInfoReducersFor(rowInfoReducersShape);
          }
        : undefined;

      const withRowInfoForCellSelection = cellSelectionState
        ? (rowInfo: InfiniteTableRowInfo<T>) => {
            rowInfo.isCellSelected = (colId: string) => {
              return cellSelectionState!.isCellSelected(rowInfo.id, colId);
            };
          }
        : undefined;

      const withRowInfo =
        withRowInfoForReducers || withRowInfoForCellSelection
          ? composeFunctions(
              withRowInfoForReducers,
              withRowInfoForCellSelection,
            )
          : undefined;

      const flattenResult = enhancedFlatten({
        marker: debugId
          ? getMarker(debugId).track.DataSource.label.FlattenTree.start()
          : undefined,
        groupResult,
        lazyLoad: !!state.lazyLoad,
        reducers: aggregationReducers,
        toPrimaryKey,
        isRowSelected,
        rowSelectionState,

        withRowInfo,

        repeatWrappedGroupRows:
          state.rowsPerPage != null ? state.repeatWrappedGroupRows : false,
        rowsPerPage: state.rowsPerPage,

        groupRowsState: state.groupRowsState,
        generateGroupRows: state.generateGroupRows,
      });

      rowInfoDataArray = flattenResult.data;

      state.rowInfoReducerResults = finishRowInfoReducersFor<T>({
        reducers: rowInfoReducers,
        results: rowInfoReducerResults,
        array: rowInfoDataArray,
      });

      state.groupRowsIndexesInDataArray = flattenResult.groupRowsIndexes;
      state.reducerResults = groupResult.reducerResults;

      const pivotGroupsAndCols = pivotBy
        ? getPivotColumnsAndColumnGroups<T>({
            deepMap: groupResult.topLevelPivotColumns!,
            pivotBy,

            pivotTotalColumnPosition: state.pivotTotalColumnPosition ?? 'end',
            pivotGrandTotalColumnPosition:
              state.pivotGrandTotalColumnPosition ?? false,
            reducers: state.aggregationReducers,
            showSeparatePivotColumnForSingleAggregation:
              state.showSeparatePivotColumnForSingleAggregation,
          })
        : undefined;

      state.pivotColumns = pivotGroupsAndCols?.columns;
      state.pivotColumnGroups = pivotGroupsAndCols?.columnGroups;

      const pivotSortedRowInfos = sortGroupedRowInfosByPivotColumns(
        rowInfoDataArray,
        sortInfo,
        state.pivotColumns as any,
        state.sortTypes,
      );
      if (pivotSortedRowInfos !== rowInfoDataArray) {
        rowInfoDataArray = pivotSortedRowInfos;
        state.groupRowsIndexesInDataArray = rowInfoDataArray
          .map((row, index) => (row.isGroupRow ? index : -1))
          .filter((index) => index >= 0);
      }

      if (state.devToolsDetected) {
        state.debugTimings.set('group-and-pivot', Date.now() - groupTimestamp);
      }
    } else {
      rowInfoDataArray = state.lastGroupDataArray!;
    }

    state.lastGroupDataArray = rowInfoDataArray;
    state.groupedAt = now;
  } else if (shouldTree) {
    state.lastFlatUnsortedRowInfoCache = undefined;
    if (shouldTreeAgain) {
      let treeTimestamp = now;
      if (state.devToolsDetected) {
        treeTimestamp = Date.now();
      }
      let aggregationReducers = state.aggregationReducers;

      const treeParams = {
        marker: debugId
          ? getMarker(debugId).track.DataSource.label.Tree.start()
          : undefined,
        isLeafNode: isLeafNode!,
        // with a local sort, the children in the order of the sort
        getNodeChildren: state.lastSortTree
          ? getSortedTreeNodeChildren(state.lastSortTree, getNodeChildren!)
          : getNodeChildren!,
        toKey: toPrimaryKey,
        reducers: aggregationReducers,
      };

      const treeResult = tree(treeParams, dataArray);

      state.treeDeepMap = treeResult.deepMap;
      state.treePaths = treeResult.treePaths;

      const treeSelectionState =
        state.selectionMode === 'multi-row'
          ? getTreeSelectionState(
              state.treeSelection,
              state.selectionMode,
              state,
            )
          : undefined;

      state.treeSelectionState = treeSelectionState;

      const rowInfoReducerKeys = rowInfoReducers
        ? (Object.keys(rowInfoReducers) as (keyof typeof rowInfoReducers)[])
        : EMPTY_REDUCER_KEYS;

      const rowInfoReducerResults = rowInfoReducers
        ? (initRowInfoReducers(rowInfoReducers) as Record<
            keyof typeof rowInfoReducers,
            any
          >)
        : undefined;

      const rowInfoReducersShape = rowInfoReducerResults
        ? {
            reducers: rowInfoReducers!,
            results: rowInfoReducerResults,
            reducerKeys: rowInfoReducerKeys,
            rowInfo: {} as InfiniteTableRowInfo<T>,
          }
        : undefined;

      const withRowInfoForReducers = rowInfoReducersShape
        ? (rowInfo: InfiniteTableRowInfo<T>) => {
            rowInfoReducersShape.rowInfo = rowInfo;
            computeRowInfoReducersFor(rowInfoReducersShape);
          }
        : undefined;

      const withRowInfoForCellSelection = cellSelectionState
        ? (rowInfo: InfiniteTableRowInfo<T>) => {
            rowInfo.isCellSelected = (colId: string) => {
              return cellSelectionState!.isCellSelected(rowInfo.id, colId);
            };
          }
        : undefined;

      const withRowInfo =
        withRowInfoForReducers || withRowInfoForCellSelection
          ? composeFunctions(
              withRowInfoForReducers,
              withRowInfoForCellSelection,
            )
          : undefined;

      let isNodeSelected:
        | ((rowInfo: InfiniteTable_Tree_RowInfoNode<T>) => boolean | null)
        | undefined =
        state.selectionMode === 'single-row'
          ? (rowInfo) => {
              return rowInfo.id === state.treeSelection;
            }
          : state.selectionMode === 'multi-row'
          ? (rowInfo) => {
              return treeSelectionState!.isNodeSelected(rowInfo.nodePath);
            }
          : undefined;

      const repeatWrappedGroupRows =
        state.rowsPerPage != null ? state.repeatWrappedGroupRows : false;

      const flattenResult = enhancedTreeFlatten({
        marker: debugId
          ? getMarker(debugId).track.DataSource.label.FlattenTree.start()
          : undefined,
        treeResult,
        treeParams,
        dataArray,

        reducers: aggregationReducers,
        toPrimaryKey,
        isNodeSelected,
        isNodeExpanded,
        treeSelectionState,

        withRowInfo,

        repeatWrappedGroupRows,
        rowsPerPage: state.rowsPerPage,
      });

      rowInfoDataArray = flattenResult.data;

      state.rowInfoReducerResults = finishRowInfoReducersFor<T>({
        reducers: rowInfoReducers,
        results: rowInfoReducerResults,
        array: rowInfoDataArray,
      });

      state.reducerResults = treeResult.reducerResults;

      state.totalLeafNodesCount =
        treeResult.deepMap.get([])?.totalLeafNodesCount ?? 0;
      state.treeAt = now;
      if (state.devToolsDetected) {
        state.debugTimings.set('tree', Date.now() - treeTimestamp);
      }
    } else {
      rowInfoDataArray = state.lastTreeDataArray!;
    }
    state.lastTreeDataArray = rowInfoDataArray;
  } else {
    state.groupDeepMap = undefined;
    state.pivotColumns = undefined;
    state.pivotColumnGroups = undefined;
    state.groupRowsIndexesInDataArray = undefined;

    const lastFlatCache = state.lastFlatUnsortedRowInfoCache;

    if (
      originalDataArrayChanged ||
      filterDepsChanged ||
      selectionDepsChanged ||
      selectionModeChanged ||
      rowDisabledStateDepsChanged ||
      rowInfoReducersChanged ||
      primaryKeyChanged
    ) {
      state.lastFlatUnsortedRowInfoCache = undefined;
    }

    const arrayDifferentAfterSortStep =
      previousState.postSortDataArray != state.postSortDataArray;

    if (
      arrayDifferentAfterSortStep ||
      groupsDepsChanged ||
      selectionDepsChanged ||
      selectionModeChanged ||
      rowDisabledStateDepsChanged ||
      rowInfoReducersChanged ||
      primaryKeyChanged
    ) {
      const cachedUnsorted =
        !shouldSort &&
        state.lastFlatUnsortedRowInfoCache &&
        state.lastFlatUnsortedRowInfoCache.dataArray === dataArray
          ? state.lastFlatUnsortedRowInfoCache
          : undefined;

      // only some rows were updated, and all the rows are shown in the order
      // of the data: the other rows keep their rowInfo. The functions of the
      // user (isRowSelected, isRowDisabled, rowInfoReducers) are still called
      // for every row, as they can depend on more than the row
      const rowInfosBeforeUpdates =
        rowUpdates &&
        lastFlatCache &&
        lastFlatCache.dataArray === dataArrayBeforeUpdates &&
        dataArray === rowUpdates.array &&
        !filterDepsChanged &&
        !selectionDepsChanged &&
        !selectionModeChanged &&
        !rowDisabledStateDepsChanged &&
        !rowInfoReducersChanged &&
        !primaryKeyChanged &&
        !rowInfoReducers &&
        !state.isRowSelected &&
        !state.isRowDisabled
          ? lastFlatCache.rowInfoDataArray
          : undefined;

      if (rowUpdates && rowInfosBeforeUpdates) {
        const { updatedIndexes } = rowUpdates;
        rowInfoDataArray = rowInfosBeforeUpdates.slice();
        for (let i = 0, len = updatedIndexes.length; i < len; i++) {
          const index = updatedIndexes[i];
          const data = dataArray[index];
          rowInfoDataArray[index] = toRowInfo(
            data,
            toPrimaryKey(data),
            index,
            isRowSelected,
            undefined,
            cellSelectionState,
          );
        }
        if (state.idToIndexMapSyncedWithRef.current === rowInfosBeforeUpdates) {
          // every row has the index it had
          state.idToIndexMapSyncedWithRef.current = rowInfoDataArray;
        }
        state.rowInfoReducerResults = undefined;
        state.lastFlatUnsortedRowInfoCache = {
          dataArray,
          rowInfoDataArray,
          rowInfoReducerResults: undefined,
        };
      } else if (cachedUnsorted) {
        rowInfoDataArray = cachedUnsorted.rowInfoDataArray;
        state.rowInfoReducerResults = cachedUnsorted.rowInfoReducerResults;
      } else {
        const rowInfoReducerKeys = rowInfoReducers
          ? (Object.keys(rowInfoReducers) as (keyof typeof rowInfoReducers)[])
          : EMPTY_REDUCER_KEYS;

        const rowInfoReducerResults = rowInfoReducers
          ? (initRowInfoReducers(rowInfoReducers) as Record<
              keyof typeof rowInfoReducers,
              any
            >)
          : undefined;

        const rowInfoReducersShape = rowInfoReducerResults
          ? {
              reducers: rowInfoReducers!,
              results: rowInfoReducerResults,
              reducerKeys: rowInfoReducerKeys,
              rowInfo: {} as InfiniteTableRowInfo<T>,
            }
          : undefined;

        const activeIsRowDisabled = state.isRowDisabled;
        const len = dataArray.length;
        const nextRowInfos: InfiniteTableRowInfo<T>[] = new Array(len);

        if (
          !isRowSelected &&
          !activeIsRowDisabled &&
          !cellSelectionState &&
          !rowInfoReducersShape
        ) {
          const primaryKeyField =
            typeof state.primaryKey === 'function'
              ? undefined
              : state.primaryKey;
          for (let index = 0; index < len; index++) {
            const data = dataArray[index];
            const id = data
              ? primaryKeyField !== undefined
                ? (data as any)[primaryKeyField]
                : toPrimaryKey(data)
              : index;
            nextRowInfos[index] = {
              dataSourceHasGrouping: false,
              isTreeNode: false,
              data,
              id,
              indexInAll: index,
              isGroupRow: false,
              selfLoaded: true,
              rowSelected: false,
              rowDisabled: false,
              isCellSelected: returnFalse,
              hasSelectedCells: returnFalse,
            };
          }
        } else {
          for (let index = 0; index < len; index++) {
            const data = dataArray[index];
            const rowInfo = toRowInfo(
              data,
              data ? toPrimaryKey(data) : index,
              index,
              isRowSelected,
              activeIsRowDisabled,
              cellSelectionState,
            );

            if (rowInfoReducersShape) {
              rowInfoReducersShape.rowInfo = rowInfo;
              computeRowInfoReducersFor(rowInfoReducersShape);
            }

            nextRowInfos[index] = rowInfo;
          }
        }

        rowInfoDataArray = nextRowInfos;

        state.rowInfoReducerResults = rowInfoReducers
          ? finishRowInfoReducersFor<T>({
              reducers: rowInfoReducers,
              results: rowInfoReducerResults,
              array: rowInfoDataArray,
            })
          : undefined;

        if (!shouldSort) {
          state.lastFlatUnsortedRowInfoCache = {
            dataArray,
            rowInfoDataArray,
            rowInfoReducerResults: state.rowInfoReducerResults,
          };
        }
      }
    }
  }

  state.postGroupDataArray = rowInfoDataArray;

  if (rowInfoDataArray !== state.dataArray) {
    state.updatedAt = now;
  }

  state.dataArray = rowInfoDataArray;

  if (
    !isTree &&
    rowInfoDataArray.length > 0 &&
    // updates that keep the primary keys can't add a duplicate
    ((originalDataArrayChanged && !rowUpdates) ||
      primaryKeyChanged ||
      (shouldGroup && shouldGroupAgain))
  ) {
    if (__DEV_CHECKS__) {
      startDuplicateKeyCheck(state.idToIndexMap);
      for (let i = 0, len = rowInfoDataArray.length; i < len; i++) {
        checkDuplicateKey(
          state.idToIndexMap,
          rowInfoDataArray[i],
          state.primaryKey,
          state.debugId,
        );
      }
    } else if (state.debugId) {
      const seen = new Set<any>();
      for (let i = 0, len = rowInfoDataArray.length; i < len; i++) {
        const rowInfo = rowInfoDataArray[i];
        if (seen.has(rowInfo.id)) {
          console.warn(`Duplicate id found in data source: ${rowInfo.id}`);
        } else {
          seen.add(rowInfo.id);
        }
      }
    }
  }

  state.reducedAt = now;

  if (state.selectionMode === 'multi-row') {
    const groupKeysSelection =
      state.rowSelection instanceof RowSelectionState &&
      !state.rowSelection.onlyUsePrimaryKeys;

    if (shouldGroup && state.lazyLoad && !groupKeysSelection) {
      if (debugId) {
        marker =
          getMarker(
            debugId,
          ).track.DataSource.label.ComputeSelectionCountLazy.start();
      }
      let allRowsSelected = true;
      let someRowsSelected = false;

      state.dataArray.forEach((rowInfo) => {
        if (rowInfo.isTreeNode) {
          return;
        }
        if (rowInfo.isGroupRow && rowInfo.groupKeys.length === 1) {
          const { rowSelected } = rowInfo;
          if (rowSelected !== true) {
            allRowsSelected = false;
          }
          if (rowSelected === true || rowSelected === null) {
            someRowsSelected = true;
          }
        }
      });
      const { rowSelection } = state;
      if (
        rowSelection instanceof RowSelectionState &&
        rowSelection.getLazyHiddenRowsCount([])
      ) {
        if (rowSelection.defaultSelection) {
          someRowsSelected = true;
        } else {
          allRowsSelected = false;
        }
      }
      state.allRowsSelected = allRowsSelected;
      state.someRowsSelected = someRowsSelected;
      if (debugId) {
        marker?.end();
        marker = undefined;
      }
    } else {
      if (debugId) {
        marker =
          getMarker(
            debugId,
          ).track.DataSource.label.ComputeSelectionCount.start();
      }
      // the counts cover the rows that multiRowSelectionTarget makes the selection act on
      const selectionCount = state.isTree
        ? state.treeSelectionState?.getSelectionCountFor([])
        : (state.rowSelection as RowSelectionState)!.getSelectionCountFor([]);

      if (selectionCount) {
        state.allRowsSelected = selectionCount.deselectedCount === 0;
        state.someRowsSelected = selectionCount.selectedCount > 0;
      } else {
        // no tree selection state, so nothing is selected
        state.allRowsSelected = state.totalLeafNodesCount === 0;
        state.someRowsSelected = false;
      }
      if (debugId) {
        marker?.end();
        marker = undefined;
      }
    }
  }

  if (__DEV__) {
    (globalThis as any).state = state;
  }

  state.originalDataArrayChanged = originalDataArrayChanged;

  if (originalDataArrayChanged) {
    state.originalDataArrayChangedInfo = {
      timestamp: now,
      mutations: mutations?.size ? mutations : undefined,
      treeMutations: treeMutations?.size ? treeMutations : undefined,
    };
  }

  // Update the RowInfoStore - this will compare old vs new rowInfo at each index
  // and notify subscribers only for changed indices
  state.rowInfoStore.notifyDataArray(rowInfoDataArray, {
    marker: debugId
      ? getMarker(debugId).track.DataSource.label.DiffRowInfoInStore
      : undefined,
    dataSourceState: state,
    previousDataSourceState: previousState,
  });

  if (rootMarker) {
    rootMarker?.track.DataSource.label.PrepareData.end({
      details: [
        shouldFilterAgain ||
        shouldSortAgain ||
        shouldGroupAgain ||
        shouldTreeAgain
          ? {
              name: 'Performed operations',
              value: [
                shouldFilterAgain ? 'filter' : null,
                shouldSortAgain ? 'sort' : null,
                shouldGroupAgain ? 'group' : null,
                shouldTreeAgain ? 'tree' : null,
              ]
                .filter(notNullable)
                .join(', '),
            }
          : null,
        refetchKeyChanged
          ? {
              name: 'Refetch key',
              value: `Old ${previousState.refetchKey} -> New ${state.refetchKey}`,
            }
          : null,
        originalDataArrayChanged
          ? {
              name: 'Original data array changed',
              value: ``,
            }
          : null,
        {
          name: 'Unfiltered data length',
          value: state.originalDataArray.length,
        },
      ].filter(notNullable),
    });
  }

  return state;
}
