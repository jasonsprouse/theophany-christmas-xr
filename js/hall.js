import * as THREE from 'three';
import { glowSprite, textTexture, mergeStatic } from './textures.js';

export const HALL = { minX: -12, maxX: 12, minZ: -18, maxZ: 10.5, wallH: 6.2 };
export const DOOR = { halfW: 1.85, h: 4.4, z: -18 };

export const LIGHT_MODES = [
  { id: 'warm', name: 'Cathedral Warm', tintA: new THREE.Color(0xfff5dc), tintB: new THREE.Color(0xf4be62), pillarTint: new THREE.Color(0xffdfa8), spotTint: new THREE.Color(0xffdba6) },
  { id: 'prism', name: 'Prismatic Crystal', tintA: new THREE.Color(0x64dcff), tintB: new THREE.Color(0xc482ff), pillarTint: new THREE.Color(0x70c8ff), spotTint: new THREE.Color(0x8cd8ff) },
  { id: 'resonance', name: '11:11 Resonance', tintA: new THREE.Color(0xfff4c2), tintB: new THREE.Color(0xff9a2e), pillarTint: new THREE.Color(0xffca6b), spotTint: new THREE.Color(0xffc970) },
];

function placed(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
  geo.applyMatrix4(m);
  return geo;
}

export function buildHall(scene, loader, tex, { interactables, colliders, onDoorOpen, onDoorClose }) {
  const updaters = [];
  const stations = {};
  const hallGroup = new THREE.Group();
  scene.add(hallGroup);

  // ---- Consolidated Lighting (3 Hall PointLights total, down from 6!) ----
  scene.add(new THREE.HemisphereLight(0xffe0b2, 0x1c130c, 0.24));

  const heroSpot = new THREE.SpotLight(0xffdba6, 26, 24, Math.PI / 4.2, 0.72, 1.35);
  heroSpot.position.set(0, 10.2, 1.8);
  heroSpot.target.position.set(0, 1.8, -3);
  heroSpot.castShadow = true;
  heroSpot.shadow.mapSize.set(1024, 1024);
  heroSpot.shadow.bias = -0.0005;
  scene.add(heroSpot, heroSpot.target);

  // 2 wide warm amber nave lights covering both colonnade bays + perimeter alcoves
  const naveLights = [[0, 5.4, 4.4], [0, 5.4, -9.6]].map(([x, y, z]) => {
    const l = new THREE.PointLight(0xffac58, 15.5, 25, 1.42);
    l.position.set(x, y, z);
    hallGroup.add(l);
    return l;
  });

  // ---- Materials ----
  const hallW = HALL.maxX - HALL.minX;
  const hallD = HALL.maxZ - HALL.minZ;
  const hallMidZ = (HALL.minZ + HALL.maxZ) / 2;

  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.wallStone.map, bumpMap: tex.wallStone.bumpMap, bumpScale: 0.045,
    roughnessMap: tex.wallStone.roughnessMap, roughness: 0.92, metalness: 0.02,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.hallFloor.map, bumpMap: tex.hallFloor.bumpMap, bumpScale: 0.015,
    roughnessMap: tex.hallFloor.roughnessMap, roughness: 0.42, metalness: 0.08,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    map: tex.archStone.map, bumpMap: tex.archStone.bumpMap, bumpScale: 0.03,
    color: 0xd8c39f, roughness: 0.78,
  });
  const colMat = new THREE.MeshStandardMaterial({
    map: tex.archStone.map, bumpMap: tex.archStone.bumpMap, bumpScale: 0.035, roughness: 0.82,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb78f4a, roughness: 0.3, metalness: 0.88 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262426, roughness: 0.45, metalness: 0.82 });
  const waxMat = new THREE.MeshStandardMaterial({ color: 0xf7eed8, roughness: 0.6 });

  // Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallD), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, hallMidZ);
  floor.receiveShadow = true;
  hallGroup.add(floor);

  // Merge buckets for static hall architecture (~135 draw calls -> ~8 draw calls!)
  const wallGeos = [];
  const trimGeos = [];
  const colGeos = [];
  const bronzeGeos = [];
  const ironGeos = [];
  const candleGeos = [];

  for (const x of [HALL.minX, HALL.maxX]) {
    wallGeos.push(placed(new THREE.PlaneGeometry(hallD, HALL.wallH + 1), x, (HALL.wallH + 1) / 2, hallMidZ, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2));
    trimGeos.push(placed(new THREE.BoxGeometry(0.28, 0.9, hallD), x - Math.sign(x) * 0.14, 0.45, hallMidZ));
  }
  wallGeos.push(placed(new THREE.PlaneGeometry(hallW, 13.8), 0, 6.9, HALL.maxZ, 0, Math.PI));

  // Door wall segments
  const sideW = hallW / 2 - DOOR.halfW;
  for (const s of [-1, 1]) {
    wallGeos.push(placed(new THREE.BoxGeometry(sideW, 13.8, 0.85), s * (DOOR.halfW + sideW / 2), 6.9, DOOR.z));
    trimGeos.push(placed(new THREE.BoxGeometry(0.42, DOOR.h, 0.48), s * (DOOR.halfW + 0.2), DOOR.h / 2, DOOR.z + 0.42));
  }
  wallGeos.push(placed(new THREE.BoxGeometry(DOOR.halfW * 2, 13.8 - DOOR.h, 0.85), 0, DOOR.h + (13.8 - DOOR.h) / 2, DOOR.z));
  trimGeos.push(placed(new THREE.TorusGeometry(DOOR.halfW + 0.16, 0.22, 10, 28, Math.PI), 0, DOOR.h - 0.32, DOOR.z + 0.44, 0, 0, 0, 1, 0.45, 1));

  // Portal header sign
  bronzeGeos.push(placed(new THREE.BoxGeometry(4.2, 0.72, 0.08), 0, DOOR.h + 0.85, DOOR.z + 0.46));
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.06, 0.6),
    new THREE.MeshBasicMaterial({
      map: textTexture(['FOUNTAIN COURTYARD  ·  DRONE SHOW'], {
        w: 1024, h: 160, color: '#f6dfa6', bg: '#1e1610', border: '#b78f4a', sizes: [42], letterSpacing: 2,
      }),
    })
  );
  signFace.position.set(0, DOOR.h + 0.85, DOOR.z + 0.51);
  hallGroup.add(signFace);
  stations.door = new THREE.Vector3(0, 0, DOOR.z + 2.6);

  // Barrel vault ceiling
  const vaultGeo = new THREE.CylinderGeometry(hallW / 2, hallW / 2, hallD, 40, 1, true, -Math.PI / 2, Math.PI);
  vaultGeo.rotateX(-Math.PI / 2);
  const vault = new THREE.Mesh(vaultGeo, new THREE.MeshStandardMaterial({
    map: tex.vaultStone.map, bumpMap: tex.vaultStone.bumpMap, bumpScale: 0.05, roughness: 0.94, side: THREE.BackSide,
  }));
  vault.position.set(0, HALL.wallH, hallMidZ);
  vault.scale.set(1, 0.56, 1);
  hallGroup.add(vault);

  // Colonnade, Ribbed Arches & GPU Candle Sconces
  const flamePositions = [];
  const flamePhases = [];
  const washPositions = [];

  for (let z = 7; z >= -15; z -= 5.5) {
    for (const x of [-8.5, 8.5]) {
      colGeos.push(placed(new THREE.CylinderGeometry(0.52, 0.6, HALL.wallH - 0.5, 16), x, HALL.wallH / 2, z));
      trimGeos.push(
        placed(new THREE.BoxGeometry(1.56, 0.26, 1.56), x, 0.13, z),
        placed(new THREE.CylinderGeometry(0.68, 0.74, 0.24, 16), x, 0.36, z),
        placed(new THREE.CylinderGeometry(0.76, 0.54, 0.34, 16), x, HALL.wallH - 0.15, z),
        placed(new THREE.BoxGeometry(1.58, 0.28, 1.58), x, HALL.wallH + 0.16, z)
      );

      const inward = -Math.sign(x);
      const sx = x + inward * 0.64;
      ironGeos.push(placed(new THREE.BoxGeometry(0.26, 0.04, 0.04), sx - inward * 0.12, 3.0, z));
      bronzeGeos.push(placed(new THREE.CylinderGeometry(0.09, 0.05, 0.08, 8), sx, 3.04, z));
      candleGeos.push(placed(new THREE.CylinderGeometry(0.032, 0.035, 0.22, 8), sx, 3.18, z));

      flamePositions.push(sx, 3.36, z);
      flamePhases.push(z * 1.3 + x);
      washPositions.push(x + Math.sign(x) * 2.5, 3.3, z);

      colliders.push({ x, z, r: 0.92 });
    }

    trimGeos.push(placed(new THREE.TorusGeometry(8.5, 0.34, 10, 44, Math.PI), 0, HALL.wallH + 0.3, z, 0, 0, 0, 1, 0.63, 1));
    bronzeGeos.push(placed(new THREE.OctahedronGeometry(0.36, 0), 0, HALL.wallH + 0.3 + 8.5 * 0.63, z, 0, 0, 0, 1.1, 0.7, 1.1));

    if (z > -15) {
      for (const s of [-1, 1]) {
        trimGeos.push(placed(new THREE.TorusGeometry(2.75, 0.24, 8, 22, Math.PI), s * 8.5, HALL.wallH + 0.15, z - 2.75, 0, Math.PI / 2, 0, 1, 0.82, 1));
      }
    }
  }

  // GPU Flickering Candle Flames (10 flames -> 1 draw call, 0 CPU updates!)
  const flameUniforms = { uTime: { value: 0 }, uMap: { value: glowSprite() } };
  const flameGeo = new THREE.BufferGeometry();
  flameGeo.setAttribute('position', new THREE.Float32BufferAttribute(flamePositions, 3));
  flameGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(flamePhases, 1));
  hallGroup.add(new THREE.Points(flameGeo, new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vFlicker;
      void main() {
        vFlicker = 0.86 + 0.16 * sin(uTime * 7.3 + aPhase) + 0.08 * sin(uTime * 13.7 + aPhase * 2.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((135.0 * vFlicker) / max(1.0, -mv.z), 6.0, 46.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vFlicker;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.42) * vFlicker, tex.a * 0.92);
      }
    `,
  })));

  // Soft warm alcove light washes (10 washes -> 1 draw call!)
  const washGeo = new THREE.BufferGeometry();
  washGeo.setAttribute('position', new THREE.Float32BufferAttribute(washPositions, 3));
  hallGroup.add(new THREE.Points(washGeo, new THREE.PointsMaterial({
    size: 5.2, map: glowSprite(), color: 0xffa852, transparent: true, opacity: 0.22,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  })));

  // ---- Grand Animated Double Oak Cathedral Doors ----
  const oakMat = new THREE.MeshStandardMaterial({
    map: tex.oak.map, bumpMap: tex.oak.bumpMap, bumpScale: 0.035, roughness: 0.72, metalness: 0.05,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0x7c1717, roughness: 0.45, metalness: 0.35 });

  function makeDoorLeaf(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * DOOR.halfW, 0, DOOR.z - 0.08);
    const leafW = DOOR.halfW - 0.03;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, DOOR.h - 0.06, 0.16), oakMat);
    leaf.position.set(-side * (leafW / 2), (DOOR.h - 0.06) / 2, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    // Merge all straps on this leaf into 1 mesh, all bronze hardware into 1 mesh, crimson cross into 1 mesh
    const strapGeos = [0.7, 2.2, 3.6].map((y) =>
      placed(new THREE.BoxGeometry(leafW * 0.78, 0.11, 0.18), -side * (leafW * 0.5), y, 0)
    );
    pivot.add(new THREE.Mesh(mergeStatic(strapGeos), ironMat));

    const hwGeos = [];
    for (const zOff of [-0.11, 0.11]) {
      hwGeos.push(placed(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 14), -side * (leafW - 0.28), 1.45, zOff, Math.PI / 2));
      hwGeos.push(placed(new THREE.TorusGeometry(0.1, 0.018, 8, 16), -side * (leafW - 0.28), 1.34, zOff + Math.sign(zOff) * 0.03));
    }
    hwGeos.push(placed(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), -side * (leafW * 0.52), 2.85, 0.09, Math.PI / 2));
    pivot.add(new THREE.Mesh(mergeStatic(hwGeos), bronzeMat));

    const crossGeos = [
      placed(new THREE.BoxGeometry(0.1, 0.36, 0.04), -side * (leafW * 0.52), 2.85, 0.105),
      placed(new THREE.BoxGeometry(0.36, 0.1, 0.04), -side * (leafW * 0.52), 2.85, 0.105),
    ];
    pivot.add(new THREE.Mesh(mergeStatic(crossGeos), crimsonMat));

    scene.add(pivot);
    return pivot;
  }

  const doorLeft = makeDoorLeaf(-1);
  const doorRight = makeDoorLeaf(1);
  let doorOpenAmount = 0;
  let doorMoving = false;
  let doorEverOpened = false;
  let doorForceOpen = false;
  let wasOpen = false;

  // ---- Centerpiece Sculpture (z = -3) ----
  const center = new THREE.Group();
  center.position.set(0, 0, -3);
  hallGroup.add(center);
  stations.exhibit = center.position.clone();
  colliders.push({ x: 0, z: -3, r: 3.65 });

  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.wood.map, bumpMap: tex.wood.bumpMap, bumpScale: 0.015, roughness: 0.36, metalness: 0.08,
  });
  const slateTopMat = new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.18, metalness: 0.32 });

  const plinthWood = new THREE.Mesh(mergeStatic([
    placed(new THREE.CylinderGeometry(3.38, 3.48, 0.44, 60), 0, 0.22, 0),
    placed(new THREE.CylinderGeometry(2.26, 2.34, 0.28, 60), 0, 0.60, 0),
  ]), woodMat);
  plinthWood.receiveShadow = true; plinthWood.castShadow = true;
  center.add(plinthWood);

  const plinthSlate = new THREE.Mesh(mergeStatic([
    placed(new THREE.CylinderGeometry(3.32, 3.32, 0.03, 60), 0, 0.455, 0),
    placed(new THREE.CylinderGeometry(2.22, 2.22, 0.03, 60), 0, 0.75, 0),
  ]), slateTopMat);
  plinthSlate.receiveShadow = true;
  center.add(plinthSlate);

  bronzeGeos.push(
    placed(new THREE.TorusGeometry(3.36, 0.03, 8, 60), 0, 0.45, -3, Math.PI / 2),
    placed(new THREE.TorusGeometry(2.25, 0.028, 8, 60), 0, 0.75, -3, Math.PI / 2),
    placed(new THREE.BoxGeometry(2.26, 0.1, 0.18), 0, 0.84, -3)
  );

  // 10 Embossed Clickable Bronze Medallions
  const medallionMeshes = [];
  const totalSlots = 12;
  let mIdx = 0;
  for (let i = 0; i < totalSlots; i++) {
    const angle = (i / totalSlots) * Math.PI * 2 + Math.PI / 12;
    if (Math.abs(angle - Math.PI / 2) < 0.42) continue;
    if (mIdx >= tex.medallions.length) break;
    const item = tex.medallions[mIdx];
    const coinMat = new THREE.MeshStandardMaterial({
      map: item.map, bumpMap: item.bumpMap, bumpScale: 0.04, roughness: 0.34, metalness: 0.85,
      emissive: new THREE.Color(0x000000), emissiveIntensity: 0,
    });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.045, 28), [bronzeMat, coinMat, bronzeMat]);
    coin.position.set(Math.cos(angle) * 2.82, 0.495, Math.sin(angle) * 2.82);
    coin.rotation.y = -angle + Math.PI / 2;
    coin.userData = { kind: 'medallion', index: mIdx, title: `Medallion ${item.numeral}: ${item.title}`, text: item.text, mat: coinMat };
    center.add(coin);
    interactables.push(coin);
    medallionMeshes.push(coin);
    mIdx++;
  }

  // Tilted Museum-Lectern Engraved Plaque
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 0.62, 2.86);
  plaqueGroup.rotation.x = -Math.PI / 2 + 0.56;
  plaqueGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.74, 0.09), bronzeMat));
  const plaqueFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.14, 0.62),
    new THREE.MeshStandardMaterial({
      map: textTexture(['11:11', 'THE PHYSICS OF THEOPHANY', 'MIRACLES OF THE HOLY SPIRIT', 'DIVINE PROVIDENCE'], {
        w: 1024, h: 320, color: '#f6dfa4', bg: '#211913', border: '#c49b52', sizes: [68, 42, 40, 40], letterSpacing: 2,
      }),
      roughness: 0.36, metalness: 0.48,
    })
  );
  plaqueFace.position.z = 0.048;
  plaqueGroup.add(plaqueFace);
  center.add(plaqueGroup);

  // Four Backlit Filigree Alabaster Light Pillars (merged into 1 core mesh + bronze trim merged into global bronze!)
  const pillarMat = new THREE.MeshStandardMaterial({
    map: tex.lattice.map, emissive: new THREE.Color(0xffdfa8), emissiveMap: tex.lattice.emissiveMap,
    emissiveIntensity: 0.92, bumpMap: tex.lattice.bumpMap, bumpScale: 0.035, roughness: 0.36, metalness: 0.22,
  });
  const pillarCoreGeos = [];
  const pillarCoords = [[-1.24, -0.52], [1.24, -0.52], [-1.24, 0.52], [1.24, 0.52]];
  for (const [x, z] of pillarCoords) {
    pillarCoreGeos.push(placed(new THREE.BoxGeometry(0.32, 3.45, 0.32), x, 0.76 + 1.725, z));
    for (const cx of [-0.165, 0.165]) for (const cz of [-0.165, 0.165]) {
      bronzeGeos.push(placed(new THREE.BoxGeometry(0.038, 3.5, 0.038), x + cx, 0.76 + 1.725, z + cz - 3));
    }
    bronzeGeos.push(
      placed(new THREE.BoxGeometry(0.52, 0.12, 0.52), x, 0.82, z - 3),
      placed(new THREE.BoxGeometry(0.42, 0.12, 0.42), x, 0.94, z - 3),
      placed(new THREE.BoxGeometry(0.44, 0.12, 0.44), x, 4.22, z - 3),
      placed(new THREE.BoxGeometry(0.58, 0.11, 0.58), x, 4.33, z - 3)
    );
  }
  const pillarCoresMesh = new THREE.Mesh(mergeStatic(pillarCoreGeos), pillarMat);
  pillarCoresMesh.castShadow = true;
  center.add(pillarCoresMesh);

  // Single balanced centerpiece PointLight (replaces centerLight + centerBackLight)
  const centerLight = new THREE.PointLight(0xffdda6, 10.5, 13, 1.55);
  centerLight.position.set(0, 2.75, 1.35);
  center.add(centerLight);

  // Crystal Glass Pane
  const glassGeo = new THREE.BoxGeometry(2.14, 3.24, 0.08);
  const glassPane = new THREE.Mesh(glassGeo, new THREE.MeshPhysicalMaterial({
    color: 0x16202e, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.12,
    reflectivity: 0.85, clearcoat: 1.0, clearcoatRoughness: 0.06, depthWrite: false,
  }));
  glassPane.position.set(0, 2.48, 0);
  glassPane.userData = { kind: 'centerpiece', title: 'Theophany Crystal Pane' };
  center.add(glassPane);
  interactables.push(glassPane);

  const glassEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(glassGeo),
    new THREE.LineBasicMaterial({ color: 0xe6f5ff, transparent: true, opacity: 0.72 })
  );
  glassEdges.position.copy(glassPane.position);
  center.add(glassEdges);

  // Custom GLSL Contour Energy Shader on the Etched Glass Pane
  const shaderUniforms = {
    uMap: { value: tex.artTex },
    uTime: { value: 0 },
    uAudio: { value: 0 },
    uTintA: { value: LIGHT_MODES[0].tintA.clone() },
    uTintB: { value: LIGHT_MODES[0].tintB.clone() },
    uMode: { value: 0 },
  };
  const etchedShaderMat = new THREE.ShaderMaterial({
    uniforms: shaderUniforms,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uAudio;
      uniform vec3 uTintA;
      uniform vec3 uTintB;
      uniform float uMode;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        float lum = texture2D(uMap, vUv).r;
        float edge = smoothstep(0.02, 0.08, vUv.x) * smoothstep(0.02, 0.08, 1.0 - vUv.x)
                   * smoothstep(0.02, 0.08, vUv.y) * smoothstep(0.02, 0.08, 1.0 - vUv.y);
        float stroke = smoothstep(0.18, 0.72, lum) * edge;
        float wave = 0.5 + 0.5 * sin(vUv.y * 9.5 - uTime * 1.45 + vUv.x * 3.0);
        float pulse = 0.85 + 0.35 * wave + uAudio * 0.65;
        vec3 col = mix(uTintA, uTintB, wave * 0.65);
        if (uMode > 0.5 && uMode < 1.5) {
          float hue = vUv.y * 2.2 + vUv.x * 1.1 + uTime * 0.35;
          vec3 prism = 0.65 + 0.35 * cos(hue * 6.2831 + vec3(0.0, 2.09, 4.18));
          col = mix(col, prism * 1.25, 0.55);
        }
        float fresnel = pow(1.0 - abs(dot(vNormalDir, vViewDir)), 2.2);
        float alpha = stroke * (0.92 + 0.2 * fresnel);
        gl_FragColor = vec4(col * pulse * (0.98 + 0.25 * fresnel), clamp(alpha, 0.0, 1.0));
      }
    `,
  });

  const etchedFront = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 2.18), etchedShaderMat);
  etchedFront.position.set(0, 2.52, 0.026);
  center.add(etchedFront);
  const etchedRear = new THREE.Mesh(new THREE.PlaneGeometry(2.04, 2.24), etchedShaderMat);
  etchedRear.position.set(0, 2.52, -0.026);
  center.add(etchedRear);

  // Flowing contour ribbons (skipped when visitor is outside in courtyard)
  const ribbons = [];
  for (let r = 0; r < 6; r++) {
    const pts = Array.from({ length: 64 }, () => new THREE.Vector3());
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffe6b8, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.position.set(0, 2.52, 0);
    center.add(line);
    ribbons.push({ line, mat, phase: r * 1.05 });
  }

  // ---- 100% GPU Floating Warm Dust Motes (0 JS loop iterations, 0 buffer uploads!) ----
  const moteCount = 420;
  const moteStart = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    moteStart[i * 3] = (Math.random() - 0.5) * 19;
    moteStart[i * 3 + 1] = Math.random() * 7.2;
    moteStart[i * 3 + 2] = HALL.minZ + 1.5 + Math.random() * (hallD - 3);
    moteSeed[i] = Math.random() * 10;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(moteStart, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1));
  const moteUniforms = { uTime: { value: 0 }, uMap: { value: glowSprite() } };
  hallGroup.add(new THREE.Points(moteGeo, new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      void main() {
        vec3 p = position;
        p.y = 0.4 + mod(p.y - uTime * 0.09, 7.2);
        p.x += sin(uTime * 0.35 + aSeed) * 0.16;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(32.0 / max(1.0, -mv.z), 1.5, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(1.0, 0.89, 0.66, t.a * 0.42);
      }
    `,
  })));

  // ---- Framed Reference Photographs on Entrance Wall ----
  const matBoardMat = new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.8 });
  function addFramedPhoto(file, x, caption) {
    bronzeGeos.push(
      placed(new THREE.BoxGeometry(3.42, 2.28, 0.1), x, 2.65, HALL.maxZ - 0.08),
      placed(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), x, 3.93, HALL.maxZ - 0.30, 0, 0, Math.PI / 2)
    );
    const g = new THREE.Group();
    g.position.set(x, 2.65, HALL.maxZ - 0.08);
    g.rotation.y = Math.PI;
    g.add(new THREE.Mesh(new THREE.BoxGeometry(3.26, 2.12, 0.11), matBoardMat));
    const picTex = loader.load(file, (t) => { t.colorSpace = THREE.SRGBColorSpace; });
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(3.06, 1.92), new THREE.MeshBasicMaterial({ map: picTex }));
    pic.position.z = 0.06;
    g.add(pic);
    const cap = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.36),
      new THREE.MeshBasicMaterial({ map: textTexture([caption], { w: 1024, h: 112, color: '#f0d8a0', sizes: [34] }), transparent: true })
    );
    cap.position.set(0, -1.42, 0.06);
    g.add(cap);
    hallGroup.add(g);
  }
  addFramedPhoto('assets/exhibit-concept.jpg', -5.4, 'Exhibit Concept · The Physics of Theophany');
  addFramedPhoto('assets/ornaments-photo.jpg', 5.4, 'Etched Crystal Ornaments · Miracles of the Holy Spirit');

  // Finalize all merged static hall meshes!
  const wallMesh = new THREE.Mesh(mergeStatic(wallGeos), stoneMat);
  wallMesh.receiveShadow = true;
  hallGroup.add(wallMesh);

  const colMesh = new THREE.Mesh(mergeStatic(colGeos), colMat);
  colMesh.castShadow = true; colMesh.receiveShadow = true;
  hallGroup.add(colMesh);

  hallGroup.add(new THREE.Mesh(mergeStatic(trimGeos), trimStoneMat));
  hallGroup.add(new THREE.Mesh(mergeStatic(bronzeGeos), bronzeMat));
  hallGroup.add(new THREE.Mesh(mergeStatic(ironGeos), ironMat));
  hallGroup.add(new THREE.Mesh(mergeStatic(candleGeos), waxMat));

  // ---- Light Mode Control ----
  let lightModeIdx = 0;
  function setLightMode(idx) {
    lightModeIdx = ((idx % LIGHT_MODES.length) + LIGHT_MODES.length) % LIGHT_MODES.length;
    shaderUniforms.uMode.value = lightModeIdx;
    return LIGHT_MODES[lightModeIdx];
  }

  // ---- Update Loop ----
  const targetA = LIGHT_MODES[0].tintA.clone();
  const targetB = LIGHT_MODES[0].tintB.clone();
  const targetP = LIGHT_MODES[0].pillarTint.clone();

  updaters.push((dt, t, state) => {
    const playerPos = state.playerPos;
    const energy = state.audioEnergy || 0;

    // Animated Double Oak Doors (always evaluated so opening/closing works smoothly from either side)
    const distToDoor = Math.hypot(playerPos.x, playerPos.z - DOOR.z);
    const shouldOpen = doorForceOpen || distToDoor < 6.0 || playerPos.z < DOOR.z + 1.5;
    const targetOpen = shouldOpen ? 1 : 0;
    const prevOpen = doorOpenAmount;
    doorOpenAmount += (targetOpen - doorOpenAmount) * Math.min(1, dt * 1.9);
    doorMoving = Math.abs(doorOpenAmount - prevOpen) > 0.0005;

    const eased = doorOpenAmount * doorOpenAmount * (3 - 2 * doorOpenAmount);
    doorLeft.rotation.y = -eased * 1.82;
    doorRight.rotation.y = eased * 1.82;

    if (shouldOpen && !wasOpen) {
      wasOpen = true;
      const firstTime = !doorEverOpened;
      doorEverOpened = true;
      onDoorOpen && onDoorOpen(firstTime);
    } else if (!shouldOpen && wasOpen) {
      wasOpen = false;
      onDoorClose && onDoorClose();
    }

    // Skip indoor shader/ribbon work when deep outside in courtyard
    if (playerPos.z < DOOR.z - 4.0) return;

    const mode = LIGHT_MODES[lightModeIdx];
    targetA.copy(mode.tintA);
    targetB.copy(mode.tintB);
    targetP.copy(mode.pillarTint);

    shaderUniforms.uTime.value = t;
    shaderUniforms.uAudio.value += (energy - shaderUniforms.uAudio.value) * Math.min(1, dt * 8);
    shaderUniforms.uTintA.value.lerp(targetA, dt * 3);
    shaderUniforms.uTintB.value.lerp(targetB, dt * 3);
    flameUniforms.uTime.value = t;
    moteUniforms.uTime.value = t;

    const resonancePulse = lightModeIdx === 2 ? 0.38 * (0.5 + 0.5 * Math.sin((t / 11) * Math.PI * 2)) : 0;
    pillarMat.emissive.lerp(targetP, dt * 3);
    pillarMat.emissiveIntensity = 0.88 + 0.10 * Math.sin(t * 1.4) + energy * 0.28 + resonancePulse;
    centerLight.intensity = 10.0 + energy * 3.5 + resonancePulse * 2.5;
    centerLight.color.lerp(targetA, dt * 3);
    heroSpot.color.lerp(mode.spotTint, dt * 3);

    naveLights.forEach((l, i) => {
      l.intensity = 15.0 + 1.2 * Math.sin(t * 3.1 + i * 2.1);
    });

    for (const { line, mat, phase } of ribbons) {
      mat.color.lerp(targetB, dt * 3);
      mat.opacity = 0.24 + 0.12 * Math.sin(t * 1.3 + phase) + energy * 0.18;
      const p = line.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = i / (p.count - 1);
        const a = u * Math.PI * 2.2 + t * 0.28 + phase;
        p.setXYZ(
          i,
          Math.sin(a) * (0.58 + 0.26 * Math.sin(phase + u * 4.5 + t * 0.45)),
          (u - 0.5) * 2.65 + 0.08 * Math.sin(a * 2 + t),
          Math.cos(a) * 0.14
        );
      }
      p.needsUpdate = true;
    }

    for (const coin of medallionMeshes) {
      const hovered = state.hovered === coin;
      coin.userData.mat.emissive.setHex(hovered ? 0xd9a13c : 0x000000);
      coin.userData.mat.emissiveIntensity = hovered ? 0.55 : 0;
    }
  });

  return {
    updaters,
    stations,
    group: hallGroup,
    setLightMode,
    getLightMode: () => LIGHT_MODES[lightModeIdx],
    cycleLightMode: () => setLightMode(lightModeIdx + 1),
    setDoorsForcedOpen: (v) => { doorForceOpen = v; },
    getDoorOpenAmount: () => doorOpenAmount,
    isDoorMoving: () => doorMoving,
    setShadowsEnabled: (on) => { heroSpot.castShadow = on; },
  };
}
