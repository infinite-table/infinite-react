<!--
  Code shown on the Vue version of devtools.page.md: the sibling of
  devtools.snippet.tsx, with the same `#region` names. Type-checked with
  vue-tsc against the current source.
-->
<script setup lang="ts">
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  age: number;
};

declare const developers: Developer[];

//#region debug-id-app
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

const columns: InfiniteTablePropColumns<Developer> = {
  name: {
    field: 'firstName',
  },
  lastName: {
    field: 'lastName',
  },
  age: {
    field: 'age',
  },
};

// <DataSource primaryKey="id" :data="data">
//   <InfiniteTable debugId="simple" :columns="columns" /> // #highlight
// </DataSource>
//#endregion
</script>

<template>
  <!-- #region debug-id -->
  <!-- #highlight -->
  <InfiniteTable debugId="unique id for devtools" :columns="columns" />
  <!-- #endregion -->

  <DataSource primaryKey="id" :data="developers">
    <InfiniteTable debugId="simple" :columns="columns" />
  </DataSource>
</template>
