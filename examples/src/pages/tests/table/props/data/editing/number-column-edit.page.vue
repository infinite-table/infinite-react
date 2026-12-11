<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import { data, height100DomProps } from './common';

const columns: Record<string, any> = {
  id: { field: 'id', defaultEditable: false },
  firstName: { field: 'firstName' },
  age: { field: 'age', type: 'number' },
  stack: { field: 'stack' },
};
</script>

<template>
  <DataSource :data="data" primaryKey="id">
    <InfiniteTable
      :domProps="height100DomProps"
      :columnDefaultEditable="true"
      :columnDefaultWidth="150"
      :columns="columns"
    />
  </DataSource>
</template>
