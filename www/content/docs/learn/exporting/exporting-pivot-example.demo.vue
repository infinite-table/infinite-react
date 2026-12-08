<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import {
  DataSource,
  GroupRowsState,
  InfiniteTable,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';
import type {
  DataSourceApi,
  DataSourceData,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  ExcelExportOptions,
  ExportHeaderCell,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  stack: string;
  preferredLanguage: string;
  canDesign: 'yes' | 'no';
  hobby: string;
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const groupBy: DataSourcePropGroupBy<Developer> = [
  { field: 'stack' },
  { field: 'preferredLanguage' },
];

// the frontend group starts collapsed - in the grid and in the file
const groupRowsState = new GroupRowsState({
  expandedRows: true,
  collapsedRows: [['frontend']],
});

const salary: DataSourcePropAggregationReducers<Developer>[string] = {
  field: 'salary',
  name: 'Salary',
  initialValue: 0,
  reducer: (sum: number, value: number) => sum + value,
};
const averageAge: DataSourcePropAggregationReducers<Developer>[string] = {
  field: 'age',
  name: 'Average age',
  initialValue: 0,
  reducer: (sum: number, value: number) => sum + value,
  done: (sum: number, items: Developer[]) =>
    items.length ? sum / items.length : 0,
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  stack: { field: 'stack', header: 'Stack' },
  preferredLanguage: { field: 'preferredLanguage', header: 'Language' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

const groupColumn = { defaultWidth: 190 };

const exportOptions: ExcelExportOptions<Developer> = {
  fileName: 'salaries-pivot',
  labels: {
    // the header of the group column
    rowLabels: 'Stack / Language',
    grandTotal: 'All developers',
  },
  // the pivot columns: a format for each aggregation
  numberFormat: (column) =>
    column.pivotAggregator?.id === 'age'
      ? '0.0'
      : column.pivotAggregator
      ? '#,##0'
      : undefined,
};

// the same pivot as a native PivotTable, with its rows on a second sheet
const pivotTableOptions: ExcelExportOptions<Developer> = {
  pivotTable: true,
  fileName: 'salaries-pivot-table',
  labels: {
    // the captions of the table
    rowLabels: 'Stack / Language',
    grandTotal: 'All developers',
    // the sheet with the rows
    dataSheet: 'Developers',
  },
  // a value field takes the format of the column it reads
  numberFormat: (column) =>
    column.id === 'salary' ? '#,##0' : column.id === 'age' ? '0.0' : undefined,
};

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const api = shallowRef<InfiniteTableApi<Developer> | null>(null);
const byHobby = ref(false);
const withAge = ref(false);
const headerRows = shallowRef<ExportHeaderCell[][]>([]);

const pivotBy = computed<DataSourcePivotBy<Developer>[]>(() =>
  byHobby.value
    ? [{ field: 'canDesign' }, { field: 'hobby' }]
    : [{ field: 'canDesign' }],
);
const reducers = computed(() => {
  const result: DataSourcePropAggregationReducers<Developer> = { salary };
  if (withAge.value) {
    result.age = averageAge;
  }
  return result;
});

watch([byHobby, withAge], () => {
  headerRows.value = [];
});

const onReady = (value: {
  api: InfiniteTableApi<Developer>;
  dataSourceApi: DataSourceApi<Developer>;
}) => {
  api.value = value.api;
};

const exportFile = () => {
  exportToExcel(api.value!, exportOptions).catch(console.error);
};

const exportPivotTable = () => {
  exportToExcel(api.value!, pivotTableOptions).catch(console.error);
};

const showHeader = () => {
  headerRows.value = getExportData(api.value!).headerRows;
};

const text = (cell: ExportHeaderCell) =>
  cell && cell.value != null ? String(cell.value) : '';
</script>

<template>
  <div
    style="
      color: var(--infinite-cell-color);
      padding: 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    "
  >
    <button :style="buttonStyle" :disabled="!api" @click="exportFile">
      Export to Excel
    </button>
    <button :style="buttonStyle" :disabled="!api" @click="exportPivotTable">
      Export as a PivotTable
    </button>
    <button :style="buttonStyle" :disabled="!api" @click="showHeader">
      Show the exported header
    </button>
    <label><input v-model="byHobby" type="checkbox" />Pivot by hobby too</label>
    <label
      ><input v-model="withAge" type="checkbox" />Add the average age</label
    >
  </div>
  <table
    v-if="headerRows.length"
    style="
      color: var(--infinite-cell-color);
      border-collapse: collapse;
      margin: 0 10px 10px;
      font-size: 12px;
    "
  >
    <tbody>
      <tr v-for="(row, rowIndex) in headerRows" :key="rowIndex">
        <template v-for="(cell, columnIndex) in row" :key="columnIndex">
          <td
            v-if="cell"
            :colspan="cell.colSpan ?? 1"
            style="
              border: 1px solid currentColor;
              padding: 2px 6px;
              text-align: center;
            "
          >
            {{ text(cell) }}
          </td>
        </template>
      </tr>
    </tbody>
  </table>
  <DataSource
    primaryKey="id"
    :data="dataSource"
    :groupBy="groupBy"
    :pivotBy="pivotBy"
    :aggregationReducers="reducers"
    :defaultGroupRowsState="groupRowsState"
  >
    <template #default="{ pivotColumns, pivotColumnGroups }">
      <InfiniteTable
        debugId="exporting-pivot-example"
        :columns="columns"
        :pivotColumns="pivotColumns"
        :pivotColumnGroups="pivotColumnGroups"
        groupRenderStrategy="single-column"
        :groupColumn="groupColumn"
        pivotTotalColumnPosition="end"
        pivotGrandTotalColumnPosition="end"
        :columnDefaultWidth="120"
        :onReady="onReady"
      />
    </template>
  </DataSource>
</template>
