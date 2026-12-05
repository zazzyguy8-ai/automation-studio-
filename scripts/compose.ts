/**
 * Write a new carousel spec.
 *
 *   npm run compose                    # pick an angle, write content/<date>-<slug>.json
 *   npm run compose -- --angle opinion # force one
 *   npm run compose -- --render        # and render it straight away
 *
 * The spec is written to disk rather than piped onward on purpose: a post
 * that goes out unread is the one thing this whole pipeline should not make
 * easy. The file is there to be opened and edited before it is published.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { compose, toSpec } from '../src/lib/content/compose';
import { ANGLES, type AngleId } from '../src/lib/content/brief';
import { renderCarousel } from '../src/lib/content/render';
import { recentTopics } from '../src/lib/social/ledger';
import { availableMedia, provenTopics } from '../src/lib/content/sources';

const CONTENT = path.resolve('content');

async function main() {
  const argv = process.argv.slice(2);
  const angleArg = argv.includes('--angle') ? argv[argv.indexOf('--angle') + 1] : undefined;
  if (angleArg && !ANGLES.some((a) => a.id === angleArg)) {
    throw new Error(`Unknown angle "${angleArg}". Known: ${ANGLES.map((a) => a.id).join(', ')}.`);
  }

  const media = await availableMedia();
  const recent = await recentTopics(20);
  const proven = await provenTopics();

  console.log(`\n  ${media.length} photograph${media.length === 1 ? '' : 's'} available`);
  if (media.length === 0) console.log('  (writing a type-only deck; drop images in content/media/ to change that)');
  console.log(`  ${recent.length} recent topics to avoid`);
  if (proven.length) console.log(`  ${proven.length} proven topics to echo`);

  const composed = await compose({
    availableMedia: media,
    recentTopics: recent,
    provenTopics: proven,
    angle: angleArg as AngleId | undefined,
  });

  const date = new Date().toISOString().slice(0, 10);
  const spec = { ...toSpec(composed), slug: `${date}-${composed.slug}` };
  const file = path.join(CONTENT, `${spec.slug}.json`);
  await fs.writeFile(file, JSON.stringify(spec, null, 2) + '\n', 'utf8');

  console.log(`\n  ${composed.topic}`);
  for (const s of composed.slides) {
    const label =
      s.kind === 'cover' ? `${s.eyebrow} / ${s.headline}`
      : s.kind === 'numbered' ? `${s.title}${s.titleTail ?? ''}`
      : s.kind === 'statement' ? s.quote.replace(/\n/g, ' ')
      : `${s.eyebrow} / ${s.headline}`;
    console.log(`    ${s.kind.padEnd(10)} ${label}`);
  }
  console.log(`\n  -> ${path.relative(process.cwd(), file)}`);

  if (argv.includes('--render')) {
    const { files } = await renderCarousel(spec, {
      specDir: CONTENT,
      outDir: path.resolve('posts', spec.slug),
      scale: 1,
    });
    console.log(`  -> ${files.length} slides in posts/${spec.slug}\n`);
  } else {
    console.log(`     npm run daily -- ${path.relative(process.cwd(), file)}\n`);
  }
}

main().catch((e) => {
  console.error(`\n  ${e instanceof Error ? e.message : e}\n`);
  process.exit(1);
});
