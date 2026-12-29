/**
 * Verifies that every internal link in the built site resolves to a real file.
 *
 * This exists because the site is served from a sub-path on GitHub Pages. A
 * root-absolute href that misses the base prefix still looks fine in the
 * source and 404s in production, which is exactly the class of bug that is
 * invisible until traffic arrives.
 *
 * Run against dist/ after a build. Exits non-zero on any broken link.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
// Derived from the site config rather than hard-coded, so moving the site
// cannot leave the checker validating against the old prefix.
const { SITE } = await import('../src/site.js');
const BASE = process.argv[2] ?? SITE.base;

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const htmlFiles = walk(DIST).filter((f) => f.endsWith('.html'));
if (htmlFiles.length === 0) {
  console.error('No HTML found in dist/. Run the build first.');
  process.exit(1);
}

const problems = [];
let checked = 0;

for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const pageUrl = '/' + file.slice(DIST.length).replace(/index\.html$/, '');

  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const link = match[1];

    // Skip anything that is not an internal path.
    if (
      !link.startsWith('/') ||
      link.startsWith('//') ||
      link.startsWith('/#') ||
      link.startsWith('data:')
    ) {
      continue;
    }

    checked++;
    const path = link.split('#')[0].split('?')[0];

    if (BASE && !path.startsWith(BASE)) {
      problems.push(`${pageUrl} -> ${link}  (missing base prefix "${BASE}")`);
      continue;
    }

    const rel = BASE ? path.slice(BASE.length) : path;
    const candidates = [
      join(DIST, rel),
      join(DIST, rel, 'index.html'),
      join(DIST, rel.replace(/\/$/, '') + '.html'),
    ];

    if (!candidates.some((c) => existsSync(c) && statSync(c).isFile())) {
      problems.push(`${pageUrl} -> ${link}  (no file in dist/)`);
    }
  }
}

console.log(`Checked ${checked} internal links across ${htmlFiles.length} pages.`);

if (problems.length) {
  console.error(`\n${problems.length} broken:\n`);
  for (const p of [...new Set(problems)]) console.error('  ' + p);
  process.exit(1);
}

console.log('All internal links resolve.');
