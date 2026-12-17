// Taiwan Talker Worker.
// - Serves the static Astro site from ./dist (Workers static assets).
// - POST /api/contact: stores reader messages in D1 (replaces the old email address).
// - /review and /api/review/*: the editor's review desk, behind Cloudflare Access.
//   Drafts are read from and written to the `drafts` branch on GitHub.
// - GET /img/news/<id>.jpg: realistic AI picture for a news story (worker/images.ts).

import { marked } from 'marked';
import {
  CATEGORIES, SLUG_RE, taipeiDate, oneLine, splitFrontmatter, fmField, fmSources,
  setLive, heldBack, addHeldBack, removeHeldBack, addQueueTopic, openTopics,
} from './text';
import { newsImage, fillImages } from './images';

interface Env {
  ASSETS: Fetcher;
  AI: Ai; // Workers AI, for news pictures
  IMG: KVNamespace; // keeps the news pictures
  DB: D1Database;
  GITHUB_REPO: string; // "simowool/taiwantalker"
  GITHUB_TOKEN: string; // secret: fine-grained token, Contents read/write on this repo only
  ACCESS_TEAM_DOMAIN: string; // e.g. "yourteam.cloudflareaccess.com"
  ACCESS_AUD: string; // Application Audience (AUD) tag of the Access application
  ADMIN_EMAILS?: string; // optional comma-separated allow-list, checked after Access
  DEV_ACCESS_EMAIL?: string; // local `wrangler dev` only; ignored unless host is localhost
}

const DRAFTS = 'drafts';
const MAIN = 'main';
const ANSWERS = 'src/content/answers/';
const KINDS: Record<string, string> = { question: 'Question', correction: 'Correction', other: 'Other' };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p.startsWith('/img/news/')) return newsImage(req, env);

    if (p === '/api/contact') {
      if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      return contact(req, env, url);
    }

    if (p === '/review' || p.startsWith('/review/') || p.startsWith('/api/review/')) {
      const who = await verifyAccess(req, env, url);
      if (!who) return new Response('Forbidden. Sign in through Cloudflare Access.', { status: 403 });
      if (req.method === 'POST') {
        const origin = req.headers.get('origin');
        if (origin && origin !== url.origin) return new Response('Bad origin', { status: 403 });
      }
      try {
        return await review(req, env, url, who);
      } catch (e) {
        return page('Error', `<p class="err">${esc(String((e as Error).message ?? e))}</p><p><a href="/review">Back</a></p>`, 500);
      }
    }

    if (p.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(req);
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(fillImages(env));
  },
} satisfies ExportedHandler<Env>;

/* ------------------------------------------------------------------ D1 */

let schemaReady = false;
async function ensureSchema(db: D1Database) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      kind TEXT NOT NULL,
      name TEXT,
      email TEXT NOT NULL,
      page TEXT,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      ip_hash TEXT,
      handled_by TEXT,
      handled_at TEXT
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS messages_status ON messages(status, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS messages_ip ON messages(ip_hash, created_at)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS reviews (
      slug TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      note TEXT,
      by TEXT,
      at TEXT NOT NULL
    )`),
  ]);
  schemaReady = true;
}

/* ------------------------------------------------------------- contact */

async function contact(req: Request, env: Env, url: URL): Promise<Response> {
  const back = (q: string) => Response.redirect(new URL(`/contact?${q}`, url.origin).href, 303);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return back('error=form');
  }
  const get = (k: string) => String(form.get(k) ?? '').trim();

  // Honeypot: real people never fill this hidden field.
  if (get('website')) return back('sent=1');

  const kind = KINDS[get('kind')] ? get('kind') : 'other';
  const name = oneLine(get('name'), 100);
  const email = oneLine(get('email'), 200);
  const pagePath = oneLine(get('page'), 300);
  const body = get('message').slice(0, 5000);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return back('error=email');
  if (body.length < 10) return back('error=message');

  await ensureSchema(env.DB);
  const ip = req.headers.get('cf-connecting-ip') ?? '';
  const ipHash = ip ? await sha256(`tt:${ip}`) : null;
  const now = new Date().toISOString();

  if (ipHash) {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE ip_hash = ? AND created_at > ?')
      .bind(ipHash, since).first<{ n: number }>();
    if ((row?.n ?? 0) >= 5) return back('error=rate');
  }

  await env.DB.prepare(
    'INSERT INTO messages (created_at, kind, name, email, page, body, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(now, kind, name || null, email, pagePath || null, body, ipHash).run();

  return back('sent=1');
}

/* -------------------------------------------------------------- access */

let certCache: { at: number; keys: JsonWebKey[] & { kid?: string }[] } | null = null;

async function verifyAccess(req: Request, env: Env, url: URL): Promise<string | null> {
  if (env.DEV_ACCESS_EMAIL && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) {
    return env.DEV_ACCESS_EMAIL;
  }
  const token = req.headers.get('cf-access-jwt-assertion');
  const team = (env.ACCESS_TEAM_DOMAIN ?? '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!token || !team || !env.ACCESS_AUD) return null; // fail closed

  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header: { kid?: string; alg?: string };
  let payload: { aud?: string | string[]; exp?: number; nbf?: number; iss?: string; email?: string };
  try {
    header = JSON.parse(b64urlText(parts[0]));
    payload = JSON.parse(b64urlText(parts[1]));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256') return null;

  if (!certCache || Date.now() - certCache.at > 3600_000) {
    const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
    if (!r.ok) return null;
    const j = (await r.json()) as { keys: any[] };
    certCache = { at: Date.now(), keys: j.keys };
  }
  const jwk = certCache.keys.find((k: any) => k.kid === header.kid);
  if (!jwk) {
    certCache = null; // keys may have rotated; refetch next time
    return null;
  }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) return null;

  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (!payload.exp || payload.exp < now) return null;
  if (payload.nbf && payload.nbf > now + 60) return null;
  if (payload.iss !== `https://${team}`) return null;
  const email = (payload.email ?? '').toLowerCase();
  if (!email) return null;

  const allow = (env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.includes(email)) return null;
  return email;
}

/* -------------------------------------------------------------- github */

async function gh(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  if (!env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN secret is not set on the Worker.');
  return fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'taiwantalker-review',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

async function getFile(env: Env, path: string, ref = DRAFTS): Promise<{ text: string; sha: string } | null> {
  const r = await gh(env, `/contents/${encodePath(path)}?ref=${ref}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub read ${path}: ${r.status} ${await r.text()}`);
  const j = (await r.json()) as { content: string; sha: string };
  return { text: fromB64(j.content), sha: j.sha };
}

/** Read-modify-write a file on drafts; retries once if someone committed in between. */
async function editFile(env: Env, path: string, who: string, message: string, change: (text: string) => string | null) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const f = await getFile(env, path);
    if (!f) throw new Error(`${path} is not on the drafts branch.`);
    const next = change(f.text);
    if (next === null) throw new Error(`Could not apply the change to ${path}.`);
    if (next === f.text) return;
    const r = await gh(env, `/contents/${encodePath(path)}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `${message}\n\nVia the review desk by ${who}`,
        content: toB64(next),
        sha: f.sha,
        branch: DRAFTS,
        author: { name: 'Simon Wu', email: 'chihangwu@gmail.com' },
      }),
    });
    if (r.ok) return;
    if (r.status !== 409 || attempt === 1) throw new Error(`GitHub write ${path}: ${r.status} ${await r.text()}`);
  }
}

async function pendingDrafts(env: Env): Promise<string[]> {
  const r = await gh(env, `/compare/${MAIN}...${DRAFTS}?per_page=100`);
  if (!r.ok) throw new Error(`GitHub compare: ${r.status} ${await r.text()}`);
  const j = (await r.json()) as { files?: { filename: string; status: string }[] };
  return (j.files ?? [])
    .filter((f) => f.status === 'added' && f.filename.startsWith(ANSWERS) && f.filename.endsWith('.md'))
    .map((f) => f.filename.slice(ANSWERS.length, -3));
}

/* -------------------------------------------------------------- review */

async function review(req: Request, env: Env, url: URL, who: string): Promise<Response> {
  await ensureSchema(env.DB);
  const p = url.pathname;
  const back = (to: string) => Response.redirect(new URL(to, url.origin).href, 303);

  // ---- actions
  if (req.method === 'POST') {
    const form = await req.formData();
    const get = (k: string) => String(form.get(k) ?? '').trim();
    const today = taipeiDate();

    let m = p.match(/^\/api\/review\/article\/([a-z0-9-]+)\/(approve|hold|release)$/);
    if (m && SLUG_RE.test(m[1])) {
      const [, slug, action] = m;
      const file = `${ANSWERS}${slug}.md`;
      if (action === 'approve') {
        await env.DB.prepare('INSERT OR REPLACE INTO reviews (slug, status, note, by, at) VALUES (?, ?, ?, ?, ?)')
          .bind(slug, 'approved', oneLine(get('note'), 500) || null, who, new Date().toISOString()).run();
      } else if (action === 'hold') {
        const reason = oneLine(get('reason'), 300);
        if (!reason) return back(`/review/article/${slug}?error=reason`);
        await editFile(env, file, who, `Hold back ${slug}`, (t) => setLive(t, false));
        await editFile(env, 'QUEUE.md', who, `Held back: ${slug}`, (t) => addHeldBack(t, slug, reason, today));
        await env.DB.prepare('INSERT OR REPLACE INTO reviews (slug, status, note, by, at) VALUES (?, ?, ?, ?, ?)')
          .bind(slug, 'held', reason, who, new Date().toISOString()).run();
      } else {
        await editFile(env, file, who, `Release ${slug}`, (t) => setLive(t, true));
        await editFile(env, 'QUEUE.md', who, `Released: ${slug}`, (t) => removeHeldBack(t, slug));
        await env.DB.prepare('INSERT OR REPLACE INTO reviews (slug, status, note, by, at) VALUES (?, ?, ?, ?, ?)')
          .bind(slug, 'approved', 'Released from hold', who, new Date().toISOString()).run();
      }
      return back(`/review/article/${slug}?done=${action}`);
    }

    m = p.match(/^\/api\/review\/messages\/(\d+)\/(replied|archive|reopen|queue)$/);
    if (m) {
      const id = Number(m[1]);
      const action = m[2];
      if (action === 'queue') {
        const question = oneLine(get('question'), 200);
        const category = CATEGORIES.includes(get('category') as any) ? get('category') : 'life';
        if (question.length < 8) return back(`/review?tab=messages&error=question#m${id}`);
        await editFile(env, 'QUEUE.md', who, `Queue reader question #${id}`, (t) =>
          addQueueTopic(t, question, category, `from reader message #${id}, ${today}`));
      }
      const status = { replied: 'replied', archive: 'archived', reopen: 'new', queue: 'queued' }[action]!;
      await env.DB.prepare('UPDATE messages SET status = ?, handled_by = ?, handled_at = ? WHERE id = ?')
        .bind(status, who, new Date().toISOString(), id).run();
      return back(`/review?tab=messages&status=${get('from') || 'new'}#m${id}`);
    }
    return new Response('Not found', { status: 404 });
  }

  // ---- pages
  const am = p.match(/^\/review\/article\/([a-z0-9-]+)$/);
  if (am && SLUG_RE.test(am[1])) return articlePage(env, am[1], url);
  if (p === '/review' || p === '/review/') {
    return url.searchParams.get('tab') === 'messages' ? messagesPage(env, url, who) : draftsPage(env, url, who);
  }
  return new Response('Not found', { status: 404 });
}

async function counts(env: Env) {
  const r = await env.DB.prepare(`SELECT status, COUNT(*) AS n FROM messages GROUP BY status`).all<{ status: string; n: number }>();
  const c: Record<string, number> = { new: 0, replied: 0, queued: 0, archived: 0 };
  for (const row of r.results ?? []) c[row.status] = row.n;
  return c;
}

function tabs(active: 'drafts' | 'messages', newMsgs: number) {
  return `<nav class="tabs">
    <a href="/review" ${active === 'drafts' ? 'aria-current="page"' : ''}>稿件</a>
    <a href="/review?tab=messages" ${active === 'messages' ? 'aria-current="page"' : ''}>留言${newMsgs ? ` <b class="badge">${newMsgs}</b>` : ''}</a>
  </nav>`;
}

async function draftsPage(env: Env, url: URL, who: string): Promise<Response> {
  const [pending, queue, c] = await Promise.all([pendingDrafts(env), getFile(env, 'QUEUE.md'), counts(env)]);
  const held = heldBack(queue?.text ?? '');
  const slugs = [...new Set([...pending, ...held.map((h) => h.slug)])];
  const decided = new Map<string, { status: string; by: string; at: string }>();
  if (slugs.length) {
    const r = await env.DB.prepare(`SELECT slug, status, by, at FROM reviews WHERE slug IN (${slugs.map(() => '?').join(',')})`)
      .bind(...slugs).all<{ slug: string; status: string; by: string; at: string }>();
    for (const row of r.results ?? []) decided.set(row.slug, row);
  }
  const titles = new Map<string, string>();
  await Promise.all(slugs.map(async (s) => {
    const f = await getFile(env, `${ANSWERS}${s}.md`);
    if (f) titles.set(s, fmField(splitFrontmatter(f.text).fm, 'question') || s);
  }));

  const status = (s: string) => {
    const d = decided.get(s);
    if (!d) return '<span class="tag">未審</span>';
    return d.status === 'approved'
      ? `<span class="tag ok">已批准</span>`
      : `<span class="tag warn">已暫緩</span>`;
  };
  const row = (s: string, extra = '') =>
    `<li><a href="/review/article/${s}">${esc(titles.get(s) ?? s)}</a> ${status(s)}<div class="muted">${esc(s)}${extra}</div></li>`;

  const body = `
    ${tabs('drafts', c.new)}
    <h2>待發佈（drafts 上的新文章）</h2>
    <p class="muted">每日編輯會照常核對再發佈。批准只係記錄你睇過；暫緩會即刻喺 drafts 設定 live: false。</p>
    ${pending.length ? `<ul class="list">${pending.map((s) => row(s)).join('')}</ul>` : '<p>暫時冇。</p>'}
    <h2>已暫緩</h2>
    ${held.length ? `<ul class="list">${held.map((h) => row(h.slug, ` · ${esc(h.reason)}`)).join('')}</ul>` : '<p>冇。</p>'}
    <h2>題目隊列</h2>
    <p>QUEUE.md 仲有 <b>${openTopics(queue?.text ?? '')}</b> 個未寫題目。<a href="https://github.com/${env.GITHUB_REPO}/blob/${DRAFTS}/QUEUE.md">喺 GitHub 睇</a></p>
    <p class="muted">登入身份：${esc(who)}</p>`;
  return page('稿件', body);
}

async function articlePage(env: Env, slug: string, url: URL): Promise<Response> {
  const f = await getFile(env, `${ANSWERS}${slug}.md`);
  if (!f) return page('Not found', `<p>drafts 上冇 ${esc(slug)}。</p><p><a href="/review">返回</a></p>`, 404);
  const { fm, body } = splitFrontmatter(f.text);
  const live = fmField(fm, 'live') === 'true';
  const sources = fmSources(fm);
  const d = await env.DB.prepare('SELECT status, note, by, at FROM reviews WHERE slug = ?').bind(slug)
    .first<{ status: string; note: string; by: string; at: string }>();
  const done = url.searchParams.get('done');
  const err = url.searchParams.get('error');
  const html = await marked.parse(body, { async: true });

  const actions = live
    ? `<form method="post" action="/api/review/article/${slug}/approve" class="row">
         <input name="note" placeholder="備註（可留空）">
         <button>批准</button>
       </form>
       <form method="post" action="/api/review/article/${slug}/hold" class="row">
         <input name="reason" placeholder="暫緩原因（必填，會寫入 QUEUE.md）" required>
         <button class="warn">暫緩</button>
       </form>`
    : `<p>呢篇而家係 <b>live: false</b>（已暫緩）。</p>
       <form method="post" action="/api/review/article/${slug}/release" class="row">
         <button>放行（設為 live: true，下次每日編輯會發佈）</button>
       </form>`;

  return page(fmField(fm, 'question') || slug, `
    <p><a href="/review">← 稿件</a> · <a href="https://github.com/${env.GITHUB_REPO}/blob/${DRAFTS}/${ANSWERS}${slug}.md">GitHub</a></p>
    ${done ? `<p class="okmsg">已完成：${esc({ approve: '批准', hold: '暫緩', release: '放行' }[done] ?? done)}</p>` : ''}
    ${err ? `<p class="err">請填寫暫緩原因。</p>` : ''}
    ${d ? `<p class="muted">上次決定：${esc(d.status === 'approved' ? '批准' : '暫緩')}${d.note ? `（${esc(d.note)}）` : ''} · ${esc(d.by)} · ${esc(twTime(d.at))}</p>` : ''}
    <div class="actions">${actions}</div>
    <h1>${esc(fmField(fm, 'question'))}</h1>
    <p class="muted">${esc(fmField(fm, 'category'))} · published ${esc(fmField(fm, 'published'))} · verified ${esc(fmField(fm, 'lastVerified'))}</p>
    <p class="short">${esc(fmField(fm, 'shortAnswer'))}</p>
    <article>${html}</article>
    <h2>Sources</h2>
    <ol class="sources">${sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a><div class="muted">${esc(s.agency)}${s.note ? ` · ${esc(s.note)}` : ''}</div></li>`).join('')}</ol>`);
}

async function messagesPage(env: Env, url: URL, who: string): Promise<Response> {
  const want = url.searchParams.get('status') ?? 'new';
  const statusFilter = ['new', 'replied', 'queued', 'archived', 'all'].includes(want) ? want : 'new';
  const c = await counts(env);
  const q = statusFilter === 'all'
    ? env.DB.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 200')
    : env.DB.prepare('SELECT * FROM messages WHERE status = ? ORDER BY id DESC LIMIT 200').bind(statusFilter);
  const rows = (await q.all<any>()).results ?? [];
  const label: Record<string, string> = { new: '未處理', replied: '已回覆', queued: '已加入題目', archived: '已封存', all: '全部' };

  const filters = Object.keys(label).map((s) =>
    `<a href="/review?tab=messages&status=${s}" ${s === statusFilter ? 'aria-current="page"' : ''}>${label[s]}${s !== 'all' ? ` (${c[s] ?? 0})` : ''}</a>`).join(' ');

  const card = (m: any) => {
    const subject = m.kind === 'correction' ? 'Re: your correction to Taiwan Talker' : 'Re: your question to Taiwan Talker';
    const quoted = String(m.body).split('\n').map((l: string) => `> ${l}`).join('\n');
    const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(m.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Hi ${m.name || ''},\n\n\n\n${quoted}\n\n— Taiwan Talker`)}`;
    const pageLink = m.page ? ` · <a href="${esc(m.page.startsWith('/') ? m.page : '/')}" target="_blank">${esc(m.page)}</a>` : '';
    const act = (a: string, text: string, cls = '') =>
      `<form method="post" action="/api/review/messages/${m.id}/${a}"><input type="hidden" name="from" value="${statusFilter}"><button class="${cls}">${text}</button></form>`;
    return `<li class="msg" id="m${m.id}">
      <div class="muted">#${m.id} · ${esc(KINDS[m.kind] ?? m.kind)} · ${esc(twTime(m.created_at))}${pageLink} · <span class="tag">${esc(label[m.status] ?? m.status)}</span></div>
      <div><b>${esc(m.name || '(no name)')}</b> &lt;${esc(m.email)}&gt;</div>
      <p class="body">${esc(m.body)}</p>
      <div class="row">
        <a class="btn" href="${gmail}" target="_blank" rel="noopener">用 Gmail 回覆</a>
        ${m.status !== 'replied' ? act('replied', '標記已回覆') : ''}
        ${m.status !== 'archived' ? act('archive', '封存', 'ghost') : ''}
        ${m.status !== 'new' ? act('reopen', '設回未處理', 'ghost') : ''}
      </div>
      ${m.status !== 'queued' ? `<details><summary>加入題目隊列</summary>
        <form method="post" action="/api/review/messages/${m.id}/queue" class="queue">
          <input type="hidden" name="from" value="${statusFilter}">
          <input name="question" value="${esc(oneLine(m.body, 200))}" required minlength="8" maxlength="200" aria-label="Question">
          <select name="category">${CATEGORIES.map((k) => `<option>${k}</option>`).join('')}</select>
          <button>加入 QUEUE.md</button>
        </form>
        <p class="muted">改寫成讀者會搜尋嘅英文問題，例如 “How do I …?”。會加喺 drafts 分支 QUEUE.md 最後一個題目之後。</p>
      </details>` : ''}
    </li>`;
  };

  const err = url.searchParams.get('error');
  return page('留言', `
    ${tabs('messages', c.new)}
    ${err ? '<p class="err">題目太短，請改寫成完整問題。</p>' : ''}
    <p class="filters">${filters}</p>
    ${rows.length ? `<ul class="list">${rows.map(card).join('')}</ul>` : '<p>冇留言。</p>'}
    <p class="muted">登入身份：${esc(who)}</p>`);
}

/* -------------------------------------------------------------- html */

function page(title: string, body: string, status = 200): Response {
  return new Response(`<!doctype html><html lang="zh-HK"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · Taiwan Talker review</title>
<style>
:root{--ink:#1d2320;--muted:#66706b;--line:#d9ddd8;--paper:#fbfaf6;--green:#1f6f50;--warn:#a35a12;--err:#a32020}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Noto Sans TC",sans-serif}
main{max-width:860px;margin:0 auto;padding:16px}header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--line);padding:12px 16px;max-width:860px;margin:0 auto}
header a{color:var(--ink);text-decoration:none;font-weight:700}a{color:var(--green)}
.tabs,.filters{display:flex;gap:16px;flex-wrap:wrap;margin:8px 0 16px}.tabs a,.filters a{text-decoration:none;padding:4px 0}
.tabs a[aria-current],.filters a[aria-current]{border-bottom:2px solid var(--green);font-weight:600}
.badge{background:var(--err);color:#fff;border-radius:10px;padding:0 7px;font-size:12px}
.list{list-style:none;padding:0;margin:0}.list>li{border-bottom:1px solid var(--line);padding:12px 0}
.muted{color:var(--muted);font-size:14px}.tag{font-size:12px;border:1px solid var(--line);border-radius:4px;padding:1px 6px;color:var(--muted)}
.tag.ok{color:var(--green);border-color:var(--green)}.tag.warn{color:var(--warn);border-color:var(--warn)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.row input{flex:1;min-width:12rem}
input,select{font:inherit;padding:7px 9px;border:1px solid var(--line);border-radius:4px;background:#fff;max-width:100%}
button,.btn{font:inherit;padding:7px 12px;border:1px solid var(--green);background:var(--green);color:#fff;border-radius:4px;cursor:pointer;text-decoration:none;display:inline-block}
button.warn{background:var(--warn);border-color:var(--warn)}button.ghost{background:transparent;color:var(--green)}
form{margin:0}.queue{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.queue input{flex:1;min-width:14rem}
.body{white-space:pre-wrap;margin:8px 0}.short{font-size:18px;border-left:3px solid var(--green);padding-left:12px}
.actions{border:1px solid var(--line);border-radius:6px;padding:8px 12px;background:#fff}
article table{border-collapse:collapse;width:100%;display:block;overflow-x:auto}article td,article th{border:1px solid var(--line);padding:6px;vertical-align:top}
.okmsg{color:var(--green)}.err{color:var(--err)}
</style></head><body><header><a href="/review">Taiwan Talker · Review</a><a class="muted" href="/" style="font-weight:400">網站</a></header><main>${body}</main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

function twTime(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' 台北時間';
}

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/* -------------------------------------------------------------- bytes */

function encodePath(p: string) {
  return p.split('/').map(encodeURIComponent).join('/');
}
function fromB64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function toB64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64urlBytes(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
function b64urlText(s: string): string {
  return new TextDecoder().decode(b64urlBytes(s));
}
async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
