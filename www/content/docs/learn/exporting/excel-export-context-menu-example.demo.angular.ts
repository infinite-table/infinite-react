import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceData,
  InfiniteTableApi,
  InfiniteTablePropColumns,
  InfiniteTablePropGetCellContextMenuItems,
} from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  stack: string;
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  city: { field: 'city', header: 'City' },
  stack: { field: 'stack', header: 'Stack' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// the selected cells as tab-separated text, ready to paste into a spreadsheet.
// The promise goes into the ClipboardItem, so the click still counts as the
// user gesture the clipboard needs.
function copySelectedCells(api: InfiniteTableApi<Developer>) {
  const text = exportToCsv(api, {
    cells: 'selected',
    separator: '\t',
    headers: false,
    escapeFormulas: false,
    download: false,
  }).then(
    // text() drops the byte order mark the CSV Blob starts with
    async (blob) => new Blob([await blob.text()], { type: 'text/plain' }),
  );
  navigator.clipboard
    .write([new ClipboardItem({ 'text/plain': text })])
    .catch(console.error);
}

const getCellContextMenuItems: InfiniteTablePropGetCellContextMenuItems<
  Developer
> = (_cell, { api }) => {
  const nothingSelected =
    api.cellSelectionApi.getAllCellSelectionPositions().columnIds.length === 0;

  return [
    {
      key: 'copy',
      label: 'Copy selected cells',
      disabled: nothingSelected,
      hideMenuOnAction: true,
      onAction: () => copySelectedCells(api),
    },
    {
      key: 'export-selected',
      label: 'Export selected cells to Excel',
      disabled: nothingSelected,
      hideMenuOnAction: true,
      onAction: () => {
        exportToExcel(api, { cells: 'selected' }).catch(console.error);
      },
    },
    {
      key: 'export-excel',
      label: 'Export to Excel',
      hideMenuOnAction: true,
      onAction: () => {
        exportToExcel(api).catch(console.error);
      },
    },
    {
      key: 'export-csv',
      label: 'Export to CSV',
      hideMenuOnAction: true,
      onAction: () => {
        exportToCsv(api).catch(console.error);
      },
    },
  ];
};

@Component({
  selector: 'demo-root',
  imports: [DataSource, InfiniteTable],
  template: `
    <div
      style="color: var(--infinite-cell-color); padding: 10px; display: flex; align-items: center; gap: 8px"
    >
      <span>Select cells, then right-click the grid.</span>
      <textarea
        style="flex: 1; height: 40px; font: inherit; color: inherit; background: transparent"
        placeholder="Paste here"
      ></textarea>
    </div>
    <infinite-data-source
      primaryKey="id"
      [data]="dataSource"
      selectionMode="multi-cell"
    >
      <infinite-table
        debugId="excel-export-context-menu-example"
        [columns]="columns"
        [columnDefaultWidth]="120"
        [getCellContextMenuItems]="getCellContextMenuItems"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly columns = columns;
  protected readonly getCellContextMenuItems = getCellContextMenuItems;
}
