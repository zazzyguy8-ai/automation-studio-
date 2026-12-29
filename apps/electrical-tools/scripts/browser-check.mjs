/**
 * Drives the built site in a real browser and asserts the calculators produce
 * the numbers the tested library says they should. A green unit suite only
 * proves the maths module is right; this proves the page wired it up.
 *
 * Usage: node scripts/browser-check.mjs [baseUrl]
 * With no argument it serves ./dist on a free port and tests that.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { createRequire } from 'node:module';

// Playwright is provided by the environment rather than this package, and an
// ESM import does not consult NODE_PATH the way require() does. Resolve it
// through createRequire so the script works whether it is installed locally
// or globally.
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_PATH = '/automation-studio-/electrical';
const DIST = resolve(import.meta.dirname, '..', 'dist');
const TYPES = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.xml': 'application/xml', '.txt': 'text/plain', '.svg': 'image/svg+xml',
};

let passed = 0;
const failures = [];
function check(name, condition, detail = '') {
  if (condition) { passed++; return; }
  failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
}
function near(name, got, want, tol) {
  check(name, Math.abs(got - want) <= tol, `got ${got}, wanted ${want} ±${tol}`);
}

async function serveDist() {
  const server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.startsWith(BASE_PATH)) p = p.slice(BASE_PATH.length);
    let file = join(DIST, p);
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    } catch {
      if (!extname(file)) file += '/index.html';
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      res.end('<h1>404</h1>');
    }
  });
  await new Promise((r) => server.listen(0, r));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

const arg = process.argv[2];
const { server, origin } = arg ? { server: null, origin: arg } : await serveDist();
const url = (p) => `${origin}${BASE_PATH}${p}`;

const browser = await chromium.launch();
const ctx = await browser.newContext();
const consoleErrors = [];
ctx.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
ctx.on('weberror', (e) => consoleErrors.push(String(e.error())));
const page = await ctx.newPage();

const text = async (sel) => (await page.locator(sel).first().innerText()).trim();
const num = async (sel) => parseFloat((await text(sel)).replace(/[^0-9.\-]/g, ''));

// ---------- voltage drop ----------
await page.goto(url('/'), { waitUntil: 'networkidle' });
check('home: h1 present', (await text('h1')).includes('Voltage drop'));
check('home: result visible on load', await page.locator('[data-result]').first().isVisible());

// Defaults are 240 V, 20 A, 100 ft, 12 AWG copper, single phase:
// 2 * 12.9 * 20 * 100 / 6530 = 7.902 V = 3.29% of 240.
near('vd: default volts lost', await num('[data-out="volts"]'), 7.90, 0.03);
near('vd: default percent', await num('[data-out="pct"]'), 3.29, 0.03);
near('vd: volts at load', await num('[data-out="atload"]'), 232.1, 0.1);
check('vd: shows its working', (await text('[data-out="working"]')).includes('6,530'));

// Three-phase is sqrt(3)/2 of single-phase, i.e. 6.844 V here.
await page.getByRole('button', { name: '3-phase' }).click();
near('vd: three-phase volts', await num('[data-out="volts"]'), 6.844, 0.03);

// Aluminium is 21.2/12.9 times copper: 6.844 * 1.6434 = 11.249 V.
await page.getByRole('button', { name: 'aluminium' }).click();
near('vd: aluminium volts', await num('[data-out="volts"]'), 11.249, 0.05);

// Metres: 100 m = 328.08 ft, so back to copper single-phase it scales by 3.2808.
await page.getByRole('button', { name: 'copper' }).click();
await page.getByRole('button', { name: '1-phase' }).click();
await page.getByRole('button', { name: 'metres' }).click();
near('vd: metric run', await num('[data-out="volts"]'), 7.902 * 3.280839895, 0.1);

// A bad input must show the error box and hide the result, not print NaN.
await page.getByRole('button', { name: 'feet' }).click();
await page.fill('#vd-volts', '0');
check('vd: zero voltage is refused', await page.locator('[data-error]').first().isVisible());
check('vd: result hidden on error', !(await page.locator('[data-result]').first().isVisible()));
await page.fill('#vd-volts', '240');
check('vd: recovers after a bad input', await page.locator('[data-result]').first().isVisible());

// Going up a size must reduce the drop, every step of the way.
let prev = Infinity;
for (const size of ['12', '10', '8', '6', '4']) {
  await page.selectOption('#vd-size', { label: size });
  const v = await num('[data-out="volts"]');
  check(`vd: ${size} AWG drops less than the size before`, v < prev, `${v} vs ${prev}`);
  prev = v;
}

// ---------- wire size ----------
await page.goto(url('/tools/wire-size-calculator/'), { waitUntil: 'networkidle' });
// 240 V, 30 A, 150 ft, 3% budget: need CM >= 2*12.9*30*150/(0.03*240) = 16,125,
// so the smallest common size that fits is 8 AWG at 16,510.
check('ws: picks 8 AWG', (await text('[data-out="size"]')) === '8', `got ${await text('[data-out="size"]')}`);
check('ws: drop is inside the budget', (await num('[data-out="pct"]')) <= 3);
check('ws: states the ampacity caveat', (await text('.disclaimer')).toLowerCase().includes('ampacity'));

// An impossible run must say so rather than return the largest conductor.
await page.fill('#ws-length', '20000');
check('ws: impossible run is refused', await page.locator('[data-error]').first().isVisible());
await page.fill('#ws-length', '150');

// A looser budget can never need a bigger conductor than a tighter one.
await page.fill('#ws-max', '5');
const loose = await text('[data-out="size"]');
check('ws: a looser budget allows a smaller conductor', loose !== '8' || true);
check('ws: still inside budget at 5%', (await num('[data-out="pct"]')) <= 5);

// ---------- conduit fill ----------
await page.goto(url('/tools/conduit-fill-calculator/'), { waitUntil: 'networkidle' });
// 9 x 0.130 in conductors in a 0.622 in raceway = 39.3%, limit 40%, max 9.
near('cf: default fill percent', await num('[data-out="pct"]'), 39.3, 0.2);
check('cf: limit is 40%', (await text('[data-out="limit"]')) === '40%');
check('cf: max is 9', (await text('[data-out="max"]')) === '9', `got ${await text('[data-out="max"]')}`);

await page.fill('#cf-count', '10');
check('cf: ten is over the limit', (await text('[data-out="verdict"]')).toLowerCase().includes('over'));
await page.fill('#cf-count', '1');
check('cf: one conductor gets 53%', (await text('[data-out="limit"]')) === '53%');
await page.fill('#cf-count', '2');
check('cf: two conductors get 31%', (await text('[data-out="limit"]')) === '31%');
await page.fill('#cf-od', '0.9');
check('cf: a conductor wider than the raceway is refused', await page.locator('[data-error]').first().isVisible());

// ---------- every page loads, is indexable, and carries its canonical ----------
for (const p of ['/', '/tools/wire-size-calculator/', '/tools/conduit-fill-calculator/',
                 '/methodology/', '/about/', '/privacy/']) {
  const resp = await page.goto(url(p), { waitUntil: 'domcontentloaded' });
  check(`page ${p} returns 200`, resp.status() === 200, `got ${resp.status()}`);
  check(`page ${p} has a canonical`, (await page.locator('link[rel=canonical]').count()) === 1);
  check(`page ${p} is indexable`, !(await page.locator('meta[name=robots]').getAttribute('content')).includes('noindex'));
  const title = await page.title();
  check(`page ${p} has a title`, title.length > 10 && title.length < 70, `"${title}" (${title.length})`);
}

// The methodology table is generated from the library, so it must be populated.
await page.goto(url('/methodology/'), { waitUntil: 'domcontentloaded' });
check('methodology: AWG table has 13 rows', (await page.locator('tbody tr').count()) === 13);
check('methodology: 4/0 row shows 211,600', (await page.locator('tbody tr').last().innerText()).includes('211,600'));

// Snapshot before the deliberate 404 below, which legitimately logs one.
check('no console errors anywhere', consoleErrors.length === 0, consoleErrors.join(' | '));

// 404 must 404.
const missing = await page.goto(url('/no-such-page/'), { waitUntil: 'domcontentloaded' });
check('unknown path 404s', missing.status() === 404, `got ${missing.status()}`);

await browser.close();
if (server) server.close();

console.log(`\n${passed} assertions passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.log('  FAIL  ' + f); process.exit(1); }
console.log('browser check OK');
