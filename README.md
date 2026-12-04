# Taiwan Talker

Static site: Astro 5 + Markdown. No database, no CMS, no server. Hosted free on Cloudflare Pages.

## First-time setup (once)

1. `npm install`
2. `npm run dev` → open http://localhost:4321
3. Edit `src/site.ts`:
   - `contactEmail`
   - `buttondownUsername` (after you create a free account at buttondown.com) — leave empty to hide the subscribe form
   - `cloudflareAnalyticsToken` (Cloudflare dashboard → Analytics & Logs → Web Analytics → Add a site) — leave empty to disable

## Deploy to Cloudflare Pages (once)

1. Push this folder to a GitHub repo.
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick the repo.
3. Build settings: Framework preset **Astro**, build command `npm run build`, output directory `dist`.
4. After the first deploy, Custom domains → add `taiwantalker.com` and `www.taiwantalker.com` (DNS must already be on Cloudflare).
5. Every later `git push` to `main` redeploys automatically.

Then: Google Search Console and Bing Webmaster → add the domain → submit `https://taiwantalker.com/sitemap-index.xml`.

## Writing an answer

1. Copy `src/content/answers/how-to-open-a-company-in-taiwan-as-a-foreigner.md` to a new file. The filename is the URL slug: `src/content/answers/my-question.md` → `/answers/my-question`.
2. Fill the frontmatter. Every field is required except `related` and `note`.
   - `question` — the reader's own words. Becomes the H1 and the page title.
   - `shortAnswer` — 2–3 sentences, answer first. Used in the index, meta description and FAQ schema.
   - `sources` — official sources only. `accessed` = the day you opened it.
   - `lastVerified` — the day you last confirmed every fact against the sources. Pages older than 6 months show a warning automatically.
   - `live: false` keeps the page out of the index, sitemap, RSS and search engines while drafting. Set `true` to publish.
3. Optional photo at the top of the page: drop the file in `public/images/` and add to the frontmatter:
   ```yaml
   image:
     src: /images/moea-counter.jpg
     alt: Counter at the MOEA company registration office, Taipei
     credit: Photo: Taiwan Talker
   ```
   Use your own photos of real places (offices, counters, forms, streets). No stock photos. Keep files under 300 KB (resize to ~1600px wide).
4. Keep the four body sections in order: What you need · Step by step · Common mistakes · Costs and timing.
5. `npm run build` must pass. The schema rejects missing fields and bad URLs.

## Re-verifying an answer

Open every source, confirm the facts, then update `lastVerified` and each source's `accessed`. If something changed, fix the text and add a line at the bottom: `**Updated YYYY-MM-DD:** what changed.`

## Structure

```
src/site.ts                 site settings (name, operator, email, categories)
src/content.config.ts       answer schema (validated at build)
src/content/answers/*.md    the answers
src/layouts/Base.astro      head, nav, footer, subscribe form, analytics
src/pages/index.astro       home: answers grouped by category
src/pages/answers/[slug]    answer page + FAQPage/Article JSON-LD
src/pages/about.astro       about, verification policy, corrections
src/pages/rss.xml.ts        RSS feed
public/robots.txt           allows all crawlers incl. AI
public/llms.txt             guidance for AI crawlers
```

## Structure at scale

- URLs stay flat: every answer lives at `/answers/<slug>` and never moves.
- Each category gets a hub at `/topics/<category>` (built automatically once it has a live answer). Intros live in `CATEGORY_INTROS` in `src/site.ts`.
- Optional `topic:` in frontmatter (e.g. `topic: "Gold Card"`). Once a category has 12+ answers, its hub splits into sub-groups by topic.
- Search is Pagefind, built after Astro (`npm run build` runs both). Only article bodies are indexed. Local search works with `npm run build && npm run preview`, not in `npm run dev`.
- Breadcrumbs (Home › Section) appear on hubs and answers, with BreadcrumbList schema.
