#!/usr/bin/env python3
"""Opens each export fixture in Google Sheets and compares it with expected.json.

    python check.py <fixtures folder> [--only <substring>] [--limit <n>]

Each .xlsx is uploaded through the Drive API, converted to a Google sheet,
read back through the Sheets API (values, formula text, number format types,
merges, frozen rows and columns) and deleted again.

Credentials, either of:
- keyless (what CI uses): GOOGLE_APPLICATION_CREDENTIALS names a credentials
  file, as the google-github-actions/auth action writes for a workload
  identity provider and a service account;
- the JSON key of a service account, in GOOGLE_SHEETS_SERVICE_ACCOUNT.
Without either the script prints a notice and exits 0.

GOOGLE_SHEETS_FOLDER_ID names the folder for the uploads: a shared drive (or
a folder in one) that the service account is a Content manager of. Service
accounts made since 2025 have no Drive storage of their own.

A fixture with a native PivotTable (`pivots` in expected.json) must come
back with a pivot table on the same sheet, over the same source sheet, with
the same row, column and value fields and functions, and every expected
innermost value among the numbers Google shows. The file holds no pivot
values, so those numbers are Google's own. For a field whose items the file
lists (`items`), the collapsed items must be the ones Google has collapsed;
the values under a collapsed item aren't shown, and aren't asked for.

The rows Google hides must be the rows the file hides (the rows of the
collapsed groups of an outline). The export writes no `collapsed` marker on
rows, since Google applies one on a nested group's row to the whole parent
group; Google then shows such a group as expanded, with its rows hidden. (Which cell shows which value
isn't checked: that would need Google's layout rules.)

Google Sheets recalculates formulas, so a formula cell's value is Google's
own result. Its day 1 is 1899-12-31 (Excel counts a 1900-02-29 that never
was), so a date before 1900-03-01 may come back one day later as a serial.
"""

import argparse
import json
import math
import os
import re
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "readers"))

from fixture_files import column_letters, fixture_folders, load_expected  # noqa: E402

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
SHEET_MIME = "application/vnd.google-apps.spreadsheet"
# the whole-Drive scope: with drive.file the upload can't name a folder the
# script didn't create. The service account only reaches what is shared with
# it, which is the one folder.
SCOPES = [
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/spreadsheets.readonly",
]
NAME_PREFIX = "infinite-export-check "
FIELDS = (
    "sheets(properties(sheetId,title,gridProperties(frozenRowCount,frozenColumnCount)),merges,"
    "data(startRow,startColumn,rowMetadata(hiddenByUser),rowData(values(effectiveValue,"
    "userEnteredValue,effectiveFormat(numberFormat),pivotTable))))"
)
DATE_TYPES = {"DATE", "TIME", "DATE_TIME"}
# a PivotTable's Count counts the non-blank cells, Count Numbers the numbers
SUMMARIZE = {
    "sum": "SUM",
    "count": "COUNTA",
    "countNums": "COUNT",
    "average": "AVERAGE",
    "max": "MAX",
    "min": "MIN",
}
# the Sheets API allows 60 reads a minute per user
READ_INTERVAL = 1.1
LONE_SURROGATE = re.compile("[\ud800-\udfff]")
# a range of one cell, which Google writes as the cell: B4:B4 -> B4
ONE_CELL_RANGE = re.compile(r"(?<![A-Za-z0-9_!.$])(\$?[A-Z]{1,3}\$?\d+):\1(?![A-Za-z0-9_])")
# functions whose result changes on every recalculation
VOLATILE = re.compile(r"\b(NOW|TODAY|RAND|RANDBETWEEN)\(")
A1_RANGE = re.compile(r"^\$?[A-Z]+\$?(\d+):\$?[A-Z]+\$?(\d+)$")


def with_retries(request):
    """Executes a Google API request, retrying rate limits and server errors."""
    from googleapiclient.errors import HttpError

    delay = 2.0
    for attempt in range(7):
        try:
            return request.execute()
        except HttpError as error:
            status = error.resp.status
            reason = str(error)
            retry = status in (429, 500, 502, 503, 504) or (
                status == 403 and ("rateLimitExceeded" in reason or "userRateLimitExceeded" in reason)
            )
            if not retry or attempt == 6:
                raise
            time.sleep(delay)
            delay = min(delay * 2, 60)


def grid_range_to_a1(grid):
    start_row = grid.get("startRowIndex", 0) + 1
    end_row = grid.get("endRowIndex", start_row)
    start_column = grid.get("startColumnIndex", 0) + 1
    end_column = grid.get("endColumnIndex", start_column)
    return f"{column_letters(start_column)}{start_row}:{column_letters(end_column)}{end_row}"


def sheet_cells(sheet):
    """ref -> CellData for every cell the Sheets API returned."""
    cells = {}
    for block in sheet.get("data", []):
        start_row = block.get("startRow", 0)
        start_column = block.get("startColumn", 0)
        for r, row in enumerate(block.get("rowData", []) or []):
            for c, value in enumerate(row.get("values", []) or []):
                if value:
                    cells[f"{column_letters(start_column + c + 1)}{start_row + r + 1}"] = value
    return cells


def hidden_rows(sheet):
    """The numbers of the rows Google has hidden in a sheet."""
    hidden = set()
    for block in sheet.get("data", []):
        start_row = block.get("startRow", 0)
        for r, meta in enumerate(block.get("rowMetadata", []) or []):
            if meta.get("hiddenByUser"):
                hidden.add(start_row + r + 1)
    return hidden


def same_item(value, key):
    """A pivot item as Google gives it (an ExtendedValue) against a key."""
    if "numberValue" in value:
        return isinstance(key, (int, float)) and not isinstance(key, bool) and math.isclose(
            value["numberValue"], key, rel_tol=1e-9, abs_tol=0
        )
    if "boolValue" in value:
        return value["boolValue"] is key
    return value.get("stringValue") == str(key)


def compare_pivot(pivot, cells, sheets, expected_sheets):
    """The differences between an expected PivotTable and the pivot table
    Google Sheets made of it."""
    where = pivot["sheet"]
    tables = [cell["pivotTable"] for cell in cells.values() if cell.get("pivotTable")]
    if len(tables) != 1:
        return [
            f"{where}: {len(tables)} pivot tables, expected 1 "
            "(the PivotTable was not imported as a pivot table)"
        ]
    table = tables[0]
    problems = []

    source = table.get("source", {})
    source_title = next(
        (
            sheet["properties"]["title"]
            for sheet in sheets
            if sheet["properties"].get("sheetId", 0) == source.get("sheetId", 0)
        ),
        None,
    )
    if source_title != pivot["source"]:
        problems.append(f"{where}: the pivot reads {source_title!r}, expected {pivot['source']!r}")
    want_source = next(
        (sheet for sheet in expected_sheets if sheet["name"] == pivot["source"]), None
    )
    first_column = source.get("startColumnIndex", 0)
    header_row = source.get("startRowIndex", 0) + 1

    def field_name(group):
        column = first_column + group.get("sourceColumnOffset", 0) + 1
        cell = (want_source or {}).get("cells", {}).get(f"{column_letters(column)}{header_row}")
        return cell["value"] if cell else None

    rows = [field_name(group) for group in table.get("rows", [])]
    if rows != pivot["rowFields"]:
        problems.append(f"{where}: row fields {rows}, expected {pivot['rowFields']}")
    columns = [field_name(group) for group in table.get("columns", [])]
    if columns != pivot["columnFields"]:
        problems.append(f"{where}: column fields {columns}, expected {pivot['columnFields']}")
    values = [(field_name(value), value.get("summarizeFunction")) for value in table.get("values", [])]
    want_values = [(field["field"], SUMMARIZE[field["function"]]) for field in pivot["dataFields"]]
    if values != want_values:
        problems.append(f"{where}: value fields {values}, expected {want_values}")

    # the collapsed items of the fields the file lists
    listed = pivot.get("items") or {}
    for group in table.get("rows", []):
        info = listed.get(field_name(group))
        if info is None:
            continue
        want = info.get("collapsed", [])
        got = [
            meta.get("value", {})
            for meta in group.get("valueMetadata", [])
            if meta.get("collapsed")
        ]
        if len(got) != len(want) or not all(
            any(same_item(value, key) for value in got) for key in want
        ):
            problems.append(
                f"{where}: field {field_name(group)!r}: Google has {got} collapsed, "
                f"the file {want}"
            )

    def under_collapsed(entry):
        return any(
            key in listed.get(pivot["rowFields"][level], {}).get("collapsed", [])
            for level, key in enumerate(entry["rows"][:-1])
        )

    # every innermost value must be among the numbers shown (each shown
    # number is used once). 0 and empty are left out: a pivot table has no
    # value where every source cell is blank. So are the values under a
    # collapsed item.
    shown = [
        cell["effectiveValue"]["numberValue"]
        for cell in cells.values()
        if "numberValue" in cell.get("effectiveValue", {})
    ]
    for entry in pivot["values"]:
        innermost = len(entry["rows"]) == len(pivot["rowFields"]) and len(entry["columns"]) == len(
            pivot["columnFields"]
        )
        want = entry["value"]
        if not innermost or want in (0, None) or under_collapsed(entry):
            continue
        match = next(
            (i for i, got in enumerate(shown) if math.isclose(got, want, rel_tol=1e-9, abs_tol=0)),
            None,
        )
        if match is None:
            problems.append(
                f"{where}: no cell shows {want!r} (rows {entry['rows']}, columns "
                f"{entry['columns']}, {pivot['dataFields'][entry['data']]['name']!r})"
            )
        else:
            del shown[match]
    return problems


def compare(expected, spreadsheet):
    """The differences between expected.json and the converted sheet, and
    notes (number format patterns Google rewrote) that are not failures."""
    problems = []
    notes = []
    sheets = spreadsheet.get("sheets", [])
    titles = [sheet["properties"]["title"] for sheet in sheets]
    names = [sheet["name"] for sheet in expected["sheets"]]
    if titles != names:
        return [f"sheet names {titles}, expected {names}"], notes

    pivots = {pivot["sheet"]: pivot for pivot in expected.get("pivots", [])}
    for want_sheet, sheet in zip(expected["sheets"], sheets):
        name = want_sheet["name"]
        cells = sheet_cells(sheet)
        pivot = pivots.get(name)
        if pivot:
            problems.extend(compare_pivot(pivot, cells, sheets, expected["sheets"]))
        # a link to a place in the workbook: Google rewrites the cell
        internal_links = {
            link["ref"] for link in want_sheet.get("hyperlinks", []) if link.get("location")
        }
        for ref, want in want_sheet["cells"].items():
            where = f"{name}!{ref}"
            cell = cells.get(ref, {})
            value = cell.get("effectiveValue", {})
            number_format = cell.get("effectiveFormat", {}).get("numberFormat", {})
            kind = want["type"]
            formula_text = want.get("formula")
            if formula_text and (kind == "empty" or VOLATILE.search(formula_text)):
                # Google's own result: the file caches none, or it changes
                # with every recalculation
                kind = "recalculated"
            if kind == "text" and ref in internal_links:
                if value.get("stringValue") != want["value"]:
                    notes.append(f"{where}: an internal link, shown as {value.get('stringValue')!r}")
            elif kind == "text":
                # a lone surrogate comes back as U+FFFD or as "?"
                texts = (
                    want["value"],
                    LONE_SURROGATE.sub("\ufffd", want["value"]),
                    LONE_SURROGATE.sub("?", want["value"]),
                )
                if value.get("stringValue") not in texts:
                    problems.append(f"{where}: {value}, expected the text {want['value']!r}")
            elif kind == "number":
                got = value.get("numberValue")
                if got is None or not math.isclose(got, want["value"], rel_tol=1e-15, abs_tol=0):
                    problems.append(f"{where}: {value}, expected the number {want['value']!r}")
                if number_format.get("type") in DATE_TYPES:
                    problems.append(f"{where}: number format {number_format}, expected a number, not a date")
            elif kind == "boolean":
                if value.get("boolValue") is not want["value"]:
                    problems.append(f"{where}: {value}, expected {want['value']!r}")
            elif kind == "date":
                got = value.get("numberValue")
                serial = want["value"]
                allowed = [serial, serial + 1] if serial < 61 else [serial]
                if got is None or not any(abs(got - s) < 1e-8 for s in allowed):
                    problems.append(f"{where}: {value}, expected the date {want['date']} (serial {serial})")
                if number_format.get("type") not in DATE_TYPES:
                    problems.append(f"{where}: number format {number_format}, expected a date format")
            elif kind == "recalculated":
                pass
            elif kind == "empty":
                if value and value.get("stringValue", None) != "":
                    problems.append(f"{where}: {value}, expected no value")

            if "formula" in want:
                formula = cell.get("userEnteredValue", {}).get("formulaValue")
                if formula not in ("=" + want["formula"], "=" + ONE_CELL_RANGE.sub(r"\1", want["formula"])):
                    problems.append(f"{where}: formula {formula!r}, expected ={want['formula']}")
            if want["numFmtId"] >= 164 and kind in ("number", "date"):
                pattern = number_format.get("pattern")
                if pattern != want["numberFormat"]:
                    notes.append(f"{where}: format pattern {pattern!r}, the file has {want['numberFormat']!r}")

        has_pivot_table = any(cell.get("pivotTable") for cell in cells.values())
        for ref, cell in cells.items():
            if pivot or has_pivot_table:
                # the cells of a pivot table are Google's own
                break
            value = cell.get("effectiveValue")
            if value and value.get("stringValue", None) != "" and ref not in want_sheet["cells"]:
                problems.append(f"{name}!{ref}: unexpected value {value}")

        # the rows of the collapsed groups, and no other, are hidden
        if not (pivot or has_pivot_table):
            want_hidden = {
                int(r) for r, row in want_sheet.get("rows", {}).items() if row.get("hidden")
            }
            got_hidden = hidden_rows(sheet)
            if got_hidden != want_hidden:
                extra = sorted(got_hidden - want_hidden)[:12]
                missing = sorted(want_hidden - got_hidden)[:12]
                problems.append(
                    f"{name}: Google hides {len(got_hidden)} rows, the file "
                    f"{len(want_hidden)}"
                    + (f"; wrongly hidden: {extra}" if extra else "")
                    + (f"; wrongly shown: {missing}" if missing else "")
                )

        merges = sorted(grid_range_to_a1(grid) for grid in sheet.get("merges", []))
        want_merges = sorted(want_sheet["merges"])
        # Google drops a merge that reaches down into the header row of a
        # filter. The export only writes such a filter when it is asked to.
        filter_range = A1_RANGE.match(want_sheet.get("autoFilter") or "")
        if filter_range:
            header_row = int(filter_range.group(1))
            for merge in list(want_merges):
                rows = A1_RANGE.match(merge)
                crosses = rows and int(rows.group(1)) < header_row <= int(rows.group(2))
                if crosses and merge not in merges:
                    want_merges.remove(merge)
                    notes.append(f"{name}: the merge {merge} over the filter's header row was dropped")
        if merges != want_merges:
            problems.append(f"{name}: merges {merges}, expected {want_merges}")

        grid = sheet["properties"].get("gridProperties", {})
        frozen = {"rows": grid.get("frozenRowCount", 0), "columns": grid.get("frozenColumnCount", 0)}
        freeze = want_sheet["freeze"] or {"rows": 0, "columns": 0}
        if frozen != {"rows": freeze["rows"], "columns": freeze["columns"]}:
            problems.append(f"{name}: frozen {frozen}, expected {freeze}")
    return problems, notes


def remove_file(drive, file_id):
    """Deletes an uploaded copy. In a shared drive only a Manager may delete
    for good (Drive answers 404 or 403 to a Content manager), so the copy is
    then moved to the drive's trash, which Drive empties after 30 days."""
    from googleapiclient.errors import HttpError

    try:
        with_retries(drive.files().delete(fileId=file_id, supportsAllDrives=True))
    except HttpError as error:
        if error.resp.status not in (403, 404):
            raise
        with_retries(
            drive.files().update(fileId=file_id, body={"trashed": True}, supportsAllDrives=True)
        )


def delete_leftovers(drive):
    """Deletes copies an earlier run left behind (a run that was cancelled)."""
    query = f"name contains '{NAME_PREFIX.strip()}' and trashed = false"
    response = with_retries(
        drive.files().list(
            q=query,
            fields="files(id,name)",
            supportsAllDrives=True,
            includeItemsFromAllDrives=True,
            pageSize=1000,
        )
    )
    for item in response.get("files", []):
        remove_file(drive, item["id"])
        print(f"deleted the leftover {item['name']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("fixtures", help="the folder the export specs saved their fixtures in")
    parser.add_argument("--only", help="check only the fixtures whose name contains this text")
    parser.add_argument("--limit", type=int, help="check at most this many fixtures")
    args = parser.parse_args()

    credentials_json = os.environ.get("GOOGLE_SHEETS_SERVICE_ACCOUNT", "").strip()
    credentials_file = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if not credentials_json and not credentials_file:
        print(
            "Neither GOOGLE_APPLICATION_CREDENTIALS nor GOOGLE_SHEETS_SERVICE_ACCOUNT "
            "is set: skipping the Google Sheets check."
        )
        return 0

    names = [name for name in fixture_folders(args.fixtures) if not args.only or args.only in name]
    if args.limit is not None:
        names = names[: args.limit]
    if not names:
        print(f"No fixtures in {args.fixtures}", file=sys.stderr)
        return 2

    from google.oauth2 import service_account
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    if credentials_json:
        credentials = service_account.Credentials.from_service_account_info(
            json.loads(credentials_json), scopes=SCOPES
        )
    else:
        import google.auth

        credentials, _project = google.auth.default(scopes=SCOPES)
    drive = build("drive", "v3", credentials=credentials, cache_discovery=False)
    sheets = build("sheets", "v4", credentials=credentials, cache_discovery=False)
    folder = os.environ.get("GOOGLE_SHEETS_FOLDER_ID", "").strip()
    run = os.environ.get("GITHUB_RUN_ID", str(int(time.time())))

    delete_leftovers(drive)

    failed = []
    pivot_fixtures = 0
    pivot_passed = 0
    last_read = 0.0
    for name in names:
        path, expected = load_expected(args.fixtures, name)
        body = {"name": f"{NAME_PREFIX}{run} {name}", "mimeType": SHEET_MIME}
        if folder:
            body["parents"] = [folder]
        file_id = None
        try:
            created = with_retries(
                drive.files().create(
                    body=body,
                    media_body=MediaFileUpload(path, mimetype=XLSX_MIME, resumable=False),
                    fields="id",
                    supportsAllDrives=True,
                )
            )
            file_id = created["id"]
            wait = READ_INTERVAL - (time.monotonic() - last_read)
            if wait > 0:
                time.sleep(wait)
            last_read = time.monotonic()
            spreadsheet = with_retries(
                sheets.spreadsheets().get(spreadsheetId=file_id, includeGridData=True, fields=FIELDS)
            )
            problems, notes = compare(expected, spreadsheet)
            if expected.get("pivots"):
                pivot_fixtures += 1
                pivot_passed += 0 if problems else 1
        except Exception as error:  # an upload Google refuses is a finding too
            problems, notes = [f"{type(error).__name__}: {error}"], []
        finally:
            if file_id:
                remove_file(drive, file_id)

        if problems:
            failed.append(name)
            print(f"FAIL {name}")
            for problem in problems[:40]:
                print(f"  {problem}")
            if len(problems) > 40:
                print(f"  ... and {len(problems) - 40} more")
        else:
            print(f"ok   {name}")
        for note in notes[:10]:
            print(f"  note: {note}")

    print(f"{len(names) - len(failed)} of {len(names)} fixtures read back as expected")
    print(f"{pivot_passed} of {pivot_fixtures} fixtures with a PivotTable came back as a pivot table with the grid's values")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
