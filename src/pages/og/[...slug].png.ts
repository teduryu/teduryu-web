import { getCollection } from 'astro:content';
import type { APIRoute, GetStaticPaths } from 'astro';
import { renderOgPng } from '../../lib/og';

export const prerender = true;

interface OgRouteProps {
  title: string;
  section: string;
  subtitle?: string;
}

export const getStaticPaths: GetStaticPaths = async () => {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  const projects = await getCollection('projects');

  return [
    ...posts.map((post) => ({
      params: { slug: `writing/${post.id}` },
      props: {
        title: post.data.title,
        section: 'Writing',
        subtitle: post.data.description,
      } satisfies OgRouteProps,
    })),
    ...projects.map((project) => ({
      params: { slug: `projects/${project.id}` },
      props: {
        title: project.data.title,
        section: 'Projects',
        subtitle: project.data.summary,
      } satisfies OgRouteProps,
    })),
  ];
};

export const GET: APIRoute = async ({ props }) => {
  const { title, section, subtitle } = props as OgRouteProps;
  const png = await renderOgPng({
    title,
    section,
    ...(subtitle ? { subtitle } : {}),
  });

  return new Response(Buffer.from(png), {
    headers: {
      'Content-Type': 'image/png',
    },
  });
};
