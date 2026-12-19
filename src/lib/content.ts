export interface PostLike {
  id: string;
  data: {
    title: string;
    description: string;
    publishedAt: Date;
    draft: boolean;
  };
}

export interface ProjectLike {
  id: string;
  data: {
    title: string;
    summary: string;
    visibility: 'public' | 'private';
    featured: boolean;
    order: number;
  };
}

export function filterAndSortPosts<T extends PostLike>(posts: readonly T[], isProd: boolean): T[] {
  return posts
    .filter((post) => !isProd || !post.data.draft)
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
