<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';

import { exposeExportFunctions } from './exportPage';
import {
  employeeColumns,
  employees,
  exposeGridApi,
  selectionDomProps,
} from './selection.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

const apis: Record<string, unknown> = {};
const onCellsReady = (event: { api: unknown }) => {
  apis.cells = event.api;
  exposeGridApi('cells', event.api);
};
const onRowsReady = (event: { api: unknown }) => {
  apis.rows = event.api;
  exposeGridApi('rows', event.api);
};
const exportCells = () => {
  exportToExcel(apis.cells, { cells: 'selected', fileName: 'selected-cells' });
};
const exportRows = () => {
  exportToExcel(apis.rows, { rows: 'selected', fileName: 'selected-rows' });
};
</script>

<template>
  <button data-name="export" @click="exportCells">
    Export the selected cells
  </button>
  <button data-name="export-rows" @click="exportRows">
    Export the selected rows
  </button>
  <div data-name="cell-grid">
    <DataSource primaryKey="id" :data="employees" selectionMode="multi-cell">
      <InfiniteTable
        :columns="employeeColumns"
        :domProps="selectionDomProps"
        :onReady="onCellsReady"
      />
    </DataSource>
  </div>
  <div data-name="row-grid">
    <DataSource primaryKey="id" :data="employees" selectionMode="multi-row">
      <InfiniteTable
        :columns="employeeColumns"
        :domProps="selectionDomProps"
        :onReady="onRowsReady"
      />
    </DataSource>
  </div>
</template>
