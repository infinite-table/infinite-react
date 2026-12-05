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
  complexColumns,
  complexGroupBy,
  complexGroupColumn,
  complexGroupRowsState,
  complexPivotBy,
  complexReducers,
  loadDevelopers,
} from './pivot-complex.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

let api: unknown = null;
const onReady = (event: { api: unknown }) => {
  api = event.api;
};
const exportFile = () => {
  exportToExcel(api, { fileName: 'pivot-complex' });
};
const exportPivotTable = () => {
  exportToExcel(api, { fileName: 'pivot-complex-native', pivotTable: true });
};
</script>

<template>
  <button data-name="export" @click="exportFile">Export</button>
  <button data-name="export-pivot-table" @click="exportPivotTable">
    Export as a PivotTable
  </button>
  <DataSource
    primaryKey="id"
    :data="loadDevelopers"
    :groupBy="complexGroupBy"
    :pivotBy="complexPivotBy"
    :aggregationReducers="complexReducers"
    :defaultGroupRowsState="complexGroupRowsState"
  >
    <template #default="{ pivotColumns, pivotColumnGroups }">
      <InfiniteTable
        :columns="complexColumns"
        :pivotColumns="pivotColumns"
        :pivotColumnGroups="pivotColumnGroups"
        pivotGrandTotalColumnPosition="end"
        groupRenderStrategy="single-column"
        :groupColumn="complexGroupColumn"
        :columnDefaultWidth="100"
        :domProps="exportDomProps"
        :onReady="onReady"
      />
    </template>
  </DataSource>
</template>
