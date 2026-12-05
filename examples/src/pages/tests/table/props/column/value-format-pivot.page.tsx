import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  orderColumns,
  orderColumnTypes,
  orders,
  pivotGroupBy,
  pivotPivotBy,
  pivotReducers,
  valueFormatDomProps,
  type Order,
} from './value-format.data';

export default function ColumnValueFormatPivotPage() {
  return (
    <DataSource<Order>
      primaryKey="id"
      data={orders}
      groupBy={pivotGroupBy}
      pivotBy={pivotPivotBy}
      aggregationReducers={pivotReducers}
    >
      {({ pivotColumns, pivotColumnGroups }) => (
        <InfiniteTable<Order>
          columns={orderColumns}
          columnTypes={orderColumnTypes}
          pivotColumns={pivotColumns}
          pivotColumnGroups={pivotColumnGroups}
          groupRenderStrategy="single-column"
          columnDefaultWidth={130}
          domProps={valueFormatDomProps}
        />
      )}
    </DataSource>
  );
}
