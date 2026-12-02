"""Loading the fixtures and the helpers both reader tests share.

A fixture is a folder with one .xlsx file and an expected.json that says what
a reader must find in it (see ../README.md for the shape).
"""

import datetime
import json
import math
import os
import re

ESCAPE = re.compile(r"_x([0-9A-Fa-f]{4})_")

# a date and time read back may differ from the expected text by rounding
DATE_TOLERANCE = datetime.timedelta(milliseconds=1)


def fixture_folders(root):
    """The fixture folders under root: each has an expected.json."""
    if not os.path.isdir(root):
        return []
    return sorted(
        name
        for name in os.listdir(root)
        if os.path.isfile(os.path.join(root, name, "expected.json"))
    )


def load_expected(root, name):
    folder = os.path.join(root, name)
    with open(os.path.join(folder, "expected.json"), encoding="utf-8") as source:
        expected = json.load(source)
    return os.path.join(folder, expected["file"]), expected


def decode_escapes(text):
    """Decodes SpreadsheetML's _xHHHH_ escapes, once, left to right.

    `_x005F_` stands for `_`, so `_x005F_x0041_` is the text `_x0041_`.
    """
    return ESCAPE.sub(lambda match: chr(int(match.group(1), 16)), text)


def split_ref(ref):
    """'AB12' -> (12, 28): the 1-based row and column."""
    match = re.fullmatch(r"([A-Z]+)(\d+)", ref)
    if not match:
        raise ValueError("Not a cell reference: " + ref)
    column = 0
    for char in match.group(1):
        column = column * 26 + ord(char) - 64
    return int(match.group(2)), column


def column_letters(column):
    """28 -> 'AB' (1-based)."""
    letters = ""
    while column > 0:
        column, rest = divmod(column - 1, 26)
        letters = chr(65 + rest) + letters
    return letters


def expected_datetime(cell):
    """The date and time a date cell shows, from expected.json."""
    return datetime.datetime.fromisoformat(cell["date"])


def same_number(got, expected):
    if isinstance(got, bool) or not isinstance(got, (int, float)):
        return False
    if isinstance(expected, float) and math.isnan(expected):
        return False
    return got == expected


def compare_date(where, got, cell, problems):
    """Compares a date value a reader returned (datetime, date, time or
    timedelta) with an expected date cell."""
    want = expected_datetime(cell)
    serial = cell["value"]
    if isinstance(got, datetime.datetime):
        if abs(got - want) > DATE_TOLERANCE:
            problems.append(f"{where}: date {got.isoformat()}, expected {cell['date']}")
    elif isinstance(got, datetime.date):
        # a reader may return a plain date for a midnight value
        if got != want.date() or want.time() != datetime.time(0):
            problems.append(f"{where}: date {got.isoformat()}, expected {cell['date']}")
    elif isinstance(got, datetime.time):
        # a time of day: a serial below 1
        got_ms = ((got.hour * 60 + got.minute) * 60 + got.second) * 1000 + got.microsecond / 1000
        want_ms = serial * 86400000
        if serial >= 1 or abs(got_ms - want_ms) > 1:
            problems.append(f"{where}: time {got.isoformat()}, expected serial {serial}")
    elif isinstance(got, datetime.timedelta):
        # a duration format ([h]:mm:ss)
        if abs(got.total_seconds() - serial * 86400) > 0.001:
            problems.append(f"{where}: duration {got}, expected serial {serial}")
    else:
        problems.append(f"{where}: {type(got).__name__} {got!r}, expected the date {cell['date']}")


def fail_if(problems, path):
    if problems:
        shown = "\n  ".join(problems[:40])
        more = f"\n  ... and {len(problems) - 40} more" if len(problems) > 40 else ""
        raise AssertionError(f"{path}: {len(problems)} problems\n  {shown}{more}")
