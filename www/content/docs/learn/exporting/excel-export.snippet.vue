<!--
  Code shown on the Vue version of the "Excel Export" page: the sibling of
  excel-export.snippet.tsx, for the regions that are not the same code in Vue
  (getting-the-api), and the Vue-only shallow-ref region. Type-checked with
  vue-tsc against the current source.

  The regions that are the same code in React and Vue are shown from the .tsx
  file (the fences marked `neutral` in the page).
-->
<script setup lang="ts">
//#region getting-the-api
import { shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-vue';
import type {
  DataSourceApi,
  InfiniteTableApi,
} from '@infinite-table/infinite-vue';

const api = shallowRef<InfiniteTableApi<Developer> | null>(null);

const onReady = (value: {
  api: InfiniteTableApi<Developer>;
  dataSourceApi: DataSourceApi<Developer>;
}) => {
  api.value = value.api;
};

// <button :disabled="!api" @click="exportToExcel(api!)">Export to Excel</button>
// <DataSource :data="data" primaryKey="id">
//   <InfiniteTable :columns="columns" :onReady="onReady" />
// </DataSource>
//#endregion

import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  salary: number;
};

declare const columns: InfiniteTablePropColumns<Developer>;

//#region shallow-ref
// a shallowRef: the rows stay plain objects, not reactive proxies
const data = shallowRef<Developer[]>([]);

fetch('/api/developers')
  .then((response) => response.json())
  .then((rows: Developer[]) => {
    // replace the array to update the grid
    data.value = rows;
  });
//#endregion
</script>

<template>
  <button :disabled="!api" @click="exportToExcel(api!)">Export to Excel</button>
  <DataSource :data="data" primaryKey="id">
    <InfiniteTable :columns="columns" :onReady="onReady" />
  </DataSource>
</template>
