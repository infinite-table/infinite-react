<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
} from '@infinite-table/infinite-vue';
import type {
  CsvExportOptions,
  CsvFormatOptions,
  DataSourceApi,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

import { orders } from './orders-data';
import type { Order } from './orders-data';

const columns: InfiniteTablePropColumns<Order> = {
  product: { field: 'product', header: 'Product', defaultWidth: 200 },
  customer: { field: 'customer', header: 'Customer' },
  unitPrice: { field: 'unitPrice', header: 'Unit Price', type: 'number' },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  discount: { field: 'discount', header: 'Discount', type: 'number' },
  orderDate: { field: 'orderDate', header: 'Order Date', type: 'date' },
  note: { field: 'note', header: 'Note', defaultWidth: 220 },
};

type FormatName = 'locale' | 'fixed' | 'semicolon';

const formats: Record<FormatName, CsvFormatOptions> = {
  // the defaults follow the browser's locale
  locale: {},
  // the same file in every browser, for programs that read it
  fixed: { separator: ',', decimalSeparator: '.' },
  // what Excel reads in locales with a decimal comma
  semicolon: { separator: ';', decimalSeparator: ',' },
};

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const api = shallowRef<InfiniteTableApi<Order> | null>(null);
const format = ref<FormatName>('locale');
const escapeFormulas = ref(true);
const text = ref('');

const options = computed<CsvExportOptions<Order>>(() => ({
  ...formats[format.value],
  escapeFormulas: escapeFormulas.value,
}));

const onReady = (value: {
  api: InfiniteTableApi<Order>;
  dataSourceApi: DataSourceApi<Order>;
}) => {
  api.value = value.api;
};

const download = () => {
  exportToCsv(api.value!, { ...options.value, fileName: 'orders' }).catch(
    console.error,
  );
};

const show = () => {
  exportToCsv(api.value!, { ...options.value, download: false })
    .then((blob) => blob.text())
    .then((value) => {
      text.value = value;
    }, console.error);
};
</script>

<template>
  <div
    style="
      color: var(--infinite-cell-color);
      padding: 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    "
  >
    <select v-model="format">
      <option value="locale">The browser's locale</option>
      <option value="fixed">Comma separated, decimal point</option>
      <option value="semicolon">Semicolon separated, decimal comma</option>
    </select>
    <label
      ><input v-model="escapeFormulas" type="checkbox" />Escape formulas</label
    >
    <button :style="buttonStyle" :disabled="!api" @click="download">
      Download CSV
    </button>
    <button :style="buttonStyle" :disabled="!api" @click="show">
      Show the CSV
    </button>
  </div>
  <pre
    v-if="text"
    style="
      color: var(--infinite-cell-color);
      margin: 0 10px 10px;
      padding: 8px;
      max-height: 150px;
      overflow: auto;
      font-size: 12px;
      border: 1px solid currentColor;
    "
    >{{ text }}</pre
  >
  <DataSource primaryKey="id" :data="orders">
    <InfiniteTable
      debugId="csv-export-example"
      :columns="columns"
      :columnDefaultWidth="110"
      :onReady="onReady"
    />
  </DataSource>
</template>
