import { describe, expect, it } from 'vitest';
import type { HastNode } from '../../src/lib/hast';
import { phraseHtml, rehypePhraseHeadings } from '../../src/lib/phrase';

describe('phrase（文節で折り返す）', () => {
  it('文節の切れ目に <wbr> を入れ、取り除くと元の文字列に戻る', () => {
    const title = 'Astro v6 と標準 HTML/CSS だけで個人サイトを組む';
    const html = phraseHtml(title);
    expect(html).toContain('<wbr>');
    expect(html.replaceAll('<wbr>', '')).toBe(title);
    // 「組む」は 1 つの文節のまま
    expect(html).toMatch(/組む$/);
    expect(html).not.toMatch(/組<wbr>む/);
  });

  it('タイトルの < や & はタグにしない', () => {
    expect(phraseHtml('a < b & c')).not.toContain('<b');
    expect(phraseHtml('a < b & c').replaceAll('<wbr>', '')).toBe('a &lt; b &amp; c');
  });

  it('本文の h2 に phrase クラスと <wbr> を付ける', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'h2',
          properties: {},
          children: [{ type: 'text', value: 'Safariだけは先読みを足した' }],
        },
      ],
    };
    rehypePhraseHeadings()(tree);
    const heading = tree.children?.[0];
    expect(heading?.properties?.className).toContain('phrase');
    const texts = (heading?.children ?? []).filter((node) => node.type === 'text');
    expect(texts.map((node) => node.value).join('')).toBe('Safariだけは先読みを足した');
    expect(heading?.children?.some((node) => node.tagName === 'wbr')).toBe(true);
  });
});
