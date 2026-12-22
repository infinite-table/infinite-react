/**
 * @jest-environment jsdom
 *
 * The development-only warnings that don't need a layout: DS002 (duplicate
 * primary keys) and PROP001 (a prop on the wrong component), and what all of
 * them share (once, a few at most, the docs link).
 *
 * CSS001 and LAYOUT001 need a browser: examples/src/pages/tests/dev-checks.
 * Vue: devChecksForVue.jestspec.ts.
 */
import * as React from 'react';
import { act } from 'react';
import * as ReactDOM from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { DataSourceProps } from '../components/DataSource/types';
import type { InfiniteTableProps } from '../components/InfiniteTable/types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

type Row = { id?: any; name: string; city?: string };

let warnings: string[];
let unmount: VoidFunction | undefined;
// what was already reported is kept in the modules: every test has its own
let modules: typeof import('../index');

beforeEach(() => {
  jest.resetModules();
  jest.doMock('react', () => React);
  jest.doMock('react-dom', () => ReactDOM);
  modules = require('../index');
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

const getContainer = () =>
  document.body.appendChild(document.createElement('div'));

async function renderGrid(
  dataSourceProps: Partial<DataSourceProps<Row>> & Record<string, unknown>,
  tableProps: Partial<InfiniteTableProps<Row>> & Record<string, unknown> = {},
) {
  const { DataSource, InfiniteTable } = modules;
  const root = createRoot(getContainer());
  let props = {
    primaryKey: 'id',
    data: [],
    ...dataSourceProps,
  } as DataSourceProps<Row>;
  const render = (newProps?: Partial<DataSourceProps<Row>>) =>
    act(async () => {
      props = { ...props, ...newProps } as DataSourceProps<Row>;
      root.render(
        <DataSource<Row> {...props}>
          <InfiniteTable<Row>
            columns={{ name: { field: 'name' } }}
            {...tableProps}
          />
        </DataSource>,
      );
    });
  await render();
  unmount = () => act(() => root.unmount());
  return { rerender: render };
}

const codes = () =>
  warnings.map((message) => /^\[Infinite Table\] (\w+):/.exec(message)?.[1]);

const rows = (ids: unknown[]) =>
  ids.map((id, index) => ({
    id,
    name: `row ${index}`,
    city: index % 2 ? 'Paris' : 'Rome',
  }));

test('a correct grid has no warnings, and nothing is checked in jsdom that needs a layout', async () => {
  await renderGrid({ data: rows([1, 2, 3]) });
  expect(warnings).toEqual([]);
});

describe('DS002: duplicate primary keys', () => {
  test('names the key, and links to the docs', async () => {
    await renderGrid({ data: rows([1, 'a', 2, 'a']) });

    expect(codes()).toEqual(['DS002']);
    expect(warnings[0]).toContain(
      'two rows have the same primary key, "a" (the value of "id")',
    );
    expect(warnings[0]).toContain(
      'https://infinite-table.com/docs/reference/error-codes#DS002',
    );
  });

  test('once per data source, also when the data changes', async () => {
    const { rerender } = await renderGrid({ data: rows([1, 1, 2, 2]) });
    await rerender();
    expect(codes()).toEqual(['DS002']);
  });

  test('says so when the rows have no primary key at all', async () => {
    await renderGrid({
      data: rows([1, 2]),
      primaryKey: 'ID' as any,
    });
    expect(codes()).toEqual(['DS002']);
    expect(warnings[0]).toContain('the primary key of the rows is undefined');
    expect(warnings[0]).toContain('"ID"');
  });

  test('when the rows get another primary key', async () => {
    const data = rows([1, 2, 3]).map((row) => ({ ...row, name: 'same' }));
    const { rerender } = await renderGrid({ data });
    expect(warnings).toEqual([]);

    await rerender({ primaryKey: 'name' });
    expect(codes()).toEqual(['DS002']);
    expect(warnings[0]).toContain('"same" (the value of "name")');
  });

  test('when a row is added with the key of another one, not when rows are updated', async () => {
    const { DataSource } = modules;
    let api: any;
    const root = createRoot(getContainer());
    unmount = () => act(() => root.unmount());
    await act(async () => {
      root.render(
        <DataSource<Row>
          primaryKey="id"
          data={rows([1, 2, 3])}
          onReady={(dataSourceApi) => {
            api = dataSourceApi;
          }}
        >
          {() => null}
        </DataSource>,
      );
    });
    await act(async () => {
      await api.updateDataArray([
        { id: 1, name: 'same' },
        { id: 2, name: 'same' },
      ]);
    });
    expect(warnings).toEqual([]);

    await act(async () => {
      await api.addData({ id: 2, name: 'added' });
    });
    expect(codes()).toEqual(['DS002']);
  });

  test.each([
    ['flat', undefined],
    ['grouped', [{ field: 'city' }]],
  ])('in the rows of a batch loaded lazily - %s', async (_, groupBy: any) => {
    await renderGrid({
      lazyLoad: true,
      groupBy,
      defaultGroupRowsState: { expandedRows: true, collapsedRows: [] },
      data: () => {
        const batch = { data: rows([1, 2, 2]), totalCount: 3 };
        return Promise.resolve(
          groupBy
            ? {
                data: [
                  { keys: ['Rome'], data: { city: 'Rome' }, dataset: batch },
                ],
                totalCount: 1,
              }
            : batch,
        );
      },
    } as any);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(codes()).toEqual(['DS002']);
    expect(warnings[0]).toContain('two rows have the same primary key, 2');
  });

  test('a group row can have the id of a data row', async () => {
    // the id of the group of Rome is the string "Rome"
    await renderGrid({
      data: rows(['Rome', 'Paris', 1, 2]),
      defaultGroupBy: [{ field: 'city' }],
    });
    expect(warnings).toEqual([]);
  });

  test('in a tree, the same key is fine under another parent', async () => {
    const { TreeDataSource, TreeGrid } = modules;
    const root = createRoot(getContainer());
    unmount = () => act(() => root.unmount());
    const render = (childIds: number[][]) =>
      act(async () => {
        root.render(
          <TreeDataSource<any>
            key={JSON.stringify(childIds)}
            primaryKey="id"
            data={childIds.map((ids, index) => ({
              id: `parent ${index}`,
              children: ids.map((id) => ({ id })),
            }))}
          >
            <TreeGrid<any> columns={{ id: { field: 'id' } }} />
          </TreeDataSource>,
        );
      });

    await render([[1], [1]]);
    expect(warnings).toEqual([]);

    await render([[1, 2, 2]]);
    expect(codes()).toEqual(['DS002']);
    expect(warnings[0]).toContain('the same path, "parent 0" / 2');
  });
});

describe('PROP001: a prop on the wrong component', () => {
  test('a data source prop on the table', async () => {
    const { rerender } = await renderGrid(
      {},
      { groupBy: [{ field: 'city' }], sortInfo: null },
    );
    await rerender();

    expect(codes()).toEqual(['PROP001']);
    expect(warnings[0]).toContain(
      '"groupBy" and "sortInfo" are props of <DataSource>, not of <InfiniteTable>',
    );
  });

  test('a table prop on the data source', async () => {
    await renderGrid({ rowHeight: 40 });

    expect(codes()).toEqual(['PROP001']);
    expect(warnings[0]).toContain(
      '"rowHeight" is a prop of <InfiniteTable>, not of <DataSource>',
    );
  });

  test('not when it is undefined, and not for props that both have', async () => {
    await renderGrid(
      { rowHeight: undefined, onReady: () => {} },
      { groupBy: undefined, onReady: () => {}, id: 'grid' },
    );
    expect(warnings).toEqual([]);
  });
});

test('a page full of mistakes gets a few warnings, not all of them', () => {
  const { devWarning } =
    require('./devWarning') as typeof import('./devWarning');
  for (let i = 0; i < 20; i++) {
    devWarning({ code: 'LAYOUT001', message: 'no height', about: {} });
  }
  devWarning({ code: 'CSS001', message: 'no css', about: 'page' });

  expect(codes()).toEqual([...Array(5).fill('LAYOUT001'), 'CSS001']);
});

describe('the listeners of the debug package', () => {
  const onDevWarning = (
    listener: (intent: import('../index').DebugLogIntent) => void,
  ) => modules.debug.onLogIntent('IT:*:DevWarning:*', listener);

  test('get every warning, on IT:DebugID=<debugId>:DevWarning:<code>', async () => {
    // jsdom has no performance.measure, which a grid with a debugId calls
    (performance as any).measure ??= () => {};
    (performance as any).clearMeasures ??= () => {};
    const received: { channel: string; args: unknown[] }[] = [];
    const stop = onDevWarning((intent) => {
      received.push({ channel: intent.channel, args: intent.args });
    });
    await renderGrid(
      { data: rows([1, 1]), debugId: 'orders' },
      { groupBy: [] },
    );
    stop();

    expect(received.map((intent) => intent.channel).sort()).toEqual([
      'IT:DebugID=orders:DevWarning:DS002',
      // like the other channels of a grid without a debugId
      'IT:DebugID=undefined:DevWarning:PROP001',
    ]);
    // only the message: no rows or elements, which the console gets
    for (const intent of received) {
      expect(intent.args).toEqual([expect.any(String)]);
      expect(warnings).toContain(intent.args[0]);
    }
  });

  test('a listener on every channel gets them too', async () => {
    const channels: string[] = [];
    const stop = modules.debug.onLogIntent('*', ({ channel }) => {
      channels.push(channel);
    });
    await renderGrid({ data: rows([1, 1]) });
    stop();
    expect(channels).toContain('IT:DebugID=undefined:DevWarning:DS002');
  });

  test('preventDefault() keeps a warning out of the console', async () => {
    const seen: boolean[] = [];
    const stopMute = onDevWarning((intent) => {
      if (intent.channel.endsWith(':DevWarning:DS002')) {
        intent.preventDefault();
      }
    });
    const stopLater = onDevWarning((intent) => {
      seen.push(intent.defaultPrevented);
    });
    await renderGrid({ data: rows([1, 1]) }, { groupBy: [] });
    stopMute();
    stopLater();

    expect(codes()).toEqual(['PROP001']);
    // the listeners after the one that muted it still get it
    expect(seen.sort()).toEqual([false, true]);
  });
});

// the same objects on every render, unless a test passes others
const NO_ROWS: Row[] = [];
const NAME_COLUMN = { name: { field: 'name' as const } };

/** a grid that gets new props on every render, from `getProps` */
async function mountGrid(
  getProps: () => {
    dataSource?: Partial<DataSourceProps<Row>> & Record<string, unknown>;
    table?: Partial<InfiniteTableProps<Row>> & Record<string, unknown>;
  },
) {
  const { DataSource, InfiniteTable } = modules;
  const root = createRoot(getContainer());
  const render = () =>
    act(async () => {
      const { dataSource = {}, table = {} } = getProps();
      root.render(
        <DataSource<Row>
          {...({ primaryKey: 'id', data: NO_ROWS, ...dataSource } as any)}
        >
          <InfiniteTable<Row> columns={NAME_COLUMN} {...(table as any)} />
        </DataSource>,
      );
    });
  await render();
  unmount = () => act(() => root.unmount());
  return { rerender: render };
}

/** the api of a grid, from onReady */
function apiCatcher() {
  const apis: { api?: any; dataSourceApi?: any } = {};
  return {
    apis,
    onReady: ({ api, dataSourceApi }: any) => {
      apis.api = api;
      apis.dataSourceApi = dataSourceApi;
    },
  };
}

describe('PROP002 and PROP003: props with a value and a default', () => {
  test('PROP003: a prop and its default', async () => {
    await renderGrid({ sortInfo: [], defaultSortInfo: [] });
    expect(codes()).toEqual(['PROP003']);
    expect(warnings[0]).toContain(
      '<DataSource /> has both "sortInfo" and "defaultSortInfo": "sortInfo" is used',
    );
  });

  test('PROP002: a change of a controlled prop that nothing listens to', async () => {
    const { apis, onReady } = apiCatcher();
    await renderGrid({ data: rows([1, 2]), sortInfo: [] }, { onReady });
    await act(async () => {
      apis.dataSourceApi.setSortInfo([{ field: 'name', dir: -1 }]);
    });
    expect(codes()).toEqual(['PROP002']);
    expect(warnings[0]).toContain('a change of "sortInfo" was dropped');
    expect(warnings[0]).toContain('pass "onSortInfoChange"');
  });

  test('PROP002: not when something listens, or when the value is the same', async () => {
    const { apis, onReady } = apiCatcher();
    const onSortInfoChange = jest.fn();
    await renderGrid(
      { data: rows([1, 2]), sortInfo: [{ field: 'name', dir: 1 }] },
      { onReady },
    );
    await act(async () => {
      // a new array with the same content
      apis.dataSourceApi.setSortInfo([{ field: 'name', dir: 1 }]);
    });
    unmount?.();

    const second = apiCatcher();
    await renderGrid(
      { data: rows([1, 2]), sortInfo: [], onSortInfoChange },
      { onReady: second.onReady },
    );
    await act(async () => {
      second.apis.dataSourceApi.setSortInfo([{ field: 'name', dir: -1 }]);
    });
    expect(onSortInfoChange).toHaveBeenCalled();
    expect(warnings).toEqual([]);
  });
});

describe('COL001, COL002, COL003: the columns', () => {
  test('COL003: a column with nothing to show', async () => {
    await renderGrid(
      { data: rows([1]) },
      {
        columns: {
          name: { field: 'name' },
          empty: { header: 'Empty' },
          // a spacer: there for its look
          spacer: { maxWidth: 10, style: { background: 'transparent' } },
          computed: { renderValue: () => 'x' },
          leaf: { renderLeafValue: () => 'x' },
          selection: { renderSelectionCheckBox: true },
        },
      },
    );
    expect(codes()).toEqual(['COL003']);
    expect(warnings[0]).toContain('the column "empty" has nothing to show');
  });

  test('COL001: a field that none of the rows has', async () => {
    await renderGrid(
      { data: rows([1, 2]) },
      { columns: { name: { field: 'nmae' as any } } },
    );
    expect(codes()).toEqual(['COL001']);
    expect(warnings[0]).toContain(
      'the column "name" shows the field "nmae", which none of the first 2 rows has',
    );
    expect(warnings[0]).toContain('Did you mean "name"?');
  });

  test('COL001: not for a field that looks like none of the properties: it can come later', async () => {
    await renderGrid(
      { data: rows([1, 2]) },
      {
        columns: {
          price: { field: 'price' as any },
          // a different case is a misspelling
          city: { field: 'CITY' as any },
        },
      },
    );
    expect(codes()).toEqual(['COL001']);
    expect(warnings[0]).toContain('Did you mean "city"?');
  });

  test('COL001: not for sparse data, nor a column with a valueGetter', async () => {
    await renderGrid(
      {
        data: [
          { id: 1, name: 'a' },
          { id: 2, name: 'b', city: undefined },
        ],
      },
      {
        columns: {
          city: { field: 'city' },
          full: { field: 'fullName' as any, valueGetter: () => 'x' },
        },
      },
    );
    expect(warnings).toEqual([]);
  });

  test('COL001: in a tree, the leaf nodes of the data count, not the rows on screen', async () => {
    const { TreeDataSource, TreeGrid } = modules;
    const root = createRoot(getContainer());
    unmount = () => act(() => root.unmount());
    const tree = (extension: string) => [
      // collapsed, and an empty folder: the one leaf row on screen
      {
        id: 'docs',
        name: 'Documents',
        children: [{ id: 'cv', name: 'CV', [extension]: 'pdf' }],
      },
      { id: 'empty', name: 'Empty', children: [] },
    ];
    const render = (extension: string) =>
      act(async () => {
        root.render(
          <TreeDataSource<any>
            key={extension}
            primaryKey="id"
            data={tree(extension)}
            defaultTreeExpandState={{
              defaultExpanded: false,
              expandedPaths: [],
            }}
          >
            <TreeGrid<any>
              columns={{
                name: { field: 'name', renderTreeIcon: true },
                extension: { field: 'extension' },
              }}
            />
          </TreeDataSource>,
        );
      });

    await render('extension');
    expect(warnings).toEqual([]);

    await render('extention');
    expect(codes()).toEqual(['COL001']);
    expect(warnings[0]).toContain('none of the first 1 rows has');
  });

  test('COL002: new columns on every render, many times a second', async () => {
    // the time the check reads (the grid doesn't read Date.now() while it
    // renders - see utils/now.ts)
    jest
      .spyOn(require('../utils/now') as typeof import('../utils/now'), 'now')
      .mockReturnValue(1_000_000);
    const { rerender } = await mountGrid(() => ({
      table: { columns: { name: { field: 'name' } } },
    }));
    for (let i = 0; i < 10; i++) {
      await rerender();
    }
    expect(codes()).toEqual(['COL002']);
    expect(warnings[0]).toContain(
      '"columns" was a new object 10 times in 0 ms',
    );
  });
});

describe('the warnings that had no code', () => {
  test('DS001: new data on every render, many times a second', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { rerender } = await mountGrid(() => ({
      dataSource: { data: rows([1, 2]) },
    }));
    for (let i = 0; i < 10; i++) {
      await rerender();
    }
    expect(codes()).toEqual(['DS001']);
    expect(warnings[0]).toContain(
      'the "data" of the DataSource was a new array 10 times',
    );
  });

  test('SORT001: an unknown sort type', async () => {
    await renderGrid({
      data: rows([1, 2]),
      defaultSortInfo: [{ field: 'name', dir: 1, type: 'nope' }],
    });
    expect(codes()).toEqual(['SORT001']);
    expect(warnings[0]).toContain('unknown sort type "nope"');
  });

  test('DS011: a filter function that leaves out the column filters', async () => {
    await renderGrid({
      data: rows([1, 2]),
      filterFunction: () => true,
      defaultFilterValue: [
        {
          field: 'name',
          filter: { type: 'string', operator: 'includes', value: 'row' },
        },
      ],
    });
    expect(codes()).toEqual(['DS011']);
  });

  test('DS011: not when the filter function lets no row through', async () => {
    await renderGrid({
      data: rows([1, 2]),
      // could be `isActive(data) && defaultFilterFunction(...)`
      filterFunction: () => false,
      defaultFilterValue: [
        {
          field: 'name',
          filter: { type: 'string', operator: 'includes', value: 'row' },
        },
      ],
    });
    expect(warnings).toEqual([]);
  });

  test('COL011: a column group in a group that does not exist', async () => {
    await renderGrid(
      { data: rows([1]) },
      {
        columnGroups: { person: { header: 'Person', columnGroup: 'missing' } },
        columns: { name: { field: 'name', columnGroup: 'person' } },
      },
    );
    expect(codes()).toEqual(['COL011']);
    expect(warnings[0]).toContain(
      'the column group "person" is in the column group "missing"',
    );
  });

  test('DEPR001: valueFormatter', async () => {
    await renderGrid(
      { data: rows([1]) },
      { columns: { name: { field: 'name', valueFormatter: () => 'x' } } },
    );
    expect(codes()).toEqual(['DEPR001']);
  });

  test('API001, API003, API004: api calls that do nothing', async () => {
    const { apis, onReady } = apiCatcher();
    await renderGrid({ data: rows([1, 2]) }, { onReady });
    act(() => {
      apis.api.getCellValues({ columnId: 'nope', rowIndex: 0 });
      apis.api.rowDetailApi.expandRowDetail(1);
      apis.api.keyboardNavigationApi.gotoNextRow();
    });
    expect(codes()).toEqual(['API001', 'API003', 'API004']);
    expect(warnings[0]).toContain('found no column with the id "nope"');
  });

  test('DS013: a failing data function, with console.error, every time', async () => {
    const errors: unknown[][] = [];
    jest.spyOn(console, 'error').mockImplementation((...args) => {
      errors.push(args);
    });
    const failure = new Error('the server is down');
    await renderGrid({ data: () => Promise.reject(failure) });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(errors.length).toBe(1);
    expect(`${errors[0][0]}`).toContain(
      '[Infinite Table] DS013: the "data" function of the DataSource failed',
    );
    expect(errors[0][1]).toBe(failure);
  });

  test('DS010 is quiet: for the listeners, not the console', async () => {
    const channels: string[] = [];
    const stop = modules.debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
      channels.push(intent.channel);
    });
    const { apis, onReady } = apiCatcher();
    await renderGrid(
      { data: () => Promise.resolve(rows([1, 2])) },
      { onReady },
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      apis.dataSourceApi.setSortInfo([{ field: 'name', dir: -1 }]);
    });
    stop();
    expect(channels).toContain('IT:DebugID=undefined:DevWarning:DS010');
    expect(warnings).toEqual([]);
  });
});

describe('API006: an insert next to a row that is not there', () => {
  const newRow = (id: number) => ({ id, name: `new ${id}` });

  async function gridWithRows(ids: number[]) {
    const { apis, onReady } = apiCatcher();
    await renderGrid({ data: rows(ids) }, { onReady });
    const dataSourceApi = apis.dataSourceApi;
    return {
      dataSourceApi,
      ids: () =>
        dataSourceApi.getRowInfoArray().map((rowInfo: any) => rowInfo.id),
      // the calls are one batch, committed at the end
      batch: (calls: () => void) =>
        act(async () => {
          calls();
          await dataSourceApi.flush();
        }),
    };
  }

  test('one at a time: once, with the method, the key and what happened', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2, 3]);
    await batch(() => {
      dataSourceApi.insertData(newRow(10), {
        position: 'before',
        primaryKey: 99,
      });
    });
    expect(ids()).toEqual([1, 2, 3]);
    expect(codes()).toEqual(['API006']);
    expect(warnings[0]).toContain(
      '[Infinite Table] API006: "insertData" was called with { position: "before", primaryKey: 99 }, but no row has that primary key, so the row was not added.',
    );
    expect(warnings[0]).toContain('use position "start" or "end"');
    expect(warnings[0]).toContain(
      'https://infinite-table.com/docs/reference/error-codes#API006',
    );

    // once for each data source
    await batch(() => {
      dataSourceApi.insertData(newRow(11), {
        position: 'after',
        primaryKey: 98,
      });
    });
    expect(ids()).toEqual([1, 2, 3]);
    expect(codes()).toEqual(['API006']);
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
    expect(warnings[0]).toContain(
      '"insertData" was called with { position: "after", primaryKey: 2 }',
    );
  });

  test('in a batch: once, when the batch is applied', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2, 3]);
    await batch(() => {
      dataSourceApi.addData(newRow(10));
      dataSourceApi.insertDataArray([newRow(11), newRow(12)], {
        position: 'after',
        primaryKey: '2',
      });
      dataSourceApi.insertData(newRow(13), {
        position: 'before',
        primaryKey: 99,
      });
      dataSourceApi.updateData({ id: 1, name: 'one' });
    });
    expect(ids()).toEqual([1, 2, 3, 10]);
    expect(codes()).toEqual(['API006']);
    // the key with its type: the rows have numbers
    expect(warnings[0]).toContain(
      '"insertDataArray" was called with { position: "after", primaryKey: "2" }, but no row has that primary key, so the 2 rows were not added.',
    );
  });

  test('not for a row added earlier in the same batch', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2]);
    await batch(() => {
      dataSourceApi.addData(newRow(10));
      dataSourceApi.insertData(newRow(11), {
        position: 'before',
        primaryKey: 10,
      });
      dataSourceApi.insertDataArray([newRow(12), newRow(13)], {
        position: 'after',
        primaryKey: 11,
      });
    });
    expect(ids()).toEqual([1, 2, 11, 12, 13, 10]);
    expect(warnings).toEqual([]);
  });

  test('not for a row removed earlier in the same batch: the rows take its place', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([1, 2, 3]);
    await batch(() => {
      dataSourceApi.removeDataByPrimaryKey(2);
      dataSourceApi.insertData(newRow(10), {
        position: 'before',
        primaryKey: 2,
      });
      dataSourceApi.insertData(newRow(11), {
        position: 'after',
        primaryKey: 2,
      });
    });
    expect(ids()).toEqual([1, 10, 11, 3]);
    expect(warnings).toEqual([]);
  });

  test('not for a grid with no rows: the row is added', async () => {
    const { dataSourceApi, ids, batch } = await gridWithRows([]);
    await batch(() => {
      dataSourceApi.insertData(newRow(10), {
        position: 'before',
        primaryKey: 99,
      });
    });
    expect(ids()).toEqual([10]);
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

describe('API006 in a tree: an insert next to a node that is not there', () => {
  type TreeNode = { id: number; name: string; children?: TreeNode[] };
  const treeNode = (id: number, children?: TreeNode[]): TreeNode =>
    children ? { id, name: `n${id}`, children } : { id, name: `n${id}` };
  // the tree as a string: the ids, with the children of a node in brackets
  const show = (nodes: TreeNode[] | undefined): string =>
    (nodes || [])
      .map((item) =>
        item.children ? `${item.id}(${show(item.children)})` : `${item.id}`,
      )
      .join(' ');

  // 1 (10, 11), 2, 3
  async function treeWithNodes(
    data: TreeNode[] = [
      treeNode(1, [treeNode(10), treeNode(11)]),
      treeNode(2),
      treeNode(3),
    ],
  ) {
    const { TreeDataSource } = modules;
    let dataSourceApi: any;
    const root = createRoot(getContainer());
    unmount = () => act(() => root.unmount());
    await act(async () => {
      root.render(
        <TreeDataSource<TreeNode>
          primaryKey="id"
          data={data}
          onReady={(api: any) => {
            dataSourceApi = api;
          }}
        >
          {() => null}
        </TreeDataSource>,
      );
    });
    return {
      dataSourceApi,
      tree: () => show(dataSourceApi.getOriginalDataArray()),
      // the calls are one batch, committed at the end
      batch: (calls: () => void) =>
        act(async () => {
          calls();
          await dataSourceApi.flush();
        }),
    };
  }

  test('by primary key: the message for rows', async () => {
    const { dataSourceApi, tree, batch } = await treeWithNodes();
    await batch(() => {
      dataSourceApi.insertData(treeNode(50), {
        position: 'before',
        primaryKey: 99,
      });
    });
    expect(tree()).toBe('1(10 11) 2 3');
    expect(codes()).toEqual(['API006']);
    expect(warnings[0]).toContain(
      '[Infinite Table] API006: "insertData" was called with { position: "before", primaryKey: 99 }, but no row has that primary key, so the row was not added.',
    );
  });

  test('by node path, with waitForNode: false: names the path, once', async () => {
    const { dataSourceApi, tree, batch } = await treeWithNodes();
    await batch(() => {
      dataSourceApi.insertDataArray([treeNode(50), treeNode(51)], {
        position: 'after',
        nodePath: [1, 99],
        waitForNode: false,
      });
    });
    expect(tree()).toBe('1(10 11) 2 3');
    expect(codes()).toEqual(['API006']);
    expect(warnings[0]).toContain(
      '[Infinite Table] API006: "insertDataArray" was called with { position: "after", nodePath: [1, 99] }, but there is no node at that path, so the 2 nodes were not added.',
    );
    expect(warnings[0]).toContain(
      'use position "start" or "end" with its nodePath',
    );
    expect(warnings[0]).toContain(
      'https://infinite-table.com/docs/reference/error-codes#API006',
    );

    // once for each data source
    await batch(() => {
      dataSourceApi.insertData(treeNode(52), {
        position: 'before',
        nodePath: ['3'],
        waitForNode: false,
      });
    });
    expect(tree()).toBe('1(10 11) 2 3');
    expect(codes()).toEqual(['API006']);
  });

  test('in a batch: next to a node under a node removed earlier in it', async () => {
    const { dataSourceApi, tree, batch } = await treeWithNodes();
    await batch(() => {
      dataSourceApi.removeDataByPrimaryKey(1);
      // node 10 is there when this is called
      dataSourceApi.insertData(treeNode(50), {
        position: 'after',
        nodePath: [1, 10],
      });
    });
    expect(tree()).toBe('2 3');
    expect(codes()).toEqual(['API006']);
    expect(warnings[0]).toContain(
      '"insertData" was called with { position: "after", nodePath: [1, 10] }, but there is no node at that path, so the node was not added.',
    );
  });

  test('not for a node added earlier in the same batch', async () => {
    const { dataSourceApi, tree, batch } = await treeWithNodes();
    await batch(() => {
      dataSourceApi.addData(treeNode(5));
      dataSourceApi.insertData(treeNode(50), {
        position: 'before',
        nodePath: [5],
        waitForNode: false,
      });
      dataSourceApi.insertData(treeNode(51), {
        position: 'after',
        primaryKey: 5,
      });
      dataSourceApi.addData(treeNode(6, [treeNode(60)]));
      dataSourceApi.insertData(treeNode(61), {
        position: 'after',
        nodePath: [6, 60],
        waitForNode: false,
      });
    });
    expect(tree()).toBe('1(10 11) 2 3 50 5 51 6(60 61)');
    expect(warnings).toEqual([]);
  });

  test('not for a node removed earlier in the same batch: the nodes take its place', async () => {
    const { dataSourceApi, tree, batch } = await treeWithNodes();
    await batch(() => {
      dataSourceApi.removeDataByNodePath([1, 10]);
      dataSourceApi.insertData(treeNode(50), {
        position: 'before',
        nodePath: [1, 10],
      });
      dataSourceApi.insertData(treeNode(51), {
        position: 'after',
        primaryKey: 10,
      });
    });
    expect(tree()).toBe('1(50 51 11) 2 3');
    expect(warnings).toEqual([]);
  });

  test('not for a tree with no nodes: the nodes are added', async () => {
    const { dataSourceApi, tree, batch } = await treeWithNodes([]);
    await batch(() => {
      dataSourceApi.insertDataArray([treeNode(50), treeNode(51)], {
        position: 'before',
        nodePath: [99],
        waitForNode: false,
      });
    });
    expect(tree()).toBe('50 51');
    expect(warnings).toEqual([]);
  });

  test('not in the production build', async () => {
    const { dataSourceApi, tree, batch } = await treeWithNodes();
    const g = globalThis as any;
    g.__DEV_CHECKS__ = false;
    try {
      await batch(() => {
        dataSourceApi.insertData(treeNode(50), {
          position: 'before',
          nodePath: [99],
          waitForNode: false,
        });
      });
    } finally {
      g.__DEV_CHECKS__ = true;
    }
    expect(tree()).toBe('1(10 11) 2 3');
    expect(warnings).toEqual([]);
  });
});

describe('PROP004: a prop that was removed in version 10', () => {
  test('names the replacement, once for each prop', async () => {
    const { rerender } = await renderGrid({
      data: rows([1, 2]),
      sortMode: 'remote',
      filterMode: 'local',
    });
    await rerender();

    expect(codes()).toEqual(['PROP004', 'PROP004']);
    expect(warnings[0]).toContain(
      '"sortMode" was removed in version 10, so <DataSource /> ignores it.',
    );
    expect(warnings[0]).toContain(
      'To sort on the server, use shouldReloadData={{ sortInfo: true }} on <DataSource /> instead',
    );
    expect(warnings[1]).toContain('"filterMode" was removed in version 10');
    expect(warnings[1]).toContain(
      'Remove it: the DataSource filters in the browser by default',
    );
    expect(warnings[0]).toContain(
      'https://infinite-table.com/docs/reference/error-codes#PROP004',
    );
  });

  test('on the table too, and not when it is undefined', async () => {
    await renderGrid(
      { data: rows([1]), sortMode: undefined },
      { groupMode: 'remote' },
    );
    expect(codes()).toEqual(['PROP004']);
    expect(warnings[0]).toContain(
      '"groupMode" was removed in version 10, so <InfiniteTable /> ignores it.',
    );
    expect(warnings[0]).toContain('shouldReloadData={{ groupBy: true }}');
  });
});

describe('DS003: lazyLoad with a batchSize, and no totalCount', () => {
  /** a data function that answers with `answer` */
  async function renderLazyGrid(
    props: Partial<DataSourceProps<Row>>,
    answer: (rows: Row[]) => unknown,
  ) {
    const calls: any[] = [];
    await renderGrid({
      ...props,
      data: ((params: any) => {
        calls.push(params);
        return Promise.resolve(answer(rows([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])));
      }) as any,
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    return calls;
  }

  test('a full batch without totalCount', async () => {
    const calls = await renderLazyGrid(
      { lazyLoad: { batchSize: 10 } },
      (data) => ({ data }),
    );
    expect(calls[0].lazyLoadBatchSize).toBe(10);
    expect(codes()).toEqual(['DS003']);
    expect(warnings[0]).toContain(
      'The response for the rows 0 to 9 has no "totalCount", so the grid takes 10, the number of rows in it, as the number of all the rows',
    );
    expect(warnings[0]).toContain('return { data: rows, totalCount: 1000 };');
  });

  test('an array, not { data, totalCount }', async () => {
    await renderLazyGrid({ lazyLoad: { batchSize: 5 } }, (data) =>
      data.slice(0, 5),
    );
    expect(codes()).toEqual(['DS003']);
    expect(warnings[0]).toContain(
      'The response for the rows 0 to 4 is an array',
    );
  });

  test('not with a totalCount', async () => {
    await renderLazyGrid({ lazyLoad: { batchSize: 10 } }, (data) => ({
      data,
      totalCount: 100,
    }));
    expect(warnings).toEqual([]);
  });

  test('not for a first batch with fewer rows than a batch: those are all of them', async () => {
    await renderLazyGrid({ lazyLoad: { batchSize: 50 } }, (data) => ({
      data,
    }));
    expect(warnings).toEqual([]);
  });

  test('not for array data, nor for a response with more rows than a batch', async () => {
    // all the rows are there
    await renderGrid({
      data: rows([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
      lazyLoad: { batchSize: 5 },
    });
    unmount?.();
    // a function that doesn't load batches: another mistake
    await renderLazyGrid({ lazyLoad: { batchSize: 5 } }, (data) => ({ data }));
    unmount?.();
    await renderLazyGrid({ lazyLoad: { batchSize: 5 } }, (data) => data);
    expect(warnings).toEqual([]);
  });

  test('not without a batchSize, nor without lazyLoad', async () => {
    await renderLazyGrid({ lazyLoad: true }, (data) => ({ data }));
    unmount?.();
    await renderLazyGrid({}, (data) => ({ data }));
    expect(warnings).toEqual([]);
  });

  test('a later batch without totalCount, or a group level', () => {
    const { checkLazyLoadTotalCount } =
      require('./lazyLoadChecks') as typeof import('./lazyLoadChecks');
    const check = (
      params: Partial<Parameters<typeof checkLazyLoadTotalCount>[0]>,
    ) =>
      checkLazyLoadTotalCount({
        dataSource: {},
        isArray: false,
        rowCount: 10,
        start: 0,
        batchSize: 10,
        groupKeys: undefined,
        debugId: undefined,
        ...params,
      });

    // the last batch, with fewer rows: the grid takes their number as the total
    check({ start: 20, rowCount: 4 });
    check({ start: 0, rowCount: 3, groupKeys: ['Rome'] });
    check({ start: 10, rowCount: 10, groupKeys: ['Paris'] });
    check({ start: 10, rowCount: 11 });

    expect(codes()).toEqual(['DS003', 'DS003']);
    expect(warnings[0]).toContain(
      'The response for the rows 20 to 29 has no "totalCount", so the grid takes 4, the number of rows in it, as the number of all the rows, and shows only 4 rows.',
    );
    expect(warnings[1]).toContain('the rows 10 to 19 of the group ["Paris"]');
  });
});

describe('FILTER001: a filter that is ignored', () => {
  const filter = (type: string, operator: string, value: unknown = 'x') => ({
    field: 'name' as const,
    filter: { type, operator, value },
  });

  test('an unknown filter type', async () => {
    await renderGrid({
      data: rows([1, 2]),
      defaultFilterValue: [filter('text', 'includes')],
    });
    expect(codes()).toEqual(['FILTER001']);
    expect(warnings[0]).toContain(
      'has a filter for "name" with the type "text", which isn\'t one of the "filterTypes" ("string", "number"), so the filter is ignored.',
    );
  });

  test('an operator that the filter type does not have', async () => {
    await renderGrid({
      data: rows([1, 2]),
      defaultFilterValue: [
        filter('string', 'contains'),
        { id: 'age', filter: { type: 'number', operator: 'gt', value: 2 } },
      ],
    });
    expect(codes()).toEqual(['FILTER001']);
    expect(warnings[0]).toContain(
      'with the operator "contains", which the filter type "string" doesn\'t have',
    );
    expect(warnings[0]).toContain(
      'The operators of "string" are "includes", "eq", "startsWith", "endsWith".',
    );
  });

  test('not for the filter types and operators of the DataSource, nor an empty filter', async () => {
    await renderGrid({
      data: rows([1, 2]),
      filterTypes: {
        text: {
          emptyValues: [''],
          defaultOperator: 'has',
          operators: [{ name: 'has', fn: () => true }],
        },
      },
      defaultFilterValue: [
        filter('text', 'has'),
        filter('string', 'includes'),
        // an empty value: it filters nothing yet
        filter('string', 'nope', ''),
      ],
    });
    expect(warnings).toEqual([]);
  });

  test('on the server, an unknown filter type is not sent, an operator is', async () => {
    const calls: any[] = [];
    await renderGrid({
      data: ((params: any) => {
        calls.push(params);
        return Promise.resolve(rows([1, 2]));
      }) as any,
      shouldReloadData: { filterValue: true },
      defaultFilterValue: [filter('text', 'has'), filter('string', 'like')],
    });
    expect(codes()).toEqual(['FILTER001']);
    expect(warnings[0]).toContain(
      'with the type "text", which isn\'t one of the "filterTypes" ("string", "number"), so the filter is left out of the "filterValue" that the "data" function gets.',
    );
    expect(calls[0].filterValue).toEqual([filter('string', 'like')]);
  });

  test('not on the server when no other item is left: the data function gets them all', async () => {
    const calls: any[] = [];
    await renderGrid({
      data: ((params: any) => {
        calls.push(params);
        return Promise.resolve(rows([1, 2]));
      }) as any,
      shouldReloadData: { filterValue: true },
      defaultFilterValue: [filter('text', 'has')],
    });
    expect(warnings).toEqual([]);
    expect(calls[0].filterValue).toEqual([filter('text', 'has')]);
  });

  test('not for a disabled filter', async () => {
    await renderGrid({
      data: rows([1, 2]),
      defaultFilterValue: [
        { ...filter('text', 'has'), disabled: true },
        { ...filter('string', 'contains'), disabled: true },
      ],
    });
    expect(warnings).toEqual([]);
  });

  test('not with a filterFunction, which handles the items itself', async () => {
    let calls = 0;
    await renderGrid({
      data: rows([1, 2]),
      filterFunction: ({ data, filterValue }) => {
        calls++;
        const item = filterValue.find(
          (item) => item.filter.operator === 'contains',
        );
        return item ? data.name.includes(item.filter.value) : true;
      },
      defaultFilterValue: [filter('string', 'contains', 'row')],
    });
    expect(calls).toBe(2);
    expect(warnings).toEqual([]);
  });

  test('not with a filterFunction that calls defaultFilterFunction for the items it does not handle', async () => {
    const { defaultFilterFunction } = modules;
    await renderGrid({
      data: rows([1, 2]),
      filterFunction: (param) => {
        const item = param.filterValue.find(
          (item) => item.filter.type === 'nameLength',
        );
        if (item && param.data.name.length !== item.filter.value) {
          return false;
        }
        return defaultFilterFunction(param);
      },
      defaultFilterValue: [filter('nameLength', 'eq', 5)],
    });
    expect(warnings).toEqual([]);
  });

  test('not with shouldReloadData and defaultFilterFunction: the data function gets the items as they are', async () => {
    const { defaultFilterFunction } = modules;
    const calls: any[] = [];
    await renderGrid({
      data: ((params: any) => {
        calls.push(params);
        return Promise.resolve(rows([1, 2]));
      }) as any,
      shouldReloadData: { filterValue: true },
      filterFunction: defaultFilterFunction,
      defaultFilterValue: [filter('text', 'has'), filter('string', 'like')],
    });
    expect(warnings).toEqual([]);
    expect(calls[0].filterValue).toEqual([
      filter('text', 'has'),
      filter('string', 'like'),
    ]);
  });

  test('in a tree, with the built-in filtering, not with a treeFilterFunction', async () => {
    const { TreeDataSource, TreeGrid } = modules;
    const root = createRoot(getContainer());
    unmount = () => act(() => root.unmount());
    const render = (props: Record<string, unknown>) =>
      act(async () => {
        root.render(
          <TreeDataSource<any>
            primaryKey="id"
            data={[{ id: 'a', name: 'a', children: [{ id: 1, name: 'b' }] }]}
            {...props}
          >
            <TreeGrid<any> columns={{ name: { field: 'name' } }} />
          </TreeDataSource>,
        );
      });

    await render({
      key: 'own',
      defaultFilterValue: [filter('string', 'contains')],
      treeFilterFunction: () => true,
    });
    expect(warnings).toEqual([]);

    await render({
      key: 'built-in',
      defaultFilterValue: [filter('string', 'contains')],
    });
    expect(codes()).toEqual(['FILTER001']);
    expect(warnings[0]).toContain('with the operator "contains"');
  });
});

describe('API005: a data change for a lazy-loaded DataSource', () => {
  const wait = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

  // batches of 10 rows, of 100: the rows after the first batch aren't loaded
  const lazyData = (params: any) => {
    const start = params.lazyLoadStartIndex ?? 0;
    const all = rows(Array.from({ length: 100 }, (_, index) => index + 1));
    return Promise.resolve({
      data: all.slice(start, start + (params.lazyLoadBatchSize ?? 100)),
      totalCount: all.length,
    });
  };

  const names = (dataSourceApi: any) =>
    dataSourceApi
      .getRowInfoArray()
      .slice(0, 3)
      .map((rowInfo: any) => rowInfo.data?.name)
      .join(',');

  async function renderLazyGrid(props: Partial<DataSourceProps<Row>>) {
    const { apis, onReady } = apiCatcher();
    await renderGrid(props, { onReady });
    await wait();
    return apis.dataSourceApi;
  }

  test('once for each data source, naming the method, and no row is added or removed', async () => {
    const dataSourceApi = await renderLazyGrid({
      data: lazyData as any,
      lazyLoad: { batchSize: 10 },
    });
    expect(names(dataSourceApi)).toBe('row 0,row 1,row 2');

    await act(async () => {
      await dataSourceApi.removeDataByPrimaryKey(2);
      await dataSourceApi.insertData(
        { id: 200, name: 'inserted' },
        { position: 'before', primaryKey: 1 },
      );
    });
    await wait();

    // what the warning says
    expect(names(dataSourceApi)).toBe('row 0,row 1,row 2');
    expect(codes()).toEqual(['API005']);
    expect(warnings[0]).toContain(
      '"removeDataByPrimaryKey" was called for a lazy-loaded DataSource, so no row changed',
    );
    expect(warnings[0]).toContain(
      'Only updateData and updateDataArray change rows',
    );
    expect(warnings[0]).toContain('give "refetchKey" a new value');
  });

  const row = { id: 300, name: 'new' };
  // a test each: the warnings of a code stop after a few
  test.each<[string, (dataSourceApi: any) => Promise<unknown>]>([
    ['addData', (api) => api.addData(row)],
    ['addDataArray', (api) => api.addDataArray([row])],
    [
      'insertData',
      (api) => api.insertData(row, { position: 'before', primaryKey: 1 }),
    ],
    [
      'insertDataArray',
      (api) => api.insertDataArray([row], { position: 'after', primaryKey: 1 }),
    ],
    ['removeData', (api) => api.removeData({ id: 1 })],
    ['removeDataArray', (api) => api.removeDataArray([{ id: 1 }])],
    ['removeDataByPrimaryKey', (api) => api.removeDataByPrimaryKey(1)],
    [
      'removeDataArrayByPrimaryKeys',
      (api) => api.removeDataArrayByPrimaryKeys([1]),
    ],
    ['replaceAllData', (api) => api.replaceAllData([row])],
    ['clearAllData', (api) => api.clearAllData()],
  ])(
    'for %s, which adds, inserts, removes or replaces rows',
    async (method, call) => {
      const dataSourceApi = await renderLazyGrid({
        data: lazyData as any,
        lazyLoad: { batchSize: 10 },
      });
      await act(async () => {
        try {
          // addData and addDataArray can fail: the last row isn't loaded
          await call(dataSourceApi);
        } catch {}
      });
      await wait();

      expect(codes()).toEqual(['API005']);
      expect(warnings[0]).toContain(`"${method}" was called`);
      expect(warnings[0]).toContain(
        'the DataSource api does not add, insert or remove rows',
      );
      expect(names(dataSourceApi)).toBe('row 0,row 1,row 2');
    },
  );

  test('not for updateData and updateDataArray, which change the loaded rows', async () => {
    const dataSourceApi = await renderLazyGrid({
      data: lazyData as any,
      lazyLoad: { batchSize: 10 },
    });

    await act(async () => {
      await dataSourceApi.updateData({ id: 1, name: 'changed' });
      await dataSourceApi.updateDataArray([{ id: 3, name: 'changed too' }]);
    });
    await wait();

    expect(names(dataSourceApi)).toBe('changed,row 1,changed too');
    expect(warnings).toEqual([]);
  });

  test('in a tree, for updateData too', async () => {
    const dataSourceApi = await renderLazyGrid({
      data: lazyData as any,
      lazyLoad: true,
      nodesKey: 'children',
    } as any);

    await act(async () => {
      await dataSourceApi.updateData({ id: 1, name: 'changed' });
    });
    await wait();

    expect(names(dataSourceApi)).toBe('row 0,row 1,row 2');
    expect(codes()).toEqual(['API005']);
    expect(warnings[0]).toContain(
      '"updateData" was called for a lazy-loaded tree, so no node changed',
    );
  });

  test('before a method reads a row that is not loaded', async () => {
    const dataSourceApi = await renderLazyGrid({
      data: lazyData as any,
      lazyLoad: { batchSize: 10 },
    });

    // addData reads the last row, which isn't loaded: it can fail, as it
    // did before this check. The warning comes first.
    await act(async () => {
      try {
        await dataSourceApi.addData({ id: 300, name: 'added' });
      } catch {}
    });

    expect(codes()).toEqual(['API005']);
    expect(warnings[0]).toContain('"addData" was called');
  });

  test('with an array as data', async () => {
    const dataSourceApi = await renderLazyGrid({
      data: rows([1, 2, 3]),
      lazyLoad: { batchSize: 10 },
    });
    await act(async () => {
      await dataSourceApi.replaceAllData(rows([4]));
    });
    await wait();

    expect(names(dataSourceApi)).toBe('row 0,row 1,row 2');
    expect(codes()).toEqual(['API005']);
    expect(warnings[0]).toContain('"replaceAllData" was called');
    expect(warnings[0]).toContain('Pass a new array as "data" instead.');
  });

  test('with lazyLoad without a batchSize', async () => {
    const dataSourceApi = await renderLazyGrid({
      data: lazyData as any,
      lazyLoad: true,
    });
    await act(async () => {
      await dataSourceApi.updateDataArray([{ id: 1, name: 'changed' }]);
      await dataSourceApi.removeDataArray([{ id: 2 }]);
    });
    await wait();

    expect(names(dataSourceApi)).toBe('changed,row 1,row 2');
    expect(codes()).toEqual(['API005']);
    expect(warnings[0]).toContain('"removeDataArray" was called');
  });

  test('not without lazyLoad', async () => {
    const { apis, onReady } = apiCatcher();
    await renderGrid({ data: rows([1, 2, 3]) }, { onReady });
    await act(async () => {
      await apis.dataSourceApi.updateData({ id: 1, name: 'changed' });
      await apis.dataSourceApi.removeDataByPrimaryKey(2);
      await apis.dataSourceApi.addData({ id: 4, name: 'added' });
    });
    await wait();
    // the rows are named by their index: id 3 is "row 2"
    expect(names(apis.dataSourceApi)).toBe('changed,row 2,added');
    expect(warnings).toEqual([]);
  });
});
