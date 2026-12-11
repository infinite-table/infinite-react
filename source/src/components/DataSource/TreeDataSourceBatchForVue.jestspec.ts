/**
 * @jest-environment jsdom
 *
 * Changes made with the DataSource api to tree data before the batch is
 * committed, in Vue, as in TreeDataSourceBatch.jestspec.tsx (React).
 */
import { createApp, defineComponent, h, nextTick } from 'vue';
import type { App } from 'vue';

import { TreeDataSource } from '../TreeGrid/TreeGridForVue.vue';
import { useDataSourceContext } from './DataSourceForVue.vue';
import type { DataSourceContextValueForVue } from './DataSourceForVue.vue';
import type { DataSourceApi } from './types';
import type { DataSourceMutation } from './DataSourceCache';
import type { DeepMap } from '../../utils/DeepMap';

type Node = {
  id: number;
  name: string;
  children?: Node[];
};

const node = (id: number, children?: Node[], name = `n${id}`): Node =>
  children ? { id, name, children } : { id, name };

// 1 (10, 11 (110, 111)), 2 (20), 3
const tree = () => [
  node(1, [node(10), node(11, [node(110), node(111)])]),
  node(2, [node(20)]),
  node(3),
];

// the tree as a string: the ids, with the children of a node in brackets and
// the name when it is not n<id>
function show(nodes: Node[] | null | undefined): string {
  return (nodes || [])
    .map((item) => {
      const name = item.name === `n${item.id}` ? '' : `:${item.name}`;
      return item.children
        ? `${item.id}${name}(${show(item.children)})`
        : `${item.id}${name}`;
    })
    .join(' ');
}

async function flush(times = 4) {
  for (let i = 0; i < times; i++) {
    await nextTick();
    await Promise.resolve();
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  await nextTick();
}

async function mountTree(data: Node[], props?: object) {
  let context: DataSourceContextValueForVue<Node> | null = null;

  const Child = defineComponent({
    setup() {
      context = useDataSourceContext<Node>();
      return () =>
        h(
          'div',
          null,
          context!.state.value.dataArray.map((rowInfo) =>
            h('div', { 'data-row': rowInfo.id }, rowInfo.data?.name ?? ''),
          ),
        );
    },
  });

  const Root = defineComponent({
    setup() {
      return () =>
        h(TreeDataSource, { primaryKey: 'id', data, ...props } as any, {
          default: () => h(Child),
        });
    },
  });

  const container = document.createElement('div');
  document.body.appendChild(container);
  const app: App = createApp(Root);
  app.config.warnHandler = () => {};
  app.mount(container);
  await flush();

  const api = () => context!.dataSourceApi as DataSourceApi<Node>;

  return {
    api,
    tree: () => show(api().getOriginalDataArray() as Node[]),
    // the ids of the rows shown, in order
    rows: () =>
      Array.from(container.querySelectorAll('[data-row]')).map((el) =>
        Number(el.getAttribute('data-row')),
      ),
    unmount() {
      app.unmount();
      container.remove();
    },
  };
}

// the ids of the nodes of the tree, in the order they are shown
function ids(nodes: Node[] | null | undefined): number[] {
  return (nodes || []).flatMap((item) => [item.id, ...ids(item.children)]);
}

type Change = (api: DataSourceApi<Node>) => Promise<any> | void;

// [what, the changes, the tree after], in one batch and one change at a time
const changesInOneBatch: [string, Change[], string][] = [
  [
    'two inserts before the same node',
    [
      (api) => api.insertData(node(5), { position: 'before', nodePath: [3] }),
      (api) => api.insertData(node(6), { position: 'before', primaryKey: 3 }),
    ],
    '1(10 11(110 111)) 2(20) 5 6 3',
  ],
  [
    'an insert before a node, then its removal',
    [
      (api) => api.insertData(node(5), { position: 'before', nodePath: [2] }),
      (api) => api.removeDataByNodePath([2]),
    ],
    '1(10 11(110 111)) 5 3',
  ],
  [
    'two inserts before the first top-level node',
    [
      (api) => api.insertData(node(5), { position: 'before', nodePath: [1] }),
      (api) => api.insertData(node(6), { position: 'before', nodePath: [1] }),
    ],
    '5 6 1(10 11(110 111)) 2(20) 3',
  ],
  [
    'two inserts before the same child',
    [
      (api) =>
        api.insertData(node(5), { position: 'before', nodePath: [1, 11] }),
      (api) =>
        api.insertData(node(6), { position: 'before', nodePath: [1, 11] }),
    ],
    '1(10 5 6 11(110 111)) 2(20) 3',
  ],
  [
    'a node added and updated by primary key',
    [
      (api) => api.addData(node(5)),
      (api) => api.updateData({ id: 5, name: 'five' }),
    ],
    '1(10 11(110 111)) 2(20) 3 5:five',
  ],
  [
    'a replace-all, then a node inserted before one of the new data',
    [
      (api) => api.replaceAllData([node(7), node(8)]),
      (api) => api.insertData(node(9), { position: 'before', primaryKey: 8 }),
    ],
    '7 9 8',
  ],
  [
    'a node given another primary key, then updated by its new node path',
    [
      (api) => api.updateDataByNodePath({ id: 33 }, [3]),
      (api) =>
        api.updateDataByNodePath({ name: 'x' }, [33], { waitForNode: false }),
    ],
    '1(10 11(110 111)) 2(20) 33:x',
  ],
  [
    'a node given another primary key, then a child removed by its new node path and a node inserted after it by primary key',
    [
      (api) => api.updateDataByNodePath({ id: 22 }, [2]),
      (api) => api.removeDataByNodePath([22, 20]),
      (api) => api.insertData(node(6), { position: 'after', primaryKey: 22 }),
    ],
    '1(10 11(110 111)) 22:n2() 6 3',
  ],
];

describe('Vue TreeDataSource, changes in one batch', () => {
  test.each(changesInOneBatch)('%s', async (_, changes, expected) => {
    const harness = await mountTree(tree());
    const api = harness.api();

    let result: Promise<any> | void = undefined;
    changes.forEach((change) => {
      result = change(api);
    });
    await result;
    await flush();

    expect(harness.tree()).toEqual(expected);
    expect(harness.rows()).toEqual(ids(api.getOriginalDataArray()));

    harness.unmount();
  });

  test.each(changesInOneBatch)(
    '%s, one change at a time',
    async (_, changes, expected) => {
      const harness = await mountTree(tree());
      const api = harness.api();

      for (const change of changes) {
        await change(api);
        await flush();
      }

      expect(harness.tree()).toEqual(expected);
      expect(harness.rows()).toEqual(ids(api.getOriginalDataArray()));

      harness.unmount();
    },
  );

  test('an insert does not change the node path it is given', async () => {
    const harness = await mountTree(tree());
    const api = harness.api();

    const nodePath = [1, 10];
    await api.insertDataArray([node(5), node(6)], {
      position: 'after',
      nodePath,
    });
    await flush();

    expect(nodePath).toEqual([1, 10]);
    expect(harness.tree()).toEqual('1(10 5 6 11(110 111)) 2(20) 3');

    harness.unmount();
  });

  test('replaceAllData gives the nodes in the order they are given', async () => {
    const harness = await mountTree(tree());
    const api = harness.api();

    // with the last top-level node (3) not the last of them: it showed 1 4 2 3
    await api.replaceAllData([node(1), node(2), node(3), node(4)]);
    await flush();

    expect(harness.tree()).toEqual('1 2 3 4');
    expect(harness.rows()).toEqual([1, 2, 3, 4]);

    harness.unmount();
  });
});

type TreeMutations = DeepMap<any, DataSourceMutation<Node>[]>;

// what onTreeDataMutations reports, one string for each mutation, as in
// TreeDataSourceBatch.jestspec.tsx
function reported(treeMutations: TreeMutations): string[] {
  const result: string[] = [];
  for (const list of treeMutations.values()) {
    list.forEach((mutation) => {
      const metadata =
        mutation.metadata === undefined ? '' : ` ${mutation.metadata}`;
      const nodePath =
        'nodePath' in mutation ? mutation.nodePath?.join('/') : undefined;
      switch (mutation.type) {
        case 'insert':
          result.push(
            `insert ${show([mutation.data])} ${
              mutation.position
            } ${nodePath}${metadata}`,
          );
          break;
        case 'update':
          result.push(`update ${nodePath} ${JSON.stringify(mutation.data)}`);
          break;
        default:
          result.push(`${mutation.type} ${nodePath ?? ''}`.trim());
      }
    });
  }
  return result;
}

async function mountTreeWithReports(data: Node[]) {
  const reports: TreeMutations[] = [];
  const harness = await mountTree(data, {
    onTreeDataMutations: ({
      treeMutations,
    }: {
      treeMutations: TreeMutations;
    }) => {
      reports.push(treeMutations);
    },
  });
  return { ...harness, reported: () => reports.flatMap(reported) };
}

describe('Vue TreeDataSource, onTreeDataMutations for changes in one batch', () => {
  test('a node added and removed in the same batch is not reported', async () => {
    const harness = await mountTreeWithReports(tree());
    const api = harness.api();

    api.addData(node(5));
    api.addData(node(6, [node(60)]));
    api.removeDataByPrimaryKey(5);
    api.removeDataByNodePath([6]);
    await api.updateDataByNodePath({ name: 'three' }, [3]);
    await flush();

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3:three');
    expect(harness.reported()).toEqual(['update 3 {"name":"three"}']);

    harness.unmount();
  });

  test('a change to a node added in the same batch, or under it, is reported in its insert', async () => {
    const harness = await mountTreeWithReports(tree());
    const api = harness.api();

    api.addData(node(5));
    api.updateData({ id: 5, name: 'five' });
    api.addData(node(6, [node(60)]));
    api.updateDataByNodePath({ name: 'sixty' }, [6, 60], {
      waitForNode: false,
    });
    await api.insertData(node(61), {
      position: 'after',
      nodePath: [6, 60],
      waitForNode: false,
    });
    await flush();

    expect(harness.tree()).toEqual(
      '1(10 11(110 111)) 2(20) 3 5:five 6(60:sixty 61)',
    );
    expect(harness.reported()).toEqual([
      'insert 5:five after 3',
      'insert 6(60:sixty 61) after 3',
    ]);

    harness.unmount();
  });

  test('nodes inserted next to a node added and removed in the same batch are reported in its place', async () => {
    const harness = await mountTreeWithReports(tree());
    const api = harness.api();

    api.insertData(node(5), { position: 'after', nodePath: [1, 10] });
    api.insertData(node(6), { position: 'before', primaryKey: 5 });
    api.insertData(node(7), {
      position: 'after',
      nodePath: [1, 5],
      waitForNode: false,
    });
    await api.removeDataByPrimaryKey(5);
    await flush();

    expect(harness.tree()).toEqual('1(10 6 7 11(110 111)) 2(20) 3');
    expect(harness.reported()).toEqual([
      'insert 6 after 1/10',
      'insert 7 after 1/6',
    ]);

    harness.unmount();
  });
});
