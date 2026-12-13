import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { buildWorld, HALL, DOOR, YARD, FOUNTAIN } from './world.js';
import { DroneShow, glowSprite } from './drones.js';
import { Hymn } from './hymn.js';

// ---------- Renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 900);
const rig = new THREE.Group(); // player body; camera is the head
rig.add(camera);
scene.add(rig);
rig.position.set(0, 0, 7.5);
camera.position.y = 1.65;

const loader = new THREE.TextureLoader();
const { updaters, stations, colliders } = buildWorld(scene, loader);
const drones = new DroneShow(scene);
const img = new Image();
img.onload = () => drones.addImageFormation('The Theophany Figure', img);
img.src = 'assets/theophany-lineart.jpg';

const hymn = new Hymn();

// ---------- AI Docent "Lux" ----------
const lux = new THREE.Group();
const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 3), new THREE.MeshBasicMaterial({ color: 0xfff1c8 }));
const halo = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.006, 8, 48), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending }));
const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: 0xffe6b0, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
aura.scale.setScalar(0.45);
lux.add(aura);
const halo2 = halo.clone(); halo2.rotation.x = Math.PI / 2;
lux.add(core, halo, halo2);
const luxLight = new THREE.PointLight(0xfff1c8, 2, 4); lux.add(luxLight);
lux.position.set(1.2, 1.7, 5.5);
scene.add(lux);

const SCRIPT = {
  welcome: "Welcome to The Physics of Theophany, a Christmas exhibit. I'm Lux, your guide. Walk toward the glass pillar at the center of the hall. Later, step out the far door to the fountain courtyard for the drone show.",
  exhibit: "This glass pane holds a line-art tracing of The Miracles of the Holy Spirit, photographs taken through the curved acrylic of the Dallas World Aquarium in December 2005. The plaque reads eleven eleven, The Physics of Theophany, Miracles of the Holy Spirit, Divine Providence. The ribbons of light around it echo the flowing lines in the original etching.",
  trees: "The trees along the perimeter are hung with diamond-shaped glass ornaments etched with the same theophany figure, along with warm white lights, red and gold baubles, and a star on each crown.",
  door: "Through this doorway is the fountain courtyard. Look up when you step outside. The drone show is flying over the courtyard.",
  fountain: "You're at the courtyard fountain. Overhead, the drones trace the Star of Bethlehem, a Christmas tree, a Templar cross, the number eleven eleven, the theophany figure itself, a glass ornament, and Noël. Merry Christmas.",
};
const visited = new Set();
const captionEl = document.getElementById('caption');
let voice = null;
const pickVoice = () => {
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => /en-(US|GB)/.test(v.lang) && /Google|Natural|Samantha|Daniel/.test(v.name)) || vs.find((v) => v.lang.startsWith('en')) || null;
};
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

// VR caption panel (follows the head)
const capCanvas = document.createElement('canvas'); capCanvas.width = 1024; capCanvas.height = 256;
const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.SRGBColorSpace;
const capPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: capTex, transparent: true, depthTest: false }));
capPanel.position.set(0, -0.32, -1.1); capPanel.renderOrder = 999; capPanel.visible = false;
camera.add(capPanel);
function drawVRCaption(text) {
  const g = capCanvas.getContext('2d');
  g.clearRect(0, 0, 1024, 256);
  g.fillStyle = 'rgba(10,8,6,0.78)'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#f3e3bd'; g.font = '30px Georgia, serif';
  const words = text.split(' '); let line = '', y = 44;
  for (const w of words) {
    if (g.measureText(line + w).width > 960) { g.fillText(line, 32, y); line = ''; y += 38; }
    line += w + ' ';
  }
  g.fillText(line, 32, y);
  capTex.needsUpdate = true;
}

let captionTimer = null;
function say(key) {
  const text = SCRIPT[key];
  captionEl.textContent = 'Lux: ' + text;
  captionEl.classList.add('show');
  drawVRCaption('Lux: ' + text);
  capPanel.visible = renderer.xr.isPresenting;
  clearTimeout(captionTimer);
  const hide = () => { captionEl.classList.remove('show'); capPanel.visible = false; hymn.duck(false); };
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.rate = 0.95; u.pitch = 1.0;
    u.onend = () => { captionTimer = setTimeout(hide, 1500); };
    hymn.duck(true);
    speechSynthesis.speak(u);
  }
  captionTimer = setTimeout(hide, 4000 + text.length * 70);
}

function nearestStation(p) {
  const list = [
    ['exhibit', stations.exhibit, 6.5],
    ['door', stations.door, 3.5],
    ['fountain', stations.fountain, 10],
    ...stations.trees.map((t) => ['trees', t, 3.2]),
  ];
  let best = null, bd = Infinity;
  for (const [k, pos, r] of list) {
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d < r && d < bd) { bd = d; best = k; }
  }
  return best;
}

// ---------- Input ----------
const keys = {};
let yaw = 0, pitch = 0;
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyH') { const s = nearestStation(rig.position); say(s || 'welcome'); }
  if (e.code === 'KeyM') hymn.ctx && (hymn.ctx.state === 'running' ? hymn.ctx.suspend() : hymn.ctx.resume());
  if (e.code === 'KeyF') teleport(FOUNTAIN.x, FOUNTAIN.z + 9, 0, 0.22);
  if (e.code === 'KeyE') teleport(0, 7.5, 0);
});
addEventListener('keyup', (e) => (keys[e.code] = false));

const canvas = renderer.domElement;
function lockPointer() {
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* not available (e.g. embedded view) */ }
}
canvas.addEventListener('click', () => { if (started && !isTouch) lockPointer(); });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  yaw -= e.movementX * 0.0022;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -1.4, 1.4);
});

// touch: drag to look, hold the walk button to move forward
const isTouch = matchMedia('(pointer: coarse)').matches;
let touchWalk = false, lastTouch = null;
canvas.addEventListener('touchstart', (e) => { lastTouch = e.touches[0]; }, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  const t = e.touches[0];
  if (lastTouch) { yaw -= (t.clientX - lastTouch.clientX) * 0.005; pitch = THREE.MathUtils.clamp(pitch - (t.clientY - lastTouch.clientY) * 0.005, -1.4, 1.4); }
  lastTouch = t;
}, { passive: true });
const walkBtn = document.getElementById('walk');
if (isTouch) walkBtn.style.display = 'block';
walkBtn.addEventListener('touchstart', (e) => { e.preventDefault(); touchWalk = true; });
walkBtn.addEventListener('touchend', () => (touchWalk = false));

function teleport(x, z, ry, p = 0) {
  rig.position.set(x, 0, z); yaw = ry; pitch = p;
}

// VR controllers
const ctrlFactory = new XRControllerModelFactory();
for (let i = 0; i < 2; i++) {
  const grip = renderer.xr.getControllerGrip(i);
  grip.add(ctrlFactory.createControllerModel(grip));
  rig.add(grip);
  const ctrl = renderer.xr.getController(i);
  ctrl.addEventListener('selectstart', () => { const s = nearestStation(rig.position); say(s || 'welcome'); });
  rig.add(ctrl);
}
let snapReady = true;
renderer.xr.addEventListener('sessionstart', () => { camera.position.y = 0; begin(); });
renderer.xr.addEventListener('sessionend', () => { camera.position.y = 1.65; capPanel.visible = false; });

// ---------- Movement & collision ----------
const LIM_IN = { minX: HALL.minX + 0.5, maxX: HALL.maxX - 0.5, maxZ: HALL.maxZ - 0.5 };
const DOOR_LIM = DOOR.halfW - 0.35;
function resolve(oldP, p) {
  const band = 0.5;
  const inHall = (z) => z > DOOR.z + band;
  const inYard = (z) => z < DOOR.z - band;
  // crossing into the wall thickness only allowed through the doorway
  if (!inHall(p.z) && inHall(oldP.z) && Math.abs(p.x) > DOOR_LIM) p.z = oldP.z;
  if (!inYard(p.z) && inYard(oldP.z) && Math.abs(p.x) > DOOR_LIM) p.z = oldP.z;
  if (inHall(p.z)) {
    p.x = THREE.MathUtils.clamp(p.x, LIM_IN.minX, LIM_IN.maxX);
    p.z = Math.min(p.z, LIM_IN.maxZ);
  } else if (inYard(p.z)) {
    p.x = THREE.MathUtils.clamp(p.x, YARD.minX + 0.7, YARD.maxX - 0.7);
    p.z = Math.max(p.z, YARD.minZ + 0.7);
  } else {
    p.x = THREE.MathUtils.clamp(p.x, -DOOR_LIM, DOOR_LIM);
  }
  for (const c of colliders) {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
    if (d < c.r && d > 1e-4) { p.x = c.x + (dx / d) * c.r; p.z = c.z + (dz / d) * c.r; }
  }
}

const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
const oldP = new THREE.Vector3();
function updateMovement(dt) {
  move.set(0, 0, 0);
  let headYaw = yaw;
  if (renderer.xr.isPresenting) {
    const xrCam = renderer.xr.getCamera();
    const e = new THREE.Euler().setFromQuaternion(xrCam.getWorldQuaternion(new THREE.Quaternion()), 'YXZ');
    headYaw = e.y;
    const session = renderer.xr.getSession();
    for (const src of session.inputSources) {
      const gp = src.gamepad; if (!gp) continue;
      const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0], gp.axes[1]];
      if (src.handedness === 'left') { move.x += ax[0]; move.z += ax[1]; }
      if (src.handedness === 'right') {
        if (Math.abs(ax[0]) > 0.7 && snapReady) { rotateRigAroundHead(-Math.sign(ax[0]) * Math.PI / 6); snapReady = false; }
        if (Math.abs(ax[0]) < 0.3) snapReady = true;
      }
    }
    if (Math.abs(move.x) < 0.15) move.x = 0;
    if (Math.abs(move.z) < 0.15) move.z = 0;
  } else {
    if (keys.KeyW || keys.ArrowUp || touchWalk) move.z -= 1;
    if (keys.KeyS || keys.ArrowDown) move.z += 1;
    if (keys.KeyA || keys.ArrowLeft) move.x -= 1;
    if (keys.KeyD || keys.ArrowRight) move.x += 1;
    camera.rotation.set(pitch, 0, 0, 'YXZ');
    rig.rotation.y = yaw;
  }
  if (move.lengthSq() > 1) move.normalize();
  const speed = (keys.ShiftLeft || keys.ShiftRight ? 5.5 : 2.6) * dt;
  fwd.set(-Math.sin(headYaw), 0, -Math.cos(headYaw));
  right.set(-fwd.z, 0, fwd.x);
  oldP.copy(rig.position);
  rig.position.addScaledVector(fwd, -move.z * speed).addScaledVector(right, move.x * speed);
  resolve(oldP, rig.position);
}
function rotateRigAroundHead(angle) {
  const head = new THREE.Vector3(); renderer.xr.getCamera().getWorldPosition(head);
  rig.position.sub(head).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).add(head);
  rig.rotation.y += angle;
}

// ---------- Start overlay ----------
let started = false;
const overlay = document.getElementById('overlay');
function begin() {
  if (started) return;
  started = true;
  overlay.classList.add('hidden');
  hymn.start();
  setTimeout(() => { visited.add('welcome'); say('welcome'); }, 1200);
}
document.getElementById('enter').addEventListener('click', () => { begin(); if (!isTouch) lockPointer(); });

// ---------- Loop ----------
const clock = new THREE.Clock();
const hud = document.getElementById('hud');
const headPos = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  if (started) updateMovement(dt);
  for (const u of updaters) u(dt, t);
  drones.update(dt, t);

  // Lux floats ahead of the visitor, off to the left
  camera.getWorldPosition(headPos);
  const ry = renderer.xr.isPresenting ? new THREE.Euler().setFromQuaternion(renderer.xr.getCamera().getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y : yaw;
  const target = new THREE.Vector3(headPos.x - Math.sin(ry) * 1.8 - Math.cos(ry) * 1.1, headPos.y + 0.25 + Math.sin(t * 1.5) * 0.06, headPos.z - Math.cos(ry) * 1.8 + Math.sin(ry) * 1.1);
  lux.position.lerp(target, 1 - Math.exp(-dt * 1.5));
  halo.rotation.y = t * 1.2; halo2.rotation.z = t * 0.9;
  core.scale.setScalar(1 + 0.08 * Math.sin(t * 3));

  if (started) {
    const s = nearestStation(rig.position);
    if (s && !visited.has(s)) { visited.add(s); say(s); }
    // hymn muffles as you walk out into the courtyard
    const outside = THREE.MathUtils.clamp((DOOR.z - rig.position.z) / 8, 0, 1);
    hymn.setOutside(outside);
    hud.textContent = rig.position.z < DOOR.z ? `Drone formation: ${drones.currentName}` : '';
  }
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// Deep links for previews: ?spawn=fountain | ?spawn=door
const sp = new URLSearchParams(location.search).get('spawn');
if (sp === 'fountain') teleport(0, FOUNTAIN.z + 9, 0, 0.22);
if (sp === 'door') teleport(0, DOOR.z + 3, 0);
if (sp === 'tree') teleport(-7.2, 4.25, Math.PI / 2, -0.05);
