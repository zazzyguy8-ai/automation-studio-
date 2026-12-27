import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOSSARY, termBySlug } from './glossary.ts';

test('slugs are unique and URL-safe', () => {
  const seen = new Set<string>();
  for (const t of GLOSSARY) {
    assert.match(t.slug, /^[a-z0-9-]+$/, `bad slug: ${t.slug}`);
    assert.ok(!seen.has(t.slug), `duplicate slug: ${t.slug}`);
    seen.add(t.slug);
  }
});

test('every cross-reference resolves to a real term', () => {
  for (const t of GLOSSARY) {
    for (const ref of t.see ?? []) {
      assert.ok(termBySlug(ref), `${t.slug} points at missing term "${ref}"`);
    }
  }
});

test('no term cross-references itself', () => {
  for (const t of GLOSSARY) {
    assert.ok(!(t.see ?? []).includes(t.slug), `${t.slug} references itself`);
  }
});

test('definitions are substantial rather than circular', () => {
  for (const t of GLOSSARY) {
    assert.ok(t.definition.length > 60, `${t.slug} definition is too thin`);
    // A definition that only restates the term teaches nothing.
    assert.ok(
      t.definition.toLowerCase() !== t.term.toLowerCase(),
      `${t.slug} defines itself as itself`,
    );
  }
});

test('terms are listed in alphabetical order by slug', () => {
  const slugs = GLOSSARY.map((t) => t.slug);
  assert.deepEqual(slugs, [...slugs].sort(), 'glossary is not alphabetical');
});

test('lookup misses return undefined rather than throwing', () => {
  assert.equal(termBySlug('not-a-term'), undefined);
});
