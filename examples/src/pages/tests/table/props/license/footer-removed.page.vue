<script setup lang="ts">
import { ref } from 'vue';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

/**
 * A grid without a license key (the "Powered by" footer), with buttons that
 * give it a valid key and that unmount it. Both from a timer, as a key
 * loaded later would come.
 */

type Person = {
  id: number;
  firstName: string;
  age: number;
};

const data: Person[] = Array.from({ length: 5 }, (_, index) => ({
  id: index,
  firstName: `Person ${index}`,
  age: 20 + index,
}));

const columns: InfiniteTablePropColumns<Person> = {
  id: { field: 'id', type: 'number' },
  firstName: { field: 'firstName' },
  age: { field: 'age', type: 'number' },
};

const domProps = {
  style: { height: '250px' },
};

const validLicenseKey = process.env.NEXT_PUBLIC_INFINITE_LICENSE_KEY;

const validKey = ref(false);
const mounted = ref(true);

const setValidKey = () => setTimeout(() => (validKey.value = true));
const unmount = () => setTimeout(() => (mounted.value = false));
</script>

<template>
  <div>
    <button @click="setValidKey">Set a valid key</button>
    <button @click="unmount">Unmount the grid</button>
    <DataSource v-if="mounted" :data="data" primaryKey="id">
      <InfiniteTable
        :licenseKey="validKey ? validLicenseKey : ''"
        :columns="columns"
        :columnDefaultWidth="150"
        :domProps="domProps"
      />
    </DataSource>
  </div>
</template>
