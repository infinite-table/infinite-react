/**
 * @jest-environment jsdom
 *
 * Changes made with the DataSource api to tree data before the batch is
 * committed. Vue: TreeDataSourceBatchForVue.jestspec.ts.
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { TreeDataSource, type TreeDataSourceProps } from '../TreeGrid';
import type { DataSourceApi } from './types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// a spy on console is restored after a test that fails, too
afterEach(() => {
  jest.restoreAllMocks();
});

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

/**
 * The tree as a string: the ids, with the children of a node in brackets and
 * the name when it is not n<id>.
 */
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

async function renderTree(
  data: Node[],
  props?: Partial<TreeDataSourceProps<Node>>,
) {
  let api: DataSourceApi<Node> | null = null;
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <TreeDataSource<Node>
        primaryKey="id"
        data={data}
        {...props}
        onReady={(dataSourceApi) => {
          api = dataSourceApi;
        }}
      >
        {(state) =>
          state.dataArray.map((rowInfo) => (
            <div key={rowInfo.id} data-row={rowInfo.id}>
              {rowInfo.data?.name}
            </div>
          ))
        }
      </TreeDataSource>,
    );
  });

  return {
    getApi: () => api!,
    // waits for the batch to be committed and rendered
    commit: (fn: () => Promise<any> | void) =>
      act(async () => {
        await fn();
        await new Promise((resolve) => setTimeout(resolve, 20));
      }),
    tree: () => show(api!.getOriginalDataArray() as Node[]),
    // the rows shown, the nodes found by path and the tree agree
    checkRows() {
      const paths: string[] = [];
      const visit = (nodes: Node[] | undefined, parentPath: number[]) => {
        (nodes || []).forEach((item) => {
          const path = [...parentPath, item.id];
          paths.push(path.join('/'));
          expect(api!.getDataByNodePath(path)).toBe(item);
          visit(item.children, path);
        });
      };
      visit(api!.getOriginalDataArray() as Node[], []);
      expect(
        api!
          .getRowInfoArray()
          .map((rowInfo) => (rowInfo as any).nodePath.join('/')),
      ).toEqual(paths);
      expect(
        Array.from(container.querySelectorAll('[data-row]')).map((el) =>
          el.getAttribute('data-row'),
        ),
      ).toEqual(paths.map((path) => path.split('/').pop()));
    },
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

type Change = (api: DataSourceApi<Node>) => Promise<any> | void;

// [what, the changes, in one batch, the tree after]
// The tree is the one each change gives when committed on its own.
const changesInOneBatch: [string, Change[], string][] = [
  [
    'two inserts before the same node',
    [
      (api) => api.insertData(node(5), { position: 'before', nodePath: [3] }),
      (api) => api.insertData(node(6), { position: 'before', nodePath: [3] }),
    ],
    '1(10 11(110 111)) 2(20) 5 6 3',
  ],
  [
    'two inserts before the same node, by primary key',
    [
      (api) => api.insertData(node(5), { position: 'before', primaryKey: 3 }),
      (api) => api.insertData(node(6), { position: 'before', primaryKey: 3 }),
    ],
    '1(10 11(110 111)) 2(20) 5 6 3',
  ],
  [
    'an insert before a node by node path, then one by primary key',
    [
      (api) => api.insertData(node(5), { position: 'before', nodePath: [3] }),
      (api) => api.insertData(node(6), { position: 'before', primaryKey: 3 }),
    ],
    '1(10 11(110 111)) 2(20) 5 6 3',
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
    'two inserts after the same node',
    [
      (api) => api.insertData(node(5), { position: 'after', nodePath: [1] }),
      (api) => api.insertData(node(6), { position: 'after', nodePath: [1] }),
    ],
    '1(10 11(110 111)) 6 5 2(20) 3',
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
    'an insert after a node, then its removal by primary key',
    [
      (api) => api.insertData(node(5), { position: 'after', nodePath: [2] }),
      (api) => api.removeDataByPrimaryKey(2),
    ],
    '1(10 11(110 111)) 5 3',
  ],
  [
    'two inserts at the start and two at the end',
    [
      (api) => api.insertData(node(5), { position: 'start' }),
      (api) => api.insertData(node(6), { position: 'start' }),
      (api) => api.addData(node(7)),
      (api) => api.insertData(node(8), { position: 'end' }),
    ],
    '6 5 1(10 11(110 111)) 2(20) 3 7 8',
  ],
  [
    'an insert at the start after the first node is removed',
    [
      (api) => api.removeDataByNodePath([1]),
      (api) => api.insertData(node(5), { position: 'start' }),
    ],
    '5 2(20) 3',
  ],
  [
    'two inserts before the same child',
    [
      (api) =>
        api.insertData(node(5), { position: 'before', nodePath: [1, 11] }),
      (api) =>
        api.insertDataArray([node(6), node(7)], {
          position: 'before',
          nodePath: [1, 11],
        }),
    ],
    '1(10 5 6 7 11(110 111)) 2(20) 3',
  ],
  [
    'inserts at the start and the end of the children of a node',
    [
      (api) => api.insertData(node(5), { position: 'start', nodePath: [1] }),
      (api) => api.insertData(node(6), { position: 'start', nodePath: [1] }),
      (api) => api.insertData(node(7), { position: 'end', nodePath: [1] }),
      (api) =>
        api.insertData(node(8), { position: 'end', nodePath: [1, 11, 111] }),
    ],
    '1(6 5 10 11(110 111(8)) 7) 2(20) 3',
  ],
  [
    'an insert into the children of a node, then one before it',
    [
      (api) => api.insertData(node(5), { position: 'end', nodePath: [2] }),
      (api) =>
        api.insertData(node(6), {
          position: 'before',
          nodePath: [2, 5],
          waitForNode: false,
        }),
      (api) => api.insertData(node(7), { position: 'before', primaryKey: 5 }),
    ],
    '1(10 11(110 111)) 2(20 6 7 5) 3',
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
    'a node added and updated by node path',
    [
      (api) => api.addData(node(5)),
      (api) =>
        api.updateDataByNodePath({ name: 'five' }, [5], { waitForNode: false }),
    ],
    '1(10 11(110 111)) 2(20) 3 5:five',
  ],
  [
    'a node added with children, and a child updated by primary key',
    [
      (api) => api.addData(node(5, [node(50), node(51)])),
      (api) => api.updateDataArray([{ id: 51, name: 'x' }]),
    ],
    '1(10 11(110 111)) 2(20) 3 5(50 51:x)',
  ],
  [
    'a node added, and a node inserted after it by primary key',
    [
      (api) => api.addData(node(5)),
      (api) => api.insertData(node(6), { position: 'after', primaryKey: 5 }),
      (api) => api.insertData(node(7), { position: 'after', primaryKey: 5 }),
    ],
    '1(10 11(110 111)) 2(20) 3 5 7 6',
  ],
  [
    'a parent with inserted children removed',
    [
      (api) => api.insertData(node(5), { position: 'end', nodePath: [1] }),
      (api) =>
        api.insertData(node(6), { position: 'after', nodePath: [1, 11, 110] }),
      (api) => api.removeDataByNodePath([1]),
    ],
    '2(20) 3',
  ],
  [
    'a child removed, then its parent updated',
    [
      (api) => api.removeDataByNodePath([1, 11, 110]),
      (api) => api.updateDataByNodePath({ name: 'eleven' }, [1, 11]),
    ],
    '1(10 11:eleven(111)) 2(20) 3',
  ],
  [
    'the children of a node replaced, then a node inserted after a new child',
    [
      (api) => api.updateDataByNodePath({ children: [node(30)] }, [3]),
      (api) =>
        api.insertData(node(31), {
          position: 'after',
          nodePath: [3, 30],
          waitForNode: false,
        }),
    ],
    '1(10 11(110 111)) 2(20) 3(30 31)',
  ],
  [
    'a function that updates the children gets the ones inserted before it',
    [
      (api) => api.insertData(node(5), { position: 'end', nodePath: [1] }),
      (api) => api.updateDataByNodePath({ name: 'x' }, [1, 10]),
      (api) =>
        api.updateChildrenByNodePath(
          (children) => (children ? children.slice().reverse() : children),
          [1],
        ),
    ],
    '1(5 11(110 111) 10:x) 2(20) 3',
  ],
  [
    'the children of a node removed, then a node inserted into them',
    [
      (api) => api.updateChildrenByNodePath(undefined, [2]),
      (api) =>
        api.insertData(node(5), {
          position: 'before',
          nodePath: [2, 20],
          waitForNode: false,
        }),
      (api) => api.insertData(node(6), { position: 'end', nodePath: [2] }),
    ],
    '1(10 11(110 111)) 2(6) 3',
  ],
  [
    'a replace-all, then a node added',
    [
      (api) => api.replaceAllData([node(7), node(8)]),
      (api) => api.addData(node(9)),
    ],
    '7 8 9',
  ],
  [
    'a replace-all, then a node of the new data updated by node path',
    [
      (api) => api.replaceAllData([node(1, [node(10, [], 'ten')]), node(8)]),
      (api) => api.updateDataByNodePath({ name: 'TEN' }, [1, 10]),
    ],
    '1(10:TEN()) 8',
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
    'a replace-all with a node of the data, then that node removed by primary key',
    [
      (api) => api.replaceAllData([node(7), node(3), node(8)]),
      (api) => api.removeDataByPrimaryKey(3),
    ],
    '7 8',
  ],
  [
    'all data cleared, then nodes added',
    [
      (api) => api.clearAllData(),
      (api) => api.addData(node(5)),
      (api) => api.insertData(node(6), { position: 'start' }),
    ],
    '6 5',
  ],
  [
    'a node added, and removed with removeData',
    [(api) => api.addData(node(5)), (api) => api.removeData(node(5))],
    '1(10 11(110 111)) 2(20) 3',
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
    'a node given another primary key, then updated by it',
    [
      (api) => api.updateDataByNodePath({ id: 33 }, [3]),
      (api) => api.updateData({ id: 33, name: 'x' }),
    ],
    '1(10 11(110 111)) 2(20) 33:x',
  ],
  [
    'a node given another primary key, then nodes inserted after it by it and by its new node path',
    [
      (api) => api.updateDataByNodePath({ id: 33 }, [3]),
      (api) => api.insertData(node(6), { position: 'after', primaryKey: 33 }),
      (api) =>
        api.insertData(node(5), {
          position: 'after',
          nodePath: [33],
          waitForNode: false,
        }),
    ],
    '1(10 11(110 111)) 2(20) 33:n3 5 6',
  ],
  [
    'a node given another primary key, then a child removed by its new node path',
    [
      (api) => api.updateDataByNodePath({ id: 22 }, [2]),
      (api) => api.removeDataByNodePath([22, 20]),
    ],
    '1(10 11(110 111)) 22:n2() 3',
  ],
  [
    'a node given another primary key, then a child updated and a node inserted after it by primary key',
    [
      (api) => api.updateDataByNodePath({ id: 22 }, [2]),
      (api) => api.updateData({ id: 20, name: 'x' }),
      (api) => api.insertData(node(6), { position: 'after', primaryKey: 20 }),
    ],
    '1(10 11(110 111)) 22:n2(20:x 6) 3',
  ],
  [
    'a node given another primary key, then changes by the one it had, which find nothing',
    [
      (api) => api.updateDataByNodePath({ id: 22 }, [2]),
      (api) => api.updateData({ id: 2, name: 'x' }),
      (api) => api.removeDataByPrimaryKey(2),
    ],
    '1(10 11(110 111)) 22:n2(20) 3',
  ],
  [
    'a node added and given another primary key, then removed by the new one',
    [
      (api) => api.addData(node(6)),
      (api) => api.updateDataByNodePath({ id: 7 }, [6], { waitForNode: false }),
      (api) => api.removeDataByNodePath([7]),
    ],
    '1(10 11(110 111)) 2(20) 3',
  ],
];

// [what, the changes, the tree after: in one batch, one at a time]. In a
// batch, a node removed keeps its place until the batch is committed: a node
// inserted next to it takes its place. One at a time, it is not added, as the
// node it is inserted next to is not there.
const nextToARemovedNode: [string, Change[], string, string][] = [
  [
    'a node removed, then a node inserted before it',
    [
      (api) => api.removeDataByNodePath([2]),
      (api) =>
        api.insertData(node(5), {
          position: 'before',
          nodePath: [2],
          waitForNode: false,
        }),
    ],
    '1(10 11(110 111)) 5 3',
    '1(10 11(110 111)) 3',
  ],
  [
    'a child removed, then nodes inserted before and after it',
    [
      (api) => api.removeDataByPrimaryKey(110),
      (api) =>
        api.insertData(node(5), {
          position: 'after',
          nodePath: [1, 11, 110],
          waitForNode: false,
        }),
      (api) => api.insertData(node(6), { position: 'before', primaryKey: 110 }),
    ],
    '1(10 11(6 5 111)) 2(20) 3',
    '1(10 11(111)) 2(20) 3',
  ],
  [
    'a node added and removed, then a node inserted after it',
    [
      (api) => api.addData(node(5)),
      (api) => api.removeDataByPrimaryKey(5),
      (api) => api.insertData(node(6), { position: 'after', primaryKey: 5 }),
    ],
    '1(10 11(110 111)) 2(20) 3 6',
    '1(10 11(110 111)) 2(20) 3',
  ],
];

describe('React TreeDataSource, changes in one batch', () => {
  test.each(changesInOneBatch)('%s', async (_, changes, expected) => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      let result: Promise<any> | void = undefined;
      changes.forEach((change) => {
        result = change(api);
      });
      return result;
    });

    expect(harness.tree()).toEqual(expected);
    harness.checkRows();

    harness.unmount();
  });

  // the trees above are the ones each change gives when committed alone
  test.each(changesInOneBatch)(
    '%s, one change at a time',
    async (_, changes, expected) => {
      const harness = await renderTree(tree());
      const api = harness.getApi();

      for (const change of changes) {
        await harness.commit(() => change(api));
      }

      expect(harness.tree()).toEqual(expected);
      harness.checkRows();

      harness.unmount();
    },
  );

  test.each(nextToARemovedNode)(
    '%s, in one batch',
    async (_, changes, expected) => {
      const harness = await renderTree(tree());
      const api = harness.getApi();

      await harness.commit(() => {
        let result: Promise<any> | void = undefined;
        changes.forEach((change) => {
          result = change(api);
        });
        return result;
      });

      expect(harness.tree()).toEqual(expected);
      harness.checkRows();

      harness.unmount();
    },
  );

  test.each(nextToARemovedNode)(
    '%s, one change at a time',
    async (_, changes, __, expected) => {
      const harness = await renderTree(tree());
      const api = harness.getApi();

      for (const change of changes) {
        await harness.commit(() => change(api));
      }

      expect(harness.tree()).toEqual(expected);

      harness.unmount();
    },
  );

  test('a change by node path to a node added in the same batch waits for it', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    // as in 12.1.0: the node is not there until the batch is committed, so
    // the changes to it wait for it and are made in a batch of their own.
    // Their promises are not awaited here: inside act, React renders the
    // batch only at the end
    await harness.commit(() => {
      api.addData(node(5));
      api.insertData(node(50), { position: 'end', nodePath: [5] });
      api.insertData(node(51), { position: 'start', nodePath: [5] });
    });
    await harness.commit(() => undefined);

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3 5(51 50)');
    harness.checkRows();

    harness.unmount();
  });

  test('an update by primary key of a node added in the same batch does not warn', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await harness.commit(() => {
      api.addData(node(5));
      return api.updateData({ id: 5, name: 'five' });
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3 5:five');
    // no "getDataByNodePath: no data found" for the node added in the batch
    expect(warn).not.toHaveBeenCalled();

    warn.mockRestore();
    harness.unmount();
  });

  test('changes by node path to nodes added in the same batch do not warn', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await harness.commit(() => {
      api.addData(node(5, [node(50)]));
      api.addData(node(6));
      api.updateDataByNodePath({ name: 'five' }, [5], { waitForNode: false });
      api.updateDataByNodePath({ name: 'fifty' }, [5, 50], {
        waitForNode: false,
      });
      api.updateDataByNodePath({ children: [node(30)] }, [3]);
      api.updateDataByNodePath({ name: 'thirty' }, [3, 30], {
        waitForNode: false,
      });
      return api.removeDataByNodePath([6]);
    });

    expect(harness.tree()).toEqual(
      '1(10 11(110 111)) 2(20) 3(30:thirty) 5:five(50:fifty)',
    );
    harness.checkRows();

    await harness.commit(() => {
      api.replaceAllData([node(7, [node(70)]), node(8)]);
      api.updateDataByNodePath({ name: 'seventy' }, [7, 70], {
        waitForNode: false,
      });
      return api.removeDataByNodePath([8]);
    });

    expect(harness.tree()).toEqual('7(70:seventy)');
    harness.checkRows();

    // the changes were made: no "getDataByNodePath: no data found"
    expect(warn).not.toHaveBeenCalled();

    warn.mockRestore();
    harness.unmount();
  });

  test('a change by node path to a node that is not there warns', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await harness.commit(() => {
      api.addData(node(5));
      api.updateDataByNodePath({ name: 'x' }, [99], { waitForNode: false });
      return api.removeDataByNodePath([1, 99]);
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3 5');
    expect(warn.mock.calls).toEqual([
      ['getDataByNodePath: no data found for nodePath: "99"'],
      ['getDataByNodePath: no data found for nodePath: "1 / 99"'],
    ]);

    warn.mockRestore();
    harness.unmount();
  });
});

describe('React TreeDataSource, one change', () => {
  test('an insert does not change the node path it is given', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    const nodePath = [1, 10];
    await harness.commit(() =>
      api.insertDataArray([node(5), node(6)], {
        position: 'after',
        nodePath,
      }),
    );
    expect(nodePath).toEqual([1, 10]);
    expect(harness.tree()).toEqual('1(10 5 6 11(110 111)) 2(20) 3');

    // a frozen node path: it threw and the insert was lost
    await harness.commit(() =>
      api.insertDataArray([node(7), node(8)], {
        position: 'before',
        nodePath: Object.freeze([1, 11]) as any as number[],
      }),
    );
    expect(harness.tree()).toEqual('1(10 5 6 7 8 11(110 111)) 2(20) 3');
    harness.checkRows();

    harness.unmount();
  });

  test('an insert next to a primary key does not change the path of that node', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    const rowInfo = api.getRowInfoByPrimaryKey(10) as any;
    await act(async () => {
      api.insertDataArray([node(5), node(6)], {
        position: 'after',
        primaryKey: 10,
      });
      api.flush();
      // before the batch is rendered
      expect(rowInfo.nodePath).toEqual([1, 10]);
      expect(api.getNodePathById(10)).toEqual([1, 10]);
    });
    await harness.commit(() => undefined);

    expect(harness.tree()).toEqual('1(10 5 6 11(110 111)) 2(20) 3');

    harness.unmount();
  });

  test('a change by primary key to a node that is filtered out is made', async () => {
    // 110 and 3 are filtered out
    const harness = await renderTree(tree(), {
      treeFilterFunction: ({ data, isLeafNode, filterTreeNode }) =>
        isLeafNode ? data.id !== 110 && data.id !== 3 : filterTreeNode(data),
    });
    const api = harness.getApi();
    const rows = () =>
      api.getRowInfoArray().map((rowInfo) => rowInfo.id as number);

    expect(rows()).toEqual([1, 10, 11, 111, 2, 20]);

    // each of these did nothing
    await harness.commit(() => api.updateData({ id: 3, name: 'three' }));
    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3:three');

    await harness.commit(() =>
      api.insertData(node(5), { position: 'after', primaryKey: 110 }),
    );
    expect(harness.tree()).toEqual('1(10 11(110 5 111)) 2(20) 3:three');

    await harness.commit(() => api.removeDataByPrimaryKey(110));
    expect(harness.tree()).toEqual('1(10 11(5 111)) 2(20) 3:three');
    expect(rows()).toEqual([1, 10, 11, 5, 111, 2, 20]);

    harness.unmount();
  });

  // [what, the change, the tree after, the rows shown after]. Each did
  // nothing: it found the node by its primary key, or the first or last
  // top-level node, among the nodes shown.
  const filteredOut: [string, Change, string, number[]][] = [
    ['addData', (api) => api.addData(node(5)), '1 2 3 5', [2, 5]],
    [
      'addDataArray',
      (api) => api.addDataArray([node(5), node(6)]),
      '1 2 3 5 6',
      [2, 5, 6],
    ],
    [
      "insertData with position: 'end'",
      (api) => api.insertData(node(5), { position: 'end' }),
      '1 2 3 5',
      [2, 5],
    ],
    [
      "insertData with position: 'start'",
      (api) => api.insertData(node(5), { position: 'start' }),
      '5 1 2 3',
      [5, 2],
    ],
    [
      "insertDataArray with position: 'start'",
      (api) => api.insertDataArray([node(5), node(6)], { position: 'start' }),
      '5 6 1 2 3',
      [5, 6, 2],
    ],
    [
      'insertDataArray with a primaryKey',
      (api) =>
        api.insertDataArray([node(5), node(6)], {
          position: 'before',
          primaryKey: 3,
        }),
      '1 2 5 6 3',
      [2, 5, 6],
    ],
    [
      'updateDataArray',
      (api) =>
        api.updateDataArray([
          { id: 1, name: 'one' },
          { id: 3, name: 'three' },
        ]),
      '1:one 2 3:three',
      [2],
    ],
    ['removeData', (api) => api.removeData(node(3)), '1 2', [2]],
    [
      'removeDataArray',
      (api) => api.removeDataArray([node(1), node(3)]),
      '2',
      [2],
    ],
    [
      'removeDataArrayByPrimaryKeys',
      (api) => api.removeDataArrayByPrimaryKeys([1, 3]),
      '2',
      [2],
    ],
  ];

  test.each(filteredOut)(
    '%s, when the first and last nodes are filtered out',
    async (_, change, expectedTree, expectedRows) => {
      // 1 and 3 are filtered out
      const harness = await renderTree([node(1), node(2), node(3)], {
        treeFilterFunction: ({ data }) => data.id !== 1 && data.id !== 3,
      });
      const api = harness.getApi();
      const rows = () =>
        api.getRowInfoArray().map((rowInfo) => rowInfo.id as number);

      expect(rows()).toEqual([2]);

      await harness.commit(() => change(api));

      expect(harness.tree()).toEqual(expectedTree);
      expect(rows()).toEqual(expectedRows);

      harness.unmount();
    },
  );

  test('a change by node path to a node that is there is committed by flush', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    // they went into the batch after a promise resolved: flush() committed
    // nothing, and React rendered them only after a later batch
    act(() => {
      api.insertData(node(5), { position: 'before', nodePath: [3] });
      api.updateDataArrayByNodePath([{ nodePath: [2], data: { name: 'two' } }]);
      api.updateChildrenByNodePath([node(12)], [1]);
      api.flush();
    });
    expect(harness.tree()).toEqual('1(12) 2:two(20) 5 3');
    harness.checkRows();

    await harness.commit(() => undefined);
    expect(harness.tree()).toEqual('1(12) 2:two(20) 5 3');

    harness.unmount();
  });

  test('replaceAllData gives the nodes in the order they are given', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    // with the last top-level node (3) not the last of them: it showed 1 4 2 3
    await harness.commit(() =>
      api.replaceAllData([node(1), node(2), node(3), node(4)]),
    );
    expect(harness.tree()).toEqual('1 2 3 4');
    harness.checkRows();

    await harness.commit(() =>
      api.replaceAllData([node(5), node(4, [node(40)]), node(1)]),
    );
    expect(harness.tree()).toEqual('5 4(40) 1');
    harness.checkRows();

    harness.unmount();
  });

  test('waitForNode as a number is how long a change waits for the node', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    let result: any;
    const start = Date.now();
    await act(async () => {
      result = await api.updateChildrenByNodePath([node(5)], [42], {
        waitForNode: 50,
      });
    });
    const time = Date.now() - start;

    expect(result).toBe(false);
    // it waited 1000ms, whatever the number, and said so. The bound is loose,
    // for a loaded machine: the message is what tells the two apart
    expect(error).toHaveBeenCalledWith(
      'Cannot find node path "42" (we waited for it 50ms)',
    );
    expect(time).toBeLessThan(900);

    error.mockRestore();
    harness.unmount();
  });

  test('removeData of a node that is not in the tree does nothing', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    // it threw in the commit, and the other changes of the batch were lost
    await harness.commit(() => {
      api.removeData(node(99));
      return api.addData(node(5));
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3 5');

    harness.unmount();
  });
});

type TreeMutations = Parameters<
  NonNullable<TreeDataSourceProps<Node>['onTreeDataMutations']>
>[0]['treeMutations'];

/**
 * What onTreeDataMutations reports, one string for each mutation: an insert
 * as `insert <the node, as show() writes it> <position> <node path>`, and the
 * metadata when there is some.
 */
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

// a tree data source that keeps what onTreeDataMutations reports
async function renderTreeWithReports(data: Node[]) {
  const reports: TreeMutations[] = [];
  const harness = await renderTree(data, {
    onTreeDataMutations: ({ treeMutations }) => {
      reports.push(treeMutations);
    },
  });
  return {
    ...harness,
    // the mutations reported for the batches committed so far
    reported: () => reports.flatMap(reported),
    reports,
  };
}

describe('React TreeDataSource, onTreeDataMutations for changes in one batch', () => {
  test('a node added and removed in the same batch is not reported', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.addData(node(5));
      api.addData(node(6, [node(60)]));
      api.removeDataByPrimaryKey(5);
      api.removeDataByNodePath([6]);
      return api.updateDataByNodePath({ name: 'three' }, [3]);
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3:three');
    // before: 5 and 6 were reported as inserted
    expect(harness.reported()).toEqual(['update 3 {"name":"three"}']);

    harness.unmount();
  });

  test('a node added under a node removed, or dropped by its parent, in the same batch is not reported', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.insertData(node(5), { position: 'after', nodePath: [2, 20] });
      api.insertData(node(6), { position: 'before', nodePath: [1, 11, 111] });
      api.removeDataByNodePath([2]);
      return api.updateChildrenByNodePath(
        (children) => children?.filter((child) => child.id !== 6),
        [1, 11],
      );
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 3');
    // before: 5 and 6 were reported as inserted
    expect(harness.reported()).toEqual(['delete 2', 'update-children 1/11']);

    harness.unmount();
  });

  test('a change to a node added in the same batch, or under it, is reported in its insert', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.addData(node(5));
      api.updateData({ id: 5, name: 'five' });
      api.addData(node(6, [node(60)]));
      api.updateDataByNodePath({ name: 'sixty' }, [6, 60], {
        waitForNode: false,
      });
      return api.insertData(node(61), {
        position: 'after',
        nodePath: [6, 60],
        waitForNode: false,
      });
    });

    expect(harness.tree()).toEqual(
      '1(10 11(110 111)) 2(20) 3 5:five 6(60:sixty 61)',
    );
    // before: reported with their data as added, and 61 on its own
    expect(harness.reported()).toEqual([
      'insert 5:five after 3',
      'insert 6(60:sixty 61) after 3',
    ]);

    harness.unmount();
  });

  test('a node inserted next to a node added in the same batch is reported next to it', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.insertData(node(5), { position: 'after', nodePath: [1, 10] });
      return api.insertData(node(6), { position: 'before', primaryKey: 5 });
    });

    expect(harness.tree()).toEqual('1(10 6 5 11(110 111)) 2(20) 3');
    // before: 6, inserted with primaryKey, was reported next to an empty
    // node path
    expect(harness.reported()).toEqual([
      'insert 5 after 1/10',
      'insert 6 before 1/5',
    ]);

    harness.unmount();
  });

  test('nodes inserted next to a node added and removed in the same batch are reported in its place', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.insertData(node(5), { position: 'after', nodePath: [1, 10] });
      api.insertData(node(6), { position: 'before', primaryKey: 5 });
      api.insertData(node(7), {
        position: 'after',
        nodePath: [1, 5],
        waitForNode: false,
      });
      return api.removeDataByPrimaryKey(5);
    });

    expect(harness.tree()).toEqual('1(10 6 7 11(110 111)) 2(20) 3');
    // before: next to 5, which was reported as inserted
    expect(harness.reported()).toEqual([
      'insert 6 after 1/10',
      'insert 7 after 1/6',
    ]);

    harness.unmount();
  });

  test('nodes that take the place of a removed node keep their metadata', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.insertDataArray([node(5), node(6)], {
        position: 'after',
        nodePath: [1],
        metadata: 'first',
      });
      api.insertData(node(7), {
        position: 'after',
        primaryKey: 5,
        metadata: 'second',
      });
      return api.removeDataByPrimaryKey(5);
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 7 6 2(20) 3');
    expect(harness.reported()).toEqual([
      'insert 7 after 1 second',
      'insert 6 after 7 first',
    ]);

    harness.unmount();
  });

  test('after a replace-all, a node inserted next to a removed node is reported in its place', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.replaceAllData([node(7, [node(70)]), node(8)]);
      api.insertData(node(4), { position: 'after', primaryKey: 7 });
      return api.removeDataByPrimaryKey(7);
    });

    expect(harness.tree()).toEqual('4 8');
    // the new nodes are reported after the last top-level node there was
    expect(harness.reported()).toEqual([
      'insert 4 after 3',
      'insert 8 after 4',
    ]);

    harness.unmount();
  });

  test('a node inserted next to a node that is not there is reported with the data given', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    // not added (API006): node 20 of the tree has its primary key
    const given = { id: 20, name: 'given' };
    await harness.commit(() =>
      api.insertData(given, {
        position: 'after',
        nodePath: [99],
        waitForNode: false,
      }),
    );

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 3');
    // before: node 20 of the tree was reported
    expect(harness.reported()).toEqual(['insert 20:given after 99']);

    warn.mockRestore();
    harness.unmount();
  });

  test('single changes are reported as before', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const five = node(5, [node(50)]);
    await harness.commit(() =>
      api.insertData(five, { position: 'before', nodePath: [1, 11] }),
    );
    await harness.commit(() => api.removeDataByNodePath([1, 10]));
    await harness.commit(() => api.updateData({ id: 2, name: 'two' }));
    // next to a node that isn't there: not added (API006), and reported as
    // for rows
    await harness.commit(() =>
      api.insertData(node(6), {
        position: 'after',
        nodePath: [99],
        waitForNode: false,
      }),
    );

    expect(harness.tree()).toEqual('1(5(50) 11(110 111)) 2:two(20) 3');
    expect(harness.reported()).toEqual([
      'insert 5(50) before 1/11',
      'delete 1/10',
      'update 2 {"id":2,"name":"two"}',
      'insert 6 after 99',
    ]);
    // the data given
    const insert = Array.from(harness.reports[0].values())[0][0];
    expect(insert.type === 'insert' && insert.data).toBe(five);

    warn.mockRestore();
    harness.unmount();
  });
});

describe('React TreeDataSource, a primary key changed by an update', () => {
  // in one batch, the changes after it found the node, and the nodes under
  // it, only by the primary key and node path it had
  test('in one batch, a change by the node path a node had before its primary key changed finds nothing, as one at a time', async () => {
    const changes: Change[] = [
      (api) => api.updateDataByNodePath({ id: 22 }, [2]),
      (api) =>
        api.updateDataByNodePath({ name: 'old' }, [2], { waitForNode: false }),
      (api) =>
        api.insertData(node(5), {
          position: 'after',
          nodePath: [2, 20],
          waitForNode: false,
        }),
      (api) => api.addData(node(6)),
      (api) => api.updateDataByNodePath({ id: 7 }, [6], { waitForNode: false }),
      (api) => api.removeDataByNodePath([6]),
    ];
    // no node at the old paths: a warning one at a time (and API006)
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const inOneBatch = await renderTree(tree());
    await inOneBatch.commit(() => {
      let result: Promise<any> | void = undefined;
      changes.forEach((change) => {
        result = change(inOneBatch.getApi());
      });
      return result;
    });
    const oneAtATime = await renderTree(tree());
    for (const change of changes) {
      await oneAtATime.commit(() => change(oneAtATime.getApi()));
    }

    expect(inOneBatch.tree()).toEqual('1(10 11(110 111)) 22:n2(20) 3 7:n6');
    expect(oneAtATime.tree()).toEqual(inOneBatch.tree());
    inOneBatch.checkRows();

    warn.mockRestore();
    inOneBatch.unmount();
    oneAtATime.unmount();
  });

  test('in one batch, the changes after it are reported at the new node path', async () => {
    const harness = await renderTreeWithReports(tree());
    const api = harness.getApi();

    await harness.commit(() => {
      api.updateDataByNodePath({ id: 22 }, [2]);
      api.updateDataByNodePath({ name: 'x' }, [22], { waitForNode: false });
      api.updateData({ id: 20, name: 'y' });
      return api.removeDataByNodePath([22, 20]);
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 22:x() 3');
    // before: the update by the new node path and the removal were not
    // reported, and the update by primary key was reported at 2/20
    expect(harness.reported()).toEqual([
      'update 2 {"id":22}',
      'update 22 {"name":"x"}',
      'update 22/20 {"id":20,"name":"y"}',
      'delete 22/20',
    ]);

    harness.unmount();
  });

  test('in one batch, with a primaryKey function, the changes after it are reported at the new node path', async () => {
    const reports: TreeMutations[] = [];
    const harness = await renderTree(tree(), {
      // the ids are numbers, as in the node paths (the type says string)
      primaryKey: ((item: Node) => item.id) as any,
      onTreeDataMutations: ({ treeMutations }) => {
        reports.push(treeMutations);
      },
    });
    const api = harness.getApi();

    await harness.commit(() => {
      api.updateDataByNodePath({ id: 22 }, [2]);
      api.updateDataByNodePath({ name: 'x' }, [22], { waitForNode: false });
      api.updateData({ id: 20, name: 'y' });
      return api.removeDataByNodePath([22, 20]);
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 22:x() 3');
    expect(reports.flatMap(reported)).toEqual([
      'update 2 {"id":22}',
      'update 22 {"name":"x"}',
      'update 22/20 {"id":20,"name":"y"}',
      'delete 22/20',
    ]);

    harness.unmount();
  });

  // the node was found by the primary key and node path it had, until the
  // data was indexed again (by the next change)
  test('an update by node path that changes the primary key of a node indexes it under the new one', async () => {
    const harness = await renderTree(tree());
    const api = harness.getApi();

    await harness.commit(() =>
      api.updateDataByNodePath({ id: 4, name: 'four' }, [3]),
    );

    expect(harness.tree()).toEqual('1(10 11(110 111)) 2(20) 4:four');
    expect(api.getDataByPrimaryKey(4)).toEqual({ id: 4, name: 'four' });
    expect(api.getDataByNodePath([4])).toEqual({ id: 4, name: 'four' });
    expect(api.getDataByPrimaryKey(3)).toBeNull();
    harness.checkRows();

    // a node with children: they are under the new node path
    await harness.commit(() =>
      api.updateDataArrayByNodePath([{ nodePath: [2], data: { id: 5 } }]),
    );

    expect(harness.tree()).toEqual('1(10 11(110 111)) 5:n2(20) 4:four');
    expect(api.getDataByPrimaryKey(5)).toEqual(node(5, [node(20)], 'n2'));
    expect(api.getDataByPrimaryKey(2)).toBeNull();
    expect(api.getDataByNodePath([5, 20])).toEqual(node(20));
    harness.checkRows();

    // a node added in the same batch
    await harness.commit(() => {
      api.addData(node(6));
      return api.updateDataByNodePath({ id: 7 }, [6], { waitForNode: false });
    });

    expect(harness.tree()).toEqual('1(10 11(110 111)) 5:n2(20) 4:four 7:n6');
    expect(api.getDataByPrimaryKey(7)).toEqual(node(7, undefined, 'n6'));
    expect(api.getDataByPrimaryKey(6)).toBeNull();
    harness.checkRows();

    harness.unmount();
  });
});
