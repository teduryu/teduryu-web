import { describe, expect, it } from 'vitest';
import { normalizePostSlug, normalizeProjectSlug } from '../../src/lib/slug';

describe('normalizePostSlug', () => {
  it('YYYY-MM-DD- プレフィックスと /index(.en).mdx を剥がしてクリーンな slug を返す', () => {
    expect(normalizePostSlug('2026-12-18-hello-world/index.mdx')).toBe('hello-world');
    expect(normalizePostSlug('2026-12-18-hello-world/index.en.mdx')).toBe('hello-world');
    expect(normalizePostSlug('2026-01-05-astro-v6/index.md')).toBe('astro-v6');
  });
});

describe('normalizeProjectSlug', () => {
  it('/index(.en).mdx だけを剥がし、日付のような先頭は残す', () => {
    expect(normalizeProjectSlug('teduryu-web/index.mdx')).toBe('teduryu-web');
    expect(normalizeProjectSlug('teduryu-web/index.en.mdx')).toBe('teduryu-web');
    expect(normalizeProjectSlug('2026-12-01-tool/index.md')).toBe('2026-12-01-tool');
  });
});
