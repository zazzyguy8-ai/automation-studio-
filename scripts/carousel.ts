/**
 * Render a carousel spec to PNGs.
 *
 *   npm run carousel -- content/what-we-build.json
 *   npm run carousel -- content/what-we-build.json --theme midnight
 *   npm run carousel -- content/what-we-build.json --all-themes
 *
 * Output lands in out/carousels/<slug>[-<theme>]/01.png ...
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { renderCarousel } from '../src/lib/content/render';
import type { CarouselSpec } from '../src/lib/content/types';
import { THEME_IDS, isThemeId } from '../src/lib/brand/tokens';

function fail(msg: string): never {
  console.error(`\n  ${msg}\n`);
  process.exit(1);
}

async function main() {
  const argv = process.argv.slice(2);
  const specArg = argv.find((a) => !a.startsWith('--'));
  if (!specArg) fail('Usage: npm run carousel -- <spec.json> [--theme <id>] [--all-themes]');

  const specPath = path.resolve(specArg);
  let spec: CarouselSpec;
  try {
    spec = JSON.parse(await fs.readFile(specPath, 'utf8')) as CarouselSpec;
  } catch (err) {
    fail(`Could not read ${specPath}: ${(err as Error).message}`);
  }
  if (!spec.slug || !Array.isArray(spec.slides) || spec.slides.length === 0) {
    fail(`${specPath} is not a carousel spec: it needs a "slug" and a non-empty "slides" array.`);
  }

  const themeFlag = argv[argv.indexOf('--theme') + 1];
  const themes = argv.includes('--all-themes')
    ? THEME_IDS
    : argv.includes('--theme')
      ? [themeFlag]
      : [spec.theme];

  for (const id of themes) {
    if (!isThemeId(id)) fail(`Unknown theme "${id}". Known: ${THEME_IDS.join(', ')}.`);
    const outDir = path.resolve(
      'out/carousels',
      themes.length > 1 ? `${spec.slug}-${id}` : spec.slug,
    );
    const { files } = await renderCarousel({ ...spec, theme: id }, {
      specDir: path.dirname(specPath),
      outDir,
    });
    console.log(`  ${id.padEnd(9)} ${files.length} slides -> ${path.relative(process.cwd(), outDir)}`);
  }
}

main().catch((err) => fail(err instanceof Error ? err.stack ?? err.message : String(err)));
