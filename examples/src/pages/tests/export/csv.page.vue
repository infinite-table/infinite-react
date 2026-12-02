<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import { csvColumns, csvRows } from './csv.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToCsv(api, { fileName: 'data' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export CSV</button>
  <DataSource primaryKey="id" :data="csvRows">
    <InfiniteTable
      :columns="csvColumns"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
