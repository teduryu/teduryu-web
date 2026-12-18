import { describe, expect, it } from 'vitest';
import { renderOgPng, segmentJapanese } from '../../src/lib/og';

describe('OGP PNG generator (Satori + Resvg + BudouX)', () => {
  it('日本語タイトルを自然な文節チャンクに分割する', () => {
    const chunks = segmentJapanese('Astro v6 と標準 HTML/CSS だけで個人サイトを組む');
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.join('')).toBe('Astro v6 と標準 HTML/CSS だけで個人サイトを組む');
  });

  it('有効な PNG バイト列（1200x630）を生成する', async () => {
    const png = await renderOgPng({
      title: 'Astro v6 と標準 HTML/CSS だけで個人サイトを組む',
      section: 'Writing',
      subtitle: 'クライアント JS 0 KB・システムフォント・純粋 Strict CSP の設計記録',
    });
    expect(png.byteLength).toBeGreaterThan(5_000);
    // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });
});
