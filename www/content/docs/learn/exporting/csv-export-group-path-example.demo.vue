<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
} from '@infinite-table/infinite-vue';
import type {
  CsvExportOptions,
  DataSourceApi,
  DataSourceData,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const groupBy: DataSourcePropGroupBy<Developer> = [
  { field: 'country' },
  { field: 'stack' },
];

const reducers: DataSourcePropAggregationReducers<Developer> = {
  salary: {
    field: 'salary',
    initialValue: 0,
    reducer: (sum, value) => sum + value,
  },
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// a group row's label is its own key: write the whole path instead
const writeGroupPath: CsvExportOptions<Developer>['cell'] = ({
  cell,
  column,
  rowInfo,
}) =>
  rowInfo?.isGroupRow && column.groupByForColumn
    ? { ...cell, value: rowInfo.groupKeys.join(' / ') }
    : undefined;

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const api = shallowRef<InfiniteTableApi<Developer> | null>(null);
const path = ref(true);
const leavesOnly = ref(false);
const text = ref('');

const options = computed<CsvExportOptions<Developer>>(() => ({
  cell: path.value ? writeGroupPath : undefined,
  rows: leavesOnly.value ? (rowInfo) => !rowInfo.isGroupRow : 'visible',
}));

const onReady = (value: {
  api: InfiniteTableApi<Developer>;
  dataSourceApi: DataSourceApi<Developer>;
}) => {
  api.value = value.api;
};

const download = () => {
  exportToCsv(api.value!, { ...options.value, fileName: 'developers' }).catch(
    console.error,
  );
};

const show = () => {
  exportToCsv(api.value!, { ...options.value, download: false })
    .then((blob) => blob.text())
    .then((value) => {
      text.value = value;
    }, console.error);
};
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
    <label><input v-model="path" type="checkbox" />Write the group path</label>
    <label
      ><input v-model="leavesOnly" type="checkbox" />Leave out the group
      rows</label
    >
    <button :style="buttonStyle" :disabled="!api" @click="download">
      Download CSV
    </button>
    <button :style="buttonStyle" :disabled="!api" @click="show">
      Show the CSV
    </button>
  </div>
  <pre
    v-if="text"
    style="
      color: var(--infinite-cell-color);
      margin: 0 10px 10px;
      padding: 8px;
      max-height: 150px;
      overflow: auto;
      font-size: 12px;
      border: 1px solid currentColor;
    "
    >{{ text }}</pre
  >
  <DataSource
    primaryKey="id"
    :data="dataSource"
    :groupBy="groupBy"
    :aggregationReducers="reducers"
  >
    <InfiniteTable
      debugId="csv-export-group-path-example"
      :columns="columns"
      groupRenderStrategy="single-column"
      :columnDefaultWidth="130"
      :onReady="onReady"
    />
  </DataSource>
</template>
