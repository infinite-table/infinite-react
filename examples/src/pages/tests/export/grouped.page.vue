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
  sales,
  salesColumns,
  salesGroupBy,
  salesGroupRowsState,
  salesReducers,
} from './grouped.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'grouped' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <DataSource
    primaryKey="id"
    :data="sales"
    :groupBy="salesGroupBy"
    :aggregationReducers="salesReducers"
    :defaultGroupRowsState="salesGroupRowsState"
  >
    <InfiniteTable
      :columns="salesColumns"
      groupRenderStrategy="single-column"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
