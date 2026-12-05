<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import {
  orderColumns,
  orderColumnTypes,
  orders,
  pivotGroupBy,
  pivotPivotBy,
  pivotReducers,
  valueFormatDomProps,
} from './value-format.data';
</script>

<template>
  <DataSource
    primaryKey="id"
    :data="orders"
    :groupBy="pivotGroupBy"
    :pivotBy="pivotPivotBy"
    :aggregationReducers="pivotReducers"
  >
    <template #default="{ pivotColumns, pivotColumnGroups }">
      <InfiniteTable
        :columns="orderColumns"
        :columnTypes="orderColumnTypes"
        :pivotColumns="pivotColumns"
        :pivotColumnGroups="pivotColumnGroups"
        groupRenderStrategy="single-column"
        :columnDefaultWidth="130"
        :domProps="valueFormatDomProps"
      />
    </template>
  </DataSource>
</template>
