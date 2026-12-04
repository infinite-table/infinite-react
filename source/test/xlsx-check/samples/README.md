# Sample export files

Twenty of the files the export's tests write, kept in the repo to open and
read without running anything. Each folder is a fixture of a test (see
`../README.md`): nothing here is made by hand, except an `excel.png`.

| In a folder       | What it is                                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| `<name>.xlsx`     | the exported file                                                                                                     |
| `expected.json`   | what a reader must find in it: the file checks compare the file with this                                             |
| `page.png`        | the page when the test exported the file (the `page-*` samples)                                                       |
| `libreoffice.png` | the file as LibreOffice opens it, every sheet. Hidden rows are left out, as in the app                                |
| `excel.png`       | the file in Excel. **Not generated: there is no Excel in CI.** Add a screenshot by hand; `update.mjs` leaves it alone |

## From the jest specs

Written by `src/utils/xlsx/*.jestspec.ts` and
`src/components/InfiniteTable/export/*.jestspec.ts`; search them for the
folder's name to find the test. They build the grid's data in memory, so
there is no page to picture.

| Sample                        | What it shows                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `pipeline-flat-column-groups` | a flat grid with column groups: merged header cells, a frozen pane, AutoFilter   |
| `number-formats`              | number and date formats, Excel codes and Intl options                            |
| `tricky-values`               | NaN, Infinity, invalid dates, big integers, long text                            |
| `formulas`                    | formulas returned from the `cell` callback, with cached values                   |
| `hyperlinks`                  | links to web pages and into the workbook                                         |
| `header-user-styles`          | styles returned from the `cell` and `header` callbacks                           |
| `outline`                     | a grouped grid as an Excel outline, with SUBTOTAL formulas and a collapsed group |
| `pipeline-outline`            | a grouped grid with its Grand Total row                                          |
| `native-pivot-off`            | a pivoted grid as fixed cells (the default)                                      |
| `native-pivot-basic`          | a pivoted grid as a native PivotTable over a Data sheet                          |
| `native-pivot-reducers`       | a native PivotTable with four value fields (sum, average, count, max)            |
| `native-pivot-deep`           | a native PivotTable with three group levels and two pivot levels                 |

## From the Playwright specs

Written by `examples/src/pages/tests/export/<page>.spec.ts` on the real test
page, in React (the Vue and Angular pages write the same files in CI).

| Sample                           | Test page                    | What it shows                                                                                              |
| -------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `page-flat`                      | `tests/export/flat`          | a flat grid                                                                                                |
| `page-column-groups`             | `tests/export/column-groups` | nested column groups                                                                                       |
| `page-grouped`                   | `tests/export/grouped`       | two group levels, one group collapsed                                                                      |
| `page-tree`                      | `tests/export/tree`          | a tree grid with a collapsed node                                                                          |
| `page-column-props`              | `tests/export/column-props`  | a grouped grid whose columns set their own number format, value and style for the file                     |
| `page-pivot-small`               | `tests/export/pivot-small`   | twelve developers, two group levels, one pivot field, the middle stack collapsed, as fixed cells           |
| `page-pivot-small-pivot-table`   | `tests/export/pivot-small`   | the same grid as a native PivotTable, with the collapsed stack as a collapsed item                         |
| `page-pivot-complex`             | `tests/export/pivot-complex` | the 10k developers: three group levels, two pivot levels, three reducers, collapsed groups, as fixed cells |
| `page-pivot-complex-pivot-table` | `tests/export/pivot-complex` | the same grid as a native PivotTable                                                                       |

## Updating them

They aren't updated by the build. After a change to the writer or the
export, from `source/`:

```sh
node test/xlsx-check/samples/update.mjs
```

It runs the jest specs, then the Playwright specs (they need the examples
app running: `npm run dev` in `examples/`), copies the fixtures listed in
`update.mjs`, and takes the LibreOffice pictures when `soffice` is found
(`SOFFICE` names it otherwise). The `.xlsx` files change on every run in
their creation date only.
