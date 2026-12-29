import { getMultisortFunction, multisort, MultisortInfo } from './index';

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

  it('calls the getter once per item', () => {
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
    expect(second).toHaveBeenCalledTimes(items.length);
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
