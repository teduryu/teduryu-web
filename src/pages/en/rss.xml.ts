import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE } from '../../config/site';
import { getVisibleLocalizedPosts } from '../../lib/content';
import { UI_TEXT } from '../../lib/i18n';
import { postPath } from '../../lib/routes';

export async function GET(context: APIContext) {
  const posts = getVisibleLocalizedPosts(
    await getCollection('posts'),
    await getCollection('postsEn'),
    true,
  );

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
