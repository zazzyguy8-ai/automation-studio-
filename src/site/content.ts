/**
 * What the site says. Separate from how it looks, so copy can be rewritten
 * without touching layout, and so a Slovak version is a second file rather
 * than a fork.
 */

export type Service = { n: string; title: string; tail?: string; body: string; points: string[] };

/**
 * CLAIMS THAT NEED A HUMAN.
 *
 * Anything in `credentials` is a factual statement about a real company on a
 * public page. Two drafts of this file got it wrong in two different ways:
 * one invented "fifteen years of production" outright, and one filled the
 * list with brands read off friedmann-production.sk. The second felt
 * careful - the names were really on a real site - and was still false,
 * because a name on a related company's portfolio is not this studio's
 * client, and nobody had checked whether it was true at all.
 *
 * So the rule is not "seen somewhere". A name goes here when a client has
 * worked with this studio and has agreed to be named, and Richard says so.
 * Neither the composer nor a careful-looking inference fills it.
 */
export type Featured = {
  /** Who it was for, spelled the way they spell it. */
  client: string;
  /** What the thing was, in two or three words. */
  what: string;
  /** What this studio did on it. Empty renders nothing rather than a guess. */
  role: string;
  /** Where it can be watched. */
  href: string;
};

export type Credentials = {
  /** Clients who worked with this studio and agreed to be named. Usually empty. */
  seenInPortfolio: string[];
  /** Left empty on purpose until confirmed. Do not guess. */
  yearsTrading?: string;
};

export type SiteContent = {
  lang: string;
  title: string;
  description: string;
  nav: { label: string; href: string }[];
  hero: { eyebrow: string; headline: string; sub: string };
  services: { kicker: string; items: Service[] };
  statement: { quote: string; attribution: string };
  credentials: Credentials;
  process: { kicker: string; headline: string; steps: { n: string; title: string; body: string }[] };
  work: {
    kicker: string;
    headline: string;
    note: string;
    /**
     * One real job, named. Same rule as `credentials`: it goes here when the
     * studio was actually paid for it and the client has agreed to be named.
     * Null until then - a portfolio with one true credit beats a grid of
     * pictures nobody commissioned.
     */
    featured: Featured | null;
  };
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
    { label: 'How it goes', href: '#how' },
    { label: 'Work', href: '#work' },
    { label: 'Contact', href: '#contact' },
  ],
  hero: {
    eyebrow: 'Human taste.',
    headline: 'MACHINE\nSPEED',
    sub: 'A creative studio where the art direction is human and the lifting is not. Campaigns, brands, films and sites — made at a pace that used to be impossible.',
  },
  credentials: {
    // Empty, and it stays empty until there is a client who agreed to be
    // named. This list previously carried brands taken from the Friedmann
    // Production portfolio; Richard says the studio has no connection to
    // them. The section does not render when this is empty.
    seenInPortfolio: [],
  },
  process: {
    kicker: 'How it goes',
    headline: 'FOUR\nSTEPS',
    steps: [
      { n: '01', title: 'Brief', body: 'One call. What it is for, who it is aimed at, what it must not look like. We write it down and send it back, so a misunderstanding costs an email and not a week.' },
      { n: '02', title: 'Direction', body: 'Two or three routes, far enough apart to be a real choice. You pick one and we throw the others away rather than blending them into mush.' },
      { n: '03', title: 'Make', body: 'The chosen route, built. You see it at the halfway point, not at the end, because that is when changing it is still cheap.' },
      { n: '04', title: 'Hand over', body: 'Files that open, named the way you will search for them, with the system written down so the next person does not have to guess.' },
    ],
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
    // Describes what is actually in the grid. The previous line was about
    // roadshows and liveries, which is the production company's work and not
    // what these photographs show.
    note: 'Campaign stills, portraits and film frames. Some shot, some generated, all art directed here.',
    featured: {
      client: 'Kissuca',
      what: 'Promo reel',
      // Left empty until Richard says what he actually did on it. "Directed"
      // when you edited is the small version of the same lie that put BMW on
      // this page.
      role: '',
      href: 'https://www.instagram.com/reel/DYo9-GgoQE2/',
    },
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
