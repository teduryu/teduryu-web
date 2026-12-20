import { describe, expect, it } from 'vitest';
import { normalizePath, normalizeText } from '../../scripts/compare-dist';

describe('compare-dist の正規化', () => {
  it('/_astro/ のファイル名のハッシュだけをそろえる', () => {
    expect(normalizePath('_astro/BaseLayout.B4xKYwxH.css')).toBe('_astro/BaseLayout.[hash].css');
    expect(normalizePath('_astro/ec.0vx5m.js')).toBe('_astro/ec.[hash].js');
    expect(normalizePath('writing/zero-js-astro-v6/index.html')).toBe(
      'writing/zero-js-astro-v6/index.html',
    );
  });

  it('スコープ用ハッシュ・アセット参照・CSP ハッシュをそろえ、HTML はタグごとに改行する', () => {
    const html =
      '<meta content="script-src \'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=\'"><a class="row data-astro-cid-f6p6rroh" href="/_astro/arch.JzXLgWnx.svg">x</a>';
    expect(normalizeText(html, '.html')).toBe(
      '<meta content="script-src \'sha256-[hash]\'">\n<a class="row data-astro-cid-*" href="/_astro/arch.[hash].svg">x</a>',
    );
  });

  it('同じ中身なら、ハッシュが違っても同じ文字列になる', () => {
    const a = '.row[data-astro-cid-aaaa1111]{color:red}';
    const b = '.row[data-astro-cid-bbbb2222]{color:red}';
    expect(normalizeText(a, '.css')).toBe(normalizeText(b, '.css'));
  });
});
