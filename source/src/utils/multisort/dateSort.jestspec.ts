import { multisort } from './index';
import {
  createDateComparatorForOneSort,
  dateComparator,
  stringComparator,
  toSortTime,
} from './sortTypes';
import { toDateValue } from '../toDateValue';

type Item = { id: number; value: any };

const ids = (items: Item[]) => items.map((item) => item.id);

const sortBy = (items: Item[], dir: 1 | -1, type = 'date') =>
  ids(multisort([{ field: 'value', type, dir }], [...items]));

describe('dateComparator', () => {
  it('compares Date objects', () => {
    expect(
      dateComparator(new Date(2020, 0, 1), new Date(2021, 0, 1)),
    ).toBeLessThan(0);
    expect(
      dateComparator(new Date(2021, 0, 1), new Date(2020, 0, 1)),
    ).toBeGreaterThan(0);
    expect(dateComparator(new Date(2021, 0, 1), new Date(2021, 0, 1))).toBe(0);
  });

  it('compares ISO date strings and date-time strings', () => {
    expect(dateComparator('2020-01-01', '2021-01-01')).toBeLessThan(0);
    expect(dateComparator('2021-01-01', '2020-12-31')).toBeGreaterThan(0);
    expect(
      dateComparator('2021-01-01T10:00:00', '2021-01-01T09:59:59'),
    ).toBeGreaterThan(0);
    expect(
      dateComparator('2021-01-01T10:00:00Z', '2021-01-01T11:00:00+02:00'),
    ).toBeGreaterThan(0);
    expect(dateComparator('2021-01-01', '2021-01-01')).toBe(0);
  });

  it('compares epoch milliseconds, and mixed kinds of dates', () => {
    const jan = new Date(2021, 0, 1);
    const feb = new Date(2021, 1, 1);
    expect(dateComparator(jan.getTime(), feb.getTime())).toBeLessThan(0);
    expect(dateComparator(jan, feb.getTime())).toBeLessThan(0);
    // a date-only string is that day at local midnight, like the grid shows it
    expect(dateComparator('2021-01-01', jan)).toBe(0);
    expect(dateComparator('2021-02-01', jan.getTime())).toBeGreaterThan(0);
  });

  it('compares objects whose valueOf() is a time', () => {
    const at = (time: number) => ({ valueOf: () => time });
    expect(dateComparator(at(1), at(2))).toBeLessThan(0);
    expect(dateComparator(at(2), new Date(1))).toBeGreaterThan(0);
  });

  it('puts the values that are not dates before the dates, equal to each other', () => {
    const notDates = [
      null,
      undefined,
      '',
      'not a date',
      '2021-13-01',
      '2021-02-30',
      new Date('invalid'),
      NaN,
      Infinity,
      {},
    ];
    for (const a of notDates) {
      expect(dateComparator(a, '2021-01-01')).toBeLessThan(0);
      expect(dateComparator('2021-01-01', a)).toBeGreaterThan(0);
      expect(dateComparator(a, new Date(0))).toBeLessThan(0);
      for (const b of notDates) {
        expect(dateComparator(a, b)).toBe(0);
      }
    }
  });

  it('reads the values like toSortTime', () => {
    expect(toSortTime('2021-01-01')).toBe(new Date(2021, 0, 1).getTime());
    expect(toSortTime(5)).toBe(5);
    expect(toSortTime(new Date(7))).toBe(7);
    expect(toSortTime('2021-01-01T00:00:00Z')).toBe(
      Date.UTC(2021, 0, 1, 0, 0, 0),
    );
    expect(toSortTime('yesterday')).toBeNaN();
    expect(toSortTime(null)).toBeNaN();
    expect(toSortTime(true)).toBeNaN();
  });

  it('reads "YYYY-MM-DD" strings like toDateValue', () => {
    const values = [
      '2021-01-01',
      '1999-12-31',
      '2020-02-29',
      '2000-02-29',
      '2024-03-31',
      '0100-06-15',
      '9999-12-31',
      '0099-01-01',
      '0001-02-03',
    ];
    for (const value of values) {
      expect(toSortTime(value)).toBe(toDateValue(value)!.getTime());
    }
    for (const value of [
      '2021-02-29',
      '1900-02-29',
      '2021-04-31',
      '2021-00-10',
      '2021-13-01',
      '2021-01-00',
      '2021-01-32',
      '2021/01/01',
      '2021-01-0a',
      '+2021-01-0',
    ]) {
      expect(toDateValue(value)).toBeUndefined();
      expect(toSortTime(value)).toBeNaN();
    }
  });

  it('reads strings that are plain numbers as numbers, like before', () => {
    expect(toSortTime('1700000000000')).toBe(1700000000000);
    expect(toSortTime(' 2021 ')).toBe(2021);
    expect(toSortTime('20230115')).toBe(20230115);
    expect(toSortTime('-5.5')).toBe(-5.5);
    expect(toSortTime('1e3')).toBeNaN();
    expect(toSortTime('0x10')).toBeNaN();
    expect(dateComparator('1600000000000', '1700000000000')).toBeLessThan(0);
  });

  it('gives the same results when created for one sort', () => {
    const values = [
      '2021-01-01',
      '2020-06-15T12:00:00',
      new Date(2020, 5, 15, 12),
      Date.UTC(2019, 0, 1),
      null,
      'nope',
      '',
      undefined,
      '2020-06-15T12:00:00Z',
    ];
    const compare = createDateComparatorForOneSort();
    for (const a of values) {
      for (const b of values) {
        expect(Math.sign(compare(a, b))).toBe(Math.sign(dateComparator(a, b)));
      }
    }
  });
});

describe('multisort with type date', () => {
  it('sorts ISO date strings', () => {
    const items: Item[] = [
      { id: 1, value: '2023-06-24' },
      { id: 2, value: '2020-11-02' },
      { id: 3, value: '2021-04-04' },
      { id: 4, value: '2020-11-24' },
    ];
    expect(sortBy(items, 1)).toEqual([2, 4, 3, 1]);
    expect(sortBy(items, -1)).toEqual([1, 3, 4, 2]);
  });

  it('sorts Date objects and epoch numbers as before', () => {
    const items: Item[] = [
      { id: 1, value: new Date(2023, 5, 24) },
      { id: 2, value: new Date(2020, 10, 2).getTime() },
      { id: 3, value: new Date(2021, 3, 4) },
      { id: 4, value: new Date(2020, 10, 24).getTime() },
    ];
    expect(sortBy(items, 1)).toEqual([2, 4, 3, 1]);
    expect(sortBy(items, -1)).toEqual([1, 3, 4, 2]);
  });

  it('keeps the values that are not dates in their order: first when ascending, last when descending', () => {
    const items: Item[] = [
      { id: 1, value: '2021-01-02' },
      { id: 2, value: null },
      { id: 3, value: '2021-01-01' },
      { id: 4, value: '' },
      { id: 5, value: 'n/a' },
      { id: 6, value: undefined },
      { id: 7, value: '2021-01-03' },
    ];
    expect(sortBy(items, 1)).toEqual([2, 4, 5, 6, 3, 1, 7]);
    expect(sortBy(items, -1)).toEqual([7, 1, 3, 2, 4, 5, 6]);
  });

  it('keeps the order of strings that are not dates', () => {
    const items: Item[] = [
      { id: 1, value: 'banana' },
      { id: 2, value: 'apple' },
      { id: 3, value: 'cherry' },
    ];
    expect(sortBy(items, 1)).toEqual([1, 2, 3]);
    expect(sortBy(items, -1)).toEqual([1, 2, 3]);
  });

  it('leaves string columns with their own sort type alone', () => {
    const items: Item[] = [
      { id: 1, value: '2023-06-24' },
      { id: 2, value: '2020-11-02' },
      { id: 3, value: '2021-04-04' },
    ];
    expect(sortBy(items, 1, 'string')).toEqual([2, 3, 1]);
  });
  it('sorts strings that are plain numbers as numbers', () => {
    const items: Item[] = [
      { id: 1, value: '1700000000000' },
      { id: 2, value: '1600000000000' },
      { id: 3, value: '1650000000000' },
    ];
    expect(sortBy(items, 1)).toEqual([2, 3, 1]);
    expect(sortBy(items, -1)).toEqual([1, 3, 2]);

    const years: Item[] = [
      { id: 1, value: '2023' },
      { id: 2, value: '2020' },
      { id: 3, value: '2021' },
    ];
    expect(sortBy(years, 1)).toEqual([2, 3, 1]);
  });

  it('gives the order of the comparator, with many values', () => {
    const kinds = (i: number) => {
      const day = (i * 7919) % 400;
      switch (i % 7) {
        case 0:
          return new Date(2020, 0, 1 + day);
        case 1:
          return new Date(2020, 0, 1 + day).getTime();
        case 2:
          return `2020-${String(1 + (day % 12)).padStart(2, '0')}-0${
            1 + (day % 9)
          }`;
        case 3:
          return `2020-03-0${1 + (day % 9)}T1${day % 10}:00:00Z`;
        case 4:
          return i % 3 ? null : 'n/a';
        case 5:
          return String(new Date(2020, 0, 1 + day).getTime());
        default:
          return day % 2 ? undefined : '';
      }
    };
    const items = Array.from({ length: 3000 }, (_, i) => ({
      id: i,
      value: kinds(i),
      name: `name-${i % 13}`,
    }));

    for (const dir of [1, -1] as const) {
      const expected = [...items]
        .sort((a, b) => {
          const result = dateComparator(a.value, b.value);
          return result === 0 ? result : dir * result;
        })
        .map((item) => item.id);
      expect(
        ids(multisort([{ field: 'value', type: 'date', dir }], [...items])),
      ).toEqual(expected);

      // with a valueGetter and the `get` option
      expect(
        ids(
          multisort(
            [{ valueGetter: (item: any) => item.value, type: 'date', dir }],
            items.map((item) => ({ item })),
            (wrapper: any) => wrapper.item,
          ).map((wrapper: any) => wrapper.item),
        ),
      ).toEqual(expected);

      // a sort by two columns
      const expectedByName = [...items]
        .sort((a, b) => {
          const byName = stringComparator(a.name, b.name);
          if (byName !== 0) {
            return byName;
          }
          const result = dateComparator(a.value, b.value);
          return result === 0 ? result : dir * result;
        })
        .map((item) => item.id);
      expect(
        ids(
          multisort(
            [
              { field: 'name', type: 'string', dir: 1 },
              { field: 'value', type: 'date', dir },
            ],
            [...items],
          ),
        ),
      ).toEqual(expectedByName);
    }
  });
});
