// The data form of a column's `valueFormat` (`Intl` options for numbers or
// for dates), turned into a function that formats one value. `Intl`
// formatters are expensive to create, so they are created once per distinct
// format and locale and shared by every column and grid.

import type { InfiniteTableColumnValueFormat } from '../components/InfiniteTable/types/InfiniteTableColumn';
import { toDateValue } from './toDateValue';
import { devWarning } from '../devChecks/devWarning';

export type ValueFormatFn = (value: unknown) => unknown;

type NumberValueFormat = Extract<
  InfiniteTableColumnValueFormat,
  { number: Intl.NumberFormatOptions }
>;

/**
 * True for the data form of a `valueFormat`: `{ number }` or `{ date }`.
 */
export function isValueFormatData(
  format: unknown,
): format is InfiniteTableColumnValueFormat {
  return (
    !!format &&
    typeof format === 'object' &&
    (isOptions((format as { number?: unknown }).number) ||
      isOptions((format as { date?: unknown }).date))
  );
}

function isOptions(value: unknown) {
  return !!value && typeof value === 'object';
}

// null: the options or the locale were refused by `Intl`
const intlCache = new Map<
  string,
  Intl.NumberFormat | Intl.DateTimeFormat | null
>();

// the formatting functions already built for a format object
const fnCache = new WeakMap<object, Map<string, ValueFormatFn>>();

const identity: ValueFormatFn = (value) => value;

function getIntlFormatter(
  kind: 'number' | 'date',
  options: Intl.NumberFormatOptions | Intl.DateTimeFormatOptions,
  locale: string | undefined,
) {
  let key: string;
  try {
    key = `${kind}\u0000${locale ?? ''}\u0000${JSON.stringify(options)}`;
  } catch {
    return null;
  }
  let formatter = intlCache.get(key);
  if (formatter === undefined) {
    try {
      formatter =
        kind === 'number'
          ? new Intl.NumberFormat(locale, options as Intl.NumberFormatOptions)
          : new Intl.DateTimeFormat(
              locale,
              options as Intl.DateTimeFormatOptions,
            );
    } catch (error) {
      formatter = null;
      if (__DEV_CHECKS__) {
        devWarning({
          code: 'COL010',
          message: `the "valueFormat" of a column was refused by Intl, so its values are shown as they are: ${
            (error as Error)?.message ?? error
          }
Check the options against Intl.${
            kind === 'number' ? 'NumberFormat' : 'DateTimeFormat'
          }, and the "locale" of the grid.`,
          about: key,
        });
      }
    }
    intlCache.set(key, formatter);
  }
  return formatter;
}

function createNumberFn(
  format: NumberValueFormat,
  locale: string | undefined,
): ValueFormatFn {
  const formatter = getIntlFormatter(
    'number',
    format.number,
    locale,
  ) as Intl.NumberFormat | null;
  if (!formatter) {
    return identity;
  }
  const prefix = typeof format.prefix === 'string' ? format.prefix : '';
  const suffix = typeof format.suffix === 'string' ? format.suffix : '';
  const affixes = !!prefix || !!suffix;

  return (value) => {
    const type = typeof value;
    if (type === 'number') {
      if (value !== value) {
        // NaN
        return '';
      }
    } else if (type !== 'bigint') {
      // text, booleans, dates and objects are not numbers: shown as they are
      return value;
    }
    const text = formatter.format(value as number | bigint);
    return affixes ? prefix + text + suffix : text;
  };
}

function createDateFn(
  options: Intl.DateTimeFormatOptions,
  locale: string | undefined,
  parse: boolean,
): ValueFormatFn {
  const formatter = getIntlFormatter(
    'date',
    options,
    locale,
  ) as Intl.DateTimeFormat | null;
  if (!formatter) {
    return identity;
  }
  return (value) => {
    let date: Date | undefined;
    if (value instanceof Date) {
      date = value;
    } else if (
      parse &&
      (typeof value === 'string' || typeof value === 'number')
    ) {
      if (value !== value) {
        // NaN
        return '';
      }
      // a date column holds its dates as ISO strings or as timestamps too
      date = toDateValue(value);
    }
    if (!date) {
      return value;
    }
    return isNaN(date.getTime()) ? '' : formatter.format(date);
  };
}

/**
 * The function that formats the values of a column with the data form of its
 * `valueFormat`.
 *
 * A number format is applied to numbers and bigints. A date format is applied
 * to `Date` values and, in a date column (`parseDates`), to ISO date strings
 * and timestamps. Every other value is returned as it is; `NaN` and an
 * invalid date give an empty text.
 */
export function getValueFormatFn(
  format: InfiniteTableColumnValueFormat,
  options: {
    /**
     * The locale used when the format has none (the grid's `locale` prop).
     */
    locale?: string;
    /**
     * Whether date strings and timestamps are read as dates.
     */
    parseDates?: boolean;
  } = {},
): ValueFormatFn {
  const locale = format.locale ?? options.locale;
  const isNumber = isOptions((format as NumberValueFormat).number);
  const parse = !isNumber && !!options.parseDates;
  const key = `${locale ?? ''}\u0000${parse ? 1 : 0}`;

  let fns = fnCache.get(format);
  if (!fns) {
    fns = new Map();
    fnCache.set(format, fns);
  }
  let fn = fns.get(key);
  if (!fn) {
    fn = isNumber
      ? createNumberFn(format as NumberValueFormat, locale)
      : createDateFn(
          (format as { date: Intl.DateTimeFormatOptions }).date,
          locale,
          parse,
        );
    fns.set(key, fn);
  }
  return fn;
}

/**
 * The text of a `Date` a column shows with no format: the date, in the given
 * locale (the browser's when there is none, or when it isn't a valid one).
 */
export function formatDateValue(date: Date, locale: string | undefined) {
  if (locale) {
    try {
      return date.toLocaleDateString(locale);
    } catch {
      // not a locale `Intl` knows: fall through to the browser's
    }
  }
  return date.toLocaleDateString();
}
