# Paid download Worker

Stripe takes the money and redirects; it never hands over a file. The workbook
cannot sit on the site either, because the repository that builds the site is
public. This Worker is the bridge: it asks Stripe whether a checkout session was
really paid, and for the right price, before returning the bytes.

The Stripe secret key lives as a Worker secret and never reaches the browser.

## Tests

```bash
npm run worker-test
```

16 tests. They cover the refusals as carefully as the happy path: an unpaid
session, a session for a different price, a session with no line items, a
malformed id (rejected before a Stripe call is spent on it), a non-GET method,
an unknown session, a Stripe outage, a thrown network error, and missing
configuration — which returns 500 rather than 403, so a misconfigured Worker
never tells a paying customer they did not pay.

## Deploying

Needs a Cloudflare account; the free tier is ample for this.

```bash
npm install -g wrangler
wrangler login
```

Build the workbook, then store it and the Stripe details as secrets:

```bash
cd ../../apps/freight-tools && npm run workbook && npm run workbook-test
```

```bash
cd ../../workers/download
base64 -w0 ../../apps/freight-tools/build/LTL-Freight-Class-Toolkit.xlsx | wrangler secret put WORKBOOK_B64
```

```bash
wrangler secret put STRIPE_SECRET_KEY
```

```bash
wrangler secret put STRIPE_PRICE_ID
```

```bash
wrangler deploy
```

Use a **restricted** Stripe key, not the live secret key: it needs read access
to checkout sessions and nothing else. Create it under Developers → API keys →
Restricted keys.

## Wiring it to the site

1. Put the deployed Worker URL in `PRODUCT.downloadWorker` in
   `apps/freight-tools/src/site.js`.
2. Put the Stripe payment link in `PRODUCT.buyUrl` in the same file. Setting it
   is what makes `/excel-toolkit/` and `/terms/` indexable.
3. In Stripe, set the payment link's success URL to:

```text
https://zazzyguy8-ai.github.io/automation-studio-/thank-you/?session_id={CHECKOUT_SESSION_ID}
```

Stripe substitutes the session id. The thank-you page reads it from the query
string and builds the download link; the Worker, not the page, decides whether
that session entitles anyone to the file.

## Re-releasing the workbook

Rebuild it, replace the `WORKBOOK_B64` secret and redeploy. Buyers download
from the same link, so an updated scale reaches everyone without emailing
anybody — which is what the terms promise.
