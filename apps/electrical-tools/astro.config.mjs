// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { SITE } from './src/site.js';

export default defineConfig({
  site: SITE.url,
  // GitHub Pages serves a project repo under /<repo>. Setting this makes Astro
  // emit asset URLs under the same prefix; internal links go through the
  // href() helper in src/site.js for the same reason.
  base: SITE.base,
  trailingSlash: 'always',
  integrations: [sitemap()],
  build: { inlineStylesheets: 'auto' },
  compressHTML: true,
});
