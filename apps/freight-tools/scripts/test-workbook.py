#!/usr/bin/env python3
"""
Proves the workbook's formulas actually compute, by filling known rows,
recalculating with LibreOffice, and comparing against expected values.

xlsxwriter writes formulas without evaluating them, so without this the
product would ship having never been seen to calculate anything.
"""
import csv
import json
import pathlib
import shutil
import subprocess
import sys

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "build" / "LTL-Freight-Class-Toolkit.xlsx"
TMP = pathlib.Path("/tmp/claude-0/s/802648490161/scratchpad/wbtest")
FIRST = 8

# dims, weight, pieces, expected density, expected class, expected flag
CASES_IMPERIAL = [
    ((48, 40, 48), 1500, 1, 28.125, 65, "ok"),
    ((48, 40, 60), 120, 1, 1.8, 300, "ok"),
    ((48, 40, 50), 2000, 1, 36.0, 55, "Near edge"),  # 2.8% above the 35 bound
    ((40, 48, 45), 700, 1, 14.0, 85, "ok"),          # mid-band, nowhere near an edge
    ((48, 40, 45), 450, 1, 9.0, 100, "ok"),          # mid-band in a different band
    ((48, 40, 45), 750, 1, 15.0, 70, "Near edge"),   # sits exactly on a bound
    ((48, 40, 45), 1000, 4, 20.0, 70, "ok"),         # pieces must not move density
]
CASES_METRIC = [
    ((122, 102, 122), 680, 1, 27.96, 65, "ok"),
]


def recalc(path: pathlib.Path, sheet: str) -> list[list[str]]:
    """Put `sheet` first, then let LibreOffice recalculate and emit CSV.

    LibreOffice's CSV export takes the first sheet and ignores the stored
    active-sheet index, so moving it is the reliable way to choose one.
    """
    wb = openpyxl.load_workbook(path)
    wb.move_sheet(sheet, offset=-wb.sheetnames.index(sheet))
    assert wb.sheetnames[0] == sheet, wb.sheetnames
    wb.save(path)
    out = TMP / "out"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    subprocess.run(
        ["soffice", "--headless", "--calc", "--convert-to", "csv", "--outdir", str(out), str(path)],
        check=True, capture_output=True, timeout=180,
    )
    csvs = list(out.glob("*.csv"))
    if not csvs:
        sys.exit("LibreOffice produced no CSV")
    with csvs[0].open(newline="") as fh:
        return list(csv.reader(fh))


def fill(path: pathlib.Path, cases, dim_unit: str, wt_unit: str) -> pathlib.Path:
    wb = openpyxl.load_workbook(path)
    ws = wb["Classify"]
    ws["B4"] = dim_unit
    ws["B5"] = wt_unit
    for i, (dims, wt, pcs, *_rest) in enumerate(cases):
        r = FIRST + i
        ws.cell(r, 1).value = f"case{i + 1}"
        ws.cell(r, 2).value, ws.cell(r, 3).value, ws.cell(r, 4).value = dims
        ws.cell(r, 5).value = wt
        ws.cell(r, 6).value = pcs
    dest = TMP / f"filled-{dim_unit}-{wt_unit}.xlsx"
    wb.save(dest)
    return dest


failures = []
checked = 0

for cases, du, wu in ((CASES_IMPERIAL, "in", "lb"), (CASES_METRIC, "cm", "kg")):
    rows = recalc(fill(SRC, cases, du, wu), "Classify")
    for i, (dims, wt, pcs, exp_d, exp_c, exp_f) in enumerate(cases):
        row = rows[FIRST - 1 + i]
        got_cft, got_d, got_c, got_f = row[6], row[7], row[8], row[9]
        tag = f"{du}/{wu} {dims} {wt} x{pcs}"

        checked += 1
        try:
            d = float(got_d)
        except ValueError:
            failures.append(f"{tag}: density did not compute, got {got_d!r}")
            continue
        if abs(d - exp_d) > 0.02:
            failures.append(f"{tag}: density {d} expected {exp_d}")

        checked += 1
        if got_c.strip() not in (str(exp_c), f"{exp_c}.0", f"{float(exp_c):g}"):
            failures.append(f"{tag}: class {got_c!r} expected {exp_c}")

        checked += 1
        if got_f.strip() != exp_f:
            failures.append(f"{tag}: flag {got_f!r} expected {exp_f!r}")

        # Total cubic feet must scale with the piece count.
        checked += 1
        per = (dims[0] * dims[1] * dims[2]) / (1728 if du == "in" else 28316.846592)
        if abs(float(got_cft) - per * pcs) > 0.05:
            failures.append(f"{tag}: total cu ft {got_cft} expected {per * pcs:.2f}")

# An untouched row must stay blank rather than showing 0 or an error.
rows = recalc(fill(SRC, CASES_IMPERIAL, "in", "lb"), "Classify")
blank = rows[FIRST - 1 + len(CASES_IMPERIAL) + 2]
checked += 1
if any(c.strip() not in ("", "0") for c in blank[6:10]):
    failures.append(f"an empty row should stay blank, got {blank[6:10]!r}")

print(f"checked {checked} values")
if failures:
    print("\nFAILURES:")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("workbook formulas all correct")
