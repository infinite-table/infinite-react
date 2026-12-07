<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-vue';
import type {
  DataSourceApi,
  DataSourceData,
  ExportHeaderCell,
  InfiniteTableApi,
  InfiniteTablePropColumnGroups,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  preferredLanguage: string;
  stack: string;
  canDesign: 'yes' | 'no';
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columnGroups: InfiniteTablePropColumnGroups = {
  person: { header: 'Person' },
  location: { header: 'Location' },
  work: { header: 'Work' },
  skills: { header: 'Skills', columnGroup: 'work' },
};

const columns: InfiniteTablePropColumns<Developer> = {
  id: { field: 'id', header: 'Id', type: 'number', defaultWidth: 80 },
  firstName: {
    field: 'firstName',
    header: 'First Name',
    columnGroup: 'person',
  },
  lastName: { field: 'lastName', header: 'Last Name', columnGroup: 'person' },
  country: { field: 'country', header: 'Country', columnGroup: 'location' },
  city: { field: 'city', header: 'City', columnGroup: 'location' },
  stack: { field: 'stack', header: 'Stack', columnGroup: 'skills' },
  preferredLanguage: {
    field: 'preferredLanguage',
    header: 'Language',
    columnGroup: 'skills',
  },
  canDesign: { field: 'canDesign', header: 'Can Design', columnGroup: 'work' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// the id column is frozen in the file too
const pinning = { id: 'start' } as const;

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const api = shallowRef<InfiniteTableApi<Developer> | null>(null);
const leafOnly = ref(false);
const headerRows = shallowRef<ExportHeaderCell[][]>([]);

const headers = computed(() => (leafOnly.value ? 'leaf' : true));

const onReady = (value: {
  api: InfiniteTableApi<Developer>;
  dataSourceApi: DataSourceApi<Developer>;
}) => {
  api.value = value.api;
};

const exportFile = () => {
  exportToExcel(api.value!, {
    headers: headers.value,
    fileName: 'column-groups',
  }).catch(console.error);
};

const showHeader = () => {
  headerRows.value = getExportData(api.value!, {
    headers: headers.value,
  }).headerRows;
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
    <button :style="buttonStyle" :disabled="!api" @click="showHeader">
      Show the exported header
    </button>
    <label
      ><input v-model="leafOnly" type="checkbox" />Leaf header row only</label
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
  <DataSource primaryKey="id" :data="dataSource">
    <InfiniteTable
      debugId="excel-export-column-groups-example"
      :columns="columns"
      :columnGroups="columnGroups"
      :defaultColumnPinning="pinning"
      :columnDefaultWidth="120"
      :onReady="onReady"
    />
  </DataSource>
</template>
