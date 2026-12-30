import {
  getMultisortFunction,
  multisort,
  MultisortInfo,
  MultisortInfoAllowMultipleFields,
  SORT_STRING_READ_ONCE_MIN_LENGTH,
} from './index';
import { SORT_BY_NUMBER_MIN_LENGTH } from './sortByNumber';

type Item = { id: number; first: string; last: string; n: number; d: string };

function makeItems(count: number): Item[] {
  let seed = 7;
  const random = () =>
    (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

  return Array.from({ length: count }, (_, id) => ({
    id,
    first: 'f' + Math.floor(random() * 20),
    last: 'l' + Math.floor(random() * 20),
    n: Math.floor(random() * 50),
    d: `2020-01-${String(1 + Math.floor(random() * 28)).padStart(2, '0')}`,
  }));
}

const ids = (items: Item[]) => items.map((item) => item.id);

// what the sort gave before the values were read once: the comparator
// reads the values on every comparison
const sortWithComparator = (sortInfo: MultisortInfo<Item>[], items: Item[]) =>
  [...items].sort(getMultisortFunction(sortInfo));

describe('multisort with a valueGetter', () => {
  const items = makeItems(2_000);
  const fullName = (item: Item) => `${item.first} ${item.last}`;
  const double = (item: Item) => item.n * 2;

  const cases: Record<string, MultisortInfo<Item>[]> = {
    'a string getter, ascending': [
      { dir: 1, type: 'string', valueGetter: fullName },
    ],
    'a string getter, descending': [
      { dir: -1, type: 'string', valueGetter: fullName },
    ],
    'a getter with no type': [{ dir: 1, valueGetter: fullName }],
    'a getter with a custom function': [
      {
        dir: -1,
        valueGetter: double,
        fn: (a: any, b: any) => (a % 7) - (b % 7),
      },
    ],
    'a field, then a number getter': [
      { dir: 1, type: 'string', field: 'first' },
      { dir: -1, type: 'number', valueGetter: double },
    ],
    'a getter, then a date field': [
      { dir: -1, type: 'number', valueGetter: double },
      { dir: 1, type: 'date', field: 'd' },
    ],
    'a date getter, then a string getter': [
      { dir: 1, type: 'date', valueGetter: (item: Item) => item.d },
      { dir: -1, type: 'string', valueGetter: fullName },
    ],
    'a getter with no direction, then a field': [
      { dir: 0 as any, type: 'string', valueGetter: fullName },
      { dir: 1, type: 'number', field: 'n' },
    ],
  };

  for (const [name, sortInfo] of Object.entries(cases)) {
    it(`gives the order of the comparator sort - ${name}`, () => {
      expect(ids(multisort(sortInfo, [...items]))).toEqual(
        ids(sortWithComparator(sortInfo, items)),
      );
    });
  }

  it('calls the primary getter once per item and the secondary at most once per item', () => {
    const valueGetter = jest.fn(fullName);
    const second = jest.fn(double);

    multisort(
      [
        { dir: 1, type: 'string', valueGetter },
        { dir: -1, type: 'number', valueGetter: second },
      ],
      [...items],
    );

    expect(valueGetter).toHaveBeenCalledTimes(items.length);
    expect(second.mock.calls.length).toBeLessThanOrEqual(items.length);
    const seenBySecond = new Set(second.mock.calls.map(([item]) => item));
    expect(seenBySecond.size).toBe(second.mock.calls.length);
  });

  it('does not call a secondary valueGetter when the primary sort has no ties', () => {
    const second = jest.fn(fullName);
    const secondDate = jest.fn((item: Item) => item.d);

    const byString = multisort(
      [
        { dir: 1, type: 'number', field: 'id' },
        { dir: -1, type: 'string', valueGetter: second },
      ],
      [...items],
    );
    expect(second).toHaveBeenCalledTimes(0);
    expect(ids(byString)).toEqual(
      ids(
        sortWithComparator(
          [
            { dir: 1, type: 'number', field: 'id' },
            { dir: -1, type: 'string', valueGetter: fullName },
          ],
          items,
        ),
      ),
    );

    const byDate = multisort(
      [
        { dir: 1, type: 'number', field: 'id' },
        { dir: 1, type: 'date', valueGetter: secondDate },
      ],
      [...items],
    );
    expect(secondDate).toHaveBeenCalledTimes(0);
    expect(ids(byDate)).toEqual(ids(items));
  });

  it('reads a secondary valueGetter lazily on ties, caching undefined values', () => {
    // Only ids 10..19 share a primary key; all other items have unique keys.
    const partialTies = items.slice(0, 200).map((item, i) => ({
      ...item,
      group: i >= 10 && i < 20 ? 10 : i,
    }));
    const tiedIds = new Set(partialTies.slice(10, 20).map((item) => item.id));

    const getSecond = (item: (typeof partialTies)[number]) =>
      item.id % 2 === 0 ? undefined : `v-${item.n}`;
    const second = jest.fn(getSecond);
    const sortInfo: MultisortInfo<(typeof partialTies)[number]>[] = [
      { dir: 1, type: 'number', field: 'group' },
      { dir: -1, type: 'string', valueGetter: second },
    ];

    const result = multisort(sortInfo, [...partialTies]);
    const expected = [...partialTies].sort(
      getMultisortFunction([
        { dir: 1, type: 'number', field: 'group' },
        { dir: -1, type: 'string', valueGetter: getSecond },
      ]),
    );

    expect(result.map((item) => item.id)).toEqual(
      expected.map((item) => item.id),
    );
    const seen = new Set(second.mock.calls.map(([item]) => item.id));
    expect(seen.size).toBe(second.mock.calls.length);
    for (const id of seen) {
      expect(tiedIds.has(id)).toBe(true);
    }

    // Secondary date valueGetter on the same partial-tie dataset
    const getSecondDate = (item: (typeof partialTies)[number]) =>
      item.id % 3 === 0 ? undefined : item.d;
    const secondDate = jest.fn(getSecondDate);
    const dateSortInfo: MultisortInfo<(typeof partialTies)[number]>[] = [
      { dir: 1, type: 'number', field: 'group' },
      { dir: -1, type: 'date', valueGetter: secondDate },
    ];
    const dateResult = multisort(dateSortInfo, [...partialTies]);
    const dateExpected = [...partialTies].sort(
      getMultisortFunction([
        { dir: 1, type: 'number', field: 'group' },
        { dir: -1, type: 'date', valueGetter: getSecondDate },
      ]),
    );

    expect(dateResult.map((item) => item.id)).toEqual(
      dateExpected.map((item) => item.id),
    );
    const dateSeen = new Set(secondDate.mock.calls.map(([item]) => item.id));
    expect(dateSeen.size).toBe(secondDate.mock.calls.length);
    for (const id of dateSeen) {
      expect(tiedIds.has(id)).toBe(true);
    }
  });

  it('supports the groupBy field-array shape through toPlainSortInfo', () => {
    const firstGetter = jest.fn(fullName);
    const secondGetter = jest.fn(double);

    const singleGroupSort: MultisortInfoAllowMultipleFields<Item>[] = [
      { dir: 1, type: ['string'], field: [firstGetter] },
    ];
    const singleResult = multisort(singleGroupSort, [...items]);
    expect(firstGetter).toHaveBeenCalledTimes(items.length);
    expect(ids(singleResult)).toEqual(
      ids(
        sortWithComparator(
          [{ dir: 1, type: 'string', valueGetter: fullName }],
          items,
        ),
      ),
    );

    const mixedGroupSort: MultisortInfoAllowMultipleFields<Item>[] = [
      {
        dir: -1,
        type: ['string', 'number'],
        field: ['first', secondGetter],
      },
    ];
    const mixedResult = multisort(mixedGroupSort, [...items]);
    expect(secondGetter.mock.calls.length).toBeLessThanOrEqual(items.length);
    expect(ids(mixedResult)).toEqual(
      ids(
        sortWithComparator(
          [
            { dir: -1, type: 'string', field: 'first' },
            { dir: -1, type: 'number', valueGetter: double },
          ],
          items,
        ),
      ),
    );
  });

  it('falls back cleanly when a numeric valueGetter returns null, undefined, or NaN at >= SORT_BY_NUMBER_MIN_LENGTH', () => {
    const bigItems = makeItems(SORT_BY_NUMBER_MIN_LENGTH + 500);
    const getNullableNumber = (item: Item) => {
      if (item.id === 10) return null;
      if (item.id === 500) return undefined;
      if (item.id === 1200) return NaN;
      if (item.id === 1300) return '7';
      return item.n * 2;
    };

    for (const dir of [1, -1] as const) {
      const valueGetter = jest.fn(getNullableNumber);
      const sortInfo: MultisortInfo<Item>[] = [
        { dir, type: 'number', valueGetter },
      ];
      const result = multisort(sortInfo, [...bigItems]);

      expect(ids(result)).toEqual(
        ids(
          sortWithComparator(
            [{ dir, type: 'number', valueGetter: getNullableNumber }],
            bigItems,
          ),
        ),
      );
      // sortByNumber stops on the first non-number (id 10), then
      // sortWithValuesReadOnce reads each row once
      expect(valueGetter.mock.calls.length).toBeLessThanOrEqual(
        bigItems.length * 2,
      );
    }
  });

  it('does not call valueGetter on empty or single-item arrays', () => {
    const valueGetter = jest.fn(fullName);

    expect(multisort([{ dir: 1, type: 'string', valueGetter }], [])).toEqual(
      [],
    );
    expect(
      multisort([{ dir: 1, type: 'string', valueGetter }], [items[0]]),
    ).toEqual([items[0]]);
    expect(valueGetter).toHaveBeenCalledTimes(0);
  });

  it('treats a valueGetter after a zero-direction sort as primary', () => {
    const valueGetter = jest.fn(fullName);
    const sortInfo: MultisortInfo<Item>[] = [
      { dir: 0 as any, type: 'string', field: 'first' },
      { dir: 1, type: 'string', valueGetter },
    ];

    const result = multisort(sortInfo, [...items]);
    expect(valueGetter).toHaveBeenCalledTimes(items.length);
    expect(ids(result)).toEqual(
      ids(
        sortWithComparator(
          [{ dir: 1, type: 'string', valueGetter: fullName }],
          items,
        ),
      ),
    );
  });

  it('sorts in place and returns the same array', () => {
    const array = [...items];
    const result = multisort(
      [{ dir: 1, type: 'string', valueGetter: fullName }],
      array,
    );
    expect(result).toBe(array);
  });

  it('reads the items with the `get` option', () => {
    const wrapped = items.map((item) => ({ item }));
    const sortInfo: MultisortInfo<Item>[] = [
      { dir: -1, type: 'string', valueGetter: fullName },
    ];
    const result = multisort(
      sortInfo,
      [...wrapped] as any[],
      (w: any) => w.item,
    );

    expect(result.map((w: any) => w.item.id)).toEqual(
      ids(sortWithComparator(sortInfo, items)),
    );
  });
});

describe('multisort plain string columns (>= SORT_STRING_READ_ONCE_MIN_LENGTH)', () => {
  const mixedValues: any[] = [
    'a',
    'A',
    'b',
    'Émile',
    'Zoë',
    'adam',
    'résumé',
    'resume',
    '',
    null,
    undefined,
    10,
    9,
  ];
  const makeBigStringItems = () =>
    makeItems(SORT_STRING_READ_ONCE_MIN_LENGTH + 500).map((item, i) => ({
      ...item,
      text:
        i % 13 === 0
          ? mixedValues[i % mixedValues.length]
          : `${item.first}-${item.last}`,
    }));

  it('matches the comparator sort in both directions, including non-string values and omitted type', () => {
    const bigItems = makeBigStringItems();
    for (const dir of [1, -1] as const) {
      for (const type of ['string', undefined] as const) {
        const sortInfo: MultisortInfo<(typeof bigItems)[number]>[] = [
          { field: 'text', type, dir },
        ];
        const expected = [...bigItems].sort(getMultisortFunction(sortInfo));
        const actual = multisort(sortInfo, [...bigItems]);
        expect(actual.map((item) => item.id)).toEqual(
          expected.map((item) => item.id),
        );
      }
    }
  });

  it('works with the get option and multi-column sorts', () => {
    const bigItems = makeBigStringItems();
    const sortInfo: MultisortInfo<(typeof bigItems)[number]>[] = [
      { field: 'n', type: 'number', dir: 1 },
      { field: 'text', type: 'string', dir: -1 },
    ];
    const expected = [...bigItems].sort(getMultisortFunction(sortInfo));

    const wrapped = bigItems.map((item) => ({ item }));
    const actual = multisort(
      sortInfo,
      [...wrapped] as any[],
      (w: any) => w.item,
    );
    expect(actual.map((w: any) => w.item.id)).toEqual(
      expected.map((item) => item.id),
    );
  });

  it('still uses a custom comparator overridden on multisort.knownTypes.string', () => {
    const bigItems = makeBigStringItems();
    const custom = jest.fn(
      (a: any, b: any) => String(a).length - String(b).length,
    );
    const prevKnownTypes = multisort.knownTypes;
    multisort.knownTypes = { ...prevKnownTypes, string: custom };
    try {
      const sortInfo: MultisortInfo<(typeof bigItems)[number]>[] = [
        { field: 'text', type: 'string', dir: 1 },
      ];
      const expected = [...bigItems].sort(getMultisortFunction(sortInfo));
      custom.mockClear();

      const actual = multisort(sortInfo, [...bigItems]);
      expect(custom).toHaveBeenCalled();
      expect(actual.map((item) => item.id)).toEqual(
        expected.map((item) => item.id),
      );
    } finally {
      multisort.knownTypes = prevKnownTypes;
    }
  });
});
