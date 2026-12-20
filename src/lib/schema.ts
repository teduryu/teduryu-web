import { z } from 'astro/zod';

/**
 * コンテンツのスキーマ（src/content.config.ts が使う）。型は z.infer で取り出し、
 * src/lib/content.ts やレイアウトで同じ形を手で書き直さない。
 */

export const postSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  publishedAt: z.coerce.date(),
  draft: z.boolean().default(false),
});

export const projectLinksSchema = z
  .object({
    repo: z.url().optional(),
    demo: z.url().optional(),
    website: z.url().optional(),
  })
  .default({});

// 非公開リポジトリへのリンクは訪問者には 404 になるので、private では links.repo を持たせない。
export const projectSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    visibility: z.enum(['public', 'private']),
    featured: z.boolean().default(false),
    order: z.number().int().default(100),
    links: projectLinksSchema,
  })
  .refine((data) => !(data.visibility === 'private' && data.links.repo), {
    message: "visibility: 'private' のプロジェクトには links.repo を書けません",
    path: ['links', 'repo'],
  });

export type PostData = z.infer<typeof postSchema>;
export type ProjectData = z.infer<typeof projectSchema>;
export type ProjectLinks = z.infer<typeof projectLinksSchema>;
