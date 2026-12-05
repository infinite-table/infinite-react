<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import { columnGroups, groupColumns, people } from './column-groups.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'column-groups' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <DataSource primaryKey="id" :data="people">
    <InfiniteTable
      :columns="groupColumns"
      :columnGroups="columnGroups"
      :columnDefaultWidth="100"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
