import * as React from 'react';

import type { Scrollbars } from '../..';
import { useMatrixBrain } from '../../../HeadlessTable';
import { getScrollbarWidth } from '../../../utils/getScrollbarWidth';
import { MatrixBrain } from '../../../VirtualBrain/MatrixBrain';

import { buildColumnAndGroupTree } from './buildColumnAndGroupTree';
import { HeaderScrollbarPlaceholderCls, HeaderWrapperCls } from './header.css';
import { InfiniteTableHeaderWrapperClassName } from './headerClassName';
import { InfiniteTableInternalHeader } from './InfiniteTableHeader';
import {
  useInfiniteTableSelector,
  useInfiniteTableStableContext,
} from '../../hooks/useInfiniteTableSelector';
import {
  handleHeaderWrapperBlur,
  handleHeaderWrapperFocus,
} from '../../eventHandlers/headerKeyboardNavigation';

export type TableHeaderWrapperProps = {
  headerBrain: MatrixBrain;
  bodyBrain: MatrixBrain;
  scrollbars: Scrollbars;
  wrapRowsHorizontally: boolean;
};
export function TableHeaderWrapper<_T>(props: TableHeaderWrapperProps) {
  const { headerBrain, bodyBrain, scrollbars } = props;

  const {
    computedPinnedStartColumns,
    computedPinnedEndColumns,
    computedVisibleColumns,
    columnSize,
  } = useInfiniteTableSelector((ctx) => {
    return {
      computedPinnedStartColumns: ctx.computed.computedPinnedStartColumns,
      computedPinnedEndColumns: ctx.computed.computedPinnedEndColumns,
      computedVisibleColumns: ctx.computed.computedVisibleColumns,
      columnSize: ctx.computed.columnSize,
    };
  });

  const {
    columnHeaderHeight,
    columnGroupsDepthsMap,
    columnGroupsMaxDepth,
    computedColumnGroups,
    showColumnFilters,
  } = useInfiniteTableSelector((ctx) => {
    return {
      columnHeaderHeight: ctx.state.columnHeaderHeight,
      columnGroupsDepthsMap: ctx.state.columnGroupsDepthsMap,
      columnGroupsMaxDepth: ctx.state.columnGroupsMaxDepth,
      computedColumnGroups: ctx.state.computedColumnGroups,
      showColumnFilters: ctx.state.showColumnFilters,
    };
  });

  const rows =
    !computedColumnGroups || !Object.keys(computedColumnGroups).length
      ? 1
      : columnGroupsMaxDepth + 2;

  const height =
    rows * columnHeaderHeight + (showColumnFilters ? columnHeaderHeight : 0);
  // console.log({
  //   columnGroupsMaxDepth,
  //   computedColumnGroups,
  //   rows,
  //   columnHeaderHeight,
  // });

  const columnAndGroupTreeInfo = React.useMemo(() => {
    if (!computedColumnGroups || !Object.keys(computedColumnGroups).length) {
      return undefined;
    }

    return buildColumnAndGroupTree(
      computedVisibleColumns,
      computedColumnGroups,
      columnGroupsDepthsMap,
      columnGroupsMaxDepth,
    );
  }, [computedVisibleColumns, computedColumnGroups, columnGroupsDepthsMap]);

  const cellspan = React.useCallback(
    ({ rowIndex, colIndex }: { rowIndex: number; colIndex: number }) => {
      const column = computedVisibleColumns[colIndex];

      const rowspan = 1;
      const colspan = 1;
      if (!column || !columnAndGroupTreeInfo) {
        return { rowspan, colspan };
      }

      const treeItem = columnAndGroupTreeInfo.pathsToCells.get([
        rowIndex,
        colIndex,
      ]);

      if (!treeItem) {
        return { rowspan, colspan };
      }
      if (treeItem.type === 'column') {
        return {
          colspan,
          rowspan: rows - treeItem.depth,
        };
      }

      const index = treeItem.columnItems.findIndex(
        (child) => child.id === column.id,
      );

      return {
        rowspan,
        colspan: index === 0 ? treeItem.columnItems.length : 1,
      };
    },
    [
      computedColumnGroups,
      columnGroupsMaxDepth,
      computedVisibleColumns,
      columnAndGroupTreeInfo,
      rows,
      columnGroupsDepthsMap,
    ],
  );

  const rowspan = React.useCallback(
    ({ rowIndex, colIndex }: { rowIndex: number; colIndex: number }) =>
      cellspan({ rowIndex, colIndex }).rowspan,
    [cellspan],
  );
  const colspan = React.useCallback(
    ({ rowIndex, colIndex }: { rowIndex: number; colIndex: number }) =>
      cellspan({ rowIndex, colIndex }).colspan,
    [cellspan],
  );

  const rowHeight = React.useCallback(
    (index: number) => {
      // if we need to show the column filters

      return showColumnFilters
        ? index < rows - 1
          ? columnHeaderHeight
          : 2 * columnHeaderHeight
        : columnHeaderHeight;
    },
    [rows, showColumnFilters, columnHeaderHeight],
  );

  useMatrixBrain(
    headerBrain,
    {
      colWidth: columnSize,
      rowHeight,
      rows,
      cols: computedVisibleColumns.length,
      height,
      rowspan,
      colspan,
    },
    {
      fixedColsEnd: computedPinnedEndColumns.length,
      fixedColsStart: computedPinnedStartColumns.length,
    },
  );

  const header = (
    <InfiniteTableInternalHeader
      columns={computedVisibleColumns}
      headerBrain={headerBrain}
      bodyBrain={bodyBrain}
      columnHeaderHeight={height}
      columnGroupsMaxDepth={columnGroupsMaxDepth}
      columnAndGroupTreeInfo={columnAndGroupTreeInfo}
    />
  );

  const verticalScrollbarPlaceholder =
    scrollbars.vertical && getScrollbarWidth() ? (
      <div
        className={HeaderScrollbarPlaceholderCls}
        style={{
          zIndex: 1000,
          width: getScrollbarWidth(),
        }}
      />
    ) : null;

  const stableContext = useInfiniteTableStableContext<_T>();
  const onFocus = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      handleHeaderWrapperFocus(stableContext, event);
    },
    [],
  );
  const onBlur = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      handleHeaderWrapperBlur(stableContext, event);
    },
    [],
  );

  return (
    <div
      className={`${InfiniteTableHeaderWrapperClassName} ${HeaderWrapperCls}`}
      style={{
        height,
      }}
      // the header's Tab stop - see headerKeyboardNavigation
      tabIndex={0}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      {header}
      {verticalScrollbarPlaceholder}
    </div>
  );
}
