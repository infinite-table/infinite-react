<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import { columns, domProps, shipments } from './sorting-date-strings.data';
</script>

<template>
  <DataSource :data="shipments" primaryKey="id">
    <InfiniteTable :domProps="domProps" :columns="columns" />
  </DataSource>
</template>
