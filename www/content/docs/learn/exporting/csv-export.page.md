---
title: CSV Export
description: Export your React Infinite Table DataGrid to CSV - with the separators Excel expects in the user's locale or a fixed format for other programs, formula escaping and raw values
vue:
  description: Export your Vue Infinite Table DataGrid to CSV - with the separators Excel expects in the user's locale or a fixed format for other programs, formula escaping and raw values
angular:
  description: Export your Angular Infinite Table DataGrid to CSV - with the separators Excel expects in the user's locale or a fixed format for other programs, formula escaping and raw values
---

<ExportLink name="exportToCsv" /> writes the same rows and columns as [Excel Export](./excel-export), as CSV text. It takes the grid api and the same <ExportLink name="rows" />, <ExportLink name="columns" />, <ExportLink name="cells" />, <ExportLink name="headers" /> and <ExportLink name="cell" /> options, plus three of its own: <ExportLink name="separator" />, <ExportLink name="decimalSeparator" /> and <ExportLink name="escapeFormulas" />.

```tsx file="csv-export.snippet.tsx" region="basics" neutral
```

Like `exportToExcel`, it returns a promise of the file as a `Blob`, and downloads it unless you pass `download: false`. To get the text, call `text()` on the `Blob`:

```tsx file="csv-export.snippet.tsx" region="as-text" neutral
```

<DemoDescription>

Pick a format and show the CSV. The default follows your browser's locale: in a German browser it's `;` between fields and `,` as the decimal mark, in an English one `,` and `.`. Turn "Escape formulas" off to see the notes that start with `=` and `-` written as they are.

</DemoDescription>

```tsx file="csv-export-example.demo.tsx" title="CSV in the browser's locale, or in a fixed format"
```

## Separators and the decimal mark

CSV has no fixed field separator: Excel reads a CSV file with the separators of the user's locale. So the defaults follow the browser's locale, and a user's file opens in their Excel as columns of numbers:

- the decimal mark is the locale's - `,` in German, French and most of Europe, `.` in English (and `.` for a locale whose mark is neither);
- the field separator is `;` when the decimal mark is `,`, and `,` otherwise.

| Browser locale | `separator` | `decimalSeparator` | A row |
| --- | --- | --- | --- |
| English (`en-US`) | `,` | `.` | `Desk lamp,24.5,0.05` |
| German (`de-DE`) | `;` | `,` | `Desk lamp;24,5;0,05` |

Only the decimal mark changes: numbers have no thousands separator, negative numbers start with `-`, and dates are written the same way in every locale.

The options you pass win over the locale, and `separator: ','` alone makes the decimal mark `.`. Since the defaults depend on the browser that exports, a file read by another program - an import, a test - should fix both:

```tsx file="csv-export.snippet.tsx" region="fixed-format" neutral
```

And a file for Excel in the locales that use a decimal comma, whatever the browser:

```tsx file="csv-export.snippet.tsx" region="semicolon-format" neutral
```

`separator` is one character, and can't be a double quote, a carriage return or a line feed; `decimalSeparator` is `'.'` or `','`, and both can't be `','`. Other values reject with [`EXPORT009`](/docs/reference/error-codes#EXPORT009) before anything is written.

## The format

- **Quoting:** a field is put in double quotes when it holds the separator, a double quote or a line break, and the double quotes inside it are doubled.
- **Lines:** the records are separated by CRLF, and there's no line break after the last one, so the text of one copied cell is the value alone.
- **Encoding:** UTF-8, starting with a byte order mark, so Excel on Windows shows accented characters correctly. `blob.text()` drops the byte order mark, so the text you read has none.
- **Header:** one line, with each column's header text. See [Column groups](#column-groups).

## Raw values

CSV holds the raw values, not what the grid shows: a column whose <PropLink name="columns.valueFormat">valueFormat</PropLink> turns `'yes'` into `'Yes'` exports `yes`, and a formatted salary exports the number. A group row's aggregated cells hold the aggregation results.

A column that wants something else in its CSV cells says so with <PropLink name="columns.exportValueFormat" />: the function is called for CSV with `format: 'csv'`, and what it returns is written.

| The value in the grid | In the CSV |
| --- | --- |
| a number | `String(number)`, with the decimal mark replaced: `1234.5`, or `1234,5` |
| a `Date` | `2026-01-15`, or `2026-01-15T14:30:00` when the column has times, in local time |
| a date string or a timestamp | as it is in the data |
| a boolean | `true` / `false` |
| an array of strings or numbers | the items, joined with `, ` |
| another object | its JSON |
| `null`, `undefined`, `NaN`, `Infinity` | an empty field |

The [Excel Export page](./excel-export#value-defaults-per-output) has the same table for every output.

For the text the grid shows, use the `formattedValue` in the `cell` callback. This one takes it for the text columns, and keeps numbers and dates raw, so they stay readable for a spreadsheet:

```tsx file="csv-export.snippet.tsx" region="what-the-grid-shows" neutral
```

A text value returned by `cell` is written like any other: escaped and quoted as needed.

## Formula escaping

A spreadsheet runs a field that starts with `=` as a formula, and also one that starts with `+`, `-` or `@`. In a file built from user data, that's a risk. So by default, a text value that starts with `=`, `+`, `-`, `@`, a tab, a carriage return, a line feed or the full-width forms of the first four gets a single quote in front: `=TOTAL agreed` is written `'=TOTAL agreed`, and a spreadsheet shows it as text.

- Only text is escaped. Numbers (a negative number starts with `-`), booleans and dates are never touched.
- The header line is escaped too.
- Text returned by the `cell` callback is escaped as well.

To write text as it is, turn it off:

```tsx file="csv-export.snippet.tsx" region="no-formula-escaping" neutral
```

The [clipboard recipe](./excel-export#copy-the-selection-to-the-clipboard) turns it off: text pasted into cells is data the user is copying on purpose, not a file from elsewhere, and the escaping quote would be pasted into the cells too.

## Column groups

A CSV file has one header line, and no merged cells. Each column gets its own header text.

When two columns have the same text, their [column group](../columns/column-grouping) path goes in front, joined with ` / `: two `Name` columns under `Billing` and `Shipping` are written `Billing / Name` and `Shipping / Name`.

- The path is a label for people: it can't be split back into groups, since a group's text can hold ` / ` itself.
- Columns whose paths are the same too stay the same.
- `headers: 'leaf'` writes each column's own text, never a path; `headers: false` writes no header line.

```tsx file="csv-export.snippet.tsx" region="leaf-headers" neutral
```

## Grouped grids

CSV has no outline: a group row is a line like any other, with the group's label in the group column and the aggregated values in the other columns. The rows in collapsed groups are written too.

The label is the group's own key, so `backend` under `Germany` and `backend` under `France` look the same. Write the whole path instead, or leave the group rows out:

```tsx file="csv-export.snippet.tsx" region="group-path" neutral
```

```tsx file="csv-export.snippet.tsx" region="leaf-rows-only" neutral
```

<DemoDescription>

A grid grouped by country and stack. Show the CSV with and without the group path, and without the group rows.

</DemoDescription>

```tsx file="csv-export-group-path-example.demo.tsx" title="The group path in CSV"
```

## Reading the file back

A `Date` is written in local time: `2026-01-15`, or `2026-01-15T14:30:00` with no time zone. When you read such a date back in JavaScript, mind that `new Date('2026-01-15')` reads a date-only text as midnight UTC, which is the day before in the Americas. Build the date from its parts instead:

```tsx file="csv-export.snippet.tsx" region="reading-dates" neutral
```

A date-time text with no time zone (`2026-01-15T14:30:00`) is read as local time, as it was written.

## Sheets without a grid

`exportToCsv` also writes a sheet you give it, as `{ sheet }`: the same shape as an Excel sheet (see <ExportLink name="ExcelSheet" />), with the Excel-only parts - number formats, merges, frozen panes - ignored. The header line is the last header row, or the column headers.

```tsx file="csv-export.snippet.tsx" region="sheet-input" neutral
```

See the [Export Functions](/docs/reference/export-functions) reference for every option.
