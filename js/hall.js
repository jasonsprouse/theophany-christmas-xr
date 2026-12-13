import * as THREE from 'three';
import { glowSprite, textTexture } from './textures.js';

export const HALL = { minX: -12, maxX: 12, minZ: -18, maxZ: 10.5, wallH: 6.2 };
export const DOOR = { halfW: 1.85, h: 4.4, z: -18 };

export const LIGHT_MODES = [
  { id: 'warm', name: 'Cathedral Warm', tintA: new THREE.Color(0xfff5dc), tintB: new THREE.Color(0xf4be62), pillarTint: new THREE.Color(0xffdfa8), spotTint: new THREE.Color(0xffdba6) },
  { id: 'prism', name: 'Prismatic Crystal', tintA: new THREE.Color(0x64dcff), tintB: new THREE.Color(0xc482ff), pillarTint: new THREE.Color(0x70c8ff), spotTint: new THREE.Color(0x8cd8ff) },
  { id: 'resonance', name: '11:11 Resonance', tintA: new THREE.Color(0xfff4c2), tintB: new THREE.Color(0xff9a2e), pillarTint: new THREE.Color(0xffca6b), spotTint: new THREE.Color(0xffc970) },
];

export function buildHall(scene, loader, tex, { interactables, colliders, onDoorOpen, onDoorClose }) {
  const updaters = [];
  const stations = {};

  // ---- Lighting ----
  scene.add(new THREE.HemisphereLight(0xffe0b2, 0x1c130c, 0.22));

  // Primary shadow-casting hero spotlight descending onto the glass centerpiece
  const heroSpot = new THREE.SpotLight(0xffdba6, 26, 24, Math.PI / 4.2, 0.72, 1.35);
  heroSpot.position.set(0, 10.2, 1.8);
  heroSpot.target.position.set(0, 1.8, -3);
  heroSpot.castShadow = true;
  heroSpot.shadow.mapSize.set(1024, 1024);
  heroSpot.shadow.bias = -0.0005;
  scene.add(heroSpot, heroSpot.target);

  // Soft warm amber bay lights along the colonnade
  const bayLightPositions = [[-5.8, 5.2, 4.5], [5.8, 5.2, 4.5], [-5.8, 5.2, -9.5], [5.8, 5.2, -9.5]];
  const bayLights = bayLightPositions.map(([x, y, z]) => {
    const l = new THREE.PointLight(0xffa852, 9.5, 19, 1.65);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  });

  // ---- Stone Shell ----
  const hallW = HALL.maxX - HALL.minX;
  const hallD = HALL.maxZ - HALL.minZ;
  const hallMidZ = (HALL.minZ + HALL.maxZ) / 2;

  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.wallStone.map,
    bumpMap: tex.wallStone.bumpMap,
    bumpScale: 0.045,
    roughnessMap: tex.wallStone.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.hallFloor.map,
    bumpMap: tex.hallFloor.bumpMap,
    bumpScale: 0.015,
    roughnessMap: tex.hallFloor.roughnessMap,
    roughness: 0.42,
    metalness: 0.08,
  });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallD), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, hallMidZ);
  floor.receiveShadow = true;
  scene.add(floor);

  // Side walls + stone dado baseboard
  const trimStoneMat = new THREE.MeshStandardMaterial({
    map: tex.archStone.map,
    bumpMap: tex.archStone.bumpMap,
    bumpScale: 0.03,
    color: 0xd8c39f,
    roughness: 0.78,
  });

  for (const x of [HALL.minX, HALL.maxX]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(hallD, HALL.wallH + 1), stoneMat);
    wall.position.set(x, (HALL.wallH + 1) / 2, hallMidZ);
    wall.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    wall.receiveShadow = true;
    scene.add(wall);

    const dado = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, hallD), trimStoneMat);
    dado.position.set(x - Math.sign(x) * 0.14, 0.45, hallMidZ);
    scene.add(dado);
  }

  // Entrance back wall (z = HALL.maxZ)
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(hallW, 13.8), stoneMat);
  backWall.position.set(0, 6.9, HALL.maxZ);
  backWall.rotation.y = Math.PI;
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Far wall with arched portal (z = DOOR.z)
  const doorWallMat = new THREE.MeshStandardMaterial({
    map: tex.wallStone.map,
    bumpMap: tex.wallStone.bumpMap,
    bumpScale: 0.04,
    roughness: 0.88,
  });
  const sideW = hallW / 2 - DOOR.halfW;
  for (const s of [-1, 1]) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(sideW, 13.8, 0.85), doorWallMat);
    seg.position.set(s * (DOOR.halfW + sideW / 2), 6.9, DOOR.z);
    seg.receiveShadow = true;
    scene.add(seg);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR.halfW * 2, 13.8 - DOOR.h, 0.85), doorWallMat);
  lintel.position.set(0, DOOR.h + (13.8 - DOOR.h) / 2, DOOR.z);
  scene.add(lintel);

  // Sculpted stone portal surround
  const portalArch = new THREE.Mesh(new THREE.TorusGeometry(DOOR.halfW + 0.16, 0.22, 12, 32, Math.PI), trimStoneMat);
  portalArch.position.set(0, DOOR.h - 0.32, DOOR.z + 0.44);
  portalArch.scale.y = 0.45;
  scene.add(portalArch);
  for (const s of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.42, DOOR.h, 0.48), trimStoneMat);
    jamb.position.set(s * (DOOR.halfW + 0.2), DOOR.h / 2, DOOR.z + 0.42);
    scene.add(jamb);
  }

  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb78f4a, roughness: 0.3, metalness: 0.88 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262426, roughness: 0.45, metalness: 0.82 });

  // Gilded portal lintel sign
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 0.08), bronzeMat);
  signBack.position.set(0, DOOR.h + 0.85, DOOR.z + 0.46);
  scene.add(signBack);
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.06, 0.6),
    new THREE.MeshBasicMaterial({
      map: textTexture(['FOUNTAIN COURTYARD  ·  DRONE SHOW'], {
        w: 1024, h: 160, color: '#f6dfa6', bg: '#1e1610', border: '#b78f4a', sizes: [42], letterSpacing: 2,
      }),
    })
  );
  signFace.position.set(0, DOOR.h + 0.85, DOOR.z + 0.51);
  scene.add(signFace);
  stations.door = new THREE.Vector3(0, 0, DOOR.z + 2.6);

  // ---- Grand Animated Double Oak Cathedral Doors ----
  const oakMat = new THREE.MeshStandardMaterial({
    map: tex.oak.map,
    bumpMap: tex.oak.bumpMap,
    bumpScale: 0.035,
    roughness: 0.72,
    metalness: 0.05,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0x7c1717, roughness: 0.45, metalness: 0.35 });

  function makeDoorLeaf(side) {
    // side = -1 (left leaf hinged on -halfW), +1 (right leaf hinged on +halfW)
    const pivot = new THREE.Group();
    pivot.position.set(side * DOOR.halfW, 0, DOOR.z - 0.08);
    const leafW = DOOR.halfW - 0.03;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, DOOR.h - 0.06, 0.16), oakMat);
    leaf.position.set(-side * (leafW / 2), (DOOR.h - 0.06) / 2, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    // Wrought-iron horizontal hinge straps (flush inside door leaf width)
    for (const y of [0.7, 2.2, 3.6]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.78, 0.11, 0.18), ironMat);
      strap.position.set(-side * (leafW * 0.5), y, 0);
      pivot.add(strap);
    }
    // Pull rings on both sides
    for (const zOff of [-0.11, 0.11]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 16), bronzeMat);
      plate.rotation.x = Math.PI / 2;
      plate.position.set(-side * (leafW - 0.28), 1.45, zOff);
      pivot.add(plate);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 10, 20), bronzeMat);
      ring.position.set(-side * (leafW - 0.28), 1.34, zOff + Math.sign(zOff) * 0.03);
      pivot.add(ring);
    }
    // Subtle Cross Pattée emblem on interior face
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 24), bronzeMat);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-side * (leafW * 0.52), 2.85, 0.09);
    pivot.add(shield);
    for (let k = 0; k < 2; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(k ? 0.36 : 0.1, k ? 0.1 : 0.36, 0.04), crimsonMat);
      bar.position.set(-side * (leafW * 0.52), 2.85, 0.105);
      pivot.add(bar);
    }
    scene.add(pivot);
    return pivot;
  }

  const doorLeft = makeDoorLeaf(-1);
  const doorRight = makeDoorLeaf(1);
  let doorOpenAmount = 0;
  let doorEverOpened = false;
  let doorForceOpen = false;
  let wasOpen = false;

  // ---- Barrel / Ribbed Vault Ceiling ----
  const vaultGeo = new THREE.CylinderGeometry(hallW / 2, hallW / 2, hallD, 48, 1, true, -Math.PI / 2, Math.PI);
  vaultGeo.rotateX(-Math.PI / 2);
  const vaultMat = new THREE.MeshStandardMaterial({
    map: tex.vaultStone.map,
    bumpMap: tex.vaultStone.bumpMap,
    bumpScale: 0.05,
    roughness: 0.94,
    side: THREE.BackSide,
  });
  const vault = new THREE.Mesh(vaultGeo, vaultMat);
  vault.position.set(0, HALL.wallH, hallMidZ);
  vault.scale.set(1, 0.56, 1);
  scene.add(vault);

  // ---- Colonnade, Ribbed Arches & Flickering Candle Sconces ----
  const colMat = new THREE.MeshStandardMaterial({
    map: tex.archStone.map,
    bumpMap: tex.archStone.bumpMap,
    bumpScale: 0.035,
    roughness: 0.82,
  });
  const candleFlames = [];
  const flameMat = new THREE.SpriteMaterial({
    map: glowSprite(),
    color: 0xffc668,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const washMat = new THREE.SpriteMaterial({
    map: glowSprite(),
    color: 0xffa852,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (let z = 7; z >= -15; z -= 5.5) {
    for (const x of [-8.5, 8.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, HALL.wallH - 0.5, 20), colMat);
      col.position.set(x, HALL.wallH / 2, z);
      col.castShadow = true;
      col.receiveShadow = true;
      scene.add(col);

      // Stepped base & molded capital
      const base1 = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.26, 1.56), trimStoneMat);
      base1.position.set(x, 0.13, z); scene.add(base1);
      const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.24, 20), trimStoneMat);
      base2.position.set(x, 0.36, z); scene.add(base2);

      const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.54, 0.34, 20), trimStoneMat);
      cap1.position.set(x, HALL.wallH - 0.15, z); scene.add(cap1);
      const cap2 = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.28, 1.58), trimStoneMat);
      cap2.position.set(x, HALL.wallH + 0.16, z); scene.add(cap2);

      // Wrought-iron candle sconce facing the nave
      const inward = -Math.sign(x);
      const sx = x + inward * 0.64;
      const sconceArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.04), ironMat);
      sconceArm.position.set(sx - inward * 0.12, 3.0, z); scene.add(sconceArm);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.08, 10), bronzeMat);
      cup.position.set(sx, 3.04, z); scene.add(cup);
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0xf7eed8, roughness: 0.6 }));
      candle.position.set(sx, 3.18, z); scene.add(candle);
      const flame = new THREE.Sprite(flameMat.clone());
      flame.position.set(sx, 3.36, z);
      flame.scale.set(0.32, 0.44, 1);
      scene.add(flame);
      candleFlames.push({ flame, phase: z * 1.3 + x });

      // Soft radial uplight wash in the alcove behind the column (replaces v1 hard rectangles)
      const wash = new THREE.Sprite(washMat);
      wash.position.set(x + Math.sign(x) * 2.5, 3.3, z);
      wash.scale.set(5.4, 5.4, 1);
      scene.add(wash);

      colliders.push({ x, z, r: 0.92 });
    }

    // Transverse vault arch + bronze-accented keystone boss
    const arch = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.34, 12, 56, Math.PI), trimStoneMat);
    arch.position.set(0, HALL.wallH + 0.3, z);
    arch.scale.y = 0.63;
    scene.add(arch);

    const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), bronzeMat);
    keystone.position.set(0, HALL.wallH + 0.3 + 8.5 * 0.63, z);
    keystone.scale.set(1.1, 0.7, 1.1);
    scene.add(keystone);

    // Side arcade arches linking columns
    if (z > -15) {
      for (const s of [-1, 1]) {
        const sideArch = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.24, 10, 28, Math.PI), trimStoneMat);
        sideArch.position.set(s * 8.5, HALL.wallH + 0.15, z - 2.75);
        sideArch.rotation.y = Math.PI / 2;
        sideArch.scale.y = 0.82;
        scene.add(sideArch);
      }
    }
  }

  // ---- Centerpiece Sculpture (z = -3) ----
  const center = new THREE.Group();
  center.position.set(0, 0, -3);
  scene.add(center);
  stations.exhibit = center.position.clone();
  colliders.push({ x: 0, z: -3, r: 3.65 });

  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.wood.map, bumpMap: tex.wood.bumpMap, bumpScale: 0.015, roughness: 0.36, metalness: 0.08,
  });
  const slateTopMat = new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.18, metalness: 0.32 });

  // Tier 1 & Tier 2 circular mahogany plinth with brass trim moldings
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(3.38, 3.48, 0.44, 72), woodMat);
  p1.position.y = 0.22; p1.receiveShadow = true; p1.castShadow = true; center.add(p1);
  const p1Top = new THREE.Mesh(new THREE.CylinderGeometry(3.32, 3.32, 0.03, 72), slateTopMat);
  p1Top.position.y = 0.455; p1Top.receiveShadow = true; center.add(p1Top);
  const p1Ring = new THREE.Mesh(new THREE.TorusGeometry(3.36, 0.03, 10, 72), bronzeMat);
  p1Ring.rotation.x = Math.PI / 2; p1Ring.position.y = 0.45; center.add(p1Ring);

  const p2 = new THREE.Mesh(new THREE.CylinderGeometry(2.26, 2.34, 0.28, 72), woodMat);
  p2.position.y = 0.60; p2.receiveShadow = true; p2.castShadow = true; center.add(p2);
  const p2Top = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.22, 0.03, 72), slateTopMat);
  p2Top.position.y = 0.75; p2Top.receiveShadow = true; center.add(p2Top);
  const p2Ring = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.028, 10, 72), bronzeMat);
  p2Ring.rotation.x = Math.PI / 2; p2Ring.position.y = 0.75; center.add(p2Ring);

  // 10 Embossed Clickable Bronze Medallions around the stepped apron
  const medallionMeshes = [];
  const totalSlots = 12;
  let mIdx = 0;
  for (let i = 0; i < totalSlots; i++) {
    const angle = (i / totalSlots) * Math.PI * 2 + Math.PI / 12;
    // Skip the front-center 2 slots (around +Z, angle = PI/2) for the engraved plaque
    if (Math.abs(angle - Math.PI / 2) < 0.42) continue;
    if (mIdx >= tex.medallions.length) break;
    const item = tex.medallions[mIdx];
    const coinMat = new THREE.MeshStandardMaterial({
      map: item.map,
      bumpMap: item.bumpMap,
      bumpScale: 0.04,
      roughness: 0.34,
      metalness: 0.85,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.045, 36), [bronzeMat, coinMat, bronzeMat]);
    coin.position.set(Math.cos(angle) * 2.82, 0.495, Math.sin(angle) * 2.82);
    coin.rotation.y = -angle + Math.PI / 2;
    coin.userData = { kind: 'medallion', index: mIdx, title: `Medallion ${item.numeral}: ${item.title}`, text: item.text, mat: coinMat };
    center.add(coin);
    interactables.push(coin);
    medallionMeshes.push(coin);
    mIdx++;
  }

  // Tilted Museum-Lectern Engraved Plaque facing entrance (+Z)
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 0.62, 2.86);
  plaqueGroup.rotation.x = -Math.PI / 2 + 0.56; // ~32° readable tilt upward
  const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.74, 0.09), bronzeMat);
  plaqueGroup.add(plaqueFrame);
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

  // Four Backlit Filigree Alabaster Light Pillars (crisp diamond scrollwork + warm glow)
  const pillarMat = new THREE.MeshStandardMaterial({
    map: tex.lattice.map,
    emissive: new THREE.Color(0xffdfa8),
    emissiveMap: tex.lattice.emissiveMap,
    emissiveIntensity: 0.92,
    bumpMap: tex.lattice.bumpMap,
    bumpScale: 0.035,
    roughness: 0.36,
    metalness: 0.22,
  });

  const pillarCoords = [[-1.24, -0.52], [1.24, -0.52], [-1.24, 0.52], [1.24, 0.52]];
  for (const [x, z] of pillarCoords) {
    const pCore = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.45, 0.32), pillarMat);
    pCore.position.set(x, 0.76 + 1.725, z);
    pCore.castShadow = true;
    center.add(pCore);

    // Chamfered bronze corner rails along each light pillar
    for (const cx of [-0.165, 0.165]) for (const cz of [-0.165, 0.165]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 3.5, 0.038), bronzeMat);
      rail.position.set(x + cx, 0.76 + 1.725, z + cz);
      center.add(rail);
    }

    // Stepped bronze base and cornice capital
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.52), bronzeMat); b1.position.set(x, 0.82, z); center.add(b1);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), bronzeMat); b2.position.set(x, 0.94, z); center.add(b2);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.44), bronzeMat); c1.position.set(x, 4.22, z); center.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.58), bronzeMat); c2.position.set(x, 4.33, z); center.add(c2);
  }

  // Warm centerpiece glow light (audio-reactive, balanced so etched pane stays crisp)
  const centerLight = new THREE.PointLight(0xffdda6, 9, 11, 1.6);
  centerLight.position.set(0, 2.75, 1.45);
  center.add(centerLight);
  const centerBackLight = new THREE.PointLight(0x9fd8ff, 4.5, 9, 1.6);
  centerBackLight.position.set(0, 2.75, -1.45);
  center.add(centerBackLight);

  // Dark optical backing veil inside the glass frame to give museum contrast to the white etched lines
  const glassGeo = new THREE.BoxGeometry(2.14, 3.24, 0.08);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16202e,
    transparent: true,
    opacity: 0.34,
    roughness: 0.08,
    metalness: 0.12,
    reflectivity: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(glassGeo, glassMat);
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

  // Brass base clamp holding the glass pane
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.1, 0.18), bronzeMat);
  clamp.position.set(0, 0.84, 0);
  center.add(clamp);

  // Custom GLSL Contour Energy Shader on the Etched Glass Pane (front & parallax rear layer)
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
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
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
        // Soft radial vignette so any faint outer scan artifacts never show
        float edge = smoothstep(0.02, 0.08, vUv.x) * smoothstep(0.02, 0.08, 1.0 - vUv.x)
                   * smoothstep(0.02, 0.08, vUv.y) * smoothstep(0.02, 0.08, 1.0 - vUv.y);
        float stroke = smoothstep(0.18, 0.72, lum) * edge;

        // Travelling harmonic light wave along the etched contours
        float wave = 0.5 + 0.5 * sin(vUv.y * 9.5 - uTime * 1.45 + vUv.x * 3.0);
        float pulse = 0.85 + 0.35 * wave + uAudio * 0.65;

        vec3 col = mix(uTintA, uTintB, wave * 0.65);
        if (uMode > 0.5 && uMode < 1.5) {
          // Prismatic shimmer across spectrum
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

  // Subtle flowing architectural contour ribbons echoing exhibit-concept.jpg
  const ribbons = [];
  for (let r = 0; r < 6; r++) {
    const pts = Array.from({ length: 72 }, () => new THREE.Vector3());
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffe6b8,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.position.set(0, 2.52, 0);
    center.add(line);
    ribbons.push({ line, mat, phase: r * 1.05 });
  }

  // ---- Floating Warm Dust Motes inside the Hall ----
  const moteCount = 420;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 19;
    motePos[i * 3 + 1] = 0.6 + Math.random() * 7.2;
    motePos[i * 3 + 2] = HALL.minZ + 1.5 + Math.random() * (hallD - 3);
    moteSeed[i] = Math.random() * 10;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    size: 0.08,
    map: glowSprite(),
    color: 0xffe2a8,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  scene.add(motes);

  // ---- Framed Reference Photographs on Entrance Wall ----
  function addFramedPhoto(file, x, caption) {
    const g = new THREE.Group();
    g.position.set(x, 2.65, HALL.maxZ - 0.08);
    g.rotation.y = Math.PI;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.42, 2.28, 0.1), bronzeMat);
    g.add(frame);
    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(3.26, 2.12, 0.11), new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.8 }));
    g.add(matBoard);
    const picTex = loader.load(file, (t) => { t.colorSpace = THREE.SRGBColorSpace; });
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(3.06, 1.92), new THREE.MeshBasicMaterial({ map: picTex }));
    pic.position.z = 0.06;
    g.add(pic);
    // Brass museum picture lamp above frame
    const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 10), bronzeMat);
    lampBar.rotation.z = Math.PI / 2;
    lampBar.position.set(0, 1.28, 0.22);
    g.add(lampBar);
    const cap = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.36),
      new THREE.MeshBasicMaterial({
        map: textTexture([caption], { w: 1024, h: 112, color: '#f0d8a0', sizes: [34] }),
        transparent: true,
      })
    );
    cap.position.set(0, -1.42, 0.06);
    g.add(cap);
    scene.add(g);
  }
  addFramedPhoto('assets/exhibit-concept.jpg', -5.4, 'Exhibit Concept · The Physics of Theophany');
  addFramedPhoto('assets/ornaments-photo.jpg', 5.4, 'Etched Crystal Ornaments · Miracles of the Holy Spirit');

  // ---- Light Mode Control ----
  let lightModeIdx = 0;
  function setLightMode(idx) {
    lightModeIdx = ((idx % LIGHT_MODES.length) + LIGHT_MODES.length) % LIGHT_MODES.length;
    const m = LIGHT_MODES[lightModeIdx];
    shaderUniforms.uMode.value = lightModeIdx;
    return m;
  }

  // ---- Update Loop ----
  const targetA = LIGHT_MODES[0].tintA.clone();
  const targetB = LIGHT_MODES[0].tintB.clone();
  const targetP = LIGHT_MODES[0].pillarTint.clone();

  updaters.push((dt, t, state) => {
    const energy = state.audioEnergy || 0;
    const mode = LIGHT_MODES[lightModeIdx];
    targetA.copy(mode.tintA);
    targetB.copy(mode.tintB);
    targetP.copy(mode.pillarTint);

    shaderUniforms.uTime.value = t;
    shaderUniforms.uAudio.value += (energy - shaderUniforms.uAudio.value) * Math.min(1, dt * 8);
    shaderUniforms.uTintA.value.lerp(targetA, dt * 3);
    shaderUniforms.uTintB.value.lerp(targetB, dt * 3);

    const resonancePulse = lightModeIdx === 2 ? 0.38 * (0.5 + 0.5 * Math.sin((t / 11) * Math.PI * 2)) : 0;
    pillarMat.emissive.lerp(targetP, dt * 3);
    pillarMat.emissiveIntensity = 0.88 + 0.10 * Math.sin(t * 1.4) + energy * 0.28 + resonancePulse;
    centerLight.intensity = 8.5 + energy * 3.5 + resonancePulse * 2.5;
    centerLight.color.lerp(targetA, dt * 3);
    heroSpot.color.lerp(mode.spotTint, dt * 3);

    // Subtle flowing contour ribbons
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

    // Flickering wall sconces
    for (const c of candleFlames) {
      const f = 0.88 + 0.16 * Math.sin(t * 7.3 + c.phase) + 0.08 * Math.sin(t * 13.7 + c.phase * 2);
      c.flame.scale.set(0.30 * f, 0.44 * f, 1);
      c.flame.material.opacity = 0.78 + 0.18 * f;
    }
    bayLights.forEach((l, i) => {
      l.intensity = 9.0 + 1.1 * Math.sin(t * 3.1 + i * 2.1);
    });

    // Gentle dust motes drift
    const mp = moteGeo.attributes.position;
    for (let i = 0; i < moteCount; i++) {
      let y = mp.getY(i) - dt * 0.09;
      if (y < 0.4) y = 7.6;
      const x = mp.getX(i) + Math.sin(t * 0.35 + moteSeed[i]) * dt * 0.05;
      mp.setXY(i, x, y);
    }
    mp.needsUpdate = true;

    // Animated Double Oak Doors — open smoothly when visitor approaches or when outside near door
    const playerPos = state.playerPos;
    const distToDoor = Math.hypot(playerPos.x, playerPos.z - DOOR.z);
    const shouldOpen = doorForceOpen || distToDoor < 6.0 || playerPos.z < DOOR.z + 1.5;
    const targetOpen = shouldOpen ? 1 : 0;
    doorOpenAmount += (targetOpen - doorOpenAmount) * Math.min(1, dt * 1.9);
    const eased = doorOpenAmount * doorOpenAmount * (3 - 2 * doorOpenAmount);
    const maxAngle = 1.82; // ~104 deg outward into courtyard
    doorLeft.rotation.y = -eased * maxAngle;
    doorRight.rotation.y = eased * maxAngle;

    if (shouldOpen && !wasOpen) {
      wasOpen = true;
      const firstTime = !doorEverOpened;
      doorEverOpened = true;
      onDoorOpen && onDoorOpen(firstTime);
    } else if (!shouldOpen && wasOpen) {
      wasOpen = false;
      onDoorClose && onDoorClose();
    }

    // Gentle hover highlight on medallions
    for (const coin of medallionMeshes) {
      const hovered = state.hovered === coin;
      coin.userData.mat.emissive.setHex(hovered ? 0xd9a13c : 0x000000);
      coin.userData.mat.emissiveIntensity = hovered ? 0.55 : 0;
    }
  });

  return {
    updaters,
    stations,
    setLightMode,
    getLightMode: () => LIGHT_MODES[lightModeIdx],
    cycleLightMode: () => setLightMode(lightModeIdx + 1),
    setDoorsForcedOpen: (v) => { doorForceOpen = v; },
    getDoorOpenAmount: () => doorOpenAmount,
    setShadowsEnabled: (on) => { heroSpot.castShadow = on; },
  };
}
