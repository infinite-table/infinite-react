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
  orderColumnTypes,
  orderGroupBy,
  orderReducers,
  orders,
} from './column-props.data';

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
    >
      <infinite-table
        [columns]="columns"
        [columnTypes]="columnTypes"
        groupRenderStrategy="single-column"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportColumnPropsPage {
  protected readonly rows = orders;
  protected readonly columns = orderColumns;
  protected readonly columnTypes = orderColumnTypes;
  protected readonly groupBy = orderGroupBy;
  protected readonly reducers = orderReducers;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'column-props' });
  }
}
