import '@infinite-table/infinite-react/index.css';
import {
  DataSource,
  InfiniteTable,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { orders, type Order } from './orders';

const columns: InfiniteTablePropColumns<Order> = {
  id: { field: 'id', header: 'ID', type: 'number', defaultWidth: 80 },
  customer: { field: 'customer', header: 'Customer' },
  country: { field: 'country', header: 'Country' },
  status: { field: 'status', header: 'Status' },
  product: { field: 'product', header: 'Product' },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  amount: { field: 'amount', header: 'Amount', type: 'number' },
  orderedAt: { field: 'orderedAt', header: 'Ordered' },
};

const fill = { style: { height: '100%' } };

export function OrdersGrid() {
  return (
    <DataSource<Order> data={orders} primaryKey="id">
      <InfiniteTable<Order>
        columns={columns}
        domProps={fill}
        // with a license key, the grid shows no footer
        licenseKey={import.meta.env.VITE_INFINITE_LICENSE_KEY}
      />
    </DataSource>
  );
}
