import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const answers = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/answers' }),
  schema: z.object({
    // The question exactly as a reader would ask it. Becomes the H1.
    question: z.string(),
    // 2–3 sentences. Answer first, no hedging.
    shortAnswer: z.string(),
    // Search-result snippet (meta description): one or two sentences,
    // 110–155 characters, answer first. Falls back to shortAnswer if missing.
    description: z.string().max(160).optional(),
    // Shorter title for search results when the question is over 60
    // characters. The page H1 stays the full question.
    seoTitle: z.string().max(65).optional(),
    // Optional sub-group inside a category (e.g. 'Gold Card', 'APRC'). Hubs split
    // into sub-groups once a category has enough answers to need them.
    topic: z.string().optional(),
    category: z.enum(['company', 'visa', 'tax', 'banking', 'health', 'housing', 'family', 'life']),
    // Date you last opened every source and confirmed the answer still holds.
    lastVerified: z.coerce.date(),
    published: z.coerce.date(),
    // Set false to keep a page out of the index, sitemap and RSS while drafting.
    live: z.boolean().default(false),
    sources: z.array(
      z.object({
        // Official sources only: government sites, laws, gazettes.
        agency: z.string(),
        title: z.string(),
        url: z.string().url(),
        accessed: z.coerce.date(),
        // If the source is Chinese-only, one line in English saying what it is.
        note: z.string().optional(),
      }),
    ).min(1),
    related: z.array(z.string()).default([]), // slugs of other answers
    // Optional photo for the top of the page. Put the file in public/images/
    // and reference it as /images/filename.jpg. Use your own photos of Taiwan,
    // not stock. `credit` is shown under the photo.
    image: z.object({ src: z.string(), alt: z.string(), credit: z.string().optional() }).optional(),
  }),
});

// News: our own write-ups of policy news that affects foreigners in Taiwan,
// combined from several Taiwanese media reports plus the official notice
// where one exists. See NEWS.md for the house rules.
const CATEGORY = z.enum(['company', 'visa', 'tax', 'banking', 'health', 'housing', 'family', 'life']);
const news = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/news' }),
  schema: z.object({
    // Our own headline: plain, factual, never a source's headline.
    title: z.string(),
    // 2–3 sentences: what changed, for whom, from when. Shown as "In short".
    summary: z.string(),
    // Search-result snippet, 110–155 characters.
    description: z.string().max(160),
    seoTitle: z.string().max(65).optional(),
    category: CATEGORY,
    // Where the policy stands: in force, decided but not yet in force,
    // proposed (draft rule or bill), or only under discussion.
    stage: z.enum(['in-force', 'announced', 'proposed', 'discussion']),
    // The date the rule takes (or took) effect, if known.
    effective: z.coerce.date().optional(),
    published: z.coerce.date(),
    // The story's one key number or date, drawn on its graphic (scripts/news-image.mjs).
    figure: z.object({ value: z.string().max(12), label: z.string().max(80) }).optional(),
    // Hero image, also the share image (og:image). 1200×630. Default: the
    // graphic made by scripts/news-image.mjs. Your own photo may replace it.
    image: z.object({ src: z.string(), alt: z.string(), credit: z.string().default('Graphic: Taiwan Talker') }).optional(),
    // Scene for the realistic AI picture made by the Worker (worker/images.ts) and its alt
    // text. When set, the picture at /img/news/<id>.jpg replaces `image` as hero and og:image;
    // `image` (the graphic) stays as its fallback. See NEWS.md.
    imagePrompt: z.string().optional(),
    imageAlt: z.string().optional(),
    // Set when the story is corrected or followed up.
    updated: z.coerce.date().optional(),
    live: z.boolean().default(true),
    // The media reports we read and combined. At least two different outlets.
    reports: z.array(
      z.object({
        outlet: z.string(),
        title: z.string(),
        url: z.string().url(),
        date: z.coerce.date(),
        lang: z.enum(['en', 'zh']),
      }),
    ).min(2),
    // Official notices behind the story (ministry press release, gazette, law).
    official: z.array(
      z.object({
        agency: z.string(),
        title: z.string(),
        url: z.string().url(),
        accessed: z.coerce.date(),
        note: z.string().optional(),
      }),
    ).default([]),
    // Slugs of existing answers a reader should read next.
    related: z.array(z.string()).default([]),
  }),
});

export const collections = { answers, news };
