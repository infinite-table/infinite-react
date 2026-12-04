# Sample export files

A dozen of the files the export's jest specs write, kept in the repo so they
can be opened and read without running anything. Each folder holds the file
and the `expected.json` the file checks compare it with (see `../README.md`,
Fixtures). The full set, about 300, is only written when the specs run with
`EXPORT_FIXTURES_DIR` set, and in CI.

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

They aren't updated by the build. After a change to the writer or the
export, rewrite them from `source/`:

```sh
node test/xlsx-check/samples/update.mjs
```

The list is `SAMPLES` in `update.mjs`. The `.xlsx` files change on every
run in their creation date only.
