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
import { DataSourceCache } from '../DataSourceCache';
import type { DataSourceProps } from '../types';
import {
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
  let state: any = initManagedState({
    props,
    initialSetupState: setupState,
    propsToForward: forwardProps(setupState as any, props) as any,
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
    reduce,
    createCache,
    apply: (changes: any[]) => set({ cache: createCache(changes) }),
  };
}

const update = (primaryKey: number, data: Partial<Row>) => ({
  type: 'update',
  primaryKey,
  data,
});

/** what a rowInfo has, without its functions and the rows below it */
const describeRowInfos = (state: any) =>
  state.dataArray.map((rowInfo: any) => ({
    id: rowInfo.id,
    data: rowInfo.data,
    indexInAll: rowInfo.indexInAll,
    isGroupRow: rowInfo.isGroupRow,
    rowSelected: rowInfo.rowSelected,
    rowDisabled: rowInfo.rowDisabled,
    reducerResults: rowInfo.reducerResults,
  }));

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
};

describe('live updates', () => {
  Object.keys(VIEWS).forEach((view) => {
    test(`random updates give the rows of a full rebuild - ${view}`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const random = createRandom(seed);
        const harness = createHarness(VIEWS[view]);
        let rows = createRows(60);
        harness.set({ originalDataArray: rows });

        for (let batch = 0; batch < 5; batch++) {
          const changes = Array.from({ length: 8 }, () =>
            // some of the primary keys are not there
            update(1 + Math.floor(random() * 65), {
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
              row.id === primaryKey ? { ...row, ...data } : row,
            );
          });
          const rebuilt = createHarness(VIEWS[view]);
          rebuilt.set({ originalDataArray: rows });

          const state = harness.getState();
          const expected = rebuilt.getState();
          expect(state.originalDataArray).toEqual(rows);
          expect(describeRowInfos(state)).toEqual(describeRowInfos(expected));
          expect(state.filteredCount).toBe(expected.filteredCount);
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

  test('another primaryKey function does not build the rows again', () => {
    const harness = createHarness({ primaryKey: (row: Row) => String(row.id) });
    harness.set({ originalDataArray: createRows(5) });
    const { dataArray } = harness.getState();
    harness.set({ primaryKey: (row: Row) => String(row.id) });
    expect(harness.getState().dataArray).toBe(dataArray);
  });
});
