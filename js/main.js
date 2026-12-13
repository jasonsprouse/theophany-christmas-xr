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

const params = new URLSearchParams(location.search);

// ---------- Renderer, Environment Reflections & Desktop Bloom ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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

// Desktop post-processing pipeline (auto-bypassed in WebXR stereo for silky 72-90 fps!)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.42, 0.92);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

let highQuality = params.get('quality') !== 'balanced';

// ---------- Build World Modules ----------
const loader = new THREE.TextureLoader();
const tex = createTextures(loader);
const interactables = [];
const colliders = [];

const audio = new CathedralAudio();
const drones = new DroneShow(scene);
const courtyard = buildCourtyard(scene, tex, { interactables, colliders });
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
const crosshairEl = document.getElementById('crosshair');
const toolbarEl = document.getElementById('toolbar');
const btnTour = document.getElementById('btn-tour');
const btnLights = document.getElementById('btn-lights');
const btnQuality = document.getElementById('btn-quality');
const btnMute = document.getElementById('btn-mute');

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
    isInspecting: () => trees.isInspecting(),
    rotateInspector: (delta) => trees.rotateInspector(delta),
    onManualInput: () => { if (tour.active) tour.stop(); },
    onEscape: () => {
      if (trees.isInspecting()) trees.setInspecting(false);
      else if (tour.active) tour.stop();
      else if (controls.seated) controls.standUp();
    },
    onInteract: (obj) => {
      const d = obj.userData;
      if (d.kind === 'ornament') {
        trees.setInspecting(true);
        lux.say('ornament');
      } else if (d.kind === 'medallion') {
        lux.say(d.text);
      } else if (d.kind === 'centerpiece') {
        const m = hall.cycleLightMode();
        btnLights.textContent = `Lights: ${m.name.split(' ')[0]}`;
        lux.say(`Illumination shifted to ${m.name}.`);
      } else if (d.kind === 'bench') {
        controls.sitAtBench(d.seatPos, d.lookYaw, d.lookPitch);
        if (!drones.launched) drones.triggerLaunch(0);
        lux.say('Seated at the courtyard fountain. Enjoy the drone show overhead, or press W to stand up.');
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
    nextAct: () => {
      drones.nextAct();
    },
    relaunchDrones: () => {
      audio.ringBell(0.75, 0.22);
      drones.triggerLaunch(0);
    },
    onXRStart: () => {
      hall.setShadowsEnabled(false);
      begin(false);
    },
    onXREnd: () => {
      hall.setShadowsEnabled(highQuality);
      lux.hideCaption();
    },
  },
});

function applyQuality(high) {
  highQuality = high;
  renderer.shadowMap.enabled = high;
  hall.setShadowsEnabled(high);
  btnQuality.textContent = high ? 'Quality: High' : 'Quality: Balanced';
}
applyQuality(highQuality);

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
document.getElementById('enter-tour').addEventListener('click', () => {
  begin(true);
});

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
document.getElementById('btn-act').addEventListener('click', () => {
  drones.nextAct();
});
btnQuality.addEventListener('click', () => applyQuality(!highQuality));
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
  // Auto-start tour once user enters (or immediately if enter=1)
  if (params.get('enter') === '1') begin(true);
} else if (params.get('enter') === '1') {
  begin(false);
}

// ---------- Main Animation Loop ----------
const clock = new THREE.Clock();
const headPos = new THREE.Vector3();
const headQuat = new THREE.Quaternion();
const headEuler = new THREE.Euler();
const moodColA = new THREE.Color();
const moodColB = new THREE.Color();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  const audioEnergy = audio.getEnergy();

  if (started) {
    if (tour.active) {
      tour.update(dt, rig, (y, p) => controls.setAngles(y, p));
    }
    controls.update(dt, tour.active);
  }

  const frameState = {
    audioEnergy,
    playerPos: rig.position,
    hovered: controls.hovered,
  };

  for (const u of hall.updaters) u(dt, t, frameState);
  for (const u of trees.updaters) u(dt, t, frameState);
  for (const u of courtyard.updaters) u(dt, t, frameState);
  drones.update(dt, t, audioEnergy);

  // Sync courtyard fountain lighting & central jet pulse to active drone formation
  const act = drones.currentAct;
  if (act && act.fountain) {
    moodColA.setHex(act.fountain[0]);
    moodColB.setHex(act.fountain[1]);
    const crescendo = drones.launched ? (0.4 + audioEnergy * 0.8) : 0;
    courtyard.setMoodColors(moodColA, moodColB, crescendo);
  }

  // Update Lux companion
  camera.getWorldPosition(headPos);
  const headYaw = renderer.xr.isPresenting
    ? headEuler.setFromQuaternion(renderer.xr.getCamera().getWorldQuaternion(headQuat), 'YXZ').y
    : controls.yaw;
  lux.update(dt, t, headPos, headYaw, audioEnergy);

  if (started) {
    // Auto station narration in free-roam
    if (!tour.active && !trees.isInspecting()) {
      const s = nearestStation(rig.position);
      if (s && !lux.visited.has(s)) lux.say(s);
    }

    // Spatial acoustic crossfade between cathedral hall and winter courtyard
    const outside = THREE.MathUtils.clamp((DOOR.z - rig.position.z) / 7.5, 0, 1);
    const distFountain = Math.hypot(rig.position.x - FOUNTAIN.x, rig.position.z - FOUNTAIN.z);
    audio.updateSpatial(outside, hall.getDoorOpenAmount(), distFountain);

    // Top-left status HUD
    if (trees.isInspecting()) {
      hudEl.textContent = 'Inspecting Etched Crystal Ornament · Arrows to turn · Click or Esc to close';
    } else if (rig.position.z < DOOR.z + 0.5) {
      hudEl.textContent = `Act ${drones.idx + 1}/${drones.actCount} · ${drones.currentName}`;
    } else if (tour.active) {
      hudEl.textContent = 'Guided Tour Active · Press W or Esc for Free Roam';
    } else {
      hudEl.textContent = `The Physics of Theophany · ${hall.getLightMode().name}`;
    }

    // Center hover hint pill
    if (controls.hovered && !trees.isInspecting() && !tour.active) {
      hintEl.textContent = `Click · ${controls.hovered.userData.title}`;
      hintEl.classList.add('show');
      crosshairEl.classList.add('hover');
    } else {
      hintEl.classList.remove('show');
      crosshairEl.classList.remove('hover');
    }
  }

  // Render: desktop selective bloom when High quality, direct WebXR stereo when presenting
  if (renderer.xr.isPresenting || !highQuality) {
    renderer.render(scene, camera);
  } else {
    composer.render();
  }
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloomPass.setSize(innerWidth, innerHeight);
});

window.__EXHIBIT__ = {
  inspectOrnament: (on) => trees.setInspecting(on),
  setLightMode: (i) => { const m = hall.setLightMode(i); btnLights.textContent = `Lights: ${m.name.split(' ')[0]}`; },
  setAct: (i) => drones.setAct(i, true),
  startTour: () => tour.start(),
};
