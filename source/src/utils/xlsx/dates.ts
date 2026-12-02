// Excel date serials. A serial counts days from 1899-12-30, with the time of
// day as the fraction, from the date's local wall-clock parts: the cell shows
// the day and time the user saw, in every time zone, also across DST changes.

const DAY_MS = 86400000;
// Date.UTC(1899, 11, 30)
const EPOCH_MS = -2209161600000;

/**
 * Milliseconds since 1970 of the given UTC parts. Unlike `Date.UTC`, years
 * 0-99 are not moved to the 1900s.
 */
function utcFromParts(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number,
  seconds: number,
  ms: number,
): number {
  const time = Date.UTC(year, month, day, hours, minutes, seconds, ms);
  if (year >= 0 && year < 100) {
    const date = new Date(time);
    date.setUTCFullYear(year);
    return date.getTime();
  }
  return time;
}

/**
 * The Excel serial of a `Date`, from its local wall-clock parts:
 * `(Date.UTC(parts) - Date.UTC(1899, 11, 30)) / 86400000`, minus 1 below 61
 * (Excel counts a 1900-02-29 that didn't exist, so 1900-01-01 is 1 and
 * 1900-03-01 is 61).
 */
export function toExcelSerial(date: Date): number {
  const time = utcFromParts(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );
  const serial = (time - EPOCH_MS) / DAY_MS;
  return serial < 61 ? serial - 1 : serial;
}

/**
 * True for a `Date` whose time is not a number.
 */
export function isInvalidDate(date: Date): boolean {
  return isNaN(date.getTime());
}

/**
 * True when Excel can hold the date as a serial: local 1900-01-01 to
 * 9999-12-31.
 */
export function isDateInExcelRange(date: Date): boolean {
  const year = date.getFullYear();
  return year >= 1900 && year <= 9999;
}

/**
 * True when the local time of day isn't midnight.
 */
export function dateHasTime(date: Date): boolean {
  return (
    date.getHours() !== 0 ||
    date.getMinutes() !== 0 ||
    date.getSeconds() !== 0 ||
    date.getMilliseconds() !== 0
  );
}

function pad(value: number, length: number): string {
  let text = String(value);
  while (text.length < length) {
    text = '0' + text;
  }
  return text;
}

/**
 * The local wall-clock parts as text: `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm:ss`
 * when the date has a time (`.sss` added when it has milliseconds). Years
 * outside 0-9999 get a sign and six digits, as in `toISOString`.
 */
export function dateToText(date: Date): string {
  const year = date.getFullYear();
  const yearText =
    year >= 0 && year <= 9999
      ? pad(year, 4)
      : (year < 0 ? '-' : '+') + pad(Math.abs(year), 6);
  let text =
    yearText + '-' + pad(date.getMonth() + 1, 2) + '-' + pad(date.getDate(), 2);
  if (dateHasTime(date)) {
    text +=
      'T' +
      pad(date.getHours(), 2) +
      ':' +
      pad(date.getMinutes(), 2) +
      ':' +
      pad(date.getSeconds(), 2);
    const ms = date.getMilliseconds();
    if (ms) {
      text += '.' + pad(ms, 3);
    }
  }
  return text;
}

/**
 * The built-in number formats used for dates that have no format of their
 * own: 14 is the reader's regional short date, 22 the short date and time.
 */
export const DATE_FORMAT_ID = 14;
export const DATE_TIME_FORMAT_ID = 22;
