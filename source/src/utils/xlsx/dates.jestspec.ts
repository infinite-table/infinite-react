import {
  dateHasTime,
  dateToText,
  isDateInExcelRange,
  toExcelSerial,
} from './dates';

// These cases build dates from local parts, so they hold in every time zone.
// The time-zone specific cases (DST, offsets) run in child processes: see
// dates.tz.jestspec.ts.
describe('Excel date serials', () => {
  test("1900 around Excel's fake leap day", () => {
    expect(toExcelSerial(new Date(1900, 0, 1))).toBe(1);
    expect(toExcelSerial(new Date(1900, 1, 28))).toBe(59);
    expect(toExcelSerial(new Date(1900, 2, 1))).toBe(61);
    expect(toExcelSerial(new Date(1900, 0, 1, 12))).toBe(1.5);
  });

  test('known days', () => {
    expect(toExcelSerial(new Date(2026, 0, 15))).toBe(46037);
    expect(toExcelSerial(new Date(2000, 0, 1))).toBe(36526);
    expect(toExcelSerial(new Date(9999, 11, 31))).toBe(2958465);
    expect(toExcelSerial(new Date(2026, 0, 15, 10, 30))).toBe(46037.4375);
  });

  test('range and time checks', () => {
    expect(isDateInExcelRange(new Date(1899, 11, 31))).toBe(false);
    expect(isDateInExcelRange(new Date(1900, 0, 1))).toBe(true);
    expect(isDateInExcelRange(new Date(9999, 11, 31, 23, 59))).toBe(true);
    expect(isDateInExcelRange(new Date(10000, 0, 1))).toBe(false);
    expect(dateHasTime(new Date(2026, 0, 1))).toBe(false);
    expect(dateHasTime(new Date(2026, 0, 1, 0, 0, 0, 1))).toBe(true);
  });

  test('text for dates outside the range', () => {
    expect(dateToText(new Date(1899, 11, 31))).toBe('1899-12-31');
    expect(dateToText(new Date(1850, 5, 1, 8, 5, 3))).toBe(
      '1850-06-01T08:05:03',
    );
    expect(dateToText(new Date(1850, 5, 1, 8, 5, 3, 7))).toBe(
      '1850-06-01T08:05:03.007',
    );
    expect(dateToText(new Date(10000, 0, 1))).toBe('+010000-01-01');
    const year50 = new Date(2000, 0, 2);
    year50.setFullYear(50);
    expect(dateToText(year50)).toBe('0050-01-02');
  });
});
