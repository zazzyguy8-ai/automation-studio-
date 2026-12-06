/**
 * Five points, one each, and three is the floor.
 *
 * The axes are the ones that decide whether a promoter can be sold a video
 * this month, and nothing else is scored. Two of them come from the scraper's
 * row, two from the company's own site, and one - whether their current video
 * is beatable - from a human, because there is no honest way to read "their
 * content is already excellent" off a page.
 *
 * An axis has three states rather than two. `unknown` exists because a site
 * that returned 403, and a company with no website at all, are not evidence of
 * a company that posts no video; scoring them as `denied` quietly throws away
 * the Instagram-native promoters, which in this vertical is most of them.
 */
import { getMarket, type Market } from '@/lib/discovery/markets';
import { credibleUpcoming, type EventEvidence, type SiteLook } from './evidence';
import { isRoleAddress, type ScrapedLead, type Verdict } from './sheet';

export type AxisKey = 'posts_video' | 'active' | 'something_coming' | 'beatable' | 'reachable';
export type AxisState = 'awarded' | 'denied' | 'unknown';

export interface Axis {
  key: AxisKey;
  label: string;
  state: AxisState;
  /** One line, naming the evidence. This is what makes the score auditable. */
  note: string;
}

/** posts_30d at or above this is an account someone is actually running. */
export const ACTIVE_POSTS_30D = 4;
/** Silent for longer than this and the account - and usually the company - is done. */
export const DEAD_ACCOUNT_DAYS = 90;
/** Below this nothing is ever written to. */
export const SCORE_FLOOR = 3;
/** At or above this the Loom opener gets re-recorded for them by name. */
export const PERSONAL_LOOM_FROM = 4;

export interface ScoreInput {
  lead: ScrapedLead;
  /** Null when there was no domain to look at. */
  site: SiteLook | null;
  /**
   * The human's call on whether we can beat what they are posting. Left
   * unassessed it is not awarded, which caps the score at 4 - deliberately,
   * because a 5 should mean somebody actually looked.
   */
  beatable?: boolean | null;
  today: string;
  /**
   * Set only when the operator has read the market note and decided to email a
   * consent market anyway. Mirrors the approval ack in the outreach engine.
   */
  acknowledgeConsentMarkets?: boolean;
}

export interface Assessment {
  lead: ScrapedLead;
  score: number;
  verdict: Verdict;
  why: string;
  axes: Axis[];
  /** Reasons this row is a skip whatever it scored. */
  blockers: string[];
  market: Market;
  /** The event the email has a reason to be about, if there is one. */
  occasion: EventEvidence | null;
  site: SiteLook | null;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function videoAxis(site: SiteLook | null): Axis {
  const label = 'Posts video already';
  if (!site) {
    return {
      key: 'posts_video', label, state: 'unknown',
      note: 'No domain in the row, so there was no site to read. Check the account by hand.',
    };
  }
  if (!site.read) {
    return { key: 'posts_video', label, state: 'unknown', note: `Site could not be read: ${site.reason}` };
  }
  if (site.video.length === 0) {
    return {
      key: 'posts_video', label, state: 'denied',
      note: `No video on ${site.pages_read} page(s) of ${site.root_url} - flyers only, so there is no budget line for this yet.`,
    };
  }
  const first = site.video[0];
  return {
    key: 'posts_video', label, state: 'awarded',
    note: `${site.video.length} video embed(s), e.g. ${first.platform} on ${first.page}.`,
  };
}

function activeAxis(lead: ScrapedLead, today: string): Axis {
  const label = `Active (posts_30d >= ${ACTIVE_POSTS_30D})`;
  if (lead.posts_30d === null) {
    return {
      key: 'active', label, state: 'unknown',
      note: 'The scraper left posts_30d empty, so activity is unmeasured.',
    };
  }
  if (lead.posts_30d >= ACTIVE_POSTS_30D) {
    const age = lead.last_post ? ` Last post ${daysBetween(lead.last_post, today)} day(s) ago.` : '';
    return { key: 'active', label, state: 'awarded', note: `${lead.posts_30d} posts in 30 days.${age}` };
  }
  return { key: 'active', label, state: 'denied', note: `${lead.posts_30d} post(s) in 30 days.` };
}

function comingAxis(site: SiteLook | null, today: string): { axis: Axis; occasion: EventEvidence | null } {
  const label = 'Has something coming';
  if (!site || !site.read) {
    return {
      axis: {
        key: 'something_coming', label, state: 'unknown',
        note: site ? `Site could not be read: ${site.reason}` : 'No domain in the row; check their account for a dated post.',
      },
      occasion: null,
    };
  }
  const credible = credibleUpcoming(site.upcoming);
  if (credible.length === 0) {
    return {
      axis: {
        key: 'something_coming', label, state: 'denied',
        note: `Nothing dated after ${today} on ${site.root_url} - no reason for them to need something this month.`,
      },
      occasion: null,
    };
  }
  const next = credible[0];
  return {
    axis: {
      key: 'something_coming', label, state: 'awarded',
      note: `${next.date}${next.year_assumed ? ' (year inferred)' : ''}: "${next.quote}" on ${next.page}.`,
    },
    occasion: next,
  };
}

function beatableAxis(beatable: boolean | null | undefined): Axis {
  const label = 'Their current video is beatable';
  if (beatable === true) {
    return { key: 'beatable', label, state: 'awarded', note: 'Assessed by hand: we can beat what they are posting.' };
  }
  if (beatable === false) {
    return {
      key: 'beatable', label, state: 'denied',
      note: 'Assessed by hand: their content is already good. A bad first client, not a good lead.',
    };
  }
  return {
    key: 'beatable', label, state: 'unknown',
    note: 'Nobody has watched their last three posts. There is no mechanical read of this, so the point stays unawarded.',
  };
}

function reachableAxis(lead: ScrapedLead): Axis {
  const label = 'Reachable';
  if (!lead.email) {
    return {
      key: 'reachable', label, state: 'denied',
      note: 'No address in the row, and we never construct one from the domain.',
    };
  }
  if (!isRoleAddress(lead.email)) {
    return {
      key: 'reachable', label, state: 'denied',
      note: `${lead.email} looks like a named person: personal data under GDPR, where booking@ is a business `
        + 'contact published to be written to. Find the role address first.',
    };
  }
  return { key: 'reachable', label, state: 'awarded', note: `${lead.email} is a role address.` };
}

/** Reasons that override the score entirely. */
function findBlockers(lead: ScrapedLead, market: Market, today: string, ack: boolean): string[] {
  const blockers: string[] = [];
  if (!lead.email) blockers.push('No address to write to.');
  if (lead.last_post && daysBetween(lead.last_post, today) > DEAD_ACCOUNT_DAYS) {
    blockers.push(`Last post was ${daysBetween(lead.last_post, today)} days ago - a dead account is a dead company.`);
  }
  // Not a scoring problem; a channel problem. The lead may be perfect and
  // still not be emailable from here.
  if (market.outreach_risk === 'high' && !ack) {
    blockers.push(
      `${market.name} requires prior consent for commercial email. ${market.outreach_note} `
      + 'Use the phone, their form, or Instagram instead.',
    );
  }
  return blockers;
}

function decide(score: number, axes: Axis[], blockers: string[]): Verdict {
  if (blockers.length > 0) return 'skip';
  const coming = axes.find((a) => a.key === 'something_coming')!;
  if (score >= SCORE_FLOOR) {
    // The why has to be a reason to write today, and "something coming" is the
    // only axis that is about today. Without it there is a good company here
    // and nothing to say to it yet.
    return coming.state === 'awarded' ? 'send' : 'later';
  }
  // Short of the floor only because we could not look: that is our gap, not
  // their disqualification.
  return axes.some((a) => a.state === 'unknown') ? 'later' : 'skip';
}

export function assess(input: ScoreInput): Assessment {
  const { lead, site, today } = input;
  const market = getMarket(lead.country);
  const coming = comingAxis(site, today);
  const axes: Axis[] = [
    videoAxis(site),
    activeAxis(lead, today),
    coming.axis,
    beatableAxis(input.beatable),
    reachableAxis(lead),
  ];
  const score = axes.filter((a) => a.state === 'awarded').length;
  const blockers = findBlockers(lead, market, today, input.acknowledgeConsentMarkets ?? false);
  const verdict = decide(score, axes, blockers);

  return {
    lead, score, verdict, axes, blockers, market,
    occasion: coming.occasion,
    site,
    why: writeWhy({ lead, score, verdict, axes, blockers, market, occasion: coming.occasion, site, today }),
  };
}

/**
 * One line: the specific reason this company, today.
 *
 * The test is whether it could be pasted into another row unchanged. If it
 * could, the lead was not qualified - it was merely present - and
 * `whyProblems()` below refuses it.
 */
function writeWhy(a: Omit<Assessment, 'why'> & { today: string }): string {
  const name = a.lead.company || a.lead.domain || a.lead.instagram || 'this row';
  if (a.blockers.length > 0) return `${name}: ${a.blockers[0]}`;

  const parts: string[] = [];
  if (a.occasion) {
    parts.push(`${name} has ${a.occasion.date} coming ("${a.occasion.quote.slice(0, 90)}")`);
  } else {
    parts.push(`${name} has nothing dated on its site after ${a.today}`);
  }
  const video = a.axes.find((x) => x.key === 'posts_video')!;
  if (video.state === 'awarded') parts.push(`posts video (${a.site && a.site.read ? a.site.video[0].platform : 'embedded'})`);
  if (video.state === 'denied') parts.push('posts flyers, not video');
  if (video.state === 'unknown') parts.push('site unreadable, so check the account by hand');

  const active = a.axes.find((x) => x.key === 'active')!;
  if (a.lead.posts_30d !== null) parts.push(`${a.lead.posts_30d} posts/30d`);
  else if (active.state === 'unknown') parts.push('activity unmeasured');

  if (a.lead.email) parts.push(isRoleAddress(a.lead.email) ? `${a.lead.email}` : `only ${a.lead.email}, a named person`);
  return `${parts.join('; ')}.`;
}

/**
 * Whether a why earns the row it is written on.
 *
 * It has to name something that belongs to this company and nothing else: the
 * company, the domain, the handle, or a date read off their page.
 */
export function whyProblems(why: string, lead: ScrapedLead): string[] {
  const problems: string[] = [];
  if (why.trim().length < 20) problems.push('why is too short to be a reason.');
  const specifics = [
    lead.company.split(/\s+/)[0],
    lead.domain ?? '',
    lead.instagram ?? '',
    lead.email ?? '',
  ].filter((s) => s.length >= 3);
  const hasDate = /\b\d{4}-\d{2}-\d{2}\b/.test(why);
  const hasSpecific = specifics.some((s) => why.toLowerCase().includes(s.toLowerCase()));
  if (!hasDate && !hasSpecific) {
    problems.push('why names nothing that belongs to this company - it would paste into any other row.');
  }
  return problems;
}
