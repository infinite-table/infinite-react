import { err } from '../../../utils/debugLoggers';
import { DataSourceProps } from '../../DataSource';
import { defaultFilterTypes } from '../../DataSource/defaultFilterTypes';
import type {
  DataSourceFilterValueItem,
  DataSourcePropFilterValue,
  DataSourcePropGroupBy,
  DataSourceSingleSortInfo,
} from '../../DataSource/types';
import { computeFlex } from '../../flexbox';
import type { Size } from '../../types/Size';
import { getScrollbarWidth } from '../../utils/getScrollbarWidth';
import { isGroupColumnSortable } from '../api/getColumnApi';
import type {
  InfiniteTableColumn,
  InfiniteTableColumnSortable,
  InfiniteTableComputedColumn,
  InfiniteTableGeneratedGroupColumn,
  RequireAtLeastOne,
} from '../types/InfiniteTableColumn';
import type {
  InfiniteTableColumnPinnedValues,
  InfiniteTableColumnSizingOptions,
  InfiniteTableColumnType,
  InfiniteTablePropColumnOrder,
  InfiniteTablePropColumnOrderNormalized,
  InfiniteTablePropColumnPinning,
  InfiniteTablePropColumnSizing,
  InfiniteTablePropColumnTypes,
  InfiniteTablePropColumnVisibility,
  InfiniteTableProps,
  InfiniteTablePropEditable,
  InfiniteTablePropSortable,
} from '../types/InfiniteTableProps';

import { adjustColumnOrderForPinning } from './adjustColumnOrderForPinning';
import { assignNonNull } from './assignFiltered';
import { checkColumnsHaveContent } from '../../../devChecks/columnChecks';
import { getColumnComputedType } from './getColumnComputedType';
import {
  getColumnValueFormatFn,
  resolveColumnValueFormat,
} from './columnValueFormat';

export const DEFAULT_SORTABLE = true;
export const DEFAULT_RESIZABLE = true;
export const DEFAULT_DRAGGABLE = true;
export const DEFAULT_DATA_TYPE = 'string';
export const UNKNOWN_SORT_TYPE = 'unknown';
export const DEFAULT_SORT_TYPE = DEFAULT_DATA_TYPE;

const logError = err('getComputedVisibleColumns');

export type SortInfoMap<T> = {
  [key: string]: {
    sortInfo: DataSourceSingleSortInfo<T>;
    index: number;
  };
};

const isColumnVisible = (
  columnVisibility: InfiniteTablePropColumnVisibility,
  _columnVisibilityAssumeVisible: boolean,

  colId: string,
) => {
  // if (_columnVisibilityAssumeVisible) {
  return columnVisibility[colId] !== false;
  // }

  // return columnVisibility.get(colId) === true;
};

export const getComputedPinned = (
  colId: string,
  columnPinning: InfiniteTablePropColumnPinning,
): InfiniteTableColumnPinnedValues => {
  if (!columnPinning) {
    return false;
  }
  const pinned = columnPinning[colId];
  const computedPinned: InfiniteTableColumnPinnedValues =
    pinned === 'start' || pinned === true
      ? 'start'
      : pinned === 'end'
      ? 'end'
      : false;

  return computedPinned;
};

export type GetComputedColumnsResult<T> = {
  renderSelectionCheckBox: boolean;
  computedRemainingSpace: number;
  computedPinnedStartColumnsWidth: number;
  computedPinnedStartWidth: number;
  computedPinnedEndColumnsWidth: number;
  computedPinnedEndWidth: number;
  computedUnpinnedColumnsWidth: number;

  computedColumnsMap: Map<string, InfiniteTableComputedColumn<T>>;
  computedColumnsMapInInitialOrder: Map<string, InfiniteTableComputedColumn<T>>;

  columnMinWidth?: number;
  columnMaxWidth?: number;
  columnDefaultWidth?: number;

  computedPinnedStartColumns: InfiniteTableComputedColumn<T>[];
  computedPinnedEndColumns: InfiniteTableComputedColumn<T>[];
  computedUnpinnedColumns: InfiniteTableComputedColumn<T>[];

  computedColumnOrder: InfiniteTablePropColumnOrderNormalized;

  computedUnpinnedOffset: number;
  computedPinnedEndOffset: number;

  computedVisibleColumns: InfiniteTableComputedColumn<T>[];
  computedVisibleColumnsMap: Map<string, InfiniteTableComputedColumn<T>>;
  fieldsToColumn: Map<keyof T, InfiniteTableComputedColumn<T>>;
};

export function findColumnForField<T>(
  columns: Record<string, InfiniteTableColumn<T>> | undefined,
  field: string,
): InfiniteTableColumn<T> | undefined {
  if (!columns) {
    return undefined;
  }
  if (columns[field]) {
    return columns[field];
  }
  return Object.values(columns).find((col) => col.field === field);
}

function getSortTypeFromUserColumn<T>(
  column: InfiniteTableColumn<T>,
  columnTypes: InfiniteTablePropColumnTypes<T>,
): string | string[] {
  const colType = getColumnComputedType(column, columnTypes);
  if (column.sortType) {
    return column.sortType;
  }
  if (colType.sortType) {
    return colType.sortType;
  }
  if (typeof column.type === 'string') {
    return column.type;
  }
  return DEFAULT_DATA_TYPE;
}

function getSortTypeForGroupByFromUserColumns<T>(
  groupByForColumn: DataSourcePropGroupBy<T>[number] | DataSourcePropGroupBy<T>,
  userColumns: Record<string, InfiniteTableColumn<T>> | undefined,
  columnTypes: InfiniteTablePropColumnTypes<T>,
): string | string[] {
  const list = Array.isArray(groupByForColumn)
    ? groupByForColumn
    : groupByForColumn
    ? [groupByForColumn]
    : [];

  const types = list.flatMap((groupBy) => {
    const field = (groupBy.field ?? groupBy.groupField) as string | undefined;
    if (!field) {
      return [UNKNOWN_SORT_TYPE];
    }
    const userCol = findColumnForField(userColumns, field);
    if (!userCol) {
      return [UNKNOWN_SORT_TYPE];
    }
    const sortType = getSortTypeFromUserColumn(userCol, columnTypes);
    return Array.isArray(sortType) ? sortType : [sortType];
  });

  if (types.every((type) => type === UNKNOWN_SORT_TYPE)) {
    return UNKNOWN_SORT_TYPE;
  }

  return types.length === 1 ? types[0] : types;
}

/**
 * The single rule for a column's `computedSortable`. Used by the main loop
 * and, for pivot group columns, on user columns that are not rendered.
 */
export function getColumnComputedSortable<T>(
  column: InfiniteTableColumn<T>,
  options: {
    colType: InfiniteTableColumnType<T>;
    sortable?: InfiniteTablePropSortable<T>;
    columnDefaultSortable?: boolean;
  },
): InfiniteTableColumnSortable<T> {
  const { colType, sortable, columnDefaultSortable } = options;

  let sortableColumnOrType = column.defaultSortable ?? colType.defaultSortable;

  const isGroupColumn = !!(column as InfiniteTableGeneratedGroupColumn<T>)
    .groupByForColumn;

  if (sortableColumnOrType == null && !isGroupColumn) {
    const field = column.field ?? colType.field;
    const valueGetter = column.valueGetter ?? colType.valueGetter;
    //not explicitly set, so if no field or valueGetter defined, we'll make this unsortable
    if (field == null && valueGetter == null) {
      sortableColumnOrType = false;
    }
  }

  return (
    sortable ??
    sortableColumnOrType ??
    columnDefaultSortable ??
    DEFAULT_SORTABLE
  );
}

type GetComputedVisibleColumnsParam<T> = {
  columns: Record<string, InfiniteTableColumn<T>>;
  /**
   * The user-provided `columns` prop. When grouping/pivoting, `columns` is the
   * generated set — this still has the original field-bound columns so group
   * columns can inherit sort type.
   */
  userColumns?: Record<string, InfiniteTableColumn<T>>;

  bodySize: Size;
  columnMinWidth?: number;
  columnMaxWidth?: number;
  pinnedStartMaxWidth?: number;
  pinnedEndMaxWidth?: number;
  columnDefaultWidth?: number;
  columnDefaultFlex?: number;
  viewportReservedWidth?: number;
  resizableColumns: boolean | undefined;

  columnCssEllipsis: boolean;
  columnHeaderCssEllipsis: boolean;

  scrollbarWidth: number | undefined;

  filterValue?: DataSourcePropFilterValue<T>;
  filterTypes?: DataSourceProps<T>['filterTypes'];

  sortable?: InfiniteTablePropSortable<T>;
  multiSort: boolean;
  sortInfo?: DataSourceSingleSortInfo<T>[];

  draggableColumns?: boolean;
  columnOrder: InfiniteTablePropColumnOrder;
  columnPinning: InfiniteTablePropColumnPinning;
  editable: InfiniteTablePropEditable<T>;
  columnDefaultEditable: InfiniteTableProps<T>['columnDefaultEditable'];
  columnDefaultFilterable: InfiniteTableProps<T>['columnDefaultFilterable'];
  columnDefaultGroupable: InfiniteTableProps<T>['columnDefaultGroupable'];
  columnDefaultSortable: InfiniteTableProps<T>['columnDefaultSortable'];
  locale?: InfiniteTableProps<T>['locale'];
  columnDefaultDraggable: InfiniteTableProps<T>['columnDefaultDraggable'];
  columnSizing: InfiniteTablePropColumnSizing;
  columnTypes: InfiniteTablePropColumnTypes<T>;
  columnVisibility: InfiniteTablePropColumnVisibility;
  columnVisibilityAssumeVisible: boolean;

  groupBy: DataSourcePropGroupBy<T>;
};

export const getComputedColumns = <T extends unknown>({
  columns,
  userColumns,

  bodySize,
  columnMinWidth,
  columnMaxWidth,
  columnDefaultWidth,
  columnDefaultFlex,
  scrollbarWidth,
  columnCssEllipsis,
  columnHeaderCssEllipsis,
  pinnedStartMaxWidth,
  pinnedEndMaxWidth,
  filterValue,
  sortable,
  sortInfo,

  multiSort,
  filterTypes = defaultFilterTypes,

  viewportReservedWidth,
  resizableColumns,

  draggableColumns,
  columnDefaultDraggable,
  columnOrder,
  columnPinning,
  editable,
  columnDefaultEditable,
  columnDefaultFilterable,
  columnDefaultGroupable,
  columnDefaultSortable,
  locale,
  columnSizing,
  columnTypes,
  columnVisibility,
  columnVisibilityAssumeVisible,
  groupBy,
}: GetComputedVisibleColumnsParam<T>): GetComputedColumnsResult<T> => {
  let computedOffset = 0;

  const groupByFields: Record<string, number> = {};
  groupBy.forEach((group, index) => {
    if (group.field) {
      groupByFields[group.field as string] = index;
    }
  });

  const filterValueRecord = (filterValue || []).reduce(
    (acc, filterValueItem) => {
      const { id, field } = filterValueItem;

      if (field) {
        acc[field as string] = filterValueItem;
      }
      if (id) {
        acc[id] = filterValueItem;
      }
      return acc;
    },
    {} as Record<string, DataSourceFilterValueItem<T>>,
  );

  const normalizedColumnOrder = adjustColumnOrderForPinning(
    columnOrder === true ? Object.keys(columns) : columnOrder,
    columnPinning,
  );

  const visibleColumnOrder = normalizedColumnOrder.filter((colId) => {
    const col = columns[colId];
    if (!col) {
      logError(
        `Column with id "${colId}" specified in columnOrder array cannot be found in the columns map.`,
      );
      return false;
    }

    const result = isColumnVisible(
      columnVisibility,
      columnVisibilityAssumeVisible,
      colId,
    );

    return result;
  });

  const columnIdsToVisibleIndex: Map<string, number> = new Map();

  const visibleColumnsArray: InfiniteTableColumn<T>[] = visibleColumnOrder.map(
    (columnId, index) => {
      const col = columns[columnId]!;

      columnIdsToVisibleIndex.set(columnId, index);

      return col;
    },
  );

  const sortedMap = (sortInfo ?? []).reduce(
    (acc: SortInfoMap<T>, info: DataSourceSingleSortInfo<T>, index) => {
      if (info.id) {
        acc[info.id] = { sortInfo: info, index };
      } else if (info.field) {
        acc[info.field as unknown as keyof SortInfoMap<T>] = {
          sortInfo: info,
          index,
        };
      }
      return acc;
    },
    {} as SortInfoMap<T>,
  );

  type ColSizeOptions = {
    flex?: number;
    size?: number;
    minSize?: number;
    maxSize?: number;
  };

  function getColSize(
    colId: string,
  ): RequireAtLeastOne<ColSizeOptions, 'flex' | 'size'> {
    const column = columns[colId];
    const colType = getColumnComputedType(column!, columnTypes);
    const colTypeSizing: InfiniteTableColumnSizingOptions = {
      minWidth: colType?.minWidth,
      maxWidth: colType?.maxWidth,
      width: colType?.defaultWidth,
      flex: colType?.defaultFlex,
    };
    const colDefaultSizing: InfiniteTableColumnSizingOptions = {
      width: column?.defaultWidth,
      flex: column?.defaultFlex,
      minWidth: column?.minWidth,
      maxWidth: column?.maxWidth,
    };
    const colSizingFromProp = columnSizing[colId];

    // `columnSizing` is the actual sizing, `defaultWidth`/`defaultFlex` are
    // just defaults - so when the sizing says `width` (and no flex), the
    // column's default flex must not survive the merge and win over it
    // (this is how a flex column ends up with a fixed width after a resize
    // when there is no space to flex into). Same for `flex` vs default width.
    if (colSizingFromProp?.width != null && colSizingFromProp.flex == null) {
      delete colDefaultSizing.flex;
    }
    if (colSizingFromProp?.flex != null && colSizingFromProp.width == null) {
      delete colDefaultSizing.width;
    }

    let colSizing = assignNonNull(colDefaultSizing, colSizingFromProp);

    // if colSizing has width
    if (colSizing.width != null) {
      // it should ignore coltype flex
      delete colTypeSizing.flex;
    }

    // or if it has flex
    if (colSizing.flex != null) {
      // it should ignore coltype width
      delete colTypeSizing.width;
    }

    colSizing = assignNonNull(colTypeSizing, colSizing);

    let colFlex: number | undefined = colSizing.flex ?? undefined;
    const colMinWidth =
      colSizing.minWidth ?? column?.minWidth ?? columnMinWidth;
    const colMaxWidth =
      colSizing.maxWidth ?? column?.maxWidth ?? columnMaxWidth;

    let size =
      colFlex != undefined
        ? undefined
        : colSizing.width ??
          (columnDefaultFlex ? undefined : columnDefaultWidth);

    if (!size && colFlex == undefined) {
      if (columnDefaultFlex) {
        colFlex = columnDefaultFlex;
      } else {
        size = colMinWidth;
      }
    }

    return {
      size,
      flex: colFlex!,
      minSize: colMinWidth,
      maxSize: colMaxWidth,
    };
  }

  const flexResult = computeFlex({
    availableSize: Math.max(
      bodySize.width -
        (viewportReservedWidth ?? 0) -
        // see #scrollbarverticaltag
        (scrollbarWidth ?? getScrollbarWidth()),
      0,
    ),

    maxSize: columnMaxWidth,
    minSize: columnMinWidth,
    items: visibleColumnOrder.map(getColSize),
  });

  const { computedSizes, flexSizes, minSizes, maxSizes } = flexResult;

  const computedPinnedStartColumns: InfiniteTableComputedColumn<T>[] = [];
  const computedPinnedEndColumns: InfiniteTableComputedColumn<T>[] = [];
  const computedUnpinnedColumns: InfiniteTableComputedColumn<T>[] = [];

  const computedVisibleColumns: InfiniteTableComputedColumn<T>[] = [];
  computedVisibleColumns.length = visibleColumnOrder.length;

  const computedVisibleColumnsMap: Map<
    string,
    InfiniteTableComputedColumn<T>
  > = new Map();

  const computedColumnsMap: Map<
    string,
    InfiniteTableComputedColumn<T>
  > = new Map();

  let computedUnpinnedColumnsWidth = 0;
  let computedPinnedStartColumnsWidth = 0;
  let computedPinnedEndColumnsWidth = 0;
  let prevPinned: InfiniteTableColumnPinnedValues | null = null;

  const computedPinnedArray: InfiniteTableColumnPinnedValues[] = [];

  let totalPinnedStartWidth = 0;
  let totalUnpinnedWidth = 0;
  let totalPinnedEndWidth = 0;

  visibleColumnsArray.forEach((_c, i) => {
    const id = visibleColumnOrder[i];
    const computedWidth = computedSizes[i];

    const pinned = (computedPinnedArray[i] = getComputedPinned(
      id,
      columnPinning,
    ));
    if (pinned === 'start') {
      totalPinnedStartWidth += computedWidth;
    } else if (pinned === 'end') {
      totalPinnedEndWidth += computedWidth;
    } else {
      totalUnpinnedWidth += computedWidth;
    }
  });

  const firstPinnedEndAbsoluteOffset = bodySize.width - totalPinnedEndWidth;

  const groupColumns: InfiniteTableComputedColumn<T>[] = [];

  const orderedColumns: Map<string, InfiniteTableColumn<T>> = new Map();
  visibleColumnOrder.forEach((id, index) => {
    const c = visibleColumnsArray[index];
    orderedColumns.set(id, c);
  });

  const columnIdsInitialColumnOrder: string[] = [];

  Object.keys(columns).forEach((key) => {
    const c = columns[key];
    columnIdsInitialColumnOrder.push(key);
    if (!orderedColumns.has(key)) {
      orderedColumns.set(key, c);
    }
  });

  const fieldsToColumn: Map<
    keyof T,
    InfiniteTableComputedColumn<T>
  > = new Map();

  // we need to loop over this in the visibility order
  // as we calculate computedOffset based on previous item
  // and also have a  reference
  orderedColumns.forEach((c, id) => {
    let theComputedVisibleIndex = columnIdsToVisibleIndex.get(id);

    if (theComputedVisibleIndex == undefined) {
      theComputedVisibleIndex = -1;
    }
    const computedVisible = theComputedVisibleIndex != -1;

    const nextColumnId = visibleColumnOrder[theComputedVisibleIndex + 1];

    const colType = getColumnComputedType(c, columnTypes);

    const computedVisibleIndex = theComputedVisibleIndex;

    const sortingInfo = sortedMap[id as string]
      ? sortedMap[id as string]
      : c.field
      ? sortedMap[c.field as string] ?? null
      : null;

    const computedSortInfo = sortingInfo?.sortInfo ?? null;
    const computedSorted = !!computedSortInfo;
    const computedSortedAsc = computedSorted && computedSortInfo!.dir === 1;
    const computedSortedDesc = computedSorted && !computedSortedAsc;
    const computedSortIndex = sortingInfo?.index ?? -1;

    const colSizeForNonVisibleColumn: ColSizeOptions = computedVisible
      ? {}
      : getColSize(id);

    const computedWidth = computedVisible
      ? computedSizes[theComputedVisibleIndex]
      : colSizeForNonVisibleColumn.size || 0;
    const computedFlex = computedVisible
      ? flexSizes[theComputedVisibleIndex] || null
      : null;

    const computedMinWidth = computedVisible
      ? minSizes[theComputedVisibleIndex] || 0
      : colSizeForNonVisibleColumn.minSize || 0;

    const computedMaxWidth = computedVisible
      ? maxSizes[theComputedVisibleIndex] || 10_000
      : colSizeForNonVisibleColumn.maxSize || 10_000;

    // const computedComp;

    // const pinned = columnPinning.get(id);
    const computedPinned = computedVisible
      ? getComputedPinned(id, columnPinning)
      : false;

    const computedLast = computedVisible
      ? theComputedVisibleIndex === visibleColumnOrder.length - 1
      : false;
    let computedVisibleIndexInCategory = computedVisibleIndex;
    const computedPinningOffset = computedVisible
      ? computedPinned === 'start'
        ? computedPinnedStartColumnsWidth
        : computedPinned === 'end'
        ? computedPinnedEndColumnsWidth
        : computedOffset - computedPinnedStartColumnsWidth
      : 0;

    if (computedPinned == 'start') {
      computedVisibleIndexInCategory = computedVisible
        ? computedVisibleIndex
        : -1;
    } else if (computedPinned === 'end') {
      computedVisibleIndexInCategory = computedVisible
        ? computedVisibleIndex -
          (computedPinnedStartColumns.length + computedUnpinnedColumns.length)
        : -1;
    } else {
      computedVisibleIndexInCategory = computedVisible
        ? computedVisibleIndex - computedPinnedStartColumns.length
        : -1;
    }

    const computedAbsoluteOffset = computedVisible
      ? computedPinned === 'start' || computedPinned === false
        ? computedOffset
        : firstPinnedEndAbsoluteOffset + computedPinnedEndColumnsWidth
      : -1;

    const computedFirstInCategory = computedVisible
      ? computedPinned !== prevPinned
      : false;
    const computedLastInCategory = computedVisible
      ? computedLast ||
        computedPinned !== getComputedPinned(nextColumnId, columnPinning)
      : false;

    const cssEllipsis =
      c.cssEllipsis ?? colType.cssEllipsis ?? columnCssEllipsis;

    const headerCssEllipsis =
      c.headerCssEllipsis ??
      colType.cssEllipsis ??
      c.cssEllipsis ??
      colType.headerCssEllipsis ??
      columnHeaderCssEllipsis ??
      cssEllipsis;

    const computedFilterValue = computedVisible
      ? filterValueRecord[id] ||
        c.field ||
        (c as InfiniteTableComputedColumn<T>).groupByForColumn
        ? filterValueRecord[id] ||
          filterValueRecord[
            (c.field ||
              (c as InfiniteTableComputedColumn<T>).groupByForColumn) as string
          ] ||
          null
        : null
      : null;
    const computedFilterable =
      c.defaultFilterable ??
      colType.defaultFilterable ??
      columnDefaultFilterable ??
      true;

    const computedEditable =
      editable ??
      c.defaultEditable ??
      colType.defaultEditable ??
      columnDefaultEditable ??
      false;

    const computedDataType =
      c.dataType ||
      colType.dataType ||
      (Array.isArray(c.type) ? c.type[0] : c.type) ||
      DEFAULT_DATA_TYPE;

    const computedSortType = c.sortType || colType.sortType || computedDataType;
    const computedFilterType =
      c.filterType || colType.filterType || computedDataType;

    let computedFiltered = false;

    if (computedFilterValue != null && !computedFilterValue.disabled) {
      const foundFilterType = filterTypes[computedFilterType];

      if (
        foundFilterType &&
        (!foundFilterType.emptyValues ||
          !foundFilterType.emptyValues.includes(
            computedFilterValue.filter.value,
          ))
      ) {
        computedFiltered = true;
      }
    }

    const field = c.field ?? colType.field;
    const valueGetter = c.valueGetter ?? colType.valueGetter;

    let computedGroupable =
      c.defaultGroupable ??
      colType.defaultGroupable ??
      columnDefaultGroupable ??
      !!field;

    if (!field) {
      computedGroupable = false;
    }

    if ((c as InfiniteTableGeneratedGroupColumn<T>).groupByForColumn) {
      computedGroupable = false;
    }

    const computedGroupedBy = field
      ? groupByFields[field as string] !== undefined
      : false;
    const computedGroupedByIndex = computedGroupedBy
      ? groupByFields[field as string]
      : undefined;

    const computedSortable = getColumnComputedSortable(c, {
      colType,
      sortable,
      columnDefaultSortable,
    });

    const computedResizable =
      c.resizable ?? colType.resizable ?? resizableColumns ?? DEFAULT_RESIZABLE;

    const valueFormat = resolveColumnValueFormat(c, colType, id as string);
    const valueFormatFn =
      typeof valueFormat === 'function' ? valueFormat : undefined;

    const result: InfiniteTableComputedColumn<T> = {
      colType,
      align: colType.align,
      headerAlign: colType.headerAlign,
      computedVisible,
      verticalAlign: colType.verticalAlign,
      defaultHiddenWhenGroupedBy: colType.defaultHiddenWhenGroupedBy,
      valueGetter,
      exportValueFormat: colType.exportValueFormat,
      exportNumberFormat: colType.exportNumberFormat,
      exportStyle: colType.exportStyle,
      renderValue: colType.renderValue,
      render: colType.render,
      style: colType.style,
      className: colType.className,
      contentFocusable: colType.contentFocusable,

      renderMenuIcon: colType.renderMenuIcon,
      renderSortIcon: colType.renderSortIcon,
      renderRowDetailIcon: colType.renderRowDetailIcon,
      renderSelectionCheckBox: colType.renderSelectionCheckBox,
      renderHeaderSelectionCheckBox: colType.renderHeaderSelectionCheckBox,
      headerStyle: colType.headerStyle,
      headerClassName: colType.headerClassName,

      columnGroup: colType.columnGroup,
      getValueToEdit: colType.getValueToEdit,
      getValueToPersist: colType.getValueToPersist,
      shouldAcceptEdit: colType.shouldAcceptEdit,
      field,
      ...c,
      components: {
        ...colType.components,
        ...c.components,
      },
      // the format of the column, whichever prop and level it came from
      valueFormat,
      // deprecated: the function form, for code that still reads it
      valueFormatter: valueFormatFn,
      computedValueFormatFn: getColumnValueFormatFn(valueFormat, {
        locale,
        dataType: computedDataType,
      }),
      computedResizable,
      computedMinWidth,
      computedMaxWidth,
      computedFlex,
      computedDataType,
      computedEditable,
      computedSortType,
      computedFilterType,
      cssEllipsis,
      headerCssEllipsis,
      computedFilterValue,
      computedFiltered,
      computedFilterable,
      computedGroupable,
      computedGroupedBy,
      computedGroupedByIndex,
      computedWidth,
      computedAbsoluteOffset,
      computedPinningOffset,
      computedVisibleIndexInCategory,
      computedOffset,
      computedSortable,
      computedSortInfo,
      computedSortIndex,
      computedMultiSort: multiSort,
      computedSorted,
      computedSortedAsc,
      computedSortedDesc,
      computedVisibleIndex,
      computedPinned,
      computedDraggable:
        draggableColumns ??
        c.defaultDraggable ??
        columnDefaultDraggable ??
        DEFAULT_DRAGGABLE,
      computedFirstInCategory,
      computedLastInCategory,
      computedFirst: theComputedVisibleIndex === 0,
      computedLast,
      id: id as string,
      header: c.header ?? colType.header ?? c.name ?? c.field,
    };

    if (computedVisible) {
      computedOffset += computedWidth;
      computedVisibleColumnsMap.set(result.id, result);
      computedVisibleColumns[theComputedVisibleIndex] = result;

      if (computedPinned === 'start') {
        computedPinnedStartColumns.push(result);
        computedPinnedStartColumnsWidth += result.computedWidth;
      }
      if (computedPinned === 'end') {
        computedPinnedEndColumns.push(result);
        computedPinnedEndColumnsWidth += result.computedWidth;
      }
      if (!computedPinned) {
        computedUnpinnedColumns.push(result);
        computedUnpinnedColumnsWidth += result.computedWidth;
      }

      prevPinned = computedPinned;
    }
    if (result.groupByForColumn) {
      result.computedSortType =
        c.sortType ||
        colType.sortType ||
        getSortTypeForGroupByFromUserColumns(
          result.groupByForColumn,
          userColumns,
          columnTypes,
        );
      groupColumns.push(result);
    }
    computedColumnsMap.set(result.id, result);

    if (
      result.field &&
      // for now, do not include group columns
      !result.groupByForColumn &&
      !fieldsToColumn.has(result.field)
    ) {
      fieldsToColumn.set(result.field, result);
    }
  });

  groupColumns.forEach((col) => {
    col.computedSortable = isGroupColumnSortable(col, {
      fieldsToColumn,
      userColumns,
      columnTypes,
      sortable,
      columnDefaultSortable,
    });
  });

  const computedColumnsMapInInitialOrder = new Map<
    string,
    InfiniteTableComputedColumn<T>
  >();
  columnIdsInitialColumnOrder.forEach((id) => {
    const col = computedColumnsMap.get(id);
    if (col) {
      computedColumnsMapInInitialOrder.set(id, col);
    }
  });

  computedColumnsMap.forEach((col) => {
    if (!computedColumnsMapInInitialOrder.has(col.id)) {
      computedColumnsMapInInitialOrder.set(col.id, col);
    }
  });

  const computedPinnedStartWidth =
    pinnedStartMaxWidth != null
      ? Math.min(pinnedStartMaxWidth, computedPinnedStartColumnsWidth)
      : computedPinnedStartColumnsWidth;
  const computedPinnedEndWidth =
    pinnedEndMaxWidth != null
      ? Math.min(pinnedEndMaxWidth, computedPinnedEndColumnsWidth)
      : computedPinnedEndColumnsWidth;

  const result: GetComputedColumnsResult<T> = {
    computedRemainingSpace:
      bodySize.width -
      (totalPinnedStartWidth + totalPinnedEndWidth + totalUnpinnedWidth),
    computedPinnedStartColumnsWidth,
    computedPinnedEndColumnsWidth,
    computedUnpinnedColumnsWidth,
    computedColumnOrder: normalizedColumnOrder,
    computedPinnedStartColumns,
    computedPinnedEndColumns,
    computedUnpinnedOffset: computedPinnedStartColumnsWidth,
    computedPinnedEndOffset:
      computedPinnedStartColumnsWidth + computedUnpinnedColumnsWidth,
    computedUnpinnedColumns,
    computedVisibleColumns,

    computedColumnsMap,
    computedColumnsMapInInitialOrder,
    computedVisibleColumnsMap,
    computedPinnedEndWidth,
    computedPinnedStartWidth,
    renderSelectionCheckBox: computedVisibleColumns.reduce(
      (bool: boolean, c: InfiniteTableComputedColumn<T>) => {
        return bool || !!c.renderSelectionCheckBox;
      },
      false,
    ),
    fieldsToColumn,
  };

  if (__DEV_CHECKS__) {
    checkColumnsHaveContent(columns, computedColumnsMap, undefined);
  }

  return result;
};
