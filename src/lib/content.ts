import type { PostData, ProjectData } from './schema';

export interface PostLike {
  id: string;
  data: Pick<PostData, 'title' | 'description' | 'publishedAt' | 'draft'>;
}

export interface ProjectLike {
  id: string;
  data: Pick<ProjectData, 'title' | 'summary' | 'visibility' | 'featured' | 'order'>;
}

/** 本番では下書きを出さない。開発中は下書きも見えるようにする。ページ・OG 画像はこの判定にそろえる。 */
export function isVisiblePost(post: PostLike, isProd: boolean): boolean {
  return !isProd || !post.data.draft;
}

export function filterAndSortPosts<T extends PostLike>(posts: readonly T[], isProd: boolean): T[] {
  return posts
    .filter((post) => isVisiblePost(post, isProd))
    .sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}

export function sortProjects<T extends ProjectLike>(projects: readonly T[]): T[] {
  return [...projects].sort(
    (a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title, 'ja'),
  );
}

export function getFeaturedProjects<T extends ProjectLike>(projects: readonly T[], limit = 3): T[] {
  const sorted = sortProjects(projects);
  const featured = sorted.filter((p) => p.data.featured);
  return (featured.length > 0 ? featured : sorted).slice(0, limit);
}
