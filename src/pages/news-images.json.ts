// List of news pictures for the Worker (worker/images.ts): { id: { prompt, published } }.
import { getCollection } from 'astro:content';

export async function GET() {
  const items = await getCollection('news', (n) => n.data.live && !!n.data.imagePrompt);
  const out = Object.fromEntries(items.map((n) => [n.id, { prompt: n.data.imagePrompt, published: n.data.published.toISOString().slice(0, 10) }]));
  return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json' } });
}
