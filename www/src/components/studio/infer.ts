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

/** "a, a, a2" → "a, a3, a2": a repeated header gets the first free number */
function uniqueHeaders(headers: string[]) {
  const bases = headers.map((raw, index) => raw.trim() || `column${index + 1}`);
  const used = new Set<string>();
  // the first of each header keeps its name, even when a renamed one would take it
  const first = new Set<number>();
  bases.forEach((base, index) => {
    if (!used.has(base)) {
      used.add(base);
      first.add(index);
    }
  });
  return bases.map((base, index) => {
    if (first.has(index)) return base;
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base}${n}`;
    used.add(name);
    return name;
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

const PLAIN_WORDS = new Set(['year', 'years', 'count', 'qty', 'quantity']);
const PERCENT_WORDS = new Set([
  'percent',
  'percentage',
  'pct',
  'rate',
  'ratio',
  'margin',
]);
const CURRENCY_WORDS = new Set([
  'price',
  'cost',
  'amount',
  'salary',
  'revenue',
  'total',
  'subtotal',
  'notional',
  'value',
  'spend',
  'income',
  'budget',
  'fee',
  'fees',
]);

function looksLikeIds(values: unknown[]) {
  const numbers = values.filter(
    (value): value is number => typeof value === 'number',
  );
  return (
    numbers.length > 0 &&
    numbers.every(Number.isInteger) &&
    new Set(numbers).size === numbers.length
  );
}

/** "unitPrice", "unit_price" or "Unit price" → ["unit", "price"] */
function wordsOf(field: string) {
  return field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** a first guess at the format, from the type and the field name */
export function defaultFormat(
  type: ColumnType,
  field: string,
  values: unknown[] = [],
): ColumnFormat {
  if (type === 'date') return { kind: 'date', style: 'medium' };
  if (type === 'boolean') return { kind: 'boolean', yes: 'Yes', no: 'No' };
  if (type !== 'number') return { kind: 'none' };
  // whole words, so `discount` or `account` is not a count
  const words = wordsOf(field);
  const has = (set: Set<string>) => words.some((word) => set.has(word));
  // `id`, `userId`, `user_id`; and `userid` or `CUSTOMERID` when the values
  // look like ids (distinct whole numbers), so `bid` prices stay numbers
  const last = words[words.length - 1] ?? '';
  if (last === 'id' || (last.endsWith('id') && looksLikeIds(values))) {
    return { kind: 'none' };
  }
  if (has(PERCENT_WORDS)) {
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
  if (has(PLAIN_WORDS)) return { kind: 'none' };
  if (has(CURRENCY_WORDS)) return { kind: 'currency', currency: 'USD' };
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
 * `rowId` (its index) to use as the primary key, or `rowId2`... when the
 * rows have a `rowId` field already.
 */
export function prepareRows(rows: Record<string, unknown>[]): {
  rows: Record<string, unknown>[];
  columns: ColumnSpec[];
  primaryKey: string;
  /** the field added as the primary key, if one was */
  addedRowId: string | null;
} {
  const columns = inferColumns(rows);
  const primaryKey = guessPrimaryKey(rows, columns);
  if (primaryKey) {
    return { rows, columns, primaryKey, addedRowId: null };
  }
  const fields = new Set(columns.map((column) => column.field));
  let idField = ROW_ID_FIELD;
  for (let n = 2; fields.has(idField); n++) idField = `${ROW_ID_FIELD}${n}`;
  const withIds = rows.map((row, index) => ({
    ...row,
    [idField]: index + 1,
  }));
  const idColumn: ColumnSpec = {
    field: idField,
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
    primaryKey: idField,
    addedRowId: idField,
  };
}
