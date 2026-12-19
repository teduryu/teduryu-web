import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { normalizePostSlug } from './lib/slug';

const posts = defineCollection({
  loader: glob({
    pattern: '*/index.{md,mdx}',
    base: './content/posts',
    generateId: ({ entry }) => normalizePostSlug(entry),
  }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    publishedAt: z.coerce.date(),
    tags: z.array(z.string().min(1)).default([]),
    draft: z.boolean().default(false),
    math: z.boolean().default(false),
  }),
});

const projects = defineCollection({
  loader: glob({
    pattern: '*/index.{md,mdx}',
    base: './content/projects',
    generateId: ({ entry }) => entry.replace(/\/index\.mdx?$/, ''),
  }),
  // 非公開リポジトリへのリンクは訪問者には 404 になるので、private では links.repo を持たせない。
  schema: z
    .object({
      title: z.string().min(1),
      summary: z.string().min(1),
      affiliation: z.enum(['personal', 'ryvekt']),
      visibility: z.enum(['public', 'private']),
      featured: z.boolean().default(false),
      order: z.number().int().default(100),
      links: z
        .object({
          repo: z.url().optional(),
          demo: z.url().optional(),
          website: z.url().optional(),
        })
        .default({}),
    })
    .refine((data) => !(data.visibility === 'private' && data.links.repo), {
      message: "visibility: 'private' のプロジェクトには links.repo を書けません",
      path: ['links', 'repo'],
    }),
});

export const collections = { posts, projects };
