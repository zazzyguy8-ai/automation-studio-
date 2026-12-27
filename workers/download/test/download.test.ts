import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { b64ToBytes, makeHandler, sessionEntitles, type Env } from '../src/index.ts';

const PRICE = 'price_1Example';
const SESSION = 'cs_test_a1B2c3D4e5F6g7H8i9J0';
const PAYLOAD = 'hello workbook bytes';
const B64 = Buffer.from(PAYLOAD).toString('base64');

const env = (over: Partial<Env> = {}): Env => ({
  STRIPE_SECRET_KEY: 'rk_test_x',
  STRIPE_PRICE_ID: PRICE,
  WORKBOOK_B64: B64,
  FILENAME: 'Toolkit.xlsx',
  SITE_ORIGIN: 'https://example.test',
  ...over,
});

const req = (qs = `?session_id=${SESSION}`, method = 'GET') =>
  new Request(`https://dl.example.test/${qs}`, { method });

/** Replaces global fetch for one call and restores it afterwards. */
async function withStripe<T>(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
  fn: () => Promise<T>,
): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = ((u: any, i: any) => handler(String(u), i)) as typeof fetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
}

const paidSession = (priceId = PRICE) =>
  new Response(
    JSON.stringify({
      id: SESSION,
      status: 'complete',
      payment_status: 'paid',
      line_items: { data: [{ price: { id: priceId }, quantity: 1 }] },
    }),
    { status: 200 },
  );

// ---------------------------------------------------------------- happy path

test('a paid session gets the file', async () => {
  const res = await withStripe(
    () => paidSession(),
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-disposition'), 'attachment; filename="Toolkit.xlsx"');
  assert.match(res.headers.get('content-type') ?? '', /spreadsheetml\.sheet/);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.equal(await res.text(), PAYLOAD);
});

test('the Stripe call carries the key and expands line items', async () => {
  let seenUrl = '';
  let seenAuth = '';
  await withStripe(
    (url, init) => {
      seenUrl = url;
      seenAuth = String((init?.headers as Record<string, string>)?.authorization ?? '');
      return paidSession();
    },
    () => worker.fetch(req(), env()),
  );
  assert.match(seenUrl, new RegExp(`/checkout/sessions/${SESSION}`));
  assert.match(seenUrl, /expand(\[\]|%5B%5D)=line_items/);
  assert.equal(seenAuth, 'Bearer rk_test_x');
});

test('HEAD returns the headers without a body', async () => {
  const res = await withStripe(
    () => paidSession(),
    () => worker.fetch(req(`?session_id=${SESSION}`, 'HEAD'), env()),
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-length'), String(PAYLOAD.length));
  assert.equal(await res.text(), '');
});

// ---------------------------------------------------------------- refusals

test('an unpaid session is refused', async () => {
  const res = await withStripe(
    () =>
      new Response(
        JSON.stringify({
          id: SESSION,
          status: 'open',
          payment_status: 'unpaid',
          line_items: { data: [{ price: { id: PRICE }, quantity: 1 }] },
        }),
        { status: 200 },
      ),
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 403);
  assert.doesNotMatch(await res.text(), new RegExp(PAYLOAD));
});

test('a session for a different price is refused', async () => {
  const res = await withStripe(
    () => paidSession('price_SomethingElse'),
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 403);
});

test('a session with no line items is refused', async () => {
  const res = await withStripe(
    () =>
      new Response(JSON.stringify({ id: SESSION, status: 'complete', payment_status: 'paid' }), {
        status: 200,
      }),
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 403);
});

test('a missing session id is refused before Stripe is called', async () => {
  let called = false;
  const res = await withStripe(
    () => {
      called = true;
      return paidSession();
    },
    () => worker.fetch(req(''), env()),
  );
  assert.equal(res.status, 400);
  assert.equal(called, false, 'should not spend a Stripe call on an empty id');
});

test('a malformed session id is refused before Stripe is called', async () => {
  for (const bad of ['abc', 'cs_test_', 'cs_prod_abcdefghijkl', '../../etc/passwd', 'cs_test_a b']) {
    let called = false;
    const res = await withStripe(
      () => {
        called = true;
        return paidSession();
      },
      () => worker.fetch(req(`?session_id=${encodeURIComponent(bad)}`), env()),
    );
    assert.equal(res.status, 400, `expected 400 for ${bad}`);
    assert.equal(called, false, `should not call Stripe for ${bad}`);
  }
});

test('a non-GET method is refused', async () => {
  const res = await worker.fetch(req(`?session_id=${SESSION}`, 'POST'), env());
  assert.equal(res.status, 405);
});

// ---------------------------------------------------------------- failures

test('an unknown session is a 404, not a 403', async () => {
  const res = await withStripe(
    () => new Response('{}', { status: 404 }),
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 404);
});

test('a Stripe outage is a 502, so the buyer is told to retry', async () => {
  const res = await withStripe(
    () => new Response('{}', { status: 500 }),
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 502);
  assert.match(await res.text(), /try again/i);
});

test('a network failure is a 502 rather than an unhandled throw', async () => {
  const res = await withStripe(
    () => {
      throw new Error('dns');
    },
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 502);
});

test('missing configuration is a 500, never a 403', async () => {
  // A misconfigured Worker must not tell a paying customer they did not pay.
  for (const gap of [{ STRIPE_SECRET_KEY: '' }, { STRIPE_PRICE_ID: '' }, { WORKBOOK_B64: '' }]) {
    const res = await withStripe(
      () => paidSession(),
      () => worker.fetch(req(), env(gap as Partial<Env>)),
    );
    assert.equal(res.status, 500, `expected 500 for ${JSON.stringify(gap)}`);
  }
});

// ---------------------------------------------------------------- units

test('sessionEntitles fails closed on odd shapes', () => {
  assert.equal(sessionEntitles({ id: 'x' }, PRICE), false);
  assert.equal(sessionEntitles({ id: 'x', payment_status: 'paid' }, PRICE), false);
  assert.equal(
    sessionEntitles(
      { id: 'x', payment_status: 'paid', status: 'complete', line_items: { data: [] } },
      PRICE,
    ),
    false,
  );
  assert.equal(
    sessionEntitles(
      {
        id: 'x',
        payment_status: 'paid',
        status: 'complete',
        line_items: { data: [{ price: null, quantity: 1 }] },
      },
      PRICE,
    ),
    false,
  );
  assert.equal(
    sessionEntitles(
      {
        id: 'x',
        payment_status: 'paid',
        status: 'complete',
        line_items: { data: [{ price: { id: PRICE }, quantity: 1 }] },
      },
      PRICE,
    ),
    true,
  );
});

test('b64ToBytes round-trips binary, including bytes above 127', () => {
  const bytes = new Uint8Array([0, 1, 80, 75, 3, 4, 127, 128, 200, 255]);
  const round = b64ToBytes(Buffer.from(bytes).toString('base64'));
  assert.deepEqual([...round], [...bytes]);
});

test('b64ToBytes tolerates line breaks from a wrapped secret', () => {
  const wrapped = Buffer.from(PAYLOAD).toString('base64').replace(/(.{4})/g, '$1\n');
  assert.equal(Buffer.from(b64ToBytes(wrapped)).toString(), PAYLOAD);
});

// ---------------------------------------------------------------- embedded bytes

test('a workbook baked into the bundle is served when no var is set', async () => {
  // This is how the deployed Worker actually gets its bytes: a Cloudflare text
  // binding caps around 5 kB and the file is 44 kB encoded, so it rides inside
  // the script instead.
  const handler = makeHandler(B64);
  const res = await withStripe(
    () => paidSession(),
    () => handler.fetch(req(), env({ WORKBOOK_B64: undefined })),
  );
  assert.equal(res.status, 200);
  assert.equal(await res.text(), PAYLOAD);
});

test('an explicit var overrides the baked-in copy', async () => {
  const handler = makeHandler(Buffer.from('stale build').toString('base64'));
  const res = await withStripe(
    () => paidSession(),
    () => handler.fetch(req(), env()),
  );
  assert.equal(await res.text(), PAYLOAD, 'env should win so a file can be swapped without a rebuild');
});

test('with neither a var nor baked-in bytes it is a 500, not a 403', async () => {
  const handler = makeHandler('');
  const res = await withStripe(
    () => paidSession(),
    () => handler.fetch(req(), env({ WORKBOOK_B64: undefined })),
  );
  assert.equal(res.status, 500);
});

// ---------------------------------------------------------------- bad key

test('a key Stripe rejects is reported as misconfiguration, not an outage', async () => {
  for (const status of [401, 403]) {
    const res = await withStripe(
      () =>
        new Response(JSON.stringify({ error: { code: 'api_key_expired', type: 'invalid_request_error' } }), {
          status,
        }),
      () => worker.fetch(req(), env()),
    );
    assert.equal(res.status, 500, `HTTP ${status} should surface as 500`);
    const body = await res.text();
    assert.match(body, /Stripe rejected the key/);
    assert.match(body, new RegExp(String(status)), 'the upstream status must be visible to diagnose');
    assert.match(body, /api_key_expired/, "Stripe's own reason must reach whoever configures it");
    assert.doesNotMatch(body, /try again/i, 'retrying will never fix a bad key');
  }
});

test('a genuine upstream failure still says retry, and names the status', async () => {
  const res = await withStripe(
    () => new Response('{}', { status: 503 }),
    () => worker.fetch(req(), env()),
  );
  assert.equal(res.status, 502);
  const body = await res.text();
  assert.match(body, /503/);
  assert.match(body, /try again/i);
});

test('whitespace around the key is trimmed before it reaches Stripe', async () => {
  // Copying a key out of a dashboard routinely brings a newline with it, and
  // Stripe answers that with a 401 indistinguishable from a wrong key.
  let sent = '';
  const res = await withStripe(
    (_url, init) => {
      sent = String((init?.headers as Record<string, string>)?.authorization ?? '');
      return paidSession();
    },
    () => worker.fetch(req(), env({ STRIPE_SECRET_KEY: '  rk_test_x\n' })),
  );
  assert.equal(sent, 'Bearer rk_test_x', 'the header must carry no stray whitespace');
  assert.equal(res.status, 200);
});

test('a key that is only whitespace counts as unset', async () => {
  const res = await withStripe(
    () => paidSession(),
    () => worker.fetch(req(), env({ STRIPE_SECRET_KEY: '   ' })),
  );
  assert.equal(res.status, 500);
});
