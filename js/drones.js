import * as THREE from 'three';

// Drone light show: N drones morph between formations sampled from 2D canvas drawings.
const N = 700;

function sampleCanvas(draw, colorFn, w = 200, h = 200) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  draw(g, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  const pts = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (data[(y * w + x) * 4] > 140) pts.push([x / w - 0.5, 0.5 - y / h]);
  }
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const p = pts.length ? pts[Math.floor(Math.random() * pts.length)] : [Math.random() - 0.5, Math.random() - 0.5];
    pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = (Math.random() - 0.5) * 0.02;
    colorFn(tmp, p[0], p[1], i);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  return { pos, col };
}

function starOfBethlehem(g, w, h) {
  const cx = w / 2, cy = h * 0.42;
  const rays = [[0, -0.36], [0.22, 0], [0, 0.55], [-0.22, 0]];
  g.beginPath();
  rays.forEach(([dx, dy], i) => {
    const nx = rays[(i + 1) % 4];
    g.lineTo(cx + dx * w, cy + dy * h);
    g.lineTo(cx + (dx + nx[0]) * 0.12 * w, cy + (dy + nx[1]) * 0.12 * h);
  });
  g.closePath(); g.fill();
}

function christmasTree(g, w, h) {
  for (let i = 0; i < 4; i++) {
    const top = h * (0.12 + i * 0.16), bot = top + h * 0.26, half = w * (0.14 + i * 0.07);
    g.beginPath(); g.moveTo(w / 2, top); g.lineTo(w / 2 + half, bot); g.lineTo(w / 2 - half, bot); g.closePath(); g.fill();
  }
  g.fillRect(w * 0.46, h * 0.86, w * 0.08, h * 0.1);
  g.beginPath(); g.arc(w / 2, h * 0.09, w * 0.045, 0, Math.PI * 2); g.fill();
}

function templarCross(g, w, h) {
  // cross pattée: four flared arms
  const cx = w / 2, cy = h / 2, R = w * 0.44, r = w * 0.07;
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate(cx, cy); g.rotate((k * Math.PI) / 2);
    g.beginPath(); g.moveTo(-r, 0); g.lineTo(-R * 0.42, -R); g.quadraticCurveTo(0, -R * 0.86, R * 0.42, -R); g.lineTo(r, 0); g.closePath(); g.fill();
    g.restore();
  }
}

function ornamentDiamond(g, w, h) {
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(w / 2, h * 0.06); g.lineTo(w * 0.86, h / 2); g.lineTo(w / 2, h * 0.94); g.lineTo(w * 0.14, h / 2); g.closePath(); g.stroke();
  g.fillRect(w * 0.27, h * 0.44, 4, h * 0.12); g.fillRect(w * 0.31, h * 0.44, 4, h * 0.12);
  g.fillRect(w * 0.69, h * 0.44, 4, h * 0.12); g.fillRect(w * 0.73, h * 0.44, 4, h * 0.12);
  g.beginPath(); g.arc(w / 2, h * 0.12, 6, 0, Math.PI * 2); g.stroke();
}

function textShape(text, size) {
  return (g, w, h) => {
    g.font = `900 ${size}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
  };
}

const gold = (c) => c.setHSL(0.11 + Math.random() * 0.03, 1, 0.6 + Math.random() * 0.1);

export class DroneShow {
  constructor(scene, center = new THREE.Vector3(0, 27, -80), scale = 30) {
    this.center = center; this.scale = scale;
    this.formations = [];
    this.names = [];

    this._add('Star of Bethlehem', starOfBethlehem, (c, x, y) => (y > 0.25 ? c.setRGB(1, 1, 1) : gold(c)));
    this._add('Christmas Tree', christmasTree, (c, x, y, i) => {
      if (y > 0.38) return gold(c);
      if (y < -0.35) return c.setRGB(0.5, 0.25, 0.1);
      const r = (i * 7919) % 100;
      if (r < 8) return c.setRGB(1, 0.1, 0.1);
      if (r < 14) return gold(c);
      return c.setHSL(0.36, 0.9, 0.42);
    });
    this._add('Templar Cross', templarCross, (c) => c.setRGB(1, 0.08 + Math.random() * 0.06, 0.06));
    this._add('11:11', textShape('11:11', 64), gold);
    this._add('Ornament', ornamentDiamond, (c) => c.setHSL(0.53, 0.8, 0.75));
    this._add('NOËL', textShape('NOËL', 54), (c, x) => c.setHSL(0.0 + (x + 0.5) * 0.12, 1, 0.6));

    // Start in a "parked" grid on the ground-level horizon, then lift off.
    const parked = { pos: new Float32Array(N * 3), col: new Float32Array(N * 3) };
    for (let i = 0; i < N; i++) {
      parked.pos[i * 3] = ((i % 35) / 35 - 0.5) * 1.2;
      parked.pos[i * 3 + 1] = -0.9;
      parked.pos[i * 3 + 2] = (Math.floor(i / 35) / 20 - 0.5) * 0.5;
      parked.col.set([0.2, 0.4, 1], i * 3);
    }
    this.from = parked; this.to = this.formations[0];
    this.idx = 0; this.t = 0;
    this.morph = 4.0; this.hold = 7.0;

    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    this.seed = new Float32Array(N); for (let i = 0; i < N; i++) this.seed[i] = Math.random();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.9, vertexColors: true, map: glowSprite(), transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.position.copy(center);
    this.points.scale.setScalar(scale);
    scene.add(this.points);
  }

  /** Add the theophany line art as a formation once the image has loaded. */
  addImageFormation(name, img) {
    const f = sampleCanvas((g, w, h) => g.drawImage(img, 0, 0, w, h), (c) => c.setHSL(0.55, 0.6, 0.85), 220, 220);
    this.formations.splice(4, 0, f); this.names.splice(4, 0, name);
  }

  _add(name, draw, colorFn) {
    this.formations.push(sampleCanvas(draw, colorFn));
    this.names.push(name);
  }

  get currentName() { return this.names[this.idx]; }

  update(dt, time) {
    this.t += dt;
    if (this.t > this.morph + this.hold) {
      this.t = 0;
      this.from = this.to;
      this.idx = (this.idx + 1) % this.formations.length;
      this.to = this.formations[this.idx];
    }
    const k = Math.min(this.t / this.morph, 1);
    const e = k * k * (3 - 2 * k);
    const arc = Math.sin(Math.PI * e);
    const a = this.from, b = this.to;
    for (let i = 0; i < N; i++) {
      const j = i * 3, s = this.seed[i];
      this.pos[j] = a.pos[j] + (b.pos[j] - a.pos[j]) * e;
      this.pos[j + 1] = a.pos[j + 1] + (b.pos[j + 1] - a.pos[j + 1]) * e + Math.sin(time * 1.3 + s * 20) * 0.002;
      this.pos[j + 2] = a.pos[j + 2] + (b.pos[j + 2] - a.pos[j + 2]) * e + arc * (s - 0.5) * 0.5;
      const tw = 0.85 + 0.15 * Math.sin(time * 6 + s * 40);
      for (let q = 0; q < 3; q++) this.col[j + q] = (a.col[j + q] + (b.col[j + q] - a.col[j + q]) * e) * tw;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

export function glowSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
