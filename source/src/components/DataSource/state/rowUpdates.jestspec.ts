/**
 * Live updates: changes that only update rows are applied to the index and to
 * the rowInfo array of the last state (Indexer.updateIndexedArray), without
 * going over all the rows again. Whatever the DataSource shows, the result has
 * to be the one of a DataSource that gets the updated rows as new data.
 */
import {
  initManagedState,
  managedComponentReducer,
} from '../../hooks/useComponentState/managedComponentState';
import { CellSelectionState } from '../CellSelectionState';
import { DataSourceCache } from '../DataSourceCache';
import type { DataSourceProps } from '../types';
import {
  cleanupDataSource,
  deriveStateFromProps,
  forwardProps,
  initSetupState,
} from './getInitialState';
import { concludeReducer, getIdToIndexMap } from './reducer';

type Row = { id: number; name: string; age: number; city: string };

const CITIES = ['Rome', 'Paris', 'Oslo'];

function createRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value / 2147483648;
  };
}

const createRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `row ${i + 1}`,
    age: (i * 7) % 20,
    city: CITIES[i % CITIES.length],
  }));

function createHarness(initialProps: Partial<DataSourceProps<Row>> = {}) {
  let props: any = { primaryKey: 'id', data: [], ...initialProps };
  const propsToStateSet = new Set<string>();
  const setupState = initSetupState<Row>(props);
  const propsToForward: any = forwardProps(setupState as any, props);
  let state: any = initManagedState({
    props,
    initialSetupState: setupState,
    propsToForward,
    parentState: null,
    mapPropsToState: deriveStateFromProps as any,
    propsToStateSet,
  });
  const reduce = (from: any, mappedState: any) =>
    managedComponentReducer(
      from,
      { payload: { updatedProps: null, mappedState } } as any,
      {
        getProps: () => props,
        getParentState: () => null,
        mapPropsToState: deriveStateFromProps as any,
        concludeReducer: concludeReducer as any,
        propsToStateSet,
      },
    );
  const set = (mappedState: any) => (state = reduce(state, mappedState));
  // other props, as when the parent component renders, and with them (as in
  // the same render) other state
  const setProps = (
    newProps: Partial<DataSourceProps<Row>>,
    mappedState?: any,
  ) => {
    props = { ...props, ...newProps };
    const forwarded: any = {};
    Object.entries(newProps).forEach(([key, value]) => {
      const forward = propsToForward[key];
      if (forward) {
        forwarded[key] =
          typeof forward === 'function' ? forward(value, state) : value;
      }
    });
    return set({ ...forwarded, ...mappedState });
  };

  const createCache = (changes: any[]) => {
    const cache = new DataSourceCache<Row, any>({ nodesKey: undefined });
    changes.forEach((change) => {
      const original = state.indexer.getDataForPrimaryKey(change.primaryKey);
      if (change.type === 'update') {
        cache.update(change.primaryKey, change.data, original, undefined);
      } else if (change.type === 'delete') {
        cache.delete(change.primaryKey, original, undefined);
      } else {
        change.rows.forEach((row: Row) =>
          cache.insert(row.id, row, 'after', undefined),
        );
      }
      cache.addChange(change);
    });
    return cache;
  };

  return {
    getState: () => state,
    set,
    setProps,
    reduce,
    createCache,
    apply: (changes: any[]) => set({ cache: createCache(changes) }),
  };
}

const update = (primaryKey: number | string, data: Partial<Row>) => ({
  type: 'update',
  primaryKey,
  data,
});

/** what a rowInfo has, without the rows below it, and what its functions give */
const describeRowInfos = (state: any) =>
  state.dataArray.map((rowInfo: any) => ({
    id: rowInfo.id,
    data: rowInfo.data,
    indexInAll: rowInfo.indexInAll,
    isGroupRow: rowInfo.isGroupRow,
    rowSelected: rowInfo.rowSelected,
    rowDisabled: rowInfo.rowDisabled,
    reducerResults: rowInfo.reducerResults,
    isCellSelected: rowInfo.isCellSelected('name'),
    hasSelectedCells: rowInfo.hasSelectedCells(['name', 'age']),
  }));

/** the ids and the ages, with another result for each order of the rows */
const rowInfoReducers: DataSourceProps<Row>['rowInfoReducers'] = {
  ages: {
    initialValue: () => [],
    reducer: (ages: string[], rowInfo) => [
      ...ages,
      rowInfo.isGroupRow ? `group ${rowInfo.id}` : `${rowInfo.data!.age}`,
    ],
    done: (ages: string[]) => ages.join(),
  },
};

const VIEWS: Record<string, Partial<DataSourceProps<Row>>> = {
  plain: {},
  sorted: { defaultSortInfo: { field: 'age', dir: -1, type: 'number' } },
  filtered: {
    defaultFilterValue: [
      { field: 'age', filter: { type: 'number', operator: 'gte', value: 10 } },
    ] as any,
  },
  grouped: {
    groupBy: [{ field: 'city' }],
    aggregationReducers: {
      age: {
        field: 'age',
        initialValue: 0,
        reducer: (sum: number, value: number) => sum + value,
      },
    },
  },
  selected: {
    selectionMode: 'multi-row',
    defaultRowSelection: { selectedRows: [2, 5, 9], defaultSelection: false },
  },
  disabled: {
    defaultRowDisabledState: { enabledRows: true, disabledRows: [3, 4] },
  },
  'sorted and filtered': {
    defaultSortInfo: { field: 'name', dir: -1 },
    defaultFilterValue: [
      { field: 'age', filter: { type: 'number', operator: 'gte', value: 10 } },
    ] as any,
  },
  'single row selected': {
    selectionMode: 'single-row',
    defaultRowSelection: 5,
  },
  'cells selected': {
    selectionMode: 'multi-cell',
    defaultCellSelection: {
      defaultSelection: false,
      selectedCells: [
        [5, 'name'],
        [9, 'age'],
      ],
    },
  },
  'isRowSelected function': {
    selectionMode: 'multi-row',
    isRowSelected: (rowInfo) => (rowInfo.data as Row).age > 10,
  },
  'isRowDisabled function': {
    isRowDisabled: (rowInfo) => (rowInfo.data as Row).age > 10,
  },
  rowInfoReducers: { rowInfoReducers },
  'rowInfoReducers, grouped': {
    groupBy: [{ field: 'city' }],
    rowInfoReducers,
  },
  'primaryKey function': { primaryKey: (row: Row) => `key ${row.id}` },
};

/**
 * Other props in the same render as an update: the rows are the ones of a
 * DataSource that has those props when it gets the updated rows.
 */
function expectSameAsRebuilt(
  initial: Partial<DataSourceProps<Row>>,
  newProps: Partial<DataSourceProps<Row>>,
) {
  const mount = (rows: Row[]) => {
    const harness = createHarness(initial);
    harness.set({ originalDataArray: rows });
    return harness;
  };
  const describeState = (state: any) => [
    describeRowInfos(state),
    state.rowInfoReducerResults,
  ];
  const updated = mount(createRows(6));
  updated.apply([update(2, { age: 50 })]);
  const withoutChange = describeState(updated.getState());

  const harness = mount(createRows(6));
  harness.setProps(newProps, {
    cache: harness.createCache([update(2, { age: 50 })]),
  });

  const rebuilt = mount([]);
  rebuilt.setProps(newProps);
  rebuilt.set({
    originalDataArray: createRows(6).map((row) =>
      row.id === 2 ? { ...row, age: 50 } : row,
    ),
  });
  expect(describeState(harness.getState())).toEqual(
    describeState(rebuilt.getState()),
  );
  // the change shows
  expect(describeState(harness.getState())).not.toEqual(withoutChange);
}

describe('live updates', () => {
  Object.keys(VIEWS).forEach((view) => {
    test(`random updates give the rows of a full rebuild - ${view}`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const random = createRandom(seed);
        const harness = createHarness(VIEWS[view]);
        const { primaryKey } = harness.getState();
        const keyOf = (row: Row) =>
          typeof primaryKey === 'function' ? primaryKey(row) : row.id;
        let rows = createRows(60);
        harness.set({ originalDataArray: rows });

        for (let batch = 0; batch < 5; batch++) {
          const changes = Array.from({ length: 8 }, () =>
            // some of the primary keys are not there
            update(keyOf({ id: 1 + Math.floor(random() * 65) } as Row), {
              age: Math.floor(random() * 20),
              ...(random() < 0.2
                ? { city: CITIES[Math.floor(random() * CITIES.length)] }
                : null),
            }),
          );
          const incremental = jest.spyOn(
            harness.getState().indexer,
            'updateIndexedArray',
          );
          harness.apply(changes);
          expect(incremental.mock.results[0].value).not.toBe(null);
          incremental.mockRestore();

          changes.forEach(({ primaryKey, data }) => {
            rows = rows.map((row) =>
              keyOf(row) === primaryKey ? { ...row, ...data } : row,
            );
          });
          const rebuilt = createHarness(VIEWS[view]);
          rebuilt.set({ originalDataArray: rows });

          const state = harness.getState();
          const expected = rebuilt.getState();
          expect(state.originalDataArray).toEqual(rows);
          expect(describeRowInfos(state)).toEqual(describeRowInfos(expected));
          expect(state.filteredCount).toBe(expected.filteredCount);
          expect(state.rowInfoReducerResults).toEqual(
            expected.rowInfoReducerResults,
          );
          expect(Array.from(getIdToIndexMap(state))).toEqual(
            Array.from(getIdToIndexMap(expected)),
          );
          expect(Array.from(state.indexer.primaryKeyToData)).toEqual(
            Array.from(expected.indexer.primaryKeyToData),
          );
        }
      }
    });
  });

  test('the rows that did not change keep their rowInfo, and the given data is not changed', () => {
    const harness = createHarness();
    const rows = createRows(10);
    harness.set({ originalDataArray: rows });
    const before = harness.getState().dataArray;

    harness.apply([update(4, { age: 99 })]);
    const after = harness.getState().dataArray;

    expect(after).not.toBe(before);
    after.forEach((rowInfo: any, i: number) => {
      if (i === 3) {
        expect(rowInfo).not.toBe(before[i]);
        expect(rowInfo.data).toEqual({ ...rows[3], age: 99 });
      } else {
        expect(rowInfo).toBe(before[i]);
      }
    });
    expect(rows).toEqual(createRows(10));
  });

  test.each([
    ['plain', [3]],
    // the ages are 0 7 14 1 8 15: the row goes from the fourth to the first
    // place, and three rows make room for it
    ['sorted', [0, 1, 2, 3, 4]],
    // the group of the row, with its total, and the row
    ['grouped', [0, 2]],
  ])(
    'only the rows that show something else are notified - %s',
    async (view, expected) => {
      const harness = createHarness(VIEWS[view]);
      harness.set({ originalDataArray: createRows(6) });
      const { rowInfoStore, dataArray } = harness.getState();
      const notified: number[] = [];
      dataArray.forEach((_: any, index: number) =>
        rowInfoStore.subscribeToRowIndex(index, () => notified.push(index)),
      );

      harness.apply([update(4, { age: 99 })]);
      await Promise.resolve();
      expect(notified.sort()).toEqual(expected);
      expect(rowInfoStore.getDataArray()).toBe(harness.getState().dataArray);
    },
  );

  test('the changes given to onDataMutations are there', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(5) });
    harness.apply([update(2, { age: 50 })]);

    const { mutations } = harness.getState().originalDataArrayChangedInfo;
    expect(mutations.get(2)).toMatchObject([
      { type: 'update', data: { age: 50 }, originalData: { id: 2, age: 7 } },
    ]);
  });

  test('the reducer called twice with the same state gives the same rows (React.StrictMode)', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(10) });
    const state = harness.getState();
    const cache = harness.createCache([update(4, { age: 99 })]);

    const first = harness.reduce(state, { cache });
    const second = harness.reduce(state, { cache });
    expect(describeRowInfos(second)).toEqual(describeRowInfos(first));
    expect(second.indexer.getDataForPrimaryKey(4).age).toBe(99);
  });

  test('sorting and unsorting after an update shows the updated rows', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(10) });
    harness.apply([update(4, { age: 99 })]);
    const unsorted = describeRowInfos(harness.getState());

    harness.set({ sortInfo: [{ field: 'age', dir: -1, type: 'number' }] });
    expect(harness.getState().dataArray[0].id).toBe(4);
    harness.set({ sortInfo: null });
    expect(describeRowInfos(harness.getState())).toEqual(unsorted);
  });

  test('all the rows are indexed again when a batch does more than update rows', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(4) });
    const incremental = jest.spyOn(
      harness.getState().indexer,
      'updateIndexedArray',
    );
    const ids = () => harness.getState().dataArray.map((r: any) => r.id);

    harness.apply([update(1, { age: 1 }), { type: 'delete', primaryKey: 2 }]);
    expect(incremental.mock.results[0].value).toBe(null);
    expect(ids()).toEqual([1, 3, 4]);

    // another primary key
    harness.apply([update(3, { id: 30 })]);
    expect(incremental.mock.results[1].value).toBe(null);
    expect(ids()).toEqual([1, 30, 4]);

    harness.apply([
      {
        type: 'insert',
        position: 'end',
        primaryKey: undefined,
        rows: [{ id: 5, name: 'new', age: 1, city: 'Rome' }],
      },
    ]);
    expect(incremental.mock.results[2].value).toBe(null);
    expect(ids()).toEqual([1, 30, 4, 5]);

    // and updates after them are incremental again
    harness.apply([update(5, { age: 2 })]);
    expect(incremental.mock.results[3].value).not.toBe(null);
    expect(harness.getState().dataArray[3].data.age).toBe(2);
  });

  test('isRowDisabled is called again for every row, as it can depend on other rows', () => {
    let limit = 100;
    const harness = createHarness({
      isRowDisabled: (rowInfo: any) => rowInfo.data.age >= limit,
    });
    harness.set({ originalDataArray: createRows(5) });
    limit = 10;
    harness.apply([update(1, { age: 1 })]);
    expect(harness.getState().dataArray.map((r: any) => r.rowDisabled)).toEqual(
      [false, false, true, false, false],
    );
  });

  test('isRowSelected is called again for every row, as it can depend on other rows', () => {
    let limit = 100;
    const harness = createHarness({
      selectionMode: 'multi-row',
      isRowSelected: (rowInfo: any) => rowInfo.data.age >= limit,
    });
    harness.set({ originalDataArray: createRows(5) });
    limit = 10;
    harness.apply([update(1, { age: 1 })]);
    expect(harness.getState().dataArray.map((r: any) => r.rowSelected)).toEqual(
      [false, false, true, false, false],
    );
  });

  test('the last of two updates of a row in a batch wins, and both are applied', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(3) });
    harness.apply([
      update(2, { age: 1, name: 'first' }),
      update(2, { age: 2 }),
    ]);
    expect(harness.getState().dataArray[1].data).toMatchObject({
      id: 2,
      age: 2,
      name: 'first',
    });
    expect(harness.getState().originalDataArray[1].name).toBe('first');
  });

  test('a row found by its primary key before an update is found after it', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(5) });
    const map = getIdToIndexMap(harness.getState());
    const indexed = jest.spyOn(map, 'set');

    harness.apply([update(4, { age: 99 })]);
    expect(getIdToIndexMap(harness.getState()).get(4)).toBe(3);
    // the rows have the place they had: the map is not made again
    expect(indexed).not.toHaveBeenCalled();
  });

  test('a row found by its primary key after a sort and an update', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(5) });
    getIdToIndexMap(harness.getState());
    harness.set({ sortInfo: [{ field: 'id', dir: -1, type: 'number' }] });
    getIdToIndexMap(harness.getState());
    // back to the order of the data, not looked up before the update
    harness.set({ sortInfo: null });
    harness.apply([update(4, { age: 99 })]);
    expect(Array.from(getIdToIndexMap(harness.getState()))).toEqual([
      [1, 0],
      [2, 1],
      [3, 2],
      [4, 3],
      [5, 4],
    ]);
  });

  test('all the rows are indexed again when two have the same primary key', () => {
    const rows = [...createRows(3), { ...createRows(1)[0], name: 'again' }];
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const harness = createHarness();
    harness.set({ originalDataArray: rows });
    const incremental = jest.spyOn(
      harness.getState().indexer,
      'updateIndexedArray',
    );
    harness.apply([update(1, { age: 50 })]);
    warn.mockRestore();
    expect(incremental.mock.results[0].value).toBe(null);
    const { dataArray } = harness.getState();
    expect(dataArray.map((r: any) => r.id)).toEqual([1, 2, 3, 1]);
    expect(dataArray.filter((r: any) => r.data.age === 50).length).toBe(1);
  });

  test('all the rows are indexed again when the array was changed from outside', () => {
    const harness = createHarness();
    const rows = createRows(4);
    harness.set({ originalDataArray: rows });
    const { indexer } = harness.getState();
    // as many rows, but not the ones that were indexed
    rows[2] = { id: 30, name: 'other', age: 1, city: 'Rome' };
    const incremental = jest.spyOn(indexer, 'updateIndexedArray');

    harness.apply([update(3, { age: 50 }), update(1, { age: 51 })]);
    expect(incremental.mock.results[0].value).toBe(null);
    expect(
      harness.getState().dataArray.map((r: any) => [r.id, r.data.age]),
    ).toEqual([
      [1, 51],
      [2, 7],
      [30, 1],
      [4, 1],
    ]);
  });

  test('an update together with new data that has the same keys', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(3) });
    const cache = harness.createCache([update(2, { age: 50 })]);
    const rows = createRows(3).map((row) => ({
      ...row,
      name: `new ${row.id}`,
    }));
    harness.set({ originalDataArray: rows, cache });
    expect(
      harness.getState().dataArray.map((r: any) => [r.data.name, r.data.age]),
    ).toEqual([
      ['new 1', 0],
      ['new 2', 50],
      ['new 3', 14],
    ]);
  });

  test('an update together with new data is applied to the new data', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(3) });
    const cache = harness.createCache([update(2, { age: 50 })]);
    const rows = createRows(5).reverse();
    harness.set({ originalDataArray: rows, cache });
    expect(
      harness.getState().dataArray.map((r: any) => [r.id, r.data.age]),
    ).toEqual([
      [5, 8],
      [4, 1],
      [3, 14],
      [2, 50],
      [1, 0],
    ]);
  });

  test.each([
    [
      'the filter',
      {
        filterValue: [
          {
            field: 'age',
            filter: { type: 'number', operator: 'gt', value: 5 },
          },
        ],
      },
    ],
    [
      'the row selection',
      { rowSelection: { selectedRows: [1], defaultSelection: false } },
    ],
    ['the selection mode', { selectionMode: false }],
    [
      'the cell selection',
      {
        selectionMode: 'multi-cell',
        cellSelection: new CellSelectionState({
          defaultSelection: false,
          selectedCells: [[3, 'name']],
        }),
      },
    ],
    ['the disabled rows', { isRowDisabled: ({ id }: any) => id === 3 }],
    ['the rowInfoReducers', { rowInfoReducers }],
    ['the grouping', { groupBy: [{ field: 'city' }] }],
    ['the sorting', { sortInfo: [{ field: 'age', dir: -1, type: 'number' }] }],
  ])('%s changed together with an update', (_, newProps: any) => {
    expectSameAsRebuilt(
      {
        selectionMode: 'multi-row',
        defaultRowSelection: { selectedRows: [2, 4], defaultSelection: false },
      },
      newProps,
    );
  });

  const age = { field: 'age', type: 'number' } as const;
  test.each([
    [
      'the filter',
      {
        filterValue: [
          {
            field: 'age',
            filter: { type: 'number', operator: 'gt', value: 5 },
          },
        ],
      },
      { filterValue: [] },
    ],
    ['the sorting', { sortInfo: [{ ...age, dir: -1 }] }, { sortInfo: null }],
    ['the grouping', { groupBy: [{ field: 'city' }] }, { groupBy: [] }],
    [
      'isRowDisabled',
      { isRowDisabled: ({ id }: any) => id === 3 },
      { isRowDisabled: undefined },
    ],
    [
      'isRowSelected',
      {
        selectionMode: 'multi-row',
        rowSelection: { selectedRows: [1], defaultSelection: false },
        isRowSelected: ({ id }: any) => id === 3,
      },
      { isRowSelected: undefined },
    ],
    [
      'the row selection',
      { selectionMode: 'single-row', rowSelection: 3 },
      { selectionMode: false, rowSelection: undefined },
    ],
    [
      'the rowInfoReducers',
      { rowInfoReducers },
      { rowInfoReducers: undefined },
    ],
  ])('%s removed together with an update', (_, initial: any, newProps: any) => {
    expectSameAsRebuilt(initial, newProps);
  });

  test('another primaryKey field gives the rows other ids, and updates find them', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(3) });
    const ids = () => harness.getState().dataArray.map((r: any) => r.id);

    harness.setProps({ primaryKey: 'name' });
    expect(ids()).toEqual(['row 1', 'row 2', 'row 3']);
    expect(getIdToIndexMap(harness.getState()).get('row 2')).toBe(1);

    harness.apply([update('row 2', { age: 50 })]);
    expect(harness.getState().dataArray[1].data.age).toBe(50);
    harness.apply([update('row 2', { age: 51 })]);
    expect(harness.getState().dataArray[1].data.age).toBe(51);
    expect(harness.getState().indexer.getDataForPrimaryKey('row 2').age).toBe(
      51,
    );
  });

  test('a DataSource that was cleaned up and is used again finds its rows (React.StrictMode)', () => {
    const harness = createHarness();
    harness.set({ originalDataArray: createRows(3) });
    const state = harness.getState();
    expect(getIdToIndexMap(state).get(2)).toBe(1);

    cleanupDataSource(state);
    expect(state.idToIndexMap.size).toBe(0);
    // nothing keeps the rows in memory
    expect(state.idToIndexMapSyncedWithRef.current).toBe(null);
    expect(state.lastFlatUnsortedRowInfoCache).toBe(undefined);
    expect(getIdToIndexMap(state).get(2)).toBe(1);
  });

  test('another primaryKey function does not build the rows again', () => {
    const harness = createHarness({ primaryKey: (row: Row) => String(row.id) });
    harness.set({ originalDataArray: createRows(5) });
    const { dataArray } = harness.getState();
    harness.setProps({ primaryKey: (row: Row) => String(row.id) });
    expect(harness.getState().dataArray).toBe(dataArray);
  });
});
