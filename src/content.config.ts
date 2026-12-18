import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({
    pattern: '*/index.{md,mdx}',
    base: './content/posts',
    generateId: ({ entry }) =>
      entry.replace(/\/index\.mdx?$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, ''),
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
  schema: z.object({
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
  }),
});

export const collections = { posts, projects };
