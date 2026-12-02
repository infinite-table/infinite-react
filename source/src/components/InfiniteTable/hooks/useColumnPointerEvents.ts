import * as React from 'react';
import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';
import { useInfiniteTableSelector } from './useInfiniteTableSelector';

import {
  clearInfiniteColumnReorderDuration,
  setInfiniteColumnOffsetWhileReordering,
  setInfiniteColumnVisibility,
  setInfiniteColumnZIndex,
} from '../utils/infiniteDOMUtils';

import { InfiniteClsShiftingColumns } from '../InfiniteCls.css';
import { InternalVars } from '../internalVars.css';
import { stripVar } from '../../../utils/stripVar';
import { getColumnZIndex } from './useDOMProps';
import {
  reorderColumnsOnDrag,
  ReorderDragResult,
} from './reorderColumnsOnDrag';
import { keepHeaderFocusOnColumnReorder } from '../eventHandlers/headerKeyboardNavigation';
import { shallowEqualObjects } from '../../../utils/shallowEqualObjects';
import { InfiniteTablePropColumnPinning } from '../types';
import adjustColumnOrderForAllColumns from './adjustColumnOrderForAllColumns';
import { HorizontalLayoutMatrixBrain } from '../../VirtualBrain/HorizontalLayoutMatrixBrain';
import {
  useDragDropProvider,
  useDragListId,
} from '../components/draggable/DragDropProvider';
import { GROUPING_TOOLBAR_DRAG_LIST_NAME } from '../components/draggable/dragListNames';

import { Rectangle } from '../../../utils/pageGeometry/Rectangle';
import { getBodyNode } from '../components/InfiniteTableBody/bodyClassName';
import { getHeaderWrapperNodes } from '../components/InfiniteTableHeader/headerClassName';
import { isTargetInput } from '../../../utils/isTargetInput';

const baseZIndexForCells = stripVar(InternalVars.baseZIndexForCells);

type TopLeft = {
  left: number;
  top: number;
};
type TopLeftOrNull = TopLeft | null;

const equalPinning = (
  pinning1: null | InfiniteTablePropColumnPinning,
  pinning2: null | InfiniteTablePropColumnPinning,
) => {
  const empty1 = !pinning1 || Object.keys(pinning1).length === 0;
  const empty2 = !pinning2 || Object.keys(pinning2).length === 0;

  if (empty1 && empty2) {
    return true;
  }
  if (!!pinning1 != !!pinning2) {
    return false;
  }

  return shallowEqualObjects(pinning1, pinning2);
};

export const useColumnPointerEvents = ({
  columnId,
  domRef,
  horizontalLayoutPageIndex,
  allowColumnHideOnDrag,
}: {
  allowColumnHideOnDrag: boolean;
  columnId: string;
  domRef: React.RefObject<HTMLElement | null>;
  horizontalLayoutPageIndex: number | null;
}) => {
  const [proxyPosition, setProxyPosition] = useState<TopLeftOrNull>(null);
  const [dragColumnOutside, setDragColumnOutside] = useState(false);

  const { getCurrentDragSourceAndTarget } = useDragDropProvider();
  const groupingToolbarDragListId = useDragListId(
    GROUPING_TOOLBAR_DRAG_LIST_NAME,
  );

  const { getComputed, getState, api, computedDraggable, rootRef, actions } =
    useInfiniteTableSelector((ctx) => {
      return {
        actions: ctx.actions,
        getComputed: ctx.getComputed,
        getState: ctx.getState,
        api: ctx.api,
        computedDraggable:
          ctx.computed.computedVisibleColumnsMap.get(columnId)
            ?.computedDraggable,
        rootRef: ctx.state.domRef,
      };
    });

  const defaultPointerDown = useCallback((e: React.PointerEvent) => {
    const computedCol = getComputed().computedVisibleColumnsMap.get(columnId);

    if (!computedCol || !computedCol.computedSortable) {
      return;
    }
    const { multiSortBehavior } = getState();

    api.toggleSortingForColumn(columnId, {
      multiSortBehavior:
        multiSortBehavior === 'replace' && (e.ctrlKey || e.metaKey)
          ? 'append'
          : multiSortBehavior,
    });
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (isTargetInput(e.target)) {
        // early exit, so that (for example) checkbox selection works in the column header when clicking the checkbox
        return;
      }

      const { brain, draggableColumnsRestrictTo } = getState();
      const {
        computedVisibleColumns,
        computedVisibleColumnsMap,
        computedPinnedStartColumns,
        computedUnpinnedColumns,
        computedPinnedEndColumns,
      } = getComputed();

      const dragColumn = computedVisibleColumnsMap.get(columnId)!;

      if (!dragColumn.computedDraggable) {
        defaultPointerDown(e);
        return;
      }

      const target = domRef.current!;

      const targetRect = target.getBoundingClientRect();
      const tableRect = rootRef.current!.getBoundingClientRect();

      const initialAvailableSize = brain.getAvailableSize();

      const dragColumnIndex = dragColumn.computedVisibleIndex;
      const dragColumnIndexInHorizontalLayout = brain.getVirtualColIndex(
        dragColumn.computedVisibleIndex,
        {
          pageIndex: horizontalLayoutPageIndex || 0,
        },
      );
      const pageWidth = brain.isHorizontalLayoutBrain
        ? (brain as HorizontalLayoutMatrixBrain).getPageWidth()
        : null;

      let initialCursor: React.CSSProperties['cursor'] =
        target.style.cursor ?? 'auto';

      let didDragAtLeastOnce = false;

      const root = rootRef.current!;
      const bodyNode = Rectangle.from(
        getBodyNode(root)!.getBoundingClientRect(),
      );
      const headerWrapperNodes = getHeaderWrapperNodes(root).map((node) =>
        Rectangle.from(node.getBoundingClientRect()),
      );
      const acceptDropToReorderRect = bodyNode.getMinimumBoundingRectangle(
        ...headerWrapperNodes,
      );

      const dragger = reorderColumnsOnDrag({
        brain,
        horizontalLayoutPageIndex,
        allowColumnHideOnDrag,
        pageWidth,
        draggableColumnsRestrictTo,
        computedPinnedEndColumns,
        computedPinnedStartColumns,
        computedUnpinnedColumns,
        computedVisibleColumns,
        computedVisibleColumnsMap,
        dragColumnHeaderTargetRect: targetRect,
        dragColumnId: columnId,
        getCurrentDragSourceAndTarget,
        groupingToolbarDragListId,
        api,
        infiniteDOMNode: rootRef.current!,
        setProxyPosition,
        setDragColumnOutside,
        tableRect,
        acceptDropToReorderRect,
        initialMousePosition: {
          clientX: e.clientX,
          clientY: e.clientY,
        },
      });

      let reorderDragResult: ReorderDragResult | null = null;

      let discardAlwaysRenderedColumn: VoidFunction | undefined;
      let restoreRenderRange: VoidFunction | undefined;

      function persistColumnOrder(reorderDragResult: ReorderDragResult) {
        const { columnPinning, columnOrder } = reorderDragResult;

        if (!equalPinning(getState().columnPinning, columnPinning)) {
          actions.columnPinning = columnPinning;
        }
        const currentComputedColumnOrder = getComputed().computedColumnOrder;

        if (JSON.stringify(columnOrder, currentComputedColumnOrder)) {
          // componentActions.columnOrder = columnOrder;
          // we can't simply do the above line
          // as it would discard non visible columns from the column order
          // as the `columnOrder` variable only takes into account visible columns
          // so we have to adjust it to account for all columns
          actions.columnOrder = adjustColumnOrderForAllColumns({
            newColumnOrder: columnOrder,
            visibleColumnOrder: getComputed().computedVisibleColumns.map(
              (c) => c.id,
            ),
            existingColumnOrder: currentComputedColumnOrder,
            dragColumnId: columnId,
          });
        }
      }

      const onPointerMove = (e: PointerEvent) => {
        const { headerBrain, brain } = getState();
        if (!didDragAtLeastOnce) {
          didDragAtLeastOnce = true;
          // TODO we can improve this - instead of making all cols visible
          // by increasing the render count
          // we could have a method that says: keep this column rendered (the current column)
          // even if the scrolling changes horizontally

          const discardForBody = brain.keepColumnRendered(
            dragColumnIndexInHorizontalLayout,
          );
          const discardForHeader = headerBrain.keepColumnRendered(
            dragColumnIndexInHorizontalLayout,
          );

          if (brain.isHorizontalLayoutBrain) {
            const extendBy = true;
            const restoreBodyRange = brain.extendRenderRange({
              start: extendBy,
              end: extendBy,
              direction: 'horizontal',
            });
            const restoreHeaderRange = headerBrain.extendRenderRange({
              start: extendBy,
              end: extendBy,
              direction: 'horizontal',
            });
            restoreRenderRange = () => {
              restoreBodyRange();
              restoreHeaderRange();
            };
          }

          discardAlwaysRenderedColumn = () => {
            discardForBody();
            discardForHeader();
          };

          actions.columnReorderDragColumnId = dragColumn.id;

          if (horizontalLayoutPageIndex != null) {
            actions.columnReorderInPageIndex = horizontalLayoutPageIndex;
          }

          setInfiniteColumnZIndex(
            dragColumnIndex,
            `calc( var(${baseZIndexForCells}) + 10000 )`,
            rootRef.current,
          );

          rootRef.current?.classList.add(InfiniteClsShiftingColumns);
          target.style.cursor = 'grabbing';
        }

        reorderDragResult = dragger.onMove(e);
      };

      const onPointerUp = (e: PointerEvent) => {
        const pointerId = e.pointerId;
        requestAnimationFrame(() => {
          const { multiSortBehavior } = getState();
          const rootNode = rootRef.current;
          rootNode?.classList.remove(InfiniteClsShiftingColumns);

          dragger.stop();

          brain.update({
            ...initialAvailableSize,
          });
          discardAlwaysRenderedColumn?.();
          restoreRenderRange?.();

          target.style.cursor = initialCursor as string;
          // capture is often already gone by this rAF (browser released it on pointerup)
          // jsdom does not implement hasPointerCapture
          if (target.hasPointerCapture?.(pointerId)) {
            target.releasePointerCapture(pointerId);
          }

          target.removeEventListener('pointermove', onPointerMove);
          target.removeEventListener('pointerup', onPointerUp);

          setProxyPosition(null);

          const dragColumnSortable =
            api.getColumnApi(dragColumn.id)?.isSortable() ?? false;

          if (!didDragAtLeastOnce && dragColumnSortable) {
            api.toggleSortingForColumn(dragColumn.id, {
              multiSortBehavior:
                multiSortBehavior === 'replace' && (e.ctrlKey || e.metaKey)
                  ? 'append'
                  : multiSortBehavior,
            });
          }

          // the focused column header keeps focus in its new position
          const restoreHeaderFocus = reorderDragResult
            ? keepHeaderFocusOnColumnReorder({
                getState,
                getComputed,
                api,
                actions,
              })
            : null;

          // Make sure state commit happens before we clear drag-only CSS vars.
          flushSync(() => {
            if (reorderDragResult) {
              persistColumnOrder(reorderDragResult);
            } else if (didDragAtLeastOnce) {
              if (allowColumnHideOnDrag) {
                // the column was dropped outside
                // so we need to hide it
                api.setVisibilityForColumn(dragColumn.id, false);
              }
            }
            actions.columnReorderDragColumnId = false;
            if (horizontalLayoutPageIndex != null) {
              actions.columnReorderInPageIndex = null;
            }
          });
          restoreHeaderFocus?.();

          computedVisibleColumns.forEach((col) => {
            clearInfiniteColumnReorderDuration(
              col.computedVisibleIndex,
              rootNode,
            );
            setInfiniteColumnVisibility(col.computedVisibleIndex, '', rootNode);
            setInfiniteColumnOffsetWhileReordering(
              col.computedVisibleIndex,
              '',
              rootNode,
            );
          });

          setInfiniteColumnZIndex(
            dragColumnIndex,
            getColumnZIndex(dragColumn, {
              pinnedStartColsCount: computedPinnedStartColumns.length,
              visibleColsCount: computedVisibleColumns.length,
            }),
            rootNode,
          );
        });
      };

      target.addEventListener('pointermove', onPointerMove);
      target.addEventListener('pointerup', onPointerUp);

      target.setPointerCapture(e.pointerId);
    },
    [columnId, horizontalLayoutPageIndex, groupingToolbarDragListId],
  );

  return {
    onPointerDown: computedDraggable ? onPointerDown : defaultPointerDown,

    dragColumnOutside,

    proxyPosition,
  };
};
