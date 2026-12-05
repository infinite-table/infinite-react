import type { InfiniteTableColumn } from '@infinite-table/infinite-react';

export type FileNode = {
  id: string;
  name: string;
  type: 'file' | 'folder';
  sizeKB?: number;
  children?: FileNode[];
};

export const fileNodes: FileNode[] = [
  {
    id: '1',
    name: 'Documents',
    type: 'folder',
    children: [
      { id: '2', name: 'report.doc', type: 'file', sizeKB: 100 },
      {
        id: '3',
        name: 'pictures',
        type: 'folder',
        children: [
          { id: '5', name: 'mountain.jpg', type: 'file', sizeKB: 302 },
          {
            id: '6',
            name: 'raw',
            type: 'folder',
            children: [
              { id: '9', name: 'beach.raw', type: 'file', sizeKB: 2048 },
            ],
          },
        ],
      },
      { id: '4', name: 'last.txt', type: 'file', sizeKB: 1 },
    ],
  },
  {
    id: '7',
    name: 'Music',
    type: 'folder',
    children: [{ id: '8', name: 'song.mp3', type: 'file', sizeKB: 5000 }],
  },
];

export const fileColumns: Record<string, InfiniteTableColumn<FileNode>> = {
  name: {
    field: 'name',
    header: 'Name',
    renderTreeIcon: true,
    defaultWidth: 220,
  },
  type: { field: 'type', header: 'Type', defaultWidth: 100 },
  sizeKB: {
    field: 'sizeKB',
    header: 'Size (KB)',
    type: 'number',
    defaultWidth: 100,
  },
};

// `pictures` collapsed: its files and its `raw` folder aren't on screen
export const fileTreeExpandState = {
  defaultExpanded: true as const,
  collapsedPaths: [['1', '3']],
};
