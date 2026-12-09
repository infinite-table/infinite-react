import type { InfiniteTableRowInfo } from '../../../utils/groupAndPivot';
import type {
  DataSourceState,
  DataSourceSingleSortInfo,
} from '../../DataSource/types';
import type {
  InfiniteTableColumn,
  InfiniteTableComputedColumn,
} from '../types/InfiniteTableColumn';
import type {
  InfiniteTableColumnGroup,
  InfiniteTablePropColumnPinning,
} from '../types/InfiniteTableProps';
import type { InfiniteTableState } from '../types/InfiniteTableState';
import type { InfiniteTableComputedValues } from '../types/InfiniteTableComputedValues';
import { getComputedColumns } from '../utils/getComputedColumns';
import type { ExportContext } from './context';

/**
 * Everything an export reads from the grid, taken in one synchronous step.
 * Nothing is read from live state after it.
 */
export type ExportSnapshot<T> = {
  rowInfoArray: InfiniteTableRowInfo<T>[];
  originalDataArray: T[];
  postSortDataArray: T[] | undefined;

  computedColumnsMap: Map<string, InfiniteTableComputedColumn<T>>;
  computedColumnOrder: string[];
  fieldsToColumn: Map<keyof T, InfiniteTableComputedColumn<T>>;

  computedColumnGroups: Record<string, InfiniteTableColumnGroup>;
  columnGroups: Record<string, InfiniteTableColumnGroup>;
  columnGroupVisibility: Record<string, boolean>;
  columnPinning: InfiniteTablePropColumnPinning;
  columnDefaultWidth: number;
  /**
   * The grid's `locale` prop.
   */
  locale: string | undefined;

  groupBy: DataSourceState<T>['groupBy'];
  pivotBy: DataSourceState<T>['pivotBy'];
  groupRenderStrategy: InfiniteTableState<T>['groupRenderStrategy'];
  reducers: DataSourceState<T>['aggregationReducers'];
  reducerResults: DataSourceState<T>['reducerResults'];
  showSeparatePivotColumnForSingleAggregation: boolean;
  /**
   * The grid's groups, with their aggregations per pivot key.
   */
  groupDeepMap: DataSourceState<T>['groupDeepMap'];
  pivotTotalColumnPosition: 'start' | 'end' | false;
  pivotGrandTotalColumnPosition: 'start' | 'end' | false;
  groupRowsState: DataSourceState<T>['groupRowsState'];
  sortInfo: DataSourceSingleSortInfo<T>[] | null;
  sortMode: 'local' | 'remote';
  filterMode: 'local' | 'remote';
  sortFunction: DataSourceState<T>['sortFunction'];
  sortTypes: DataSourceState<T>['sortTypes'];

  isTree: boolean;
  nodesKey: string | undefined;
  /**
   * Rows or groups are loaded on demand (lazy grouping, live pagination,
   * server-side pivot).
   */
  isLazy: boolean;
  loading: boolean;

  toPrimaryKey: (data: T) => any;
  cellSelection: DataSourceState<T>['cellSelection'];
  rowSelection: DataSourceState<T>['rowSelection'];

  /**
   * The grid's root element, for resolving style values.
   */
  gridElement: HTMLElement | null;

  rowStyle: InfiniteTableState<T>['rowStyle'];
  cellStyle: InfiniteTableState<T>['cellStyle'];

  toRaw: <V>(value: V) => V;

  /**
   * The user's own columns as computed columns, in their own order, for
   * sheets whose rows have no rowInfo of the grid (rows: 'all' / T[] in a
   * grouped or pivoted grid). Computed on first use.
   */
  getUserColumns: () => {
    map: Map<string, InfiniteTableComputedColumn<T>>;
    order: string[];
  };

  /**
   * The column definitions of the `columns` option as computed columns, the
   * same way as the user's own columns. They are hidden, unpinned and have
   * no sizing state, so a width comes from the definition, its column type
   * or `columnDefaultWidth`, never from flex.
   */
  computeColumnDefinitions: (
    columns: Record<string, InfiniteTableColumn<T>>,
  ) => Map<string, InfiniteTableComputedColumn<T>>;
};

type UserColumnsInput<T> = {
  columns: Record<string, InfiniteTableColumn<T>>;
  state: InfiniteTableState<T>;
  dataSourceState: DataSourceState<T>;
};

/**
 * Computes the given columns like the grid computes its own. With
 * `definitions`, the columns are columns the grid doesn't have: none of the
 * grid's order, visibility, pinning or sizing state applies to them.
 */
function computeColumns<T>(input: UserColumnsInput<T>, definitions?: true) {
  const { columns, state, dataSourceState } = input;

  // drop the ids the user's columns don't have, so the column computation
  // doesn't log them as unknown
  const columnOrder = definitions
    ? true
    : Array.isArray(state.columnOrder)
    ? state.columnOrder.filter((id) => columns[id] !== undefined)
    : state.columnOrder;

  let columnVisibility = state.columnVisibility;
  if (definitions) {
    // hidden: a hidden column's width comes from its own sizing alone
    columnVisibility = {};
    for (const id in columns) {
      columnVisibility[id] = false;
    }
  }

  return getComputedColumns<T>({
    columns,
    userColumns: columns,
    bodySize: state.bodySize,
    columnMinWidth: state.columnMinWidth,
    columnMaxWidth: state.columnMaxWidth,
    columnDefaultWidth: state.columnDefaultWidth,
    columnDefaultFlex: state.columnDefaultFlex,
    columnCssEllipsis: state.columnCssEllipsis,
    columnHeaderCssEllipsis: state.columnHeaderCssEllipsis,
    viewportReservedWidth: state.viewportReservedWidth,
    resizableColumns: state.resizableColumns,
    scrollbarWidth: undefined,
    filterValue: dataSourceState.filterValue,
    filterTypes: dataSourceState.filterTypes,
    sortable: state.sortable,
    multiSort: dataSourceState.multiSort,
    sortInfo: dataSourceState.sortInfo ?? undefined,
    pinnedEndMaxWidth: state.pinnedEndMaxWidth,
    pinnedStartMaxWidth: state.pinnedStartMaxWidth,
    draggableColumns: state.draggableColumns,
    columnDefaultDraggable: state.columnDefaultDraggable,
    columnOrder,
    columnPinning: definitions ? {} : state.columnPinning,
    columnDefaultEditable: state.columnDefaultEditable,
    columnDefaultFilterable: state.columnDefaultFilterable,
    columnDefaultGroupable: state.columnDefaultGroupable,
    columnDefaultSortable: state.columnDefaultSortable,
    locale: state.locale,
    editable: state.editable,
    columnSizing: definitions ? {} : state.columnSizing,
    columnTypes: state.columnTypes,
    columnVisibility,
    columnVisibilityAssumeVisible: true,
    groupBy: [],
  } as any);
}

function computeUserColumns<T>(
  input: UserColumnsInput<T>,
  computedFallback: InfiniteTableComputedValues<T>,
) {
  const result = computeColumns(input);

  if (!result) {
    return {
      map: computedFallback.computedColumnsMap,
      order: computedFallback.computedColumnOrder as string[],
    };
  }

  return {
    map: result.computedColumnsMap,
    order: result.computedColumnOrder as string[],
  };
}

export function takeSnapshot<T>(context: ExportContext<T>): ExportSnapshot<T> {
  const state = context.getState();
  const computed = context.getComputed();
  const dataSourceState = context.getDataSourceState();

  const isLazy = !!dataSourceState.lazyLoad || !!dataSourceState.livePagination;

  const userColumnsInput: UserColumnsInput<T> = {
    columns: state.columns,
    state,
    dataSourceState,
  };
  let userColumns:
    | {
        map: Map<string, InfiniteTableComputedColumn<T>>;
        order: string[];
      }
    | undefined;

  return {
    rowInfoArray: dataSourceState.dataArray,
    originalDataArray: dataSourceState.originalDataArray,
    postSortDataArray: dataSourceState.postSortDataArray,

    computedColumnsMap: computed.computedColumnsMap,
    computedColumnOrder: computed.computedColumnOrder as string[],
    fieldsToColumn: computed.fieldsToColumn,

    computedColumnGroups: state.computedColumnGroups ?? {},
    columnGroups: state.columnGroups ?? {},
    columnGroupVisibility: state.columnGroupVisibility ?? {},
    columnPinning: state.columnPinning ?? {},
    columnDefaultWidth: state.columnDefaultWidth,
    locale: state.locale,

    groupBy: dataSourceState.groupBy ?? [],
    pivotBy: dataSourceState.pivotBy,
    groupRenderStrategy: state.groupRenderStrategy,
    reducers: dataSourceState.aggregationReducers,
    reducerResults: dataSourceState.reducerResults,
    showSeparatePivotColumnForSingleAggregation:
      dataSourceState.showSeparatePivotColumnForSingleAggregation,
    groupDeepMap: dataSourceState.groupDeepMap,
    pivotTotalColumnPosition: dataSourceState.pivotTotalColumnPosition ?? 'end',
    pivotGrandTotalColumnPosition:
      dataSourceState.pivotGrandTotalColumnPosition ?? false,
    groupRowsState: dataSourceState.groupRowsState,
    sortInfo: dataSourceState.sortInfo,
    sortMode: dataSourceState.sortMode,
    filterMode: dataSourceState.filterMode,
    sortFunction: dataSourceState.sortFunction,
    sortTypes: dataSourceState.sortTypes,

    isTree: !!dataSourceState.isTree,
    nodesKey: (dataSourceState as any).nodesKey,
    isLazy,
    loading: !!dataSourceState.loading,

    toPrimaryKey: dataSourceState.toPrimaryKey,
    cellSelection: dataSourceState.cellSelection,
    rowSelection: dataSourceState.rowSelection,

    gridElement: state.domRef?.current ?? null,

    rowStyle: state.rowStyle,
    cellStyle: state.cellStyle,

    toRaw: context.toRaw ?? ((v) => v),

    getUserColumns: () => {
      if (!userColumns) {
        userColumns = computeUserColumns(userColumnsInput, computed);
      }
      return userColumns;
    },

    computeColumnDefinitions: (columns) =>
      computeColumns({ ...userColumnsInput, columns }, true)
        ?.computedColumnsMap ?? new Map(),
  };
}
