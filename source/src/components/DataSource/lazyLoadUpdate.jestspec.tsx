/**
 * @jest-environment jsdom
 *
 * updateData with lazyLoad: it changes the rows that are loaded, in their
 * batch, and leaves out the rows that aren't. A batch that the server sends
 * again replaces the changes. Vue: DataSourceLazyLoadForVue.jestspec.ts.
 * API005 (the methods that still do nothing): devChecks.jestspec.tsx.
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { DataSource, InfiniteTable } from '../../index';
import type { DataSourceProps } from './types';
import type { InfiniteTableProps } from '../InfiniteTable/types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

type Row = { id: number; name: string; city: string };

// ids 1 to 100: the row at index 9 has the id 10, which is also the id of
// the row at index 10 while that one isn't loaded (its index)
const ALL_ROWS: Row[] = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  name: `row ${index}`,
  city: index < 50 ? 'Paris' : 'Rome',
}));

const BATCH = 10;

let unmount: VoidFunction | undefined;

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  unmount?.();
  unmount = undefined;
  document.body.innerHTML = '';
  jest.restoreAllMocks();
});

const wait = (ms = 50) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

const getDataSourceState = () => (globalThis as any).getDataSourceState();

/** the batches the server sends: the rows by name, or by name descending */
function serverData(calls: any[] = []) {
  return jest.fn((params: any) => {
    calls.push(params);
    const start = params.lazyLoadStartIndex ?? 0;
    const size = params.lazyLoadBatchSize ?? ALL_ROWS.length;
    const sorted =
      params.sortInfo?.dir === -1 || params.sortInfo?.[0]?.dir === -1
        ? [...ALL_ROWS].reverse()
        : ALL_ROWS;
    return Promise.resolve({
      // copies: what the server sends again doesn't have the local changes
      data: sorted.slice(start, start + size).map((row) => ({ ...row })),
      totalCount: ALL_ROWS.length,
    });
  });
}

async function renderGrid(
  dataSourceProps: Partial<DataSourceProps<Row>>,
  tableProps: Partial<InfiniteTableProps<Row>> = {},
) {
  const apis: { api?: any; dataSourceApi?: any } = {};
  const root = createRoot(
    document.body.appendChild(document.createElement('div')),
  );
  let props: Record<string, unknown> = dataSourceProps;
  const render = () =>
    act(async () => {
      root.render(
        <DataSource<Row> primaryKey="id" {...(props as any)}>
          <InfiniteTable<Row>
            columns={{ name: { field: 'name' }, city: { field: 'city' } }}
            onReady={({ api, dataSourceApi }) => {
              apis.api = api;
              apis.dataSourceApi = dataSourceApi;
            }}
            {...tableProps}
          />
        </DataSource>,
      );
    });
  await render();
  await wait();
  unmount = () => act(() => root.unmount());
  return {
    api: apis.api,
    dataSourceApi: apis.dataSourceApi,
    rerender: async (newProps: Partial<DataSourceProps<Row>>) => {
      props = { ...props, ...newProps };
      await render();
      await wait();
    },
  };
}

const nameAt = (index: number) =>
  getDataSourceState().dataArray[index]?.data?.name;

/** loads the batch of the rows at these indexes, as a scroll would */
async function scrollTo(start: number) {
  getDataSourceState().notifyRenderRangeChange({
    renderStartIndex: start,
    renderEndIndex: start + 5,
  });
  await wait(80);
}

describe('updateData with lazyLoad', () => {
  test('changes a loaded row, in its batch', async () => {
    const onDataMutations = jest.fn();
    const { dataSourceApi } = await renderGrid({
      data: serverData(),
      lazyLoad: { batchSize: BATCH },
      onDataMutations,
    });
    expect(nameAt(2)).toBe('row 2');

    await act(async () => {
      await dataSourceApi.updateData(
        { id: 3, name: 'changed' },
        { metadata: 'edit' },
      );
    });
    await wait();

    expect(nameAt(2)).toBe('changed');
    expect(getDataSourceState().dataArray[2].data).toEqual({
      id: 3,
      name: 'changed',
      city: 'Paris',
    });
    expect(dataSourceApi.getDataByPrimaryKey(3).name).toBe('changed');
    // in its batch, so the change is kept when other batches arrive
    await scrollTo(50);
    expect(nameAt(50)).toBe('row 50');
    expect(nameAt(2)).toBe('changed');

    // the same callback as without lazyLoad
    const updates = onDataMutations.mock.calls
      .map(([info]) => info.mutations.get(3))
      .filter(Boolean);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject([
      {
        type: 'update',
        primaryKey: 3,
        data: { id: 3, name: 'changed' },
        originalData: { id: 3, name: 'row 2' },
        metadata: 'edit',
      },
    ]);
  });

  test('updateDataArray changes rows of several batches; a row not loaded is left out', async () => {
    const calls: any[] = [];
    const { dataSourceApi } = await renderGrid({
      data: serverData(calls),
      lazyLoad: { batchSize: BATCH },
    });
    await scrollTo(50);

    await act(async () => {
      await dataSourceApi.updateDataArray([
        { id: 1, name: 'first' },
        { id: 51, city: 'Oslo' },
        // index 70: not loaded
        { id: 71, name: 'not loaded' },
      ]);
    });
    await wait();

    expect(nameAt(0)).toBe('first');
    expect(getDataSourceState().dataArray[50].data).toEqual({
      id: 51,
      name: 'row 50',
      city: 'Oslo',
    });
    expect(getDataSourceState().dataArray[70].data).toBeFalsy();
    expect(dataSourceApi.getDataByPrimaryKey(71)).toBe(null);

    // when it loads, the row is what the server sends
    await scrollTo(70);
    expect(nameAt(70)).toBe('row 70');
  });

  test('getDataByPrimaryKey and getRowInfoByPrimaryKey return the loaded rows', async () => {
    const { dataSourceApi } = await renderGrid({
      data: serverData(),
      lazyLoad: { batchSize: BATCH },
    });
    await scrollTo(30);

    expect(dataSourceApi.getDataByPrimaryKey(31)).toEqual(ALL_ROWS[30]);
    expect(dataSourceApi.getDataByPrimaryKey(5)).toEqual(ALL_ROWS[4]);
    expect(dataSourceApi.getDataByPrimaryKey(61)).toBe(null);

    // the row at index 10 isn't loaded, and has 10 for an id
    expect(dataSourceApi.getRowInfoByPrimaryKey(10)?.data).toEqual(ALL_ROWS[9]);
    expect(dataSourceApi.getRowInfoByPrimaryKey(31)?.indexInAll).toBe(30);
  });

  test('a batch that the server sends again replaces the change', async () => {
    const { dataSourceApi, rerender } = await renderGrid({
      data: serverData(),
      lazyLoad: { batchSize: BATCH },
      refetchKey: 1,
    });

    await act(async () => {
      await dataSourceApi.updateData({ id: 2, name: 'changed' });
    });
    await wait();
    expect(nameAt(1)).toBe('changed');

    await rerender({ refetchKey: 2 });
    await wait(80);

    expect(nameAt(1)).toBe('row 1');
    expect(dataSourceApi.getDataByPrimaryKey(2).name).toBe('row 1');

    // and the rows loaded again can be changed
    await act(async () => {
      await dataSourceApi.updateData({ id: 2, name: 'changed again' });
    });
    await wait();
    expect(nameAt(1)).toBe('changed again');
  });

  test('after a sort change, the rows are found where they are now', async () => {
    const { dataSourceApi, rerender } = await renderGrid({
      data: serverData(),
      lazyLoad: { batchSize: BATCH },
      sortInfo: null,
    });

    await rerender({ sortInfo: [{ field: 'id', dir: -1 }] });
    await wait(80);
    expect(nameAt(0)).toBe('row 99');

    await act(async () => {
      // id 100 is at index 0 now; id 1 was there before, and isn't loaded
      await dataSourceApi.updateDataArray([
        { id: 100, name: 'last first' },
        { id: 1, name: 'not loaded' },
      ]);
    });
    await wait();

    expect(nameAt(0)).toBe('last first');
    expect(nameAt(1)).toBe('row 98');
    expect(dataSourceApi.getDataByPrimaryKey(1)).toBe(null);
  });

  test('with lazyLoad without a batchSize', async () => {
    const { dataSourceApi } = await renderGrid({
      data: serverData(),
      lazyLoad: true,
    });
    expect(nameAt(99)).toBe('row 99');

    await act(async () => {
      await dataSourceApi.updateData({ id: 100, name: 'changed' });
    });
    await wait();
    expect(nameAt(99)).toBe('changed');
  });

  test('with grouping, a leaf row of a group that is loaded', async () => {
    const data = jest.fn((params: any) => {
      const groupKeys = params.groupKeys || [];
      if (!groupKeys.length) {
        return Promise.resolve({
          data: [
            {
              keys: ['Paris'],
              data: { city: 'Paris' },
              totalChildrenCount: 50,
            },
            { keys: ['Rome'], data: { city: 'Rome' }, totalChildrenCount: 50 },
          ],
          totalCount: 2,
        });
      }
      const rows = ALL_ROWS.filter((row) => row.city === groupKeys[0]);
      const start = params.lazyLoadStartIndex ?? 0;
      const size = params.lazyLoadBatchSize ?? rows.length;
      return Promise.resolve({
        data: rows.slice(start, start + size).map((row) => ({ ...row })),
        totalCount: rows.length,
      });
    });

    const { api, dataSourceApi } = await renderGrid({
      data,
      lazyLoad: { batchSize: BATCH },
      groupBy: [{ field: 'city' }],
    });

    await act(async () => {
      api.toggleGroupRow(['Rome']);
    });
    await wait(80);

    const leafName = (id: number) =>
      getDataSourceState().dataArray.find(
        (rowInfo: any) => !rowInfo.isGroupRow && rowInfo.data?.id === id,
      )?.data?.name;
    expect(leafName(51)).toBe('row 50');
    expect(dataSourceApi.getDataByPrimaryKey(51)).toEqual(ALL_ROWS[50]);

    await act(async () => {
      await dataSourceApi.updateDataArray([
        { id: 51, name: 'changed' },
        // in Paris, which isn't expanded
        { id: 1, name: 'not loaded' },
      ]);
    });
    await wait();

    expect(leafName(51)).toBe('changed');
    expect(dataSourceApi.getDataByPrimaryKey(51).name).toBe('changed');
    expect(dataSourceApi.getDataByPrimaryKey(1)).toBe(null);

    // kept when another group loads
    await act(async () => {
      api.toggleGroupRow(['Paris']);
    });
    await wait(80);
    expect(leafName(1)).toBe('row 0');
    expect(leafName(51)).toBe('changed');
  });

  test('with an array as data', async () => {
    const { dataSourceApi } = await renderGrid({
      data: ALL_ROWS.slice(0, 3),
      lazyLoad: { batchSize: BATCH },
    });
    expect(nameAt(1)).toBe('row 1');

    await act(async () => {
      await dataSourceApi.updateData({ id: 2, name: 'changed' });
    });
    await wait();
    expect(nameAt(1)).toBe('changed');
    // the array that was passed is left as it is
    expect(ALL_ROWS[1].name).toBe('row 1');
  });

  test('a cell edit is kept', async () => {
    const { api } = await renderGrid(
      {
        data: serverData(),
        lazyLoad: { batchSize: BATCH },
      },
      { columnDefaultEditable: true },
    );

    await act(async () => {
      await api.startEdit({ columnId: 'name', rowIndex: 4 });
    });
    await wait();
    await act(async () => {
      await api.stopEdit({ value: 'edited' });
    });
    await wait(100);

    expect(nameAt(4)).toBe('edited');
    await scrollTo(60);
    expect(nameAt(4)).toBe('edited');
  });
});
