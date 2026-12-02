/**
 * Keyboard navigation in the column header - framework agnostic, shared by
 * React, Vue and Angular.
 *
 * The header is one Tab stop: the header wrapper has tabIndex=0 and, when it
 * gets focus itself, sends it on to a header cell (`handleHeaderWrapperFocus`).
 * Header cells and column group cells have tabIndex=-1, so arrows move real
 * DOM focus between them (`handleHeaderKeyDown`):
 *
 *  - ArrowLeft / ArrowRight - previous / next item on the same header row
 *  - Home / End - first / last item on the header row
 *  - ArrowUp / ArrowDown - the column group above / the item below; ArrowDown
 *    from a column header goes into the body
 *  - Enter - toggles the sort, like a click
 *  - Alt+ArrowDown - opens / closes the column menu
 *
 * The header is seen as a grid of [headerRow, colIndex] positions (see
 * `buildColumnAndGroupTree`), where a column group covers its columns on its
 * own row and a column header covers its column from its depth down to the
 * last header row.
 */
import { rootClassName } from '../internalProps';
import {
  InfiniteTableHeaderCellClassName,
  InfiniteTableHeaderWrapperClassName,
} from '../components/InfiniteTableHeader/headerClassName';
import {
  buildColumnAndGroupTree,
  ColGroupTreeItem,
} from '../components/InfiniteTableHeader/buildColumnAndGroupTree';
import { getFocusableChildrenForNode } from '../utils/getFocusableChildrenForNode';
import { InfiniteTableColumnHeaderFilterClassName } from '../components/InfiniteTableHeader/headerFilterClassNames';
import type { InfiniteTableFocusedHeaderItem } from '../types/InfiniteTableState';
import { InfiniteTableKeyboardEventHandlerContext } from './eventHandlerTypes';

export type HeaderNavigationContext<T> = Pick<
  InfiniteTableKeyboardEventHandlerContext<T>,
  'getState' | 'getComputed' | 'api' | 'actions'
>;

type HeaderPosition = {
  /**
   * the header row - 0 is the top one; without column groups there is only row 0
   */
  row: number;
  /**
   * the visible index of the column the position is anchored to - for a column
   * group, any of its columns (so ArrowUp and then ArrowDown come back to the
   * same column)
   */
  col: number;
};

type HeaderItem =
  | {
      type: 'column';
      key: string;
      columnId: string;
      firstCol: number;
      lastCol: number;
    }
  | {
      type: 'group';
      key: string;
      firstCol: number;
      lastCol: number;
    };

const HEADER_GROUP_CLASS_NAME = `${rootClassName}HeaderGroup`;
const FILTER_SELECTOR = `.${InfiniteTableColumnHeaderFilterClassName}`;
const TABBABLE_SELECTOR = [
  'input',
  'select',
  'textarea',
  'button',
  'a[href]',
  '[tabindex]',
].join(', ');
const WRAPPER_SELECTOR = `.${InfiniteTableHeaderWrapperClassName}`;
const ROOT_SELECTOR = `.${rootClassName}`;

/**
 * The last header position each grid had focus on, keyed by the grid's root
 * DOM node, so Tab-ing back into the header returns to it.
 */
const lastPositions = new WeakMap<HTMLElement, HeaderPosition>();

function getRoot<T>(context: HeaderNavigationContext<T>) {
  return context.getState().domRef.current as HTMLElement | null;
}

/**
 * The header wrapper of this grid - not of a nested (detail) grid.
 */
function getOwnHeaderWrapper<T>(
  context: HeaderNavigationContext<T>,
): HTMLElement | null {
  const root = getRoot(context);
  if (!root) {
    return null;
  }
  const wrappers = Array.from(
    root.querySelectorAll(WRAPPER_SELECTOR),
  ) as HTMLElement[];

  return (
    wrappers.find((wrapper) => wrapper.closest(ROOT_SELECTOR) === root) ?? null
  );
}

/**
 * Whether the event target is inside the header of this grid (not of a
 * nested detail grid, whose header events also bubble up here).
 */
export function isHeaderEventTarget<T>(
  context: HeaderNavigationContext<T>,
  target: EventTarget | null,
) {
  if (!(target instanceof Element)) {
    return false;
  }
  const wrapper = target.closest(WRAPPER_SELECTOR);
  return !!wrapper && wrapper.closest(ROOT_SELECTOR) === getRoot(context);
}

function getHeaderGrid<T>(context: HeaderNavigationContext<T>) {
  const state = context.getState();
  const { computedVisibleColumns } = context.getComputed();

  const hasGroups =
    !!state.computedColumnGroups &&
    Object.keys(state.computedColumnGroups).length > 0;

  const rowCount = hasGroups ? state.columnGroupsMaxDepth + 2 : 1;
  const colCount = computedVisibleColumns.length;

  const tree = hasGroups
    ? buildColumnAndGroupTree(
        computedVisibleColumns,
        state.computedColumnGroups,
        state.columnGroupsDepthsMap,
        state.columnGroupsMaxDepth,
      )
    : null;

  const toItem = (treeItem: ColGroupTreeItem<T>): HeaderItem => {
    if (treeItem.type === 'column') {
      const index = treeItem.ref.computedVisibleIndex;
      return {
        type: 'column',
        key: treeItem.ref.id,
        columnId: treeItem.ref.id,
        firstCol: index,
        lastCol: index,
      };
    }
    const indexes = treeItem.columnItems.map(
      (colItem) => colItem.ref.computedVisibleIndex,
    );
    return {
      type: 'group',
      key: treeItem.uniqueGroupId.join(','),
      firstCol: Math.min(...indexes),
      lastCol: Math.max(...indexes),
    };
  };

  const itemAt = ({ row, col }: HeaderPosition): HeaderItem | null => {
    if (row < 0 || row >= rowCount || col < 0 || col >= colCount) {
      return null;
    }
    if (!tree) {
      const column = computedVisibleColumns[col];
      return column
        ? {
            type: 'column',
            key: column.id,
            columnId: column.id,
            firstCol: col,
            lastCol: col,
          }
        : null;
    }
    const treeItem = tree.pathsToCells.get([row, col]);
    return treeItem ? toItem(treeItem) : null;
  };

  return { rowCount, colCount, itemAt };
}

type HeaderGrid = ReturnType<typeof getHeaderGrid>;

function getItemElement<T>(
  context: HeaderNavigationContext<T>,
  item: HeaderItem,
): HTMLElement | null {
  const wrapper = getOwnHeaderWrapper(context);
  if (!wrapper) {
    return null;
  }
  const selector =
    item.type === 'column'
      ? `.${InfiniteTableHeaderCellClassName}[data-column-id="${CSS.escape(
          item.columnId,
        )}"]`
      : `.${HEADER_GROUP_CLASS_NAME}[data-group-id="${CSS.escape(item.key)}"]`;

  const nodes = Array.from(wrapper.querySelectorAll(selector)) as HTMLElement[];

  // skip the cells of nested (detail) grids and hidden (virtualized but
  // pooled) cells
  return (
    nodes.find(
      (node) =>
        node.closest(ROOT_SELECTOR) === getRoot(context) &&
        node.offsetParent !== null,
    ) ?? null
  );
}

/**
 * The header position of the focused header element: the remembered one when
 * it still points to that element, otherwise derived from the element - a
 * column header is then on the last header row, a group on its own row.
 */
function getCurrentPosition<T>(
  context: HeaderNavigationContext<T>,
  grid: HeaderGrid,
  element: HTMLElement,
): HeaderPosition | null {
  const root = getRoot(context);
  const remembered = root ? lastPositions.get(root) : undefined;

  const columnId = element.getAttribute('data-column-id');
  const groupId = element.classList.contains(HEADER_GROUP_CLASS_NAME)
    ? element.getAttribute('data-group-id')
    : null;
  const key = groupId ?? columnId;

  if (key == null) {
    return null;
  }

  if (remembered && grid.itemAt(remembered)?.key === key) {
    return remembered;
  }

  if (columnId != null && groupId == null) {
    const column = context
      .getComputed()
      .computedVisibleColumnsMap.get(columnId);
    if (!column) {
      return null;
    }
    return { row: grid.rowCount - 1, col: column.computedVisibleIndex };
  }

  for (let row = 0; row < grid.rowCount; row++) {
    for (let col = 0; col < grid.colCount; col++) {
      if (grid.itemAt({ row, col })?.key === key) {
        return { row, col };
      }
    }
  }
  return null;
}

function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

/**
 * Focuses the header item at the given position, scrolling its column into
 * view first, as the header cells are virtualized.
 */
export async function focusHeaderPosition<T>(
  context: HeaderNavigationContext<T>,
  position: HeaderPosition,
  grid: HeaderGrid = getHeaderGrid(context),
): Promise<boolean> {
  const item = grid.itemAt(position);
  if (!item) {
    return false;
  }

  if (item.type === 'column') {
    // a column header covers its column down to the last header row: it is
    // always on that row, so ArrowLeft / ArrowRight from it go to the
    // neighbouring column headers, not to the groups above them
    position = { row: grid.rowCount - 1, col: item.firstCol };
  }

  const root = getRoot(context);
  if (root) {
    lastPositions.set(root, position);
  }

  const element = await revealHeaderItem(
    context,
    item,
    Math.min(Math.max(position.col, item.firstCol), item.lastCol),
  );

  if (!element) {
    return false;
  }
  element.focus({ preventScroll: true });
  return true;
}

/**
 * Scrolls the column into view (header cells are virtualized) and waits for
 * the header item's element to be rendered and visible. Resolves to null when
 * it does not show up, or when the user moves focus elsewhere meanwhile.
 */
async function revealHeaderItem<T>(
  context: HeaderNavigationContext<T>,
  item: HeaderItem,
  colIndex: number,
): Promise<HTMLElement | null> {
  const column = context.getComputed().computedVisibleColumns[colIndex];

  if (column && column.computedPinned === false) {
    context.api.scrollColumnIntoView(column.id);
  }

  const focusedBefore = document.activeElement;
  let element = getItemElement(context, item);

  // wait for the scrolled-in header cells to render
  for (let i = 0; i < 20 && (!element || !isInView(context, element)); i++) {
    await nextFrame();
    const active = document.activeElement;
    if (active !== focusedBefore && active && active !== document.body) {
      // focus went somewhere else meanwhile (the user moved on) - don't pull
      // it back. Focus falling back to the document body is not the user
      // though: scrolling hides the virtualized cell that had focus.
      return null;
    }
    element = getItemElement(context, item);
  }
  return element;
}

function columnItem<T>(
  context: HeaderNavigationContext<T>,
  colIndex: number,
): HeaderItem | null {
  const column = context.getComputed().computedVisibleColumns[colIndex];
  return column
    ? {
        type: 'column',
        key: column.id,
        columnId: column.id,
        firstCol: colIndex,
        lastCol: colIndex,
      }
    : null;
}

/**
 * Whether the column shows a filter editor in its header
 */
function columnHasFilter<T>(
  context: HeaderNavigationContext<T>,
  colIndex: number,
) {
  const column = context.getComputed().computedVisibleColumns[colIndex];
  return !!context.getState().showColumnFilters && !!column?.computedFilterable;
}

/**
 * The elements Tab reaches inside a node (eg: the inputs of a filter editor)
 */
function getTabbables(node: Element | null): HTMLElement[] {
  if (!node) {
    return [];
  }
  return (
    Array.from(node.querySelectorAll(TABBABLE_SELECTOR)) as HTMLElement[]
  ).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !(el as HTMLInputElement).disabled &&
      el.offsetParent !== null,
  );
}

/**
 * Focuses (the first focusable element of) the filter editor of a column.
 * Resolves to false when the column has no focusable filter editor.
 */
async function focusColumnFilter<T>(
  context: HeaderNavigationContext<T>,
  colIndex: number,
  grid: HeaderGrid = getHeaderGrid(context),
): Promise<boolean> {
  const item = columnItem(context, colIndex);
  if (!item) {
    return false;
  }
  const root = getRoot(context);
  if (root) {
    // Shift+Tab from the filter, and Tab-ing back into the header, go to
    // this column's header
    lastPositions.set(root, { row: grid.rowCount - 1, col: colIndex });
  }
  const headerCell = await revealHeaderItem(context, item, colIndex);
  const [first] = getTabbables(
    headerCell?.querySelector(FILTER_SELECTOR) ?? null,
  );

  if (!first) {
    return false;
  }
  first.focus({ preventScroll: true });
  return true;
}

/**
 * The Tab order of the header: for each column (in the visible order), its
 * header and then its filter editor, when it shows one. Column groups are not
 * in it - arrows reach them.
 */
type HeaderTabStop = { col: number; part: 'header' | 'filter' };

function getNextTabStop<T>(
  context: HeaderNavigationContext<T>,
  stop: HeaderTabStop,
  direction: 1 | -1,
): HeaderTabStop | 'before' | 'after' {
  const colCount = context.getComputed().computedVisibleColumns.length;

  if (direction === 1) {
    if (stop.part === 'header' && columnHasFilter(context, stop.col)) {
      return { col: stop.col, part: 'filter' };
    }
    return stop.col + 1 < colCount
      ? { col: stop.col + 1, part: 'header' }
      : 'after';
  }

  if (stop.part === 'filter') {
    return { col: stop.col, part: 'header' };
  }
  if (stop.col <= 0) {
    return 'before';
  }
  return columnHasFilter(context, stop.col - 1)
    ? { col: stop.col - 1, part: 'filter' }
    : { col: stop.col - 1, part: 'header' };
}

function focusTabStop<T>(
  context: HeaderNavigationContext<T>,
  stop: HeaderTabStop | 'before' | 'after',
) {
  if (stop === 'before') {
    return focusBeforeHeader(context);
  }
  if (stop === 'after') {
    context.getState().scrollerDOMRef.current?.focus({ preventScroll: true });
    return true;
  }
  const grid = getHeaderGrid(context);
  if (stop.part === 'filter') {
    focusColumnFilter(context, stop.col, grid);
  } else {
    focusHeaderPosition(
      context,
      { row: grid.rowCount - 1, col: stop.col },
      grid,
    );
  }
  return true;
}

/**
 * Shift+Tab from the body: to the last stop of the header - the filter of the
 * last column, or its header. Returns false when there is no header.
 */
export function focusLastHeaderTabStop<T>(
  context: HeaderNavigationContext<T>,
): boolean {
  if (!getOwnHeaderWrapper(context)) {
    return false;
  }
  const colCount = context.getComputed().computedVisibleColumns.length;
  if (!colCount) {
    return false;
  }
  const col = colCount - 1;
  return focusTabStop(context, {
    col,
    part: columnHasFilter(context, col) ? 'filter' : 'header',
  });
}

function isInView<T>(
  context: HeaderNavigationContext<T>,
  element: HTMLElement,
) {
  const wrapper = getOwnHeaderWrapper(context);
  if (!wrapper) {
    return true;
  }
  if (getComputedStyle(element).visibility === 'hidden') {
    // a virtualized cell, positioned but not shown yet
    return false;
  }
  const wrapperRect = wrapper.getBoundingClientRect();
  const rect = element.getBoundingClientRect();

  // only part of a wide column group needs to be visible
  return rect.right > wrapperRect.left + 1 && rect.left < wrapperRect.right - 1;
}

/**
 * The position to focus when the header gets focus from outside: the
 * remembered one, if still valid, otherwise the first column's header.
 */
function getEntryPosition<T>(
  context: HeaderNavigationContext<T>,
  grid: HeaderGrid,
): HeaderPosition {
  const root = getRoot(context);
  const remembered = root ? lastPositions.get(root) : undefined;

  if (remembered && grid.itemAt(remembered)) {
    return remembered;
  }
  return { row: grid.rowCount - 1, col: 0 };
}

/**
 * Called when the header wrapper (the header's Tab stop) receives focus - it
 * sends focus on to a header cell.
 */
export function handleHeaderWrapperFocus<T>(
  context: HeaderNavigationContext<T>,
  event: { target: EventTarget | null; currentTarget: EventTarget | null },
) {
  if (event.target !== event.currentTarget) {
    // focus went to something inside the header (a header cell, a filter
    // editor), nothing to redirect
    setFocusedHeaderItem(context, getFocusedHeaderItem(event.target));
    if (event.currentTarget instanceof HTMLElement) {
      keepHeaderAligned(context, event.currentTarget, event.target);
    }
    return;
  }
  const grid = getHeaderGrid(context);
  if (!grid.colCount) {
    return;
  }
  focusHeaderPosition(context, getEntryPosition(context, grid), grid);
}

/**
 * Called when focus leaves something in the header wrapper (focusout)
 */
export function handleHeaderWrapperBlur<T>(
  context: HeaderNavigationContext<T>,
  event: {
    relatedTarget: EventTarget | null;
    currentTarget: EventTarget | null;
  },
) {
  const wrapper = event.currentTarget;
  const next = event.relatedTarget;
  if (
    !(wrapper instanceof Node) ||
    !(next instanceof Node) ||
    !wrapper.contains(next)
  ) {
    setFocusedHeaderItem(context, null);
  }
}

/**
 * The header item a focused element is: a column header or a column group
 * header (not something inside them, like a filter editor)
 */
function getFocusedHeaderItem(
  target: EventTarget | null,
): InfiniteTableFocusedHeaderItem | null {
  if (!(target instanceof HTMLElement)) {
    return null;
  }
  if (target.classList.contains(InfiniteTableHeaderCellClassName)) {
    const key = target.getAttribute('data-column-id');
    return key != null ? { type: 'column', key } : null;
  }
  if (target.classList.contains(HEADER_GROUP_CLASS_NAME)) {
    const key = target.getAttribute('data-group-id');
    return key != null ? { type: 'group', key } : null;
  }
  return null;
}

function setFocusedHeaderItem<T>(
  context: HeaderNavigationContext<T>,
  item: InfiniteTableFocusedHeaderItem | null,
) {
  const current = context.getState().focusedHeaderItem;
  if (current?.type === item?.type && current?.key === item?.key) {
    return;
  }
  context.actions.focusedHeaderItem = item;
}

/**
 * Column reorder (drag & drop) keeps the focus on the column that had it.
 * Header cells are rendered by position, so after a reorder the focused DOM
 * cell shows another column (React, Angular) or is re-created and focus falls
 * back to the document (Vue).
 *
 * Call it on drop, before the new column order is set: it remembers the
 * focused column header; call the returned function after the new order is
 * set, and it focuses that column header again once rendered.
 */
export function keepHeaderFocusOnColumnReorder<T>(
  context: HeaderNavigationContext<T>,
): VoidFunction {
  const item = context.getState().focusedHeaderItem;
  if (item?.type !== 'column') {
    return () => {};
  }
  const columnId = item.key;

  return () => {
    void (async () => {
      // the new column order renders in this frame - Vue and Angular render
      // after the state change, not synchronously
      await nextFrame();

      const active = document.activeElement;
      const wrapper = getOwnHeaderWrapper(context);
      if (
        active &&
        active !== document.body &&
        !(wrapper && wrapper.contains(active))
      ) {
        // focus is somewhere else already
        return;
      }
      const column = context
        .getComputed()
        .computedVisibleColumnsMap.get(columnId);
      if (!column) {
        // dropped outside the grid, and hidden
        return;
      }
      const grid = getHeaderGrid(context);
      await focusHeaderPosition(
        context,
        { row: grid.rowCount - 1, col: column.computedVisibleIndex },
        grid,
      );
    })();
  };
}

/**
 * Focusing something inside a header cell that is partly or fully out of
 * view (Tab-ing to the filter editor of a column scrolled out of view) makes
 * the browser scroll the header wrapper itself - and the header no longer
 * lines up with the body. The header is positioned by the grid, never by
 * native scrolling, so that is undone, and the grid scrolls the column into
 * view instead.
 */
function keepHeaderAligned<T>(
  context: HeaderNavigationContext<T>,
  wrapper: HTMLElement,
  target: EventTarget | null,
) {
  const headerCell =
    target instanceof Element
      ? (target.closest(
          `.${InfiniteTableHeaderCellClassName}`,
        ) as HTMLElement | null)
      : null;
  const columnId = headerCell?.getAttribute('data-column-id');
  const column = columnId
    ? context.getComputed().computedVisibleColumnsMap.get(columnId)
    : null;

  const resetNativeScroll = () => {
    if (wrapper.scrollLeft || wrapper.scrollTop) {
      wrapper.scrollLeft = 0;
      wrapper.scrollTop = 0;
    }
  };

  resetNativeScroll();
  if (column && column.computedPinned === false) {
    context.api.scrollColumnIntoView(column.id);
  }
  // the browser may scroll after the focus event
  requestAnimationFrame(resetNativeScroll);
}

/**
 * ArrowUp on the first row of the body - focuses the filter editor of the
 * given column, or its header when it shows no filter. Returns false when
 * there is no header to go to.
 */
export function focusHeaderFromBody<T>(
  context: HeaderNavigationContext<T>,
  colIndex: number | null,
): boolean {
  if (!getOwnHeaderWrapper(context)) {
    return false;
  }
  const grid = getHeaderGrid(context);
  if (!grid.colCount) {
    return false;
  }
  const col = colIndex ?? getEntryPosition(context, grid).col;

  // the filter editor is the header cell closest to the body
  if (columnHasFilter(context, col)) {
    focusColumnFilter(context, col, grid).then((focused) => {
      if (!focused) {
        focusHeaderPosition(context, { row: grid.rowCount - 1, col }, grid);
      }
    });
    return true;
  }
  focusHeaderPosition(context, { row: grid.rowCount - 1, col }, grid);
  return true;
}

function focusBody<T>(context: HeaderNavigationContext<T>, colIndex: number) {
  const state = context.getState();
  const { brain, keyboardNavigation } = state;
  if (brain.getRowCount() > 0) {
    const firstVisibleRow = Math.max(
      0,
      brain.getItemAt(brain.getScrollPosition().scrollTop, 'vertical'),
    );

    if (keyboardNavigation === 'cell') {
      context.actions.activeCellIndex = [firstVisibleRow, colIndex];
    } else if (keyboardNavigation === 'row') {
      context.actions.activeRowIndex = firstVisibleRow;
    }
  }
  state.scrollerDOMRef.current?.focus({ preventScroll: true });
}

/**
 * Shift+Tab from a header cell: the browser would focus the header wrapper
 * (it comes before the cells), which would send focus back to a header cell,
 * so focus moves to whatever comes before the grid's header instead.
 */
function focusBeforeHeader<T>(context: HeaderNavigationContext<T>) {
  const wrapper = getOwnHeaderWrapper(context);
  if (!wrapper) {
    return false;
  }
  const nodes = getFocusableChildrenForNode(document.body);
  const index = nodes.indexOf(wrapper);
  const previous = index > 0 ? nodes[index - 1] : null;

  if (previous) {
    previous.focus();
  } else {
    (document.activeElement as HTMLElement | null)?.blur();
  }
  return true;
}

function isTargetEditable(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    tagName === 'BUTTON' ||
    target.isContentEditable
  );
}

/**
 * Handles a keydown event whose target is inside the header. Returns true when
 * the key was handled - the caller should then preventDefault.
 */
export function handleHeaderKeyDown<T>(
  context: HeaderNavigationContext<T>,
  event: {
    key: string;
    shiftKey: boolean;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    target: EventTarget | null;
    defaultPrevented?: boolean;
  },
): boolean {
  const target = event.target;

  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const filter = target.closest(FILTER_SELECTOR);
  if (filter) {
    return handleKeyInFilter(context, filter, target, event);
  }

  if (isTargetEditable(target)) {
    // other inputs in header cells (eg: the select all checkbox) keep their keys
    return false;
  }

  const isHeaderCell =
    target.classList.contains(InfiniteTableHeaderCellClassName) ||
    target.classList.contains(HEADER_GROUP_CLASS_NAME);

  if (!isHeaderCell) {
    return false;
  }

  const grid = getHeaderGrid(context);
  const position = getCurrentPosition(context, grid, target);

  if (!position) {
    return false;
  }
  const item = grid.itemAt(position);
  if (!item) {
    return false;
  }

  if (event.key === 'Tab') {
    const direction = event.shiftKey ? -1 : 1;
    // a column group is not a Tab stop: Tab goes on from its first column
    if (item.type === 'group' && direction === 1) {
      return focusTabStop(context, { col: item.firstCol, part: 'header' });
    }
    return focusTabStop(
      context,
      getNextTabStop(
        context,
        { col: item.firstCol, part: 'header' },
        direction,
      ),
    );
  }

  const { computedVisibleColumns } = context.getComputed();

  if (event.key === 'Enter') {
    if (item.type !== 'column') {
      return false;
    }
    toggleSort(context, item.columnId, event);
    return true;
  }

  if (event.key === 'ArrowDown' && event.altKey) {
    if (item.type !== 'column') {
      return false;
    }
    const menuIcon = target.querySelector(
      `[data-name="menu-icon"]`,
    ) as HTMLElement | null;
    context.api
      .getColumnApi(item.columnId)
      ?.toggleContextMenu(menuIcon ?? target);
    restoreFocusAfterColumnMenu(context, item.columnId, position);
    return true;
  }

  if (event.altKey || event.ctrlKey || event.metaKey) {
    return false;
  }

  const lastCol = computedVisibleColumns.length - 1;

  switch (event.key) {
    case 'ArrowRight': {
      if (item.lastCol < lastCol) {
        focusHeaderPosition(
          context,
          { row: position.row, col: item.lastCol + 1 },
          grid,
        );
      }
      return true;
    }
    case 'ArrowLeft': {
      if (item.firstCol > 0) {
        focusHeaderPosition(
          context,
          { row: position.row, col: item.firstCol - 1 },
          grid,
        );
      }
      return true;
    }
    case 'Home': {
      focusHeaderPosition(context, { row: position.row, col: 0 }, grid);
      return true;
    }
    case 'End': {
      focusHeaderPosition(context, { row: position.row, col: lastCol }, grid);
      return true;
    }
    case 'ArrowUp': {
      let row = position.row - 1;
      while (
        row >= 0 &&
        grid.itemAt({ row, col: position.col })?.key === item.key
      ) {
        row--;
      }
      if (row >= 0) {
        focusHeaderPosition(context, { row, col: position.col }, grid);
      }
      return true;
    }
    case 'ArrowDown': {
      let row = position.row + 1;
      while (
        row < grid.rowCount &&
        grid.itemAt({ row, col: position.col })?.key === item.key
      ) {
        row++;
      }
      if (row < grid.rowCount) {
        focusHeaderPosition(context, { row, col: position.col }, grid);
      } else if (columnHasFilter(context, position.col)) {
        // from a column header to its filter editor, then the body
        focusColumnFilter(context, position.col, grid).then((focused) => {
          if (!focused) {
            focusBody(context, position.col);
          }
        });
      } else {
        focusBody(context, position.col);
      }
      return true;
    }
  }

  return false;
}

/**
 * Keys in a filter editor. Only Tab / Shift+Tab (see handleTabInFilter),
 * ArrowUp (to the column header) and ArrowDown (to the body) are ours - every
 * other key belongs to the editor (ArrowLeft / ArrowRight move the caret in an
 * input, etc).
 *
 * A (custom) filter editor that uses one of these keys itself calls
 * `event.preventDefault()` in its keydown handler, and the grid leaves the key
 * alone.
 */
function handleKeyInFilter<T>(
  context: HeaderNavigationContext<T>,
  filter: Element,
  target: HTMLElement,
  event: {
    key: string;
    shiftKey: boolean;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    defaultPrevented?: boolean;
  },
) {
  if (event.defaultPrevented) {
    return false;
  }
  if (event.key === 'Tab') {
    return handleTabInFilter(context, filter, target, event.shiftKey);
  }
  if (
    (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') ||
    event.shiftKey ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  ) {
    return false;
  }
  const columnId = filter
    .closest(`.${InfiniteTableHeaderCellClassName}`)
    ?.getAttribute('data-column-id');
  const column = columnId
    ? context.getComputed().computedVisibleColumnsMap.get(columnId)
    : null;
  if (!column) {
    return false;
  }
  const col = column.computedVisibleIndex;

  if (event.key === 'ArrowUp') {
    const grid = getHeaderGrid(context);
    focusHeaderPosition(context, { row: grid.rowCount - 1, col }, grid);
  } else {
    focusBody(context, col);
  }
  return true;
}

/**
 * Tab in a filter editor: from its last focusable element to the next
 * column's header, Shift+Tab from its first one to its own column header.
 * Between the elements of a filter editor with several (eg: a range), the
 * browser moves focus.
 */
function handleTabInFilter<T>(
  context: HeaderNavigationContext<T>,
  filter: Element,
  target: HTMLElement,
  shiftKey: boolean,
) {
  const headerCell = filter.closest(`.${InfiniteTableHeaderCellClassName}`);
  const columnId = headerCell?.getAttribute('data-column-id');
  const column = columnId
    ? context.getComputed().computedVisibleColumnsMap.get(columnId)
    : null;
  if (!column) {
    return false;
  }

  const tabbables = getTabbables(filter);
  const index = tabbables.findIndex(
    (el) => el === target || el.contains(target),
  );
  const isFirst = index <= 0;
  const isLast = index === -1 || index === tabbables.length - 1;

  if (shiftKey ? !isFirst : !isLast) {
    return false;
  }
  return focusTabStop(
    context,
    getNextTabStop(
      context,
      { col: column.computedVisibleIndex, part: 'filter' },
      shiftKey ? -1 : 1,
    ),
  );
}

/**
 * The column menu takes focus while open. When it closes (Escape, or an item
 * picked), focus would be left on the document body - so it goes back to the
 * column header, unless the user has moved it somewhere else meanwhile.
 */
async function restoreFocusAfterColumnMenu<T>(
  context: HeaderNavigationContext<T>,
  columnId: string,
  position: HeaderPosition,
) {
  const menuOpen = () =>
    context.getState().columnMenuVisibleForColumnId === columnId;

  // wait for the menu to open (the state update can take a frame)
  for (let i = 0; i < 10 && !menuOpen(); i++) {
    await nextFrame();
  }
  while (menuOpen()) {
    await nextFrame();
  }
  // the menu unmounts on the frame after the state change
  await nextFrame();

  const active = document.activeElement;
  if (!active || active === document.body) {
    focusHeaderPosition(context, position);
  }
}

/**
 * Same as a click on the column header - see useColumnPointerEvents
 */
function toggleSort<T>(
  context: HeaderNavigationContext<T>,
  columnId: string,
  event: { ctrlKey: boolean; metaKey: boolean },
) {
  const column = context.getComputed().computedVisibleColumnsMap.get(columnId);

  if (!column || !column.computedSortable) {
    return;
  }
  const { multiSortBehavior } = context.getState();

  context.api.toggleSortingForColumn(columnId, {
    multiSortBehavior:
      multiSortBehavior === 'replace' && (event.ctrlKey || event.metaKey)
        ? 'append'
        : multiSortBehavior,
  });
}
