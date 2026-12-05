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
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

import { generateSales, months, totalUnits, unitsSold } from './sales-data';
import type { Sale } from './sales-data';

const ROW_COUNT = 200_000;
// a plain array, not a deep ref: the rows stay plain objects
const sales = generateSales(ROW_COUNT);

const columns: InfiniteTablePropColumns<Sale> = {
  id: { field: 'id', header: 'Id', type: 'number', defaultWidth: 90 },
  product: { field: 'product', header: 'Product', defaultWidth: 150 },
  region: { field: 'region', header: 'Region' },
  // a column per month, computed from the row
  ...Object.fromEntries(
    months.map((month, index) => [
      `month${index}`,
      {
        header: month,
        type: 'number',
        valueGetter: ({ data }: { data: Sale }) => unitsSold(data, index),
      },
    ]),
  ),
  total: {
    header: 'Total',
    type: 'number',
    valueGetter: ({ data }) => totalUnits(data),
  },
};

type Progress = { done: number; total: number };

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const api = shallowRef<InfiniteTableApi<Sale> | null>(null);
const progress = ref<Progress | null>(null);
const status = ref('');
let controller: AbortController | null = null;

const onReady = (value: {
  api: InfiniteTableApi<Sale>;
  dataSourceApi: DataSourceApi<Sale>;
}) => {
  api.value = value.api;
};

const exportFile = () => {
  const current = new AbortController();
  controller = current;
  status.value = '';
  progress.value = { done: 0, total: ROW_COUNT };

  exportToExcel(api.value!, {
    fileName: 'sales',
    signal: current.signal,
    // at the start, at most every 100 ms, and at the end. The object is
    // reused: copy what you keep
    onProgress: ({ done, total }) => {
      progress.value = { done, total: total ?? 0 };
    },
  })
    .then(
      (blob) => {
        status.value = `Exported sales.xlsx (${(blob.size / 1e6).toFixed(1)} MB)`;
      },
      (error) => {
        status.value =
          error.name === 'AbortError'
            ? 'Cancelled: nothing was downloaded'
            : `The export failed: ${error.message}`;
      },
    )
    .finally(() => {
      controller = null;
      progress.value = null;
    });
};

const cancel = () => controller?.abort();

const count = (n: number) => n.toLocaleString('en-US');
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
    <button
      :style="buttonStyle"
      :disabled="!api || !!progress"
      @click="exportFile"
    >
      Export {{ count(ROW_COUNT) }} rows
    </button>
    <button :style="buttonStyle" :disabled="!progress" @click="cancel">
      Cancel
    </button>
    <template v-if="progress">
      <progress :max="progress.total" :value="progress.done" />
      <span
        >{{ count(progress.done) }} of {{ count(progress.total) }} rows</span
      >
    </template>
    <span v-else>{{ status }}</span>
  </div>
  <DataSource primaryKey="id" :data="sales">
    <InfiniteTable
      debugId="excel-export-progress-example"
      :columns="columns"
      :columnDefaultWidth="90"
      :onReady="onReady"
    />
  </DataSource>
</template>
