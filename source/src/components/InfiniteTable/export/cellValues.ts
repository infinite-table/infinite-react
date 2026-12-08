import type { InfiniteTableRowInfo } from '../../../utils/groupAndPivot';
import type { DataSourcePropAggregationReducers } from '../../DataSource/types';
import { getPivotCellValue } from '../../../utils/groupAndPivot/getPivotCellValue';
import { toDateValue } from '../../../utils/toDateValue';
import { dateToText } from '../../../utils/xlsx/dates';
import { getRawValueForCell } from '../components/InfiniteTableRow/columnRendering';
import type { InfiniteTableComputedColumn } from '../types/InfiniteTableColumn';

/**
 * The reducer that belongs to a column:
 * 1. the reducer whose key equals the column id, when it has no field or the
 *    column's field;
 * 2. otherwise the last reducer on the column's field.
 */
export function getColumnReducerKey<T>(
  column: InfiniteTableComputedColumn<T>,
  reducers: DataSourcePropAggregationReducers<T> | undefined,
): string | undefined {
  if (!reducers) {
    return undefined;
  }
  const byId = reducers[column.id];
  if (byId && (byId.field === undefined || byId.field === column.field)) {
    return column.id;
  }
  if (column.field === undefined) {
    return undefined;
  }
  let result: string | undefined;
  for (const key in reducers) {
    if (reducers[key].field === column.field) {
      result = key;
    }
  }
  return result;
}

/**
 * Value rule 1: the starting value of a cell.
 */
export function getStartingValue<T>(
  column: InfiniteTableComputedColumn<T>,
  rowInfo: InfiniteTableRowInfo<T>,
  reducerKey: string | undefined,
): unknown {
  if (column.pivotColumn) {
    return getPivotCellValue(column, rowInfo);
  }
  if (rowInfo.isGroupRow && reducerKey !== undefined) {
    const results = rowInfo.reducerResults;
    if (results && reducerKey in results) {
      return results[reducerKey];
    }
  }
  return getRawValueForCell(column, rowInfo);
}

export function isPrimitive(value: unknown) {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  );
}

/**
 * Value rule 7, the array part: an array of primitives is joined with ', '.
 * A date is written with its local wall-clock parts, as a date cell is
 * (`2026-01-05`, or `2026-01-05T13:30:00` when it has a time); an invalid
 * one is left empty. Returns undefined when the array holds a non-primitive.
 */
export function joinPrimitiveArray(value: unknown[]): string | undefined {
  for (let i = 0; i < value.length; i++) {
    if (!isPrimitive(value[i]) && !(value[i] instanceof Date)) {
      return undefined;
    }
  }
  return value
    .map((v) =>
      v == null
        ? ''
        : v instanceof Date
        ? isNaN(v.getTime())
          ? ''
          : dateToText(v)
        : String(v),
    )
    .join(', ');
}

export { getPivotCellValue, toDateValue };
