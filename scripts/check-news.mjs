// Checks every news story against the house rules in NEWS.md.
// Usage: node scripts/check-news.mjs [file ...]   (default: all stories)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const DIR = 'src/content/news';
const ANSWERS = new Set(readdirSync('src/content/answers').filter((f) => f.endsWith('.md')).map((f) => basename(f, '.md')));
const all = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.md')) : [];
const files = process.argv.slice(2).length ? process.argv.slice(2) : all.map((f) => join(DIR, f));
const BANNED = /\b(generally|it depends|may vary|consult a professional|navigate|seamless|crucial)\b/i;
let failed = 0;

const field = (fm, k) => fm.match(new RegExp(`^${k}:\\s*"?(.*?)"?\\s*$`, 'm'))?.[1];

for (const file of files) {
  if (!existsSync(file)) continue;
  const text = readFileSync(file, 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const errs = [];
  if (!m) { console.log(`✗ ${file}: no frontmatter`); failed++; continue; }
  const [, fm, body] = m;

  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(basename(file))) errs.push('file name must be YYYY-MM-DD-slug.md');
  for (const k of ['title', 'summary', 'description', 'category', 'stage', 'published']) if (!field(fm, k)) errs.push(`missing ${k}:`);

  const title = field(fm, 'title') ?? '';
  const seoTitle = field(fm, 'seoTitle');
  const desc = field(fm, 'description') ?? '';
  if (desc && (desc.length < 110 || desc.length > 155)) errs.push(`description is ${desc.length} characters; keep it 110–155`);
  if (title.length > 65 && !seoTitle) errs.push(`title is ${title.length} characters; add seoTitle: (65 or fewer)`);
  if (seoTitle && seoTitle.length > 65) errs.push(`seoTitle is ${seoTitle.length} characters; keep it 65 or fewer`);

  // reports: at least two, from at least two different outlets
  const reportsBlock = fm.match(/^reports:\n((?:[ \t]+.*\n?)*)/m)?.[1] ?? '';
  const outlets = [...reportsBlock.matchAll(/^\s+- outlet:\s*"?(.*?)"?\s*$/gm)].map((x) => x[1].toLowerCase().replace(/\s*\(.*\)$/, '').trim());
  if (outlets.length < 2) errs.push(`only ${outlets.length} report(s); need at least 2`);
  if (new Set(outlets).size < 2) errs.push('reports must come from at least 2 different outlets');
  for (const u of fm.matchAll(/^\s+url:\s*"?([^"\n]+)"?/gm)) if (!/^https?:\/\//.test(u[1])) errs.push(`bad url: ${u[1]}`);

  // hero / share image
  const img = fm.match(/^image:\n\s+src:\s*"?([^"\n]+)"?/m)?.[1];
  if (!img) errs.push('missing image: (run node scripts/news-image.mjs <file>)');
  else if (!existsSync(join('public', img))) errs.push(`image file not found: public${img}`);
  if (!/^image:\n(?:\s+.*\n)*?\s+alt:\s*\S/m.test(fm)) errs.push('image needs alt:');
  if (!field(fm, 'imagePrompt')) errs.push('missing imagePrompt: (scene for the AI illustration, see NEWS.md)');
  if (!field(fm, 'imageAlt')) errs.push('missing imageAlt:');

  // body
  if (/^# /m.test(body)) errs.push('body uses a level-1 heading');
  if (!/^## What we don't know yet/m.test(body)) errs.push('missing "## What we don\'t know yet"');
  if (!/^## Who is affected/m.test(body)) errs.push('missing "## Who is affected"');
  const words = body.replace(/[#*|`>\-[\]()]/g, ' ').split(/\s+/).filter(Boolean).length;
  if (words < 200 || words > 800) errs.push(`body is ${words} words; aim for 300–600`);
  const banned = body.match(BANNED); if (banned) errs.push(`filler word: "${banned[0]}"`);
  const quotes = [...body.matchAll(/[“"]([^”"]{3,})[”"]/g)].map((x) => x[1]);
  for (const q of quotes) if (q.split(/\s+/).length >= 15) errs.push(`quote of ${q.split(/\s+/).length} words; keep quotes under 15 words`);
  if (quotes.length > 2) errs.push(`${quotes.length} quotes; use at most one or two short ones`);

  // links to answers
  const related = [...(fm.match(/^related:\n((?:  - .+\n?)*)/m)?.[1] ?? '').matchAll(/  - (\S+)/g)].map((x) => x[1]);
  for (const r of related) if (!ANSWERS.has(r)) errs.push(`related slug not found: ${r}`);
  for (const l of body.matchAll(/\]\(\/answers\/([^)#]+)\)/g)) if (!ANSWERS.has(l[1])) errs.push(`broken link /answers/${l[1]}`);

  if (errs.length) { failed++; console.log(`✗ ${file}\n  - ${errs.join('\n  - ')}`); }
  else console.log(`✓ ${file}`);
}
process.exit(failed ? 1 : 0);
