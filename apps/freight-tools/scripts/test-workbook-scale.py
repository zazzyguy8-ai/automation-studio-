#!/usr/bin/env python3
"""
Sweeps the whole density scale through the workbook and compares every class
against bandForDensity from the site's own tested module.

The workbook's lookup is an Excel INDEX/MATCH and the site's is TypeScript, so
agreement is not automatic: this is what makes the claim that they cannot
disagree an actual check rather than an intention.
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
EXPECTED = pathlib.Path("/tmp/claude-0/s/802648490161/scratchpad/expected.json")
TMP = pathlib.Path("/tmp/claude-0/s/802648490161/scratchpad/wbtest")
FIRST = 8
CFT = 50.0  # 48 x 40 x 45 in, so weight in lb equals density x 50

cases = json.loads(EXPECTED.read_text())

wb = openpyxl.load_workbook(SRC)
wb.move_sheet("Classify", offset=-wb.sheetnames.index("Classify"))
ws = wb["Classify"]
ws["B4"], ws["B5"] = "in", "lb"
for i, (density, _cls) in enumerate(cases):
    r = FIRST + i
    ws.cell(r, 1).value = f"d={density}"
    ws.cell(r, 2).value, ws.cell(r, 3).value, ws.cell(r, 4).value = 48, 40, 45
    ws.cell(r, 5).value = density * CFT
    ws.cell(r, 6).value = 1
dest = TMP / "sweep.xlsx"
wb.save(dest)

out = TMP / "sweepout"
shutil.rmtree(out, ignore_errors=True)
out.mkdir(parents=True)
subprocess.run(
    ["soffice", "--headless", "--calc", "--convert-to", "csv", "--outdir", str(out), str(dest)],
    check=True, capture_output=True, timeout=240,
)
rows = list(csv.reader(next(out.glob("*.csv")).open(newline="")))

bad = []
for i, (density, expected) in enumerate(cases):
    row = rows[FIRST - 1 + i]
    got_d, got_c = row[7], row[8]
    if abs(float(got_d) - density) > max(0.0005, density * 1e-6):
        bad.append(f"density {density}: workbook computed {got_d}")
    if abs(float(got_c) - expected) > 1e-9:
        bad.append(f"density {density}: class {got_c}, bandForDensity says {expected}")

print(f"swept {len(cases)} densities across all 13 bands and every boundary")
if bad:
    print("\nDISAGREEMENTS:")
    for b in bad:
        print("  -", b)
    sys.exit(1)
print("workbook agrees with bandForDensity on every one")
