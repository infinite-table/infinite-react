// Test-only: builds an export snapshot from plain data, the same way the
// DataSource builds its row array (group() + enhancedFlatten()), with no grid.
import {
  enhancedFlatten,
  group,
  type InfiniteTableRowInfo,
} from '../../../../utils/groupAndPivot';
import { getPivotColumnsAndColumnGroups } from '../../../../utils/groupAndPivot/getPivotColumnsAndColumnGroups';
import { GroupRowsState } from '../../../DataSource/GroupRowsState';
import type { CellSelectionState } from '../../../DataSource/CellSelectionState';
import type {
  DataSourceAggregationReducer,
  DataSourceGroupBy,
} from '../../../DataSource/types';
import type { InfiniteTableComputedColumn } from '../../types/InfiniteTableColumn';
import type {
  InfiniteTableColumnGroup,
  InfiniteTablePropColumnPinning,
} from '../../types/InfiniteTableProps';
import type { ExportSnapshot } from '../snapshot';

export type TestColumn<T> = Partial<InfiniteTableComputedColumn<T>> & {
  id: string;
};

export function makeColumn<T>(
  column: TestColumn<T>,
  index: number,
): InfiniteTableComputedColumn<T> {
  return {
    computedVisible: true,
    computedVisibleIndex: index,
    computedWidth: 100,
    computedDataType: 'string',
    computedPinned: false,
    ...column,
  } as InfiniteTableComputedColumn<T>;
}

export type MakeSnapshotParams<T> = {
  data: T[];
  primaryKey: keyof T;
  columns: TestColumn<T>[];
  groupBy?: DataSourceGroupBy<T>[];
  reducers?: Record<string, DataSourceAggregationReducer<T, any>>;
  /**
   * Group keys of the collapsed groups.
   */
  collapsedGroups?: any[][];
  columnGroups?: Record<string, InfiniteTableColumnGroup>;
  columnGroupVisibility?: Record<string, boolean>;
  columnPinning?: InfiniteTablePropColumnPinning;
  cellSelection?: CellSelectionState;
  isRowSelected?: (data: T) => boolean;
  /**
   * Add a generated group column (single-column strategy) in front.
   */
  groupColumn?: boolean;
  /**
   * Pivot by these fields: the columns are then the group column and the
   * generated pivot columns, and the column groups the pivot groups.
   */
  pivotBy?: { field: keyof T }[];
  pivotGrandTotalColumnPosition?: 'start' | 'end' | false;
  rowStyle?: any;
  cellStyle?: any;
};

export function makeSnapshot<T>(
  params: MakeSnapshotParams<T>,
): ExportSnapshot<T> {
  const { data, primaryKey } = params;
  const toPrimaryKey = (d: T) => d[primaryKey];
  const groupBy = params.groupBy ?? [];
  const reducers = params.reducers
    ? Object.fromEntries(
        Object.entries(params.reducers).map(([key, r]) => [
          key,
          { ...r, id: key },
        ]),
      )
    : undefined;

  let rowInfoArray: InfiniteTableRowInfo<T>[];
  let reducerResults: Record<string, any> | undefined;
  let groupRowsState: GroupRowsState | undefined;
  let pivotResult:
    | ReturnType<typeof getPivotColumnsAndColumnGroups<T, any>>
    | undefined;

  if (groupBy.length) {
    const groupResult = group<T>(
      {
        groupBy: groupBy as any,
        reducers: reducers as any,
        pivot: params.pivotBy as any,
      },
      data,
    );
    pivotResult = params.pivotBy
      ? getPivotColumnsAndColumnGroups<T, any>({
          deepMap: groupResult.topLevelPivotColumns!,
          pivotBy: params.pivotBy as any,
          pivotTotalColumnPosition: 'end',
          pivotGrandTotalColumnPosition:
            params.pivotGrandTotalColumnPosition ?? false,
          reducers: reducers as any,
        })
      : undefined;
    groupRowsState = new GroupRowsState({
      expandedRows: true,
      collapsedRows: params.collapsedGroups ?? [],
    });
    const flat = enhancedFlatten<T>({
      lazyLoad: false,
      groupResult,
      toPrimaryKey: (d) => toPrimaryKey(d),
      groupRowsState,
      reducers: reducers as any,
      generateGroupRows: true,
      isRowSelected: params.isRowSelected
        ? (rowInfo) =>
            rowInfo.isGroupRow ? null : params.isRowSelected!(rowInfo.data as T)
        : undefined,
    });
    rowInfoArray = flat.data;
    reducerResults = groupResult.reducerResults;
  } else {
    rowInfoArray = data.map((d, index) => {
      const id = toPrimaryKey(d);
      return {
        id,
        data: d,
        indexInAll: index,
        isGroupRow: false,
        isTreeNode: false,
        dataSourceHasGrouping: false,
        rowSelected: params.isRowSelected ? params.isRowSelected(d) : false,
        rowDisabled: false,
        selfLoaded: true,
        isCellSelected: (colId: string) =>
          params.cellSelection
            ? params.cellSelection.isCellSelected(id, colId)
            : false,
        hasSelectedCells: () => false,
      } as InfiniteTableRowInfo<T>;
    });
  }

  const userColumns: TestColumn<T>[] = pivotResult
    ? Object.keys(pivotResult.columns).map((id) => ({
        ...(pivotResult!.columns[id] as any),
        id,
      }))
    : params.columns;
  const columns: TestColumn<T>[] =
    params.groupColumn || pivotResult
      ? [
          {
            id: 'group-by',
            groupByForColumn: groupBy as any,
            header: 'Group',
          },
          ...userColumns,
        ]
      : userColumns;

  const computedColumnsMap = new Map<string, InfiniteTableComputedColumn<T>>();
  columns.forEach((c, i) => computedColumnsMap.set(c.id, makeColumn(c, i)));
  const fieldsToColumn = new Map<keyof T, InfiniteTableComputedColumn<T>>();
  computedColumnsMap.forEach((c) => {
    if (c.field !== undefined && !fieldsToColumn.has(c.field)) {
      fieldsToColumn.set(c.field, c);
    }
  });

  return {
    rowInfoArray,
    originalDataArray: data,
    postSortDataArray: data,
    computedColumnsMap,
    computedColumnOrder: columns.map((c) => c.id),
    fieldsToColumn,
    computedColumnGroups:
      (pivotResult?.columnGroups as any) ?? params.columnGroups ?? {},
    columnGroups: params.columnGroups ?? {},
    columnGroupVisibility: params.columnGroupVisibility ?? {},
    columnPinning: params.columnPinning ?? {},
    columnDefaultWidth: 200,
    groupBy: groupBy as any,
    pivotBy: params.pivotBy as any,
    groupRenderStrategy: 'single-column',
    reducers: reducers as any,
    reducerResults,
    showSeparatePivotColumnForSingleAggregation: false,
    groupRowsState: groupRowsState as any,
    sortInfo: null,
    sortMode: 'local',
    filterMode: 'local',
    sortFunction: undefined,
    sortTypes: {} as any,
    isTree: false,
    nodesKey: undefined,
    isLazy: false,
    loading: false,
    toPrimaryKey,
    cellSelection: params.cellSelection ?? null,
    rowSelection: null,
    gridElement: null,
    rowStyle: params.rowStyle,
    cellStyle: params.cellStyle,
    toRaw: (v) => v,
    getUserColumns: () => ({
      map: computedColumnsMap,
      order: columns.map((c) => c.id),
    }),
  };
}
