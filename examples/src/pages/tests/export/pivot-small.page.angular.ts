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
  developers,
  smallColumns,
  smallGroupBy,
  smallGroupColumn,
  smallGroupRowsState,
  smallPivotBy,
  smallReducers,
} from './pivot-small.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <button data-name="export-pivot-table" (click)="exportPivotTable()">
      Export as a PivotTable
    </button>
    <infinite-data-source
      #ds="infiniteDataSource"
      primaryKey="id"
      [data]="rows"
      [groupBy]="groupBy"
      [pivotBy]="pivotBy"
      [aggregationReducers]="reducers"
      [defaultGroupRowsState]="groupRowsState"
    >
      <infinite-table
        [columns]="columns"
        [pivotColumns]="ds.pivotColumns()"
        [pivotColumnGroups]="ds.pivotColumnGroups()"
        groupRenderStrategy="single-column"
        [groupColumn]="groupColumn"
        [columnDefaultWidth]="130"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportPivotSmallPage {
  protected readonly rows = developers;
  protected readonly columns = smallColumns;
  protected readonly groupBy = smallGroupBy;
  protected readonly groupColumn = smallGroupColumn;
  protected readonly pivotBy = smallPivotBy;
  protected readonly reducers = smallReducers;
  protected readonly groupRowsState = smallGroupRowsState;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'pivot-small' });
  }

  protected exportPivotTable() {
    exportToExcel(this.api, {
      fileName: 'pivot-small-native',
      pivotTable: true,
    });
  }
}
