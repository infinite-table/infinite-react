/**
 * @jest-environment jsdom
 *
 * Answers of the `data` function that arrive late, after the params they were
 * asked for (sort, filter, group by...) have changed, must not replace the
 * rows loaded for the newer params - with and without lazyLoad, for the
 * top-level load, the lazy batches and the group levels. The Vue DataSource
 * runs the same loading code as React and Angular (loadDataShared.ts and
 * dataSourceEffects.ts).
 */
import { createApp, defineComponent, h, nextTick, shallowRef } from 'vue';
import type { App } from 'vue';

import { DataSource } from './DataSourceForVue.vue';
import { InfiniteTable } from '../InfiniteTable/InfiniteTableForVue.vue';
import { LAZY_ROOT_KEY_FOR_GROUPS } from '../../utils/groupAndPivot';

type Person = {
  id: number;
  name: string;
  group?: string;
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

type Call = {
  params: any;
  resolve: (value: any) => void;
  reject: (error: any) => void;
};

/**
 * A data function whose answers the test sends, in any order
 */
function deferredData() {
  const calls: Call[] = [];
  const data = jest.fn((params: any) => {
    return new Promise((resolve, reject) => {
      calls.push({ params, resolve, reject });
    });
  });
  return { data, calls };
}

const sortDir = (params: any): 1 | -1 | 0 => {
  const sortInfo = Array.isArray(params.sortInfo)
    ? params.sortInfo[0]
    : params.sortInfo;
  return sortInfo ? sortInfo.dir : 0;
};

/**
 * the rows with ids from 1 to `count`, in the order of the sort in `params`
 */
const sortedPersons = (params: any, count: number, start = 0) => {
  const ids = Array.from({ length: count }, (_, i) => i + 1);
  if (sortDir(params) === -1) {
    ids.reverse();
  }
  return ids.slice(start).map(makePerson);
};

describe('Vue DataSource: late answers of the data function', () => {
  let container: HTMLElement;
  let app: App | null = null;

  const mount = async (
    dataSourceProps: Record<string, any> | (() => Record<string, any>),
  ) => {
    container = document.createElement('div');
    document.body.appendChild(container);

    const getProps =
      typeof dataSourceProps === 'function'
        ? dataSourceProps
        : () => dataSourceProps;

    const Root = defineComponent({
      setup() {
        return () =>
          h(DataSource, { primaryKey: 'id', ...getProps() } as any, {
            default: () =>
              h(InfiniteTable, {
                columns: {
                  name: { field: 'name', header: 'Name' },
                },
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
  };

  afterEach(async () => {
    app?.unmount();
    app = null;
    container.remove();
    await flush(10);
  });

  const getDataSourceState = () => (globalThis as any).getDataSourceState();
  const setSortDir = (dir: 1 | -1) => {
    (globalThis as any).dataSourceActions.sortInfo = [{ field: 'name', dir }];
  };
  const ids = () =>
    getDataSourceState().dataArray.map((rowInfo: any) => rowInfo.data?.id);

  test('without lazyLoad, a late answer for an older sortInfo does not replace the newer rows', async () => {
    const { data, calls } = deferredData();
    const COUNT = 5;

    await mount({
      data,
      shouldReloadData: { sortInfo: true },
      defaultSortInfo: [],
    });
    const lastCall = () => calls[calls.length - 1];
    lastCall().resolve(sortedPersons(lastCall().params, COUNT));
    await flush();
    expect(ids()).toEqual([1, 2, 3, 4, 5]);

    setSortDir(1);
    await flush();
    const ascCall = lastCall();
    expect(sortDir(ascCall.params)).toBe(1);

    setSortDir(-1);
    await flush();
    const descCall = lastCall();
    expect(sortDir(descCall.params)).toBe(-1);

    descCall.resolve(sortedPersons(descCall.params, COUNT));
    await flush();
    expect(ids()).toEqual([5, 4, 3, 2, 1]);
    expect(getDataSourceState().loading).toBe(false);

    // the answer for the ascending sort arrives last
    ascCall.resolve(sortedPersons(ascCall.params, COUNT));
    await flush();
    expect(ids()).toEqual([5, 4, 3, 2, 1]);
    expect(getDataSourceState().loading).toBe(false);
  });

  test('without lazyLoad, the grid keeps loading until the answer for the newest params arrives', async () => {
    const { data, calls } = deferredData();
    const COUNT = 5;

    await mount({
      data,
      shouldReloadData: { sortInfo: true },
      defaultSortInfo: [],
    });
    const lastCall = () => calls[calls.length - 1];
    lastCall().resolve(sortedPersons(lastCall().params, COUNT));
    await flush();

    setSortDir(1);
    await flush();
    const ascCall = lastCall();
    setSortDir(-1);
    await flush();
    const descCall = lastCall();

    expect(getDataSourceState().loading).toBe(true);

    // the older answer comes first: it is dropped, and the grid still loads
    ascCall.resolve(sortedPersons(ascCall.params, COUNT));
    await flush();
    expect(ids()).toEqual([1, 2, 3, 4, 5]);
    expect(getDataSourceState().loading).toBe(true);

    descCall.resolve(sortedPersons(descCall.params, COUNT));
    await flush();
    expect(ids()).toEqual([5, 4, 3, 2, 1]);
    expect(getDataSourceState().loading).toBe(false);
  });

  test('without lazyLoad, a failed older request does not end the loading of the newer one', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const { data, calls } = deferredData();
    const COUNT = 5;

    await mount({
      data,
      shouldReloadData: { sortInfo: true },
      defaultSortInfo: [],
    });
    const lastCall = () => calls[calls.length - 1];
    lastCall().resolve(sortedPersons(lastCall().params, COUNT));
    await flush();

    setSortDir(1);
    await flush();
    const ascCall = lastCall();
    setSortDir(-1);
    await flush();
    const descCall = lastCall();

    ascCall.reject(new Error('aborted'));
    await flush();
    expect(getDataSourceState().loading).toBe(true);

    descCall.resolve(sortedPersons(descCall.params, COUNT));
    await flush();
    expect(ids()).toEqual([5, 4, 3, 2, 1]);
    expect(getDataSourceState().loading).toBe(false);
    consoleError.mockRestore();
  });

  test('with lazyLoad: true, a late answer for an older sortInfo does not replace the newer rows', async () => {
    const { data, calls } = deferredData();
    const COUNT = 5;
    const answer = (call: Call) =>
      call.resolve({
        data: sortedPersons(call.params, COUNT),
        totalCount: COUNT,
      });

    await mount({ data, lazyLoad: true, defaultSortInfo: [] });
    const lastCall = () => calls[calls.length - 1];
    answer(lastCall());
    await flush();
    expect(ids()).toEqual([1, 2, 3, 4, 5]);

    setSortDir(1);
    await flush();
    const ascCall = lastCall();
    expect(sortDir(ascCall.params)).toBe(1);

    setSortDir(-1);
    await flush();
    const descCall = lastCall();
    expect(sortDir(descCall.params)).toBe(-1);

    answer(descCall);
    await flush();
    expect(ids()).toEqual([5, 4, 3, 2, 1]);
    expect(getDataSourceState().loading).toBe(false);

    answer(ascCall);
    await flush(50);
    expect(ids()).toEqual([5, 4, 3, 2, 1]);
    expect(getDataSourceState().loading).toBe(false);
  });

  test('with lazy batches, late answers for an older sortInfo do not replace the newer rows', async () => {
    const { data, calls } = deferredData();
    const TOTAL = 100;
    const BATCH = 10;

    // answers every call that's waiting, from the last one to the first
    const answerAll = async (filter: (call: Call) => boolean = () => true) => {
      for (let i = calls.length - 1; i >= 0; i--) {
        const call = calls[i];
        if ((call as any).answered || !filter(call)) {
          continue;
        }
        (call as any).answered = true;
        const start = call.params.lazyLoadStartIndex ?? 0;
        const size = call.params.lazyLoadBatchSize ?? TOTAL;
        call.resolve({
          data: sortedPersons(call.params, TOTAL, start).slice(0, size),
          totalCount: TOTAL,
        });
        await flush(40);
      }
    };

    await mount({
      data,
      lazyLoad: { batchSize: BATCH },
      defaultSortInfo: [],
    });
    await answerAll();
    await answerAll();
    expect(ids().slice(0, 3)).toEqual([1, 2, 3]);

    setSortDir(1);
    await flush();
    const ascCalls = calls.filter(
      (call) => !(call as any).answered && sortDir(call.params) === 1,
    );
    expect(ascCalls.length).toBeGreaterThan(0);

    setSortDir(-1);
    await flush(50);

    // the batches of the newest sort are answered first
    for (let round = 0; round < 5; round++) {
      await answerAll((call) => sortDir(call.params) === -1);
    }
    expect(ids().slice(0, 3)).toEqual([100, 99, 98]);
    expect(getDataSourceState().loading).toBe(false);

    // then the ones for the older sort
    await answerAll((call) => sortDir(call.params) === 1);
    await flush(50);
    expect(ids().slice(0, 3)).toEqual([100, 99, 98]);
    expect(getDataSourceState().loading).toBe(false);
  });

  test('with lazy batches, a batch requested for the render range before a sort change is not applied after it', async () => {
    const { data, calls } = deferredData();
    const TOTAL = 100;
    const BATCH = 10;

    const answer = (call: Call) => {
      (call as any).answered = true;
      const start = call.params.lazyLoadStartIndex ?? 0;
      call.resolve({
        data: sortedPersons(call.params, TOTAL, start).slice(0, BATCH),
        totalCount: TOTAL,
      });
    };
    const answerWaiting = async (filter: (call: Call) => boolean) => {
      for (let round = 0; round < 5; round++) {
        const waiting = calls.filter(
          (call) => !(call as any).answered && filter(call),
        );
        if (!waiting.length) {
          break;
        }
        waiting.forEach(answer);
        await flush(40);
      }
    };

    await mount({
      data,
      lazyLoad: { batchSize: BATCH },
      defaultSortInfo: [],
    });
    await answerWaiting(() => true);
    expect(ids()[0]).toBe(1);

    // scrolling: the batch at 50 is requested, for the current (no) sort
    getDataSourceState().notifyRenderRangeChange({
      renderStartIndex: 50,
      renderEndIndex: 55,
    });
    await flush(50);
    const scrollCall = calls.find(
      (call) =>
        call.params.lazyLoadStartIndex === 50 && sortDir(call.params) === 0,
    )!;
    expect(scrollCall).toBeTruthy();

    setSortDir(-1);
    await flush(50);
    await answerWaiting((call) => sortDir(call.params) === -1);

    const rowsAt50 = () =>
      getDataSourceState()
        .dataArray.slice(50, 53)
        .map((rowInfo: any) => rowInfo.data?.id);
    expect(rowsAt50()).toEqual([50, 49, 48]);

    // the batch requested before the sort change arrives late
    answer(scrollCall);
    await flush(50);
    expect(rowsAt50()).toEqual([50, 49, 48]);
    expect(getDataSourceState().loading).toBe(false);
  });

  test('with lazy group levels, a late answer for a group requested before a sort change is not applied', async () => {
    const { data, calls } = deferredData();

    const answer = (call: Call) => {
      (call as any).answered = true;
      const groupKeys = call.params.groupKeys || [];
      const dir = sortDir(call.params);
      if (!groupKeys.length) {
        const groups = [
          { keys: ['a'], data: { group: 'a' }, totalChildrenCount: 2 },
          { keys: ['b'], data: { group: 'b' }, totalChildrenCount: 1 },
        ];
        if (dir === -1) {
          groups.reverse();
        }
        call.resolve({ data: groups, totalCount: 2 });
        return;
      }
      // the children of a group: their ids tell which sort they were for
      const children =
        dir === -1
          ? [
              { id: 2, name: 'desc-2', group: groupKeys[0] },
              { id: 1, name: 'desc-1', group: groupKeys[0] },
            ]
          : [
              { id: 1, name: 'asc-1', group: groupKeys[0] },
              { id: 2, name: 'asc-2', group: groupKeys[0] },
            ];
      call.resolve({ data: children, totalCount: 2 });
    };
    const answerWaiting = async (filter: (call: Call) => boolean) => {
      for (let round = 0; round < 5; round++) {
        const waiting = calls.filter(
          (call) => !(call as any).answered && filter(call),
        );
        if (!waiting.length) {
          break;
        }
        waiting.forEach(answer);
        await flush(40);
      }
    };

    await mount({
      data,
      lazyLoad: true,
      groupBy: [{ field: 'group' }],
      defaultSortInfo: [],
    });
    await answerWaiting(() => true);

    const groupChildren = () =>
      getDataSourceState()
        .originalLazyGroupData.get([LAZY_ROOT_KEY_FOR_GROUPS, 'a'])
        ?.children?.map((child: any) => child?.name);

    // expanding a group, before the sort changes
    const api = (globalThis as any).infiniteApi;
    api.toggleGroupRow(['a']);
    await flush(40);
    const groupCall = calls.find(
      (call) => (call.params.groupKeys || []).length,
    )!;
    expect(groupCall).toBeTruthy();
    expect(sortDir(groupCall.params)).toBe(0);

    setSortDir(-1);
    await flush(50);
    await answerWaiting((call) => sortDir(call.params) === -1);
    expect(groupChildren()).toEqual(['desc-2', 'desc-1']);

    // the answer for the group, asked before the sort change, arrives late
    answer(groupCall);
    await flush(50);
    expect(groupChildren()).toEqual(['desc-2', 'desc-1']);
    expect(getDataSourceState().loading).toBe(false);
  });
  test('without lazyLoad, a new data function with the same params shows each answer as it arrives', async () => {
    // eg an inline data function, in a parent that renders again before
    // each answer arrives
    const calls: Call[] = [];
    const makeData = () => (params: any) =>
      new Promise((resolve, reject) => {
        calls.push({ params, resolve, reject });
      });
    const dataRef = shallowRef<any>(makeData());
    const COUNT = 3;

    await mount(() => ({ data: dataRef.value }));
    expect(calls.length).toBe(1);

    for (let i = 0; i < 4; i++) {
      dataRef.value = makeData();
      await flush();
      expect(calls.length).toBe(i + 2);

      // the answer of the call before the new function
      calls[i].resolve(sortedPersons(calls[i].params, COUNT));
      await flush();
      expect(ids()).toEqual([1, 2, 3]);
      expect(getDataSourceState().loading).toBe(false);
    }
  });

  test('without lazyLoad, with the same params, an older answer that arrives after a newer one is dropped', async () => {
    const calls: Call[] = [];
    const makeData = () => (params: any) =>
      new Promise((resolve, reject) => {
        calls.push({ params, resolve, reject });
      });
    const dataRef = shallowRef<any>(makeData());

    await mount(() => ({ data: dataRef.value }));
    dataRef.value = makeData();
    await flush();
    expect(calls.length).toBe(2);

    calls[1].resolve([1, 2].map(makePerson));
    await flush();
    expect(ids()).toEqual([1, 2]);
    expect(getDataSourceState().loading).toBe(false);

    calls[0].resolve([7, 8, 9].map(makePerson));
    await flush();
    expect(ids()).toEqual([1, 2]);
    expect(getDataSourceState().loading).toBe(false);
  });

  test('with lazyLoad: true, a new data function with the same params shows each answer as it arrives', async () => {
    const calls: Call[] = [];
    const makeData = () => (params: any) =>
      new Promise((resolve, reject) => {
        calls.push({ params, resolve, reject });
      });
    const dataRef = shallowRef<any>(makeData());
    const COUNT = 3;

    await mount(() => ({ data: dataRef.value, lazyLoad: true }));
    expect(calls.length).toBe(1);

    for (let i = 0; i < 3; i++) {
      dataRef.value = makeData();
      await flush();
      expect(calls.length).toBe(i + 2);

      calls[i].resolve({
        data: sortedPersons(calls[i].params, COUNT),
        totalCount: COUNT,
      });
      await flush();
      expect(ids()).toEqual([1, 2, 3]);
      expect(getDataSourceState().loading).toBe(false);
    }
  });
});
