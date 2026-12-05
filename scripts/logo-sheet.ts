/**
 * Render the candidate marks: large, small, on light, on dark, and as an app
 * icon. A mark that only works at 400px is not a mark.
 */

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { MARK_IDS, MARK_NOTES, markSvg } from '../src/lib/brand/logo';
import { theme } from '../src/lib/brand/tokens';

const REPO = path.resolve(__dirname, '..');

async function main() {
  const t = theme(process.argv[2] ?? 'atelier');
  const fonts = (await fs.readFile(path.join(REPO, 'assets', 'fonts.css'), 'utf8')).replace(
    /url\('\.\/fonts\//g,
    `url('${pathToFileURL(path.join(REPO, 'assets') + path.sep).href}fonts/`,
  );

  const rows = MARK_IDS.map(
    (id, i) => `
    <section class="row">
      <div class="meta">
        <span class="idx">0${i + 1}</span>
        <h3>${id}</h3>
        <p>${MARK_NOTES[id]}</p>
      </div>
      <div class="big light">${markSvg(t.ui.fg, id)}</div>
      <div class="big dark">${markSvg(t.ui.bg, id)}</div>
      <div class="big accent">${markSvg(t.ui.onAccent, id)}</div>
      <div class="lock">
        <span class="sm">${markSvg(t.ui.fg, id)}</span>
        <span class="word">Friedmann <em>Media</em></span>
      </div>
      <div class="tiny">
        <span class="t28">${markSvg(t.ui.fg, id)}</span>
        <span class="t18">${markSvg(t.ui.fg, id)}</span>
      </div>
    </section>`,
  ).join('');

  const html = `<!doctype html><meta charset="utf-8"><style>${fonts}
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1600px;background:${t.ui.bg};color:${t.ui.fg};
       font-family:${t.type.sans},sans-serif;padding:56px 60px}
  h1{font-size:40px;font-weight:800;letter-spacing:-.03em;margin-bottom:6px}
  .lede{color:${t.ui.dim};font-size:19px;margin-bottom:44px}
  .row{display:grid;grid-template-columns:330px 150px 150px 150px 1fr 150px;
       gap:34px;align-items:center;padding:34px 0;border-top:1px solid ${t.ui.line}}
  .idx{font-size:14px;color:${t.ui.dim};letter-spacing:.14em}
  .meta h3{font-size:25px;font-weight:700;text-transform:uppercase;letter-spacing:-.01em;margin:4px 0 8px}
  .meta p{font-size:16px;line-height:1.4;color:${t.ui.dim}}
  .big{display:grid;place-items:center;height:150px;border-radius:22px}
  .big svg{width:88px;height:88px}
  .big.light{background:${t.ui.panel};border:1px solid ${t.ui.line}}
  .big.dark{background:${t.ui.fg}}
  .big.accent{background:${t.ui.accent}}
  .lock{display:flex;align-items:center;gap:16px}
  .lock .sm svg{width:46px;height:46px;display:block}
  .word{font-size:42px;font-weight:700;letter-spacing:-.03em}
  .word em{font-style:normal;font-weight:400;opacity:.6}
  .tiny{display:flex;align-items:flex-end;gap:18px}
  .t28 svg{width:28px;height:28px;display:block}
  .t18 svg{width:18px;height:18px;display:block}
  </style>
  <h1>Friedmann Media &mdash; mark candidates</h1>
  <p class="lede">Each row: large on light, reversed, on accent, full lockup, then 28px and 18px &mdash; the sizes a favicon and a watermark actually get.</p>
  ${rows}`;

  const out = path.join(REPO, 'out', 'preview');
  await fs.mkdir(out, { recursive: true });
  const file = path.join(out, '_logos.html');
  await fs.writeFile(file, html, 'utf8');

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
    await page.evaluate('document.fonts.ready');
    await page.screenshot({ path: path.join(out, 'logos.png'), fullPage: true });
  } finally {
    await browser.close();
  }
  console.log('  -> out/preview/logos.png');
}

main().catch((e) => { console.error(e); process.exit(1); });
