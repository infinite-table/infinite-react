<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import { flatColumns, flatRows } from './flat.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'flat-export' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <DataSource primaryKey="id" :data="flatRows">
    <InfiniteTable
      :columns="flatColumns"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
