/**
 * Render a carousel as video.
 *
 *   npx tsx scripts/motion.ts content/what-we-build.json
 *   npx tsx scripts/motion.ts content/what-we-build.json --only 6
 *   npx tsx scripts/motion.ts content/what-we-build.json --seconds 6 --fps 24
 *
 * Writes out/carousels/<slug>/motion/NN.mp4, numbered to match the stills, so
 * a post can mix the two: still cover, moving body.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { renderMotion, MOTION } from '../src/lib/content/motion';
import type { CarouselSpec } from '../src/lib/content/types';

const REPO = path.resolve(__dirname, '..');

const FLAGS = ['only', 'fps', 'seconds', 'crf'];

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}

/** The first bare argument, skipping every flag and the value that follows it. */
function positional(argv: string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      if (FLAGS.includes(argv[i].slice(2))) i++;
      continue;
    }
    return argv[i];
  }
  return undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const specPath = positional(argv);
  if (!specPath) throw new Error('Usage: tsx scripts/motion.ts <spec.json> [--only 2,6] [--fps 30] [--seconds 4.5]');

  const abs = path.resolve(specPath);
  const spec: CarouselSpec = JSON.parse(await fs.readFile(abs, 'utf8'));
  const only = flag(argv, 'only')?.split(',').map((n) => Number(n.trim()));
  const fps = Number(flag(argv, 'fps') ?? MOTION.fps);
  const seconds = Number(flag(argv, 'seconds') ?? MOTION.seconds);

  const outDir = path.join(REPO, 'out', 'carousels', spec.slug, 'motion');
  const total = Math.round(fps * seconds);
  process.stdout.write(`\n  ${spec.slug}  ${seconds}s at ${fps}fps  (${total} frames)\n`);

  const started = Date.now();
  const { files } = await renderMotion(spec, {
    specDir: path.dirname(abs),
    outDir,
    only,
    fps,
    seconds,
    onFrame: (done, all) => {
      if (done % 10 === 0 || done === all) {
        process.stdout.write(`\r  frames ${String(done).padStart(3)}/${all}   `);
      }
    },
  });

  process.stdout.write('\r');
  for (const f of files) {
    const { size } = await fs.stat(f);
    console.log(`  ${path.basename(f)}  ${(size / 1024 / 1024).toFixed(2)} MB`);
  }
  console.log(`  ${((Date.now() - started) / 1000).toFixed(0)}s  -> ${path.relative(process.cwd(), outDir)}\n`);
}

main().catch((e) => {
  console.error(`\n  ${e instanceof Error ? e.message : e}\n`);
  process.exit(1);
});
