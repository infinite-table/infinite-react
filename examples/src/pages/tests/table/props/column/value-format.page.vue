<script setup lang="ts">
import { ref } from 'vue';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import {
  orderColumns,
  orderColumnTypes,
  orders,
  valueFormatDomProps,
} from './value-format.data';

const locale = ref('en-GB');
const toggleLocale = () => {
  locale.value = locale.value === 'en-GB' ? 'de-DE' : 'en-GB';
};
</script>

<template>
  <button data-name="locale" @click="toggleLocale">locale: {{ locale }}</button>
  <DataSource primaryKey="id" :data="orders">
    <InfiniteTable
      :columns="orderColumns"
      :columnTypes="orderColumnTypes"
      :locale="locale"
      :columnDefaultWidth="130"
      :domProps="valueFormatDomProps"
    />
  </DataSource>
</template>
