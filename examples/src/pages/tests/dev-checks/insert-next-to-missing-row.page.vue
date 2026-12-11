<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

type Row = { id: number; name: string };

const data: Row[] = [1, 2, 3].map((id) => ({ id, name: `Row ${id}` }));

const columns: InfiniteTablePropColumns<Row> = {
  id: { field: 'id' },
  name: { field: 'name' },
};
</script>

<template>
  <!-- the spec inserts rows with the DataSource api -->
  <DataSource primaryKey="id" :data="data">
    <InfiniteTable :columns="columns" style="height: 400px" />
  </DataSource>
</template>
