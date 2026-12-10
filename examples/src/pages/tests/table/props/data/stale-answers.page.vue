<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import {
  columns,
  data,
  domProps,
  shouldReloadData,
} from './stale-answers.data';
</script>

<template>
  <DataSource :data="data" primaryKey="id" :shouldReloadData="shouldReloadData">
    <InfiniteTable :domProps="domProps" :columns="columns" />
  </DataSource>
</template>
