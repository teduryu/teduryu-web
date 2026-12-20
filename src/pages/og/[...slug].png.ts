import { getCollection } from 'astro:content';
import type { APIRoute, GetStaticPaths } from 'astro';
import { filterAndSortPosts } from '../../lib/content';
import { renderOgPng } from '../../lib/og';
import { postOgSlug, projectOgSlug } from '../../lib/routes';

export const prerender = true;

interface OgRouteProps {
  title: string;
  section: string;
  subtitle: string;
}

export const getStaticPaths = (async () => {
  // 記事ページ（src/pages/writing/[slug].astro）と同じ判定にそろえ、開発中は下書きの画像も作る。
  const posts = filterAndSortPosts(await getCollection('posts'), import.meta.env.PROD);
  const projects = await getCollection('projects');

  return [
    ...posts.map((post) => ({
      params: { slug: postOgSlug(post.id) },
      props: {
        title: post.data.title,
        section: 'Writing',
        subtitle: post.data.description,
      } satisfies OgRouteProps,
    })),
    ...projects.map((project) => ({
      params: { slug: projectOgSlug(project.id) },
      props: {
        title: project.data.title,
        section: 'Projects',
        subtitle: project.data.summary,
      } satisfies OgRouteProps,
    })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute<OgRouteProps> = async ({ props }) => {
  const png = await renderOgPng(props);

  return new Response(Buffer.from(png), {
    headers: {
      'Content-Type': 'image/png',
    },
  });
};
