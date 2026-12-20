import type { ImageMetadata } from 'astro';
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
// thumbnailDark だけ指定してライト用の thumbnail が欠ける状態もビルド時に止める。
export function createProjectSchema<T extends z.ZodType>(image: () => T) {
  return z
    .object({
      title: z.string().min(1),
      summary: z.string().min(1),
      visibility: z.enum(['public', 'private']),
      featured: z.boolean().default(false),
      order: z.number().int().default(100),
      links: projectLinksSchema,
      thumbnail: image().optional(),
      thumbnailDark: image().optional(),
    })
    .refine((data) => !(data.visibility === 'private' && data.links.repo), {
      message: "visibility: 'private' のプロジェクトには links.repo を書けません",
      path: ['links', 'repo'],
    })
    .refine((data) => !(data.thumbnailDark && !data.thumbnail), {
      message: 'thumbnailDark を指定するときは thumbnail も指定してください',
      path: ['thumbnailDark'],
    });
}

// 単体テスト向け（Astro の image() ヘルパーがない環境ではパス文字列で検証する）
export const projectSchema = createProjectSchema(() => z.string().min(1));

export type PostData = z.infer<typeof postSchema>;
export type ProjectData = Omit<z.infer<typeof projectSchema>, 'thumbnail' | 'thumbnailDark'> & {
  thumbnail?: ImageMetadata | undefined;
  thumbnailDark?: ImageMetadata | undefined;
};
export type ProjectLinks = z.infer<typeof projectLinksSchema>;
