import {
  formatDateValue,
  getValueFormatFn,
  isValueFormatData,
} from './valueFormat';

const usd = {
  number: { style: 'currency', currency: 'USD' },
  locale: 'en-US',
} as const;

describe('isValueFormatData', () => {
  it('is true for the number and the date form only', () => {
    expect(isValueFormatData({ number: {} })).toBe(true);
    expect(isValueFormatData({ date: { dateStyle: 'medium' } })).toBe(true);
    expect(isValueFormatData(() => 'x')).toBe(false);
    expect(isValueFormatData({})).toBe(false);
    expect(isValueFormatData({ number: 2 })).toBe(false);
    expect(isValueFormatData(undefined)).toBe(false);
    expect(isValueFormatData(null)).toBe(false);
    expect(isValueFormatData('0.00')).toBe(false);
  });
});

describe('getValueFormatFn: a number format', () => {
  it('formats numbers and bigints', () => {
    const format = getValueFormatFn(usd);
    expect(format(1234.5)).toBe('$1,234.50');
    expect(format(-3)).toBe('-$3.00');
    expect(format(0)).toBe('$0.00');
    expect(format(BigInt(12))).toBe('$12.00');
  });

  it('writes the prefix and the suffix around the number', () => {
    const format = getValueFormatFn({
      number: { maximumFractionDigits: 1 },
      locale: 'en-US',
      prefix: '~ ',
      suffix: ' kg',
    });
    expect(format(1200.26)).toBe('~ 1,200.3 kg');
  });

  it('leaves what is not a number as it is, and shows nothing for NaN', () => {
    const format = getValueFormatFn(usd);
    const date = new Date(2024, 0, 5);
    const object = { a: 1 };
    expect(format('12')).toBe('12');
    expect(format(true)).toBe(true);
    expect(format(date)).toBe(date);
    expect(format(object)).toBe(object);
    expect(format(null)).toBe(null);
    expect(format(undefined)).toBe(undefined);
    expect(format(NaN)).toBe('');
  });

  it('takes the locale of the format, then the one of the grid', () => {
    const plain = { number: { minimumFractionDigits: 2 } };
    expect(getValueFormatFn(plain, { locale: 'de-DE' })(1234.5)).toBe(
      '1.234,50',
    );
    expect(getValueFormatFn(plain, { locale: 'en-US' })(1234.5)).toBe(
      '1,234.50',
    );
    expect(
      getValueFormatFn(
        { ...plain, locale: 'en-US' },
        { locale: 'de-DE' },
      )(1234.5),
    ).toBe('1,234.50');
  });
});

describe('getValueFormatFn: a date format', () => {
  const long = {
    date: { year: 'numeric', month: 'short', day: '2-digit' },
    locale: 'en-US',
  } as const;

  it('formats Date values', () => {
    expect(getValueFormatFn(long)(new Date(2024, 0, 5))).toBe('Jan 05, 2024');
  });

  it('shows nothing for an invalid date', () => {
    expect(getValueFormatFn(long)(new Date(NaN))).toBe('');
    expect(getValueFormatFn(long, { parseDates: true })(NaN)).toBe('');
  });

  it('reads date strings and timestamps only in a date column', () => {
    const inDateColumn = getValueFormatFn(long, { parseDates: true });
    expect(inDateColumn('2024-01-05')).toBe('Jan 05, 2024');
    expect(inDateColumn('2024-01-05T10:30:00')).toBe('Jan 05, 2024');
    expect(inDateColumn(new Date(2024, 0, 5).getTime())).toBe('Jan 05, 2024');
    // not a date: shown as it is
    expect(inDateColumn('soon')).toBe('soon');
    expect(inDateColumn('2024-13-45')).toBe('2024-13-45');
    expect(inDateColumn(null)).toBe(null);

    const elsewhere = getValueFormatFn(long);
    expect(elsewhere('2024-01-05')).toBe('2024-01-05');
    expect(elsewhere(1704409200000)).toBe(1704409200000);
  });

  it('keeps the calendar day of a date-only string in any time zone', () => {
    const format = getValueFormatFn(
      { date: { dateStyle: 'short' }, locale: 'en-US' },
      { parseDates: true },
    );
    expect(format('2024-03-01')).toBe('3/1/24');
  });
});

describe('getValueFormatFn: the cache', () => {
  it('gives the same function for the same format, locale and column kind', () => {
    const format = { number: { maximumFractionDigits: 0 } };
    const a = getValueFormatFn(format, { locale: 'en-US' });
    expect(getValueFormatFn(format, { locale: 'en-US' })).toBe(a);
    expect(getValueFormatFn(format, { locale: 'de-DE' })).not.toBe(a);
  });

  it('creates one Intl formatter for equal formats written twice', () => {
    const create = jest.spyOn(Intl, 'NumberFormat');
    try {
      const options = { minimumFractionDigits: 3, maximumFractionDigits: 3 };
      const first = getValueFormatFn({ number: { ...options } });
      const second = getValueFormatFn({ number: { ...options } });
      expect(first(1)).toBe(second(1));
      expect(create).toHaveBeenCalledTimes(1);
    } finally {
      create.mockRestore();
    }
  });
});

describe('getValueFormatFn: options Intl refuses', () => {
  it('shows the values as they are and warns once', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const bad = { number: { style: 'currency' } } as any; // no currency
      const format = getValueFormatFn(bad);
      expect(format(12)).toBe(12);
      getValueFormatFn({ ...bad })(13);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain('valueFormat');

      const badLocale = getValueFormatFn(
        { number: {} },
        { locale: 'not a locale' },
      );
      expect(badLocale(5)).toBe(5);
    } finally {
      warn.mockRestore();
    }
  });
});

describe('formatDateValue', () => {
  const date = new Date(2024, 0, 5);
  it('uses the locale it is given', () => {
    expect(formatDateValue(date, 'en-US')).toBe('1/5/2024');
    expect(formatDateValue(date, 'de-DE')).toBe('5.1.2024');
  });
  it('falls back to the browser locale', () => {
    expect(formatDateValue(date, undefined)).toBe(date.toLocaleDateString());
    expect(formatDateValue(date, 'not a locale')).toBe(
      date.toLocaleDateString(),
    );
  });
});
