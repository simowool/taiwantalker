// Pure text helpers for the review tools. No Cloudflare APIs here, so they can
// be tested with plain Node (see scripts/test-worker-text.mjs).

export const CATEGORIES = ['company', 'visa', 'tax', 'banking', 'health', 'housing', 'family', 'life'] as const;

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;

/** Today's date in Taiwan, YYYY-MM-DD. */
export function taipeiDate(now = Date.now()): string {
  return new Date(now + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Collapse to one tidy line: no newlines, no runs of spaces, capped length. */
export function oneLine(s: string, max = 200): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Split a Markdown file into its YAML frontmatter text and body. */
export function splitFrontmatter(md: string): { fm: string; body: string } {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  return m ? { fm: m[1], body: m[2] } : { fm: '', body: md };
}

/** Read a top-level scalar field such as `question:` from frontmatter text. */
export function fmField(fm: string, key: string): string {
  const m = fm.match(new RegExp(`^${key}:\\s*(.*)$`, 'm'));
  if (!m) return '';
  let v = m[1].trim();
  if (v.startsWith('"') && v.endsWith('"')) {
    try { v = JSON.parse(v); } catch { v = v.slice(1, -1); }
  } else if (v.startsWith("'") && v.endsWith("'")) {
    v = v.slice(1, -1).replace(/''/g, "'");
  }
  return v;
}

/** The `sources:` list, as {agency, title, url, note}. */
export function fmSources(fm: string): { agency: string; title: string; url: string; note: string }[] {
  const start = fm.search(/^sources:\s*$/m);
  if (start < 0) return [];
  const rest = fm.slice(start).split('\n').slice(1);
  const out: { agency: string; title: string; url: string; note: string }[] = [];
  for (const line of rest) {
    if (/^\S/.test(line)) break; // next top-level key
    const item = line.match(/^\s*-\s+(\w+):\s*(.*)$/);
    const field = item ?? line.match(/^\s+(\w+):\s*(.*)$/);
    if (!field) continue;
    if (item) out.push({ agency: '', title: '', url: '', note: '' });
    const cur = out[out.length - 1];
    if (!cur) continue;
    const key = field[1] as 'agency' | 'title' | 'url' | 'note';
    if (key in cur) cur[key] = fmField(`${key}: ${field[2]}`, key);
  }
  return out;
}

/** Set `live:` in an answer file. Returns null if the file has no live line. */
export function setLive(md: string, live: boolean): string | null {
  const re = /^live:\s*(true|false)\s*$/m;
  if (!re.test(md)) return null;
  return md.replace(re, `live: ${live}`);
}

/** Lines under "## Held back" in QUEUE.md, parsed into slug + reason. */
export function heldBack(queue: string): { slug: string; reason: string }[] {
  const i = queue.search(/^## Held back\s*$/m);
  if (i < 0) return [];
  const out: { slug: string; reason: string }[] = [];
  for (const line of queue.slice(i).split('\n').slice(1)) {
    if (/^## /.test(line)) break;
    const m = line.match(/^- ([a-z0-9-]+):\s*(.*)$/);
    if (m) out.push({ slug: m[1], reason: m[2] });
  }
  return out;
}

/** Add a line under "## Held back", creating the section if needed. */
export function addHeldBack(queue: string, slug: string, reason: string, date: string): string {
  const line = `- ${slug}: ${oneLine(reason, 300)} (held in review, ${date})`;
  const i = queue.search(/^## Held back\s*$/m);
  if (i < 0) return queue.replace(/\s*$/, '') + `\n\n## Held back\n\n${line}\n`;
  // Insert after the last list line of the section.
  const lines = queue.split('\n');
  const head = queue.slice(0, i).split('\n').length - 1;
  let end = head;
  for (let k = head + 1; k < lines.length; k++) {
    if (/^## /.test(lines[k])) break;
    if (/^- /.test(lines[k])) end = k;
  }
  if (end === head) end = head + (lines[head + 1] === '' ? 1 : 0);
  lines.splice(end + 1, 0, line);
  return lines.join('\n');
}

/** Remove a slug's lines from "## Held back". */
export function removeHeldBack(queue: string, slug: string): string {
  const i = queue.search(/^## Held back\s*$/m);
  if (i < 0) return queue;
  const before = queue.slice(0, i);
  const section = queue.slice(i).split('\n');
  const kept: string[] = [];
  let inSection = true;
  section.forEach((line, k) => {
    if (k > 0 && /^## /.test(line)) inSection = false;
    if (inSection && line.startsWith(`- ${slug}:`)) return;
    kept.push(line);
  });
  return before + kept.join('\n');
}

/** Add an unchecked topic after the last topic line of the queue list. */
export function addQueueTopic(queue: string, question: string, category: string, ref: string): string {
  const line = `- [ ] ${oneLine(question)} (${category}) — ${oneLine(ref, 120)}`;
  const lines = queue.split('\n');
  let last = -1;
  for (let k = 0; k < lines.length; k++) {
    if (/^## /.test(lines[k])) {
      if (last >= 0) break;
      continue;
    }
    if (/^- \[[ x]\] /.test(lines[k])) last = k;
  }
  if (last < 0) return queue.replace(/\s*$/, '') + `\n\n${line}\n`;
  lines.splice(last + 1, 0, line);
  return lines.join('\n');
}

/** Count "- [ ]" topics still waiting in the queue. */
export function openTopics(queue: string): number {
  return (queue.match(/^- \[ \] /gm) ?? []).length;
}
