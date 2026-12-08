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
  orderColumnTypes,
  orderGroupBy,
  orderReducers,
  orders,
  type Order,
} from './column-props.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportColumnPropsPage() {
  const apiRef = React.useRef<InfiniteTableApi<Order> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'column-props' });
        }}
      >
        Export
      </button>
      <DataSource<Order>
        primaryKey="id"
        data={orders}
        groupBy={orderGroupBy}
        aggregationReducers={orderReducers}
      >
        <InfiniteTable<Order>
          columns={orderColumns}
          columnTypes={orderColumnTypes}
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
