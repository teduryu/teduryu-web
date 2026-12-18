import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import expressiveCode from 'astro-expressive-code';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';

const siteUrl = process.env.SITE_URL ?? 'https://teduryu-web.noyu.workers.dev';

export default defineConfig({
  site: siteUrl,
  output: 'static',
  integrations: [
    expressiveCode({
      themes: ['github-light'],
      useDarkModeMediaQuery: false,
      styleOverrides: {
        borderRadius: '6px',
        borderWidth: '1px',
        borderColor: 'oklch(0.93 0.003 260)',
        codeFontFamily: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
        codeFontSize: '0.84rem',
        codeLineHeight: '1.65',
        frames: {
          shadowColor: 'transparent',
          frameBoxShadowCssValue: 'none',
          editorActiveTabBackground: 'oklch(0.962 0.003 260)',
          editorTabBarBackground: 'oklch(0.962 0.003 260)',
          editorTabBarBorderBottomColor: 'oklch(0.93 0.003 260)',
        },
      },
    }),
    mdx(),
    sitemap(),
  ],
  markdown: {
    syntaxHighlight: false,
    remarkPlugins: [remarkMath],
    rehypePlugins: [[rehypeKatex, { output: 'mathml' }]],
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
