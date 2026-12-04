# Independent checks of the exported .xlsx files

The jest specs of the export read every file back with our own test reader
(`src/utils/xlsx/testing/readXlsx.ts`), so a mistake shared by the writer and
that reader would pass them. The checks here read the same files with code we
didn't write.

## Fixtures

The writer and export specs save each file they produce, with an
`expected.json` beside it, when `EXPORT_FIXTURES_DIR` is set
(`src/utils/xlsx/testing/saveFixture.ts`):

```
<EXPORT_FIXTURES_DIR>/<fixture name>/<fixture name>.xlsx
<EXPORT_FIXTURES_DIR>/<fixture name>/expected.json
```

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
no pivot values, an app computes them when it opens it.

A dozen of them are kept in the repo, to open without running anything:
`samples/` (rewritten with `node test/xlsx-check/samples/update.mjs`).

Write them all with:

```sh
cd source
EXPORT_FIXTURES_DIR=/tmp/export-fixtures npx jest src/utils/xlsx src/components/InfiniteTable/export --selectProjects react
```

(the paths go before `--selectProjects`).

## The checks

| Check | Where | What it does |
| --- | --- | --- |
| Open XML SDK validator | `validator/` | Microsoft's `OpenXmlValidator` (Office 2016 file format) on every file. It checks rules an XSD can't: dependent attributes, relationship types, part references. Prints the part, XPath and description of each error. |
| openpyxl | `readers/test_openpyxl.py` | Compares each file with its `expected.json`: values and types, formula text, number formats, merges, frozen pane, AutoFilter and its defined name, outline levels, hidden and collapsed rows, `summaryBelow`, column widths, hyperlinks, sheet names, and styles where listed. Also fails on a value `expected.json` doesn't list, and on any warning openpyxl gives. |
| calamine | `readers/test_calamine.py` | Reads the values again with a second, stricter parser (Rust). |
| fast-check properties | `src/components/InfiniteTable/export/exportProperties.jestspec.ts` | Random grid configurations through the Excel export and `getExportData`: the file must pass the structural invariants and read back as the `getExportData` cells, header rows, merges, frozen pane, outline and AutoFilter. A seeded sample (200 by default, `EXPORT_PROPERTY_SAMPLES`) is saved as `property-NNN` fixtures. A failure prints its seed (`EXPORT_PROPERTY_SEED` reruns it; `EXPORT_PROPERTY_RUNS` sets the number of random cases, default 100) and the shrunk configuration. |
| LibreOffice | `libreoffice/check.py`, `libreoffice/pivots.py` | Recalculates every formula and builds every native PivotTable in a headless LibreOffice (see the two sections below). |
| Google Sheets (nightly) | `google-sheets/check.py` | Uploads each file through the Drive API, converted to a Google sheet, reads values, formula text, number format types, merges and frozen rows / columns through the Sheets API, compares them with `expected.json` and deletes the copies. A native PivotTable must come back as a pivot table with the same source, fields and functions, and with the expected values among its numbers. |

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

- `ci.yml`, job `export-file-checks` (after `run-tests`): writes the fixtures,
  uploads them as the `export-fixtures` artifact, then runs the validator and
  the readers. It is not part of `ci:test:build` / `ci:test:run`, which the
  release workflow runs.
- `export-google-sheets.yml`: nightly and by hand, never on pull requests. It
  signs in to Google through workload identity federation, with no stored
  key, configured by three repository variables
  (`GOOGLE_WORKLOAD_IDENTITY_PROVIDER`, `GOOGLE_SERVICE_ACCOUNT`,
  `GOOGLE_SHEETS_FOLDER_ID`), and is skipped while the first isn't set. A
  failure opens no issue; the run is the record.

Tool versions are pinned: the `DocumentFormat.OpenXml` package version in the
`.csproj`, and exact versions in each `requirements.txt`.

## LibreOffice: formulas recalculated

`libreoffice/check.py <fixtures folder>` converts every fixture to CSV in a
headless LibreOffice whose profile always recalculates on load, and checks that
every formula cell (the SUBTOTALs of group rows and the Grand Total row,
formulas returned from `cell`) computes the value the file caches, and that
plain numbers are unchanged. A canary file with a wrong cached value runs
first; if it comes back unchanged, the recalculation setting didn't take
effect and the check stops. CI runs it as the `export-libreoffice` job, on the
fixtures artifact of `export-file-checks`. Locally it needs `soffice` on the
PATH (or LibreOffice.app on macOS).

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
PivotTable was checked at all.

CI runs it in the `export-libreoffice` job, which installs
`libreoffice-script-provider-python` for the macro. Locally:

```sh
python3 test/xlsx-check/libreoffice/pivots.py /tmp/export-fixtures
# soffice elsewhere, and each table printed as LibreOffice lays it out:
SOFFICE=/path/to/soffice PIVOT_PRINT=1 python3 test/xlsx-check/libreoffice/pivots.py /tmp/export-fixtures
```

No Excel runs in CI. A file Excel would repair can pass every check here, so
a change to the PivotTable parts (`src/utils/xlsx/pivot.ts`) also needs the
files opened in Excel by hand.
