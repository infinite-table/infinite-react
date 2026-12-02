import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import {
  orderColumns,
  orderGroupBy,
  orderPivotBy,
  orderReducers,
  orders,
} from './pivot.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <infinite-data-source
      #ds="infiniteDataSource"
      primaryKey="id"
      [data]="rows"
      [groupBy]="groupBy"
      [pivotBy]="pivotBy"
      [aggregationReducers]="reducers"
    >
      <infinite-table
        [columns]="columns"
        [pivotColumns]="ds.pivotColumns()"
        [pivotColumnGroups]="ds.pivotColumnGroups()"
        [columnDefaultWidth]="110"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportPivotPage {
  protected readonly rows = orders;
  protected readonly columns = orderColumns;
  protected readonly groupBy = orderGroupBy;
  protected readonly pivotBy = orderPivotBy;
  protected readonly reducers = orderReducers;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'pivot' });
  }
}
