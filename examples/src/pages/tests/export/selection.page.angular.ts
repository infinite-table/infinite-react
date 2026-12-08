import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';

import { exposeExportFunctions } from './exportPage';
import {
  employeeColumns,
  employees,
  exposeGridApi,
  selectionDomProps,
} from './selection.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportCells()">
      Export the selected cells
    </button>
    <button data-name="export-rows" (click)="exportRows()">
      Export the selected rows
    </button>
    <div data-name="cell-grid">
      <infinite-data-source
        primaryKey="id"
        [data]="rows"
        selectionMode="multi-cell"
      >
        <infinite-table
          [columns]="columns"
          [domProps]="domProps"
          (ready)="onReady('cells', $event)"
        />
      </infinite-data-source>
    </div>
    <div data-name="row-grid">
      <infinite-data-source
        primaryKey="id"
        [data]="rows"
        selectionMode="multi-row"
      >
        <infinite-table
          [columns]="columns"
          [domProps]="domProps"
          (ready)="onReady('rows', $event)"
        />
      </infinite-data-source>
    </div>
  `,
})
export default class ExportSelectionPage {
  protected readonly rows = employees;
  protected readonly columns = employeeColumns;
  protected readonly domProps = selectionDomProps;

  private apis: Record<string, unknown> = {};

  protected onReady(name: 'cells' | 'rows', event: { api: unknown }) {
    this.apis[name] = event.api;
    exposeGridApi(name, event.api);
  }

  protected exportCells() {
    exportToExcel(this.apis.cells, {
      cells: 'selected',
      fileName: 'selected-cells',
    });
  }

  protected exportRows() {
    exportToExcel(this.apis.rows, {
      rows: 'selected',
      fileName: 'selected-rows',
    });
  }
}
