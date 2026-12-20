import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import { SITE } from '../config/site';
import { filterAndSortPosts, sortProjects } from '../lib/content';
import { absoluteUrl, postPath, projectPath } from '../lib/routes';

export const GET: APIRoute = async () => {
  const posts = filterAndSortPosts(await getCollection('posts'), true);
  const projects = sortProjects(await getCollection('projects'));

  const lines: string[] = [
    `# ${SITE.title}`,
    '',
    `> ${SITE.description}`,
    '',
    '## Projects',
    ...(projects.length > 0
      ? projects.map(
          (p) =>
            `- [${p.data.title}](${absoluteUrl(projectPath(p.id), SITE.url)}): ${p.data.summary}`,
        )
      : ['- (準備中)']),
    '',
    '## Writing',
    ...(posts.length > 0
      ? posts.map(
          (p) =>
            `- [${p.data.title}](${absoluteUrl(postPath(p.id), SITE.url)}): ${p.data.description}`,
        )
      : ['- (準備中)']),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
