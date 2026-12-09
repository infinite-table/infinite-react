<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

type Row = { id: number; name: string };

const data: Row[] = Array.from({ length: 50 }, (_, id) => ({
  id,
  name: `Row ${id}`,
}));

const columns: InfiniteTablePropColumns<Row> = {
  id: { field: 'id' },
  name: { field: 'name' },
};
</script>

<template>
  <!-- the container has no height, so the grid has none either: see the spec -->
  <div id="container">
    <DataSource primaryKey="id" :data="data">
      <InfiniteTable
        debugId="dev-checks"
        :columns="columns"
        style="height: 100%"
      />
    </DataSource>
  </div>
</template>
