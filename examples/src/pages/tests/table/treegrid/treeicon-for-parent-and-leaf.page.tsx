import * as React from 'react';

import {
  InfiniteTableColumn,
  TreeDataSource,
  TreeGrid,
} from '@infinite-table/infinite-react';

type FileSystemNode = {
  name: string;
  type: 'file' | 'folder';
  children?: FileSystemNode[] | null;
  id: string;
};

const nodes: FileSystemNode[] = [
  {
    name: 'Documents',
    type: 'folder',
    id: '1',
    children: [
      { name: 'report.doc', type: 'file', id: '2' },
      {
        name: 'pictures',
        type: 'folder',
        id: '3',
        children: [{ name: 'mountain.jpg', type: 'file', id: '5' }],
      },
      { name: 'last.txt', type: 'file', id: '7' },
    ],
  },
];

const columns: Record<string, InfiniteTableColumn<FileSystemNode>> = {
  // only the renderers for parent and leaf nodes
  name: {
    field: 'name',
    renderTreeIconForParentNode: ({ rowInfo, toggleCurrentTreeNode }) => (
      <span
        className="parent-icon"
        data-path={rowInfo.nodePath.join('/')}
        style={{ width: 24, display: 'inline-block', cursor: 'pointer' }}
        onClick={toggleCurrentTreeNode}
      >
        {rowInfo.nodeExpanded ? 'v' : '>'}
      </span>
    ),
    renderTreeIconForLeafNode: ({ rowInfo }) => (
      <span
        className="leaf-icon"
        data-path={rowInfo.nodePath.join('/')}
        style={{ width: 24, display: 'inline-block' }}
      >
        -
      </span>
    ),
  },
  // renderTreeIcon for every node, overridden for the parent nodes
  type: {
    field: 'type',
    renderTreeIcon: ({ rowInfo }) => (
      <span className="any-node-icon" data-path={rowInfo.nodePath.join('/')}>
        *
      </span>
    ),
    renderTreeIconForParentNode: ({ rowInfo }) => (
      <span className="type-parent-icon" data-path={rowInfo.nodePath.join('/')}>
        +
      </span>
    ),
  },
};

export default function DataTestPage() {
  return (
    <React.StrictMode>
      <TreeDataSource<FileSystemNode> data={nodes} primaryKey="id">
        <TreeGrid<FileSystemNode>
          domProps={{
            style: {
              margin: '5px',
              height: 600,
              border: '1px solid gray',
              position: 'relative',
            },
          }}
          columns={columns}
        />
      </TreeDataSource>
    </React.StrictMode>
  );
}
