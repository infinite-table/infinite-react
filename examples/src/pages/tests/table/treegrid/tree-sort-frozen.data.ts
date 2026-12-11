export type FileSystemNode = {
  id: string;
  name: string;
  size: number;
  children?: FileSystemNode[];
};

function deepFreeze<T>(nodes: T[]): T[] {
  nodes.forEach((node: any) => {
    if (Array.isArray(node.children)) {
      deepFreeze(node.children);
    }
    Object.freeze(node);
  });
  return Object.freeze(nodes) as T[];
}

// frozen, all the way down: sorting the grid must not change the data
export const nodes: FileSystemNode[] = deepFreeze([
  {
    id: '1',
    name: 'Documents',
    size: 50,
    children: [
      {
        id: '2',
        name: 'Work',
        size: 30,
        children: [
          { id: '3', name: 'report.docx', size: 20 },
          { id: '4', name: 'budget.xlsx', size: 5 },
          { id: '5', name: 'slides.pptx', size: 40 },
        ],
      },
      { id: '6', name: 'resume.pdf', size: 3 },
      {
        id: '7',
        name: 'Taxes',
        size: 70,
        children: [
          { id: '8', name: '2024.pdf', size: 9 },
          { id: '9', name: '2023.pdf', size: 1 },
        ],
      },
    ],
  },
  { id: '10', name: 'notes.txt', size: 2 },
  {
    id: '11',
    name: 'Pictures',
    size: 10,
    children: [
      { id: '12', name: 'beach.png', size: 8 },
      { id: '13', name: 'city.png', size: 6 },
      { id: '14', name: 'lake.png', size: 7 },
    ],
  },
]);

export const columns = {
  name: { field: 'name', renderTreeIcon: true },
  size: { field: 'size', type: 'number' },
} as const;

export const domProps = {
  style: {
    margin: '5px',
    height: '800px',
    border: '1px solid gray',
    position: 'relative' as const,
  },
};

/**
 * The spec reads the data from the page, to check that sorting didn't
 * change it.
 */
export function exposeData() {
  (globalThis as any).treeData = nodes;
}
