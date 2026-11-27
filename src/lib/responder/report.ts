import type { Estimate } from '@/lib/types';
import type { CallRecord } from './calllog';
import { maskNumber } from './calllog';
import { DAY_NAMES, classify, hhmm, minuteOfWeek } from './hours';
import type { DayHours, HolidayClosure, Scenario } from './types';

/**
 * What the shop's own call log says, and what it is worth.
 *
 * The split between measured and estimated is the entire point of this file,
 * and it is enforced by the types: counts are plain numbers because they were
 * counted from real records, and the money figure is an `Estimate` carrying
 * low/base/high plus the assumptions that produced it. The owner can argue
 * with the euros. He cannot argue with "47 calls, 31 never rang back" - it is
 * his phone.
 *
 * That is also why this is the free thing we hand over before selling
 * anything: it costs nothing, installs nothing, and the prospect proves his
 * own problem with his own data.
 */

export interface ReportOptions {
  hours: DayHours[];
  holiday?: HolidayClosure | null;
  /**
   * How long after a missed call an outgoing call still counts as recovery.
   * 24h by default: a callback the next morning is a save, three days later
   * is not - by then the customer has rung someone else.
   */
  callback_window_hours?: number;
  /** Numbers that are not customers (suppliers, staff, the owner's own). */
  exclude?: string[];
  value?: Partial<ValueAssumptions>;
}

export interface ValueAssumptions {
  /** Share of unreturned callers assumed to have been real work, 0-1. */
  job_rate: number;
  /** Average value of one job, EUR. Ask the owner - this is his number. */
  avg_job_value_eur: number;
  /** Spread applied around the base to produce the low/high bounds, 0-1. */
  spread: number;
}

/**
 * Deliberately conservative placeholders, and placeholders is all they are.
 * The first thing to do on the call is replace `avg_job_value_eur` with what
 * the owner actually says - at which point the estimate stops being ours.
 */
export const DEFAULT_VALUE: ValueAssumptions = {
  job_rate: 0.25,
  avg_job_value_eur: 180,
  spread: 0.5,
};

export interface CallerSummary {
  number_masked: string;
  missed: number;
  called_back: boolean;
  first_at: string;
  last_at: string;
}

export interface CallReport {
  period: { from: string; to: string; days: number };
  /** Measured. Every one of these came off the phone. */
  counted: {
    rows_read: number;
    total_calls: number;
    missed_calls: number;
    unique_callers: number;
    /** Callers with a missed call and no callback inside the window. */
    never_called_back: number;
    missed_from_repeat_callers: number;
    answered_calls: number;
  };
  /** Missed calls split by what the shop was doing at the time. */
  by_scenario: Array<{ scenario: Scenario; label: string; missed: number; share: number }>;
  by_weekday: Array<{ day: number; label: string; missed: number }>;
  busiest_hours: Array<{ hour: number; label: string; missed: number }>;
  /** Worst offenders first: most missed calls, never returned. */
  worst_callers: CallerSummary[];
  /** The only number here that is not measured. */
  value_at_risk: Estimate;
  /** Plain sentences for the operator to read out. */
  headlines: string[];
  notes: string[];
}

const SCENARIO_LABEL: Record<Scenario, string> = {
  open_busy: 'počas otváracích hodín',
  after_hours: 'po zatvorení',
  closed_day: 'v zatvorený deň',
  holiday: 'počas dovolenky',
};

const iso = (d: Date) => d.toISOString();
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Missed and rejected both mean "a customer did not get through". */
const isMissed = (c: CallRecord) => c.type === 'missed' || c.type === 'rejected';

export function buildCallReport(calls: CallRecord[], options: ReportOptions): CallReport {
  const windowMs = (options.callback_window_hours ?? 24) * 3600_000;
  const excluded = new Set(options.exclude ?? []);
  const value = { ...DEFAULT_VALUE, ...(options.value ?? {}) };
  const notes: string[] = [];

  const usable = calls.filter((c) => !excluded.has(c.number));
  if (usable.length === 0) {
    const now = new Date();
    return emptyReport(now, calls.length, notes.concat('Vo výpise nie sú žiadne použiteľné hovory.'), value);
  }

  const from = usable[0]!.at;
  const to = usable[usable.length - 1]!.at;
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86_400_000));

  const missed = usable.filter(isMissed);
  const answered = usable.filter((c) => c.type === 'incoming' && (c.duration_s ?? 0) > 0);

  /* Per-caller recovery ------------------------------------------------ */

  const byNumber = new Map<string, CallRecord[]>();
  for (const c of usable) {
    const list = byNumber.get(c.number) ?? [];
    list.push(c);
    byNumber.set(c.number, list);
  }

  const callers: CallerSummary[] = [];
  let neverCalledBack = 0;
  let missedFromRepeat = 0;

  for (const [number, records] of byNumber) {
    const theirMissed = records.filter(isMissed);
    if (theirMissed.length === 0) continue;
    if (theirMissed.length > 1) missedFromRepeat += theirMissed.length;

    // Recovered if, after any missed call, the shop rang out to them OR they
    // got through on a later attempt - both mean contact was actually made.
    const recovered = theirMissed.some((m) => records.some((r) =>
      r.at.getTime() > m.at.getTime()
      && r.at.getTime() - m.at.getTime() <= windowMs
      && (r.type === 'outgoing' || (r.type === 'incoming' && (r.duration_s ?? 0) > 0))));

    if (!recovered) neverCalledBack += 1;
    callers.push({
      number_masked: maskNumber(number),
      missed: theirMissed.length,
      called_back: recovered,
      first_at: iso(theirMissed[0]!.at),
      last_at: iso(theirMissed[theirMissed.length - 1]!.at),
    });
  }

  /* Breakdowns --------------------------------------------------------- */

  const scenarioCounts = new Map<Scenario, number>();
  const weekdayCounts = new Array(7).fill(0) as number[];
  const hourCounts = new Array(24).fill(0) as number[];

  for (const m of missed) {
    const scenario = classify({
      minute_of_week: minuteOfWeek(m.at),
      hours: options.hours,
      date_iso: isoDate(m.at),
      holiday: options.holiday ?? null,
    });
    scenarioCounts.set(scenario, (scenarioCounts.get(scenario) ?? 0) + 1);
    weekdayCounts[(m.at.getDay() + 6) % 7] += 1;
    hourCounts[m.at.getHours()] += 1;
  }

  const by_scenario = [...scenarioCounts.entries()]
    .map(([scenario, count]) => ({
      scenario,
      label: SCENARIO_LABEL[scenario],
      missed: count,
      share: missed.length === 0 ? 0 : count / missed.length,
    }))
    .sort((a, b) => b.missed - a.missed);

  const busiest_hours = hourCounts
    .map((count, hour) => ({ hour, label: `${hhmm(hour * 60)}–${hhmm((hour + 1) * 60 % 1440)}`, missed: count }))
    .filter((h) => h.missed > 0)
    .sort((a, b) => b.missed - a.missed)
    .slice(0, 5);

  /* Value --------------------------------------------------------------- */

  const base = Math.round(neverCalledBack * value.job_rate * value.avg_job_value_eur);
  const value_at_risk: Estimate = {
    label: 'Hodnota nevrátených hovorov za obdobie',
    unit: 'EUR',
    low: Math.round(base * (1 - value.spread)),
    base,
    high: Math.round(base * (1 + value.spread)),
    confidence: 'assumed',
    assumptions: [
      `${neverCalledBack} volajúcich nedostalo spätný hovor do ${options.callback_window_hours ?? 24} h — toto je spočítané z výpisu, nie odhadnuté.`,
      `Predpoklad: ${Math.round(value.job_rate * 100)} % z nich bola reálna zákazka.`,
      `Predpoklad: priemerná zákazka ${value.avg_job_value_eur} €. Toto číslo si vypýtaj od majiteľa — jeho odhad je lepší než náš.`,
      `Rozpätie ±${Math.round(value.spread * 100)} % okolo strednej hodnoty.`,
    ],
    is_estimate: true,
  };

  /* Headlines ----------------------------------------------------------- */

  const outsideHours = by_scenario
    .filter((s) => s.scenario !== 'open_busy')
    .reduce((sum, s) => sum + s.missed, 0);

  const headlines: string[] = [
    `Za ${days} dní Vám ušlo ${missed.length} hovorov od ${callers.length} ľudí.`,
    `${neverCalledBack} z nich ste nikdy nezavolali naspäť.`,
  ];
  if (outsideHours > 0 && missed.length > 0) {
    headlines.push(
      `${outsideHours} z tých hovorov (${Math.round(outsideHours / missed.length * 100)} %) prišlo mimo otváracích hodín — vtedy to nikto nezdvihne ani nemôže.`,
    );
  }
  const repeatCallers = callers.filter((c) => c.missed > 1).length;
  if (repeatCallers > 0) {
    headlines.push(`${repeatCallers} ľudí skúšalo volať viackrát. Tí Vás naozaj potrebovali.`);
  }
  if (busiest_hours.length > 0) {
    headlines.push(`Najhoršia hodina je ${busiest_hours[0]!.label} — ${busiest_hours[0]!.missed} zmeškaných.`);
  }

  if (days < 14) {
    notes.push(`Výpis pokrýva len ${days} dní. Na rozhovor s majiteľom je lepších 30 — čísla potom nevyzerajú vybrané.`);
  }
  if (answered.length === 0) {
    notes.push('Vo výpise nie je ani jeden prijatý hovor. Export je pravdepodobne filtrovaný len na zmeškané, takže "nezavolali naspäť" môže byť nadhodnotené.');
  }
  const unparsed = usable.filter((c) => c.raw_number).length;
  if (unparsed > 0) {
    notes.push(`${unparsed} hovorov má nečitateľné číslo (skryté číslo alebo skrátená linka). Počítajú sa do zmeškaných, ale spárovať spätný hovor sa pri nich nedá.`);
  }

  return {
    period: { from: iso(from), to: iso(to), days },
    counted: {
      rows_read: calls.length,
      total_calls: usable.length,
      missed_calls: missed.length,
      unique_callers: callers.length,
      never_called_back: neverCalledBack,
      missed_from_repeat_callers: missedFromRepeat,
      answered_calls: answered.length,
    },
    by_scenario,
    by_weekday: weekdayCounts.map((missedCount, day) => ({
      day, label: DAY_NAMES[day]!, missed: missedCount,
    })),
    busiest_hours,
    worst_callers: callers
      .filter((c) => !c.called_back)
      .sort((a, b) => b.missed - a.missed)
      .slice(0, 10),
    value_at_risk,
    headlines,
    notes,
  };
}

function emptyReport(now: Date, rows: number, notes: string[], value: ValueAssumptions): CallReport {
  return {
    period: { from: iso(now), to: iso(now), days: 0 },
    counted: {
      rows_read: rows, total_calls: 0, missed_calls: 0, unique_callers: 0,
      never_called_back: 0, missed_from_repeat_callers: 0, answered_calls: 0,
    },
    by_scenario: [],
    by_weekday: DAY_NAMES.map((label, day) => ({ day, label, missed: 0 })),
    busiest_hours: [],
    worst_callers: [],
    value_at_risk: {
      label: 'Hodnota nevrátených hovorov za obdobie',
      unit: 'EUR', low: 0, base: 0, high: 0, confidence: 'assumed',
      assumptions: [`Žiadne hovory na vyhodnotenie. Priemerná zákazka ${value.avg_job_value_eur} €.`],
      is_estimate: true,
    },
    headlines: [],
    notes,
  };
}
