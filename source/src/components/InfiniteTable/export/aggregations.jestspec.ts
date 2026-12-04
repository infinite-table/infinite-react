import { aggregationFromName, chooseAggregation } from './aggregations';
import { joinPrimitiveArray } from './cellValues';

describe('aggregationFromName', () => {
  test.each([
    ['sum', 'sum'],
    ['totalSalary', 'sum'],
    ['salary_sum', 'sum'],
    ['Total pay', 'sum'],
    ['avgAge', 'average'],
    ['Average age', 'average'],
    ['mean-price', 'average'],
    ['count', 'count'],
    ['rowCnt', 'count'],
    ['countA', 'countA'],
    ['COUNTA', 'countA'],
    ['minPrice', 'min'],
    ['MAX', 'max'],
    ['maximum_age', 'max'],
  ])('%s names %s', (name, fn) => {
    expect(aggregationFromName(name)).toBe(fn);
  });

  test.each([
    'discount',
    'Account',
    'admin',
    'summary',
    'consumption',
    'meaning',
    'maxed',
    'totals',
    'salary',
  ])('%s names no function: only whole words count', (name) => {
    expect(aggregationFromName(name)).toBeUndefined();
  });

  test('the name is read before the key, and the first word that names a function wins', () => {
    expect(aggregationFromName(undefined, 'sumOfCounts')).toBe('sum');
    expect(aggregationFromName('discount', 'max_price')).toBe('max');
    expect(aggregationFromName('Average', 'sum')).toBe('average');
  });

  test('a tie between functions is not broken by a word inside another word', () => {
    // one number per group: sum, average, min and max all reproduce it
    const cases = [5, 7].map((value) => ({
      stats: {
        sum: value,
        count: 1,
        nonEmpty: 1,
        min: value,
        max: value,
        leaves: 1,
      },
      gridValue: value,
    }));
    // "admin" holds "min", "discount" holds "count": neither is a hint
    expect(
      chooseAggregation(cases, undefined, undefined, 'admin'),
    ).toBeUndefined();
    expect(
      chooseAggregation(cases, undefined, 'discount', 'x'),
    ).toBeUndefined();
    expect(chooseAggregation(cases, undefined, undefined, 'minPrice')).toBe(
      'min',
    );
  });
});

describe('joinPrimitiveArray', () => {
  test('dates are written with their local wall-clock parts, as date cells are', () => {
    expect(
      joinPrimitiveArray([
        new Date(2026, 0, 5),
        new Date(2026, 0, 5, 13, 30),
        'x',
        2,
        null,
      ]),
    ).toBe('2026-01-05, 2026-01-05T13:30:00, x, 2, ');
  });

  test('an invalid date is left empty', () => {
    expect(joinPrimitiveArray([new Date(NaN), 'a'])).toBe(', a');
  });

  test('an array with an object is not joined', () => {
    expect(joinPrimitiveArray([1, {}])).toBeUndefined();
  });
});
