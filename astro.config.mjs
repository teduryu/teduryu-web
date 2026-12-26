import { createHash } from 'node:crypto';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import expressiveCode from 'astro-expressive-code';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { PALETTE } from './src/config/palette';
import { SITE } from './src/config/site';
import { SPECULATION_RULES_JSON } from './src/config/speculation-rules';
import { focusableCodeBlocks } from './src/lib/code-blocks';
import { rehypeScrollableDisplayMath } from './src/lib/display-math';
import { rehypeEndnotes } from './src/lib/endnotes';
import { EN_PREFIX } from './src/lib/i18n';
import { rehypePhraseHeadings } from './src/lib/phrase';

const sha256 = (text) => createHash('sha256').update(text).digest('base64');

/** Expressive Code のテーマ（ライト・ダーク）ごとに、tokens.css と同じ色を返す。 */
const byScheme =
  (token) =>
  ({ theme }) =>
    theme.type === 'dark' ? PALETTE.oklchDark[token] : PALETTE.oklch[token];

// is:inline の speculationrules は Astro の自動ハッシュに入らないので、自分で許可する。
const speculationRulesHash = `sha256-${sha256(SPECULATION_RULES_JSON)}`;

export default defineConfig({
  site: SITE.url,
  output: 'static',
  // 内部 URL は末尾スラッシュありに統一する（Workers の auto-trailing-slash と canonical に合わせる）。
  trailingSlash: 'always',
  integrations: [
    expressiveCode({
      // OS の明暗設定に合わせてコードの色も切り替える（ADR 0008）
      themes: ['github-light', 'github-dark'],
      plugins: [focusableCodeBlocks],
      useDarkModeMediaQuery: true,
      styleOverrides: {
        borderRadius: '6px',
        borderWidth: '1px',
        borderColor: byScheme('--border-subtle'),
        codeFontFamily: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
        codeFontSize: '0.84rem',
        codeLineHeight: '1.65',
        frames: {
          shadowColor: 'transparent',
          frameBoxShadowCssValue: 'none',
          editorActiveTabBackground: byScheme('--bg-subtle'),
          editorTabBarBackground: byScheme('--bg-subtle'),
          editorTabBarBorderBottomColor: byScheme('--border-subtle'),
        },
      },
    }),
    mdx(),
    sitemap({
      // 英語版は同じ URL で Accept-Language 切替するため、sitemap には正規 URL のみ載せる。
      filter: (page) => !new URL(page).pathname.startsWith(`${EN_PREFIX}/`),
    }),
  ],
  vite: {
    // 雪の本体（ADR 0011）を小さく配るため、esbuild より縮む terser で圧縮する
    build: { minify: 'terser', terserOptions: { compress: { passes: 3 } } },
  },
  markdown: {
    syntaxHighlight: false,
    // MDX もこの processor のプラグインを引き継ぐ。
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [
        [rehypeKatex, { output: 'mathml' }],
        rehypeScrollableDisplayMath,
        rehypeEndnotes,
        rehypePhraseHeadings,
      ],
    }),
  },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
      ],
      scriptDirective: {
        hashes: [speculationRulesHash],
      },
    },
  },
});
