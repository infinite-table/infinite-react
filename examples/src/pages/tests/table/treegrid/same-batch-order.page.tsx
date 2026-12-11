import * as React from 'react';

import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-react';

import {
  type FileNode,
  nodes,
  columns,
  domProps,
} from './same-batch-order.data';

export default function TreeChangesInOneBatchOrderPage() {
  return (
    <TreeDataSource<FileNode> data={nodes} primaryKey="id" nodesKey="children">
      <TreeGrid<FileNode> domProps={domProps} columns={columns} />
    </TreeDataSource>
  );
}
