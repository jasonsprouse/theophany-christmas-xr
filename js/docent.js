import * as THREE from 'three';
import { glowSprite } from './textures.js';

export const SCRIPT = {
  welcome: "Welcome to The Physics of Theophany Christmas Exhibit. I'm Lux, your guide. Take your time exploring the vaulted hall, click any embossed medallion or hanging glass ornament for a closer look, or press T for a guided tour.",
  exhibit: "Before you stands the central crystal pane, etched with the flowing line-art contours of The Miracles of the Holy Spirit — photographs taken through the curved acrylic of the Dallas World Aquarium on September 19, 2005 — framed between four backlit filigree pillars. Press L or click the glass to shift its illumination.",
  trees: "Each perimeter evergreen carries hand-style beveled diamond crystal ornaments etched with the same figure. Click any hanging diamond ornament to examine it up close.",
  ornament: "Here is the beveled crystal ornament up close. Move the arrow keys or drag to turn it, and click anywhere or press Escape to return it to the tree.",
  door: "The great oak doors open onto the winter courtyard. Step outside into the snowfall and look skyward as the drone show lifts off above the fountain.",
  fountain: "Welcome to the fountain courtyard. Sixteen hundred drones are dancing overhead while the illuminated fountain mirrors each act's palette. Click a stone bench to sit back and enjoy the show, or press 1 through 8 to jump to any formation.",
  bench: "Seated at the courtyard fountain. Enjoy the drone show overhead, or press W to stand up.",
  light_warm: "Illumination shifted to Cathedral Warm.",
  light_prism: "Illumination shifted to Prismatic Crystal.",
  light_resonance: "Illumination shifted to 11:11 Resonance.",
};

export class DocentLux {
  constructor(scene, camera, renderer, audio, captionEl) {
    this.renderer = renderer;
    this.audio = audio;
    this.captionEl = captionEl;
    this.visited = new Set();
    this.voice = null;
    this._timer = null;
    this._clipManifest = {};

    // Load pre-recorded Gemini TTS vocal manifest if clips are installed (zero 404 errors)
    fetch('assets/docent/manifest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => { if (m && m.clips) this._clipManifest = m.clips; })
      .catch(() => {});

    // Visual companion: refined glowing lantern-orb with twin golden/sapphire rings
    this.group = new THREE.Group();
    this.core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.068, 3),
      new THREE.MeshBasicMaterial({ color: 0xfff5dc })
    );
    this.haloA = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.0055, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x9edcff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    this.haloB = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.004, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd584, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending })
    );
    this.haloB.rotation.x = Math.PI / 2;
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowSprite(), color: 0xffe4ad, transparent: true, opacity: 0.52,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    aura.scale.setScalar(0.42);
    this.group.add(this.core, this.haloA, this.haloB, aura);
    this.group.position.set(-1.3, 1.85, 5.8);
    this._target = new THREE.Vector3();
    scene.add(this.group);

    // In-headset floating caption bar for WebXR
    this.capCanvas = document.createElement('canvas');
    this.capCanvas.width = 1024;
    this.capCanvas.height = 240;
    this.capTex = new THREE.CanvasTexture(this.capCanvas);
    this.capTex.colorSpace = THREE.SRGBColorSpace;
    this.capPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 0.27),
      new THREE.MeshBasicMaterial({ map: this.capTex, transparent: true, depthTest: false })
    );
    this.capPanel.position.set(0, -0.34, -1.15);
    this.capPanel.renderOrder = 999;
    this.capPanel.visible = false;
    camera.add(this.capPanel);

    if ('speechSynthesis' in window) {
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        this.voice = vs.find((v) => /en-(US|GB)/.test(v.lang) && /Google|Natural|Samantha|Daniel|Aria/.test(v.name))
          || vs.find((v) => v.lang.startsWith('en')) || null;
      };
      pick();
      speechSynthesis.onvoiceschanged = pick;
    }
  }

  _drawVRCaption(text) {
    const g = this.capCanvas.getContext('2d');
    g.clearRect(0, 0, 1024, 240);
    g.fillStyle = 'rgba(10,8,6,0.82)';
    g.fillRect(0, 0, 1024, 240);
    g.fillStyle = '#e8c982';
    g.fillRect(0, 0, 8, 240);
    g.fillStyle = '#f5e6c4';
    g.font = '28px Georgia, serif';
    const words = text.split(' ');
    let line = '', y = 46;
    for (const w of words) {
      if (g.measureText(line + w).width > 955) {
        g.fillText(line, 28, y);
        line = ''; y += 36;
      }
      line += w + ' ';
    }
    g.fillText(line, 28, y);
    this.capTex.needsUpdate = true;
  }

  say(keyOrText, { markKey = null, clipKey = null } = {}) {
    const text = SCRIPT[keyOrText] || keyOrText;
    const resolvedClipKey = clipKey || (SCRIPT[keyOrText] ? keyOrText : null);
    if (markKey) this.visited.add(markKey);
    else if (SCRIPT[keyOrText]) this.visited.add(keyOrText);

    this.captionEl.textContent = `Lux: ${text}`;
    this.captionEl.classList.add('show');
    this._drawVRCaption(`Lux: ${text}`);
    this.capPanel.visible = this.renderer.xr.isPresenting;

    clearTimeout(this._timer);
    this.lastSaid = { keyOrText, markKey, clipKey };
    this.speaking = true;
    if ('speechSynthesis' in window) {
      try { speechSynthesis.cancel(); } catch (_) {}
    }
    this.audio.stopDocentClip && this.audio.stopDocentClip();

    const hide = () => {
      this.speaking = false;
      this.captionEl.classList.remove('show');
      this.capPanel.visible = false;
      this.audio.duck(false);
    };

    const clipUrl = resolvedClipKey ? this._clipManifest[resolvedClipKey] : null;
    if (clipUrl && this.audio.playDocentClip && !this.audio.muted) {
      this.audio.playDocentClip(clipUrl, () => {
        this._timer = setTimeout(hide, 1400);
      }).then((played) => {
        if (!played) this._speakFallback(text, hide);
      });
      this._timer = setTimeout(hide, 6000 + text.length * 75);
      return;
    }

    this._speakFallback(text, hide);
    this._timer = setTimeout(hide, 4200 + text.length * 65);
  }

  _speakFallback(text, hide) {
    if ('speechSynthesis' in window && !this.audio.muted) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        if (this.voice) u.voice = this.voice;
        u.rate = 0.94;
        u.pitch = 1.0;
        u.onend = () => { this._timer = setTimeout(hide, 1500); };
        this.audio.duck(true);
        speechSynthesis.speak(u);
      } catch (_) { /* ignore synth errors */ }
    }
  }

  /** Stop the current line (menu: Skip). */
  skip() {
    clearTimeout(this._timer);
    this.speaking = false;
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (_) {} }
    this.audio.stopDocentClip && this.audio.stopDocentClip();
    this.audio.duck(false);
    this.hideCaption();
  }

  /** Replay the last line (menu: Replay). */
  replay() {
    if (this.lastSaid) this.say(this.lastSaid.keyOrText, { markKey: this.lastSaid.markKey, clipKey: this.lastSaid.clipKey });
  }

  /** Narration pause/resume: pausing stops the line; resuming replays it from the start. */
  toggleNarration() {
    if (this.speaking) { this.skip(); this.paused = true; return true; }
    this.paused = false; this.replay(); return false;
  }

  hideCaption() {
    clearTimeout(this._timer);
    this.captionEl.classList.remove('show');
    this.capPanel.visible = false;
  }

  update(dt, t, headPos, headYaw, audioEnergy = 0) {
    this._target.set(
      headPos.x - Math.sin(headYaw) * 1.95 - Math.cos(headYaw) * 1.25,
      headPos.y + 0.24 + Math.sin(t * 1.45) * 0.06,
      headPos.z - Math.cos(headYaw) * 1.95 + Math.sin(headYaw) * 1.25
    );
    this.group.position.lerp(this._target, 1 - Math.exp(-dt * 1.8));
    this.haloA.rotation.y = t * 1.1;
    this.haloA.rotation.x = Math.sin(t * 0.5) * 0.4;
    this.haloB.rotation.z = -t * 0.85;
    this.core.scale.setScalar(1 + 0.07 * Math.sin(t * 3.1) + audioEnergy * 0.16);
  }
}

/** Smooth 70-second cinematic walkthrough across every exhibit highlight. */
export class GuidedTour {
  constructor(callbacks) {
    this.cb = callbacks;
    this.active = false;
    this.elapsed = 0;
    this.duration = 70;
    this._fired = new Set();

    // Waypoints: { t, pos: [x,z], look: [x,y,z] }
    this.posCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 8.2),      // Entrance
      new THREE.Vector3(0, 0, 3.2),      // Centerpiece front plaque
      new THREE.Vector3(4.3, 0, -1.8),   // Right arc around centerpiece
      new THREE.Vector3(6.6, 0, -6.5),   // Perimeter decorated tree
      new THREE.Vector3(2.2, 0, -13.0),  // Approach grand oak doors
      new THREE.Vector3(0, 0, -18.5),    // Crossing threshold into snowfall
      new THREE.Vector3(0, 0, -25.2),    // Courtyard fountain viewing apron
    ]);

    this.lookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.6, -3.0),   // Gaze at centerpiece
      new THREE.Vector3(0, 2.2, -3.0),   // Gaze at plaque & etched pane
      new THREE.Vector3(0, 2.6, -3.0),   // Orbit centerpiece
      new THREE.Vector3(10.5, 2.1, -6.7),// Gaze at tree ornaments
      new THREE.Vector3(0, 2.4, -18.5),  // Gaze at opening oak doors
      new THREE.Vector3(0, 4.2, -34.0),  // Gaze at fountain through door
      new THREE.Vector3(0, 23.0, -78.0), // Tilt skyward to 1,600-drone show
    ]);

    // VR comfort mode: blink between stops instead of gliding (no vection)
    this.vrStops = [
      { t: 0.0, x: 0, z: 8.2, lx: 0, lz: -3.0 },
      { t: 11.5, x: 0, z: 3.2, lx: 0, lz: -3.0 },
      { t: 29.0, x: 6.6, z: -6.5, lx: 10.5, lz: -6.7 },
      { t: 42.0, x: 0, z: -14.5, lx: 0, lz: -18.5 },
      { t: 55.0, x: 0, z: -25.2, lx: 0, lz: -34.0 },
    ];
    this._pos = new THREE.Vector3();
    this._look = new THREE.Vector3();
  }

  start() {
    this.active = true;
    this.elapsed = 0;
    this._fired.clear();
    this.vr = !!(this.cb.isXR && this.cb.isXR());
    this.cb.onStart && this.cb.onStart();
  }

  stop(silent = false) {
    if (!this.active) return;
    this.active = false;
    this.cb.onStop && this.cb.onStop(silent);
  }

  update(dt, rig, setAngles) {
    if (!this.active) return;
    this.elapsed += dt;
    const u = Math.min(1, this.elapsed / this.duration);
    // Smooth ease at very beginning and very end
    const s = u < 0.06 ? (u / 0.06) * 0.06 : u;
    if (this.vr) {
      this.vrStops.forEach((st, i) => {
        if (this.elapsed >= st.t && !this._fired.has('stop' + i)) { this._fired.add('stop' + i); this.cb.blinkTo && this.cb.blinkTo(st); }
      });
    } else {
    this.posCurve.getPointAt(s, this._pos);
    this.lookCurve.getPointAt(s, this._look);

    rig.position.set(this._pos.x, 0, this._pos.z);

    // Compute yaw and pitch from eye position (y = 1.65) to look target
    const dx = this._look.x - this._pos.x;
    const dy = this._look.y - 1.65;
    const dz = this._look.z - this._pos.z;
    const horiz = Math.hypot(dx, dz) || 0.001;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -1.1, 1.1);
    setAngles(yaw, pitch);
    }

    // Timed narrative & visual cues along the tour
    const fire = (id, sec, fn) => {
      if (this.elapsed >= sec && !this._fired.has(id)) { this._fired.add(id); fn(); }
    };
    fire('welcome', 0.5, () => this.cb.say('welcome'));
    fire('exhibit', 11.5, () => this.cb.say('exhibit'));
    fire('prism', 19.0, () => this.cb.setLightMode(1));
    fire('warm', 26.5, () => this.cb.setLightMode(0));
    fire('tree', 29.0, () => { this.cb.say('trees'); this.cb.inspectOrnament(true); });
    fire('treeEnd', 36.5, () => this.cb.inspectOrnament(false));
    fire('door', 42.0, () => { this.cb.forceDoors(true); this.cb.say('door'); });
    fire('fountain', 55.0, () => { this.cb.launchDrones(); this.cb.say('fountain'); });

    if (u >= 1) {
      this.stop(true);
    }
  }
}
