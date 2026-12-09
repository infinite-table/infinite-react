<!--
  Code shown on the Vue version of the "Getting Started" page: the sibling of
  grid-size.snippet.tsx, with the same `#region` name. Type-checked with
  vue-tsc against the current source.
-->
<script setup lang="ts">
import {
  DataSource,
  InfiniteTable,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Person = { id: number; firstName: string };

declare const data: Person[];
declare const columns: InfiniteTablePropColumns<Person>;
</script>

<template>
  <!-- #region grid-size -->
  <div style="height: 80vh">
    <DataSource :data="data" primaryKey="id">
      <!-- #highlight -->
      <InfiniteTable :columns="columns" style="height: 100%" />
    </DataSource>
  </div>
  <!-- #endregion -->
</template>
