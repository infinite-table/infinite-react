/*
 * The column formats as functions, for the live preview. The code generator
 * (codegen/model.ts) writes the same formatting as code: keep the two in step.
 */

import type { ColumnFormat } from './spec';

const parseDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);

export function formatterFor(
  format: ColumnFormat,
): ((value: unknown) => string) | null {
  switch (format.kind) {
    case 'number': {
      const intl = new Intl.NumberFormat(undefined, {
        minimumFractionDigits: format.decimals,
        maximumFractionDigits: format.decimals,
      });
      return (value) =>
        typeof value === 'number'
          ? intl.format(value)
          : value == null
          ? ''
          : String(value);
    }
    case 'currency': {
      let intl: Intl.NumberFormat;
      try {
        intl = new Intl.NumberFormat(undefined, {
          style: 'currency',
          currency: format.currency,
        });
      } catch {
        intl = new Intl.NumberFormat(undefined, {
          style: 'currency',
          currency: 'USD',
        });
      }
      return (value) =>
        typeof value === 'number'
          ? intl.format(value)
          : value == null
          ? ''
          : String(value);
    }
    case 'percent': {
      const intl = new Intl.NumberFormat(undefined, {
        style: 'percent',
        maximumFractionDigits: format.decimals,
      });
      const scale = format.from === 'percent' ? 100 : 1;
      return (value) =>
        typeof value === 'number'
          ? intl.format(value / scale)
          : value == null
          ? ''
          : String(value);
    }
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
