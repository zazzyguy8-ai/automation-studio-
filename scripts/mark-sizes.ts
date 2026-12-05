/** Render one mark at the sizes it actually has to survive. */
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { markSvg, type MarkId } from '../src/lib/brand/logo';

const SIZES = [96, 48, 32, 24, 18, 14];

async function main() {
  const ids = (process.argv.slice(2).length ? process.argv.slice(2) : ['lineage', 'monolith']) as MarkId[];
  const rows = ids.map((id) => `
    <div class="row"><span class="name">${id}</span>
      ${SIZES.map((s) => `<span class="cell"><i style="width:${s}px;height:${s}px">${markSvg('#17130F', id)}</i><b>${s}</b></span>`).join('')}
      ${SIZES.map((s) => `<span class="cell dark"><i style="width:${s}px;height:${s}px">${markSvg('#F4F0E8', id)}</i></span>`).join('')}
    </div>`).join('');
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{background:#F4F0E8;font:13px system-ui;padding:28px;width:900px;margin:0}
    .row{display:flex;align-items:flex-end;gap:16px;padding:18px 0;border-top:1px solid #DFD7C8}
    .name{width:90px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}
    .cell{display:flex;flex-direction:column;align-items:center;gap:5px}
    .cell.dark{background:#17130F;padding:7px;border-radius:5px}
    .cell i svg{width:100%;height:100%;display:block} b{font-weight:400;color:#8C8176;font-size:10px}
  </style>${rows}`;
  const file = path.resolve('out/preview/_marks.html');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, html);
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 900, height: 300 }, deviceScaleFactor: 3 });
  await page.goto(pathToFileURL(file).href);
  await page.screenshot({ path: 'out/preview/mark-sizes.png', fullPage: true });
  await b.close();
  console.log('  -> out/preview/mark-sizes.png');
}
main().catch((e) => { console.error(e); process.exit(1); });
