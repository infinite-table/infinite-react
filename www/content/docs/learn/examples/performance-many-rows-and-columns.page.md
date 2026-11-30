---
title: Performance with Many Rows and Columns
vue: true
angular: true
---

This example showcases a DataGrid with **10.000 rows** and **12 columns**.

For a reproducible benchmark with 1,000,000 rows, against the popular DataGrids of your framework, see [the benchmark](/benchmark).

<HeroCards>
<YouWillLearnCard title="Working with Data" path="/docs/learn/working-with-data">
Find out more about how to work with data - both client-side and server-side.
</YouWillLearnCard>

<YouWillLearnCard title="Working with Columns" path="/docs/learn/columns">
See our page on using and configuring columns. It shows you how to use and customize columns to your needs.
</YouWillLearnCard>
</HeroCards>

<DemoDescription>

DataGrid with 10k rows and 12 columns.

Adding more columns will not affect performance, as the DataGrid uses virtualization for both rows and **columns**.

</DemoDescription>

```tsx file="many-rows-and-columns-example.demo.tsx" height="large"
```

<Note>

Infinite Table guarantees you that the user will NEVER see white space when scrolling horizontally or vertically.
</Note>
