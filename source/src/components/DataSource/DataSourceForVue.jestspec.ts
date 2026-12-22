/**
 * @jest-environment jsdom
 *
 * Phase 3 validation for the Vue DataSource: the shared state machine
 * (getInitialState / deriveStateFromProps / concludeReducer) + data loading
 * driven through the Vue adapter — local array data, local sorting,
 * controlled sortInfo, remote (function) data, loading flag and dataParams.
 */
import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import type { App, Ref } from 'vue';

import { DataSource, useDataSourceContext } from './DataSourceForVue.vue';
import type { DataSourceContextValueForVue } from './DataSourceForVue.vue';
import { defaultFilterFunction } from './defaultFilterFunction';
import { multisort } from '../../utils/multisort';

type Person = {
  id: number;
  name: string;
  age: number;
};

const people: Person[] = [
  { id: 1, name: 'bob', age: 30 },
  { id: 2, name: 'alice', age: 20 },
  { id: 3, name: 'carol', age: 40 },
];

async function flush(times = 4) {
  for (let i = 0; i < times; i++) {
    await nextTick();
    await Promise.resolve();
  }
  await new Promise((resolve) => setTimeout(resolve, 10));
  await nextTick();
}

function mountDataSource(initialProps: Record<string, any>) {
  const propsRef: Ref<Record<string, any>> = ref(initialProps);

  let context: DataSourceContextValueForVue<Person> | null = null;

  const Child = defineComponent({
    setup() {
      context = useDataSourceContext<Person>();
      return () => {
        const state = context!.state.value;
        return h(
          'div',
          { 'data-rows': state.dataArray.length },
          state.dataArray.map((rowInfo) =>
            h(
              'div',
              { 'data-row': rowInfo.id },
              (rowInfo.data as Person | null)?.name ?? '',
            ),
          ),
        );
      };
    },
  });

  const Root = defineComponent({
    setup() {
      return () =>
        h(DataSource, { ...propsRef.value }, { default: () => h(Child) });
    },
  });

  const container = document.createElement('div');
  document.body.appendChild(container);
  const app: App = createApp(Root);
  app.config.warnHandler = () => {};
  app.mount(container);

  return {
    container,
    async setProps(props: Record<string, any>) {
      propsRef.value = props;
      await flush();
    },
    getContext: () => context!,
    getState: () => context!.state.value,
    renderedNames: () =>
      Array.from(container.querySelectorAll('[data-row]')).map(
        (el) => el.textContent,
      ),
    unmount() {
      app.unmount();
      container.remove();
    },
  };
}

describe('Vue DataSource', () => {
  test('loads local array data into the rowInfo dataArray and renders through the slot', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: people });
    await flush();

    const state = harness.getState();
    expect(state.originalDataArray).toEqual(people);
    expect(state.dataArray.length).toBe(3);
    expect(state.dataArray[0].data).toEqual(people[0]);

    // slot re-rendered with the loaded rows
    expect(harness.renderedNames()).toEqual(['bob', 'alice', 'carol']);

    harness.unmount();
  });

  test('defaultSortInfo sorts locally through the shared reducer pipeline', async () => {
    const harness = mountDataSource({
      primaryKey: 'id',
      data: people,
      defaultSortInfo: { field: 'age', dir: 1 },
    });
    await flush();

    expect(harness.renderedNames()).toEqual(['alice', 'bob', 'carol']);
    harness.unmount();
  });

  test('setting sortInfo through generated actions re-sorts and fires onSortInfoChange', async () => {
    const onSortInfoChange = jest.fn();
    const harness = mountDataSource({
      primaryKey: 'id',
      data: people,
      defaultSortInfo: [],
      onSortInfoChange,
    });
    await flush();

    harness.getContext().dataSourceActions.sortInfo = [
      { field: 'age', dir: -1 },
    ] as any;
    await flush();

    expect(harness.renderedNames()).toEqual(['carol', 'bob', 'alice']);
    expect(onSortInfoChange).toHaveBeenCalled();
    harness.unmount();
  });

  test('controlled sortInfo (sorted locally by default): state follows the prop', async () => {
    const harness = mountDataSource({
      primaryKey: 'id',
      data: people,
      sortInfo: [{ field: 'age', dir: 1 }],
    });
    await flush();
    expect(harness.renderedNames()).toEqual(['alice', 'bob', 'carol']);

    await harness.setProps({
      primaryKey: 'id',
      data: people,
      sortInfo: [{ field: 'age', dir: -1 }],
    });

    expect(harness.renderedNames()).toEqual(['carol', 'bob', 'alice']);
    harness.unmount();
  });

  test('function data: loading -> loaded, with dataParams built for the call', async () => {
    let resolveData: (value: { data: Person[] }) => void;
    const dataFn = jest.fn(
      () =>
        new Promise<{ data: Person[] }>((resolve) => {
          resolveData = resolve;
        }),
    );

    const harness = mountDataSource({ primaryKey: 'id', data: dataFn });
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(1);
    expect(harness.getState().loading).toBe(true);
    expect(harness.getState().dataArray.length).toBe(0);

    resolveData!({ data: people });
    await flush();

    expect(harness.getState().loading).toBe(false);
    expect(harness.renderedNames()).toEqual(['bob', 'alice', 'carol']);
    harness.unmount();
  });

  test('changing the data prop reloads', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: people });
    await flush();
    expect(harness.renderedNames()).toEqual(['bob', 'alice', 'carol']);

    const newPeople: Person[] = [{ id: 9, name: 'zoe', age: 50 }];
    await harness.setProps({ primaryKey: 'id', data: newPeople });

    expect(harness.renderedNames()).toEqual(['zoe']);
    harness.unmount();
  });

  test('remote reload on sortInfo change when shouldReloadData.sortInfo is true', async () => {
    const dataFn = jest.fn((params: any) => {
      let result = [...people];
      const sortInfo = Array.isArray(params.sortInfo)
        ? params.sortInfo[0]
        : params.sortInfo;
      if (sortInfo) {
        const { field, dir } = sortInfo;
        result.sort(
          (a: any, b: any) => (a[field] < b[field] ? -1 : 1) * (dir ?? 1),
        );
      }
      return Promise.resolve({ data: result });
    });

    const harness = mountDataSource({
      primaryKey: 'id',
      data: dataFn,
      shouldReloadData: { sortInfo: true },
      defaultSortInfo: [],
    });
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(1);
    expect(harness.renderedNames()).toEqual(['bob', 'alice', 'carol']);

    harness.getContext().dataSourceActions.sortInfo = [
      { field: 'name', dir: 1 },
    ] as any;
    await flush();

    // the sortInfo change triggered a remote reload (no local sort)
    expect(dataFn).toHaveBeenCalledTimes(2);
    expect(harness.renderedNames()).toEqual(['alice', 'bob', 'carol']);
    harness.unmount();
  });

  test('a new filterTypes object with the same content does not refetch', async () => {
    const dataFn = jest.fn(() => Promise.resolve({ data: [...people] }));
    const makeFilterTypes = () => ({
      custom: {
        emptyValues: [''],
        defaultOperator: 'eq',
        operators: [{ name: 'eq', fn: () => true }],
      },
    });

    const harness = mountDataSource({
      primaryKey: 'id',
      data: dataFn,
      filterTypes: makeFilterTypes(),
    });
    await flush();
    expect(dataFn).toHaveBeenCalledTimes(1);

    await harness.setProps({
      primaryKey: 'id',
      data: dataFn,
      filterTypes: makeFilterTypes(),
    });
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(1);
    harness.unmount();
  });

  test('onDataParamsChange fires initially and the api is exposed via onReady', async () => {
    const onDataParamsChange = jest.fn();
    const onReady = jest.fn();
    const harness = mountDataSource({
      primaryKey: 'id',
      data: people,
      onDataParamsChange,
      onReady,
    });
    await flush();

    expect(harness.getState().dataParams).toBeDefined();
    expect(onDataParamsChange).toHaveBeenCalled();
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onReady.mock.calls[0][0]).toBe(harness.getContext().dataSourceApi);
    harness.unmount();
  });

  test('a data function without shouldReloadData is called once; sorting and filtering are local', async () => {
    const dataFn = jest.fn(() => Promise.resolve({ data: [...people] }));
    const harness = mountDataSource({
      primaryKey: 'id',
      data: dataFn,
      defaultSortInfo: [],
      defaultFilterValue: [],
    });
    await flush();
    expect(dataFn).toHaveBeenCalledTimes(1);

    harness.getContext().dataSourceActions.sortInfo = [
      { field: 'age', dir: 1 },
    ] as any;
    await flush();
    expect(harness.renderedNames()).toEqual(['alice', 'bob', 'carol']);

    harness.getContext().dataSourceActions.filterValue = [
      {
        field: 'name',
        filter: { type: 'string', operator: 'includes', value: 'o' },
      },
    ] as any;
    await flush();
    expect(harness.renderedNames()).toEqual(['bob', 'carol']);

    expect(dataFn).toHaveBeenCalledTimes(1);
    harness.unmount();
  });

  test('shouldReloadData.sortInfo + sortFunction: refetches and sorts locally', async () => {
    // the server returns the rows in the same order, whatever the sort
    const dataFn = jest.fn(() => Promise.resolve({ data: [...people] }));
    const harness = mountDataSource({
      primaryKey: 'id',
      data: dataFn,
      defaultSortInfo: [],
      sortFunction: multisort,
      shouldReloadData: { sortInfo: true },
    });
    await flush();
    expect(dataFn).toHaveBeenCalledTimes(1);

    harness.getContext().dataSourceActions.sortInfo = [
      { field: 'age', dir: -1 },
    ] as any;
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(2);
    expect(harness.renderedNames()).toEqual(['carol', 'bob', 'alice']);
    harness.unmount();
  });

  test('shouldReloadData.filterValue + defaultFilterFunction: refetches and filters locally', async () => {
    // the server ignores the filter
    const dataFn = jest.fn(() => Promise.resolve({ data: [...people] }));
    const harness = mountDataSource({
      primaryKey: 'id',
      data: dataFn,
      defaultFilterValue: [],
      filterFunction: defaultFilterFunction,
      shouldReloadData: { filterValue: true },
    });
    await flush();
    expect(dataFn).toHaveBeenCalledTimes(1);

    harness.getContext().dataSourceActions.filterValue = [
      {
        field: 'name',
        filter: { type: 'string', operator: 'includes', value: 'ali' },
      },
    ] as any;
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(2);
    expect(harness.renderedNames()).toEqual(['alice']);
    harness.unmount();
  });

  test('local filtering: dataParams.filterValue keeps every item but drops the value getters', async () => {
    const harness = mountDataSource({
      primaryKey: 'id',
      data: people,
      defaultFilterValue: [],
    });
    await flush();

    harness.getContext().dataSourceActions.filterValue = [
      {
        field: 'name',
        valueGetter: ({ data }: any) => data.name,
        filter: { type: 'string', operator: 'includes', value: 'o' },
      },
      {
        field: 'name',
        filter: { type: 'string', operator: 'includes', value: '' },
      },
    ] as any;
    await flush();

    const filterValue = harness.getState().dataParams!.filterValue!;
    expect(filterValue.length).toBe(2);
    expect(filterValue[0]).not.toHaveProperty('valueGetter');
    expect(filterValue[0].filter.value).toBe('o');
    expect(harness.renderedNames()).toEqual(['bob', 'carol']);
    harness.unmount();
  });

  test('a rejected data call clears loading and keeps the previous rows', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    let fail = false;
    const dataFn = jest.fn(() =>
      fail
        ? Promise.reject(new Error('server down'))
        : Promise.resolve({ data: [...people] }),
    );
    const harness = mountDataSource({
      primaryKey: 'id',
      data: dataFn,
      defaultSortInfo: [],
      shouldReloadData: { sortInfo: true },
    });
    await flush();
    expect(harness.renderedNames()).toEqual(['bob', 'alice', 'carol']);

    fail = true;
    harness.getContext().dataSourceActions.sortInfo = [
      { field: 'age', dir: 1 },
    ] as any;
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(2);
    expect(harness.getState().loading).toBe(false);
    expect(harness.renderedNames()).toEqual(['bob', 'alice', 'carol']);
    expect(consoleError).toHaveBeenCalled();

    fail = false;
    harness.getContext().dataSourceActions.sortInfo = [
      { field: 'age', dir: -1 },
    ] as any;
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(3);
    expect(harness.getState().loading).toBe(false);

    consoleError.mockRestore();
    harness.unmount();
  });

  test('a data function that throws clears loading', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const dataFn = jest.fn(() => {
      throw new Error('boom');
    });
    const harness = mountDataSource({ primaryKey: 'id', data: dataFn });
    await flush();

    expect(dataFn).toHaveBeenCalledTimes(1);
    expect(harness.getState().loading).toBe(false);
    expect(consoleError).toHaveBeenCalled();

    consoleError.mockRestore();
    harness.unmount();
  });

  test('dataSourceApi mutations flow through the shared reducer (updateData)', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: people });
    await flush();

    await harness.getContext().dataSourceApi.updateData({
      id: 2,
      name: 'ALICE',
    } as any);
    await flush();

    expect(harness.renderedNames()).toEqual(['bob', 'ALICE', 'carol']);
    harness.unmount();
  });

  test('the rows are found by their primary key after sorting, updating and unsorting', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: people });
    await flush();
    const { dataSourceApi } = harness.getContext();
    // every row is found, at the index it is shown at
    const ids = () => {
      const rowInfos = dataSourceApi.getRowInfoArray();
      rowInfos.forEach((rowInfo, index) => {
        expect(dataSourceApi.getIndexByPrimaryKey(rowInfo.id)).toBe(index);
        expect(dataSourceApi.getRowInfoByPrimaryKey(rowInfo.id)).toBe(rowInfo);
      });
      return rowInfos.map((rowInfo) => rowInfo.id);
    };
    expect(ids()).toEqual([1, 2, 3]);

    await harness.setProps({
      primaryKey: 'id',
      data: people,
      sortInfo: { field: 'age', dir: 1, type: 'number' },
    });
    expect(ids()).toEqual([2, 1, 3]);

    dataSourceApi.updateData({ id: 2, name: 'ALICE', age: 35 });
    await flush();
    expect(ids()).toEqual([1, 2, 3]);

    await harness.setProps({
      primaryKey: 'id',
      data: people,
      sortInfo: { field: 'age', dir: -1, type: 'number' },
    });
    expect(ids()).toEqual([3, 2, 1]);

    await harness.setProps({ primaryKey: 'id', data: people, sortInfo: null });
    expect(ids()).toEqual([1, 2, 3]);
    dataSourceApi.updateData({ id: 3, name: 'CAROL' });
    await flush();
    expect(ids()).toEqual([1, 2, 3]);
    expect(harness.renderedNames()).toEqual(['bob', 'ALICE', 'CAROL']);

    harness.unmount();
  });

  test('an update of a row added in the same batch is applied', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: people });
    await flush();
    const api = harness.getContext().dataSourceApi;

    const added = { id: 4, name: 'dan', age: 50 };
    api.addDataArray([added, { id: 5, name: 'eve', age: 60 }] as any);
    api.updateData({ id: 4, name: 'DAN' } as any);
    api.updateDataArray([
      { id: 5, age: 61 },
      { id: 1, name: 'BOB' },
    ] as any);
    await api.updateData({ id: 4, age: 51 } as any);
    await flush();

    expect(harness.renderedNames()).toEqual([
      'BOB',
      'alice',
      'carol',
      'DAN',
      'eve',
    ]);
    expect(api.getDataByPrimaryKey(4)).toEqual({
      id: 4,
      name: 'DAN',
      age: 51,
    });
    expect(api.getDataByPrimaryKey(5)).toEqual({ id: 5, name: 'eve', age: 61 });
    // the object given to addDataArray is not changed
    expect(added).toEqual({ id: 4, name: 'dan', age: 50 });

    harness.unmount();
  });

  test('a removal of a row added in the same batch is applied', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: people });
    await flush();
    const api = harness.getContext().dataSourceApi;

    const added = [
      { id: 4, name: 'dan', age: 50 },
      { id: 5, name: 'eve', age: 60 },
      { id: 6, name: 'fay', age: 70 },
    ];
    const removed = [6, 1];
    api.addDataArray(added as any);
    // inserted after a row that is removed below: it takes its place
    api.insertData({ id: 7, name: 'gus', age: 80 } as any, {
      position: 'after',
      primaryKey: 5,
    });
    api.updateData({ id: 5, name: 'EVE' } as any);
    api.removeDataByPrimaryKey(5);
    api.removeDataArrayByPrimaryKeys(removed);
    await api.updateData({ id: 4, name: 'DAN' } as any);
    await flush();

    expect(harness.renderedNames()).toEqual(['alice', 'carol', 'DAN', 'gus']);
    expect(api.getDataByPrimaryKey(5)).toBeNull();
    expect(api.getDataByPrimaryKey(6)).toBeNull();
    // the arrays and objects given to the api are not changed
    expect(added).toEqual([
      { id: 4, name: 'dan', age: 50 },
      { id: 5, name: 'eve', age: 60 },
      { id: 6, name: 'fay', age: 70 },
    ]);
    expect(removed).toEqual([6, 1]);

    harness.unmount();
  });

  test('a removal of a row added in the same batch is applied when the data was empty', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: [] });
    await flush();
    const api = harness.getContext().dataSourceApi;

    api.addDataArray(people as any);
    await api.removeData(people[1] as any);
    await flush();

    expect(harness.renderedNames()).toEqual(['bob', 'carol']);

    harness.unmount();
  });

  const person = (id: number, name = `p${id}`): Person => ({
    id,
    name,
    age: id,
  });

  // [what, the changes, in one batch, the names shown after], as in
  // DataSourceBatch.jestspec.tsx (React)
  const changesInOneBatch: [string, ((api: any) => any)[], string[]][] = [
    [
      'a row added, updated and removed',
      [
        (api) => api.addData(person(4)),
        (api) => api.updateData({ id: 4, name: 'dan' }),
        (api) => api.removeDataByPrimaryKey(4),
      ],
      ['bob', 'alice', 'carol'],
    ],
    [
      'a row added, removed and updated',
      [
        (api) => api.addData(person(4)),
        (api) => api.removeData(person(4)),
        (api) => api.updateData({ id: 4, name: 'dan' }),
      ],
      ['bob', 'alice', 'carol'],
    ],
    [
      'a row added, removed and added again',
      [
        (api) => api.addData(person(4, 'dan')),
        (api) => api.removeDataByPrimaryKey(4),
        (api) => api.addData(person(4, 'DAN')),
      ],
      ['bob', 'alice', 'carol', 'DAN'],
    ],
    [
      'a row inserted before a removed row that was first of an array inserted before a row',
      [
        (api) =>
          api.insertDataArray([person(4), person(5), person(6)], {
            position: 'before',
            primaryKey: 2,
          }),
        (api) =>
          api.insertData(person(7), { position: 'before', primaryKey: 4 }),
        (api) => api.removeDataByPrimaryKey(4),
      ],
      ['bob', 'p7', 'p5', 'p6', 'alice', 'carol'],
    ],
    [
      'a row inserted after a removed row when the rows before it in its array are removed',
      [
        (api) => api.addDataArray([person(4), person(5), person(6), person(8)]),
        (api) =>
          api.insertData(person(7), { position: 'after', primaryKey: 6 }),
        (api) => api.removeDataArrayByPrimaryKeys([4, 5]),
        (api) => api.removeDataByPrimaryKey(6),
      ],
      ['bob', 'alice', 'carol', 'p7', 'p8'],
    ],
    [
      'two rows inserted after a removed row that was inserted at the start',
      [
        (api) => api.insertData(person(4), { position: 'start' }),
        (api) =>
          api.insertData(person(7), { position: 'after', primaryKey: 4 }),
        (api) =>
          api.insertData(person(8), { position: 'after', primaryKey: 4 }),
        (api) => api.removeDataByPrimaryKey(4),
      ],
      ['p8', 'p7', 'bob', 'alice', 'carol'],
    ],
    [
      'rows inserted before and after a removed row that was inserted before a row',
      [
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 2 }),
        (api) =>
          api.insertData(person(7), { position: 'before', primaryKey: 4 }),
        (api) =>
          api.insertData(person(8), { position: 'after', primaryKey: 4 }),
        (api) =>
          api.insertData(person(9), { position: 'after', primaryKey: 4 }),
        (api) => api.removeDataByPrimaryKey(4),
      ],
      ['bob', 'p7', 'p9', 'p8', 'alice', 'carol'],
    ],
    [
      'rows inserted after added rows, then the last added row removed',
      [
        (api) => api.addDataArray([person(4), person(5)]),
        (api) =>
          api.insertData(person(7), { position: 'after', primaryKey: 4 }),
        (api) =>
          api.insertData(person(8), { position: 'after', primaryKey: 5 }),
        (api) => api.removeDataByPrimaryKey(5),
      ],
      ['bob', 'alice', 'carol', 'p4', 'p7', 'p8'],
    ],
    [
      'a row inserted after a row of the data and one after a removed row inserted after it',
      [
        (api) =>
          api.insertDataArray([person(5), person(6)], {
            position: 'after',
            primaryKey: 1,
          }),
        (api) =>
          api.insertData(person(8), { position: 'after', primaryKey: 1 }),
        (api) =>
          api.insertData(person(7), { position: 'after', primaryKey: 5 }),
        (api) => api.removeDataByPrimaryKey(5),
      ],
      ['bob', 'p8', 'p7', 'p6', 'alice', 'carol'],
    ],
    [
      'rows removed by data object',
      [
        (api) => api.addDataArray([person(4), person(5), person(6)]),
        (api) => api.removeData(person(4)),
        (api) => api.removeDataArray([person(6), people[0]]),
      ],
      ['alice', 'carol', 'p5'],
    ],
    [
      'a row added, then a replace-all, then the row removed',
      [
        (api) => api.addData(person(4)),
        (api) => api.replaceAllData([person(7), person(8)]),
        (api) => api.removeDataByPrimaryKey(4),
      ],
      ['p7', 'p8'],
    ],
    [
      'two rows added',
      [(api) => api.addData(person(4)), (api) => api.addData(person(5))],
      ['bob', 'alice', 'carol', 'p4', 'p5'],
    ],
    [
      'rows added, then a row inserted after the first of them and one added',
      [
        (api) => api.addDataArray([person(4), person(5)]),
        (api) =>
          api.insertData(person(6), { position: 'after', primaryKey: 4 }),
        (api) => api.addData(person(7)),
        (api) => api.insertData(person(8), { position: 'end' }),
      ],
      ['bob', 'alice', 'carol', 'p4', 'p6', 'p5', 'p7', 'p8'],
    ],
    [
      'two rows inserted before the same row',
      [
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 2 }),
        (api) =>
          api.insertData(person(5), { position: 'before', primaryKey: 2 }),
      ],
      ['bob', 'p4', 'p5', 'alice', 'carol'],
    ],
    [
      'three rows inserted before the first row',
      [
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 1 }),
        (api) =>
          api.insertData(person(5), { position: 'before', primaryKey: 1 }),
        (api) =>
          api.insertData(person(6), { position: 'before', primaryKey: 1 }),
      ],
      ['p4', 'p5', 'p6', 'bob', 'alice', 'carol'],
    ],
    [
      'two rows inserted at the start',
      [
        (api) => api.insertData(person(4), { position: 'start' }),
        (api) => api.insertData(person(5), { position: 'start' }),
      ],
      ['p5', 'p4', 'bob', 'alice', 'carol'],
    ],
    [
      'a row inserted before a row of the data, which is updated',
      [
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 2 }),
        (api) => api.updateData({ id: 2, name: 'ALICE' }),
      ],
      ['bob', 'p4', 'ALICE', 'carol'],
    ],
    [
      'a row inserted before a row of the data, which is removed',
      [
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 2 }),
        (api) => api.removeDataByPrimaryKey(2),
      ],
      ['bob', 'p4', 'carol'],
    ],
    [
      'a row inserted before the first row, which is updated and removed',
      [
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 1 }),
        (api) => api.updateData({ id: 1, name: 'BOB' }),
        (api) =>
          api.insertData(person(5), { position: 'before', primaryKey: 1 }),
        (api) => api.removeData(people[0]),
      ],
      ['p4', 'p5', 'alice', 'carol'],
    ],
    [
      'a replace-all, then a row inserted before one of its rows',
      [
        (api) => api.replaceAllData([person(7), person(8), person(9)]),
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 8 }),
      ],
      ['p7', 'p4', 'p8', 'p9'],
    ],
    [
      'a replace-all, then rows inserted at the start, added and inserted after its first row',
      [
        (api) => api.replaceAllData([person(7), person(8)]),
        (api) => api.insertData(person(4), { position: 'start' }),
        (api) => api.addData(person(5)),
        (api) =>
          api.insertData(person(6), { position: 'after', primaryKey: 7 }),
      ],
      ['p4', 'p7', 'p6', 'p8', 'p5'],
    ],
    [
      'a replace-all with the rows of the data and one more',
      [(api) => api.replaceAllData([...people, person(4)])],
      ['bob', 'alice', 'carol', 'p4'],
    ],
    [
      'a replace-all with the last row of the data in the middle',
      [(api) => api.replaceAllData([person(5), people[2], person(6)])],
      ['p5', 'carol', 'p6'],
    ],
    // in a batch, a row removed keeps its place until the batch is
    // committed: a row inserted next to it takes its place
    [
      'a row of the data removed, then a row inserted next to it',
      [
        (api) => api.removeDataByPrimaryKey(2),
        (api) =>
          api.insertData(person(4), { position: 'before', primaryKey: 2 }),
        (api) =>
          api.insertData(person(5), { position: 'after', primaryKey: 3 }),
      ],
      ['bob', 'p4', 'carol', 'p5'],
    ],
    [
      'the last row removed, then a row inserted after it',
      [
        (api) => api.removeDataByPrimaryKey(3),
        (api) =>
          api.insertData(person(4), { position: 'after', primaryKey: 3 }),
      ],
      ['bob', 'alice', 'p4'],
    ],
    [
      'a row added and removed, then a row inserted after it',
      [
        (api) => api.addData(person(4)),
        (api) => api.removeDataByPrimaryKey(4),
        (api) =>
          api.insertData(person(5), { position: 'after', primaryKey: 4 }),
      ],
      ['bob', 'alice', 'carol', 'p5'],
    ],
  ];

  test('rows inserted into an empty grid next to one of them keep their order', async () => {
    const harness = mountDataSource({ primaryKey: 'id', data: [] });
    await flush();
    const api = harness.getContext().dataSourceApi;

    await api.insertDataArray([person(2), person(1), person(3)] as any, {
      position: 'after',
      primaryKey: 1,
    });
    await flush();

    expect(harness.renderedNames()).toEqual(['p2', 'p1', 'p3']);

    harness.unmount();
  });

  test.each(changesInOneBatch)(
    'in one batch: %s',
    async (_, changes, names) => {
      const harness = mountDataSource({ primaryKey: 'id', data: people });
      await flush();
      const api = harness.getContext().dataSourceApi;

      let result: any;
      changes.forEach((change) => {
        result = change(api);
      });
      await result;
      await flush();

      expect(harness.renderedNames()).toEqual(names);

      harness.unmount();
    },
  );
});
