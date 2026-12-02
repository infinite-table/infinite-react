import {
  cleanSheetName,
  makeUniqueSheetNames,
  quoteSheetName,
} from './sheetNames';

describe('sheet names', () => {
  test('forbidden characters, edges and length', () => {
    expect(cleanSheetName('a/b\\c?d*e[f]g:h')).toBe('abcdefgh');
    expect(cleanSheetName("'quoted'")).toBe('quoted');
    expect(cleanSheetName('  spaced  ')).toBe('spaced');
    expect(cleanSheetName('x'.repeat(40))).toBe('x'.repeat(31));
    expect(cleanSheetName('a'.repeat(30) + '😀')).toBe('a'.repeat(30));
    expect(cleanSheetName('')).toBe('Sheet1');
    expect(cleanSheetName('[]:', 'Fallback')).toBe('Fallback');
    expect(cleanSheetName(undefined)).toBe('Sheet1');
    expect(cleanSheetName('tab\there')).toBe('tabhere');
  });

  test('unique ignoring case', () => {
    expect(makeUniqueSheetNames(['A', 'a', 'A', undefined, ''])).toEqual([
      'A',
      'a (2)',
      'A (3)',
      'Sheet4',
      'Sheet5',
    ]);
    const long = 'y'.repeat(31);
    expect(makeUniqueSheetNames([long, long])).toEqual([
      long,
      'y'.repeat(27) + ' (2)',
    ]);
    expect(makeUniqueSheetNames(['Data', 'Data (2)', 'data'])).toEqual([
      'Data',
      'Data (2)',
      'data (3)',
    ]);
  });

  test('quoting for references', () => {
    expect(quoteSheetName("Bob's")).toBe("'Bob''s'");
    expect(quoteSheetName('Sheet1')).toBe("'Sheet1'");
  });
});
