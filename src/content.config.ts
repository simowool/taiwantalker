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

export const collections = { answers };
