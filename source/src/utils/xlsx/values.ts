// The rules that decide how a JavaScript value is written to a cell. They are
// shared by the xlsx and CSV writers, so both give a value the same type.
//
// - The type comes from the JavaScript type, never from the text: a string
//   is text whatever it looks like.
// - null, undefined and '' write no value; 0 and false are values.
// - NaN, ±Infinity and an invalid Date write no value and are reported as
//   value-dropped.
// - A Date before 1900-01-01 or after 9999-12-31 (local) is written as its
//   text, YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss.
// - A number whose integer part has more than 15 significant digits is still
//   a number, reported as digits-cut (Excel keeps 15).
// - A bigint with at most 15 digits is a number; a longer one is its exact
//   text, reported as digits-cut.
// - Anything else (objects, functions, symbols) writes no value and is
//   reported as value-dropped.

import { dateToText, isDateInExcelRange, isInvalidDate } from './dates';

export type CellValueKind = 'empty' | 'number' | 'boolean' | 'text' | 'date';

export type EncodedCellValue = {
  kind: CellValueKind;
  /**
   * kind 'number': the number (never -0). kind 'boolean': 1 or 0.
   */
  number: number;
  /**
   * kind 'text': the text.
   */
  text: string;
  /**
   * kind 'date': a valid Date inside Excel's range.
   */
  date: Date | null;
  /**
   * The value couldn't be written and was left empty: report value-dropped.
   */
  dropped: boolean;
  /**
   * Excel keeps fewer digits than the value has: report digits-cut.
   */
  digitsCut: boolean;
};

export const EXCEL_DIGITS = 15;

/**
 * A reusable result object for `encodeCellValue`, so the value path makes no
 * allocation per cell.
 */
export function createEncodedCellValue(): EncodedCellValue {
  return {
    kind: 'empty',
    number: 0,
    text: '',
    date: null,
    dropped: false,
    digitsCut: false,
  };
}

/**
 * NaN, Infinity and -Infinity: numbers a cell can't hold.
 */
export function isDroppedNumber(value: number): boolean {
  return !isFinite(value);
}

/**
 * The number of significant digits of a digit string: leading and trailing
 * zeros don't count.
 */
function significantDigits(digits: string): number {
  let start = 0;
  let end = digits.length;
  while (start < end && digits.charCodeAt(start) === 48) {
    start++;
  }
  while (end > start && digits.charCodeAt(end - 1) === 48) {
    end--;
  }
  return end - start;
}

/**
 * True when the integer part of a finite number has more than 15
 * significant digits, so Excel can't keep it exactly (1234567890123456 is
 * cut, 1e21 is not).
 */
export function hasMoreThan15Digits(value: number): boolean {
  value = Math.abs(value);
  if (value < 1e15 || !isFinite(value)) {
    return false;
  }
  const text = String(value);
  const exponent = text.indexOf('e');
  if (exponent === -1) {
    const point = text.indexOf('.');
    return (
      significantDigits(point === -1 ? text : text.slice(0, point)) >
      EXCEL_DIGITS
    );
  }
  // 1.2345e+21: every mantissa digit is in the integer part
  return (
    significantDigits(text.slice(0, exponent).replace('.', '')) > EXCEL_DIGITS
  );
}

/**
 * A bigint as a number when it has at most 15 digits, else as its exact
 * text (`digitsCut: true`).
 */
export function bigintToCell(
  value: bigint,
):
  | { number: number; text: null; digitsCut: false }
  | { number: null; text: string; digitsCut: true } {
  const text = String(value);
  const digits = text.charCodeAt(0) === 45 ? text.length - 1 : text.length;
  if (digits <= EXCEL_DIGITS) {
    return { number: Number(value), text: null, digitsCut: false };
  }
  return { number: null, text, digitsCut: true };
}

function setEmpty(out: EncodedCellValue, dropped: boolean) {
  out.kind = 'empty';
  out.dropped = dropped;
  return out;
}

/**
 * Applies the value rules above to `value` and writes the result into `out`
 * (which it returns).
 */
export function encodeCellValue(
  value: unknown,
  out: EncodedCellValue,
): EncodedCellValue {
  out.dropped = false;
  out.digitsCut = false;
  out.date = null;
  switch (typeof value) {
    case 'string':
      if (value === '') {
        return setEmpty(out, false);
      }
      out.kind = 'text';
      out.text = value;
      return out;
    case 'number':
      if (!isFinite(value)) {
        return setEmpty(out, true);
      }
      out.kind = 'number';
      out.number = value === 0 ? 0 : value;
      out.digitsCut = hasMoreThan15Digits(value);
      return out;
    case 'boolean':
      out.kind = 'boolean';
      out.number = value ? 1 : 0;
      return out;
    case 'bigint': {
      const cell = bigintToCell(value);
      if (cell.text === null) {
        out.kind = 'number';
        out.number = cell.number === 0 ? 0 : cell.number;
      } else {
        out.kind = 'text';
        out.text = cell.text;
        out.digitsCut = true;
      }
      return out;
    }
    case 'undefined':
      return setEmpty(out, false);
    case 'object':
      if (value === null) {
        return setEmpty(out, false);
      }
      if (value instanceof Date) {
        if (isInvalidDate(value)) {
          return setEmpty(out, true);
        }
        if (!isDateInExcelRange(value)) {
          out.kind = 'text';
          out.text = dateToText(value);
          return out;
        }
        out.kind = 'date';
        out.date = value;
        return out;
      }
      return setEmpty(out, true);
    default:
      return setEmpty(out, true);
  }
}
