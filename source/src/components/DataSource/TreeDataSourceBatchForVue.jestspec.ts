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

async function mountTree(data: Node[]) {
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
        h(TreeDataSource, { primaryKey: 'id', data } as any, {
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
