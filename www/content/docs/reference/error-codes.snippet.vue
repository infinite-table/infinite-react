<!--
  Code shown on the Vue version of error-codes.page.md: the sibling of
  error-codes.snippet.tsx, with the same `#region` names. Type-checked with
  vue-tsc against the current source.
-->
<script setup lang="ts">
import { DataSource, InfiniteTable, debug } from '@infinite-table/infinite-vue';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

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
declare const myLogger: { warn: (message: string) => void };

function muteWarnings() {
  //#region mute-a-warning
  // keep LAYOUT001 out of the console, for all the grids
  debug.onLogIntent('IT:*:DevWarning:LAYOUT001', (intent) => {
    intent.preventDefault();
  });
  //#endregion

  //#region send-the-warnings-elsewhere
  // all the warnings go to your logger, and none to the console
  const stopListening = debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    intent.preventDefault();
    myLogger.warn(intent.args[0]);
  });
  //#endregion

  //#region collect-the-warnings-in-a-test
  const warnings: string[] = [];
  debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    warnings.push(intent.args[0]);
  });

  // render the grid, then
  // expect(warnings).toEqual([]);
  //#endregion

  return { stopListening, warnings };
}

muteWarnings();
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
