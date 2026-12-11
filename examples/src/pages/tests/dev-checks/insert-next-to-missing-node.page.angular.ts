import { Component } from '@angular/core';

import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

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

@Component({
  imports: [TreeDataSource, TreeGrid],
  // the spec inserts nodes with the DataSource api
  template: `
    <infinite-tree-data-source
      primaryKey="id"
      [data]="nodes"
      nodesKey="children"
    >
      <infinite-tree-grid [columns]="columns" style="height: 400px" />
    </infinite-tree-data-source>
  `,
})
export default class InsertNextToMissingNodePage {
  protected readonly nodes = nodes;
  protected readonly columns: InfiniteTablePropColumns<FileNode> = {
    name: { field: 'name', renderTreeIcon: true },
  };
}
