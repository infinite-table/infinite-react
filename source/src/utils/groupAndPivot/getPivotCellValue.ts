import type { InfiniteTableRowInfo } from './index';

type PivotValueColumn = {
  pivotAggregator?: { id: string };
  pivotGroupKeys?: any[];
  pivotTotalColumn?: boolean;
};

/**
 * The pivot value a generated pivot column shows for a group row.
 */
export function getPivotCellValue<T>(
  column: PivotValueColumn,
  rowInfo: InfiniteTableRowInfo<T>,
) {
  if (!rowInfo.isGroupRow) {
    return undefined;
  }
  const reducerId = column.pivotAggregator?.id;
  if (!reducerId) {
    return undefined;
  }
  const keys = column.pivotGroupKeys;
  if (column.pivotTotalColumn && (!keys || keys.length === 0)) {
    return rowInfo.reducerResults?.[reducerId];
  }
  if (!keys) {
    return undefined;
  }
  return rowInfo.pivotValuesMap?.get(keys)?.reducerResults?.[reducerId];
}
