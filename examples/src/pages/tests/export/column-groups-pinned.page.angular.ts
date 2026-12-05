import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';

import {
  columnPinning,
  people,
  pinnedColumnGroups,
  pinnedGroupColumns,
} from './column-groups-pinned.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="export" (click)="exportFile()">Export</button>
    <infinite-data-source primaryKey="id" [data]="rows">
      <infinite-table
        [columns]="columns"
        [columnGroups]="columnGroups"
        [defaultColumnPinning]="columnPinning"
        [columnDefaultWidth]="100"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class ExportColumnGroupsPinnedPage {
  protected readonly rows = people;
  protected readonly columns = pinnedGroupColumns;
  protected readonly columnGroups = pinnedColumnGroups;
  protected readonly columnPinning = columnPinning;
  protected readonly domProps = exportDomProps;

  private api: unknown = null;

  protected onReady(event: { api: unknown }) {
    this.api = event.api;
  }

  protected exportFile() {
    exportToExcel(this.api, { fileName: 'pinned-groups' });
  }
}
