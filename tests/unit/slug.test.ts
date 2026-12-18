import { describe, expect, it } from 'vitest';
import { normalizePostSlug } from '../../src/lib/slug';

describe('normalizePostSlug', () => {
  it('YYYY-MM-DD- プレフィックスと /index.mdx を剥がしてクリーンな slug を返す', () => {
    expect(normalizePostSlug('2026-12-18-hello-world/index.mdx')).toBe('hello-world');
    expect(normalizePostSlug('2026-01-05-astro-v6/index.md')).toBe('astro-v6');
  });
});
