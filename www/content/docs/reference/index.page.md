---
title: Reference Overview
description: Infinite Table Reference Overview
layout: API
vue: true
angular: true
---

The Reference pages contain API documentation on every prop exposed in the `InfiniteTable` component and the related `DataSource` component.

<HeroCards>
<YouWillLearnCard title="Infinite Table Props" path="/docs/reference/infinite-table-props">

Go through the extensive list of props available on the `InfiniteTable` component.

</YouWillLearnCard>

<YouWillLearnCard title="DataSource Props" path="/docs/reference/datasource-props">

See the full list of props available on the `DataSource` component.

</YouWillLearnCard>

</HeroCards>

## API objects

In addition, both those components expose an `API` object that can be used to imperatively interact with them. This is useful for very advanced use cases - as most of the time interacting with the component via its props declaratively will be enough.

<HeroCards>
<YouWillLearnCard title="Infinite Table API" path="/docs/reference/api">

Explore the `InfiniteTable` API which allows advanced interactions with the component, like scrolling to a specific cell, selecting rows and more.

</YouWillLearnCard>

<YouWillLearnCard title="DataSource API" path="/docs/reference/datasource-api">

Jump into the `DataSource` API, which allows advanced interactions with the data source, like editing & inserting data, fetching data, refreshing and more.

</YouWillLearnCard>

<YouWillLearnCard title="Infinite Table Selection API" path="/docs/reference/selection-api">

Read more about the Selection API and how you can use it to change row and group selection.

</YouWillLearnCard>

<YouWillLearnCard title="Infinite Table Column API" path="/docs/reference/column-api">

Find out more about the Column API and how you can use it to change column state.

</YouWillLearnCard>

<YouWillLearnCard title="DataSource Tree API" path="/docs/reference/tree-api">

Jump into the `Tree` API, which allows advanced interactions with the tree data source - collapse/expand nodes, node updates and more.

</YouWillLearnCard>
</HeroCards>

<FrameworkContent not="angular">

## Hooks

Infinite Table exposes a few custom hooks that can be used to customize the component and its behavior. Most of the hooks will be useful when you want to implement custom components for `InfiniteTable` - like custom cells, headers, cell editors, etc.

<HeroCards>
<YouWillLearnCard title="Infinite Table Hooks" path="/docs/reference/hooks">

Custom hooks allow you to use the `InfiniteTable` at full potential and customize it to your needs.

</YouWillLearnCard>

</HeroCards>

</FrameworkContent>

<FrameworkContent framework="angular">

## Inject functions

Infinite Table exposes inject functions that custom cells, headers, cell editors and filter editors call to read their context - `injectColumnCell()`, `injectHeaderCell()`, `injectColumnEditor()`, `injectColumnFilterEditor()` and more. The hooks page describes them under their React names: `useInfiniteColumnCell` is `injectColumnCell` in Angular, and so on.

<HeroCards>
<YouWillLearnCard title="Infinite Table Hooks" path="/docs/reference/hooks">

What each of them gives you, and how to use it in custom cells, headers and editors.

</YouWillLearnCard>

</HeroCards>

</FrameworkContent>

## Export Functions

The functions that export the grid to Excel and CSV, or give you its data to export yourself, are named exports of the package.

<HeroCards>
<YouWillLearnCard title="Export Functions" path="/docs/reference/export-functions">

See `exportToExcel`, `exportToCsv` and `getExportData`, with every option they take and the types they use.

</YouWillLearnCard>

</HeroCards>

## Type Definitions

Infinite Table exports quite a lot of TS type definitions. See the dedicated page for guides and explanations to help you use them effectively.

<HeroCards>
<YouWillLearnCard title="Type Definitions" path="/docs/reference/type-definitions">

We export our type definitions in case you ever need them. In many cases, you won't need to import them explicitly, but you might find them useful in more advaced scenarios.

</YouWillLearnCard>

</HeroCards>
