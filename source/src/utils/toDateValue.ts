// Reads a value of a date column as a date. Shared by the grid (a column
// with a date `valueFormat`) and the export (date cells), so both agree on
// what is a date.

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
 * A value of a date column as a Date: a Date, epoch milliseconds, an ISO
 * date or date-time string become a Date carrying the local wall-clock
 * parts (a date-only string is that calendar day, with no time zone shift).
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
