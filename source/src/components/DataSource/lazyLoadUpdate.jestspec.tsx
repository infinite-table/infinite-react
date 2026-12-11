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
import { LAZY_ROOT_KEY_FOR_GROUPS } from '../../utils/groupAndPivot';
import { LazyRowIndex } from './LazyRowIndex';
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

  test('a batch asked before a sort change and answered after the reload is dropped: it leaves no index entries, and updateData changes the row the grid shows', async () => {
    type Call = {
      params: any;
      resolve: (value: any) => void;
      answered?: boolean;
    };
    // the server answers when the test says so
    const calls: Call[] = [];
    const data = jest.fn(
      (params: any) =>
        new Promise<any>((resolve) => {
          calls.push({ params, resolve });
        }),
    );
    const isDesc = (call: Call) =>
      call.params.sortInfo?.dir === -1 || call.params.sortInfo?.[0]?.dir === -1;
    const answer = (call: Call) => {
      call.answered = true;
      const start = call.params.lazyLoadStartIndex ?? 0;
      const sorted = isDesc(call) ? [...ALL_ROWS].reverse() : ALL_ROWS;
      call.resolve({
        data: sorted.slice(start, start + BATCH).map((row) => ({ ...row })),
        totalCount: ALL_ROWS.length,
      });
    };
    const answerWaiting = async (filter: (call: Call) => boolean) => {
      for (let round = 0; round < 5; round++) {
        const waiting = calls.filter((call) => !call.answered && filter(call));
        if (!waiting.length) {
          break;
        }
        waiting.forEach(answer);
        await wait(40);
      }
    };

    const { dataSourceApi, rerender } = await renderGrid({
      data,
      lazyLoad: { batchSize: BATCH },
      sortInfo: null,
    });
    await answerWaiting(() => true);
    expect(nameAt(0)).toBe('row 0');

    // a scroll asks for the batch at 50, unsorted
    getDataSourceState().notifyRenderRangeChange({
      renderStartIndex: 50,
      renderEndIndex: 55,
    });
    await wait(80);
    const lateCall = calls.find(
      (call) =>
        !call.answered &&
        call.params.lazyLoadStartIndex === 50 &&
        !isDesc(call),
    )!;
    expect(lateCall).toBeTruthy();

    // the sort changes before it is answered: the batches load again, sorted
    await rerender({ sortInfo: [{ field: 'id', dir: -1 }] });
    await answerWaiting(isDesc);
    const idsAt50 = () =>
      getDataSourceState()
        .dataArray.slice(50, 56)
        .map((rowInfo: any) => rowInfo.data?.id);
    expect(idsAt50()).toEqual([50, 49, 48, 47, 46, 45]);

    // the answer for the old sort arrives: dropped
    answer(lateCall);
    await wait(80);
    expect(idsAt50()).toEqual([50, 49, 48, 47, 46, 45]);

    // no index entry for its rows (ids 51 to 60), nor for the rows loaded
    // before the sort: one entry for each row loaded now. Read before any
    // lookup, which would drop an entry that is out of date
    const loaded = getDataSourceState()
      .originalLazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS])
      .children.filter(Boolean);
    expect(loaded.length).toBeGreaterThanOrEqual(BATCH);
    expect(getDataSourceState().lazyRowIndex.size).toBe(loaded.length);

    await act(async () => {
      await dataSourceApi.updateDataArray([
        // at index 55 with the sort (and at 44 without it)
        { id: 45, name: 'changed' },
        // at index 54 in the dropped answer; with the sort, at 45: not loaded
        { id: 55, name: 'not loaded' },
      ]);
    });
    await wait();

    expect(getDataSourceState().dataArray[55].data).toEqual({
      id: 45,
      name: 'changed',
      city: 'Paris',
    });
    expect(nameAt(54)).toBe('row 45');
    expect(
      getDataSourceState().dataArray.filter(
        (rowInfo: any) => rowInfo.data?.name === 'not loaded',
      ),
    ).toEqual([]);
    expect(dataSourceApi.getDataByPrimaryKey(45).name).toBe('changed');
    expect(dataSourceApi.getDataByPrimaryKey(55)).toBe(null);
  });

  test('a change made while the rows load again after a sort change is not applied, even to a row still shown', async () => {
    // the server answers when the test says so
    const calls: { params: any; resolve: (value: any) => void }[] = [];
    const data = jest.fn(
      (params: any) =>
        new Promise<any>((resolve) => {
          calls.push({ params, resolve });
        }),
    );
    const answerAll = async () => {
      calls.splice(0).forEach(({ params, resolve }) => {
        const sorted =
          params.sortInfo?.[0]?.dir === -1 ? [...ALL_ROWS].reverse() : ALL_ROWS;
        const start = params.lazyLoadStartIndex ?? 0;
        resolve({
          data: sorted.slice(start, start + BATCH).map((row) => ({ ...row })),
          totalCount: ALL_ROWS.length,
        });
      });
      await wait(80);
    };

    const { dataSourceApi, rerender } = await renderGrid({
      data,
      lazyLoad: { batchSize: BATCH },
      sortInfo: null,
    });
    await answerAll();
    expect(nameAt(2)).toBe('row 2');

    // the sort changes: until the sorted rows arrive, the grid shows the
    // rows it had, and none of them is found
    await rerender({ sortInfo: [{ field: 'id', dir: -1 }] });
    expect(nameAt(2)).toBe('row 2');
    expect(dataSourceApi.getDataByPrimaryKey(3)).toBe(null);
    await act(async () => {
      await dataSourceApi.updateData({ id: 3, name: 'changed' });
    });
    await wait();
    expect(nameAt(2)).toBe('row 2');

    await answerAll();
    expect(nameAt(2)).toBe('row 97');
    expect(
      getDataSourceState().dataArray.filter(
        (rowInfo: any) => rowInfo.data?.name === 'changed',
      ),
    ).toEqual([]);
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

  test('with grouping, the rows of a group that is collapsed and not cached are dropped with it', async () => {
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
        // the grid drops the rows of the group when it is collapsed
        cache: false,
      });
    });

    const { api, dataSourceApi } = await renderGrid({
      data,
      lazyLoad: { batchSize: BATCH },
      groupBy: [{ field: 'city' }],
    });
    // a size, so the group rows render, with their expand icon
    await act(async () => {
      const size = { width: 400, height: 300 };
      (globalThis as any).componentActions.bodySize = size;
      (globalThis as any).getState().brain.update(size);
    });
    await wait();

    const indexSize = () => getDataSourceState().lazyRowIndex.size;
    const loadedRows = (city: string) =>
      getDataSourceState()
        .originalLazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS, city])
        ?.children.filter(Boolean).length ?? 0;
    const isExpanded = (city: string) =>
      getDataSourceState().groupRowsState.isGroupRowExpanded([city]);
    // the expand icon of the first group row on screen
    const clickFirstExpandIcon = () =>
      act(async () => {
        document
          .querySelector('[data-name="expand-collapse-icon"]')!
          .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

    await act(async () => {
      api.toggleGroupRow(['Rome']);
    });
    await wait(80);
    await act(async () => {
      api.toggleGroupRow(['Paris']);
    });
    await wait(80);
    expect(dataSourceApi.getDataByPrimaryKey(51)).toEqual(ALL_ROWS[50]);
    expect(dataSourceApi.getDataByPrimaryKey(1)).toEqual(ALL_ROWS[0]);
    expect(loadedRows('Paris')).toBeGreaterThan(0);
    expect(indexSize()).toBe(loadedRows('Paris') + loadedRows('Rome'));

    // collapsed with a click on Paris, the first row (the group column)
    await clickFirstExpandIcon();
    await wait();
    expect(isExpanded('Paris')).toBe(false);
    expect(indexSize()).toBe(loadedRows('Rome'));
    expect(dataSourceApi.getDataByPrimaryKey(1)).toBe(null);
    expect(dataSourceApi.getDataByPrimaryKey(51)).toEqual(ALL_ROWS[50]);

    // collapsed with the api
    await act(async () => {
      api.toggleGroupRow(['Rome']);
    });
    await wait();
    expect(indexSize()).toBe(0);
    expect(dataSourceApi.getDataByPrimaryKey(51)).toBe(null);

    // an update of a row of a dropped group is left out, without an error
    await act(async () => {
      await dataSourceApi.updateData({ id: 51, name: 'not loaded' });
    });
    await wait();

    // expanded again, Rome is loaded again and its rows can be changed
    await act(async () => {
      api.toggleGroupRow(['Rome']);
    });
    await wait(80);
    expect(dataSourceApi.getDataByPrimaryKey(51)).toEqual(ALL_ROWS[50]);
    await act(async () => {
      await dataSourceApi.updateData({ id: 51, name: 'changed' });
    });
    await wait();
    expect(dataSourceApi.getDataByPrimaryKey(51).name).toBe('changed');
  });

  test('with grouping, a batch on its way when a group that is not cached is collapsed is dropped with the group', async () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    type Call = {
      params: any;
      resolve: (value: any) => void;
      answered?: boolean;
    };
    // the children of the groups: the server answers when the test says so
    const calls: Call[] = [];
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
      return new Promise<any>((resolve) => {
        calls.push({ params, resolve });
      });
    });
    const waiting = () => calls.filter((call) => !call.answered);
    const answerWaiting = async () => {
      waiting().forEach((call) => {
        call.answered = true;
        const rows = ALL_ROWS.filter(
          (row) => row.city === call.params.groupKeys[0],
        );
        const start = call.params.lazyLoadStartIndex ?? 0;
        call.resolve({
          data: rows.slice(start, start + BATCH).map((row) => ({ ...row })),
          totalCount: rows.length,
          cache: false,
        });
      });
      await wait(80);
    };

    const { api, dataSourceApi } = await renderGrid({
      data,
      lazyLoad: { batchSize: BATCH },
      groupBy: [{ field: 'city' }],
    });
    // a size, so the group rows render, with their expand icon
    await act(async () => {
      const size = { width: 400, height: 300 };
      (globalThis as any).componentActions.bodySize = size;
      (globalThis as any).getState().brain.update(size);
    });
    await wait();

    const romeData = () =>
      getDataSourceState().originalLazyGroupData.get([
        LAZY_ROOT_KEY_FOR_GROUPS,
        'Rome',
      ]);

    const expandRomeAndAskForItsSecondBatch = async () => {
      await act(async () => {
        api.toggleGroupRow(['Rome']);
      });
      await wait(80);
      await answerWaiting();
      expect(romeData().cache).toBe(false);
      expect(dataSourceApi.getDataByPrimaryKey(51)).toEqual(ALL_ROWS[50]);

      // Paris is collapsed: the rows of Rome start at index 2, so these are
      // in its second batch (ids 61 to 70)
      getDataSourceState().notifyRenderRangeChange({
        renderStartIndex: 14,
        renderEndIndex: 18,
      });
      await wait(80);
      expect(
        waiting().map((call) => [
          call.params.groupKeys,
          call.params.lazyLoadStartIndex,
        ]),
      ).toEqual([[['Rome'], 10]]);
    };

    const expectDropped = async () => {
      expect(
        getDataSourceState().groupRowsState.isGroupRowExpanded(['Rome']),
      ).toBe(false);
      expect(romeData()).toBeUndefined();

      // the batch arrives: dropped, as the group it was for is gone. Before,
      // it failed in the grid, and was logged as an error of the data
      // function (DS013)
      await answerWaiting();
      expect(romeData()).toBeUndefined();
      expect(getDataSourceState().lazyRowIndex.size).toBe(0);
      expect(dataSourceApi.getDataByPrimaryKey(61)).toBe(null);
      expect(errors).not.toHaveBeenCalled();
    };

    // collapsed with the api (or with Enter, which calls it: while a batch of
    // the group loads, its row shows a loading icon instead of the expand icon)
    await expandRomeAndAskForItsSecondBatch();
    await act(async () => {
      api.toggleGroupRow(['Rome']);
    });
    await wait();
    await expectDropped();

    // the same when it is expanded and collapsed again
    await expandRomeAndAskForItsSecondBatch();
    await act(async () => {
      api.collapseGroupRow(['Rome']);
    });
    await wait();
    await expectDropped();

    // expanded again, Rome loads, and its rows can be changed
    await act(async () => {
      api.toggleGroupRow(['Rome']);
    });
    await wait(80);
    await answerWaiting();
    await act(async () => {
      await dataSourceApi.updateData({ id: 51, name: 'changed' });
    });
    await wait();
    expect(dataSourceApi.getDataByPrimaryKey(51).name).toBe('changed');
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

  // (a tree with batches of a `data` function isn't covered: its first batch
  // already fails in the tree code)
  test.each<[string, () => Partial<DataSourceProps<Row>>]>([
    ['lazyLoad: true', () => ({ data: serverData(), lazyLoad: true })],
    [
      'an array as data',
      () => ({ data: ALL_ROWS.slice(0, 3), lazyLoad: { batchSize: BATCH } }),
    ],
  ])(
    'a lazy tree indexes no node, as updates leave its nodes as they are (%s)',
    async (_, props) => {
      const { dataSourceApi } = await renderGrid({
        ...props(),
        nodesKey: 'children',
      } as any);
      expect(getDataSourceState().isTree).toBe(true);
      expect(nameAt(0)).toBe('row 0');

      expect(getDataSourceState().lazyRowIndex.size).toBe(0);
      expect(dataSourceApi.getDataByPrimaryKey(1)).toBe(null);

      await act(async () => {
        await dataSourceApi.updateData({ id: 1, name: 'changed' });
      });
      await wait();
      expect(nameAt(0)).toBe('row 0');
    },
  );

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

  test('a persistEdit that saves on the server keeps the edit when it also calls dataSourceApi.updateData', async () => {
    const saved: any[] = [];
    const { api } = await renderGrid(
      {
        data: serverData(),
        lazyLoad: { batchSize: BATCH },
      },
      {
        columnDefaultEditable: true,
        persistEdit: (params) => {
          saved.push({ id: params.data?.id, name: params.value });
          // the first edit is saved on the server only
          if (saved.length === 1) {
            return Promise.resolve(true);
          }
          return params.dataSourceApi.updateData({
            id: params.data!.id,
            name: params.value,
          });
        },
      },
    );

    const edit = async (rowIndex: number, value: string) => {
      await act(async () => {
        await api.startEdit({ columnId: 'name', rowIndex });
      });
      await wait();
      await act(async () => {
        await api.stopEdit({ value });
      });
      await wait(100);
    };

    // it replaces the default persistEdit, so the cell keeps its old value
    await edit(2, 'server only');
    expect(nameAt(2)).toBe('row 2');

    await edit(4, 'edited');
    expect(nameAt(4)).toBe('edited');
    expect(saved).toEqual([
      { id: 3, name: 'server only' },
      { id: 5, name: 'edited' },
    ]);
  });
});

describe('LazyRowIndex', () => {
  const ROOT = LAZY_ROOT_KEY_FOR_GROUPS;
  const stateFor = (groups: Record<string, Row[]>) => {
    const originalLazyGroupData = new Map<string, any>();
    Object.keys(groups).forEach((city) => {
      originalLazyGroupData.set(city, { children: groups[city] });
    });
    return {
      originalLazyGroupData: {
        get: (keys: any[]) => originalLazyGroupData.get(keys[1]),
      },
      originalDataArray: [],
      toPrimaryKey: (row: Row) => row.id,
    } as any;
  };

  test('deleteGroup drops the rows of that group only, and not a row that is in another group now', () => {
    const index = new LazyRowIndex<Row>();
    const [a, b, c] = ALL_ROWS;
    index.set(a.id, [ROOT, 'Paris'], 0);
    index.set(b.id, [ROOT, 'Paris'], 1);
    index.set(c.id, [ROOT, 'Rome'], 0);
    // b moved to Rome, in a batch loaded later
    index.set(b.id, [ROOT, 'Rome'], 1);
    expect(index.size).toBe(3);

    index.deleteGroup([ROOT, 'Paris']);

    expect(index.size).toBe(2);
    const state = stateFor({ Rome: [c, b] });
    expect(index.find(a.id, state)).toBe(null);
    expect(index.find(b.id, state)?.data).toBe(b);
    expect(index.find(c.id, state)?.data).toBe(c);

    // a group dropped twice, or never set: nothing happens
    index.deleteGroup([ROOT, 'Paris']);
    index.deleteGroup([ROOT, 'Oslo']);
    expect(index.size).toBe(2);

    // set again after it was dropped
    index.set(a.id, [ROOT, 'Paris'], 0);
    index.deleteGroup([ROOT, 'Paris']);
    expect(index.size).toBe(2);

    index.clear();
    expect(index.size).toBe(0);
  });
});
