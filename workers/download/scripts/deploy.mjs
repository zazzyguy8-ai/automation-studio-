/**
 * Deploys the Worker through the Cloudflare REST API.
 *
 * Deliberately not wrangler: wrangler wants an interactive login and a local
 * toolchain, and the point of this path is that the owner installs nothing.
 * The API token is injected into requests to api.cloudflare.com by the network
 * proxy, so it is never read, printed or stored here.
 *
 * WORKBOOK_B64 and STRIPE_PRICE_ID go up as plain text vars: neither is a
 * secret from Cloudflare, and setting them here saves pasting 44 KB of base64
 * into a dashboard field. STRIPE_SECRET_KEY is deliberately NOT set here - it
 * is added once in the Cloudflare dashboard, so the key never passes through
 * this session at all.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const API = 'https://api.cloudflare.com/client/v4';
const root = fileURLToPath(new URL('../', import.meta.url));
const SCRIPT = process.env.WORKER_NAME ?? 'freight-toolkit-download';
const WORKBOOK =
  process.env.WORKBOOK_PATH ??
  `${root}../../apps/freight-tools/build/LTL-Freight-Class-Toolkit.xlsx`;

// The proxy adds the Authorization header; a placeholder keeps the API happy
// about the header's shape without a real key existing in this process.
const auth = { authorization: `Bearer ${process.env.CF_API_TOKEN ?? 'proxy-injected'}` };

async function cf(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...auth, ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`${path}: non-JSON reply (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }
  if (!res.ok || body.success === false) {
    const why = (body.errors ?? []).map((e) => `${e.code} ${e.message}`).join('; ');
    throw new Error(`${path}: HTTP ${res.status} ${why || text.slice(0, 300)}`);
  }
  return body.result;
}

const accounts = await cf('/accounts');
if (!accounts?.length) throw new Error('The token can see no accounts. Check its permissions.');
const account = accounts[0];
console.log(`account: ${account.name} (${account.id})`);

const script = readFileSync(`${root}build/worker.mjs`, 'utf8');
const workbook = readFileSync(WORKBOOK);
console.log(`workbook: ${workbook.length.toLocaleString()} bytes`);

const bindings = [
  { type: 'plain_text', name: 'WORKBOOK_B64', text: workbook.toString('base64') },
  { type: 'plain_text', name: 'FILENAME', text: 'LTL-Freight-Class-Toolkit.xlsx' },
  { type: 'plain_text', name: 'SITE_ORIGIN', text: 'https://zazzyguy8-ai.github.io' },
];
if (process.env.STRIPE_PRICE_ID) {
  bindings.push({ type: 'plain_text', name: 'STRIPE_PRICE_ID', text: process.env.STRIPE_PRICE_ID });
}

const form = new FormData();
form.set(
  'metadata',
  new Blob(
    [
      JSON.stringify({
        main_module: 'worker.mjs',
        compatibility_date: '2026-01-01',
        bindings,
        // Without this, a redeploy wipes secrets set in the dashboard.
        keep_bindings: ['secret_text'],
      }),
    ],
    { type: 'application/json' },
  ),
);
form.set('worker.mjs', new Blob([script], { type: 'application/javascript+module' }), 'worker.mjs');

await cf(`/accounts/${account.id}/workers/scripts/${SCRIPT}`, { method: 'PUT', body: form });
console.log(`deployed: ${SCRIPT}`);

await cf(`/accounts/${account.id}/workers/scripts/${SCRIPT}/subdomain`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ enabled: true }),
});

const sub = await cf(`/accounts/${account.id}/workers/subdomain`);
const url = `https://${SCRIPT}.${sub.subdomain}.workers.dev`;
console.log(`\nURL: ${url}`);
console.log('\nStill to do, once, in the Cloudflare dashboard:');
console.log(`  Workers & Pages > ${SCRIPT} > Settings > Variables`);
console.log('  Add STRIPE_SECRET_KEY as an encrypted secret (a restricted key, read-only on');
console.log('  checkout sessions). It is not set from here, so it never passes through the');
console.log('  session that deployed this.');
