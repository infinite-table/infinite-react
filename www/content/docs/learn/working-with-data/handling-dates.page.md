---
title: Handling Date Objects
description: Learn how to display, manipulate and render dates with Infinite Table
vue: true
angular: true
---

InfiniteTable can handle dates just like any other data type - make sure you specify <PropLink name="columns.type" code={false}>type="date"</PropLink> for date columns.

If your date column does not specify a <PropLink name="columns.valueFormat" code={false}>format</PropLink> or a custom <PropLink code={false} name="columns.renderValue">renderer</PropLink>, by default the date will be formatted using the [`toLocaleDateString`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/toLocaleDateString) method of the date object, in the <PropLink name="locale" /> of the grid (the browser's, when the grid has none).

## Formatting dates

To choose how the dates of a column read, give the column a <PropLink name="columns.valueFormat" /> with the options of `Intl.DateTimeFormat`:

```ts file="handling-dates.snippet.tsx" region="value-format" neutral
```

- **The locale** is the `locale` of the format, else the <PropLink name="locale" /> of the grid, else the browser's.
- **Date strings and timestamps** of a date column are formatted too: `'YYYY-MM-DD'` strings, ISO date-time strings and milliseconds since the epoch are read as dates. A `'YYYY-MM-DD'` string is that calendar day, with no time zone shift.
- **In an Excel export**, the cells are Excel dates, shown with the same format. See [Number formats](/docs/learn/exporting/excel-export#number-formats).

<Note>

For date columns, make sure you specify <PropLink name="columns.type">column.type="date"</PropLink>.

This will ensure that the column is sorted correctly (as per the available <DPropLink name="sortTypes"/>) and that the default date formatting is applied.

</Note>

<DemoDescription>

In this example, the `birthDate` column contains dates and we customized the way they are displayed.

```tsx file="handling-dates.snippet.tsx" region="render-value"
```

If no custom `renderValue` was specified, the dates would have been formatted using the `Date.toLocaleDateString()`

</DemoDescription>

```tsx file="dates-with-local-data-example.demo.tsx" title="Using date objects"
```

## Using date strings

<Note>

A column with <PropLink name="columns.type">column.type="date"</PropLink> sorts `Date` objects, timestamps and ISO date strings, such as `'2026-03-04'`. For dates in another format, use a custom <PropLink name="columns.type">column.type</PropLink> along with <DPropLink name="sortTypes"/>.
</Note>

For date strings in another format, you have to define your sorting function.

```tsx file="handling-dates.snippet.tsx" region="using-date-strings" neutral
```

Then pass the <DPropLink name="sortTypes"/> to the `<DataSource />` component and configure our date column to be of type `"mydatestring"` (it should match the key you specified in your `sortTypes` definition). A <DPropLink name="defaultSortInfo"/> or <DPropLink name="sortInfo"/> for that column names the same sort type, in its `type`.

<DemoDescription>

In this example, the `birthDate` column contains dates as `'MM/DD/YYYY'` strings, such as `'04/20/1990'`. Date strings in a format other than ISO need a custom column.type and sort type, so the `datestring` sort type reads the month, day and year of each string.

</DemoDescription>

```tsx file="date-strings-with-local-data-example.demo.tsx" title="Using date strings"
```
