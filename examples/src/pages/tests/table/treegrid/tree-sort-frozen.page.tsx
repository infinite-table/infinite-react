import * as React from 'react';

import {
  InfiniteTableColumn,
  TreeDataSource,
  TreeGrid,
} from '@infinite-table/infinite-react';

import {
  columns,
  domProps,
  exposeData,
  nodes,
  type FileSystemNode,
} from './tree-sort-frozen.data';

exposeData();

export default function App() {
  return (
    <React.StrictMode>
      <TreeDataSource<FileSystemNode>
        data={nodes}
        primaryKey="id"
        nodesKey="children"
      >
        <TreeGrid<FileSystemNode>
          domProps={domProps}
          columns={
            columns as Record<string, InfiniteTableColumn<FileSystemNode>>
          }
          columnDefaultWidth={250}
        />
      </TreeDataSource>
    </React.StrictMode>
  );
}
