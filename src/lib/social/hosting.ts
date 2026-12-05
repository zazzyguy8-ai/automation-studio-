/**
 * Turning rendered files into URLs Meta can fetch.
 *
 * The Graph API fetches every image itself, from its own servers, with no
 * credentials. So the slides must be at a plain public HTTPS URL before a post
 * can be created - "the PNGs are on disk" is not a state Instagram can use.
 *
 * This module does not upload. Where the files are served from is the one
 * decision that depends on infrastructure rather than code, so the base URL is
 * configuration. What it does do is check - before any container is created -
 * that each URL is actually reachable and actually an image. Meta's error for
 * an unreachable image is a generic "media upload failed", which is a bad way
 * to spend an hour.
 */

export type HostingCheck =
  | { ok: true; urls: string[] }
  | { ok: false; reason: string; failures: Array<{ url: string; problem: string }> };

export function urlsFor(baseUrl: string, slug: string, fileNames: string[]): string[] {
  const base = baseUrl.replace(/\/+$/, '');
  return fileNames.map((f) => `${base}/${encodeURIComponent(slug)}/${encodeURIComponent(f)}`);
}

/**
 * HEAD each URL. Some static hosts answer HEAD with 405 while serving GET
 * perfectly well, so a 405 falls back to a ranged GET rather than failing.
 */
async function probe(url: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, { method: 'GET', headers: { range: 'bytes=0-64' }, redirect: 'follow' });
    }
  } catch (err) {
    return `not reachable (${(err as Error).message})`;
  }
  if (res.status >= 400) return `HTTP ${res.status}`;
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) {
    return `served as "${type || 'no content-type'}", not an image`;
  }
  return null;
}

export async function verifyReachable(urls: string[]): Promise<HostingCheck> {
  const results = await Promise.all(urls.map(async (url) => ({ url, problem: await probe(url) })));
  const failures = results
    .filter((r): r is { url: string; problem: string } => r.problem !== null);
  if (failures.length === 0) return { ok: true, urls };
  return {
    ok: false,
    reason:
      `${failures.length} of ${urls.length} slides are not publicly readable. ` +
      'Instagram fetches every image from its own servers, so each one has to ' +
      'answer an anonymous HTTPS request with an image.',
    failures,
  };
}
