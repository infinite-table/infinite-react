<script setup lang="ts">
import {
  TreeDataSource,
  TreeGrid,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import { fileColumns, fileNodes, fileTreeExpandState } from './tree.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'tree' });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <TreeDataSource
    primaryKey="id"
    nodesKey="children"
    :data="fileNodes"
    :defaultTreeExpandState="fileTreeExpandState"
  >
    <TreeGrid
      :columns="fileColumns"
      :domProps="exportDomProps"
      :onReady="onReady"
    />
  </TreeDataSource>
</template>
