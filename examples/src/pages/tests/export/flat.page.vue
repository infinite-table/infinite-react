<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
  type ExportCellValue,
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
// the raw values instead of the formatted ones
const exportRaw = () => {
  exportToExcel(api, {
    fileName: 'flat-export',
    cell(options) {
      return {
        ...options.cell,
        value: options.rawValue as ExportCellValue,
      };
    },
  });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <button data-name="export-raw" @click="exportRaw">Export raw</button>
  <DataSource primaryKey="id" :data="flatRows">
    <InfiniteTable
      :columns="flatColumns"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
