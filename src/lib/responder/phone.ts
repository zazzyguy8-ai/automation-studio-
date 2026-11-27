/**
 * Phone normalisation for SK/CZ, and the one check that disqualifies a shop.
 *
 * The auto-reply is an SMS sent FROM the number that was dialled. That means a
 * shop whose advertised number is a landline cannot run this at all - there is
 * no handset holding that number and no way to text from it. It is the same
 * class of problem as an iPhone, and it has to be caught at intake rather than
 * discovered on site with the owner watching.
 *
 * Slovak and Czech national numbers are both exactly 9 digits after the
 * country code, which makes validation unusually clean:
 *
 *   SK (+421)  9xx xxx xxx  mobile      2 xxxx xxxx / xx xxx xxxx  landline
 *   CZ (+420)  6xx / 7xx    mobile      2-5xx                      landline
 */

export type Country = 'SK' | 'CZ';
export type LineType = 'mobile' | 'landline' | 'unknown';

export interface ParsedPhone {
  ok: boolean;
  /** +421905123456 — the only form stored or exported. */
  e164: string | null;
  /** 0905 123 456 — how the owner sees it on their own invoice. */
  national: string | null;
  country: Country | null;
  line_type: LineType;
  /** Operator-facing reason, in terms that say what to fix. */
  problem: string | null;
}

const CC: Record<Country, string> = { SK: '421', CZ: '420' };

/** Everything a human might type between digits, including a NBSP. */
const SEPARATORS = /[\s  /.()\-–—]/g;

function lineType(country: Country, nsn: string): LineType {
  if (country === 'SK') return nsn.startsWith('9') ? 'mobile' : 'landline';
  // CZ: 6xx and 7xx are mobile ranges; 2-5 are geographic.
  return /^[67]/.test(nsn) ? 'mobile' : 'landline';
}

function formatNational(country: Country, nsn: string): string {
  if (country === 'SK' && nsn.startsWith('9')) {
    // 0905 123 456
    return `0${nsn.slice(0, 3)} ${nsn.slice(3, 6)} ${nsn.slice(6)}`;
  }
  if (country === 'SK' && nsn.startsWith('2')) {
    // Bratislava: 02 1234 5678
    return `02 ${nsn.slice(1, 5)} ${nsn.slice(5)}`;
  }
  if (country === 'CZ') {
    // 777 123 456
    return `${nsn.slice(0, 3)} ${nsn.slice(3, 6)} ${nsn.slice(6)}`;
  }
  // SK regional: 043 123 4567
  return `0${nsn.slice(0, 2)} ${nsn.slice(2, 5)} ${nsn.slice(5)}`;
}

const fail = (problem: string): ParsedPhone => ({
  ok: false, e164: null, national: null, country: null, line_type: 'unknown', problem,
});

/**
 * Parse whatever the owner dictated into E.164.
 *
 * `defaultCountry` only applies to a number given in national form. A number
 * that already carries a country code keeps it, so a Czech shop entered during
 * an SK session is not silently relabelled.
 */
export function parsePhone(raw: string, defaultCountry: Country = 'SK'): ParsedPhone {
  const cleaned = (raw ?? '').replace(SEPARATORS, '').trim();
  if (cleaned === '') return fail('Číslo je prázdne.');
  if (/[^+\d]/.test(cleaned)) {
    return fail(`"${raw}" obsahuje znaky, ktoré nie sú číslo ani +.`);
  }

  let digits = cleaned;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('+')) digits = digits.slice(1);
  else if (digits.startsWith('0')) digits = CC[defaultCountry] + digits.slice(1);
  else if (digits.length === 9) digits = CC[defaultCountry] + digits;

  const country = (Object.entries(CC).find(([, cc]) => digits.startsWith(cc))?.[0] ?? null) as Country | null;
  if (!country) {
    return fail(
      `"${raw}" nie je slovenské ani české číslo. Podporované sú +421 a +420 — `
      + 'na inom trhu treba overiť, či sa SMS dá posielať z daného čísla.',
    );
  }

  const nsn = digits.slice(CC[country].length);
  if (nsn.length !== 9) {
    const off = Math.abs(9 - nsn.length);
    const direction = nsn.length < 9 ? 'prikrátke' : 'pridlhé';
    return fail(
      `"${raw}" je po prevode +${CC[country]} ${nsn} — o ${off} ${off === 1 ? 'číslicu' : 'číslice'} `
      + `${direction}. ${country} číslo má za predvoľbou presne 9 číslic.`,
    );
  }
  if (nsn.startsWith('0')) {
    return fail(`"${raw}" má po predvoľbe nulu (+${CC[country]} ${nsn}) — pravdepodobne dvojitá 0.`);
  }

  const type = lineType(country, nsn);
  return {
    ok: true,
    e164: `+${CC[country]}${nsn}`,
    national: formatNational(country, nsn),
    country,
    line_type: type,
    problem: null,
  };
}

/**
 * Why this number cannot carry the auto-reply, or null when it can.
 *
 * Separate from parsing on purpose: a landline parses perfectly well, it just
 * cannot be sold to. Collapsing the two would report a valid number as
 * malformed, and the owner would spend five minutes re-dictating it.
 */
export function smsBlocker(p: ParsedPhone): string | null {
  if (!p.ok) return p.problem;
  if (p.line_type === 'landline') {
    return `${p.national} je pevná linka. SMS musí odísť z toho čísla, na ktoré zákazník volal, `
      + 'a z pevnej linky to nejde. Spýtaj sa, či majú mobilné číslo, ktoré dávajú zákazníkom — '
      + 'a ak je hlavné číslo pevná linka, tento produkt im nepredávaj.';
  }
  return null;
}

/** Normalise a list of exclusions, dropping anything unparseable. */
export function parseExclusions(
  raw: string[],
  defaultCountry: Country = 'SK',
): { numbers: string[]; rejected: string[] } {
  const numbers: string[] = [];
  const rejected: string[] = [];
  for (const entry of raw) {
    if (entry.trim() === '') continue;
    const p = parsePhone(entry, defaultCountry);
    if (p.ok && p.e164) numbers.push(p.e164);
    else rejected.push(entry);
  }
  return { numbers: [...new Set(numbers)], rejected };
}
