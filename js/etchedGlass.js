import * as THREE from 'three';

/**
 * Etched-glass panel: a clear beveled glass slab whose border band is etched with the Theophany line art
 * (flowing figure curves in the corners, the "||" marks, and the inscription along the bottom edge),
 * with a soft light that travels along the etching. One transparent pass, no transmission buffer, so it stays VR-friendly.
 */

const INSCRIPTION = ['THE PHYSICS OF THEOPHANY', 'MIRACLES OF THE HOLY SPIRIT'];

let _lineArt = null;           // HTMLImageElement once loaded
const _listeners = [];
export function whenLineArtReady(cb) {
  if (_lineArt) cb(_lineArt); else _listeners.push(cb);
}
export function setLineArtImage(img) {
  _lineArt = img;
  while (_listeners.length) _listeners.shift()(img);
}

/** Pre-warm: load the line art once (shared by every panel). */
export function loadLineArt(url = 'assets/theophany-lineart.jpg') {
  if (_lineArt || loadLineArt._started) return;
  loadLineArt._started = true;
  const img = new Image();
  img.onload = () => setLineArtImage(img);
  img.src = url;
}

/** Luminance -> alpha copy of the line art, tinted pale glass-white. */
function etchLayer(img, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, size, size);
  const id = g.getImageData(0, 0, size, size);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i] > 24 ? Math.min(255, (d[i] - 24) * 1.4) : 0;
    d[i] = 236; d[i + 1] = 248; d[i + 2] = 255; d[i + 3] = a;
  }
  g.putImageData(id, 0, 0);
  return c;
}

/**
 * Compose the border-band texture (1024 x 1024*aspect). The centre is transparent (the screen shows through).
 * Corners: mirrored crops of the figure; edges: thin double rule with "||" marks; bottom: inscription.
 */
export function makeBezelTexture({ w, h, bezel, px = 1024 }) {
  const aspect = h / w;
  const W = px, H = Math.round(px * aspect);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const b = Math.round((bezel / w) * W);          // bezel thickness in px (same on all sides)

  const draw = (img) => {
    g.clearRect(0, 0, W, H);

    // frosted glass band (very faint), so the frame reads as glass even before the etching loads
    g.fillStyle = 'rgba(210,235,255,0.10)';
    g.fillRect(0, 0, W, H);
    g.clearRect(b, b, W - 2 * b, H - 2 * b);

    // double rule just inside the outer edge and just outside the screen
    g.strokeStyle = 'rgba(240,250,255,0.85)';
    g.lineWidth = 3;
    g.strokeRect(b * 0.22, b * 0.22, W - b * 0.44, H - b * 0.44);
    g.strokeStyle = 'rgba(220,240,255,0.55)';
    g.lineWidth = 2;
    g.strokeRect(b * 0.82, b * 0.82, W - b * 1.64, H - b * 1.64);

    if (img) {
      const etch = etchLayer(img, 512);
      // corner motifs: crops of the figure, mirrored so every corner reads as the same etching
      const cs = b * 2.3;                          // corner square size
      const crops = [
        { sx: 120, sy: 90, sw: 300, sh: 300 },    // left curves
        { sx: 330, sy: 110, sw: 300, sh: 300 },   // right standing figure
      ];
      const corners = [
        { x: b * 0.1, y: b * 0.1, fx: 1, fy: 1, crop: 0 },
        { x: W - b * 0.1, y: b * 0.1, fx: -1, fy: 1, crop: 1 },
        { x: b * 0.1, y: H - b * 0.1, fx: 1, fy: -1, crop: 1 },
        { x: W - b * 0.1, y: H - b * 0.1, fx: -1, fy: -1, crop: 0 },
      ];
      for (const k of corners) {
        const cr = crops[k.crop];
        g.save();
        g.translate(k.x, k.y);
        g.scale(k.fx, k.fy);
        g.globalAlpha = 0.95;
        g.drawImage(etch, cr.sx, cr.sy, cr.sw, cr.sh, 0, 0, cs, cs);
        g.restore();
      }
      // faint full-figure watermark in the lower bezel, between the corners
      g.save();
      g.globalAlpha = 0.28;
      const wm = b * 1.5;
      g.drawImage(etch, 90, 90, 330, 330, W / 2 - wm * 3.2, H - b + (b - wm) / 2, wm, wm);
      g.restore();
    }

    // "||" marks (from the ornament) on left/right midpoints
    g.fillStyle = 'rgba(240,250,255,0.9)';
    const mk = (cx, cy) => { g.fillRect(cx - 7, cy - b * 0.28, 3, b * 0.56); g.fillRect(cx + 4, cy - b * 0.28, 3, b * 0.56); };
    mk(b * 0.5, H / 2);
    mk(W - b * 0.5, H / 2);

    // inscription along the bottom band
    g.fillStyle = 'rgba(245,252,255,0.95)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.round(b * 0.2)}px Georgia, serif`;
    g.fillText(INSCRIPTION[0], W / 2 + b * 0.9, H - b * 0.62);
    g.font = `500 ${Math.round(b * 0.14)}px Georgia, serif`;
    g.fillText(INSCRIPTION[1], W / 2 + b * 0.9, H - b * 0.34);
  };

  draw(null);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  whenLineArtReady((img) => { draw(img); tex.needsUpdate = true; });
  return tex;
}

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

const _uniforms = { uTime: { value: 0 }, uTint: { value: new THREE.Color(0xbfe6ff) }, uAudio: { value: 0 } };
export function updateEtchedGlass(t, tint, audio = 0) {
  _uniforms.uTime.value = t;
  if (tint) _uniforms.uTint.value.lerp(tint, 0.05);
  _uniforms.uAudio.value = audio;
}

/**
 * @param {object} o  { w, h (metres), bezel (metres), radius, screenTexture (THREE.Texture), screenAspectFit }
 * @returns {{group, screen, bezelMesh, dispose}}  screen is the raycast target for the content area.
 */
export function createGlassPanel({ w = 0.46, h = 0.64, bezel = 0.045, radius = 0.03, depth = 0.012, screenTexture = null, screenColor = 0x0a0d14 } = {}) {
  const group = new THREE.Group();

  // beveled glass slab
  const shape = roundedRectShape(w, h, radius);
  const slabGeo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: depth * 0.45, bevelSize: depth * 0.55, bevelSegments: 2, curveSegments: 10,
  });
  slabGeo.translate(0, 0, -depth / 2);
  const glass = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({
    color: 0xe3f4ff, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0.25, envMapIntensity: 1.6, depthWrite: false,
  }));
  glass.renderOrder = 2;
  group.add(glass);

  // glowing bevel edge
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(slabGeo, 25),
    new THREE.LineBasicMaterial({ color: 0xeaf7ff, transparent: true, opacity: 0.85 })
  );
  group.add(edge);

  // screen (dark glass or content) inset inside the bezel
  const sw = w - 2 * bezel, sh = h - 2 * bezel;
  const screenMat = new THREE.MeshBasicMaterial({ color: screenTexture ? 0xffffff : screenColor, map: screenTexture || null, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), screenMat);
  screen.position.z = depth * 0.5 + 0.0006;
  screen.userData.screenSize = { w: sw, h: sh };
  group.add(screen);

  // etched bezel band, with a light that travels along the lines
  const bezelTex = makeBezelTexture({ w, h, bezel });
  const bezelMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: bezelTex }, ..._uniforms },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D uMap; uniform float uTime; uniform vec3 uTint; uniform float uAudio;
      varying vec2 vUv;
      void main(){
        vec4 e = texture2D(uMap, vUv);
        float sweep = 0.5 + 0.5 * sin((vUv.x + vUv.y) * 7.0 - uTime * 1.3);
        float glow = 0.75 + 0.45 * sweep + uAudio * 0.4;
        vec3 col = mix(vec3(0.93,0.98,1.0), uTint, 0.35 * sweep) * glow;
        gl_FragColor = vec4(col, e.a);
      }`,
  });
  const bezelMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bezelMat);
  bezelMesh.position.z = depth * 0.5 + 0.0012;
  bezelMesh.renderOrder = 3;
  group.add(bezelMesh);

  // rear etching (mirrored) so the panel looks etched from behind too
  const rear = bezelMesh.clone();
  rear.rotation.y = Math.PI;
  rear.position.z = -(depth * 0.5 + 0.0012);
  group.add(rear);

  group.userData.panel = { w, h, bezel, sw, sh };
  return {
    group, screen, bezelMesh, glass,
    setScreenTexture(tex) { screenMat.map = tex; screenMat.color.set(0xffffff); screenMat.needsUpdate = true; },
    dispose() { slabGeo.dispose(); bezelTex.dispose(); },
  };
}
