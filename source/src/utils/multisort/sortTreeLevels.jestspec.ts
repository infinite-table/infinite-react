import { SORT_BY_NUMBER_MIN_LENGTH } from './sortByNumber';
import {
  getSortedTreeNodeChildren,
  multisort,
  MultisortInfoAllowMultipleFields,
  multisortNested,
  sortTreeLevels,
} from './index';

type Node = {
  id: string;
  size: number;
  children?: Node[] | null;
};

const isLeafNode = (node: Node) => node.children === undefined;
const getNodeChildren = (node: Node) => node.children ?? null;

const makeTree = (): Node[] => [
  {
    id: 'a',
    size: 3,
    children: [
      { id: 'a1', size: 2 },
      {
        id: 'a2',
        size: 1,
        children: [
          { id: 'a21', size: 5 },
          { id: 'a22', size: 4 },
        ],
      },
      { id: 'a3', size: 3 },
    ],
  },
  { id: 'b', size: 1 },
  // a parent node with no children array
  { id: 'c', size: 2, children: null },
];

function deepFreeze<T>(nodes: T[]): T[] {
  nodes.forEach((node: any) => {
    if (Array.isArray(node.children)) {
      deepFreeze(node.children);
    }
    Object.freeze(node);
  });
  return Object.freeze(nodes) as T[];
}

// the ids in the order of the rows: the sorted children right after their parent
function rowIds(nodes: Node[], getChildren: (node: Node) => Node[] | null) {
  const ids: string[] = [];
  const visit = (nodes: Node[]) =>
    nodes.forEach((node) => {
      ids.push(node.id);
      const children = getChildren(node);
      if (children) {
        visit(children);
      }
    });
  visit(nodes);
  return ids;
}

describe('sortTreeLevels', () => {
  test('sorts every level of a frozen tree, and changes nothing in it', () => {
    const tree = deepFreeze(makeTree());
    const before = JSON.stringify(tree);

    const sorted = sortTreeLevels(
      [{ field: 'size', dir: 1, type: 'number' }],
      tree,
      {
        isLeafNode,
        getNodeChildren,
      },
    );

    expect(sorted.array).not.toBe(tree);
    expect(sorted.array.map((n) => n.id)).toEqual(['b', 'c', 'a']);
    expect(
      rowIds(sorted.array, getSortedTreeNodeChildren(sorted, getNodeChildren)),
    ).toEqual(['b', 'c', 'a', 'a2', 'a22', 'a21', 'a1', 'a3']);
    expect(JSON.stringify(tree)).toBe(before);

    // the sorted children are by node, the nodes are the same objects
    const a = tree[0];
    expect(sorted.array[2]).toBe(a);
    expect(sorted.children.get(a)!.map((n) => n.id)).toEqual([
      'a2',
      'a1',
      'a3',
    ]);
    expect(sorted.children.get(a)).not.toBe(a.children);
    // no entry for a leaf, or for a parent node with no children array
    expect(sorted.children.has(tree[1])).toBe(false);
    expect(sorted.children.has(tree[2])).toBe(false);
    expect(sorted.children.size).toBe(2);
  });

  test('descending and on more than one field', () => {
    const tree = deepFreeze(makeTree());

    const desc = sortTreeLevels(
      [{ field: 'size', dir: -1, type: 'number' }],
      tree,
      {
        isLeafNode,
        getNodeChildren,
      },
    );
    expect(
      rowIds(desc.array, getSortedTreeNodeChildren(desc, getNodeChildren)),
    ).toEqual(['a', 'a3', 'a1', 'a2', 'a21', 'a22', 'c', 'b']);

    // parent nodes first, then by size
    const multi = sortTreeLevels(
      [
        {
          dir: 1,
          type: 'number',
          valueGetter: (node: Node) => (node.children === undefined ? 1 : 0),
        },
        { field: 'size', dir: 1, type: 'number' },
      ],
      tree,
      { isLeafNode, getNodeChildren },
    );
    expect(
      rowIds(multi.array, getSortedTreeNodeChildren(multi, getNodeChildren)),
    ).toEqual(['c', 'a', 'a2', 'a22', 'a21', 'a1', 'a3', 'b']);
  });

  test('gives the same order as multisortNested, with the sort types of multisort', () => {
    const sortInfo = [
      { field: 'size' as const, dir: -1 as const, type: 'reversed' },
    ];
    const prevKnownTypes = multisort.knownTypes;
    multisort.knownTypes = {
      ...prevKnownTypes,
      reversed: (a: number, b: number) => b - a,
    };
    try {
      const sorted = sortTreeLevels(sortInfo, makeTree(), {
        isLeafNode,
        getNodeChildren,
      });
      const nested = multisortNested(sortInfo, makeTree(), {
        nodesKey: 'children',
        toKey: (node: Node) => node.id,
      });
      expect(
        rowIds(
          sorted.array,
          getSortedTreeNodeChildren(sorted, getNodeChildren),
        ),
      ).toEqual(rowIds(nested, getNodeChildren));
    } finally {
      multisort.knownTypes = prevKnownTypes;
    }
  });

  test('an empty tree', () => {
    const sorted = sortTreeLevels([{ field: 'size', dir: 1 }], [] as Node[], {
      isLeafNode,
      getNodeChildren,
    });
    expect(sorted.array).toEqual([]);
    expect(sorted.children.size).toBe(0);
  });

  test('calls a valueGetter at most once per node on each level and matches multisortNested', () => {
    const makeWideTree = (): Node[] => {
      const roots: Node[] = [];
      for (let i = 0; i < 40; i++) {
        const children: Node[] | undefined =
          i % 4 === 0
            ? Array.from({ length: 25 }, (_, j) => ({
                id: `r${i}-c${j}`,
                size: (i * 7 + j * 13) % 19,
              }))
            : i % 4 === 1
            ? [{ id: `r${i}-only`, size: i }]
            : i % 4 === 2
            ? []
            : undefined;
        roots.push({
          id: `r${i}`,
          size: (i * 11) % 17,
          children,
        });
      }
      return roots;
    };

    for (const dir of [1, -1] as const) {
      const tree = deepFreeze(makeWideTree());
      const getValue = (node: Node) =>
        `${String(node.size).padStart(2, '0')}-${node.id}`;
      const valueGetter = jest.fn(getValue);
      const sortInfo: MultisortInfoAllowMultipleFields<Node>[] = [
        { dir, type: 'string', valueGetter },
      ];

      const sorted = sortTreeLevels(sortInfo, tree, {
        isLeafNode,
        getNodeChildren,
      });
      const nested = multisortNested(
        [{ dir, type: 'string', valueGetter: getValue }],
        makeWideTree(),
        {
          nodesKey: 'children',
          isLeafNode,
          getNodeChildren,
          toKey: (node) => node.id,
        },
      );

      expect(
        rowIds(
          sorted.array,
          getSortedTreeNodeChildren(sorted, getNodeChildren),
        ),
      ).toEqual(rowIds(nested, getNodeChildren));

      // 40 roots + 10 folders * 25 children = 290 nodes on levels with >= 2 items
      // (single-child and empty levels do not call the getter)
      expect(valueGetter).toHaveBeenCalledTimes(40 + 10 * 25);
    }
  });

  test('reads secondary valueGetters lazily per tree level', () => {
    const tree = deepFreeze(makeTree());
    const second = jest.fn((node: Node) => node.size * 2);

    // unique ids on every level => zero ties => secondary getter is never called
    const sorted = sortTreeLevels(
      [
        { field: 'id', type: 'string', dir: 1 },
        { valueGetter: second, type: 'number', dir: -1 },
      ],
      tree,
      { isLeafNode, getNodeChildren },
    );

    expect(second).toHaveBeenCalledTimes(0);
    expect(
      rowIds(sorted.array, getSortedTreeNodeChildren(sorted, getNodeChildren)),
    ).toEqual(['a', 'a1', 'a2', 'a21', 'a22', 'a3', 'b', 'c']);
  });

  test('sorts large numeric and date tree levels with the same order as multisortNested', () => {
    const bigRoots = (): Node[] =>
      Array.from({ length: SORT_BY_NUMBER_MIN_LENGTH + 200 }, (_, i) => ({
        id: `n${i}`,
        size: (i * 37) % 101,
      }));

    for (const dir of [1, -1] as const) {
      const sortInfo: MultisortInfoAllowMultipleFields<Node>[] = [
        { field: 'size', type: 'number', dir },
      ];
      const sorted = sortTreeLevels(sortInfo, deepFreeze(bigRoots()), {
        isLeafNode,
        getNodeChildren,
      });
      const nested = multisortNested(sortInfo, bigRoots(), {
        nodesKey: 'children',
        isLeafNode,
        getNodeChildren,
        toKey: (node) => node.id,
      });
      expect(sorted.array.map((n) => n.id)).toEqual(nested.map((n) => n.id));
    }

    type DateNode = { id: string; date: string; children?: DateNode[] };
    const makeDateTree = (): DateNode[] => [
      {
        id: 'p1',
        date: '2024-05-10',
        children: [
          { id: 'c1', date: '2024-02-01' },
          { id: 'c2', date: '2023-12-31' },
          { id: 'c3', date: '2024-02-01' },
        ],
      },
      { id: 'p2', date: '2024-01-15' },
      { id: 'p3', date: '2024-05-10' },
    ];

    const dateSort: MultisortInfoAllowMultipleFields<DateNode>[] = [
      { field: 'date', type: 'date', dir: -1 },
    ];
    const sortedDates = sortTreeLevels(dateSort, deepFreeze(makeDateTree()), {
      isLeafNode: (n) => n.children === undefined,
      getNodeChildren: (n) => n.children ?? null,
    });
    const nestedDates = multisortNested(dateSort, makeDateTree(), {
      nodesKey: 'children',
      isLeafNode: (n) => n.children === undefined,
      getNodeChildren: (n) => n.children ?? null,
      toKey: (n) => n.id,
    });

    expect(sortedDates.array.map((n) => n.id)).toEqual(
      nestedDates.map((n) => n.id),
    );
    expect(
      sortedDates.children.get(sortedDates.array[0])!.map((n) => n.id),
    ).toEqual(nestedDates[0].children!.map((n) => n.id));
  });
});

describe('sortTreeLevels with the lastSort option', () => {
  type TiedNode = {
    id: string;
    kind: string;
    size: number;
    children?: TiedNode[];
  };
  type TiedSortInfo = MultisortInfoAllowMultipleFields<TiedNode>[];

  const isTiedLeaf = (node: TiedNode) => node.children === undefined;
  const getTiedChildren = (node: TiedNode) => node.children ?? null;

  // 3 levels, with few distinct values, so many nodes are equal at a level
  const makeTiedTree = (): TiedNode[] => {
    const level = (prefix: string, count: number, depth: number) =>
      Array.from({ length: count }, (_, i): TiedNode => {
        const id = `${prefix}${i}`;
        return {
          id,
          kind: i % 3 ? 'file' : 'folder',
          size: (i * 7) % 4,
          children: depth ? level(`${id}.`, count - 1, depth - 1) : undefined,
        };
      });
    return deepFreeze(level('n', 7, 2));
  };

  const allRowIds = (sorted: { array: TiedNode[]; children: Map<any, any> }) =>
    rowIds(
      sorted.array as any,
      getSortedTreeNodeChildren(sorted as any, getNodeChildren),
    );

  /**
   * Sorts the tree by `from`, then by `to` with the first sort as the last
   * sort, and checks the rows are those of sorting by `to` from scratch.
   *
   * Returns whether the second sort reused the order of the first one (it
   * did not call Array.prototype.sort).
   */
  function sortWithLastSort(from: TiedSortInfo, to: TiedSortInfo) {
    const tree = makeTiedTree();
    const before = JSON.stringify(tree);
    const options = {
      isLeafNode: isTiedLeaf,
      getNodeChildren: getTiedChildren,
    };

    const expected = allRowIds(sortTreeLevels(to, tree, options));
    const last = sortTreeLevels(from, tree, options);
    const lastIds = allRowIds(last);

    const sort = jest.spyOn(Array.prototype, 'sort');
    let result;
    let reused;
    try {
      result = sortTreeLevels(to, tree, {
        ...options,
        lastSort: { sortInfo: from, tree: last },
      });
      reused = sort.mock.calls.length === 0;
    } finally {
      sort.mockRestore();
    }

    expect(allRowIds(result)).toEqual(expected);
    // the result has its own arrays, and the last sort is left as it was
    expect(result.array).not.toBe(last.array);
    result.children.forEach((children, node) => {
      expect(children).not.toBe(last.children.get(node));
    });
    expect(allRowIds(last)).toEqual(lastIds);
    expect(JSON.stringify(tree)).toBe(before);

    return reused;
  }

  test('reuses the order of every level when only directions change', () => {
    const DIRS = [1, -1] as const;
    const sortInfos: TiedSortInfo[] = [];
    DIRS.forEach((first) => {
      DIRS.forEach((second) => {
        sortInfos.push([
          { field: 'kind', type: 'string', dir: first },
          { field: 'size', type: 'number', dir: second },
        ]);
      });
    });

    sortInfos.forEach((from) => {
      sortInfos.forEach((to) => {
        expect(sortWithLastSort(from, to)).toBe(true);
      });
    });
    expect(
      sortWithLastSort(
        [{ field: 'size', type: 'number', dir: 1 }],
        [{ field: 'size', type: 'number', dir: -1 }],
      ),
    ).toBe(true);
  });

  test('compares every node with the next one on its level, once', () => {
    const compare = jest.fn((a: number, b: number) => a - b);
    const tree = makeTiedTree();
    const options = {
      isLeafNode: isTiedLeaf,
      getNodeChildren: getTiedChildren,
    };
    const from: TiedSortInfo = [{ field: 'size', fn: compare, dir: 1 }];
    const last = sortTreeLevels(from, tree, options);

    compare.mockClear();
    const result = sortTreeLevels(
      [{ field: 'size', fn: compare, dir: -1 }],
      tree,
      { ...options, lastSort: { sortInfo: from, tree: last } },
    );

    let neighbours = result.array.length - 1;
    result.children.forEach((children) => {
      neighbours += Math.max(children.length - 1, 0);
    });
    expect(compare).toHaveBeenCalledTimes(neighbours);
  });

  test('sorts when the two sorts differ in more than directions', () => {
    const from: TiedSortInfo = [{ field: 'size', type: 'number', dir: 1 }];
    const others: TiedSortInfo[] = [
      [{ field: 'kind', type: 'string', dir: -1 }],
      [{ field: 'size', type: 'string', dir: -1 }],
      [
        { field: 'size', type: 'number', dir: -1 },
        { field: 'kind', type: 'string', dir: 1 },
      ],
    ];

    others.forEach((to) => {
      expect(sortWithLastSort(from, to)).toBe(false);
      expect(sortWithLastSort(to, from)).toBe(false);
    });
  });

  test('sorts the levels that are not in the order of the last sort', () => {
    const tree = makeTiedTree();
    const options = {
      isLeafNode: isTiedLeaf,
      getNodeChildren: getTiedChildren,
    };
    const from: TiedSortInfo = [{ field: 'size', type: 'number', dir: 1 }];
    const to: TiedSortInfo = [{ field: 'size', type: 'number', dir: -1 }];

    // a "last sort" in another order than the one of its sort info
    const notSorted = sortTreeLevels(
      [{ field: 'kind', type: 'string', dir: 1 }],
      tree,
      options,
    );
    const result = sortTreeLevels(to, tree, {
      ...options,
      lastSort: { sortInfo: from, tree: notSorted },
    });

    expect(allRowIds(result)).toEqual(
      allRowIds(sortTreeLevels(to, tree, options)),
    );
  });
});

describe('multisortNested', () => {
  test('with inplace: false, copies the top level and assigns the sorted children back onto the parent nodes (as documented)', () => {
    const tree = makeTree();
    const children = tree[0].children;

    const sorted = multisortNested(
      [{ field: 'size', dir: 1, type: 'number' }],
      tree,
      {
        nodesKey: 'children',
        toKey: (node: Node) => node.id,
      },
    );

    expect(tree.map((n) => n.id)).toEqual(['a', 'b', 'c']);
    expect(sorted.map((n) => n.id)).toEqual(['b', 'c', 'a']);
    expect(tree[0].children).not.toBe(children);
    expect(tree[0].children!.map((n) => n.id)).toEqual(['a2', 'a1', 'a3']);
  });
});
