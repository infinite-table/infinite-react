<!--
  Code shown on the Vue version of error-codes.page.md: the sibling of
  error-codes.snippet.tsx, with the same `#region` names. Type-checked with
  vue-tsc against the current source.
-->
<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';
import type {
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

//#region css-import
import '@infinite-table/infinite-vue/index.css';
//#endregion

type Developer = {
  id: number;
  firstName: string;
  country: string;
  salary: number;
};

type Order = { country: string; orderNumber: number };

declare const orders: Order[];
declare const columns: InfiniteTablePropColumns<Developer>;
declare const developers: Developer[];
declare const loadDevelopers: () => Promise<Developer[]>;

const getOrderKey = (order: Order) => `${order.country}-${order.orderNumber}`;

//#region do-use-the-same-reference-of-the-data
// the same function on every render
const data = () => loadDevelopers();

// <DataSource primaryKey="id" :data="data" />
//#endregion

//#region unknown-filter-operator
const filterValue: DataSourcePropFilterValue<Developer> = [
  {
    field: 'firstName',
    // "string" has no "contains" operator: the filter is ignored
    filter: { type: 'string', operator: 'contains', value: 'Jo' },
  },
];
//#endregion

//#region known-filter-operator
const goodFilterValue: DataSourcePropFilterValue<Developer> = [
  {
    field: 'firstName',
    filter: { type: 'string', operator: 'includes', value: 'Jo' },
  },
  {
    field: 'salary',
    filter: { type: 'number', operator: 'gt', value: 50000 },
  },
];
//#endregion
</script>

<template>
  <!-- #region dont-dont-use-a-new-reference-of-the-data-prop -->
  <!-- this is a new function on every render -->
  <DataSource primaryKey="id" :data="() => loadDevelopers()" />
  <!-- #endregion -->

  <DataSource primaryKey="id" :data="data" />

  <!-- #region grid-with-a-height -->
  <DataSource primaryKey="id" :data="developers">
    <InfiniteTable :columns="columns" style="height: 500px" />
  </DataSource>
  <!-- #endregion -->

  <!-- #region grid-that-fills-its-parent -->
  <div style="height: 80vh; display: flex; flex-direction: column">
    <DataSource primaryKey="id" :data="developers">
      <InfiniteTable :columns="columns" style="flex: 1" />
    </DataSource>
  </div>
  <!-- #endregion -->

  <!-- #region composite-primary-key -->
  <!-- an order number is only unique in its country:
       const getOrderKey = (order) => `${order.country}-${order.orderNumber}` -->
  <DataSource :primaryKey="getOrderKey" :data="orders" />
  <!-- #endregion -->

  <!-- #region removed-props -->
  <!-- removed in version 10, so it is ignored -->
  <DataSource primaryKey="id" :data="loadDevelopers" sortMode="remote" />
  <!-- #endregion -->

  <!-- #region should-reload-data -->
  <DataSource
    primaryKey="id"
    :data="loadDevelopers"
    :shouldReloadData="{ sortInfo: true }"
  />
  <!-- #endregion -->

  <DataSource
    primaryKey="id"
    :data="developers"
    :defaultFilterValue="filterValue"
  />
  <DataSource
    primaryKey="id"
    :data="developers"
    :defaultFilterValue="goodFilterValue"
  />

  <!-- #region props-in-the-right-place -->
  <DataSource
    primaryKey="id"
    :data="developers"
    :defaultSortInfo="{ field: 'salary', dir: -1 }"
    :defaultGroupBy="[{ field: 'country' }]"
  >
    <InfiniteTable :columns="columns" :rowHeight="40" />
  </DataSource>
  <!-- #endregion -->
</template>
