import {
  getSortedTreeNodeChildren,
  multisort,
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
