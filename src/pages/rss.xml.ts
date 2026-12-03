import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { SITE } from '../site';
import type { APIContext } from 'astro';

export async function GET(context: APIContext) {
  const answers = (await getCollection('answers', (a) => a.data.live))
    .sort((a, b) => b.data.published.valueOf() - a.data.published.valueOf());
  return rss({
    title: SITE.name,
    description: SITE.tagline,
    site: context.site!,
    items: answers.map((a) => ({
      title: a.data.question,
      description: a.data.shortAnswer,
      pubDate: a.data.published,
      link: `/answers/${a.id}`,
    })),
  });
}
