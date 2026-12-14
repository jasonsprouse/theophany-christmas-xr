import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { wrapText, clamp, uvToScreen } from '../js/layout.js';
import { isAllowedUrl, slugFromUrl, SITE_POST_URL } from '../js/posts.js';
import { slugFromUrl as toolSlug, validateSnapshot } from '../tools/sync_goodfaith.mjs';

test('wrapText wraps by measured width and keeps all words', () => {
  const measure = (s) => s.length * 10;
  const lines = wrapText(measure, 'one two three four five six', 80);
  assert.ok(lines.length > 1);
  for (const l of lines) assert.ok(measure(l) <= 80, l);
  assert.equal(lines.join(' ').replace(/\s+/g, ' ').trim(), 'one two three four five six');
});

test('clamp / uvToScreen', () => {
  assert.equal(clamp(5, 0, 1), 1);
  assert.deepEqual(uvToScreen({ x: 0.25, y: 0.75 }), { u: 0.25, v: 0.25 });
});

test('isAllowedUrl only permits goodfaith.church over https', () => {
  assert.equal(isAllowedUrl(SITE_POST_URL), true);
  assert.equal(isAllowedUrl('https://goodfaith.church/post/2025/x/'), true);
  for (const u of ['http://goodfaith.church/post/', 'https://evil.example/post/', 'https://goodfaith.church.evil.example/', 'javascript:alert(1)', '', null, 'https://goodfaith.church@evil.example/'])
    assert.equal(isAllowedUrl(u), false, String(u));
});

test('snapshot slug logic matches runtime slug logic', () => {
  const u = 'https://goodfaith.church/post/2025/social-media_004/';
  assert.equal(toolSlug(u), slugFromUrl(u));
});

test('committed data/posts.json is a valid snapshot with local images', () => {
  const snap = JSON.parse(fs.readFileSync(new URL('../data/posts.json', import.meta.url)));
  validateSnapshot(snap);
  assert.ok(snap.posts.length >= 1);
  for (const p of snap.posts) for (const b of p.blocks || []) {
    if (b.type === 'img' && b.src && !/^https?:/.test(b.src)) assert.ok(fs.existsSync(new URL('../' + b.src, import.meta.url)), b.src);
  }
});