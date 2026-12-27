import type { APIRoute } from 'astro';
import { SITE, href } from '../site.js';

// Generated rather than static so it follows SITE.url and SITE.base together.
// new URL('sitemap-index.xml', SITE.url) silently drops the base path, which
// pointed crawlers at a sitemap that does not exist on a project site.
export const GET: APIRoute = () =>
  new Response(
    `User-agent: *
Allow: /

Sitemap: ${SITE.url}${href('/sitemap-index.xml')}
`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
