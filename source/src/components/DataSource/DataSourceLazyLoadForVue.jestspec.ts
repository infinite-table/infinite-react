/**
 * @jest-environment jsdom
 *
 * Phase 3d validation: lazy-load batching + livePagination for the Vue
 * DataSource.
 *
 * - lazyLoad + lazyLoadBatchSize: the data function is called per batch,
 *   driven by notifyRenderRangeChange (fired by the table render range)
 * - batches are deduped via lazyLoadCacheOfLoadedBatches
 * - livePagination: when the loaded rows don't fill the viewport (no
 *   vertical scrollbar), the cursor advances and the next page is appended
 *   (#useDataArrayLengthAsCursor)
 * - updateData changes the rows that are loaded, in their batch (React:
 *   lazyLoadUpdate.jestspec.tsx)
 */
import { createApp, defineComponent, h, nextTick } from 'vue';
import type { App } from 'vue';

import { DataSource } from './DataSourceForVue.vue';
import { InfiniteTable } from '../InfiniteTable/InfiniteTableForVue.vue';
import { LAZY_ROOT_KEY_FOR_GROUPS } from '../../utils/groupAndPivot';

type Person = {
  id: number;
  name: string;
};

const VIEWPORT = { width: 400, height: 300 };

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

async function flush(ms = 30) {
  await nextTick();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, ms));
  await nextTick();
}

const makePerson = (i: number): Person => ({
  id: i,
  name: `person-${i}`,
});

describe('Vue DataSource lazy load + livePagination', () => {
  let container: HTMLElement;
  let app: App | null = null;

  const mount = async (
    dataSourceProps: Record<string, any>,
    tableProps: Record<string, any> = {},
  ) => {
    container = document.createElement('div');
    document.body.appendChild(container);

    const Root = defineComponent({
      setup() {
        return () =>
          h(DataSource, { primaryKey: 'id', ...dataSourceProps } as any, {
            default: () =>
              h(InfiniteTable, {
                columns: {
                  name: { field: 'name', header: 'Name' },
                },
                ...tableProps,
              } as any),
          });
      },
    });

    app = createApp(Root);
    app.mount(container);
    await flush();

    const getState = (globalThis as any).getState;
    const actions = (globalThis as any).componentActions;
    actions.bodySize = { ...VIEWPORT };
    getState().brain.update(VIEWPORT);
    await flush();

    return { getState, actions };
  };

  afterEach(async () => {
    app?.unmount();
    app = null;
    container.remove();
    await flush(10);
  });

  const getDataSourceState = () => (globalThis as any).getDataSourceState();

  test('lazyLoad with batchSize issues one remote call per visible batch', async () => {
    const TOTAL = 100;
    const BATCH = 10;

    const calls: any[] = [];
    const data = jest.fn((params: any) => {
      calls.push(params);
      const start = params.lazyLoadStartIndex ?? 0;
      const size = params.lazyLoadBatchSize ?? TOTAL;
      return Promise.resolve({
        data: Array.from({ length: Math.min(size, TOTAL - start) }, (_, i) =>
          makePerson(start + i),
        ),
        totalCount: TOTAL,
      });
    });

    await mount({
      data,
      lazyLoad: { batchSize: BATCH },
    });
    await flush(50);

    // total count is known and placeholder rows exist for the whole set
    expect(getDataSourceState().dataArray.length).toBe(TOTAL);

    // viewport is 300px tall -> only the first batches are loaded, not all 10
    const loadedStartIndexes = calls
      .map((c) => c.lazyLoadStartIndex ?? 0)
      .sort((a: number, b: number) => a - b);
    expect(loadedStartIndexes[0]).toBe(0);
    expect(loadedStartIndexes.length).toBeLessThan(TOTAL / BATCH);

    // the visible rows are loaded with real data
    expect(getDataSourceState().dataArray[0].data).toEqual(makePerson(0));

    // scrolling further (render range moves) loads the corresponding batch
    const callCountBefore = calls.length;
    getDataSourceState().notifyRenderRangeChange({
      renderStartIndex: 50,
      renderEndIndex: 55,
    });
    await flush(50);

    const newCalls = calls.slice(callCountBefore);
    expect(newCalls.some((c: any) => c.lazyLoadStartIndex === 50)).toBe(true);

    // re-notifying the same range does not re-issue the batch (cache)
    const callCountAfter = calls.length;
    getDataSourceState().notifyRenderRangeChange({
      renderStartIndex: 50,
      renderEndIndex: 55,
    });
    await flush(50);
    expect(calls.length).toBe(callCountAfter);
  });

  test('with shouldReloadData, a sort change requests the first batch only once', async () => {
    const TOTAL = 100;
    const BATCH = 50;

    const data = jest.fn((params: any) => {
      const start = params.lazyLoadStartIndex ?? 0;
      return Promise.resolve({
        data: Array.from({ length: Math.min(BATCH, TOTAL - start) }, (_, i) =>
          makePerson(start + i),
        ),
        totalCount: TOTAL,
      });
    });

    await mount({
      data,
      lazyLoad: { batchSize: BATCH },
      shouldReloadData: {
        sortInfo: true,
        filterValue: true,
        groupBy: true,
        pivotBy: true,
      },
      defaultSortInfo: [],
    });
    await flush(50);

    expect(data).toHaveBeenCalledTimes(1);

    (globalThis as any).dataSourceActions.sortInfo = [
      { field: 'name', dir: 1 },
    ];
    await flush(50);

    expect(data).toHaveBeenCalledTimes(2);
    const lastParams = data.mock.calls[1][0];
    expect(lastParams.lazyLoadStartIndex).toBe(0);
    expect(lastParams.sortInfo).toMatchObject([{ field: 'name', dir: 1 }]);
  });

  test('a failed batch is requested again when its rows are rendered again', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const TOTAL = 100;
    const BATCH = 10;
    let failBatch50 = true;

    const data = jest.fn((params: any) => {
      const start = params.lazyLoadStartIndex ?? 0;
      if (start === 50 && failBatch50) {
        failBatch50 = false;
        return Promise.reject(new Error('batch failed'));
      }
      return Promise.resolve({
        data: Array.from({ length: Math.min(BATCH, TOTAL - start) }, (_, i) =>
          makePerson(start + i),
        ),
        totalCount: TOTAL,
      });
    });

    await mount({ data, lazyLoad: { batchSize: BATCH } });
    await flush(50);

    const range = { renderStartIndex: 50, renderEndIndex: 55 };
    getDataSourceState().notifyRenderRangeChange(range);
    await flush(80);

    const batch50Calls = () =>
      data.mock.calls.filter((c: any) => c[0].lazyLoadStartIndex === 50).length;

    expect(batch50Calls()).toBe(1);
    expect(getDataSourceState().loading).toBe(false);
    expect(getDataSourceState().dataArray[50].data).toBeFalsy();

    // no retry loop: nothing re-renders the failed rows by itself
    await flush(80);
    expect(batch50Calls()).toBe(1);

    getDataSourceState().notifyRenderRangeChange({ ...range });
    await flush(80);

    expect(batch50Calls()).toBe(2);
    expect(getDataSourceState().dataArray[50].data).toEqual(makePerson(50));
    consoleError.mockRestore();
  });

  test('a failed group expansion stops loading; collapsing and expanding requests it again', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    let failExpansion = true;

    const data = jest.fn((params: any) => {
      const groupKeys = params.groupKeys || [];
      if (!groupKeys.length) {
        return Promise.resolve({
          data: [
            { keys: ['a'], data: { group: 'a' }, totalChildrenCount: 2 },
            { keys: ['b'], data: { group: 'b' }, totalChildrenCount: 1 },
          ],
          totalCount: 2,
        });
      }
      if (failExpansion) {
        failExpansion = false;
        return Promise.reject(new Error('expansion failed'));
      }
      return Promise.resolve({
        data: [makePerson(1), makePerson(2)],
        totalCount: 2,
      });
    });

    await mount({ data, lazyLoad: true, groupBy: [{ field: 'group' }] });
    await flush(50);

    const groupCalls = () =>
      data.mock.calls.filter((c: any) => (c[0].groupKeys || []).length).length;
    const groupInfo = () =>
      getDataSourceState().originalLazyGroupData.get([
        LAZY_ROOT_KEY_FOR_GROUPS,
        'a',
      ]);

    const api = (globalThis as any).infiniteApi;
    api.toggleGroupRow(['a']);
    await flush(80);

    expect(groupCalls()).toBe(1);
    expect(groupInfo().childrenLoading).toBe(false);
    expect(groupInfo().error).toBe('expansion failed');

    // no retry loop while the group stays expanded
    await flush(80);
    expect(groupCalls()).toBe(1);

    api.toggleGroupRow(['a']);
    await flush(50);
    api.toggleGroupRow(['a']);
    await flush(80);

    expect(groupCalls()).toBe(2);
    expect(groupInfo().childrenAvailable).toBe(true);
    expect(groupInfo().error).toBeUndefined();
    consoleError.mockRestore();
  });

  test('livePagination appends pages while rows do not fill the viewport', async () => {
    const PAGE_SIZE = 5;
    const MAX_ROWS = 15;

    // same pattern as the React live-pagination example: appended requests
    // continue from the already-loaded rows
    const data = jest.fn((params: any) => {
      const start = params.append ? params.originalDataArray.length : 0;
      const page = Array.from(
        { length: Math.max(Math.min(PAGE_SIZE, MAX_ROWS - start), 0) },
        (_, i) => makePerson(start + i),
      );
      return Promise.resolve({
        data: page,
        totalCount: MAX_ROWS,
      });
    });

    // viewport tall enough for all 15 rows - the cursor keeps advancing
    // (no vertical scrollbar) until the data runs out
    const TALL_VIEWPORT = { width: 400, height: 900 };

    container = document.createElement('div');
    document.body.appendChild(container);

    const Root = defineComponent({
      setup() {
        return () =>
          h(
            DataSource,
            { primaryKey: 'id', data, livePagination: true } as any,
            {
              default: () =>
                h(InfiniteTable, {
                  columns: { name: { field: 'name', header: 'Name' } },
                } as any),
            },
          );
      },
    });

    app = createApp(Root);
    app.mount(container);
    await flush();

    (globalThis as any).componentActions.bodySize = { ...TALL_VIEWPORT };
    (globalThis as any).getState().brain.update(TALL_VIEWPORT);

    // let the append loop run: each page load changes dataArray.length ->
    // cursorId advances -> next page is appended
    await flush(300);

    expect(getDataSourceState().dataArray.length).toBe(MAX_ROWS);
    expect(getDataSourceState().dataArray[14].data).toEqual(makePerson(14));

    // once the last page returned fewer rows, the cursor stabilizes - no
    // runaway requests
    const callCount = data.mock.calls.length;
    await flush(150);
    expect(data.mock.calls.length).toBe(callCount);
  });

  test('livePagination advances the cursor on scroll-to-bottom', async () => {
    const PAGE_SIZE = 5;
    const MAX_ROWS = 15;

    const data = jest.fn((params: any) => {
      const start = params.append ? params.originalDataArray.length : 0;
      const page = Array.from(
        { length: Math.max(Math.min(PAGE_SIZE, MAX_ROWS - start), 0) },
        (_, i) => makePerson(start + i),
      );
      return Promise.resolve({ data: page, totalCount: MAX_ROWS });
    });

    // small viewport: the auto-advance loop stops once rows overflow the
    // viewport (vertical scrollbar present)
    const { getState } = await mount(
      { data, livePagination: true },
      { scrollStopDelay: 10 },
    );
    await flush(200);

    const lengthBefore = getDataSourceState().dataArray.length;
    expect(lengthBefore).toBeGreaterThanOrEqual(PAGE_SIZE);
    expect(lengthBefore).toBeLessThan(MAX_ROWS);

    // scrolling to the bottom advances the cursor (wired in the Vue root
    // via brain.onScrollStop)
    const brain = getState().brain;
    brain.setScrollPosition({
      scrollTop: brain.scrollTopMax,
      scrollLeft: 0,
    });
    // wait for the scroll stop delay + the append load
    await flush(150);

    expect(getDataSourceState().dataArray.length).toBeGreaterThan(lengthBefore);
  });
});

describe('Vue DataSource lazy load: updateData', () => {
  let container: HTMLElement;
  let app: App | null = null;

  type City = Person & { city: string };

  // ids 1 to 100: the row at index 9 has the id 10, which is also the id of
  // the row at index 10 while that one isn't loaded (its index)
  const ALL_ROWS: City[] = Array.from({ length: 100 }, (_, index) => ({
    id: index + 1,
    name: `person-${index}`,
    city: index < 50 ? 'Paris' : 'Rome',
  }));

  const serverData = () =>
    jest.fn((params: any) => {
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

  const mount = async (
    dataSourceProps: Record<string, any>,
    tableProps: Record<string, any> = {},
  ) => {
    container = document.createElement('div');
    document.body.appendChild(container);

    const Root = defineComponent({
      setup() {
        return () =>
          h(DataSource, { primaryKey: 'id', ...dataSourceProps } as any, {
            default: () =>
              h(InfiniteTable, {
                columns: {
                  name: { field: 'name', header: 'Name' },
                  city: { field: 'city', header: 'City' },
                },
                ...tableProps,
              } as any),
          });
      },
    });

    app = createApp(Root);
    app.mount(container);
    await flush();

    const getState = (globalThis as any).getState;
    (globalThis as any).componentActions.bodySize = { ...VIEWPORT };
    getState().brain.update(VIEWPORT);
    await flush(50);
  };

  afterEach(async () => {
    app?.unmount();
    app = null;
    container.remove();
    await flush(10);
  });

  const getDataSourceState = () => (globalThis as any).getDataSourceState();
  const dataSourceApi = () => getDataSourceState().__apiRef.current;
  const nameAt = (index: number) =>
    getDataSourceState().dataArray[index]?.data?.name;

  const scrollTo = async (start: number) => {
    getDataSourceState().notifyRenderRangeChange({
      renderStartIndex: start,
      renderEndIndex: start + 5,
    });
    await flush(80);
  };

  test('changes a loaded row, in its batch; a row not loaded is left out', async () => {
    const onDataMutations = jest.fn();
    await mount({
      data: serverData(),
      lazyLoad: { batchSize: 10 },
      onDataMutations,
    });
    expect(nameAt(2)).toBe('person-2');

    await dataSourceApi().updateDataArray([
      { id: 3, name: 'changed' },
      // index 70: not loaded
      { id: 71, name: 'not loaded' },
    ]);
    await flush(50);

    expect(getDataSourceState().dataArray[2].data).toEqual({
      id: 3,
      name: 'changed',
      city: 'Paris',
    });
    expect(dataSourceApi().getDataByPrimaryKey(3).name).toBe('changed');
    expect(dataSourceApi().getDataByPrimaryKey(71)).toBe(null);
    expect(
      onDataMutations.mock.calls.some(([info]) =>
        info.mutations?.get(3)?.some((m: any) => m.type === 'update'),
      ),
    ).toBe(true);

    // kept when another batch arrives; the row not loaded is the server's
    await scrollTo(70);
    expect(nameAt(70)).toBe('person-70');
    expect(nameAt(2)).toBe('changed');
  });

  test('getDataByPrimaryKey and getRowInfoByPrimaryKey return the loaded rows', async () => {
    await mount({ data: serverData(), lazyLoad: { batchSize: 10 } });
    await scrollTo(30);

    expect(dataSourceApi().getDataByPrimaryKey(31)).toEqual(ALL_ROWS[30]);
    expect(dataSourceApi().getDataByPrimaryKey(91)).toBe(null);
    // the row at index 10 has 10 for an id while it isn't loaded
    expect(dataSourceApi().getRowInfoByPrimaryKey(10)?.data).toEqual(
      ALL_ROWS[9],
    );
  });

  test('a batch that the server sends again replaces the change; after a sort change the rows are found where they are now', async () => {
    await mount({ data: serverData(), lazyLoad: { batchSize: 10 } });

    await dataSourceApi().updateData({ id: 2, name: 'changed' });
    await flush(50);
    expect(nameAt(1)).toBe('changed');

    (globalThis as any).dataSourceActions.refetchKey = 2;
    await flush(80);
    expect(nameAt(1)).toBe('person-1');

    (globalThis as any).dataSourceActions.sortInfo = [{ field: 'id', dir: -1 }];
    await flush(80);
    expect(nameAt(0)).toBe('person-99');

    await dataSourceApi().updateDataArray([
      { id: 100, name: 'last first' },
      { id: 2, name: 'not loaded' },
    ]);
    await flush(50);
    expect(nameAt(0)).toBe('last first');
    expect(nameAt(1)).toBe('person-98');
    expect(dataSourceApi().getDataByPrimaryKey(2)).toBe(null);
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
        new Promise((resolve) => {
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
        data: sorted.slice(start, start + 10).map((row) => ({ ...row })),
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
        await flush(40);
      }
    };

    await mount({ data, lazyLoad: { batchSize: 10 }, defaultSortInfo: [] });
    await answerWaiting(() => true);
    expect(nameAt(0)).toBe('person-0');

    // a scroll asks for the batch at 50, unsorted
    getDataSourceState().notifyRenderRangeChange({
      renderStartIndex: 50,
      renderEndIndex: 55,
    });
    await flush(80);
    const lateCall = calls.find(
      (call) =>
        !call.answered &&
        call.params.lazyLoadStartIndex === 50 &&
        !isDesc(call),
    )!;
    expect(lateCall).toBeTruthy();

    // the sort changes before it is answered: the batches load again, sorted
    (globalThis as any).dataSourceActions.sortInfo = [{ field: 'id', dir: -1 }];
    await flush(50);
    await answerWaiting(isDesc);
    const idsAt50 = () =>
      getDataSourceState()
        .dataArray.slice(50, 56)
        .map((rowInfo: any) => rowInfo.data?.id);
    expect(idsAt50()).toEqual([50, 49, 48, 47, 46, 45]);

    // the answer for the old sort arrives: dropped
    answer(lateCall);
    await flush(80);
    expect(idsAt50()).toEqual([50, 49, 48, 47, 46, 45]);

    // no index entry for its rows (ids 51 to 60), nor for the rows loaded
    // before the sort: one entry for each row loaded now. Read before any
    // lookup, which would drop an entry that is out of date
    const loaded = getDataSourceState()
      .originalLazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS])
      .children.filter(Boolean);
    expect(loaded.length).toBeGreaterThanOrEqual(10);
    expect(getDataSourceState().lazyRowIndex.size).toBe(loaded.length);

    await dataSourceApi().updateDataArray([
      // at index 55 with the sort (and at 44 without it)
      { id: 45, name: 'changed' },
      // at index 54 in the dropped answer; with the sort, at 45: not loaded
      { id: 55, name: 'not loaded' },
    ]);
    await flush(50);

    expect(getDataSourceState().dataArray[55].data).toEqual({
      id: 45,
      name: 'changed',
      city: 'Paris',
    });
    expect(nameAt(54)).toBe('person-45');
    expect(
      getDataSourceState().dataArray.filter(
        (rowInfo: any) => rowInfo.data?.name === 'not loaded',
      ),
    ).toEqual([]);
    expect(dataSourceApi().getDataByPrimaryKey(45).name).toBe('changed');
    expect(dataSourceApi().getDataByPrimaryKey(55)).toBe(null);
  });

  test('a change made while the rows load again after a sort change is not applied, even to a row still shown', async () => {
    // the server answers when the test says so
    const calls: { params: any; resolve: (value: any) => void }[] = [];
    const data = jest.fn(
      (params: any) =>
        new Promise((resolve) => {
          calls.push({ params, resolve });
        }),
    );
    const answerAll = async () => {
      calls.splice(0).forEach(({ params, resolve }) => {
        const sorted =
          params.sortInfo?.[0]?.dir === -1 ? [...ALL_ROWS].reverse() : ALL_ROWS;
        const start = params.lazyLoadStartIndex ?? 0;
        resolve({
          data: sorted.slice(start, start + 10).map((row) => ({ ...row })),
          totalCount: ALL_ROWS.length,
        });
      });
      await flush(80);
    };

    await mount({ data, lazyLoad: { batchSize: 10 }, defaultSortInfo: [] });
    await answerAll();
    expect(nameAt(2)).toBe('person-2');

    // the sort changes: until the sorted rows arrive, the grid shows the
    // rows it had, and none of them is found
    (globalThis as any).dataSourceActions.sortInfo = [{ field: 'id', dir: -1 }];
    await flush(80);
    expect(nameAt(2)).toBe('person-2');
    expect(dataSourceApi().getDataByPrimaryKey(3)).toBe(null);
    await dataSourceApi().updateData({ id: 3, name: 'changed' });
    await flush(50);
    expect(nameAt(2)).toBe('person-2');

    await answerAll();
    expect(nameAt(2)).toBe('person-97');
    expect(
      getDataSourceState().dataArray.filter(
        (rowInfo: any) => rowInfo.data?.name === 'changed',
      ),
    ).toEqual([]);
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
    await mount({
      data,
      lazyLoad: { batchSize: 10 },
      groupBy: [{ field: 'city' }],
    });

    (globalThis as any).infiniteApi.toggleGroupRow(['Rome']);
    await flush(80);

    const leafName = (id: number) =>
      getDataSourceState().dataArray.find(
        (rowInfo: any) => !rowInfo.isGroupRow && rowInfo.data?.id === id,
      )?.data?.name;
    expect(leafName(51)).toBe('person-50');

    await dataSourceApi().updateData({ id: 51, name: 'changed' });
    await flush(50);
    expect(leafName(51)).toBe('changed');
    expect(dataSourceApi().getDataByPrimaryKey(51).name).toBe('changed');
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
          data: rows.slice(start, start + 10).map((row) => ({ ...row })),
          totalCount: rows.length,
          cache: false,
        });
      });
      await flush(80);
    };

    try {
      await mount({
        data,
        lazyLoad: { batchSize: 10 },
        groupBy: [{ field: 'city' }],
      });
      const api = (globalThis as any).infiniteApi;
      const romeData = () =>
        getDataSourceState().originalLazyGroupData.get([
          LAZY_ROOT_KEY_FOR_GROUPS,
          'Rome',
        ]);

      api.toggleGroupRow(['Rome']);
      await flush(80);
      await answerWaiting();
      expect(romeData().cache).toBe(false);
      expect(dataSourceApi().getDataByPrimaryKey(51)).toEqual(ALL_ROWS[50]);

      // Paris is collapsed: the rows of Rome start at index 2, so these are
      // in its second batch (ids 61 to 70)
      await scrollTo(14);
      expect(
        waiting().map((call) => [
          call.params.groupKeys,
          call.params.lazyLoadStartIndex,
        ]),
      ).toEqual([[['Rome'], 10]]);

      api.toggleGroupRow(['Rome']);
      await flush(50);
      expect(romeData()).toBeUndefined();

      // the batch arrives: dropped, as the group it was for is gone. Before,
      // it failed in the grid, and was logged as an error of the data
      // function (DS013)
      await answerWaiting();
      expect(romeData()).toBeUndefined();
      expect(getDataSourceState().lazyRowIndex.size).toBe(0);
      expect(dataSourceApi().getDataByPrimaryKey(61)).toBe(null);
      expect(errors).not.toHaveBeenCalled();

      // expanded again, Rome loads, and its rows can be changed
      api.toggleGroupRow(['Rome']);
      await flush(80);
      await answerWaiting();
      await dataSourceApi().updateData({ id: 51, name: 'changed' });
      await flush(50);
      expect(dataSourceApi().getDataByPrimaryKey(51).name).toBe('changed');
    } finally {
      errors.mockRestore();
    }
  });

  test('a cell edit is kept', async () => {
    await mount(
      { data: serverData(), lazyLoad: { batchSize: 10 } },
      { columnDefaultEditable: true },
    );
    const api = (globalThis as any).infiniteApi;

    await api.startEdit({ columnId: 'name', rowIndex: 4 });
    await flush(30);
    await api.stopEdit({ value: 'edited' });
    await flush(100);

    expect(nameAt(4)).toBe('edited');
    await scrollTo(60);
    expect(nameAt(4)).toBe('edited');
  });
});
