<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-vue';
import type {
  DataSourceApi,
  InfiniteTableApi,
  InfiniteTableColumnValueFormat,
  InfiniteTableComputedColumn,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

import { orders } from './orders-data';
import type { Order } from './orders-data';

// Intl options: the grid formats the numbers with them, and so does the file
const euro: InfiniteTableColumnValueFormat = {
  number: { style: 'currency', currency: 'EUR' },
};

const columns: InfiniteTablePropColumns<Order> = {
  product: { field: 'product', header: 'Product', defaultWidth: 200 },
  customer: { field: 'customer', header: 'Customer' },
  unitPrice: {
    field: 'unitPrice',
    header: 'Unit Price',
    type: 'number',
    valueFormat: euro,
  },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  discount: {
    field: 'discount',
    header: 'Discount',
    type: 'number',
    valueFormat: { number: { style: 'percent', minimumFractionDigits: 1 } },
  },
  total: {
    header: 'Total',
    type: 'number',
    valueGetter: ({ data }) =>
      Math.round(data.unitPrice * data.quantity * (1 - data.discount) * 100) /
      100,
    valueFormat: euro,
  },
  orderDate: {
    field: 'orderDate',
    header: 'Order Date',
    type: 'date',
    valueFormat: { date: { dateStyle: 'medium' } },
    // another format in the file only: an Excel format code
    exportNumberFormat: 'yyyy-mm-dd',
  },
};

// a format for this export only: the quantities, with a thousands separator
function numberFormat(
  column: InfiniteTableComputedColumn<Order>,
): string | undefined {
  return column.id === 'quantity' ? '#,##0' : undefined;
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
