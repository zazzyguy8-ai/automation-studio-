/**
 * Capture the site as two tall screenshots, one desktop and one phone.
 *
 *   npm run site:shots
 *
 * These are what scrolls inside the laptop and phone on the WEB slide. They
 * are full-page captures rather than a view of the top, because the slide
 * scrolls through them: a screenshot of the hero alone has nowhere to go.
 *
 * Run this after any change to the site, or the deck will keep showing the
 * previous version of it.
 */

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = path.resolve(__dirname, '..');
const SITE = path.join(REPO, 'out', 'site', 'index.html');
const MEDIA = path.join(REPO, 'content', 'media');

/**
 * Widths, not device names. 1440 is the desktop layout the laptop shows; 390
 * is narrow enough to land on the phone breakpoints rather than a squeezed
 * desktop. The scale factors keep each capture close to the pixel density it
 * is drawn at on the slide, so neither is upscaled mush or a 20 MB file.
 */
const SHOTS = [
  { name: 'site-desktop', width: 1440, height: 900, scale: 1 },
  { name: 'site-phone', width: 390, height: 844, scale: 2 },
];

async function main() {
  try {
    await fs.access(SITE);
  } catch {
    throw new Error(`No built site at ${path.relative(process.cwd(), SITE)}. Run "npm run site" first.`);
  }

  const browser = await chromium.launch();
  console.log('');
  try {
    for (const shot of SHOTS) {
      const page = await browser.newPage({
        viewport: { width: shot.width, height: shot.height },
        deviceScaleFactor: shot.scale,
      });
      await page.goto(pathToFileURL(SITE).href, { waitUntil: 'load' });
      await page.evaluate('document.fonts.ready');
      const file = path.join(MEDIA, `${shot.name}.png`);
      await page.screenshot({ path: file, fullPage: true });
      await page.close();

      const { size } = await fs.stat(file);
      console.log(
        `  ${shot.name.padEnd(14)} ${pngSize(await fs.readFile(file)).padEnd(12)}` +
          `  ${(size / 1024 / 1024).toFixed(1)} MB  (${shot.width}px layout)`,
      );
    }
  } finally {
    await browser.close();
  }
  console.log('');
}

/**
 * Pixel size straight out of the PNG header.
 *
 * An earlier version asked a browser page to load the file and report
 * naturalWidth. A blank page is not allowed to read file:// URLs, so the
 * image never loaded, the promise never settled, and the script hung with no
 * error at all - the worst way for a progress log to fail.
 */
function pngSize(buf: Buffer): string {
  return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
}

main().catch((e) => {
  console.error(`\n  ${e instanceof Error ? e.message : e}\n`);
  process.exit(1);
});
