/**
 * Bulk classification: take a pasted or uploaded CSV of shipments and return a
 * class for every row.
 *
 * This is the thing a 3PL or an e-commerce shipper actually needs and that no
 * free tool offers — the carrier calculators all handle one shipment at a
 * time. It runs entirely in the browser, so a file of customer shipment data
 * never leaves the machine, which is also what makes it safe to offer without
 * an account.
 */

import { bandForDensity, toInches, toPounds, type LengthUnit, type WeightUnit } from './freight.ts';

/* ------------------------------------------------------------------ *
 * CSV parsing
 * ------------------------------------------------------------------ */

/**
 * Parses CSV text into rows of fields.
 *
 * Handles quoted fields, embedded commas, embedded newlines and doubled
 * quotes (the "" escape). Accepts CRLF, LF and CR line endings, because
 * spreadsheet exports from Windows, Excel-for-Mac and Google Sheets all differ
 * and a shipper will paste whichever they have.
 *
 * Auto-detects comma, semicolon or tab as the delimiter: European Excel
 * exports semicolons, and pasting from a spreadsheet gives tabs.
 */
export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, ''); // strip BOM
  if (input.trim() === '') return [];

  const delimiter = detectDelimiter(input);
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      // Swallow the second half of a CRLF pair.
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      field = '';
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field);
  rows.push(row);

  // Drop trailing blank lines, which almost every export has.
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function detectDelimiter(text: string): string {
  const sample = text.slice(0, 5000).split(/\r?\n/).slice(0, 5).join('\n');
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (const ch of sample) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch]++;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
    ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
    : ',';
}

/* ------------------------------------------------------------------ *
 * Column detection
 * ------------------------------------------------------------------ */

export interface ColumnMap {
  length: number;
  width: number;
  height: number;
  weight: number;
  pieces: number | null;
  reference: number | null;
}

/**
 * Synonyms seen in real shipment exports. Order matters: the first entry that
 * matches a header wins, so the most specific spellings come first.
 */
const SYNONYMS = {
  length: ['length', 'len', 'l (in)', 'l', 'long', 'depth'],
  width: ['width', 'wid', 'w (in)', 'w', 'wide'],
  height: ['height', 'hgt', 'h (in)', 'h', 'tall'],
  weight: ['total weight', 'gross weight', 'weight', 'wgt', 'wt', 'lbs', 'lb', 'kg', 'mass'],
  pieces: ['handling units', 'pieces', 'pcs', 'qty', 'quantity', 'units', 'pallets', 'count'],
  reference: ['description', 'item', 'sku', 'reference', 'ref', 'name', 'product', 'commodity', 'id'],
} as const;

const normalise = (s: string) => s.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

/**
 * Does a header cell match a synonym?
 *
 * Short keys must match as whole words. The single-letter keys ("l", "w", "h")
 * exist so that a header of "L (in)" is understood, but a plain substring test
 * makes "length" match "h" — it ends in one — and a file with no height column
 * then classifies silently against the wrong field. Word boundaries keep
 * "L (in)" working without that.
 */
function matchesKey(cell: string, key: string): boolean {
  if (cell === key) return true;
  if (key.length <= 2) return new RegExp(`(^|\\W)${key}(\\W|$)`).test(cell);
  return cell.includes(key);
}

/**
 * Matches a header row to the fields we need. Returns null when a required
 * field is missing, so the caller can tell the user exactly what to add rather
 * than silently classifying the wrong column.
 */
export function detectColumns(header: string[]): ColumnMap | null {
  const cells = header.map(normalise);
  const used = new Set<number>();

  const find = (keys: readonly string[]): number | null => {
    // Exact match first, so a "weight" column is not stolen by "weight unit".
    for (const key of keys) {
      const i = cells.findIndex((c, idx) => !used.has(idx) && c === key);
      if (i !== -1) {
        used.add(i);
        return i;
      }
    }
    for (const key of keys) {
      const i = cells.findIndex((c, idx) => !used.has(idx) && matchesKey(c, key));
      if (i !== -1) {
        used.add(i);
        return i;
      }
    }
    return null;
  };

  // Reference is matched last: its synonyms are generic and would otherwise
  // swallow a dimension column.
  const length = find(SYNONYMS.length);
  const width = find(SYNONYMS.width);
  const height = find(SYNONYMS.height);
  const weight = find(SYNONYMS.weight);
  const pieces = find(SYNONYMS.pieces);
  const reference = find(SYNONYMS.reference);

  if (length === null || width === null || height === null || weight === null) return null;
  return { length, width, height, weight, pieces, reference };
}

export const REQUIRED_COLUMNS = ['length', 'width', 'height', 'weight'] as const;

/** Which required fields a header is missing, for an actionable error. */
export function missingColumns(header: string[]): string[] {
  const cells = header.map(normalise);
  return REQUIRED_COLUMNS.filter(
    (field) => !SYNONYMS[field].some((key) => cells.some((c) => matchesKey(c, key))),
  );
}

/* ------------------------------------------------------------------ *
 * Classification
 * ------------------------------------------------------------------ */

export interface BulkRow {
  line: number;
  reference: string;
  pieces: number;
  cubicFeet: number | null;
  density: number | null;
  freightClass: number | null;
  nearBandEdge: boolean;
  error: string | null;
}

export interface BulkOptions {
  dimensionUnit?: LengthUnit;
  weightUnit?: WeightUnit;
}

const num = (raw: string | undefined): number => {
  if (raw === undefined) return Number.NaN;
  // Tolerate thousands separators, currency-style spacing and comma decimals.
  const cleaned = raw.trim().replace(/\s/g, '').replace(/,(\d{1,2})$/, '.$1').replace(/,/g, '');
  return Number.parseFloat(cleaned);
};

/**
 * Classifies every data row. A bad row never aborts the batch: it comes back
 * with an error string so the user can fix that line and keep the rest.
 */
export function classifyRows(
  rows: string[][],
  map: ColumnMap,
  options: BulkOptions = {},
): BulkRow[] {
  const dimUnit = options.dimensionUnit ?? 'in';
  const wtUnit = options.weightUnit ?? 'lb';

  return rows.map((cells, i) => {
    const line = i + 2; // +1 for zero index, +1 for the header row
    const reference = map.reference !== null ? (cells[map.reference] ?? '').trim() : '';

    const base: BulkRow = {
      line,
      reference,
      pieces: 1,
      cubicFeet: null,
      density: null,
      freightClass: null,
      nearBandEdge: false,
      error: null,
    };

    const l = num(cells[map.length]);
    const w = num(cells[map.width]);
    const h = num(cells[map.height]);
    const wt = num(cells[map.weight]);
    const rawPieces = map.pieces !== null ? num(cells[map.pieces]) : 1;
    const pieces = Number.isFinite(rawPieces) && rawPieces >= 1 ? Math.floor(rawPieces) : 1;

    const bad = ([['length', l], ['width', w], ['height', h], ['weight', wt]] as const).filter(
      ([, v]) => !Number.isFinite(v) || v <= 0,
    );
    if (bad.length) {
      return { ...base, pieces, error: `${bad.map(([n]) => n).join(', ')} missing or not a positive number` };
    }

    const cubicFeet =
      (toInches(l, dimUnit) * toInches(w, dimUnit) * toInches(h, dimUnit) * pieces) / 1728;
    if (!Number.isFinite(cubicFeet) || cubicFeet <= 0) {
      return { ...base, pieces, error: 'dimensions do not describe a real shipment' };
    }

    const density = toPounds(wt, wtUnit) / cubicFeet;
    const band = bandForDensity(density);

    const width = band.maxExclusive === null ? null : band.maxExclusive - band.minInclusive;
    const toLower = density - band.minInclusive;
    const toUpper = band.maxExclusive === null ? null : band.maxExclusive - density;
    const nearBandEdge =
      width === null
        ? toLower < 0.25
        : toLower / width < 0.05 || (toUpper !== null && toUpper / width < 0.05);

    return {
      ...base,
      pieces,
      cubicFeet,
      density,
      freightClass: band.freightClass,
      nearBandEdge,
      error: null,
    };
  });
}

export interface BulkSummary {
  total: number;
  classified: number;
  failed: number;
  atRisk: number;
  /** Class -> how many rows landed in it, densest first. */
  distribution: { freightClass: number; count: number }[];
}

export function summarise(rows: BulkRow[]): BulkSummary {
  const counts = new Map<number, number>();
  for (const r of rows) {
    if (r.freightClass !== null) counts.set(r.freightClass, (counts.get(r.freightClass) ?? 0) + 1);
  }
  return {
    total: rows.length,
    classified: rows.filter((r) => r.freightClass !== null).length,
    failed: rows.filter((r) => r.error !== null).length,
    atRisk: rows.filter((r) => r.nearBandEdge).length,
    distribution: [...counts.entries()]
      .map(([freightClass, count]) => ({ freightClass, count }))
      .sort((a, b) => a.freightClass - b.freightClass),
  };
}

/** Results as CSV, for pasting back into whatever the rows came from. */
export function toCsv(rows: BulkRow[]): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['line', 'reference', 'pieces', 'cubic_feet', 'density_pcf', 'freight_class', 'near_band_edge', 'error'];
  const body = rows.map((r) =>
    [
      r.line,
      esc(r.reference),
      r.pieces,
      r.cubicFeet === null ? '' : r.cubicFeet.toFixed(2),
      r.density === null ? '' : r.density.toFixed(2),
      r.freightClass ?? '',
      r.freightClass === null ? '' : r.nearBandEdge ? 'yes' : 'no',
      esc(r.error ?? ''),
    ].join(','),
  );
  return [header.join(','), ...body].join('\n');
}
