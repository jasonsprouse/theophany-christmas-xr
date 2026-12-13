import * as THREE from 'three';
import { glowSprite } from './textures.js';

const N = 1600;

function sample2D(draw, colorFn, w = 240, h = 240, depthSpread = 0.04) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  draw(g, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  const pts = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const lum = data[(y * w + x) * 4];
      if (lum > 120) pts.push([x / w - 0.5, 0.5 - y / h, lum / 255]);
    }
  }
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const p = pts.length ? pts[Math.floor((i / N) * pts.length + Math.random() * 7) % pts.length] : [0, 0, 1];
    pos[i * 3] = p[0] + (Math.random() - 0.5) * 0.008;
    pos[i * 3 + 1] = p[1] + (Math.random() - 0.5) * 0.008;
    pos[i * 3 + 2] = (Math.random() - 0.5) * depthSpread;
    colorFn(tmp, p[0], p[1], i, p[2]);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  return { pos, col };
}

function makeVolumetric(genFn) {
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const [x, y, z] = genFn(i, N, tmp);
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  return { pos, col };
}

// 1. 3D Star of Bethlehem (volumetric radiating octagram + long descending tail)
function genStarOfBethlehem() {
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.14) {
      // Glowing radiant core sphere
      const v = new THREE.Vector3().randomDirection().multiplyScalar(0.08 * Math.pow(Math.random(), 0.5));
      c.setRGB(1, 0.98, 0.9);
      return [v.x, v.y + 0.08, v.z];
    }
    const rays = [
      [0, 0.42, 0], [0, -0.56, 0], [0.34, 0, 0], [-0.34, 0, 0],
      [0.19, 0.19, 0.08], [-0.19, 0.19, -0.08], [0.19, -0.19, -0.08], [-0.19, -0.19, 0.08],
      [0, 0.08, 0.24], [0, 0.08, -0.24],
    ];
    const r = rays[i % rays.length];
    const t = Math.pow(Math.random(), 0.72);
    const spread = (1 - t) * 0.055;
    const x = r[0] * t + (Math.random() - 0.5) * spread;
    const y = 0.08 + r[1] * t + (Math.random() - 0.5) * spread;
    const z = r[2] * t + (Math.random() - 0.5) * spread;
    c.setHSL(0.11 + (1 - t) * 0.02, 0.85 * t, 0.62 + (1 - t) * 0.36);
    return [x, y, z];
  });
}

// 2. True 3D Spinning Christmas Tree with spiral gold ribbon & ornaments
function genChristmasTree3D() {
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.06) {
      // Crown topper star
      const a = (i / (n * 0.06)) * Math.PI * 2 * 5;
      const rad = (i % 2 === 0 ? 0.08 : 0.032) * (0.4 + Math.random() * 0.6);
      c.setRGB(1.0, 0.88, 0.38);
      return [Math.cos(a) * rad, 0.47 + Math.sin(a) * rad, (Math.random() - 0.5) * 0.03];
    }
    if (u < 0.11) {
      // Trunk
      const a = Math.random() * Math.PI * 2;
      const r = 0.045 * Math.sqrt(Math.random());
      c.setRGB(0.55, 0.3, 0.12);
      return [Math.cos(a) * r, -0.48 + Math.random() * 0.12, Math.sin(a) * r];
    }
    if (u < 0.34) {
      // Golden climbing spiral garland
      const s = (u - 0.11) / 0.23;
      const y = -0.35 + s * 0.78;
      const rad = 0.34 * (1 - s * 0.92) + 0.018;
      const a = s * Math.PI * 2 * 6.5;
      c.setRGB(1.0, 0.82, 0.28);
      return [Math.cos(a) * rad, y, Math.sin(a) * rad];
    }
    // Conical 3D pine shell + jewel ornaments
    const h = Math.pow(Math.random(), 0.75);
    const y = -0.36 + (1 - h) * 0.80;
    const rad = 0.34 * h * (0.85 + 0.15 * Math.random());
    const a = Math.random() * Math.PI * 2;
    const orn = (i * 7919) % 100;
    if (orn < 10) c.setRGB(1.0, 0.14, 0.14);
    else if (orn < 16) c.setRGB(0.35, 0.78, 1.0);
    else if (orn < 22) c.setRGB(1.0, 0.85, 0.35);
    else c.setHSL(0.36 + Math.random() * 0.04, 0.92, 0.38 + Math.random() * 0.12);
    return [Math.cos(a) * rad, y, Math.sin(a) * rad];
  });
}

// 3. 3D Templar Cross Pattée (crimson core with burnished gold rim)
function genTemplarCross() {
  return sample2D((g, w, h) => {
    const cx = w / 2, cy = h / 2, R = w * 0.43, r = w * 0.075;
    for (let k = 0; k < 4; k++) {
      g.save(); g.translate(cx, cy); g.rotate((k * Math.PI) / 2);
      g.beginPath();
      g.moveTo(-r, 0);
      g.lineTo(-R * 0.44, -R);
      g.quadraticCurveTo(0, -R * 0.86, R * 0.44, -R);
      g.lineTo(r, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
  }, (c, x, y, i) => {
    const dist = Math.hypot(x, y);
    const edge = (i % 7 === 0) || dist > 0.36;
    if (edge) c.setRGB(1.0, 0.82, 0.32);
    else c.setRGB(1.0, 0.1 + Math.random() * 0.08, 0.08);
  }, 240, 240, 0.09);
}

// 4. 3D Rotating Crystal Diamond Ornament with hanging loop & || marks
function genCrystalOrnament3D() {
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.55) {
      // Beveled front & back diamond rims + face edges
      const seg = Math.floor(Math.random() * 4);
      const t = Math.random();
      const pts = [[0, 0.44], [0.30, 0], [0, -0.44], [-0.30, 0]];
      const a = pts[seg], b = pts[(seg + 1) % 4];
      const zOff = (i % 2 === 0 ? 1 : -1) * 0.045;
      const bevelScale = (i % 3 === 0) ? 0.88 : 1.0;
      c.setHSL(0.54, 0.85, 0.78);
      return [(a[0] + (b[0] - a[0]) * t) * bevelScale, (a[1] + (b[1] - a[1]) * t) * bevelScale, zOff];
    }
    if (u < 0.72) {
      // Twin || marks left and right (matching ornaments-photo.jpg)
      const side = (i % 2 === 0 ? 1 : -1);
      const bar = (i % 4 < 2 ? 0.14 : 0.185) * side;
      c.setRGB(0.95, 0.99, 1.0);
      return [bar, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.02];
    }
    if (u < 0.80) {
      // Top silver hanging eyelet & cord
      const a = Math.random() * Math.PI * 2;
      c.setRGB(0.9, 0.95, 1.0);
      return [Math.cos(a) * 0.04, 0.49 + Math.sin(a) * 0.04, 0];
    }
    // Inner luminous crystal sparkle inside the diamond
    const rx = (Math.random() - 0.5) * 2;
    const ry = (Math.random() - 0.5) * 2;
    const norm = Math.abs(rx) + Math.abs(ry);
    const s = norm > 0.9 ? 0.85 / norm : 1;
    c.setHSL(0.52 + Math.random() * 0.08, 0.7, 0.72);
    return [rx * s * 0.24, ry * s * 0.34, (Math.random() - 0.5) * 0.05];
  });
}

// 5. 9-String Celestial Harp (3D sculpted frame + vibrating golden strings)
function genCelestialHarp3D() {
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.42) {
      // Harp frame pillar, soundboard, and S-curved neck
      const s = u / 0.42;
      c.setHSL(0.11, 0.95, 0.62);
      if (s < 0.34) {
        const t = s / 0.34;
        return [-0.26, -0.38 + t * 0.80, (Math.random() - 0.5) * 0.04];
      }
      if (s < 0.68) {
        const t = (s - 0.34) / 0.34;
        return [-0.26 + t * 0.54, 0.42 - Math.sin(t * Math.PI * 0.7) * 0.16 - t * 0.22, (Math.random() - 0.5) * 0.04];
      }
      const t = (s - 0.68) / 0.32;
      return [0.28 - t * 0.44, 0.06 - t * 0.44, (Math.random() - 0.5) * 0.05];
    }
    // 9 shimmering strings
    const strIdx = i % 9;
    const sx = -0.19 + (strIdx / 8) * 0.40;
    const topY = 0.36 - (strIdx / 8) * 0.25;
    const botY = -0.36 + (strIdx / 8) * 0.24;
    const t = Math.random();
    const y = botY + t * (topY - botY);
    c.setHSL(0.53 - (strIdx / 8) * 0.42, 0.85, 0.78);
    return [sx, y, Math.sin(t * Math.PI) * 0.025 * (strIdx % 2 ? 1 : -1)];
  });
}

// 6. 11:11 Monolith flanked by twin golden columns
function genElevenEleven() {
  return sample2D((g, w, h) => {
    g.font = '900 72px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('11:11', w / 2, h / 2);
    g.fillRect(w * 0.08, h * 0.16, 7, h * 0.68);
    g.fillRect(w * 0.92 - 7, h * 0.16, 7, h * 0.68);
  }, (c, x, y) => {
    const col = Math.abs(x) > 0.38;
    if (col) c.setRGB(1.0, 0.95, 0.82);
    else c.setHSL(0.10 + (y + 0.5) * 0.04, 0.98, 0.62);
  }, 240, 240, 0.07);
}

// 7. NOËL Grand Finale with festive halo ring
function genNoelFinale() {
  return sample2D((g, w, h) => {
    g.font = '900 62px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('NOËL', w / 2, h * 0.5);
    g.lineWidth = 4;
    g.beginPath(); g.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2); g.stroke();
  }, (c, x, y) => {
    const r = Math.hypot(x, y);
    if (r > 0.37) c.setHSL(0.11, 1.0, 0.72);
    else c.setHSL(0.0 + (x + 0.5) * 0.11, 0.98, 0.58);
  }, 240, 240, 0.08);
}

export class DroneShow {
  constructor(scene, center = new THREE.Vector3(0, 27, -80), scale = 31) {
    this.center = center;
    this.scale = scale;
    this.acts = [
      { name: 'Star of Bethlehem', data: genStarOfBethlehem(), spin: 0.22, fountain: [0xffcc55, 0xffffff] },
      { name: '3D Christmas Tree', data: genChristmasTree3D(), spin: 0.38, fountain: [0x1db85a, 0xffc645] },
      { name: 'Templar Cross Pattée', data: genTemplarCross(), spin: 0.14, fountain: [0xd41c1c, 0xf5bc48] },
      { name: 'Crystal Diamond Ornament', data: genCrystalOrnament3D(), spin: 0.42, fountain: [0x3bc4ff, 0xe3f6ff] },
      { name: '9-String Celestial Harp', data: genCelestialHarp3D(), spin: 0.25, fountain: [0xf7bf48, 0x5cc4ff] },
      { name: '11:11 Cathedral Monolith', data: genElevenEleven(), spin: 0.10, fountain: [0xffd066, 0xff9233] },
      { name: 'NOËL Grand Finale', data: genNoelFinale(), spin: 0.16, fountain: [0xff3b3b, 0xffd15c] },
    ];

    // Parked launchpad grid down on the distant terrace
    this.parked = makeVolumetric((i, n, c) => {
      const cols = 40;
      const row = Math.floor(i / cols);
      const col = i % cols;
      c.setRGB(0.25, 0.5, 1.0);
      return [(col / cols - 0.5) * 1.4, -0.84, (row / (n / cols) - 0.5) * 0.6];
    });

    this.from = this.parked;
    this.idx = 0;
    this.to = this.acts[0].data;
    this.t = 0;
    this.morph = 4.4;
    this.hold = 8.5;
    this.launched = false;
    this.autoAdvance = true;

    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3);
    this.col = new Float32Array(N * 3);
    this.seed = new Float32Array(N);
    this.delay = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.seed[i] = Math.random();
      this.delay[i] = (i / N) * 0.35; // staggered wave liftoff!
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.92,
      vertexColors: true,
      map: glowSprite(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.position.copy(center);
    this.points.scale.setScalar(scale);
    scene.add(this.points);

    // Initialize in parked position
    this.pos.set(this.parked.pos);
    this.col.set(this.parked.col);
  }

  /** Insert the line-art figure as Act 5 once assets/theophany-lineart.jpg loads. */
  addImageFormation(name, img) {
    const data = sample2D(
      (g, w, h) => {
        g.drawImage(img, w * 0.08, h * 0.08, w * 0.84, h * 0.84);
      },
      (c, x, y) => {
        c.setHSL(0.55 - (y + 0.5) * 0.42, 0.55, 0.86);
      },
      260,
      260,
      0.06
    );
    const act = { name, data, spin: 0.16, fountain: [0x68c4ff, 0xfff0cc] };
    // Insert right after Crystal Diamond Ornament
    this.acts.splice(4, 0, act);
    if (this.idx >= 4) this.idx++;
  }

  triggerLaunch(actIndex = 0) {
    this.launched = true;
    this.from = this.parked;
    this.idx = ((actIndex % this.acts.length) + this.acts.length) % this.acts.length;
    this.to = this.acts[this.idx].data;
    this.t = 0;
  }

  setAct(index, instant = false) {
    this.launched = true;
    const nextIdx = ((index % this.acts.length) + this.acts.length) % this.acts.length;
    if (instant) {
      this.idx = nextIdx;
      this.from = this.acts[this.idx].data;
      this.to = this.acts[this.idx].data;
      this.t = this.morph;
      return this.acts[this.idx];
    }
    this.from = { pos: new Float32Array(this.pos), col: new Float32Array(this.col) };
    this.idx = nextIdx;
    this.to = this.acts[this.idx].data;
    this.t = 0;
    return this.acts[this.idx];
  }

  nextAct() { return this.setAct(this.idx + 1); }

  get currentAct() { return this.acts[this.idx]; }
  get currentName() { return this.acts[this.idx].name; }
  get actCount() { return this.acts.length; }

  update(dt, time, audioEnergy = 0) {
    if (!this.launched) {
      // Gently breathe on the launch terrace until doors open / courtyard entry
      for (let i = 0; i < N; i++) {
        const j = i * 3, s = this.seed[i];
        const tw = 0.45 + 0.45 * Math.sin(time * 2.5 + s * 25);
        this.pos[j] = this.parked.pos[j];
        this.pos[j + 1] = this.parked.pos[j + 1] + Math.sin(time + s * 10) * 0.005;
        this.pos[j + 2] = this.parked.pos[j + 2];
        this.col[j] = 0.28 * tw; this.col[j + 1] = 0.58 * tw; this.col[j + 2] = 1.0 * tw;
      }
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
      return;
    }

    this.t += dt;
    if (this.autoAdvance && this.t > this.morph + this.hold) {
      this.t = 0;
      this.from = this.to;
      this.idx = (this.idx + 1) % this.acts.length;
      this.to = this.acts[this.idx].data;
    }

    const act = this.acts[this.idx];
    const rotY = Math.sin(time * act.spin) * 0.42;
    const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
    const a = this.from, b = this.to;

    for (let i = 0; i < N; i++) {
      const j = i * 3, s = this.seed[i];
      // Staggered smoothstep per drone creates sweeping wave choreography
      const localT = THREE.MathUtils.clamp((this.t - this.delay[i] * this.morph * 0.5) / (this.morph * 0.78), 0, 1);
      const e = localT * localT * (3 - 2 * localT);
      const arc = Math.sin(Math.PI * e);

      // Apply graceful 3D yaw sway to target coordinates
      const bx = b.pos[j] * cosR - b.pos[j + 2] * sinR;
      const bz = b.pos[j] * sinR + b.pos[j + 2] * cosR;
      const by = b.pos[j + 1];

      // Spiral swirl offset mid-transition
      const swirlAngle = arc * 2.2 + s * 6.28;
      const swirlR = arc * 0.14;

      this.pos[j] = a.pos[j] + (bx - a.pos[j]) * e + Math.cos(swirlAngle) * swirlR;
      this.pos[j + 1] = a.pos[j + 1] + (by - a.pos[j + 1]) * e + Math.sin(time * 1.4 + s * 18) * 0.004 + arc * 0.08;
      this.pos[j + 2] = a.pos[j + 2] + (bz - a.pos[j + 2]) * e + Math.sin(swirlAngle) * swirlR * 1.4;

      const twinkle = 0.84 + 0.18 * Math.sin(time * 5.8 + s * 36) + audioEnergy * 0.25;
      for (let q = 0; q < 3; q++) {
        this.col[j + q] = (a.col[j + q] + (b.col[j + q] - a.col[j + q]) * e) * twinkle;
      }
    }

    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
