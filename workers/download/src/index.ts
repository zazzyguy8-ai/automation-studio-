/**
 * Paid download gate.
 *
 * Stripe takes the money and redirects; it never hands over a file. The
 * workbook cannot simply sit on the site, because the repository that builds
 * the site is public, so anyone could fetch it without paying.
 *
 * This Worker closes that gap: given a Stripe Checkout session id, it asks
 * Stripe whether that session was actually paid and was for the right price,
 * and only then returns the bytes. The secret key lives as a Worker secret and
 * never reaches the browser.
 */

export interface Env {
  /** Stripe restricted key. Needs only checkout session read access. */
  STRIPE_SECRET_KEY: string;
  /** The price the session must be for, e.g. price_1AbC... */
  STRIPE_PRICE_ID: string;
  /** The workbook, base64. Optional: the deployed bundle bakes it in. */
  WORKBOOK_B64?: string;
  /** Download filename offered to the browser. */
  FILENAME?: string;
  /** Origin allowed to link here, for the CORS header on errors. */
  SITE_ORIGIN?: string;
}

const STRIPE_API = 'https://api.stripe.com/v1';

/** Stripe session ids look like cs_test_… or cs_live_…; reject anything else early. */
const SESSION_RE = /^cs_(test|live)_[A-Za-z0-9]{10,}$/;

interface StripeLineItem {
  price?: { id?: string } | null;
  quantity?: number | null;
}

interface StripeError {
  error?: { code?: string; type?: string; message?: string };
}

interface StripeSession {
  id: string;
  payment_status?: string;
  status?: string;
  line_items?: { data?: StripeLineItem[] } | null;
}

function problem(status: number, message: string, env: Env): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...(env.SITE_ORIGIN ? { 'access-control-allow-origin': env.SITE_ORIGIN } : {}),
    },
  });
}

/** Decodes base64 to bytes. atob is available in Workers. */
export function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * True only when Stripe says this session is complete, paid, and contains the
 * expected price. Each condition is checked separately so a Stripe response
 * shaped differently than expected fails closed rather than passing silently.
 */
export function sessionEntitles(session: StripeSession, priceId: string): boolean {
  if (session.payment_status !== 'paid') return false;
  if (session.status !== undefined && session.status !== 'complete') return false;
  const items = session.line_items?.data;
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.some((i) => i.price?.id === priceId && (i.quantity ?? 1) >= 1);
}

/**
 * Builds the handler.
 *
 * `embedded` is the workbook, base64, baked in at bundle time: a Cloudflare
 * text binding is capped at about 5 kB and this file is 44 kB encoded, so it
 * cannot travel as a variable. env.WORKBOOK_B64 still wins when set, which is
 * what the tests use and what allows swapping the file without a rebuild.
 */
export function makeHandler(embedded = '') {
  return {
    async fetch(request: Request, env: Env): Promise<Response> {
      return handle(request, env, embedded);
    },
  };
}

async function handle(request: Request, env: Env, embedded: string): Promise<Response> {
  {
    const workbookB64 = env.WORKBOOK_B64 || embedded;
    // Copying a key out of a dashboard routinely brings a newline with it,
    // which Stripe answers with a 401 that looks exactly like a wrong key.
    const apiKey = (env.STRIPE_SECRET_KEY ?? '').trim();
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return problem(405, 'Use GET.', env);
    }

    const url = new URL(request.url);
    const sessionId = url.searchParams.get('session_id')?.trim() ?? '';

    if (!sessionId) {
      return problem(400, 'Missing session_id. Open this link from the payment confirmation page.', env);
    }
    if (!SESSION_RE.test(sessionId)) {
      return problem(400, 'That does not look like a Stripe checkout session.', env);
    }
    if (!apiKey || !env.STRIPE_PRICE_ID || !workbookB64) {
      // Misconfiguration must not read as "you did not pay".
      return problem(500, 'Download is not configured yet. Please contact us.', env);
    }

    let session: StripeSession;
    try {
      const res = await fetch(
        `${STRIPE_API}/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=line_items`,
        {
          headers: {
            authorization: `Bearer ${apiKey}`,
            'stripe-version': '2024-06-20',
          },
        },
      );
      if (res.status === 404) {
        return problem(404, 'No such payment session.', env);
      }
      // A key that Stripe rejects is a configuration fault, not an outage.
      // Telling the buyer to "try again shortly" would be false, and it would
      // hide the real cause from whoever has to fix it.
      if (res.status === 401 || res.status === 403) {
        let detail = '';
        try {
          const e = ((await res.json()) as StripeError).error ?? {};
          // Stripe masks the key inside this message itself.
          detail = [e.code, e.message].filter(Boolean).join(': ');
        } catch {
          /* a non-JSON body tells us nothing extra */
        }
        return problem(
          500,
          `Download is not configured correctly: Stripe rejected the key ` +
            `(HTTP ${res.status})${detail ? `. ${detail}` : '.'}`,
          env,
        );
      }
      if (!res.ok) {
        return problem(
          502,
          `Could not reach Stripe to verify the payment (HTTP ${res.status}). Try again shortly.`,
          env,
        );
      }
      session = (await res.json()) as StripeSession;
    } catch {
      return problem(502, 'Could not reach Stripe to verify the payment. Try again shortly.', env);
    }

    if (!sessionEntitles(session, env.STRIPE_PRICE_ID)) {
      return problem(403, 'That payment is not complete, so there is nothing to download yet.', env);
    }

    const bytes = b64ToBytes(workbookB64);
    const filename = env.FILENAME ?? 'LTL-Freight-Class-Toolkit.xlsx';

    return new Response(request.method === 'HEAD' ? null : bytes, {
      status: 200,
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="${filename}"`,
        'content-length': String(bytes.byteLength),
        // The buyer may legitimately download again; caches must not hold a
        // file that was served against a verified session.
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  }
}

/** Default entry for local use and tests; the deployed bundle bakes in bytes. */
export default makeHandler();
