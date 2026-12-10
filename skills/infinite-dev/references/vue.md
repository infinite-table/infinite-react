# Infinite Table in Vue

```bash
npm i @infinite-table/infinite-vue
```

A complete grid: currency and date formats, a custom cell, filters on one column, checkboxes, an editable number, and the app's own dark mode.

```vue
<script setup lang="ts">
import { h } from 'vue';

import '@infinite-table/infinite-vue/index.css';
import {
  DataSource,
  InfiniteTable,
  type DataSourcePropFilterValue,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Product = {
  sku: string;
  name: string;
  stock: number;
  price: number;
  addedOn: string; // '2026-03-04'
};

defineProps<{ products: Product[]; theme: 'light' | 'dark' }>();

const columns: InfiniteTablePropColumns<Product> = {
  sku: { field: 'sku', header: 'SKU', renderSelectionCheckBox: true },
  name: {
    field: 'name',
    header: 'Name',
    defaultFlex: 1,
    defaultFilterable: true,
    renderValue: ({ value }) => h('strong', value),
  },
  stock: {
    field: 'stock',
    header: 'Stock',
    type: 'number',
    align: 'end',
    defaultEditable: true,
    // up to 12.1.0 the editor saves text: fixed in the release after it
    getValueToPersist: ({ value }) => Number(value),
    shouldAcceptEdit: ({ value }) => /^\d+$/.test(String(value).trim()),
  },
  price: {
    field: 'price',
    header: 'Price',
    type: 'number',
    align: 'end',
    valueFormat: {
      number: { style: 'currency', currency: 'EUR' },
      locale: 'en-US',
    },
  },
  addedOn: {
    field: 'addedOn',
    header: 'Added',
    // an ISO string: read as a date, sorted as text. Needed up to 12.1.0:
    // in the release after it, type: 'date' sorts ISO strings too
    dataType: 'date',
    sortType: 'string',
    valueFormat: { date: { dateStyle: 'medium' }, locale: 'en-US' },
  },
};

// an empty filter value shows the filters in the headers
const noFilters: DataSourcePropFilterValue<Product> = [];
</script>

<template>
  <div :class="`infinite-theme-mode--${theme}`" style="height: 70vh">
    <DataSource
      :data="products"
      primaryKey="sku"
      selectionMode="multi-row"
      :defaultFilterValue="noFilters"
    >
      <InfiniteTable
        :columns="columns"
        :columnDefaultWidth="140"
        :columnDefaultFilterable="false"
        style="height: 100%"
      />
    </DataSource>
  </div>
</template>
```

## Vue specifics

- The callbacks are props, not events: `:onSortInfoChange="save"`, not `@sort-info-change`.
- Controlled state is a `ref` that you update in its callback: `:sortInfo="sortInfo"` with `:onSortInfoChange`.
- Render functions return text or a VNode from `h()`. `h(StatusBadge, { status: data.status })` renders your own component.
- Components in a cell read it with `useInfiniteColumnCell<Product>()`. It returns a ref: read its `.value` in the template or in a `computed`, not once in `setup`.
- Keep large data in a `shallowRef` or a plain array. A `ref` makes every row reactive, which makes the grid slow.
- `class` and `style` on `InfiniteTable` go to its root element. `DataSource` renders no element.
- `:onReady="({ api, dataSourceApi }) => …"` on `InfiniteTable` gives both APIs. Change rows with `dataSourceApi.updateData({ sku, stock })`, `addData`, `removeData`.

## The smallest grid

What every grid needs: the CSS, a `columns` object, a unique `primaryKey` and a height. The README of the package has it too, in its "Coding agents" section.

<!-- readme:minimal-grid:start -->
```vue
<script setup lang="ts">
import '@infinite-table/infinite-vue/index.css';
import {
  DataSource,
  InfiniteTable,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-vue';

type Product = { sku: string; name: string; price: number };

const products: Product[] = [
  { sku: 'A-1', name: 'Lamp', price: 39.5 },
  { sku: 'A-2', name: 'Chair', price: 1249 },
];

// keyed by column id
const columns: InfiniteTablePropColumns<Product> = {
  name: { field: 'name', header: 'Name', defaultFlex: 1 },
  price: { field: 'price', header: 'Price', type: 'number' },
};
</script>

<template>
  <DataSource :data="products" primaryKey="sku">
    <InfiniteTable :columns="columns" style="height: 400px" />
  </DataSource>
</template>
```
<!-- readme:minimal-grid:end -->
