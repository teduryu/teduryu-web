import { describe, expect, it } from 'vitest';
import {
  extractUniqueTags,
  filterAndSortPosts,
  getFeaturedProjects,
  sortProjects,
} from '../../src/lib/content';

describe('content pure utilities', () => {
  const samplePosts = [
    {
      id: 'older',
      data: {
        title: 'Older Post',
        description: 'desc',
        publishedAt: new Date('2026-10-01'),
        tags: ['css', 'astro'],
        draft: false,
      },
    },
    {
      id: 'draft-post',
      data: {
        title: 'Draft Post',
        description: 'desc',
        publishedAt: new Date('2026-12-18'),
        tags: ['wip'],
        draft: true,
      },
    },
    {
      id: 'newer',
      data: {
        title: 'Newer Post',
        description: 'desc',
        publishedAt: new Date('2026-12-01'),
        tags: ['astro', 'workers'],
        draft: false,
      },
    },
  ];

  it('本番時は draft を除外し、publishedAt 降順で並べる', () => {
    const prod = filterAndSortPosts(samplePosts, true);
    expect(prod.map((p) => p.id)).toEqual(['newer', 'older']);

    const dev = filterAndSortPosts(samplePosts, false);
    expect(dev.map((p) => p.id)).toEqual(['draft-post', 'newer', 'older']);
  });

  it('タグを重複排除してソートする', () => {
    const prod = filterAndSortPosts(samplePosts, true);
    expect(extractUniqueTags(prod)).toEqual(['astro', 'css', 'workers']);
  });

  it('プロジェクトを order 昇順で並べ、featured を優先抽出する', () => {
    const projects = [
      {
        id: 'b',
        data: {
          title: 'Beta',
          summary: 's',
          affiliation: 'personal' as const,
          visibility: 'public' as const,
          featured: false,
          order: 10,
        },
      },
      {
        id: 'a',
        data: {
          title: 'Alpha',
          summary: 's',
          affiliation: 'ryvekt' as const,
          visibility: 'private' as const,
          featured: true,
          order: 20,
        },
      },
    ];

    expect(sortProjects(projects).map((p) => p.id)).toEqual(['b', 'a']);
    expect(getFeaturedProjects(projects, 3).map((p) => p.id)).toEqual(['a']);
  });
});
