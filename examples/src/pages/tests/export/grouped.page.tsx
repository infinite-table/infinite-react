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
  sales,
  salesColumns,
  salesGroupBy,
  salesGroupRowsState,
  salesReducers,
  type Sale,
} from './grouped.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportGroupedPage() {
  const apiRef = React.useRef<InfiniteTableApi<Sale> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'grouped' });
        }}
      >
        Export
      </button>
      <DataSource<Sale>
        primaryKey="id"
        data={sales}
        groupBy={salesGroupBy}
        aggregationReducers={salesReducers}
        defaultGroupRowsState={salesGroupRowsState}
      >
        <InfiniteTable<Sale>
          columns={salesColumns}
          groupRenderStrategy="single-column"
          domProps={exportDomProps}
          onReady={({ api }) => {
            apiRef.current = api;
          }}
        />
      </DataSource>
    </>
  );
}
