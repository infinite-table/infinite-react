<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

/**
 * Two grids in dark mode, from the mode className of a parent: one without
 * a license key (the "Powered by" footer) and one with an invalid key.
 */

type Person = {
  id: number;
  firstName: string;
  age: number;
};

const data: Person[] = Array.from({ length: 5 }, (_, index) => ({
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
  style: { height: '250px' },
};
</script>

<template>
  <div class="infinite-theme-mode--dark">
    <DataSource :data="data" primaryKey="id">
      <InfiniteTable
        licenseKey=""
        :columns="columns"
        :columnDefaultWidth="150"
        :domProps="domProps"
      />
    </DataSource>
    <DataSource :data="data" primaryKey="id">
      <InfiniteTable
        licenseKey="<INVALID>"
        :columns="columns"
        :columnDefaultWidth="150"
        :domProps="domProps"
      />
    </DataSource>
  </div>
</template>
