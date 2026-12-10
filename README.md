<div align="center">
<h1>
<b>Infinite Table</b>
</h1>
<h3>One Table — Infinite Applications</h3>
  <a href="https://infinite-table.com">
    <img width="150px" height="170px" alt="InfiniteTable Logo" src="https://infinite-table.com/logo-infinite.svg" />
  </a>
<h4 >Infinite Table is the modern DataGrid for building React apps — faster.</h4>
<br />
<br />
</div>

<!-- readme:read-this-first:start -->
## Using Infinite Table (read this first)

The facts that make a first grid work, for people and for coding agents:

- `DataSource` holds the data and what is done with it: `data`, `primaryKey`, `sortInfo`, `filterValue`, `groupBy`, `lazyLoad`. `InfiniteTable` goes inside it and shows the rows: `columns`, `rowHeight`, `licenseKey`.
- `columns` is an object keyed by column id, not an array: `{ price: { field: 'price', type: 'number' } }`. Type it as `InfiniteTablePropColumns<Row>`.
- `primaryKey` names a field that is unique in every row, or is a function that returns a unique key. The grid can't tell apart rows that share a key.
- The grid has no height of its own: without one it is 100px high. Give it one with `domProps={{ style: { height: 500 } }}`, or `height: '100%'` in an element that has a height. `InfiniteTable` has no `style` or `className` prop: they go in `domProps`.
- Import the CSS once: `import '@infinite-table/infinite-react/index.css'`. Dark mode follows the operating system. To follow the app's own switch, put the class `infinite-theme-mode--dark` or `infinite-theme-mode--light` on an element around the grid.
- Give number columns `type: 'number'`: without it they sort as text, and 10 comes before 9. Date strings such as `'2026-03-04'` sort with `dataType: 'date', sortType: 'string'`.
- A `data` function returns the rows, or a promise of them. With `lazyLoad` it returns `{ data, totalCount }`. For the server to sort and filter, set `shouldReloadData` to `{ sortInfo: true, filterValue: true }` (the default with `lazyLoad`): otherwise the grid sorts and filters the rows it has, in the browser.
- `defaultSortInfo` sets where the sort starts, and the grid does the rest. `sortInfo` is controlled: it changes only when you update it in `onSortInfoChange`. The same goes for `filterValue`, `groupBy`, `rowSelection` and the other state.
- Every feature is free to use. Without a license key, the grid shows a "Powered by Infinite Table" footer, which has to stay visible and unaltered. A key goes in the `licenseKey` prop (or in `InfiniteTable.licenseKey`, for every grid), read from an environment variable: never write it in the code.

A minimal grid:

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

While you develop, the grid writes warnings to the console that start with `[Infinite Table]` and a code, such as `LAYOUT001` (the grid has no height) or `DS002` (two rows with the same primary key). They come from the development build, which Vite, webpack, Next.js and the other bundlers load while you develop. Fix every one: https://infinite-table.com/docs/reference/error-codes explains each code.

For coding agents:

- The React docs as Markdown: https://infinite-table.com/react/llms.md is the index, and every page is also at its address + `.md`.
- The agent skill: `npx skills add https://infinite-table.com`
- The types of the installed version: `node_modules/@infinite-table/infinite-react/index.d.ts`.
<!-- readme:read-this-first:end -->

<a href="https://infinite-table.com">
  <img alt="The React DataGrid built for speed" src="https://infinite-table.com/hero/readme-banner-react.png" />
</a>


## Table Of Contents
<!-- START doctoc generated TOC please keep comment here to allow auto update -->
<!-- DON'T EDIT THIS SECTION, INSTEAD RE-RUN doctoc TO UPDATE -->

- [🤔 What is Infinite Table?](#-what-is-infinite-table)
- [📦 Installation](#-installation)
- [📄 Extensive documentation](#-extensive-documentation)
- [🤖 Coding agents](#-coding-agents)
- [⚖️ Compare](#-compare)
- [❤️ TypeScript](#-typescript)
- [🏢 Enterprise-ready](#-enterprise-ready)
  - [🔒 Secure by default](#-secure-by-default)
  - [🚫 No dependencies](#-no-dependencies)
  - [📦 Small bundle size](#-small-bundle-size)
  - [🧪 Automated end-to-end tests](#-automated-end-to-end-tests)
- [🎨 Themable](#-themable)
- [🚀 Releases](#-releases)
- [📑 License](#-license)

<!-- END doctoc generated TOC please keep comment here to allow auto update -->


## 🤔 What is Infinite Table?

`Infinite Table` is a React DataGrid component for displaying virtualized tabular data. It helps you display huge datasets and get the most out of them by providing you the right tools to do so: 

* [<img src="https://infinite-table.com/icons/sorting.svg" align="center" />
 sorting](https://infinite-table.com/docs/learn/sorting/overview)
* [<img src="https://infinite-table.com/icons/row-grouping.svg" align="center" />
 row grouping](https://infinite-table.com/docs/learn/grouping-and-pivoting/grouping-rows) - both server-side and client-side
* [<img src="https://infinite-table.com/icons/pivoting.svg" align="center" />
 pivoting](https://infinite-table.com/docs/learn/grouping-and-pivoting/pivoting/overview) - both server-side and client-side
* [<img src="https://infinite-table.com/icons/aggregations.svg" align="center" />
 aggregations](https://infinite-table.com/docs/learn/grouping-and-pivoting/grouping-rows#aggregations)
* [<img src="https://infinite-table.com/icons/live-pagination.svg" align="center" />
 live pagination](https://infinite-table.com/docs/learn/working-with-data/live-pagination)
* [<img src="https://infinite-table.com/icons/lazy-loading.svg" align="center" />
 lazy loading](https://infinite-table.com/docs/learn/working-with-data/lazy-loading)
* [<img src="https://infinite-table.com/icons/keyboard-navigation.svg" align="center" />
 keyboard navigation for cells and rows](https://infinite-table.com/docs/learn/keyboard-navigation/navigating-cells)
* [<img src="https://infinite-table.com/icons/fixed-flex-cols.svg" align="center" />
 fixed and flexible columns](https://infinite-table.com/docs/learn/columns/fixed-and-flexible-size)
* [<img src="https://infinite-table.com/icons/column-grouping.svg" align="center" />
 column grouping](https://infinite-table.com/docs/learn/columns/column-grouping)
* [<img src="https://infinite-table.com/icons/filtering.svg" align="center" />
 filtering](https://infinite-table.com/docs/learn/filtering)
* [<img src="https://infinite-table.com/icons/theming.svg" align="center" />
 theming](https://infinite-table.com/docs/learn/theming)

<!-- * [🗃 filtering](https://infinite-table.com/docs/learn/filtering) -->

Every feature is free to use, in any product and in production: without a license key, the grid shows a "Powered by Infinite Table" link in its footer. A [commercial license](https://infinite-table.com/pricing) removes the footer and includes support - see [License](#-license).


## 📦 Installation

```bash
npm install @infinite-table/infinite-react --save
```

## [📄 Extensive documentation](https://infinite-table.com/docs)

Our approach with the `InfiniteTable` is to go documentation first. From our developer experience we know that most software products lack a good documentation. So we want to be different and start with the documentation first since our purpose is to have an outstanding documentation that developers can actually use.

**[Visit our docs and getting-started guide](https://infinite-table.com/docs)**

## 🤖 Coding agents

The docs are also available as Markdown: add `.md` to the address of a page. The index of all the pages is at https://infinite-table.com/llms.md, with one for [React](https://infinite-table.com/react/llms.md), [Vue](https://infinite-table.com/vue/llms.md) and [Angular](https://infinite-table.com/angular/llms.md).

Our agent skill teaches coding agents how to build with Infinite Table, and the mistakes to avoid:

```bash
npx skills add https://infinite-table.com
```

## ⚖️ Compare

Choosing a React DataGrid is a big decision. We've put together honest comparisons so you can see where Infinite Table fits — particularly if you value a component that feels native to React (hooks, controlled/uncontrolled props).

- [Overview](https://infinite-table.com/compare)
- [vs MUI X Data Grid](https://infinite-table.com/compare/mui-x-data-grid)
- [vs TanStack Table](https://infinite-table.com/compare/tanstack-table)
- [vs Handsontable](https://infinite-table.com/compare/handsontable)
- [vs AG Grid](https://infinite-table.com/compare/ag-grid)
- [Benchmark: Infinite Table vs MUI X Data Grid, AG Grid and TanStack Table at 300k and 1M rows](https://infinite-table.com/benchmark)

## ❤️ TypeScript

It's fully typed and offers you great developer experience to help you get up and running quickly

> The TypeScript typings file is included in the npm package - you don't have to download an additional **@types** package.

## 🏢 Enterprise-ready

Infinite Table is ready to power your enterprise apps, as it supports advanced [data fetching](https://infinite-table.com/docs/learn/working-with-data#data-loading-strategies), [filtering](https://infinite-table.com/docs/learn/filtering), [sorting](https://infinite-table.com/docs/learn/sorting/overview), [grouping](https://infinite-table.com/docs/learn/grouping-and-pivoting/grouping-rows), [pivoting](https://infinite-table.com/docs/learn/grouping-and-pivoting/pivoting/overview), [aggregations](https://infinite-table.com/docs/learn/grouping-and-pivoting/group-aggregations), [row & cell selection](https://infinite-table.com/docs/learn/selection/row-selection), [live pagination](https://infinite-table.com/docs/learn/working-with-data/live-pagination), [lazy loading](https://infinite-table.com/docs/learn/working-with-data/lazy-loading) - all of those with support for both client-side and server-side implementations.

You can choose to leverage our built-in implementations in the browser or you can process your data on the server with full support from our-side.

### 🔒 Secure by default

We take security seriously and we're not installing any dependencies. No extra fluff to slow down your code or make installs less secure.

### 🚫 No dependencies

We don't depend on any external package, so you can be sure that you're not introducing any security vulnerabilities in your app.

### 📦 Small bundle size

Our bundle size is under `200kB` minified and gzipped, and we're [keeping it small](https://bundlephobia.com/package/@infinite-table/infinite-react).

### 🧪 Automated end-to-end tests

Our releases are automated and we have [end-to-end tests](https://github.com/infinite-table/infinite-react/tree/master/examples/src/pages/tests) that ensure we're delivering to our standards. Real-browser tests help us move with confidence and continue to ship great features.


## 🎨 Themable

`Infinite Table` is fully customizable, via CSS variables. It ships with both a **light** and a **dark** theme - you have to import the CSS file from the package.

```js
import "@infinite-table/infinite-react/index.css"
```

This file includes both the light and the dark themes.

## 🚀 Releases

We release often - see [what each release contains here](https://infinite-table.com/docs/releases). Due to our automated releases which have integrated tests, we're confident that we're delivering the best possible experience to our users.

## 📑 License 

Infinite Table is source-available, not open source. You can use it for free in any product, with every feature: without a license key, the grid shows a "Powered by Infinite Table" link in its footer.

A [commercial license](https://infinite-table.com/eula) removes the footer and includes support. One license covers the React, Vue and Angular packages - see the [Pricing page](https://infinite-table.com/pricing) and [Licensing](https://infinite-table.com/docs/learn/getting-started/licensing).