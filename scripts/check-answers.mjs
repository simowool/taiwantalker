// Checks every answer against the house rules in WRITING.md.
// Usage: node scripts/check-answers.mjs [file ...]   (default: all answers)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const DIR = 'src/content/answers';
const all = readdirSync(DIR).filter((f) => f.endsWith('.md'));
const slugs = new Set(all.map((f) => basename(f, '.md')));
const files = process.argv.slice(2).length ? process.argv.slice(2) : all.map((f) => join(DIR, f));
const BANNED = /\b(generally|it depends|may vary|consult a professional|navigate|seamless|crucial)\b/i;
let failed = 0;

for (const file of files) {
  if (!existsSync(file)) continue;
  const text = readFileSync(file, 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const errs = [];
  if (!m) { console.log(`✗ ${file}: no frontmatter`); failed++; continue; }
  const [, fm, body] = m;
  const sources = (fm.match(/^  - agency:/gm) || []).length;
  const urls = [...fm.matchAll(/^\s+url:\s*"?([^"\n]+)"?/gm)].map((x) => x[1]);
  if (sources === 0) errs.push('no sources');
  if (urls.length !== sources) errs.push(`sources (${sources}) and urls (${urls.length}) differ`);
  for (const u of urls) if (!/^https:\/\//.test(u)) errs.push(`source url not https: ${u}`);
  const cites = [...body.matchAll(/\[(\d+)\](?!\()/g)].map((x) => +x[1]);
  for (const n of cites) if (n < 1 || n > sources) errs.push(`citation [${n}] but only ${sources} sources`);
  for (let i = 1; i <= sources; i++) if (!cites.includes(i)) errs.push(`source ${i} is never cited`);
  if (!/^## What we could not confirm/m.test(body)) errs.push('missing "## What we could not confirm"');
  if (/^# /m.test(body)) errs.push('body uses a level-1 heading');
  const related = [...(fm.match(/^related:\n((?:  - .+\n?)*)/m)?.[1] ?? '').matchAll(/  - (\S+)/g)].map((x) => x[1]);
  for (const r of related) if (!slugs.has(r)) errs.push(`related slug not found: ${r}`);
  for (const l of body.matchAll(/\]\(\/answers\/([^)#]+)\)/g)) if (!slugs.has(l[1])) errs.push(`broken link /answers/${l[1]}`);
  const banned = body.match(BANNED); if (banned) errs.push(`filler word: "${banned[0]}"`);
  for (const k of ['question:', 'shortAnswer:', 'category:', 'published:', 'lastVerified:']) if (!fm.includes(k)) errs.push(`missing ${k}`);
  // Search-result title and snippet (see WRITING.md, "Search title and snippet").
  const q = fm.match(/^question:\s*"?(.*?)"?$/m)?.[1] ?? '';
  const seoTitle = fm.match(/^seoTitle:\s*"?(.*?)"?$/m)?.[1];
  const desc = fm.match(/^description:\s*"?(.*?)"?$/m)?.[1];
  if (!desc) errs.push('missing description: (110–155 characters, for search results)');
  else if (desc.length < 110 || desc.length > 155) errs.push(`description is ${desc.length} characters; keep it 110–155`);
  if (q.length > 65 && !seoTitle) errs.push(`question is ${q.length} characters; add seoTitle: (65 or fewer)`);
  if (seoTitle && seoTitle.length > 65) errs.push(`seoTitle is ${seoTitle.length} characters; keep it 65 or fewer`);
  if (errs.length) { failed++; console.log(`✗ ${file}\n  - ${errs.join('\n  - ')}`); }
  else console.log(`✓ ${file}`);
}
process.exit(failed ? 1 : 0);
