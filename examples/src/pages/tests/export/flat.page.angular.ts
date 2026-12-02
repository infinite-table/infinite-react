import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import { flatColumns, flatRows } from './flat.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <infinite-data-source primaryKey="id" [data]="rows">
      <infinite-table
        [columns]="columns"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportFlatPage {
  protected readonly rows = flatRows;
  protected readonly columns = flatColumns;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'flat-export' });
  }
}
