import * as React from 'react';

import { multisort, multisortNested } from '../../utils/multisort';
import { buildManagedComponent } from '../hooks/useComponentState';

import { defaultFilterTypes } from './defaultFilterTypes';

import { GroupRowsState } from './GroupRowsState';

import { useDataSourceState } from './publicHooks/useDataSourceState';
import { RowSelectionState } from './RowSelectionState';
import { CellSelectionState } from './CellSelectionState';
import {
  deriveStateFromProps,
  forwardProps,
  initSetupState,
  getInterceptActions,
  onPropChange,
  getMappedCallbacks,
  cleanupDataSource,
} from './state/getInitialState';
import { concludeReducer, filterDataArray } from './state/reducer';
import {
  defaultFilterFunction,
  defaultTreeFilterFunction,
} from './defaultFilterFunction';

// import { DataSourceCmp } from './DataSourceCmp';
import { useDataSourceInternal } from './privateHooks/useDataSource';
import {
  DataSourceComponentActions,
  DataSourceProps,
  DataSourceState,
} from './types';
import { RowDisabledState } from './RowDisabledState';
import { useDataSourceSelector } from './publicHooks/useDataSourceSelector';
import { useMasterRowInfo } from './publicHooks/useDataSourceMasterDetailSelector';
import { useDataSourceApi } from './publicHooks/useDataSourceApi';
import type { ManagedComponentStateContextValue } from '../hooks/useComponentState/types';

type ManagedDataSourceContextValue = ManagedComponentStateContextValue<
  DataSourceState<any>,
  DataSourceComponentActions<any>
>;

/**
 * Typed by hand: the inferred type is printed in full in the type bundle,
 * thousands of lines with the type parameters of the state functions in
 * them, which don't compile for apps with `skipLibCheck: false`.
 */
type UseManagedDataSource = (props: object) => {
  contextValue: ManagedDataSourceContextValue;
  ContextComponent: React.Context<ManagedDataSourceContextValue>;
};

const {
  // ManagedComponentContextProvider: ManagedDataSourceContextProvider,
  useManagedComponent,
} = buildManagedComponent({
  debugName: 'DataSource',
  //@ts-ignore
  initSetupState,
  //@ts-ignore
  forwardProps,
  //@ts-ignore
  concludeReducer,
  //@ts-ignore
  mapPropsToState: deriveStateFromProps,
  //@ts-ignore
  onPropChange,
  //@ts-ignore
  cleanup: cleanupDataSource,
  //@ts-ignore
  interceptActions: getInterceptActions(),
  //@ts-ignore
  mappedCallbacks: getMappedCallbacks(),
});

const useManagedDataSource =
  useManagedComponent as unknown as UseManagedDataSource;

function DataSource<T>(props: DataSourceProps<T>) {
  const { DataSource: DataSourceComponent } = useDataSourceInternal<T>(props);

  return <DataSourceComponent>{props.children ?? null}</DataSourceComponent>;
}

// TODO document this
function useRowInfoReducers() {
  const { rowInfoReducerResults } = useDataSourceSelector((ctx) => {
    return {
      rowInfoReducerResults: ctx.dataSourceState.rowInfoReducerResults,
    };
  });

  return rowInfoReducerResults;
}

export {
  useManagedDataSource,
  useDataSourceSelector,
  useDataSourceState,
  useDataSourceApi,
  DataSource,
  GroupRowsState,
  RowSelectionState,
  CellSelectionState,
  RowDisabledState,
  multisort,
  multisortNested,
  defaultFilterTypes as filterTypes,
  useRowInfoReducers,
  useMasterRowInfo,
  filterDataArray,
  defaultFilterFunction,
  defaultTreeFilterFunction,
};

export * from './types';
