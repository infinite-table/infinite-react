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
  developers,
  smallColumns,
  smallGroupBy,
  smallGroupColumn,
  smallGroupRowsState,
  smallPivotBy,
  smallReducers,
} from './pivot-small.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'pivot-small' });
};
const exportPivotTable = () => {
  exportToExcel(api, { fileName: 'pivot-small-native', pivotTable: true });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <button data-name="export-pivot-table" @click="exportPivotTable">
    Export as a PivotTable
  </button>
  <DataSource
    primaryKey="id"
    :data="developers"
    :groupBy="smallGroupBy"
    :pivotBy="smallPivotBy"
    :aggregationReducers="smallReducers"
    :defaultGroupRowsState="smallGroupRowsState"
  >
    <template #default="{ pivotColumns, pivotColumnGroups }">
      <InfiniteTable
        :columns="smallColumns"
        :pivotColumns="pivotColumns"
        :pivotColumnGroups="pivotColumnGroups"
        groupRenderStrategy="single-column"
        :groupColumn="smallGroupColumn"
        :columnDefaultWidth="130"
        :domProps="exportDomProps"
        :onReady="onReady"
      />
    </template>
  </DataSource>
</template>
