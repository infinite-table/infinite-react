import { multisort, MultisortInfoAllowMultipleFields } from './index';
import { flipSortDirs } from './flipSortDirs';

type Item = {
  id: number;
  name: string;
  age: any;
  country: string;
};

type SortInfo = MultisortInfoAllowMultipleFields<Item>[];

// mulberry32 - small seedable PRNG, so failures are reproducible
function createRandom(seed: number) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COUNTRIES = ['France', 'Germany', 'Italy', 'Romania', 'USA'];
const NAMES = ['Alice', 'Bob', 'Carl', 'Dana', 'Émile', 'eve', 'Zoë', 'adam'];

// few distinct values in each column, so there are many equal rows
function createItems(count: number, seed: number): Item[] {
  const random = createRandom(seed);
  const pick = <V>(values: V[]) => values[Math.floor(random() * values.length)];

  return Array.from({ length: count }, (_, id) => ({
    id,
    name: pick(NAMES),
    age: 20 + Math.floor(random() * 10),
    country: pick(COUNTRIES),
  }));
}

const ids = (items: Item[]) => items.map((item) => item.id);

/**
 * Sorts the items by `from`, then by `to` with the first sort as the last
 * sort, and checks the result is the one of sorting by `to` from scratch.
 *
 * Returns whether the second sort reused the order of the first one (it did
 * not call Array.prototype.sort).
 */
function sortWithLastSort(items: Item[], from: SortInfo, to: SortInfo) {
  const expected = ids(multisort(to, [...items]));
  const lastSorted = multisort(from, [...items]);
  const lastSortedIds = ids(lastSorted);

  const arraySort = jest.spyOn(Array.prototype, 'sort');
  const typedSort = jest.spyOn(Uint32Array.prototype, 'sort');
  const array = [...items];
  const result = multisort(to, array, {
    lastSort: { sortInfo: from, array: lastSorted },
  });
  const reused =
    arraySort.mock.calls.length === 0 && typedSort.mock.calls.length === 0;
  arraySort.mockRestore();
  typedSort.mockRestore();

  expect(result).toBe(array);
  expect(ids(result)).toEqual(expected);
  // the array of the last sort is left as it was
  expect(ids(lastSorted)).toEqual(lastSortedIds);

  return reused;
}

describe('multisort with the lastSort option', () => {
  const items = createItems(500, 1);

  it('reuses the order of the last sort, for one sort that changes direction', () => {
    expect(
      sortWithLastSort(
        items,
        [{ field: 'age', type: 'number', dir: 1 }],
        [{ field: 'age', type: 'number', dir: -1 }],
      ),
    ).toBe(true);
    expect(
      sortWithLastSort(
        items,
        [{ field: 'name', type: 'string', dir: -1 }],
        [{ field: 'name', type: 'string', dir: 1 }],
      ),
    ).toBe(true);
  });

  it('keeps the order of the items with the same value', () => {
    const fewItems = createItems(20, 2);
    const lastSorted = multisort([{ field: 'country', dir: 1 }], [...fewItems]);
    const result = multisort([{ field: 'country', dir: -1 }], [...fewItems], {
      lastSort: { sortInfo: [{ field: 'country', dir: 1 }], array: lastSorted },
    });

    expect(result.map((item) => item.country)).toEqual(
      lastSorted.map((item) => item.country).reverse(),
    );

    COUNTRIES.forEach((country) => {
      const idsForCountry = ids(
        result.filter((item) => item.country === country),
      );
      expect(idsForCountry).toEqual([...idsForCountry].sort((a, b) => a - b));
    });
  });

  it('reuses the order for any change of directions in a sort by 3 columns', () => {
    const fields = ['country', 'age', 'name'] as const;
    const types = { country: 'string', age: 'number', name: 'string' };
    const DIRS = [1, -1] as const;

    const sortInfos: SortInfo[] = [];
    DIRS.forEach((first) => {
      DIRS.forEach((second) => {
        DIRS.forEach((third) => {
          sortInfos.push(
            [first, second, third].map((dir, i) => ({
              field: fields[i],
              type: types[fields[i]],
              dir,
            })),
          );
        });
      });
    });

    sortInfos.forEach((from) => {
      sortInfos.forEach((to) => {
        expect(sortWithLastSort(items, from, to)).toBe(true);
      });
    });
  });

  it('reuses the order for sorts with many fields, value getters and functions', () => {
    const byNameLength = (a: string, b: string) => a.length - b.length;
    const getAge = (item: Item) => item.age % 4;

    expect(
      sortWithLastSort(
        items,
        [
          { field: ['country', getAge], type: ['string', 'number'], dir: 1 },
          { field: 'name', fn: byNameLength, dir: 1 },
        ],
        [
          { field: ['country', getAge], type: ['string', 'number'], dir: -1 },
          { field: 'name', fn: byNameLength, dir: 1 },
        ],
      ),
    ).toBe(true);
    expect(
      sortWithLastSort(
        items,
        [
          { valueGetter: getAge, type: 'number', dir: 1 },
          { field: 'name', dir: -1 },
        ],
        [
          { valueGetter: getAge, type: 'number', dir: 1 },
          { field: 'name', dir: 1 },
        ],
      ),
    ).toBe(true);
  });

  it('gives the same order for big arrays, where numbers are sorted without a comparator', () => {
    const manyItems = createItems(5_000, 3);

    sortWithLastSort(
      manyItems,
      [{ field: 'age', type: 'number', dir: 1 }],
      [{ field: 'age', type: 'number', dir: -1 }],
    );
    expect(
      sortWithLastSort(
        manyItems,
        [{ field: 'name', type: 'string', dir: 1 }],
        [{ field: 'name', type: 'string', dir: -1 }],
      ),
    ).toBe(true);

    // null is not a number, so these are not sorted without a comparator
    const withNulls = manyItems.map((item) =>
      item.id % 10 ? item : { ...item, age: null },
    );
    expect(
      sortWithLastSort(
        withNulls,
        [{ field: 'age', type: 'number', dir: 1 }],
        [{ field: 'age', type: 'number', dir: -1 }],
      ),
    ).toBe(true);
  });

  it('works for arrays with no items or with one item', () => {
    const from: SortInfo = [{ field: 'age', type: 'number', dir: 1 }];
    const to: SortInfo = [{ field: 'age', type: 'number', dir: -1 }];

    sortWithLastSort([], from, to);
    sortWithLastSort([items[0]], from, to);
  });

  it('compares every item with the next one, once', () => {
    const compare = jest.fn((a: number, b: number) => a - b);
    const lastSorted = multisort(
      [{ field: 'age', fn: compare, dir: 1 }],
      [...items],
    );

    compare.mockClear();
    multisort([{ field: 'age', fn: compare, dir: -1 }], [...items], {
      lastSort: {
        sortInfo: [{ field: 'age', fn: compare, dir: 1 }],
        array: lastSorted,
      },
    });

    expect(compare).toHaveBeenCalledTimes(items.length - 1);
  });

  it('calls a valueGetter once per item on a single-level direction flip', () => {
    for (const [type, rawGetter] of [
      ['string', (item: Item) => `${item.country}-${item.name}`],
      ['number', (item: Item) => item.age * 2],
      [
        'date',
        (item: Item) =>
          `2024-01-${String(1 + (item.id % 28)).padStart(2, '0')}`,
      ],
    ] as const) {
      const getter = jest.fn((item: Item): any => rawGetter(item));
      const from: SortInfo = [{ valueGetter: getter, type, dir: 1 }];
      const to: SortInfo = [{ valueGetter: getter, type, dir: -1 }];
      const lastSorted = multisort(from, [...items]);

      getter.mockClear();
      const result = multisort(to, [...items], {
        lastSort: { sortInfo: from, array: lastSorted },
      });

      expect(getter).toHaveBeenCalledTimes(items.length);
      expect(ids(result)).toEqual(ids(multisort(to, [...items])));
    }
  });

  it('reads each row at most once per level on multi-level direction flips', () => {
    // Unique primary key -> secondary valueGetter is never called on flip
    const unusedSecond = jest.fn(
      (item: Item) => `${item.country}-${item.name}`,
    );
    const uniqueFrom: SortInfo = [
      { field: 'id', type: 'number', dir: 1 },
      { valueGetter: unusedSecond, type: 'string', dir: 1 },
    ];
    const uniqueTo: SortInfo = [
      { field: 'id', type: 'number', dir: -1 },
      { valueGetter: unusedSecond, type: 'string', dir: -1 },
    ];
    const uniqueLast = multisort(uniqueFrom, [...items]);

    unusedSecond.mockClear();
    const uniqueFlipped = multisort(uniqueTo, [...items], {
      lastSort: { sortInfo: uniqueFrom, array: uniqueLast },
    });
    expect(unusedSecond).toHaveBeenCalledTimes(0);
    expect(ids(uniqueFlipped)).toEqual(ids(multisort(uniqueTo, [...items])));

    // Low-cardinality primary + secondary valueGetter -> each row read at most once per level
    const primary = jest.fn((item: Item) => item.country);
    const secondary = jest.fn((item: Item) =>
      item.id % 5 === 0 ? undefined : `${item.name}-${item.age}`,
    );
    const tiedFrom: SortInfo = [
      { valueGetter: primary, type: 'string', dir: 1 },
      { valueGetter: secondary, type: 'string', dir: 1 },
    ];
    const tiedTo: SortInfo = [
      { valueGetter: primary, type: 'string', dir: -1 },
      { valueGetter: secondary, type: 'string', dir: -1 },
    ];
    const tiedLast = multisort(tiedFrom, [...items]);

    primary.mockClear();
    secondary.mockClear();
    const tiedFlipped = multisort(tiedTo, [...items], {
      lastSort: { sortInfo: tiedFrom, array: tiedLast },
    });

    expect(primary).toHaveBeenCalledTimes(items.length);
    const seenSecondary = new Set(
      secondary.mock.calls.map(([item]) => item.id),
    );
    expect(seenSecondary.size).toBe(secondary.mock.calls.length);
    expect(secondary.mock.calls.length).toBeLessThanOrEqual(items.length);
    expect(ids(tiedFlipped)).toEqual(ids(multisort(tiedTo, [...items])));
  });

  it('sorts when the two sorts differ in more than directions', () => {
    const from: SortInfo = [{ field: 'age', type: 'number', dir: 1 }];

    const others: SortInfo[] = [
      [{ field: 'id', type: 'number', dir: -1 }],
      [{ field: 'age', type: 'string', dir: -1 }],
      [{ field: 'age', type: 'number', fn: (a, b) => b - a, dir: -1 }],
      [{ field: 'age', type: 'number', valueGetter: () => 1, dir: -1 }],
      [
        { field: 'age', type: 'number', dir: -1 },
        { field: 'name', dir: 1 },
      ],
    ];

    others.forEach((to) => {
      expect(sortWithLastSort(items, from, to)).toBe(false);
      expect(sortWithLastSort(items, to, from)).toBe(false);
    });
  });

  it('sorts when the array of the last sort is not in the order of its sort', () => {
    const from: SortInfo = [{ field: 'age', type: 'number', dir: 1 }];
    const to: SortInfo = [{ field: 'age', type: 'number', dir: -1 }];
    const expected = ids(multisort(to, [...items]));

    const sort = jest.spyOn(Array.prototype, 'sort');
    const result = multisort(to, [...items], {
      lastSort: { sortInfo: from, array: [...items] },
    });

    expect(sort).toHaveBeenCalledTimes(1);
    sort.mockRestore();
    expect(ids(result)).toEqual(expected);
  });

  it('sorts when values cannot be compared (the comparator gives NaN)', () => {
    const from: SortInfo = [{ field: 'age', type: 'number', dir: 1 }];
    const to: SortInfo = [{ field: 'age', type: 'number', dir: -1 }];

    [undefined, NaN, 'x'].forEach((age) => {
      const withMissing = items.map((item) =>
        item.id === 7 ? { ...item, age } : item,
      );

      expect(sortWithLastSort(withMissing, from, to)).toBe(false);
    });
  });

  it('is not used together with the get option', () => {
    const wrapped = items.map((item) => ({ item }));
    const get = (wrapper: any) => wrapper.item as Item;
    const from: SortInfo = [{ field: 'age', type: 'number', dir: 1 }];
    const to: SortInfo = [{ field: 'age', type: 'number', dir: -1 }];

    const lastSorted = multisort(from, [...wrapped] as any[], { get });
    const sort = jest.spyOn(Array.prototype, 'sort');
    const result = multisort(to, [...wrapped] as any[], {
      get,
      lastSort: { sortInfo: from, array: lastSorted },
    });

    expect(sort).toHaveBeenCalledTimes(1);
    sort.mockRestore();
    expect(result.map((wrapper: any) => wrapper.item.id)).toEqual(
      ids(multisort(to, [...items])),
    );
  });
});

describe('flipSortDirs', () => {
  const byNumber = (a: number, b: number) => a - b;

  it('copies the array in the same order when no direction is flipped', () => {
    const target = [0, 0, 0, 0];

    expect(flipSortDirs([1, 2, 2, 3], [byNumber], [false], target)).toBe(true);
    expect(target).toEqual([1, 2, 2, 3]);
  });

  it('leaves the target untouched when the array is not sorted', () => {
    const target = [0, 0, 0, 0];

    expect(flipSortDirs([1, 2, 3, 2], [byNumber], [true], target)).toBe(false);
    expect(target).toEqual([0, 0, 0, 0]);
  });

  it('needs a target that is another array, of the same length', () => {
    const sorted = [1, 2, 3];

    expect(flipSortDirs(sorted, [byNumber], [true], sorted)).toBe(false);
    expect(flipSortDirs(sorted, [byNumber], [true], [0, 0])).toBe(false);
    expect(sorted).toEqual([1, 2, 3]);
  });

  it('gives false for more sort levels than it can keep track of', () => {
    const compareFns = Array.from({ length: 255 }, () => () => 0);

    expect(
      flipSortDirs(
        [1, 2],
        compareFns,
        compareFns.map(() => true),
        [0, 0],
      ),
    ).toBe(false);
  });
});
