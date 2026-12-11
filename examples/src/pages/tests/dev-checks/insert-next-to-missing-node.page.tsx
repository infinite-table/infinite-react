import * as React from 'react';

import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-react';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-react';

type FileNode = { id: string; name: string; children?: FileNode[] };

// Documents (Private, Public), readme.md
const nodes: FileNode[] = [
  {
    id: '1',
    name: 'Documents',
    children: [
      { id: '10', name: 'Private' },
      { id: '11', name: 'Public' },
    ],
  },
  { id: '2', name: 'readme.md' },
];

const columns: InfiniteTablePropColumns<FileNode> = {
  name: { field: 'name', renderTreeIcon: true },
};

const domProps = { style: { height: 400 } };

// the spec inserts nodes with the DataSource api
export default function InsertNextToMissingNodePage() {
  return (
    <TreeDataSource<FileNode> primaryKey="id" data={nodes} nodesKey="children">
      <TreeGrid<FileNode> columns={columns} domProps={domProps} />
    </TreeDataSource>
  );
}
