/**
 * @jest-environment jsdom
 *
 * The Vue side of the development-only warnings, see devChecks.jestspec.tsx:
 * the props that a component doesn't have arrive as attributes there, as they
 * are written in the template.
 */
import { createApp, h, nextTick } from 'vue';

import { DataSource } from '../components/DataSource/DataSourceForVue.vue';
import { InfiniteTable } from '../components/InfiniteTable/InfiniteTableForVue.vue';
import {
  TreeDataSource,
  TreeGrid,
} from '../components/TreeGrid/TreeGridForVue.vue';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

let warnings: string[];
let unmount: VoidFunction | undefined;

beforeEach(() => {
  warnings = [];
  jest.spyOn(console, 'info').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation((message) => {
    // not the ones for ourselves, which are behind `__DEV__`
    if (`${message}`.startsWith('[Infinite Table]')) {
      warnings.push(message);
    }
  });
});

afterEach(() => {
  unmount?.();
  unmount = undefined;
  document.body.innerHTML = '';
  jest.restoreAllMocks();
});

async function renderGrid(
  dataSourceProps: Record<string, unknown>,
  tableProps: Record<string, unknown> = {},
) {
  const app = createApp({
    render: () =>
      h(
        DataSource as any,
        { primaryKey: 'id', data: [], ...dataSourceProps },
        {
          default: () =>
            h(InfiniteTable as any, {
              columns: { name: { field: 'name' } },
              ...tableProps,
            }),
        },
      ),
  });
  // Vue's own: the DataSource has no element for the attributes
  app.config.warnHandler = () => {};
  app.mount(document.body.appendChild(document.createElement('div')));
  unmount = () => app.unmount();
  for (let i = 0; i < 5; i++) {
    await nextTick();
  }
  await new Promise((resolve) => setTimeout(resolve, 10));
}

const codes = () =>
  warnings.map((message) => /^\[Infinite Table\] (\w+):/.exec(message)?.[1]);

test('a correct grid has no warnings, with attributes for its element', async () => {
  await renderGrid(
    { data: [{ id: 1, name: 'a' }] },
    { id: 'grid', class: 'people', 'aria-label': 'People', onClick() {} },
  );
  expect(warnings).toEqual([]);
});

test('DS002 links to the Vue docs', async () => {
  await renderGrid({
    data: [
      { id: 1, name: 'a' },
      { id: 1, name: 'b' },
    ],
  });
  expect(codes()).toEqual(['DS002']);
  expect(warnings[0]).toContain(
    'https://infinite-table.com/vue/docs/reference/error-codes#DS002',
  );
});

test('PROP001 for the names of a template', async () => {
  await renderGrid({}, { 'group-by': [{ field: 'name' }] });
  expect(codes()).toEqual(['PROP001']);
  expect(warnings[0]).toContain(
    '"groupBy" is a prop of <DataSource>, not of <InfiniteTable>',
  );
});

test('PROP001 for an event of the other component', async () => {
  await renderGrid({}, { onSortInfoChange() {} });
  expect(codes()).toEqual(['PROP001']);
  expect(warnings[0]).toContain('"onSortInfoChange"');
});

test('PROP001 on the data source', async () => {
  await renderGrid({ 'row-height': 40 });
  expect(codes()).toEqual(['PROP001']);
  expect(warnings[0]).toContain(
    '"rowHeight" is a prop of <InfiniteTable>, not of <DataSource>',
  );
});

describe('PROP002 in Vue: v-model and update: listeners', () => {
  async function changeSortInfo(dataSourceProps: Record<string, unknown>) {
    let dataSourceApi: any;
    await renderGrid(
      { data: [{ id: 1, name: 'a' }], sortInfo: [], ...dataSourceProps },
      {
        onReady: (params: any) => {
          dataSourceApi = params.dataSourceApi;
        },
      },
    );
    dataSourceApi.setSortInfo([{ field: 'name', dir: -1 }]);
    await nextTick();
  }

  test('a one-way :sortInfo drops the change, and says how to keep it', async () => {
    await changeSortInfo({});
    expect(codes()).toEqual(['PROP002']);
    expect(warnings[0]).toContain('use v-model:sortInfo');
    expect(warnings[0]).toContain('<DataSource> has "sortInfo"');
  });

  test('not with v-model:sortInfo (an update:sortInfo listener)', async () => {
    const listener = jest.fn();
    await changeSortInfo({ 'onUpdate:sortInfo': listener });
    expect(listener).toHaveBeenCalled();
    expect(warnings).toEqual([]);
  });
});

describe('API006 in Vue: an insert next to a row that is not there', () => {
  const newRow = (id: number) => ({ id, name: `new ${id}` });

  async function gridWithRows(ids: number[]) {
    let dataSourceApi: any;
    await renderGrid(
      { data: ids.map((id) => ({ id, name: `row ${id}` })) },
      {
        onReady: (params: any) => {
          dataSourceApi = params.dataSourceApi;
        },
      },
    );
    return {
      dataSourceApi,
      ids: () =>
        dataSourceApi.getRowInfoArray().map((rowInfo: any) => rowInfo.id),
      // the calls are one batch, committed at the end
      batch: async (calls: () => void) => {
        calls();
        await dataSourceApi.flush();
        for (let i = 0; i < 3; i++) {
          await nextTick();
        }
      },
    };
  }

  test('one at a time: once, with the method, the key and the Vue docs', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2, 3]);
    await batch(() => {
      dataSourceApi.insertData(newRow(10), {
        position: 'before',
        primaryKey: 99,
      });
    });
    await batch(() => {
      dataSourceApi.insertData(newRow(11), {
        position: 'after',
        primaryKey: 98,
      });
    });
    expect(ids()).toEqual([1, 2, 3]);
    expect(codes()).toEqual(['API006']);
    expect(warnings[0]).toContain(
      '"insertData" was called with { position: "before", primaryKey: 99 }, but no row has that primary key, so the row was not added.',
    );
    expect(warnings[0]).toContain(
      'https://infinite-table.com/vue/docs/reference/error-codes#API006',
    );
  });

  test('one at a time: next to a row removed by an earlier call', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2, 3]);
    await batch(() => {
      dataSourceApi.removeDataByPrimaryKey(2);
    });
    await batch(() => {
      dataSourceApi.insertData(newRow(10), {
        position: 'after',
        primaryKey: 2,
      });
    });
    expect(ids()).toEqual([1, 3]);
    expect(codes()).toEqual(['API006']);
  });

  test('in a batch: once, when the batch is applied', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2, 3]);
    await batch(() => {
      dataSourceApi.addData(newRow(10));
      dataSourceApi.insertDataArray([newRow(11), newRow(12)], {
        position: 'after',
        primaryKey: 99,
      });
      dataSourceApi.insertData(newRow(13), {
        position: 'before',
        primaryKey: 98,
      });
    });
    expect(ids()).toEqual([1, 2, 3, 10]);
    expect(codes()).toEqual(['API006']);
    expect(warnings[0]).toContain(
      '"insertDataArray" was called with { position: "after", primaryKey: 99 }, but no row has that primary key, so the 2 rows were not added.',
    );
  });

  test('not for a row added or removed earlier in the same batch, nor in a grid with no rows', async () => {
    const added = await gridWithRows([1, 2]);
    await added.batch(() => {
      added.dataSourceApi.addData(newRow(10));
      added.dataSourceApi.insertData(newRow(11), {
        position: 'before',
        primaryKey: 10,
      });
    });
    expect(added.ids()).toEqual([1, 2, 11, 10]);

    const removed = await gridWithRows([1, 2, 3]);
    await removed.batch(() => {
      removed.dataSourceApi.removeDataByPrimaryKey(2);
      removed.dataSourceApi.insertData(newRow(10), {
        position: 'before',
        primaryKey: 2,
      });
    });
    expect(removed.ids()).toEqual([1, 10, 3]);

    const empty = await gridWithRows([]);
    await empty.batch(() => {
      empty.dataSourceApi.insertData(newRow(10), {
        position: 'after',
        primaryKey: 99,
      });
    });
    expect(empty.ids()).toEqual([10]);

    expect(warnings).toEqual([]);
  });

  test('not in the production build', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2, 3]);
    const g = globalThis as any;
    g.__DEV_CHECKS__ = false;
    try {
      await batch(() => {
        dataSourceApi.insertData(newRow(10), {
          position: 'before',
          primaryKey: 99,
        });
      });
    } finally {
      g.__DEV_CHECKS__ = true;
    }
    expect(ids()).toEqual([1, 2, 3]);
    expect(warnings).toEqual([]);
  });
});

describe('API006 in Vue: an insert next to a node of a tree that is not there', () => {
  type TreeNode = { id: number; name: string; children?: TreeNode[] };
  const treeNode = (id: number, children?: TreeNode[]): TreeNode =>
    children ? { id, name: `n${id}`, children } : { id, name: `n${id}` };
  const show = (nodes: TreeNode[] | undefined): string =>
    (nodes || [])
      .map((item) =>
        item.children ? `${item.id}(${show(item.children)})` : `${item.id}`,
      )
      .join(' ');

  test('by node path: names the path; not for a node added or removed earlier in the same batch', async () => {
    let dataSourceApi: any;
    const app = createApp({
      render: () =>
        h(
          TreeDataSource as any,
          {
            primaryKey: 'id',
            // 1 (10, 11), 2, 3
            data: [
              treeNode(1, [treeNode(10), treeNode(11)]),
              treeNode(2),
              treeNode(3),
            ],
          },
          {
            default: () =>
              h(TreeGrid as any, {
                columns: { name: { field: 'name' } },
                onReady: (params: any) => {
                  dataSourceApi = params.dataSourceApi;
                },
              }),
          },
        ),
    });
    app.config.warnHandler = () => {};
    app.mount(document.body.appendChild(document.createElement('div')));
    unmount = () => app.unmount();
    for (let i = 0; i < 5; i++) {
      await nextTick();
    }
    await new Promise((resolve) => setTimeout(resolve, 10));

    const tree = () => show(dataSourceApi.getOriginalDataArray());
    const batch = async (calls: () => void) => {
      calls();
      await dataSourceApi.flush();
      for (let i = 0; i < 3; i++) {
        await nextTick();
      }
    };

    await batch(() => {
      dataSourceApi.addData(treeNode(5));
      dataSourceApi.insertData(treeNode(50), {
        position: 'before',
        nodePath: [5],
        waitForNode: false,
      });
      dataSourceApi.removeDataByNodePath([1, 10]);
      dataSourceApi.insertData(treeNode(51), {
        position: 'after',
        primaryKey: 10,
      });
    });
    expect(tree()).toBe('1(51 11) 2 3 50 5');
    expect(warnings).toEqual([]);

    await batch(() => {
      dataSourceApi.insertDataArray([treeNode(52), treeNode(53)], {
        position: 'after',
        nodePath: [1, 99],
        waitForNode: false,
      });
    });
    expect(tree()).toBe('1(51 11) 2 3 50 5');
    expect(codes()).toEqual(['API006']);
    expect(warnings[0]).toContain(
      '"insertDataArray" was called with { position: "after", nodePath: [1, 99] }, but there is no node at that path, so the 2 nodes were not added.',
    );
    expect(warnings[0]).toContain(
      'https://infinite-table.com/vue/docs/reference/error-codes#API006',
    );
  });
});

test('PROP004 for the names of a template, with the Vue binding', async () => {
  await renderGrid({ data: [{ id: 1, name: 'a' }], 'sort-mode': 'remote' });
  expect(codes()).toEqual(['PROP004']);
  expect(warnings[0]).toContain(
    '"sortMode" was removed in version 10, so <DataSource> ignores it.',
  );
  expect(warnings[0]).toContain(
    'use :shouldReloadData="{ sortInfo: true }" on <DataSource> instead',
  );
  expect(warnings[0]).toContain(
    'https://infinite-table.com/vue/docs/reference/error-codes#PROP004',
  );
});

test('PROP004 on the table', async () => {
  await renderGrid({ data: [{ id: 1, name: 'a' }] }, { filterMode: 'local' });
  expect(codes()).toEqual(['PROP004']);
  expect(warnings[0]).toContain('<InfiniteTable> ignores it');
});

test('PROP004 on a TreeDataSource, whose attributes go to the DataSource', async () => {
  // groupMode: the other tests report sortMode and filterMode, once per page
  const app = createApp({
    render: () =>
      h(
        TreeDataSource as any,
        {
          primaryKey: 'id',
          data: [{ id: 1, name: 'a', children: [{ id: 2, name: 'b' }] }],
          'group-mode': 'remote',
        },
        {
          default: () =>
            h(TreeGrid as any, { columns: { name: { field: 'name' } } }),
        },
      ),
  });
  app.config.warnHandler = () => {};
  app.mount(document.body.appendChild(document.createElement('div')));
  unmount = () => app.unmount();
  await nextTick();

  expect(codes()).toEqual(['PROP004']);
  expect(warnings[0]).toContain(
    '"groupMode" was removed in version 10, so <DataSource> ignores it.',
  );
});

test('DS003: lazyLoad with a batchSize, and no totalCount', async () => {
  await renderGrid({
    lazyLoad: { batchSize: 2 },
    data: () =>
      Promise.resolve({
        data: [
          { id: 1, name: 'a' },
          { id: 2, name: 'b' },
        ],
      }),
  });
  expect(codes()).toEqual(['DS003']);
  expect(warnings[0]).toContain(
    'https://infinite-table.com/vue/docs/reference/error-codes#DS003',
  );
});

test('API005: for removeData with lazyLoad, not for updateData', async () => {
  let dataSourceApi: any;
  await renderGrid({
    lazyLoad: { batchSize: 10 },
    onReady: (api: any) => (dataSourceApi = api),
    data: ({ lazyLoadStartIndex = 0 }: any) =>
      Promise.resolve({
        data: Array.from({ length: 10 }, (_, index) => ({
          id: lazyLoadStartIndex + index,
          name: `row ${lazyLoadStartIndex + index}`,
        })),
        totalCount: 100,
      }),
  });
  await new Promise((resolve) => setTimeout(resolve, 30));

  await dataSourceApi.updateData({ id: 1, name: 'changed' });
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(warnings).toEqual([]);
  expect(dataSourceApi.getRowInfoByIndex(1).data.name).toBe('changed');

  await dataSourceApi.removeData({ id: 2 });
  expect(codes()).toEqual(['API005']);
  expect(warnings[0]).toContain('"removeData" was called');
  expect(warnings[0]).toContain(
    'https://infinite-table.com/vue/docs/reference/error-codes#API005',
  );
});

test('FILTER001: an operator that the filter type does not have', async () => {
  await renderGrid({
    data: [{ id: 1, name: 'a' }],
    filterValue: [
      {
        field: 'name',
        filter: { type: 'string', operator: 'contains', value: 'a' },
      },
    ],
  });
  expect(codes()).toEqual(['FILTER001']);
  expect(warnings[0]).toContain('with the operator "contains"');
});
