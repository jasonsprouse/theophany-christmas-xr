import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseFeed, extractArticle } from '../tools/sync_goodfaith.mjs';

const feed = fs.readFileSync(new URL('./fixtures/index.xml', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('./fixtures/post.html', import.meta.url), 'utf8');

test('feed fixture parses to 25 items with titles and links', () => {
  const items = parseFeed(feed);
  assert.equal(items.length, 25);
  for (const i of items) { assert.ok(i.title); assert.ok(i.url || i.link); }
});

test('article extraction yields readable blocks and never scripts', () => {
  const a = extractArticle(html, 'https://goodfaith.church/post/2025/social-media_004/');
  assert.ok(a.blocks.length > 3);
  assert.ok(!JSON.stringify(a).includes('<script'));
});