/**
 * The shape of a carousel. A spec is plain data - a JSON file, a row in the
 * DB, or something the copy model returned - so the same renderer serves a
 * hand-written post and a generated one.
 */

import type { SurfaceRole, ThemeId } from '../brand/tokens';

/** A photo or screenshot the slide shows. Paths are relative to the spec file. */
export type Media = {
  src: string;
  /** Crop behaviour inside its frame. Default 'cover'. */
  fit?: 'cover' | 'contain';
  /** Focal point for the crop, e.g. '50% 20%'. Default centre. */
  position?: string;
  /** Optional label burned into the corner of the frame. */
  caption?: string;
};

export type CoverSlide = {
  kind: 'cover';
  /** Small italic line above the headline, e.g. "What we". */
  eyebrow?: string;
  /** The slab. Newlines become line breaks and are respected exactly. */
  headline: string;
  /** Small line under the headline. */
  sub?: string;
};

export type NumberedSlide = {
  kind: 'numbered';
  /** 1 renders as "01". Omit to let the renderer count from the first numbered slide. */
  number?: number;
  /** The slab, e.g. "WEBSITES". */
  title: string;
  /** Italic serif tail set beside the title, e.g. "/ AI Search". */
  titleTail?: string;
  /** Up to 6. Rendered as two arrowed columns. */
  bullets?: string[];
  /** Mosaic under the type. 1 image bleeds, 2-6 tile. */
  media?: Media[];
  /**
   * A laptop and a phone, bleeding off the bottom edge. For showing a site
   * rather than describing one. Mutually exclusive with `media`: both would
   * be two competing images in the same half of the slide.
   */
  devices?: { desktop?: Media; mobile?: Media };
  /**
   * A grid of labelled squares - the reference deck's app-icon wall, but
   * carrying words. Names, not logos: a logo we do not have the file for is
   * a logo we should not be drawing.
   */
  tiles?: string[];
};

export type StatementSlide = {
  kind: 'statement';
  /** Italic serif, set large. The whole slide is this one thought. */
  quote: string;
  attribution?: string;
};

export type CtaSlide = {
  kind: 'cta';
  /** Italic question above the slab, e.g. "Need something built?". */
  eyebrow?: string;
  headline: string;
  /** Rendered as outlined pills. */
  tags?: string[];
  /** The small line and address at the foot. */
  contactNote?: string;
  contact?: string;
};

/**
 * Any slide can claim the full-bleed voltage surface instead of the one its
 * kind would take. One per deck: the colour only reads as loud if it is
 * rationed.
 */
export type SlideBase = {
  voltage?: boolean;
  /**
   * Override the colour role this slide gets from its kind - to spend `alt`
   * on one slide of a long deck, say. A deck where every slide sets its own
   * has no rhythm left to break.
   */
  surface?: SurfaceRole;
};

export type Slide = (CoverSlide | NumberedSlide | StatementSlide | CtaSlide) & SlideBase;

export type CarouselSpec = {
  /** Used for the output folder name. */
  slug: string;
  theme: ThemeId;
  /** Shown as the watermark on every slide. */
  brand?: string;
  /** The Instagram caption. Not rendered into the image. */
  caption?: string;
  hashtags?: string[];
  slides: Slide[];
};

/**
 * Instagram's 4:5 portrait. `scale` is the default for previews and print;
 * the copy that is actually posted is rendered at 1, which is the size the
 * feed serves.
 */
export const CANVAS = { width: 1080, height: 1350, scale: 2 } as const;
