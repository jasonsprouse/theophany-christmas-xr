import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { HALL, DOOR } from './hall.js';
import { YARD } from './courtyard.js';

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
    this._snapReady = true;
    this._teleportActive = false;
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
    this._hoverFrame = 0;
    this._wristButtons = [];

    this._setupDesktopAndTouch();
    this._setupWebXR();
  }

  _setupDesktopAndTouch() {
    const canvas = this.renderer.domElement;

    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      this.keys[e.code] = true;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.actions.onManualInput();
        if (this.seated) this.standUp();
      }
      if (e.code === 'Escape') this.actions.onEscape();
      if (e.code === 'KeyH') this.actions.askLux();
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

    // Click: interact with hovered object, or capture pointer lock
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
        const dx = e.clientX - this._lastPtr.x;
        const dy = e.clientY - this._lastPtr.y;
        this.yaw -= dx * 0.0042;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042, -1.38, 1.38);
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

  _setupWebXR() {
    const factory = new XRControllerModelFactory();

    // Teleport arc + ring indicator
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

    this.controllers = [];
    for (let i = 0; i < 2; i++) {
      const grip = this.renderer.xr.getControllerGrip(i);
      grip.add(factory.createControllerModel(grip));
      this.rig.add(grip);

      const ctrl = this.renderer.xr.getController(i);
      const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -6)]);
      const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xf6dca0, transparent: true, opacity: 0.65 }));
      ctrl.add(ray);

      ctrl.addEventListener('connected', (ev) => {
        ctrl.userData.handedness = ev.data.handedness;
        if (ev.data.handedness === 'left' && !grip.userData.hasDeck) {
          grip.userData.hasDeck = true;
          this._buildWristDeck(grip);
        }
      });

      ctrl.addEventListener('selectstart', () => this._onVRSelect(ctrl));
      ctrl.addEventListener('squeezestart', () => {
        if (ctrl.userData.handedness !== 'left') this._teleportActive = true;
      });
      ctrl.addEventListener('squeezeend', () => {
        if (this._teleportActive && this.teleportRing.visible) {
          this.actions.onManualInput();
          this.teleport(this._teleportTarget.x, this._teleportTarget.z, this.yaw);
        }
        this._teleportActive = false;
        this.teleportRing.visible = false;
        this.teleportArc.visible = false;
      });

      this.rig.add(ctrl);
      this.controllers.push(ctrl);
    }

    this.renderer.xr.addEventListener('sessionstart', () => {
      this.camera.position.y = 0;
      this.actions.onXRStart();
    });
    this.renderer.xr.addEventListener('sessionend', () => {
      this.camera.position.y = this.eyeHeight;
      this.actions.onXREnd();
    });
  }

  _buildWristDeck(grip) {
    // Tactile bronze & cathedral-gold Left-Wrist Command Deck (adapted from physics-of-theophany-xr)
    const deck = new THREE.Group();
    deck.position.set(0, 0.085, -0.025);
    deck.rotation.x = -Math.PI / 4.2;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.13, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x1e1610, roughness: 0.35, metalness: 0.75 })
    );
    deck.add(frame);
    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(frame.geometry),
      new THREE.LineBasicMaterial({ color: 0xd9ad50 })
    );
    deck.add(border);

    const defs = [
      ['TOUR', 'tour', 0xd9ad50], ['EXHIBIT', 'exhibit', 0xffe49e], ['TREES', 'trees', 0x52c47c], ['FOUNTAIN', 'fountain', 0x62c2ff],
      ['NEXT ACT', 'nextAct', 0xff8a65], ['LIGHTS', 'lights', 0xd8a8ff], ['ASK LUX', 'lux', 0xf7df9c], ['MUTE', 'mute', 0xc9a070],
    ];
    const cols = 4, bw = 0.052, bh = 0.044;
    defs.forEach(([label, cmd, hex], idx) => {
      const col = idx % cols, row = Math.floor(idx / cols);
      const bx = (col - 1.5) * 0.056;
      const by = (0.5 - row) * 0.052;
      const c = document.createElement('canvas'); c.width = 192; c.height = 96;
      const g = c.getContext('2d');
      g.fillStyle = '#18120c'; g.fillRect(0, 0, 192, 96);
      g.strokeStyle = '#' + hex.toString(16).padStart(6, '0'); g.lineWidth = 6; g.strokeRect(4, 4, 184, 88);
      g.fillStyle = '#fff5dc'; g.font = 'bold 26px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, 96, 48);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, 0.01),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      btn.position.set(bx, by, 0.008);
      btn.userData = { kind: 'wrist', cmd, title: label };
      deck.add(btn);
      this._wristButtons.push(btn);
    });
    grip.add(deck);
  }

  _onVRSelect(ctrl) {
    if (this.actions.isInspecting()) {
      this.actions.onEscape();
      return;
    }
    this._tempMat.identity().extractRotation(ctrl.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this._tempMat);
    const hits = this.raycaster.intersectObjects([...this._wristButtons, ...this.interactables], false);
    if (hits.length && hits[0].distance < 12) {
      const obj = hits[0].object;
      if (obj.userData.kind === 'wrist') {
        this._runWristCmd(obj.userData.cmd);
      } else {
        this.actions.onInteract(obj);
      }
      return;
    }
    this.actions.askLux();
  }

  _runWristCmd(cmd) {
    if (cmd === 'tour') this.actions.toggleTour();
    if (cmd === 'exhibit') this.actions.goEntrance();
    if (cmd === 'trees') this.actions.goTree();
    if (cmd === 'fountain') this.actions.goFountain();
    if (cmd === 'nextAct') this.actions.nextAct();
    if (cmd === 'lights') this.actions.cycleLights();
    if (cmd === 'lux') this.actions.askLux();
    if (cmd === 'mute') this.actions.toggleMute();
  }

  teleport(x, z, ry = this.yaw, p = this.pitch) {
    this.seated = false;
    this.eyeHeight = 1.65;
    this.rig.position.set(x, 0, z);
    this.yaw = ry;
    this.pitch = p;
    if (!this.renderer.xr.isPresenting) {
      this.camera.position.y = this.eyeHeight;
      this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
      this.rig.rotation.y = this.yaw;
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

  update(dt, tourActive) {
    // Smooth eye height lerp (sitting on benches vs standing)
    if (!this.renderer.xr.isPresenting) {
      this.camera.position.y += (this.eyeHeight - this.camera.position.y) * Math.min(1, dt * 6);
    }

    // Rotate 3D ornament inspector with Left/Right arrows while inspecting
    if (this.actions.isInspecting()) {
      if (this.keys.ArrowLeft || this.keys.KeyA) this.actions.rotateInspector(-dt * 2.2);
      if (this.keys.ArrowRight || this.keys.KeyD) this.actions.rotateInspector(dt * 2.2);
      return;
    }

    // Raycast hover detection on desktop (every 2nd frame against compact ~16-object list)
    if (!this.renderer.xr.isPresenting && !tourActive && this.actions.isStarted()) {
      this._hoverFrame = (this._hoverFrame + 1) & 1;
      if (this._hoverFrame === 0) {
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hits = this.raycaster.intersectObjects(this.interactables, false);
        this.hovered = (hits.length && hits[0].distance < 7.5) ? hits[0].object : null;
      }
    } else {
      this.hovered = null;
    }

    if (tourActive) return;

    // Movement
    this._move.set(0, 0, 0);
    let headYaw = this.yaw;

    if (this.renderer.xr.isPresenting) {
      const xrCam = this.renderer.xr.getCamera();
      this._headEuler.setFromQuaternion(xrCam.getWorldQuaternion(this._headQuat), 'YXZ');
      headYaw = this._headEuler.y;
      const session = this.renderer.xr.getSession();
      for (const src of session.inputSources) {
        const gp = src.gamepad; if (!gp) continue;
        const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0], gp.axes[1]];
        if (src.handedness === 'left') { this._move.x += ax[0]; this._move.z += ax[1]; }
        if (src.handedness === 'right') {
          if (Math.abs(ax[0]) > 0.7 && this._snapReady) {
            this._rotateRigAroundHead(-Math.sign(ax[0]) * Math.PI / 6);
            this._snapReady = false;
          }
          if (Math.abs(ax[0]) < 0.3) this._snapReady = true;
        }
      }
      if (Math.abs(this._move.x) < 0.15) this._move.x = 0;
      if (Math.abs(this._move.z) < 0.15) this._move.z = 0;

      // Update parabolic teleport arc if squeezing right grip
      if (this._teleportActive) {
        const ctrl = this.controllers.find((c) => c.userData.handedness === 'right') || this.controllers[0];
        this._updateTeleportArc(ctrl);
      }
    } else {
      if (this.keys.KeyW || this.keys.ArrowUp || this.touchWalk) this._move.z -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) this._move.z += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) this._move.x -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) this._move.x += 1;
      this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
      this.rig.rotation.y = this.yaw;
    }

    if (this._move.lengthSq() > 1) this._move.normalize();
    const speed = (this.keys.ShiftLeft || this.keys.ShiftRight ? 5.6 : 2.8) * dt;
    this._fwd.set(-Math.sin(headYaw), 0, -Math.cos(headYaw));
    this._right.set(-this._fwd.z, 0, this._fwd.x);
    this._oldP.copy(this.rig.position);
    this.rig.position.addScaledVector(this._fwd, -this._move.z * speed).addScaledVector(this._right, this._move.x * speed);
    this._resolveCollision(this._oldP, this.rig.position);
  }

  _updateTeleportArc(ctrl) {
    this._tempMat.identity().extractRotation(ctrl.matrixWorld);
    this._arcOrigin.setFromMatrixPosition(ctrl.matrixWorld);
    this._arcVel.set(0, 0, -1).applyMatrix4(this._tempMat).multiplyScalar(9.5);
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
