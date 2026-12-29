/**
 * Everything that changes when the domain, brand or monetization accounts are
 * decided lives here, so none of it is scattered through the pages. Same
 * shape as the freight site's config on purpose: the two are meant to stay
 * interchangeable.
 */
export const SITE = {
  name: 'VoltDrop Tools',
  shortName: 'VoltDrop',
  url: 'https://zazzyguy8-ai.github.io',
  /**
   * This site is the second one on the same GitHub Pages deployment, so it
   * lives in a sub-directory of the first. On its own domain this becomes ''.
   */
  base: '/automation-studio-/electrical',
  tagline: 'Voltage drop, wire size and conduit fill, calculated from first principles.',
  description:
    'Free voltage drop, wire size and conduit fill calculators for electricians. Computed from conductor geometry, not copied from a table. No signup.',
  locale: 'en-US',
  operator: {
    name: 'Friedmann Media s.r.o.',
    country: 'Slovakia',
    email: 'contact@example.com',
  },
  adsense: { client: '', slots: { inArticle: '', belowTool: '' } },
  analytics: { domain: '' },
  verification: { google: '', bing: '' },
};

export const SECTIONS = {
  tools: { label: 'Tools', hasIndex: false },
};

export const NAV = [
  { href: '/', label: 'Voltage drop' },
  { href: '/tools/wire-size-calculator/', label: 'Wire size' },
  { href: '/tools/conduit-fill-calculator/', label: 'Conduit fill' },
  { href: '/methodology/', label: 'Methodology' },
];

export const UPDATED = '2026-12-29';

/**
 * No product on this site yet. The freight site's pattern applies when there
 * is one: an empty buyUrl keeps the sales page noindex so a dead buy button
 * never reaches a searcher.
 */
export const PRODUCT = { buyUrl: '' };

export const href = (path) => {
  const base = SITE.base.replace(/\/$/, '');
  if (!path.startsWith('/')) return path;
  return `${base}${path}` || '/';
};
