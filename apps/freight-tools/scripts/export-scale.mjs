/**
 * Exports the density scale as JSON so the Excel workbook generator can be
 * built from the same source the site and the tests use. Without this the
 * workbook would be a second, hand-copied scale: the exact drift this
 * codebase avoids everywhere else.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { DENSITY_SCALE, DENSITY_SCALE_EFFECTIVE, LEGACY_ONLY_CLASSES } from '../src/lib/freight.ts';

mkdirSync(new URL('../build/', import.meta.url), { recursive: true });
const out = new URL('../build/scale.json', import.meta.url);

writeFileSync(
  out,
  JSON.stringify(
    {
      effective: DENSITY_SCALE_EFFECTIVE,
      legacyOnly: LEGACY_ONLY_CLASSES,
      // Ascending by lower bound, which is the order a spreadsheet MATCH
      // with match_type 1 requires.
      bands: [...DENSITY_SCALE]
        .sort((a, b) => a.minInclusive - b.minInclusive)
        .map((b) => ({
          min: b.minInclusive,
          max: b.maxExclusive,
          class: b.freightClass,
        })),
    },
    null,
    2,
  ),
);
console.log(`wrote ${out.pathname}`);
