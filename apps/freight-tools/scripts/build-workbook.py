#!/usr/bin/env python3
"""
Builds the paid Excel workbook from build/scale.json.

The scale is never typed in here. It comes from export-scale.mjs, which reads
the same DENSITY_SCALE the site and the unit tests use, so the workbook cannot
drift from the calculator. Run export-scale.mjs first.

The repository is public, so the generated .xlsx is gitignored: committing it
would hand the paid product to anyone who clones.
"""
import json
import pathlib
import sys

import xlsxwriter

ROOT = pathlib.Path(__file__).resolve().parent.parent
SCALE = ROOT / "build" / "scale.json"
OUT = ROOT / "build" / "LTL-Freight-Class-Toolkit.xlsx"

BIG = 1_000_000  # stands in for the open top band, so formulas never see a blank

if not SCALE.exists():
    sys.exit("build/scale.json missing - run: node --experimental-strip-types scripts/export-scale.mjs")

data = json.loads(SCALE.read_text())
bands = data["bands"]
for b in bands:
    if b["max"] is None:
        b["max"] = BIG

ROWS = 250           # input rows
FIRST = 8            # first data row, 1-based
LAST = FIRST + ROWS - 1

wb = xlsxwriter.Workbook(str(OUT))

# ---------------------------------------------------------------- formats
F = {
    "h1": wb.add_format({"bold": True, "font_size": 18, "font_color": "#13202b"}),
    "h2": wb.add_format({"bold": True, "font_size": 12, "font_color": "#13202b"}),
    "lede": wb.add_format({"font_size": 10, "font_color": "#5a6b78", "text_wrap": True, "valign": "top"}),
    "label": wb.add_format({"bold": True, "font_size": 10, "align": "right", "font_color": "#13202b"}),
    "th": wb.add_format({
        "bold": True, "font_size": 9, "bg_color": "#13202b", "font_color": "#ffffff",
        "align": "center", "valign": "vcenter", "text_wrap": True, "border": 1, "border_color": "#13202b",
    }),
    "in": wb.add_format({"border": 1, "border_color": "#c9d4dc", "bg_color": "#fbfdfe", "num_format": "0.##"}),
    "in_txt": wb.add_format({"border": 1, "border_color": "#c9d4dc", "bg_color": "#fbfdfe"}),
    "pick": wb.add_format({"border": 1, "border_color": "#2d6cdf", "bg_color": "#eef4ff", "bold": True, "align": "center"}),
    "calc": wb.add_format({"border": 1, "border_color": "#e4ebf0", "num_format": "0.0", "bg_color": "#ffffff"}),
    "calc2": wb.add_format({"border": 1, "border_color": "#e4ebf0", "num_format": "0.00", "bg_color": "#ffffff"}),
    "cls": wb.add_format({"border": 1, "border_color": "#e4ebf0", "bold": True, "align": "center", "num_format": "0.##"}),
    "flag": wb.add_format({"border": 1, "border_color": "#e4ebf0", "align": "center", "font_size": 9}),
    "warn": wb.add_format({"bg_color": "#fff4e0", "font_color": "#8a5a00", "bold": True, "align": "center", "font_size": 9, "border": 1, "border_color": "#e4ebf0"}),
    "note": wb.add_format({"font_size": 9, "font_color": "#5a6b78", "text_wrap": True, "valign": "top"}),
    "num": wb.add_format({"num_format": "0.##", "border": 1, "border_color": "#e4ebf0", "align": "center"}),
    "cell": wb.add_format({"border": 1, "border_color": "#e4ebf0", "font_size": 10, "valign": "top", "text_wrap": True}),
    "cellb": wb.add_format({"border": 1, "border_color": "#e4ebf0", "font_size": 10, "bold": True, "valign": "top"}),
}

# ---------------------------------------------------------------- Scale sheet
sc = wb.add_worksheet("Scale")
sc.write("A1", "Standard density scale", F["h1"])
sc.set_row(1, 44)
sc.merge_range(
    "A2:D2",
    f"Thirteen bands, effective {data['effective']}. Lower bound inclusive, upper bound exclusive. "
    "The Classify sheet looks the class up from this table, so it is the single source of truth: "
    "if NMFTA revises the scale, change it here and every row updates.",
    F["lede"],
)

sc.write_row("A4", ["Density from (pcf)", "Up to (pcf)", "Class", "Reads as"], F["th"])
sc.set_row(3, 30)
for i, b in enumerate(bands):
    r = 4 + i
    sc.write_number(r, 0, b["min"], F["num"])
    sc.write_number(r, 1, b["max"], F["num"])
    sc.write_number(r, 2, b["class"], F["cls"])
    hi = "and up" if b["max"] == BIG else f"under {b['max']:g}"
    sc.write(r, 3, f"{b['min']:g} pcf {hi}", F["cell"])
sc.set_column("A:B", 18)
sc.set_column("C:C", 10)
sc.set_column("D:D", 26)

legacy = ", ".join(f"{c:g}" for c in data["legacyOnly"])
sc.merge_range(4 + len(bands) + 1, 0, 4 + len(bands) + 1, 3,
    f"Classes {legacy} are not on this scale. You will still meet them in legacy tariffs and in "
    "commodity-specific NMFC items, so an old bill of lading showing one is not necessarily wrong - "
    "but a density lookup will never produce one.", F["note"])
sc.set_row(4 + len(bands) + 1, 42)

n = len(bands)
MIN_R = f"Scale!$A$5:$A${4 + n}"
MAX_R = f"Scale!$B$5:$B${4 + n}"
CLS_R = f"Scale!$C$5:$C${4 + n}"

# ---------------------------------------------------------------- Classify sheet
cl = wb.add_worksheet("Classify")
cl.write("A1", "Bulk freight class", F["h1"])
cl.merge_range(
    "A2:J2",
    "Enter one handling unit per row: the loaded, wrapped pallet as it leaves your dock, including "
    "the pallet deck and any overhang. Class, density and a near-edge warning calculate themselves.",
    F["lede"],
)
cl.set_row(1, 30)

cl.write("A4", "Dimensions in", F["label"])
cl.write("B4", "in", F["pick"])
cl.data_validation("B4", {"validate": "list", "source": ["in", "cm"]})
cl.write("A5", "Weight in", F["label"])
cl.write("B5", "lb", F["pick"])
cl.data_validation("B5", {"validate": "list", "source": ["lb", "kg"]})
cl.write("C4", "<- change these two and every row recalculates", F["note"])

cl.write("E4", "Rows with a class", F["label"])
cl.write_formula("F4", f'=COUNT(I{FIRST}:I{LAST})', F["cls"])
cl.write("E5", "Sitting near a band edge", F["label"])
cl.write_formula("F5", f'=COUNTIF(J{FIRST}:J{LAST},"Near edge")', F["cls"])

heads = ["Reference", "Length", "Width", "Height", "Weight\nper unit", "Pieces",
         "Cubic feet\n(total)", "Density\n(pcf)", "Class", "Check"]
cl.write_row(FIRST - 2, 0, heads, F["th"])
cl.set_row(FIRST - 2, 34)

# Volume factor: cubic inches to cubic feet, or cubic centimetres to cubic feet.
VOL = 'IF($B$4="cm",1/28316.846592,1/1728)'
WGT = 'IF($B$5="kg",2.2046226218,1)'

for i in range(ROWS):
    r = FIRST - 1 + i          # 0-based
    e = r + 1                  # 1-based, for formula text
    cl.write_blank(r, 0, None, F["in_txt"])
    for c in range(1, 6):
        cl.write_blank(r, c, None, F["in"])

    # Per-unit cubic feet, multiplied by the piece count for the total.
    cl.write_formula(
        r, 6,
        f'=IF(COUNT(B{e}:D{e})<3,"",B{e}*C{e}*D{e}*{VOL}*IF(F{e}="",1,F{e}))',
        F["calc"],
    )
    # Density is per unit, so it does not depend on the piece count.
    cl.write_formula(
        r, 7,
        f'=IF(OR(COUNT(B{e}:D{e})<3,E{e}="",B{e}*C{e}*D{e}=0),"",'
        f'(E{e}*{WGT})/(B{e}*C{e}*D{e}*{VOL}))',
        F["calc2"],
    )
    # MATCH with match_type 1 on an ascending column finds the largest lower
    # bound at or below the density, which is exactly the band definition.
    cl.write_formula(
        r, 8,
        f'=IF(H{e}="","",IFERROR(INDEX({CLS_R},MATCH(H{e},{MIN_R},1)),""))',
        F["cls"],
    )
    # Within 5% of either bound, the dock's measurement could land in the next
    # band. That is the row worth re-measuring.
    cl.write_formula(
        r, 9,
        f'=IF(H{e}="","",IF(OR((H{e}-INDEX({MIN_R},MATCH(H{e},{MIN_R},1)))/H{e}<0.05,'
        f'(INDEX({MAX_R},MATCH(H{e},{MIN_R},1))-H{e})/H{e}<0.05),"Near edge","ok"))',
        F["flag"],
    )

cl.conditional_format(
    FIRST - 1, 9, LAST - 1, 9,
    {"type": "cell", "criteria": "equal to", "value": '"Near edge"', "format": F["warn"]},
)

cl.set_column("A:A", 22)
cl.set_column("B:D", 9)
cl.set_column("E:E", 11)
cl.set_column("F:F", 8)
cl.set_column("G:H", 12)
cl.set_column("I:I", 9)
cl.set_column("J:J", 11)
cl.freeze_panes(FIRST - 1, 0)

# ---------------------------------------------------------------- Read me
rm = wb.add_worksheet("Read me")
rm.write("A1", "LTL Freight Class Toolkit", F["h1"])
rm.set_column("A:A", 26)
rm.set_column("B:B", 86)

sections = [
    ("What this does",
     "Works out LTL freight class from density for up to 250 handling units at a time, in inches or "
     "centimetres, pounds or kilograms, and flags the rows whose density sits close enough to a band "
     "edge that the carrier's dimensioner could land on a different class."),
    ("How to use it",
     "Open the Classify sheet. Set the two unit pickers at the top. Enter one row per handling unit: "
     "the loaded, wrapped pallet as it leaves your dock, including the pallet deck and any overhang. "
     "Everything to the right of the weight column calculates itself - do not type in those columns."),
    ("Measure the finished unit",
     "Not the goods, and not the stack before wrapping. Shrink wrap bulges, cartons overhang and a "
     "load settles. Height runs from the floor to the highest point, so a standard pallet deck of "
     "about 5.5 inches is part of it. Weight includes the pallet, packaging and dunnage."),
    ("Round against yourself",
     "Round dimensions up and weight down. Both nudge your declared density lower, which means a "
     "slightly higher class. That costs a little and removes the argument, which is reliably cheaper "
     "than a reclassification plus a correction fee."),
    ("The near-edge column",
     "A row flagged Near edge has a density within 5% of a band boundary. Nothing is wrong with it. "
     "It means a small difference between your tape measure and the carrier's could change the class, "
     "so it is the row to re-measure or to declare on the safer side."),
    ("Mixed pallets",
     "Do not mix dense and bulky goods on one handling unit. The average punishes the dense half, and "
     "carriers may rate the units separately anyway. Enter genuinely different units as separate rows."),
    ("What this is not",
     "An estimate, not a rating. Density gives the class for commodities rated on the standard density "
     "scale. A commodity with its own NMFC item can classify differently whatever its density, and an "
     "individual carrier tariff can override that again. Check anything that matters against ClassIT or "
     "your carrier's classification desk, which is free to an account holder."),
    ("No NMFC data here",
     "This workbook contains no NMFC item numbers or commodity descriptions. Those are NMFTA's "
     "licensed publication and are not ours to redistribute. What it contains is the density scale, "
     "the arithmetic, and the judgement about where that arithmetic stops being reliable."),
    ("Changing the scale",
     "The Scale sheet is the single source of truth. If NMFTA revises a band, edit it there and every "
     "row on Classify updates. Keep the lower-bound column sorted ascending or the lookup will not work."),
]
r = 2
for title, body in sections:
    rm.write(r, 0, title, F["cellb"])
    rm.write(r, 1, body, F["cell"])
    rm.set_row(r, 15 * (1 + len(body) // 95))
    r += 1

rm.write(r + 1, 0, "Scale effective", F["label"])
rm.write(r + 1, 1, data["effective"], F["cell"])

wb.close()
print(f"wrote {OUT}  ({OUT.stat().st_size:,} bytes)")
