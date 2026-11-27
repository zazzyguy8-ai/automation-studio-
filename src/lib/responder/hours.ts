import type { DayHours, HolidayClosure, Scenario } from './types';

/**
 * Which of the four messages a missed call should get.
 *
 * Deliberately pure arithmetic over a "minute of week" (Monday 00:00 = 0) with
 * no Date involved in the decision. Two reasons:
 *
 *  1. The rule actually runs on a handset that is already in local time. Doing
 *     timezone maths here would create a second source of truth that disagrees
 *     with the device twice a year, at 03:00, on the days nobody is testing.
 *  2. A test that depends on the machine's clock is a test that passes in CI
 *     and fails on a laptop in a different zone.
 *
 * The caller converts a real moment into a minute-of-week once, at the edge.
 */

export const DAY_NAMES = [
  'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota', 'nedeľa',
] as const;

/** "v pondelok" but "vo štvrtok" — the preposition changes before š. */
const DAY_LOCATIVE = [
  'v pondelok', 'v utorok', 'v stredu', 'vo štvrtok', 'v piatok', 'v sobotu', 'v nedeľu',
] as const;

const MONTH_GENITIVE = [
  'januára', 'februára', 'marca', 'apríla', 'mája', 'júna',
  'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra',
] as const;

export const MINUTES_PER_DAY = 1440;
export const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

/** Mon-Fri 7:30-17:00, Sat 8:00-12:00, Sun closed. A typical SK workshop. */
export function defaultHours(): DayHours[] {
  return [
    { day: 0, open_min: 7 * 60 + 30, close_min: 17 * 60 },
    { day: 1, open_min: 7 * 60 + 30, close_min: 17 * 60 },
    { day: 2, open_min: 7 * 60 + 30, close_min: 17 * 60 },
    { day: 3, open_min: 7 * 60 + 30, close_min: 17 * 60 },
    { day: 4, open_min: 7 * 60 + 30, close_min: 17 * 60 },
    { day: 5, open_min: 8 * 60, close_min: 12 * 60 },
    { day: 6, open_min: null, close_min: null },
  ];
}

export function hhmm(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** JS getDay() is Sunday-first; this project is Monday-first. */
export function isoDay(d: Date): number {
  return (d.getDay() + 6) % 7;
}

export function minuteOfWeek(d: Date): number {
  return isoDay(d) * MINUTES_PER_DAY + d.getHours() * 60 + d.getMinutes();
}

export interface HoursProblem { day: number; problem: string }

/**
 * Reject hours that cannot be read off a door.
 *
 * Overnight shifts (open 22:00, close 06:00) are rejected rather than
 * supported: no workshop in this ICP runs them, and silently accepting the
 * wrapped range would make "after hours" mean the opposite of what the owner
 * intended for 16 hours a day.
 */
export function validateHours(hours: DayHours[]): HoursProblem[] {
  const problems: HoursProblem[] = [];
  const seen = new Set<number>();
  for (const h of hours) {
    if (seen.has(h.day)) problems.push({ day: h.day, problem: `${DAY_NAMES[h.day]} je v zozname dvakrát.` });
    seen.add(h.day);
    const open = h.open_min;
    const close = h.close_min;
    if (open === null && close === null) continue;
    if (open === null || close === null) {
      problems.push({ day: h.day, problem: `${DAY_NAMES[h.day]}: chýba otvorenie alebo zatvorenie. Zatvorený deň má obe prázdne.` });
      continue;
    }
    if (close <= open) {
      problems.push({
        day: h.day,
        problem: `${DAY_NAMES[h.day]}: zatvára (${hhmm(close)}) skôr než otvára (${hhmm(open)}). Nočná zmena nie je podporovaná.`,
      });
    }
  }
  for (let d = 0; d < 7; d += 1) {
    if (!seen.has(d)) problems.push({ day: d, problem: `${DAY_NAMES[d]} chýba v hodinách.` });
  }
  return problems;
}

function dayOf(hours: DayHours[], day: number): DayHours | undefined {
  return hours.find((h) => h.day === day);
}

/** Inclusive on both ends, comparing ISO date strings directly. */
export function inHolidayClosure(dateIso: string, holiday: HolidayClosure | null): boolean {
  if (!holiday) return false;
  return dateIso >= holiday.from && dateIso <= holiday.to;
}

export interface ClassifyInput {
  minute_of_week: number;
  hours: DayHours[];
  /** ISO date of the same moment, only needed to check the holiday window. */
  date_iso?: string;
  holiday?: HolidayClosure | null;
}

export function classify(input: ClassifyInput): Scenario {
  const { minute_of_week, hours } = input;
  if (input.date_iso && inHolidayClosure(input.date_iso, input.holiday ?? null)) return 'holiday';

  const day = Math.floor(minute_of_week / MINUTES_PER_DAY) % 7;
  const minute = minute_of_week % MINUTES_PER_DAY;
  const today = dayOf(hours, day);
  if (!today || today.open_min === null || today.close_min === null) return 'closed_day';
  if (minute >= today.open_min && minute < today.close_min) return 'open_busy';
  return 'after_hours';
}

export interface NextOpen {
  /** Days ahead: 0 = later today. */
  in_days: number;
  day: number;
  open_min: number;
  /** "dnes od 7:30", "zajtra od 8:00", "v pondelok od 7:30". */
  phrase: string;
}

/**
 * When they next open, phrased for an SMS.
 *
 * Returns null when every day is closed — which is a data error, not a
 * business that never opens, and the caller surfaces it rather than printing
 * "otvárame nikdy".
 */
export function nextOpen(minuteOfWeekNow: number, hours: DayHours[]): NextOpen | null {
  const nowDay = Math.floor(minuteOfWeekNow / MINUTES_PER_DAY) % 7;
  const nowMin = minuteOfWeekNow % MINUTES_PER_DAY;

  for (let ahead = 0; ahead < 8; ahead += 1) {
    const day = (nowDay + ahead) % 7;
    const h = dayOf(hours, day);
    if (!h || h.open_min === null) continue;
    if (ahead === 0 && nowMin >= h.open_min) continue; // already past today's opening
    const phrase = ahead === 0
      ? `dnes od ${hhmm(h.open_min)}`
      : ahead === 1
        ? `zajtra od ${hhmm(h.open_min)}`
        : `${DAY_LOCATIVE[day]} od ${hhmm(h.open_min)}`;
    return { in_days: ahead, day, open_min: h.open_min, phrase };
  }
  return null;
}

/**
 * A time-independent description of when they open, for use INSIDE an SMS.
 *
 * This exists because of a bug that only shows up in production. `nextOpen`
 * returns a relative phrase ("zajtra od 7:30") computed at the moment the plan
 * is built - but the text it goes into is written once into a static rule on
 * the handset, and that rule fires at arbitrary times for months afterwards.
 * A message generated on a Thursday evening would keep telling a Tuesday
 * caller that the shop opens "zajtra", and a Saturday caller that it opens
 * "dnes". Correct when generated, wrong on almost every send.
 *
 * So anything baked into a message has to be absolute. This collapses the week
 * into one phrase that stays true whenever it is read:
 *
 *   "v pracovné dni od 7:30"                weekdays share an opening time
 *   "v pracovné dni od 7:30, v sobotu od 8:00"   Saturday differs
 *   "podľa otváracích hodín"                nothing regular to state
 *
 * `nextOpen` is still the right answer for showing the operator what a call
 * right now would get - it is just not safe to write into the text.
 */
export function openingPhrase(hours: DayHours[]): string {
  const at = (day: number) => hours.find((h) => h.day === day)?.open_min ?? null;

  const weekdayTimes = [0, 1, 2, 3, 4].map(at).filter((t): t is number => t !== null);
  const uniqueWeekday = [...new Set(weekdayTimes)];
  const sat = at(5);
  const sun = at(6);

  // Phrased as compactly as it can be while staying true, because every
  // character here comes out of the 160 the message has to live in. "od 7:30"
  // already implies the working week; naming the week as well cost 15
  // characters and pushed three of the twelve variants into a second segment.
  const parts: string[] = [];
  if (uniqueWeekday.length === 1) parts.push(`od ${hhmm(uniqueWeekday[0]!)}`);
  else if (uniqueWeekday.length > 1) parts.push(`od ${hhmm(Math.min(...uniqueWeekday))}`);

  // The weekend is stated only when it differs - a Saturday caller reading
  // "otvárame od 7:30" would otherwise assume Saturday is closed.
  if (sat !== null && sat !== uniqueWeekday[0]) parts.push(`v sobotu od ${hhmm(sat)}`);
  if (sun !== null && sun !== uniqueWeekday[0]) parts.push(`v nedeľu od ${hhmm(sun)}`);

  return parts.length > 0 ? parts.join(', ') : 'podľa otváracích hodín';
}

/** "4. januára", for the holiday message. */
export function slovakDate(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return dateIso;
  return `${d}. ${MONTH_GENITIVE[m - 1]}`;
}

/** "v pondelok 4. januára" — the holiday reopen promise. */
export function slovakReopenPhrase(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return dateIso;
  const day = isoDay(new Date(Date.UTC(y, m - 1, d)));
  return `${DAY_LOCATIVE[day]} ${slovakDate(dateIso)}`;
}
