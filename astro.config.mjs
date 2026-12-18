import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

const siteUrl = process.env.SITE_URL ?? 'https://teduryu-web.noyu.workers.dev';

export default defineConfig({
  site: siteUrl,
  output: 'static',
  integrations: [sitemap()],
  markdown: {
    // Phase 3 で Expressive Code を導入するまで Shiki の inline style 警告を回避
    syntaxHighlight: false,
  },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
      ],
    },
  },
});
