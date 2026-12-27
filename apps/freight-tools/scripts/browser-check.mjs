/**
 * Drives the real calculators in a browser against a running preview server.
 *
 * The unit tests cover the arithmetic; this covers the wiring between that
 * arithmetic and the page, which is where a working library still ships a
 * broken tool. Start `npm run preview` first, then run this.
 *
 * Playwright is resolved through createRequire so it is picked up from a
 * global install as well as a local one.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.CHECK_BASE ?? 'http://localhost:4321/automation-studio-';
const fails = [];
const ok = (label, cond, detail = '') => {
  if (cond) console.log(`  PASS  ${label}`);
  else {
    console.log(`  FAIL  ${label} ${detail}`);
    fails.push(label);
  }
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });

const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

// ---------- homepage calculator ----------
console.log('\nHomepage freight class calculator');
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });

const out = (name) => page.locator(`[data-out="${name}"]`).first().innerText();

ok('default 48x40x48 @ 500lb gives class 100', (await out('class')) === '100', await out('class'));
ok('density reads 9.38 pcf', (await out('density')) === '9.38', await out('density'));
ok('cubic feet reads 53.33', (await out('cuft')) === '53.33', await out('cuft'));

// Band edge: 533.34 lb on 53.33 cf is 10.0 pcf exactly -> class 92.5 + warning.
await page.fill('#fc-weight', '533.34');
await page.waitForTimeout(120);
ok('exactly 10.0 pcf gives class 92.5 (lower bound inclusive)', (await out('class')) === '92.5', await out('class'));
const edge = await page.locator('[data-out="edge-note"]').innerText();
ok('band-edge warning appears', /Close to a band edge/i.test(edge));

// Mid-band should not warn.
await page.fill('#fc-weight', '500');
await page.waitForTimeout(120);
ok('mid-band shows no warning', (await page.locator('[data-out="edge-note"]').innerText()).trim() === '');

// Light and bulky.
await page.fill('#fc-height', '60');
await page.fill('#fc-weight', '120');
await page.waitForTimeout(120);
ok('48x40x60 @ 120lb gives class 300', (await out('class')) === '300', await out('class'));

// Dense.
await page.fill('#fc-height', '24');
await page.fill('#fc-weight', '1500');
await page.waitForTimeout(120);
ok('48x40x24 @ 1500lb gives class 50', (await out('class')) === '50', await out('class'));

// Metric equivalence.
await page.fill('#fc-length', '121.92');
await page.fill('#fc-width', '101.6');
await page.fill('#fc-height', '121.92');
await page.fill('#fc-weight', '226.796');
await page.click('[data-unit="dim"][data-value="cm"]');
await page.click('[data-unit="wt"][data-value="kg"]');
await page.waitForTimeout(150);
ok('metric 121.92x101.6x121.92cm @ 226.8kg also gives class 100', (await out('class')) === '100', await out('class'));

// Multiple pieces must scale volume, not change density.
await page.click('[data-unit="dim"][data-value="in"]');
await page.click('[data-unit="wt"][data-value="lb"]');
await page.fill('#fc-length', '48');
await page.fill('#fc-width', '40');
await page.fill('#fc-height', '48');
await page.fill('#fc-weight', '1000');
await page.fill('#fc-pieces', '2');
await page.waitForTimeout(150);
ok('2 pallets @ 1000lb total keeps class 100', (await out('class')) === '100', await out('class'));
ok('2 pallets doubles cubic feet to 106.67', (await out('cuft')) === '106.67', await out('cuft'));

// Invalid input must explain, not silently show a stale answer.
await page.fill('#fc-weight', '0');
await page.waitForTimeout(150);
const errText = await page.locator('[data-out="error-text"]').innerText();
ok('zero weight shows a clear message', /greater than zero/i.test(errText), errText);

// ---------- chargeable weight ----------
console.log('\nChargeable weight calculator');
await page.goto(`${BASE}/tools/chargeable-weight-calculator/`, { waitUntil: 'networkidle' });
const cw = (n) => page.locator(`[data-cwout="${n}"]`).first().innerText();

// 120x80x100cm = 0.96 cbm -> 160 kg volumetric vs 180 kg actual -> bills on gross.
ok('0.96cbm @ 180kg bills on gross weight', (await cw('chargeable')).includes('180'), await cw('chargeable'));
ok('volumetric computes to 160 kg', (await cw('volumetric')).includes('160'), await cw('volumetric'));
ok('volume reads 0.96 cbm', (await cw('volume')).includes('0.96'), await cw('volume'));
ok('note says actual weight governs', /actual weight/i.test(await cw('note')));

await page.fill('#cw-weight', '90');
await page.waitForTimeout(150);
ok('same crate at 90kg flips to volumetric', (await cw('chargeable')).includes('160'), await cw('chargeable'));
ok('note warns you pay on volume', /pay on volume/i.test(await cw('note')));

// ---------- linear feet ----------
console.log('\nLinear feet calculator');
await page.goto(`${BASE}/tools/linear-feet-calculator/`, { waitUntil: 'networkidle' });
const lf = (n) => page.locator(`[data-lfout="${n}"]`).first().innerText();
ok('6 pallets = 12 linear feet', (await lf('feet')) === '12', await lf('feet'));
ok('2 per row', (await lf('perrow')) === '2', await lf('perrow'));
await page.fill('#lf-pieces', '10');
await page.waitForTimeout(150);
ok('10 pallets = 20 linear feet', (await lf('feet')) === '20', await lf('feet'));
ok('over threshold warns', /Over the 12-foot threshold/i.test(await lf('note')));
await page.click('[data-lfstack][data-value="yes"]');
await page.waitForTimeout(150);
// 10 stacked = 5 units at 2 per row = 3 rows (2+2+1) = 12 ft. Rows are
// discrete, so stacking does not halve the figure exactly.
ok('stacking 10 pallets drops 20 ft to 12 ft', (await lf('feet')) === '12', await lf('feet'));
ok('stacked row count is 3', (await lf('rows')) === '3', await lf('rows'));

// ---------- a per-class page ----------
console.log('\nPer-class page');
await page.goto(`${BASE}/freight-class/92-5/`, { waitUntil: 'networkidle' });
const h1 = await page.locator('h1').innerText();
ok('class 92.5 page renders with correct heading', h1 === 'Freight class 92.5', h1);
ok('shows its density band', (await page.content()).includes('10 but less than 12 pcf'));
ok('highlights its row in the scale table', (await page.locator('tr.is-current').count()) === 1);

// ---------- pallet calculator ----------
console.log('\nPallet calculator');
await page.goto(`${BASE}/tools/pallet-calculator/`, { waitUntil: 'networkidle' });
const pl = (n) => page.locator(`[data-plout="${n}"]`).first().innerText();

// 12in carton on a 48x40 pallet: 12 per layer, 4 layers under a 60in cap
// once the 5.5in deck is counted.
ok('12in cartons give 48 per pallet', (await pl('perpallet')) === '48', await pl('perpallet'));
ok('reports 4 layers of 12', (await pl('layers')) === '4 x 12'.replace('x', '\u00d7'), await pl('layers'));
ok('loaded height is 53.5 in', (await pl('height')) === '53.5 in', await pl('height'));
ok('53ft van takes 30 pallets turned', (await pl('pallets')) === '30', await pl('pallets'));
ok('total cartons is 1,440', (await pl('totalcartons')) === '1,440', await pl('totalcartons'));
ok('explains single-orientation method', /conservative floor/i.test(await pl('note')));
ok('spots unused headroom for a second tier', /second tier/i.test(await pl('note')));

await page.selectOption('#pl-equip', 'container20');
await page.waitForTimeout(150);
ok('20ft container takes 8 pallets single-orientation', (await pl('pallets')) === '8', await pl('pallets'));

// A carton that cannot fit must say so rather than show zero.
await page.fill('#pl-cl', '60');
await page.waitForTimeout(150);
const plErr = await page.locator('[data-plout="error"]').innerText();
ok('oversized carton explains the problem', /does not fit on a/i.test(plErr), plErr);

// ---------- bulk classifier ----------
console.log('\nBulk classifier');
await page.goto(`${BASE}/tools/bulk-freight-class-calculator/`, { waitUntil: 'networkidle' });
const bo = (n) => page.locator(`[data-bout="${n}"]`).first().innerText();

await page.click('[data-bulk-sample]');
await page.waitForTimeout(250);

ok('classifies all 8 sample rows', (await bo('classified')) === '8', await bo('classified'));
ok('no sample row fails', (await bo('failed')) === '0', await bo('failed'));
ok('finds the one row on a band edge', (await bo('atrisk')) === '1', await bo('atrisk'));
ok('spans 5 distinct classes', (await bo('spread')) === '5', await bo('spread'));

const bodyRows = await page.locator('[data-bout="rows"] tr').count();
ok('renders a row per shipment', bodyRows === 8, String(bodyRows));

const firstClass = await page.locator('[data-bout="rows"] tr').first().locator('td').nth(5).innerText();
ok('first sample row classes at 100', firstClass === '100', firstClass);

const edgeRow = await page.locator('[data-bout="rows"] tr', { hasText: 'Machined parts' }).innerText();
ok('the 9.99 pcf row is the flagged one', /Near band edge/.test(edgeRow), edgeRow);

// A header missing a required column must say which, not guess.
await page.fill('#bulk-input', 'description,length,width,weight\nThing,48,40,500');
await page.waitForTimeout(250);
const bErr = await bo('error');
ok('names the missing column', /height/i.test(bErr), bErr);
ok('does not show results for an unusable header', await page.locator('[data-bulk-result]').isHidden());

// "length" ends in h: it must not be mistaken for a height column.
ok('does not mistake length for height', !/could not find a column for weight\b/i.test(bErr));

// Bad rows must not take the good ones down with them.
await page.fill('#bulk-input', 'ref,l,w,h,wgt\nGood,48,40,48,500\nBad,48,,48,500\nAlsoGood,48,40,24,1500');
await page.waitForTimeout(250);
ok('classifies around a broken row', (await bo('classified')) === '2', await bo('classified'));
ok('counts the broken row', (await bo('failed')) === '1', await bo('failed'));
const brokenRow = await page.locator('[data-bout="rows"] tr', { hasText: 'Bad' }).innerText();
ok('explains why the row failed', /width/.test(brokenRow), brokenRow);

// Metric input must reach the same class as its imperial equivalent.
await page.fill('#bulk-input', 'ref,l,w,h,wgt\nMetric,121.92,101.6,121.92,226.796');
await page.click('[data-bunit="dim"][data-value="cm"]');
await page.click('[data-bunit="wt"][data-value="kg"]');
await page.waitForTimeout(250);
const metricClass = await page.locator('[data-bout="rows"] tr').first().locator('td').nth(5).innerText();
ok('metric input matches the imperial class', metricClass === '100', metricClass);

// ---------- reverse calculator ----------
console.log('\nWeight needed for a class');
await page.goto(`${BASE}/freight-class-chart/`, { waitUntil: 'networkidle' });
// Rows are read as a grid: hasText matches a row's concatenated text, which
// makes "50" match any row containing it.
const twGrid = () =>
  page.locator('[data-tout="rows"] tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.trim())));
const needFor = async (cls) => {
  const row = (await twGrid()).find((r) => r[0] === String(cls));
  return row ? row[1] : `no row for class ${cls}`;
};

ok('lists all 13 bands', (await twGrid()).length === 13, String((await twGrid()).length));

// 48x40x48 is 53.33 cu ft, so class 50 starts at 50 pcf x 53.33 = 2,667 lb.
ok('class 50 needs 2,667 lb on a standard pallet', (await needFor(50)) === '2,667 lb', await needFor(50));
ok('class 100 needs 427 lb', (await needFor(100)) === '427 lb', await needFor(100));
ok('the bottom band needs no minimum', (await needFor(400)) === 'any weight', await needFor(400));

await page.click('[data-tunit="cm"]');
await page.fill('#tw-l', '121.92');
await page.fill('#tw-w', '101.6');
await page.fill('#tw-h', '121.92');
await page.waitForTimeout(150);
ok('metric gives the same pallet in kg', (await needFor(100)) === '194 kg', await needFor(100));

await page.click('[data-tunit="in"]');
await page.fill('#tw-l', '48');
await page.fill('#tw-w', '40');
await page.fill('#tw-h', '48');
await page.fill('#tw-p', '2');
await page.waitForTimeout(150);
ok('two pieces double the weight needed', (await needFor(100)) === '853 lb', await needFor(100));

await page.fill('#tw-l', '0');
await page.waitForTimeout(150);
ok('a zero dimension asks for a real one', /greater than zero/.test(await page.locator('[data-tout="volume"]').innerText()));

await page.goto(`${BASE}/freight-class/100/`, { waitUntil: 'networkidle' });
const hlStyle = await page.locator('[data-tout="rows"] tr').evaluateAll((trs) => {
  const row = trs.find((tr) => tr.querySelector('td')?.textContent.trim() === '100');
  return row ? row.getAttribute('style') ?? '' : '';
});
ok('the class page highlights its own band', hlStyle.includes('accent-wash'), hlStyle);

// ---------- CBM calculator ----------
console.log('\nCBM calculator');
await page.goto(`${BASE}/tools/cbm-calculator/`, { waitUntil: 'networkidle' });
const co = (n) => page.locator(`[data-cout="${n}"]`).first().innerText();

// 120 x 100 x 120 cm is 1.44 m3; ten of them is 14.4.
ok('ten 1.44 m3 units total 14.40', (await co('cbm')) === '14.40 m\u00b3', await co('cbm'));
ok('per piece is 1.440 m3', (await co('each')) === '1.440 m\u00b3', await co('each'));
ok('cubic feet conversion is right', (await co('cft')) === '508.5 cu ft', await co('cft'));
ok('14.4 m3 fits a 20 ft container', /fits/.test(await co('fit')));

// Same box in metres must give the same answer as in centimetres.
await page.click('[data-cunit="m"]');
await page.fill('#cbm-l', '1.2');
await page.fill('#cbm-w', '1');
await page.fill('#cbm-h', '1.2');
await page.waitForTimeout(150);
ok('metres agree with centimetres', (await co('cbm')) === '14.40 m\u00b3', await co('cbm'));

// A load past the usable volume of every container must say how many it needs.
await page.fill('#cbm-q', '200');
await page.waitForTimeout(150);
ok('288 m3 totals correctly', (await co('cbm')) === '288.00 m\u00b3', await co('cbm'));
ok('says how many containers are needed', /needs \d+/.test(await co('fit')), await co('fit'));

await page.fill('#cbm-l', '0');
await page.waitForTimeout(150);
ok('a zero dimension is refused', /greater than zero/.test(await co('fit')));

// ---------- glossary ----------
console.log('\nGlossary');
await page.goto(`${BASE}/glossary/`, { waitUntil: 'networkidle' });
const termCount = await page.locator('dl.glossary dt').count();
ok('every term renders', termCount >= 30, `${termCount} terms`);

// Each jump link must land on a real anchor, or the nav is decoration.
const anchors = await page.locator('nav.termnav a').evaluateAll((as) =>
  as.map((a) => a.getAttribute('href')),
);
const ids = await page.locator('dl.glossary dt').evaluateAll((ds) => ds.map((d) => d.id));
const dangling = anchors.filter((h) => !ids.includes(h.slice(1)));
ok('every jump link has a target', dangling.length === 0, dangling.join(', '));
ok('jump links cover every term', anchors.length === termCount, `${anchors.length} vs ${termCount}`);

// Cross-references between terms must resolve too.
const xrefs = await page.locator('.xref a:not(.more)').evaluateAll((as) =>
  as.map((a) => a.getAttribute('href')).filter((h) => h && h.startsWith('#')),
);
const badXrefs = xrefs.filter((h) => !ids.includes(h.slice(1)));
ok('every cross-reference resolves', badXrefs.length === 0, badXrefs.join(', '));

// ---------- post-payment page ----------
// Which states apply depends on whether a download Worker is configured, so
// the suite checks whatever is live rather than skipping the flow entirely.
console.log('\nThank-you page');
const TY = `${BASE}/thank-you/`;
await page.goto(`${TY}?session_id=cs_test_a1B2c3D4e5F6g7H8i9J0`, { waitUntil: 'networkidle' });
const hasWorker = (await page.locator('[data-dl]').count()) > 0;

if (hasWorker) {
  const dlHref = await page.locator('a.btn').getAttribute('href');
  ok('a valid session renders a download link', !!dlHref, 'no link');
  ok('the link carries the session id', (dlHref ?? '').includes('session_id=cs_test_a1B2c3D4e5F6g7H8i9J0'), dlHref ?? '');

  await page.goto(TY, { waitUntil: 'networkidle' });
  ok('no session id offers no download', (await page.locator('a.btn').count()) === 0);

  await page.goto(`${TY}?session_id=notasession`, { waitUntil: 'networkidle' });
  ok('a bogus reference offers no download', (await page.locator('a.btn').count()) === 0);

  // The session id comes from the URL, so it must never reach the DOM as markup.
  await page.goto(`${TY}?session_id=${encodeURIComponent('"><img src=x onerror=alert(1)>')}`, {
    waitUntil: 'networkidle',
  });
  ok('an injected tag does not render', (await page.locator('img').count()) === 0);
  ok('an injected tag offers no download', (await page.locator('a.btn').count()) === 0);
} else {
  const txt = await page.locator('main').innerText();
  ok('with no Worker, delivery falls back to email', /email/i.test(txt));
  ok('with no Worker, no download link is shown', (await page.locator('a.btn').count()) === 0);
}
ok('the thank-you page is noindex', /noindex/.test(
  (await page.locator('meta[name="robots"]').getAttribute('content')) ?? '',
));

// ---------- base path integrity ----------
console.log('\nBase path');
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
const navHrefs = await page.locator('.site-nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
ok('every nav link carries the base prefix', navHrefs.every((h) => h.startsWith('/automation-studio-')), navHrefs.join(' '));
const canonical = await page.locator('link[rel=canonical]').getAttribute('href');
ok('canonical points at the Pages origin', canonical === 'https://zazzyguy8-ai.github.io/automation-studio-/', canonical);

// ---------- screenshots ----------
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.screenshot({ path: 'home.png', fullPage: false });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: 'home-mobile.png', fullPage: false });

console.log(`\nConsole errors: ${errors.length}`);
errors.forEach((e) => console.log('  ' + e));

await browser.close();
console.log(`\n${fails.length === 0 ? 'ALL BROWSER CHECKS PASSED' : `${fails.length} FAILED: ${fails.join('; ')}`}`);
process.exit(fails.length === 0 && errors.length === 0 ? 0 : 1);
