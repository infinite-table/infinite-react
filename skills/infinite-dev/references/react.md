# Infinite Table in React

```bash
npm i @infinite-table/infinite-react
```

A complete grid: currency and date formats, a custom cell, filters on one column, checkboxes, an editable number, and the app's own dark mode.

```tsx
import '@infinite-table/infinite-react/index.css';
import {
  DataSource,
  InfiniteTable,
  type DataSourcePropFilterValue,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Product = {
  sku: string;
  name: string;
  stock: number;
  price: number;
  addedOn: string; // '2026-03-04'
};

// outside of the component, so they're the same objects on every render
const columns: InfiniteTablePropColumns<Product> = {
  sku: { field: 'sku', header: 'SKU', renderSelectionCheckBox: true },
  name: {
    field: 'name',
    header: 'Name',
    defaultFlex: 1,
    defaultFilterable: true,
    renderValue: ({ value }) => <strong>{value}</strong>,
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
const fill = { style: { height: '100%' } };

export function ProductsGrid(props: {
  products: Product[];
  theme: 'light' | 'dark';
}) {
  return (
    <div
      className={`infinite-theme-mode--${props.theme}`}
      style={{ height: '70vh' }}
    >
      <DataSource<Product>
        data={props.products}
        primaryKey="sku"
        selectionMode="multi-row"
        defaultFilterValue={noFilters}
      >
        <InfiniteTable<Product>
          columns={columns}
          columnDefaultWidth={140}
          columnDefaultFilterable={false}
          domProps={fill}
        />
      </DataSource>
    </div>
  );
}
```

## React specifics

- `InfiniteTable` has no `className` and no `style` prop. Use `domProps={{ className, style }}`, or an element around it. `DataSource` renders no element.
- Pass the row type to both components: `<DataSource<Product>>`, `<InfiniteTable<Product>>`.
- A `data` function goes outside of the component or in `useCallback`. A function written inline loads the data again on every render.
- Components in a cell read it with `useInfiniteColumnCell<Product>()`, and custom editors use `useInfiniteColumnEditor<Product>()`.
- `onReady={({ api, dataSourceApi }) => …}` on `InfiniteTable` gives both APIs. Change rows with `dataSourceApi.updateData({ sku, stock })`, `addData`, `removeData`.
- In a framework with server components, the file with the grid is a client component (`'use client'`).

## The smallest grid

What every grid needs: the CSS, a `columns` object, a unique `primaryKey` and a height. The README of the package has it too, in its "Coding agents" section.

<!-- readme:minimal-grid:start -->
```tsx
import '@infinite-table/infinite-react/index.css';
import {
  DataSource,
  InfiniteTable,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Product = { sku: string; name: string; price: number };

const products: Product[] = [
  { sku: 'A-1', name: 'Lamp', price: 39.5 },
  { sku: 'A-2', name: 'Chair', price: 1249 },
];

// keyed by column id, and outside of the component
const columns: InfiniteTablePropColumns<Product> = {
  name: { field: 'name', header: 'Name', defaultFlex: 1 },
  price: { field: 'price', header: 'Price', type: 'number' },
};

export function ProductsGrid() {
  return (
    <DataSource<Product> data={products} primaryKey="sku">
      <InfiniteTable<Product>
        columns={columns}
        domProps={{ style: { height: 400 } }}
      />
    </DataSource>
  );
}
```
<!-- readme:minimal-grid:end -->
