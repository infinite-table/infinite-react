<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  country: string;
  age: number;
};

const data: Developer[] = [
  { id: 1, firstName: 'Ana', country: 'Italy', age: 30 },
  { id: 2, firstName: 'Bob', country: 'Italy', age: 40 },
  { id: 3, firstName: 'Cid', country: 'France', age: 35 },
];

const columns: Record<string, any> = {
  id: { field: 'id', type: 'number', defaultWidth: 80 },
  firstName: { field: 'firstName' },
  country: { field: 'country' },
  age: { field: 'age', type: 'number' },
};

const domProps = {
  style: {
    height: '100%',
  },
};
</script>

<template>
  <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px">
    <div data-name="default" style="height: 220px">
      <DataSource primaryKey="id" :data="data">
        <InfiniteTable
          licenseKey=""
          :domProps="domProps"
          :columns="columns"
          :columnDefaultWidth="120"
        />
      </DataSource>
    </div>
    <div
      data-name="ocean"
      class="infinite-theme-name--ocean"
      style="height: 220px"
    >
      <DataSource primaryKey="id" :data="data">
        <InfiniteTable
          :domProps="domProps"
          :columns="columns"
          :columnDefaultWidth="120"
        />
      </DataSource>
    </div>
    <div data-name="scoped-dark" style="height: 220px; color-scheme: dark">
      <DataSource primaryKey="id" :data="data">
        <InfiniteTable
          :domProps="domProps"
          :columns="columns"
          :columnDefaultWidth="120"
        />
      </DataSource>
    </div>
  </div>
</template>
