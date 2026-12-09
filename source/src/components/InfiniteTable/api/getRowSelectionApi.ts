import {
  InfiniteTable_RowInfoBase,
  LAZY_ROOT_KEY_FOR_GROUPS,
} from '../../../utils/groupAndPivot';
import { getGroupKeysForDataItem } from '../../../utils/groupAndPivot/getGroupKeysForDataItem';

import type {
  DataSourceComponentActions,
  DataSourceState,
} from '../../DataSource';
import { RowSelectionState } from '../../DataSource/RowSelectionState';

import {
  GetRowSelectionStateConfig,
  RowSelectionStateObject,
} from '../../DataSource/RowSelectionState';
import { devWarning } from '../../../devChecks/devWarning';

type ArrayOfIds = Pick<InfiniteTable_RowInfoBase<any>, 'id'>[];

export type InfiniteTableRowSelectionApi = {
  get allRowsSelected(): boolean;
  isRowSelected(pk: any, groupKeys?: any[]): boolean;
  isRowDeselected(pk: any, groupKeys?: any[]): boolean;

  selectRow(pk: any, groupKeys?: any[]): void;
  deselectRow(pk: any, groupKeys?: any[]): void;
  toggleRowSelection(pk: any, groupKeys?: any[]): void;

  selectGroupRow(groupKeys: any[], children?: ArrayOfIds): void;
  deselectGroupRow(groupKeys: any[], children?: ArrayOfIds): void;
  toggleGroupRowSelection(groupKeys: any[], children?: ArrayOfIds): void;

  getGroupRowSelectionState(groupKeys: any[]): boolean | null;

  getSelectedPrimaryKeys(
    rowSelection?: RowSelectionStateObject,
  ): (string | number)[];
  selectAll(): void;
  deselectAll(): void;
};

export type GetRowSelectionApiParam<T> = {
  getDataSourceState: () => DataSourceState<T>;
  dataSourceActions: {
    rowSelection: DataSourceComponentActions<T>['rowSelection'];
  };
};

export function cloneRowSelection<T>(
  rowSelection: RowSelectionState<T> | RowSelectionStateObject,
  stateOrGetDataSourceState: DataSourceState<T> | (() => DataSourceState<T>),
) {
  return new RowSelectionState<T>(
    rowSelection,
    rowSelectionStateConfigGetter(stateOrGetDataSourceState),
  );
}

export function rowSelectionStateConfigGetter<T>(
  stateOrStateGetter: DataSourceState<T> | (() => DataSourceState<T>),
): GetRowSelectionStateConfig<T> {
  return () => {
    const state =
      typeof stateOrStateGetter === 'function'
        ? stateOrStateGetter()
        : stateOrStateGetter;

    const { originalDataArray, postFilterDataArray } = state;
    const lazyLoad = !!state.lazyLoad;
    const lazyRoot = lazyLoad
      ? state.originalLazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS])
      : undefined;

    return {
      lazyLoad,
      toPrimaryKey: state.toPrimaryKey,
      onlyUsePrimaryKeys: !state.useGroupKeysForMultiRowSelection,
      groupBy: state.groupBy,
      groupDeepMap: state.groupDeepMap,
      indexer: state.indexer,
      totalCount: lazyLoad
        ? originalDataArray?.length ?? 0
        : state.unfilteredCount,
      lazyGroupedRowCount: state.groupBy.length
        ? lazyRoot?.totalChildrenCount
        : undefined,
      lazyUnfilteredCount: state.groupBy.length
        ? lazyRoot?.totalChildrenCountUnfiltered
        : lazyRoot?.totalCountUnfiltered,
      multiRowSelectionTarget: state.multiRowSelectionTarget,
      someRowsFilteredOut:
        !state.lazyLoad &&
        !!originalDataArray &&
        !!postFilterDataArray &&
        postFilterDataArray.length < originalDataArray.length,
      originalDataArray,
      postFilterDataArray,
    };
  };
}

export function getRowSelectionApi<T>(
  param: GetRowSelectionApiParam<T>,
): InfiniteTableRowSelectionApi {
  const {
    // getComputed,
    // getState,
    getDataSourceState,
    // componentActions,
    dataSourceActions,
  } = param;

  const rowSelectionApi = {
    get allRowsSelected() {
      return getDataSourceState().allRowsSelected;
    },

    selectAll() {
      const { rowSelection, selectionMode } = getDataSourceState();

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode is not multi-row';
      }
      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      const rowSelectionState = new RowSelectionState(
        rowSelection as RowSelectionState<string>,
        rowSelectionStateConfigGetter(getDataSourceState),
      );

      rowSelectionState.selectAll();

      dataSourceActions.rowSelection = rowSelectionState;
    },

    deselectAll() {
      const { rowSelection, selectionMode } = getDataSourceState();

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode is not multi-row';
      }
      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      const rowSelectionState = new RowSelectionState(
        rowSelection as RowSelectionState<string>,
        rowSelectionStateConfigGetter(getDataSourceState),
      );

      rowSelectionState.deselectAll();

      dataSourceActions.rowSelection = rowSelectionState;
    },
    isRowSelected(pk: any, groupKeys?: any[]) {
      const { rowSelection, selectionMode, indexer, groupBy } =
        getDataSourceState();

      if (selectionMode === 'single-row') {
        return rowSelection === pk;
      }

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode is not multi-row or single-row';
      }
      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }
      if (!groupKeys) {
        const data = indexer.getDataForPrimaryKey(pk);
        groupKeys = data ? getGroupKeysForDataItem(data, groupBy) : [];
      }

      return rowSelection.isRowSelected(pk, groupKeys);
    },

    isRowDeselected(pk: any, groupKeys?: any[]) {
      return !this.isRowSelected(pk, groupKeys);
    },

    selectRow(pk: any, groupKeys?: any[]) {
      const { rowSelection, selectionMode, indexer, groupBy } =
        getDataSourceState();

      if (selectionMode === 'single-row') {
        dataSourceActions.rowSelection = pk;
        return;
      }

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode is not multi-row or single-row';
      }
      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      if (!groupKeys) {
        const data = indexer.getDataForPrimaryKey(pk);
        groupKeys = data ? getGroupKeysForDataItem(data, groupBy) : [];
      }

      const rowSelectionState = new RowSelectionState(
        rowSelection,
        rowSelectionStateConfigGetter(getDataSourceState),
      );

      rowSelectionState.selectRow(pk, groupKeys);
      dataSourceActions.rowSelection = rowSelectionState;
    },

    deselectRow(pk: any, groupKeys?: any[]) {
      const { selectionMode, rowSelection, indexer, groupBy } =
        getDataSourceState();

      if (selectionMode === 'single-row') {
        dataSourceActions.rowSelection = null;
        return;
      }

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode is not multi-row or single-row';
      }
      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      if (selectionMode === 'multi-row') {
        if (!groupKeys) {
          const data = indexer.getDataForPrimaryKey(pk);
          groupKeys = data ? getGroupKeysForDataItem(data, groupBy) : [];
        }

        const rowSelectionState = new RowSelectionState(
          rowSelection,
          rowSelectionStateConfigGetter(getDataSourceState),
        );

        rowSelectionState.deselectRow(pk, groupKeys);

        dataSourceActions.rowSelection = rowSelectionState;
      }
    },
    toggleRowSelection(pk: any, groupKeys?: any[]) {
      if (this.isRowSelected(pk, groupKeys)) {
        this.deselectRow(pk, groupKeys);
      } else {
        this.selectRow(pk, groupKeys);
      }
    },

    selectGroupRow(groupKeys: any[]) {
      const { selectionMode, rowSelection, groupBy } = getDataSourceState();

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode should be "multi-row"';
      }
      if (!groupBy) {
        throw 'No grouping specified';
      }

      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      const rowSelectionState = new RowSelectionState(
        rowSelection,
        rowSelectionStateConfigGetter(getDataSourceState),
      );

      rowSelectionState.selectGroupRow(groupKeys);

      dataSourceActions.rowSelection = rowSelectionState;
    },

    deselectGroupRow(groupKeys: any[]) {
      const { selectionMode, rowSelection, groupBy } = getDataSourceState();

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode should be "multi-row"';
      }
      if (!groupBy) {
        throw 'No grouping specified';
      }

      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      const rowSelectionState = new RowSelectionState(
        rowSelection,
        rowSelectionStateConfigGetter(getDataSourceState),
      );

      rowSelectionState.deselectGroupRow(groupKeys);

      dataSourceActions.rowSelection = rowSelectionState;
    },

    toggleGroupRowSelection(groupKeys: any[]) {
      const { selectionMode, rowSelection, groupBy } = getDataSourceState();

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode should be "multi-row"';
      }
      if (!groupBy) {
        throw 'No grouping specified';
      }

      if (!(rowSelection instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      const rowSelectionState = new RowSelectionState(
        rowSelection,
        rowSelectionStateConfigGetter(getDataSourceState),
      );

      rowSelectionState.toggleGroupRowSelection(groupKeys);

      dataSourceActions.rowSelection = rowSelectionState;
    },

    getGroupRowSelectionState(
      groupKeys: any[],
      rowSelection?: RowSelectionStateObject | RowSelectionState,
    ) {
      const state = getDataSourceState();
      const { selectionMode, groupBy } = state;

      const rowSelectionState = rowSelection
        ? new RowSelectionState(
            rowSelection,
            rowSelectionStateConfigGetter(state),
          )
        : (state.rowSelection as RowSelectionState);

      if (selectionMode !== 'multi-row') {
        throw 'Selection mode should be "multi-row"';
      }
      if (!groupBy) {
        throw 'No grouping specified';
      }

      if (!(rowSelectionState instanceof RowSelectionState)) {
        throw 'Invalid row selection';
      }

      return rowSelectionState.getGroupRowSelectionState(groupKeys);
    },

    getSelectedPrimaryKeys: (
      rowSelection?: RowSelectionStateObject | RowSelectionState,
    ) => {
      const state = getDataSourceState();
      const rowSelectionState = rowSelection
        ? new RowSelectionState(
            rowSelection,
            rowSelectionStateConfigGetter(state),
          )
        : (state.rowSelection as RowSelectionState);

      const selected: (string | number)[] = [];

      if (__DEV_CHECKS__ && state.lazyLoad) {
        devWarning({
          code: 'API002',
          message: `"getSelectedPrimaryKeys" was called for a lazy-loaded DataSource: it can only return the keys of the rows that are loaded, which aren't all of them.
Read the row selection itself instead ("rowSelection", or "getState().rowSelection" of the DataSource api): it has the selected and deselected keys and groups.`,
          about: 'getSelectedPrimaryKeys',
        });
      }

      // we can't iterate over state.dataArray as that has collapsed rows
      // and wont reflect all the rows in the dataset
      state.originalDataArray.forEach((data) => {
        const id = state.toPrimaryKey(data);
        if (rowSelectionState.isRowSelected(id)) {
          selected.push(id);
        }
      });

      return selected;
    },
  };

  if (__DEV__) {
    (globalThis as any).rowSelectionApi = rowSelectionApi;
  }
  return rowSelectionApi;
}
