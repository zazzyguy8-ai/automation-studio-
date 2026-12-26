import type { APIRoute } from 'astro';
import { SITE } from '../site.js';

// Generated rather than static so it follows SITE.url when the real domain is set.
export const GET: APIRoute = () =>
  new Response(
    `User-agent: *
Allow: /

Sitemap: ${new URL('sitemap-index.xml', SITE.url).href}
`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
