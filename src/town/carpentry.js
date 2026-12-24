// What every builder in town knows how to make out of the kit's parts: a tiled roof, a lantern on its cord, a board over
// a door, a log, a brick wall, a bamboo pole. A building (trades.js, pieces/) is mostly these, and a few parts of its own.
// L is the building's list (house/part-list.js), H its hand: hand(spec, speed).
import { MODE } from './kit/state.js';
import { tileSlope } from './house/part-list.js';
import { seeded } from '../land/site.js';

// the common hand: timing, variation, and a few assemblies the yards share
export function hand(spec, speed) {
  const r = seeded(spec.seed * 3301 + 17);
  const T = (t) => t * speed;
  const at = (t, dur = 0.35, mode = MODE.POP, dy = 0) => ({ t: T(t), dur, dy, mode });
  const tone = spec.tone, age = spec.age;
  const woodV = (axis, k = tone) => [0.2 + k * 0.55 + (r() - 0.5) * 0.14, axis, 0, r()];
  const granV = (k = 0.5) => [k + r() * 0.25, 0.35 + age * 0.45, 0, r()];
  const postV = (k = tone) => [0.16 + k * 0.2 + (r() - 0.5) * 0.05, 0, 0.5, r()];
  return { r, T, at, woodV, granV, postV, tone, age };
}

// a tiled gable roof from x0 to x1, its eaves at zF (front) and zB (back) at height yE, pitch k; ridge with curled ends
export function gableRoof(L, H, x0, x1, zF, zB, yE, k, t, o = {}) {
  const zc = (zF + zB) / 2, yR = yE + ((zF - zB) / 2) * k;
  const tt = { tone: 0.5 + (H.tone - 0.5) * 0.3, lichen: H.age, sag: (zF - zB) * 0.02, scale: o.scale ?? 1 };
  tileSlope(L, x0, x1, [yE, zF], [yR, zc + 0.02], 1, H.T(t), 0.012 * (o.speed ?? 1), tt);
  tileSlope(L, x0, x1, [yE, zB], [yR, zc - 0.02], -1, H.T(t + 0.3), 0.012 * (o.speed ?? 1), tt);
  L.box('ridge', x0 - 0.05, x1 + 0.05, yR - 0.04, yR + 0.1, zc - 0.18, zc + 0.18, H.at(t + 0.7, 0.4, MODE.DROP, 0.8), [0, 0, H.tone, H.age * H.r()]);
  L.box('ridge', x0, x1, yR + 0.1, yR + 0.3, zc - 0.1, zc + 0.1, H.at(t + 0.75, 0.4, MODE.DROP, 0.8), [0, 1, H.tone, H.age * H.r()]);
  if (o.curl !== false) for (const s of [-1, 1]) L.add('curl', [s > 0 ? x1 - 0.2 : x0 + 0.2, yR + 0.12, zc], [0, s * Math.PI / 2, 0], [0.2, o.curl ?? 1.0, (o.curl ?? 1.0) * 1.1], H.at(t + 0.85, 0.35), [0, 0, H.tone, H.age]);
  // the boarding seen from below between the rafters, so an open shed shows a ceiling and not the sky
  for (const [za, zb] of [[zF, zc], [zB, zc]]) {
    const len = Math.hypot(zb - za, yR - yE), ang = Math.atan2(yR - yE, zb - za);
    L.add('wood', [(x0 + x1) / 2, (yE + yR) / 2 - 0.1, (za + zb) / 2], [-ang, 0, 0], [x1 - x0 - 0.1, 0.04, len], H.at(t - 0.1, 0.3), H.woodV(2, H.tone * 0.6));
  }
  return yR;
}

// a board on the front: a sign on two posts, or hung under an eave
export function board(L, H, idx, x, y, z, w, tt, standing) {
  if (standing) for (const s of [-1, 1]) L.add('post', [x + s * (w / 2 - 0.05), y / 2, z], [0, 0, 0], [0.12, y + 0.3, 0.12], H.at(tt, 0.4, MODE.RISE), H.postV(0.2));
  L.add('sign', [x, y, z + (standing ? 0.07 : 0)], [0, 0, 0], [w, w / 4, 0.07], H.at(tt + 0.3, 0.35, MODE.DROP, 0.5), [idx, 0, 0, H.r()]);
}

// a lantern on a cord below yTop (body sx by sy)
export function lantern(L, H, x, yTop, z, sx, sy, tt, v) {
  L.add('wood', [x, yTop - 0.06, z], [0, 0, 0], [0.016, 0.12, 0.016], H.at(tt, 0.3, MODE.RISE), H.woodV(0, 0.1));
  L.add('lantern', [x, yTop - 0.12 - 0.62 * sy, z], [0, 0, 0], [sx, sy, sx], H.at(tt + 0.1, 0.45), v);
}

// a log, lying along x (or z): bark on its length, sawn ends pale with rings (wood shader, vVar.y = 3)
export function log(L, H, x, y, z, len, d, tt, alongZ = false) {
  L.add('post', [x, y, z], alongZ ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], [d, len, d], H.at(tt, 0.3, MODE.DROP, 0.6), [0.3 + H.r() * 0.4, 3, 0.5, H.r()]);
}

// a box of bare grey brick (the plaster shader's brick, all the lime gone)
export function brick(L, H, x0, x1, y0, y1, z0, z1, tt, mode = MODE.RISE) {
  L.box('plaster', x0, x1, y0, y1, z0, z1, H.at(tt, 0.35, mode, mode === MODE.DROP ? 0.4 : 0), [2 + H.age * 0.7, y0, 0, H.r()]);
}

// a bamboo pole from a to b, d thick, its nodes showing
export function bamboo(L, H, a, b, d, tt, tone = 0.3) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  const pitch = Math.acos(Math.min(Math.max(dy / len, -1), 1)), yaw = Math.atan2(dx, dz);
  L.add('sbox', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [pitch, yaw, 0], [d, len, d], H.at(tt, 0.35, MODE.POP), [64, tone + H.r() * 0.3, 0, H.r()]);
}
