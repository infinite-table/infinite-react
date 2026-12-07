---
title: Column Types
description: Column types are blueprints for generalizing column configuration and code reuse.
vue: true
angular: true
---

Column types allow you to specify common properties for multiple columns easily. Things like <PropLink name="columnTypes.minWidth">minWidth</PropLink>, <PropLink name="columnTypes.maxWidth">maxWidth</PropLink>, <PropLink name="columnTypes.defaultFlex">defaultFlex</PropLink> and <PropLink name="columnTypes.header">header</PropLink> are all available. For a full list, see <PropLink>columnTypes</PropLink> reference.

You specify the type of a column via the <PropLink name="columns.type">column.type</PropLink> property:

```tsx file="column-types.snippet.tsx" region="intro"
```

<Note>

Properties defined in a column have precedence over the properties defined in the <PropLink code={false} name="columnTypes">type</PropLink>.

Also, if a column has no <PropLink name="columns.type">type</PropLink> specified, it will default to the `default` type. If you don't want a column to have the `default` type, use <PropLink name="columns.type">column.type=null</PropLink> or <PropLink name="columns.type">column.type=[]</PropLink>

The column <PropLink name="columns.type">type</PropLink> property can be an array - in this case, types are applied in the order they are specified, later types overriding properties of earlier ones. If the `default` type is not specified in the array, it will not be applied to the column - if you want to apply it as well, use <PropLink name="columns.type">type=['default', 'any', 'other', 'types', 'after']</PropLink>

</Note>

## Column Type properties order and precedence

When a column has multiple column types, they are applied in order, from left to right, with later types overriding properties of earlier ones - think of the behavior as very similar to `Object.assign`.

Assume a column has the following types:

```tsx file="column-types.snippet.tsx" region="column-type-properties-order-and-precedence" neutral
```

<Note>

Although the `salary` column has both the `number` and `currency` types, and both those types have the `renderValue` property defined, only the `currency` `renderValue` function will be called. In other words, the rendering is not piped from one column type to the next. This is applied for all properties, like `render`, `style`, etc.

The `renderValue` function (and other similar functions) has access to the `column` object, so you can manually access all the column types.

</Note>

## A format for every column of a type

A column type can hold a <PropLink name="columns.valueFormat">valueFormat</PropLink>, so every column of the type shows its values the same way - in the grid and, for a format given as data, in an [Excel export](/docs/learn/exporting/excel-export#number-formats) too:

```tsx file="column-types.snippet.tsx" region="value-format" neutral
```

- A column that has its own `valueFormat` uses it instead of the one of its type.
- `valueFormat: undefined` on a column removes the format of its type.
