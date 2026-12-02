import {
  bigintToCell,
  createEncodedCellValue,
  encodeCellValue,
  hasMoreThan15Digits,
  isDroppedNumber,
} from './values';

const encode = (value: unknown) => {
  const result = encodeCellValue(value, createEncodedCellValue());
  return { ...result };
};

describe('cell value rules', () => {
  test('strings stay text whatever they look like', () => {
    for (const text of [
      '00123',
      '0x1A',
      ' 12 ',
      '1e5',
      '20240115',
      '4111111111111111',
      'true',
      '=1+1',
      "'Tis",
    ]) {
      expect(encode(text)).toMatchObject({
        kind: 'text',
        text,
        dropped: false,
      });
    }
  });

  test('empty values', () => {
    expect(encode('')).toMatchObject({ kind: 'empty', dropped: false });
    expect(encode(null)).toMatchObject({ kind: 'empty', dropped: false });
    expect(encode(undefined)).toMatchObject({ kind: 'empty', dropped: false });
    expect(encode(0)).toMatchObject({ kind: 'number', number: 0 });
    expect(encode(false)).toMatchObject({ kind: 'boolean', number: 0 });
  });

  test('numbers', () => {
    expect(Object.is(encode(-0).number, 0)).toBe(true);
    expect(encode(0.1 + 0.2)).toMatchObject({
      kind: 'number',
      number: 0.30000000000000004,
    });
    expect(encode(1e21)).toMatchObject({
      kind: 'number',
      number: 1e21,
      digitsCut: false,
    });
    expect(encode(1234567890123456)).toMatchObject({
      kind: 'number',
      digitsCut: true,
    });
    expect(encode(123456789012345)).toMatchObject({
      kind: 'number',
      digitsCut: false,
    });
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(isDroppedNumber(value)).toBe(true);
      expect(encode(value)).toMatchObject({ kind: 'empty', dropped: true });
    }
  });

  test('more than 15 significant digits in the integer part', () => {
    expect(hasMoreThan15Digits(999999999999999)).toBe(false);
    expect(hasMoreThan15Digits(1e15)).toBe(false);
    expect(hasMoreThan15Digits(1e15 + 1)).toBe(true);
    expect(hasMoreThan15Digits(-(2 ** 53))).toBe(true);
    expect(hasMoreThan15Digits(1e16)).toBe(false);
    expect(hasMoreThan15Digits(1.2345678901234567e25)).toBe(true);
    expect(hasMoreThan15Digits(1.5e25)).toBe(false);
    expect(hasMoreThan15Digits(1000000000000000.5)).toBe(false);
    expect(hasMoreThan15Digits(1234567890123456.5)).toBe(true);
    // fractions don't count
    expect(hasMoreThan15Digits(1.2345678901234567)).toBe(false);
  });

  test('bigint', () => {
    expect(bigintToCell(BigInt(123))).toEqual({
      number: 123,
      text: null,
      digitsCut: false,
    });
    expect(bigintToCell(BigInt('-999999999999999'))).toEqual({
      number: -999999999999999,
      text: null,
      digitsCut: false,
    });
    expect(bigintToCell(BigInt('1234567890123456789'))).toEqual({
      number: null,
      text: '1234567890123456789',
      digitsCut: true,
    });
    expect(encode(BigInt('1234567890123456789'))).toMatchObject({
      kind: 'text',
      text: '1234567890123456789',
      digitsCut: true,
    });
    expect(encode(BigInt(42))).toMatchObject({
      kind: 'number',
      number: 42,
      digitsCut: false,
    });
  });

  test('dates', () => {
    const date = new Date(2026, 0, 15);
    expect(encode(date)).toMatchObject({ kind: 'date', date });
    expect(encode(new Date('nope'))).toMatchObject({
      kind: 'empty',
      dropped: true,
    });
    expect(encode(new Date(1899, 11, 31))).toMatchObject({
      kind: 'text',
      text: '1899-12-31',
    });
    expect(encode(new Date(1899, 11, 31, 13, 5))).toMatchObject({
      kind: 'text',
      text: '1899-12-31T13:05:00',
    });
    expect(encode(new Date(10000, 0, 1))).toMatchObject({
      kind: 'text',
      text: '+010000-01-01',
    });
  });

  test('non-primitives are dropped', () => {
    expect(encode({})).toMatchObject({ kind: 'empty', dropped: true });
    expect(encode([1, 2])).toMatchObject({ kind: 'empty', dropped: true });
    expect(encode(() => 1)).toMatchObject({ kind: 'empty', dropped: true });
    expect(encode(Symbol('x'))).toMatchObject({ kind: 'empty', dropped: true });
  });

  test('the result object is reused', () => {
    const out = createEncodedCellValue();
    expect(encodeCellValue(1, out)).toBe(out);
    encodeCellValue(NaN, out);
    expect(out.dropped).toBe(true);
    encodeCellValue('x', out);
    expect(out.dropped).toBe(false);
  });
});
