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

export type Surface = {
  /** Page background. */
  bg: string;
  /** Primary type on that background. */
  fg: string;
  /** Secondary type: eyebrows, captions, the faded slide number. */
  dim: string;
  /** Hairline grid and pill borders. */
  line: string;
  /** The one colour that is allowed to shout on this surface. */
  accent: string;
};

export type ThemeId = 'atelier' | 'midnight' | 'terra';

export type Theme = {
  id: ThemeId;
  name: string;
  /** One line a human can judge the direction by. */
  note: string;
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
  /** Cycled across slides, in order. Index 0 is the cover. */
  surfaces: Surface[];
  /** Used for the web app chrome and anywhere a single pair is needed. */
  ui: { bg: string; panel: string; line: string; fg: string; dim: string; accent: string; onAccent: string };
};

const THEMES: Record<ThemeId, Theme> = {
  /* ------------------------------------------------------------------ */
  atelier: {
    id: 'atelier',
    name: 'Atelier',
    note: 'Editorial / gallery. Bone paper, warm ink, burnt terracotta.',
    type: {
      display: '"Instrument Serif"',
      sans: '"Inter Tight"',
      headlineWeight: 800,
      headlineTracking: -0.035,
    },
    surfaces: [
      { bg: '#C4552D', fg: '#FBF7F0', dim: '#F0C9B4', line: '#DD8C6B', accent: '#FBF7F0' },
      { bg: '#F4F0E8', fg: '#17130F', dim: '#8C8176', line: '#D8D0C2', accent: '#C4552D' },
      { bg: '#17130F', fg: '#F4F0E8', dim: '#8C8176', line: '#3A332B', accent: '#E0A05C' },
      { bg: '#2F4138', fg: '#F0EDE4', dim: '#9EAEA2', line: '#48584E', accent: '#E0A05C' },
      { bg: '#E8DCCB', fg: '#17130F', dim: '#877C6C', line: '#CFC0A9', accent: '#C4552D' },
      { bg: '#C4552D', fg: '#FBF7F0', dim: '#F0C9B4', line: '#DD8C6B', accent: '#FBF7F0' },
    ],
    ui: {
      bg: '#F4F0E8', panel: '#FBF8F2', line: '#DFD7C8',
      fg: '#17130F', dim: '#7A7066', accent: '#C4552D', onAccent: '#FBF7F0',
    },
  },

  /* ------------------------------------------------------------------ */
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    note: 'Dark and expensive. Near-black, warm cream, one electric accent.',
    type: {
      display: '"Fraunces"',
      sans: '"Inter Tight"',
      headlineWeight: 800,
      headlineTracking: -0.04,
    },
    surfaces: [
      { bg: '#0B0B0C', fg: '#EDE7DC', dim: '#6F6B64', line: '#232326', accent: '#CBF24A' },
      { bg: '#141417', fg: '#EDE7DC', dim: '#76726B', line: '#2A2A2E', accent: '#CBF24A' },
      { bg: '#CBF24A', fg: '#0B0B0C', dim: '#4C5A1B', line: '#A8CC33', accent: '#0B0B0C' },
      { bg: '#1B1A24', fg: '#EDE7DC', dim: '#7B7790', line: '#2F2E3C', accent: '#CBF24A' },
      { bg: '#EDE7DC', fg: '#0B0B0C', dim: '#807A70', line: '#D5CDBF', accent: '#0B0B0C' },
      { bg: '#0B0B0C', fg: '#EDE7DC', dim: '#6F6B64', line: '#232326', accent: '#CBF24A' },
    ],
    ui: {
      bg: '#0B0B0C', panel: '#141417', line: '#26262A',
      fg: '#EDE7DC', dim: '#76726B', accent: '#CBF24A', onAccent: '#0B0B0C',
    },
  },

  /* ------------------------------------------------------------------ */
  terra: {
    id: 'terra',
    name: 'Terra',
    note: 'Earthy and handmade. Clay, sage, sand, charcoal. Anti-tech on purpose.',
    type: {
      display: '"Newsreader"',
      sans: '"Archivo"',
      headlineWeight: 800,
      headlineTracking: -0.03,
    },
    surfaces: [
      { bg: '#B2654A', fg: '#F6EFE2', dim: '#E0B9A4', line: '#C98870', accent: '#F6EFE2' },
      { bg: '#E3D9C6', fg: '#2A2724', dim: '#867F72', line: '#CCBFA6', accent: '#B2654A' },
      { bg: '#6E7B5F', fg: '#F6EFE2', dim: '#C2CBB4', line: '#8A9579', accent: '#E8C87A' },
      { bg: '#2A2724', fg: '#E3D9C6', dim: '#8A8277', line: '#423E39', accent: '#E8C87A' },
      { bg: '#E8C87A', fg: '#2A2724', dim: '#8A7742', line: '#D3AE5C', accent: '#B2654A' },
      { bg: '#B2654A', fg: '#F6EFE2', dim: '#E0B9A4', line: '#C98870', accent: '#F6EFE2' },
    ],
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

/** Surfaces cycle, so a 9-slide carousel on a 6-surface theme still works. */
export function surfaceAt(t: Theme, index: number): Surface {
  return t.surfaces[index % t.surfaces.length];
}
