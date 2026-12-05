/**
 * Render one deck repeatedly, changing only the voltage colour.
 *
 * The question "which accent" cannot be answered from swatches: a colour that
 * looks right as a square can die on a 190px headline and vibrate against a
 * photo. So the study renders the real deck, every time.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { renderCarousel } from '../src/lib/content/render';
import type { CarouselSpec } from '../src/lib/content/types';
import type { Voltage } from '../src/lib/brand/tokens';

const CANDIDATES: Record<string, Voltage & { note: string }> = {
  ultramarine: {
    hex: '#2B36E8',
    soft: '#8891FF',
    onVoltage: '#F4F0E8',
    note: 'Klein blue. The complement of terracotta, and the one art-historical colour that still reads as electric.',
  },
  acid: {
    hex: '#C8F23C',
    soft: '#D8FF4F',
    onVoltage: '#17130F',
    note: 'Acid lime. Loudest of the three and the most of-the-moment, which cuts both ways.',
  },
  magenta: {
    hex: '#F0247A',
    soft: '#FF6FA8',
    onVoltage: '#FFF6F9',
    note: 'Electric magenta. Warm enough to sit beside terracotta without fighting it.',
  },
};

async function main() {
  const specPath = path.resolve(process.argv[2] ?? 'content/what-we-build.json');
  const base = JSON.parse(await fs.readFile(specPath, 'utf8')) as CarouselSpec;

  // The theme module is re-imported per candidate so the patch below cannot
  // leak between runs.
  for (const [name, v] of Object.entries(CANDIDATES)) {
    const tokens = await import('../src/lib/brand/tokens');
    const t = tokens.theme(base.theme);
    const original = t.voltage;
    t.voltage = { hex: v.hex, soft: v.soft, onVoltage: v.onVoltage };
    try {
      const outDir = path.resolve('out/accent-study', name);
      await renderCarousel(base, { specDir: path.dirname(specPath), outDir });
      console.log(`  ${name.padEnd(12)} ${v.hex}  ${v.note}`);
    } finally {
      t.voltage = original;
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
