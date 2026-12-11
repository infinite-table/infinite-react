export type FileNode = {
  id: string;
  name: string;
  children?: FileNode[];
};

// Documents (Private, Public), Desktop (notes.txt), readme.md
export const nodes: FileNode[] = [
  {
    id: '1',
    name: 'Documents',
    children: [
      { id: '10', name: 'Private' },
      { id: '11', name: 'Public' },
    ],
  },
  {
    id: '2',
    name: 'Desktop',
    children: [{ id: '20', name: 'notes.txt' }],
  },
  { id: '3', name: 'readme.md' },
];

export const columns = {
  name: { field: 'name' as const, renderTreeIcon: true },
};

export const domProps = {
  style: {
    margin: '5px',
    height: '600px',
    border: '1px solid gray',
    position: 'relative' as const,
  },
};
