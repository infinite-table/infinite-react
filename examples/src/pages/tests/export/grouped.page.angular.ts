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
  sales,
  salesColumns,
  salesGroupBy,
  salesGroupRowsState,
  salesReducers,
} from './grouped.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <infinite-data-source
      primaryKey="id"
      [data]="rows"
      [groupBy]="groupBy"
      [aggregationReducers]="reducers"
      [defaultGroupRowsState]="groupRowsState"
    >
      <infinite-table
        [columns]="columns"
        groupRenderStrategy="single-column"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportGroupedPage {
  protected readonly rows = sales;
  protected readonly columns = salesColumns;
  protected readonly groupBy = salesGroupBy;
  protected readonly reducers = salesReducers;
  protected readonly groupRowsState = salesGroupRowsState;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'grouped' });
  }
}
