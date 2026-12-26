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
  // Placeholder until the domain is registered. Changing this one line
  // re-points canonicals, the sitemap and structured data.
  url: 'https://freightclass.tools',
  tagline: 'Freight class, density and chargeable weight, calculated correctly.',
  description:
    'Free LTL freight tools built on the current NMFTA density scale: freight class, density, dimensional weight and linear feet. No signup, no quote wall.',
  locale: 'en-US',
  // Shown on About and in structured data. AdSense and most ad networks
  // require a reachable contact address.
  operator: {
    name: 'Friedmann Media s.r.o.',
    country: 'Slovakia',
    email: 'hello@freightclass.tools',
  },
  adsense: {
    /** e.g. 'ca-pub-1234567890123456'. Empty disables all ad markup. */
    client: '',
    slots: { inArticle: '', belowTool: '' },
  },
  /** Plausible/umami style analytics; empty disables it. */
  analytics: { domain: '' },
};

/** Primary navigation, also used to build the footer and internal link blocks. */
export const NAV = [
  { href: '/', label: 'Freight class calculator' },
  { href: '/freight-class-chart/', label: 'Freight class chart' },
  { href: '/tools/density-calculator/', label: 'Density' },
  { href: '/tools/chargeable-weight-calculator/', label: 'Chargeable weight' },
  { href: '/tools/linear-feet-calculator/', label: 'Linear feet' },
  { href: '/what-is-freight-class/', label: 'What is freight class' },
];

export const UPDATED = '2026-12-26';
