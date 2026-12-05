/**
 * What the site says. Separate from how it looks, so copy can be rewritten
 * without touching layout, and so a Slovak version is a second file rather
 * than a fork.
 */

export type Service = { n: string; title: string; tail?: string; body: string; points: string[] };

export type SiteContent = {
  lang: string;
  title: string;
  description: string;
  nav: { label: string; href: string }[];
  hero: { eyebrow: string; headline: string; sub: string };
  services: { kicker: string; items: Service[] };
  statement: { quote: string; attribution: string };
  work: { kicker: string; headline: string; note: string };
  contact: { eyebrow: string; headline: string; note: string; email: string; tags: string[] };
  footer: { company: string; address: string; lines: string[] };
};

export const EN: SiteContent = {
  lang: 'en',
  title: 'Friedmann Media — human taste, machine speed',
  description:
    'A creative studio where human art direction leads and AI does the lifting. Campaigns, branding, daily content and web.',
  nav: [
    { label: 'What we build', href: '#build' },
    { label: 'Work', href: '#work' },
    { label: 'Contact', href: '#contact' },
  ],
  hero: {
    eyebrow: 'Human taste.',
    headline: 'MACHINE\nSPEED',
    sub: 'A creative studio where the art direction is human and the lifting is not. Campaigns, brands, films and sites — made at a pace that used to be impossible.',
  },
  services: {
    kicker: 'What we build',
    items: [
      {
        n: '01',
        title: 'CAMPAIGNS',
        body: 'Concept, script, shoot or generate, cut, deliver. One team from the idea to the file that goes live.',
        points: ['Concept and script', 'AI film production', 'Product and brand spots', 'Launch assets, end to end'],
      },
      {
        n: '02',
        title: 'BRANDING',
        body: 'Identity that survives contact with the real world: a system, not a logo file and good intentions.',
        points: ['Identity systems', 'Logo and type', 'Art direction', 'Guidelines that hold'],
      },
      {
        n: '03',
        title: 'CONTENT',
        tail: '/ daily',
        body: 'A post a day, designed in code from your brand system, published on a schedule and measured after.',
        points: ['Carousels and reels', 'Hooks and captions', 'Posted on a schedule', 'Measured, then adjusted'],
      },
      {
        n: '04',
        title: 'WEB',
        tail: '/ product',
        body: 'Sites built the way this one was: design tokens in code, so a brand decision changes everything at once.',
        points: ['Sites and landing pages', 'Design systems in code', 'Motion and interaction', 'Built to ship, not to pitch'],
      },
    ],
  },
  statement: {
    quote: 'The model is a brush.\nSomebody still has to\nknow what to paint.',
    attribution: 'Friedmann Media',
  },
  work: {
    kicker: 'Selected work',
    headline: 'MADE\nRECENTLY',
    note: 'Fifteen years of production behind the studio — BMW Motorrad, MINI, Dakar racing, event builds across Slovakia.',
  },
  contact: {
    eyebrow: 'Need something made?',
    headline: "LET'S TALK",
    note: 'Tell us what you are building.',
    email: 'hello@friedmann-media.com',
    tags: ['Campaigns', 'Branding', 'Content', 'Web', 'AI Film'],
  },
  footer: {
    company: 'Friedmann Production s.r.o.',
    address: 'SNP 163, 059 16 Hranovnica, Slovakia',
    lines: ['friedmann-media.com', 'friedmann-production.sk'],
  },
};
