/**
 * The handoff.
 *
 * The scraper and this repo share one Google Sheet, one row per company. The
 * scraper owns the left-hand columns and never writes to the right; this repo
 * owns the right and never edits the left. A sheet rather than an API because
 * it needs no code on either side, and because a human can read it and
 * overrule anything in it.
 *
 * The boundary is enforced here rather than trusted. Every write goes through
 * `cellUpdates()`, which refuses a scraper column by name. A qualifier that
 * can quietly correct a company name is a qualifier nobody can audit: you
 * would never again know whether a row said what the scraper found or what
 * this code decided it should have found.
 */
import { z } from 'zod';

/** Filled by the scraper. Read-only here, always. */
export const SCRAPER_COLUMNS = [
  'found_at', 'company', 'domain', 'country', 'category',
  'instagram', 'followers', 'last_post', 'posts_30d', 'email', 'source',
] as const;
export type ScraperColumn = (typeof SCRAPER_COLUMNS)[number];

/**
 * Filled by this repo.
 *
 * `sent_at` and `outcome` are not in the original column list, and they are
 * here because the tracking question - which category and which angle produced
 * replies - cannot be answered without them. They are ours to write, so they
 * do not move the boundary.
 */
export const OUR_COLUMNS = [
  'score', 'verdict', 'why', 'angle', 'subject', 'checked_at', 'sent_at', 'outcome',
] as const;
export type OurColumn = (typeof OUR_COLUMNS)[number];

export type Category = 'club' | 'festival' | 'promoter' | 'label' | 'venue' | 'agency' | 'other';
const CATEGORIES: Category[] = ['club', 'festival', 'promoter', 'label', 'venue', 'agency', 'other'];

export type Verdict = 'send' | 'skip' | 'later';
export type Outcome = 'replied' | 'meeting' | 'no' | '';

/** One company, as the scraper left it. Empty is allowed; empty is a signal. */
export interface ScrapedLead {
  found_at: string;
  company: string;
  domain: string | null;
  country: string;
  category: Category;
  instagram: string | null;
  followers: number | null;
  last_post: string | null;
  posts_30d: number | null;
  email: string | null;
  source: string;
}

/** What this repo has already written for a row, if anything. */
export interface OurVerdict {
  score: number | null;
  verdict: Verdict | null;
  why: string;
  angle: string;
  subject: string;
  checked_at: string | null;
  sent_at: string | null;
  outcome: Outcome;
}

export interface SheetRow {
  /** 1-based sheet line, header included, so a write names the row a human sees. */
  line: number;
  lead: ScrapedLead;
  ours: OurVerdict;
  /** Why this row cannot be qualified at all. Reported, never silently dropped. */
  problems: string[];
  /**
   * Fields that arrived damaged but do not stop a verdict.
   *
   * A junk address is not an unqualifiable row: it is a row with nowhere to
   * write, which is a skip with a reason. Reporting it as a failure instead
   * would hide the one thing worth knowing - that the scraper's source is
   * producing rubbish in that column.
   */
  notes: string[];
}

const DATE = /^\d{4}-\d{2}-\d{2}/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

/** Role addresses are published to be written to. Named people are not. */
const ROLE_LOCAL_PARTS = [
  'info', 'booking', 'bookings', 'office', 'kontakt', 'contact', 'hello', 'ahoj',
  'promo', 'press', 'media', 'management', 'label', 'studio', 'mail', 'email',
  'marketing', 'events', 'event', 'produkcia', 'produkce', 'team', 'agency',
];

export function isRoleAddress(email: string | null): boolean {
  if (!email) return false;
  const local = email.split('@')[0].toLowerCase().replace(/[._-]/g, '');
  return ROLE_LOCAL_PARTS.some((p) => local === p || local.startsWith(p));
}

export function normalizeDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  const bare = input.trim().toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '');
  return bare.includes('.') ? bare : null;
}

const num = (v: string | undefined): number | null => {
  if (v === undefined) return null;
  const cleaned = v.replace(/[\s,._]/g, '').replace(/k$/i, '000');
  if (cleaned === '' || !/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
};

const RowSchema = z.object({
  found_at: z.string().default(''),
  company: z.string().default(''),
  domain: z.string().default(''),
  country: z.string().default(''),
  category: z.string().default(''),
  instagram: z.string().default(''),
  followers: z.string().default(''),
  last_post: z.string().default(''),
  posts_30d: z.string().default(''),
  email: z.string().default(''),
  source: z.string().default(''),
});

export function parseLead(raw: Record<string, string>): {
  lead: ScrapedLead; problems: string[]; notes: string[];
} {
  const r = RowSchema.parse(raw);
  const problems: string[] = [];
  const notes: string[] = [];

  const found_at = r.found_at.trim().slice(0, 10);
  if (!DATE.test(found_at)) problems.push('found_at is not an ISO date; it is half the dedupe key.');

  const company = r.company.trim();
  if (!company) problems.push('No company name.');

  const email = r.email.trim().toLowerCase();
  if (email && !EMAIL.test(email)) notes.push(`email "${r.email.trim()}" is not an address; treated as empty.`);
  if (!r.domain.trim() && !r.instagram.trim()) notes.push('Neither a domain nor a handle, so the company is identified by name alone.');

  const category = r.category.trim().toLowerCase() as Category;

  return {
    lead: {
      found_at,
      company,
      domain: normalizeDomain(r.domain),
      country: r.country.trim().toUpperCase(),
      category: CATEGORIES.includes(category) ? category : 'other',
      instagram: r.instagram.trim().replace(/^@/, '').replace(/\/$/, '') || null,
      followers: num(r.followers),
      last_post: DATE.test(r.last_post.trim()) ? r.last_post.trim().slice(0, 10) : null,
      posts_30d: num(r.posts_30d),
      email: email && EMAIL.test(email) ? email : null,
      source: r.source.trim(),
    },
    problems,
    notes,
  };
}

function parseOurs(raw: Record<string, string>): OurVerdict {
  const score = num(raw.score);
  const verdict = raw.verdict?.trim().toLowerCase();
  const outcome = raw.outcome?.trim().toLowerCase();
  return {
    score: score === null ? null : Math.max(0, Math.min(5, score)),
    verdict: verdict === 'send' || verdict === 'skip' || verdict === 'later' ? verdict : null,
    why: raw.why?.trim() ?? '',
    angle: raw.angle?.trim() ?? '',
    subject: raw.subject?.trim() ?? '',
    checked_at: DATE.test(raw.checked_at?.trim() ?? '') ? raw.checked_at.trim().slice(0, 10) : null,
    sent_at: DATE.test(raw.sent_at?.trim() ?? '') ? raw.sent_at.trim().slice(0, 10) : null,
    outcome: outcome === 'replied' || outcome === 'meeting' || outcome === 'no' ? outcome : '',
  };
}

/**
 * The company, independent of the day it was found.
 *
 * The documented dedupe key is found_at + domain, which identifies a row. It
 * does not identify a company: the same club scraped on Tuesday and again on
 * Friday is two rows and one business, and writing to it twice is the fastest
 * way to look like a machine. So we key the row by the contract and the
 * company by this, and a company qualified on an earlier day is skipped.
 */
export function identity(lead: ScrapedLead): string {
  if (lead.domain) return lead.domain;
  if (lead.instagram) return `ig:${lead.instagram.toLowerCase()}`;
  return `name:${lead.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

/** The documented dedupe key: one row, one day. */
export function rowKey(lead: ScrapedLead): string {
  return `${lead.found_at}|${identity(lead)}`;
}

export interface CellUpdate {
  line: number;
  column: OurColumn;
  value: string;
}

export class BoundaryError extends Error {
  constructor(column: string) {
    super(
      `refusing to write "${column}": the scraper owns that column. `
      + `This repo may only write ${OUR_COLUMNS.join(', ')}.`,
    );
    this.name = 'BoundaryError';
  }
}

/** Every write in this module goes through here, including the header row. */
export function cellUpdates(line: number, values: Partial<Record<string, string>>): CellUpdate[] {
  const out: CellUpdate[] = [];
  for (const [column, value] of Object.entries(values)) {
    if (value === undefined) continue;
    if (!(OUR_COLUMNS as readonly string[]).includes(column)) throw new BoundaryError(column);
    out.push({ line, column: column as OurColumn, value });
  }
  return out;
}

export function verdictCells(line: number, v: Partial<OurVerdict>): CellUpdate[] {
  return cellUpdates(line, {
    score: v.score === undefined || v.score === null ? undefined : String(v.score),
    verdict: v.verdict ?? undefined,
    why: v.why,
    angle: v.angle,
    subject: v.subject,
    checked_at: v.checked_at ?? undefined,
    sent_at: v.sent_at ?? undefined,
    outcome: v.outcome,
  });
}

export interface ParsedSheet {
  header: string[];
  rows: SheetRow[];
  /** Scraper columns the sheet does not have. Nothing can be qualified without them. */
  missing_scraper_columns: ScraperColumn[];
  /** Our columns the sheet does not have yet, to be appended on the right. */
  missing_our_columns: OurColumn[];
}

export function parseSheet(header: string[], rows: string[][]): ParsedSheet {
  const names = header.map((h) => h.trim().toLowerCase());
  const index = new Map(names.map((n, i) => [n, i] as const));

  const parsed: SheetRow[] = rows.map((cells, i) => {
    const raw: Record<string, string> = {};
    for (const [name, at] of index) raw[name] = (cells[at] ?? '').trim();
    const { lead, problems, notes } = parseLead(raw);
    // +2: one for the header, one because sheet lines are 1-based.
    return { line: i + 2, lead, ours: parseOurs(raw), problems, notes };
  });

  return {
    header,
    rows: parsed,
    missing_scraper_columns: SCRAPER_COLUMNS.filter((c) => !index.has(c)),
    missing_our_columns: OUR_COLUMNS.filter((c) => !index.has(c)),
  };
}

/** Rows that still need a verdict, oldest found first. */
export function pendingRows(sheet: ParsedSheet): SheetRow[] {
  return [...sheet.rows]
    // A rerun must not redo the sheet: checked_at is the whole reason it exists.
    .filter((row) => !row.ours.checked_at)
    .sort((a, b) => a.lead.found_at.localeCompare(b.lead.found_at) || a.line - b.line);
}

/** Companies this sheet already carries a verdict for, by identity. */
export function qualifiedIdentities(sheet: ParsedSheet): Map<string, SheetRow> {
  const out = new Map<string, SheetRow>();
  for (const row of sheet.rows) {
    if (!row.ours.checked_at) continue;
    const id = identity(row.lead);
    // The earliest verdict is the one that counts.
    if (!out.has(id)) out.set(id, row);
  }
  return out;
}
