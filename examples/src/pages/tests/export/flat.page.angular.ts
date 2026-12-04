import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
  type ExportCellValue,
} from '@infinite-table/infinite-angular';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import { flatColumns, flatRows } from './flat.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <button data-name="export-raw" (click)="exportRaw()">Export raw</button>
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

  // the raw values instead of the formatted ones
  protected exportRaw() {
    exportToExcel(this.api, {
      fileName: 'flat-export',
      cell(options) {
        return {
          ...options.cell,
          value: options.rawValue as ExportCellValue,
        };
      },
    });
  }
}
