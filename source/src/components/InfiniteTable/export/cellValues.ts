import type { InfiniteTableRowInfo } from '../../../utils/groupAndPivot';
import type { DataSourcePropAggregationReducers } from '../../DataSource/types';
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
 * The pivot value a generated pivot column shows for a group row.
 */
export function getPivotCellValue<T>(
  column: InfiniteTableComputedColumn<T>,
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

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_LOCAL =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/;
const DATE_TIME_OFFSET =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})$/;

function validParts(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const date = localDate(y, m, d);
  return (
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
}

function localDate(
  y: number,
  m: number,
  d: number,
  h = 0,
  mi = 0,
  s = 0,
  ms = 0,
): Date {
  const date = new Date(2000, 0, 1, h, mi, s, ms);
  // setFullYear keeps years below 100 as written
  date.setFullYear(y, m - 1, d);
  return date;
}

/**
 * Value rule 3 for a date column: a Date, epoch milliseconds, an ISO date or
 * date-time string become a Date carrying the local wall-clock parts.
 * Returns undefined when the value isn't a date.
 */
export function toDateValue(value: unknown): Date | undefined {
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? new Date(value) : undefined;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  let match = DATE_ONLY.exec(value);
  if (match) {
    const y = +match[1];
    const m = +match[2];
    const d = +match[3];
    return validParts(y, m, d) ? localDate(y, m, d) : undefined;
  }
  match = DATE_TIME_LOCAL.exec(value);
  if (match) {
    const y = +match[1];
    const m = +match[2];
    const d = +match[3];
    const h = +match[4];
    const mi = +match[5];
    const s = match[6] ? +match[6] : 0;
    const ms = match[7] ? Math.floor(+`0.${match[7]}` * 1000) : 0;
    if (!validParts(y, m, d) || h > 23 || mi > 59 || s > 59) {
      return undefined;
    }
    return localDate(y, m, d, h, mi, s, ms);
  }
  if (DATE_TIME_OFFSET.test(value)) {
    const date = new Date(value.replace(' ', 'T'));
    return isNaN(date.getTime()) ? undefined : date;
  }
  return undefined;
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
