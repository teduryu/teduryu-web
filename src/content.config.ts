import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { postSchema, projectSchema } from './lib/schema';
import { normalizePostSlug, normalizeProjectSlug } from './lib/slug';

const posts = defineCollection({
  loader: glob({
    pattern: '*/index.{md,mdx}',
    base: './content/posts',
    generateId: ({ entry }) => normalizePostSlug(entry),
  }),
  schema: postSchema,
});

const projects = defineCollection({
  loader: glob({
    pattern: '*/index.{md,mdx}',
    base: './content/projects',
    generateId: ({ entry }) => normalizeProjectSlug(entry),
  }),
  schema: projectSchema,
});

export const collections = { posts, projects };
