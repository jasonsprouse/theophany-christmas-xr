import * as THREE from 'three';
import { glowSprite } from './textures.js';

const N = 1600;

function sample2D(draw, colorFn, w = 240, h = 240, depthSpread = 0.04) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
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

function genStarOfBethlehem() {
  const v = new THREE.Vector3();
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.14) {
      v.randomDirection().multiplyScalar(0.08 * Math.pow(Math.random(), 0.5));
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
    c.setHSL(0.11 + (1 - t) * 0.02, 0.85 * t, 0.62 + (1 - t) * 0.36);
    return [
      r[0] * t + (Math.random() - 0.5) * spread,
      0.08 + r[1] * t + (Math.random() - 0.5) * spread,
      r[2] * t + (Math.random() - 0.5) * spread,
    ];
  });
}

function genChristmasTree3D() {
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.06) {
      const a = (i / (n * 0.06)) * Math.PI * 2 * 5;
      const rad = (i % 2 === 0 ? 0.08 : 0.032) * (0.4 + Math.random() * 0.6);
      c.setRGB(1.0, 0.88, 0.38);
      return [Math.cos(a) * rad, 0.47 + Math.sin(a) * rad, (Math.random() - 0.5) * 0.03];
    }
    if (u < 0.11) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.045 * Math.sqrt(Math.random());
      c.setRGB(0.55, 0.3, 0.12);
      return [Math.cos(a) * r, -0.48 + Math.random() * 0.12, Math.sin(a) * r];
    }
    if (u < 0.34) {
      const s = (u - 0.11) / 0.23;
      const y = -0.35 + s * 0.78;
      const rad = 0.34 * (1 - s * 0.92) + 0.018;
      const a = s * Math.PI * 2 * 6.5;
      c.setRGB(1.0, 0.82, 0.28);
      return [Math.cos(a) * rad, y, Math.sin(a) * rad];
    }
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

function genTemplarCross() {
  return sample2D((g, w, h) => {
    const cx = w / 2, cy = h / 2, R = w * 0.43, r = w * 0.075;
    for (let k = 0; k < 4; k++) {
      g.save(); g.translate(cx, cy); g.rotate((k * Math.PI) / 2);
      g.beginPath();
      g.moveTo(-r, 0); g.lineTo(-R * 0.44, -R);
      g.quadraticCurveTo(0, -R * 0.86, R * 0.44, -R);
      g.lineTo(r, 0); g.closePath(); g.fill();
      g.restore();
    }
  }, (c, x, y, i) => {
    const dist = Math.hypot(x, y);
    if ((i % 7 === 0) || dist > 0.36) c.setRGB(1.0, 0.82, 0.32);
    else c.setRGB(1.0, 0.1 + Math.random() * 0.08, 0.08);
  }, 240, 240, 0.09);
}

function genCrystalOrnament3D() {
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.55) {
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
      const side = (i % 2 === 0 ? 1 : -1);
      const bar = (i % 4 < 2 ? 0.14 : 0.185) * side;
      c.setRGB(0.95, 0.99, 1.0);
      return [bar, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.02];
    }
    if (u < 0.80) {
      const a = Math.random() * Math.PI * 2;
      c.setRGB(0.9, 0.95, 1.0);
      return [Math.cos(a) * 0.04, 0.49 + Math.sin(a) * 0.04, 0];
    }
    const rx = (Math.random() - 0.5) * 2, ry = (Math.random() - 0.5) * 2;
    const norm = Math.abs(rx) + Math.abs(ry);
    const s = norm > 0.9 ? 0.85 / norm : 1;
    c.setHSL(0.52 + Math.random() * 0.08, 0.7, 0.72);
    return [rx * s * 0.24, ry * s * 0.34, (Math.random() - 0.5) * 0.05];
  });
}

function genCelestialHarp3D() {
  return makeVolumetric((i, n, c) => {
    const u = i / n;
    if (u < 0.42) {
      const s = u / 0.42;
      c.setHSL(0.11, 0.95, 0.62);
      if (s < 0.34) return [-0.26, -0.38 + (s / 0.34) * 0.80, (Math.random() - 0.5) * 0.04];
      if (s < 0.68) {
        const t = (s - 0.34) / 0.34;
        return [-0.26 + t * 0.54, 0.42 - Math.sin(t * Math.PI * 0.7) * 0.16 - t * 0.22, (Math.random() - 0.5) * 0.04];
      }
      const t = (s - 0.68) / 0.32;
      return [0.28 - t * 0.44, 0.06 - t * 0.44, (Math.random() - 0.5) * 0.05];
    }
    const strIdx = i % 9;
    const sx = -0.19 + (strIdx / 8) * 0.40;
    const topY = 0.36 - (strIdx / 8) * 0.25;
    const botY = -0.36 + (strIdx / 8) * 0.24;
    const t = Math.random();
    c.setHSL(0.53 - (strIdx / 8) * 0.42, 0.85, 0.78);
    return [sx, botY + t * (topY - botY), Math.sin(t * Math.PI) * 0.025 * (strIdx % 2 ? 1 : -1)];
  });
}

function genElevenEleven() {
  return sample2D((g, w, h) => {
    g.font = '900 72px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('11:11', w / 2, h / 2);
    g.fillRect(w * 0.08, h * 0.16, 7, h * 0.68);
    g.fillRect(w * 0.92 - 7, h * 0.16, 7, h * 0.68);
  }, (c, x, y) => {
    if (Math.abs(x) > 0.38) c.setRGB(1.0, 0.95, 0.82);
    else c.setHSL(0.10 + (y + 0.5) * 0.04, 0.98, 0.62);
  }, 240, 240, 0.07);
}

function genNoelFinale() {
  return sample2D((g, w, h) => {
    g.font = '900 62px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('NOËL', w / 2, h * 0.5);
    g.lineWidth = 4;
    g.beginPath(); g.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2); g.stroke();
  }, (c, x, y) => {
    if (Math.hypot(x, y) > 0.37) c.setHSL(0.11, 1.0, 0.72);
    else c.setHSL(0.0 + (x + 0.5) * 0.11, 0.98, 0.58);
  }, 240, 240, 0.08);
}

export class DroneShow {
  constructor(parent, center = new THREE.Vector3(0, 27, -80), scale = 31) {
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

    this.parked = makeVolumetric((i, n, c) => {
      const cols = 40;
      c.setRGB(0.25, 0.5, 1.0);
      return [((i % cols) / cols - 0.5) * 1.4, -0.84, (Math.floor(i / cols) / (n / cols) - 0.5) * 0.6];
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
    this._fromPosAttr = new THREE.BufferAttribute(new Float32Array(this.parked.pos), 3);
    this._toPosAttr = new THREE.BufferAttribute(new Float32Array(this.to.pos), 3);
    this._fromColAttr = new THREE.BufferAttribute(new Float32Array(this.parked.col), 3);
    this._toColAttr = new THREE.BufferAttribute(new Float32Array(this.to.col), 3);

    const seed = new Float32Array(N);
    const delay = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      seed[i] = Math.random();
      delay[i] = (i / N) * 0.35;
    }

    geo.setAttribute('position', this._fromPosAttr);
    geo.setAttribute('aToPos', this._toPosAttr);
    geo.setAttribute('aFromCol', this._fromColAttr);
    geo.setAttribute('aToCol', this._toColAttr);
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uMorphT: { value: 0 },
      uMorphDur: { value: this.morph },
      uLaunched: { value: 0 },
      uRotY: { value: 0 },
      uAudio: { value: 0 },
      uMap: { value: glowSprite() },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aToPos;
        attribute vec3 aFromCol;
        attribute vec3 aToCol;
        attribute float aSeed;
        attribute float aDelay;

        uniform float uTime;
        uniform float uMorphT;
        uniform float uMorphDur;
        uniform float uLaunched;
        uniform float uRotY;
        uniform float uAudio;

        varying vec3 vColor;

        void main() {
          vec3 p;
          vec3 c;
          if (uLaunched < 0.5) {
            float tw = 0.45 + 0.45 * sin(uTime * 2.5 + aSeed * 25.0);
            p = position + vec3(0.0, sin(uTime + aSeed * 10.0) * 0.005, 0.0);
            c = vec3(0.28, 0.58, 1.0) * tw;
          } else {
            float localT = clamp((uMorphT - aDelay * uMorphDur * 0.5) / (uMorphDur * 0.78), 0.0, 1.0);
            float e = localT * localT * (3.0 - 2.0 * localT);
            float arc = sin(3.14159265 * e);

            float cosR = cos(uRotY);
            float sinR = sin(uRotY);
            vec3 b = vec3(aToPos.x * cosR - aToPos.z * sinR, aToPos.y, aToPos.x * sinR + aToPos.z * cosR);

            float swirlA = arc * 2.2 + aSeed * 6.283185;
            float swirlR = arc * 0.14;
            p = mix(position, b, e) + vec3(
              cos(swirlA) * swirlR,
              sin(uTime * 1.4 + aSeed * 18.0) * 0.004 + arc * 0.08,
              sin(swirlA) * swirlR * 1.4
            );
            float tw = 0.84 + 0.18 * sin(uTime * 5.8 + aSeed * 36.0) + uAudio * 0.25;
            c = mix(aFromCol, aToCol, e) * tw;
          }

          vColor = c;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(520.0 / max(1.0, -mv.z), 2.5, 22.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor, t.a);
        }
      `,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.position.copy(center);
    this.points.scale.setScalar(scale);
    parent.add(this.points);
  }

  _uploadTransition(fromData, toData) {
    this._fromPosAttr.array.set(fromData.pos);
    this._toPosAttr.array.set(toData.pos);
    this._fromColAttr.array.set(fromData.col);
    this._toColAttr.array.set(toData.col);
    this._fromPosAttr.needsUpdate = true;
    this._toPosAttr.needsUpdate = true;
    this._fromColAttr.needsUpdate = true;
    this._toColAttr.needsUpdate = true;
  }

  addImageFormation(name, img) {
    const data = sample2D(
      (g, w, h) => { g.drawImage(img, w * 0.08, h * 0.08, w * 0.84, h * 0.84); },
      (c, x, y) => { c.setHSL(0.55 - (y + 0.5) * 0.42, 0.55, 0.86); },
      260, 260, 0.06
    );
    const act = { name, data, spin: 0.16, fountain: [0x68c4ff, 0xfff0cc] };
    this.acts.splice(4, 0, act);
    if (this.idx >= 4) this.idx++;
  }

  triggerLaunch(actIndex = 0) {
    this.launched = true;
    this.from = this.parked;
    this.idx = ((actIndex % this.acts.length) + this.acts.length) % this.acts.length;
    this.to = this.acts[this.idx].data;
    this.t = 0;
    this.uniforms.uLaunched.value = 1;
    this._uploadTransition(this.from, this.to);
  }

  setAct(index, instant = false) {
    this.launched = true;
    this.uniforms.uLaunched.value = 1;
    const nextIdx = ((index % this.acts.length) + this.acts.length) % this.acts.length;
    if (instant) {
      this.idx = nextIdx;
      this.from = this.acts[this.idx].data;
      this.to = this.acts[this.idx].data;
      this.t = this.morph;
      this._uploadTransition(this.from, this.to);
      return this.acts[this.idx];
    }
    this.from = this.to;
    this.idx = nextIdx;
    this.to = this.acts[this.idx].data;
    this.t = 0;
    this._uploadTransition(this.from, this.to);
    return this.acts[this.idx];
  }

  nextAct() { return this.setAct(this.idx + 1); }

  get currentAct() { return this.acts[this.idx]; }
  get currentName() { return this.acts[this.idx].name; }
  get actCount() { return this.acts.length; }

  update(dt, time, audioEnergy = 0) {
    if (!this.points.parent || !this.points.parent.visible) return;
    this.uniforms.uTime.value = time;
    this.uniforms.uAudio.value = audioEnergy;

    if (!this.launched) return;

    this.t += dt;
    if (this.autoAdvance && this.t > this.morph + this.hold) {
      this.t = 0;
      this.from = this.to;
      this.idx = (this.idx + 1) % this.acts.length;
      this.to = this.acts[this.idx].data;
      this._uploadTransition(this.from, this.to);
    }

    const act = this.acts[this.idx];
    this.uniforms.uMorphT.value = this.t;
    this.uniforms.uRotY.value = Math.sin(time * act.spin) * 0.42;
  }
}
