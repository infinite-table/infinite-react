import { enhancedTreeFlatten, tree } from './index';

type Node = { id: string; children?: Node[] | null };

const data: Node[] = [
  {
    id: 'docs',
    children: [
      { id: 'report' },
      {
        id: 'pictures',
        children: [{ id: 'mountain' }, { id: 'empty', children: [] }],
      },
    ],
  },
  { id: 'last' },
];

function flatten(expanded: (id: string) => boolean) {
  const treeParams = {
    isLeafNode: (n: Node) => !Array.isArray(n.children),
    getNodeChildren: (n: Node) => n.children ?? null,
    toKey: (n: Node) => n.id,
  };
  const treeResult = tree(treeParams, data);
  return enhancedTreeFlatten<Node>({
    dataArray: data,
    treeResult,
    treeParams,
    toPrimaryKey: (n) => n.id,
    isNodeExpanded: (rowInfo) => expanded(rowInfo.id),
  }).data;
}

describe('tree deepRowInfoArray', () => {
  it('holds the full subtree in display order, parent nodes included', () => {
    const rows = flatten(() => true);
    const docs: any = rows.find((r) => r.id === 'docs');
    expect(docs.deepRowInfoArray.map((r: any) => r.id)).toEqual([
      'report',
      'pictures',
      'mountain',
      'empty',
    ]);
    const pictures: any = rows.find((r) => r.id === 'pictures');
    expect(pictures.deepRowInfoArray.map((r: any) => r.id)).toEqual([
      'mountain',
      'empty',
    ]);
  });

  it('keeps the subtree of collapsed nodes, a parent with no leaves included', () => {
    const rows = flatten((id) => id !== 'docs');
    expect(rows.map((r) => r.id)).toEqual(['docs', 'last']);
    const docs: any = rows[0];
    expect(docs.nodeExpanded).toBe(false);
    expect(docs.deepRowInfoArray.map((r: any) => r.id)).toEqual([
      'report',
      'pictures',
      'mountain',
      'empty',
    ]);
  });
});
