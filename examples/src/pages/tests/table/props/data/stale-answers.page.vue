<script setup lang="ts">
import { shallowRef } from 'vue';
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import {
  columns,
  data,
  domProps,
  makeData,
  shouldReloadData,
} from './stale-answers.data';

const dataFn = shallowRef(data);

(globalThis as any).newDataFunction = () => {
  dataFn.value = makeData();
};
</script>

<template>
  <DataSource
    :data="dataFn"
    primaryKey="id"
    :shouldReloadData="shouldReloadData"
  >
    <InfiniteTable :domProps="domProps" :columns="columns" />
  </DataSource>
</template>
