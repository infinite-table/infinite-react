import { devWarning } from '../../../devChecks/devWarning';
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

/** only called behind `__DEV_CHECKS__`, so production bundles drop it */
function warnAboutValueFormatter(both: boolean, where: string) {
  devWarning({
    code: 'DEPR001',
    message: both
      ? `${where} has both "valueFormat" and "valueFormatter": "valueFormat" is used. Remove "valueFormatter", it is deprecated.`
      : `the "valueFormatter" column prop is deprecated and will be removed in the next major version (${
          where.charAt(0).toLowerCase() + where.slice(1)
        } has it). Use "valueFormat", which takes the same function.`,
    about: both ? `both:${where}` : 'valueFormatter',
  });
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
  if (__DEV_CHECKS__ && valueFormatter !== undefined) {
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
  // a pivot cell holds an aggregated value: a function written for the rows
  // of the column the pivot column inherits its type from doesn't apply
  if (column.pivotColumn && typeof fromType === 'function') {
    return undefined;
  }
  return fromType;
}

/**
 * The function that gives what a cell of the column shows, for a resolved
 * format: the function form as it is, or a function that applies the data
 * form. Undefined when the column shows its raw values.
 */
export function getColumnValueFormatFn<T>(
  valueFormat: ValueFormat<T>,
  options: { locale: string | undefined; dataType: string },
): InfiniteTableColumnValueFormatFn<T, Renderable> | undefined {
  if (typeof valueFormat === 'function') {
    return valueFormat;
  }
  if (!isValueFormatData(valueFormat)) {
    return undefined;
  }
  const format = getValueFormatFn(valueFormat, {
    locale: options.locale,
    parseDates: options.dataType === 'date',
  });
  return ({ value }) => format(value) as Renderable;
}
