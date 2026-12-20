import { describe, expect, it } from 'vitest';
import { buildOgElement, renderOgImage, renderOgPng, segmentJapanese } from '../../src/lib/og';
import { renderTouchIconPng } from '../../src/lib/touch-icon';

type OgTree = ReturnType<typeof buildOgElement>;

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

describe('buildOgElement', () => {
  const titleFontSize = (title: string) => {
    const [, block] = (buildOgElement({ title }).props.children ?? []) as OgTree[];
    const [heading] = (block?.props.children ?? []) as OgTree[];
    return heading?.props.style?.fontSize;
  };

  it('長いタイトルは文字を一段小さくする', () => {
    expect(titleFontSize('短いタイトル')).toBe('54px');
    expect(
      titleFontSize('とても長いタイトルがここに入ると、文字の大きさを一段だけ小さくする'),
    ).toBe('46px');
  });

  it('副題がなければ、タイトルの下に何も置かない', () => {
    const [, block] = buildOgElement({ title: 't' }).props.children as OgTree[];
    expect(block?.props.children).toHaveLength(1);
  });
});

describe('OG 画像の配置', () => {
  /** 地の色（#fcfcfd）より十分に濃い画素なら、文字か罫線が描かれている。 */
  const hasInk = (pixels: Uint8Array, width: number, x: number, y: number) => {
    const i = (y * width + x) * 4;
    return (pixels[i] ?? 255) < 200 || (pixels[i + 1] ?? 255) < 200 || (pixels[i + 2] ?? 255) < 200;
  };

  const inkIn = (
    image: { pixels: Uint8Array; width: number },
    box: { x0: number; x1: number; y0: number; y1: number },
  ) => {
    for (let y = box.y0; y < box.y1; y++) {
      for (let x = box.x0; x < box.x1; x++) {
        if (hasInk(image.pixels, image.width, x, y)) return true;
      }
    }
    return false;
  };

  it('長いタイトルと副題も右の余白にはみ出さず、下段のサイト名が画像の中に出る', async () => {
    const rendered = await renderOgImage({
      title: 'Astro v6 と標準 HTML/CSS だけで個人サイトを組む',
      section: 'Writing',
      subtitle:
        'クライアント JS 1 KB 以内・Web フォント 0 通信・純粋 Strict CSP を両立させる設計判断と検証基盤の記録',
    });
    const image = { pixels: rendered.pixels, width: rendered.width };
    expect(rendered.width).toBe(1200);
    expect(rendered.height).toBe(630);
    // 右の余白（84px）の内側 4px より右には何も描かれない
    expect(inkIn(image, { x0: 1120, x1: 1200, y0: 0, y1: 630 })).toBe(false);
    // 下段（サイト名とホスト名）は下の余白（72px）の上に描かれる
    expect(inkIn(image, { x0: 84, x1: 1116, y0: 480, y1: 558 })).toBe(true);
  });
});

describe('apple-touch-icon', () => {
  it('180×180 の PNG を作る', () => {
    const png = renderTouchIconPng();
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    // IHDR の幅と高さ（バイト 16〜23）
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([180, 180]);
  });
});
