import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Deterministic PRNG so procedural stone/wood/medallions look consistent and rich
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Safely merge an array of BufferGeometries (normalizing indexed/non-indexed & UV/normal sets)
 * and dispose the intermediate clones so mergeGeometries never returns null.
 */
export function mergeStatic(geos) {
  if (!geos || !geos.length) return new THREE.BufferGeometry();
  const normalized = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes (e.g. tangent/color) that might mismatch across primitives
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    src.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  return merged;
}

/** Fast ImageData pixel grain — ~15x faster than thousands of Canvas2D fillRect calls. */
function applyPixelNoise(g, w, h, rand, amount, monochrome = false) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    if (monochrome) {
      const v = Math.min(255, Math.max(0, d[i] + n));
      d[i] = d[i + 1] = d[i + 2] = v;
    } else {
      d[i] = Math.min(255, Math.max(0, d[i] + n));
      d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n * 0.94));
      d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n * 0.86));
    }
  }
  g.putImageData(img, 0, 0);
}

export function makeCanvasTex(w, h, draw, { repeat = [1, 1], srgb = true, wrap = THREE.RepeatWrapping, anisotropy = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = wrap;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = anisotropy;
  return t;
}

export function textTexture(lines, {
  w = 1024, h = 256, font = 'Georgia, serif', color = '#f0d89d',
  bg = null, border = null, sizes = null, letterSpacing = 0
} = {}) {
  return makeCanvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (border) {
      g.strokeStyle = border; g.lineWidth = 6;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.lineWidth = 2; g.strokeRect(20, 20, w - 40, h - 40);
    }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const s = sizes ? sizes[i] : h / (n + 1.5);
      g.font = `600 ${s}px ${font}`;
      const y = (h / (n + 1)) * (i + 1);
      if (letterSpacing > 0) {
        const chars = [...ln];
        const total = chars.reduce((acc, ch) => acc + g.measureText(ch).width + letterSpacing, -letterSpacing);
        let x = w / 2 - total / 2;
        for (const ch of chars) {
          const cw = g.measureText(ch).width;
          g.fillText(ch, x + cw / 2, y);
          x += cw + letterSpacing;
        }
      } else {
        g.fillText(ln, w / 2, y);
      }
    });
  }, { wrap: THREE.ClampToEdgeWrapping });
}

let _glowTex = null;
export function glowSprite() {
  if (_glowTex) return _glowTex;
  _glowTex = makeCanvasTex(96, 96, (g) => {
    const grd = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    grd.addColorStop(0.0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.2, 'rgba(255,255,255,0.88)');
    grd.addColorStop(0.48, 'rgba(255,255,255,0.28)');
    grd.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 96, 96);
  }, { wrap: THREE.ClampToEdgeWrapping, anisotropy: 1 });
  return _glowTex;
}

let _snowTex = null;
export function snowflakeSprite() {
  if (_snowTex) return _snowTex;
  _snowTex = makeCanvasTex(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.35, 'rgba(225,240,255,0.55)');
    grd.addColorStop(1, 'rgba(200,225,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.moveTo(32, 32);
      g.lineTo(32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20);
      g.stroke();
    }
  }, { wrap: THREE.ClampToEdgeWrapping, anisotropy: 1 });
  return _snowTex;
}

function makeLanternPoolTex() {
  // Soft warm golden light pool decal baked for courtyard pavers (replaces 6 PointLights!)
  return makeCanvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0.0, 'rgba(255,212,138,0.58)');
    grd.addColorStop(0.35, 'rgba(255,192,108,0.26)');
    grd.addColorStop(0.75, 'rgba(255,170,86,0.06)');
    grd.addColorStop(1.0, 'rgba(255,170,86,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }, { wrap: THREE.ClampToEdgeWrapping, anisotropy: 1 });
}

function makeMasonrySet({ seed, base, rows, cols, mortarColor, roughBase, wetPatches = false, repeat = [1, 1] }) {
  const rand = mulberry32(seed);
  const W = 512, H = 512;
  const BW = 256, BH = 256; // Half-res bump & roughness maps (4x less VRAM & faster load)
  const blocks = [];
  const bh = 1 / rows, bw = 1 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let c = -1; c <= cols; c++) {
      blocks.push({
        x: c * bw + off, y: r * bh, w: bw, h: bh,
        dv: (rand() - 0.5) * 24,
        warmth: (rand() - 0.5) * 10,
        rough: roughBase + (rand() - 0.5) * 0.14,
        depth: 0.72 + rand() * 0.28,
      });
    }
  }

  const map = makeCanvasTex(W, H, (g) => {
    g.fillStyle = mortarColor; g.fillRect(0, 0, W, H);
    for (const b of blocks) {
      const bx = b.x * W, by = b.y * H, bww = b.w * W, bhh = b.h * H;
      const r = Math.min(255, Math.max(0, base[0] + b.dv + b.warmth));
      const gr = Math.min(255, Math.max(0, base[1] + b.dv));
      const bl = Math.min(255, Math.max(0, base[2] + b.dv - b.warmth * 0.6));
      const grad = g.createLinearGradient(bx, by, bx + bww, by + bhh);
      grad.addColorStop(0, `rgb(${r + 8},${gr + 7},${bl + 5})`);
      grad.addColorStop(1, `rgb(${r - 8},${gr - 8},${bl - 7})`);
      g.fillStyle = grad;
      g.fillRect(bx + 2.5, by + 2.5, bww - 5, bhh - 5);
    }
    for (let v = 0; v < 20; v++) {
      g.strokeStyle = `rgba(90,72,54,${0.05 + rand() * 0.06})`;
      g.lineWidth = 1 + rand() * 1.4;
      g.beginPath();
      let x = rand() * W, y = rand() * H;
      g.moveTo(x, y);
      for (let s = 0; s < 4; s++) { x += (rand() - 0.5) * 60; y += (rand() - 0.5) * 35; g.lineTo(x, y); }
      g.stroke();
    }
    applyPixelNoise(g, W, H, rand, 18, false);
  }, { repeat, srgb: true });

  const bumpMap = makeCanvasTex(BW, BH, (g) => {
    g.fillStyle = '#181818'; g.fillRect(0, 0, BW, BH);
    for (const b of blocks) {
      const bx = b.x * BW, by = b.y * BH, bww = b.w * BW, bhh = b.h * BH;
      const val = Math.floor(170 + b.depth * 60);
      g.fillStyle = `rgb(${val},${val},${val})`;
      g.fillRect(bx + 2, by + 2, bww - 4, bhh - 4);
      g.strokeStyle = `rgb(${val - 45},${val - 45},${val - 45})`;
      g.lineWidth = 1.5;
      g.strokeRect(bx + 2, by + 2, bww - 4, bhh - 4);
    }
    applyPixelNoise(g, BW, BH, rand, 24, true);
  }, { repeat, srgb: false, anisotropy: 2 });

  const roughnessMap = makeCanvasTex(BW, BH, (g) => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, BW, BH);
    for (const b of blocks) {
      const bx = b.x * BW, by = b.y * BH, bww = b.w * BW, bhh = b.h * BH;
      const v = Math.floor(Math.min(1, Math.max(0.12, b.rough)) * 255);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(bx + 1.5, by + 1.5, bww - 3, bhh - 3);
    }
    if (wetPatches) {
      for (let p = 0; p < 14; p++) {
        const px = rand() * BW, py = rand() * BH, pr = 18 + rand() * 44;
        const grd = g.createRadialGradient(px, py, 1, px, py, pr);
        grd.addColorStop(0, 'rgba(42,42,42,0.85)');
        grd.addColorStop(1, 'rgba(42,42,42,0)');
        g.fillStyle = grd; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
  }, { repeat, srgb: false, anisotropy: 2 });

  return { map, bumpMap, roughnessMap };
}

function makeWoodSet(seed = 41) {
  const rand = mulberry32(seed);
  const W = 256, H = 256;
  const map = makeCanvasTex(W, H, (g) => {
    for (let y = 0; y < H; y++) {
      const wave = Math.sin(y * 0.16) * 14 + Math.sin(y * 0.46) * 6;
      g.fillStyle = `rgb(${74 + wave * 0.9},${38 + wave * 0.5},${18 + wave * 0.25})`;
      g.fillRect(0, y, W, 1);
    }
    for (let i = 0; i < 64; i++) {
      g.strokeStyle = `rgba(28,12,4,${0.12 + rand() * 0.2})`;
      g.lineWidth = 1 + rand() * 1.5;
      g.beginPath();
      const y0 = rand() * H;
      g.moveTo(0, y0);
      g.bezierCurveTo(W * 0.33, y0 + (rand() - 0.5) * 14, W * 0.66, y0 + (rand() - 0.5) * 14, W, y0);
      g.stroke();
    }
  }, { repeat: [3, 1], srgb: true });

  const bumpMap = makeCanvasTex(W, H, (g) => {
    for (let y = 0; y < H; y += 2) {
      const v = Math.floor(128 + Math.sin(y * 0.34) * 35 + (rand() - 0.5) * 18);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, W, 2);
    }
  }, { repeat: [3, 1], srgb: false, anisotropy: 2 });

  return { map, bumpMap };
}

function makeOakDoorSet(seed = 77) {
  const rand = mulberry32(seed);
  const W = 256, H = 256;
  const planks = 6, pw = W / planks;
  const map = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#231309'; g.fillRect(0, 0, W, H);
    for (let p = 0; p < planks; p++) {
      const tone = (rand() - 0.5) * 16;
      g.fillStyle = `rgb(${56 + tone},${33 + tone * 0.6},${17 + tone * 0.3})`;
      g.fillRect(p * pw + 1.5, 0, pw - 3, H);
      for (let i = 0; i < 20; i++) {
        g.strokeStyle = `rgba(18,8,3,${0.15 + rand() * 0.22})`;
        g.beginPath();
        const x = p * pw + 3 + rand() * (pw - 6);
        g.moveTo(x, 0); g.lineTo(x + (rand() - 0.5) * 4, H); g.stroke();
      }
    }
  }, { srgb: true });

  const bumpMap = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#181818'; g.fillRect(0, 0, W, H);
    for (let p = 0; p < planks; p++) {
      g.fillStyle = '#c8c8c8'; g.fillRect(p * pw + 2, 0, pw - 4, H);
    }
    applyPixelNoise(g, W, H, rand, 32, true);
  }, { srgb: false, anisotropy: 2 });

  return { map, bumpMap };
}

function makeFiligreeLatticeSet() {
  const W = 256, H = 1024;
  const drawPattern = (g, bg, stroke, accent) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (bg === '#fff7e6') {
      const grd = g.createLinearGradient(0, 0, W, 0);
      grd.addColorStop(0, '#ead8b8');
      grd.addColorStop(0.22, '#fff9ec');
      grd.addColorStop(0.5, '#ffffff');
      grd.addColorStop(0.78, '#fff9ec');
      grd.addColorStop(1, '#ead8b8');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
    }
    g.strokeStyle = stroke;
    const step = 128;
    for (let y = 0; y < H; y += step) {
      const cy = y + step / 2;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(W / 2, y + 8); g.lineTo(W - 22, cy); g.lineTo(W / 2, y + step - 8); g.lineTo(22, cy);
      g.closePath(); g.stroke();
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(W / 2, y + 26); g.lineTo(W - 44, cy); g.lineTo(W / 2, y + step - 26); g.lineTo(44, cy);
      g.closePath(); g.stroke();
      g.beginPath(); g.arc(W / 2, cy, 24, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(W / 2, cy, 10, 0, Math.PI * 2); g.stroke();
      g.beginPath();
      g.moveTo(22, cy); g.lineTo(W - 22, cy);
      g.moveTo(W / 2, y + 8); g.lineTo(W / 2, y + step - 8);
      g.stroke();
      g.fillStyle = accent;
      for (const [dx, dy] of [[30, y + 18], [W - 30, y + 18], [30, y + step - 18], [W - 30, y + step - 18]]) {
        g.beginPath(); g.arc(dx, dy, 4.5, 0, Math.PI * 2); g.fill();
      }
    }
    g.strokeStyle = accent; g.lineWidth = 10;
    g.strokeRect(10, 4, W - 20, H - 8);
    g.lineWidth = 3;
    g.strokeRect(22, 12, W - 44, H - 24);
  };

  const map = makeCanvasTex(W, H, (g) => drawPattern(g, '#fff7e6', '#6b4c24', '#4a3214'), { srgb: true });
  const emissiveMap = makeCanvasTex(W, H, (g) => drawPattern(g, '#ffe9c2', '#1a1106', '#0c0803'), { srgb: true });
  const bumpMap = makeCanvasTex(W, H, (g) => drawPattern(g, '#505050', '#e0e0e0', '#ffffff'), { srgb: false, anisotropy: 2 });
  return { map, emissiveMap, bumpMap };
}

export const MEDALLION_LORE = [
  { numeral: 'I', title: 'First Light', icon: 'sun', text: 'Medallion I — First Light: The warm luminance of the four alabaster pillars echoes candlelight reflected across vaulted stone.' },
  { numeral: 'II', title: 'Curved Optics', icon: 'arcs', text: 'Medallion II — Curved Optics: Light bending through thick curved glass creates layered caustic contours, inspiring the exhibit silhouette.' },
  { numeral: 'III', title: 'Still Waters', icon: 'waves', text: 'Medallion III — Still Waters: The courtyard fountain mirrors the night sky and shifts color in rhythm with the drones overhead.' },
  { numeral: 'IV', title: 'The Four Pillars', icon: 'pillars', text: 'Medallion IV — Four Pillars: Four filigree light columns frame the central glass pane, balancing warm gilded stone with cool etched crystal.' },
  { numeral: 'V', title: 'Cross Pattée', icon: 'cross', text: 'Medallion V — Cross Pattée: A medieval architectural motif echoing the modal plainchant singing through the vaulted hall.' },
  { numeral: 'VI', title: 'Star of Bethlehem', icon: 'star', text: 'Medallion VI — Star of Bethlehem: The opening formation of the courtyard drone show, rising above the illuminated fountain.' },
  { numeral: 'VII', title: 'Celestial Harp', icon: 'harp', text: 'Medallion VII — Nine-String Harp: Representing harmony between architecture, choral resonance, and choreographed motion.' },
  { numeral: 'VIII', title: 'Etched Crystal', icon: 'diamond', text: 'Medallion VIII — Etched Crystal: Inspired by the diamond glass Christmas ornaments hanging along every perimeter evergreen.' },
  { numeral: 'IX', title: 'Eleven Eleven', icon: '1111', text: 'Medallion IX — 11:11: The emblem engraved at the crest of the exhibit plaque, mirrored in bronze and sky.' },
  { numeral: 'X', title: 'Winter Sanctuary', icon: 'wreath', text: 'Medallion X — Winter Sanctuary: A seasonal gathering place pairing quiet contemplative art indoors with festive celebration outside.' },
];

function drawMedallionIcon(g, icon, cx, cy, r) {
  g.save();
  g.translate(cx, cy);
  if (icon === 'sun') {
    g.beginPath(); g.arc(0, 0, r * 0.3, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath(); g.moveTo(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4);
      g.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); g.stroke();
    }
  } else if (icon === 'arcs') {
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(i * 9, 0, r * 0.55, -0.9, 0.9); g.stroke(); }
  } else if (icon === 'waves') {
    for (let row = -1; row <= 1; row++) {
      g.beginPath();
      for (let x = -r * 0.7; x <= r * 0.7; x += 5) {
        const y = row * 18 + Math.sin(x * 0.1) * 7;
        x === -r * 0.7 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
  } else if (icon === 'pillars') {
    for (const x of [-30, -10, 10, 30]) g.strokeRect(x - 4, -32, 8, 64);
    g.beginPath(); g.moveTo(-42, -36); g.lineTo(42, -36); g.moveTo(-42, 36); g.lineTo(42, 36); g.stroke();
  } else if (icon === 'cross') {
    for (let k = 0; k < 4; k++) {
      g.save(); g.rotate((k * Math.PI) / 2);
      g.beginPath(); g.moveTo(-6, 0); g.lineTo(-19, -45); g.lineTo(19, -45); g.lineTo(6, 0); g.closePath(); g.stroke();
      g.restore();
    }
  } else if (icon === 'star') {
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? (i % 4 === 0 ? r * 0.82 : r * 0.55) : r * 0.2;
      i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath(); g.stroke();
  } else if (icon === 'harp') {
    g.beginPath(); g.moveTo(-26, 35); g.lineTo(-26, -35); g.quadraticCurveTo(16, -40, 28, -16); g.lineTo(10, 35); g.closePath(); g.stroke();
    for (let s = -16; s <= 14; s += 7.5) { g.beginPath(); g.moveTo(s, -25); g.lineTo(s - 3, 32); g.stroke(); }
  } else if (icon === 'diamond') {
    g.beginPath(); g.moveTo(0, -50); g.lineTo(35, 0); g.lineTo(0, 50); g.lineTo(-35, 0); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(-19, -8); g.lineTo(-19, 8); g.moveTo(-13, -8); g.lineTo(-13, 8);
    g.moveTo(13, -8); g.lineTo(13, 8); g.moveTo(19, -8); g.lineTo(19, 8); g.stroke();
  } else if (icon === '1111') {
    g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('11:11', 0, 2);
  } else {
    g.beginPath(); g.arc(0, 0, r * 0.62, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath(); g.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 5, 0, Math.PI * 2); g.stroke();
    }
  }
  g.restore();
}

function makeMedallionTextures(item) {
  const S = 192; // Crisp at 0.34m radius with ~44% less VRAM than 256px
  const drawCoin = (g, isBump) => {
    const cx = S / 2, cy = S / 2;
    const grd = g.createRadialGradient(cx - 18, cy - 18, 8, cx, cy, 92);
    if (isBump) {
      grd.addColorStop(0, '#969696'); grd.addColorStop(0.85, '#686868'); grd.addColorStop(1, '#303030');
    } else {
      grd.addColorStop(0, '#e3be73'); grd.addColorStop(0.65, '#ad833e'); grd.addColorStop(1, '#614318');
    }
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    g.strokeStyle = isBump ? '#f5f5f5' : '#f4d998';
    g.fillStyle = isBump ? '#f5f5f5' : '#f4d998';
    g.lineWidth = 4.5; g.beginPath(); g.arc(cx, cy, 85, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 76, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      g.beginPath(); g.arc(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80, 1.8, 0, Math.PI * 2); g.fill();
    }
    g.lineWidth = 3;
    drawMedallionIcon(g, item.icon, cx, cy - 4, 60);
    g.font = 'bold 16px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(item.numeral, cx, cy + 58);
  };
  return {
    map: makeCanvasTex(S, S, (g) => drawCoin(g, false), { wrap: THREE.ClampToEdgeWrapping }),
    bumpMap: makeCanvasTex(S, S, (g) => drawCoin(g, true), { srgb: false, wrap: THREE.ClampToEdgeWrapping, anisotropy: 2 }),
  };
}

function makeOrnamentEtchingOverlay() {
  return makeCanvasTex(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    g.fillStyle = 'rgba(245, 252, 255, 0.92)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 17px Georgia, serif';
    g.fillText('THE PHYSICS OF THEOPHANY', 256, 405);
    g.font = '500 13px Georgia, serif';
    g.fillText('MIRACLES OF THE HOLY SPIRIT', 256, 427);
  }, { wrap: THREE.ClampToEdgeWrapping });
}

function createOrnamentCompositeTexture() {
  // Single pre-composited texture for all 188 instanced hanging tree ornaments:
  // diamond edge outline + white line art + bottom inscription (replaces 4 separate child meshes!)
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');

  const drawBase = (artImg) => {
    g.clearRect(0, 0, 512, 512);
    // Crisp beveled diamond border rim
    g.strokeStyle = 'rgba(240, 250, 255, 0.9)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(256, 12); g.lineTo(492, 256); g.lineTo(256, 500); g.lineTo(20, 256);
    g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(220, 240, 255, 0.52)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(256, 26); g.lineTo(476, 256); g.lineTo(256, 486); g.lineTo(36, 256);
    g.closePath(); g.stroke();

    // Convert black-background line art to pure white with luminance alpha so glass stays crystal clear
    if (artImg) {
      const tmp = document.createElement('canvas');
      tmp.width = 300; tmp.height = 300;
      const tg = tmp.getContext('2d', { willReadFrequently: true });
      tg.drawImage(artImg, 0, 0, 300, 300);
      const id = tg.getImageData(0, 0, 300, 300);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = d[i];
        const a = lum > 28 ? Math.min(255, Math.floor((lum - 28) * 1.35)) : 0;
        d[i] = 246; d[i + 1] = 252; d[i + 2] = 255; d[i + 3] = a;
      }
      tg.putImageData(id, 0, 0);
      g.drawImage(tmp, 106, 98);
    }

    // Fine bottom inscription matching ornaments-photo.jpg
    g.fillStyle = 'rgba(245, 252, 255, 0.95)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 16px Georgia, serif';
    g.fillText('THE PHYSICS OF THEOPHANY', 256, 412);
    g.font = '500 12px Georgia, serif';
    g.fillText('MIRACLES OF THE HOLY SPIRIT', 256, 432);
  };

  drawBase(null);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return {
    texture: tex,
    setArtImage(img) {
      drawBase(img);
      tex.needsUpdate = true;
    },
  };
}

export function createTextures(loader) {
  const composite = createOrnamentCompositeTexture();
  const artTex = loader.load('assets/theophany-lineart.jpg', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (t.image) composite.setArtImage(t.image);
  });

  const wallStone = makeMasonrySet({
    seed: 101, base: [194, 174, 144], rows: 8, cols: 4,
    mortarColor: '#5c4d3b', roughBase: 0.84, repeat: [4, 1.5],
  });
  const archStone = makeMasonrySet({
    seed: 202, base: [204, 184, 152], rows: 6, cols: 3,
    mortarColor: '#665440', roughBase: 0.78, repeat: [1, 2.5],
  });
  const hallFloor = makeMasonrySet({
    seed: 303, base: [164, 148, 126], rows: 4, cols: 4,
    mortarColor: '#6b5c49', roughBase: 0.30, repeat: [7, 8],
  });
  const yardPavers = makeMasonrySet({
    seed: 404, base: [82, 80, 84], rows: 6, cols: 6,
    mortarColor: '#242228', roughBase: 0.78, wetPatches: true, repeat: [9, 7],
  });
  const vaultStone = makeMasonrySet({
    seed: 505, base: [182, 162, 134], rows: 8, cols: 6,
    mortarColor: '#4e4032', roughBase: 0.88, repeat: [6, 4],
  });

  const wood = makeWoodSet(41);
  const oak = makeOakDoorSet(77);
  const lattice = makeFiligreeLatticeSet();
  const medallions = MEDALLION_LORE.map((item) => ({ ...item, ...makeMedallionTextures(item) }));
  const ornamentLabel = makeOrnamentEtchingOverlay();
  const lanternPool = makeLanternPoolTex();

  return {
    artTex,
    wallStone,
    archStone,
    hallFloor,
    yardPavers,
    vaultStone,
    wood,
    oak,
    lattice,
    medallions,
    ornamentLabel,
    ornamentComposite: composite.texture,
    lanternPool,
  };
}
