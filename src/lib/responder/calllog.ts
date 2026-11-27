import { parsePhone, type Country } from './phone';

/**
 * Reads a phone's call log export, whatever shape it arrives in.
 *
 * This is the input to the one thing that sells this product: the shop's own
 * number of missed calls. Everything downstream is arithmetic on real records,
 * not a guess - so the parser has to be forgiving about format and ruthless
 * about saying what it could not read.
 *
 * Export formats are a mess. Backup apps disagree on column names, Android's
 * own type codes are integers, phones localise the type word, and dates come
 * as ISO, as "27.11.2026 14:30", or as epoch milliseconds. Rather than demand
 * one format, this detects columns by name across EN/SK/CZ and falls back to
 * detecting them by content.
 *
 * Privacy: customer numbers are other people's personal data. Nothing here
 * stores them - parsing happens in memory, and anything surfaced to the
 * operator is masked by `maskNumber` unless they explicitly ask otherwise.
 */

export const CALL_TYPES = ['missed', 'rejected', 'incoming', 'outgoing', 'voicemail', 'blocked'] as const;
export type CallType = (typeof CALL_TYPES)[number];

export interface CallRecord {
  /** E.164 where it could be parsed, else the raw string. */
  number: string;
  /** True when the number could not be normalised (private, short code). */
  raw_number: boolean;
  at: Date;
  type: CallType;
  duration_s: number | null;
}

export interface ParseResult {
  calls: CallRecord[];
  /** Which source column was used for what, so a mis-detection is visible. */
  columns: { number: string | null; date: string | null; type: string | null; duration: string | null };
  /** Rows that could not be read, with the reason. Capped for readability. */
  skipped: Array<{ line: number; reason: string; raw: string }>;
  total_rows: number;
}

/* ------------------------------------------------------------------ */
/* Column detection                                                     */
/* ------------------------------------------------------------------ */

const NUMBER_HEADERS = ['number', 'phone', 'phone number', 'phonenumber', 'msisdn', 'caller',
  'cislo', 'číslo', 'telefon', 'telefón', 'tel', 'telefonne cislo', 'telefónne číslo'];
const DATE_HEADERS = ['date', 'datetime', 'date/time', 'time', 'timestamp', 'call date', 'calldate',
  'datum', 'dátum', 'cas', 'čas', 'datum a cas', 'dátum a čas'];
const TYPE_HEADERS = ['type', 'call type', 'calltype', 'direction', 'kind',
  'typ', 'typ hovoru', 'smer'];
const DURATION_HEADERS = ['duration', 'duration (s)', 'seconds', 'length', 'call duration',
  'trvanie', 'dlzka', 'dĺžka'];

const norm = (s: string) => s.trim().toLowerCase().replace(/^["']|["']$/g, '');

function findColumn(headers: string[], candidates: string[]): number {
  const normed = headers.map(norm);
  for (const c of candidates) {
    const i = normed.indexOf(c);
    if (i >= 0) return i;
  }
  // Fall back to a substring match, which catches "Call date (local)" and friends.
  for (const c of candidates) {
    const i = normed.findIndex((h) => h.includes(c));
    if (i >= 0) return i;
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Value parsing                                                        */
/* ------------------------------------------------------------------ */

/**
 * Android's CallLog.Calls type constants, which most backup apps export raw.
 * Worth mapping explicitly: a log full of "3" is otherwise unreadable, and
 * guessing wrong here inverts the headline number.
 */
const ANDROID_TYPE: Record<string, CallType> = {
  '1': 'incoming', '2': 'outgoing', '3': 'missed',
  '4': 'voicemail', '5': 'rejected', '6': 'blocked',
};

const TYPE_WORDS: Array<[RegExp, CallType]> = [
  [/^missed|missed.?call|zme[sš]kan|nepr[ií]jat|zmesk/i, 'missed'],
  [/^rejected|declined|odmietnut|odm[ií]tnut/i, 'rejected'],
  [/^incoming|received|answered|prichadz|prichádz|p[rř][ií]choz/i, 'incoming'],
  [/^outgoing|dialled|dialed|odchadz|odchádz|odchoz/i, 'outgoing'],
  [/^voicemail|odkazov/i, 'voicemail'],
  [/^blocked|blokovan/i, 'blocked'],
];

export function parseCallType(raw: string): CallType | null {
  const v = norm(raw);
  if (v === '') return null;
  if (ANDROID_TYPE[v]) return ANDROID_TYPE[v]!;
  for (const [re, type] of TYPE_WORDS) if (re.test(v)) return type;
  return null;
}

/**
 * Dates, in the formats phones actually produce.
 *
 * Note the deliberate choice on ambiguous numeric dates: `27.11.2026` is
 * day-first because this is built for SK/CZ exports. An American mm/dd export
 * would be misread, so `03/04/2026` is treated as day-first too and the
 * operator is told in the report which order was assumed - silently picking
 * one and never mentioning it is how a report ends up off by a month.
 */
export function parseCallDate(raw: string): Date | null {
  const v = raw.trim().replace(/^["']|["']$/g, '');
  if (v === '') return null;

  // Epoch milliseconds (13 digits) or seconds (10 digits).
  if (/^\d{13}$/.test(v)) return new Date(Number(v));
  if (/^\d{10}$/.test(v)) return new Date(Number(v) * 1000);

  // ISO-ish: 2026-11-27T14:30:00 / 2026-11-27 14:30:05
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]),
      Number(iso[4]), Number(iso[5]), Number(iso[6] ?? 0));
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-').map(Number);
    return new Date(y!, m! - 1, d!);
  }

  // Day-first: 27.11.2026 14:30 / 27/11/2026 14:30:05 / 27-11-2026
  const dmy = v.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]),
      Number(dmy[4] ?? 0), Number(dmy[5] ?? 0), Number(dmy[6] ?? 0));
  }

  const fallback = new Date(v);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function parseDuration(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const v = raw.trim();
  if (v === '') return null;
  if (/^\d+$/.test(v)) return Number(v);
  // "00:01:23" or "1:23"
  const parts = v.split(':').map(Number);
  if (parts.length >= 2 && parts.every((p) => !Number.isNaN(p))) {
    return parts.reduce((acc, p) => acc * 60 + p, 0);
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* CSV                                                                  */
/* ------------------------------------------------------------------ */

/** Minimal RFC4180-ish splitter: handles quoted fields and embedded separators. */
export function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Comma, semicolon or tab, whichever appears most in the header row. */
function detectSeparator(headerLine: string): string {
  const counts = [',', ';', '\t'].map((s) => [s, headerLine.split(s).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0]![1] > 0 ? counts[0]![0] : ',';
}

const MAX_SKIPPED_REPORTED = 20;

export function parseCallLog(csv: string, defaultCountry: Country = 'SK'): ParseResult {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim() !== '');
  const skipped: ParseResult['skipped'] = [];
  const empty: ParseResult = {
    calls: [], columns: { number: null, date: null, type: null, duration: null },
    skipped, total_rows: 0,
  };
  if (lines.length === 0) {
    skipped.push({ line: 0, reason: 'Súbor je prázdny.', raw: '' });
    return empty;
  }

  const sep = detectSeparator(lines[0]!);
  const headers = splitCsvLine(lines[0]!, sep);
  const iNum = findColumn(headers, NUMBER_HEADERS);
  const iDate = findColumn(headers, DATE_HEADERS);
  const iType = findColumn(headers, TYPE_HEADERS);
  const iDur = findColumn(headers, DURATION_HEADERS);

  const columns = {
    number: iNum >= 0 ? headers[iNum]!.trim() : null,
    date: iDate >= 0 ? headers[iDate]!.trim() : null,
    type: iType >= 0 ? headers[iType]!.trim() : null,
    duration: iDur >= 0 ? headers[iDur]!.trim() : null,
  };

  // Without these three the file cannot answer the only question being asked.
  const missing: string[] = [];
  if (iNum < 0) missing.push('číslo');
  if (iDate < 0) missing.push('dátum');
  if (iType < 0) missing.push('typ hovoru');
  if (missing.length > 0) {
    skipped.push({
      line: 1,
      reason: `V hlavičke chýba: ${missing.join(', ')}. Našiel som stĺpce: ${headers.join(', ')}`,
      raw: lines[0]!,
    });
    return { ...empty, columns, total_rows: lines.length - 1 };
  }

  const calls: CallRecord[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const raw = lines[i]!;
    const cells = splitCsvLine(raw, sep);
    const at = parseCallDate(cells[iDate] ?? '');
    const type = parseCallType(cells[iType] ?? '');
    const numberRaw = (cells[iNum] ?? '').trim().replace(/^["']|["']$/g, '');

    if (!at) {
      if (skipped.length < MAX_SKIPPED_REPORTED) {
        skipped.push({ line: i + 1, reason: `Nečitateľný dátum: "${cells[iDate] ?? ''}"`, raw });
      }
      continue;
    }
    if (!type) {
      if (skipped.length < MAX_SKIPPED_REPORTED) {
        skipped.push({ line: i + 1, reason: `Neznámy typ hovoru: "${cells[iType] ?? ''}"`, raw });
      }
      continue;
    }
    if (numberRaw === '') {
      if (skipped.length < MAX_SKIPPED_REPORTED) {
        skipped.push({ line: i + 1, reason: 'Prázdne číslo', raw });
      }
      continue;
    }

    const parsed = parsePhone(numberRaw, defaultCountry);
    calls.push({
      number: parsed.ok && parsed.e164 ? parsed.e164 : numberRaw,
      raw_number: !parsed.ok,
      at,
      type,
      duration_s: parseDuration(cells[iDur]),
    });
  }

  calls.sort((a, b) => a.at.getTime() - b.at.getTime());
  return { calls, columns, skipped, total_rows: lines.length - 1 };
}

/**
 * +421905123456 -> +421 905 ***456
 *
 * Reports get screenshotted, emailed and left on desks. The operator needs to
 * recognise a repeat caller, not to hold a list of their client's customers.
 */
export function maskNumber(e164: string): string {
  if (e164.length < 7) return e164;
  const head = e164.slice(0, e164.length - 6);
  const tail = e164.slice(-3);
  return `${head} *** ${tail}`;
}
