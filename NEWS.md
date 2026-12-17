# Writing a Taiwan Talker news story

House standard for `/news`. The scheduled news run follows it exactly. Answers (`WRITING.md`) explain a rule; news stories report that a rule has changed, been decided, been proposed or is being argued about.

## What counts as news here

Policy and rule changes that affect **foreigners living in Taiwan or planning to move**: visas, residence (ARC, APRC, Gold Card), work permits and migrant work, tax, labour insurance and pensions, NHI, banking and payments, housing, schooling, driving, ID and app sign-ups, entry rules. Include proposals and official debates once a minister, ministry or the Legislative Yuan has taken a concrete step (draft rule, bill, stated timetable).

Leave out: crime stories, festivals and human-interest pieces, party politics, cross-strait or military news, and anything that changes nothing for a foreign resident.

## Where to look

Lead with Taiwan's main newsrooms, in both languages:

- **English:** Focus Taiwan (CNA), Taipei Times, Taiwan News, RTI English, ICRT News, Storm Media English (world.storm.mg), The News Lens International, CommonWealth Magazine English.
- **Chinese:** 中央社 (cna.com.tw), 聯合報 / 經濟日報 (udn.com, money.udn.com), 自由時報 (ltn.com.tw), 中國時報 / 工商時報 (chinatimes.com, ctee.com.tw), 公視新聞網 (news.pts.org.tw), 風傳媒 (storm.mg), 天下雜誌, 遠見雜誌 (gvm.com.tw), 商業周刊, 報導者, 關鍵評論網.
- **Official (to check against, and cite):** 移民署 NIA (immigration.gov.tw), 勞動部 MOL and 勞動力發展署 WDA, 國發會 NDC and foreigntalentact.ndc.gov.tw, 財政部 / 關務署 / 國稅局, 健保署 NHIA, 外交部領事事務局 BOCA, 行政院 ey.gov.tw, 全國法規資料庫 law.moj.gov.tw, 行政院公報 gazette.nat.gov.tw.

Content farms, aggregators, forums, PR wires and law-firm or agency marketing pages are leads only. Never list them as reports.

## Non-negotiables

1. **Never copy.** Read every report in full, then close it and write the story yourself. No sentence, headline or paragraph structure from any source. Quotes: at most one short quote (under 15 words) per story, only when the exact words matter, with who said it. Do not translate a Chinese article line by line: combine what several reports say and explain it.
2. **At least two different outlets**, ideally one English and one Chinese. Where they differ (numbers, dates, who is covered), say so or go with the official notice.
3. **Check the official source** wherever one exists (press release, draft rule notice, gazette, law). Facts from it win over press reports. If you could not find one, say so under "What we don't know yet".
4. **Open every link before listing it.** List only what you actually read.
5. **Stage is honest.** `in-force` only if it already applies; `announced` = decided with a start date; `proposed` = draft rule or bill; `discussion` = a minister or ministry has said they will act but nothing is drafted.
6. **Neutral.** Report what each side says; no opinion on whether a policy is good. No hype, no advice beyond what the rule requires you to do.
7. **Plain English, British spelling**, short sentences, second person for what readers should do. Same banned filler words as `WRITING.md`.

## File

`src/content/news/<YYYY-MM-DD>-<slug>.md` (date = publication date in Asia/Taipei; slug lowercase with hyphens, under about 60 characters).

```yaml
---
title: "Our own headline: what changed, for whom"
summary: "2–3 sentences. What changed, who is affected, from when. Someone who reads only this knows whether it matters to them."
description: "110–155 characters for search results. Lead with the change."
seoTitle: "Only if the title is over 65 characters."
category: company | visa | tax | banking | health | housing | family | life
stage: in-force | announced | proposed | discussion
effective: YYYY-MM-DD          # optional: when the rule applies
published: YYYY-MM-DD          # today, Asia/Taipei
figure:                         # the story's one key number or date, drawn on its graphic
  value: "3 Dec"                # 12 characters or fewer: "3 Dec", "NT$30,900", "1 month", "183 days"
  label: "EZ WAY starts NHI card checks for ARC holders"   # what the figure means, under ~60 characters
image:
  src: /images/news/<file name without .md>.png
  alt: "Graphic: <the figure and what it means>, beside an outline of Taiwan"
imagePrompt: "A believable everyday scene in Taiwan that shows the topic (see Hero image)"
imageAlt: "AI-generated image: what the scene shows"
live: true
reports:                        # 2 or more, every report you read and used
  - outlet: "Focus Taiwan (CNA)"
    title: "The outlet's headline, as published"
    url: "https://..."
    date: YYYY-MM-DD
    lang: en                    # en | zh
official:                       # 0 or more
  - agency: "Customs Administration, Ministry of Finance"
    title: "Notice title"
    url: "https://..."
    accessed: YYYY-MM-DD
    note: "Required if Chinese-only: one line in English saying what it is."
related:                        # 0–3 existing answer slugs
  - existing-answer-slug
---
```

## Hero image (also the share image)

Every story has a 1200×630 image. It is the hero on the story page, the lead image on `/news` when the story is the newest, and the `og:image` for social media and search.

- Run `node scripts/news-image.mjs src/content/news/<file>.md`. It draws the graphic from `title`, `category`, `stage` and `figure` into `public/images/news/<file>.png`, on the section's colour. Re-run it if you change any of those fields.
- Pick a `figure` a reader would remember: the start date, the amount, the number of people affected, the deadline. It must appear in the story. Without `figure`, the graphic shows the headline instead.
- **Realistic AI picture (default hero).** Also write `imagePrompt:` and `imageAlt:` (starting "AI-generated image: …"). The Worker (`worker/images.ts`) makes the picture with Workers AI (FLUX.2 klein) the first time it is requested, keeps it in KV and serves it at `/img/news/<file>.jpg`; it becomes the hero and `og:image`. Nothing else to do. Changing `imagePrompt` makes a new picture. If Workers AI fails, the graphic is shown instead.
- `imagePrompt` is one or two sentences describing a concrete, realistic scene taken from the story itself: who (ordinary people, never the real people named), where (the actual city or kind of place in Taiwan), and what is happening. Pictures must match the story, not be generic.
- Prompt rules: show a typical scene (a counter, a desk, a street, a home), never the news event itself as if it were a real photo; no real or identifiable people (no officials, politicians, celebrities), no named buildings presented as the place it happened, no documents, ID cards or screens with readable text, no logos, flags or brand names; nothing that could embarrass a nationality or group. The site labels every AI picture "AI-generated image" and captions it "AI-generated image, not a photo of the event".
- Never use news agency photos or stock photos. Sam's own photo may replace the AI picture: put it in `public/images/news/`, point `image:` at it with `credit: "Photo: Taiwan Talker"`, and remove `imagePrompt`.

## Body

About 300–600 words, `##` headings only:

1. **One or two opening sentences** with the news. No heading.
2. **`## What changes`** (or `## What was announced` / `## What is proposed`): the substance, as a short list or table where items share attributes.
3. **`## Who is affected`**: which foreigners (ARC holders, Gold Card holders, students, employers of migrant workers, …) and who is not.
4. **`## What you can do now`** when readers must or can act: numbered steps with the official links. Leave it out if there is nothing to do.
5. Optional **`## Background`** or **`## What each side says`** for debates.
6. **`## What we don't know yet`**: open questions, missing official notice, dates not set. Always include it.

Attribute in the text ("the Customs Administration said", "according to CNA"). Link to our answers inline as `[text](/answers/<slug>)`.

## Updates and corrections

If a story moves on (a proposal is adopted, a date is set), update the existing story when it is under a month old: fix the text, change `stage`, set `updated:`, and add a line at the end: `**Updated YYYY-MM-DD:** what changed.` Otherwise write a new story and link the old one.

## After writing

Make the image, then `npm run check:news` and `npm run build` must pass. Remove `dist` and `.astro` before committing.
