// Loads the goodfaith.church blog for the in-VR Browser tablet.
//  1. data/posts.json  -> same-origin snapshot written by tools/sync_goodfaith.mjs (always works, offline-safe)
//  2. optional LIVE feed -> only succeeds if goodfaith.church sends a CORS header for this origin; otherwise silently skipped

export const SITE_ORIGIN = 'https://goodfaith.church';
export const SITE_POST_URL = `${SITE_ORIGIN}/post/`;
export const FEED_URL = `${SITE_ORIGIN}/post/index.xml`;

/** Only same-site goodfaith.church links may be opened from the tablet. */
export function isAllowedUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && (x.hostname === 'goodfaith.church' || x.hostname === 'www.goodfaith.church');
  } catch { return false; }
}

/** Same slug rule as tools/sync_goodfaith.mjs so live items can be matched to snapshot posts. */
export function slugFromUrl(u) {
  const p = String(u).replace(/^https?:\/\/[^/]+/, '').replace(/^\/post\//, '').replace(/\/+$/, '');
  return p.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'post';
}

export function ageLabel(iso, now = Date.now()) {
  if (!iso) return '';
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 2) return 'just now';
  if (mins < 90) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function dateLabel(iso) {
  if (!iso) return '';
  try { return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; }
}

/** Browser-side RSS parse (used only for the optional live mode). */
export function parseFeedXml(xml, DOMParserCtor = globalThis.DOMParser) {
  const doc = new DOMParserCtor().parseFromString(xml, 'application/xml');
  const items = [];
  for (const it of doc.querySelectorAll('item')) {
    const g = (n) => (it.querySelector(n)?.textContent || '').trim();
    const link = g('link');
    let url;
    try { url = new URL(link, SITE_ORIGIN + '/').href; } catch { continue; }
    items.push({ id: slugFromUrl(url), title: g('title'), url, date: g('pubDate') ? new Date(g('pubDate')).toISOString() : null, excerpt: g('description').slice(0, 280) });
  }
  return items;
}

/** Merge live feed items with snapshot bodies. Items not in the snapshot get a short "read on the site" stub. */
export function mergeLive(snapshotPosts, liveItems) {
  const byId = new Map(snapshotPosts.map((p) => [p.id, p]));
  return liveItems.map((it) => byId.get(it.id) || {
    id: it.id, title: it.title, url: it.url, date: it.date, excerpt: it.excerpt, readMinutes: 1, image: null,
    blocks: [
      { t: 'p', text: it.excerpt || 'New post.' },
      { t: 'embed', kind: 'link', label: 'Read the full article on goodfaith.church', url: it.url },
    ],
    stub: true,
  });
}

export async function loadPosts({ live = true, fetchImpl = globalThis.fetch, now = Date.now(), timeoutMs = 4000 } = {}) {
  const result = { posts: [], mode: 'snapshot', fetchedAt: null, error: null };
  try {
    const r = await fetchImpl('data/posts.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const snap = await r.json();
    result.posts = Array.isArray(snap.posts) ? snap.posts : [];
    result.fetchedAt = snap.fetchedAt || null;
  } catch (e) {
    result.error = `Could not load the post snapshot (${e.message}).`;
  }

  if (live && typeof AbortController !== 'undefined') {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const r = await fetchImpl(FEED_URL, { mode: 'cors', signal: ac.signal });
      if (r.ok) {
        const items = parseFeedXml(await r.text());
        if (items.length) {
          result.posts = mergeLive(result.posts, items);
          result.mode = 'live';
          result.fetchedAt = new Date(now).toISOString();
          result.error = null;
        }
      }
    } catch { /* CORS blocked / offline: stay on the snapshot */ } finally { clearTimeout(timer); }
  }
  return result;
}
