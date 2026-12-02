import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-react';

import { exposeExportFunctions } from './exportPage';
import {
  employeeColumns,
  employees,
  exposeGridApi,
  selectionDomProps,
  type Employee,
} from './selection.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportSelectionPage() {
  const apis = React.useRef<Record<string, unknown>>({});
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apis.current.cells, {
            cells: 'selected',
            fileName: 'selected-cells',
          });
        }}
      >
        Export the selected cells
      </button>
      <button
        data-name="export-rows"
        onClick={() => {
          exportToExcel(apis.current.rows, {
            rows: 'selected',
            fileName: 'selected-rows',
          });
        }}
      >
        Export the selected rows
      </button>
      <div data-name="cell-grid">
        <DataSource<Employee>
          primaryKey="id"
          data={employees}
          selectionMode="multi-cell"
        >
          <InfiniteTable<Employee>
            columns={employeeColumns}
            domProps={selectionDomProps}
            onReady={({ api }) => {
              apis.current.cells = api;
              exposeGridApi('cells', api);
            }}
          />
        </DataSource>
      </div>
      <div data-name="row-grid">
        <DataSource<Employee>
          primaryKey="id"
          data={employees}
          selectionMode="multi-row"
        >
          <InfiniteTable<Employee>
            columns={employeeColumns}
            domProps={selectionDomProps}
            onReady={({ api }) => {
              apis.current.rows = api;
              exposeGridApi('rows', api);
            }}
          />
        </DataSource>
      </div>
    </>
  );
}
