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
  complexColumns,
  complexGroupBy,
  complexGroupColumn,
  complexGroupRowsState,
  complexPivotBy,
  complexReducers,
  loadDevelopers,
  type Developer,
} from './pivot-complex.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportPivotComplexPage() {
  const apiRef = React.useRef<InfiniteTableApi<Developer> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'pivot-complex' });
        }}
      >
        Export
      </button>
      <button
        data-name="export-pivot-table"
        onClick={() => {
          exportToExcel(apiRef.current, {
            fileName: 'pivot-complex-native',
            pivotTable: true,
          });
        }}
      >
        Export as a PivotTable
      </button>
      <DataSource<Developer>
        primaryKey="id"
        data={loadDevelopers}
        groupBy={complexGroupBy}
        pivotBy={complexPivotBy}
        aggregationReducers={complexReducers}
        defaultGroupRowsState={complexGroupRowsState}
      >
        {({ pivotColumns, pivotColumnGroups }) => (
          <InfiniteTable<Developer>
            columns={complexColumns}
            pivotColumns={pivotColumns}
            pivotColumnGroups={pivotColumnGroups}
            pivotGrandTotalColumnPosition="end"
            groupRenderStrategy="single-column"
            groupColumn={complexGroupColumn}
            columnDefaultWidth={100}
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
