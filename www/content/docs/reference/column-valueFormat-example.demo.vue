<script setup lang="ts">
import { ref } from 'vue';
import { InfiniteTable, DataSource } from '@infinite-table/infinite-vue';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  currency: string;
  preferredLanguage: string;
  stack: string;
  canDesign: 'yes' | 'no';
  hobby: string;
  salary: number;
  age: number;
};

const dataSource = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers1k')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName' },
  salary: {
    field: 'salary',
    type: 'number',
    // the options of Intl.NumberFormat
    valueFormat: {
      number: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
    },
  },
  age: {
    field: 'age',
    type: 'number',
    valueFormat: {
      number: { style: 'unit', unit: 'year', unitDisplay: 'long' },
    },
  },
  canDesign: {
    field: 'canDesign',
    header: 'Can Design',
    // a function, for what Intl options can't say
    valueFormat: ({ value }) => (value === 'yes' ? 'Yes' : 'No'),
  },
};

const locales = ['en-US', 'de-DE', 'fr-FR', 'ja-JP'];
const locale = ref(locales[0]);
</script>

<template>
  <label
    style="
      color: var(--infinite-cell-color);
      padding: 10px;
      display: flex;
      align-items: center;
      gap: 8px;
    "
  >
    Locale
    <select v-model="locale">
      <option v-for="name in locales" :key="name" :value="name">
        {{ name }}
      </option>
    </select>
  </label>
  <DataSource primaryKey="id" :data="dataSource">
    <InfiniteTable
      debugId="column-valueFormat-example"
      :columns="columns"
      :locale="locale"
      :columnDefaultWidth="200"
    />
  </DataSource>
</template>
