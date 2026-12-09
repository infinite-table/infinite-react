<!--
  Code shown in the "TypeScript Types" section of the Vue "Getting Started"
  page: the sibling of typescript-types.snippet.tsx, with the same `#region`
  names. Type-checked with vue-tsc against the current source.
-->
<script setup lang="ts">
import { InfiniteTable, DataSource } from '@infinite-table/infinite-vue';
import type {
  InfiniteTablePropColumns,
  InfiniteTableProps,
  DataSourceProps,
} from '@infinite-table/infinite-vue';

declare const data: Developer[];

//#region generic-components
type Developer = {
  id: number;

  firstName: string;
  lastName: string;

  currency: string;
  salary: number;
};

// the type of the `columns` prop, bound to the type of the data
const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName' },
  salary: { field: 'salary', type: 'number' },
};

// <DataSource :data="data" primaryKey="id">
//   <InfiniteTable :columns="columns" />
// </DataSource>
//#endregion

//#region props-by-name
type ColumnSizing = InfiniteTableProps<Developer>['columnSizing'];
type Data = DataSourceProps<Developer>['data'];
//#endregion
</script>

<template>
  <DataSource :data="data" primaryKey="id">
    <InfiniteTable :columns="columns" />
  </DataSource>
</template>
