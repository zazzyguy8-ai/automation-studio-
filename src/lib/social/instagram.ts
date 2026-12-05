/**
 * Instagram publishing, through the Graph API.
 *
 * Three things about this API shape everything below.
 *
 * 1. It never accepts image bytes. Every slide must already be at a public
 *    HTTPS URL that Meta's servers can fetch, so rendering is only half the
 *    job - the PNGs have to be hosted before a post can exist.
 * 2. A carousel is three round trips: one container per slide, one carousel
 *    container holding their ids, then a publish call. A failure half way
 *    through leaves orphaned containers, which expire on their own after 24h.
 * 3. Containers are processed asynchronously. Publishing one that is not
 *    FINISHED fails, so the carousel container is polled first.
 */

const GRAPH = 'https://graph.facebook.com/v21.0';

export type InstagramConfig = {
  /** The Instagram *Business* account id, not the handle and not the app id. */
  userId: string;
  accessToken: string;
};

export type PublishResult = {
  mediaId: string;
  permalink?: string;
};

export class InstagramError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = 'InstagramError';
  }
}

/**
 * Meta returns 200 with an `error` object often enough that checking the
 * status alone is not sufficient.
 */
async function call(
  path: string,
  init: { method: 'GET' | 'POST'; params: Record<string, string> },
): Promise<Record<string, unknown>> {
  const url = new URL(`${GRAPH}/${path}`);
  let body: URLSearchParams | undefined;
  if (init.method === 'GET') {
    for (const [k, v] of Object.entries(init.params)) url.searchParams.set(k, v);
  } else {
    body = new URLSearchParams(init.params);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method,
      body,
      headers: body ? { 'content-type': 'application/x-www-form-urlencoded' } : undefined,
    });
  } catch (err) {
    // A DNS failure, a refused connection or a proxy in the way surfaces from
    // fetch as a bare TypeError with no URL in it, which says nothing about
    // what was being attempted.
    throw new InstagramError(
      `${path}: could not reach graph.facebook.com (${(err as Error).message})`,
      0,
      null,
    );
  }

  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new InstagramError(`${path}: response was not JSON (${res.status})`, res.status, text);
  }
  if (!res.ok || json.error) {
    const err = json.error as { message?: string; code?: number } | undefined;
    throw new InstagramError(
      `${path}: ${err?.message ?? `HTTP ${res.status}`}${err?.code ? ` (code ${err.code})` : ''}`,
      res.status,
      json,
    );
  }
  return json;
}

/** One container per slide. `is_carousel_item` is what makes it a child. */
/**
 * One carousel child.
 *
 * Instagram decides what it is building from the parameter name, not from the
 * URL: `image_url` and `video_url` are different fields and a video sent as an
 * image is accepted and then fails later, during processing, with an error
 * about the media being unreadable.
 */
async function createItem(cfg: InstagramConfig, url: string): Promise<{ id: string; video: boolean }> {
  const video = /\.(mp4|mov)(\?|$)/i.test(url);
  const r = await call(`${cfg.userId}/media`, {
    method: 'POST',
    params: {
      ...(video ? { media_type: 'VIDEO', video_url: url } : { image_url: url }),
      is_carousel_item: 'true',
      access_token: cfg.accessToken,
    },
  });
  return { id: String(r.id), video };
}

/**
 * Wait for a container to finish processing. Publishing an IN_PROGRESS
 * container fails with a misleading error about the media being invalid, so
 * this is not optional politeness.
 */
async function waitReady(
  cfg: InstagramConfig,
  containerId: string,
  opts: { timeoutMs: number; log?: (m: string) => void } = { timeoutMs: 120_000 },
): Promise<void> {
  const deadline = Date.now() + opts.timeoutMs;
  let delay = 2000;
  for (;;) {
    const r = await call(containerId, {
      method: 'GET',
      params: { fields: 'status_code,status', access_token: cfg.accessToken },
    });
    const status = String(r.status_code ?? '');
    if (status === 'FINISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED') {
      throw new InstagramError(`container ${containerId} ended as ${status}: ${String(r.status ?? '')}`, 200, r);
    }
    if (Date.now() > deadline) {
      throw new InstagramError(`container ${containerId} still ${status} after ${opts.timeoutMs}ms`, 200, r);
    }
    opts.log?.(`  container ${containerId}: ${status}, waiting`);
    await new Promise((res) => setTimeout(res, delay));
    delay = Math.min(delay * 1.5, 15_000);
  }
}

/**
 * Publish a carousel. Instagram allows 2-10 items; a one-slide "carousel" has
 * to be posted as a single image instead, which is a different call, so it is
 * refused here rather than silently reshaped into a different post.
 *
 * Images and videos can be mixed. A video child is transcoded before it can
 * be used, and a carousel built from a child that is still IN_PROGRESS fails
 * with an error that blames the carousel - so each video is waited on here,
 * where the message can still name the slide that is holding things up.
 */
export async function publishCarousel(
  cfg: InstagramConfig,
  mediaUrls: string[],
  caption: string,
  log: (m: string) => void = () => {},
): Promise<PublishResult> {
  if (mediaUrls.length < 2 || mediaUrls.length > 10) {
    throw new Error(
      `A carousel needs 2-10 items; this one has ${mediaUrls.length}. ` +
        'Instagram posts a single image through a different endpoint.',
    );
  }

  const children: string[] = [];
  const videos: { id: string; slide: number }[] = [];
  for (const [i, url] of mediaUrls.entries()) {
    const item = await createItem(cfg, url);
    children.push(item.id);
    if (item.video) videos.push({ id: item.id, slide: i + 1 });
    log(`  slide ${i + 1}/${mediaUrls.length} uploaded${item.video ? ' (video)' : ''}`);
  }

  for (const v of videos) {
    log(`  slide ${v.slide}: waiting for Instagram to transcode`);
    await waitReady(cfg, v.id, { timeoutMs: 300_000, log });
  }

  const carousel = await call(`${cfg.userId}/media`, {
    method: 'POST',
    params: {
      media_type: 'CAROUSEL',
      children: children.join(','),
      caption,
      access_token: cfg.accessToken,
    },
  });
  const containerId = String(carousel.id);
  log(`  carousel container ${containerId}`);
  await waitReady(cfg, containerId, { timeoutMs: 180_000, log });

  const published = await call(`${cfg.userId}/media_publish`, {
    method: 'POST',
    params: { creation_id: containerId, access_token: cfg.accessToken },
  });
  const mediaId = String(published.id);

  let permalink: string | undefined;
  try {
    const meta = await call(mediaId, {
      method: 'GET',
      params: { fields: 'permalink', access_token: cfg.accessToken },
    });
    permalink = meta.permalink ? String(meta.permalink) : undefined;
  } catch {
    // The post is live either way; a missing permalink is not worth failing on.
  }
  return { mediaId, permalink };
}

export type MediaInsights = {
  mediaId: string;
  permalink?: string;
  caption?: string;
  timestamp?: string;
  mediaType?: string;
  metrics: Record<string, number>;
};

/**
 * Metric names on this API are a moving target: `impressions` was removed for
 * media created after July 2024, and `plays` became `views`. Rather than
 * hardcode a list that silently 400s the whole request, each metric is asked
 * for on its own and the ones this account cannot serve are skipped.
 */
const MEDIA_METRICS = ['reach', 'views', 'likes', 'comments', 'shares', 'saved', 'total_interactions'];

export async function mediaInsights(
  cfg: InstagramConfig,
  mediaId: string,
): Promise<MediaInsights> {
  const base = await call(mediaId, {
    method: 'GET',
    params: {
      fields: 'permalink,caption,timestamp,media_type',
      access_token: cfg.accessToken,
    },
  });

  const metrics: Record<string, number> = {};
  for (const metric of MEDIA_METRICS) {
    try {
      const r = await call(`${mediaId}/insights`, {
        method: 'GET',
        params: { metric, access_token: cfg.accessToken },
      });
      const data = r.data as Array<{ name: string; values: Array<{ value: number }> }> | undefined;
      const value = data?.[0]?.values?.[0]?.value;
      if (typeof value === 'number') metrics[metric] = value;
    } catch {
      // Not supported for this media type or this account's permissions.
    }
  }

  return {
    mediaId,
    permalink: base.permalink ? String(base.permalink) : undefined,
    caption: base.caption ? String(base.caption) : undefined,
    timestamp: base.timestamp ? String(base.timestamp) : undefined,
    mediaType: base.media_type ? String(base.media_type) : undefined,
    metrics,
  };
}

/** The account's recent posts, so the engine can read its own history. */
export async function recentMedia(cfg: InstagramConfig, limit = 25): Promise<string[]> {
  const r = await call(`${cfg.userId}/media`, {
    method: 'GET',
    params: { fields: 'id', limit: String(limit), access_token: cfg.accessToken },
  });
  const data = r.data as Array<{ id: string }> | undefined;
  return (data ?? []).map((d) => d.id);
}

/**
 * Read the config from the environment, or explain exactly what is missing.
 * Returns null rather than throwing so the daily run can fall back to a dry
 * run instead of failing - an unposted carousel that exists on disk is a far
 * better outcome than a crashed scheduled job.
 */
export function configFromEnv(): { config: InstagramConfig } | { missing: string[] } {
  const missing: string[] = [];
  const userId = process.env.IG_USER_ID?.trim();
  const accessToken = process.env.IG_ACCESS_TOKEN?.trim();
  if (!userId) missing.push('IG_USER_ID');
  if (!accessToken) missing.push('IG_ACCESS_TOKEN');
  if (missing.length) return { missing };
  return { config: { userId: userId!, accessToken: accessToken! } };
}
