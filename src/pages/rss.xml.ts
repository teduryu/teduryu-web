import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE } from '../config/site';
import { filterAndSortPosts } from '../lib/content';
import { postPath } from '../lib/routes';

export async function GET(context: APIContext) {
  const posts = filterAndSortPosts(await getCollection('posts'), true);

  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site ?? SITE.url,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedAt,
      link: postPath(post.id),
    })),
  });
}
