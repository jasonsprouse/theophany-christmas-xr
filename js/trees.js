import * as THREE from 'three';
import { glowSprite } from './textures.js';

function createBoughTierGeometry(radius, height, lobes = 11) {
  // Sculpted scalloped evergreen bough tier — much more organic than a plain cone
  const geo = new THREE.ConeGeometry(radius, height, lobes * 3, 4, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.01) continue;
    const angle = Math.atan2(z, x);
    // normalized height from bottom (0) to tip (1)
    const hNorm = (y + height / 2) / height;
    const lobe = Math.cos(angle * lobes) * 0.5 + 0.5;
    const droop = (1 - hNorm) * (0.14 + 0.14 * lobe);
    const scale = 1.0 + (1 - hNorm) * (lobe * 0.22 - 0.08);
    pos.setXYZ(i, x * scale, y - droop, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBeveledDiamondGeometry(w = 0.24, h = 0.34, depth = 0.01, bevel = 0.014) {
  const s = new THREE.Shape();
  s.moveTo(0, h / 2);
  s.lineTo(w / 2, 0);
  s.lineTo(0, -h / 2);
  s.lineTo(-w / 2, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel * 0.75,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createStarGeometry(outerR = 0.28, innerR = 0.11, depth = 0.07) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    i === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.015, bevelSegments: 1 });
  geo.center();
  return geo;
}

export function buildTrees(scene, camera, tex, { interactables, colliders }) {
  const updaters = [];
  const treeSpots = [];
  for (let z = 4.25; z >= -13; z -= 5.5) {
    treeSpots.push({ x: -10.55, z, h: 4.15, outdoor: false });
    treeSpots.push({ x: 10.55, z, h: 4.15, outdoor: false });
  }
  treeSpots.push(
    { x: -10.35, z: 8.45, h: 4.0, outdoor: false },
    { x: 10.35, z: 8.45, h: 4.0, outdoor: false },
    { x: -10.35, z: -16.1, h: 4.0, outdoor: false },
    { x: 10.35, z: -16.1, h: 4.0, outdoor: false }
  );

  // Courtyard evergreens flanking path & fountain
  const yardSpots = [
    { x: -6.8, z: -24.5, h: 4.9, outdoor: true },
    { x: 6.8, z: -24.5, h: 4.9, outdoor: true },
    { x: -14.8, z: -34.0, h: 5.4, outdoor: true },
    { x: 14.8, z: -34.0, h: 5.4, outdoor: true },
    { x: -7.2, z: -44.2, h: 5.2, outdoor: true },
    { x: 7.2, z: -44.2, h: 5.2, outdoor: true },
  ];
  const allSpots = [...treeSpots, ...yardSpots];

  // Shared materials
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f2614, roughness: 0.9 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0x6e1517, roughness: 0.52, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9ad4e, roughness: 0.24, metalness: 0.88 });
  const pineIndoorMat = new THREE.MeshStandardMaterial({ color: 0x184226, roughness: 0.84, metalness: 0.02, flatShading: true });
  const pineOutdoorMat = new THREE.MeshStandardMaterial({ color: 0x1a3f2b, roughness: 0.78, metalness: 0.04, flatShading: true });
  const frostCapMat = new THREE.MeshStandardMaterial({ color: 0xe6f1fa, roughness: 0.75, transparent: true, opacity: 0.72 });
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c, emissive: 0xffc852, emissiveIntensity: 1.35, roughness: 0.25, metalness: 0.75,
  });

  // Beveled diamond glass ornament materials (faithful to ornaments-photo.jpg)
  const diamondGeo = createBeveledDiamondGeometry(0.26, 0.37, 0.01, 0.014);
  const diamondEdgeGeo = new THREE.EdgesGeometry(diamondGeo, 24);
  const ornamentGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf6ff, transparent: true, opacity: 0.24, roughness: 0.06, metalness: 0.1,
    clearcoat: 1.0, clearcoatRoughness: 0.05, depthWrite: false,
  });
  const ornamentArtMat = new THREE.MeshBasicMaterial({
    map: tex.artTex, color: 0xf4fbff, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const ornamentTextMat = new THREE.MeshBasicMaterial({
    map: tex.ornamentLabel, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85,
  });
  const ornamentEdgeMat = new THREE.LineBasicMaterial({ color: 0xeef8ff, transparent: true, opacity: 0.78 });
  const silverCordMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.3, metalness: 0.85 });

  // Pre-generate 7 bough tier geometries (shared across all trees!)
  const tiers = 7;
  const boughGeos = [];
  for (let i = 0; i < tiers; i++) {
    const r = 1.42 * (1 - i / (tiers + 0.55));
    const th = 1.18 * (1 - i * 0.05);
    boughGeos.push(createBoughTierGeometry(r, th, 11 - Math.floor(i / 2)));
  }
  const starGeo = createStarGeometry(0.26, 0.105, 0.06);
  const artPlaneGeo = new THREE.PlaneGeometry(0.20, 0.20);
  const labelPlaneGeo = new THREE.PlaneGeometry(0.23, 0.23);

  const giftMats = [
    new THREE.MeshStandardMaterial({ color: 0x7d141b, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0x164a32, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ color: 0x1f365c, roughness: 0.52 }),
  ];

  // Batched instanced data for lights & baubles
  const lightPositions = [];
  const lightColors = [];
  const baubleBuckets = [[], [], []]; // crimson, gold, pearl
  const swingers = [];
  const ornamentHits = [];

  function buildOrnamentPiece(scale = 1) {
    const orn = new THREE.Group();
    const glass = new THREE.Mesh(diamondGeo, ornamentGlassMat);
    orn.add(glass);
    const edges = new THREE.LineSegments(diamondEdgeGeo, ornamentEdgeMat);
    orn.add(edges);
    const art = new THREE.Mesh(artPlaneGeo, ornamentArtMat);
    art.position.set(0, 0.015, 0.008);
    orn.add(art);
    const artBack = art.clone();
    artBack.position.z = -0.008;
    orn.add(artBack);
    const lbl = new THREE.Mesh(labelPlaneGeo, ornamentTextMat);
    lbl.position.set(0, -0.025, 0.009);
    orn.add(lbl);
    // Top silver hanging eyelet
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0035, 6, 12), silverCordMat);
    eye.position.y = 0.175;
    orn.add(eye);
    orn.scale.setScalar(scale);
    return { orn, glass };
  }

  allSpots.forEach((spot, treeIdx) => {
    const { x, z, h, outdoor } = spot;
    const scaleH = h / 4.2;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);

    // Trunk & decorative brass-trimmed planter pot
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.85, 10), trunkMat);
    trunk.position.y = 0.42; g.add(trunk);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.56, 20), potMat);
    pot.position.y = 0.28; pot.castShadow = !outdoor; g.add(pot);
    const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.035, 8, 24), goldMat);
    potRim.rotation.x = Math.PI / 2; potRim.position.y = 0.55; g.add(potRim);

    // 7 staggered sculpted bough tiers
    const pineMat = outdoor ? pineOutdoorMat : pineIndoorMat;
    const baseBottom = 0.68;
    const treeTop = baseBottom + h * 0.96;
    for (let i = 0; i < tiers; i++) {
      const cone = new THREE.Mesh(boughGeos[i], pineMat);
      const y = baseBottom + i * (h * 0.125) + 0.46 * scaleH;
      cone.position.y = y;
      cone.scale.set(scaleH * 0.96, scaleH, scaleH * 0.96);
      cone.rotation.y = i * 0.95 + treeIdx * 0.6;
      cone.castShadow = !outdoor && i < 3;
      cone.receiveShadow = true;
      g.add(cone);

      // Subtle snow dusting rim on outdoor evergreens
      if (outdoor && i >= 1) {
        const snowR = 1.24 * scaleH * (1 - i / (tiers + 0.6));
        const snowRing = new THREE.Mesh(new THREE.ConeGeometry(snowR, 0.16, 12, 1, true), frostCapMat);
        snowRing.position.y = y + 0.34 * scaleH;
        snowRing.rotation.y = cone.rotation.y;
        g.add(snowRing);
      }
    }

    // Glowing gold topper star
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.y = treeTop + 0.14;
    g.add(star);
    swingers.push({ obj: star, spin: true });

    // Spiral gold-bead garland ribbon hugging the tree contour
    const garlandPts = [];
    for (let i = 0; i <= 72; i++) {
      const u = i / 72;
      const y = baseBottom + 0.32 + u * (treeTop - baseBottom - 0.62);
      const rad = (1.28 * scaleH) * (1 - u * 0.90) + 0.02;
      const a = u * Math.PI * 2 * 5.2 + treeIdx;
      garlandPts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
    const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
    const garland = new THREE.Mesh(new THREE.TubeGeometry(garlandCurve, 64, 0.016, 5, false), goldMat);
    g.add(garland);

    // Warm-white fairy lights nestled tightly on branch tips
    const bulbCount = outdoor ? 70 : 88;
    for (let i = 0; i < bulbCount; i++) {
      const u = i / bulbCount;
      const y = baseBottom + 0.15 + u * (treeTop - baseBottom - 0.3);
      const rad = (1.34 * scaleH) * (1 - u * 0.93) + 0.04;
      const a = u * Math.PI * 2 * 7.5 + treeIdx * 1.1;
      lightPositions.push(new THREE.Vector3(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad));
      // 88% warm golden candle-white (like ornaments-photo.jpg), 12% subtle festive jewel tone
      const c = Math.random() < 0.88
        ? new THREE.Color(1.0, 0.84 + Math.random() * 0.1, 0.52 + Math.random() * 0.12)
        : new THREE.Color().setHSL([0.0, 0.12, 0.56][i % 3], 0.88, 0.62);
      lightColors.push(c);
    }

    // Hanging 3D Beveled Diamond Etched Glass Ornaments (front-facing navigable angles)
    const ornCount = outdoor ? 8 : 10;
    for (let i = 0; i < ornCount; i++) {
      const u = 0.14 + (i / ornCount) * 0.64;
      const a = i * 2.399 + treeIdx * 0.7; // golden angle spacing prevents clustering
      const rad = (1.34 * scaleH) * (1 - u * 0.88) + 0.11;
      const y = baseBottom + 0.25 + u * (treeTop - baseBottom - 0.45);
      const holder = new THREE.Group();
      holder.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
      holder.rotation.y = -a + Math.PI / 2;
      g.add(holder);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.13, 4), silverCordMat);
      cord.position.y = -0.065;
      holder.add(cord);

      const { orn, glass } = buildOrnamentPiece(outdoor ? 1.05 : 0.94);
      orn.position.y = -0.29;
      holder.add(orn);

      if (!outdoor) {
        glass.userData = { kind: 'ornament', treeIdx, title: 'Etched Crystal Ornament' };
        interactables.push(glass);
        ornamentHits.push(glass);
      }
      swingers.push({ obj: holder, phase: i * 1.4 + treeIdx });
    }

    // Batched reflective baubles
    for (let i = 0; i < 15; i++) {
      const u = 0.08 + ((i + 0.5) / 15) * 0.74;
      const a = i * 1.85 + treeIdx * 1.3;
      const rad = (1.32 * scaleH) * (1 - u * 0.9) + 0.06;
      const y = baseBottom + 0.18 + u * (treeTop - baseBottom - 0.35);
      baubleBuckets[i % 3].push(new THREE.Vector3(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad));
    }

    // Wrapped holiday gift boxes neatly nestled around indoor tree bases
    if (!outdoor) {
      const dirToCenter = Math.sign(-x);
      for (let b = 0; b < 3; b++) {
        const bw = 0.32 + (b % 2) * 0.14;
        const bh = 0.22 + ((b + treeIdx) % 3) * 0.08;
        const bd = 0.28 + ((b + 1) % 2) * 0.12;
        const box = new THREE.Group();
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), giftMats[(treeIdx + b) % giftMats.length]);
        box.add(mesh);
        const rib1 = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.015, bh + 0.015, 0.045), goldMat);
        const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, bh + 0.015, bd + 0.015), goldMat);
        box.add(rib1, rib2);
        const ang = (b - 1) * 0.72 + (dirToCenter > 0 ? 0 : Math.PI);
        box.position.set(Math.cos(ang) * 0.86, bh / 2, Math.sin(ang) * 0.86);
        box.rotation.y = ang + 0.35;
        g.add(box);
      }
    }

    colliders.push({ x, z, r: 1.48 * scaleH });
  });

  // Create single InstancedMesh for all baubles per color (3 draw calls total!)
  const baubleGeo = new THREE.SphereGeometry(0.082, 12, 10);
  const baubleMats = [
    new THREE.MeshStandardMaterial({ color: 0xa8131d, metalness: 0.85, roughness: 0.16 }),
    new THREE.MeshStandardMaterial({ color: 0xdcb04c, metalness: 0.9, roughness: 0.14 }),
    new THREE.MeshStandardMaterial({ color: 0xe6edf5, metalness: 0.88, roughness: 0.15 }),
  ];
  const m4 = new THREE.Matrix4();
  baubleBuckets.forEach((pts, idx) => {
    const inst = new THREE.InstancedMesh(baubleGeo, baubleMats[idx], pts.length);
    pts.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); inst.setMatrixAt(i, m4); });
    scene.add(inst);
  });

  // Instanced LED bulbs + soft additive halos
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.032, 6, 4),
    new THREE.MeshBasicMaterial(),
    lightPositions.length
  );
  lightPositions.forEach((p, i) => {
    m4.makeTranslation(p.x, p.y, p.z);
    bulbs.setMatrixAt(i, m4);
    bulbs.setColorAt(i, lightColors[i]);
  });
  scene.add(bulbs);

  const haloGeo = new THREE.BufferGeometry().setFromPoints(lightPositions);
  haloGeo.setAttribute('color', new THREE.Float32BufferAttribute(lightColors.flatMap((c) => [c.r, c.g, c.b]), 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({
    size: 0.24, map: glowSprite(), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.65,
  }));
  scene.add(halos);

  // Subtle warm fill lights along indoor tree alcoves
  for (const x of [-9.8, 9.8]) for (const z of [3.5, -8.5]) {
    const l = new THREE.PointLight(0xffd292, 5.5, 9, 1.8);
    l.position.set(x, 2.7, z);
    scene.add(l);
  }

  // ---- Interactive 3D Close-Up Ornament Inspector (attached to camera space) ----
  const inspector = new THREE.Group();
  inspector.position.set(0, -0.02, -0.82);
  inspector.visible = false;

  // Dark obsidian gallery velvet disc behind the ornament so white crystal etchings pop cleanly
  const inspectBackdrop = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 48),
    new THREE.MeshBasicMaterial({ color: 0x090b12, transparent: true, opacity: 0.82, depthWrite: false })
  );
  inspectBackdrop.position.z = -0.15;
  inspector.add(inspectBackdrop);
  const backdropRing = new THREE.Mesh(
    new THREE.RingGeometry(0.455, 0.465, 48),
    new THREE.MeshBasicMaterial({ color: 0xd4aa58, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
  );
  backdropRing.position.z = -0.148;
  inspector.add(backdropRing);

  const heroOrn = buildOrnamentPiece(1.62);
  inspector.add(heroOrn.orn);
  // Subtle silver ribbon loop at the top of the close-up ornament
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.005, 8, 24), silverCordMat);
  loop.position.y = 0.34;
  inspector.add(loop);
  // Gentle side rim light catches beveled glass edges without blowing out the etching
  const inspectLight = new THREE.PointLight(0xffdfb0, 0.75, 2.2);
  inspectLight.position.set(0.42, 0.22, 0.25);
  inspector.add(inspectLight);
  camera.add(inspector);

  let inspecting = false;
  let inspectProgress = 0;
  let inspectSpinOffset = 0;

  function setInspecting(on) {
    inspecting = !!on;
    if (inspecting) inspector.visible = true;
    return inspecting;
  }

  // ---- Animation ----
  const tmpC = new THREE.Color();
  updaters.push((dt, t, state) => {
    const energy = state.audioEnergy || 0;
    for (let i = 0; i < lightColors.length; i++) {
      const tw = 0.58 + 0.42 * Math.max(0, Math.sin(t * (1.4 + (i % 7) * 0.28) + i * 1.618));
      bulbs.setColorAt(i, tmpC.copy(lightColors[i]).multiplyScalar(tw + energy * 0.2));
    }
    bulbs.instanceColor.needsUpdate = true;

    for (const s of swingers) {
      if (s.spin) s.obj.rotation.y = t * 0.7;
      else s.obj.rotation.z = Math.sin(t * 1.15 + s.phase) * 0.075;
    }

    // Smoothly animate the 3D ornament inspector
    const target = inspecting ? 1 : 0;
    inspectProgress += (target - inspectProgress) * Math.min(1, dt * 7);
    if (inspectProgress < 0.01 && !inspecting) {
      inspector.visible = false;
    } else {
      inspector.scale.setScalar(0.15 + 0.85 * inspectProgress);
      heroOrn.orn.rotation.y = Math.sin(t * 0.7) * 0.55 + inspectSpinOffset;
      heroOrn.orn.rotation.x = Math.sin(t * 0.45) * 0.1;
    }
  });

  return {
    updaters,
    treeStations: treeSpots.map((s) => new THREE.Vector3(s.x, 0, s.z)),
    setInspecting,
    isInspecting: () => inspecting,
    rotateInspector: (delta) => { inspectSpinOffset += delta; },
  };
}
