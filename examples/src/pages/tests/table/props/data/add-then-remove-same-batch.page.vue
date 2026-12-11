<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import {
  insertData as data,
  insertDataColumns as columns,
  height100DomProps,
} from './common';
</script>

<template>
  <DataSource :data="data" primaryKey="id">
    <InfiniteTable
      :domProps="height100DomProps"
      :columnDefaultWidth="100"
      :columns="columns"
    />
  </DataSource>
</template>
