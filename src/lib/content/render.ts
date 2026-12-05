/**
 * Spec -> PNG.
 *
 * Renders every slide of a carousel in one headless page, then crops each
 * slide out of it. One browser launch per carousel, not per slide: launching
 * Chromium costs more than drawing the slides does.
 */

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { CANVAS, type CarouselSpec, type Media, type Slide } from './types';
import { css, slideHtml } from './templates';
import { BRAND, theme } from '../brand/tokens';

const REPO = path.resolve(__dirname, '..', '..', '..');
const FONT_CSS = path.join(REPO, 'assets', 'fonts.css');

/** Rewrite the font URLs to absolute file:// so the page can load them. */
export async function fontCss(): Promise<string> {
  const raw = await fs.readFile(FONT_CSS, 'utf8');
  const base = pathToFileURL(path.join(REPO, 'assets') + path.sep).href;
  return raw.replace(/url\('\.\/fonts\//g, `url('${base}fonts/`);
}

/**
 * Media paths in a spec are written relative to the spec file, which is how a
 * human would write them. Resolve them before the browser sees them, and fail
 * loudly on a missing file: a silently blank frame is a post you only notice
 * is broken once it is live.
 */
export async function resolveMedia(slides: Slide[], specDir: string): Promise<Slide[]> {
  /**
   * Spec paths are relative to the spec file; Chromium needs absolute file://
   * URLs. A missing file is named here rather than rendering as a broken-image
   * glyph nobody notices until the deck is published.
   */
  const abs = async (m: Media, where: string): Promise<Media> => {
    const full = path.resolve(specDir, m.src);
    try {
      await fs.access(full);
    } catch {
      throw new Error(
        `Slide "${where}" references an image that is not there: ${m.src} (looked in ${full})`,
      );
    }
    return { ...m, src: pathToFileURL(full).href };
  };

  const out: Slide[] = [];
  for (const s of slides) {
    if (s.kind !== 'numbered') {
      out.push(s);
      continue;
    }
    const next: Slide = { ...s };
    if (s.media?.length) {
      const media: Media[] = [];
      for (const m of s.media) media.push(await abs(m, s.title));
      next.media = media;
    }
    // Device mockups carry their own images outside `media`, and were once
    // left relative here - the only visible symptom was two broken images.
    if (s.devices) {
      next.devices = {
        ...(s.devices.desktop ? { desktop: await abs(s.devices.desktop, s.title) } : {}),
        ...(s.devices.mobile ? { mobile: await abs(s.devices.mobile, s.title) } : {}),
      };
    }
    out.push(next);
  }
  return out;
}

/**
 * The whole deck as one page. Shared with the motion renderer, which needs
 * the identical document plus a stylesheet of its own - rendering video off a
 * second copy of this markup is how the two drift apart.
 */
export function pageHtml(
  spec: CarouselSpec,
  slides: Slide[],
  fonts: string,
  extraCss = '',
): string {
  const t = theme(spec.theme);
  const brand = spec.brand ?? BRAND.short;
  let counter = 0;
  const body = slides
    .map((s, i) => slideHtml(s, i, slides.length, s.kind === 'numbered' ? ++counter : counter, t, brand))
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<style>${fonts}</style><style>${css(t)}</style><style>${extraCss}</style>
</head><body>${body}</body></html>`;
}

/**
 * Shrink any `.fit` headline until it fits its column. Authors write the copy
 * they want; the renderer is responsible for it not running off the slide.
 * Runs in the page, after fonts are ready, so the measurements are real.
 */
/**
 * Set every `.fit` headline to the size that fills its column.
 *
 * It grows as well as shrinks. Shrinking alone was the obvious half: it stops
 * long copy running off the slide, but it leaves a one-word headline like
 * BRIEF sitting at the same size as CAMPAIGNS and looking like a caption that
 * lost its way. Filling the measure is what makes the slides look set rather
 * than typed, and the measurement happens in the page, after fonts are ready,
 * so it is the real width and not an estimate.
 */
export const FIT = `() => {
  const fill = (el, min, max) => {
    const room = el.parentElement.clientWidth;
    const fits = (size) => {
      el.style.fontSize = size + 'px';
      return el.scrollWidth <= room;
    };
    // Coarse pass by doubling bounds, then a binary search: stepping 2px at a
    // time from 190 to 260 is forty reflows per headline.
    let lo = min, hi = max;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(mid)) lo = mid; else hi = mid - 1;
    }
    el.style.fontSize = lo + 'px';
  };
  for (const el of document.querySelectorAll('.slab.fit')) fill(el, 48, 260);
  for (const el of document.querySelectorAll('.fit-quote')) {
    const box = el.parentElement;
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (size > 40 && el.scrollHeight > box.clientHeight) {
      size -= 2;
      el.style.fontSize = size + 'px';
    }
  }
}`;

export type RenderResult = { files: string[]; outDir: string };

export async function renderCarousel(
  spec: CarouselSpec,
  opts: {
    specDir: string;
    outDir: string;
    /**
     * Device pixel ratio. 2 gives a 2160x2700 archive file; 1 gives exactly
     * the 1080x1350 Instagram serves. Posting the larger file buys nothing -
     * Instagram re-encodes to 1080 either way - and at a post a day the
     * difference is about 400MB of repository a year.
     */
    scale?: number;
  },
): Promise<RenderResult> {
  const slides = await resolveMedia(spec.slides, opts.specDir);
  const html = pageHtml(spec, slides, await fontCss());

  await fs.mkdir(opts.outDir, { recursive: true });
  // Written next to the output so a failed render can be opened and inspected
  // rather than guessed at.
  const htmlPath = path.join(opts.outDir, '_preview.html');
  await fs.writeFile(htmlPath, html, 'utf8');

  const browser = await chromium.launch();
  const files: string[] = [];
  try {
    const page = await browser.newPage({
      viewport: { width: CANVAS.width, height: CANVAS.height },
      deviceScaleFactor: opts.scale ?? CANVAS.scale,
    });
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
    await page.evaluate('document.fonts.ready');
    await page.evaluate(`(${FIT})()`);

    const nodes = await page.locator('.slide').all();
    for (let i = 0; i < nodes.length; i++) {
      const file = path.join(opts.outDir, `${String(i + 1).padStart(2, '0')}.png`);
      await nodes[i].screenshot({ path: file });
      files.push(file);
    }
  } finally {
    await browser.close();
  }
  return { files, outDir: opts.outDir };
}
