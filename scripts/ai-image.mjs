// Makes a realistic AI illustration for news stories that have an `imagePrompt:`
// and no AI image yet, using Cloudflare Workers AI. Runs in the GitHub Action
// .github/workflows/news-images.yml after a push to main; can also run locally.
//
// Needs env CF_ACCOUNT_ID and CF_AI_TOKEN (a Cloudflare API token with Workers AI permission).
// Writes public/images/news/<id>.jpg and updates the story's `image:` block
// (src → .jpg, ai: true, AI credit). The graphic .png stays as a fallback file.
//
// Usage: node scripts/ai-image.mjs [file ...]   (default: every story that needs one)
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';

const { CF_ACCOUNT_ID, CF_AI_TOKEN } = process.env;
if (!CF_ACCOUNT_ID || !CF_AI_TOKEN) { console.log('CF_ACCOUNT_ID / CF_AI_TOKEN not set; skipping AI images.'); process.exit(0); }

const DIR = 'src/content/news';
const OUT = 'public/images/news';
const CREDIT = 'AI-generated illustration, not a photo of the event';
// House style added to every prompt (see NEWS.md, "Hero image").
const STYLE = 'Realistic editorial photograph for a news magazine, natural light, 35mm lens, true-to-life colours, believable everyday detail, set in Taiwan. No readable text, no letters, no logos, no flags, no watermarks, no identifiable real people.';
const MODELS = [
  ['@cf/leonardo/lucid-origin', (p) => ({ prompt: p, width: 1216, height: 640, num_steps: 30, guidance: 4.5 })],
  ['@cf/black-forest-labs/flux-1-schnell', (p) => ({ prompt: p, steps: 8 })],
];

async function generate(prompt) {
  for (const [model, body] of MODELS) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/${model}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CF_AI_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body(`${prompt}. ${STYLE}`)),
    });
    const json = await res.json().catch(() => null);
    const b64 = json?.result?.image;
    if (res.ok && b64) return { model, bytes: Buffer.from(b64, 'base64') };
    console.log(`  ${model} failed: HTTP ${res.status} ${JSON.stringify(json?.errors ?? '').slice(0, 200)}`);
  }
  return null;
}

const files = process.argv.slice(2).length ? process.argv.slice(2)
  : readdirSync(DIR).filter((f) => f.endsWith('.md')).map((f) => join(DIR, f));
mkdirSync(OUT, { recursive: true });
let made = 0;
for (const file of files) {
  let text = readFileSync(file, 'utf8');
  const fm = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const prompt = fm.match(/^imagePrompt:\s*"?(.*?)"?\s*$/m)?.[1];
  if (!prompt) continue;
  if (/^\s+ai:\s*true/m.test(fm)) continue; // already has its AI image
  const id = basename(file, '.md');
  console.log(`→ ${id}`);
  const img = await generate(prompt);
  if (!img) { process.exitCode = 1; continue; }
  const src = `/images/news/${id}.jpg`;
  writeFileSync(join(OUT, `${id}.jpg`), img.bytes);
  const alt = fm.match(/^imageAlt:\s*"?(.*?)"?\s*$/m)?.[1] ?? `AI-generated illustration: ${prompt}`;
  const block = `image:\n  src: ${src}\n  alt: ${JSON.stringify(alt)}\n  credit: ${JSON.stringify(CREDIT)}\n  ai: true\n`;
  const newFm = /^image:\n(?:[ \t]+.*\n?)*/m.test(fm + '\n')
    ? (fm + '\n').replace(/^image:\n(?:[ \t]+.*\n?)*/m, block).replace(/\n$/, '')
    : `${fm}\n${block.replace(/\n$/, '')}`;
  text = text.replace(fm, newFm);
  writeFileSync(file, text);
  console.log(`  ✓ ${src} (${Math.round(img.bytes.length / 1024)} KB, ${img.model})`);
  made++;
}
console.log(`${made} AI image(s) made.`);
