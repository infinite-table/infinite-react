<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
} from '@infinite-table/infinite-vue';
import type {
  DataSourceApi,
  DataSourceData,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  canDesign: 'yes' | 'no';
  age: number;
  salary: number;
  // '1980-01-01'
  birthDate: string;
  // milliseconds since the epoch
  hireDate: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const salaryFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: {
    field: 'firstName',
    header: 'First Name',
    renderSelectionCheckBox: true,
    defaultWidth: 160,
  },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  stack: { field: 'stack', header: 'Stack' },
  canDesign: {
    field: 'canDesign',
    header: 'Can Design',
    // a text formatter: the file gets the label, not 'yes' / 'no'
    valueFormatter: ({ value }) => (value === 'yes' ? 'Yes' : 'No'),
  },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: {
    field: 'salary',
    header: 'Salary',
    type: 'number',
    // a number formatter only changes the screen: the file gets the number
    valueFormatter: ({ value }) => salaryFormat.format(value),
  },
  birthDate: {
    field: 'birthDate',
    header: 'Birth Date',
    // date strings: exported as dates, sorted as text
    dataType: 'date',
    sortType: 'string',
    defaultFilterable: false,
  },
  hireDate: {
    field: 'hireDate',
    header: 'Hire Date',
    type: 'date',
    defaultFilterable: false,
    valueFormatter: ({ value }) => new Date(value).toLocaleDateString(),
  },
};

const defaultSortInfo = [{ field: 'salary' as const, dir: -1 as const }];
const defaultFilterValue: [] = [];

const api = shallowRef<InfiniteTableApi<Developer> | null>(null);
const status = ref('');

const onReady = (value: {
  api: InfiniteTableApi<Developer>;
  dataSourceApi: DataSourceApi<Developer>;
}) => {
  api.value = value.api;
};

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const describe = (fileName: string, blob: Blob) =>
  `Exported ${fileName} (${(blob.size / 1024).toFixed(1)} KB)`;

const run = (fileName: string, promise: Promise<Blob>) => {
  promise.then(
    (blob) => {
      status.value = describe(fileName, blob);
    },
    (error) => {
      status.value = `The export failed: ${error.message}`;
    },
  );
};

const exportAll = () =>
  run('developers.xlsx', exportToExcel(api.value!, { fileName: 'developers' }));

const exportSelected = () =>
  run(
    'selected-developers.xlsx',
    exportToExcel(api.value!, {
      rows: 'selected',
      fileName: 'selected-developers',
    }),
  );

const exportCsv = () =>
  run('developers.csv', exportToCsv(api.value!, { fileName: 'developers' }));
</script>

<template>
  <div
    style="
      color: var(--infinite-cell-color);
      padding: 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    "
  >
    <button :style="buttonStyle" :disabled="!api" @click="exportAll">
      Export to Excel
    </button>
    <button :style="buttonStyle" :disabled="!api" @click="exportSelected">
      Export selected rows
    </button>
    <button :style="buttonStyle" :disabled="!api" @click="exportCsv">
      Export to CSV
    </button>
    <span>{{ status }}</span>
  </div>
  <DataSource
    primaryKey="id"
    :data="dataSource"
    selectionMode="multi-row"
    :defaultSortInfo="defaultSortInfo"
    :defaultFilterValue="defaultFilterValue"
  >
    <InfiniteTable
      debugId="excel-export-example"
      :columns="columns"
      :columnDefaultWidth="130"
      :onReady="onReady"
    />
  </DataSource>
</template>
