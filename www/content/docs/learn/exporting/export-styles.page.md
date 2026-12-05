---
title: Export Styles
description: Style the Excel file you export from your React Infinite Table DataGrid - the default look, styles from the cell and header callbacks, the grid's own styles and its theme
vue:
  description: Style the Excel file you export from your Vue Infinite Table DataGrid - the default look, styles from the cell and header callbacks, the grid's own styles and its theme
angular:
  description: Style the Excel file you export from your Angular Infinite Table DataGrid - the default look, styles from the cell and header callbacks, the grid's own styles and its theme
---

By default, an [Excel export](./excel-export) is a data file: typed values, the grid's column widths, and a plain look that doesn't depend on how the grid is styled. This page shows how to change that look: per cell, from the <ExportLink name="cell" /> and <ExportLink name="header" /> callbacks, or for the whole file, with the grid's own styles (<ExportLink name="styles" />) and its theme (<ExportLink name="theme" />).

<DemoDescription>

The grid has a row style (the developers who can design), a style object (Stack), a style function and a header style (Salary) and an alignment (Can Design). Export with the grid's styles on and off, and with the theme's look. Type in the highlight box: the matching cells are highlighted on screen, and not in the file.

</DemoDescription>

```tsx file="export-styles-example.demo.tsx" title="The grid's styles in the file"
```

## The default look

- **Header rows:** bold, on a light grey fill. With [column group](./excel-export#column-groups) rows, each header cell also gets a thin grey border.
- **Body rows:** no fill and no border, in Excel's default font. Alignment is Excel's General, which puts numbers on the right and text on the left, unless the cell has an alignment of its own.
- **Group rows and the Grand Total row** of an [outline](./exporting-groups-and-pivots) are bold, and the group column is indented by level.

## Styles from the cell callback

The <ExportLink name="cell" /> callback can return a `style` - an <ExportLink name="ExportCellStyle" />, with CSS property names and CSS values:

```tsx file="export-styles.snippet.tsx" region="cell-style" neutral
```

- **A returned `style` replaces the default style of the cell.** `cell.style` holds that default: the bold of a group row, the grid's styles with `styles: true`, the theme's with `theme`. Spread it to add to it.
- **`null`** writes the cell with no style at all.
- **An object without `style`** keeps the default style.
- It doesn't need `styles: true`: a style from the callback is always written.

On the `SUBTOTAL` cells of group rows and the Grand Total row, a returned `style` applies too, and the formula stays (see [Formats and the cell callback](./exporting-groups-and-pivots#formats-and-the-cell-callback)).

### A style on the column

<PropLink name="columns.exportStyle" /> is a column's own style for its exported cells: an <ExportLink name="ExportCellStyle" /> object, or a function that receives the same params as the `cell` callback and sees the cell's final value.

- It's merged over the default style of the cell, property by property: a group row stays bold unless the style sets `fontWeight`.
- It doesn't need `styles: true`, and it wins over the grid's styles for its column.
- A `style` returned from `cell` still has the last word.
- It reaches the column's cells on group rows and on the Grand Total row. A column type can carry it for all its columns.

See [Export settings on the column](./excel-export#export-settings-on-the-column).

### Header cells

The <ExportLink name="header" /> callback returns a `style` the same way. A header cell gets the default look only when it has no style of its own, so its `cell.style` is empty and a returned `style` replaces the whole look - set `fontWeight` and a fill again to keep them:

```tsx file="export-styles.snippet.tsx" region="header-style" neutral
```

## The grid's styles

<ExportLink name="styles" /> carries the grid's style objects and functions over to the file:

```tsx file="export-styles.snippet.tsx" region="styles-option" neutral
```

- **Body cells:** <PropLink name="rowStyle" />, the grid's `cellStyle`, the column's <PropLink name="columns.style">style</PropLink>, and the column's <PropLink name="columns.align">align</PropLink> and <PropLink name="columns.verticalAlign">verticalAlign</PropLink>. On a group row, the group column gets the style of the column it groups by, as in the grid.
- **Header cells:** a <PropLink name="columns.headerStyle">headerStyle</PropLink> object, on top of the default header look, <PropLink name="columns.headerAlign">headerAlign</PropLink>, and the `style` of [column groups](../columns/column-grouping) - an object or a function.
- **Alignment** is written only where you set one: a column without `align` keeps Excel's General alignment.
- **Not carried over:** `headerStyle` functions, which take the header's DOM elements, aren't called: they're reported as `styles-dropped` - return the style from the <ExportLink name="header" /> callback instead. Class names aren't read at all (see [What Excel can show](#what-excel-can-show)).

Style functions are called as on screen, with no live state: there's no active row, no hover and no cell in edit. A row's selection is read, so a style that tints the selected rows tints them in the file too.

<Note title="rowStyle in the file">

In an export, <PropLink name="rowStyle" /> is called once per row, and its `value`, `rawValue` and `field` are `undefined`: a `rowStyle` that reads them isn't supported. Style a cell by its value with a column `style` function, or with `cellStyle`.

</Note>

### Styles for the screen only

The params of style functions and `align` functions have `inExport`: `true` when an export calls them, `false` on screen. Leave out what belongs to the screen - a flash on a changed value, a search highlight, the hover colour - by returning nothing when it's `true`:

```tsx file="export-styles.snippet.tsx" region="in-export" neutral
```

## The theme's look

<ExportLink name="theme" /> writes the look of the grid's [theme](../theming) instead of the default look: the header's fill, text colour and borders, the rows' fill and text colour, the fill of the odd rows, and the cell borders. They're read from the theme's CSS variables, as they apply to the grid on the page - so a dark theme gives a dark file.

```tsx file="export-styles.snippet.tsx" region="theme-option" neutral
```

- With `styles: true` too, the grid's styles are written on top of the theme's look.
- `theme: { element }` reads the variables under another element of the page, instead of the grid's.
- A gradient fill is written as one solid colour, and Excel has no transparency: a translucent fill is blended over white.
- Where there's no page to read the theme from, the default look is written, and a `styles-dropped` warning is reported.

## What Excel can show

An <ExportLink name="ExportCellStyle" /> - from the callbacks, the grid's styles or the theme - can hold these properties:

| Property | In Excel |
| --- | --- |
| `color` | the font colour |
| `backgroundColor` | a solid fill |
| `fontWeight` | bold from `600`, or `bold` |
| `fontStyle` | italic for `italic` and `oblique` |
| `textDecoration` | `underline`, `line-through` |
| `fontSize` | in points: `16px` is 12pt; a number is pixels |
| `textAlign` | `left`, `center`, `right`, `justify`; `start` and `end` |
| `verticalAlign` | `top`, `middle`, `bottom` |
| `whiteSpace` | wraps the text for `normal`, `pre-wrap` and `pre-line` |
| `border`, `borderTop`… and their `Width`, `Style` and `Color` | up to `1px` a thin line, up to `2px` medium, thicker is thick; `dashed`, `dotted` and `double` |

- **Everything else is left out:** the `background` shorthand (use `backgroundColor`), gradients and images, padding, font families, shadows, rounded corners, opacity.
- **Colours** can be written in any CSS form - names, `hsl()`, `var(--my-colour)`, `color-mix()` - since they're resolved in the grid, as the browser computes them. Excel has no transparency: a translucent fill is blended over white, and translucent text over the cell's fill. A value that can't be read is left out, and reported as `styles-dropped`.
- **Class names aren't exported**: <PropLink name="columns.className">className</PropLink>, <PropLink name="rowClassName" /> and the CSS of Tailwind or CSS modules live in stylesheets the export doesn't read. Use a style function, or return the style from the <ExportLink name="cell" /> callback.
- **Colours for a dark theme** are written as you set them, and a light text colour reads poorly on the white sheet Excel shows by default. Set the text colour and the fill together - as the row style in the demo does - or use `theme: true`, or change the colour in the <ExportLink name="cell" /> callback.

## A data file, or a copy of the grid

The default file is for working with the data: numbers are numbers, dates are dates, and the look stays out of the way. For a file that looks like the grid, put three options together:

- `styles: true`, and `theme: true` for the fills and borders,
- a <PropLink name="columns.valueFormat">valueFormat</PropLink> given as `Intl` options on the number and date columns, or [number formats](./excel-export#number-formats), so the cells read as in the grid and stay numbers,
- and, for `valueFormat` functions that turn values into text, the [export what the grid shows](./excel-export#export-what-the-grid-shows) recipe.

See the [Export Functions](/docs/reference/export-functions) reference for every option.
