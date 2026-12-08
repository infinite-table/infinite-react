import { Component } from '@angular/core';

import {
  TreeDataSource,
  TreeGrid,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import { fileColumns, fileNodes, fileTreeExpandState } from './tree.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [TreeDataSource, TreeGrid],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <infinite-tree-data-source
      primaryKey="id"
      nodesKey="children"
      [data]="nodes"
      [defaultTreeExpandState]="treeExpandState"
    >
      <infinite-tree-grid
        [columns]="columns"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-tree-data-source>
  `,
})
export default class ExportTreePage {
  protected readonly nodes = fileNodes;
  protected readonly columns = fileColumns;
  protected readonly treeExpandState = fileTreeExpandState;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'tree' });
  }
}
