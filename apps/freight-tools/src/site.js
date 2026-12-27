/**
 * Everything that changes when the domain, brand or monetization accounts are
 * decided lives here, so none of it is scattered through the pages.
 *
 * Set `adsense.client` to the real ca-pub-XXXXXXXX once AdSense is approved;
 * until then no ad script is emitted at all, which is what AdSense wants to see
 * during review anyway.
 */
export const SITE = {
  name: 'FreightClass Tools',
  shortName: 'FreightClass',
  // Host origin. GitHub Pages serves this repo's project site under /base,
  // so the two are kept separate: changing them re-points canonicals, the
  // sitemap, structured data and every internal link.
  url: 'https://zazzyguy8-ai.github.io',
  /** Sub-path the site is served from. '' when it owns the whole origin. */
  base: '/automation-studio-',
  tagline: 'Freight class, density and chargeable weight, calculated correctly.',
  description:
    'Free LTL freight tools built on the current NMFTA density scale: freight class, density, dimensional weight and linear feet. No signup, no quote wall.',
  locale: 'en-US',
  // Shown on About and in structured data. AdSense and most ad networks
  // require a reachable contact address.
  operator: {
    name: 'Friedmann Media s.r.o.',
    country: 'Slovakia',
    // A role address on the site's own domain, never a personal inbox.
    email: 'contact@example.com',
  },
  adsense: {
    /** e.g. 'ca-pub-1234567890123456'. Empty disables all ad markup. */
    client: '',
    slots: { inArticle: '', belowTool: '' },
  },
  /** Plausible/umami style analytics; empty disables it. */
  analytics: { domain: '' },
  /**
   * Search engine ownership tokens. Each is the content="..." value from the
   * meta tag the console offers; empty emits no tag at all. Needed before a
   * sitemap can be submitted, which is what gets a new site crawled.
   */
  verification: { google: '', bing: '' },
};

/**
 * Labels for breadcrumb trails, keyed by path segment. hasIndex says whether
 * the segment has a page of its own; /tools/ does not, so it is shown as
 * plain text rather than a link that would 404.
 */
export const SECTIONS = {
  tools: { label: 'Tools', hasIndex: false },
  'freight-class': { label: 'Freight classes', hasIndex: true },
  'freight-class-for': { label: 'By commodity', hasIndex: true },
};

/** Primary navigation, also used to build the footer and internal link blocks. */
export const NAV = [
  { href: '/', label: 'Freight class' },
  { href: '/tools/bulk-freight-class-calculator/', label: 'Bulk CSV' },
  { href: '/freight-class-chart/', label: 'Class chart' },
  { href: '/tools/pallet-calculator/', label: 'Pallet' },
  { href: '/tools/chargeable-weight-calculator/', label: 'Chargeable weight' },
  { href: '/tools/linear-feet-calculator/', label: 'Linear feet' },
  { href: '/ltl-freight/', label: 'LTL freight' },
];

export const UPDATED = '2026-12-27';

/**
 * The paid Excel workbook. buyUrl is empty until a checkout exists: while it
 * is, the sales page renders as a waiting-list notice and sets noindex, so a
 * dead buy button never reaches a searcher. Fill in one string to switch it on.
 */
export const PRODUCT = {
  name: 'LTL Freight Class Toolkit',
  file: 'LTL-Freight-Class-Toolkit.xlsx',
  price: 19,
  currency: 'USD',
  buyUrl: '',
  /**
   * The download Worker's URL, e.g. https://freight-toolkit-download.<name>.workers.dev
   * Stripe redirects here after payment with the session id appended; the
   * Worker asks Stripe whether that session was really paid before serving the
   * file. Empty means the thank-you page explains that delivery is by email.
   */
  downloadWorker: 'https://freight-toolkit-download.richard-friedmann-665.workers.dev',
};

/**
 * Prefix an internal path with the base the site is served from.
 * Every internal link goes through this, so moving the site to its own domain
 * is a one-line change rather than a find-and-replace across every page.
 */
export const href = (path) => {
  const base = SITE.base.replace(/\/$/, '');
  if (!path.startsWith('/')) return path;
  return `${base}${path}` || '/';
};
