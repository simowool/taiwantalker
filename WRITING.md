# Writing a Taiwan Talker answer

This file is the house standard. Scheduled writing runs follow it exactly, so every article reads like the rest of the site.

## Who we write for

An English-speaking foreigner who has just moved to Taiwan, or is about to: a Gold Card holder, a founder, an employee sent by their company. They searched a question and want an answer they can act on, from a source they can check.

## Non-negotiables

1. **Official sources only.** These include government sites (`.gov.tw`), laws on `law.moj.gov.tw`, ministry PDFs, and the Gold Card Office (`goldcard.nat.gov.tw`). News, blogs, forums, bank marketing pages and law-firm articles can give you leads, but never cite them. If a fact has only an unofficial source, leave it out or put it under "What we could not confirm".
2. **Every number, fee, deadline, date and rule carries a citation** `[n]`. The number is the source's 1-based position in the frontmatter `sources` list. No `[n]` may be higher than the number of sources.
3. **Open every source before citing it** (use WebFetch). Cite only what the page actually says. Where two official pages disagree, say so and give both figures.
4. **End with a "What we could not confirm" section.** Include it even if it has only one item. Be honest about gaps.
5. **No filler.** Don't write "generally", "it depends", "may vary", "consult a professional", "navigate", "seamless" or "crucial". If someone really should hire a professional, say what kind and why.
6. **Plain English with British spelling**: licence, centre, programme, organise. Use short sentences and the second person ("you").

## File

`src/content/answers/<slug>.md`. The slug is lowercase with hyphens, includes "taiwan" if it reads naturally, and stays under about 70 characters.

```yaml
---
question: "The reader's question, as they would type it?"
shortAnswer: "2–4 sentences. Answer first. Someone who reads only this can act."
description: "110–155 characters. The search-result snippet: the answer first, then what the page covers."
seoTitle: "Only if the question is over 65 characters: a version of 65 or fewer for search results."
category: company | visa | tax | banking | health | housing | family | life
published: YYYY-MM-DD          # today
lastVerified: YYYY-MM-DD       # today
live: true
sources:
  - agency: "Full agency name, parent ministry"
    title: "Page or document title"
    url: "https://..."
    accessed: YYYY-MM-DD
    note: "Optional. One line: what this source covers. Required if the page is Chinese-only."
related:
  - existing-slug-1        # 3 related answers that exist in src/content/answers
  - existing-slug-2
  - existing-slug-3
---
```

## Search title and snippet

- `description` is what Google shows under the link. Write it fresh, don't cut the short answer: lead with the answer ("Yes.", "No.", "Five years for most…"), then say what the page covers. 110–155 characters, British spelling, no "[n]" citations, no "Learn more" or "In this article".
- The page title is the question plus " — Taiwan Talker". If the question is over 65 characters, add `seoTitle`: the same question in 65 characters or fewer (aim for 60), with "Taiwan" and the key term (Gold Card, NHI, APRC, ARC) kept. The H1 still shows the full question.
- `npm run check:answers` fails if either is missing or the wrong length.

## Body structure

Write the body in this order:

1. **One or two plain sentences** that frame the answer. No heading.
2. **The core answer as a table or short list,** e.g. "Who qualifies", "What to bring" or "How many years for your route". Tables suit comparisons.
3. **"Step by step"**: numbered, one action per step, with fees and times where the source gives them.
4. **Situation sections** as needed, e.g. "If you have just arrived" or "Gold Card holders: what to watch".
5. **"Common mistakes"**: 3 to 5 bullets, each tied to a cited rule.
6. **"What we could not confirm"**.

Use `##` for section headings and never `#`, because the page already shows the question as its H1. Keep the article to roughly 500 to 900 words. Link to other answers inline as `[text](/answers/<slug>)`.

## After writing

- Add your new slug to the `related` list of 1 or 2 existing answers in the same area. Put it first.
- Run `npm run check:answers` and `npm run build`. Both must pass.
- Remove `dist` and `.astro` before committing.
