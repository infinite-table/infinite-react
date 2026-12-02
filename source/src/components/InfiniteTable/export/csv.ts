import { createExportError } from '../../../utils/xlsx/errors';
import { createYielder } from '../../../utils/xlsx/yield';
import type { WarningSink } from '../../../utils/xlsx/types';
import type { CsvFormatOptions } from './types';

export type CsvSettings = {
  separator: string;
  decimalSeparator: '.' | ',';
  escapeFormulas: boolean;
};

export type CsvValue =
  | string
  | number
  | boolean
  | Date
  | bigint
  | null
  | undefined;

export type CsvSource = {
  /**
   * The header line's fields; undefined writes no header line.
   */
  header: string[] | undefined;
  columnCount: number;
  columnIds: (string | undefined)[];
  /**
   * The number of rows, when known.
   */
  rowCount?: number;
  /**
   * The rows' values, one array per row (an entry per column). The arrays
   * may be reused between rows.
   */
  rows: Iterable<ArrayLike<CsvValue>>;
};

/**
 * The decimal mark of the browser's locale, '.' or ','. A locale whose mark is
 * neither gets '.'.
 */
export function getLocaleDecimalSeparator(): '.' | ',' {
  try {
    const parts = new Intl.NumberFormat().formatToParts(1.5);
    for (const part of parts) {
      if (part.type === 'decimal') {
        return part.value === ',' ? ',' : '.';
      }
    }
  } catch {
    // no Intl: keep the default
  }
  return '.';
}

/**
 * The CSV options with their defaults: the decimal mark follows the browser's
 * locale, and the separator is ';' when the decimal mark is ','. Explicit
 * options win. Rejects options it can't write with EXPORT009.
 */
export function resolveCsvSettings(
  options: CsvFormatOptions | undefined,
): CsvSettings {
  const given = options ?? {};
  const { separator } = given;
  let { decimalSeparator } = given;

  if (separator !== undefined) {
    if (
      typeof separator !== 'string' ||
      separator.length !== 1 ||
      separator === '"' ||
      separator === '\r' ||
      separator === '\n'
    ) {
      throw createExportError(
        'EXPORT009',
        `The CSV separator must be one character other than a double quote, CR or LF; got ${JSON.stringify(
          separator,
        )}.`,
      );
    }
  }
  if (
    decimalSeparator !== undefined &&
    decimalSeparator !== '.' &&
    decimalSeparator !== ','
  ) {
    throw createExportError(
      'EXPORT009',
      `The CSV decimalSeparator must be '.' or ','; got ${JSON.stringify(
        decimalSeparator,
      )}.`,
    );
  }

  if (decimalSeparator === undefined) {
    decimalSeparator = separator === ',' ? '.' : getLocaleDecimalSeparator();
  }
  const resolvedSeparator =
    separator !== undefined ? separator : decimalSeparator === ',' ? ';' : ',';

  if (resolvedSeparator === ',' && decimalSeparator === ',') {
    throw createExportError(
      'EXPORT009',
      "The CSV separator and decimalSeparator can't both be ','.",
    );
  }

  return {
    separator: resolvedSeparator,
    decimalSeparator,
    escapeFormulas: given.escapeFormulas !== false,
  };
}

const FORMULA_START = /^[=+\-@\t\r\n＝＋－＠]/;

function pad(n: number, width = 2) {
  let s = String(n);
  while (s.length < width) {
    s = '0' + s;
  }
  return s;
}

function hasTime(date: Date) {
  return (
    date.getHours() !== 0 ||
    date.getMinutes() !== 0 ||
    date.getSeconds() !== 0 ||
    date.getMilliseconds() !== 0
  );
}

/**
 * A Date as local wall-clock text: YYYY-MM-DD, or YYYY-MM-DDTHH:mm:ss.
 */
export function formatLocalDate(date: Date, withTime: boolean) {
  const year = date.getFullYear();
  const y = year < 0 ? '-' + pad(-year, 4) : pad(year, 4);
  const day = `${y}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (!withTime) {
    return day;
  }
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds(),
  )}`;
}

/**
 * Quotes a field when it holds the separator, a double quote, CR or LF.
 */
export function quoteCsvField(text: string, separator: string) {
  if (
    text.indexOf(separator) !== -1 ||
    text.indexOf('"') !== -1 ||
    text.indexOf('\r') !== -1 ||
    text.indexOf('\n') !== -1
  ) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

function textField(text: string, settings: CsvSettings) {
  if (settings.escapeFormulas && FORMULA_START.test(text)) {
    text = "'" + text;
  }
  return quoteCsvField(text, settings.separator);
}

const CHUNK_SIZE = 65536;
const DATE_SAMPLE_ROWS = 1000;

/**
 * Writes CSV text into Blob parts: RFC 4180 quoting, CRLF between records and
 * no line break after the last one, a UTF-8 BOM at the start.
 */
export async function writeCsv(
  source: CsvSource,
  settings: CsvSettings,
  warnings: WarningSink,
  signal: AbortSignal | undefined,
): Promise<Blob> {
  const yielder = createYielder(signal);
  yielder.check();

  const parts: string[] = ['﻿'];
  let chunk = '';
  let firstRecord = true;
  const { separator, decimalSeparator } = settings;

  const pushRecord = (record: string) => {
    if (!firstRecord) {
      chunk += '\r\n';
    }
    firstRecord = false;
    chunk += record;
    if (chunk.length >= CHUNK_SIZE) {
      parts.push(chunk);
      chunk = '';
    }
  };

  if (source.header) {
    pushRecord(
      source.header.map((h) => textField(h, settings)).join(separator),
    );
  }

  const columnCount = source.columnCount;
  const dateWithTime: boolean[] = new Array(columnCount).fill(false);

  const valueText = (value: CsvValue, column: number): string => {
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'string') {
      return textField(value, settings);
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        warnings.add('value-dropped', {
          count: 1,
          columnId: source.columnIds[column],
        });
        return '';
      }
      const text = Object.is(value, -0) ? '0' : String(value);
      return decimalSeparator === '.'
        ? text
        : text.replace('.', decimalSeparator);
    }
    if (typeof value === 'bigint') {
      return String(value);
    }
    if (typeof value === 'boolean') {
      return value ? 'true' : 'false';
    }
    if (value instanceof Date) {
      if (isNaN(value.getTime())) {
        warnings.add('value-dropped', {
          count: 1,
          columnId: source.columnIds[column],
        });
        return '';
      }
      return formatLocalDate(value, dateWithTime[column]);
    }
    let text: string | undefined;
    try {
      text = JSON.stringify(value);
    } catch {
      text = undefined;
    }
    if (text === undefined) {
      warnings.add('value-dropped', {
        count: 1,
        columnId: source.columnIds[column],
      });
      return '';
    }
    return textField(text, settings);
  };

  const writeRow = (values: ArrayLike<CsvValue>) => {
    let record = '';
    for (let c = 0; c < columnCount; c++) {
      if (c > 0) {
        record += separator;
      }
      record += valueText(values[c], c);
    }
    pushRecord(record);
  };

  // date vs date-time is decided per column from the first rows, so a column
  // never mixes the two
  const buffered: CsvValue[][] = [];
  const iterator = source.rows[Symbol.iterator]();
  let done = false;
  while (buffered.length < DATE_SAMPLE_ROWS) {
    const next = iterator.next();
    if (next.done) {
      done = true;
      break;
    }
    const values = Array.from(next.value as ArrayLike<CsvValue>);
    for (let c = 0; c < columnCount; c++) {
      const v = values[c];
      if (v instanceof Date && !isNaN(v.getTime()) && hasTime(v)) {
        dateWithTime[c] = true;
      }
    }
    buffered.push(values);
    const pause = yielder.tick();
    if (pause) {
      await pause;
      yielder.check();
    }
  }
  for (const values of buffered) {
    writeRow(values);
  }
  buffered.length = 0;

  while (!done) {
    const next = iterator.next();
    if (next.done) {
      break;
    }
    writeRow(next.value);
    const pause = yielder.tick();
    if (pause) {
      await pause;
      yielder.check();
    }
  }

  if (chunk) {
    parts.push(chunk);
  }
  return new Blob(parts, { type: 'text/csv;charset=utf-8' });
}
