/**
 * Framework-neutral styling controller for column cells.
 *
 * Extracted verbatim from InfiniteTableColumnCell.tsx so the React component
 * and the Vue sibling compute the exact same classnames and inline styles.
 * No framework imports allowed in this file.
 */
import type { CSSProperties } from '../../../types/FrameworkTypes';

import { InfiniteTable_Tree_RowInfoBase } from '../../../../utils/groupAndPivot';
import { join } from '../../../../utils/join';
import { stripVar } from '../../../../utils/stripVar';

import { useCellClassName } from '../../hooks/useCellClassName';
import { InternalVars } from '../../internalVars.css';
import { InfiniteTableRowInfo } from '../../types';
import type {
  InfiniteTableColumnClassName,
  InfiniteTableColumnStylingFnParams,
  InfiniteTableColumnStyle,
  InfiniteTableComputedColumn,
} from '../../types/InfiniteTableColumn';
import type {
  InfiniteTableColumnAlignValues,
  InfiniteTableColumnVerticalAlignValues,
} from '../../types/InfiniteTableColumn';
import { InfiniteTableRowStylingFnParams } from '../../types/InfiniteTableProps';
import type {
  InfiniteTablePropCellClassName,
  InfiniteTablePropCellStyle,
  InfiniteTablePropRowClassName,
  InfiniteTablePropRowStyle,
} from '../../types/InfiniteTableProps';
import { ThemeVars } from '../../vars.css';
import {
  ColumnCellRecipe,
  ColumnCellSelectionIndicatorRecipe,
} from '../cell.css';
import { TreeColumnCellExpanderCls } from './row.css';
import { InfiniteTableCellClassName } from './InfiniteTableCellClassNames';
import { InfiniteTableColumnCellClassName } from './InfiniteTableColumnCellClassNames';

const columnZIndexAtIndex = stripVar(InternalVars.columnZIndexAtIndex);
const columnVisibilityAtIndex = stripVar(InternalVars.columnVisibilityAtIndex);

export function styleForGroupColumn<T>({
  rowInfo,
  column,
}: {
  rowInfo: InfiniteTableRowInfo<T>;
  column?: InfiniteTableComputedColumn<T>;
}) {
  let nesting = 0;
  if (rowInfo.dataSourceHasGrouping) {
    if (rowInfo.isGroupRow) {
      const colGroupBy = column?.groupByForColumn;
      const rowGroupBy = rowInfo.groupBy[rowInfo.groupBy.length - 1];
      const isPivot = !!rowInfo.pivotValuesMap;
      // Pivot has no leaves. Nested field-bound cells (multi-column) and
      // the deepest group rows (single-column) are the analog of a leaf,
      // so indent one level past a normal group row.
      const isNestedBoundFieldInPivot =
        isPivot &&
        !!column?.field &&
        !!colGroupBy &&
        !Array.isArray(colGroupBy) &&
        (colGroupBy.field ?? colGroupBy.groupField) !==
          (rowGroupBy?.field ?? rowGroupBy?.groupField);
      const isPivotLeafGroupInSingleColumn =
        isPivot &&
        Array.isArray(colGroupBy) &&
        rowInfo.groupNesting === rowInfo.rootGroupBy.length;

      nesting =
        isNestedBoundFieldInPivot || isPivotLeafGroupInSingleColumn
          ? rowInfo.groupNesting
          : rowInfo.groupNesting - 1;
    } else {
      nesting = rowInfo.groupNesting;
    }
  }

  return {
    [stripVar(ThemeVars.components.Row.groupNesting)]: nesting,
  };
}

export function styleForTreeColumn<T>({
  rowInfo,
}: {
  rowInfo: InfiniteTable_Tree_RowInfoBase<T>;
}) {
  return {
    [stripVar(ThemeVars.components.Row.groupNesting)]: rowInfo.isTreeNode
      ? rowInfo.isParentNode
        ? rowInfo.treeNesting
        : rowInfo.treeNesting + 1
      : 0,
  };
}

export function applyColumnClassName<T>(
  columnClassName: InfiniteTableColumnClassName<T>,
  param: InfiniteTableColumnStylingFnParams<T>,
) {
  const colClassName: undefined | string = columnClassName
    ? typeof columnClassName === 'function'
      ? columnClassName(param)
      : columnClassName
    : undefined;

  return colClassName;
}

export function applyColumnStyle<T>(
  existingStyle: CSSProperties | undefined,
  columnStyle: InfiniteTableColumnStyle<T>,
  param: InfiniteTableColumnStylingFnParams<T>,
) {
  return typeof columnStyle === 'function'
    ? { ...existingStyle, ...columnStyle(param) }
    : { ...existingStyle, ...columnStyle };
}

/**
 * The order in which a cell's styles apply, each over the previous one: the
 * row style, the grid's cellStyle, the style of the column the group row is
 * grouped by, then the column's own style. The grid and the export both use
 * it, so the order can't drift apart.
 */
export function getCellStyleCascade<T>(
  baseStyle: CSSProperties | undefined,
  rowStyleResult: CSSProperties | undefined,
  cellStyle: InfiniteTableColumnStyle<T> | undefined,
  groupByColumnReference: InfiniteTableComputedColumn<T> | undefined,
  column: InfiniteTableComputedColumn<T>,
  stylingParam: InfiniteTableColumnStylingFnParams<T>,
): CSSProperties | undefined {
  let style = baseStyle;
  if (rowStyleResult) {
    style = { ...style, ...rowStyleResult };
  }
  if (cellStyle) {
    style = applyColumnStyle(style, cellStyle, stylingParam);
  }
  if (groupByColumnReference?.style) {
    style = applyColumnStyle(style, groupByColumnReference.style, stylingParam);
  }
  if (column.style) {
    style = applyColumnStyle(style, column.style, stylingParam);
  }
  return style;
}

export type CellSelectionBorders = {
  top: boolean;
  left: boolean;
  right: boolean;
  bottom: boolean;
};

export type ColumnCellStylingOptions<T> = {
  column: InfiniteTableComputedColumn<T>;
  rowInfo: InfiniteTableRowInfo<T>;
  rowIndex: number;
  rowHeight: number;
  rowIndexInHorizontalLayoutPage: number | null;
  horizontalLayoutPageIndex: number | null;

  align: InfiniteTableColumnAlignValues;
  verticalAlign: InfiniteTableColumnVerticalAlignValues;

  stylingParam: InfiniteTableColumnStylingFnParams<T>;
  formattedValueContext: any;
  groupByColumnReference: InfiniteTableComputedColumn<T> | undefined;

  rowStyle?: InfiniteTablePropRowStyle<T>;
  rowClassName?: InfiniteTablePropRowClassName<T>;
  cellStyle?: InfiniteTablePropCellStyle<T>;
  cellClassName?: InfiniteTablePropCellClassName<T>;

  showZebraRows: boolean;
  rowActive: boolean;
  rowDisabled: boolean;
  rowSelected: boolean | null;
  cellSelected: boolean;

  cellSelection: {
    isCellSelected: (rowId: any, colId: string) => boolean;
  } | null;
  getData: () => InfiniteTableRowInfo<T>[];
  computedVisibleColumns: InfiniteTableComputedColumn<T>[];
  visibleColumnIds?: string[];
  computedColumnOrder: string[];

  columnReorderInPageIndex: number | null;
};

export type ColumnCellStylingResult = {
  style: CSSProperties;
  className: string;
  cellSelectionBorders: CellSelectionBorders | null;
  zebra: 'odd' | 'even' | false;
  columnIsTree: boolean;
};

/**
 * Computes the full inline style + className for a column cell — the exact
 * logic previously inlined in InfiniteTableColumnCell.tsx.
 */
export function getColumnCellStyling<T>(
  options: ColumnCellStylingOptions<T>,
): ColumnCellStylingResult {
  const {
    column,
    rowInfo,
    rowIndex,
    rowHeight,
    rowIndexInHorizontalLayoutPage,
    horizontalLayoutPageIndex,
    align,
    verticalAlign,
    stylingParam,
    formattedValueContext,
    groupByColumnReference,
    rowStyle,
    rowClassName,
    cellStyle,
    cellClassName,
    showZebraRows,
    rowActive,
    rowDisabled,
    rowSelected,
    cellSelected,
    cellSelection,
    getData,
    computedVisibleColumns,
    visibleColumnIds: visibleColumnIdsOption,
    computedColumnOrder,
    columnReorderInPageIndex,
  } = options;

  const visibleColumnIds =
    visibleColumnIdsOption ?? computedVisibleColumns.map((x) => x.id);
  const allColumnIds = computedColumnOrder;
  let rowHasSelectedCellsComputed: boolean | undefined;
  const rowPropsAndStyleArgs: InfiniteTableRowStylingFnParams<T> = {
    ...formattedValueContext,
    visibleColumnIds,
    allColumnIds,
    rowIndex,
    inExport: false,
    get rowHasSelectedCells() {
      if (rowHasSelectedCellsComputed === undefined) {
        rowHasSelectedCellsComputed =
          rowInfo.hasSelectedCells(visibleColumnIds);
      }
      return rowHasSelectedCellsComputed;
    },
  };

  const columnIsTree = !!(
    rowInfo.isTreeNode &&
    (column.renderTreeIcon ||
      column.renderTreeIconForLeafNode ||
      column.renderTreeIconForParentNode)
  );

  const rowComputedClassName =
    typeof rowClassName === 'function'
      ? rowClassName(rowPropsAndStyleArgs)
      : rowClassName;

  let colClassName: string | undefined = undefined;

  if (groupByColumnReference?.className) {
    colClassName = applyColumnClassName(
      groupByColumnReference.className,
      stylingParam,
    );
  }
  if (cellClassName) {
    colClassName = join(
      colClassName,
      applyColumnClassName(cellClassName, stylingParam),
    );
  }
  if (column.className) {
    colClassName = join(
      colClassName,
      applyColumnClassName(column.className, stylingParam),
    );
  }

  if (columnIsTree) {
    colClassName = join(
      colClassName,
      TreeColumnCellExpanderCls({
        align,
      }),
    );
  }

  let style: CSSProperties | undefined;

  if (rowInfo.dataSourceHasGrouping && column.groupByForColumn) {
    style = styleForGroupColumn({ rowInfo, column });
  }

  if (columnIsTree) {
    style = styleForTreeColumn({
      rowInfo: rowInfo as InfiniteTable_Tree_RowInfoBase<T>,
    });
  }

  style = getCellStyleCascade(
    style,
    rowStyle
      ? typeof rowStyle === 'function'
        ? rowStyle(rowPropsAndStyleArgs)
        : rowStyle
      : undefined,
    cellStyle,
    groupByColumnReference,
    column,
    stylingParam,
  );
  style = style || {};

  style.height = rowHeight;
  style.zIndex = `var(${columnZIndexAtIndex}-${column.computedVisibleIndex})`;
  // @ts-ignore
  style.visibility = `var(${columnVisibilityAtIndex}-${column.computedVisibleIndex}, visible)`;

  const odd =
    rowIndexInHorizontalLayoutPage != null
      ? rowIndexInHorizontalLayoutPage % 2 === 1
      : (rowInfo.indexInAll != null ? rowInfo.indexInAll : rowIndex) % 2 === 1;

  const zebra = showZebraRows ? (odd ? 'odd' : 'even') : false;

  let topSelectionBorder = false;
  let leftSelectionBorder = false;
  let rightSelectionBorder = false;
  let bottomSelectionBorder = false;

  if (cellSelection && cellSelected) {
    const arr = getData();
    const topRowInfo = arr[rowInfo.indexInAll - 1];
    const bottomRowInfo = arr[rowInfo.indexInAll + 1];
    const nextColumn = computedVisibleColumns[column.computedVisibleIndex + 1];
    const prevColumn = computedVisibleColumns[column.computedVisibleIndex - 1];

    topSelectionBorder = topRowInfo
      ? !cellSelection.isCellSelected(topRowInfo.id, column.id)
      : true;

    if (column.computedPinned === 'end' && column.computedFirstInCategory) {
      leftSelectionBorder = true;
    } else {
      leftSelectionBorder = prevColumn
        ? !cellSelection.isCellSelected(rowInfo.id, prevColumn.id)
        : true;
    }

    if (column.computedPinned === 'start' && column.computedLastInCategory) {
      rightSelectionBorder = true;
    } else {
      rightSelectionBorder = nextColumn
        ? !cellSelection.isCellSelected(rowInfo.id, nextColumn.id)
        : true;
    }
    bottomSelectionBorder = bottomRowInfo
      ? !cellSelection.isCellSelected(bottomRowInfo.id, column.id)
      : true;
  }

  const cellSelectionBorders =
    cellSelection && cellSelected
      ? {
          top: topSelectionBorder,
          left: leftSelectionBorder,
          right: rightSelectionBorder,
          bottom: bottomSelectionBorder,
        }
      : null;

  const insideDisabledDraggingPage =
    columnReorderInPageIndex != null
      ? horizontalLayoutPageIndex !== columnReorderInPageIndex
      : false;

  const className = join(
    cellSelectionBorders
      ? ColumnCellSelectionIndicatorRecipe(cellSelectionBorders)
      : '',
    useCellClassName(
      column,
      [InfiniteTableColumnCellClassName, InfiniteTableCellClassName],
      ColumnCellRecipe,
      {
        dragging: false,
        insideDisabledDraggingPage,
        zebra,
        align,
        verticalAlign,
        rowDisabled,
        rowActive,
        cellSelected,
        rowSelected,
        treeNode: rowInfo.isTreeNode
          ? rowInfo.isParentNode
            ? 'parent'
            : 'leaf'
          : false,
        firstRow: rowInfo.indexInAll === 0,
        firstRowInHorizontalLayoutPage: rowIndexInHorizontalLayoutPage === 0,
        groupRow: rowInfo.isGroupRow,
        groupCell: rowInfo.isGroupRow ? !!column.groupByForColumn : false,
        rowExpanded: rowInfo.isGroupRow ? !rowInfo.collapsed : false,
      },
    ),
    colClassName,
    rowComputedClassName,
  );

  return {
    style,
    className,
    cellSelectionBorders,
    zebra,
    columnIsTree,
  };
}
