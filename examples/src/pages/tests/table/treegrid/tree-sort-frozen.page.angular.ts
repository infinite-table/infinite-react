import { Component } from '@angular/core';

import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-angular';

import { columns, domProps, exposeData, nodes } from './tree-sort-frozen.data';

exposeData();

@Component({
  imports: [TreeDataSource, TreeGrid],
  template: `
    <infinite-tree-data-source
      [data]="nodes"
      primaryKey="id"
      nodesKey="children"
    >
      <infinite-tree-grid
        [domProps]="domProps"
        [columns]="columns"
        [columnDefaultWidth]="250"
      />
    </infinite-tree-data-source>
  `,
})
export default class TreeSortFrozenPage {
  protected readonly nodes = nodes;
  protected readonly columns = columns as Record<string, any>;
  protected readonly domProps = domProps;
}
