<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-vue';
import type {
  DataSourceApi,
  ExcelIntlFormat,
  InfiniteTableApi,
  InfiniteTableComputedColumn,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

import { orders } from './orders-data';
import type { Order } from './orders-data';

// the same options format the grid and the file
const euro: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR' };
const euroFormat = new Intl.NumberFormat(undefined, euro);
const percentFormat = new Intl.NumberFormat(undefined, {
  style: 'percent',
  minimumFractionDigits: 1,
});

const columns: InfiniteTablePropColumns<Order> = {
  product: { field: 'product', header: 'Product', defaultWidth: 200 },
  customer: { field: 'customer', header: 'Customer' },
  unitPrice: {
    field: 'unitPrice',
    header: 'Unit Price',
    type: 'number',
    valueFormatter: ({ value }) => euroFormat.format(value),
  },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  discount: {
    field: 'discount',
    header: 'Discount',
    type: 'number',
    valueFormatter: ({ value }) => percentFormat.format(value),
  },
  total: {
    header: 'Total',
    type: 'number',
    valueGetter: ({ data }) =>
      Math.round(data.unitPrice * data.quantity * (1 - data.discount) * 100) /
      100,
    valueFormatter: ({ value }) => euroFormat.format(value),
  },
  orderDate: {
    field: 'orderDate',
    header: 'Order Date',
    type: 'date',
    // yyyy-mm-dd, in local time
    valueFormatter: ({ value }) => value.toLocaleDateString('en-CA'),
  },
};

// one format per column, for its number and date cells
function numberFormat(
  column: InfiniteTableComputedColumn<Order>,
): string | ExcelIntlFormat | undefined {
  switch (column.id) {
    case 'unitPrice':
    case 'total':
      // Intl options, translated into an Excel format code
      return { number: euro };
    case 'discount':
      // an Excel format code
      return '0.0%';
    case 'orderDate':
      return 'yyyy-mm-dd';
  }
  return undefined;
}

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const api = shallowRef<InfiniteTableApi<Order> | null>(null);
const status = ref('');

const onReady = (value: {
  api: InfiniteTableApi<Order>;
  dataSourceApi: DataSourceApi<Order>;
}) => {
  api.value = value.api;
};

const exportOrders = () => {
  exportToExcel(api.value!, { numberFormat, fileName: 'orders' }).then(
    (blob) => {
      status.value = `Exported orders.xlsx (${blob.size} bytes)`;
    },
    (error) => {
      status.value = `The export failed: ${error.message}`;
    },
  );
};
</script>

<template>
  <div
    style="
      color: var(--infinite-cell-color);
      padding: 10px;
      display: flex;
      align-items: center;
      gap: 8px;
    "
  >
    <button :style="buttonStyle" :disabled="!api" @click="exportOrders">
      Export to Excel
    </button>
    <span>{{ status }}</span>
  </div>
  <DataSource primaryKey="id" :data="orders">
    <InfiniteTable
      debugId="excel-export-number-format-example"
      :columns="columns"
      :columnDefaultWidth="120"
      :onReady="onReady"
    />
  </DataSource>
</template>
