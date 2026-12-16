import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { SITE, newsUrl } from '../../site';
import type { APIContext } from 'astro';

export async function GET(context: APIContext) {
  const items = (await getCollection('news', (n) => n.data.live))
    .sort((a, b) => b.data.published.valueOf() - a.data.published.valueOf());
  return rss({
    title: `${SITE.name} — News`,
    description: 'Policy news for foreigners in Taiwan.',
    site: context.site!,
    items: items.map((n) => ({
      title: n.data.title,
      description: n.data.summary,
      pubDate: n.data.published,
      link: newsUrl(n.id),
    })),
  });
}
