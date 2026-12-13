import * as THREE from 'three';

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

export function makeCanvasTex(w, h, draw, { repeat = [1, 1], srgb = true, wrap = THREE.RepeatWrapping } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = wrap;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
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
  _glowTex = makeCanvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0.0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.18, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.32)');
    grd.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }, { wrap: THREE.ClampToEdgeWrapping });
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
  }, { wrap: THREE.ClampToEdgeWrapping });
  return _snowTex;
}

function makeMasonrySet({ seed, base, rows, cols, mortarColor, roughBase, wetPatches = false, repeat = [1, 1] }) {
  const rand = mulberry32(seed);
  const W = 512, H = 512;
  const blocks = [];
  const bh = H / rows, bw = W / cols;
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
      const r = Math.min(255, Math.max(0, base[0] + b.dv + b.warmth));
      const gr = Math.min(255, Math.max(0, base[1] + b.dv));
      const bl = Math.min(255, Math.max(0, base[2] + b.dv - b.warmth * 0.6));
      const grad = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      grad.addColorStop(0, `rgb(${r + 8},${gr + 7},${bl + 5})`);
      grad.addColorStop(1, `rgb(${r - 8},${gr - 8},${bl - 7})`);
      g.fillStyle = grad;
      g.fillRect(b.x + 2.5, b.y + 2.5, b.w - 5, b.h - 5);
    }
    // fine limestone grain + subtle stone veining
    for (let i = 0; i < 11000; i++) {
      const x = rand() * W, y = rand() * H;
      const bright = rand() > 0.5 ? 255 : 20;
      g.fillStyle = `rgba(${bright},${bright * 0.94},${bright * 0.85},${0.02 + rand() * 0.05})`;
      g.fillRect(x, y, 1 + rand() * 2, 1 + rand() * 2);
    }
    for (let v = 0; v < 24; v++) {
      g.strokeStyle = `rgba(90,72,54,${0.05 + rand() * 0.06})`;
      g.lineWidth = 1 + rand() * 1.5;
      g.beginPath();
      let x = rand() * W, y = rand() * H;
      g.moveTo(x, y);
      for (let s = 0; s < 5; s++) { x += (rand() - 0.5) * 60; y += (rand() - 0.5) * 35; g.lineTo(x, y); }
      g.stroke();
    }
  }, { repeat, srgb: true });

  const bumpMap = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#181818'; g.fillRect(0, 0, W, H);
    for (const b of blocks) {
      const val = Math.floor(170 + b.depth * 60);
      g.fillStyle = `rgb(${val},${val},${val})`;
      g.fillRect(b.x + 3.5, b.y + 3.5, b.w - 7, b.h - 7);
      // subtle beveled edge highlight
      g.strokeStyle = `rgb(${val - 45},${val - 45},${val - 45})`;
      g.lineWidth = 2;
      g.strokeRect(b.x + 3.5, b.y + 3.5, b.w - 7, b.h - 7);
    }
    for (let i = 0; i < 9000; i++) {
      const c = Math.floor(rand() * 255);
      g.fillStyle = `rgba(${c},${c},${c},0.08)`;
      g.fillRect(rand() * W, rand() * H, 2, 2);
    }
  }, { repeat, srgb: false });

  const roughnessMap = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, W, H);
    for (const b of blocks) {
      const v = Math.floor(Math.min(1, Math.max(0.12, b.rough)) * 255);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
    }
    if (wetPatches) {
      for (let p = 0; p < 14; p++) {
        const px = rand() * W, py = rand() * H, pr = 35 + rand() * 85;
        const grd = g.createRadialGradient(px, py, 2, px, py, pr);
        grd.addColorStop(0, 'rgba(42,42,42,0.85)');
        grd.addColorStop(1, 'rgba(42,42,42,0)');
        g.fillStyle = grd; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
  }, { repeat, srgb: false });

  return { map, bumpMap, roughnessMap };
}

function makeWoodSet(seed = 41) {
  const rand = mulberry32(seed);
  const W = 512, H = 512;
  const map = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#472512'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y++) {
      const wave = Math.sin(y * 0.08) * 14 + Math.sin(y * 0.23) * 6;
      const r = 74 + wave * 0.9, gr = 38 + wave * 0.5, b = 18 + wave * 0.25;
      g.fillStyle = `rgb(${r},${gr},${b})`;
      g.fillRect(0, y, W, 1);
    }
    for (let i = 0; i < 120; i++) {
      g.strokeStyle = `rgba(28,12,4,${0.12 + rand() * 0.2})`;
      g.lineWidth = 1 + rand() * 2;
      g.beginPath();
      const y0 = rand() * H;
      g.moveTo(0, y0);
      g.bezierCurveTo(W * 0.33, y0 + (rand() - 0.5) * 18, W * 0.66, y0 + (rand() - 0.5) * 18, W, y0);
      g.stroke();
    }
  }, { repeat: [3, 1], srgb: true });

  const bumpMap = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 2) {
      const v = Math.floor(128 + Math.sin(y * 0.17) * 35 + (rand() - 0.5) * 20);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, W, 2);
    }
  }, { repeat: [3, 1], srgb: false });

  return { map, bumpMap };
}

function makeOakDoorSet(seed = 77) {
  const rand = mulberry32(seed);
  const W = 512, H = 512;
  const planks = 6;
  const pw = W / planks;
  const map = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#231309'; g.fillRect(0, 0, W, H);
    for (let p = 0; p < planks; p++) {
      const tone = (rand() - 0.5) * 16;
      g.fillStyle = `rgb(${56 + tone},${33 + tone * 0.6},${17 + tone * 0.3})`;
      g.fillRect(p * pw + 2, 0, pw - 4, H);
      for (let i = 0; i < 36; i++) {
        g.strokeStyle = `rgba(18,8,3,${0.15 + rand() * 0.25})`;
        g.beginPath();
        const x = p * pw + 4 + rand() * (pw - 8);
        g.moveTo(x, 0); g.lineTo(x + (rand() - 0.5) * 6, H); g.stroke();
      }
    }
  }, { srgb: true });

  const bumpMap = makeCanvasTex(W, H, (g) => {
    g.fillStyle = '#181818'; g.fillRect(0, 0, W, H);
    for (let p = 0; p < planks; p++) {
      g.fillStyle = '#c8c8c8';
      g.fillRect(p * pw + 3, 0, pw - 6, H);
    }
    for (let i = 0; i < 4000; i++) {
      const v = Math.floor(100 + rand() * 120);
      g.fillStyle = `rgba(${v},${v},${v},0.16)`;
      g.fillRect(rand() * W, rand() * H, 1.5, 16);
    }
  }, { srgb: false });

  return { map, bumpMap };
}

function makeFiligreeLatticeSet() {
  // Matches exhibit-concept.jpg: luminous warm-white backlit alabaster behind delicate bronze latticework
  const W = 256, H = 1024;
  const drawPattern = (g, bg, stroke, accent) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // warm center glow gradient on alabaster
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
      // outer diamond
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(W / 2, y + 8); g.lineTo(W - 22, cy); g.lineTo(W / 2, y + step - 8); g.lineTo(22, cy);
      g.closePath(); g.stroke();
      // inner concentric diamond
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(W / 2, y + 26); g.lineTo(W - 44, cy); g.lineTo(W / 2, y + step - 26); g.lineTo(44, cy);
      g.closePath(); g.stroke();
      // crossing arcs (quatrefoil)
      g.beginPath(); g.arc(W / 2, cy, 24, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(W / 2, cy, 10, 0, Math.PI * 2); g.stroke();
      // cardinal filigree spokes
      g.beginPath();
      g.moveTo(22, cy); g.lineTo(W - 22, cy);
      g.moveTo(W / 2, y + 8); g.lineTo(W / 2, y + step - 8);
      g.stroke();
      // corner scrollwork dots
      g.fillStyle = accent;
      for (const [dx, dy] of [[30, y + 18], [W - 30, y + 18], [30, y + step - 18], [W - 30, y + step - 18]]) {
        g.beginPath(); g.arc(dx, dy, 4.5, 0, Math.PI * 2); g.fill();
      }
    }
    // outer border frame
    g.strokeStyle = accent; g.lineWidth = 10;
    g.strokeRect(10, 4, W - 20, H - 8);
    g.lineWidth = 3;
    g.strokeRect(22, 12, W - 44, H - 24);
  };

  const map = makeCanvasTex(W, H, (g) => drawPattern(g, '#fff7e6', '#6b4c24', '#4a3214'), { srgb: true });
  const emissiveMap = makeCanvasTex(W, H, (g) => drawPattern(g, '#ffe9c2', '#1a1106', '#0c0803'), { srgb: true });
  const bumpMap = makeCanvasTex(W, H, (g) => drawPattern(g, '#505050', '#e0e0e0', '#ffffff'), { srgb: false });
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
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.arc(i * 12, 0, r * 0.55, -0.9, 0.9); g.stroke();
    }
  } else if (icon === 'waves') {
    for (let row = -1; row <= 1; row++) {
      g.beginPath();
      for (let x = -r * 0.7; x <= r * 0.7; x += 6) {
        const y = row * 24 + Math.sin(x * 0.08) * 10;
        x === -r * 0.7 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
  } else if (icon === 'pillars') {
    for (const x of [-42, -15, 15, 42]) {
      g.strokeRect(x - 6, -44, 12, 88);
    }
    g.beginPath(); g.moveTo(-58, -48); g.lineTo(58, -48); g.moveTo(-58, 48); g.lineTo(58, 48); g.stroke();
  } else if (icon === 'cross') {
    for (let k = 0; k < 4; k++) {
      g.save(); g.rotate((k * Math.PI) / 2);
      g.beginPath(); g.moveTo(-8, 0); g.lineTo(-26, -62); g.lineTo(26, -62); g.lineTo(8, 0); g.closePath(); g.stroke();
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
    g.beginPath(); g.moveTo(-36, 48); g.lineTo(-36, -48); g.quadraticCurveTo(22, -55, 38, -22); g.lineTo(14, 48); g.closePath(); g.stroke();
    for (let s = -22; s <= 18; s += 10) { g.beginPath(); g.moveTo(s, -34); g.lineTo(s - 4, 44); g.stroke(); }
  } else if (icon === 'diamond') {
    g.beginPath(); g.moveTo(0, -68); g.lineTo(48, 0); g.lineTo(0, 68); g.lineTo(-48, 0); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(-26, -10); g.lineTo(-26, 10); g.moveTo(-18, -10); g.lineTo(-18, 10);
    g.moveTo(18, -10); g.lineTo(18, 10); g.moveTo(26, -10); g.lineTo(26, 10); g.stroke();
  } else if (icon === '1111') {
    g.font = 'bold 48px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('11:11', 0, 2);
  } else {
    g.beginPath(); g.arc(0, 0, r * 0.62, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath(); g.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 7, 0, Math.PI * 2); g.stroke();
    }
  }
  g.restore();
}

function makeMedallionTextures(item) {
  const S = 256;
  const drawCoin = (g, isBump) => {
    const cx = S / 2, cy = S / 2;
    const grd = g.createRadialGradient(cx - 24, cy - 24, 10, cx, cy, 124);
    if (isBump) {
      grd.addColorStop(0, '#969696'); grd.addColorStop(0.85, '#686868'); grd.addColorStop(1, '#303030');
    } else {
      grd.addColorStop(0, '#e3be73'); grd.addColorStop(0.65, '#ad833e'); grd.addColorStop(1, '#614318');
    }
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    g.strokeStyle = isBump ? '#f5f5f5' : '#f4d998';
    g.fillStyle = isBump ? '#f5f5f5' : '#f4d998';
    g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 114, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, 102, 0, Math.PI * 2); g.stroke();
    // rim beading
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.beginPath(); g.arc(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108, 2.2, 0, Math.PI * 2); g.fill();
    }
    g.lineWidth = 4;
    drawMedallionIcon(g, item.icon, cx, cy - 6, 82);
    g.font = 'bold 20px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(item.numeral, cx, cy + 78);
  };
  return {
    map: makeCanvasTex(S, S, (g) => drawCoin(g, false), { wrap: THREE.ClampToEdgeWrapping }),
    bumpMap: makeCanvasTex(S, S, (g) => drawCoin(g, true), { srgb: false, wrap: THREE.ClampToEdgeWrapping }),
  };
}

function makeOrnamentEtchingOverlay() {
  // Fine etched bottom typography matching ornaments-photo.jpg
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

export function createTextures(loader) {
  const artTex = loader.load('assets/theophany-lineart.jpg', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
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
  };
}
