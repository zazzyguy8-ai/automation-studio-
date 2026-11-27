import type { Encoding } from './types';

/**
 * SMS encoding and segment counting, GSM 03.38.
 *
 * This is here because of a cost and quality trap that is invisible in a text
 * editor. An SMS is billed in segments, and the segment size depends on which
 * alphabet the message needs:
 *
 *   GSM-7  160 characters in one part, 153 per part when it splits
 *   UCS-2   70 characters in one part,  67 per part when it splits
 *
 * Slovak diacritics are the problem. GSM-7 contains à è é ì ò ù ä ö ü ñ, so a
 * German or French message survives - but it does NOT contain á í ý ú ó ô č ď
 * ľ ĺ ň ŕ š ť ž. One "č" anywhere in the text drops the whole message to UCS-2
 * and the 160-character limit becomes 70.
 *
 * In practice: "Dobrý deň, Autoservis Hronec. Nestihol som zdvihnúť..." reads
 * as a single short text and bills as three. Over a year, on a shop that
 * misses ten calls a day, that is the difference between the auto-reply being
 * free inside their tariff and being a line item they cancel.
 *
 * So every generated message is measured both ways and the owner is shown the
 * trade: correct Slovak at 3 segments, or folded diacritics at 1. Most pick
 * folded, because that is how they already text. We do not pick for them, but
 * we do refuse to hide the number.
 */

/**
 * The GSM-7 basic set, as literal characters.
 *
 * Written out rather than computed from code points because the set is not a
 * range - it is a table from the spec, and a clever derivation would be a
 * place for a bug to hide. LF and CR are included deliberately: a multi-line
 * SMS is still GSM-7.
 */
const GSM7_BASIC = new Set(
  (
    '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ'
    + ' !"#¤%&\'()*+,-./0123456789:;<=>?'
    + '¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§'
    + '¿abcdefghijklmnopqrstuvwxyzäöñüà'
  ).split(''),
);

/**
 * Characters reachable only via the escape table. Each costs TWO septets.
 *
 * The euro sign is the one that bites in practice - a price in a message
 * quietly costs an extra character.
 */
const GSM7_EXTENDED = new Set(['\f', '^', '{', '}', '\\', '[', '~', ']', '|', '€']);

/**
 * Non-GSM character -> closest GSM equivalent.
 *
 * Folding targets plain ASCII rather than the GSM lookalikes (á -> a, not
 * á -> à). "Dobry den" is what a Slovak actually types when they are saving
 * space; "Dobrà dèn" is not a thing anyone has ever written.
 *
 * Czech forms are included because the same shops serve Czech plates and the
 * owner may well write ě or ů, and typographic quotes/dashes are here because
 * they arrive by copy-paste from a document and silently cost 90 characters.
 */
const FOLD: Record<string, string> = {
  // Slovak
  'á': 'a', 'Á': 'A', 'č': 'c', 'Č': 'C', 'ď': 'd', 'Ď': 'D',
  'í': 'i', 'Í': 'I', 'ĺ': 'l', 'Ĺ': 'L', 'ľ': 'l', 'Ľ': 'L',
  'ň': 'n', 'Ň': 'N', 'ó': 'o', 'Ó': 'O', 'ô': 'o', 'Ô': 'O',
  'ŕ': 'r', 'Ŕ': 'R', 'š': 's', 'Š': 'S', 'ť': 't', 'Ť': 'T',
  'ú': 'u', 'Ú': 'U', 'ý': 'y', 'Ý': 'Y', 'ž': 'z', 'Ž': 'Z',
  // Czech additions
  'ě': 'e', 'Ě': 'E', 'ř': 'r', 'Ř': 'R', 'ů': 'u', 'Ů': 'U',
  // GSM-7-safe accents. `toGsm7` never needs these (they cost nothing), but
  // `toPlain` does, so that the folded text is consistent rather than mixed.
  'é': 'e', 'É': 'E', 'ä': 'a', 'Ä': 'A', 'ö': 'o', 'Ö': 'O',
  'ü': 'u', 'Ü': 'U', 'à': 'a', 'è': 'e', 'ì': 'i', 'ò': 'o', 'ù': 'u',
  'ñ': 'n', 'Ñ': 'N', 'ß': 'ss', 'Ç': 'C',
  // Typography that arrives by copy-paste
  '„': '"', '“': '"', '”': '"', '«': '"', '»': '"',
  '‘': "'", '’': "'", '‚': "'",
  '–': '-', '—': '-', '−': '-',
  '…': '...', ' ': ' ', ' ': ' ', ' ': ' ',
  '•': '-', '×': 'x',
};

/**
 * Fold every accented Latin letter to ASCII, including the GSM-7-safe ones.
 *
 * This exists because of how the folded text LOOKS, not what it costs. GSM-7
 * contains é, ä, ö, ü and à, so the encoding-driven fold in `toGsm7` leaves
 * them alone - and the result reads "Mame zatvorené": half-stripped, as if
 * something went wrong on the way. A Slovak writing without diacritics writes
 * "zatvorene", consistently, and an owner judging a message on their own phone
 * reads a mixed one as broken.
 *
 * So the version we offer as "bez diakritiky" uses this: same segment count as
 * `toGsm7` (é was already free), but it looks deliberate.
 */
export function toPlain(text: string): string {
  let out = '';
  for (const ch of text) {
    const mapped = FOLD[ch];
    if (mapped !== undefined) { out += mapped; continue; }
    // NFD + mark stripping handles the whole Latin-1/Latin-2 accent range in
    // one step, which is every form Slovak and Czech can produce.
    const stripped = ch.normalize('NFD').replace(/\p{M}+/gu, '');
    if (stripped !== ch && isGsm7(stripped)) { out += stripped; continue; }
    out += ch;
  }
  return out;
}

/** True when every character can be sent as GSM-7 (basic or escaped). */
export function isGsm7(text: string): boolean {
  for (const ch of text) {
    if (!GSM7_BASIC.has(ch) && !GSM7_EXTENDED.has(ch)) return false;
  }
  return true;
}

/** The characters that force UCS-2, de-duplicated, in order of appearance. */
export function nonGsmChars(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of text) {
    if (GSM7_BASIC.has(ch) || GSM7_EXTENDED.has(ch)) continue;
    if (seen.has(ch)) continue;
    seen.add(ch);
    out.push(ch);
  }
  return out;
}

/**
 * Fold a message down to GSM-7 without changing what it says.
 *
 * Anything not in the fold table and not already GSM-7 is dropped rather than
 * replaced with '?'. A stray emoji should vanish, not turn the text into
 * "Dobry den ?" - and the gate in `gate.ts` rejects emoji before this anyway.
 */
export function toGsm7(text: string): string {
  let out = '';
  for (const ch of text) {
    // Already sendable: left exactly as written. This is what keeps `toGsm7`
    // minimal - it fixes encoding, it does not restyle the message.
    if (GSM7_BASIC.has(ch) || GSM7_EXTENDED.has(ch)) { out += ch; continue; }
    const folded = FOLD[ch];
    if (folded !== undefined) { out += folded; continue; }
    // Last resort: strip combining marks (handles forms the table missed).
    const stripped = ch.normalize('NFD').replace(/\p{M}+/gu, '');
    if (stripped !== ch && isGsm7(stripped)) { out += stripped; continue; }
    // Unmappable: drop it.
  }
  return out;
}

const GSM7_SINGLE = 160;
const GSM7_MULTI = 153;
const UCS2_SINGLE = 70;
const UCS2_MULTI = 67;

/**
 * Measure a message the way a gateway bills it.
 *
 * One known simplification: in a real concatenated GSM-7 message an escaped
 * character may not straddle a segment boundary, so a message landing exactly
 * on the seam can cost one septet more. Every public SMS counter ignores this
 * too, and being out by one septet on a 153-septet part does not change a
 * decision anyone makes here. Documented rather than silently assumed.
 */
export function measure(text: string): Encoding {
  const chars = [...text].length;
  const forced = nonGsmChars(text);

  if (forced.length === 0) {
    let units = 0;
    for (const ch of text) units += GSM7_EXTENDED.has(ch) ? 2 : 1;
    const segments = units === 0
      ? 0
      : units <= GSM7_SINGLE ? 1 : Math.ceil(units / GSM7_MULTI);
    return { encoding: 'gsm7', chars, units, segments, forced_by: [] };
  }

  // UCS-2 bills UTF-16 code units, so a character outside the BMP (an emoji)
  // costs two on its own.
  const units = text.length;
  const segments = units === 0
    ? 0
    : units <= UCS2_SINGLE ? 1 : Math.ceil(units / UCS2_MULTI);
  return { encoding: 'ucs2', chars, units, segments, forced_by: forced };
}

/** How many characters are left before this message costs another segment. */
export function headroom(text: string): number {
  const m = measure(text);
  if (m.segments === 0) return m.encoding === 'gsm7' ? GSM7_SINGLE : UCS2_SINGLE;
  const perPart = m.encoding === 'gsm7'
    ? (m.segments === 1 ? GSM7_SINGLE : GSM7_MULTI)
    : (m.segments === 1 ? UCS2_SINGLE : UCS2_MULTI);
  return m.segments * perPart - m.units;
}
