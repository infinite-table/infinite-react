/**
 * Public API entry for @infinite-table/infinite-vue.
 *
 * The Vue sibling of src/index.tsx - bundled by tsup.vue.config.ts with the
 * framework resolve plugin, so relative imports inside the graph prefer
 * `.vue.ts/.vue.tsx` siblings. Kept intentionally smaller than the React
 * entry while Vue parity is still in progress (see
 * plans/2026-07-08-multi-framework-architecture.md, Phase 3d).
 */
export { debounce } from './components/utils/debounce';

export {
  DataSource,
  useDataSourceContext,
  useDataSourceState,
  DataSourceInjectionKeyForVue,
} from './components/DataSource/DataSourceForVue.vue';

export {
  InfiniteTable,
  InfiniteTableClassName,
  InfiniteTableInjectionKeyForVue,
  useInfiniteTableContext,
} from './components/InfiniteTable/InfiniteTableForVue.vue';

export { Menu } from './components/Menu/MenuForVue.vue';
export type * from './components/Menu/MenuProps';
export type { MenuIconProps } from './components/InfiniteTable/components/icons/MenuIconTypes';
export { useOverlay } from './components/hooks/useOverlay/useOverlayForVue.vue';
// framework-neutral: positions a node next to another one
export { alignNode } from './components/hooks/useOverlay/overlayUtils';
export { useInfinitePortalContainer } from './components/InfiniteTable/hooks/useInfinitePortalContainerForVue.vue';

export { useInfiniteColumnEditor } from './components/InfiniteTable/components/InfiniteTableRow/InfiniteTableColumnEditorForVue.vue';
export { useInfiniteColumnCell } from './components/InfiniteTable/components/InfiniteTableRow/InfiniteTableColumnCellForVue.vue';
export {
  createFlashingColumnCellComponent,
  FlashingColumnCell,
} from './components/InfiniteTable/components/InfiniteTableRow/FlashingColumnCellForVue.vue';
export {
  TreeGrid,
  TreeDataSource,
  toTreeDataArray,
  withSelectedLeafNodesOnly,
} from './components/TreeGrid/TreeGridForVue.vue';
export { InfiniteTableDetailRow } from './components/InfiniteTable/components/InfiniteTableRow/InfiniteTableDetailRowForVue.vue';
export { useGetMasterDetailContextForVue } from './components/DataSource/DataSourceMasterDetailContextForVue.vue';
export { useInfiniteHeaderCell } from './components/InfiniteTable/components/InfiniteTableHeader/InfiniteTableHeaderCellForVue.vue';
export { useInfiniteColumnFilterEditor } from './components/InfiniteTable/components/InfiniteTableHeader/InfiniteTableColumnHeaderFilterForVue.vue';
export {
  StringFilterEditor,
  NumberFilterEditor,
} from './components/InfiniteTable/components/FilterEditorsForVue.vue';

import { InfiniteCheckBox } from './components/InfiniteTable/components/CheckBoxForVue.vue';
import { LoadMask } from './components/InfiniteTable/components/LoadMaskForVue.vue';
import { MenuIcon } from './components/InfiniteTable/components/icons/MenuIconForVue.vue';

export const components = {
  CheckBox: InfiniteCheckBox,
  LoadMask,
  MenuIcon,
};

// drag and drop: the same names as in the React entry
export {
  DragDropProvider,
  useDragDropProvider,
  type DragDropSourceAndTarget,
} from './components/InfiniteTable/components/draggable/DragDropProvider.vue';
export {
  DragList,
  useDragListContext,
  DRAG_ITEM_ATTRIBUTE,
  type DragListProps,
  type DragProxySetupParams,
  type DragProxyMoveParams,
} from './components/InfiniteTable/components/draggable/DragList.vue';

export { group, flatten } from './utils/groupAndPivot';
export { DeepMap } from './utils/DeepMap';
export {
  debug,
  type DebugLogger,
  type DebugLogIntent,
} from './utils/debugPackage';

export { keyboardShortcuts } from './components/InfiniteTable/eventHandlers/keyboardShortcuts';
export { defaultFilterTypes } from './components/DataSource/defaultFilterTypes';
export {
  defaultFilterFunction,
  defaultTreeFilterFunction,
} from './components/DataSource/defaultFilterFunction';
export { multisort, multisortNested } from './utils/multisort';

// framework-neutral state classes, same as the React entry
export { RowSelectionState } from './components/DataSource/RowSelectionState';
export { CellSelectionState } from './components/DataSource/CellSelectionState';
export { RowDetailState } from './components/DataSource/RowDetailState';
export { TreeExpandState } from './components/DataSource/TreeExpandState';
export { TreeSelectionState } from './components/DataSource/TreeSelectionState';
export { GroupRowsState } from './components/DataSource/GroupRowsState';

// the values in the type-only barrels below, from the files that hold them
export { RowDetailCache } from './components/DataSource/RowDetailCache';
export { DataSourceActionType } from './components/DataSource/DataSourceActionType';
export { InfiniteTableActionType } from './components/InfiniteTable/types/InfiniteTableActionType';

// type-only star export: the types barrel has runtime imports that reach
// React-only modules, so it must be fully erased from the Vue bundle
export type * from './components/InfiniteTable/types';
export type * from './components/DataSource/types';

// Excel and CSV export
export * from './components/InfiniteTable/export';
