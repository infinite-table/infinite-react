import type { DataSourceProps } from '../components/DataSource/types';
import type { InfiniteTableProps } from '../components/InfiniteTable/types';
import type { TreeDataSourceProps } from '../components/TreeGrid/types/TreeDataSourceProps';
import { devWarning } from './devWarning';

/**
 * PROP001: a prop of the DataSource on the InfiniteTable, or the other way
 * around. TypeScript reports it, except when the props are spread; without
 * TypeScript the prop is ignored and nobody says so.
 *
 * React and Vue only: the Angular compiler refuses an input that a component
 * doesn't have.
 */

// the keys of a union, not only those that all of its members have
type Keys<T> = T extends unknown ? keyof T : never;
type DataSourceKeys =
  | Keys<DataSourceProps<any>>
  | Keys<TreeDataSourceProps<any>>;
type TableKeys = Keys<InfiniteTableProps<any>>;

// The types make sure that the two lists are complete.

const DATA_SOURCE_PROPS: Record<Exclude<DataSourceKeys, TableKeys>, 1> = {
  aggregationReducers: 1,
  batchOperationDelay: 1,
  cellSelection: 1,
  collapseGroupRowsOnDataFunctionChange: 1,
  data: 1,
  defaultAggregationReducers: 1,
  defaultCellSelection: 1,
  defaultFilterValue: 1,
  defaultGroupBy: 1,
  defaultGroupRowsState: 1,
  defaultLoading: 1,
  defaultPivotBy: 1,
  defaultRowDisabledState: 1,
  defaultRowSelection: 1,
  defaultSortInfo: 1,
  defaultTreeExpandState: 1,
  defaultTreeSelection: 1,
  fields: 1,
  filterDelay: 1,
  filterFunction: 1,
  filterTypes: 1,
  filterValue: 1,
  groupBy: 1,
  groupRowsState: 1,
  isNodeCollapsed: 1,
  isNodeExpanded: 1,
  isNodeReadOnly: 1,
  isNodeSelectable: 1,
  isNodeSelected: 1,
  isRowDisabled: 1,
  isRowSelected: 1,
  lazyLoad: 1,
  livePagination: 1,
  livePaginationCursor: 1,
  loading: 1,
  multiRowSelectionTarget: 1,
  nodesKey: 1,
  onCellSelectionChange: 1,
  onDataArrayChange: 1,
  onDataMutations: 1,
  onDataParamsChange: 1,
  onFilterValueChange: 1,
  onGroupByChange: 1,
  onGroupRowsStateChange: 1,
  onLivePaginationCursorChange: 1,
  onLoadingChange: 1,
  onNodeCollapse: 1,
  onNodeExpand: 1,
  onPivotByChange: 1,
  onRowDisabledStateChange: 1,
  onRowSelectionChange: 1,
  onSortInfoChange: 1,
  onTreeDataMutations: 1,
  onTreeExpandStateChange: 1,
  onTreeSelectionChange: 1,
  pivotBy: 1,
  primaryKey: 1,
  refetchKey: 1,
  rowDisabledState: 1,
  rowInfoReducers: 1,
  rowSelection: 1,
  selectionMode: 1,
  shouldReloadData: 1,
  sortFunction: 1,
  sortInfo: 1,
  sortTypes: 1,
  treeExpandState: 1,
  treeFilterFunction: 1,
  treeSelection: 1,
  useGroupKeysForMultiRowSelection: 1,
};

const TABLE_PROPS: Record<
  // `id` is too common a name to say that it was meant for the table
  Exclude<TableKeys, DataSourceKeys | 'id'>,
  1
> = {
  activeCellIndex: 1,
  activeRowIndex: 1,
  autoSizeColumnsKey: 1,
  cellClassName: 1,
  cellStyle: 1,
  collapsedColumnGroups: 1,
  columnCssEllipsis: 1,
  columnDefaultDraggable: 1,
  columnDefaultEditable: 1,
  columnDefaultFilterable: 1,
  columnDefaultFlex: 1,
  columnDefaultGroupable: 1,
  columnDefaultSortable: 1,
  columnDefaultWidth: 1,
  columnGroupVisibility: 1,
  columnGroups: 1,
  columnHeaderCssEllipsis: 1,
  columnHeaderHeight: 1,
  columnMaxWidth: 1,
  columnMenuRealignDelay: 1,
  columnMinWidth: 1,
  columnOrder: 1,
  columnPinning: 1,
  columnSizing: 1,
  columnTypes: 1,
  columnVisibility: 1,
  columns: 1,
  components: 1,
  defaultActiveCellIndex: 1,
  defaultActiveRowIndex: 1,
  defaultCollapsedColumnGroups: 1,
  defaultColumnGroupVisibility: 1,
  defaultColumnGroups: 1,
  defaultColumnOrder: 1,
  defaultColumnPinning: 1,
  defaultColumnSizing: 1,
  defaultColumnVisibility: 1,
  defaultRowDetailState: 1,
  domProps: 1,
  draggableColumns: 1,
  draggableColumnsRestrictTo: 1,
  editable: 1,
  focusedClassName: 1,
  focusedStyle: 1,
  focusedWithinClassName: 1,
  focusedWithinStyle: 1,
  getCellContextMenuItems: 1,
  getColumnMenuItems: 1,
  getContextMenuItems: 1,
  getFilterOperatorMenuItems: 1,
  groupColumn: 1,
  groupRenderStrategy: 1,
  header: 1,
  headerOptions: 1,
  hideColumnWhenGrouped: 1,
  hideEmptyGroupColumns: 1,
  isRowDetailEnabled: 1,
  isRowDetailExpanded: 1,
  keyboardNavigation: 1,
  keyboardSelection: 1,
  keyboardShortcuts: 1,
  licenseKey: 1,
  loadingText: 1,
  locale: 1,
  menuConstrainTo: 1,
  menuPortalContainer: 1,
  multiRowSelectionWith: 1,
  multiSortBehavior: 1,
  onActiveCellIndexChange: 1,
  onActiveRowIndexChange: 1,
  onBlurWithin: 1,
  onCellClick: 1,
  onCellContextMenu: 1,
  onCellDoubleClick: 1,
  onColumnGroupVisibilityChange: 1,
  onColumnOrderChange: 1,
  onColumnPinningChange: 1,
  onColumnSizingChange: 1,
  onColumnVisibilityChange: 1,
  onContextMenu: 1,
  onEditAccepted: 1,
  onEditCancelled: 1,
  onEditPersistError: 1,
  onEditPersistSuccess: 1,
  onEditRejected: 1,
  onFocusWithin: 1,
  onKeyDown: 1,
  onRenderRangeChange: 1,
  onRowDetailStateChange: 1,
  onRowHeightChange: 1,
  onRowMouseEnter: 1,
  onRowMouseLeave: 1,
  onScrollStop: 1,
  onScrollToBottom: 1,
  onScrollToTop: 1,
  onScrollbarsChange: 1,
  onSelfBlur: 1,
  onSelfFocus: 1,
  onViewportReservedWidthChange: 1,
  persistEdit: 1,
  pinnedEndMaxWidth: 1,
  pinnedStartMaxWidth: 1,
  pivotColumn: 1,
  pivotColumnGroups: 1,
  pivotColumns: 1,
  pivotGrandTotalColumnPosition: 1,
  pivotTotalColumnPosition: 1,
  repaintCellsKey: 1,
  repeatWrappedGroupRows: 1,
  resizableColumns: 1,
  rowClassName: 1,
  rowDetailCache: 1,
  rowDetailHeight: 1,
  rowDetailRenderer: 1,
  rowDetailState: 1,
  rowHeight: 1,
  rowHoverClassName: 1,
  rowProps: 1,
  rowStyle: 1,
  scrollStopDelay: 1,
  scrollToBottomOffset: 1,
  scrollTopKey: 1,
  shouldAcceptEdit: 1,
  showColumnFilters: 1,
  showHoverRows: 1,
  showSeparatePivotColumnForSingleAggregation: 1,
  showZebraRows: 1,
  sortable: 1,
  viewportReservedWidth: 1,
  virtualizeColumns: 1,
  virtualizeRows: 1,
  wrapRowsHorizontally: 1,
};

const isIn = (names: object, name: string) =>
  Object.prototype.hasOwnProperty.call(names, name);

/** `props`: for Vue, the attributes that aren't props of the component */
export function checkMisplacedProps(
  component: 'DataSource' | 'InfiniteTable',
  props: object,
  debugId: string | undefined,
) {
  const other = component === 'DataSource' ? 'InfiniteTable' : 'DataSource';
  const propsOfOther = other === 'DataSource' ? DATA_SOURCE_PROPS : TABLE_PROPS;

  const misplaced = Object.keys(props)
    .filter((name) => (props as Record<string, unknown>)[name] !== undefined)
    // `group-by` in a Vue template
    .map((name) => name.replace(/-(\w)/g, (_, char) => char.toUpperCase()))
    .filter((name) => isIn(propsOfOther, name));

  if (!misplaced.length) {
    return;
  }

  const one = misplaced.length === 1;
  devWarning({
    code: 'PROP001',
    message: `${formatNames(misplaced)} ${
      one ? 'is a prop' : 'are props'
    } of <${other}>, not of <${component}>, which ignores ${
      one ? 'it' : 'them'
    }.
Move ${one ? 'it' : 'them'} to <${other}>.`,
    about: `${component}:${misplaced.join()}`,
    debugId,
  });
}

function formatNames(names: string[]) {
  const quoted = names.map((name) => `"${name}"`);
  const last = quoted.pop();
  return quoted.length ? `${quoted.join(', ')} and ${last}` : `${last}`;
}

/** the component a prop belongs to, when only one of the two has it */
export function componentOfProp(
  name: string,
): 'DataSource' | 'InfiniteTable' | null {
  return isIn(DATA_SOURCE_PROPS, name)
    ? 'DataSource'
    : isIn(TABLE_PROPS, name)
    ? 'InfiniteTable'
    : null;
}
