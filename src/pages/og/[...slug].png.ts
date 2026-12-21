import { getCollection } from 'astro:content';
import type { APIRoute, GetStaticPaths } from 'astro';
import {
  filterAndSortPosts,
  getVisibleLocalizedPosts,
  mergeLocalizedEntries,
} from '../../lib/content';
import { ogPngResponse } from '../../lib/og';
import { postOgSlug, projectOgSlug } from '../../lib/routes';

export const prerender = true;

interface OgRouteProps {
  title: string;
  section: string;
  subtitle: string;
}

export const getStaticPaths = (async () => {
  // 記事ページ（src/pages/writing/[slug].astro・en/writing/[slug].astro）と同じ判定にそろえる。
  const rawJaPosts = await getCollection('posts');
  const jaPosts = filterAndSortPosts(rawJaPosts, import.meta.env.PROD);
  const enPosts = getVisibleLocalizedPosts(
    rawJaPosts,
    await getCollection('postsEn'),
    import.meta.env.PROD,
  );
  const jaProjects = await getCollection('projects');
  const enProjects = mergeLocalizedEntries(jaProjects, await getCollection('projectsEn'));

  return [
    ...jaPosts.map((post) => ({
      params: { slug: postOgSlug(post.id, 'ja') },
      props: {
        title: post.data.title,
        section: 'Writing',
        subtitle: post.data.description,
      } satisfies OgRouteProps,
    })),
    ...enPosts.map((post) => ({
      params: { slug: postOgSlug(post.id, 'en') },
      props: {
        title: post.data.title,
        section: 'Writing',
        subtitle: post.data.description,
      } satisfies OgRouteProps,
    })),
    ...jaProjects.map((project) => ({
      params: { slug: projectOgSlug(project.id, 'ja') },
      props: {
        title: project.data.title,
        section: 'Projects',
        subtitle: project.data.summary,
      } satisfies OgRouteProps,
    })),
    ...enProjects.map((project) => ({
      params: { slug: projectOgSlug(project.id, 'en') },
      props: {
        title: project.data.title,
        section: 'Projects',
        subtitle: project.data.summary,
      } satisfies OgRouteProps,
    })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute<OgRouteProps> = ({ props }) => ogPngResponse(props);
