import * as THREE from 'three';
import { createGlassPanel } from './etchedGlass.js';

const C = { bg0: '#070a12', bg1: '#0d1422', text: '#eaf4ff', dim: '#9db4d0', gold: '#e8c982', ice: '#9fd8ff', line: 'rgba(190,225,255,0.22)', btn: '#142036', btnHi: '#27406b', accent: '#3a2a10', accentHi: '#6b4a14' };

/**
 * The Theophany Menu: one etched-glass panel, one canvas texture (single draw call for every button).
 * Items are plain data; labels may depend on live state via getState().
 */
export class TheophanyMenu {
  constructor({ getState = () => ({}), onAction = () => {}, width = 0.92, bezel = 0.05 } = {}) {
    this.getState = getState;
    this.onAction = onAction;
    this.CW = 1024;
    this.rows = this._buildRows();
    this.CH = this._measureHeight();
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.CW; this.canvas.height = this.CH;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    const sw = width - 2 * bezel, sh = sw * this.CH / this.CW;
    this.panel = createGlassPanel({ w: width, h: sh + 2 * bezel, bezel, radius: 0.04, depth: 0.014, screenTexture: this.texture });
    this.group = this.panel.group;
    this.screen = this.panel.screen;
    this.screen.userData.panelRef = this;
    this.group.visible = false;
    this.visible = false;
    this.hoverId = null;
    this._sig = '';
    this._zones = [];
    this._dirty = true;
  }

  _buildRows() {
    // Each row: { label?: section title, cells: [{id, label, span, accent}] }
    return [
      { section: 'EXPLORE', cells: [
        { id: 'tour', label: 'Guided Tour' }, { id: 'exhibit', label: 'Centerpiece' },
        { id: 'trees', label: 'Trees' }, { id: 'fountain', label: 'Fountain & Drones' } ] },
      { section: 'SHOW', cells: [
        { id: 'nextAct', label: 'Next Drone Act' }, { id: 'lights', label: 'Light Mode', span: 2, dyn: 'lights' }, { id: 'mute', label: 'Mute', dyn: 'mute' } ] },
      { section: 'LUX', cells: [
        { id: 'lux', label: 'Ask Lux' }, { id: 'narration', label: 'Pause / Resume' }, { id: 'replay', label: 'Replay' }, { id: 'skip', label: 'Skip' } ] },
      { section: 'WEB', cells: [
        { id: 'browser', label: 'Browser  \u00B7  goodfaith.church/post', span: 4, accent: true } ] },
      { section: 'COMFORT', cells: [
        { id: 'locomotion', label: 'Move', dyn: 'locomotion' }, { id: 'turn', label: 'Turn', dyn: 'turn' },
        { id: 'vignette', label: 'Vignette', dyn: 'vignette' }, { id: 'legend', label: 'Controller Legend' } ] },
      { cells: [ { id: 'close', label: 'Close Menu', span: 4 } ], footer: true },
    ];
  }

  _geom() {
    const pad = 44, gap = 16, colW = (this.CW - pad * 2 - gap * 3) / 4;
    const headerH = 120, secH = 44, rowH = 100, rowGap = 14;
    return { pad, gap, colW, headerH, secH, rowH, rowGap };
  }

  _measureHeight() {
    const G = this._geom();
    let y = G.headerH;
    for (const r of this.rows) y += (r.section ? G.secH : 8) + G.rowH + G.rowGap;
    return Math.round(y + 24);
  }

  _layout() {
    const G = this._geom();
    const zones = [];
    let y = G.headerH;
    for (const r of this.rows) {
      if (r.section) y += G.secH; else y += 8;
      let col = 0;
      for (const c of r.cells) {
        const span = c.span || 1;
        const x = G.pad + col * (G.colW + G.gap);
        const w = G.colW * span + G.gap * (span - 1);
        zones.push({ ...c, x, y, w, h: G.rowH });
        col += span;
      }
      y += G.rowH + G.rowGap;
    }
    return zones;
  }

  _labels(st) {
    return {
      lights: `Light: ${st.lightName || 'Warm'}`,
      mute: st.muted ? 'Unmute' : 'Mute',
      locomotion: `Move: ${st.locomotion === 'teleport' ? 'Teleport' : 'Smooth'}`,
      turn: `Turn: ${st.turn === 'smooth' ? 'Smooth' : 'Snap'}`,
      vignette: `Vignette: ${st.vignette === false ? 'Off' : 'On'}`,
    };
  }

  _signature(st) { return JSON.stringify([st.lightName, st.muted, st.locomotion, st.turn, st.vignette, this.hoverId]); }

  hitTest(u, v) {
    const x = u * this.CW, y = v * this.CH;
    for (const z of this._zones) if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
    return null;
  }

  hover(u, v) {
    const z = (u == null) ? null : this.hitTest(u, v);
    const id = z ? z.id : null;
    if (id !== this.hoverId) { this.hoverId = id; this._dirty = true; }
    return z;
  }

  click(u, v) {
    const z = this.hitTest(u, v);
    if (z) this.onAction(z.id);
    return z;
  }

  /** Place in front of the viewer, facing them, at chest height. */
  placeInFront(camera, dist = 1.55) {
    const p = new THREE.Vector3(); camera.getWorldPosition(p);
    const q = new THREE.Quaternion(); camera.getWorldQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q); fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    this.group.position.set(p.x + fwd.x * dist, Math.min(1.75, Math.max(1.15, p.y - 0.12)), p.z + fwd.z * dist);
    this.group.lookAt(p.x, this.group.position.y, p.z);
  }

  open(camera) { this.placeInFront(camera); this.visible = true; this.group.visible = true; this._dirty = true; }
  close() { this.visible = false; this.group.visible = false; this.hoverId = null; }
  toggle(camera) { this.visible ? this.close() : this.open(camera); return this.visible; }

  tick() {
    if (!this.visible) return false;
    const st = this.getState();
    const sig = this._signature(st);
    if (!this._dirty && sig === this._sig) return false;
    this._sig = sig; this._dirty = false;
    this.draw(st);
    this.texture.needsUpdate = true;
    return true;
  }

  draw(st) {
    const g = this.ctx, W = this.CW, H = this.CH;
    this._zones = this._layout();
    const labels = this._labels(st);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, C.bg1); bg.addColorStop(1, C.bg0);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    // header
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = C.gold; g.font = '700 50px Georgia, serif';
    g.fillText('THEOPHANY MENU', W / 2, 52);
    g.fillStyle = C.dim; g.font = '500 24px system-ui, sans-serif';
    g.fillText('The Physics of Theophany  \u00B7  Miracles of the Holy Spirit', W / 2, 92);
    g.fillStyle = C.line; g.fillRect(44, 112, W - 88, 2);

    // sections
    const G = this._geom();
    let y = G.headerH;
    for (const r of this.rows) {
      if (r.section) {
        g.fillStyle = C.ice; g.font = '700 23px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(r.section, G.pad + 4, y + G.secH / 2 + 4);
        y += G.secH;
      } else y += 8;
      y += G.rowH + G.rowGap;
    }

    // buttons
    for (const z of this._zones) {
      const hi = z.id === this.hoverId;
      const label = (z.dyn && labels[z.dyn]) || z.label;
      g.fillStyle = z.accent ? (hi ? C.accentHi : C.accent) : (hi ? C.btnHi : C.btn);
      g.strokeStyle = hi ? C.ice : (z.accent ? C.gold : C.line);
      g.lineWidth = hi ? 4 : 2;
      g.beginPath();
      g.roundRect ? g.roundRect(z.x, z.y, z.w, z.h, 20) : g.rect(z.x, z.y, z.w, z.h);
      g.fill(); g.stroke();
      g.fillStyle = z.accent ? '#fff1c9' : C.text;
      g.font = (z.span || 1) >= 3 ? '700 38px Georgia, serif' : '600 29px system-ui, "Segoe UI", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      // shrink long labels to fit
      let f = (z.span || 1) >= 3 ? 38 : 29;
      while (g.measureText(label).width > z.w - 28 && f > 18) { f -= 2; g.font = g.font.replace(/\d+px/, `${f}px`); }
      g.fillText(label, z.x + z.w / 2, z.y + z.h / 2 + 1);
    }
  }

  dispose() { this.texture.dispose(); this.panel.dispose(); }
}
