import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://tarkov.koddona.ru',
  base: '/',
  output: 'static',
  // Omit lastmod until it reflects page edits rather than the build time.
  integrations: [sitemap()]
});
