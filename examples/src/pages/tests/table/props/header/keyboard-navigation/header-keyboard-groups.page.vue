<script setup lang="ts">
import { ref } from 'vue';

import { InfiniteTable, DataSource } from '@infinite-table/infinite-vue';
import type {
  InfiniteTablePropColumns,
  InfiniteTablePropColumnGroups,
} from '@infinite-table/infinite-vue';

import { makeEmployees } from './data';
import type { Employee } from './data';

const data = makeEmployees(1000);

const columnGroups: InfiniteTablePropColumnGroups = {
  person: { header: 'Person' },
  work: { header: 'Work' },
  org: { header: 'Org', columnGroup: 'work' },
  stats: { header: 'Stats', columnGroup: 'work' },
  address: { header: 'Address' },
  location: { header: 'Location', columnGroup: 'address' },
  contact: { header: 'Contact' },
};

const columns: InfiniteTablePropColumns<Employee> = {
  id: { field: 'id', type: 'number', defaultWidth: 80 },
  firstName: { field: 'firstName', header: 'First name', columnGroup: 'person' },
  lastName: { field: 'lastName', header: 'Last name', columnGroup: 'person' },
  department: { field: 'department', columnGroup: 'org' },
  team: { field: 'team', columnGroup: 'org' },
  age: { field: 'age', type: 'number', columnGroup: 'stats' },
  startYear: {
    field: 'startYear',
    type: 'number',
    header: 'Start year',
    columnGroup: 'stats',
  },
  country: { field: 'country', columnGroup: 'location' },
  city: { field: 'city', columnGroup: 'location' },
  street: { field: 'street', defaultWidth: 180, columnGroup: 'address' },
  email: { field: 'email', defaultWidth: 260, columnGroup: 'contact' },
  phone: { field: 'phone', defaultWidth: 160, columnGroup: 'contact' },
  salary: { field: 'salary', type: 'number' },
};

const pinning = { id: 'start', salary: 'end' } as const;

const domProps = {
  style: { height: '80vh', margin: '10px' },
};

const defaultFilterValue: any[] = [];
const showFilters = ref(true);
</script>

<template>
  <p style="margin: 10px">
    <button>Before the grid</button>
    <label>
      <input v-model="showFilters" type="checkbox" /> show column filters
    </label>
    - Tab into the header: ArrowUp / ArrowDown move between the group rows,
    ArrowLeft / ArrowRight along a row.
  </p>
  <DataSource
    :data="data"
    primaryKey="id"
    :defaultFilterValue="defaultFilterValue"
  >
    <InfiniteTable
      :domProps="domProps"
      :columns="columns"
      :columnGroups="columnGroups"
      :columnDefaultWidth="140"
      :defaultColumnPinning="pinning"
      :showColumnFilters="showFilters"
    />
  </DataSource>
  <p style="margin: 10px">
    <button>After the grid</button>
  </p>
</template>
