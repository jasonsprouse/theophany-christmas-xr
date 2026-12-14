#!/usr/bin/env node
/**
 * Sync the goodfaith.church blog (https://goodfaith.church/post/) into same-origin JSON + images
 * so the in-VR "Browser" tablet can render it natively (WebGL cannot read cross-origin pages/images).
 *
 *   node tools/sync_goodfaith.mjs                 # full sync (25 posts) -> data/posts.json + assets/posts/*.jpg
 *   node tools/sync_goodfaith.mjs --seed          # small committed seed (8 posts, 1 image each)
 *   node tools/sync_goodfaith.mjs --check         # fetch the feed and validate parsing only (no files written)
 *   node tools/sync_goodfaith.mjs --max 12 --images 2
 *
 * Images are downscaled to <= 768 px JPEG with ffmpeg-static. Only text content is kept (no scripts).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parse } from 'node-html-parser';

export const SITE = 'https://goodfaith.church';
export const FEED_URL = `${SITE}/post/index.xml`;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '\u201c', rdquo: '\u201d',
  lsquo: '\u2018', rsquo: '\u2019', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026', copy: '\u00a9',
};

export function decodeEntities(s) {
  if (!s) return '';
  let out = String(s);
  // RSS descriptions are often double-encoded (&amp;ldquo;) so decode up to twice.
  for (let i = 0; i < 2; i++) {
    out = out
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
      .replace(/&([a-z]+);/gi, (m, n) => (NAMED[n.toLowerCase()] ?? m));
  }
  return out;
}

export const clean = (s) => decodeEntities(s).replace(/\s+/g, ' ').trim();

export function slugFromUrl(u) {
  const p = u.replace(/^https?:\/\/[^/]+/, '').replace(/^\/post\//, '').replace(/\/+$/, '');
  return p.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'post';
}

export const absUrl = (u, base = SITE) => {
  try { return new URL(u, base + '/').href; } catch { return null; }
};

/** Parse the Hugo RSS feed into [{title, link, url, id, date, description}] */
export function parseFeed(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const tag = (n) => {
      const mm = b.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`));
      return mm ? mm[1].replace(/^<!\[CDATA\[|\]\]>$/g, '') : '';
    };
    const link = clean(tag('link'));
    const url = absUrl(link);
    if (!url) continue;
    const pub = tag('pubDate');
    const d = pub ? new Date(pub) : null;
    items.push({
      title: clean(tag('title')),
      link,
      url,
      id: slugFromUrl(url),
      date: d && !isNaN(d) ? d.toISOString() : null,
      description: clean(tag('description')),
    });
  }
  return items;
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'FORM', 'BUTTON', 'INPUT']);

/**
 * Walk the article body (.cms) into simple render blocks:
 *   {t:'h', text} {t:'p', text} {t:'li', text} {t:'img', src, alt} {t:'embed', kind, label, url}
 */
export function extractArticle(html) {
  const root = parse(html, { blockTextElements: { script: false, style: false } });
  const body = root.querySelector('.cms') || root.querySelector('article') || root.querySelector('main');
  const blocks = [];
  if (!body) return { blocks, title: clean(root.querySelector('h1')?.text || '') };

  let textBuf = '';
  const flush = () => {
    const t = clean(textBuf);
    if (t) blocks.push({ t: 'p', text: t });
    textBuf = '';
  };

  const walk = (node) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { textBuf += ' ' + c.rawText; continue; }
      if (c.nodeType !== 1) continue;
      const tag = (c.tagName || '').toUpperCase();
      if (SKIP.has(tag)) continue;
      const cls = (c.getAttribute('class') || '');

      if (tag === 'BLOCKQUOTE') {
        flush();
        const permalink = c.getAttribute('data-text-post-permalink');
        if (permalink) blocks.push({ t: 'embed', kind: 'threads', label: 'Threads post', url: permalink });
        else { const t = clean(c.text); if (t) blocks.push({ t: 'p', text: '\u201c' + t + '\u201d' }); }
        continue;
      }
      if (tag === 'P' && c.querySelector('blockquote')) { flush(); walk(c); flush(); continue; }
      if (/^H[1-6]$/.test(tag)) { flush(); const t = clean(c.text); if (t) blocks.push({ t: 'h', text: t }); continue; }
      if (tag === 'P') { flush(); const t = clean(c.text); if (t) blocks.push({ t: 'p', text: t }); continue; }
      if (tag === 'UL' || tag === 'OL') {
        flush();
        for (const li of c.querySelectorAll('li')) { const t = clean(li.text); if (t) blocks.push({ t: 'li', text: t }); }
        continue;
      }
      if (tag === 'IMG') {
        flush();
        const src = c.getAttribute('src') || c.getAttribute('data-src');
        if (src) blocks.push({ t: 'img', src, alt: clean(c.getAttribute('alt') || '') });
        continue;
      }
      if (tag === 'IFRAME') {
        flush();
        const src = c.getAttribute('src');
        if (src) blocks.push({ t: 'embed', kind: /youtube|youtu\.be|vimeo/i.test(src) ? 'video' : 'link', label: clean(c.getAttribute('title') || 'Embedded content'), url: src });
        continue;
      }
      if (tag === 'A' && c.querySelector('img')) { flush(); walk(c); continue; }
      if (tag === 'BR') { textBuf += ' '; continue; }
      if (['DIV', 'SECTION', 'FIGURE', 'ARTICLE', 'SPAN', 'A', 'EM', 'STRONG', 'B', 'I', 'FIGCAPTION', 'TABLE', 'TBODY', 'TR', 'TD'].includes(tag)) {
        if (['DIV', 'SECTION', 'FIGURE', 'ARTICLE', 'TABLE'].includes(tag)) flush();
        walk(c);
        if (['DIV', 'SECTION', 'FIGURE', 'ARTICLE', 'TABLE'].includes(tag)) flush();
        continue;
      }
      textBuf += ' ' + c.text;
    }
  };
  walk(body);
  flush();
  const title = clean(root.querySelector('h1')?.text || '');
  return { blocks, title };
}

export const wordCount = (blocks) => blocks.reduce((n, b) => n + (b.text ? b.text.split(/\s+/).length : 0), 0);

/** Limit blocks so a post stays a sensible size for an in-VR reader. */
export function capBlocks(blocks, { maxBlocks = 70, maxChars = 9000 } = {}) {
  const out = [];
  let chars = 0;
  for (const b of blocks) {
    if (out.length >= maxBlocks) break;
    const len = b.text ? b.text.length : 0;
    if (chars + len > maxChars) {
      if (b.text) out.push({ ...b, text: b.text.slice(0, Math.max(0, maxChars - chars)).replace(/\s+\S*$/, '') + '\u2026' });
      break;
    }
    chars += len;
    out.push(b);
  }
  return out;
}

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'theophany-xr-sync/1.0' } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

async function downloadImage(url, outFile, ffmpegPath) {
  const r = await fetch(url, { headers: { 'user-agent': 'theophany-xr-sync/1.0' } });
  if (!r.ok) throw new Error(`image ${url} -> HTTP ${r.status}`);
  const tmp = outFile + '.src';
  fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
  try {
    execFileSync(ffmpegPath, ['-y', '-loglevel', 'error', '-i', tmp, '-frames:v', '1',
      '-vf', "scale='min(768,iw)':-2", '-q:v', '5', outFile]);
  } finally { fs.rmSync(tmp, { force: true }); }
}

export async function buildSnapshot({ max = 25, images = 3, outDir = ROOT, log = console.log } = {}) {
  const feed = parseFeed(await fetchText(FEED_URL)).slice(0, max);
  if (!feed.length) throw new Error('Feed returned no items');
  const imgDir = path.join(outDir, 'assets', 'posts');
  fs.mkdirSync(imgDir, { recursive: true });
  const ffmpegPath = images > 0 ? (await import('ffmpeg-static')).default : null;

  const posts = [];
  for (const item of feed) {
    let blocks = [];
    try {
      const art = extractArticle(await fetchText(item.url));
      blocks = capBlocks(art.blocks);
    } catch (e) {
      log(`  ! ${item.id}: ${e.message}`);
    }

    let kept = 0;
    const finalBlocks = [];
    let hero = null;
    for (const b of blocks) {
      if (b.t !== 'img') { finalBlocks.push(b); continue; }
      if (kept >= images) continue;
      const srcUrl = absUrl(b.src);
      if (!srcUrl || /\.svg(\?|$)/i.test(srcUrl) || /logo/i.test(srcUrl)) continue;
      const file = `${item.id}-${kept + 1}.jpg`;
      try {
        await downloadImage(srcUrl, path.join(imgDir, file), ffmpegPath);
        const local = `assets/posts/${file}`;
        finalBlocks.push({ t: 'img', src: local, alt: b.alt });
        if (!hero) hero = local;
        kept++;
      } catch (e) {
        log(`  ! image ${srcUrl}: ${e.message}`);
      }
    }

    const words = wordCount(finalBlocks);
    posts.push({
      id: item.id,
      title: item.title,
      url: item.url,
      date: item.date,
      excerpt: item.description.slice(0, 280),
      readMinutes: Math.max(1, Math.round(words / 200)),
      image: hero,
      blocks: finalBlocks,
    });
    log(`  \u2713 ${item.id}  (${finalBlocks.length} blocks, ${kept} image${kept === 1 ? '' : 's'})`);
  }
  return { source: `${SITE}/post/`, fetchedAt: new Date().toISOString(), count: posts.length, posts };
}

export function validateSnapshot(s) {
  const errs = [];
  if (!s || !Array.isArray(s.posts) || !s.posts.length) errs.push('no posts');
  for (const p of s?.posts || []) {
    if (!p.id || !p.title || !p.url) errs.push(`post missing id/title/url: ${p.id}`);
    if (!/^https:\/\/goodfaith\.church\//.test(p.url || '')) errs.push(`off-site url: ${p.url}`);
    if (JSON.stringify(p).match(/<script|onerror=|javascript:/i)) errs.push(`unsafe content in ${p.id}`);
  }
  return errs;
}

async function main() {
  const args = process.argv.slice(2);
  const has = (f) => args.includes(f);
  const val = (f, d) => { const i = args.indexOf(f); return i >= 0 ? Number(args[i + 1]) : d; };

  if (has('--check')) {
    const feed = parseFeed(await fetchText(FEED_URL));
    console.log(`Feed OK: ${feed.length} items. First: ${feed[0]?.title} (${feed[0]?.id})`);
    const art = extractArticle(await fetchText(feed[0].url));
    console.log(`Article parse OK: ${art.blocks.length} blocks, ${wordCount(art.blocks)} words, ${art.blocks.filter((b) => b.t === 'img').length} images`);
    return;
  }

  const seed = has('--seed');
  const max = val('--max', seed ? 8 : 25);
  const images = val('--images', seed ? 1 : 3);
  const outFile = path.join(ROOT, 'data', 'posts.json');
  console.log(`Syncing ${SITE}/post/ (max ${max} posts, ${images} image(s) each)...`);
  const snap = await buildSnapshot({ max, images });
  const errs = validateSnapshot(snap);
  if (errs.length) throw new Error('Validation failed:\n  ' + errs.join('\n  '));
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(snap, null, 1) + '\n');
  console.log(`Wrote ${outFile} (${snap.count} posts).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message || e); process.exit(1); });
}
