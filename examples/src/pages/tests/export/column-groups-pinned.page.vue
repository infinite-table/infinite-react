<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import {
  columnPinning,
  people,
  pinnedColumnGroups,
  pinnedGroupColumns,
} from './column-groups-pinned.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'pinned-groups' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <DataSource primaryKey="id" :data="people">
    <InfiniteTable
      :columns="pinnedGroupColumns"
      :columnGroups="pinnedColumnGroups"
      :defaultColumnPinning="columnPinning"
      :columnDefaultWidth="100"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </DataSource>
</template>
