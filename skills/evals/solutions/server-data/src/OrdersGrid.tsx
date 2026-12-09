import '@infinite-table/infinite-react/index.css';
import {
  DataSource,
  InfiniteTable,
  type DataSourceData,
  type DataSourcePropFilterValue,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import type { Order } from './order';

// the grid is 100px high unless it gets a height of its own
const fill = { style: { height: '100%' } };
const lazyLoad = { batchSize: 50 };
const noFilters: DataSourcePropFilterValue<Order> = [];

// called for every batch, and again when the sorting or a filter changes
const loadOrders: DataSourceData<Order> = async ({
  lazyLoadStartIndex = 0,
  lazyLoadBatchSize = lazyLoad.batchSize,
  sortInfo,
  filterValue,
}) => {
  const params = new URLSearchParams({
    offset: String(lazyLoadStartIndex),
    limit: String(lazyLoadBatchSize),
  });
  const sort = Array.isArray(sortInfo) ? sortInfo[0] : sortInfo;
  if (sort) {
    params.set('sort', `${sort.dir === -1 ? '-' : ''}${String(sort.field)}`);
  }
  for (const { field, filter } of filterValue ?? []) {
    if (field && filter.value) {
      params.set(String(field), filter.value);
    }
  }
  const response = await fetch(`/api/orders?${params}`);
  if (!response.ok) {
    throw new Error(`The orders didn't load: ${response.status}`);
  }
  const { items, total } = (await response.json()) as {
    items: Order[];
    total: number;
  };
  return { data: items, totalCount: total };
};

const columns: InfiniteTablePropColumns<Order> = {
  id: {
    field: 'id',
    header: 'ID',
    type: 'number',
    defaultWidth: 90,
    defaultFilterable: false,
  },
  customer: { field: 'customer', header: 'Customer' },
  country: { field: 'country', header: 'Country' },
  status: { field: 'status', header: 'Status', defaultFilterable: false },
  product: { field: 'product', header: 'Product', defaultFilterable: false },
  quantity: {
    field: 'quantity',
    header: 'Quantity',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
  },
  amount: {
    field: 'amount',
    header: 'Amount',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
  },
};

export function OrdersGrid() {
  return (
    <DataSource<Order>
      data={loadOrders}
      primaryKey="id"
      lazyLoad={lazyLoad}
      defaultFilterValue={noFilters}
    >
      <InfiniteTable<Order>
        domProps={fill}
        columns={columns}
        columnDefaultWidth={150}
      />
    </DataSource>
  );
}
