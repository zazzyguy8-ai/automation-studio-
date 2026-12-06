/**
 * The three axes the sheet cannot answer.
 *
 * Of the five scoring axes, exactly two can be read from the scraper's
 * columns: active (posts_30d) and reachable (email). Whether a company posts
 * video, whether it has something coming, and whether its current video is
 * beatable are nowhere in that row - so either this repo goes and looks, or it
 * guesses. It goes and looks, at the one source that is public, quotable and
 * theirs: their own website.
 *
 * Beatable stays out of here deliberately. There is no honest mechanical read
 * of "their content is already excellent", and a company whose video is better
 * than ours is a bad first client rather than a good lead. That judgement is a
 * human's, and `score.ts` leaves the point unawarded until a human makes it.
 */
import { extractLinks, extractTitle, stripToText } from '@/lib/scrape/html';
import type { Fetcher } from '@/lib/scrape/crawl';
import { normalizeUrl } from '@/lib/scrape/crawl';
import { fold, upcomingDates, type DateMention } from './dates';

export interface VideoEvidence {
  platform: string;
  /** What was found in the markup, so the claim can be checked. */
  url: string;
  page: string;
}

export interface EventEvidence extends DateMention {
  page: string;
}

export interface SiteEvidence {
  read: true;
  root_url: string;
  pages_read: number;
  video: VideoEvidence[];
  upcoming: EventEvidence[];
  /** Their Instagram as their own site gives it, which beats the scraper's guess. */
  instagram: string | null;
  emails: string[];
  /** The title of the page the earliest upcoming date was found on. */
  title: string;
}

export interface SiteUnread {
  read: false;
  /** Said in a way that does not blame the business for a 403 from a WAF. */
  reason: string;
  status: number;
}

export type SiteLook = SiteEvidence | SiteUnread;

const VIDEO_SOURCES: Array<[string, RegExp]> = [
  ['youtube', /(?:youtube(?:-nocookie)?\.com\/(?:embed|watch|shorts)\/?[^"'\s<>]*|youtu\.be\/[^"'\s<>]+)/gi],
  ['vimeo', /(?:player\.)?vimeo\.com\/(?:video\/)?\d+/gi],
  ['tiktok', /tiktok\.com\/(?:embed|@[\w.-]+\/video)\/[^"'\s<>]*/gi],
  ['instagram', /instagram\.com\/(?:reel|tv|p)\/[\w-]+/gi],
  ['facebook', /facebook\.com\/(?:plugins\/video|[\w.-]+\/videos)\/[^"'\s<>]*/gi],
  ['self-hosted', /<video\b[^>]*>|src\s*=\s*["'][^"']+\.(?:mp4|webm|mov)["']/gi],
  ['stream', /(?:cloudflarestream\.com|stream\.mux\.com|player\.bunnycdn\.com)\/[^"'\s<>]*/gi],
];

/** Pages where a lineup or a date lives, most likely first. */
const EVENT_PRIORITY: Array<[RegExp, number]> = [
  [/program|akcie|akce|udalost|events?|lineup|line-up|calendar|kalend/i, 10],
  [/ticket|vstupenk|bilet|predprodej|predprodaj/i, 9],
  [/koncert|party|club-?night|festival|dj|rezidenc/i, 8],
  [/news|aktualit|blog|novinky/i, 5],
  [/about|o-nas|onas|kontakt|contact/i, 3],
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IG_HANDLE = /instagram\.com\/([A-Za-z0-9._]{2,30})/i;

function rankEventPages(links: string[], rootUrl: string): string[] {
  const root = new URL(rootUrl);
  const scored = new Map<string, number>();
  for (const link of links) {
    let url: URL;
    try { url = new URL(link); } catch { continue; }
    if (url.hostname.replace(/^www\./, '') !== root.hostname.replace(/^www\./, '')) continue;
    if (/\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|docx?)$/i.test(url.pathname)) continue;
    const clean = `${url.origin}${url.pathname}`.replace(/\/$/, '') || url.origin;
    if (clean === (`${root.origin}${root.pathname}`.replace(/\/$/, '') || root.origin)) continue;
    let score = 1;
    for (const [re, weight] of EVENT_PRIORITY) if (re.test(url.pathname)) score = Math.max(score, weight);
    score -= (url.pathname.split('/').filter(Boolean).length - 1) * 0.1;
    scored.set(clean, Math.max(scored.get(clean) ?? 0, score));
  }
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).map(([u]) => u);
}

export function findVideo(html: string, page: string): VideoEvidence[] {
  const out: VideoEvidence[] = [];
  const seen = new Set<string>();
  for (const [platform, re] of VIDEO_SOURCES) {
    for (const m of html.matchAll(re)) {
      const url = m[0].slice(0, 200);
      const key = `${platform}:${url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ platform, url, page });
    }
  }
  return out;
}

const defaultFetcher: Fetcher = async (url) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.CRAWL_TIMEOUT_MS ?? 12000));
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent': process.env.CRAWL_USER_AGENT ?? 'AutomationStudioBot/0.1 (+audit)',
        accept: 'text/html,application/xhtml+xml',
      },
    });
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('html')) return { status: res.status, html: '' };
    return { status: res.status, html: (await res.text()).slice(0, 400_000) };
  } finally {
    clearTimeout(timeout);
  }
};

export interface LookOptions {
  fetcher?: Fetcher;
  today?: string;
  /** Root plus this many ranked pages. Three fetches is polite and enough. */
  maxPages?: number;
  horizonDays?: number;
}

/**
 * Reads the public site and comes back with evidence or with a reason.
 *
 * A site that cannot be read is never reported as a site with nothing on it.
 * The distinction decides the verdict: "no video anywhere on their site" is a
 * finding about the company, while "their host returned 403" is a finding
 * about their host, and scoring the second one as the first is how a good lead
 * gets thrown away.
 */
export async function lookAtSite(domain: string, opts: LookOptions = {}): Promise<SiteLook> {
  const fetcher = opts.fetcher ?? defaultFetcher;
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const maxPages = Math.max(1, opts.maxPages ?? 3);

  let rootUrl: string;
  try {
    rootUrl = normalizeUrl(domain);
  } catch {
    return { read: false, reason: `"${domain}" is not a usable hostname.`, status: 0 };
  }

  let root: { status: number; html: string };
  try {
    root = await fetcher(rootUrl);
  } catch (err) {
    return { read: false, reason: `${rootUrl} could not be fetched: ${(err as Error).message}`, status: 0 };
  }
  if (root.status < 200 || root.status >= 300) {
    return { read: false, reason: `${rootUrl} returned HTTP ${root.status}.`, status: root.status };
  }
  if (root.html.trim() === '') {
    return { read: false, reason: `${rootUrl} returned an empty body.`, status: root.status };
  }

  const video: VideoEvidence[] = [];
  const upcoming: EventEvidence[] = [];
  const emails = new Set<string>();
  let instagram: string | null = null;
  let title = extractTitle(root.html);
  let pages_read = 0;

  const consume = (html: string, url: string) => {
    pages_read += 1;
    const text = stripToText(html);
    video.push(...findVideo(html, url));
    for (const d of upcomingDates(text, today, opts.horizonDays)) upcoming.push({ ...d, page: url });
    for (const m of text.match(EMAIL) ?? []) emails.add(m.toLowerCase());
    if (!instagram) {
      const handle = html.match(IG_HANDLE)?.[1];
      // These are paths, not accounts.
      if (handle && !/^(p|reel|tv|explore|accounts|embed)$/i.test(handle)) instagram = handle;
    }
  };

  consume(root.html, rootUrl);

  for (const url of rankEventPages(extractLinks(root.html, rootUrl), rootUrl).slice(0, maxPages - 1)) {
    try {
      const page = await fetcher(url);
      if (!page.html || page.status < 200 || page.status >= 300) continue;
      const before = upcoming.length;
      consume(page.html, url);
      // The title that matters is the one on the page that proved the date.
      if (upcoming.length > before && extractTitle(page.html)) title = extractTitle(page.html);
    } catch {
      /* a dead subpage is not a reason to discard the root */
    }
  }

  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  return {
    read: true,
    root_url: rootUrl,
    pages_read,
    video: video.slice(0, 20),
    upcoming: upcoming.slice(0, 20),
    instagram,
    emails: [...emails],
    title,
  };
}

/**
 * Words that make an undated "20.12." credible as an event.
 *
 * Opening hours and prices produce day-and-month matches too, so a date with
 * no year only counts when the line it sits on reads like an announcement.
 */
const EVENTISH = /\b(line-?up|lineup|program|akcia|akcie|akce|event|party|koncert|concert|festival|tickets?|vstupenk|predprodej|predprodaj|dj|stage|open ?air|b2b|presents?|uvadza|uvadi|hraje|hraju|vystoupi|vystupi)\b/;

export function credibleUpcoming(evidence: EventEvidence[]): EventEvidence[] {
  // Folded, because the line says "uvádza" and the pattern says "uvadza".
  return evidence.filter((e) => !e.year_assumed || EVENTISH.test(fold(e.quote)));
}
