<script setup lang="ts">
import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';
import type {
  DataSourceData,
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Row = { id: number; name: string };

const rows: Row[] = Array.from({ length: 100 }, (_, id) => ({
  id,
  name: `Row ${id}`,
}));

const columns: InfiniteTablePropColumns<Row> = {
  id: { field: 'id' },
  name: { field: 'name' },
};

// FILTER001: "string" has no "contains" operator
const filterValue: DataSourcePropFilterValue<Row> = [
  {
    field: 'name',
    filter: { type: 'string', operator: 'contains', value: 'Row 1' },
  },
];

// DS003: a batch without totalCount. API005: the spec changes its data
const lazyData: DataSourceData<Row> = ({
  lazyLoadStartIndex = 0,
  lazyLoadBatchSize = 20,
}) =>
  Promise.resolve({
    data: rows.slice(
      lazyLoadStartIndex,
      lazyLoadStartIndex + lazyLoadBatchSize,
    ),
  });
</script>

<template>
  <!-- what the grids ignore: see the spec. sort-mode, group-mode: PROP004 -->
  <DataSource
    debugId="filtered"
    primaryKey="id"
    :data="rows"
    :defaultFilterValue="filterValue"
    sort-mode="remote"
  >
    <InfiniteTable
      :columns="columns"
      style="height: 300px"
      group-mode="remote"
    />
  </DataSource>
  <DataSource
    debugId="lazy"
    primaryKey="id"
    :data="lazyData"
    :lazyLoad="{ batchSize: 20 }"
  >
    <InfiniteTable :columns="columns" style="height: 300px" />
  </DataSource>
</template>
