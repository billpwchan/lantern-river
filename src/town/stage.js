// 水上戏台: an opera stage built out over the canal from its wall, as at 乌镇. Granite piers stand in the water under a
// timber floor; a square front stage open on three sides under a 歇山 roof (a hipped skirt with flying corners, a gable
// above it), its carved architrave hung with the plaque 鏡花水月, couplets on its front posts; behind a screen with
// the doors 出將 and 入相, the dressing room under a lean-to, and steps down to the lane. At dusk its lanterns and the
// stage itself light up: the night's centrepiece, played to the boats.
import * as THREE from 'three';
import { MODE } from './kit/state.js';
import { PartList, tileSlope } from './house/part-list.js';
import { eaveFor, roofFace, merge, rotZ, sub3, mid, turned } from './tower.js';
import { seeded, BED_Y, LAND_Y } from '../land/site.js';

export function stageSpec(seed, over = {}) {
  const r = seeded(seed * 7907 + 13);
  return { seed, kind: 'stage', a: 1.85 + r() * 0.1, age: 0.3 + r() * 0.5, tone: 0.3 + r() * 0.25, ...over };
}

// the stage's own measures, from its back edge on the canal wall (z 0) out over the water (+z)
function frame(spec) {
  const a = spec.a; // half the front stage, post to post
  const zB = 1.9; // the screen, between the dressing room and the stage
  const zc = zB + a; // the stage's middle
  const ro = a + 1.1, out = 0.68;
  const zEave = zc + ro + out;
  return { a, zB, zc, ro, out, bw: a + 0.45, hz: zEave / 2, hx: ro + out * 0.9 };
}

export function stageFootprint(spec) {
  const F = frame(spec);
  return { hx: F.hx, hz: F.hz };
}

export function stageParts(spec, speed = 1) {
  const L = new PartList();
  // speed scales the schedule as a house's does: 0.35 is a quick rebuild
  const S = (t) => t * speed;
  const r = seeded(spec.seed * 5419 + 7);
  const { a, zB, zc, ro, out, bw, hz } = frame(spec);
  const age = spec.age, tone = spec.tone, lich = 0.25 + age * 0.5;
  const sd = (spec.seed * 0.6180339887) % 1;
  const at = (t, dur = 0.35, mode = MODE.POP, dy = 0) => ({ t: S(t), dur: S(dur), dy, mode });
  const woodV = (axis, k = tone) => [0.2 + k * 0.55 + (r() - 0.5) * 0.12, axis, 0, r()];
  const granV = (k = 0.5) => [k + r() * 0.25, 0.4 + age * 0.45, 0, r()];
  const wallV = (foot) => [age, foot, 0, sd];
  const mossW = () => age * (0.35 + 0.65 * r());
  const timber = 0.16 + tone * 0.2;
  const postV = () => [timber + (r() - 0.5) * 0.05, 0, 0.5, r()];

  const yF = LAND_Y + 0.9; // the stage floor
  const zF = zc + a + 0.32; // its front edge
  const yT = yF + 3.15; // the post tops
  const yL = LAND_Y; // the lane

  // ---- the piers: granite pillars from the canal bed, capped, a row under each line of posts
  const pierZ = [0.45, zB, zc, zc + a];
  const pierX = [-a, 0, a];
  let k = 0;
  for (const z of pierZ)
    for (const x of z < 1 ? [-bw + 0.2, 0, bw - 0.2] : pierX) {
      const tp = 0.1 + k++ * 0.05;
      L.box('granite', x - 0.16, x + 0.16, BED_Y, yF - 0.5, z - 0.16, z + 0.16, at(tp, 0.45, MODE.RISE), granV(0.45));
      L.box('granite', x - 0.24, x + 0.24, yF - 0.5, yF - 0.42, z - 0.24, z + 0.24, at(tp + 0.25, 0.3, MODE.DROP, 0.8), granV(0.55));
    }
  L.sketchBox(-bw, bw, 0, yF, 0, zF);
  // the beams over them and the floor; the front of the floor faced with a carved apron
  let t = 0.9;
  // granite lintels from pier to pier along the stage, timber joists across
  for (const x of [-a, 0, a]) L.box('granite', x - 0.14, x + 0.14, yF - 0.42, yF - 0.22, 0.2, zc + a + 0.2, at(t, 0.35, MODE.DROP, 1), granV(0.55));
  for (const z of pierZ) L.box('wood', -(z < 1 ? bw : a + 0.3), z < 1 ? bw : a + 0.3, yF - 0.3, yF - 0.14, z - 0.09, z + 0.09, at(t + 0.15, 0.35, MODE.DROP, 1), woodV(1));
  t += 0.4;
  L.box('wood', -a - 0.32, a + 0.32, yF - 0.14, yF, zB - 0.1, zF, at(t, 0.4, MODE.DROP, 0.6), woodV(2, tone * 0.8));
  L.box('wood', -bw, bw, yF - 0.14, yF, 0.2, zB, at(t + 0.05, 0.4, MODE.DROP, 0.6), woodV(1, tone * 0.8));
  for (const s of [-1, 1]) L.box('wood', s > 0 ? a + 0.26 : -a - 0.32, s > 0 ? a + 0.32 : -a - 0.26, yF - 0.42, yF - 0.14, zB, zF, at(t + 0.15), woodV(2));
  L.box('wood', -a - 0.32, a + 0.32, yF - 0.42, yF - 0.14, zF - 0.06, zF, at(t + 0.15), woodV(1));
  L.add('lattice', [0, yF - 0.28, zF + 0.004], [0, 0, 0], [2 * a + 0.4, 0.2, 1], at(t + 0.25), [8, 0, tone, r() * 0.99]);
  for (const s of [-1, 1]) L.add('lattice', [s * (a + 0.324), yF - 0.28, (zB + zF) / 2], [0, s * Math.PI / 2, 0], [zF - zB - 0.1, 0.2, 1], at(t + 0.25), [8, 0, tone, r() * 0.99]);
  // steps up from the lane to the dressing room's door
  for (let i = 0; i < 5; i++) {
    const z0 = -0.95 + 0.22 * i;
    L.box('granite', -0.65, 0.65, yL - 0.2, yL + 0.18 * (i + 1), z0, 0.22, at(t + 0.1 + i * 0.06, 0.3, MODE.DROP, 0.6), granV(0.55));
  }
  t += 0.5;

  // ---- the posts: four round ones carrying the stage roof on drum bases, and the dressing room's corners
  const tPost = t;
  for (const [x, z] of [[-a, zB], [a, zB], [-a, zc + a], [a, zc + a]]) {
    L.add('granite', [x, yF + 0.09, z], [0, 0, 0], [0.42, 0.18, 0.42], at(t, 0.3), granV(0.6));
    L.add('granite', [x, yF + 0.09, z], [0, Math.PI / 4, 0], [0.42, 0.18, 0.42], at(t, 0.3), granV(0.6));
    L.add('post', [x, (yF + 0.18 + yT) / 2, z], [0, 0, 0], [0.28, yT - yF - 0.18, 0.28], at(t + 0.1, 0.5, MODE.RISE), postV());
    L.sketch([x, (yF + yT) / 2, z], [0, 0, 0], [0.28, yT - yF, 0.28]);
    t += 0.06;
  }
  const yD = yF + 2.55; // the dressing room's wall plate
  for (const x of [-bw, bw]) L.add('post', [x, (yF + yD) / 2, 0.3], [0, 0, 0], [0.2, yD - yF, 0.2], at(t, 0.4, MODE.RISE), postV());
  t += 0.35;

  // ---- the architraves (额枋) round the three open sides, a carved frieze on each, brackets (雀替) under their ends,
  // and the hanging valance (挂落) of thin sticks under that
  const tB = t;
  const beam = (len, put) => {
    put('wood', len, yT - 0.34, yT, 0.22, woodV(1, tone * 0.85));
    put('wood', len + 0.2, yT, yT + 0.13, 0.32, woodV(1, tone * 0.85));
    put('lattice', len - 0.5, yT - 0.29, yT - 0.05, 0.002, [8, 0, tone, r() * 0.99]);
  };
  // the front, along x at z = zc + a
  {
    const z = zc + a;
    L.box('wood', -a, a, yT - 0.34, yT, z - 0.11, z + 0.11, at(tB, 0.35, MODE.DROP, 1), woodV(1, tone * 0.85));
    L.box('wood', -a - 0.1, a + 0.1, yT, yT + 0.13, z - 0.16, z + 0.16, at(tB + 0.1, 0.35, MODE.DROP, 1), woodV(1, tone * 0.85));
    L.add('lattice', [0, yT - 0.17, z + 0.112], [0, 0, 0], [2 * a - 0.5, 0.24, 1], at(tB + 0.2), [8, 0, tone, r() * 0.99]);
    L.sketchBox(-a, a, yT - 0.34, yT + 0.13, z - 0.16, z + 0.16);
  }
  for (const s of [-1, 1]) {
    const x = s * a;
    L.box('wood', x - 0.11, x + 0.11, yT - 0.34, yT, zB, zc + a, at(tB + 0.05, 0.35, MODE.DROP, 1), woodV(2, tone * 0.85));
    L.box('wood', x - 0.16, x + 0.16, yT, yT + 0.13, zB - 0.1, zc + a + 0.1, at(tB + 0.15, 0.35, MODE.DROP, 1), woodV(2, tone * 0.85));
    L.add('lattice', [x + s * 0.112, yT - 0.17, zc], [0, s * Math.PI / 2, 0], [2 * a - 0.5, 0.24, 1], at(tB + 0.2), [8, 0, tone, r() * 0.99]);
  }
  // a beam across the back over the screen
  L.box('wood', -a, a, yT - 0.34, yT, zB - 0.11, zB + 0.11, at(tB + 0.1, 0.35, MODE.DROP, 1), woodV(1, tone * 0.85));
  // brackets: two stepped blocks out from each post under the beam, on the front and on the sides
  const bracket = (x, z, dx, dz, tt) => {
    for (const [len, h, y] of [[0.75, 0.16, yT - 0.42], [0.48, 0.12, yT - 0.56]]) {
      const cx = x + dx * len / 2, cz = z + dz * len / 2;
      L.box('wood', cx - (dx ? len / 2 : 0.05), cx + (dx ? len / 2 : 0.05), y, y + h, cz - (dz ? len / 2 : 0.05), cz + (dz ? len / 2 : 0.05), at(tt, 0.3), woodV(dx ? 1 : 2, tone * 0.7));
    }
  };
  for (const s of [-1, 1]) {
    bracket(s * a, zc + a, -s, 0, tB + 0.3);
    bracket(s * a, zc + a, 0, -1, tB + 0.32);
    bracket(s * a, zB, 0, 1, tB + 0.34);
  }
  // valances: the front, then each side
  const valance = (len, put, tt) => {
    const xv = len / 2 - 0.5, yb = yT - 0.34 - 0.32;
    put(-xv, xv, yb, yb + 0.04, 0.04, tt);
    const nv = Math.max(6, Math.round((2 * xv) / 0.2));
    for (let i = 0; i <= nv; i++) {
      const x = -xv + (i * 2 * xv) / nv;
      put(x - 0.016, x + 0.016, yb, yT - 0.34, 0.036, tt + 0.05);
      if (i < nv) {
        const ym = yb + (i % 2 ? 0.11 : 0.2);
        put(x, x + (2 * xv) / nv, ym, ym + 0.03, 0.032, tt + 0.08);
      }
    }
  };
  valance(2 * a, (x0, x1, y0, y1, d, tt) => L.box('wood', x0, x1, y0, y1, zc + a - d / 2, zc + a + d / 2, at(tt, 0.25), woodV(1, tone * 0.7)), tB + 0.45);
  for (const s of [-1, 1]) valance(2 * a, (x0, x1, y0, y1, d, tt) => L.box('wood', s * a - d / 2, s * a + d / 2, y0, y1, zc + x0, zc + x1, at(tt, 0.25), woodV(2, tone * 0.7)), tB + 0.5);
  t = tB + 0.7;

  // ---- the plaque over the stage, and the couplets on the front posts (sign atlas cells 8-12: kit.js stageAtlas)
  L.add('sign', [0, yT - 0.12, zc + a + 0.2], [0.12, 0, 0], [1.75, 0.5, 0.07], at(t + 0.4, 0.4, MODE.DROP, 0.6), [8, 0, 0, r()]);
  L.box('wood', -0.95, 0.95, yT - 0.4, yT + 0.16, zc + a + 0.12, zc + a + 0.15, at(t + 0.35), woodV(1, 0.2));
  for (const s of [-1, 1]) L.add('sign', [s * a, yF + 1.65, zc + a + 0.155], [0, 0, 0], [0.24, 1.95, 0.03], at(t + 0.5, 0.35, MODE.DROP, 0.4), [s > 0 ? 11 : 12, 0, 0, r()]);

  // ---- the screen between the stage and the dressing room: panels and a carved transom, the doors 出將 (the
  // audience's left) and 入相 with their boards and door curtains
  const tS = t;
  const dw = 0.8, dh = 2.1, xd = a - 0.3 - dw / 2;
  {
    const z = zB, yTop = yT - 0.34;
    const panels = [[-a + 0.14, -xd - dw / 2], [-xd + dw / 2, xd - dw / 2], [xd + dw / 2, a - 0.14]];
    for (const [x0, x1] of panels) L.box('wood', x0, x1, yF, yF + dh, z - 0.05, z + 0.05, at(tS, 0.4, MODE.RISE), woodV(0, tone * 0.7));
    L.box('wood', -a + 0.14, a - 0.14, yF + dh, yTop, z - 0.05, z + 0.05, at(tS + 0.1, 0.4, MODE.RISE), woodV(1, tone * 0.7));
    L.add('lattice', [0, (yF + dh + yTop) / 2, z + 0.055], [0, 0, 0], [2 * a - 0.5, yTop - yF - dh - 0.14, 1], at(tS + 0.2), [3, 0, tone, r() * 0.99]);
    // the middle panel carved in three tall leaves of 万字
    const xm = xd - dw / 2 - 0.12;
    for (let i = 0; i < 3; i++) {
      const x0 = -xm + (i * 2 * xm) / 3, x1 = -xm + ((i + 1) * 2 * xm) / 3;
      L.add('lattice', [(x0 + x1) / 2, yF + dh / 2 + 0.1, z + 0.055], [0, 0, 0], [x1 - x0 - 0.08, dh - 0.4, 1], at(tS + 0.25 + i * 0.05), [8, 0, tone, r() * 0.99]);
    }
    L.sketchBox(-a, a, yF, yTop, z - 0.05, z + 0.05);
    for (const s of [-1, 1]) {
      const xc = s * xd;
      // the door frame, its board above, and a red curtain hung in it
      for (const e of [-1, 1]) L.box('wood', xc + e * dw / 2 - 0.05, xc + e * dw / 2 + 0.05, yF, yF + dh, z - 0.07, z + 0.07, at(tS + 0.15), woodV(0, 0.25));
      L.box('wood', xc - dw / 2 - 0.05, xc + dw / 2 + 0.05, yF + dh - 0.06, yF + dh + 0.04, z - 0.07, z + 0.07, at(tS + 0.15), woodV(1, 0.25));
      L.add('sign', [xc, yF + dh + 0.24, z + 0.1], [0, 0, 0], [0.62, 0.3, 0.04], at(tS + 0.45, 0.35, MODE.DROP, 0.4), [s < 0 ? 9 : 10, 0, 0, r()]);
      L.add('cloth', [xc, yF + dh - 0.08, z + 0.09], [0, 0, 0], [dw - 0.08, dh - 0.32, 1], at(tS + 0.5, 0.4), [-1, 0.5, 0.6, r()]);
    }
  }
  // the dressing room: lime walls round it under a lean-to, a door at the top of the steps, a lit window each side
  {
    const z0 = 0.2, z1 = 0.32, yTop = yD;
    L.box('plaster', -bw, -0.55, yF, yTop, z0, z1, at(tS + 0.1, 0.5, MODE.RISE), wallV(yF));
    L.box('plaster', 0.55, bw, yF, yTop, z0, z1, at(tS + 0.1, 0.5, MODE.RISE), wallV(yF));
    L.box('plaster', -0.55, 0.55, yF + 2.05, yTop, z0, z1, at(tS + 0.2, 0.4, MODE.RISE), wallV(yF + 2.05));
    L.box('wood', -0.62, 0.62, yF + 2.0, yF + 2.1, z0 - 0.04, z1 + 0.02, at(tS + 0.25), woodV(1, 0.3));
    L.add('lattice', [0, yF + 1.0, (z0 + z1) / 2], [0, Math.PI, 0], [1.08, 2.0, 1], at(tS + 0.3), [16, 0.6 * 0.99 + 4 + 8 * 5, tone, r() * 0.999 + 63 + 64 * 28]);
    for (const s of [-1, 1]) {
      const x = s * bw;
      L.box('plaster', x - 0.06, x + 0.06, yF, yTop, z1, zB - 0.06, at(tS + 0.15, 0.5, MODE.RISE), wallV(yF));
      L.add('lattice', [x + s * 0.065, yF + 1.45, (z1 + zB) / 2], [0, s * Math.PI / 2, 0], [1.0, 0.8, 1], at(tS + 0.35), [4, 0.85 * 0.99 + 5 + 8 * 5, tone, r() * 0.999 + 63 + 64 * 28]);
      L.box('granite', x - 0.12 * -s, x + s * 0.14, yF + 1.0, yF + 1.06, (z1 + zB) / 2 - 0.58, (z1 + zB) / 2 + 0.58, at(tS + 0.35), granV(0.6));
      (L.lights = L.lights || []).push({ c: [x + s * 0.12, yF + 1.45, (z1 + zB) / 2], n: [s, 0, 0], kind: 'window', w: 1.0, power: 0.9, t: S(tS + 1) });
    }
    // the lean-to roof from under the stage's back eave down over the lane
    const lo = [yF + 2.42, -0.5], hi = [yF + 3.08, zB - 0.05];
    tileSlope(L, -bw - 0.25, bw + 0.25, lo, hi, -1, S(tS + 0.6), S(0.012), { tone: 0.5 + (tone - 0.5) * 0.3, lichen: lich, sag: 0.04, scale: 0.95 });
    L.box('ridge', -bw - 0.25, bw + 0.25, hi[0] - 0.04, hi[0] + 0.1, zB - 0.2, zB + 0.02, at(tS + 1.1, 0.3, MODE.DROP, 0.5), [0, 1, tone, mossW()]);
  }
  t = tS + 1.2;

  // ---- the stage roof: a ceiling stepped up into a caisson (藻井) over the middle, then the hipped skirt with its
  // flying corners and a lantern under each, then the gable on top with its lime pediments and the ridge
  {
    const yC = yT + 0.13;
    L.box('wood', -a + 0.1, a - 0.1, yC, yC + 0.05, zB + 0.1, zc + a - 0.1, at(t, 0.3), woodV(1, tone * 0.6));
    for (let i = 0; i < 3; i++) {
      const rr = (a - 0.5) * (1 - i * 0.28), y = yC - 0.06 - i * 0.1;
      for (let j = 0; j < 8; j++) {
        const ang = (j * Math.PI) / 4, w = 2 * rr * Math.tan(Math.PI / 8);
        L.add('wood', [Math.sin(ang) * rr, y + 0.03, zc + Math.cos(ang) * rr], [0, ang, 0], [w + 0.05, 0.1, 0.12], at(t + 0.1 + i * 0.08 + j * 0.01, 0.25), woodV(1, tone * (0.5 + i * 0.15)));
      }
    }
  }
  const ri = a * 0.6;
  const f = {
    n: 4, S, seed: spec.seed * 23, ro, ri, lift: 1.25, out, flat: 0.06, pow: 2.0, sag: 0.34,
    pool: 'tile', tone: 0.5 + (tone - 0.5) * 0.3, lichen: lich, wood: timber, dur: S(0.45), wave: S(0.008),
    hipH: 0.18, curl: 1.5, curlW: 0.2, beamIn: 1.3, bell: true, full: true, lamp: 1.3,
  };
  const rise = (ro - ri) * 0.52;
  f.y = eaveFor({ ...f, y: 0, yt: rise }, a, yT + 0.5);
  f.yt = f.y + rise;
  const R = new PartList();
  const tR = t + 0.4;
  for (let q = 0; q < 4; q++) {
    const sub = new PartList();
    roofFace(sub, { ...f, t0: S(tR + 0.5 + q * 0.12), tR: S(tR + q * 0.05), tH: S(tR + 1.7 + q * 0.06) });
    merge(R, sub, q * Math.PI / 2);
  }
  const yt = f.yt, yR = yt + ri * 0.95;
  t = tR + 2.0;
  // the gable: its two slopes, the lime pediments (山花) at each end with the small ridge (博脊) along their feet, the
  // barge boards, and the ridge with its curled ends and a gourd at its middle
  const gx = ri + 0.32;
  for (const s of [1, -1]) tileSlope(R, -gx, gx, [yt - 0.03, s * (ri + 0.08)], [yR, s * 0.02], s, S(t + (s > 0 ? 0 : 0.35)), S(0.012), { tone: f.tone, lichen: lich, sag: 0.05 });
  for (const s of [-1, 1]) {
    R.add('gable', [s * (ri - 0.03), (yt + yR) / 2 - 0.01, 0], [0, 0, 0], [0.1, yR - yt, 2 * ri], at(t + 0.2, 0.5, MODE.RISE), wallV(yt));
    R.box('ridge', s * ri - 0.1, s * ri + 0.1, yt - 0.06, yt + 0.12, -ri, ri, at(t + 0.5, 0.3, MODE.DROP, 0.5), [0, 1, f.tone, mossW()]);
    for (const e of [-1, 1]) {
      const p0 = [s * gx, yt - 0.06, e * (ri + 0.12)], p1 = [s * gx, yR + 0.06, 0];
      const d = sub3(p1, p0);
      R.add('wood', mid(p0, p1), rotZ(d[0], d[1], d[2]), [0.06, 0.24, Math.hypot(d[0], d[1], d[2]) + 0.1], at(t + 0.55, 0.3), woodV(2, tone * 0.6));
    }
    // a carved fish (悬鱼) hung at the pediment's apex
    R.box('wood', s * (gx + 0.02) - 0.03, s * (gx + 0.02) + 0.03, yR - 0.55, yR - 0.05, -0.12, 0.12, at(t + 0.6), woodV(0, tone * 0.6));
  }
  t += 0.8;
  R.box('ridge', -gx - 0.05, gx + 0.05, yR - 0.04, yR + 0.12, -0.2, 0.2, at(t, 0.45, MODE.DROP, 1), [0, 0, f.tone, mossW()]);
  R.box('ridge', -gx, gx, yR + 0.12, yR + 0.4, -0.11, 0.11, at(t + 0.1, 0.45, MODE.DROP, 1), [0, 1, f.tone, mossW()]);
  R.box('ridge', -gx + 0.02, gx - 0.02, yR + 0.4, yR + 0.46, -0.15, 0.15, at(t + 0.2, 0.4, MODE.DROP, 0.8), [0, 0, f.tone, mossW()]);
  for (const s of [-1, 1]) R.add('curl', [s * (gx - 0.15), yR + 0.14, 0], [0, s * Math.PI / 2, 0], [0.24, 1.7, 1.9], at(t + 0.35, 0.4), [0, 0, f.tone, age]);
  turned(R, yR + 0.46, [[0.42, 0.1], [0.3, 0.1], [0.4, 0.22], [0.16, 0.08], [0.28, 0.24], [0.1, 0.1], [0.05, 0.22]], S(t + 0.45), S, [0.04, 0, 0.5, 0.5]);
  R.sketch([0, (f.y + yR) / 2, 0], [0, Math.PI / 4, 0], [2 * (ro + out) * 0.8, yR - f.y + 0.5, 2 * (ro + out) * 0.8]);
  const _t = new THREE.Matrix4().makeTranslation(0, 0, zc);
  for (const p of R.parts) { p.m.premultiply(_t); L.parts.push(p); }
  for (const m of R.outline) { m.premultiply(_t); L.outline.push(m); }
  t += 0.6;

  // ---- lanterns: a great pair inside the front posts carrying 福 in gold, a row of small ones along the front eave,
  // a pair at the dressing room's door; and the stage's own light
  const lantern = (x, yTop, z, sx, sy, tt, v, cord = 0.14, own = false) => {
    L.add('wood', [x, yTop - cord / 2, z], [0, 0, 0], [0.018, cord, 0.018], at(tt, 0.3, MODE.RISE), woodV(0, 0.1));
    L.add('lantern', [x, yTop - cord - 0.62 * sy, z], [0, 0, 0], [sx, sy, sx], at(tt + 0.1, 0.45), v);
    if (own) L.parts[L.parts.length - 1].ownLamp = true;
  };
  for (const s of [-1, 1]) lantern(s * (a - 0.62), yT - 0.62, zc + a - 0.3, 0.6, 0.72, t + (s > 0 ? 0.08 : 0), [9, 1, 3, r()], 0.1);
  {
    const ye = f.y - 0.12;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x = -a + 0.25 + ((i + 0.5) * (2 * a - 0.5)) / n;
      lantern(x, ye, zc + ro - 0.1, 0.28, 0.34, t + 0.2 + i * 0.04, [0, 1, 0.1 + r() * 0.2, r()], 0.06, true);
    }
    for (const x of [-a * 0.5, a * 0.5]) L.lights = (L.lights || []).concat([{ c: [x, ye - 0.4, zc + ro - 0.1], kind: 'lantern', t: S(t + 0.6), power: 1.4 }]);
  }
  for (const s of [-1, 1]) lantern(s * 0.95, yF + 2.4, -0.05, 0.36, 0.42, t + 0.3, [9, 1, 0, r()], 0.08);
  L.lights.push({ c: [0, yF + 2.3, zc + 0.2], kind: 'lamp', t: S(t + 0.5), power: 1.8, col: [1, 0.62, 0.32] });
  for (const x of [-a + 1.0, a - 1.0]) L.lights.push({ c: [x, yF + 0.7, zF - 0.5], kind: 'lamp', t: S(t + 0.55), power: 0.5, col: [1, 0.55, 0.25] });

  // the whole stage from its back edge (z 0 in all the above) to the footprint's centre
  const _c = new THREE.Matrix4().makeTranslation(0, 0, -hz);
  for (const p of L.parts) p.m.premultiply(_c);
  for (const m of L.outline) m.premultiply(_c);
  for (const l of L.lights) l.c[2] -= hz;
  // where the life of the stage happens, in the same frame: the boards, the doors, the audience's water in front
  L.stage = {
    floor: { x0: -a, x1: a, z0: zB + 0.15 - hz, z1: zF - hz, y: yF },
    doors: [[-xd, zB - hz], [xd, zB - hz]],
    steps: { x: 0, z0: -0.95 - hz, z1: 0.22 - hz, yLane: yL, yTop: yF },
    front: [0, 0, 1],
  };
  return L;
}
