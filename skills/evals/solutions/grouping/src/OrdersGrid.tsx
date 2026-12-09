import '@infinite-table/infinite-react/index.css';
import {
  DataSource,
  InfiniteTable,
  type DataSourcePropAggregationReducers,
  type DataSourcePropGroupBy,
  type DataSourcePropGroupRowsStateObject,
  type InfiniteTableColumn,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { orders, type Order } from './orders';

const groupBy: DataSourcePropGroupBy<Order> = [
  { field: 'country' },
  { field: 'status' },
];

const collapsed: DataSourcePropGroupRowsStateObject<string> = {
  expandedRows: [],
  collapsedRows: true,
};

// a reducer with a `field` fills the cells of the group rows in the column
// bound to that field
const aggregationReducers: DataSourcePropAggregationReducers<Order> = {
  amount: {
    field: 'amount',
    initialValue: 0,
    reducer: (total: number, amount: number) => total + amount,
  },
  quantity: {
    field: 'quantity',
    initialValue: 0,
    reducer: (total: number, quantity: number) => total + quantity,
    done: (total: number, rows) => (rows.length ? total / rows.length : 0),
  },
};

const groupColumn: Partial<InfiniteTableColumn<Order>> = {
  header: 'Country / Status',
  defaultWidth: 240,
  renderGroupValue: ({ value, rowInfo }) => `${value} (${rowInfo.groupCount})`,
};

const columns: InfiniteTablePropColumns<Order> = {
  id: { field: 'id', header: 'ID', type: 'number', defaultWidth: 80 },
  customer: { field: 'customer', header: 'Customer' },
  product: { field: 'product', header: 'Product' },
  quantity: {
    field: 'quantity',
    header: 'Quantity',
    type: 'number',
    align: 'end',
    renderGroupValue: ({ value }) =>
      typeof value === 'number' ? value.toFixed(1) : null,
  },
  amount: {
    field: 'amount',
    header: 'Amount',
    type: 'number',
    align: 'end',
    valueFormat: {
      number: { style: 'currency', currency: 'USD' },
      locale: 'en-US',
    },
  },
  orderedAt: { field: 'orderedAt', header: 'Ordered' },
};

const fill = { style: { height: '100%' } };

export function OrdersGrid() {
  return (
    <DataSource<Order>
      data={orders}
      primaryKey="id"
      groupBy={groupBy}
      defaultGroupRowsState={collapsed}
      aggregationReducers={aggregationReducers}
    >
      <InfiniteTable<Order>
        domProps={fill}
        columns={columns}
        groupColumn={groupColumn}
      />
    </DataSource>
  );
}
