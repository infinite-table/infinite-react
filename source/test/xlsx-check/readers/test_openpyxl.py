"""Reads each fixture with openpyxl and compares it with its expected.json.

openpyxl reads the cached value of a formula cell and never recalculates, so
a formula is checked by its text only.

Strings: openpyxl leaves `_xHHHH_` escapes in inline strings as written, but
in shared strings (and in rich-text mode) it deletes every `x005F_`, which
loses text: `_x005F_x0041_` (the text `_x0041_`) comes back as the escape of
"A", and `_x005F_x005F_` (the text `_x005F_`) as "_". The test reads shared
strings as written instead, with openpyxl's own XML classes, and decodes the
escapes itself for both forms.
"""

import warnings

import openpyxl.reader.excel
import pytest
from openpyxl.cell.rich_text import CellRichText
from openpyxl.cell.text import Text
from openpyxl.reader.excel import ExcelReader
from openpyxl.styles.numbers import BUILTIN_FORMATS
from openpyxl.xml.constants import SHEET_MAIN_NS
from openpyxl.xml.functions import iterparse

from fixture_files import (
    column_letters,
    compare_date,
    decode_escapes,
    fail_if,
    load_expected,
    same_number,
)


def read_string_table_as_written(xml_source):
    """openpyxl's read_string_table without its `x005F_` deletion."""
    strings = []
    tag = "{%s}si" % SHEET_MAIN_NS
    for _, node in iterparse(xml_source):
        if node.tag == tag:
            strings.append(Text.from_tree(node).content)
            node.clear()
    return strings


def read(path, data_only):
    """The workbook and its defined names, with the warnings openpyxl gave."""
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        reader = ExcelReader(path, read_only=False, data_only=data_only)
        reader.read()
    return reader.wb, reader.parser.defined_names, [str(w.message) for w in caught]


def text_of(value):
    if isinstance(value, CellRichText):
        return str(value)
    return value


def unquote_sheet(text):
    if text.startswith("'") and text.endswith("'"):
        return text[1:-1].replace("''", "'")
    return text


def truthy(value):
    return value in (True, 1, "1", "true")


def check_style(where, cell, want, problems):
    """Compares the parts of a cell's style that expected.json lists."""
    if "font" in want:
        font = cell.font
        got = {
            "bold": bool(font.b),
            "italic": bool(font.i),
            "underline": bool(font.u),
            "strike": bool(font.strike),
            "size": float(font.sz) if font.sz is not None else 11.0,
            "color": (font.color.rgb if font.color is not None and isinstance(font.color.rgb, str) else ""),
            "name": font.name or "",
        }
        for key, value in want["font"].items():
            if key in got and (float(value) if key == "size" else value) != got[key]:
                problems.append(f"{where}: font {key} {got[key]!r}, expected {value!r}")
    if "fill" in want:
        fill = cell.fill
        got = ""
        if fill is not None and fill.patternType == "solid" and isinstance(fill.fgColor.rgb, str):
            got = fill.fgColor.rgb
        if got != want["fill"]:
            problems.append(f"{where}: fill {got!r}, expected {want['fill']!r}")
    if "border" in want:
        for side, value in want["border"].items():
            edge = getattr(cell.border, side)
            got = ""
            if edge is not None and edge.style:
                color = edge.color.rgb if edge.color is not None and isinstance(edge.color.rgb, str) else "auto"
                got = f"{edge.style}:{color}" if edge.color is not None else f"{edge.style}:"
            if got != value:
                problems.append(f"{where}: border {side} {got!r}, expected {value!r}")
    if "alignment" in want:
        for key, value in want["alignment"].items():
            got = getattr(cell.alignment, key, None)
            if isinstance(got, bool) or value in ("0", "1", "true", "false"):
                same = truthy(got) == truthy(value)
            elif isinstance(got, (int, float)):
                same = float(got) == float(value)
            else:
                same = got == value
            if not same:
                problems.append(f"{where}: alignment {key} {got!r}, expected {value!r}")


def check_cell(where, value_cell, formula_cell, want, problems):
    value = text_of(value_cell.value)
    kind = want["type"]
    if isinstance(value, str):
        value = decode_escapes(value)

    if kind == "text":
        if not isinstance(value, str) or value != want["value"]:
            problems.append(f"{where}: {value!r}, expected the text {want['value']!r}")
    elif kind == "number":
        if not same_number(value, want["value"]):
            problems.append(f"{where}: {value!r}, expected the number {want['value']!r}")
    elif kind == "boolean":
        if value is not want["value"]:
            problems.append(f"{where}: {value!r}, expected {want['value']!r}")
    elif kind == "date":
        compare_date(where, value, want, problems)
    elif kind == "empty":
        if value not in (None, ""):
            problems.append(f"{where}: {value!r}, expected no value")

    if "formula" in want:
        formula = text_of(formula_cell.value)
        if not isinstance(formula, str) or decode_escapes(formula) != "=" + want["formula"]:
            problems.append(f"{where}: formula {formula!r}, expected ={want['formula']}")
    elif isinstance(text_of(formula_cell.value), str) and formula_cell.data_type == "f":
        problems.append(f"{where}: unexpected formula {formula_cell.value!r}")

    # the format code; built-in ids by openpyxl's own table
    num_fmt_id = want["numFmtId"]
    if num_fmt_id >= 164:
        code = want["numberFormat"]
    else:
        code = BUILTIN_FORMATS.get(num_fmt_id, "General")
    if value_cell.number_format != code:
        problems.append(f"{where}: number format {value_cell.number_format!r}, expected {code!r}")

    if "style" in want:
        check_style(where, value_cell, want["style"], problems)


def check_sheet(ws, ws_formulas, index, sheet, defined_names, problems):
    name = sheet["name"]
    cells = sheet["cells"]

    for ref, want in cells.items():
        check_cell(f"{name}!{ref}", ws[ref], ws_formulas[ref], want, problems)

    # no value the expected file doesn't list
    for row in ws.iter_rows():
        for cell in row:
            value = text_of(cell.value)
            if value is not None and value != "" and cell.coordinate not in cells:
                problems.append(f"{name}!{cell.coordinate}: unexpected value {value!r}")

    merges = sorted(str(r) for r in ws.merged_cells.ranges)
    if merges != sorted(sheet["merges"]):
        problems.append(f"{name}: merges {merges}, expected {sorted(sheet['merges'])}")

    freeze = sheet["freeze"]
    pane = ws.sheet_view.pane
    if freeze:
        got = None
        if pane is not None:
            got = {
                "rows": int(pane.ySplit or 0),
                "columns": int(pane.xSplit or 0),
                "topLeftCell": pane.topLeftCell,
            }
        if got != freeze or pane.state != "frozen" or ws.freeze_panes != freeze["topLeftCell"]:
            problems.append(f"{name}: pane {got} ({pane.state if pane else None}), expected {freeze} frozen")
    elif pane is not None:
        problems.append(f"{name}: pane {pane.topLeftCell}, expected none")

    auto_filter = ws.auto_filter.ref or None
    if auto_filter != sheet["autoFilter"]:
        problems.append(f"{name}: autoFilter {auto_filter}, expected {sheet['autoFilter']}")

    # openpyxl keeps reserved names off the sheet: read them from the parser
    local = defined_names.by_sheet().get(index, {})
    database = local.get("_xlnm._FilterDatabase")
    got = database.value if database is not None else None
    if got != sheet["filterDatabase"]:
        problems.append(f"{name}: _xlnm._FilterDatabase {got!r}, expected {sheet['filterDatabase']!r}")
    if database is not None:
        if not database.hidden:
            problems.append(f"{name}: _xlnm._FilterDatabase is not hidden")
        target_sheet, _, target = database.value.rpartition("!")
        if unquote_sheet(target_sheet) != name or target.replace("$", "") != auto_filter:
            problems.append(f"{name}: _xlnm._FilterDatabase {database.value} is not the AutoFilter range {auto_filter}")

    outline_level_row = int(ws.sheet_format.outlineLevelRow or 0)
    if outline_level_row != sheet["outlineLevelRow"]:
        problems.append(f"{name}: outlineLevelRow {outline_level_row}, expected {sheet['outlineLevelRow']}")
    outline_pr = ws.sheet_properties.outlinePr
    summary_below = True if outline_pr is None or outline_pr.summaryBelow is None else bool(outline_pr.summaryBelow)
    if summary_below != sheet["summaryBelow"]:
        problems.append(f"{name}: summaryBelow {summary_below}, expected {sheet['summaryBelow']}")

    rows = sheet["rows"]
    for number, dims in ws.row_dimensions.items():
        got = {
            "outlineLevel": int(dims.outline_level or 0),
            "hidden": bool(dims.hidden),
            "collapsed": bool(dims.collapsed),
        }
        want = rows.get(str(number), {"outlineLevel": 0, "hidden": False, "collapsed": False})
        if got != want:
            problems.append(f"{name}: row {number} {got}, expected {want}")
    for number, want in rows.items():
        if int(number) not in ws.row_dimensions:
            problems.append(f"{name}: row {number} has no attributes, expected {want}")

    widths = {}
    for dims in ws.column_dimensions.values():
        if dims.width is None or dims.min is None:
            continue
        for column in range(dims.min, dims.max + 1):
            widths[str(column)] = dims.width
    for column, width in sheet["columnWidths"].items():
        got = widths.get(column)
        if got is None or got != pytest.approx(width, abs=1e-9):
            problems.append(f"{name}: column {column_letters(int(column))} width {got}, expected {width}")
    extra = sorted(set(widths) - set(sheet["columnWidths"]), key=int)
    if extra:
        problems.append(f"{name}: widths for columns {extra} that expected.json doesn't list")

    links = {}
    for row in ws.iter_rows():
        for cell in row:
            if cell.hyperlink is not None:
                links[cell.coordinate] = cell.hyperlink
    for want in sheet["hyperlinks"]:
        link = links.pop(want["ref"], None)
        if link is None:
            problems.append(f"{name}!{want['ref']}: no hyperlink, expected {want}")
            continue
        if link.target != want.get("target") or link.location != want.get("location"):
            problems.append(
                f"{name}!{want['ref']}: hyperlink target {link.target!r} location {link.location!r}, expected {want}"
            )
    for ref in links:
        problems.append(f"{name}!{ref}: unexpected hyperlink {links[ref].target!r}")


def test_openpyxl_reads_what_expected_json_says(fixtures_dir, fixture_name, monkeypatch):
    monkeypatch.setattr(openpyxl.reader.excel, "read_string_table", read_string_table_as_written)
    path, expected = load_expected(fixtures_dir, fixture_name)
    wb, defined_names, caught = read(path, data_only=True)
    wb_formulas, _, _ = read(path, data_only=False)
    problems = [f"openpyxl warned: {message}" for message in caught]

    names = [sheet["name"] for sheet in expected["sheets"]]
    if wb.sheetnames != names:
        problems.append(f"sheet names {wb.sheetnames}, expected {names}")
    else:
        for index, sheet in enumerate(expected["sheets"]):
            check_sheet(wb[sheet["name"]], wb_formulas[sheet["name"]], index, sheet, defined_names, problems)
    fail_if(problems, path)
