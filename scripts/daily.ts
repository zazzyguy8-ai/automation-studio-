/**
 * The daily post.
 *
 *   npm run daily -- content/what-we-build.json            # render, do not post
 *   npm run daily -- content/what-we-build.json --publish  # render and post
 *
 * Publishing needs IG_USER_ID, IG_ACCESS_TOKEN and IG_IMAGE_BASE_URL. Without
 * them the run still renders the carousel and records it - a scheduled job
 * that produces a finished post nobody sent is a far better failure than one
 * that crashes and produces nothing.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { renderCarousel } from '../src/lib/content/render';
import type { CarouselSpec } from '../src/lib/content/types';
import { isThemeId } from '../src/lib/brand/tokens';
import { InstagramError, configFromEnv, publishCarousel } from '../src/lib/social/instagram';
import { urlsFor, verifyReachable } from '../src/lib/social/hosting';
import { record } from '../src/lib/social/ledger';

function log(m: string) {
  console.log(m);
}

function fail(msg: string): never {
  console.error(`\n  ${msg}\n`);
  process.exit(1);
}

/** The caption Instagram gets: body, a blank line, then hashtags. */
function captionFor(spec: CarouselSpec): string {
  const tags = (spec.hashtags ?? []).map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ');
  return [spec.caption?.trim(), tags].filter(Boolean).join('\n\n');
}

async function main() {
  const argv = process.argv.slice(2);
  const wantPublish = argv.includes('--publish');
  const specArg = argv.find((a) => !a.startsWith('--'));
  if (!specArg) fail('Usage: npm run daily -- <spec.json> [--publish]');

  const specPath = path.resolve(specArg);
  let spec: CarouselSpec;
  try {
    spec = JSON.parse(await fs.readFile(specPath, 'utf8')) as CarouselSpec;
  } catch (err) {
    fail(`Could not read ${specPath}: ${(err as Error).message}`);
  }
  if (!spec.slug || !isThemeId(spec.theme) || !spec.slides?.length) {
    fail(`${specPath} is not a usable spec: it needs a slug, a known theme and slides.`);
  }

  // ---- render ------------------------------------------------------------
  // Straight into posts/, at feed size: this is the copy that gets committed,
  // served and posted, so there is no second artefact to keep in step with it.
  const outDir = path.resolve('posts', spec.slug);
  const { files } = await renderCarousel(spec, {
    specDir: path.dirname(specPath),
    outDir,
    scale: 1,
  });
  log(`\n  rendered ${files.length} slides -> ${path.relative(process.cwd(), outDir)}`);

  const caption = captionFor(spec);
  const entry = {
    slug: spec.slug,
    renderedAt: new Date().toISOString(),
    theme: spec.theme,
    slideCount: files.length,
    topic: spec.slides[0] && 'headline' in spec.slides[0] ? spec.slides[0].headline : spec.slug,
    caption,
  };
  await record(entry);

  if (!wantPublish) {
    log('  --publish not given: nothing was posted.\n');
    return;
  }

  // ---- the three things publishing needs ---------------------------------
  const cfg = configFromEnv();
  const baseUrl = process.env.IG_IMAGE_BASE_URL?.trim();
  const missing = ['missing' in cfg ? cfg.missing : [], baseUrl ? [] : ['IG_IMAGE_BASE_URL']].flat();
  if (missing.length || !('config' in cfg) || !baseUrl) {
    log(`\n  Not posting: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not set.`);
    log('  The carousel is rendered and recorded; set them and run again.\n');
    return;
  }

  // ---- the images have to be public before a post can exist --------------
  const urls = urlsFor(baseUrl, spec.slug, files.map((f) => path.basename(f)));
  log('\n  checking the slides are publicly readable');
  const check = await verifyReachable(urls);
  if (!check.ok) {
    console.error(`\n  ${check.reason}\n`);
    for (const f of check.failures) console.error(`    ${f.url}\n      ${f.problem}`);
    console.error(
      `\n  Commit and push posts/${spec.slug}/, or upload it to that base URL, then run again.\n`,
    );
    process.exit(1);
  }
  log(`  all ${urls.length} slides reachable`);

  // ---- post --------------------------------------------------------------
  log('\n  publishing');
  const result = await publishCarousel(cfg.config, urls, caption, log);
  await record({ ...entry, published: { at: new Date().toISOString(), ...result } });
  log(`\n  posted: ${result.permalink ?? result.mediaId}\n`);
}

main().catch((err) => {
  // An error Instagram itself reported is a message to read, not a stack to
  // dig through; anything else is ours and the trace is the useful part.
  if (err instanceof InstagramError) fail(`Instagram refused it: ${err.message}`);
  fail(err instanceof Error ? (err.stack ?? err.message) : String(err));
});
