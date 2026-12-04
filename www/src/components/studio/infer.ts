/*
 * Turning pasted or loaded rows into columns: parsing CSV / JSON, guessing
 * each field's type and format, and picking a primary key.
 */

import {
  type ColumnFormat,
  type ColumnSpec,
  type ColumnType,
  humanize,
} from './spec';

/** RFC 4180 CSV: quoted fields, escaped quotes, CRLF or LF; the delimiter is detected */
export function parseCsv(text: string): Record<string, unknown>[] {
  const source = text.replace(/^﻿/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = [',', ';', '\t', '|'].reduce((best, candidate) =>
    firstLine.split(candidate).length > firstLine.split(best).length
      ? candidate
      : best,
  );

  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && field === '') {
      quoted = true;
    } else if (char === delimiter) {
      record.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') {
        i++;
      }
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || record.length) {
    record.push(field);
    records.push(record);
  }

  const nonEmpty = records.filter((row) =>
    row.some((cell) => cell.trim() !== ''),
  );
  if (nonEmpty.length < 2) {
    throw new Error('The CSV needs a header row and at least one data row.');
  }
  const headers = uniqueHeaders(nonEmpty[0]);
  return nonEmpty.slice(1).map((row) => {
    const item: Record<string, unknown> = {};
    headers.forEach((header, index) => {
      item[header] = coerce(row[index] ?? '');
    });
    return item;
  });
}

function uniqueHeaders(headers: string[]) {
  const seen = new Map<string, number>();
  return headers.map((raw, index) => {
    const base = raw.trim() || `column${index + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count ? `${base}${count + 1}` : base;
  });
}

const NUMBER = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?([eE][-+]?\d+)?$/;

/** CSV cells are strings: numbers and booleans are turned into values */
function coerce(cell: string): unknown {
  const value = cell.trim();
  if (value === '') return null;
  if (NUMBER.test(value) && !/^0\d/.test(value)) {
    return Number(value.replace(/,/g, ''));
  }
  const lower = value.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  return value;
}

/** a JSON array of rows, or an object holding one (the first array property, or `path`) */
export function rowsFromJson(
  json: unknown,
  path?: string,
): Record<string, unknown>[] {
  let value = json;
  if (path) {
    for (const key of path.split('.').filter(Boolean)) {
      value = (value as Record<string, unknown> | null)?.[key];
    }
  } else if (value && !Array.isArray(value) && typeof value === 'object') {
    value = Object.values(value as object).find(Array.isArray) ?? value;
  }
  if (!Array.isArray(value)) {
    throw new Error(
      path
        ? `There is no array at "${path}".`
        : 'Expected an array of rows, or an object with one.',
    );
  }
  const rows = value.filter(
    (row): row is Record<string, unknown> =>
      !!row && typeof row === 'object' && !Array.isArray(row),
  );
  if (!rows.length) {
    throw new Error('The array holds no objects.');
  }
  return rows.map(flattenRow);
}

/**
 * Nested objects become flat fields, `{ address: { city } }` → `address_city`,
 * since a column's field is a top-level key; arrays become comma-separated text.
 */
function flattenRow(row: Record<string, unknown>) {
  const flat: Record<string, unknown> = {};
  const visit = (value: Record<string, unknown>, prefix: string) => {
    for (const [key, item] of Object.entries(value)) {
      const name = prefix ? `${prefix}_${key}` : key;
      if (
        item &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        !(item instanceof Date)
      ) {
        visit(item as Record<string, unknown>, name);
      } else {
        flat[name] = Array.isArray(item) ? item.join(', ') : item;
      }
    }
  };
  visit(row, '');
  return flat;
}

export function parsePasted(text: string): Record<string, unknown>[] {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Nothing to read: paste CSV or JSON.');
  }
  if (trimmed[0] === '[' || trimmed[0] === '{') {
    let json: unknown;
    try {
      json = JSON.parse(trimmed);
    } catch (error) {
      throw new Error(
        `This looks like JSON but doesn't parse: ${(error as Error).message}`,
      );
    }
    return rowsFromJson(json);
  }
  return parseCsv(trimmed);
}

const ISO_DATE =
  /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function typeOfValues(values: unknown[]): ColumnType {
  const present = values.filter(
    (value) => value !== null && value !== undefined && value !== '',
  );
  if (!present.length) return 'string';
  if (present.every((value) => typeof value === 'number')) return 'number';
  if (present.every((value) => typeof value === 'boolean')) return 'boolean';
  if (
    present.every((value) => typeof value === 'string' && ISO_DATE.test(value))
  ) {
    return 'date';
  }
  return 'string';
}

const CURRENCY_NAME =
  /(price|cost|amount|salary|revenue|total|notional|value|spend|income|budget|fee)/i;
const PERCENT_NAME = /(percent|pct|rate|ratio|margin)/i;

/** a first guess at the format, from the type and the field name */
export function defaultFormat(
  type: ColumnType,
  field: string,
  values: unknown[] = [],
): ColumnFormat {
  if (type === 'date') return { kind: 'date', style: 'medium' };
  if (type === 'boolean') return { kind: 'boolean', yes: 'Yes', no: 'No' };
  if (type !== 'number') return { kind: 'none' };
  if (/(^id$|Id$|_id$|year|count|qty|quantity)/i.test(field)) {
    return { kind: 'none' };
  }
  if (PERCENT_NAME.test(field)) {
    const numbers = values.filter(
      (value): value is number => typeof value === 'number',
    );
    const fraction =
      numbers.length > 0 && numbers.every((value) => Math.abs(value) <= 1);
    return {
      kind: 'percent',
      from: fraction ? 'fraction' : 'percent',
      decimals: 1,
    };
  }
  if (CURRENCY_NAME.test(field)) return { kind: 'currency', currency: 'USD' };
  const decimals = values.some(
    (value) => typeof value === 'number' && !Number.isInteger(value),
  )
    ? 2
    : 0;
  return { kind: 'number', decimals };
}

/** the columns of a set of rows, in the order fields first appear */
export function inferColumns(rows: Record<string, unknown>[]): ColumnSpec[] {
  const sample = rows.slice(0, 500);
  const fields: string[] = [];
  const seen = new Set<string>();
  for (const row of sample) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        fields.push(key);
      }
    }
  }
  return fields.map((field) => {
    const values = sample.map((row) => row[field]);
    const type = typeOfValues(values);
    return {
      field,
      header: humanize(field),
      type,
      visible: true,
      align: type === 'number' ? 'end' : undefined,
      format: defaultFormat(type, field, values),
    };
  });
}

/**
 * A field whose values are present and unique in every row, preferring the
 * usual names (id, key, code, sku). `undefined` when no field qualifies.
 */
export function guessPrimaryKey(
  rows: Record<string, unknown>[],
  columns: ColumnSpec[],
) {
  const preferred = /^(id|key|uuid|code|sku|symbol)$|(Id|_id|Key|Code)$/;
  const candidates = [...columns].sort(
    (a, b) => Number(preferred.test(b.field)) - Number(preferred.test(a.field)),
  );
  return candidates.find((column) => {
    if (column.type === 'boolean') return false;
    const values = new Set<unknown>();
    for (const row of rows) {
      const value = row[column.field];
      if (
        value === null ||
        value === undefined ||
        value === '' ||
        values.has(value)
      ) {
        return false;
      }
      values.add(value);
    }
    return true;
  })?.field;
}

/** the field added to rows that have no unique field */
export const ROW_ID_FIELD = 'rowId';

/**
 * Rows ready for a grid: when no field is unique, each row gets a
 * `rowId` (its index) to use as the primary key.
 */
export function prepareRows(rows: Record<string, unknown>[]) {
  const columns = inferColumns(rows);
  const primaryKey = guessPrimaryKey(rows, columns);
  if (primaryKey) {
    return { rows, columns, primaryKey, addedRowId: false };
  }
  const withIds = rows.map((row, index) => ({
    [ROW_ID_FIELD]: index + 1,
    ...row,
  }));
  const idColumn: ColumnSpec = {
    field: ROW_ID_FIELD,
    header: '#',
    type: 'number',
    visible: false,
    width: 70,
    align: 'end',
    format: { kind: 'none' },
  };
  return {
    rows: withIds,
    columns: [idColumn, ...columns],
    primaryKey: ROW_ID_FIELD,
    addedRowId: true,
  };
}
