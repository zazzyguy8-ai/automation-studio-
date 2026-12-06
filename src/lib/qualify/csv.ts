/**
 * A CSV reader and writer, because the sheet has to work offline too.
 *
 * Google Sheets is the shared surface in production, but a CSV export is what
 * you have when the API is down, when you are on a train, and in every test in
 * this repo. Same contract, same code path, no network.
 */

/** RFC 4180: quotes double inside a quoted field, newlines are allowed there. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  const endField = () => { row.push(field); field = ''; };
  const endRow = () => { endField(); rows.push(row); row = []; };

  const body = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === '') { quoted = true; continue; }
    if (ch === ',') { endField(); continue; }
    if (ch === '\n') { endRow(); continue; }
    field += ch;
  }
  // A trailing newline ends the last row; anything else means a final field.
  if (field !== '' || row.length > 0) endRow();
  return rows;
}

export function writeCsv(rows: string[][]): string {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `${rows.map((r) => r.map(cell).join(',')).join('\n')}\n`;
}
