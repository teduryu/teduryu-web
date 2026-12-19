import { createHash } from 'node:crypto';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import expressiveCode from 'astro-expressive-code';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { PALETTE } from './src/config/palette';
import { SPECULATION_RULES_JSON } from './src/config/speculation-rules';
import { rehypeEndnotes } from './src/lib/endnotes';

const siteUrl = process.env.SITE_URL ?? 'https://teduryu-web.noyu.workers.dev';

const sha256 = (text) => createHash('sha256').update(text).digest('base64');

// is:inline の speculationrules は Astro の自動ハッシュに入らないので、自分で許可する。
const speculationRulesHash = `sha256-${sha256(SPECULATION_RULES_JSON)}`;

/**
 * 横スクロールするコードブロックをキーボードで操作できるようにする。
 * Expressive Code の <pre> に tabindex="0" を付ける（axe: scrollable-region-focusable）。
 */
const focusableCodeBlocks = {
  name: 'focusable-code-blocks',
  hooks: {
    postprocessRenderedBlock: ({ renderData }) => {
      const visit = (node) => {
        if (node.type === 'element' && node.tagName === 'pre') {
          node.properties = { ...node.properties, tabIndex: 0 };
        }
        for (const child of node.children ?? []) visit(child);
      };
      visit(renderData.blockAst);
    },
  },
};

/**
 * 横にはみ出すブロック数式（MathML）をキーボードで横スクロールできるようにする。
 * <math display="block"> に tabindex="0" を付ける（axe: scrollable-region-focusable）。
 */
const rehypeFocusableBlockMath = () => (tree) => {
  const visit = (node) => {
    const isBlockMath =
      node.type === 'element' && node.tagName === 'math' && node.properties?.display === 'block';
    if (isBlockMath) {
      node.properties = { ...node.properties, tabIndex: 0 };
    }
    for (const child of node.children ?? []) visit(child);
  };
  visit(tree);
};

export default defineConfig({
  site: siteUrl,
  output: 'static',
  // 内部 URL は末尾スラッシュありに統一する（Workers の auto-trailing-slash と canonical に合わせる）。
  trailingSlash: 'always',
  integrations: [
    expressiveCode({
      themes: ['github-light'],
      plugins: [focusableCodeBlocks],
      useDarkModeMediaQuery: false,
      styleOverrides: {
        borderRadius: '6px',
        borderWidth: '1px',
        borderColor: PALETTE.oklch['--border-subtle'],
        codeFontFamily: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
        codeFontSize: '0.84rem',
        codeLineHeight: '1.65',
        frames: {
          shadowColor: 'transparent',
          frameBoxShadowCssValue: 'none',
          editorActiveTabBackground: PALETTE.oklch['--bg-subtle'],
          editorTabBarBackground: PALETTE.oklch['--bg-subtle'],
          editorTabBarBorderBottomColor: PALETTE.oklch['--border-subtle'],
        },
      },
    }),
    mdx(),
    sitemap(),
  ],
  markdown: {
    syntaxHighlight: false,
    remarkPlugins: [remarkMath],
    rehypePlugins: [[rehypeKatex, { output: 'mathml' }], rehypeFocusableBlockMath, rehypeEndnotes],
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
