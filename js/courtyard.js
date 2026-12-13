import * as THREE from 'three';
import { DOOR } from './hall.js';
import { glowSprite, snowflakeSprite, mergeStatic } from './textures.js';

export const YARD = { minX: -22, maxX: 22, minZ: -52, maxZ: -18 };
export const FOUNTAIN = new THREE.Vector3(0, 0, -34);

function placed(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
  geo.applyMatrix4(m);
  return geo;
}

export function buildCourtyard(scene, tex, { interactables, colliders }) {
  const updaters = [];
  const stations = {};
  const courtyardGroup = new THREE.Group();
  scene.add(courtyardGroup);

  const yardW = YARD.maxX - YARD.minX;
  const yardD = YARD.maxZ - YARD.minZ;
  const yardMidZ = (YARD.minZ + YARD.maxZ) / 2;

  // Cool silver-blue moonlight illuminating the courtyard snow & stone
  const moonLight = new THREE.DirectionalLight(0x9ec0f0, 0.55);
  moonLight.position.set(-28, 42, -75);
  scene.add(moonLight);

  // Wet winter stone courtyard floor
  const groundMat = new THREE.MeshStandardMaterial({
    map: tex.yardPavers.map, bumpMap: tex.yardPavers.bumpMap, bumpScale: 0.03,
    roughnessMap: tex.yardPavers.roughnessMap, roughness: 0.72, metalness: 0.12,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardD), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, yardMidZ);
  ground.receiveShadow = true;
  courtyardGroup.add(ground);

  // Carved dark-bronze curb ring neatly framing the fountain base over the wet stone pavers
  const curb = new THREE.Mesh(
    new THREE.TorusGeometry(4.52, 0.14, 10, 60),
    new THREE.MeshStandardMaterial({ color: 0x4b433b, roughness: 0.55, metalness: 0.25 })
  );
  curb.rotation.x = Math.PI / 2;
  curb.position.set(FOUNTAIN.x, 0.04, FOUNTAIN.z);
  courtyardGroup.add(curb);

  // Merged perimeter walls, corner piers, exterior facade & snow copings (~20 draw calls -> 2!)
  const stoneWallGeos = [];
  const snowCapGeos = [];

  const halfFac = 24 - DOOR.halfW;
  stoneWallGeos.push(
    placed(new THREE.PlaneGeometry(halfFac, 16), -(DOOR.halfW + halfFac / 2), 8, DOOR.z - 0.44, 0, Math.PI),
    placed(new THREE.PlaneGeometry(halfFac, 16), DOOR.halfW + halfFac / 2, 8, DOOR.z - 0.44, 0, Math.PI),
    placed(new THREE.PlaneGeometry(DOOR.halfW * 2, 16 - DOOR.h), 0, DOOR.h + (16 - DOOR.h) / 2, DOOR.z - 0.44, 0, Math.PI)
  );

  const wallDefs = [
    [0, YARD.minZ, yardW + 0.6, 0],
    [YARD.minX, yardMidZ, yardD, Math.PI / 2],
    [YARD.maxX, yardMidZ, yardD, Math.PI / 2],
  ];
  for (const [x, z, len, ry] of wallDefs) {
    stoneWallGeos.push(placed(new THREE.BoxGeometry(len, 1.12, 0.56), x, 0.56, z, 0, ry));
    snowCapGeos.push(placed(new THREE.BoxGeometry(len + 0.1, 0.12, 0.68), x, 1.18, z, 0, ry));
  }
  for (const [x, z] of [[YARD.minX, YARD.minZ], [YARD.maxX, YARD.minZ], [YARD.minX, -35], [YARD.maxX, -35]]) {
    stoneWallGeos.push(placed(new THREE.BoxGeometry(0.92, 1.55, 0.92), x, 0.775, z));
    snowCapGeos.push(placed(new THREE.BoxGeometry(1.04, 0.14, 1.04), x, 1.61, z));
  }

  courtyardGroup.add(new THREE.Mesh(mergeStatic(stoneWallGeos), new THREE.MeshStandardMaterial({
    map: tex.wallStone.map, bumpMap: tex.wallStone.bumpMap, bumpScale: 0.04, roughness: 0.88,
  })));
  courtyardGroup.add(new THREE.Mesh(mergeStatic(snowCapGeos), new THREE.MeshStandardMaterial({
    color: 0xdfe9f5, roughness: 0.72, metalness: 0.04,
  })));

  // ---- Distant Winter Horizon Merged into 2 Single Meshes (118 draw calls -> 2!) ----
  const ridgeGeos = [];
  for (let i = 0; i < 18; i++) {
    const angle = Math.PI * 0.04 + (i / 17) * Math.PI * 0.92;
    const dist = 128 + (i % 3) * 14;
    ridgeGeos.push(placed(
      new THREE.SphereGeometry(24 + (i % 4) * 6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      Math.cos(angle) * dist, -1.5, -18 - Math.sin(angle) * dist,
      0, 0, 0, 1.8, 0.36 + (i % 3) * 0.08, 1.0
    ));
  }
  courtyardGroup.add(new THREE.Mesh(mergeStatic(ridgeGeos), new THREE.MeshBasicMaterial({ color: 0x0d1424 })));

  const silGeos = [];
  for (let i = 0; i < 48; i++) {
    const angle = Math.PI * 0.08 + (i / 47) * Math.PI * 0.84;
    const dist = 94 + (i % 5) * 10;
    const px = Math.cos(angle) * dist;
    const pz = -18 - Math.sin(angle) * dist;
    const h = 9 + ((i * 13) % 7);
    const r = 3.8 + (i % 3) * 0.9;
    silGeos.push(
      placed(new THREE.ConeGeometry(r, h * 0.72, 7), px, h * 0.32, pz),
      placed(new THREE.ConeGeometry(r * 0.72, h * 0.58, 7), px, h * 0.62, pz)
    );
  }
  for (const [sx, sz, sh] of [[-78, -142, 34], [84, -146, 30]]) {
    silGeos.push(
      placed(new THREE.BoxGeometry(7.5, sh * 0.62, 7.5), sx, sh * 0.31, sz),
      placed(new THREE.ConeGeometry(4.6, sh * 0.44, 4), sx, sh * 0.62 + sh * 0.22, sz, 0, Math.PI / 4)
    );
  }
  courtyardGroup.add(new THREE.Mesh(mergeStatic(silGeos), new THREE.MeshBasicMaterial({ color: 0x0a101d })));

  // ---- Merged Wrought-Iron Lanterns + Baked Warm Ground Light Pools (replaces 6 PointLights!) ----
  const ironGeos = [];
  const globeGeos = [];
  const poolGeos = [];
  const haloCoords = [];
  const lanternCoords = [[-3.3, -21.5], [3.3, -21.5], [-10.5, -29.5], [10.5, -29.5], [-10.5, -39.5], [10.5, -39.5]];

  for (const [x, z] of lanternCoords) {
    ironGeos.push(
      placed(new THREE.CylinderGeometry(0.18, 0.25, 0.55, 8), x, 0.275, z),
      placed(new THREE.CylinderGeometry(0.055, 0.085, 3.0, 8), x, 1.95, z),
      placed(new THREE.ConeGeometry(0.32, 0.22, 6), x, 3.88, z)
    );
    globeGeos.push(placed(new THREE.CylinderGeometry(0.24, 0.16, 0.46, 6), x, 3.55, z));
    poolGeos.push(placed(new THREE.PlaneGeometry(7.2, 7.2), x, 0.018, z, -Math.PI / 2));
    haloCoords.push(x, 3.55, z);
    colliders.push({ x, z, r: 0.42 });
  }
  courtyardGroup.add(new THREE.Mesh(mergeStatic(ironGeos), new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.42, metalness: 0.82 })));
  courtyardGroup.add(new THREE.Mesh(mergeStatic(globeGeos), new THREE.MeshBasicMaterial({ color: 0xffe4ad })));
  courtyardGroup.add(new THREE.Mesh(mergeStatic(poolGeos), new THREE.MeshBasicMaterial({
    map: tex.lanternPool, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending,
  })));
  const lHaloGeo = new THREE.BufferGeometry();
  lHaloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloCoords, 3));
  courtyardGroup.add(new THREE.Points(lHaloGeo, new THREE.PointsMaterial({
    size: 1.75, map: glowSprite(), color: 0xffd088, transparent: true, opacity: 0.52,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  })));

  // ---- Clickable Stone Viewing Benches (legs merged, 4 seats kept raycastable) ----
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x9b9288, roughness: 0.78 });
  const benchDefs = [
    { x: -3.4, z: -26.2, ry: 0.28, seatPos: new THREE.Vector3(-3.4, 0, -26.2), lookYaw: -0.1, lookPitch: 0.28 },
    { x: 3.4, z: -26.2, ry: -0.28, seatPos: new THREE.Vector3(3.4, 0, -26.2), lookYaw: 0.1, lookPitch: 0.28 },
    { x: -8.6, z: -34.0, ry: Math.PI / 2, seatPos: new THREE.Vector3(-8.6, 0, -34.0), lookYaw: -0.52, lookPitch: 0.30 },
    { x: 8.6, z: -34.0, ry: -Math.PI / 2, seatPos: new THREE.Vector3(8.6, 0, -34.0), lookYaw: 0.52, lookPitch: 0.30 },
  ];
  const benchLegGeos = [];
  for (const b of benchDefs) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.62), benchMat);
    seat.position.set(b.x, 0.52, b.z); seat.rotation.y = b.ry;
    seat.userData = { kind: 'bench', title: 'Sit & Watch Drone Show', seatPos: b.seatPos, lookYaw: b.lookYaw, lookPitch: b.lookPitch };
    courtyardGroup.add(seat);
    interactables.push(seat);

    const cos = Math.cos(b.ry), sin = Math.sin(b.ry);
    for (const lx of [-0.76, 0.76]) {
      benchLegGeos.push(placed(new THREE.BoxGeometry(0.18, 0.48, 0.52), b.x + lx * cos, 0.24, b.z - lx * sin, 0, b.ry));
    }
    colliders.push({ x: b.x, z: b.z, r: 0.85 });
  }
  courtyardGroup.add(new THREE.Mesh(mergeStatic(benchLegGeos), benchMat));

  // ---- Moonlit Starry Sky Dome + Subtle Aurora Curtain ----
  const skyUniforms = { uTime: { value: 0 } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 36, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: skyUniforms,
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
  courtyardGroup.add(sky);

  const moonPos = new THREE.Vector3(-85, 118, -220);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(8.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff8e8 }));
  moon.position.copy(moonPos);
  courtyardGroup.add(moon);
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSprite(), color: 0xb8d4ff, transparent: true, opacity: 0.38,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  moonHalo.position.copy(moonPos); moonHalo.scale.set(68, 68, 1);
  courtyardGroup.add(moonHalo);

  // Starfield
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
  courtyardGroup.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 1.55, vertexColors: true, sizeAttenuation: false, transparent: true, opacity: 0.9,
  })));

  // ---- 100% GPU Falling Winter Snow (2,400 flakes, 0 JS updates/frame, strictly z < DOOR.z - 0.85) ----
  const snowCount = 2400;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSpeed = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 44;
    snowPos[i * 3 + 1] = Math.random() * 22;
    snowPos[i * 3 + 2] = YARD.minZ + Math.random() * (yardD - 1.4);
    snowSpeed[i] = 0.75 + Math.random() * 1.15;
    snowPhase[i] = Math.random() * Math.PI * 2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(snowSpeed, 1));
  snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(snowPhase, 1));
  const snowUniforms = { uTime: { value: 0 }, uMap: { value: snowflakeSprite() } };
  courtyardGroup.add(new THREE.Points(snowGeo, new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSpeed;
      attribute float aPhase;
      uniform float uTime;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - aSpeed * uTime, 22.0);
        p.x += sin(uTime * 0.65 + aPhase) * 0.55;
        p.z = min(-18.85, p.z + cos(uTime * 0.45 + aPhase) * 0.35);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(82.0 / max(1.0, -mv.z), 2.0, 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(0.93, 0.96, 1.0, t.a * 0.78);
      }
    `,
  })));

  // ---- Grand 3-Tier Courtyard Fountain (1 PointLight + 100% GPU Parabolic Water!) ----
  const f = new THREE.Group();
  f.position.copy(FOUNTAIN);
  courtyardGroup.add(f);
  stations.fountain = FOUNTAIN.clone();
  colliders.push({ x: FOUNTAIN.x, z: FOUNTAIN.z, r: 4.7 });

  const basinProfile = [
    [3.55, 0], [4.35, 0], [4.42, 0.18], [4.25, 0.26], [4.25, 0.68],
    [4.42, 0.76], [4.38, 0.84], [3.95, 0.84], [3.92, 0.28], [0, 0.28],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  f.add(new THREE.Mesh(new THREE.LatheGeometry(basinProfile, 60), new THREE.MeshStandardMaterial({
    map: tex.archStone.map, bumpMap: tex.archStone.bumpMap, bumpScale: 0.02,
    color: 0xc8bfb2, roughness: 0.58, metalness: 0.08, side: THREE.DoubleSide,
  })));

  // Custom GLSL Rippling Water Surface Shader
  const waterUniforms = {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color(0x2284c8) },
    uColorB: { value: new THREE.Color(0xffc864) },
  };
  const waterDisk = new THREE.Mesh(
    new THREE.CircleGeometry(3.92, 56),
    new THREE.ShaderMaterial({
      uniforms: waterUniforms, transparent: true,
      vertexShader: `
        varying vec3 vLocal;
        void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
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
    })
  );
  waterDisk.rotation.x = -Math.PI / 2;
  waterDisk.position.y = 0.62;
  f.add(waterDisk);

  // Merged sculpted tiered bowls + bronze finial (5 draw calls -> 2!)
  f.add(new THREE.Mesh(mergeStatic([
    placed(new THREE.CylinderGeometry(0.28, 0.46, 2.05, 20), 0, 1.02, 0),
    placed(new THREE.CylinderGeometry(1.62, 0.48, 0.38, 32), 0, 1.98, 0),
    placed(new THREE.CylinderGeometry(0.18, 0.28, 1.08, 18), 0, 2.62, 0),
    placed(new THREE.CylinderGeometry(0.84, 0.3, 0.28, 28), 0, 3.12, 0),
  ]), new THREE.MeshStandardMaterial({ color: 0xd4cbc0, roughness: 0.48, metalness: 0.1 })));
  const finial = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.42, 14),
    new THREE.MeshStandardMaterial({ color: 0xc29850, roughness: 0.3, metalness: 0.88 })
  );
  finial.position.y = 3.42;
  f.add(finial);

  // Single color-synced central fountain PointLight (replaces 3 underLights!)
  const fountainLight = new THREE.PointLight(0x55aaff, 9.5, 16, 1.45);
  fountainLight.position.set(0, 1.45, 0);
  f.add(fountainLight);

  // 100% GPU Parabolic Fountain Water (3,200 droplets, 0 JS updates/frame!)
  const NP = 3200;
  const wStart = new Float32Array(NP * 3);
  const wVel = new Float32Array(NP * 3);
  const wPhase = new Float32Array(NP);
  const wBoostScale = new Float32Array(NP);
  for (let i = 0; i < NP; i++) {
    const kind = i % 4;
    const a = Math.random() * Math.PI * 2;
    wPhase[i] = Math.random();
    if (kind === 0) {
      wStart.set([0, 3.52, 0], i * 3);
      wVel.set([Math.cos(a) * (0.28 + Math.random() * 0.22), 4.45 + Math.random() * 0.75, Math.sin(a) * (0.28 + Math.random() * 0.22)], i * 3);
      wBoostScale[i] = 1.0;
    } else if (kind === 1) {
      wStart.set([Math.cos(a) * 0.83, 3.22, Math.sin(a) * 0.83], i * 3);
      wVel.set([Math.cos(a) * (0.48 + Math.random() * 0.14), 0.24, Math.sin(a) * (0.48 + Math.random() * 0.14)], i * 3);
      wBoostScale[i] = 0.0;
    } else if (kind === 2) {
      wStart.set([Math.cos(a) * 1.61, 2.12, Math.sin(a) * 1.61], i * 3);
      wVel.set([Math.cos(a) * (0.68 + Math.random() * 0.18), 0.25, Math.sin(a) * (0.68 + Math.random() * 0.18)], i * 3);
      wBoostScale[i] = 0.0;
    } else {
      const jetIdx = Math.floor(Math.random() * 8);
      const ja = (jetIdx / 8) * Math.PI * 2;
      wStart.set([Math.cos(ja) * 3.1, 0.7, Math.sin(ja) * 3.1], i * 3);
      wVel.set([-Math.cos(ja) * 1.35 + (Math.random() - 0.5) * 0.15, 3.6 + Math.random() * 0.45, -Math.sin(ja) * 1.35 + (Math.random() - 0.5) * 0.15], i * 3);
      wBoostScale[i] = 0.55;
    }
  }
  const wgeo = new THREE.BufferGeometry();
  wgeo.setAttribute('position', new THREE.BufferAttribute(wStart, 3));
  wgeo.setAttribute('aVel', new THREE.BufferAttribute(wVel, 3));
  wgeo.setAttribute('aPhase', new THREE.BufferAttribute(wPhase, 1));
  wgeo.setAttribute('aBoost', new THREE.BufferAttribute(wBoostScale, 1));

  const dropUniforms = {
    uTime: { value: 0 },
    uBoost: { value: 0 },
    uTint: { value: new THREE.Color(0xd8f1ff) },
    uMap: { value: glowSprite() },
  };
  const wpts = new THREE.Points(wgeo, new THREE.ShaderMaterial({
    uniforms: dropUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aVel;
      attribute float aPhase;
      attribute float aBoost;
      uniform float uTime;
      uniform float uBoost;
      void main() {
        float vy = aVel.y + uBoost * aBoost;
        float h = max(0.05, position.y - 0.62);
        float life = (vy + sqrt(max(0.0, vy * vy + 19.6 * h))) / 9.8;
        float age = mod(uTime + aPhase * life, max(0.25, life));
        vec3 p = position + vec3(aVel.x, vy, aVel.z) * age;
        p.y -= 4.9 * age * age;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(46.0 / max(1.0, -mv.z), 1.8, 10.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(uTint, t.a * 0.85);
      }
    `,
  }));
  wpts.frustumCulled = false;
  f.add(wpts);

  const targetColA = new THREE.Color(0x2884cc);
  const targetColB = new THREE.Color(0xffcf6e);
  const whiteCol = new THREE.Color(0xffffff);
  let targetBoost = 0;

  function setMoodColors(colA, colB, boost = 0) {
    if (colA) targetColA.copy(colA);
    if (colB) targetColB.copy(colB);
    targetBoost = boost;
  }

  updaters.push((dt, t, state) => {
    if (!courtyardGroup.visible) return;
    const cdt = Math.min(dt, 0.05);
    const energy = state.audioEnergy || 0;

    skyUniforms.uTime.value = t;
    snowUniforms.uTime.value = t;
    waterUniforms.uTime.value = t;
    dropUniforms.uTime.value = t;
    dropUniforms.uBoost.value += (targetBoost - dropUniforms.uBoost.value) * Math.min(1, cdt * 3);

    waterUniforms.uColorA.value.lerp(targetColA, cdt * 1.6);
    waterUniforms.uColorB.value.lerp(targetColB, cdt * 1.6);
    dropUniforms.uTint.value.copy(waterUniforms.uColorA.value).lerp(whiteCol, 0.56);

    fountainLight.color.copy(waterUniforms.uColorA.value).lerp(waterUniforms.uColorB.value, 0.5 + 0.5 * Math.sin(t * 1.2));
    fountainLight.intensity = 9.0 + 2.4 * Math.sin(t * 1.8) + energy * 3.0;
  });

  return {
    updaters,
    stations,
    group: courtyardGroup,
    setMoodColors,
  };
}
