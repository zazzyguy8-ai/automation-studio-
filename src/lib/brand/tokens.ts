/**
 * Friedmann Media - brand tokens.
 *
 * Three candidate directions. Everything downstream (carousels, the web app,
 * the logo) reads from here, so switching direction is a one-word change and
 * never a find-and-replace across templates.
 *
 * A theme is not a single background. A carousel cycles through `surfaces`,
 * the way the reference deck moves orange -> pink -> purple. The difference is
 * that these surfaces are tuned to sit next to each other in a feed without
 * looking like a paint catalogue.
 */

/**
 * The one high-voltage colour. Every palette here is muted by design, and a
 * fully muted brand reads as tasteful and forgettable. This is the colour that
 * is allowed to be loud: it carries the arrows, the live digit of the slide
 * number, the italic tail, and one full-bleed slide per deck.
 *
 * It needs three values, not one. A colour bright enough to sing on bone is
 * usually too dark on near-black, and the surface made entirely of it needs
 * its own type colour.
 */
export type Voltage = {
  /** The pure colour. Used on light surfaces and as a full-bleed surface. */
  hex: string;
  /** Lifted for dark surfaces, where `hex` would go muddy. */
  soft: string;
  /** Type colour when the whole surface is `hex`. */
  onVoltage: string;
};

export type Surface = {
  /** Page background. */
  bg: string;
  /** Primary type on that background. */
  fg: string;
  /** Secondary type: eyebrows, captions, the faded slide number. */
  dim: string;
  /** Hairline grid and pill borders. */
  line: string;
  /**
   * Filled in by `surfaceAt` from the theme's voltage, so a surface can never
   * be authored with an accent that is unreadable on its own background.
   */
  accent?: string;
};

export type ThemeId = 'atelier' | 'midnight' | 'terra';

/**
 * What a slide's colour means, rather than which colour it is.
 *
 * A deck used to take the next surface in the list on every slide. Six
 * backgrounds across seven slides does not read as a system - it reads as six
 * separate posts that happen to share a typeface. Roles give a deck a shape
 * instead: the brand colour opens and closes it, the body sits on one
 * surface, and `break` is spent once, in the middle, where it means
 * something.
 */
export type SurfaceRole = 'brand' | 'base' | 'alt' | 'break';

export type Theme = {
  id: ThemeId;
  name: string;
  /** One line a human can judge the direction by. */
  note: string;
  voltage: Voltage;
  type: {
    /** Display face: the italic eyebrow and any editorial flourish. */
    display: string;
    /** Workhorse grotesque: the headline slabs and all UI. */
    sans: string;
    /** Weight the giant headlines are set at. */
    headlineWeight: number;
    /** Tracking for those headlines, in em. Heavy faces need negative. */
    headlineTracking: number;
  };
  /** The theme's full set. Decks reach them through `roles`, not by index. */
  surfaces: Surface[];
  /** Which surface each role resolves to, as an index into `surfaces`. */
  roles: Record<SurfaceRole, number>;
  /** Used for the web app chrome and anywhere a single pair is needed. */
  ui: { bg: string; panel: string; line: string; fg: string; dim: string; accent: string; onAccent: string };
};

const THEMES: Record<ThemeId, Theme> = {
  /* ------------------------------------------------------------------ */
  atelier: {
    id: 'atelier',
    name: 'Atelier',
    note: 'The brand. Moss and dried grass, bone paper, terracotta, burnt umber. Plant beside clay.',
    voltage: { hex: '#5E7B2E', soft: '#A8C65E', onVoltage: '#F3EFE3' },
    type: {
      display: '"Instrument Serif"',
      sans: '"Inter Tight"',
      headlineWeight: 800,
      headlineTracking: -0.035,
    },
    // Six surfaces, so a seven-slide deck wraps and the cover and the sign-off
    // are both ultramarine. The loudest colour is the first thing seen in the
    // feed and the last thing read, and everything between it is quiet.
    surfaces: [
      { bg: '#4C5D38', fg: '#F3EFE3', dim: '#BAC4A4', line: '#68794F' },
      { bg: '#F4F0E8', fg: '#17130F', dim: '#8C8176', line: '#D8D0C2' },
      { bg: '#17130F', fg: '#F4F0E8', dim: '#8C8176', line: '#3A332B' },
      { bg: '#C4552D', fg: '#FBF7F0', dim: '#F0C9B4', line: '#DD8C6B' },
      { bg: '#E8DCCB', fg: '#17130F', dim: '#877C6C', line: '#CFC0A9' },
      // Burnt umber, not a second green: two greens a deck apart read as a
      // printing error rather than a system.
      { bg: '#7A3A22', fg: '#F5EADF', dim: '#D4A98E', line: '#9A5537' },
    ],
    roles: { brand: 0, base: 1, alt: 2, break: 3 },
    ui: {
      bg: '#F4F0E8', panel: '#FBF8F2', line: '#DFD7C8',
      fg: '#17130F', dim: '#7A7066', accent: '#4C5D38', onAccent: '#F3EFE3',
    },
  },

  /* ------------------------------------------------------------------ */
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    note: 'Dark and expensive. Near-black, warm cream, acid lime at full voltage.',
    voltage: { hex: '#CBF24A', soft: '#CBF24A', onVoltage: '#0B0B0C' },
    type: {
      display: '"Fraunces"',
      sans: '"Inter Tight"',
      headlineWeight: 800,
      headlineTracking: -0.04,
    },
    surfaces: [
      { bg: '#0B0B0C', fg: '#EDE7DC', dim: '#6F6B64', line: '#232326' },
      { bg: '#141417', fg: '#EDE7DC', dim: '#76726B', line: '#2A2A2E' },
      { bg: '#CBF24A', fg: '#0B0B0C', dim: '#4C5A1B', line: '#A8CC33' },
      { bg: '#1B1A24', fg: '#EDE7DC', dim: '#7B7790', line: '#2F2E3C' },
      { bg: '#EDE7DC', fg: '#0B0B0C', dim: '#807A70', line: '#D5CDBF' },
      { bg: '#0B0B0C', fg: '#EDE7DC', dim: '#6F6B64', line: '#232326' },
    ],
    roles: { brand: 0, base: 1, alt: 4, break: 2 },
    ui: {
      bg: '#0B0B0C', panel: '#141417', line: '#26262A',
      fg: '#EDE7DC', dim: '#76726B', accent: '#CBF24A', onAccent: '#0B0B0C',
    },
  },

  /* ------------------------------------------------------------------ */
  terra: {
    id: 'terra',
    name: 'Terra',
    note: 'Earthy and handmade. Clay, sage, sand, charcoal, and a signal orange that is not.',
    voltage: { hex: '#FF5A1F', soft: '#FF8A52', onVoltage: '#2A2724' },
    type: {
      display: '"Newsreader"',
      sans: '"Archivo"',
      headlineWeight: 800,
      headlineTracking: -0.03,
    },
    surfaces: [
      { bg: '#B2654A', fg: '#F6EFE2', dim: '#E0B9A4', line: '#C98870' },
      { bg: '#E3D9C6', fg: '#2A2724', dim: '#867F72', line: '#CCBFA6' },
      { bg: '#6E7B5F', fg: '#F6EFE2', dim: '#C2CBB4', line: '#8A9579' },
      { bg: '#2A2724', fg: '#E3D9C6', dim: '#8A8277', line: '#423E39' },
      { bg: '#E8C87A', fg: '#2A2724', dim: '#8A7742', line: '#D3AE5C' },
      { bg: '#B2654A', fg: '#F6EFE2', dim: '#E0B9A4', line: '#C98870' },
    ],
    roles: { brand: 0, base: 1, alt: 3, break: 2 },
    ui: {
      bg: '#E3D9C6', panel: '#EFE8DA', line: '#D2C6AF',
      fg: '#2A2724', dim: '#7C7467', accent: '#B2654A', onAccent: '#F6EFE2',
    },
  },
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];

export function isThemeId(value: string): value is ThemeId {
  return Object.prototype.hasOwnProperty.call(THEMES, value);
}

/**
 * Refuse an unknown id rather than silently falling back to a default. A
 * mistyped theme that renders anyway is worse than one that fails: you only
 * find out after you have posted it.
 */
export function theme(id: string): Theme {
  if (!isThemeId(id)) {
    throw new Error(`Unknown theme "${id}". Known themes: ${THEME_IDS.join(', ')}.`);
  }
  return THEMES[id];
}

/** Relative luminance of a hex colour, 0..1. WCAG definition. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1..21. */
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/**
 * Surfaces cycle, so a 9-slide carousel on a 6-surface theme still works.
 *
 * The accent is measured, not authored. The voltage has two tunings and the
 * better-contrasting one wins; if neither clears 3:1 the surface simply does
 * without. That last clause matters: ultramarine on terracotta scores about
 * 2:1 and vibrates rather than reads, and a rule that always returns an accent
 * would have shipped it. A surface with no voltage is correct - the colour
 * only lands because it is rationed.
 */
const MIN_ACCENT_CONTRAST = 3;

/** The surface a role resolves to, accent measured the same way as any other. */
export function surfaceFor(t: Theme, role: SurfaceRole): Required<Surface> {
  return surfaceAt(t, t.roles[role]);
}

export function surfaceAt(t: Theme, index: number): Required<Surface> {
  const s = t.surfaces[index % t.surfaces.length];
  if (s.bg.toLowerCase() === t.voltage.hex.toLowerCase()) {
    return { ...s, accent: t.voltage.onVoltage };
  }
  const best = [t.voltage.hex, t.voltage.soft].sort(
    (a, b) => contrast(b, s.bg) - contrast(a, s.bg),
  )[0];
  return { ...s, accent: contrast(best, s.bg) >= MIN_ACCENT_CONTRAST ? best : s.fg };
}

/** The full-bleed voltage surface, for the one slide per deck that shouts. */
export function voltageSurface(t: Theme): Required<Surface> {
  const v = t.voltage;
  return { bg: v.hex, fg: v.onVoltage, dim: v.onVoltage, line: v.onVoltage, accent: v.onVoltage };
}

/**
 * The decided brand. Everything that renders something public - the daily
 * carousels, the site, the favicon - reads this rather than picking a
 * default of its own, so there is exactly one place to change if the brand
 * ever moves. `midnight` and `terra` stay as alternates; they are complete
 * and can be rendered, but they are not Friedmann Media.
 */
export const BRAND = {
  name: 'Friedmann Media',
  short: 'Friedmann',
  theme: 'atelier' as ThemeId,
  mark: 'monolith' as const,
  domain: 'friedmann-media.com',
  email: 'hello@friedmann-media.com',
} as const;
