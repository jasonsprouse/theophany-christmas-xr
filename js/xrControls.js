import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { HALL, DOOR } from './hall.js';
import { YARD } from './courtyard.js';
import { XRInputRouter, DEFAULT_SETTINGS, clampSettings } from './xrInput.js';
import { uvToScreen } from './layout.js';

const SETTINGS_KEY = 'theophany-xr-settings';

export class XRControlRig {
  constructor({ renderer, scene, camera, rig, interactables, colliders, actions }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.rig = rig;
    this.interactables = interactables;
    this.colliders = colliders;
    this.actions = actions;

    this.keys = {};
    this.yaw = 0;
    this.pitch = 0;
    this.seated = false;
    this.eyeHeight = 1.65;
    this.hovered = null;
    this.isTouch = matchMedia('(pointer: coarse)').matches;
    this.touchWalk = false;
    this._dragging = false;
    this._lastPtr = null;
    this._teleportTarget = new THREE.Vector3();

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2(0, 0);
    this._tempMat = new THREE.Matrix4();
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._move = new THREE.Vector3();
    this._oldP = new THREE.Vector3();
    this._headPos = new THREE.Vector3();
    this._headQuat = new THREE.Quaternion();
    this._headEuler = new THREE.Euler();
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this._arcOrigin = new THREE.Vector3();
    this._arcVel = new THREE.Vector3();
    this._arcPt = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this._hoverFrame = 0;
    this._wristButtons = [];

    // panels (Theophany Menu, Browser tablet, legend) register here: { group, screen, visible, hover(u,v), click(u,v), scrollBy? }
    this.panels = new Map();
    this._deskPanelHit = null;

    // comfort + settings
    this.settings = this._loadSettings();
    this.router = new XRInputRouter(this.settings);
    this._vrHit = { left: null, right: null };
    this._lastHoverId = { left: null, right: null };
    this._rayOnTablet = false;
    this._grab = null;
    this._vig = 0;
    this._fade = 0; this._fadeTarget = 0; this._fadeDone = null;

    this._setupDesktopAndTouch();
    this._setupWebXR();
    this._buildComfortOverlays();
  }

  // ---------------- settings ----------------
  _loadSettings() {
    try { return clampSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch { return clampSettings({}); }
  }
  getSettings() { return { ...this.settings }; }
  setSetting(key, value) {
    this.settings = clampSettings({ ...this.settings, [key]: value });
    this.router.setSettings(this.settings);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* private mode */ }
    return this.settings;
  }
  cycleSetting(key) {
    if (key === 'locomotion') return this.setSetting('locomotion', this.settings.locomotion === 'smooth' ? 'teleport' : 'smooth');
    if (key === 'turn') return this.setSetting('turn', this.settings.turn === 'snap' ? 'smooth' : 'snap');
    if (key === 'vignette') return this.setSetting('vignette', !this.settings.vignette);
    return this.settings;
  }

  // ---------------- panels ----------------
  registerPanel(name, panel) {
    panel.screen.userData.panelRef = panel;
    panel.name = name;
    this.panels.set(name, panel);
  }

  _pick(raycaster, maxDist = 12) {
    const targets = [];
    for (const p of this.panels.values()) if (p.visible) targets.push(p.screen);
    targets.push(...this._wristButtons, ...this.interactables);
    const hits = raycaster.intersectObjects(targets, false);
    const h = hits.find((x) => x.distance < maxDist);
    if (!h) return null;
    return { object: h.object, distance: h.distance, point: h.point, uv: h.uv, panel: h.object.userData.panelRef || null };
  }

  // ---------------- desktop / touch ----------------
  _setupDesktopAndTouch() {
    const canvas = this.renderer.domElement;

    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      this.keys[e.code] = true;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.actions.onManualInput();
        if (this.seated) this.standUp();
      }
      if (e.code === 'Tab') { e.preventDefault(); this.actions.toggleMenu && this.actions.toggleMenu(); }
      if (e.code === 'Escape') this.actions.onEscape();
      if (e.code === 'KeyH') this.actions.askLux();
      if (e.code === 'KeyN') this.actions.toggleNarration && this.actions.toggleNarration();
      if (e.code === 'KeyM') this.actions.toggleMute();
      if (e.code === 'KeyT') this.actions.toggleTour();
      if (e.code === 'KeyL') this.actions.cycleLights();
      if (e.code === 'KeyF') this.actions.goFountain();
      if (e.code === 'KeyE') this.actions.goEntrance();
      if (e.code === 'KeyP') this.actions.togglePerf && this.actions.togglePerf();
      if (e.code === 'Space' && this.rig.position.z < DOOR.z + 2) {
        e.preventDefault();
        this.actions.relaunchDrones();
      }
      if (/^Digit[1-8]$/.test(e.code)) {
        this.actions.selectAct(Number(e.code.slice(-1)) - 1);
      }
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    const lockPointer = () => {
      try {
        const p = canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      } catch (_) { /* embedded fallback uses drag-look */ }
    };
    this.lockPointer = lockPointer;

    // Mouse wheel scrolls the Browser tablet when the pointer is on it
    canvas.addEventListener('wheel', (e) => {
      const hit = this._deskPanelHit;
      if (hit && hit.panel && hit.panel.scrollBy) { hit.panel.scrollBy(e.deltaY * 1.4); e.preventDefault(); }
    }, { passive: false });

    // Click: interact with a panel / hovered object, or capture pointer lock
    let downPos = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.actions.isStarted()) return;
      downPos = { x: e.clientX, y: e.clientY };
      if (!this.isTouch && document.pointerLockElement !== canvas) {
        this._dragging = true;
        this._lastPtr = { x: e.clientX, y: e.clientY };
      }
    });

    addEventListener('pointermove', (e) => {
      if (document.pointerLockElement === canvas) {
        this.yaw -= e.movementX * 0.0021;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0021, -1.38, 1.38);
        this.pointerNDC.set(0, 0);
        return;
      }
      this.pointerNDC.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      if (this._dragging && this._lastPtr) {
        // dragging over a panel scrolls it instead of turning the camera
        const hit = this._deskPanelHit;
        const dx = e.clientX - this._lastPtr.x;
        const dy = e.clientY - this._lastPtr.y;
        if (hit && hit.panel && hit.panel.scrollBy) {
          hit.panel.scrollBy(-dy * 2.2);
        } else {
          this.yaw -= dx * 0.0042;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042, -1.38, 1.38);
        }
        this._lastPtr = { x: e.clientX, y: e.clientY };
      }
    });

    addEventListener('pointerup', (e) => {
      this._dragging = false;
      this._lastPtr = null;
      if (!downPos || !this.actions.isStarted()) return;
      const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      downPos = null;
      if (moved < 6) {
        if (this.actions.isInspecting()) {
          this.actions.onEscape();
          return;
        }
        const ph = this._deskPanelHit;
        if (ph && ph.panel) {
          const { u, v } = uvToScreen(ph.uv);
          ph.panel.click(u, v);
          return;
        }
        if (this.hovered) {
          this.actions.onInteract(this.hovered);
          return;
        }
        if (!this.isTouch && document.pointerLockElement !== canvas) lockPointer();
      }
    });

    // Touch walk button
    const walkBtn = document.getElementById('walk');
    if (this.isTouch && walkBtn) {
      walkBtn.style.display = 'block';
      walkBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.touchWalk = true; this.actions.onManualInput(); });
      walkBtn.addEventListener('touchend', () => { this.touchWalk = false; });
    }
  }

  // ---------------- WebXR ----------------
  _setupWebXR() {
    const factory = new XRControllerModelFactory();

    const ringGeo = new THREE.RingGeometry(0.24, 0.36, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.teleportRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4cf7c, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.teleportRing.visible = false;
    this.scene.add(this.teleportRing);

    const arcPts = Array.from({ length: 24 }, () => new THREE.Vector3());
    this.teleportArc = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(arcPts),
      new THREE.LineBasicMaterial({ color: 0xf4cf7c, transparent: true, opacity: 0.8 })
    );
    this.teleportArc.visible = false;
    this.scene.add(this.teleportArc);

    // laser hit dot (one per controller)
    const dotGeo = new THREE.RingGeometry(0.008, 0.016, 24);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.95, depthTest: false });

    this.controllers = [];
    for (let i = 0; i < 2; i++) {
      const grip = this.renderer.xr.getControllerGrip(i);
      grip.add(factory.createControllerModel(grip));
      this.rig.add(grip);

      const ctrl = this.renderer.xr.getController(i);
      const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -6)]);
      const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xf6dca0, transparent: true, opacity: 0.55 }));
      ctrl.add(ray);
      ctrl.userData.ray = ray;
      const dot = new THREE.Mesh(dotGeo, dotMat.clone());
      dot.visible = false; dot.renderOrder = 999;
      this.scene.add(dot);
      ctrl.userData.dot = dot;

      ctrl.addEventListener('connected', (ev) => {
        ctrl.userData.handedness = ev.data.handedness;
        if (ev.data.handedness === 'left' && !grip.userData.hasDeck) {
          grip.userData.hasDeck = true;
          this._buildWristDeck(grip);
        }
      });

      ctrl.addEventListener('selectstart', () => this._onVRSelect(ctrl));
      ctrl.addEventListener('squeezestart', () => this._onGrabStart(ctrl));
      ctrl.addEventListener('squeezeend', () => this._onGrabEnd(ctrl));

      this.rig.add(ctrl);
      this.controllers.push(ctrl);
    }

    this.renderer.xr.addEventListener('sessionstart', () => {
      this.camera.position.y = 0;
      this.actions.onXRStart();
    });
    this.renderer.xr.addEventListener('sessionend', () => {
      this.camera.position.y = this.eyeHeight;
      this._vig = 0; this._fade = 0; this._fadeTarget = 0;
      this._vigMesh.visible = false; this._fadeMesh.visible = false;
      this.actions.onXREnd();
    });
  }

  // Head-locked comfort overlays: movement vignette + blink fade (DOM can't be drawn in immersive mode)
  _buildComfortOverlays() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 40, 128, 128, 128);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    this._vigMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false })
    );
    this._vigMesh.position.set(0, 0, -0.45);
    this._vigMesh.renderOrder = 998; this._vigMesh.visible = false;
    this.camera.add(this._vigMesh);

    this._fadeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3, 3),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false })
    );
    this._fadeMesh.position.set(0, 0, -0.3);
    this._fadeMesh.renderOrder = 1000; this._fadeMesh.visible = false;
    this.camera.add(this._fadeMesh);
  }

  /** Fade to black, run fn at full black, fade back in (blink teleport). */
  blink(fn) {
    if (!this.renderer.xr.isPresenting) { fn(); return; }
    this._fadeTarget = 1;
    this._fadeDone = () => { fn(); this._fadeTarget = 0; };
  }

  _buildWristDeck(grip) {
    // Slimmed left-wrist deck: one big Theophany Menu button + Mute (the full command set lives in the Theophany Menu)
    const deck = new THREE.Group();
    deck.position.set(0, 0.075, -0.03);
    deck.rotation.x = -Math.PI / 4.2;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.07, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x0e1626, roughness: 0.3, metalness: 0.5, transparent: true, opacity: 0.9 })
    );
    deck.add(frame);
    deck.add(new THREE.LineSegments(new THREE.EdgesGeometry(frame.geometry), new THREE.LineBasicMaterial({ color: 0xbfe6ff })));

    const defs = [['\u2630  THEOPHANY MENU', 'menu', 0x9fd8ff, 0.108], ['MUTE', 'mute', 0xc9a070, 0.046]];
    let x = -0.085 + 0.006;
    defs.forEach(([label, cmd, hex, w]) => {
      const c = document.createElement('canvas'); c.width = Math.round(w * 2400); c.height = 176;
      const g = c.getContext('2d');
      g.fillStyle = '#0d1a30'; g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = '#' + hex.toString(16).padStart(6, '0'); g.lineWidth = 8; g.strokeRect(5, 5, c.width - 10, c.height - 10);
      g.fillStyle = '#eaf4ff'; g.font = `bold ${cmd === 'menu' ? 46 : 40}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, c.width / 2, c.height / 2);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const btn = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.01), new THREE.MeshBasicMaterial({ map: tex }));
      btn.position.set(x + w / 2, 0, 0.007);
      btn.userData = { kind: 'wrist', cmd, title: label };
      deck.add(btn);
      this._wristButtons.push(btn);
      x += w + 0.006;
    });
    grip.add(deck);
  }

  _handOf(ctrl) { return ctrl.userData.handedness || (ctrl === this.controllers[0] ? 'left' : 'right'); }
  _ctrlOf(hand) { return this.controllers.find((c) => this._handOf(c) === hand) || null; }

  _pulse(hand, strength = 0.3, ms = 25) {
    if (!this.settings.haptics) return;
    const session = this.renderer.xr.getSession && this.renderer.xr.getSession();
    if (!session) return;
    for (const src of session.inputSources) {
      if (src.handedness !== hand || !src.gamepad) continue;
      const gp = src.gamepad;
      try {
        if (gp.hapticActuators && gp.hapticActuators[0] && gp.hapticActuators[0].pulse) gp.hapticActuators[0].pulse(strength, ms);
        else if (gp.vibrationActuator && gp.vibrationActuator.playEffect) {
          gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength });
        }
      } catch (_) { /* haptics are best-effort */ }
    }
  }

  _rayFrom(ctrl) {
    this._tempMat.identity().extractRotation(ctrl.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this._tempMat);
  }

  _onVRSelect(ctrl) {
    const hand = this._handOf(ctrl);
    if (this.actions.isInspecting()) { this.actions.onEscape(); return; }
    const hit = this._vrHit[hand];
    if (!hit) return;                                  // clicking empty space does nothing
    if (hit.panel) {
      const { u, v } = uvToScreen(hit.uv);
      hit.panel.click(u, v);
      this._pulse(hand, 0.5, 35);
    } else if (hit.object.userData.kind === 'wrist') {
      this._runWristCmd(hit.object.userData.cmd);
      this._pulse(hand, 0.5, 35);
    } else {
      this.actions.onInteract(hit.object);
      this._pulse(hand, 0.45, 30);
    }
  }

  _runWristCmd(cmd) {
    if (cmd === 'menu') this.actions.toggleMenu && this.actions.toggleMenu();
    if (cmd === 'mute') this.actions.toggleMute();
  }

  // grip = grab: hold a panel and move it; release leaves it where you put it
  _onGrabStart(ctrl) {
    const hand = this._handOf(ctrl);
    let target = null;
    const hit = this._vrHit[hand];
    if (hit && hit.panel && hit.distance < 6) target = hit.panel;
    if (!target) {
      const cp = new THREE.Vector3().setFromMatrixPosition(ctrl.matrixWorld);
      let best = 0.55;
      for (const p of this.panels.values()) {
        if (!p.visible || p.fixed) continue;
        const d = cp.distanceTo(p.group.getWorldPosition(new THREE.Vector3()));
        if (d < best) { best = d; target = p; }
      }
    }
    if (target && !target.fixed) {
      this._grab = { panel: target, ctrl };
      ctrl.attach(target.group);
      this._pulse(hand, 0.35, 30);
    }
  }
  _onGrabEnd(ctrl) {
    if (this._grab && this._grab.ctrl === ctrl) {
      this.scene.attach(this._grab.panel.group);
      this._grab = null;
    }
  }

  teleport(x, z, ry = this.yaw, p = this.pitch) {
    this.seated = false;
    this.eyeHeight = 1.65;
    if (this.renderer.xr.isPresenting) {
      // place the HEAD (not the play-space origin) at the target
      this.renderer.xr.getCamera().getWorldPosition(this._headPos);
      const offX = this._headPos.x - this.rig.position.x, offZ = this._headPos.z - this.rig.position.z;
      this.rig.position.set(x - offX, 0, z - offZ);
      return;
    }
    this.rig.position.set(x, 0, z);
    this.yaw = ry;
    this.pitch = p;
    this.camera.position.y = this.eyeHeight;
    this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
    this.rig.rotation.y = this.yaw;
  }

  /** Face a world point (XR: rotate play-space around the head; desktop: set yaw). */
  faceTowards(tx, tz) {
    if (this.renderer.xr.isPresenting) {
      this.renderer.xr.getCamera().getWorldPosition(this._headPos);
      this._headEuler.setFromQuaternion(this.renderer.xr.getCamera().getWorldQuaternion(this._headQuat), 'YXZ');
      const desired = Math.atan2(-(tx - this._headPos.x), -(tz - this._headPos.z));
      this._rotateRigAroundHead(desired - this._headEuler.y);
    } else {
      this.yaw = Math.atan2(-(tx - this.rig.position.x), -(tz - this.rig.position.z));
    }
  }

  sitAtBench(seatPos, lookYaw, lookPitch) {
    this.actions.onManualInput();
    this.seated = true;
    this.eyeHeight = 1.18;
    this.rig.position.set(seatPos.x, 0, seatPos.z);
    this.yaw = lookYaw;
    this.pitch = lookPitch;
  }

  standUp() {
    this.seated = false;
    this.eyeHeight = 1.65;
  }

  setAngles(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = pitch;
    if (!this.renderer.xr.isPresenting) {
      this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
      this.rig.rotation.y = this.yaw;
    }
  }

  _resolveCollision(oldP, p) {
    const band = 0.55;
    const doorLim = DOOR.halfW - 0.35;
    const inHall = (z) => z > DOOR.z + band;
    const inYard = (z) => z < DOOR.z - band;

    if (!inHall(p.z) && inHall(oldP.z) && Math.abs(p.x) > doorLim) p.z = oldP.z;
    if (!inYard(p.z) && inYard(oldP.z) && Math.abs(p.x) > doorLim) p.z = oldP.z;

    if (inHall(p.z)) {
      p.x = THREE.MathUtils.clamp(p.x, HALL.minX + 0.55, HALL.maxX - 0.55);
      p.z = Math.min(p.z, HALL.maxZ - 0.55);
    } else if (inYard(p.z)) {
      p.x = THREE.MathUtils.clamp(p.x, YARD.minX + 0.75, YARD.maxX - 0.75);
      p.z = Math.max(p.z, YARD.minZ + 0.75);
    } else {
      p.x = THREE.MathUtils.clamp(p.x, -doorLim, doorLim);
    }

    for (const c of this.colliders) {
      const dx = p.x - c.x, dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < c.r && d > 1e-4) {
        p.x = c.x + (dx / d) * c.r;
        p.z = c.z + (dz / d) * c.r;
      }
    }
  }

  _rotateRigAroundHead(angle) {
    this.renderer.xr.getCamera().getWorldPosition(this._headPos);
    this.rig.position.sub(this._headPos).applyAxisAngle(this._upAxis, angle).add(this._headPos);
    this.rig.rotation.y += angle;
  }

  // ---------------- per-frame ----------------
  /** VR: laser dots, panel hover, haptic ticks, and which panel the rays are on. */
  _vrHover() {
    this._rayOnTablet = false;
    const panelsHit = new Set();
    for (const ctrl of this.controllers) {
      const hand = this._handOf(ctrl);
      this._rayFrom(ctrl);
      const hit = this._pick(this.raycaster, 12);
      this._vrHit[hand] = hit;
      const ray = ctrl.userData.ray, dot = ctrl.userData.dot;
      if (hit) {
        ray.scale.z = Math.max(0.02, hit.distance / 6);
        dot.visible = true;
        dot.position.copy(hit.point);
        dot.lookAt(this.raycaster.ray.origin);
        let id = null;
        if (hit.panel) {
          const { u, v } = uvToScreen(hit.uv);
          const z = hit.panel.hover(u, v);
          panelsHit.add(hit.panel);
          id = z ? (z.id || z.type) : null;
          if (hit.panel.name === 'tablet') this._rayOnTablet = true;
        } else {
          id = hit.object.uuid;
        }
        if (id !== this._lastHoverId[hand]) { if (id) this._pulse(hand, 0.18, 12); this._lastHoverId[hand] = id; }
        dot.material.color.setHex(id ? 0xffe08a : 0xfff1c8);
        dot.scale.setScalar(id ? 1.5 : 1);
      } else {
        ray.scale.z = 1; dot.visible = false; this._lastHoverId[hand] = null;
      }
    }
    for (const p of this.panels.values()) if (!panelsHit.has(p) && p.visible) p.hover(null, null);
    // medallion / ornament highlight in VR follows the right laser (fall back to left)
    const h = this._vrHit.right || this._vrHit.left;
    this.hovered = h && !h.panel && h.object.userData && h.object.userData.title ? h.object : null;
  }

  _xrFrame(dt, tourActive) {
    const session = this.renderer.xr.getSession();
    if (!session) return null;
    const pads = {};
    for (const src of session.inputSources) {
      if (src.gamepad && (src.handedness === 'left' || src.handedness === 'right')) pads[src.handedness] = src.gamepad;
    }
    this._vrHover();
    const mode = this.actions.isInspecting() ? 'inspecting' : (this._rayOnTablet ? 'tablet' : 'world');
    const I = this.router.update(pads, { mode, pointingAtScrollable: this._rayOnTablet, dt });

    if (I.menuToggle) this.actions.toggleMenu && this.actions.toggleMenu();
    if (I.back) { this.actions.back ? this.actions.back() : this.actions.onEscape(); }
    if (I.toggleNarration) this.actions.toggleNarration && this.actions.toggleNarration();
    if (I.askLux) this.actions.askLux();
    if (I.rotateInspector) this.actions.rotateInspector(I.rotateInspector);
    if (I.scroll) {
      const tb = this.panels.get('tablet');
      if (tb && tb.visible && tb.scrollBy) tb.scrollBy(I.scroll * 1100 * dt);
    }

    // any real locomotion input cancels a running tour
    const moving = Math.abs(I.move.x) + Math.abs(I.move.z) > 0 || I.snapTurn || I.turn || I.teleport.aiming;
    if (tourActive && (moving || I.back)) this.actions.onManualInput();
    if (this.seated && I.standUp) this.standUp();

    // teleport arc / fire
    if (I.teleport.aiming) {
      this._updateTeleportArc(this._ctrlOf(I.teleport.hand) || this.controllers[1]);
    } else {
      if (I.teleport.fire && this.teleportRing.visible) {
        this.actions.onManualInput();
        const tx = this._teleportTarget.x, tz = this._teleportTarget.z;
        this.blink(() => this.teleport(tx, tz));
        this._pulse(I.teleport.hand || 'right', 0.4, 40);
      }
      this.teleportRing.visible = false;
      this.teleportArc.visible = false;
    }

    if (I.snapTurn) { this._rotateRigAroundHead(I.snapTurn); this._turnPulse = 0.18; }
    if (I.turn) { this._rotateRigAroundHead(I.turn); this._turnPulse = 0.18; }
    return I;
  }

  _updateOverlays(dt, I) {
    if (!this.renderer.xr.isPresenting) { this._vigMesh.visible = false; this._fadeMesh.visible = false; return; }
    // vignette while moving / smooth-turning
    const moving = I && (Math.abs(I.move.x) + Math.abs(I.move.z) > 0.05 || I.turn !== 0 || this._turnPulse > 0);
    this._turnPulse = Math.max(0, (this._turnPulse || 0) - dt);
    const vTarget = this.settings.vignette && moving ? 0.85 : 0;
    this._vig += (vTarget - this._vig) * Math.min(1, dt * 7);
    this._vigMesh.visible = this._vig > 0.01;
    this._vigMesh.material.opacity = this._vig;
    // blink fade
    if (this._fade !== this._fadeTarget) {
      const step = dt * 5.5;
      this._fade += Math.sign(this._fadeTarget - this._fade) * Math.min(step, Math.abs(this._fadeTarget - this._fade));
      if (this._fade >= 0.999 && this._fadeDone) { const f = this._fadeDone; this._fadeDone = null; f(); }
    }
    this._fadeMesh.visible = this._fade > 0.005;
    this._fadeMesh.material.opacity = this._fade;
  }

  update(dt, tourActive) {
    // Smooth eye height lerp (sitting on benches vs standing)
    if (!this.renderer.xr.isPresenting) {
      this.camera.position.y += (this.eyeHeight - this.camera.position.y) * Math.min(1, dt * 6);
    }

    // VR: one router update per frame, before any early return
    let I = null;
    if (this.renderer.xr.isPresenting) I = this._xrFrame(dt, tourActive);
    this._updateOverlays(dt, I);

    // Rotate 3D ornament inspector with Left/Right arrows while inspecting (desktop)
    if (this.actions.isInspecting()) {
      if (this.keys.ArrowLeft || this.keys.KeyA) this.actions.rotateInspector(-dt * 2.2);
      if (this.keys.ArrowRight || this.keys.KeyD) this.actions.rotateInspector(dt * 2.2);
      return;
    }

    // Desktop hover (every 2nd frame): panels first, then world objects
    if (!this.renderer.xr.isPresenting && !tourActive && this.actions.isStarted()) {
      this._hoverFrame = (this._hoverFrame + 1) & 1;
      if (this._hoverFrame === 0) {
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hit = this._pick(this.raycaster, 7.5);
        this._deskPanelHit = hit && hit.panel ? hit : null;
        for (const p of this.panels.values()) {
          if (!p.visible) continue;
          if (this._deskPanelHit && this._deskPanelHit.panel === p) { const { u, v } = uvToScreen(hit.uv); p.hover(u, v); }
          else p.hover(null, null);
        }
        this.hovered = hit && !hit.panel && hit.object.userData && hit.object.userData.title ? hit.object : null;
      }
    } else if (!this.renderer.xr.isPresenting) {
      this.hovered = null;
      this._deskPanelHit = null;
    }

    if (tourActive) return;

    // Movement
    this._move.set(0, 0, 0);
    let headYaw = this.yaw;
    let speedBase = this.keys.ShiftLeft || this.keys.ShiftRight ? 5.6 : 2.8;

    if (this.renderer.xr.isPresenting) {
      this._headEuler.setFromQuaternion(this.renderer.xr.getCamera().getWorldQuaternion(this._headQuat), 'YXZ');
      headYaw = this._headEuler.y;
      if (I) this._move.set(I.move.x, 0, I.move.z);
      speedBase = this.settings.speed;
    } else {
      if (this.keys.KeyW || this.keys.ArrowUp || this.touchWalk) this._move.z -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) this._move.z += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) this._move.x -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) this._move.x += 1;
      this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
      this.rig.rotation.y = this.yaw;
    }

    if (this._move.lengthSq() > 1) this._move.normalize();
    const speed = speedBase * dt;
    this._fwd.set(-Math.sin(headYaw), 0, -Math.cos(headYaw));
    this._right.set(-this._fwd.z, 0, this._fwd.x);
    this._oldP.copy(this.rig.position);
    this.rig.position.addScaledVector(this._fwd, -this._move.z * speed).addScaledVector(this._right, this._move.x * speed);
    this._resolveCollision(this._oldP, this.rig.position);
  }

  _updateTeleportArc(ctrl) {
    this._rayFrom(ctrl);
    this._arcOrigin.copy(this.raycaster.ray.origin);
    this._arcVel.copy(this.raycaster.ray.direction).multiplyScalar(9.5);
    const pos = this.teleportArc.geometry.attributes.position;
    let landed = false;
    for (let i = 0; i < pos.count; i++) {
      const t = i * 0.08;
      this._arcPt.set(
        this._arcOrigin.x + this._arcVel.x * t,
        this._arcOrigin.y + this._arcVel.y * t - 4.9 * t * t,
        this._arcOrigin.z + this._arcVel.z * t
      );
      if (this._arcPt.y <= 0.02 && !landed) {
        this._arcPt.y = 0.02;
        landed = true;
        this._teleportTarget.set(this._arcPt.x, 0, this._arcPt.z);
        this._resolveCollision(this.rig.position, this._teleportTarget);
      }
      pos.setXYZ(i, landed ? this._teleportTarget.x : this._arcPt.x, landed ? 0.03 : this._arcPt.y, landed ? this._teleportTarget.z : this._arcPt.z);
    }
    pos.needsUpdate = true;
    this.teleportArc.visible = true;
    this.teleportRing.visible = landed;
    if (landed) this.teleportRing.position.set(this._teleportTarget.x, 0.03, this._teleportTarget.z);
  }
}
