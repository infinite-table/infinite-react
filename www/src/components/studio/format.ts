/*
 * The column formats as the grid's `valueFormat`, for the live preview
 * (runtime.tsx) and for the code generator (codegen/model.ts), which writes
 * the same formats as code: keep the two in step.
 *
 * Number, currency and percent formats are `Intl` options (valueFormatFor):
 * the grid formats the cells with them, and an Excel export writes the
 * numbers with the same number format. Dates and booleans are functions
 * (formatterFor).
 */

import type { InfiniteTableColumnValueFormat } from '@infinite-table/infinite-react';

import type { ColumnFormat } from './spec';

/** a currency code `Intl` takes (three letters), or USD */
export function currencyCode(text: string) {
  const code = text.toUpperCase().replace(/[^A-Z]/g, '');
  return /^[A-Z]{3}$/.test(code) ? code : 'USD';
}

/** the formats that are `Intl` number options, as a column's `valueFormat` */
export function valueFormatFor(
  format: ColumnFormat,
): InfiniteTableColumnValueFormat | null {
  switch (format.kind) {
    case 'number':
      return {
        number: {
          minimumFractionDigits: format.decimals,
          maximumFractionDigits: format.decimals,
        },
      };
    case 'currency':
      return {
        number: { style: 'currency', currency: currencyCode(format.currency) },
      };
    case 'percent':
      // 0.08 → 8%; a value that is a percentage already (8) only gets the sign
      return format.from === 'percent'
        ? { number: { maximumFractionDigits: format.decimals }, suffix: '%' }
        : {
            number: {
              style: 'percent',
              maximumFractionDigits: format.decimals,
            },
          };
    default:
      return null;
  }
}

const parseDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);

/** the formats that are functions, as a column's `valueFormat` */
export function formatterFor(
  format: ColumnFormat,
): ((value: unknown) => string) | null {
  switch (format.kind) {
    case 'date': {
      const intl = new Intl.DateTimeFormat(undefined, {
        dateStyle: format.style,
      });
      return (value) => {
        if (typeof value !== 'string' || !value)
          return value == null ? '' : String(value);
        const date = parseDate(value);
        return Number.isNaN(date.getTime()) ? value : intl.format(date);
      };
    }
    case 'boolean':
      return (value) => (value == null ? '' : value ? format.yes : format.no);
    default:
      return null;
  }
}

export const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CHF',
  'CAD',
  'AUD',
  'CNY',
  'INR',
  'RON',
];
