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
 * Compares two values that are already strings, in the order of the default
 * locale, with the collator resolved once (see LOCALES_WITH_FAST_LOCALE_COMPARE).
 */
export function getStringValueComparator(): (
  first: string,
  second: string,
) => number {
  if (collator === undefined) {
    collator = getCollator();
  }

  if (collator) {
    const activeCollator = collator;
    return (first: string, second: string) =>
      activeCollator.compare(first, second);
  }

  return (first: string, second: string) => first.localeCompare(second);
}

// a string that is a plain number, eg epoch milliseconds or 20230115
const NUMBER_STRING = /^\s*[+-]?\d+(\.\d+)?\s*$/;

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * The time of a "YYYY-MM-DD" string, the same as toDateValue gives, without
 * a regular expression: date strings are read once per row in a sort.
 * Undefined when the string has another format (or a year below 100, which
 * toDateValue reads in its own way).
 */
function dateOnlyStringTime(value: string): number | undefined {
  if (value.length !== 10 || value[4] !== '-' || value[7] !== '-') {
    return undefined;
  }
  let y = 0;
  let m = 0;
  let d = 0;
  for (let i = 0; i < 10; i++) {
    if (i === 4 || i === 7) {
      continue;
    }
    const digit = value.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) {
      return undefined;
    }
    if (i < 4) {
      y = y * 10 + digit;
    } else if (i < 7) {
      m = m * 10 + digit;
    } else {
      d = d * 10 + digit;
    }
  }
  if (y < 100 || m < 1 || m > 12 || d < 1) {
    return y < 100 ? undefined : NaN;
  }
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = m === 2 && leap ? 29 : DAYS_IN_MONTH[m - 1];
  return d > days ? NaN : new Date(y, m - 1, d).getTime();
}

/**
 * The time of a value of a date column, for sorting: a `Date`, epoch
 * milliseconds, an ISO date or date-time string (read the way the grid
 * formats it, see toDateValue), or an object whose `valueOf()` is a time
 * (eg a dayjs or moment date). A string that is a plain number is sorted as
 * that number, as before ISO strings were read. NaN for a value that isn't
 * a date: null, undefined, an empty or other string, an invalid date.
 */
export function toSortTime(value: unknown): number {
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : NaN;
  }
  if (typeof value === 'string') {
    const time = dateOnlyStringTime(value);
    if (time !== undefined) {
      return time;
    }
    const date = toDateValue(value);
    if (date) {
      return date.getTime();
    }
    return NUMBER_STRING.test(value) ? Number(value) : NaN;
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
export function compareSortTimes(first: number, second: number): number {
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
