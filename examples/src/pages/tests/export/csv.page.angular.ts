import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';

import { csvColumns, csvRows } from './csv.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export CSV</button>
    <infinite-data-source primaryKey="id" [data]="rows">
      <infinite-table
        [columns]="columns"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportCsvPage {
  protected readonly rows = csvRows;
  protected readonly columns = csvColumns;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToCsv(this.api, { fileName: 'data' });
  }
}
