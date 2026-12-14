import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createTextures } from './textures.js';
import { buildHall, DOOR } from './hall.js';
import { buildTrees } from './trees.js';
import { buildCourtyard, FOUNTAIN } from './courtyard.js';
import { DroneShow } from './drones.js';
import { CathedralAudio } from './audio.js';
import { DocentLux, GuidedTour } from './docent.js';
import { XRControlRig } from './xrControls.js';
import { loadLineArt, updateEtchedGlass, createGlassPanel } from './etchedGlass.js';
import { TheophanyMenu } from './theophanyMenu.js';
import { BrowserTablet } from './tablet.js';
import { ControllerLegend } from './legend.js';
import { isAllowedUrl } from './posts.js';

loadLineArt();

const bootStart = performance.now();
const params = new URLSearchParams(location.search);

// ---------- Renderer, Environment Reflections & Half-Res Desktop Bloom ----------
let highQuality = params.get('quality') !== 'balanced';
let userPinnedQuality = params.has('quality') || params.get('capture') === '1';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const maxDpr = () => (highQuality ? 1.5 : 1.0);
renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr()));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = highQuality;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Static shadow caching: rendered once on boot and refreshed only while the oak doors swing!
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.info.autoReset = false;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.28;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 950);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);
rig.position.set(0, 0, 8.2);
camera.position.y = 1.65;

// Desktop post-processing: half-resolution UnrealBloomPass (~4x faster than full-res bloom)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.max(1, Math.floor(innerWidth / 2)), Math.max(1, Math.floor(innerHeight / 2))),
  0.22, 0.42, 0.92
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ---------- Build World Modules ----------
const loader = new THREE.TextureLoader();
const tex = createTextures(loader);
const interactables = [];
const colliders = [];

const audio = new CathedralAudio();
const courtyard = buildCourtyard(scene, tex, { interactables, colliders });
// Mount drones inside courtyard.group so zone culling skips them automatically behind closed doors
const drones = new DroneShow(courtyard.group);
const hall = buildHall(scene, loader, tex, {
  interactables,
  colliders,
  onDoorOpen: (firstTime) => {
    if (firstTime) {
      audio.ringBell(0.75, 0.25);
      if (!drones.launched) drones.triggerLaunch(0);
    }
  },
  onDoorClose: () => {},
});
const trees = buildTrees(scene, camera, tex, { interactables, colliders });

// Count total active PointLights once for telemetry verification
let pointLightCount = 0;
scene.traverse((o) => { if (o.isPointLight) pointLightCount++; });
const startupMs = Math.round(performance.now() - bootStart);

// Load line art into the drone show as Act 5
const lineArtImg = new Image();
lineArtImg.onload = () => {
  drones.addImageFormation('The Theophany Figure', lineArtImg);
  const reqAct = Number(params.get('act'));
  if (reqAct >= 1 && reqAct <= drones.actCount) {
    drones.setAct(reqAct - 1, true);
  }
};
lineArtImg.src = 'assets/theophany-lineart.jpg';

// ---------- Guide Lux & Cinematic Guided Tour ----------
const captionEl = document.getElementById('caption');
const hudEl = document.getElementById('hud');
const hintEl = document.getElementById('hint');
const perfEl = document.getElementById('perf');
const crosshairEl = document.getElementById('crosshair');
const toolbarEl = document.getElementById('toolbar');
const btnTour = document.getElementById('btn-tour');
const btnLights = document.getElementById('btn-lights');
const btnQuality = document.getElementById('btn-quality');
const btnMute = document.getElementById('btn-mute');

let showPerf = params.get('perf') === '1';
perfEl.classList.toggle('show', showPerf);

const lux = new DocentLux(scene, camera, renderer, audio, captionEl);

let started = false;
const tour = new GuidedTour({
  onStart: () => {
    btnTour.classList.add('active');
    btnTour.textContent = 'Stop Tour';
    trees.setInspecting(false);
    hall.setDoorsForcedOpen(false);
  },
  onStop: () => {
    btnTour.classList.remove('active');
    btnTour.textContent = 'Tour';
    hall.setDoorsForcedOpen(false);
    trees.setInspecting(false);
  },
  say: (k) => lux.say(k),
  isXR: () => renderer.xr.isPresenting,
  blinkTo: (st) => controls.blink(() => { controls.teleport(st.x, st.z); controls.faceTowards(st.lx, st.lz); }),
  setLightMode: (idx) => {
    const m = hall.setLightMode(idx);
    btnLights.textContent = `Lights: ${m.name.split(' ')[0]}`;
  },
  inspectOrnament: (on) => trees.setInspecting(on),
  forceDoors: (on) => hall.setDoorsForcedOpen(on),
  launchDrones: () => { if (!drones.launched) drones.triggerLaunch(0); },
});

function nearestStation(p) {
  const list = [
    ['exhibit', hall.stations.exhibit, 6.2],
    ['door', hall.stations.door, 3.8],
    ['fountain', courtyard.stations.fountain, 11.0],
    ...trees.treeStations.map((t) => ['trees', t, 3.4]),
  ];
  let best = null, bd = Infinity;
  for (const [k, pos, r] of list) {
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d < r && d < bd) { bd = d; best = k; }
  }
  return best;
}

// ---------- Controls & Interaction Wiring ----------
const controls = new XRControlRig({
  renderer,
  scene,
  camera,
  rig,
  interactables,
  colliders,
  actions: {
    isStarted: () => started,
    toggleMenu: () => toggleMenu(),
    toggleNarration: () => lux.toggleNarration(),
    back: () => controls.actions.onEscape(),
    isInspecting: () => trees.isInspecting(),
    rotateInspector: (delta) => trees.rotateInspector(delta),
    onManualInput: () => { if (tour.active) tour.stop(); },
    onEscape: () => {
      if (closeTopLayer()) { /* closed tablet / menu / legend */ }
      else if (trees.isInspecting()) trees.setInspecting(false);
      else if (tour.active) tour.stop();
      else if (controls.seated) controls.standUp();
    },
    onInteract: (obj) => {
      const d = obj.userData;
      if (d.kind === 'ornament') {
        trees.setInspecting(true);
        lux.say('ornament');
      } else if (d.kind === 'medallion') {
        lux.say(d.text, { clipKey: `medallion_${d.index}` });
      } else if (d.kind === 'centerpiece') {
        const m = hall.cycleLightMode();
        btnLights.textContent = `Lights: ${m.name.split(' ')[0]}`;
        lux.say(`light_${m.id}`);
      } else if (d.kind === 'bench') {
        controls.sitAtBench(d.seatPos, d.lookYaw, d.lookPitch);
        if (!drones.launched) drones.triggerLaunch(0);
        lux.say('bench');
      }
    },
    askLux: () => {
      const s = nearestStation(rig.position);
      lux.say(s || 'welcome');
    },
    toggleMute: () => {
      const m = audio.toggleMute();
      btnMute.textContent = m ? 'Unmute' : 'Mute';
      btnMute.classList.toggle('active', m);
    },
    togglePerf: () => {
      showPerf = !showPerf;
      perfEl.classList.toggle('show', showPerf);
    },
    toggleTour: () => {
      if (tour.active) tour.stop();
      else tour.start();
    },
    cycleLights: () => {
      const m = hall.cycleLightMode();
      btnLights.textContent = `Lights: ${m.name.split(' ')[0]}`;
    },
    goFountain: () => {
      tour.stop();
      trees.setInspecting(false);
      controls.teleport(0, FOUNTAIN.z + 9.4, 0, 0.24);
      if (!drones.launched) drones.triggerLaunch(0);
    },
    goEntrance: () => {
      tour.stop();
      trees.setInspecting(false);
      controls.teleport(0, 8.2, 0, 0);
    },
    goTree: () => {
      tour.stop();
      trees.setInspecting(false);
      controls.teleport(-6.8, 4.25, Math.PI / 2, 0.04);
    },
    selectAct: (idx) => {
      const act = drones.setAct(idx, false);
      if (rig.position.z < DOOR.z + 2) {
        lux.say(`Drone show act ${idx + 1}: ${act.name}.`);
      }
    },
    nextAct: () => { drones.nextAct(); },
    relaunchDrones: () => {
      audio.ringBell(0.75, 0.22);
      drones.triggerLaunch(0);
    },
    onXRStart: () => {
      hall.setShadowsEnabled(false);
      if (renderer.xr.setFoveation) renderer.xr.setFoveation(1);
      if (!localStorage.getItem('theophany-legend-seen')) {
        try { localStorage.setItem('theophany-legend-seen', '1'); } catch (_) {}
        setTimeout(() => legend.show(camera, 14), 1500);
      }
      begin(false);
    },
    onXREnd: () => {
      hall.setShadowsEnabled(highQuality);
      renderer.shadowMap.needsUpdate = true;
      lux.hideCaption();
    },
  },
});

function applyQuality(high, auto = false) {
  highQuality = high;
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr()));
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloomPass.setSize(Math.max(1, Math.floor(innerWidth / 2)), Math.max(1, Math.floor(innerHeight / 2)));
  renderer.shadowMap.enabled = high;
  hall.setShadowsEnabled(high);
  if (high) renderer.shadowMap.needsUpdate = true;
  btnQuality.textContent = high ? 'Quality: High' : (auto ? 'Quality: Auto' : 'Quality: Balanced');
}
applyQuality(highQuality);

// ---------- Theophany Menu, Browser tablet & controller legend (etched-glass panels) ----------
const GOODFAITH_POST_URL = 'https://goodfaith.church/post/';
const legend = new ControllerLegend();
const tablet = new BrowserTablet({
  onAction: (a) => {
    if (a.type === 'close') closeTablet();
    else if (a.type === 'openSite') openSite(a.url || GOODFAITH_POST_URL);
  },
});
const tabletGlass = createGlassPanel({ w: 0.46, h: 0.64, bezel: 0.045, screenTexture: tablet.texture });
const tabletPanel = {
  name: 'tablet',
  group: tabletGlass.group,
  screen: tabletGlass.screen,
  visible: false,
  hover: (u, v) => tablet.hover(u, v),
  click: (u, v) => tablet.click(u, v),
  scrollBy: (px) => tablet.scrollBy(px),
};
tabletGlass.group.visible = false;
const menu = new TheophanyMenu({
  getState: () => {
    const s = controls.getSettings();
    return { lightName: hall.getLightMode().name, muted: audio.muted, locomotion: s.locomotion, turn: s.turn, vignette: s.vignette };
  },
  onAction: (id) => menuAction(id),
});
scene.add(menu.group, tabletGlass.group, legend.group);
controls.registerPanel('menu', menu);
controls.registerPanel('tablet', tabletPanel);
controls.registerPanel('legend', legend);

function placeFacing(group, dist, dy = 0) {
  const p = new THREE.Vector3(); camera.getWorldPosition(p);
  const q = new THREE.Quaternion(); camera.getWorldQuaternion(q);
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); f.y = 0;
  if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
  f.normalize();
  group.position.set(p.x + f.x * dist, Math.min(1.7, Math.max(1.1, p.y - 0.15 + dy)), p.z + f.z * dist);
  group.lookAt(p.x, group.position.y, p.z);
}
let tabletLoaded = false;
function openTablet() {
  placeFacing(tabletGlass.group, 0.95);
  tabletPanel.visible = true; tabletGlass.group.visible = true;
  if (!tabletLoaded) { tabletLoaded = true; tablet.load(params.get('live') === '1'); } // live feed only works once goodfaith.church sends CORS headers
}
function closeTablet() { tabletPanel.visible = false; tabletGlass.group.visible = false; }
function toggleMenu() {
  if (!started) return;
  if (menu.visible) menu.close(); else menu.open(camera);
}
/** Back chain: legend -> tablet (article->list->closed) -> menu. Returns true if something closed. */
function closeTopLayer() {
  if (legend.visible) { legend.hide(); return true; }
  if (tabletPanel.visible) { if (!tablet.goBack()) closeTablet(); return true; }
  if (menu.visible) { menu.close(); return true; }
  return false;
}
function openSite(url) {
  if (!isAllowedUrl(url)) return;
  const s = renderer.xr.getSession && renderer.xr.getSession();
  if (s) s.end().catch(() => {});
  window.open(url, '_blank', 'noopener');
}
function menuAction(id) {
  const A = controls.actions;
  switch (id) {
    case 'tour': menu.close(); A.toggleTour(); break;
    case 'exhibit': menu.close(); A.goEntrance(); controls.faceTowards(0, -3); break;
    case 'trees': menu.close(); A.goTree(); break;
    case 'fountain': menu.close(); A.goFountain(); break;
    case 'nextAct': A.nextAct(); break;
    case 'lights': A.cycleLights(); break;
    case 'mute': A.toggleMute(); break;
    case 'lux': menu.close(); A.askLux(); break;
    case 'narration': lux.toggleNarration(); break;
    case 'replay': lux.replay(); break;
    case 'skip': lux.skip(); break;
    case 'browser': menu.close(); openTablet(); break;
    case 'locomotion': case 'turn': case 'vignette': controls.cycleSetting(id); break;
    case 'legend': menu.close(); legend.show(camera, 0); break;
    case 'close': menu.close(); break;
  }
  menu._dirty = true;
}

// ---------- Toolbar & Start Overlay Buttons ----------
const overlay = document.getElementById('overlay');
function begin(startTour = false) {
  if (started) return;
  started = true;
  overlay.classList.add('hidden');
  toolbarEl.classList.add('visible');
  audio.start();
  if (startTour) {
    tour.start();
  } else {
    setTimeout(() => {
      if (!tour.active && !lux.visited.has('welcome')) {
        const s = nearestStation(rig.position);
        lux.say(s || 'welcome');
      }
    }, 1100);
  }
}

document.getElementById('enter').addEventListener('click', () => {
  begin(false);
  if (!controls.isTouch) controls.lockPointer();
});
document.getElementById('enter-tour').addEventListener('click', () => { begin(true); });

btnTour.addEventListener('click', () => {
  if (tour.active) tour.stop();
  else tour.start();
});
btnLights.addEventListener('click', () => {
  const m = hall.cycleLightMode();
  btnLights.textContent = `Lights: ${m.name.split(' ')[0]}`;
});
document.getElementById('btn-fountain').addEventListener('click', () => {
  tour.stop();
  trees.setInspecting(false);
  controls.teleport(0, FOUNTAIN.z + 9.4, 0, 0.24);
  if (!drones.launched) drones.triggerLaunch(0);
});
document.getElementById('btn-act').addEventListener('click', () => { drones.nextAct(); });
document.getElementById('btn-menu').addEventListener('click', () => toggleMenu());
btnQuality.addEventListener('click', () => {
  userPinnedQuality = true;
  applyQuality(!highQuality, false);
});
btnMute.addEventListener('click', () => {
  const m = audio.toggleMute();
  btnMute.textContent = m ? 'Unmute' : 'Mute';
  btnMute.classList.toggle('active', m);
});
document.getElementById('mp3-input').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const name = await audio.loadLocalFile(file);
    lux.say(`Now playing your custom track: ${name}.`);
  } catch (_) {
    lux.say('Could not play that audio file. Please try an MP3 or WAV file.');
  }
});

// ---------- Deep Links for Sharing & Preview ----------
const sp = params.get('spawn');
if (sp === 'exhibit') controls.teleport(0, 2.2, 0, 0.06);
if (sp === 'tree') controls.teleport(-6.8, 4.25, Math.PI / 2, 0.05);
if (sp === 'door') { controls.teleport(0, DOOR.z + 3.8, 0, 0.04); drones.triggerLaunch(0); }
if (sp === 'fountain') {
  controls.teleport(0, FOUNTAIN.z + 9.4, 0, 0.24);
  const actParam = Number(params.get('act'));
  if (actParam >= 1 && actParam <= drones.actCount) drones.setAct(actParam - 1, true);
  else drones.setAct(0, true);
}
if (params.get('tour') === '1') {
  if (params.get('enter') === '1') begin(true);
} else if (params.get('enter') === '1') {
  begin(false);
}

// ?capture=1 — deterministic offline rendering for recording videos (no audio, no UI chrome, manual clock)
const captureMode = params.get('capture') === '1';
if (captureMode) {
  document.body.classList.add('capture');
  overlay.classList.add('hidden');
  lux.group.visible = false;
  started = true;
}

// ---------- Main Zero-GC Animation Loop + Adaptive FPS Governor ----------
const clock = new THREE.Clock();
const headPos = new THREE.Vector3();
const headQuat = new THREE.Quaternion();
const headEuler = new THREE.Euler();
const moodColA = new THREE.Color();
const moodColB = new THREE.Color();
const frameState = { audioEnergy: 0, playerPos: rig.position, hovered: null };

let fpsFrames = 0;
let fpsAccum = 0;
let currentFps = 60;
let lowFpsStrikes = 0;
let govTimer = 0;
let warmupTime = 0;
let lastHudText = '';
let lastHintText = '';
let lastHintShown = false;

let lastActIdx = -1;
let captureT = 0;
function frame(fixedDt, skipRender = false) {
  const rawDt = fixedDt !== undefined ? fixedDt : clock.getDelta();
  const dt = Math.min(rawDt, 0.1);
  if (fixedDt !== undefined) captureT += fixedDt;
  const t = fixedDt !== undefined ? captureT : clock.elapsedTime;
  const audioEnergy = audio.getEnergy();

  if (started) {
    if (tour.active) tour.update(dt, rig, (y, p) => controls.setAngles(y, p));
    controls.update(dt, tour.active);
  }

  // Etched-glass UI (menu, tablet, legend): redraw only when dirty, single transparent pass each
  if (menu.visible) menu.tick();
  if (tabletPanel.visible) tablet.tick();
  if (legend.visible) legend.tick();
  if (menu.visible || tabletPanel.visible || legend.visible) {
    updateEtchedGlass(t, hall.getLightMode().pillarTint, audioEnergy);
  }

  frameState.audioEnergy = audioEnergy;
  frameState.playerPos = rig.position;
  frameState.hovered = controls.hovered;

  // Update hall first so doorOpenAmount is fresh for zone visibility culling
  for (const u of hall.updaters) u(dt, t, frameState);

  // Zone visibility culling: skip entire outdoor courtyard + outdoor trees when behind closed doors!
  const outdoorVisible = rig.position.z < DOOR.z + 2.5 || hall.getDoorOpenAmount() > 0.015;
  courtyard.group.visible = outdoorVisible;
  trees.outdoorGroup.visible = outdoorVisible;

  // Cached static shadows: only refresh when oak doors are actively swinging
  if (highQuality && !renderer.xr.isPresenting && hall.isDoorMoving()) {
    renderer.shadowMap.needsUpdate = true;
  }

  for (const u of trees.updaters) u(dt, t, frameState);
  if (outdoorVisible) {
    for (const u of courtyard.updaters) u(dt, t, frameState);
    drones.update(dt, t, audioEnergy);

    const act = drones.currentAct;
    if (act && act.fountain) {
      moodColA.setHex(act.fountain[0]);
      moodColB.setHex(act.fountain[1]);
      courtyard.setMoodColors(moodColA, moodColB, drones.launched ? (0.4 + audioEnergy * 0.8) : 0);
    }
  }

  camera.getWorldPosition(headPos);
  const headYaw = renderer.xr.isPresenting
    ? headEuler.setFromQuaternion(renderer.xr.getCamera().getWorldQuaternion(headQuat), 'YXZ').y
    : controls.yaw;
  lux.update(dt, t, headPos, headYaw, audioEnergy);

  if (started) {
    if (!tour.active && !trees.isInspecting()) {
      const s = nearestStation(rig.position);
      if (!captureMode && s && !lux.visited.has(s)) lux.say(s);
    }

    const outside = THREE.MathUtils.clamp((DOOR.z - rig.position.z) / 7.5, 0, 1);
    const distFountain = Math.hypot(rig.position.x - FOUNTAIN.x, rig.position.z - FOUNTAIN.z);
    // stereo bearing of the fountain relative to where the head is facing (-1 left .. +1 right)
    const fdx = FOUNTAIN.x - headPos.x, fdz = FOUNTAIN.z - headPos.z;
    const fLen = Math.hypot(fdx, fdz) || 1;
    const fountainPan = THREE.MathUtils.clamp(((fdx * Math.cos(headYaw)) - (fdz * Math.sin(headYaw))) / fLen, -1, 1) * 0.85;
    audio.updateSpatial(outside, hall.getDoorOpenAmount(), distFountain, fountainPan, drones.launched);
    if (drones.idx !== lastActIdx) {
      if (lastActIdx !== -1 && drones.launched && !captureMode) audio.actChime(drones.idx);
      lastActIdx = drones.idx;
    }

    // Avoid redundant DOM writes every frame
    let nextHud;
    if (trees.isInspecting()) {
      nextHud = 'Inspecting Etched Crystal Ornament · Arrows to turn · Click or Esc to close';
    } else if (rig.position.z < DOOR.z + 0.5) {
      nextHud = `Act ${drones.idx + 1}/${drones.actCount} · ${drones.currentName}`;
    } else if (tour.active) {
      nextHud = 'Guided Tour Active · Press W or Esc for Free Roam';
    } else {
      nextHud = `The Physics of Theophany · ${hall.getLightMode().name}`;
    }
    if (nextHud !== lastHudText) {
      hudEl.textContent = nextHud;
      lastHudText = nextHud;
    }

    const shouldHint = !!(controls.hovered && !trees.isInspecting() && !tour.active);
    if (shouldHint) {
      const txt = `Click · ${controls.hovered.userData.title}`;
      if (txt !== lastHintText) { hintEl.textContent = txt; lastHintText = txt; }
    }
    if (shouldHint !== lastHintShown) {
      hintEl.classList.toggle('show', shouldHint);
      crosshairEl.classList.toggle('hover', shouldHint);
      lastHintShown = shouldHint;
    }
  }

  // Render: reset info once per frame so draw-call telemetry includes full scene + post passes
  renderer.info.reset();
  if (skipRender) {
    /* capture fast-forward: simulate without drawing */
  } else if (renderer.xr.isPresenting || !highQuality) {
    renderer.render(scene, camera);
  } else {
    composer.render();
  }

  // Rolling FPS telemetry & Adaptive FPS Governor
  fpsFrames++;
  fpsAccum += rawDt;
  warmupTime += rawDt;
  govTimer += rawDt;
  if (fpsAccum >= 0.35) {
    currentFps = Math.round(fpsFrames / fpsAccum);
    if (showPerf) {
      const info = renderer.info.render;
      const ms = (1000 / Math.max(1, currentFps)).toFixed(1);
      const trisK = (info.triangles / 1000).toFixed(1);
      perfEl.textContent = `${currentFps} FPS · ${ms}ms · ${info.calls} calls · ${trisK}k tris · ${pointLightCount} lights · ${highQuality ? 'High' : 'Balanced'} (init ${startupMs}ms)`;
    }
    fpsFrames = 0;
    fpsAccum = 0;
  }
  if (highQuality && !userPinnedQuality && !renderer.xr.isPresenting && warmupTime > 3.5 && govTimer >= 2.5) {
    govTimer = 0;
    if (currentFps < 38) {
      lowFpsStrikes++;
      if (lowFpsStrikes >= 2) applyQuality(false, true);
    } else {
      lowFpsStrikes = 0;
    }
  }
}
renderer.setAnimationLoop(captureMode ? null : () => frame());

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloomPass.setSize(Math.max(1, Math.floor(innerWidth / 2)), Math.max(1, Math.floor(innerHeight / 2)));
});

window.__EXHIBIT__ = {
  audio,
  // Offline-capture API (only populated with ?capture=1): manual clock + scripted camera pose
  capture: captureMode ? {
    step: (dt, skipRender = false) => frame(dt, skipRender),
    setPose: (x, y, z, yaw, pitch) => {
      rig.position.set(x, 0, z);
      controls.yaw = yaw; controls.pitch = pitch; controls.eyeHeight = y;
      camera.position.y = y;
    },
    setAct: (i, instant = false) => drones.setAct(i, instant),
    setAutoAdvance: (on) => { drones.autoAdvance = !!on; },
    actCount: () => drones.actCount,
    doorOpen: () => hall.getDoorOpenAmount(),
    openMenu: () => { menu.open(camera); },
    openTablet: (postIdx = null) => { openTablet(); if (postIdx !== null) tablet.showPost(tablet.posts[postIdx]?.id); },
    showLegend: () => legend.show(camera, 0),
    clickPanel: (name, u, v) => ({ menu, tablet: tabletPanel, legend }[name])?.click(u, v),
    scrollTablet: (px) => tabletPanel.scrollBy(px),
    hideUI: () => { menu.close(); tabletPanel.visible = false; tabletPanel.group.visible = false; legend.hide(); },
  } : null,
  inspectOrnament: (on) => trees.setInspecting(on),
  setLightMode: (i) => { const m = hall.setLightMode(i); btnLights.textContent = `Lights: ${m.name.split(' ')[0]}`; },
  setAct: (i) => drones.setAct(i, true),
  startTour: () => tour.start(),
  getStats: () => ({
    fps: currentFps,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    pointLights: pointLightCount,
    startupMs,
    quality: highQuality ? 'High' : 'Balanced',
  }),
};
