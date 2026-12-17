# How the export is tested

The Excel and CSV export (`src/components/InfiniteTable/export`, on the
writer in `src/utils/xlsx`) is tested in four layers. The first two are
ordinary specs. The other two read the files those specs produce with code
we didn't write, since our own reader could share a mistake with our writer.

| Layer               | Where                                                                               | What it proves                                                                                                                                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. jest specs       | `src/utils/xlsx/*.jestspec.ts`, `src/components/InfiniteTable/export/*.jestspec.ts` | The writer and the export model, with no browser: each spec writes a file and reads it back with our test reader (`src/utils/xlsx/testing/readXlsx.ts`). Includes property specs (fast-check) over random grid setups, and specs on a mounted Vue and Angular grid. |
| 2. Playwright specs | `examples/src/pages/tests/export/*.spec.ts`                                         | Real grids in React, Vue and Angular (one page per framework for each spec): the file the Export button downloads against what the grid shows on screen.                                                                                                            |
| 3. File checks      | this folder, in every release and in the workflow `export-file-checks.yml`          | Every file layers 1 and 2 produce, read by Microsoft's Open XML SDK validator, openpyxl, calamine and LibreOffice (formulas recalculated, PivotTables built).                                                                                                       |
| 4. Google Sheets    | `google-sheets/`, the nightly workflow `export-google-sheets.yml`                   | The files of layer 1, imported into Google Sheets and read back.                                                                                                                                                                                                    |

**How the layers are tied together:** a spec of layer 1 or 2 that produces a
file also saves it as a _fixture_ when `EXPORT_FIXTURES_DIR` is set: the
`.xlsx`, and an `expected.json` that says what a reader must find in it. The
checks of layers 3 and 4 run on those fixtures and compare each file with its
`expected.json`. So every file an outside tool checks is the output of a
named test, and nothing here has test data of its own.

**Samples in the repo:** `samples/` holds twenty of those fixtures, with
pictures, to look at without running anything (see `samples/README.md`).

**Not covered: Excel itself.** No check runs Excel (there is none for Linux,
and CI has no licensed Windows or macOS machine). A file can pass every layer
and still get Excel's repair prompt, so a change to the file format (the
PivotTable parts in particular) also needs the files opened in Excel by hand.

## Fixtures

When `EXPORT_FIXTURES_DIR` is set, the specs save each file they produce
(`src/utils/xlsx/testing/saveFixture.ts`):

```
<EXPORT_FIXTURES_DIR>/<fixture name>/<fixture name>.xlsx
<EXPORT_FIXTURES_DIR>/<fixture name>/expected.json
<EXPORT_FIXTURES_DIR>/<fixture name>/page.png        (Playwright specs only)
```

- **jest specs:** the fixture name is given in the spec (`writeAndRead('outline', …)`,
  `saveFixture('native-pivot-basic', …)`), so searching the specs for a
  fixture's name finds the test that wrote it. About 300 files.
- **Playwright specs:** `saveExportFixture(page, '<name>', bytes)` in
  `examples/src/pages/tests/export/exportSpecUtils.ts` saves the file a test
  exported as `page-<name>` (React), `page-<name>-vue` and
  `page-<name>-angular`, with `page.png`, the page at that moment. Eight per
  framework.

`expected.json` holds, per sheet: its name; each non-empty cell's type
(`number`, `date`, `boolean`, `text`, or `empty` for a formula cell with no
cached value), value (a date as its serial, plus `date`, the local date and
time it shows), `formula` (without `=`), `numFmtId` and `numberFormat`; the
merges, the frozen pane, the AutoFilter range and its `_xlnm._FilterDatabase`
name, `outlineLevelRow`, `summaryBelow`, the rows with an outline level or
the hidden / collapsed flag, the column widths and the hyperlinks. A cell may
also have a `style` (`font`, `fill`, `border`, `alignment`, in the shape of
the test reader's `ReadStyle`); openpyxl compares the keys it lists.

A fixture with a native PivotTable also has `pivots`
(`src/utils/xlsx/testing/expectedPivot.ts`): the sheet the table is on, its
source sheet, the row, column and data fields by name, the layout form, which
totals are on, and `values`: the number for every combination of row keys and
column keys, subtotals and grand totals included. For the export specs those
numbers come from the grid's own grouping, not from the file: the file holds
no pivot values, an app computes them when it opens it. When the file lists
the items of a field (the row fields that can be collapsed), `items` has, by
field name, their `order` and the `collapsed` ones.

Write them with:

```sh
cd source
EXPORT_FIXTURES_DIR=/tmp/export-fixtures npx jest src/utils/xlsx src/components/InfiniteTable/export --selectProjects react
```

(the paths go before `--selectProjects`). The Playwright specs write theirs
the same way, with the examples app running (`npm run dev` in `examples/`):

```sh
cd examples
EXPORT_FIXTURES_DIR=/tmp/export-fixtures node ../scripts/with-ports.mjs npx playwright test src/pages/tests/export
```

## The checks

| Check                   | Where                                                              | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open XML SDK validator  | `validator/`                                                       | Microsoft's `OpenXmlValidator` (Office 2016 file format) on every file. It checks rules an XSD can't: dependent attributes, relationship types, part references. Prints the part, XPath and description of each error.                                                                                                                                                                                                                                                                       |
| openpyxl                | `readers/test_openpyxl.py`                                         | Compares each file with its `expected.json`: values and types, formula text, number formats, merges, frozen pane, AutoFilter and its defined name, outline levels, hidden and collapsed rows, `summaryBelow`, column widths, hyperlinks, sheet names, and styles where listed. Also fails on a value `expected.json` doesn't list, and on any warning openpyxl gives.                                                                                                                        |
| calamine                | `readers/test_calamine.py`                                         | Reads the values again with a second, stricter parser (Rust).                                                                                                                                                                                                                                                                                                                                                                                                                                |
| fast-check properties   | `src/components/InfiniteTable/export/exportProperties.jestspec.ts` | Random grid configurations through the Excel export and `getExportData`: the file must pass the structural invariants and read back as the `getExportData` cells, header rows, merges, frozen pane, outline and AutoFilter. A seeded sample (200 by default, `EXPORT_PROPERTY_SAMPLES`) is saved as `property-NNN` fixtures. A failure prints its seed (`EXPORT_PROPERTY_SEED` reruns it; `EXPORT_PROPERTY_RUNS` sets the number of random cases, default 100) and the shrunk configuration. |
| LibreOffice             | `libreoffice/check.py`, `libreoffice/pivots.py`                    | Recalculates every formula and builds every native PivotTable in a headless LibreOffice (see the two sections below).                                                                                                                                                                                                                                                                                                                                                                        |
| Google Sheets (nightly) | `google-sheets/check.py`                                           | Uploads each file through the Drive API, converted to a Google sheet, reads values, formula text, number format types, merges and frozen rows / columns through the Sheets API, compares them with `expected.json` and deletes the copies. A native PivotTable must come back as a pivot table with the same source, fields and functions, and with the expected values among its numbers.                                                                                                   |

What the readers do differently from Excel, and how the tests deal with it:

- openpyxl and calamine read the cached value of a formula cell and never
  recalculate; the formula text is compared as written. Google Sheets
  recalculates.
- openpyxl deletes every `x005F_` in shared strings, which turns
  `_x005F_x0041_` (the text `_x0041_`) into `_x0041_`, and leaves inline
  strings as written. The test reads shared strings as written and decodes the
  `_xHHHH_` escapes itself, so both forms are checked the same way.
- calamine decodes the escapes itself. For a character XML 1.0 forbids (a lone
  surrogate, U+FFFE, U+FFFF) it returns the escape or U+FFFD, depending on the
  version; the test accepts those forms for those characters only.
- Google Sheets rewrites some things on import, which the script accepts: a
  range of one cell in a formula becomes the cell (`B4:B4` → `B4`); a lone
  surrogate becomes `?`; a link to a place in the workbook changes the cell's
  text (a note); a merge that reaches into the header row of a filter is
  dropped (a note; the export only writes such a filter when asked). The
  value of a volatile formula (`NOW()`...) and of a formula with no cached
  value is Google's own and isn't compared.
- Google Sheets must hide the rows the file hides, and collapse the pivot
  items the file has collapsed. Whether an outline group shows as collapsed
  isn't compared: without the `collapsed` attribute Google shows it expanded,
  with its rows hidden (see Collapsed groups, below).
- Google Sheets' day 1 is 1899-12-31, so a date before 1900-03-01 may come back
  as a serial one higher; the script accepts that. A custom number format
  Google rewrites is printed as a note, not a failure.

## Running them locally

```sh
# the fixtures
cd source
EXPORT_FIXTURES_DIR=/tmp/export-fixtures npx jest src/utils/xlsx src/components/InfiniteTable/export --selectProjects react

# the validator (.NET 9 SDK)
dotnet run -c Release --project test/xlsx-check/validator -- /tmp/export-fixtures

# openpyxl and calamine (Python 3.13)
python3 -m venv /tmp/xlsx-check-venv
/tmp/xlsx-check-venv/bin/pip install -r test/xlsx-check/readers/requirements.txt
/tmp/xlsx-check-venv/bin/python -m pytest test/xlsx-check/readers --fixtures-dir=/tmp/export-fixtures
```

Give the test folder as a path, as above: pytest finds `conftest.py`, which
adds `--fixtures-dir`, from the paths. Run from inside `readers/` with no
path, write `--fixtures-dir=<folder>` (with `=`). `EXPORT_FIXTURES_DIR` works
instead of the option. `-k <fixture name>` runs one fixture.

The Google Sheets check needs a service account with the Drive and Sheets APIs
enabled in its project, and a shared drive (or a folder in one) that the
service account is a Content manager of: service accounts made since 2025
have no Drive storage of their own. `GOOGLE_SHEETS_FOLDER_ID` names it.

CI signs in without a key (see `export-google-sheets.yml`). Locally, either
point `GOOGLE_APPLICATION_CREDENTIALS` at a credentials file, or pass a key:

```sh
python3 -m venv /tmp/xlsx-check-gs-venv
/tmp/xlsx-check-gs-venv/bin/pip install -r test/xlsx-check/google-sheets/requirements.txt
GOOGLE_SHEETS_SERVICE_ACCOUNT="$(cat key.json)" GOOGLE_SHEETS_FOLDER_ID=<id> \
  /tmp/xlsx-check-gs-venv/bin/python test/xlsx-check/google-sheets/check.py /tmp/export-fixtures --only pane
```

Without credentials the script prints a notice and exits 0.

## In CI

The file checks don't run on every push (`ci.yml`), where they took a third
of the run. They are the steps of one action,
`.github/actions/export-file-checks`: the validator, the readers, then the
two LibreOffice checks below, on a folder of fixtures.

- `release.yml`: every release calls `export-file-checks.yml` before it
  publishes anything, in parallel with the other test jobs. It runs the jest
  export fixtures and the Playwright export specs, uploads `export-fixtures` as
  an artifact (downloadable from the run's page), and when LibreOffice can't be
  installed (an unreachable Ubuntu mirror) its two checks are skipped with a
  warning, and the release goes on.
- `export-file-checks.yml`: the same, on any branch. It runs by hand
  (`gh workflow run export-file-checks.yml --ref <branch>`, e.g. for a change
  to the export before it is released) and on a push that changes this folder
  or the action. It only runs the export specs of the test pages
  (`ci:test:export` in `examples`).
- `export-google-sheets.yml`: nightly and by hand, never on pull requests. It
  signs in to Google through workload identity federation, with no stored
  key, configured by three repository variables
  (`GOOGLE_WORKLOAD_IDENTITY_PROVIDER`, `GOOGLE_SERVICE_ACCOUNT`,
  `GOOGLE_SHEETS_FOLDER_ID`), and is skipped while the first isn't set. It
  checks the jest fixtures only (it has no browser). A failure opens no
  issue; the run is the record.

Tool versions are pinned: the `DocumentFormat.OpenXml` package version in the
`.csproj`, and exact versions in each `requirements.txt`.

## Collapsed groups: what the file says, and why

A collapsed group of an outline is written as its hidden rows (`hidden="1"`)
and nothing else. The format also has a `collapsed` attribute for the row that
shows the group's + button, and with the group row above its rows
(`summaryBelow="0"`) that is the group row. The export doesn't write it,
because the apps disagree on which group it marks (checked on 2026-12-04):

- **LibreOffice** applies it to the group that ends just above the marked
  row, whatever `summaryBelow` says, and hides that group's rows.
- **Google Sheets** reads it right on a top-level group's row. On a nested
  group's row it collapses the whole parent group.
- **Excel** is documented to read it as the group under the row. Not run.

With only the hidden rows, LibreOffice and Google Sheets hide exactly those
rows. What Google Sheets loses is the + on a collapsed group: it draws − over
the hidden rows. Both checks below compare the rows each app hides with the
rows the file hides, so writing the attribute again would fail them.

In a native PivotTable a collapsed group is a collapsed item (`sd="0"`), for
the row fields whose items the file lists. LibreOffice and Google Sheets both
open those collapsed, and both checks compare them.

## LibreOffice: formulas recalculated, hidden rows kept

`libreoffice/check.py <fixtures folder>` converts every fixture to CSV in a
headless LibreOffice whose profile always recalculates on load, and checks that
every formula cell (the SUBTOTALs of group rows and the Grand Total row,
formulas returned from `cell`) computes the value the file caches, and that
plain numbers are unchanged. A canary file with a wrong cached value runs
first; if it comes back unchanged, the recalculation setting didn't take
effect and the check stops. CI runs it in the `export-file-checks` action (see
"In CI"). Locally it needs `soffice` on the PATH (or LibreOffice.app on macOS).

It then has LibreOffice re-save every fixture that has an outline as `.xlsx`
and reads which rows are hidden in the result: they must be the rows the file
hides, no more and no fewer. A small canary file runs first here too.

## LibreOffice: PivotTables built

`libreoffice/pivots.py <fixtures folder>` opens every fixture that has
`pivots` in its `expected.json` and compares the table LibreOffice builds on
load with those values. The comparison runs inside LibreOffice as a Python
macro (the script copies itself into a fresh profile and starts a headless
LibreOffice on it), since the table is read through LibreOffice's own API:
for each result cell it says which row and column items the cell stands for,
so the keys don't depend on the layout. It fails when a value differs from
the grid's, when an expected innermost value has no cell (0 and empty values
aside: a pivot table has no cell where every source cell is blank), when a
grand total is shown or missing against what the file asks for, and when no
PivotTable was checked at all. For a field whose items the file lists, the
items LibreOffice has collapsed must be the file's collapsed ones, and the
first row field must show its items in the file's order; the values under a
collapsed item aren't shown, and aren't asked for.

CI runs it in the `export-file-checks` action, which installs
`libreoffice-script-provider-python` for the macro. Locally:

```sh
python3 test/xlsx-check/libreoffice/pivots.py /tmp/export-fixtures
# soffice elsewhere, and each table printed as LibreOffice lays it out:
SOFFICE=/path/to/soffice PIVOT_PRINT=1 python3 test/xlsx-check/libreoffice/pivots.py /tmp/export-fixtures
```

No Excel runs in CI. A file Excel would repair can pass every check here, so
a change to the PivotTable parts (`src/utils/xlsx/pivot.ts`) also needs the
files opened in Excel by hand.
