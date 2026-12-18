import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import { SITE } from '../config/site';

export const GET: APIRoute = async () => {
  const posts = (await getCollection('posts', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime(),
  );
  const projects = (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);

  const lines: string[] = [
    `# ${SITE.title}`,
    '',
    `> ${SITE.description}`,
    '',
    '## Projects',
    ...(projects.length > 0
      ? projects.map((p) => `- [${p.data.title}](${SITE.url}/projects/${p.id}/): ${p.data.summary}`)
      : ['- (準備中)']),
    '',
    '## Writing',
    ...(posts.length > 0
      ? posts.map((p) => `- [${p.data.title}](${SITE.url}/writing/${p.id}/): ${p.data.description}`)
      : ['- (準備中)']),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
