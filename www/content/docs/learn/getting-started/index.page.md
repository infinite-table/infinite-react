---
title: Getting Started
description: Get help starting with Infinite Table for React. Our DataGrid component helps with sorting, filtering, row/column grouping, pivoting, aggregations ...
vue:
  description: Get started with Infinite Table for Vue. Our Vue DataGrid component helps with sorting, filtering, row/column grouping, pivoting, aggregations ...
angular:
  description: Get started with Infinite Table for Angular. Our Angular DataGrid component helps with sorting, filtering, row/column grouping, pivoting, aggregations ...
---

> `Infinite Table` is a UI component for data virtualization - helps you display huge datasets of tabular data.

<FrameworkContent framework="react">

It's built specifically for React from the ground up and with performance in mind.

</FrameworkContent>

<FrameworkContent framework="vue">

`@infinite-table/infinite-vue` is Infinite Table for Vue 3: the same DataGrid, built from the same source and with the same focus on performance, with Vue components and composables.

</FrameworkContent>

<FrameworkContent framework="angular">

`@infinite-table/infinite-angular` is Infinite Table for Angular: the same DataGrid, built from the same source and with the same focus on performance, as standalone Angular components with signal inputs, models and outputs.

</FrameworkContent>

# Installation

`Infinite Table` is available on the public [npm registry](https://www.npmjs.com/package/@infinite-table/infinite-react) - install it by running the following command:

```bash
npm i @infinite-table/infinite-react
```

## Build with a Coding Agent

Coding agents like Claude Code, Cursor and Codex can add Infinite Table to your app, and build with it. They do it better with a prompt for the first grid, our agent skill, and docs that they can read.

<AgentSetup />

### The Prompt

**Copy AI prompt** copies a prompt for your framework. Paste it into your agent, in your project. The agent installs the package, finds a table your app already has, and replaces it with a grid on your real data. It turns on the features that fit that data, and matches the look of your app.

### The Skill

A [skill](https://agentskills.io) is a set of instructions that an agent loads when a task needs it. Add ours, `infinite-dev`, to your project:

```bash
npx skills add https://infinite-table.com
```

The command asks which agents you use, and copies the skill into the folders that they read. Commit the files, so the agents of your whole team have them. `npx skills update` gets the latest version of the skill.

The skill is for React, Vue and Angular. It has:

- a complete grid to start from, for your framework
- where to look things up: the types of the version you have installed, and these docs
- the mistakes that compile but don't work, like a grid without a height or numbers that sort as text
- what to check before the work is done

You don't have to name the skill. The agent loads it when you ask for something with Infinite Table:

```text
Show the orders in an Infinite Table grid, grouped by country. Each group shows the total of its amounts.
```

### The Docs as Markdown

Every page of these docs is also a Markdown file, with the code of its demos: add `.md` to the address of the page. At the top of a page, **Copy as Markdown** copies it, to paste into your chat, and the link next to it opens the file.

An index of all the pages, for agents that look for one:

- React: [infinite-table.com/react/llms.md](https://infinite-table.com/react/llms.md)
- Vue: [infinite-table.com/vue/llms.md](https://infinite-table.com/vue/llms.md)
- Angular: [infinite-table.com/angular/llms.md](https://infinite-table.com/angular/llms.md)

[infinite-table.com/llms.md](https://infinite-table.com/llms.md) lists the three.

### Without the Skill

If your agent doesn't support skills, add this to the file with your project's instructions, like `AGENTS.md`:

<FrameworkContent framework="react">

```md
This project uses Infinite Table, the data grid in `@infinite-table/infinite-react`.
Before you write code for it:

- read the types you need in `node_modules/@infinite-table/infinite-react/index.d.ts`
- find the page for your task in https://infinite-table.com/react/llms.md and read it
```

</FrameworkContent>

<FrameworkContent framework="vue">

```md
This project uses Infinite Table, the data grid in `@infinite-table/infinite-react`.
Before you write code for it:

- read the types you need in `node_modules/@infinite-table/infinite-react/index.d.ts`
- find the page for your task in https://infinite-table.com/vue/llms.md and read it
```

</FrameworkContent>

<FrameworkContent framework="angular">

```md
This project uses Infinite Table, the data grid in `@infinite-table/infinite-react`.
Before you write code for it:

- read the types you need in `node_modules/@infinite-table/infinite-react/index.d.ts`
- find the page for your task in https://infinite-table.com/angular/llms.md and read it
```

</FrameworkContent>

## Meet the Code

<DemoDescription>

This is an example to get you started with Infinite Table with minimal setup. Click **edit** to change the code and see the grid update.

</DemoDescription>

```tsx file="meet-the-code.demo.tsx"
```

<Note>

<FrameworkContent not="angular">

Don't forget to import the CSS to see the component in action!

</FrameworkContent>

<FrameworkContent framework="angular">

Don't forget to add the CSS to your application's global styles to see the component in action - in the `styles` of the build options in `angular.json`, or at the top of `src/styles.css`:

```css
@import '@infinite-table/infinite-angular/index.css';
```

</FrameworkContent>

<FrameworkContent not="angular">

```tsx file="index.snippet.tsx" region="css-import"
```

</FrameworkContent>
</Note>

## Using the Components

In the code snippet above, you notice we're using 2 components:

- `DataSource` - this needs to be a parent (or ancestor, at any level) of the `InfiniteTable` component - it controls which `data` the table is rendering
- `InfiniteTable` - the actual virtualized table component - needs to be inside a `DataSource` (can be at any level of nesting).

Both components are named exports of the `@infinite-table/infinite-react` package.

<FrameworkContent framework="angular">

In a template they are the `<infinite-data-source>` and `<infinite-table>` elements: add both classes to the `imports` of your component.

</FrameworkContent>

## The Size of the Grid

`InfiniteTable` renders only the rows that are visible, so it needs a height. It doesn't take the height of the element around it: without a height of its own, the grid is `100px` high, also in a taller container. Give the grid a height:

```tsx file="grid-size.snippet.tsx" region="grid-size"
```

- `height: 100%` is the height of the element around the grid, so that element needs a height: `80vh`, `500px`, or the rest of the page in a flex layout.
- If the grid is directly in a flex container, give it `flex: 1` instead. In a row container, a grid without it also shrinks to a narrow strip.
- A container with `display: grid` and a height stretches the grid, with nothing to set on the grid itself.

## TypeScript Types

The types of Infinite Table are published as part of the package, as named exports from its root.

<FrameworkContent framework="react">

`InfiniteTable` and `DataSource` are generic components: bind them to the type of the data they are rendering.

</FrameworkContent>

<FrameworkContent framework="vue">

The Vue components are not generic: the types of their props are. Bind those types to the type of the data you are rendering, in `<script setup>`, where you define the values you pass as props - that is where TypeScript checks them.

</FrameworkContent>

<FrameworkContent framework="angular">

The Angular components are generic classes (`InfiniteTable<T>`, `DataSource<T>`): with `strictTemplates`, Angular infers the type of the data from the inputs you bind in the template. Bind the types of the values you pass as inputs - the fields of your component - to the type of the data you are rendering: that is where TypeScript checks them.

</FrameworkContent>

```tsx file="typescript-types.snippet.tsx" region="generic-components" title="Binding the grid to the type of your data"
```

Throughout the documentation, `DATA_TYPE` stands for that type.

Each prop of `InfiniteTable` and `DataSource` has a type, named `<COMPONENT_NAME>Prop<PROP_NAME>`:

```ts file="index.snippet.tsx" region="typescript-types"
```

Not every prop has a type exported under that name. You can always get to it through `InfiniteTableProps<DATA_TYPE>` and `DataSourceProps<DATA_TYPE>`, the types of all the props:

```ts file="typescript-types.snippet.tsx" region="props-by-name"
```

<HeroCards>
<YouWillLearnCard title="Type Definitions" path="/docs/reference/type-definitions">
Look up the public types of Infinite Table.
</YouWillLearnCard>

</HeroCards>

<FrameworkContent framework="vue">

## Built for Vue

`Infinite Table` for Vue is fully declarative and fully typed, and it's configured through props - the same props as the React version:

- bind props in the template, as you do with any Vue component - `:columns="columns"`, `:rowHeight="40"`.
- the `on*Change` callbacks are props as well, not emitted events - bind them with `:onSortInfoChange="onSortInfoChange"` (not with `@sort-info-change`).
- for controlled props, bind a `ref` and update it in the corresponding callback - for example `:sortInfo="sortInfo"` together with `:onSortInfoChange`. The uncontrolled version of a prop (`defaultSortInfo`) needs no callback.
- column `render` functions and custom components return VNodes - use `h()` from `vue`.

</FrameworkContent>

<FrameworkContent framework="angular">

## Built for Angular

`Infinite Table` for Angular is fully declarative and fully typed - standalone components, signals and `OnPush`, with no zone.js needed. It's configured through inputs, with the same names as the props of the React version:

- bind inputs in the template - `[columns]="columns"`, `[columnDefaultWidth]="120"`. The templates are type-checked against your data type (`strictTemplates`).
- the state the user changes (sorting, selection, column order, …) is a model: bind it two-way to a signal, for example <DPropLink name="sortInfo" />. The uncontrolled version (<DPropLink name="defaultSortInfo" />) is an input that needs nothing bound back.
- callbacks are outputs: <DPropLink name="onSortInfoChange" />, <PropLink name="onCellClick" />.
- columns stay plain objects. Their `render*` functions return text, a template (a `TemplateRef`), or a component (`renderComponent(MyCell)`) that reads the cell with <HookLink name="useInfiniteColumnCell" />.
- the imperative API is on the component: `#grid="infiniteTable"`, then `grid.api()`.

<DemoDescription>

This is an example of how you might configure `InfiniteTable` in a real-world application and puts together several functionalities:

- grouping
- aggregation
- pinned columns
- sorting
- multiple selection
- custom cell rendering

</DemoDescription>

```tsx file="full-demo.demo.tsx"
```

</FrameworkContent>

<FrameworkContent framework="react">

## Built for React from the ground-up

`Infinite Table` is built specifically for React and is fully declarative and fully typed. When you use `Infinite Table`, it feels at-home in your React application - every prop has both a controlled and uncontrolled version so you get full control over every area of the component.

<DemoDescription>

This is an example of how you might configure `InfiniteTable` in a real-world application and puts together several functionalities:

- grouping
- aggregation
- pinned columns
- sorting
- multiple selection
- custom cell rendering

</DemoDescription>

```tsx file="full-demo.demo.tsx"
```

</FrameworkContent>

## Licensing

<FrameworkContent framework="vue">

`@infinite-table/infinite-vue` is published under the same license as the React package.

</FrameworkContent>

<FrameworkContent framework="angular">

`@infinite-table/infinite-angular` is published under the same license as the React package. Without a license key, the grid shows a [Powered by Infinite Table](https://infinite-table.com) footer. Provide your key once, for every grid of your application:

```ts file="index.snippet.angular.ts" region="license-key"
```

A grid's own `[licenseKey]` input wins over it.

</FrameworkContent>

<FrameworkContent framework="react">

You can use `@infinite-table/infinite-react` in 2 ways:

- with a license - requests for license quotations and additional quotations must be made by email to admin@infinite-table.com. After purchasing, you will receive a `licenseKey` which you will provide as a prop when you instantiate Infinite Table. This will make the [Powered by Infinite Table](https://infinite-table.com) footer go away.
- without a license, but it will include a [Powered by Infinite Table](https://infinite-table.com) link in the table footer. This way you can use it for free in any product, but make sure the footer is always visible when Infinite Table is visible. Check the demos below to see the license footer in action: the first one has no license key (`licenseKey=""`), so it shows the "Powered by Infinite Table" footer. The second one uses an invalid license key, so the footer is red and says the license is invalid (the details are logged to the console).

```tsx file="missing-license.demo.tsx" title="Missing License Demo"
```

```tsx file="invalid-license.demo.tsx" title="Invalid License Demo"
```

</FrameworkContent>

<HeroCards>
<YouWillLearnCard title="More on Licensing" path="/docs/learn/licensing">
Read more about our licensing model and how you can use Infinite Table.
</YouWillLearnCard>

</HeroCards>

## About the Docs

> We're grateful for the work done by the [team behind reactjs.org](https://github.com/reactjs/reactjs.org) and the new React documentation found at [beta.reactjs.org](https://beta.reactjs.org/) - we've built our documentation on their excellent work 🙏 and we're grateful for that.

The documentation is versioned, and we will publish a new version of the documentation when there are any significant changes in the corresponding `@infinite-table/infinite-react` version.
