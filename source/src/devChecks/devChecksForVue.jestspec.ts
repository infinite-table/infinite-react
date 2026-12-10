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
