/**
 * The video that does the selling.
 *
 * One general Loom, remade when it stops working, with a single personalised
 * part: the first fifteen seconds. That is the only part worth re-recording
 * and it is the part that gets watched, so it is re-recorded for a four and a
 * five and left alone for a three.
 *
 * The beats are here as data rather than in a notes app because the thing that
 * degrades first in outbound is the video getting longer. Sixty seconds is
 * enforced below.
 */
import type { Assessment } from './score';
import { PERSONAL_LOOM_FROM } from './score';
import type { Copy } from './angle';

export const MAX_SECONDS = 60;

export interface Beat {
  /** Seconds from the start. */
  at: number;
  what: string;
}

export const LOOM_BEATS: Beat[] = [
  { at: 0, what: 'The open-air reel playing. No voiceover for three seconds - let it run.' },
  { at: 3, what: 'Who we are, one sentence. Not a history of the studio.' },
  { at: 10, what: 'What this costs in time and money against a shoot: the comparison, not the price list.' },
  { at: 25, what: 'Two more pieces of work. Two, not the whole reel.' },
  { at: 40, what: 'What we would do for a promoter specifically.' },
];

export interface LoomPlan {
  kind: 'standard' | 'personal';
  url: string | null;
  beats: Beat[];
  /** The fifteen seconds to re-record for this company, or null for a three. */
  opener: string | null;
  problems: string[];
}

const mmss = (s: number) => `0:${String(s).padStart(2, '0')}`;
export const beatLabel = (b: Beat) => `${mmss(b.at)} ${b.what}`;

export function loomPlan(a: Assessment, copy: Copy): LoomPlan {
  const url = process.env.LOOM_URL ?? null;
  const problems: string[] = [];
  if (!url) problems.push('LOOM_URL is not set - the email has one job and it is to get that video watched.');
  const last = LOOM_BEATS[LOOM_BEATS.length - 1];
  if (last.at >= MAX_SECONDS) problems.push(`The beats run past ${MAX_SECONDS}s. Cut it.`);

  if (a.score < PERSONAL_LOOM_FROM) {
    return { kind: 'standard', url, beats: LOOM_BEATS, opener: null, problems };
  }

  const handle = a.lead.instagram ? `@${a.lead.instagram}` : (a.lead.domain ?? a.lead.company);
  const occasion = a.occasion ? `their ${a.occasion.date} date` : 'their next announcement';
  return {
    kind: 'personal',
    url,
    beats: LOOM_BEATS,
    opener:
      `Re-record 0:00-0:15 only: ${handle} open on screen, say "${a.lead.company}" out loud, name ${occasion}, `
      + `then say what you would cut for it - ${copy.angle.split(/[.,]/)[0]}. Everything after 0:15 stays as it is.`,
    problems,
  };
}
