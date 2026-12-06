/**
 * What to show them, what to say it is for, and what the subject line is.
 *
 * The angle is operator-facing: it is a note to the person who records the
 * video and presses send, so it is written in English and names the piece and
 * the occasion. The subject line is prospect-facing, so it is written in the
 * market's language - and it is about their own thing, because "Your December
 * line-up" gets opened and "Creative studio introduction" does not.
 *
 * The subject is the only prospect-facing copy this repo writes. The four
 * lines of the email are a brief (see brief.ts), not a draft: the one thing a
 * cold email has to prove is that a person looked, and a machine-written
 * Slovak paragraph proves the opposite.
 */
import { PERSONAL_LOOM_FROM, type Assessment } from './score';
import type { Category } from './sheet';

type Lang = 'Slovak' | 'Czech' | 'English';

const MONTHS: Record<Lang, string[]> = {
  Slovak: ['januára', 'februára', 'marca', 'aprila', 'maja', 'juna', 'jula', 'augusta',
    'septembra', 'oktobra', 'novembra', 'decembra'],
  Czech: ['ledna', 'unora', 'brezna', 'dubna', 'kvetna', 'cervna', 'cervence', 'srpna',
    'zari', 'rijna', 'listopadu', 'prosince'],
  English: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'],
};

// Written without diacritics above and restored here, so the source file stays
// ASCII and the subject line does not.
const DIACRITICS: Record<string, string> = {
  aprila: 'apríla', maja: 'mája', juna: 'júna', jula: 'júla', oktobra: 'októbra',
  unora: 'února', brezna: 'března', kvetna: 'května', cervna: 'června',
  cervence: 'července', zari: 'září', rijna: 'října',
};

function language(name: string): Lang {
  return name === 'Slovak' || name === 'Czech' ? name : 'English';
}

/** "2027-02-14" -> "14. februára" / "14. února" / "14 February". */
export function formatDate(iso: string, languageName: string): string {
  const lang = language(languageName);
  const month = MONTHS[lang][Number(iso.slice(5, 7)) - 1];
  const day = Number(iso.slice(8, 10));
  const word = DIACRITICS[month] ?? month;
  return lang === 'English' ? `${day} ${word}` : `${day}. ${word}`;
}

const THING: Record<Category, Record<Lang, string>> = {
  club: { Slovak: 'line-up', Czech: 'line-up', English: 'lineup' },
  festival: { Slovak: 'line-up', Czech: 'line-up', English: 'lineup' },
  promoter: { Slovak: 'line-up', Czech: 'line-up', English: 'lineup' },
  label: { Slovak: 'release', Czech: 'release', English: 'release' },
  venue: { Slovak: 'termin', Czech: 'termin', English: 'date' },
  agency: { Slovak: 'roster', Czech: 'roster', English: 'roster' },
  other: { Slovak: 'program', Czech: 'program', English: 'programme' },
};

const POSSESSIVE: Record<Lang, string> = { Slovak: 'Vas', Czech: 'Vas', English: 'Your' };
/** Every noun in THING is masculine, so one form is enough - but only just. */
const POSSESSIVE_FULL: Record<Lang, string> = { Slovak: 'Váš', Czech: 'Váš', English: 'Your' };
const THING_FULL: Record<string, string> = { termin: 'termín' };

/** Categories whose subject reads better as "their name, their date". */
const NAMED_SUBJECT: Category[] = ['venue', 'agency'];

export interface Copy {
  /** Prospect-facing, in the market's language. */
  subject: string;
  /** Operator-facing: what to make and what to say it is for. */
  angle: string;
  /** The language the body has to be written in before it goes out. */
  body_language: Lang;
}

export function writeCopy(a: Assessment): Copy {
  const lang = language(a.market.outreach_language);
  const name = a.lead.company || a.lead.domain || a.lead.instagram || 'them';
  // The subject gets the date as they would write it; the angle gets the ISO
  // date, because it is a note to the person recording and an unambiguous one
  // matters more there than a natural one.
  const spoken = a.occasion ? formatDate(a.occasion.date, lang) : null;
  const thingKey = THING[a.lead.category][lang];
  const thing = THING_FULL[thingKey] ?? thingKey;

  let subject: string;
  if (NAMED_SUBJECT.includes(a.lead.category)) {
    subject = spoken ? `${name} ${spoken}` : `${name} - ${thing}`;
  } else if (spoken) {
    subject = `${POSSESSIVE_FULL[lang]} ${thing} ${spoken}`;
  } else {
    subject = `${name} - ${thing}`;
  }

  return { subject, angle: writeAngle(a, a.occasion?.date ?? null), body_language: lang };
}

function writeAngle(a: Assessment, date: string | null): string {
  const name = a.lead.company || 'them';
  const when = date ?? 'their next announcement';
  const posts = a.lead.posts_30d === null ? 'unknown cadence' : `${a.lead.posts_30d} posts/30d`;
  const video = a.axes.find((x) => x.key === 'posts_video');
  const base = ANGLE[a.lead.category](name, when);
  const proof = 'Show the open-air reel first - made for someone exactly like them - then this.';
  const caveat = video?.state === 'unknown'
    ? ' Their site could not be read, so check the account before recording.'
    : '';
  return `${base} ${proof} (${posts}.)${caveat}`;
}

const ANGLE: Record<Category, (name: string, when: string) => string> = {
  club: (name, when) =>
    `A 15-second vertical teaser for the ${when} night at ${name}, cut from one evening of footage and `
    + 'posted the week before rather than the day of.',
  festival: (name, when) =>
    `A 30-second phase-one line-up reveal for ${name} ${when}, vertical, built so the artists on it can `
    + 'share it from their own accounts.',
  promoter: (_name, when) =>
    `One teaser per event on the same template, starting with ${when}, so every announcement looks like it `
    + 'came from the same room.',
  label: (_name, when) =>
    `A 15-second loop for the ${when} release: one visual idea, the hook, the date card - the cut an artist `
    + 'actually reposts.',
  venue: (name, when) =>
    `A room reel that shows ${name} full, which is the thing a promoter books a venue for, cut in time for ${when}.`,
  agency: (name, when) =>
    `One shoot at a ${name} night, cut down to a clip per act on the roster, delivered before ${when}.`,
  other: (_name, when) =>
    `A 15-second vertical cut for ${when}, made the way the open-air reel was made: one evening of footage, `
    + 'their own crowd.',
};

/** Subjects that are about us. The whole point is that this one is about them. */
const ABOUT_US = /\b(studio|creative|video production|introduction|services|proposal|offer|collaborat|partnership|quick question|opportunit|reaching out|just checking)\b/i;

export function subjectProblems(subject: string, a: Assessment): string[] {
  const problems: string[] = [];
  const trimmed = subject.trim();
  if (trimmed.length < 6) problems.push('Subject is too short to mean anything.');
  if (trimmed.length > 60) problems.push('Subject is over 60 characters and will be cut off on a phone.');
  if (ABOUT_US.test(trimmed)) problems.push('Subject is about us, not about them.');

  const theirs = [
    a.lead.company.split(/\s+/)[0],
    a.lead.domain?.split('.')[0] ?? '',
    a.lead.instagram ?? '',
  ].filter((s) => s.length >= 3);
  const names_them = theirs.some((s) => trimmed.toLowerCase().includes(s.toLowerCase()));
  const possessive = new RegExp(`^(${Object.values(POSSESSIVE).join('|')})\\b`, 'i');
  if (!names_them && !possessive.test(trimmed.normalize('NFD').replace(/[̀-ͯ]/g, ''))) {
    problems.push('Subject names neither them nor their thing.');
  }
  return problems;
}

/**
 * The piece we would make, as a short key.
 *
 * It goes on the front of the angle cell so that the question worth asking
 * after two weeks - which category and which angle produced replies - can be
 * answered from the sheet alone, with no second system to keep in step. The
 * Loom half matters as much as the piece: it is the difference between a video
 * recorded for them and one recorded for everyone.
 */
const PIECE: Record<Category, string> = {
  club: 'teaser',
  festival: 'reveal',
  promoter: 'series',
  label: 'loop',
  venue: 'room-reel',
  agency: 'cutdowns',
  other: 'teaser',
};

export function angleKey(a: Assessment): string {
  const loom = a.score >= PERSONAL_LOOM_FROM ? 'personal' : 'standard';
  return `${PIECE[a.lead.category]}/${loom}`;
}

export function formatAngleCell(key: string, prose: string): string {
  return `${key} - ${prose}`;
}

export function parseAngleCell(cell: string): { key: string; prose: string } {
  const at = cell.indexOf(' - ');
  if (at < 0) return { key: '', prose: cell.trim() };
  return { key: cell.slice(0, at).trim(), prose: cell.slice(at + 3).trim() };
}
