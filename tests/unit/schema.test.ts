import { describe, expect, it } from 'vitest';
import { postSchema, projectSchema } from '../../src/lib/schema';

describe('content schema', () => {
  it('記事の draft は省略すると false、publishedAt は日付にする', () => {
    const post = postSchema.parse({ title: 't', description: 'd', publishedAt: '2026-12-18' });
    expect(post.draft).toBe(false);
    expect(post.publishedAt).toBeInstanceOf(Date);
  });

  it("visibility: 'private' のプロジェクトには links.repo を書けない", () => {
    const base = { title: 't', summary: 's', visibility: 'private' as const };
    expect(projectSchema.safeParse(base).success).toBe(true);
    expect(
      projectSchema.safeParse({ ...base, links: { repo: 'https://github.com/x/y' } }).success,
    ).toBe(false);
  });

  it('プロジェクトの thumbnail と thumbnailDark は任意で、thumbnailDark 単体は不可', () => {
    const base = { title: 't', summary: 's', visibility: 'public' as const };
    expect(projectSchema.safeParse(base).success).toBe(true);
    expect(projectSchema.safeParse({ ...base, thumbnail: './thumb.png' }).success).toBe(true);
    expect(
      projectSchema.safeParse({
        ...base,
        thumbnail: './thumb.png',
        thumbnailDark: './thumb-dark.png',
      }).success,
    ).toBe(true);
    expect(projectSchema.safeParse({ ...base, thumbnailDark: './thumb-dark.png' }).success).toBe(
      false,
    );
  });
});
