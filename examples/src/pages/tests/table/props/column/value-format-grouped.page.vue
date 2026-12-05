<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import {
  groupedGroupBy,
  groupedReducers,
  orderColumns,
  orderColumnTypes,
  orders,
  valueFormatDomProps,
} from './value-format.data';
</script>

<template>
  <DataSource
    primaryKey="id"
    :data="orders"
    :groupBy="groupedGroupBy"
    :aggregationReducers="groupedReducers"
  >
    <InfiniteTable
      :columns="orderColumns"
      :columnTypes="orderColumnTypes"
      groupRenderStrategy="single-column"
      :columnDefaultWidth="130"
      :domProps="valueFormatDomProps"
    />
  </DataSource>
</template>
