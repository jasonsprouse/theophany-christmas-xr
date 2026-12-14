/**
 * XR input router (pure logic, no THREE / DOM) — turns xr-standard gamepad state into intents.
 *
 * Quest Touch (xr-standard) mapping:
 *   buttons: 0 trigger, 1 grip, 2 (touchpad, unused), 3 thumbstick press, 4 A/X, 5 B/Y
 *   axes:    2 = stick X, 3 = stick Y (0/1 are the touchpad on some profiles)
 *
 * Scheme (see README):  left stick move · right stick turn · either stick forward = teleport aim, release = go
 *   trigger select · grip grab · Y menu · B back · X pause/resume narration · A ask Lux · stick over tablet = scroll
 */

export const DEFAULT_SETTINGS = {
  locomotion: 'smooth',      // 'smooth' | 'teleport'
  turn: 'snap',              // 'snap' | 'smooth'
  snapAngle: Math.PI / 6,    // 30 deg
  smoothTurnSpeed: 1.8,      // rad/s
  speed: 1.8,                // m/s
  vignette: true,
  leftHanded: false,
  haptics: true,
};

const DEAD = 0.18;
const TELEPORT_AIM = 0.72;     // stick forward threshold to start aiming
const TELEPORT_CANCEL = 0.35;  // below this on release = cancel
const SNAP_ON = 0.7, SNAP_OFF = 0.3;

export const BTN = { TRIGGER: 0, GRIP: 1, STICK: 3, A_X: 4, B_Y: 5 };

export function clampSettings(s = {}) {
  const o = { ...DEFAULT_SETTINGS, ...s };
  o.locomotion = o.locomotion === 'teleport' ? 'teleport' : 'smooth';
  o.turn = o.turn === 'smooth' ? 'smooth' : 'snap';
  o.speed = Math.min(4, Math.max(0.8, Number(o.speed) || DEFAULT_SETTINGS.speed));
  o.snapAngle = Math.min(Math.PI / 2, Math.max(Math.PI / 12, Number(o.snapAngle) || DEFAULT_SETTINGS.snapAngle));
  o.smoothTurnSpeed = Math.min(4, Math.max(0.6, Number(o.smoothTurnSpeed) || DEFAULT_SETTINGS.smoothTurnSpeed));
  o.vignette = !!o.vignette; o.leftHanded = !!o.leftHanded; o.haptics = o.haptics !== false;
  return o;
}

const dz = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

function readStick(gp) {
  if (!gp || !gp.axes) return { x: 0, y: 0 };
  const a = gp.axes;
  return a.length >= 4 ? { x: a[2], y: a[3] } : { x: a[0] || 0, y: a[1] || 0 };
}
const pressed = (gp, i) => !!(gp && gp.buttons && gp.buttons[i] && gp.buttons[i].pressed);

/**
 * Context the router needs each frame:
 *   mode: 'world' | 'inspecting' | 'tablet' | 'menu'   (what currently owns the sticks)
 *   pointingAtScrollable: boolean   (a laser is on the tablet screen)
 */
export class XRInputRouter {
  constructor(settings = {}) {
    this.settings = clampSettings(settings);
    this._prev = { left: {}, right: {} };
    this._snapReady = true;
    this._aiming = null;      // 'left' | 'right' | null
  }

  setSettings(s) { this.settings = clampSettings({ ...this.settings, ...s }); }

  _handOf(role) {            // role 'move' | 'turn' -> physical hand
    const lefty = this.settings.leftHanded;
    return role === 'move' ? (lefty ? 'right' : 'left') : (lefty ? 'left' : 'right');
  }

  _edge(hand, i, gp) {
    const was = !!this._prev[hand][i];
    const now = pressed(gp, i);
    this._prev[hand][i] = now;
    return { down: now && !was, up: !now && was, held: now };
  }

  /**
   * @param {{left?:Gamepad,right?:Gamepad}} pads
   * @param {{mode?:string, pointingAtScrollable?:boolean, dt?:number}} ctx
   * @returns intents object (all fields always present, so callers need no null checks)
   */
  update(pads, ctx = {}) {
    const { mode = 'world', pointingAtScrollable = false, dt = 1 / 72 } = ctx;
    const S = this.settings;
    const out = {
      move: { x: 0, z: 0 }, turn: 0, snapTurn: 0,
      teleport: { aiming: false, hand: null, fire: false, cancel: false },
      scroll: 0, rotateInspector: 0,
      select: { left: false, right: false },
      grab: { left: { start: false, end: false, held: false }, right: { start: false, end: false, held: false } },
      menuToggle: false, back: false, toggleNarration: false, askLux: false, standUp: false,
    };

    const L = pads.left, R = pads.right;
    const moveHand = this._handOf('move'), turnHand = this._handOf('turn');
    const sticks = { left: readStick(L), right: readStick(R) };
    const pad = { left: L, right: R };

    // ---- buttons (edge-detected) ----
    const lTrig = this._edge('left', BTN.TRIGGER, L), rTrig = this._edge('right', BTN.TRIGGER, R);
    out.select.left = lTrig.down; out.select.right = rTrig.down;
    const lGrip = this._edge('left', BTN.GRIP, L), rGrip = this._edge('right', BTN.GRIP, R);
    out.grab.left = { start: lGrip.down, end: lGrip.up, held: lGrip.held };
    out.grab.right = { start: rGrip.down, end: rGrip.up, held: rGrip.held };

    const lY = this._edge('left', BTN.B_Y, L);    // Y
    const lX = this._edge('left', BTN.A_X, L);    // X
    const rB = this._edge('right', BTN.B_Y, R);   // B
    const rA = this._edge('right', BTN.A_X, R);   // A
    const lStick = this._edge('left', BTN.STICK, L);
    const rStick = this._edge('right', BTN.STICK, R);

    // Left-handed users swap Y<->B and X<->A so "menu" stays on the dominant-opposite hand's top button.
    const menuBtn = S.leftHanded ? rB : lY;
    const backBtn = S.leftHanded ? lY : rB;
    const narrBtn = S.leftHanded ? rA : lX;
    const luxBtn = S.leftHanded ? lX : rA;
    out.menuToggle = menuBtn.down || (S.leftHanded ? rStick.down : lStick.down);
    out.back = backBtn.down;
    out.toggleNarration = narrBtn.down;
    out.askLux = luxBtn.down;

    // ---- mode ownership ----
    const mv = sticks[moveHand], tr = sticks[turnHand];

    if (mode === 'inspecting') {
      // stick X rotates the ornament; locomotion is suspended
      out.rotateInspector = (dz(tr.x) + dz(mv.x)) * 2.4 * dt;
      this._aiming = null;
      return out;
    }

    if (mode === 'tablet' && pointingAtScrollable) {
      // either stick Y scrolls; moving stops so the page doesn't slide you around
      const y = Math.abs(tr.y) > Math.abs(mv.y) ? tr.y : mv.y;
      out.scroll = dz(y);                    // +down / -up (pushing forward = negative y = scroll up)
      return out;
    }

    // ---- locomotion ----
    if (S.locomotion === 'smooth') {
      out.move.x = dz(mv.x);
      out.move.z = dz(mv.y);
    }

    // ---- turning ----
    const tx = dz(tr.x);
    if (S.turn === 'snap') {
      if (Math.abs(tr.x) > SNAP_ON && this._snapReady) { out.snapTurn = -Math.sign(tr.x) * S.snapAngle; this._snapReady = false; }
      if (Math.abs(tr.x) < SNAP_OFF) this._snapReady = true;
    } else {
      out.turn = -tx * S.smoothTurnSpeed * dt;
    }

    // ---- teleport: either stick pushed forward aims, release fires ----
    // In smooth mode the move-hand stick is locomotion, so only the turn-hand stick aims; in teleport mode either can.
    const aimHands = S.locomotion === 'teleport' ? ['left', 'right'] : [turnHand];
    if (this._aiming) {
      const fwd = -sticks[this._aiming].y;     // forward = negative Y on xr-standard
      if (fwd >= TELEPORT_CANCEL) {
        this._peak = Math.max(this._peak || 0, fwd);
        out.teleport = { aiming: true, hand: this._aiming, fire: false, cancel: false };
      } else {
        // released: fire when the stick returns toward centre; cancel if it was yanked backward
        const fire = (this._peak || 0) >= TELEPORT_AIM && fwd > -0.5;
        out.teleport = { aiming: false, hand: this._aiming, fire, cancel: !fire };
        this._aiming = null; this._peak = 0;
      }
    } else {
      for (const h of aimHands) {
        const fwd = -sticks[h].y;
        if (fwd > TELEPORT_AIM && Math.abs(sticks[h].x) < 0.6) {
          this._aiming = h; this._peak = fwd;
          out.teleport = { aiming: true, hand: h, fire: false, cancel: false };
          break;
        }
      }
    }
    // while aiming, suppress walking/turning from that stick
    if (this._aiming) {
      if (this._aiming === moveHand) { out.move.x = 0; out.move.z = 0; }
      if (this._aiming === turnHand) { out.turn = 0; out.snapTurn = 0; }
    }

    // any locomotion input while seated => stand up
    out.standUp = (Math.abs(out.move.x) + Math.abs(out.move.z) > 0) || out.teleport.fire || out.back;
    return out;
  }
}
