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
  orderColumnTypes,
  orderGroupBy,
  orderReducers,
  orders,
} from './column-props.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'column-props' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <DataSource
    primaryKey="id"
    :data="orders"
    :groupBy="orderGroupBy"
    :aggregationReducers="orderReducers"
  >
    <InfiniteTable
      :columns="orderColumns"
      :columnTypes="orderColumnTypes"
      groupRenderStrategy="single-column"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
