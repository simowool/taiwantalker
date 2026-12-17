# Taiwan Talker

Astro 5 + Markdown, served by a Cloudflare Worker (static assets) with a small API:
reader messages are stored in D1, and `/review` is the editor's desk behind Cloudflare Access.
Every push to `main` deploys automatically through Workers Builds.

## Local development

1. `npm install`
2. `npm run dev` → http://localhost:4321 (site only; the form and /review don't run here)
3. Full stack: `npm run build && npx wrangler dev` → http://localhost:8787.
   Put `DEV_ACCESS_EMAIL=you@localhost` in `.dev.vars` to open `/review` locally
   (only works on localhost). Drafts need `GITHUB_TOKEN` in `.dev.vars` too.
4. `src/site.ts` holds site settings (Buttondown username, Analytics token, contact page path).

## Hosting (Cloudflare Worker + Workers Builds)

- `wrangler.jsonc` is the Worker config. The Worker answers `/api/*` and `/review*`; every other path is a static file from `dist/`.
- Workers Builds: build command `npm run build`, deploy command `npx wrangler deploy`, production branch `main`.
  Turn off builds for non-production branches, or the hourly `drafts` commits each trigger a build.
- Worker name `taiwantalker-site`. D1 database `taiwantalker` (binding `DB`, id in wrangler.jsonc). Tables: `messages`, `reviews`.
- Dashboard variables (Worker → Settings → Variables and Secrets; `keep_vars` keeps them across deploys):
  - `ACCESS_TEAM_DOMAIN` — e.g. `yourteam.cloudflareaccess.com`
  - `ACCESS_AUD` — the Access application's Audience (AUD) tag
  - `GITHUB_TOKEN` (secret) — fine-grained token, repository `simowool/taiwantalker` only, Contents: read and write
- Cloudflare Access application (Zero Trust → Access → Applications → Self-hosted) with two paths:
  `taiwantalker.com/review` and `taiwantalker.com/api/review`. Policy: allow your email.
  `/api/contact` must stay public. The Worker also checks the Access token itself and refuses `/review` without one.

## The review desk (`/review`)

- **稿件**: new articles on `drafts` that aren't on `main` yet, plus everything under "## Held back" in QUEUE.md.
  - 批准 records that you read it (stored in D1). The daily editor still checks and publishes it.
  - 暫緩 sets `live: false` on drafts and adds a line under "## Held back" in QUEUE.md.
  - 放行 sets `live: true` and removes the Held back line; the next daily editor run publishes it.
- **留言**: messages from `/contact`. Reply with Gmail (opens a pre-filled draft), then mark as replied.
  "加入題目隊列" adds the question to QUEUE.md on drafts, where the hourly writer picks it up.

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

## News (`/news`)

Policy news for foreigners in Taiwan, written by us from several Taiwanese media reports (English and Chinese) plus the official notice. House rules: `NEWS.md`. Files: `src/content/news/YYYY-MM-DD-slug.md`, schema in `src/content.config.ts`. `npm run check:news` checks them. A scheduled run researches and publishes new stories straight to `main` every two days. Feed: `/news/rss.xml`.

News images: every story gets a 1200×630 graphic (`node scripts/news-image.mjs <file>`), then a realistic AI illustration from its `imagePrompt` via the GitHub Action "News AI images" (`scripts/ai-image.mjs`, Cloudflare Workers AI). The Action needs repo variable `CF_ACCOUNT_ID` (4707cc4ff6c8ed60b674ff0c9fd3d894) and secret `CF_AI_TOKEN` (Cloudflare API token, permission Account › Workers AI › Read). Without them it skips and the graphic stays.

## Re-verifying an answer

Open every source, confirm the facts, then update `lastVerified` and each source's `accessed`. If something changed, fix the text and add a line at the bottom: `**Updated YYYY-MM-DD:** what changed.`

## Structure

```
src/site.ts                 site settings (name, operator, contact path, categories)
src/pages/contact.astro     contact form → POST /api/contact
worker/index.ts             Worker: static assets, /api/contact, /review
worker/text.ts              pure helpers for QUEUE.md and frontmatter edits (tested by scripts/test-worker-text.mjs)
wrangler.jsonc              Worker config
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
