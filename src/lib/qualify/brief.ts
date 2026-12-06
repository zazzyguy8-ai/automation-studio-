/**
 * The brief the human writes the email from.
 *
 * Short, one link, one question, no attachment. The whole job of the email is
 * to get the video watched, so everything here exists to keep it to four lines
 * and to make sure each of them carries something only this company could
 * receive.
 *
 * It is a brief and not a draft on purpose. The subject line is written for
 * them (angle.ts); the body is not, because the one thing a cold email has to
 * prove is that a person looked, and four machine-written lines in their
 * language prove the opposite. The facts are assembled here so that writing
 * those lines takes a minute.
 */
import { senderConfigProblems, unsubscribeFooter } from '@/lib/engine/send';
import { subjectProblems, type Copy } from './angle';
import { loomPlan, type LoomPlan } from './loom';
import { whyProblems, type Assessment } from './score';
import type { Category } from './sheet';

export type Slot = 'observation' | 'proof' | 'offer' | 'close';

export interface BriefLine {
  slot: Slot;
  /** What this line has to carry. */
  rule: string;
  /** The specific fact for this company, already looked up. */
  fact: string;
}

export interface Brief {
  line: number;
  company: string;
  to: string | null;
  subject: string;
  angle: string;
  body_language: string;
  lines: BriefLine[];
  /** The one link. There is only ever one. */
  link: string | null;
  footer: string | null;
  loom: LoomPlan;
  /** Reasons this cannot be sent yet. Configuration first, then the row. */
  blockers: string[];
}

/** The reel that proves we have done this for someone exactly like them. */
export function proofReel(): { url: string | null; label: string } {
  return {
    url: process.env.PROOF_REEL_URL ?? null,
    label: process.env.PROOF_REEL_LABEL ?? 'the open-air promo reel we made last month',
  };
}

/**
 * Everything about the installation that stops an email going out.
 *
 * The main-domain check is the one that costs money to get wrong: cold volume
 * from the address real clients reply to burns the reputation of that address,
 * and a domain in spam filters stays there.
 */
export function draftConfigProblems(): string[] {
  const problems = [...senderConfigProblems()];
  if (!proofReel().url) {
    problems.push('PROOF_REEL_URL is not set - line two has no link, which is the only line that has to work.');
  }
  const main = process.env.MAIN_DOMAIN?.trim().toLowerCase().replace(/^www\./, '');
  const from = process.env.SENDER_EMAIL?.split('@')[1]?.trim().toLowerCase();
  if (main && from && (from === main || from.endsWith(`.${main}`))) {
    problems.push(
      `SENDER_EMAIL sends from ${from}, which is MAIN_DOMAIN. Cold volume from your main domain burns the `
      + 'reputation of the address real clients reply to. Send from a second domain and link to the main site '
      + 'in the body.',
    );
  }
  return problems;
}

const CLOSE: Record<Category, string> = {
  club: 'Want the 15-second cut for that night?',
  festival: 'Want a phase-one reveal cut?',
  promoter: 'Want one for your next event?',
  label: 'Want a loop for that release?',
  venue: 'Want a room reel before that date?',
  agency: 'Want clips for the roster from one night?',
  other: 'Want a 15-second cut for it?',
};

export function briefFor(a: Assessment, copy: Copy, line: number): Brief {
  const reel = proofReel();
  const loom = loomPlan(a, copy);
  const occasion = a.occasion;

  const observation = occasion
    ? `${occasion.date}, read off ${occasion.page}: "${occasion.quote}". Say this back to them in one clause - `
      + 'it is the proof a person looked.'
    : 'Nothing dated on their site. Do not invent an observation; this row is not a send.';

  const blockers = [
    ...draftConfigProblems(),
    ...loom.problems,
    ...subjectProblems(copy.subject, a).map((p) => `Subject: ${p}`),
    ...whyProblems(a.why, a.lead).map((p) => `Why: ${p}`),
    ...(a.verdict === 'send' ? [] : [`Verdict is "${a.verdict}", not "send".`]),
  ];

  return {
    line,
    company: a.lead.company,
    to: a.lead.email,
    subject: copy.subject,
    angle: copy.angle,
    body_language: copy.body_language,
    link: reel.url,
    footer: unsubscribeFooter(),
    loom,
    blockers,
    lines: [
      { slot: 'observation', rule: 'One specific observation about them.', fact: observation },
      {
        slot: 'proof',
        rule: 'What we made for an open air last month. One link. No attachment.',
        fact: reel.url ? `${reel.label}: ${reel.url}` : 'PROOF_REEL_URL is not set.',
      },
      { slot: 'offer', rule: 'What we would make for them, named and concrete.', fact: copy.angle },
      { slot: 'close', rule: 'One question that can be answered in a word.', fact: CLOSE[a.lead.category] },
    ],
  };
}

/** Lines that mark an email as bulk however personal the rest of it is. */
const TEMPLATE_OPENER =
  /\b(hope this (email )?finds you well|i hope you are doing well|quick question|i love what you|let me introduce|we are a (creative )?(studio|agency)|game[- ]?changer|revolutioniz|synerg)/i;

/**
 * Checks a body that a human has actually written.
 *
 * The rules are the ones that get broken when you are tired at the twentieth
 * email: a second link, a pitch deck, a service list, an opener that could
 * have been sent to anyone.
 */
export function bodyProblems(body: string, a: Assessment): string[] {
  const problems: string[] = [];
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return ['The body is empty.'];
  if (words > 120) problems.push(`${words} words. Four lines is about 70; over 120 it is a pitch, not a note.`);

  const links = [...body.matchAll(/https?:\/\/[^\s<>")]+/g)].map((m) => m[0]);
  const distinct = new Set(links.map((l) => l.replace(/[.,)]+$/, '')));
  if (distinct.size === 0) problems.push('No link. The whole job of the email is to get the video watched.');
  if (distinct.size > 1) problems.push(`${distinct.size} links. One link, or none of them get clicked.`);

  if (TEMPLATE_OPENER.test(body)) problems.push('Contains a template opener that marks it as bulk outreach.');
  if (/\b(attached|attachment|pitch deck|see the deck|our services include)\b/i.test(body)) {
    problems.push('Mentions an attachment or a service list. The site has that; this email is not the site.');
  }

  const theirs = [a.lead.company.split(/\s+/)[0], a.lead.domain ?? '', a.lead.instagram ?? '']
    .filter((s) => s.length >= 3);
  if (!theirs.some((s) => body.toLowerCase().includes(s.toLowerCase()))) {
    problems.push('Never names them or their account - it would read as a mass send.');
  }
  if (a.occasion && !body.includes(String(Number(a.occasion.date.slice(8, 10))))) {
    problems.push(`Does not mention the ${a.occasion.date} date, which is the reason for writing today.`);
  }
  if (!/\?/.test(body)) problems.push('No question. The close has to be answerable in a word.');
  return problems;
}

export function renderBrief(b: Brief): string {
  const out: string[] = [];
  out.push(`## ${b.company}  (sheet line ${b.line})`);
  out.push(`**To:** ${b.to ?? 'no address'}    **Subject:** ${b.subject}`);
  out.push(`**Write the body in:** ${b.body_language}`);
  out.push('');
  for (const [i, line] of b.lines.entries()) {
    out.push(`${i + 1}. *${line.rule}*`);
    out.push(`   ${line.fact}`);
  }
  out.push('');
  out.push(`**Loom:** ${b.loom.kind}${b.loom.url ? ` - ${b.loom.url}` : ''}`);
  if (b.loom.opener) out.push(`  - ${b.loom.opener}`);
  if (b.footer) out.push(`\n**Footer (goes out as written):**\n\`\`\`\n${b.footer}\n\`\`\``);
  if (b.blockers.length > 0) {
    out.push('\n**Not sendable yet:**');
    for (const problem of b.blockers) out.push(`  - ${problem}`);
  }
  return out.join('\n');
}
