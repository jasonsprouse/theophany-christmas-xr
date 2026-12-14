import test from 'node:test';
import assert from 'node:assert/strict';
import { XRInputRouter, clampSettings, BTN } from '../js/xrInput.js';

const pad = ({ x = 0, y = 0, btn = [] } = {}) => ({
  axes: [0, 0, x, y],
  buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: btn.includes(i) })),
});
const run = (r, left, right, ctx) => r.update({ left, right }, ctx);

test('Y toggles the menu once per press', () => {
  const r = new XRInputRouter();
  assert.equal(run(r, pad({ btn: [BTN.B_Y] }), pad()).menuToggle, true);
  assert.equal(run(r, pad({ btn: [BTN.B_Y] }), pad()).menuToggle, false); // held
  run(r, pad(), pad());
  assert.equal(run(r, pad({ btn: [BTN.B_Y] }), pad()).menuToggle, true);
});

test('left-stick click also opens the menu', () => {
  const r = new XRInputRouter();
  assert.equal(run(r, pad({ btn: [BTN.STICK] }), pad()).menuToggle, true);
});

test('B = back, X = narration, A = ask Lux; trigger never asks Lux', () => {
  const r = new XRInputRouter();
  const o = run(r, pad({ btn: [BTN.A_X] }), pad({ btn: [BTN.B_Y, BTN.A_X, BTN.TRIGGER] }));
  assert.equal(o.toggleNarration, true);
  assert.equal(o.back, true);
  assert.equal(o.askLux, true);
  assert.equal(o.select.right, true);
  const t = new XRInputRouter();
  const o2 = run(t, pad(), pad({ btn: [BTN.TRIGGER] }));
  assert.equal(o2.askLux, false);
});

test('left-handed swaps Y/B and X/A', () => {
  const r = new XRInputRouter({ leftHanded: true });
  assert.equal(run(r, pad(), pad({ btn: [BTN.B_Y] })).menuToggle, true);
  assert.equal(run(r, pad({ btn: [BTN.B_Y] }), pad()).back, true);
});

test('stick forward aims a teleport, release fires it', () => {
  const r = new XRInputRouter();
  const a = run(r, pad(), pad({ y: -1 }));
  assert.equal(a.teleport.aiming, true);
  const b = run(r, pad(), pad({ y: 0 }));
  assert.equal(b.teleport.fire, true);
});

test('yanking the stick backwards cancels the teleport', () => {
  const r = new XRInputRouter();
  run(r, pad(), pad({ y: -1 }));
  const b = run(r, pad(), pad({ y: 1 }));
  assert.equal(b.teleport.fire, false);
});

test('inspector mode: stick X rotates, no movement', () => {
  const r = new XRInputRouter();
  const o = run(r, pad(), pad({ x: 1 }), { mode: 'inspecting' });
  assert.ok(o.rotateInspector !== 0);
  assert.equal(o.move.x, 0); assert.equal(o.move.z, 0);
});

test('tablet mode: stick scrolls only while pointing at the tablet', () => {
  const r = new XRInputRouter();
  assert.ok(run(r, pad(), pad({ y: 1 }), { mode: 'tablet', pointingAtScrollable: true }).scroll > 0);
  const r2 = new XRInputRouter();
  assert.equal(run(r2, pad(), pad({ y: 1 }), { mode: 'tablet', pointingAtScrollable: false }).scroll, 0);
});

test('clampSettings keeps values in comfort range', () => {
  const s = clampSettings({ speed: 99, locomotion: 'nonsense', turn: 'smooth', snapAngle: 0 });
  assert.equal(s.speed, 4); assert.equal(s.locomotion, 'smooth'); assert.equal(s.turn, 'smooth');
  assert.ok(s.snapAngle >= Math.PI / 12);
});