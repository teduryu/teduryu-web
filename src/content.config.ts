import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { createProjectSchema, postSchema } from './lib/schema';
import { normalizePostSlug, normalizeProjectSlug } from './lib/slug';

const posts = defineCollection({
  loader: glob({
    pattern: '*/index.{md,mdx}',
    base: './content/posts',
    generateId: ({ entry }) => normalizePostSlug(entry),
  }),
  schema: postSchema,
});

const postsEn = defineCollection({
  loader: glob({
    pattern: '*/index.en.{md,mdx}',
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
  schema: ({ image }) => createProjectSchema(image),
});

const projectsEn = defineCollection({
  loader: glob({
    pattern: '*/index.en.{md,mdx}',
    base: './content/projects',
    generateId: ({ entry }) => normalizeProjectSlug(entry),
  }),
  schema: ({ image }) => createProjectSchema(image),
});

export const collections = { posts, postsEn, projects, projectsEn };
