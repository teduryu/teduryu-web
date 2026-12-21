import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import { SITE } from '../../config/site';
import { filterAndSortPosts, mergeLocalizedEntries, sortProjects } from '../../lib/content';
import { UI_TEXT } from '../../lib/i18n';
import { absoluteUrl, postPath, projectPath } from '../../lib/routes';

export const GET: APIRoute = async () => {
  const posts = filterAndSortPosts(
    mergeLocalizedEntries(await getCollection('posts'), await getCollection('postsEn')),
    true,
  );
  const projects = sortProjects(
    mergeLocalizedEntries(await getCollection('projects'), await getCollection('projectsEn')),
    'en',
  );

  const lines: string[] = [
    `# ${SITE.title}`,
    '',
    `> ${UI_TEXT.en.siteDescription}`,
    '',
    '## Projects',
    ...(projects.length > 0
      ? projects.map(
          (p) =>
            `- [${p.data.title}](${absoluteUrl(projectPath(p.id), SITE.url)}): ${p.data.summary}`,
        )
      : [`- ${UI_TEXT.en.llmsEmpty}`]),
    '',
    '## Writing',
    ...(posts.length > 0
      ? posts.map(
          (p) =>
            `- [${p.data.title}](${absoluteUrl(postPath(p.id), SITE.url)}): ${p.data.description}`,
        )
      : [`- ${UI_TEXT.en.llmsEmpty}`]),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
