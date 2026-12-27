/**
 * Deploys the Worker through the Cloudflare REST API.
 *
 * Deliberately not wrangler: wrangler wants an interactive login and a local
 * toolchain, and the point of this path is that the owner installs nothing.
 * The API token is injected into requests to api.cloudflare.com by the network
 * proxy, so it is never read, printed or stored here.
 *
 * Run it through `npm run worker-deploy`, which sets NODE_USE_ENV_PROXY=1:
 * Node's built-in fetch ignores HTTPS_PROXY without it, and fails with
 * ENOTFOUND rather than anything that points at the proxy.
 *
 * The workbook is baked into the bundle by bundle.mjs, not sent as a binding:
 * Cloudflare caps a text binding at about 5 kB and the file is 44 kB encoded.
 * STRIPE_PRICE_ID goes up as a plain text var, since a price id is not a
 * secret. STRIPE_SECRET_KEY is deliberately NOT set here - it
 * is added once in the Cloudflare dashboard, so the key never passes through
 * this session at all.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const API = 'https://api.cloudflare.com/client/v4';
const root = fileURLToPath(new URL('../', import.meta.url));
const SCRIPT = process.env.WORKER_NAME ?? 'freight-toolkit-download';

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
console.log(`script: ${script.length.toLocaleString()} bytes (workbook baked in)`);

const bindings = [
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

// A brand new account has no workers.dev subdomain until the Workers & Pages
// page is opened once. The script is already deployed at this point, so this
// is an instruction rather than a failure.
let sub;
try {
  sub = await cf(`/accounts/${account.id}/workers/subdomain`);
} catch (err) {
  if (!String(err.message).includes('10007')) throw err;
  console.log('\nDeployed, but this account has no workers.dev subdomain yet.');
  console.log('Open this once, then run this command again:');
  console.log(`  https://dash.cloudflare.com/${account.id}/workers-and-pages`);
  process.exit(2);
}

await cf(`/accounts/${account.id}/workers/scripts/${SCRIPT}/subdomain`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ enabled: true }),
});

const url = `https://${SCRIPT}.${sub.subdomain}.workers.dev`;
console.log(`\nURL: ${url}`);
console.log('\nStill to do, once, in the Cloudflare dashboard:');
console.log(`  Workers & Pages > ${SCRIPT} > Settings > Variables`);
console.log('  Add STRIPE_SECRET_KEY as an encrypted secret (a restricted key, read-only on');
console.log('  checkout sessions). It is not set from here, so it never passes through the');
console.log('  session that deployed this.');
