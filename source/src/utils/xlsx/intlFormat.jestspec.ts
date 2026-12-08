import type { ExcelIntlFormat } from '../../components/InfiniteTable/export/types';
import { intlToExcelFormat } from './intlFormat';

function translate(format: ExcelIntlFormat) {
  let dropped = 0;
  const code = intlToExcelFormat(format, (n) => (dropped += n));
  return { code, dropped: dropped > 0 };
}

const cases: [string, ExcelIntlFormat, string | undefined, boolean][] = [
  [
    'two decimals',
    {
      number: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
      locale: 'en-US',
    },
    '#,##0.00',
    false,
  ],
  [
    'no decimals',
    { number: { maximumFractionDigits: 0 }, locale: 'en-US' },
    '#,##0',
    false,
  ],
  ['the Intl default', { number: {}, locale: 'en-US' }, '#,##0.###', false],
  [
    'no grouping, fixed decimals',
    {
      number: {
        useGrouping: false,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
      locale: 'en-US',
    },
    '0.00',
    false,
  ],
  [
    'no grouping, optional decimals',
    {
      number: { useGrouping: false, maximumFractionDigits: 3 },
      locale: 'en-US',
    },
    'General',
    false,
  ],
  [
    'minimum integer digits',
    {
      number: {
        minimumIntegerDigits: 3,
        useGrouping: false,
        maximumFractionDigits: 0,
      },
      locale: 'en-US',
    },
    '000',
    false,
  ],
  [
    'minimum integer digits, grouped',
    {
      number: { minimumIntegerDigits: 2, maximumFractionDigits: 0 },
      locale: 'en-US',
    },
    '#,#00',
    false,
  ],
  [
    'percent',
    { number: { style: 'percent' }, locale: 'en-US' },
    '#,##0%',
    false,
  ],
  [
    'percent, fr-FR',
    {
      number: {
        style: 'percent',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      },
      locale: 'fr-FR',
    },
    '#,##0.0" "%',
    false,
  ],
  [
    'EUR in en-US',
    { number: { style: 'currency', currency: 'EUR' }, locale: 'en-US' },
    '"€"#,##0.00',
    false,
  ],
  [
    'EUR in de-DE',
    { number: { style: 'currency', currency: 'EUR' }, locale: 'de-DE' },
    '#,##0.00" €"',
    false,
  ],
  [
    'JPY in ja-JP',
    { number: { style: 'currency', currency: 'JPY' }, locale: 'ja-JP' },
    '"￥"#,##0',
    false,
  ],
  [
    'accounting',
    {
      number: {
        style: 'currency',
        currency: 'USD',
        currencySign: 'accounting',
      },
      locale: 'en-US',
    },
    '"$"#,##0.00;("$"#,##0.00)',
    false,
  ],
  [
    'currency code',
    {
      number: { style: 'currency', currency: 'USD', currencyDisplay: 'code' },
      locale: 'en-US',
    },
    '"USD "#,##0.00',
    false,
  ],
  [
    'sign always',
    {
      number: {
        signDisplay: 'always',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
      locale: 'en-US',
    },
    '+#,##0.00;-#,##0.00;+#,##0.00',
    false,
  ],
  [
    'sign except zero',
    {
      number: { signDisplay: 'exceptZero', maximumFractionDigits: 0 },
      locale: 'en-US',
    },
    '+#,##0;-#,##0;#,##0',
    false,
  ],
  [
    'scientific',
    {
      number: {
        notation: 'scientific',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
      locale: 'en-US',
    },
    '0.00E+00',
    false,
  ],
  [
    'engineering',
    {
      number: {
        notation: 'engineering',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
      locale: 'en-US',
    },
    '##0.00E+00',
    false,
  ],
  [
    'compact is dropped',
    { number: { notation: 'compact' }, locale: 'en-US' },
    undefined,
    true,
  ],
  [
    'significant digits are dropped',
    { number: { maximumSignificantDigits: 3 }, locale: 'en-US' },
    '#,##0',
    true,
  ],
  [
    'unit',
    {
      number: {
        style: 'unit',
        unit: 'kilometer-per-hour',
        maximumFractionDigits: 0,
      },
      locale: 'en-US',
    },
    '#,##0" km/h"',
    false,
  ],
  [
    'prefix and suffix',
    {
      number: { maximumFractionDigits: 1 },
      prefix: 'approx ',
      suffix: ' kg',
      locale: 'en-US',
    },
    '"approx "#,##0.#" kg"',
    false,
  ],
  [
    'non-Latin digits are reported',
    { number: { maximumFractionDigits: 0 }, locale: 'ar-EG' },
    '#,##0',
    true,
  ],
  [
    'numeric date, en-US',
    {
      date: { year: 'numeric', month: '2-digit', day: '2-digit' },
      locale: 'en-US',
    },
    'mm"/"dd"/"yyyy',
    false,
  ],
  [
    'numeric date, de-DE',
    {
      date: { year: 'numeric', month: '2-digit', day: '2-digit' },
      locale: 'de-DE',
    },
    'dd"."mm"."yyyy',
    false,
  ],
  [
    'numeric date, ja-JP',
    {
      date: { year: 'numeric', month: '2-digit', day: '2-digit' },
      locale: 'ja-JP',
    },
    'yyyy"/"mm"/"dd',
    false,
  ],
  [
    'dateStyle medium',
    { date: { dateStyle: 'medium' }, locale: 'en-US' },
    'mmm" "d", "yyyy',
    false,
  ],
  [
    'dateStyle full',
    { date: { dateStyle: 'full' }, locale: 'en-US' },
    'dddd", "mmmm" "d", "yyyy',
    false,
  ],
  [
    '24-hour time',
    {
      date: {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      },
      locale: 'en-GB',
    },
    'hh":"mm":"ss',
    false,
  ],
  [
    '12-hour time',
    { date: { hour: 'numeric', minute: '2-digit' }, locale: 'en-US' },
    'h":"mm" "AM/PM',
    false,
  ],
  [
    'a lone minute is dropped',
    { date: { minute: '2-digit' }, locale: 'en-US' },
    undefined,
    true,
  ],
  [
    'month name, fr-FR',
    { date: { year: 'numeric', month: 'long' }, locale: 'fr-FR' },
    'mmmm" "yyyy',
    false,
  ],
  [
    'fractional seconds',
    {
      date: {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3,
        hour12: false,
      },
      locale: 'de-DE',
    },
    'hh":"mm":"ss.000',
    false,
  ],
  [
    'a time zone is dropped',
    { date: { year: 'numeric', timeZone: 'UTC' }, locale: 'en-US' },
    'yyyy',
    true,
  ],
  [
    'an era is dropped with its literal',
    { date: { year: 'numeric', era: 'short' }, locale: 'en-US' },
    'yyyy',
    true,
  ],
];

describe('intlToExcelFormat', () => {
  it.each(cases)('%s', (_title, format, code, dropped) => {
    const result = translate(format);
    // locales differ in which no-break space they use (U+00A0, U+202F)
    const normalize = (c: string | undefined) =>
      c?.replace(/[\u00a0\u202f]/g, ' ');
    expect(normalize(result.code)).toBe(normalize(code));
    expect(result.dropped).toBe(dropped);
  });

  it('reads numeric fields of non-Latin locales', () => {
    const result = translate({
      date: { year: 'numeric', month: 'numeric', day: 'numeric' },
      locale: 'ar-EG',
    });
    expect(result.code).toMatch(/^d.*m.*yyyy$/);
    expect(result.code).not.toContain('mmm');
    expect(result.dropped).toBe(true);
  });
});
