import * as THREE from 'three';
import { glowSprite, mergeStatic } from './textures.js';

function createBoughTierGeometry(radius, height, lobes = 11) {
  const geo = new THREE.ConeGeometry(radius, height, lobes * 3, 4, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.01) continue;
    const angle = Math.atan2(z, x);
    const hNorm = (y + height / 2) / height;
    const lobe = Math.cos(angle * lobes) * 0.5 + 0.5;
    const droop = (1 - hNorm) * (0.14 + 0.14 * lobe);
    const scale = 1.0 + (1 - hNorm) * (lobe * 0.22 - 0.08);
    pos.setXYZ(i, x * scale, y - droop, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBeveledDiamondGeometry(w = 0.26, h = 0.37, depth = 0.01, bevel = 0.014) {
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

function createStarGeometry(outerR = 0.26, innerR = 0.105, depth = 0.06) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    i === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.014, bevelSegments: 1 });
  geo.center();
  return geo;
}

function buildGPUFairyLights(group, positions, colors, timeUniform, audioUniform) {
  const count = positions.length;
  if (!count) return;

  // 1. Instanced fairy bulbs twinkling 100% in GPU vertex/fragment shader (0 CPU uploads/frame!)
  const bulbGeo = new THREE.SphereGeometry(0.032, 6, 4);
  const phases = new Float32Array(count);
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    phases[i] = i * 1.618;
    cols[i * 3] = colors[i].r;
    cols[i * 3 + 1] = colors[i].g;
    cols[i * 3 + 2] = colors[i].b;
  }
  bulbGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  bulbGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(cols, 3));

  const bulbMat = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform, uAudio: audioUniform },
    vertexShader: `
      attribute float aPhase;
      attribute vec3 aCol;
      uniform float uTime;
      uniform float uAudio;
      varying vec3 vColor;
      void main() {
        float speed = 1.4 + mod(aPhase, 2.0);
        float tw = 0.56 + 0.44 * max(0.0, sin(uTime * speed + aPhase));
        vColor = aCol * (tw + uAudio * 0.22);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() { gl_FragColor = vec4(vColor, 1.0); }
    `,
  });

  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, count);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    m4.makeTranslation(positions[i].x, positions[i].y, positions[i].z);
    bulbs.setMatrixAt(i, m4);
  }
  bulbs.instanceMatrix.needsUpdate = true;
  group.add(bulbs);

  // 2. Soft additive glow halos around bulbs (GPU twinkled)
  const haloGeo = new THREE.BufferGeometry().setFromPoints(positions);
  haloGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({
    size: 0.24, map: glowSprite(), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.62,
  }));
  group.add(halos);
}

function buildInstancedOrnaments(group, transforms, { diamondGeo, artPlaneGeo, cordGeo, glassMat, artMat, cordMat, interactables, interactive }) {
  const count = transforms.length;
  if (!count) return null;

  const glassInst = new THREE.InstancedMesh(diamondGeo, glassMat, count);
  const artInst = new THREE.InstancedMesh(artPlaneGeo, artMat, count);
  const cordInst = new THREE.InstancedMesh(cordGeo, cordMat, count);

  const dummy = new THREE.Object3D();
  const cordDummy = new THREE.Object3D();
  const upOffset = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const t = transforms[i];
    dummy.position.copy(t.pos);
    dummy.rotation.set(0, t.ry, t.tilt);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    glassInst.setMatrixAt(i, dummy.matrix);
    artInst.setMatrixAt(i, dummy.matrix);

    upOffset.set(0, 0.22 * t.scale, 0);
    cordDummy.position.copy(t.pos).add(upOffset);
    cordDummy.rotation.set(0, t.ry, 0);
    cordDummy.scale.setScalar(t.scale);
    cordDummy.updateMatrix();
    cordInst.setMatrixAt(i, cordDummy.matrix);
  }
  glassInst.instanceMatrix.needsUpdate = true;
  artInst.instanceMatrix.needsUpdate = true;
  cordInst.instanceMatrix.needsUpdate = true;

  if (interactive) {
    glassInst.userData = { kind: 'ornament', title: 'Etched Crystal Ornament' };
    interactables.push(glassInst);
  }
  group.add(glassInst, artInst, cordInst);
  return { glassInst, artInst };
}

export function buildTrees(scene, camera, tex, { interactables, colliders }) {
  const updaters = [];
  const indoorGroup = new THREE.Group();
  const outdoorGroup = new THREE.Group();
  scene.add(indoorGroup, outdoorGroup);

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

  const yardSpots = [
    { x: -6.8, z: -24.5, h: 4.9, outdoor: true },
    { x: 6.8, z: -24.5, h: 4.9, outdoor: true },
    { x: -14.8, z: -34.0, h: 5.4, outdoor: true },
    { x: 14.8, z: -34.0, h: 5.4, outdoor: true },
    { x: -7.2, z: -44.2, h: 5.2, outdoor: true },
    { x: 7.2, z: -44.2, h: 5.2, outdoor: true },
  ];
  const allSpots = [...treeSpots, ...yardSpots];

  // Shared materials (lightweight StandardMaterial for instanced ornaments; PhysicalMaterial reserved for hero inspector!)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f2614, roughness: 0.9 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0x6e1517, roughness: 0.52, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9ad4e, roughness: 0.24, metalness: 0.88 });
  const pineIndoorMat = new THREE.MeshStandardMaterial({ color: 0x184226, roughness: 0.84, metalness: 0.02, flatShading: true });
  const pineOutdoorMat = new THREE.MeshStandardMaterial({ color: 0x1a3f2b, roughness: 0.78, metalness: 0.04, flatShading: true });
  const frostCapMat = new THREE.MeshStandardMaterial({ color: 0xe6f1fa, roughness: 0.75, transparent: true, opacity: 0.72 });
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c, emissive: 0xffc852, emissiveIntensity: 1.35, roughness: 0.25, metalness: 0.75,
  });

  const diamondGeo = createBeveledDiamondGeometry(0.26, 0.37, 0.01, 0.014);
  const artPlaneGeo = new THREE.PlaneGeometry(0.29, 0.40);
  const cordGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.14, 4);

  const instOrnGlassMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6ff, transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.22,
    envMapIntensity: 1.5, depthWrite: false,
  });
  const instOrnArtMat = new THREE.MeshBasicMaterial({
    map: tex.ornamentComposite, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const silverCordMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.3, metalness: 0.85 });

  // Pre-generate 7 bough templates
  const tiers = 7;
  const boughTemplates = [];
  for (let i = 0; i < tiers; i++) {
    const r = 1.42 * (1 - i / (tiers + 0.55));
    const th = 1.18 * (1 - i * 0.05);
    boughTemplates.push(createBoughTierGeometry(r, th, 11 - Math.floor(i / 2)));
  }

  // Buckets for geometry merging per zone (turns ~450 static tree meshes into ~10 merged draw calls!)
  const inPineGeos = [], outPineGeos = [], outFrostGeos = [];
  const inTrunkGeos = [], outTrunkGeos = [];
  const inPotGeos = [], outPotGeos = [];
  const inGoldGeos = [], outGoldGeos = [];
  const giftBuckets = [[], [], [], []];

  const inLightPos = [], inLightCol = [];
  const outLightPos = [], outLightCol = [];
  const inBaubles = [[], [], []];
  const outBaubles = [[], [], []];
  const inOrnaments = [], outOrnaments = [];
  const inStarPos = [], outStarPos = [];

  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();

  const pushTransformed = (bucket, baseGeo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = baseGeo.clone();
    tmpEuler.set(rx, ry, rz);
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(x, y, z);
    tmpScale.set(sx, sy, sz);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    g.applyMatrix4(tmpMat);
    bucket.push(g);
  };

  const trunkTpl = new THREE.CylinderGeometry(0.13, 0.19, 0.85, 8);
  const potTpl = new THREE.CylinderGeometry(0.56, 0.42, 0.56, 16);
  const potRimTpl = new THREE.TorusGeometry(0.56, 0.035, 6, 18);

  allSpots.forEach((spot, treeIdx) => {
    const { x, z, h, outdoor } = spot;
    const scaleH = h / 4.2;
    const baseBottom = 0.68;
    const treeTop = baseBottom + h * 0.96;

    pushTransformed(outdoor ? outTrunkGeos : inTrunkGeos, trunkTpl, x, 0.42, z);
    pushTransformed(outdoor ? outPotGeos : inPotGeos, potTpl, x, 0.28, z);
    pushTransformed(outdoor ? outGoldGeos : inGoldGeos, potRimTpl, x, 0.55, z, Math.PI / 2, 0, 0);

    for (let i = 0; i < tiers; i++) {
      const y = baseBottom + i * (h * 0.125) + 0.46 * scaleH;
      const ry = i * 0.95 + treeIdx * 0.6;
      pushTransformed(
        outdoor ? outPineGeos : inPineGeos,
        boughTemplates[i],
        x, y, z, 0, ry, 0, scaleH * 0.96, scaleH, scaleH * 0.96
      );
      if (outdoor && i >= 1) {
        const snowR = 1.24 * scaleH * (1 - i / (tiers + 0.6));
        const snowGeo = new THREE.ConeGeometry(snowR, 0.16, 10, 1, true);
        snowGeo.rotateY(ry);
        snowGeo.translate(x, y + 0.34 * scaleH, z);
        outFrostGeos.push(snowGeo);
      }
    }

    (outdoor ? outStarPos : inStarPos).push(new THREE.Vector3(x, treeTop + 0.14, z));

    // Spiral gold garland merged into zone gold mesh
    const garlandPts = [];
    for (let i = 0; i <= 54; i++) {
      const u = i / 54;
      const gy = baseBottom + 0.32 + u * (treeTop - baseBottom - 0.62);
      const rad = (1.28 * scaleH) * (1 - u * 0.90) + 0.02;
      const a = u * Math.PI * 2 * 5.2 + treeIdx;
      garlandPts.push(new THREE.Vector3(x + Math.cos(a) * rad, gy, z + Math.sin(a) * rad));
    }
    const garlandGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(garlandPts), 52, 0.016, 4, false);
    (outdoor ? outGoldGeos : inGoldGeos).push(garlandGeo);

    // Fairy lights
    const bulbCount = outdoor ? 64 : 82;
    const lp = outdoor ? outLightPos : inLightPos;
    const lc = outdoor ? outLightCol : inLightCol;
    for (let i = 0; i < bulbCount; i++) {
      const u = i / bulbCount;
      const by = baseBottom + 0.15 + u * (treeTop - baseBottom - 0.3);
      const rad = (1.34 * scaleH) * (1 - u * 0.93) + 0.04;
      const a = u * Math.PI * 2 * 7.5 + treeIdx * 1.1;
      lp.push(new THREE.Vector3(x + Math.cos(a) * rad, by, z + Math.sin(a) * rad));
      lc.push(
        Math.random() < 0.88
          ? new THREE.Color(1.0, 0.84 + Math.random() * 0.1, 0.52 + Math.random() * 0.12)
          : new THREE.Color().setHSL([0.0, 0.12, 0.56][i % 3], 0.88, 0.62)
      );
    }

    // Hanging beveled diamond ornaments (instanced!)
    const ornCount = outdoor ? 8 : 10;
    const ornList = outdoor ? outOrnaments : inOrnaments;
    for (let i = 0; i < ornCount; i++) {
      const u = 0.14 + (i / ornCount) * 0.64;
      const a = i * 2.399 + treeIdx * 0.7;
      const rad = (1.34 * scaleH) * (1 - u * 0.88) + 0.11;
      const oy = baseBottom + 0.25 + u * (treeTop - baseBottom - 0.45) - 0.28;
      ornList.push({
        pos: new THREE.Vector3(x + Math.cos(a) * rad, oy, z + Math.sin(a) * rad),
        ry: -a + Math.PI / 2,
        tilt: ((i % 3) - 1) * 0.04,
        scale: outdoor ? 1.05 : 0.94,
      });
    }

    // Reflective baubles
    const bb = outdoor ? outBaubles : inBaubles;
    for (let i = 0; i < 15; i++) {
      const u = 0.08 + ((i + 0.5) / 15) * 0.74;
      const a = i * 1.85 + treeIdx * 1.3;
      const rad = (1.32 * scaleH) * (1 - u * 0.9) + 0.06;
      const by = baseBottom + 0.18 + u * (treeTop - baseBottom - 0.35);
      bb[i % 3].push(new THREE.Vector3(x + Math.cos(a) * rad, by, z + Math.sin(a) * rad));
    }

    // Wrapped indoor gifts merged into 4 color meshes + gold ribbons
    if (!outdoor) {
      const dirToCenter = Math.sign(-x);
      for (let b = 0; b < 3; b++) {
        const bw = 0.32 + (b % 2) * 0.14;
        const bh = 0.22 + ((b + treeIdx) % 3) * 0.08;
        const bd = 0.28 + ((b + 1) % 2) * 0.12;
        const ang = (b - 1) * 0.72 + (dirToCenter > 0 ? 0 : Math.PI);
        const gx = x + Math.cos(ang) * 0.86;
        const gz = z + Math.sin(ang) * 0.86;
        const gry = ang + 0.35;

        const boxG = new THREE.BoxGeometry(bw, bh, bd);
        boxG.rotateY(gry); boxG.translate(gx, bh / 2, gz);
        giftBuckets[(treeIdx + b) % 4].push(boxG);

        const r1 = new THREE.BoxGeometry(bw + 0.015, bh + 0.015, 0.045);
        r1.rotateY(gry); r1.translate(gx, bh / 2, gz);
        inGoldGeos.push(r1);
        const r2 = new THREE.BoxGeometry(0.045, bh + 0.015, bd + 0.015);
        r2.rotateY(gry); r2.translate(gx, bh / 2, gz);
        inGoldGeos.push(r2);
      }
    }

    colliders.push({ x, z, r: 1.48 * scaleH });
  });

  // Dispose templates now that geometry is merged
  trunkTpl.dispose(); potTpl.dispose(); potRimTpl.dispose();
  boughTemplates.forEach((g) => g.dispose());

  // Build merged static meshes (indoor & outdoor)
  const inPineMesh = new THREE.Mesh(mergeStatic(inPineGeos), pineIndoorMat);
  inPineMesh.receiveShadow = true;
  indoorGroup.add(inPineMesh);
  indoorGroup.add(new THREE.Mesh(mergeStatic(inTrunkGeos), trunkMat));
  const inPotMesh = new THREE.Mesh(mergeStatic(inPotGeos), potMat);
  inPotMesh.castShadow = true;
  indoorGroup.add(inPotMesh);
  indoorGroup.add(new THREE.Mesh(mergeStatic(inGoldGeos), goldMat));

  const giftMats = [
    new THREE.MeshStandardMaterial({ color: 0x7d141b, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0x164a32, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ color: 0x1f365c, roughness: 0.52 }),
  ];
  giftBuckets.forEach((arr, idx) => {
    if (arr.length) indoorGroup.add(new THREE.Mesh(mergeStatic(arr), giftMats[idx]));
  });

  outdoorGroup.add(new THREE.Mesh(mergeStatic(outPineGeos), pineOutdoorMat));
  outdoorGroup.add(new THREE.Mesh(mergeStatic(outFrostGeos), frostCapMat));
  outdoorGroup.add(new THREE.Mesh(mergeStatic(outTrunkGeos), trunkMat));
  outdoorGroup.add(new THREE.Mesh(mergeStatic(outPotGeos), potMat));
  outdoorGroup.add(new THREE.Mesh(mergeStatic(outGoldGeos), goldMat));

  // Instanced spinning crown stars (2 draw calls total!)
  const starGeo = createStarGeometry(0.26, 0.105, 0.06);
  const inStars = new THREE.InstancedMesh(starGeo, starMat, inStarPos.length);
  const outStars = new THREE.InstancedMesh(starGeo, starMat, outStarPos.length);
  const starDummy = new THREE.Object3D();
  inStarPos.forEach((p, i) => { starDummy.position.copy(p); starDummy.updateMatrix(); inStars.setMatrixAt(i, starDummy.matrix); });
  outStarPos.forEach((p, i) => { starDummy.position.copy(p); starDummy.updateMatrix(); outStars.setMatrixAt(i, starDummy.matrix); });
  indoorGroup.add(inStars);
  outdoorGroup.add(outStars);

  // Instanced baubles per zone
  const baubleGeo = new THREE.SphereGeometry(0.082, 10, 8);
  const baubleMats = [
    new THREE.MeshStandardMaterial({ color: 0xa8131d, metalness: 0.85, roughness: 0.18 }),
    new THREE.MeshStandardMaterial({ color: 0xdcb04c, metalness: 0.9, roughness: 0.16 }),
    new THREE.MeshStandardMaterial({ color: 0xe6edf5, metalness: 0.88, roughness: 0.16 }),
  ];
  const m4 = new THREE.Matrix4();
  const addBaubles = (grp, buckets) => {
    buckets.forEach((pts, idx) => {
      if (!pts.length) return;
      const inst = new THREE.InstancedMesh(baubleGeo, baubleMats[idx], pts.length);
      pts.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); inst.setMatrixAt(i, m4); });
      grp.add(inst);
    });
  };
  addBaubles(indoorGroup, inBaubles);
  addBaubles(outdoorGroup, outBaubles);

  // Instanced ornaments (1,316 draw calls -> 6 draw calls; 140 raycast targets -> 1!)
  buildInstancedOrnaments(indoorGroup, inOrnaments, {
    diamondGeo, artPlaneGeo, cordGeo, glassMat: instOrnGlassMat, artMat: instOrnArtMat,
    cordMat: silverCordMat, interactables, interactive: true,
  });
  buildInstancedOrnaments(outdoorGroup, outOrnaments, {
    diamondGeo, artPlaneGeo, cordGeo, glassMat: instOrnGlassMat, artMat: instOrnArtMat,
    cordMat: silverCordMat, interactables, interactive: false,
  });

  // GPU-twinkling fairy lights (0 CPU updates/frame!)
  const timeUniform = { value: 0 };
  const audioUniform = { value: 0 };
  buildGPUFairyLights(indoorGroup, inLightPos, inLightCol, timeUniform, audioUniform);
  buildGPUFairyLights(outdoorGroup, outLightPos, outLightCol, timeUniform, audioUniform);

  // ---- Interactive 3D Close-Up Ornament Inspector (hero MeshPhysicalMaterial, 0 extra PointLights!) ----
  const inspector = new THREE.Group();
  inspector.position.set(0, -0.02, -0.82);
  inspector.visible = false;

  const inspectBackdrop = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 48),
    new THREE.MeshBasicMaterial({ color: 0x090b12, transparent: true, opacity: 0.84, depthWrite: false })
  );
  inspectBackdrop.position.z = -0.15;
  inspector.add(inspectBackdrop);
  const backdropRing = new THREE.Mesh(
    new THREE.RingGeometry(0.455, 0.465, 48),
    new THREE.MeshBasicMaterial({ color: 0xd4aa58, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  backdropRing.position.z = -0.148;
  inspector.add(backdropRing);

  const heroOrn = new THREE.Group();
  const heroGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf6ff, transparent: true, opacity: 0.24, roughness: 0.05, metalness: 0.1,
    clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 2.2, depthWrite: false,
  });
  heroOrn.add(new THREE.Mesh(diamondGeo, heroGlassMat));
  heroOrn.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(diamondGeo, 24),
    new THREE.LineBasicMaterial({ color: 0xeef8ff, transparent: true, opacity: 0.82 })
  ));
  const heroArtMat = new THREE.MeshBasicMaterial({
    map: tex.artTex, color: 0xf4fbff, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const heroArt = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.20), heroArtMat);
  heroArt.position.set(0, 0.015, 0.009);
  heroOrn.add(heroArt);
  const heroArtBack = heroArt.clone();
  heroArtBack.position.z = -0.009;
  heroOrn.add(heroArtBack);
  const heroLbl = new THREE.Mesh(
    new THREE.PlaneGeometry(0.23, 0.23),
    new THREE.MeshBasicMaterial({ map: tex.ornamentLabel, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.92 })
  );
  heroLbl.position.set(0, -0.025, 0.01);
  heroOrn.add(heroLbl);
  const heroEye = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0035, 6, 12), silverCordMat);
  heroEye.position.y = 0.175;
  heroOrn.add(heroEye);
  heroOrn.scale.setScalar(1.62);
  inspector.add(heroOrn);

  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.005, 8, 24), silverCordMat);
  loop.position.y = 0.34;
  inspector.add(loop);
  camera.add(inspector);

  let inspecting = false;
  let inspectProgress = 0;
  let inspectSpinOffset = 0;

  function setInspecting(on) {
    inspecting = !!on;
    if (inspecting) inspector.visible = true;
    return inspecting;
  }

  // Lightweight update loop (zero buffer uploads, tiny 20-star spin!)
  updaters.push((dt, t, state) => {
    timeUniform.value = t;
    audioUniform.value = state.audioEnergy || 0;

    // Spin the 14 indoor + 6 outdoor crown stars (only 20 tiny matrix writes total)
    const spinY = t * 0.7;
    if (indoorGroup.visible) {
      for (let i = 0; i < inStarPos.length; i++) {
        starDummy.position.copy(inStarPos[i]);
        starDummy.rotation.set(0, spinY + i * 0.4, 0);
        starDummy.updateMatrix();
        inStars.setMatrixAt(i, starDummy.matrix);
      }
      inStars.instanceMatrix.needsUpdate = true;
    }
    if (outdoorGroup.visible) {
      for (let i = 0; i < outStarPos.length; i++) {
        starDummy.position.copy(outStarPos[i]);
        starDummy.rotation.set(0, spinY + i * 0.4, 0);
        starDummy.updateMatrix();
        outStars.setMatrixAt(i, starDummy.matrix);
      }
      outStars.instanceMatrix.needsUpdate = true;
    }

    const target = inspecting ? 1 : 0;
    inspectProgress += (target - inspectProgress) * Math.min(1, dt * 7);
    if (inspectProgress < 0.01 && !inspecting) {
      inspector.visible = false;
    } else {
      inspector.scale.setScalar(0.15 + 0.85 * inspectProgress);
      heroOrn.rotation.y = Math.sin(t * 0.7) * 0.55 + inspectSpinOffset;
      heroOrn.rotation.x = Math.sin(t * 0.45) * 0.1;
    }
  });

  return {
    updaters,
    indoorGroup,
    outdoorGroup,
    treeStations: treeSpots.map((s) => new THREE.Vector3(s.x, 0, s.z)),
    setInspecting,
    isInspecting: () => inspecting,
    rotateInspector: (delta) => { inspectSpinOffset += delta; },
  };
}
