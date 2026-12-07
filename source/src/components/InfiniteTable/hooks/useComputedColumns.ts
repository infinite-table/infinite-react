import { useMemo } from 'react';

import type {
  DataSourcePropFilterValue,
  DataSourcePropGroupBy,
  DataSourceProps,
  DataSourceSingleSortInfo,
} from '../../DataSource/types';
import type { Size } from '../../types/Size';
import type { InfiniteTableColumn } from '../types';
import type {
  InfiniteTablePropColumnOrder,
  InfiniteTablePropColumnPinning,
  InfiniteTablePropColumnSizing,
  InfiniteTablePropColumnTypes,
  InfiniteTablePropColumnVisibility,
  InfiniteTableProps,
  InfiniteTablePropEditable,
  InfiniteTablePropSortable,
} from '../types/InfiniteTableProps';
import type { GetComputedColumnsResult } from '../utils/getComputedColumns';
import { getComputedColumns } from '../utils/getComputedColumns';

type UseComputedColumnsParam<T> = {
  columns: Record<string, InfiniteTableColumn<T>>;
  userColumns?: Record<string, InfiniteTableColumn<T>>;

  bodySize: Size;
  columnMinWidth?: number;
  columnMaxWidth?: number;
  columnCssEllipsis: boolean;
  columnHeaderCssEllipsis: boolean;
  viewportReservedWidth?: number;

  resizableColumns: boolean | undefined;
  scrollbarWidth: number | undefined;

  pinnedEndMaxWidth?: number;
  pinnedStartMaxWidth?: number;

  columnDefaultWidth?: number;
  columnDefaultFlex?: number;
  sortable?: InfiniteTablePropSortable<T>;
  draggableColumns?: boolean;
  columnDefaultDraggable?: boolean;
  multiSort: boolean;
  sortInfo?: DataSourceSingleSortInfo<T>[];

  filterValue?: DataSourcePropFilterValue<T>;
  filterTypes?: DataSourceProps<T>['filterTypes'];

  groupBy: DataSourcePropGroupBy<T>;

  editable: InfiniteTablePropEditable<T>;
  columnDefaultEditable?: InfiniteTableProps<T>['columnDefaultEditable'];
  columnDefaultFilterable?: InfiniteTableProps<T>['columnDefaultFilterable'];
  columnDefaultGroupable?: InfiniteTableProps<T>['columnDefaultGroupable'];
  columnDefaultSortable?: InfiniteTableProps<T>['columnDefaultSortable'];
  locale?: InfiniteTableProps<T>['locale'];
  columnPinning: InfiniteTablePropColumnPinning;
  columnSizing: InfiniteTablePropColumnSizing;
  columnTypes: InfiniteTablePropColumnTypes<T>;
  columnOrder: InfiniteTablePropColumnOrder;
  columnVisibility: InfiniteTablePropColumnVisibility;
  columnVisibilityAssumeVisible?: boolean;
};

type UseComputedVisibleColumnsResult<T> = {
  renderSelectionCheckBox: boolean;
  columns: UseComputedColumnsParam<T>['columns'];
  fieldsToColumn: GetComputedColumnsResult<T>['fieldsToColumn'];

  computedColumnsMap: GetComputedColumnsResult<T>['computedColumnsMap'];
  computedColumnsMapInInitialOrder: GetComputedColumnsResult<T>['computedColumnsMapInInitialOrder'];
  computedRemainingSpace: GetComputedColumnsResult<T>['computedRemainingSpace'];
  computedUnpinnedOffset: GetComputedColumnsResult<T>['computedUnpinnedOffset'];
  computedPinnedEndOffset: GetComputedColumnsResult<T>['computedPinnedEndOffset'];

  computedPinnedStartColumnsWidth: GetComputedColumnsResult<T>['computedPinnedStartColumnsWidth'];
  computedPinnedEndColumnsWidth: GetComputedColumnsResult<T>['computedPinnedEndColumnsWidth'];
  computedUnpinnedColumnsWidth: GetComputedColumnsResult<T>['computedUnpinnedColumnsWidth'];

  computedPinnedStartColumns: GetComputedColumnsResult<T>['computedPinnedStartColumns'];
  computedPinnedEndColumns: GetComputedColumnsResult<T>['computedPinnedEndColumns'];
  computedUnpinnedColumns: GetComputedColumnsResult<T>['computedUnpinnedColumns'];

  computedVisibleColumns: GetComputedColumnsResult<T>['computedVisibleColumns'];
  computedVisibleColumnsMap: GetComputedColumnsResult<T>['computedVisibleColumnsMap'];
  computedPinnedEndWidth: GetComputedColumnsResult<T>['computedPinnedEndWidth'];
  computedPinnedStartWidth: GetComputedColumnsResult<T>['computedPinnedStartWidth'];

  computedColumnOrder: GetComputedColumnsResult<T>['computedColumnOrder'];
};

export const useComputedColumns = <T extends unknown>({
  columns,
  userColumns,
  bodySize,
  columnMinWidth,
  columnMaxWidth,
  columnDefaultWidth,
  columnDefaultFlex,
  sortable,
  columnCssEllipsis,
  columnHeaderCssEllipsis,
  draggableColumns,
  columnDefaultDraggable,
  sortInfo,
  multiSort,
  filterValue,
  filterTypes,
  columnOrder,
  columnPinning,
  editable,
  columnDefaultEditable,
  columnDefaultFilterable,
  columnDefaultGroupable,
  columnDefaultSortable,
  locale,
  scrollbarWidth,
  columnTypes,
  pinnedEndMaxWidth,
  pinnedStartMaxWidth,
  viewportReservedWidth,
  resizableColumns,
  columnVisibility,
  columnVisibilityAssumeVisible,
  columnSizing,
  groupBy,
}: UseComputedColumnsParam<T>): UseComputedVisibleColumnsResult<T> => {
  // const columnsRenderId = useRerenderOnKeyChange(columns);
  const columnsRenderId = 1;

  const {
    computedRemainingSpace,
    computedColumnOrder,
    computedVisibleColumns,
    computedVisibleColumnsMap,
    computedPinnedStartColumns,
    computedPinnedEndColumns,
    computedUnpinnedColumns,
    computedPinnedStartColumnsWidth,
    computedPinnedEndColumnsWidth,
    computedUnpinnedColumnsWidth,
    computedUnpinnedOffset,
    computedPinnedEndOffset,
    computedPinnedEndWidth,
    computedPinnedStartWidth,
    renderSelectionCheckBox,
    computedColumnsMap,
    computedColumnsMapInInitialOrder,
    fieldsToColumn,
  } = useMemo(() => {
    return getComputedColumns({
      columns,
      userColumns,
      scrollbarWidth,

      bodySize,
      columnMinWidth,
      columnMaxWidth,
      columnDefaultWidth,
      columnDefaultFlex,
      columnCssEllipsis,
      columnHeaderCssEllipsis,
      viewportReservedWidth,
      resizableColumns,

      filterValue,
      filterTypes,

      sortable,
      sortInfo,
      multiSort,
      pinnedEndMaxWidth,
      pinnedStartMaxWidth,

      draggableColumns,
      columnDefaultDraggable,
      columnOrder,

      columnPinning,
      columnDefaultEditable,
      columnDefaultFilterable,
      columnDefaultGroupable,
      columnDefaultSortable,
      locale,
      editable,

      columnSizing,
      columnTypes,

      columnVisibility,
      columnVisibilityAssumeVisible: columnVisibilityAssumeVisible ?? true,

      groupBy,
    });
  }, [
    columns,
    userColumns,

    bodySize.width,
    columnMinWidth,
    columnMaxWidth,
    columnDefaultWidth,

    viewportReservedWidth,
    scrollbarWidth,

    sortable,
    sortInfo,
    multiSort,

    filterValue,
    filterTypes,

    columnOrder,
    columnVisibility,
    columnVisibilityAssumeVisible,
    columnDefaultDraggable,
    draggableColumns,
    resizableColumns,

    pinnedEndMaxWidth,
    pinnedStartMaxWidth,

    columnSizing,
    columnTypes,

    columnPinning,
    columnDefaultEditable,
    columnDefaultFilterable,
    columnDefaultGroupable,
    locale,
    editable,
    groupBy,

    columnsRenderId,
  ]);

  const result: UseComputedVisibleColumnsResult<T> = {
    renderSelectionCheckBox,
    columns,
    computedColumnsMap,
    computedPinnedEndWidth,
    computedPinnedStartWidth,
    computedRemainingSpace,
    computedUnpinnedOffset,
    computedPinnedEndOffset,
    computedPinnedStartColumnsWidth,
    computedPinnedEndColumnsWidth,
    computedUnpinnedColumnsWidth,
    computedPinnedStartColumns,
    computedPinnedEndColumns,
    computedUnpinnedColumns,
    computedVisibleColumns,
    computedVisibleColumnsMap,
    computedColumnOrder,
    computedColumnsMapInInitialOrder,
    fieldsToColumn,
  };

  return result;
};
