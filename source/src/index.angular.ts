/**
 * Public API entry for @infinite-table/infinite-angular.
 *
 * The Angular sibling of src/index.tsx and src/index.vue.tsx. Compiled by
 * ngc (tsconfig.angular.json, `moduleSuffixes: [".angular", ""]`) and bundled
 * by tsup.angular.config.ts with the framework resolve plugin, so relative
 * imports inside the graph prefer `.angular.ts` siblings.
 */
export { debounce } from './components/utils/debounce';

export { group, flatten } from './utils/groupAndPivot';
export { DeepMap } from './utils/DeepMap';
export {
  debug,
  type DebugLogger,
  type DebugLogIntent,
} from './utils/debugPackage';

export { keyboardShortcuts } from './components/InfiniteTable/eventHandlers/keyboardShortcuts';
export {
  defaultFilterFunction,
  defaultTreeFilterFunction,
} from './components/DataSource/defaultFilterFunction';
export { multisort, multisortNested } from './utils/multisort';

// framework-neutral state classes, same as the React entry
export { RowSelectionState } from './components/DataSource/RowSelectionState';
export { CellSelectionState } from './components/DataSource/CellSelectionState';
export { RowDetailState } from './components/DataSource/RowDetailState';
export { RowDisabledState } from './components/DataSource/RowDisabledState';
export { TreeExpandState } from './components/DataSource/TreeExpandState';
export { TreeSelectionState } from './components/DataSource/TreeSelectionState';
export { GroupRowsState } from './components/DataSource/GroupRowsState';

// the values in the type-only barrels below, from the files that hold them
export { RowDetailCache } from './components/DataSource/RowDetailCache';
export { DataSourceActionType } from './components/DataSource/DataSourceActionType';
export { InfiniteTableActionType } from './components/InfiniteTable/types/InfiniteTableActionType';

export type {
  CSSProperties,
  HTMLAttributes,
  HTMLProps,
  Renderable,
  TemplateRenderable,
  ComponentRenderable,
  ComponentType,
  ComponentOverride,
} from './components/types/FrameworkTypes';

// type-only star export: the types barrel has runtime imports that reach
// framework-specific modules, so it must be fully erased from the bundle
export type * from './components/InfiniteTable/types';
export type * from './components/DataSource/types';

export {
  InfiniteRender,
  renderTemplate,
  renderComponent,
} from './components/RawList/InfiniteRenderForAngular.angular';

export {
  DataSource,
  injectDataSource,
  injectDataSourceState,
  INFINITE_DATA_SOURCE,
  type DataSourceContextValueForAngular,
} from './components/DataSource/DataSourceForAngular.angular';

export {
  InfiniteTable,
  InfiniteTableClassName,
  provideInfiniteTable,
  INFINITE_TABLE_CONFIG,
  type InfiniteTableConfig,
} from './components/InfiniteTable/InfiniteTableForAngular.angular';
export {
  TreeGrid,
  TreeDataSource,
  toTreeDataArray,
  withSelectedLeafNodesOnly,
} from './components/TreeGrid/TreeGridForAngular.angular';
export {
  injectInfiniteTable,
  INFINITE_TABLE,
  type InfiniteTableContextValueForAngular,
} from './components/InfiniteTable/InfiniteTableContextForAngular.angular';
export {
  injectColumnCell,
  injectColumnCellChildren,
  INFINITE_COLUMN_CELL,
  INFINITE_COLUMN_CELL_CHILDREN,
} from './components/InfiniteTable/components/InfiniteTableRow/InfiniteTableColumnCellForAngular.angular';
export {
  injectColumnEditor,
  InfiniteTableColumnEditor,
  InfiniteEditorInput,
  type InfiniteColumnEditorContextForAngular,
} from './components/InfiniteTable/components/InfiniteTableRow/InfiniteTableColumnEditorForAngular.angular';
export {
  createFlashingColumnCellComponent,
  FlashingColumnCell,
  type FlashingCellOptions,
} from './components/InfiniteTable/components/InfiniteTableRow/FlashingColumnCellForAngular.angular';
export { InfiniteCheckBox } from './components/InfiniteTable/components/CheckBoxForAngular.angular';
export { ExpandCollapseIcon } from './components/InfiniteTable/components/icons/ExpandCollapseIcon/ExpandCollapseIconForAngular.angular';
export { LoadMask } from './components/InfiniteTable/components/LoadMaskForAngular.angular';

// menus and overlays
export { Menu, MenuSeparator } from './components/Menu/MenuForAngular.angular';
export type * from './components/Menu/MenuProps';
export type { MenuApi, MenuState } from './components/Menu/MenuState';
export {
  createOverlay,
  injectOverlay,
  InfiniteOverlayPortal,
  type InfiniteOverlay,
  type OverlayParams,
  type OverlayContent,
  type ShowOverlayFn,
  type UpdateOverlayContentFn,
} from './components/hooks/useOverlay/OverlayForAngular.angular';
// framework-neutral: positions a node next to another one
export { alignNode } from './components/hooks/useOverlay/overlayUtils';
export { injectInfinitePortalContainer } from './components/InfiniteTable/hooks/useInfinitePortalContainerForAngular.angular';

// filters
export { defaultFilterTypes } from './components/DataSource/defaultFilterTypes';
export {
  injectColumnFilterEditor,
  INFINITE_COLUMN_FILTER,
  InfiniteTableColumnHeaderFilter,
  InfiniteTableFilterOperatorSwitch,
  type ColumnFilterEditorForAngular,
} from './components/InfiniteTable/components/InfiniteTableHeader/InfiniteTableColumnHeaderFilterForAngular.angular';
export {
  StringFilterEditor,
  NumberFilterEditor,
} from './components/InfiniteTable/components/FilterEditorsForAngular.angular';
export {
  IncludesOperatorIcon,
  StartsWithOperatorIcon,
  EndsWithOperatorIcon,
  EqualOperatorIcon,
  NotEqualOperatorIcon,
  GTOperatorIcon,
  GTEOperatorIcon,
  LTOperatorIcon,
  LTEOperatorIcon,
  DoneIcon,
  ClearIcon,
} from './components/InfiniteTable/components/icons/FilterOperatorIconsForAngular.angular';
// master-detail
export { injectMasterRowInfo } from './components/DataSource/DataSourceMasterDetailContextForAngular.angular';

// tree grid (TreeGrid, TreeDataSource: above)
export type * from './components/TreeGrid/types/TreeGridProps';
export type * from './components/TreeGrid/types/TreeDataSourceProps';

// drag and drop: the same names as in the React entry, plus the Angular
// inject functions
export {
  DragDropProvider,
  injectDragDropProvider,
  INFINITE_DRAG_DROP_PROVIDER,
  type DragDropSourceAndTarget,
  type DragDropProviderContextValue,
} from './components/InfiniteTable/components/draggable/DragDropProvider.angular';
export {
  DragList,
  DragItem,
  DragHandle,
  injectDragList,
  INFINITE_DRAG_LIST,
  DRAG_ITEM_ATTRIBUTE,
  createDefaultProxy,
  defaultDragProxyMove,
  type DragListProps,
  type DragListDropEvent,
  type DragListRemoveEvent,
  type DragListAcceptDropEvent,
  type DragListContextValue,
  type DragItemContextValue,
  type DragProxyTemplateContext,
  type DragProxyRenderState,
  type DragProxySetupParams,
  type DragProxySetupResult,
  type DragProxyMoveParams,
} from './components/InfiniteTable/components/draggable/DragList.angular';

// column header
export {
  injectHeaderCell,
  injectHeaderCellChildren,
  INFINITE_HEADER_CELL,
  INFINITE_HEADER_CELL_CHILDREN,
} from './components/InfiniteTable/components/InfiniteTableHeader/InfiniteTableHeaderCellForAngular.angular';
export { SortIcon } from './components/InfiniteTable/components/icons/SortIcon/SortIconForAngular.angular';
export { FilterIcon } from './components/InfiniteTable/components/icons/FilterIcon/FilterIconForAngular.angular';
export { MenuIcon } from './components/InfiniteTable/components/icons/MenuIconForAngular.angular';
export type { MenuIconProps } from './components/InfiniteTable/components/icons/MenuIconTypes';

// the built-in components, under the names `components.*` overrides use
// (same object as the React entry)
import { InfiniteCheckBox as CheckBoxComponent } from './components/InfiniteTable/components/CheckBoxForAngular.angular';
import { LoadMask as LoadMaskComponent } from './components/InfiniteTable/components/LoadMaskForAngular.angular';
import { MenuIcon as MenuIconComponent } from './components/InfiniteTable/components/icons/MenuIconForAngular.angular';
import {
  StringFilterEditor as StringFilterEditorComponent,
  NumberFilterEditor as NumberFilterEditorComponent,
} from './components/InfiniteTable/components/FilterEditorsForAngular.angular';

export const components = {
  CheckBox: CheckBoxComponent,
  LoadMask: LoadMaskComponent,
  MenuIcon: MenuIconComponent,
  StringFilterEditor: StringFilterEditorComponent,
  NumberFilterEditor: NumberFilterEditorComponent,
};

// Excel and CSV export
export * from './components/InfiniteTable/export';
