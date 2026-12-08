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
  complexColumns,
  complexGroupBy,
  complexGroupColumn,
  complexGroupRowsState,
  complexPivotBy,
  complexReducers,
  loadDevelopers,
} from './pivot-complex.data';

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
        pivotGrandTotalColumnPosition="end"
        groupRenderStrategy="single-column"
        [groupColumn]="groupColumn"
        [columnDefaultWidth]="100"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportPivotComplexPage {
  protected readonly rows = loadDevelopers;
  protected readonly columns = complexColumns;
  protected readonly groupBy = complexGroupBy;
  protected readonly groupColumn = complexGroupColumn;
  protected readonly pivotBy = complexPivotBy;
  protected readonly reducers = complexReducers;
  protected readonly groupRowsState = complexGroupRowsState;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'pivot-complex' });
  }

  protected exportPivotTable() {
    exportToExcel(this.api, {
      fileName: 'pivot-complex-native',
      pivotTable: true,
    });
  }
}
