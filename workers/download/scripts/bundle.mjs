/**
 * Bundles the Worker's TypeScript into a single ES module.
 *
 * Cloudflare's API takes JavaScript modules, not TypeScript, so deploying
 * without wrangler means doing this step here.
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

// esbuild lives in the site app's node_modules, and ESM resolution walks up
// from this file, which sits outside it. Anchor the lookup there instead.
const require = createRequire(`${root}../../apps/freight-tools/package.json`);
const { build } = require('esbuild');
mkdirSync(`${root}build`, { recursive: true });

const result = await build({
  entryPoints: [`${root}src/index.ts`],
  outfile: `${root}build/worker.mjs`,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'neutral',
  external: ['node:*'],
  metafile: true,
  logLevel: 'warning',
});

const out = Object.values(result.metafile.outputs)[0];
console.log(`bundled worker.mjs (${out.bytes.toLocaleString()} bytes)`);
