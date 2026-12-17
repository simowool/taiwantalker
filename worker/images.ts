// News hero / share pictures: GET /img/news/<id>.jpg
//
// Same approach as Canada Study Today: each news story with an `imagePrompt:` gets one
// realistic picture, made once with Workers AI (binding AI) and kept in KV (binding IMG).
// It is the story's hero image on the site and its og:image.
//
// - /news-images.json (built by Astro from the stories) lists each live story id with its
//   prompt. Only ids in that list can get a picture.
// - A picture is made on the first request, or by the cron trigger (wrangler.jsonc),
//   whichever comes first. A changed prompt makes a new picture.
// - Until a picture exists (or if Workers AI fails), the request is sent to the story's
//   generated graphic, /images/news/<id>.png, so pages and shares never break.

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
// House style added to every prompt (NEWS.md, "Hero image").
const STYLE =
  'Realistic editorial news photograph, natural light, 35mm lens, true-to-life colours, believable everyday detail, Taiwan. ' +
  'No readable text, no letters, no logos, no flags, no watermarks, no famous or identifiable real people.';

export interface ImageEnv {
  ASSETS: Fetcher;
  AI: Ai;
  IMG: KVNamespace;
}

type Manifest = Record<string, { prompt: string; published: string }>;

async function manifest(env: ImageEnv): Promise<Manifest> {
  const r = await env.ASSETS.fetch('https://assets.local/news-images.json');
  if (!r.ok) return {};
  return r.json();
}

const key = (id: string) => `news/${id}`;

async function generate(env: ImageEnv, id: string, prompt: string) {
  const form = new FormData();
  form.append('prompt', `${prompt}. ${STYLE}`);
  form.append('width', '1216');
  form.append('height', '640');
  const fr = new Response(form);
  const out = (await env.AI.run(MODEL as any, {
    multipart: { body: fr.body, contentType: fr.headers.get('content-type') },
  } as any)) as { image?: string; result?: { image?: string } };
  const b64 = out?.image || out?.result?.image;
  if (!b64) throw new Error('no image returned');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const type = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0x52 ? 'image/webp' : 'image/jpeg';
  await env.IMG.put(key(id), bytes, { metadata: { prompt, type, made: new Date().toISOString() } });
  return { bytes, type };
}

const send = (bytes: ArrayBuffer | Uint8Array, type: string) =>
  new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'public, max-age=86400, stale-while-revalidate=604800' } });

const fallback = (req: Request, id: string) =>
  new Response(null, { status: 302, headers: { location: new URL(`/images/news/${id}.png`, req.url).toString(), 'cache-control': 'no-store' } });

export async function newsImage(req: Request, env: ImageEnv): Promise<Response> {
  const m = new URL(req.url).pathname.match(/^\/img\/news\/([a-z0-9-]{1,140})\.jpg$/);
  if (!m || !['GET', 'HEAD'].includes(req.method)) return new Response('Not found', { status: 404 });
  const id = m[1];
  const [hit, list] = await Promise.all([env.IMG.getWithMetadata<{ prompt: string; type: string }>(key(id), 'arrayBuffer'), manifest(env)]);
  const item = list[id];
  if (hit.value && (!item || hit.metadata?.prompt === item.prompt)) return send(hit.value, hit.metadata?.type || 'image/jpeg');
  if (!item) return new Response('Not found', { status: 404 });
  try {
    const { bytes, type } = await generate(env, id, item.prompt);
    return send(bytes, type);
  } catch (e) {
    console.log('image failed', id, (e as Error).message);
    return fallback(req, id);
  }
}

// Cron: make any missing or out-of-date picture.
export async function fillImages(env: ImageEnv): Promise<void> {
  const list = Object.entries(await manifest(env)).sort((a, b) => b[1].published.localeCompare(a[1].published));
  for (const [id, item] of list) {
    const { metadata } = await env.IMG.getWithMetadata<{ prompt: string }>(key(id), 'stream');
    if (metadata?.prompt === item.prompt) continue;
    try { await generate(env, id, item.prompt); } catch (e) { console.log('image failed', id, (e as Error).message); }
  }
}
