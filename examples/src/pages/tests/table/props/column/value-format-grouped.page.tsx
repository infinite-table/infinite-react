import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  groupedGroupBy,
  groupedReducers,
  orderColumns,
  orderColumnTypes,
  orders,
  valueFormatDomProps,
  type Order,
} from './value-format.data';

export default function ColumnValueFormatGroupedPage() {
  return (
    <DataSource<Order>
      primaryKey="id"
      data={orders}
      groupBy={groupedGroupBy}
      aggregationReducers={groupedReducers}
    >
      <InfiniteTable<Order>
        columns={orderColumns}
        columnTypes={orderColumnTypes}
        groupRenderStrategy="single-column"
        columnDefaultWidth={130}
        domProps={valueFormatDomProps}
      />
    </DataSource>
  );
}
