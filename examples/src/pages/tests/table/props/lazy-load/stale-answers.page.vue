<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import { columns, data, domProps, lazyLoad } from './stale-answers.data';
</script>

<template>
  <DataSource :data="data" primaryKey="id" :lazyLoad="lazyLoad">
    <InfiniteTable :domProps="domProps" :columns="columns" />
  </DataSource>
</template>
