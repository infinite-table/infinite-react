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
  orderColumns,
  orderGroupBy,
  orderPivotBy,
  orderReducers,
  orders,
  type Order,
} from './pivot.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportPivotPage() {
  const apiRef = React.useRef<InfiniteTableApi<Order> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'pivot' });
        }}
      >
        Export
      </button>
      <DataSource<Order>
        primaryKey="id"
        data={orders}
        groupBy={orderGroupBy}
        pivotBy={orderPivotBy}
        aggregationReducers={orderReducers}
      >
        {({ pivotColumns, pivotColumnGroups }) => (
          <InfiniteTable<Order>
            columns={orderColumns}
            pivotColumns={pivotColumns}
            pivotColumnGroups={pivotColumnGroups}
            columnDefaultWidth={110}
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
