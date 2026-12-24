// The light: where the town has been lit, and which lamps shine at a given second.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WakeField, DARK } from '../../src/engine/lit-map.js';
import { LampField } from '../../src/engine/lamp-grid.js';
import { markLampsDirty, WAKE_N, WAKE_SPAN } from '../../src/engine/uniforms.js';

const at = (f, x, z) => f.data[(Math.floor((z + WAKE_SPAN / 2) * WAKE_N / WAKE_SPAN) * WAKE_N + Math.floor((x + WAKE_SPAN / 2) * WAKE_N / WAKE_SPAN)) * 2];

test('ground remembers the second it was lit, and only there', () => {
  const f = new WakeField(); f.fill(DARK);
  f.disc(10, -4, 3, 12.5);
  assert.equal(at(f, 10, -4), 12.5);
  assert.equal(at(f, 20, -4), DARK);
  f.box(-30, 5, 4, -2, 2, Math.PI / 2, 20);
  assert.equal(at(f, -30, 8), 20, 'a box turned a quarter reaches along z');
  assert.equal(at(f, -33.5, 5), DARK);
});

test('what was lit first stays first', () => {
  const f = new WakeField(); f.fill(DARK);
  f.disc(0, 0, 2, 5); f.disc(0, 0, 2, 9, 0, true);
  assert.equal(at(f, 0, 0), 5);
});

test('a lamp shines from its second on, and is dark again if the clock is turned back', () => {
  const g = new LampField(), lamp = (x, wake) => ({ pos: { x, y: 2, z: 0 }, kind: 'lantern', t: 0, wake });
  const L = [[lamp(0, 3), lamp(5, 8), lamp(9, DARK)]], shining = (t) => { do g.sync(L, t, 20); while (g.job); return g.n; };
  markLampsDirty();
  assert.equal(shining(1), 0); assert.equal(shining(4), 1); assert.equal(shining(8), 2);
  assert.equal(shining(4), 1, 'back to 4');
  assert.equal(shining(1), 0, 'back to 1');
});
