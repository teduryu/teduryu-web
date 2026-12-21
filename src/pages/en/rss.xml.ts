import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE } from '../../config/site';
import { filterAndSortPosts, mergeLocalizedEntries } from '../../lib/content';
import { UI_TEXT } from '../../lib/i18n';
import { postPath } from '../../lib/routes';

export async function GET(context: APIContext) {
  const merged = mergeLocalizedEntries(
    await getCollection('posts'),
    await getCollection('postsEn'),
  );
  const posts = filterAndSortPosts(merged, true);

  return rss({
    title: SITE.title,
    description: UI_TEXT.en.siteDescription,
    site: context.site ?? SITE.url,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedAt,
      link: postPath(post.id),
    })),
  });
}
