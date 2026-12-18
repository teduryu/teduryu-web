import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import expressiveCode from 'astro-expressive-code';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';

const siteUrl = process.env.SITE_URL ?? 'https://teduryu-web.noyu.workers.dev';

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
  integrations: [
    expressiveCode({
      themes: ['github-light'],
      plugins: [focusableCodeBlocks],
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
    rehypePlugins: [[rehypeKatex, { output: 'mathml' }], rehypeFocusableBlockMath],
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
