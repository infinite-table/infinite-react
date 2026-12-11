<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

type Person = {
  id: number;
  firstName: string;
  age: number;
};

const data: Person[] = Array.from({ length: 20 }, (_, index) => ({
  id: index,
  firstName: `Person ${index}`,
  age: 20 + index,
}));

const columns: InfiniteTablePropColumns<Person> = {
  id: { field: 'id', type: 'number' },
  firstName: { field: 'firstName' },
  age: { field: 'age', type: 'number' },
};

const domProps = {
  // light: the footer follows the mode of the grid
  className: 'infinite-theme-mode--light',
  style: { height: '80vh' },
};
</script>

<template>
  <DataSource :data="data" primaryKey="id">
    <!-- an empty string means no license key - the global
    InfiniteTable.licenseKey (set in main.ts) is not used -->
    <InfiniteTable
      licenseKey=""
      :columns="columns"
      :columnDefaultWidth="150"
      :domProps="domProps"
    />
  </DataSource>
</template>
