<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-vue';
import type {
  DataSourceApi,
  DataSourceData,
  InfiniteTableApi,
  InfiniteTableColumn,
  InfiniteTablePropColumns,
  InfiniteTablePropRowStyle,
} from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  canDesign: 'yes' | 'no';
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  // a style object
  stack: { field: 'stack', header: 'Stack', style: { fontStyle: 'italic' } },
  // alignment
  canDesign: { field: 'canDesign', header: 'Can Design', align: 'center' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: {
    field: 'salary',
    header: 'Salary',
    type: 'number',
    // a header style object
    headerStyle: { color: '#1e9e64' },
    // a style function
    style: ({ value }) =>
      value >= 100_000 ? { color: '#1e9e64', fontWeight: 'bold' } : undefined,
  },
};

// the developers who can design are tinted: text and fill, so the
// colours read the same on any background
const rowStyle: InfiniteTablePropRowStyle<Developer> = ({ data }) =>
  data?.canDesign === 'yes'
    ? { backgroundColor: '#fff4d6', color: '#5c4400' }
    : undefined;

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const api = shallowRef<InfiniteTableApi<Developer> | null>(null);
const styles = ref(true);
const theme = ref(false);
const search = ref('');

// the cells that match the search are highlighted on screen only
const cellStyle = computed<InfiniteTableColumn<Developer>['style']>(() => {
  const text = search.value.toLowerCase();
  return ({ value, inExport }) =>
    !inExport &&
    text &&
    String(value ?? '')
      .toLowerCase()
      .includes(text)
      ? { backgroundColor: '#ffe066', color: '#000000' }
      : undefined;
});

const onReady = (value: {
  api: InfiniteTableApi<Developer>;
  dataSourceApi: DataSourceApi<Developer>;
}) => {
  api.value = value.api;
};

const exportFile = () => {
  exportToExcel(api.value!, {
    styles: styles.value,
    theme: theme.value,
    fileName: 'styled-developers',
  }).catch(console.error);
};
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
    <label><input v-model="styles" type="checkbox" />The grid's styles</label>
    <label><input v-model="theme" type="checkbox" />The theme's look</label>
    <label>Highlight (on screen only): <input v-model="search" /></label>
  </div>
  <DataSource primaryKey="id" :data="dataSource">
    <InfiniteTable
      debugId="export-styles-example"
      :columns="columns"
      :rowStyle="rowStyle"
      :cellStyle="cellStyle"
      :columnDefaultWidth="120"
      :onReady="onReady"
    />
  </DataSource>
</template>
