import { toDateValue } from '../toDateValue';

export const numberComparator = function (
  first: number,
  second: number,
): number {
  return first - second;
};

/**
 * Locales in which `a.localeCompare(b)` is the faster way to compare strings.
 *
 * `a.localeCompare(b)` and `new Intl.Collator().compare(a, b)` always give
 * the same result - they only differ in speed. V8 (Chrome, Edge, Node.js) has
 * a fast path for `localeCompare`, which applies when the default locale is
 * exactly one of the tags below (so "en-US" and "de", but not "en-AU" or
 * "de-DE"): there, `localeCompare` is 2-3x faster than a collator on ASCII
 * strings. In every other locale it is the other way around: a collator that
 * is created once is almost 2x faster than `localeCompare`.
 *
 * The list was measured in Chromium 136. If it gets out of date, or in other
 * browsers, the only consequence is using the slower of two correct options.
 */
const LOCALES_WITH_FAST_LOCALE_COMPARE = new Set([
  'ca',
  'de',
  'de-AT',
  'en',
  'en-DE',
  'en-GB',
  'en-US',
  'fi',
  'fr',
  'id',
  'id-ID',
  'it',
  'ms',
  'nl',
  'pl',
  'pt',
  'ro',
  'sl',
  'sv',
  'sw',
  'vi',
]);

// undefined: not decided yet. null: use localeCompare
let collator: Intl.Collator | null | undefined;

function getCollator(): Intl.Collator | null {
  try {
    const defaultCollator = new Intl.Collator();
    return LOCALES_WITH_FAST_LOCALE_COMPARE.has(
      defaultCollator.resolvedOptions().locale,
    )
      ? null
      : defaultCollator;
  } catch (ex) {
    return null;
  }
}

/**
 * Compares strings in the order of the default locale, like
 * `first.localeCompare(second)` does - see LOCALES_WITH_FAST_LOCALE_COMPARE.
 */
export const stringComparator = function (
  first: string,
  second: string,
): number {
  first = `${first}`;
  second = `${second}`;

  if (collator === undefined) {
    collator = getCollator();
  }

  return collator
    ? collator.compare(first, second)
    : first.localeCompare(second);
};

/**
 * The time of a value of a date column, for sorting: a `Date`, epoch
 * milliseconds, an ISO date or date-time string (read the way the grid
 * formats it, see toDateValue), or an object whose `valueOf()` is a time
 * (eg a dayjs or moment date). NaN for a value that isn't a date: null,
 * undefined, an empty or other string, an invalid date.
 */
export function toSortTime(value: unknown): number {
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : NaN;
  }
  if (typeof value === 'string') {
    const date = toDateValue(value);
    return date ? date.getTime() : NaN;
  }
  if (value != null && typeof value === 'object') {
    const time = Number(value);
    return Number.isFinite(time) ? time : NaN;
  }
  return NaN;
}

/**
 * Values that aren't dates (NaN) are equal to each other and come before
 * all dates, so the order is the same on every sort.
 */
function compareSortTimes(first: number, second: number): number {
  if (first !== first) {
    return second !== second ? 0 : -1;
  }
  if (second !== second) {
    return 1;
  }
  return first < second ? -1 : first > second ? 1 : 0;
}

/**
 * Compares dates: `Date` objects, epoch milliseconds and ISO date strings
 * (see toSortTime). Values that aren't dates come first, in ascending order.
 */
export const dateComparator = function (first: any, second: any): number {
  return compareSortTimes(toSortTime(first), toSortTime(second));
};

/**
 * The same order as `dateComparator`, but each date string is read once:
 * a sort compares every value many times.
 */
export function createDateComparatorForOneSort() {
  const stringTimes = new Map<string, number>();

  const getTime = (value: unknown) => {
    if (typeof value !== 'string') {
      return toSortTime(value);
    }
    let time = stringTimes.get(value);
    if (time === undefined) {
      time = toSortTime(value);
      stringTimes.set(value, time);
    }
    return time;
  };

  return (first: any, second: any): number =>
    compareSortTimes(getTime(first), getTime(second));
}

export const defaultSortTypes: {
  [key: string]: (first: any, second: any) => number;
} = {
  number: numberComparator,
  string: stringComparator,
  date: dateComparator,
};

export default defaultSortTypes;
