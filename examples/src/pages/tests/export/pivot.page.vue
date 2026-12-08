<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import {
  orderColumns,
  orderGroupBy,
  orderPivotBy,
  orderReducers,
  orders,
} from './pivot.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'pivot' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <DataSource
    primaryKey="id"
    :data="orders"
    :groupBy="orderGroupBy"
    :pivotBy="orderPivotBy"
    :aggregationReducers="orderReducers"
  >
    <template #default="{ pivotColumns, pivotColumnGroups }">
      <InfiniteTable
        :columns="orderColumns"
        :pivotColumns="pivotColumns"
        :pivotColumnGroups="pivotColumnGroups"
        :columnDefaultWidth="110"
        :domProps="exportDomProps"
        :onReady="onReady"
      />
    </template>
  </DataSource>
</template>
