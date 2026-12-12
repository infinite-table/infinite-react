---
title: Infinite Table Documentation
description: Developer Documentation for Infinite Table, your go-to React DataGrid component to handle huge amounts of data
vue: true
angular: true
---

<HomepageHero />

<AgentSetup />

[Getting Started](/docs/learn/getting-started#build-with-a-coding-agent) has more about the prompt, the skill and the docs as Markdown.

## What is Infinite Table?

<FrameworkContent framework="react">

Infinite Table is a React DataGrid component for displaying virtualized tabular data.

</FrameworkContent>

<FrameworkContent framework="vue">

Infinite Table is a Vue DataGrid component for displaying virtualized tabular data.

</FrameworkContent>

<FrameworkContent framework="angular">

Infinite Table is an Angular DataGrid component for displaying virtualized tabular data.

</FrameworkContent>

It helps you display huge datasets and get the most out of your data by providing you the right tools to enjoy these features:

<DocsFeatures>
<DocsFeature icon="sorting" title="Sorting" path="/docs/learn/sorting/overview">
By one column or by several, in the browser or on your server.
</DocsFeature>
<DocsFeature icon="row-grouping" title="Row grouping" path="/docs/learn/grouping-and-pivoting/grouping-rows">
Group by any number of fields, client-side or server-side.
</DocsFeature>
<DocsFeature icon="pivoting" title="Pivoting" path="/docs/learn/grouping-and-pivoting/pivoting/overview">
Columns built from the values in your data, client-side or server-side.
</DocsFeature>
<DocsFeature icon="aggregations" title="Aggregations" path="/docs/learn/grouping-and-pivoting/group-aggregations">
Totals for groups and pivots: sum, average, count, or your own.
</DocsFeature>
<DocsFeature icon="live-pagination" title="Live pagination" path="/docs/learn/working-with-data/live-pagination">
The next page of rows loads as the user scrolls.
</DocsFeature>
<DocsFeature icon="lazy-loading" title="Lazy loading" path="/docs/learn/working-with-data/lazy-loading">
Rows and groups come from the server only when they are needed.
</DocsFeature>
<DocsFeature icon="keyboard-navigation" title="Keyboard navigation" path="/docs/learn/keyboard-navigation/navigating-cells">
Move through cells or rows with the keyboard.
</DocsFeature>
<DocsFeature icon="column-sizing" title="Fixed and flexible columns" path="/docs/learn/columns/fixed-and-flexible-size">
Fixed widths, flex sizes, and a minimum and maximum for each column.
</DocsFeature>
<DocsFeature icon="column-grouping" title="Column grouping" path="/docs/learn/columns/column-grouping">
Related columns under one shared header.
</DocsFeature>
<DocsFeature icon="filtering" title="Filtering" path="/docs/learn/filtering">
A filter for each column, built in or your own, client-side or server-side.
</DocsFeature>
<DocsFeature icon="theming" title="Theming" path="/docs/learn/theming">
Light and dark themes, and CSS variables to make the grid match your app.
</DocsFeature>
<DocsFeature icon="exporting" title="Excel and CSV export" path="/docs/learn/exporting/excel-export">
Export what the grid shows, with its groups, pivots and styles.
</DocsFeature>
</DocsFeatures>

## Installation

Installation could not be more straightforward - just one npm command:

```bash
npm i @infinite-table/infinite-react
```

## ❤️ TypeScript

Infinite Table is fully typed and offers you a great developer experience, to help you get up and running quickly.

> The TypeScript typings file is included in the npm package - you don't have to download an additional **@types** package

<HeroCards>
<YouWillLearnCard title="Learn about our TypeScript typings" path="/docs/learn/getting-started#typescript-types">
Read more about how to use our TypeScript types
</YouWillLearnCard>

</HeroCards>

## 📄 Extensive Documentation

We're aware good documentation is a must and are updating our documentation as we add new features. Head to [our getting started](/docs/learn/getting-started) guide to get up and running quickly.

## 🏢 Enterprise-Ready

Infinite Table is ready to power your enterprise apps, as it supports advanced [data fetching](/docs/learn/working-with-data#data-loading-strategies), [filtering](/docs/learn/filtering), [sorting](/docs/learn/sorting/overview), [grouping](/docs/learn/grouping-and-pivoting/grouping-rows), [pivoting](/docs/learn/grouping-and-pivoting/pivoting/overview), [aggregations](/docs/learn/grouping-and-pivoting/group-aggregations), [live pagination](/docs/learn/working-with-data/live-pagination), [lazy loading](/docs/learn/working-with-data/lazy-loading) - all of those with support for both client-side and server-side implementations.

You can choose to leverage our built-in implementations in the browser, or you can process your data on the server with full support from our-side.

<FrameworkContent framework="react">

### 🔒 Secure by Default

We take security seriously and only have a total of 3 dependencies in our full dependency graph - and this number will only go down.

### 📦 Small Bundle Size

Our bundle size is under `200kB` minified and gzipped, and we're dedicated to [keeping it small](https://bundlephobia.com/package/@infinite-table/infinite-react).

<HeroCards>
<YouWillLearnCard title="Small bundle" newTab path="https://bundlephobia.com/package/@infinite-table/infinite-react">

See our bundle size in BundlePhobia

</YouWillLearnCard>
</HeroCards>

</FrameworkContent>

### 🧪 Automated End-to-End Tests

Our releases are automated and, we have full end-to-end tests that ensure we're delivering to our standards.

Real-browser tests help us move with confidence and continue to ship great features.

<HeroCards>
<YouWillLearnCard title="End-to-end tests" newTab path="https://github.com/infinite-table/infinite-react/tree/master/examples/src/pages/tests">

Check out our end-to-end tests in GitHub

</YouWillLearnCard>

</HeroCards>

## 🎨 Themable

`Infinite Table` is fully customizable, via CSS variables.

It ships with both a **light** and a **dark** theme - all you have to do is import the CSS file from the package.

<FrameworkContent not="angular">

```ts file="index.snippet.tsx" region="themable"
```

</FrameworkContent>

<FrameworkContent framework="angular">

In an Angular application, it's a global stylesheet - add it to the `styles` of the build options in `angular.json`, or import it at the top of `src/styles.css`:

```css
/* this file includes both the light and the dark themes */
@import '@infinite-table/infinite-angular/index.css';
```

</FrameworkContent>

<HeroCards>
<YouWillLearnCard title="Theming with CSS Variables" path="/docs/learn/theming/css-variables">

Read how to use themes and **CSS variables** to customize every aspect of Infinite Table

</YouWillLearnCard>
</HeroCards>
