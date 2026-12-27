/**
 * Bundles the Worker, with the workbook baked into the script.
 *
 * Cloudflare's API takes JavaScript modules, not TypeScript, so deploying
 * without wrangler means compiling here. The workbook rides inside the bundle
 * rather than as a variable because a text binding is capped around 5 kB and
 * the file is 44 kB base64 encoded.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

// esbuild lives in the site app's node_modules, and ESM resolution walks up
// from this file, which sits outside it. Anchor the lookup there instead.
const require = createRequire(`${root}../../apps/freight-tools/package.json`);
const { build } = require('esbuild');

const workbookPath =
  process.env.WORKBOOK_PATH ?? `${root}../../apps/freight-tools/build/LTL-Freight-Class-Toolkit.xlsx`;
const workbook = readFileSync(workbookPath);
if (workbook.subarray(0, 4).toString('hex') !== '504b0304') {
  throw new Error(`${workbookPath} is not a valid xlsx (no zip magic). Run: npm run workbook`);
}

mkdirSync(`${root}build`, { recursive: true });

// A generated entry keeps src/ free of a 44 kB literal and free of an import
// that Node could not resolve when running the tests.
const entry = `${root}build/entry.mjs`;
writeFileSync(
  entry,
  `import { makeHandler } from ${JSON.stringify(`${root}src/index.ts`)};\n` +
    `export default makeHandler(${JSON.stringify(workbook.toString('base64'))});\n`,
);

const result = await build({
  entryPoints: [entry],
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
console.log(
  `bundled worker.mjs (${out.bytes.toLocaleString()} bytes, ` +
    `workbook ${workbook.length.toLocaleString()} bytes baked in)`,
);
