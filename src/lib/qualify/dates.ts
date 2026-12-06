/**
 * Finding the date of the thing that has not happened yet.
 *
 * "Has something coming" is the only axis in the score that is about today
 * rather than about the company in general, and it is the difference between
 * an email that has a reason to exist this week and one that does not. So it
 * is read off their own page, with the line it was read from kept as the
 * quote - Slovak, Czech and English, because a Bratislava club writes
 * "14. februára 2027" and a Prague one writes "14. února 2027".
 */

export interface DateMention {
  /** ISO date. */
  date: string;
  /** The line it was read from, so the operator can check it. */
  quote: string;
  /** True when the page wrote "20.12." and the year is our inference. */
  year_assumed: boolean;
}

/** Longest first, because "červenec" (July) contains "červen" (June). */
const MONTH_LEXICON: Array<[string, number]> = [
  ['january', 1], ['februar', 2], ['february', 2], ['march', 3], ['april', 4],
  ['june', 6], ['july', 7], ['august', 8], ['september', 9], ['october', 10],
  ['november', 11], ['december', 12],
  ['jan', 1], ['feb', 2], ['mar', 3], ['apr', 4], ['may', 5], ['jun', 6],
  ['jul', 7], ['aug', 8], ['sep', 9], ['oct', 10], ['nov', 11], ['dec', 12],
  // Slovak, nominative and genitive.
  ['januar', 1], ['januara', 1], ['februara', 2], ['marec', 3], ['marca', 3],
  ['aprila', 4], ['maj', 5], ['maja', 5], ['jun', 6], ['juna', 6], ['jul', 7],
  ['jula', 7], ['augusta', 8], ['septembra', 9], ['oktober', 10], ['oktobra', 10],
  ['novembra', 11], ['decembra', 12],
  // Czech.
  ['leden', 1], ['ledna', 1], ['unor', 2], ['unora', 2], ['brezen', 3], ['brezna', 3],
  ['duben', 4], ['dubna', 4], ['kveten', 5], ['kvetna', 5],
  ['cervenec', 7], ['cervence', 7], ['cerven', 6], ['cervna', 6],
  ['srpen', 8], ['srpna', 8], ['zari', 9], ['rijen', 10], ['rijna', 10],
  ['listopad', 11], ['listopadu', 11], ['prosinec', 12], ['prosince', 12],
];

/** Sorted so the alternation tries the longer spelling first. */
const MONTH_WORDS = [...MONTH_LEXICON].sort((a, b) => b[0].length - a[0].length);

const MONTH_ALTERNATION = MONTH_WORDS.map(([w]) => w).join('|');

/** Diacritics are the difference between four spellings of the same month. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * The folded text, plus where each character came from.
 *
 * The patterns below are written without diacritics, so they have to run
 * against folded text - and the quote has to come from the original, because
 * "12. cervna" with its real diacritics is what the page says and what the
 * operator will go and check. Normalising decomposes some characters into two,
 * which shifts every index after the first accent; this map is how a match in
 * the folded string finds its line in the real one.
 */
function foldWithIndex(text: string): { folded: string; origin: number[] } {
  const out: string[] = [];
  const origin: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    // A character that folds away entirely (a bare combining mark) contributes
    // nothing, which is right: it is not part of a date either.
    for (const ch of fold(text[i])) {
      out.push(ch);
      origin.push(i);
    }
  }
  return { folded: out.join(''), origin };
}

function monthFromWord(word: string): number | null {
  const folded = fold(word);
  for (const [w, m] of MONTH_WORDS) if (folded.startsWith(w)) return m;
  return null;
}

function iso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  // Rejects 31 February rather than quietly rolling it into March.
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

/** The next occurrence of a day and month that the page did not date. */
function assumeYear(month: number, day: number, today: string): string | null {
  const year = Number(today.slice(0, 4));
  for (const candidate of [year, year + 1]) {
    const value = iso(candidate, month, day);
    if (value && value >= today) return value;
  }
  return null;
}

/** The line a match sits on, trimmed to something readable. */
function lineAt(text: string, index: number): string {
  const start = text.lastIndexOf('\n', index) + 1;
  const end = text.indexOf('\n', index);
  const line = text.slice(start, end === -1 ? text.length : end).replace(/\s+/g, ' ').trim();
  return line.length > 180 ? `${line.slice(0, 177)}...` : line;
}

/**
 * Every date in the text, with the line it came from.
 *
 * Deliberately generous about what counts as a date and deliberately strict
 * about what it claims: a false positive is a quote the operator can see is
 * wrong, while a missed lineup announcement is a lead that silently scores one
 * point lower than it should.
 */
export function findDates(text: string, today: string): DateMention[] {
  const { folded, origin } = foldWithIndex(text);
  const found = new Map<string, DateMention>();
  const add = (date: string | null, at: number, year_assumed: boolean) => {
    if (!date) return;
    const existing = found.get(date);
    if (existing && !existing.year_assumed) return;
    found.set(date, { date, quote: lineAt(text, origin[at] ?? 0), year_assumed });
  };

  for (const m of folded.matchAll(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g)) {
    add(iso(Number(m[1]), Number(m[2]), Number(m[3])), m.index ?? 0, false);
  }
  // Day first: 20.12.2026, 20/12/2026, 20. 12. 2026.
  for (const m of folded.matchAll(/\b(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(20\d{2})\b/g)) {
    add(iso(Number(m[3]), Number(m[2]), Number(m[1])), m.index ?? 0, false);
  }
  // Undated, as flyers are written: "20.12." or "20. 12.".
  for (const m of folded.matchAll(/\b(\d{1,2})\s*\.\s*(\d{1,2})\s*\.(?!\s*\d)/g)) {
    add(assumeYear(Number(m[2]), Number(m[1]), today), m.index ?? 0, true);
  }
  // "20. decembra 2026", "20 December".
  const dayMonth = new RegExp(`\\b(\\d{1,2})\\s*\\.?\\s*(${MONTH_ALTERNATION})[a-z]*\\.?\\s*(20\\d{2})?`, 'g');
  for (const m of folded.matchAll(dayMonth)) {
    const month = monthFromWord(m[2]);
    if (month === null) continue;
    const day = Number(m[1]);
    if (m[3]) add(iso(Number(m[3]), month, day), m.index ?? 0, false);
    else add(assumeYear(month, day, today), m.index ?? 0, true);
  }
  // "December 20". The day must not be the first digits of a year: without the
  // guard, "14. februara 2029" also reads as the 20th of February.
  const monthDay = new RegExp(`\\b(${MONTH_ALTERNATION})[a-z]*\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?,?\\s*(20\\d{2})?`, 'g');
  for (const m of folded.matchAll(monthDay)) {
    const month = monthFromWord(m[1]);
    if (month === null) continue;
    const day = Number(m[2]);
    if (m[3]) add(iso(Number(m[3]), month, day), m.index ?? 0, false);
    else add(assumeYear(month, day, today), m.index ?? 0, true);
  }

  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Dates between today and the horizon. A date in 2019 is not a reason to write. */
export function upcomingDates(text: string, today: string, horizonDays = 365): DateMention[] {
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + horizonDays);
  const until = limit.toISOString().slice(0, 10);
  return findDates(text, today).filter((d) => d.date >= today && d.date <= until);
}
