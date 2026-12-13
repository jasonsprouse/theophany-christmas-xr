import * as THREE from 'three';
import { glowSprite } from './drones.js';

// ---------- Layout constants (meters) ----------
export const HALL = { minX: -12, maxX: 12, minZ: -18, maxZ: 10, wallH: 6 };
export const DOOR = { halfW: 1.6, h: 4.2, z: -18 };
export const YARD = { minX: -22, maxX: 22, minZ: -52, maxZ: -18 };
export const FOUNTAIN = new THREE.Vector3(0, 0, -34);

// ---------- Procedural textures ----------
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}

function stoneBlocks(g, w, h, base = [196, 178, 150], rows = 8, cols = 4) {
  g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, w, h);
  const bh = h / rows, bw = w / cols;
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
    const off = (r % 2) * bw * 0.5;
    const v = (Math.random() - 0.5) * 26;
    g.fillStyle = `rgb(${base.map((x) => x + v)})`;
    g.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
  }
  for (let i = 0; i < 9000; i++) {
    const v = Math.random() * 40 - 20;
    g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 240 : 0},${v > 0 ? 220 : 0},${Math.abs(v) / 300})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

const stoneTex = (rep) => canvasTex(512, 512, (g, w, h) => stoneBlocks(g, w, h), rep);
const floorTex = (rep) => canvasTex(512, 512, (g, w, h) => stoneBlocks(g, w, h, [170, 158, 140], 4, 4), rep);
const paverTex = (rep) => canvasTex(512, 512, (g, w, h) => stoneBlocks(g, w, h, [95, 92, 88], 6, 6), rep);

function textTexture(lines, { w = 1024, h = 256, font = 'Georgia, serif', color = '#e8d3a0', bg = null, sizes } = {}) {
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const s = sizes ? sizes[i] : h / (n + 1.5);
      g.font = `600 ${s}px ${font}`;
      g.fillText(ln, w / 2, (h / (n + 1)) * (i + 1));
    });
  });
}

// ---------- Builders ----------
export function buildWorld(scene, loader) {
  const updaters = [];
  const stations = {};
  const colliders = []; // circles {x, z, r}

  // ---- Lighting ----
  scene.add(new THREE.HemisphereLight(0xffe6c0, 0x2a2018, 0.55));
  const warm = [[-6, 5, 4], [6, 5, 4], [-6, 5, -10], [6, 5, -10], [0, 7, -3]];
  warm.forEach(([x, y, z]) => {
    const l = new THREE.PointLight(0xffc27a, 18, 22, 1.6); l.position.set(x, y, z); scene.add(l);
  });

  // ---- Hall ----
  const hallW = HALL.maxX - HALL.minX, hallD = HALL.maxZ - HALL.minZ;
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex([4, 1.5]), roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallD),
    new THREE.MeshStandardMaterial({ map: floorTex([6, 7]), roughness: 0.35, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (HALL.minZ + HALL.maxZ) / 2);
  scene.add(floor);

  // side walls
  for (const x of [HALL.minX, HALL.maxX]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(hallD, HALL.wallH), stoneMat);
    wall.position.set(x, HALL.wallH / 2, (HALL.minZ + HALL.maxZ) / 2);
    wall.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(wall);
  }
  // entrance wall (solid)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(hallW, 13.4), stoneMat);
  back.position.set(0, 6.7, HALL.maxZ); back.rotation.y = Math.PI; scene.add(back);

  // door wall with opening
  const dwMat = new THREE.MeshStandardMaterial({ map: stoneTex([2, 1.5]), roughness: 0.9, side: THREE.DoubleSide });
  const sideW = (hallW / 2) - DOOR.halfW;
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sideW, 13.4, 0.8), dwMat);
    m.position.set(s * (DOOR.halfW + sideW / 2), 6.7, DOOR.z); scene.add(m);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR.halfW * 2, 13.4 - DOOR.h, 0.8), dwMat);
  lintel.position.set(0, DOOR.h + (13.4 - DOOR.h) / 2, DOOR.z); scene.add(lintel);
  // door arch trim
  const trim = new THREE.Mesh(new THREE.TorusGeometry(DOOR.halfW + 0.15, 0.18, 8, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xcdb48a, roughness: 0.7 }));
  trim.position.set(0, DOOR.h - DOOR.halfW * 0.2, DOOR.z + 0.45); trim.scale.y = 0.6; scene.add(trim);
  for (const s of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.36, DOOR.h - 0.6, 0.36), trim.material);
    jamb.position.set(s * (DOOR.halfW + 0.15), (DOOR.h - 0.6) / 2, DOOR.z + 0.45); scene.add(jamb);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.6),
    new THREE.MeshBasicMaterial({ map: textTexture(['FOUNTAIN COURTYARD  ·  DRONE SHOW  →'], { h: 128, sizes: [54] }), transparent: true }));
  sign.position.set(0, DOOR.h + 0.6, DOOR.z + 0.42); scene.add(sign);
  stations.door = new THREE.Vector3(0, 0, DOOR.z + 2);

  // barrel vault ceiling
  const vault = new THREE.Mesh(new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({ map: stoneTex([6, 3]), roughness: 0.95, side: THREE.BackSide }));
  vault.position.set(0, HALL.wallH, (HALL.minZ + HALL.maxZ) / 2);
  scene.add(vault);
  fixVault(vault, hallW, hallD);

  // columns + transverse arches
  const colMat = new THREE.MeshStandardMaterial({ map: stoneTex([1, 2]), roughness: 0.85 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xc9b38c, roughness: 0.8 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb860, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let z = 7; z >= -15; z -= 5.5) {
    for (const x of [-8.5, 8.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, HALL.wallH, 16), colMat);
      col.position.set(x, HALL.wallH / 2, z); scene.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 1.5), capMat);
      cap.position.set(x, HALL.wallH + 0.2, z); scene.add(cap);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), capMat);
      base.position.set(x, 0.17, z); scene.add(base);
      // uplight glow behind columns (like the warm wash in the photo)
      const g = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.5), glowMat);
      g.position.set(x + Math.sign(x) * 3.3, 3.2, z); g.rotation.y = -Math.sign(x) * Math.PI / 2; scene.add(g);
      colliders.push({ x, z, r: 0.9 });
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.35, 8, 48, Math.PI), capMat);
    arch.position.set(0, HALL.wallH + 0.4, z); arch.scale.y = 0.62; scene.add(arch);
    for (const s of [-1, 1]) { // side arcade arches
      const a = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.25, 8, 24, Math.PI), capMat);
      a.position.set(s * 8.5, HALL.wallH - 2.6 + 2.6, z - 2.75); a.rotation.y = Math.PI / 2; a.scale.y = 0.9;
      if (z > -15) scene.add(a);
    }
  }

  // ---- Centerpiece: plinth, light pillars, glass pane with line art ----
  const center = new THREE.Group(); center.position.set(0, 0, -3); scene.add(center);
  stations.exhibit = center.position.clone();
  colliders.push({ x: 0, z: -3, r: 3.6 });

  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3519, roughness: 0.45, metalness: 0.1 });
  const darkTop = new THREE.MeshStandardMaterial({ color: 0x2b241f, roughness: 0.25, metalness: 0.3 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.35, metalness: 0.85 });
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.4, 0.45, 64), wood); p1.position.y = 0.225; center.add(p1);
  const p1top = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.25, 0.03, 64), darkTop); p1top.position.y = 0.46; center.add(p1top);
  const p2 = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.35, 0.25, 64), wood); p2.position.y = 0.6; center.add(p2);
  const p2top = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.03, 64), darkTop); p2top.position.y = 0.74; center.add(p2top);
  // bronze medallion inlays around rim
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.31;
    if (Math.abs(a - Math.PI / 2) < 0.35) continue; // leave room for the plaque at the front
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.02, 32), bronze);
    d.scale.x = 1.3; d.position.set(Math.cos(a) * 2.75, 0.48, Math.sin(a) * 2.75); d.rotation.y = -a; center.add(d);
  }
  // plaque (front, facing the entrance / +z)
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.55),
    new THREE.MeshStandardMaterial({
      map: textTexture(['11:11', 'THE PHYSICS OF THEOPHANY', 'MIRACLES OF THE HOLY SPIRIT', 'DIVINE PROVIDENCE'],
        { w: 1024, h: 280, color: '#e9cf8f', bg: '#2a221c', sizes: [62, 46, 46, 46] }),
      roughness: 0.4, metalness: 0.4,
    }));
  plaque.rotation.x = -Math.PI / 2; plaque.position.set(0, 0.475, 2.75); center.add(plaque);

  // four lattice light pillars
  const latticeTex = canvasTex(128, 512, (g, w, h) => {
    g.fillStyle = '#0d0b08'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff6e0'; g.lineWidth = 3; g.shadowColor = '#fff'; g.shadowBlur = 8;
    for (let y = 0; y < h; y += 64) {
      g.beginPath(); g.moveTo(w / 2, y + 6); g.lineTo(w - 14, y + 32); g.lineTo(w / 2, y + 58); g.lineTo(14, y + 32); g.closePath(); g.stroke();
      g.beginPath(); g.arc(w / 2, y + 32, 9, 0, Math.PI * 2); g.stroke();
    }
    g.strokeRect(6, 2, w - 12, h - 4);
  });
  const pillarMat = new THREE.MeshBasicMaterial({ map: latticeTex });
  const pillars = [[-1.15, -0.55], [1.15, -0.55], [-1.15, 0.55], [1.15, 0.55]];
  for (const [x, z] of pillars) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.32), pillarMat);
    p.position.set(x, 0.75 + 1.7, z); center.add(p);
    for (const y of [0.8, 4.2]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.44), bronze); cap.position.set(x, y, z); center.add(cap);
    }
  }
  const pl = new THREE.PointLight(0xfff1d6, 10, 9, 1.5); pl.position.set(0, 2.8, 1.5); center.add(pl);

  // glass pane
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.1, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, depthWrite: false }));
  glass.position.set(0, 2.35, 0); center.add(glass);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(glass.geometry),
    new THREE.LineBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.6 }));
  edges.position.copy(glass.position); center.add(edges);

  // line art (loaded image), glowing on both faces of the glass
  const artMat = new THREE.MeshBasicMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: 0xfff8ee,
  });
  const art = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), artMat);
  art.position.set(0, 2.45, 0); center.add(art);
  const artGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.05), artMat.clone());
  artGlow.material.color.set(0x9fd8ff); artGlow.material.opacity = 0.35;
  artGlow.position.set(0, 2.45, -0.01); center.add(artGlow);

  const artTex = loader.load('assets/theophany-lineart.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; });
  artMat.map = artTex; artGlow.material.map = artTex;

  // swirling light ribbons around the pane (the flowing lines in the concept image)
  const ribbons = [];
  for (let r = 0; r < 7; r++) {
    const pts = Array.from({ length: 80 }, () => new THREE.Vector3());
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: new THREE.Color().setHSL(0.1 + r * 0.02, 0.4, 0.85), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
    }));
    line.position.set(0, 2.45, 0); center.add(line); ribbons.push({ line, phase: r * 0.9 });
  }
  updaters.push((dt, t) => {
    artMat.opacity = 0.85 + 0.15 * Math.sin(t * 1.7);
    artGlow.material.opacity = 0.25 + 0.15 * Math.sin(t * 1.1 + 1);
    for (const { line, phase } of ribbons) {
      const p = line.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = i / (p.count - 1);
        const a = u * Math.PI * 2.4 + t * 0.4 + phase;
        p.setXYZ(i, Math.sin(a) * (0.55 + 0.35 * Math.sin(phase + u * 5 + t * 0.6)),
          (u - 0.5) * 2.6 + 0.12 * Math.sin(a * 2 + t),
          Math.cos(a) * 0.18);
      }
      p.needsUpdate = true;
    }
  });

  // framed reference photos on the entrance wall
  const photoFrame = (file, x, caption) => {
    const g = new THREE.Group(); g.position.set(x, 2.6, HALL.maxZ - 0.05); g.rotation.y = Math.PI;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.2, 0.08), bronze); g.add(frame);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.0), new THREE.MeshBasicMaterial({ map: loader.load(file, (t) => (t.colorSpace = THREE.SRGBColorSpace)) }));
    pic.position.z = 0.05; g.add(pic);
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.35), new THREE.MeshBasicMaterial({ map: textTexture([caption], { h: 96, sizes: [40] }), transparent: true }));
    cap.position.set(0, -1.35, 0.05); g.add(cap);
    scene.add(g);
  };
  photoFrame('assets/exhibit-concept.jpg', -5.5, 'Exhibit concept: The Physics of Theophany');
  photoFrame('assets/ornaments-photo.jpg', 5.5, 'Etched glass ornaments: Miracles of the Holy Spirit');

  // ---- Christmas trees along the perimeter ----
  const trees = [];
  const ornamentMat = new THREE.MeshBasicMaterial({ map: artTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ornamentGlass = new THREE.MeshStandardMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false });
  const diamondGeo = new THREE.PlaneGeometry(0.34, 0.34); diamondGeo.rotateZ(Math.PI / 4); diamondGeo.scale(1, 1.3, 1);
  const diamondEdge = new THREE.EdgesGeometry(diamondGeo);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
  const treeSpots = [];
  for (let z = 4.25; z >= -13; z -= 5.5) { treeSpots.push([-10.6, z]); treeSpots.push([10.6, z]); }
  treeSpots.push([-10.4, 8.4], [10.4, 8.4], [-10.4, -16.3], [10.4, -16.3]);
  // courtyard trees flanking the path
  const yardTrees = [[-6, -24], [6, -24], [-14, -34], [14, -34], [-6, -44], [6, -44]];

  const lightPositions = [];
  const lightColors = [];
  const swingers = [];
  const makeTree = ([x, z], h = 4.2) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.7, 10), new THREE.MeshStandardMaterial({ color: 0x4a2f1a }));
    trunk.position.y = 0.35; g.add(trunk);
    const potMat = new THREE.MeshStandardMaterial({ color: 0x7a1414, roughness: 0.6 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 0.5, 20), potMat); pot.position.y = 0.25; g.add(pot);
    const needle = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.85, flatShading: true });
    const tiers = 5;
    for (let i = 0; i < tiers; i++) {
      const r = 1.35 * (1 - i / (tiers + 0.6)), th = h * 0.32;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, th, 14, 1), needle);
      cone.position.y = 0.6 + i * (h * 0.16) + th / 2; cone.rotation.y = i; g.add(cone);
    }
    // star
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.1 : 0.25;
      i ? starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.06, bevelEnabled: false }),
      new THREE.MeshBasicMaterial({ color: 0xffd36a }));
    star.position.y = 0.6 + h * 0.98; g.add(star);
    swingers.push({ obj: star, spin: true });
    // warm white string lights in a spiral (like the photo)
    const top = 0.6 + h * 0.95, bottom = 0.75;
    for (let i = 0; i < 90; i++) {
      const u = i / 90, y = bottom + (top - bottom) * u;
      const rad = 1.3 * (1 - u) + 0.08, a = u * Math.PI * 2 * 7;
      lightPositions.push(new THREE.Vector3(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad));
      lightColors.push(Math.random() < 0.85 ? new THREE.Color(1, 0.82, 0.5) : new THREE.Color().setHSL(Math.random(), 0.9, 0.6));
    }
    // diamond glass ornaments with the theophany etching + red/gold baubles
    for (let i = 0; i < 12; i++) {
      const u = 0.12 + (i / 12) * 0.72, a = i * 2.4 + Math.random();
      const rad = 1.3 * (1 - u) + 0.15, y = bottom + (top - bottom) * u;
      const holder = new THREE.Group(); holder.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); g.add(holder);
      const orn = new THREE.Group(); orn.position.y = -0.28; holder.add(orn);
      orn.add(new THREE.Mesh(diamondGeo, ornamentGlass));
      orn.add(new THREE.Mesh(diamondGeo, ornamentMat));
      orn.add(new THREE.LineSegments(diamondEdge, edgeMat));
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18), edgeMat); str.position.y = -0.09; holder.add(str);
      holder.rotation.y = -a + Math.PI / 2;
      swingers.push({ obj: holder, phase: Math.random() * 6 });
    }
    for (let i = 0; i < 14; i++) {
      const u = 0.05 + Math.random() * 0.8, a = Math.random() * Math.PI * 2;
      const rad = 1.3 * (1 - u) + 0.12, y = bottom + (top - bottom) * u;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10),
        new THREE.MeshStandardMaterial({ color: [0xb3121b, 0xd4a73c, 0xf2f2f2][i % 3], metalness: 0.8, roughness: 0.2 }));
      b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); g.add(b);
    }
    colliders.push({ x, z, r: 1.4 });
    trees.push(g);
  };
  treeSpots.forEach((s) => makeTree(s));
  yardTrees.forEach((s) => makeTree(s, 5));
  stations.trees = treeSpots.map(([x, z]) => new THREE.Vector3(x, 0, z));

  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial(), lightPositions.length);
  const m4 = new THREE.Matrix4();
  lightPositions.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); bulbs.setMatrixAt(i, m4); bulbs.setColorAt(i, lightColors[i]); });
  scene.add(bulbs);
  // soft glow halos around bulbs
  const haloGeo = new THREE.BufferGeometry().setFromPoints(lightPositions);
  haloGeo.setAttribute('color', new THREE.Float32BufferAttribute(lightColors.flatMap((c) => [c.r, c.g, c.b]), 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({ size: 0.28, map: glowSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
  scene.add(halos);
  // a warm light near each wall of trees so they read in the dark
  for (const x of [-10, 10]) for (const z of [3, -9]) {
    const l = new THREE.PointLight(0xffd59a, 6, 9, 1.8); l.position.set(x, 3, z); scene.add(l);
  }
  const tmpC = new THREE.Color();
  updaters.push((dt, t) => {
    for (let i = 0; i < lightColors.length; i++) {
      const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * (1.5 + (i % 7) * 0.3) + i * 1.7));
      bulbs.setColorAt(i, tmpC.copy(lightColors[i]).multiplyScalar(k));
    }
    bulbs.instanceColor.needsUpdate = true;
    for (const s of swingers) {
      if (s.spin) s.obj.rotation.y = t * 0.8;
      else s.obj.rotation.z = Math.sin(t * 1.2 + s.phase) * 0.08;
    }
  });

  // ---- Courtyard ----
  const yardW = YARD.maxX - YARD.minX, yardD = YARD.maxZ - YARD.minZ;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardD), new THREE.MeshStandardMaterial({ map: paverTex([8, 6]), roughness: 0.8 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, (YARD.minZ + YARD.maxZ) / 2); scene.add(ground);
  // outer building facade around the door, seen from outside
  const facade = new THREE.Mesh(new THREE.PlaneGeometry(60, 16), new THREE.MeshStandardMaterial({ map: stoneTex([8, 2]), roughness: 0.9 }));
  facade.position.set(0, 8, DOOR.z - 0.41); facade.rotation.y = Math.PI;
  // cut-out: draw facade as two side pieces + top so the door stays open
  const fl = facade.clone(); fl.geometry = new THREE.PlaneGeometry(30 - DOOR.halfW, 16); fl.position.x = -(DOOR.halfW + (30 - DOOR.halfW) / 2); scene.add(fl);
  const fr = facade.clone(); fr.geometry = fl.geometry; fr.position.x = DOOR.halfW + (30 - DOOR.halfW) / 2; scene.add(fr);
  const ft = facade.clone(); ft.geometry = new THREE.PlaneGeometry(DOOR.halfW * 2, 16 - DOOR.h); ft.position.set(0, DOOR.h + (16 - DOOR.h) / 2, DOOR.z - 0.41); scene.add(ft);
  // low perimeter walls
  const lowMat = new THREE.MeshStandardMaterial({ map: stoneTex([6, 0.5]), roughness: 0.9 });
  [[0, YARD.minZ, yardW, 0], [YARD.minX, -35, yardD, Math.PI / 2], [YARD.maxX, -35, yardD, Math.PI / 2]].forEach(([x, z, len, ry]) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(len, 1.1, 0.5), lowMat); w.position.set(x, 0.55, z); w.rotation.y = ry; scene.add(w);
  });
  // lamp posts
  for (const [x, z] of [[-3, -22], [3, -22], [-10, -30], [10, -30], [-10, -40], [10, -40]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0x1b1b1b, metalness: 0.7 }));
    post.position.set(x, 1.6, z); scene.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })); lamp.position.set(x, 3.3, z); scene.add(lamp);
    const l = new THREE.PointLight(0xffd59a, 4, 10, 1.8); l.position.set(x, 3.2, z); scene.add(l);
  }

  // sky dome + stars
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {},
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'varying vec3 vP; void main(){ float h = clamp(vP.y,0.0,1.0); vec3 c = mix(vec3(0.06,0.07,0.16), vec3(0.005,0.008,0.03), pow(h,0.5)); gl_FragColor = vec4(c,1.0);}',
  }));
  scene.add(sky);
  const starPts = [];
  for (let i = 0; i < 1800; i++) {
    const v = new THREE.Vector3().randomDirection(); if (v.y < 0.05) v.y = Math.abs(v.y) + 0.05;
    starPts.push(v.normalize().multiplyScalar(380));
  }
  scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(starPts),
    new THREE.PointsMaterial({ size: 1.4, color: 0xffffff, sizeAttenuation: false, transparent: true, opacity: 0.8 })));

  // ---- Fountain ----
  const f = new THREE.Group(); f.position.copy(FOUNTAIN); scene.add(f);
  stations.fountain = FOUNTAIN.clone();
  colliders.push({ x: FOUNTAIN.x, z: FOUNTAIN.z, r: 4.6 });
  const basinProfile = [[3.6, 0], [4.2, 0], [4.2, 0.7], [3.9, 0.75], [3.9, 0.25], [0, 0.25]].map(([x, y]) => new THREE.Vector2(x, y));
  f.add(new THREE.Mesh(new THREE.LatheGeometry(basinProfile, 64), new THREE.MeshStandardMaterial({ color: 0xbfb4a2, roughness: 0.7, side: THREE.DoubleSide })));
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x1f6fa8, emissive: 0x0a3a66, emissiveIntensity: 0.8, transparent: true, opacity: 0.85, roughness: 0.1, metalness: 0.3 });
  const water = new THREE.Mesh(new THREE.CircleGeometry(3.9, 64), waterMat); water.rotation.x = -Math.PI / 2; water.position.y = 0.55; f.add(water);
  const tierMat = new THREE.MeshStandardMaterial({ color: 0xcfc4b2, roughness: 0.6 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 2.0, 16), tierMat); stem.position.y = 1.0; f.add(stem);
  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.5, 0.35, 32), tierMat); bowl1.position.y = 1.9; f.add(bowl1);
  const stem2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 1.0, 12), tierMat); stem2.position.y = 2.5; f.add(stem2);
  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.3, 0.25, 32), tierMat); bowl2.position.y = 3.0; f.add(bowl2);
  const underLights = [0, 1, 2].map((i) => {
    const l = new THREE.PointLight(0x55aaff, 8, 10, 1.5);
    l.position.set(Math.cos(i * 2.1) * 2, 0.8, Math.sin(i * 2.1) * 2); f.add(l); return l;
  });
  // water particles: a central jet + overflow sheets from the bowls
  const NP = 2400;
  const wp = new Float32Array(NP * 3), wv = new Float32Array(NP * 3);
  const spawn = (i) => {
    const kind = i % 3;
    const a = Math.random() * Math.PI * 2;
    if (kind === 0) { // top jet
      wp.set([0, 3.15, 0], i * 3);
      wv.set([Math.cos(a) * 0.35, 4.2 + Math.random() * 0.6, Math.sin(a) * 0.35], i * 3);
    } else if (kind === 1) { // bowl2 rim
      wp.set([Math.cos(a) * 0.75, 3.05, Math.sin(a) * 0.75], i * 3);
      wv.set([Math.cos(a) * 0.5, 0.2, Math.sin(a) * 0.5], i * 3);
    } else { // bowl1 rim
      wp.set([Math.cos(a) * 1.5, 1.98, Math.sin(a) * 1.5], i * 3);
      wv.set([Math.cos(a) * 0.7, 0.2, Math.sin(a) * 0.7], i * 3);
    }
  };
  for (let i = 0; i < NP; i++) { spawn(i); wp[i * 3 + 1] -= Math.random() * 3; }
  const wgeo = new THREE.BufferGeometry(); wgeo.setAttribute('position', new THREE.BufferAttribute(wp, 3));
  const wpts = new THREE.Points(wgeo, new THREE.PointsMaterial({ size: 0.07, color: 0xbfe6ff, map: glowSprite(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  wpts.frustumCulled = false; f.add(wpts);
  updaters.push((dt, t) => {
    dt = Math.min(dt, 0.05);
    for (let i = 0; i < NP; i++) {
      const j = i * 3;
      wv[j + 1] -= 9.8 * dt;
      wp[j] += wv[j] * dt; wp[j + 1] += wv[j + 1] * dt; wp[j + 2] += wv[j + 2] * dt;
      if (wp[j + 1] < 0.55) spawn(i);
    }
    wgeo.attributes.position.needsUpdate = true;
    underLights.forEach((l, i) => l.color.setHSL((t * 0.05 + i / 3) % 1, 0.8, 0.6));
    waterMat.emissive.setHSL((t * 0.05) % 1, 0.7, 0.18);
  });

  return { updaters, stations, colliders };
}

// The half-cylinder vault: rebuild cleanly so it spans x (across) and runs along z.
function fixVault(mesh, hallW, hallD) {
  const geo = new THREE.CylinderGeometry(hallW / 2, hallW / 2, hallD, 40, 1, true, -Math.PI / 2, Math.PI);
  // Cylinder axis is Y; theta from -90..+90 deg covers the +z half. Rotate so axis -> Z and arc faces up.
  geo.rotateX(-Math.PI / 2); // axis now along Z, the arc half is +y
  mesh.geometry.dispose();
  mesh.geometry = geo;
  mesh.rotation.set(0, 0, 0);
  mesh.scale.set(1, 0.55, 1);
}
