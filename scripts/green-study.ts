/**
 * Three greens, each shown as the full deck and the real site.
 *
 * Green is being asked to do what ultramarine did: own the cover, the
 * sign-off and the site hero. Those are large flat areas, and a green that
 * looks alive as a 40px swatch can turn into hospital corridor at full
 * bleed - so each candidate is rendered at the size it would actually be.
 *
 * Terracotta, bone and ink stay. Clay and leaf next to each other is earth
 * and plant, which is the point.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { renderCarousel } from '../src/lib/content/render';
import type { CarouselSpec } from '../src/lib/content/types';
import type { Surface, Voltage } from '../src/lib/brand/tokens';
import { siteHtml } from '../src/site/render';
import { EN } from '../src/site/content';

type Candidate = {
  note: string;
  /** Surface 0: the cover, the sign-off and the site hero. */
  hero: Surface;
  /** Surface 5 moves off green so the deck does not carry two of them. */
  deep: Surface;
  voltage: Voltage;
};

const GREENS: Record<string, Candidate> = {
  forest: {
    note: 'Deep bottle green. The quietest and the most grown-up; the voltage is a leaf green that only appears in small doses.',
    hero: { bg: '#0E3B2A', fg: '#F1EDE2', dim: '#8FAE9E', line: '#27573F' },
    deep: { bg: '#7A3A22', fg: '#F5EADF', dim: '#D4A98E', line: '#9A5537' },
    voltage: { hex: '#1E7A45', soft: '#5FE094', onVoltage: '#0B2A1E' },
  },
  chlorophyll: {
    note: 'Living leaf green, used full bleed. The loudest, and the closest in behaviour to the blue it replaces.',
    hero: { bg: '#1B9E4B', fg: '#F7F3E9', dim: '#C3E6CE', line: '#46B46F' },
    voltage: { hex: '#1B9E4B', soft: '#5CD188', onVoltage: '#0C3A1E' },
    deep: { bg: '#7A3A22', fg: '#F5EADF', dim: '#D4A98E', line: '#9A5537' },
  },
  moss: {
    note: 'Olive and dried grass. The most like paper and soil, and the furthest from anything that reads as technology.',
    hero: { bg: '#4C5D38', fg: '#F3EFE3', dim: '#BAC4A4', line: '#68794F' },
    deep: { bg: '#7A3A22', fg: '#F5EADF', dim: '#D4A98E', line: '#9A5537' },
    voltage: { hex: '#5E7B2E', soft: '#A8C65E', onVoltage: '#F3EFE3' },
  },
};

async function main() {
  const specPath = path.resolve('content/what-we-build.json');
  const spec = JSON.parse(await fs.readFile(specPath, 'utf8')) as CarouselSpec;
  const fontCss = await fs.readFile(path.join('assets', 'fonts.css'), 'utf8');

  for (const [name, c] of Object.entries(GREENS)) {
    const tokens = await import('../src/lib/brand/tokens');
    const t = tokens.theme('atelier');
    const before = { surfaces: [...t.surfaces], voltage: t.voltage };
    t.surfaces[0] = c.hero;
    t.surfaces[5] = c.deep;
    t.voltage = c.voltage;
    try {
      await renderCarousel(spec, {
        specDir: path.dirname(specPath),
        outDir: path.resolve('out/green-study', name),
        scale: 1,
      });
      const siteDir = path.resolve('out/green-study', `${name}-site`);
      await fs.mkdir(siteDir, { recursive: true });
      await fs.writeFile(
        path.join(siteDir, 'index.html'),
        siteHtml(EN, t, { fontCss: fontCss.replace(/\.\/fonts\//g, '../../../assets/fonts/'), mark: 'monolith' }),
        'utf8',
      );
      console.log(`  ${name.padEnd(13)} ${c.hero.bg}  voltage ${c.voltage.hex}  ${c.note}`);
    } finally {
      t.surfaces.splice(0, t.surfaces.length, ...before.surfaces);
      t.voltage = before.voltage;
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
