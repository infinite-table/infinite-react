<script setup lang="ts">
import { ref } from 'vue';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import { itemColumns, loadItems } from './errors.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

const mounted = ref(true);
let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'items' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <button data-name="toggle-grid" @click="mounted = !mounted">
    Mount / unmount the grid
  </button>
  <DataSource v-if="mounted" primaryKey="id" :data="loadItems">
    <InfiniteTable
      :columns="itemColumns"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
