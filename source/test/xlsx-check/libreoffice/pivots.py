"""Opens every export fixture that has a native PivotTable in LibreOffice and
compares the table LibreOffice builds with the values the fixture expects.

The files hold no pivot data: the cache has no records and the table has
placeholder items, so every number LibreOffice shows was computed by
LibreOffice from the Data sheet. `expected.json` lists, under `pivots`, the
value of every combination of row keys and column keys (subtotals and grand
totals included), taken from the grid itself. For each result cell of the
table LibreOffice says which row items and column items it stands for
(XDataPilotTable2.getPositionData), so the keys don't depend on how the table
is laid out. Two things do:
- the data field of a cell is taken from its column (the data fields repeat
  under every column key, in order) and confirmed by the header above it;
  getPositionData's own DataFieldIndex isn't usable;
- on a subtotal row LibreOffice names the inner row fields with an empty
  item, which is also how it names a blank key. Such a cell is accepted when
  it equals the subtotal or the blank key's value.

Checked per table:
- it exists, on the expected sheet, and reads the expected source sheet;
- every value LibreOffice shows equals the expected one;
- every expected innermost value (all row keys, all column keys) is shown,
  unless it is 0 or empty: a pivot table has no cell where every source cell
  is blank;
- the grand total row and column are there or not, as the file says;
- for a field whose items the file lists (`items` in expected.json): the
  collapsed items are the ones LibreOffice has collapsed, and the first row
  field shows its items in the file's order. The values under a collapsed
  item aren't shown, and aren't asked for.

The comparison runs inside LibreOffice, as a Python macro: this script copies
itself into a fresh profile's Scripts/python folder, starts a headless
LibreOffice on the macro (`run_in_office`) and waits for the report it
writes. Any Python can start it; LibreOffice needs its Python scripting
(the libreoffice-script-provider-python package on Debian / Ubuntu; built in
on macOS and Windows).

Usage: python pivots.py <fixtures folder>
SOFFICE names the soffice binary when it isn't on the PATH. With
PIVOT_PRINT=1 each table is also printed as LibreOffice lays it out.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

# com.sun.star.sheet.DataPilotOutputRangeType / DataPilotTablePositionType
RANGE_WHOLE = 0
RANGE_RESULT = 2
POSITION_RESULT = 1
EMPTY_ITEMS = ("", "(empty)")
MACRO = "vnd.sun.star.script:pivots.py$run_in_office?language=Python&location=user"


def soffice():
    named = os.environ.get("SOFFICE")
    if named:
        return named
    for name in ("soffice", "libreoffice"):
        path = shutil.which(name)
        if path:
            return path
    mac = "/Applications/LibreOffice.app/Contents/MacOS/soffice"
    if os.path.exists(mac):
        return mac
    sys.exit("LibreOffice (soffice) was not found")


def same_number(value, expected):
    if expected == 0:
        return abs(value) < 1e-9
    return abs(value - expected) <= 1e-9 * max(abs(value), abs(expected))


def item_matches(shown, key):
    """An item as LibreOffice names it against a key of the grid."""
    if key is None or key == "":
        return shown in EMPTY_ITEMS
    if isinstance(key, bool):
        return shown.upper() == ("TRUE" if key else "FALSE")
    if isinstance(key, (int, float)):
        try:
            return same_number(float(shown), float(key))
        except ValueError:
            return False
    return shown == str(key)


def find_expected(expected_values, rows, columns, data):
    for entry in expected_values:
        if entry["data"] != data:
            continue
        if len(entry["rows"]) != len(rows) or len(entry["columns"]) != len(columns):
            continue
        if all(item_matches(s, k) for s, k in zip(rows, entry["rows"])) and all(
            item_matches(s, k) for s, k in zip(columns, entry["columns"])
        ):
            return entry
    return None


def readings(path):
    """The key paths a list of item names can stand for: itself, and itself
    without its trailing empty items (a subtotal)."""
    result = [path]
    while path and path[-1] == "":
        path = path[:-1]
        result.append(path)
    return result


def read_table(sheet, sheet_index, table, data_fields):
    """The result cells of a pivot table: (filters by field name, data field
    index, value). Appends to `problems` when a column's header doesn't name
    its data field."""
    from com.sun.star.table import CellAddress

    cells = []
    problems = []
    whole = table.getOutputRangeByType(RANGE_WHOLE)
    area = table.getOutputRangeByType(RANGE_RESULT)
    count = len(data_fields)
    for column in range(area.StartColumn, area.EndColumn + 1):
        data = (column - area.StartColumn) % count
        if count > 1:
            header = ""
            for row in range(area.StartRow - 1, whole.StartRow - 1, -1):
                header = sheet.getCellByPosition(column, row).getString()
                if header:
                    break
            if data_fields[data]["name"] not in header:
                problems.append(
                    f"column {column + 1} is headed {header!r}, expected the "
                    f"data field {data_fields[data]['name']!r}"
                )
                continue
        for row in range(area.StartRow, area.EndRow + 1):
            position = table.getPositionData(CellAddress(sheet_index, column, row))
            if position.PositionType != POSITION_RESULT:
                continue
            cell = sheet.getCellByPosition(column, row)
            # com.sun.star.table.CellContentType: EMPTY has the value "EMPTY"
            if cell.getType().value == "EMPTY":
                continue
            filters = {}
            for item in position.PositionData.FieldFilters:
                filters[item.FieldName] = item.MatchValueName
            cells.append((filters, data, cell.getValue(), row))
    return cells, problems


def collapsed_items(table, field_name):
    """The names of the items LibreOffice has collapsed in a field, or None
    when the table has no such field."""
    fields = table.getDataPilotFields()
    for index in range(fields.getCount()):
        field = fields.getByIndex(index)
        if field.getName() != field_name:
            continue
        items = field.getItems()
        return [
            items.getByIndex(i).getName()
            for i in range(items.getCount())
            if not items.getByIndex(i).ShowDetail
        ]
    return None


def table_lines(sheet, table):
    lines = []
    area = table.getOutputRangeByType(RANGE_WHOLE)
    for row in range(area.StartRow, area.EndRow + 1):
        line = []
        for column in range(area.StartColumn, area.EndColumn + 1):
            line.append(sheet.getCellByPosition(column, row).getString())
        lines.append("    " + " | ".join(line))
    return lines


def check_file(desktop, xlsx, expected, problems, printed):
    """Returns the number of values compared."""
    from com.sun.star.beans import PropertyValue

    hidden = PropertyValue()
    hidden.Name = "Hidden"
    hidden.Value = True
    document = desktop.loadComponentFromURL(xlsx.as_uri(), "_blank", 0, (hidden,))
    if document is None:
        problems.append(f"{xlsx.name}: LibreOffice could not open the file")
        return 0
    compared = 0
    try:
        sheets = document.getSheets()
        for pivot in expected["pivots"]:
            where = f"{xlsx.name} [{pivot['sheet']}]"
            if not sheets.hasByName(pivot["sheet"]):
                problems.append(f"{where}: no such sheet")
                continue
            sheet = sheets.getByName(pivot["sheet"])
            sheet_index = sheet.getRangeAddress().Sheet
            tables = sheet.getDataPilotTables()
            if tables.getCount() != 1:
                problems.append(
                    f"{where}: {tables.getCount()} pivot tables, expected 1"
                )
                continue
            table = tables.getByIndex(0)
            source = table.getSourceRange()
            source_sheet = sheets.getByIndex(source.Sheet).getName()
            if source_sheet != pivot["source"]:
                problems.append(
                    f"{where}: reads sheet {source_sheet!r}, expected {pivot['source']!r}"
                )
            if os.environ.get("PIVOT_PRINT"):
                printed.append(f"  {where}")
                printed.extend(table_lines(sheet, table))

            row_fields = pivot["rowFields"]
            column_fields = pivot["columnFields"]
            found = set()
            saw_total_row = False
            saw_total_column = False
            cells, layout_problems = read_table(
                sheet, sheet_index, table, pivot["dataFields"]
            )
            problems.extend(f"{where}: {problem}" for problem in layout_problems)
            listed = pivot.get("items") or {}
            first_field_order = []
            for filters, data, value, _row in sorted(cells, key=lambda c: c[3]):
                top = filters.get(row_fields[0]) if row_fields else None
                if top is not None and top not in first_field_order:
                    first_field_order.append(top)
            for filters, data, value, _row in cells:
                unknown = [f for f in filters if f not in row_fields + column_fields]
                if unknown:
                    problems.append(f"{where}: a value is filtered by {unknown}")
                    continue
                # the filters of an axis are a prefix of its fields
                rows = [filters[f] for f in row_fields if f in filters]
                columns = [filters[f] for f in column_fields if f in filters]
                if row_fields and not rows:
                    saw_total_row = True
                if column_fields and not columns:
                    saw_total_column = True
                entries = [
                    entry
                    for row_path in readings(rows)
                    for column_path in readings(columns)
                    for entry in [
                        find_expected(pivot["values"], row_path, column_path, data)
                    ]
                    if entry is not None
                ]
                label = (
                    f"rows {rows} columns {columns} "
                    f"{pivot['dataFields'][data]['name']!r}"
                )
                if not entries:
                    problems.append(
                        f"{where}: LibreOffice shows {value!r} for {label}, "
                        "which the grid has no value for"
                    )
                    continue
                equal = [e for e in entries if same_number(value, e["value"])]
                if not equal:
                    problems.append(
                        f"{where}: {label}: LibreOffice computed {value!r}, "
                        f"the grid shows {entries[0]['value']!r}"
                    )
                    continue
                compared += 1
                found.add(id(equal[0]))
            for entry in pivot["values"]:
                innermost = len(entry["rows"]) == len(row_fields) and len(
                    entry["columns"]
                ) == len(column_fields)
                # a combination with only blank source cells has no cell in
                # a pivot table; the grid shows 0 or nothing there
                blank = entry["value"] in (0, None)
                # the rows under a collapsed item aren't shown
                under_collapsed = any(
                    any(
                        item_matches(str(collapsed), key) or collapsed == key
                        for collapsed in listed.get(row_fields[level], {}).get(
                            "collapsed", []
                        )
                    )
                    for level, key in enumerate(entry["rows"][:-1])
                )
                if (
                    innermost
                    and id(entry) not in found
                    and not blank
                    and not under_collapsed
                ):
                    problems.append(
                        f"{where}: no cell for rows {entry['rows']} columns "
                        f"{entry['columns']} "
                        f"{pivot['dataFields'][entry['data']]['name']!r} "
                        f"(the grid shows {entry['value']!r})"
                    )
            for field_name, info in listed.items():
                shown_collapsed = collapsed_items(table, field_name)
                if shown_collapsed is None:
                    problems.append(f"{where}: no field {field_name!r} in the table")
                    continue
                want = info.get("collapsed", [])
                wrong = [
                    name
                    for name in shown_collapsed
                    if not any(item_matches(name, key) for key in want)
                ] + [
                    key
                    for key in want
                    if not any(item_matches(name, key) for name in shown_collapsed)
                ]
                if wrong:
                    problems.append(
                        f"{where}: field {field_name!r}: LibreOffice has "
                        f"{shown_collapsed} collapsed, the file {want}"
                    )
                else:
                    compared += len(want)
                if row_fields and field_name == row_fields[0]:
                    order = info.get("order", [])
                    in_order = len(first_field_order) == len(order) and all(
                        item_matches(shown, key)
                        for shown, key in zip(first_field_order, order)
                    )
                    if not in_order:
                        problems.append(
                            f"{where}: field {field_name!r}: LibreOffice lists "
                            f"{first_field_order}, the file {order}"
                        )
            if row_fields and saw_total_row != pivot["grandTotalRow"]:
                problems.append(
                    f"{where}: the grand total row is "
                    f"{'shown' if saw_total_row else 'missing'}"
                )
            if column_fields and saw_total_column != pivot["grandTotalColumn"]:
                problems.append(
                    f"{where}: the grand total column is "
                    f"{'shown' if saw_total_column else 'missing'}"
                )
    finally:
        document.close(True)
    return compared


def check_fixtures(desktop, fixtures):
    problems = []
    printed = []
    files = 0
    tables = 0
    compared = 0
    for xlsx in sorted(fixtures.rglob("*.xlsx")):
        expected_file = xlsx.parent / "expected.json"
        if not expected_file.exists():
            expected_file = xlsx.parent / (xlsx.stem + ".expected.json")
        if not expected_file.exists():
            continue
        expected = json.loads(expected_file.read_text(encoding="utf-8"))
        if not expected.get("pivots"):
            continue
        files += 1
        tables += len(expected["pivots"])
        try:
            compared += check_file(desktop, xlsx, expected, problems, printed)
        except Exception as error:
            problems.append(f"{xlsx.name}: {type(error).__name__}: {error}")
    if not files:
        problems.append("no fixture with a PivotTable was found")
    elif not compared and not problems:
        problems.append("the fixtures have PivotTables, but no value was compared")
    return {
        "problems": problems,
        "printed": printed,
        "files": files,
        "tables": tables,
        "compared": compared,
    }


def run_in_office(*_args):
    """The macro LibreOffice runs: checks the fixtures of PIVOT_FIXTURES and
    writes the report to PIVOT_REPORT."""
    report_file = Path(os.environ["PIVOT_REPORT"])
    try:
        desktop = XSCRIPTCONTEXT.getDesktop()  # noqa: F821 (set by LibreOffice)
        report = check_fixtures(desktop, Path(os.environ["PIVOT_FIXTURES"]))
    except Exception as error:
        report = {"problems": [f"the macro failed: {type(error).__name__}: {error}"]}
    partial = report_file.with_suffix(".partial")
    partial.write_text(json.dumps(report), encoding="utf-8")
    partial.replace(report_file)


g_exportedScripts = (run_in_office,)


def main():
    if len(sys.argv) < 2:
        sys.exit("usage: python pivots.py <fixtures folder>")
    fixtures = Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp).resolve()
        scripts = tmp / "profile" / "user" / "Scripts" / "python"
        scripts.mkdir(parents=True)
        shutil.copy(Path(__file__).resolve(), scripts / "pivots.py")
        report_file = tmp / "report.json"
        process = subprocess.Popen(
            [
                soffice(),
                f"-env:UserInstallation={(tmp / 'profile').as_uri()}",
                "--headless",
                "--norestore",
                "--nologo",
                MACRO,
            ],
            env={
                **os.environ,
                "PIVOT_FIXTURES": str(fixtures),
                "PIVOT_REPORT": str(report_file),
            },
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
        )
        deadline = time.time() + 900
        while not report_file.exists():
            if process.poll() is not None:
                break
            if time.time() > deadline:
                break
            time.sleep(0.5)
        # LibreOffice stays open after a macro: stop it once the report is there
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=30)
            except subprocess.TimeoutExpired:
                process.kill()
        output = process.stdout.read().decode("utf-8", "replace").strip()
        if not report_file.exists():
            sys.exit(
                "LibreOffice wrote no report: the macro did not run "
                "(is its Python scripting installed?)"
                + (f"\n{output}" if output else "")
            )
        report = json.loads(report_file.read_text(encoding="utf-8"))

    for line in report.get("printed", []):
        print(line)
    problems = report["problems"]
    if problems:
        print("\n".join(problems))
        sys.exit(f"{len(problems)} problem(s)")
    print(
        f"ok: LibreOffice built {report['tables']} PivotTable(s) in "
        f"{report['files']} file(s); {report['compared']} value(s) equal "
        "the grid's"
    )


if __name__ == "__main__":
    main()
