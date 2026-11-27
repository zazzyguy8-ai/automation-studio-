# Call log fixtures

Two exports of the same synthetic month, in the two shapes phones actually
produce, so the parser is tested against format variation rather than against
one convenient file:

| File | Shape |
|---|---|
| `android-backup.csv` | commas, epoch milliseconds, Android `CallLog.Calls` integer types |
| `slovensky-export.csv` | semicolons, `dd.mm.yyyy HH:MM:SS`, Slovak type words |

Generated for a workshop open Mon–Fri 7:30–17:00 and Sat 8:00–12:00, so most
missed calls land outside opening hours — which is the point the report makes.

Numbers are synthetic, on a prefix that looks like a Slovak mobile but is not
an assigned range. No real person's number is in here.
