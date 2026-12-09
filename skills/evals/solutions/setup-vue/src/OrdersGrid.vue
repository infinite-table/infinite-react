<script setup lang="ts">
import { h } from 'vue';

import '@infinite-table/infinite-vue/index.css';
import {
  DataSource,
  InfiniteTable,
  type DataSourcePropFilterValue,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

import { orders, type Order } from './orders';

defineProps<{ theme: 'light' | 'dark' }>();

const columns: InfiniteTablePropColumns<Order> = {
  id: {
    field: 'id',
    header: 'ID',
    type: 'number',
    defaultWidth: 110,
    renderSelectionCheckBox: true,
    defaultFilterable: false,
  },
  customer: { field: 'customer', header: 'Customer', defaultFlex: 1 },
  country: { field: 'country', header: 'Country', defaultFlex: 1 },
  status: {
    field: 'status',
    header: 'Status',
    defaultFilterable: false,
    renderValue: ({ data }) =>
      data?.status
        ? h(
            'span',
            { class: `status status-${data.status.toLowerCase()}` },
            data.status,
          )
        : null,
  },
  product: { field: 'product', header: 'Product', defaultFilterable: false },
  quantity: {
    field: 'quantity',
    header: 'Quantity',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
    defaultEditable: true,
    // the editor is a text input: without these two, the order would get '7'
    getValueToPersist: ({ value }) => Number(value),
    shouldAcceptEdit: ({ value }) =>
      Number.isInteger(Number(value)) && Number(value) > 0,
  },
  amount: {
    field: 'amount',
    header: 'Amount',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
    valueFormat: {
      number: { style: 'currency', currency: 'USD' },
      locale: 'en-US',
    },
  },
  orderedAt: {
    field: 'orderedAt',
    header: 'Ordered',
    // '2026-03-04' strings: read as dates, sorted as text
    dataType: 'date',
    sortType: 'string',
    defaultFilterable: false,
    valueFormat: { date: { dateStyle: 'medium' }, locale: 'en-US' },
  },
};

const noFilters: DataSourcePropFilterValue<Order> = [];
</script>

<template>
  <DataSource
    :data="orders"
    primaryKey="id"
    selectionMode="multi-row"
    :defaultFilterValue="noFilters"
  >
    <!-- the grid is 100px high unless it gets a height of its own -->
    <InfiniteTable
      style="height: 100%"
      :class="`infinite-theme-mode--${theme}`"
      :columns="columns"
      :columnDefaultWidth="130"
    />
  </DataSource>
</template>
