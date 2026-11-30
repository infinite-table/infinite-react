<script setup lang="ts">
import { ref } from 'vue';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  salary: number;
};

const data: Developer[] = Array.from({ length: 5 }, (_, index) => ({
  id: index,
  firstName: `Dev ${index}`,
  salary: 1000 + index * 10,
}));

const columns: Record<string, any> = {
  id: { field: 'id' },
  firstName: { field: 'firstName' },
  salary: { field: 'salary', type: 'number' },
};

const domProps = {
  style: {
    height: '80vh',
  },
};

// With a `debugId`, the grid shows up in the DevTools extension (the spec
// plays the extension's part). Only the grid has one: the DataSource gets it
// from the grid.
const visible = ref(true);
</script>

<template>
  <button @click="visible = false">remove</button>
  <DataSource v-if="visible" :data="data" primaryKey="id">
    <InfiniteTable
      debugId="extension"
      :domProps="domProps"
      :columns="columns"
      :columnDefaultWidth="150"
    />
  </DataSource>
</template>
