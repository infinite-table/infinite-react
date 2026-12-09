import '@infinite-table/infinite-react/index.css';
import {
  DataSource,
  InfiniteTable,
  type DataSourcePropFilterValue,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { orders, type Order } from './orders';

const columns: InfiniteTablePropColumns<Order> = {
  id: {
    field: 'id',
    header: 'ID',
    type: 'number',
    defaultWidth: 110,
    renderSelectionCheckBox: true,
    defaultFilterable: false,
  },
  customer: { field: 'customer', header: 'Customer', defaultFlex: 1 },
  country: { field: 'country', header: 'Country', defaultFlex: 1 },
  status: {
    field: 'status',
    header: 'Status',
    defaultFilterable: false,
    renderValue: ({ data }) =>
      data?.status ? (
        <span className={`status status-${data.status.toLowerCase()}`}>
          {data.status}
        </span>
      ) : null,
  },
  product: { field: 'product', header: 'Product', defaultFilterable: false },
  quantity: {
    field: 'quantity',
    header: 'Quantity',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
    defaultEditable: true,
    // the editor is a text input: without these two, the order would get '7'
    getValueToPersist: ({ value }) => Number(value),
    shouldAcceptEdit: ({ value }) =>
      Number.isInteger(Number(value)) && Number(value) > 0,
  },
  amount: {
    field: 'amount',
    header: 'Amount',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
    valueFormat: {
      number: { style: 'currency', currency: 'USD' },
      locale: 'en-US',
    },
  },
  orderedAt: {
    field: 'orderedAt',
    header: 'Ordered',
    // '2026-03-04' strings: read as dates, sorted as text
    dataType: 'date',
    sortType: 'string',
    defaultFilterable: false,
    valueFormat: { date: { dateStyle: 'medium' }, locale: 'en-US' },
  },
};

// the grid is 100px high unless it gets a height of its own
const fill = { style: { height: '100%' } };
const noFilters: DataSourcePropFilterValue<Order> = [];

export function OrdersGrid({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <div className={`orders-grid infinite-theme-mode--${theme}`}>
      <DataSource<Order>
        data={orders}
        primaryKey="id"
        selectionMode="multi-row"
        defaultFilterValue={noFilters}
      >
        <InfiniteTable<Order>
          domProps={fill}
          columns={columns}
          columnDefaultWidth={130}
        />
      </DataSource>
    </div>
  );
}
