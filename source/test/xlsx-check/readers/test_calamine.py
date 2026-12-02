"""Reads each fixture's values again with calamine (Rust, via python-calamine).

A second, stricter parser: values only. calamine decodes `_xHHHH_` escapes
itself, and returns the cached value of a formula cell.

For a character XML 1.0 doesn't allow (a lone surrogate, U+FFFE, U+FFFF) the
file holds an escape, `_xD800_`, and calamine differs from Excel: the pinned
version leaves such an escape as it is, and later versions give U+FFFD for a
lone surrogate (a Rust string can't hold one). The test accepts those two
forms, for those characters only.
"""

import re

from python_calamine import CalamineWorkbook

from fixture_files import (
    column_letters,
    compare_date,
    fail_if,
    load_expected,
    same_number,
    split_ref,
)


LONE_SURROGATE = re.compile("[\ud800-\udfff]")
NOT_XML = re.compile("[\ud800-\udfff\ufffe\uffff]")


def accepted_texts(text):
    """The text, and the forms calamine gives for the characters XML forbids."""
    # json.load has already joined surrogate pairs into one character
    return {
        text,
        LONE_SURROGATE.sub("\ufffd", text),
        NOT_XML.sub(lambda match: "_x%04X_" % ord(match.group()), text),
    }


def check_sheet(rows, sheet, problems):
    name = sheet["name"]
    cells = sheet["cells"]

    def value_at(row, column):
        if row - 1 < len(rows) and column - 1 < len(rows[row - 1]):
            return rows[row - 1][column - 1]
        return None

    for ref, want in cells.items():
        where = f"{name}!{ref}"
        value = value_at(*split_ref(ref))
        kind = want["type"]
        if kind == "text":
            if not isinstance(value, str) or value not in accepted_texts(want["value"]):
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

    # no value the expected file doesn't list
    for r, row in enumerate(rows, start=1):
        for c, value in enumerate(row, start=1):
            ref = f"{column_letters(c)}{r}"
            if value not in (None, "") and ref not in cells:
                problems.append(f"{name}!{ref}: unexpected value {value!r}")


def test_calamine_reads_the_values(fixtures_dir, fixture_name):
    path, expected = load_expected(fixtures_dir, fixture_name)
    problems = []
    workbook = CalamineWorkbook.from_path(path)
    names = [sheet["name"] for sheet in expected["sheets"]]
    if workbook.sheet_names != names:
        problems.append(f"sheet names {workbook.sheet_names}, expected {names}")
    else:
        for index, sheet in enumerate(expected["sheets"]):
            rows = workbook.get_sheet_by_index(index).to_python(skip_empty_area=False)
            check_sheet(rows, sheet, problems)
    fail_if(problems, path)
