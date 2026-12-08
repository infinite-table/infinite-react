import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import {
  developers,
  smallColumns,
  smallGroupBy,
  smallGroupColumn,
  smallGroupRowsState,
  smallPivotBy,
  smallReducers,
  type Developer,
} from './pivot-small.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportPivotSmallPage() {
  const apiRef = React.useRef<InfiniteTableApi<Developer> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'pivot-small' });
        }}
      >
        Export
      </button>
      <button
        data-name="export-pivot-table"
        onClick={() => {
          exportToExcel(apiRef.current, {
            fileName: 'pivot-small-native',
            pivotTable: true,
          });
        }}
      >
        Export as a PivotTable
      </button>
      <DataSource<Developer>
        primaryKey="id"
        data={developers}
        groupBy={smallGroupBy}
        pivotBy={smallPivotBy}
        aggregationReducers={smallReducers}
        defaultGroupRowsState={smallGroupRowsState}
      >
        {({ pivotColumns, pivotColumnGroups }) => (
          <InfiniteTable<Developer>
            columns={smallColumns}
            pivotColumns={pivotColumns}
            pivotColumnGroups={pivotColumnGroups}
            groupRenderStrategy="single-column"
            groupColumn={smallGroupColumn}
            columnDefaultWidth={130}
            domProps={exportDomProps}
            onReady={({ api }) => {
              apiRef.current = api;
            }}
          />
        )}
      </DataSource>
    </>
  );
}
