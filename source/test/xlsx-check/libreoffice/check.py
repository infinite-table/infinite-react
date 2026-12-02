"""Recalculates every export fixture in LibreOffice and checks the formulas.

Each fixture's sheets are converted to CSV by a headless LibreOffice that
always recalculates on load. Every formula cell (SUBTOTAL on group rows and
the Grand Total row, formulas returned from the `cell` callback) must then
show the value the file has cached for it, and every plain number must be
unchanged. A canary file with wrong cached values runs first and proves that
the recalculation setting took effect.

Usage: python check.py <fixtures folder>
"""

import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

# always recalculate on load: the default keeps non-zero cached values
REGISTRY = """<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="ODFRecalcMode" oor:op="fuse"><value>0</value></prop></item>
</oor:items>
"""

# separator, quote, UTF-8, first line, (format), language, quoted as text,
# detect numbers, save as shown (false: raw values), formulas, trim, all sheets
CSV_FILTER = "csv:Text - txt - csv (StarCalc):44,34,76,1,,1033,false,true,false,false,false,-1"

CELL_REF = re.compile(r"^([A-Z]+)(\d+)$")


def column_index(letters):
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def soffice():
    for name in ("soffice", "libreoffice"):
        path = shutil.which(name)
        if path:
            return path
    mac = "/Applications/LibreOffice.app/Contents/MacOS/soffice"
    if os.path.exists(mac):
        return mac
    sys.exit("LibreOffice (soffice) was not found")


def make_profile(root):
    user = Path(root) / "lo-profile" / "user"
    user.mkdir(parents=True, exist_ok=True)
    (user / "registrymodifications.xcu").write_text(REGISTRY, encoding="utf-8")
    return (Path(root) / "lo-profile").as_uri()


def make_canary(path):
    """A1 = 1, A2 = 2, A3 = SUM(A1:A2) cached as 999."""
    ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    pkg = "http://schemas.openxmlformats.org/package/2006/relationships"
    parts = {
        "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        "_rels/.rels": f'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="{pkg}"><Relationship Id="rId1" Type="{rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        "xl/workbook.xml": f'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="Canary" sheetId="1" r:id="rId1"/></sheets></workbook>',
        "xl/_rels/workbook.xml.rels": f'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="{pkg}"><Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": f'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="{ns}"><sheetData><row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row><row r="3"><c r="A3"><f>SUM(A1:A2)</f><v>999</v></c></row></sheetData></worksheet>',
    }
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, text in parts.items():
            z.writestr(name, text)


def convert(binary, profile, xlsx, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            binary,
            f"-env:UserInstallation={profile}",
            "--headless",
            "--norestore",
            "--convert-to",
            CSV_FILTER,
            "--outdir",
            str(out_dir),
            str(xlsx),
        ],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        timeout=180,
    )


def sheet_csv(out_dir, stem, sheet_name, sheet_count):
    """The CSV of one sheet: <stem>-<sheet>.csv, or <stem>.csv for one sheet
    with older versions."""
    candidates = [out_dir / f"{stem}-{sheet_name}.csv"]
    if sheet_count == 1:
        candidates.append(out_dir / f"{stem}.csv")
    for candidate in candidates:
        if candidate.exists():
            with candidate.open(encoding="utf-8-sig", newline="") as f:
                return list(csv.reader(f))
    return None


def read_cell(rows, ref):
    m = CELL_REF.match(ref)
    r, c = int(m.group(2)) - 1, column_index(m.group(1))
    if r >= len(rows) or c >= len(rows[r]):
        return ""
    return rows[r][c]


def same_number(text, expected):
    try:
        value = float(text)
    except ValueError:
        return False
    if expected == 0:
        return abs(value) < 1e-9
    return abs(value - expected) <= 1e-9 * max(abs(value), abs(expected))


def main():
    if len(sys.argv) < 2:
        sys.exit("usage: python check.py <fixtures folder>")
    fixtures = Path(sys.argv[1])
    binary = soffice()
    problems = []
    checked_formulas = 0
    checked_files = 0
    converted_files = 0
    expected_formulas = 0

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        profile = make_profile(tmp)

        # the canary first: proves recalculation on load is on
        canary = tmp / "canary.xlsx"
        make_canary(canary)
        convert(binary, profile, canary, tmp / "canary-out")
        rows = sheet_csv(tmp / "canary-out", "canary", "Canary", 1)
        if rows is None or not same_number(read_cell(rows, "A3"), 3):
            sys.exit(
                "canary failed: LibreOffice did not recalculate on load "
                f"(A3 = {rows and read_cell(rows, 'A3')!r}, expected 3)"
            )
        print("canary ok: formulas are recalculated on load")

        files = sorted(fixtures.rglob("*.xlsx"))
        if not files:
            sys.exit(f"no .xlsx fixture found under {fixtures}")
        for xlsx in files:
            # <name>/<name>.xlsx with expected.json beside it, or
            # <name>.xlsx with <name>.expected.json
            expected_file = xlsx.parent / "expected.json"
            if not expected_file.exists():
                expected_file = xlsx.parent / (xlsx.stem + ".expected.json")
            if not expected_file.exists():
                continue
            checked_files += 1
            expected = json.loads(expected_file.read_text(encoding="utf-8"))
            sheets = expected.get("sheets", [])
            expected_formulas += sum(
                1
                for sheet in sheets
                for cell in sheet.get("cells", {}).values()
                if cell.get("formula") and cell.get("type") == "number"
            )
            # only files with formulas: the values of the others are read by
            # the openpyxl and calamine checks, and the limit fixtures (tens
            # of thousands of styles or links) are slow to convert
            has_formulas = any(
                cell.get("formula")
                for sheet in sheets
                for cell in sheet.get("cells", {}).values()
            )
            if not has_formulas:
                continue
            converted_files += 1
            out_dir = tmp / "out" / xlsx.stem
            try:
                convert(binary, profile, xlsx, out_dir)
            except subprocess.CalledProcessError as error:
                problems.append(f"{xlsx.name}: conversion failed: {error.output!r}")
                continue
            except subprocess.TimeoutExpired:
                problems.append(f"{xlsx.name}: the conversion timed out")
                continue
            for sheet in sheets:
                rows = sheet_csv(out_dir, xlsx.stem, sheet["name"], len(sheets))
                if rows is None:
                    problems.append(f"{xlsx.name} [{sheet['name']}]: no CSV was written")
                    continue
                for ref, cell in sheet.get("cells", {}).items():
                    if cell.get("type") != "number":
                        continue
                    value = cell.get("value")
                    if not isinstance(value, (int, float)):
                        continue
                    shown = read_cell(rows, ref)
                    if not same_number(shown, float(value)):
                        what = f"={cell['formula']}" if cell.get("formula") else "value"
                        problems.append(
                            f"{xlsx.name} [{sheet['name']}] {ref} {what}: "
                            f"LibreOffice computed {shown!r}, the file caches {value!r}"
                        )
                    elif cell.get("formula"):
                        checked_formulas += 1

    if expected_formulas and not checked_formulas and not problems:
        problems.append("the fixtures have formulas, but none was checked")
    if problems:
        print("\n".join(problems))
        sys.exit(f"{len(problems)} problem(s)")
    print(
        f"ok: {converted_files} of {checked_files} files have formulas; "
        f"{checked_formulas} of {expected_formulas} formulas recalculated to "
        "their cached values"
    )


if __name__ == "__main__":
    main()
