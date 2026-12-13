import * as THREE from 'three';
import { DOOR } from './hall.js';
import { glowSprite, snowflakeSprite } from './textures.js';

export const YARD = { minX: -22, maxX: 22, minZ: -52, maxZ: -18 };
export const FOUNTAIN = new THREE.Vector3(0, 0, -34);

export function buildCourtyard(scene, tex, { interactables, colliders }) {
  const updaters = [];
  const stations = {};

  const yardW = YARD.maxX - YARD.minX;
  const yardD = YARD.maxZ - YARD.minZ;
  const yardMidZ = (YARD.minZ + YARD.maxZ) / 2;

  // Cool silver-blue moonlight illuminating the courtyard snow & stone
  const moonLight = new THREE.DirectionalLight(0x9ec0f0, 0.55);
  moonLight.position.set(-28, 42, -75);
  scene.add(moonLight);

  // Wet winter stone courtyard floor
  const groundMat = new THREE.MeshStandardMaterial({
    map: tex.yardPavers.map,
    bumpMap: tex.yardPavers.bumpMap,
    bumpScale: 0.03,
    roughnessMap: tex.yardPavers.roughnessMap,
    roughness: 0.72,
    metalness: 0.12,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardD), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, yardMidZ);
  ground.receiveShadow = true;
  scene.add(ground);

  // Carved dark-bronze curb ring neatly framing the fountain base over the wet stone pavers
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x4b433b, roughness: 0.55, metalness: 0.25 });
  const curb = new THREE.Mesh(new THREE.TorusGeometry(4.52, 0.14, 10, 72), curbMat);
  curb.rotation.x = Math.PI / 2;
  curb.position.set(FOUNTAIN.x, 0.04, FOUNTAIN.z);
  scene.add(curb);

  // Exterior cathedral stone facade framing the open portal
  const facadeMat = new THREE.MeshStandardMaterial({
    map: tex.wallStone.map, bumpMap: tex.wallStone.bumpMap, bumpScale: 0.045, roughness: 0.9,
  });
  const halfFac = 24 - DOOR.halfW;
  const fL = new THREE.Mesh(new THREE.PlaneGeometry(halfFac, 16), facadeMat);
  fL.position.set(-(DOOR.halfW + halfFac / 2), 8, DOOR.z - 0.44);
  fL.rotation.y = Math.PI; scene.add(fL);
  const fR = fL.clone();
  fR.position.x = DOOR.halfW + halfFac / 2; scene.add(fR);
  const fTop = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.halfW * 2, 16 - DOOR.h), facadeMat);
  fTop.position.set(0, DOOR.h + (16 - DOOR.h) / 2, DOOR.z - 0.44);
  fTop.rotation.y = Math.PI; scene.add(fTop);

  // Snow-dusted stone balustrade walls around courtyard perimeter
  const lowWallMat = new THREE.MeshStandardMaterial({
    map: tex.wallStone.map, bumpMap: tex.wallStone.bumpMap, bumpScale: 0.035, roughness: 0.88,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xdfe9f5, roughness: 0.72, metalness: 0.04 });

  const wallDefs = [
    [0, YARD.minZ, yardW + 0.6, 0],
    [YARD.minX, yardMidZ, yardD, Math.PI / 2],
    [YARD.maxX, yardMidZ, yardD, Math.PI / 2],
  ];
  for (const [x, z, len, ry] of wallDefs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 1.12, 0.56), lowWallMat);
    wall.position.set(x, 0.56, z); wall.rotation.y = ry; scene.add(wall);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.1, 0.12, 0.68), snowCapMat);
    coping.position.set(x, 1.18, z); coping.rotation.y = ry; scene.add(coping);
  }
  // Carved corner piers
  for (const [x, z] of [[YARD.minX, YARD.minZ], [YARD.maxX, YARD.minZ], [YARD.minX, -35], [YARD.maxX, -35]]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.55, 0.92), lowWallMat);
    pier.position.set(x, 0.775, z); scene.add(pier);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.14, 1.04), snowCapMat);
    cap.position.set(x, 1.61, z); scene.add(cap);
  }

  // ---- Distant Winter Horizon (Soft Rolling Hills, Layered Pines & Abbey Spires) ----
  const horizonGroup = new THREE.Group();
  const ridgeMat = new THREE.MeshBasicMaterial({ color: 0x0d1424 });
  const silMat = new THREE.MeshBasicMaterial({ color: 0x0a101d });
  // Low rolling distant snow-hill silhouette band
  for (let i = 0; i < 18; i++) {
    const angle = Math.PI * 0.04 + (i / 17) * Math.PI * 0.92;
    const dist = 128 + (i % 3) * 14;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(24 + (i % 4) * 6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), ridgeMat);
    hill.scale.set(1.8, 0.36 + (i % 3) * 0.08, 1.0);
    hill.position.set(Math.cos(angle) * dist, -1.5, -18 - Math.sin(angle) * dist);
    horizonGroup.add(hill);
  }
  // Softer, wider 2-tier distant pine treeline
  for (let i = 0; i < 48; i++) {
    const angle = Math.PI * 0.08 + (i / 47) * Math.PI * 0.84;
    const dist = 94 + (i % 5) * 10;
    const px = Math.cos(angle) * dist;
    const pz = -18 - Math.sin(angle) * dist;
    const h = 9 + ((i * 13) % 7);
    const r = 3.8 + (i % 3) * 0.9;
    const bot = new THREE.Mesh(new THREE.ConeGeometry(r, h * 0.72, 8), silMat);
    bot.position.set(px, h * 0.32, pz);
    const top = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, h * 0.58, 8), silMat);
    top.position.set(px, h * 0.62, pz);
    horizonGroup.add(bot, top);
  }
  // Distant Gothic abbey spires flanking the far horizon
  for (const [sx, sz, sh] of [[-78, -142, 34], [84, -146, 30]]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(7.5, sh * 0.62, 7.5), silMat);
    tower.position.set(sx, sh * 0.31, sz); horizonGroup.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.6, sh * 0.44, 4), silMat);
    spire.position.set(sx, sh * 0.62 + sh * 0.22, sz); spire.rotation.y = Math.PI / 4; horizonGroup.add(spire);
  }
  scene.add(horizonGroup);

  // ---- Wrought-Iron Courtyard Lanterns ----
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.42, metalness: 0.82 });
  const lampGlassMat = new THREE.MeshBasicMaterial({ color: 0xffe4ad });
  const lampHaloMat = new THREE.SpriteMaterial({
    map: glowSprite(), color: 0xffd088, transparent: true, opacity: 0.48,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const lanternCoords = [[-3.3, -21.5], [3.3, -21.5], [-10.5, -29.5], [10.5, -29.5], [-10.5, -39.5], [10.5, -39.5]];
  for (const [x, z] of lanternCoords) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.55, 8), ironMat); base.position.y = 0.275; g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 3.0, 8), ironMat); pole.position.y = 1.95; g.add(pole);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.46, 6), lampGlassMat); cage.position.y = 3.55; g.add(cage);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 6), ironMat); hood.position.y = 3.88; g.add(hood);
    const halo = new THREE.Sprite(lampHaloMat); halo.position.y = 3.55; halo.scale.set(1.65, 1.65, 1); g.add(halo);
    const pt = new THREE.PointLight(0xffcf88, 6, 12, 1.7); pt.position.y = 3.5; g.add(pt);
    scene.add(g);
    colliders.push({ x, z, r: 0.42 });
  }

  // ---- Clickable Stone Viewing Benches around the Fountain ----
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x9b9288, roughness: 0.78 });
  const benchDefs = [
    { x: -3.4, z: -26.2, ry: 0.28, seatPos: new THREE.Vector3(-3.4, 0, -26.2), lookYaw: -0.1, lookPitch: 0.28 },
    { x: 3.4, z: -26.2, ry: -0.28, seatPos: new THREE.Vector3(3.4, 0, -26.2), lookYaw: 0.1, lookPitch: 0.28 },
    { x: -8.6, z: -34.0, ry: Math.PI / 2, seatPos: new THREE.Vector3(-8.6, 0, -34.0), lookYaw: -0.52, lookPitch: 0.30 },
    { x: 8.6, z: -34.0, ry: -Math.PI / 2, seatPos: new THREE.Vector3(8.6, 0, -34.0), lookYaw: 0.52, lookPitch: 0.30 },
  ];
  for (const b of benchDefs) {
    const bg = new THREE.Group();
    bg.position.set(b.x, 0, b.z); bg.rotation.y = b.ry;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.62), benchMat);
    seat.position.y = 0.52;
    seat.userData = { kind: 'bench', title: 'Sit & Watch Drone Show', seatPos: b.seatPos, lookYaw: b.lookYaw, lookPitch: b.lookPitch };
    bg.add(seat);
    interactables.push(seat);
    for (const lx of [-0.76, 0.76]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.52), benchMat);
      leg.position.set(lx, 0.24, 0); bg.add(leg);
    }
    scene.add(bg);
    colliders.push({ x: b.x, z: b.z, r: 0.85 });
  }

  // ---- Moonlit Starry Sky Dome + Subtle Aurora Curtain ----
  const skyUniforms = { uTime: { value: 0 } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 40, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 horizon = vec3(0.055, 0.075, 0.155);
          vec3 zenith  = vec3(0.004, 0.007, 0.024);
          vec3 col = mix(horizon, zenith, pow(h, 0.52));

          // Delicate northern-sky winter aurora veil (toward -Z)
          float north = smoothstep(0.05, 0.9, -vDir.z);
          float band = smoothstep(0.10, 0.28, h) * smoothstep(0.62, 0.25, h);
          float wave = sin(vDir.x * 5.0 + uTime * 0.18) * 0.5 + 0.5;
          float curtain = sin(vDir.x * 13.0 - uTime * 0.24 + sin(vDir.y * 8.0)) * 0.5 + 0.5;
          vec3 auroraCol = mix(vec3(0.08, 0.36, 0.42), vec3(0.24, 0.16, 0.45), wave);
          col += auroraCol * north * band * (0.14 + 0.16 * curtain);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(sky);

  // Winter Moon & lunar halo
  const moonPos = new THREE.Vector3(-85, 118, -220);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(8.5, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff8e8 })
  );
  moon.position.copy(moonPos);
  scene.add(moon);
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSprite(), color: 0xb8d4ff, transparent: true, opacity: 0.38,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  moonHalo.position.copy(moonPos);
  moonHalo.scale.set(68, 68, 1);
  scene.add(moonHalo);

  // Multi-magnitude twinkling starfield
  const starCount = 2200;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const sColor = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const v = new THREE.Vector3().randomDirection();
    if (v.y < 0.04) v.y = Math.abs(v.y) + 0.04;
    v.normalize().multiplyScalar(395);
    starPos.set([v.x, v.y, v.z], i * 3);
    const bright = 0.4 + Math.pow(Math.random(), 2.2) * 0.6;
    const tint = Math.random();
    if (tint < 0.25) sColor.setRGB(bright * 0.85, bright * 0.92, bright);
    else if (tint < 0.45) sColor.setRGB(bright, bright * 0.94, bright * 0.8);
    else sColor.setRGB(bright, bright, bright);
    starCol.set([sColor.r, sColor.g, sColor.b], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 1.55, vertexColors: true, sizeAttenuation: false, transparent: true, opacity: 0.9,
  })));

  // ---- Gentle Falling Winter Snow (strictly outside z < DOOR.z - 0.8) ----
  const snowCount = 2400;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSpeed = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 46;
    snowPos[i * 3 + 1] = Math.random() * 22;
    snowPos[i * 3 + 2] = YARD.minZ - 2 + Math.random() * (yardD - 0.2);
    snowSpeed[i] = 0.75 + Math.random() * 1.15;
    snowPhase[i] = Math.random() * Math.PI * 2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    size: 0.16,
    map: snowflakeSprite(),
    color: 0xeef6ff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  scene.add(snow);

  // ---- Grand 3-Tier Courtyard Fountain (Synced to Drone Show & Audio) ----
  const f = new THREE.Group();
  f.position.copy(FOUNTAIN);
  scene.add(f);
  stations.fountain = FOUNTAIN.clone();
  colliders.push({ x: FOUNTAIN.x, z: FOUNTAIN.z, r: 4.7 });

  const stoneBasinMat = new THREE.MeshStandardMaterial({
    map: tex.archStone.map, bumpMap: tex.archStone.bumpMap, bumpScale: 0.02,
    color: 0xc8bfb2, roughness: 0.58, metalness: 0.08, side: THREE.DoubleSide,
  });
  const basinProfile = [
    [3.55, 0], [4.35, 0], [4.42, 0.18], [4.25, 0.26], [4.25, 0.68],
    [4.42, 0.76], [4.38, 0.84], [3.95, 0.84], [3.92, 0.28], [0, 0.28],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  f.add(new THREE.Mesh(new THREE.LatheGeometry(basinProfile, 72), stoneBasinMat));

  // Custom GLSL Rippling Water Surface Shader
  const waterUniforms = {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color(0x2284c8) },
    uColorB: { value: new THREE.Color(0xffc864) },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vLocal;
      void main() {
        vUv = uv;
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying vec3 vLocal;
      void main() {
        float r = length(vLocal.xy) / 3.92;
        float ripple1 = sin(r * 28.0 - uTime * 3.2) * 0.5 + 0.5;
        float ripple2 = sin(r * 46.0 - uTime * 4.5 + atan(vLocal.y, vLocal.x) * 4.0) * 0.5 + 0.5;
        float ringSplash = smoothstep(0.12, 0.0, abs(r - 0.52)) * 0.55 + smoothstep(0.08, 0.0, abs(r - 0.24)) * 0.65;
        vec3 base = mix(uColorA * 0.42, uColorB * 0.62, ripple1 * 0.55 + 0.2);
        vec3 caustic = mix(uColorA, vec3(0.95, 0.98, 1.0), 0.55) * (ripple2 * 0.35 + ringSplash);
        float edgeFade = smoothstep(1.0, 0.88, r);
        gl_FragColor = vec4(base + caustic * 0.85, 0.88 * edgeFade + 0.1);
      }
    `,
  });
  const waterDisk = new THREE.Mesh(new THREE.CircleGeometry(3.92, 64), waterMat);
  waterDisk.rotation.x = -Math.PI / 2;
  waterDisk.position.y = 0.62;
  f.add(waterDisk);

  // Sculpted tiered bowls + bronze top finial
  const tierMat = new THREE.MeshStandardMaterial({ color: 0xd4cbc0, roughness: 0.48, metalness: 0.1 });
  const finialMat = new THREE.MeshStandardMaterial({ color: 0xc29850, roughness: 0.3, metalness: 0.88 });
  const stem1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 2.05, 24), tierMat); stem1.position.y = 1.02; f.add(stem1);
  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 0.48, 0.38, 40), tierMat); bowl1.position.y = 1.98; f.add(bowl1);
  const stem2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.08, 20), tierMat); stem2.position.y = 2.62; f.add(stem2);
  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.3, 0.28, 36), tierMat); bowl2.position.y = 3.12; f.add(bowl2);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 16), finialMat); finial.position.y = 3.42; f.add(finial);

  const underLights = [0, 1, 2].map((i) => {
    const l = new THREE.PointLight(0x55aaff, 5.5, 13, 1.55);
    l.position.set(Math.cos(i * 2.094) * 2.15, 0.95, Math.sin(i * 2.094) * 2.15);
    f.add(l);
    return l;
  });

  // 3,200 Fountain Water Particles (central pulsing jet + 2 bowl curtains + mist)
  const NP = 3200;
  const wp = new Float32Array(NP * 3);
  const wv = new Float32Array(NP * 3);
  let jetBoost = 0;

  function spawnDrop(i) {
    const kind = i % 4;
    const a = Math.random() * Math.PI * 2;
    if (kind === 0) {
      // High central parabolic plume
      wp.set([0, 3.52, 0], i * 3);
      const speedY = 4.45 + Math.random() * 0.75 + jetBoost * 1.1;
      wv.set([Math.cos(a) * (0.28 + Math.random() * 0.22), speedY, Math.sin(a) * (0.28 + Math.random() * 0.22)], i * 3);
    } else if (kind === 1) {
      // Upper bowl rim cascade
      wp.set([Math.cos(a) * 0.83, 3.22, Math.sin(a) * 0.83], i * 3);
      wv.set([Math.cos(a) * (0.48 + Math.random() * 0.14), 0.24, Math.sin(a) * (0.48 + Math.random() * 0.14)], i * 3);
    } else if (kind === 2) {
      // Lower bowl rim cascade
      wp.set([Math.cos(a) * 1.61, 2.12, Math.sin(a) * 1.61], i * 3);
      wv.set([Math.cos(a) * (0.68 + Math.random() * 0.18), 0.25, Math.sin(a) * (0.68 + Math.random() * 0.18)], i * 3);
    } else {
      // Diagonal dancing rim jets from basin shooting inward
      const jetIdx = Math.floor(Math.random() * 8);
      const ja = (jetIdx / 8) * Math.PI * 2;
      wp.set([Math.cos(ja) * 3.1, 0.7, Math.sin(ja) * 3.1], i * 3);
      wv.set([-Math.cos(ja) * 1.35 + (Math.random() - 0.5) * 0.15, 3.6 + Math.random() * 0.45 + jetBoost * 0.6, -Math.sin(ja) * 1.35 + (Math.random() - 0.5) * 0.15], i * 3);
    }
  }
  for (let i = 0; i < NP; i++) { spawnDrop(i); wp[i * 3 + 1] -= Math.random() * 2.5; }
  const wgeo = new THREE.BufferGeometry();
  wgeo.setAttribute('position', new THREE.BufferAttribute(wp, 3));
  const wMat = new THREE.PointsMaterial({
    size: 0.085, color: 0xd8f1ff, map: glowSprite(),
    transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const wpts = new THREE.Points(wgeo, wMat);
  wpts.frustumCulled = false;
  f.add(wpts);

  // Synchronized mood color targets (driven by DroneShow active act)
  const targetColA = new THREE.Color(0x2884cc);
  const targetColB = new THREE.Color(0xffcf6e);
  const waterTint = new THREE.Color(0xd8f1ff);

  function setMoodColors(colA, colB, boost = 0) {
    if (colA) targetColA.copy(colA);
    if (colB) targetColB.copy(colB);
    jetBoost = boost;
  }

  updaters.push((dt, t, state) => {
    const cdt = Math.min(dt, 0.05);
    const energy = state.audioEnergy || 0;
    skyUniforms.uTime.value = t;
    waterUniforms.uTime.value = t;
    waterUniforms.uColorA.value.lerp(targetColA, cdt * 1.6);
    waterUniforms.uColorB.value.lerp(targetColB, cdt * 1.6);

    // Fountain water droplets
    for (let i = 0; i < NP; i++) {
      const j = i * 3;
      wv[j + 1] -= 9.8 * cdt;
      wp[j] += wv[j] * cdt;
      wp[j + 1] += wv[j + 1] * cdt;
      wp[j + 2] += wv[j + 2] * cdt;
      if (wp[j + 1] < 0.62) spawnDrop(i);
    }
    wgeo.attributes.position.needsUpdate = true;

    waterTint.copy(waterUniforms.uColorA.value).lerp(new THREE.Color(0xffffff), 0.58);
    wMat.color.copy(waterTint);

    underLights.forEach((l, i) => {
      l.color.copy(i % 2 === 0 ? waterUniforms.uColorA.value : waterUniforms.uColorB.value);
      l.intensity = 5.2 + 1.8 * Math.sin(t * 1.8 + i * 2.1) + energy * 2.2;
    });

    // Falling courtyard snow
    const sp = snowGeo.attributes.position;
    for (let i = 0; i < snowCount; i++) {
      let y = sp.getY(i) - snowSpeed[i] * cdt;
      let x = sp.getX(i) + Math.sin(t * 0.7 + snowPhase[i]) * 0.35 * cdt;
      let z = sp.getZ(i) + Math.cos(t * 0.5 + snowPhase[i]) * 0.22 * cdt;
      if (y < 0.05) { y = 21.5; x = (Math.random() - 0.5) * 46; z = YARD.minZ - 2 + Math.random() * (yardD - 0.2); }
      if (z > DOOR.z - 0.85) z = YARD.minZ; // keep snow strictly outside hall
      sp.setXYZ(i, x, y, z);
    }
    sp.needsUpdate = true;
  });

  return {
    updaters,
    stations,
    setMoodColors,
  };
}
