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
  const props = {
    primaryKey: 'id',
    data: [],
    ...dataSourceProps,
  } as DataSourceProps<Row>;
  const render = () =>
    act(async () => {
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
