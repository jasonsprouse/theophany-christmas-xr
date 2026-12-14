import * as THREE from 'three';
import { loadPosts, ageLabel, dateLabel, isAllowedUrl, SITE_POST_URL } from './posts.js';
import { wrapText, clamp } from './layout.js';
export { wrapText, clamp };

const F = {
  ui: '600 30px system-ui, "Segoe UI", sans-serif',
  small: '500 23px system-ui, "Segoe UI", sans-serif',
  cardTitle: '700 34px Georgia, serif',
  title: '700 44px Georgia, serif',
  h: '700 35px Georgia, serif',
  body: '400 29px Georgia, serif',
  meta: '500 23px system-ui, "Segoe UI", sans-serif',
};
const C = {
  bg0: '#070a12', bg1: '#0d1422', card: '#111b2e', cardHi: '#1a2a47', text: '#eaf4ff', dim: '#9db4d0',
  gold: '#e8c982', ice: '#9fd8ff', line: 'rgba(190,225,255,0.22)', btn: '#16233b', btnHi: '#27406b',
};

/**
 * Canvas-rendered reader for the goodfaith.church blog.
 * Screen coordinates are canvas pixels; hit/hover take uv in [0,1] with v measured from the TOP.
 */
export class BrowserTablet {
  constructor({ width = 960, aspect = 1.486, onAction = () => {}, loader = loadPosts } = {}) {
    this.W = width;
    this.H = Math.round(width * aspect);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.onAction = onAction;
    this._loader = loader;

    this.HEADER = 118; this.STATUS = 46; this.FOOTER = 128;
    this.view = 'list';
    this.selected = null;
    this.posts = [];
    this.mode = 'snapshot';
    this.fetchedAt = null;
    this.error = null;
    this.loading = false;
    this.scroll = 0;
    this.maxScroll = 0;
    this.hoverId = null;
    this._layout = [];
    this._contentH = 0;
    this._dirty = true;
    this._lastDraw = 0;
    this._images = new Map();
    this._zones = [];
  }

  get contentTop() { return this.HEADER + this.STATUS; }
  get contentBottom() { return this.H - this.FOOTER; }
  get viewH() { return this.contentBottom - this.contentTop; }

  async load(live = true) {
    this.loading = true; this._dirty = true;
    const r = await this._loader({ live });
    this.posts = r.posts; this.mode = r.mode; this.fetchedAt = r.fetchedAt; this.error = r.error;
    this.loading = false;
    this.showList();
  }

  showList() { this.view = 'list'; this.selected = null; this.scroll = 0; this._relayout(); }
  showPost(id) {
    const p = this.posts.find((x) => x.id === id);
    if (!p) return;
    this.view = 'article'; this.selected = p; this.scroll = 0; this._relayout();
  }
  goBack() { if (this.view === 'article') { this.showList(); return true; } return false; }

  _img(src) {
    if (!src) return null;
    let e = this._images.get(src);
    if (!e) {
      const im = new Image();
      e = { im, ok: false };
      im.onload = () => { e.ok = true; this._relayout(); };
      im.onerror = () => { e.fail = true; };
      im.src = src;
      this._images.set(src, e);
    }
    return e.ok ? e.im : null;
  }

  _relayout() {
    const g = this.ctx;
    const pad = 36, innerW = this.W - pad * 2;
    const measure = (font) => { g.font = font; return (t) => g.measureText(t).width; };
    const items = [];
    let y = 0;
    if (this.view === 'list') {
      const cardH = 250, gap = 18;
      this.posts.forEach((p, i) => { items.push({ kind: 'card', id: p.id, post: p, y, h: cardH }); y += cardH + gap; });
      if (!this.posts.length) items.push({ kind: 'empty', y: 40, h: 200 });
      this._contentH = Math.max(y + 10, this.viewH);
    } else if (this.selected) {
      const p = this.selected;
      const hero = this._img(p.image);
      if (hero) {
        const h = Math.round(innerW * hero.height / hero.width);
        items.push({ kind: 'hero', img: hero, y, h: Math.min(h, 520) }); y += Math.min(h, 520) + 24;
      }
      const tl = wrapText(measure(F.title), p.title, innerW);
      items.push({ kind: 'title', lines: tl, y, h: tl.length * 54 }); y += tl.length * 54 + 8;
      items.push({ kind: 'meta', text: `${dateLabel(p.date)}${p.readMinutes ? `  ·  ${p.readMinutes} min read` : ''}`, y, h: 36 }); y += 52;
      for (const b of p.blocks) {
        if (b.t === 'h') { const l = wrapText(measure(F.h), b.text, innerW); items.push({ kind: 'h', lines: l, y, h: l.length * 46 }); y += l.length * 46 + 14; }
        else if (b.t === 'p') { const l = wrapText(measure(F.body), b.text, innerW); items.push({ kind: 'p', lines: l, y, h: l.length * 42 }); y += l.length * 42 + 22; }
        else if (b.t === 'li') { const l = wrapText(measure(F.body), b.text, innerW - 40); items.push({ kind: 'li', lines: l, y, h: l.length * 42 }); y += l.length * 42 + 10; }
        else if (b.t === 'img') {
          const im = this._img(b.src);
          const h = im ? Math.min(Math.round(innerW * im.height / im.width), 560) : 0;
          if (h) { items.push({ kind: 'img', img: im, y, h }); y += h + 24; }
        } else if (b.t === 'embed') {
          items.push({ kind: 'embed', label: b.label || 'Embedded content', y, h: 84 }); y += 84 + 22;
        }
      }
      this._contentH = y + 30;
    }
    this._layout = items;
    this.maxScroll = Math.max(0, this._contentH - this.viewH);
    this.scroll = clamp(this.scroll, 0, this.maxScroll);
    this._dirty = true;
  }

  scrollBy(px) {
    const next = clamp(this.scroll + px, 0, this.maxScroll);
    if (next !== this.scroll) { this.scroll = next; this._dirty = true; return true; }
    return false;
  }

  // ---- hit testing ----
  _regions() {
    const r = [];
    const W = this.W, H = this.H;
    r.push({ id: 'back', x: 0, y: 0, w: 150, h: this.HEADER, enabled: this.view === 'article' });
    r.push({ id: 'refresh', x: W - 150, y: 0, w: 150, h: this.HEADER });
    const fy = H - this.FOOTER, bw = (W - 36 * 2 - 24 * 2) / 3;
    r.push({ id: 'site', x: 36, y: fy + 22, w: bw, h: this.FOOTER - 44 });
    r.push({ id: 'top', x: 36 + bw + 24, y: fy + 22, w: bw, h: this.FOOTER - 44 });
    r.push({ id: 'close', x: 36 + (bw + 24) * 2, y: fy + 22, w: bw, h: this.FOOTER - 44 });
    return r;
  }

  hitTest(u, v) {
    const x = u * this.W, y = v * this.H;
    for (const r of this._regions()) {
      if (r.enabled === false) continue;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { type: r.id };
    }
    if (y >= this.contentTop && y <= this.contentBottom) {
      const cy = y - this.contentTop + this.scroll;
      for (const it of this._layout) {
        if (it.kind === 'card' && cy >= it.y && cy <= it.y + it.h) return { type: 'post', id: it.id };
        if (it.kind === 'embed' && cy >= it.y && cy <= it.y + it.h) return { type: 'embed', item: it };
      }
    }
    return null;
  }

  hover(u, v) {
    const hit = (u == null) ? null : this.hitTest(u, v);
    const id = hit ? (hit.type === 'post' ? `post:${hit.id}` : hit.type) : null;
    if (id !== this.hoverId) { this.hoverId = id; this._dirty = true; }
    return hit;
  }

  click(u, v) {
    const hit = this.hitTest(u, v);
    if (!hit) return null;
    switch (hit.type) {
      case 'post': this.showPost(hit.id); break;
      case 'back': this.goBack(); break;
      case 'refresh': this.load(true); break;
      case 'top': this.scroll = 0; this._dirty = true; break;
      case 'site': this.onAction({ type: 'openSite', url: this.selected && isAllowedUrl(this.selected.url) ? this.selected.url : SITE_POST_URL }); break;
      case 'close': this.onAction({ type: 'close' }); break;
      default: break;
    }
    return hit;
  }

  // ---- rendering ----
  tick(now = performance.now()) {
    if (!this._dirty || now - this._lastDraw < 66) return false;   // <= 15 Hz, only when something changed
    this._lastDraw = now;
    this._dirty = false;
    this.draw();
    this.texture.needsUpdate = true;
    return true;
  }

  _button(g, r, label, hi, enabled = true) {
    g.fillStyle = !enabled ? '#0e1523' : hi ? C.btnHi : C.btn;
    g.strokeStyle = hi ? C.ice : C.line; g.lineWidth = hi ? 3 : 2;
    const rad = 18;
    g.beginPath();
    g.roundRect ? g.roundRect(r.x, r.y, r.w, r.h, rad) : g.rect(r.x, r.y, r.w, r.h);
    g.fill(); g.stroke();
    g.fillStyle = enabled ? C.text : '#4a5a74';
    g.font = F.ui; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
  }

  draw() {
    const g = this.ctx, W = this.W, H = this.H;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, C.bg1); bg.addColorStop(1, C.bg0);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    // ---- content (clipped) ----
    g.save();
    g.beginPath(); g.rect(0, this.contentTop, W, this.viewH); g.clip();
    g.translate(0, this.contentTop - this.scroll);
    const pad = 36, innerW = W - pad * 2;
    for (const it of this._layout) {
      if (it.y + it.h < this.scroll - 20 || it.y > this.scroll + this.viewH + 20) continue;
      if (it.kind === 'card') this._drawCard(g, it, pad, innerW);
      else if (it.kind === 'empty') {
        g.fillStyle = C.dim; g.font = F.body; g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillText(this.loading ? 'Loading posts\u2026' : (this.error || 'No posts yet.'), W / 2, it.y + 40);
      } else if (it.kind === 'hero' || it.kind === 'img') {
        g.drawImage(it.img, pad, it.y, innerW, it.h);
        g.strokeStyle = C.line; g.lineWidth = 2; g.strokeRect(pad, it.y, innerW, it.h);
      } else if (it.kind === 'title') {
        g.fillStyle = C.text; g.font = F.title; g.textAlign = 'left'; g.textBaseline = 'top';
        it.lines.forEach((l, i) => g.fillText(l, pad, it.y + i * 54));
      } else if (it.kind === 'meta') {
        g.fillStyle = C.gold; g.font = F.meta; g.textAlign = 'left'; g.textBaseline = 'top';
        g.fillText(it.text, pad, it.y);
      } else if (it.kind === 'h') {
        g.fillStyle = C.ice; g.font = F.h; g.textAlign = 'left'; g.textBaseline = 'top';
        it.lines.forEach((l, i) => g.fillText(l, pad, it.y + i * 46));
      } else if (it.kind === 'p') {
        g.fillStyle = C.text; g.font = F.body; g.textAlign = 'left'; g.textBaseline = 'top';
        it.lines.forEach((l, i) => g.fillText(l, pad, it.y + i * 42));
      } else if (it.kind === 'li') {
        g.fillStyle = C.gold; g.font = F.body; g.textAlign = 'left'; g.textBaseline = 'top';
        g.fillText('\u2022', pad + 6, it.y);
        g.fillStyle = C.text;
        it.lines.forEach((l, i) => g.fillText(l, pad + 40, it.y + i * 42));
      } else if (it.kind === 'embed') {
        g.fillStyle = C.card; g.strokeStyle = C.line; g.lineWidth = 2;
        g.beginPath(); g.roundRect ? g.roundRect(pad, it.y, innerW, it.h, 16) : g.rect(pad, it.y, innerW, it.h); g.fill(); g.stroke();
        g.fillStyle = C.dim; g.font = F.small; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(`\u25B6  ${it.label}  \u2014  open the full site to view`, pad + 24, it.y + it.h / 2);
      }
    }
    g.restore();

    // scrollbar
    if (this.maxScroll > 0) {
      const th = Math.max(60, this.viewH * this.viewH / this._contentH);
      const ty = this.contentTop + (this.viewH - th) * (this.scroll / this.maxScroll);
      g.fillStyle = 'rgba(159,216,255,0.5)';
      g.beginPath(); g.roundRect ? g.roundRect(W - 14, ty, 8, th, 4) : g.rect(W - 14, ty, 8, th); g.fill();
    }

    // ---- header ----
    const hg = g.createLinearGradient(0, 0, 0, this.HEADER + this.STATUS);
    hg.addColorStop(0, '#0b1220'); hg.addColorStop(1, 'rgba(11,18,32,0.96)');
    g.fillStyle = hg; g.fillRect(0, 0, W, this.contentTop);
    g.fillStyle = C.line; g.fillRect(0, this.contentTop - 1, W, 2);

    g.textBaseline = 'middle';
    const backOn = this.view === 'article';
    g.fillStyle = backOn ? (this.hoverId === 'back' ? C.ice : C.text) : '#33445f';
    g.font = '600 54px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('\u2039', 70, this.HEADER / 2 - 4);
    g.fillStyle = this.hoverId === 'refresh' ? C.ice : C.text;
    g.font = '600 46px system-ui, sans-serif';
    g.fillText('\u27F3', W - 75, this.HEADER / 2 - 2);

    g.fillStyle = C.gold; g.font = F.ui; g.textAlign = 'center';
    g.fillText('goodfaith.church/post', W / 2, this.HEADER / 2 - 14);
    g.fillStyle = C.dim; g.font = F.small;
    const sub = this.view === 'article' && this.selected ? this.selected.title : 'Good Faith Paradigm \u00B7 Blog';
    const subLines = wrapText((t) => g.measureText(t).width, sub, W - 340);
    g.fillText(subLines[0] + (subLines.length > 1 ? '\u2026' : ''), W / 2, this.HEADER / 2 + 22);

    // status line
    g.textAlign = 'left'; g.font = F.small;
    const live = this.mode === 'live';
    g.fillStyle = live ? '#7dffb2' : C.dim;
    const age = this.fetchedAt ? ` \u00B7 updated ${ageLabel(this.fetchedAt)}` : '';
    g.fillText(this.loading ? 'LOADING\u2026' : `${live ? '\u25CF LIVE' : '\u25CB SNAPSHOT'}${age}`, pad, this.HEADER + this.STATUS / 2 + 1);
    g.textAlign = 'right'; g.fillStyle = C.dim;
    g.fillText(`${this.posts.length} posts`, W - pad, this.HEADER + this.STATUS / 2 + 1);

    // ---- footer ----
    const fy = H - this.FOOTER;
    g.fillStyle = 'rgba(8,12,22,0.97)'; g.fillRect(0, fy, W, this.FOOTER);
    g.fillStyle = C.line; g.fillRect(0, fy, W, 2);
    const regs = this._regions();
    const reg = (id) => regs.find((r) => r.id === id);
    this._button(g, reg('site'), 'Open full site', this.hoverId === 'site');
    this._button(g, reg('top'), '\u25B2 Top', this.hoverId === 'top', this.maxScroll > 0);
    this._button(g, reg('close'), 'Close', this.hoverId === 'close');
  }

  _drawCard(g, it, pad, innerW) {
    const hi = this.hoverId === `post:${it.id}`;
    g.fillStyle = hi ? C.cardHi : C.card;
    g.strokeStyle = hi ? C.ice : C.line; g.lineWidth = hi ? 3 : 2;
    g.beginPath(); g.roundRect ? g.roundRect(pad, it.y, innerW, it.h, 20) : g.rect(pad, it.y, innerW, it.h); g.fill(); g.stroke();

    const p = it.post;
    const tw = 200, tx = pad + 16, ty = it.y + 16, th = it.h - 32;
    const im = this._img(p.image);
    g.save();
    g.beginPath(); g.roundRect ? g.roundRect(tx, ty, tw, th, 12) : g.rect(tx, ty, tw, th); g.clip();
    if (im) {
      const s = Math.max(tw / im.width, th / im.height);
      g.drawImage(im, tx + (tw - im.width * s) / 2, ty + (th - im.height * s) / 2, im.width * s, im.height * s);
    } else {
      g.fillStyle = '#0a1426'; g.fillRect(tx, ty, tw, th);
      g.fillStyle = C.gold; g.font = '700 70px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('\u271D', tx + tw / 2, ty + th / 2);
    }
    g.restore();

    const x = tx + tw + 24, w = innerW - tw - 16 - 24 - 16;
    const meas = (t) => g.measureText(t).width;
    g.font = F.cardTitle;
    const tl = wrapText(meas, p.title, w).slice(0, 2);
    g.fillStyle = C.text; g.textAlign = 'left'; g.textBaseline = 'top';
    tl.forEach((l, i) => g.fillText(l, x, it.y + 18 + i * 40));
    const ty2 = it.y + 18 + tl.length * 40 + 4;
    g.font = F.meta; g.fillStyle = C.gold;
    g.fillText(`${dateLabel(p.date)}${p.readMinutes ? `  \u00B7  ${p.readMinutes} min` : ''}`, x, ty2);
    g.font = F.small; g.fillStyle = C.dim;
    const room = Math.max(1, Math.floor((it.y + it.h - 14 - (ty2 + 36)) / 30));
    const ex = wrapText(meas, p.excerpt || '', w).slice(0, Math.min(room, 3));
    ex.forEach((l, i) => g.fillText(l + (i === ex.length - 1 && wrapText(meas, p.excerpt || '', w).length > ex.length ? '\u2026' : ''), x, ty2 + 36 + i * 30));
  }

  dispose() { this.texture.dispose(); }
}
