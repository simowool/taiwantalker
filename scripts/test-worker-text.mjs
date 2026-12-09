// Tests for worker/text.ts. Run: node --experimental-strip-types scripts/test-worker-text.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as t from '../worker/text.ts';

const queue = fs.readFileSync(new URL('../QUEUE.md', import.meta.url), 'utf8');
const n = t.openTopics(queue);
const q2 = t.addQueueTopic(queue, 'How do I renew my ARC?', 'visa', 'from reader message #3, 2026-12-09');
assert.equal(t.openTopics(q2), n + 1);
const lines = q2.split('\n');
const i = lines.findIndex((l) => l.includes('How do I renew my ARC?'));
assert.match(lines[i - 1], /^- \[[ x]\] /, 'inserted right after the last topic');
assert.ok(q2.indexOf('How do I renew my ARC?') < q2.indexOf('## When the queue is empty'));

const h1 = t.addHeldBack(queue, 'some-slug', 'source 2 is dead', '2026-12-09');
assert.deepEqual(t.heldBack(h1).map((h) => h.slug), ['some-slug']);
const h2 = t.addHeldBack(h1, 'other-slug', 'needs a second source', '2026-12-09');
assert.deepEqual(t.heldBack(h2).map((h) => h.slug), ['some-slug', 'other-slug']);
assert.deepEqual(t.heldBack(t.removeHeldBack(h2, 'some-slug')).map((h) => h.slug), ['other-slug']);
assert.ok(t.removeHeldBack(h2, 'some-slug').includes('## When the queue is empty'));

const md = fs.readFileSync(new URL('../src/content/answers/taiwan-company-do-i-need-a-local-partner-or-director.md', import.meta.url), 'utf8');
const { fm, body } = t.splitFrontmatter(md);
assert.equal(t.fmField(fm, 'question'), 'Do I need a Taiwanese partner or director to open a company in Taiwan?');
assert.equal(t.fmField(fm, 'live'), 'true');
assert.equal(t.fmSources(fm).length, 4);
assert.ok(t.fmSources(fm)[0].url.startsWith('https://law.moea.gov.tw'));
assert.ok(body.startsWith('\nYou can own') || body.startsWith('You can own'));
assert.match(t.setLive(md, false), /^live: false$/m);
assert.equal(t.setLive('no frontmatter', false), null);
console.log('worker text helpers: all tests passed');
