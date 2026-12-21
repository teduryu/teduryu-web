import type { Locale } from './i18n';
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

export function sortProjects<T extends ProjectLike>(
  projects: readonly T[],
  locale: Locale = 'ja',
): T[] {
  return [...projects].sort(
    (a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title, locale),
  );
}

export function getFeaturedProjects<T extends ProjectLike>(
  projects: readonly T[],
  limit = 3,
  locale: Locale = 'ja',
): T[] {
  const sorted = sortProjects(projects, locale);
  const featured = sorted.filter((p) => p.data.featured);
  return (featured.length > 0 ? featured : sorted).slice(0, limit);
}

/** 翻訳済みエントリを優先し、未翻訳の slug は既定（日本語）エントリへフォールバックする。 */
export function mergeLocalizedEntries<A extends { id: string }, B extends { id: string }>(
  fallback: readonly A[],
  localized: readonly B[],
): (A | B)[] {
  const localizedById = new Map(localized.map((entry) => [entry.id, entry]));
  return fallback.map((entry) => localizedById.get(entry.id) ?? entry);
}

/**
 * 公開対象の日英記事をマージして並べる。
 * 日本語版を正として公開可否を絞り、英語側が下書きなら公開済みの日本語版へフォールバックする。
 */
export function getVisibleLocalizedPosts<A extends PostLike, B extends PostLike>(
  fallback: readonly A[],
  localized: readonly B[],
  isProd: boolean,
): (A | B)[] {
  const visibleFallback = filterAndSortPosts(fallback, isProd);
  const visibleLocalized = localized.filter((post) => isVisiblePost(post, isProd));
  return filterAndSortPosts(mergeLocalizedEntries(visibleFallback, visibleLocalized), isProd);
}
