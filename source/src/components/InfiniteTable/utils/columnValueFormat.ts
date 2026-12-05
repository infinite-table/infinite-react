import { getPivotCellValue } from '../../../utils/groupAndPivot/getPivotCellValue';
import { warnOnce } from '../../../utils/logger';
import {
  getValueFormatFn,
  isValueFormatData,
} from '../../../utils/valueFormat';
import type { Renderable } from '../../types/Renderable';
import type {
  InfiniteTableColumn,
  InfiniteTableColumnValueFormatFn,
} from '../types/InfiniteTableColumn';
import type { InfiniteTableColumnType } from '../types/InfiniteTableProps';

type ValueFormat<T> = InfiniteTableColumn<T>['valueFormat'];

type WithValueFormat<T> = {
  valueFormat?: ValueFormat<T>;
  valueFormatter?: InfiniteTableColumn<T>['valueFormatter'];
};

function warnAboutValueFormatter(both: boolean, where: string) {
  if (!__DEV__) {
    return;
  }
  if (both) {
    const message = `InfiniteTable: ${where} has both "valueFormat" and "valueFormatter": "valueFormat" is used. Remove "valueFormatter", it is deprecated.`;
    warnOnce(message, message, console.warn);
    return;
  }
  warnOnce(
    `InfiniteTable: the "valueFormatter" column prop is deprecated and will be removed in the next major version. Use "valueFormat", which takes the same function.`,
    'valueFormatter deprecated',
    console.warn,
  );
}

/**
 * The format one level (a column, or a column type) defines: its
 * `valueFormat`, or the deprecated `valueFormatter`.
 */
function getOwnValueFormat<T>(
  level: WithValueFormat<T>,
  where: () => string,
): ValueFormat<T> {
  const { valueFormat, valueFormatter } = level;
  if (valueFormatter !== undefined) {
    warnAboutValueFormatter(valueFormat !== undefined, where());
  }
  return valueFormat !== undefined ? valueFormat : valueFormatter;
}

/**
 * The format of a column, resolved level by level: the column's own
 * (`valueFormat`, then the deprecated `valueFormatter`), then the one of its
 * column type.
 *
 * A column that names one of the two props takes nothing from its type, even
 * when the value is undefined - that is how a column opts out of the format
 * of its type.
 */
export function resolveColumnValueFormat<T>(
  column: InfiniteTableColumn<T> & { pivotColumn?: unknown },
  colType: InfiniteTableColumnType<T>,
  columnId: string,
): ValueFormat<T> {
  if ('valueFormat' in column || 'valueFormatter' in column) {
    return getOwnValueFormat(column, () => `Column "${columnId}"`);
  }
  const fromType = getOwnValueFormat(
    colType,
    () => `The column type of column "${columnId}"`,
  );
  // a pivot column shows an aggregated value: a function written for the
  // rows of the column it inherits its type from doesn't apply to it
  if (column.pivotColumn && typeof fromType === 'function') {
    return undefined;
  }
  return fromType;
}

type PivotColumnLike = Parameters<typeof getPivotCellValue>[0] & {
  pivotColumn?: unknown;
};

/**
 * The function that gives what a cell of the column shows, for a resolved
 * format: the function form as it is, or a function that applies the data
 * form. Undefined when the column shows its raw values.
 *
 * The value of a pivot column's cell is the aggregated value of its pivot
 * keys, so a pivot column always gets a function: it reads that value, then
 * applies the data form, if there is one.
 */
export function getColumnValueFormatFn<T>(
  column: InfiniteTableColumn<T> & PivotColumnLike,
  valueFormat: ValueFormat<T>,
  options: { locale: string | undefined; dataType: string },
): InfiniteTableColumnValueFormatFn<T, Renderable> | undefined {
  if (typeof valueFormat === 'function') {
    return valueFormat;
  }
  const format = isValueFormatData(valueFormat)
    ? getValueFormatFn(valueFormat, {
        locale: options.locale,
        parseDates: options.dataType === 'date',
      })
    : undefined;

  if (column.pivotColumn) {
    return ({ rowInfo }) => {
      const value = rowInfo.isGroupRow
        ? getPivotCellValue(column, rowInfo)
        : null;
      return (format ? format(value) : value) as Renderable;
    };
  }
  if (!format) {
    return undefined;
  }
  return ({ value }) => format(value) as Renderable;
}
