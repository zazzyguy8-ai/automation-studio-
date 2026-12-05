/**
 * The composer's contract, without a live key.
 *
 * What matters here is not that Claude can write - it is that nothing the
 * model returns can reach the renderer in a state that breaks it at 08:17
 * with nobody watching. So these tests feed it the shapes a model actually
 * gets wrong.
 */

import assert from 'node:assert/strict';
import path from 'node:path';

import { compose, toSpec } from '../src/lib/content/compose';
import { renderCarousel } from '../src/lib/content/render';

type Deck = Record<string, unknown>;

function goodDeck(overrides: Deck = {}): Deck {
  return {
    slug: 'what-a-livery-costs',
    topic: 'process / vehicle liveries: what the four days actually contain',
    caption:
      'A Dakar livery looks like a design job. Most of it is not.\n\n' +
      'Four days: one on the vehicle survey, one on artwork, two on print and fitting. ' +
      'The design is the short part.\n\nhello@friedmann-media.com',
    hashtags: ['vehiclewrap', 'artdirection', 'dakar', 'production', 'livery'],
    slides: [
      { kind: 'cover', eyebrow: 'What a livery', headline: 'REALLY COSTS', sub: 'Four days, and only one of them is design.' },
      { kind: 'numbered', title: 'SURVEY', bullets: ['Panel by panel', 'Every seam', 'Door gaps'] },
      { kind: 'numbered', title: 'ARTWORK', titleTail: '/ one day', bullets: ['Logos placed', 'Sponsor hierarchy'] },
      { kind: 'statement', quote: 'The vehicle is not\na flat surface.\nThe artwork is.', attribution: 'Friedmann Media' },
      { kind: 'numbered', title: 'PRINT', bullets: ['Laminate', 'Cut', 'Cure'] },
      { kind: 'cta', eyebrow: 'Got a vehicle?', headline: "LET'S TALK", tags: ['Livery', 'Print'], contact: 'hello@friedmann-media.com' },
    ],
    ...overrides,
  };
}

/** A fetch that returns the given decks in order, one per call. */
function stub(decks: Deck[]): { fetch: typeof fetch; calls: () => number } {
  let i = 0;
  const f = (async () => {
    const deck = decks[Math.min(i, decks.length - 1)];
    i++;
    return new Response(
      JSON.stringify({
        id: 'msg_test',
        type: 'message',
        role: 'assistant',
        model: 'claude-sonnet-5',
        stop_reason: 'tool_use',
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [{ type: 'tool_use', id: 'tu_1', name: 'submit_carousel', input: deck }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as unknown as typeof fetch;
  return { fetch: f, calls: () => i };
}

const tests: Array<[string, () => Promise<void>]> = [
  ['a well-formed deck is accepted', async () => {
    const s = stub([goodDeck()]);
    const out = await compose({ fetch: s.fetch });
    assert.equal(out.slides.length, 6);
    assert.equal(s.calls(), 1, 'should not have retried');
  }],

  ['a headline too long for 210px is rejected, then corrected on retry', async () => {
    const s = stub([goodDeck({
      slides: goodDeck().slides instanceof Array
        ? (goodDeck().slides as Deck[]).map((sl, i) =>
            i === 0 ? { ...sl, headline: 'OUR COMPLETE CREATIVE PROCESS EXPLAINED' } : sl)
        : [],
    }), goodDeck()]);
    const out = await compose({ fetch: s.fetch });
    assert.equal(s.calls(), 2, 'should have retried exactly once');
    assert.equal((out.slides[0] as { headline: string }).headline, 'REALLY COSTS');
  }],

  ['two statement slides are rejected', async () => {
    const slides = goodDeck().slides as Deck[];
    const two = [...slides];
    two[1] = { kind: 'statement', quote: 'One.\nTwo.', attribution: 'x' };
    const s = stub([goodDeck({ slides: two })]);
    await assert.rejects(() => compose({ fetch: s.fetch }), /exactly one statement/);
  }],

  ['a deck that does not end in a cta is rejected', async () => {
    const slides = (goodDeck().slides as Deck[]).slice(0, -1);
    slides.push({ kind: 'numbered', title: 'FIT', bullets: ['Squeegee', 'Heat'] });
    const s = stub([goodDeck({ slides })]);
    await assert.rejects(() => compose({ fetch: s.fetch }), /last slide must be the cta/);
  }],

  ['a headline ending in punctuation is rejected', async () => {
    const slides = [...(goodDeck().slides as Deck[])];
    slides[0] = { ...slides[0], headline: 'REALLY COSTS.' };
    const s = stub([goodDeck({ slides })]);
    await assert.rejects(() => compose({ fetch: s.fetch }), /do not end in punctuation/);
  }],

  ['a photograph that does not exist is stripped, not rendered', async () => {
    const slides = [...(goodDeck().slides as Deck[])];
    slides[1] = { ...slides[1], media: [{ src: 'media/does-not-exist.jpg' }] };
    const s = stub([goodDeck({ slides })]);
    const out = await compose({ fetch: s.fetch, availableMedia: ['media/real.jpg'] });
    assert.equal((out.slides[1] as { media?: unknown }).media, undefined,
      'an invented image path must not survive into the spec');
  }],

  ['an accepted deck actually renders', async () => {
    const s = stub([goodDeck()]);
    const spec = toSpec(await compose({ fetch: s.fetch }));
    const { files } = await renderCarousel(spec, {
      specDir: path.resolve('content'),
      outDir: path.resolve('out/test-compose'),
      scale: 1,
    });
    assert.equal(files.length, 6);
  }],
];

async function main() {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`  pass  ${name}`);
    } catch (err) {
      failed++;
      console.log(`  FAIL  ${name}\n        ${(err as Error).message.split('\n')[0]}`);
    }
  }
  console.log(`\n  ${tests.length - failed}/${tests.length} passed\n`);
  if (failed) process.exit(1);
}

main();
