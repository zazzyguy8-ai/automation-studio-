/**
 * Build the marketing site into out/site/, ready to upload.
 *
 *   npm run site
 *   npm run site -- --theme midnight
 *
 * The output is one HTML file and a fonts folder. Nothing else: it can be
 * dropped onto the existing Webhouse hosting over FTP with no build step and
 * no runtime.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import { siteHtml } from '../src/site/render';
import { EN } from '../src/site/content';
import { BRAND, theme, isThemeId, THEME_IDS } from '../src/lib/brand/tokens';
import { MARK_IDS, type MarkId } from '../src/lib/brand/logo';

const REPO = path.resolve(__dirname, '..');

async function main() {
  const argv = process.argv.slice(2);
  const themeId = argv.includes('--theme') ? argv[argv.indexOf('--theme') + 1] : BRAND.theme;
  const markId = (argv.includes('--mark') ? argv[argv.indexOf('--mark') + 1] : BRAND.mark) as MarkId;
  if (!isThemeId(themeId)) throw new Error(`Unknown theme "${themeId}". Known: ${THEME_IDS.join(', ')}.`);
  if (!MARK_IDS.includes(markId)) throw new Error(`Unknown mark "${markId}". Known: ${MARK_IDS.join(', ')}.`);

  const out = path.join(REPO, 'out', 'site');
  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(path.join(out, 'fonts'), { recursive: true });

  // Only the faces this page uses, copied beside the HTML so the upload is
  // self-contained and the page does not call Google on every visit.
  const t = theme(themeId);
  const families = [t.type.sans, t.type.display].map((f) => f.replace(/"/g, '').toLowerCase().replace(/\s+/g, ''));
  const rawCss = await fs.readFile(path.join(REPO, 'assets', 'fonts.css'), 'utf8');
  const kept: string[] = [];
  for (const rule of rawCss.split('\n').filter(Boolean)) {
    const file = /url\('\.\/fonts\/([^']+)'\)/.exec(rule)?.[1];
    if (!file || !families.some((f) => file.startsWith(f))) continue;
    await fs.copyFile(path.join(REPO, 'assets', 'fonts', file), path.join(out, 'fonts', file));
    kept.push(rule.replace("url('./fonts/", "url('./fonts/"));
  }

  const html = siteHtml(EN, t, { fontCss: kept.join('\n'), mark: markId });
  await fs.writeFile(path.join(out, 'index.html'), html, 'utf8');

  const bytes = Buffer.byteLength(html);
  console.log(`\n  ${themeId} / ${markId}`);
  console.log(`  index.html  ${(bytes / 1024).toFixed(1)} KB`);
  console.log(`  fonts       ${kept.length} faces`);
  console.log(`  -> ${path.relative(process.cwd(), out)}\n`);
}

main().catch((e) => { console.error(`\n  ${e instanceof Error ? e.message : e}\n`); process.exit(1); });
