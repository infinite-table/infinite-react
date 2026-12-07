import { Component, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';

import { itemColumns, loadItems } from './errors.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <button data-name="toggle-grid" (click)="mounted.set(!mounted())">
      Mount / unmount the grid
    </button>
    @if (mounted()) {
      <infinite-data-source primaryKey="id" [data]="loadItems">
        <infinite-table
          [columns]="columns"
          [domProps]="domProps"
          (ready)="onReady($event)"
        />
      </infinite-data-source>
    }
  `,
})
export default class ExportErrorsPage {
  protected readonly loadItems = loadItems;
  protected readonly columns = itemColumns;
  protected readonly domProps = exportDomProps;
  protected readonly mounted = signal(true);

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'items' });
  }
}
