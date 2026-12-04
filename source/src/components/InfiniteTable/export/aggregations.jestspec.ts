import { aggregationFromKey, chooseAggregation } from './aggregations';
import { joinPrimitiveArray } from './cellValues';

describe('aggregationFromKey', () => {
  test.each([
    ['sum', 'sum'],
    ['total', 'sum'],
    ['avg', 'average'],
    ['average', 'average'],
    ['count', 'count'],
    ['countA', 'countA'],
    ['min', 'min'],
    ['max', 'max'],
    ['SUM', 'sum'],
    ['Max', 'max'],
  ])('the key %s names %s', (key, fn) => {
    expect(aggregationFromKey(key)).toBe(fn);
  });

  test.each([
    'salarySum',
    'totalSalary',
    'avgAge',
    'Average age',
    'discount',
    'admin',
    'summary',
    'salary',
    '',
  ])(
    'the key %s names no function: the key has to be the name itself',
    (key) => {
      expect(aggregationFromKey(key)).toBeUndefined();
    },
  );

  test('a tie between functions is broken by a key that is a function name, and by nothing else', () => {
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
    expect(chooseAggregation(cases, undefined, 'min')).toBe('min');
    expect(chooseAggregation(cases, undefined, 'total')).toBe('sum');
    expect(chooseAggregation(cases, undefined, 'minPrice')).toBeUndefined();
    expect(chooseAggregation(cases, undefined, 'salary')).toBeUndefined();
    // the aggregations option names it for any key
    expect(chooseAggregation(cases, 'max', 'salary')).toBe('max');
  });

  test('a key that names a function the values rule out decides nothing', () => {
    // two rows per group: only a sum gives 12
    const cases = [
      {
        stats: { sum: 12, count: 2, nonEmpty: 2, min: 5, max: 7, leaves: 2 },
        gridValue: 12,
      },
    ];
    expect(chooseAggregation(cases, undefined, 'max')).toBe('sum');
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
