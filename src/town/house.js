// A Jiangnan house (民居) as a list of parts in its own frame: origin at the middle of the footprint on the ground,
// +z the front (toward the water or the lane), x along the frontage. Each part carries when it arrives, so the house
// assembles in the order it is really built: granite plinth, timber frame, walls and fronts, rafters, tiles laid from
// the eaves up, the ridge and the gable copings, then the lanterns and the things of the people who live there.
import * as THREE from 'three';
import { MODE } from './kit/state.js';
import { seeded } from '../land/site.js';
import { PartList, hash, tileSlope } from './house/part-list.js';
import { CY0, CK, corridorPlan } from './house/corridors.js';
import { houseSpec, footprint, COURT_D, HALL_D } from './house/plan.js';
import { lanternStyle, litRooms } from './house/lanterns.js';

// 院落大宅: the house as it stands, moved forward to keep its front; behind it a paved courtyard (天井) and across its
// back a low one-storey hall of the same household facing in on it, low enough that the court shows over it from
// behind. The court's side walls are kept low: one has a gateway under a little tiled roof (门楼), the other a pair of
// lattice windows (漏窗); in the court a water vat (太平缸) with lotus, a potted tree and pots, and lanterns at night
function courtHouse(spec, speed) {
  const L = houseParts({ ...spec, court: false }, speed);
  const ex = COURT_D + HALL_D, zW = spec.depth / 2, W = spec.bays * spec.bayW;
  const r = seeded(spec.seed * 5779 + 31);
  const T = (t) => t * speed;
  const at = (t, dur = 0.35, mode = MODE.POP, dy = 0) => ({ t: T(t), dur, dy, mode });
  const shift = (list, dz) => {
    const M = new THREE.Matrix4().makeTranslation(0, 0, dz);
    for (const p of list.parts) p.m.premultiply(M);
    for (const m of list.outline) m.premultiply(M);
    for (const l of list.lights || []) l.c = [l.c[0], l.c[1], l.c[2] + dz];
    for (const w of list.walls || []) w.c = [w.c[0], w.c[1], w.c[2] + dz];
  };
  shift(L, ex / 2);
  const t0 = L.duration / speed * 0.55;
  const hall = houseParts({
    ...houseSpec(spec.seed * 7 + 3, { storeys: 1, shop: false, tea: false, bays: spec.bays }),
    bayW: spec.bayW, depth: HALL_D, age: spec.age, tone: spec.tone, gable: spec.gable, ground: 'timber',
    corridor: null, court: false, plants: 0, firewood: false, laundry: false, hood: false, h1: 2.3, eave: 0.5, pitch: 0.42,
  }, speed);
  const zHall = ex / 2 - zW - COURT_D - HALL_D / 2;
  shift(hall, zHall);
  for (const p of hall.parts) { p.t += T(t0); L.parts.push(p); }
  for (const m of hall.outline) L.outline.push(m);
  for (const l of hall.lights || []) { l.t += T(t0); (L.lights = L.lights || []).push(l); }
  // the main house's back wall now faces the court: of the hall's faces only its back and gables are outside
  L.walls = (L.walls || []).filter((w) => w.kind !== 'back').concat((hall.walls || []));
  const zA = ex / 2 - zW, zB = zA - COURT_D, hW = 2.6, tc = t0 + 1.0;
  const age = spec.age, sd = (spec.seed * 0.6180339887) % 1, tone = 0.5 + (spec.tone - 0.5) * 0.3;
  const gV = (k = 0.5) => [k + r() * 0.25, 0.4 + age * 0.4, 0, r()];
  const gateSide = r() < 0.5 ? -1 : 1, zg = (zA + zB) / 2 + (r() - 0.5) * 0.6, gw = 0.65, gh = 2.15;
  const coping = (xc, z0, z1, y, out, tt) => {
    L.box('ridge', xc - 0.17, xc + 0.17, y, y + 0.1, z0, z1, at(tt, 0.3, MODE.DROP, 0.5), [0, 1, spec.tone, age * r()]);
    for (const e of [-1, 1]) tileSlope(L, z0, z1, [y + 0.02, xc + e * out], [y + 0.2, xc + e * 0.02], e, T(tt + 0.05), 0.01 * speed, { alongZ: true, pool: 'tileS', scale: 0.8, tone, lichen: age, dur: 0.3, noSketch: true });
  };
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? W / 2 - 0.06 : -W / 2 - 0.22, x1 = s > 0 ? W / 2 + 0.22 : -W / 2 + 0.06, xc = (x0 + x1) / 2, xo = s > 0 ? x1 : x0;
    L.box('granite', x0 - 0.03, x1 + 0.03, -0.3, 0.32, zB, zA, at(tc, 0.35, MODE.DROP, 0.6), gV());
    const pl = (za, zb, y0, y1, tt) => L.box('plaster', x0, x1, y0, y1, za, zb, at(tt, 0.5, MODE.RISE), [age, y0, 0, sd]);
    if (s === gateSide) {
      // the gateway: a granite frame, the wall raised over it under its own tiled roof, a lantern either face
      pl(zB, zg - gw, 0.32, hW, tc + 0.1);
      pl(zg + gw, zA, 0.32, hW, tc + 0.1);
      pl(zg - gw, zg + gw, gh + 0.14, hW + 0.55, tc + 0.15);
      for (const e of [-1, 1]) L.box('granite', x0 - 0.04, x1 + 0.04, 0.0, gh, zg + e * gw - (e > 0 ? 0.14 : 0), zg + e * gw + (e > 0 ? 0 : 0.14), at(tc + 0.2, 0.4, MODE.RISE), gV(0.6));
      L.box('granite', x0 - 0.05, x1 + 0.05, gh, gh + 0.16, zg - gw - 0.1, zg + gw + 0.1, at(tc + 0.3, 0.3, MODE.DROP, 0.5), gV(0.6));
      coping(xc, zB, zg - gw - 0.25, hW, 0.28, tc + 0.4);
      coping(xc, zg + gw + 0.25, zA, hW, 0.28, tc + 0.4);
      L.box('wood', x0 - 0.3, x1 + 0.3, hW + 0.42, hW + 0.55, zg - gw - 0.55, zg + gw + 0.55, at(tc + 0.45), [0.2 + spec.tone * 0.4, 2, 0, r()]);
      coping(xc, zg - gw - 0.7, zg + gw + 0.7, hW + 0.55, 0.75, tc + 0.5);
      for (const e of [-1, 1]) L.add('curl', [xc, hW + 0.68, zg + e * (gw + 0.55)], [0, e > 0 ? 0 : Math.PI, 0], [0.16, 0.7, 0.75], at(tc + 0.6), [0, 0, spec.tone, age]);
      for (const e of [-1, 1]) {
        const xl = xc + e * 0.62;
        L.add('wood', [xl, hW + 0.33, zg + gw * 0.55], [0, 0, 0], [0.016, 0.16, 0.016], at(tc + 0.7, 0.3, MODE.RISE), [0.1, 0, 0, r()]);
        L.add('lantern', [xl, hW + 0.25 - 0.62 * 0.42, zg + gw * 0.55], [0, 0, 0], [0.34, 0.42, 0.34], at(tc + 0.8, 0.45), [9 + (spec.seed % 8), 1, 0.2, r()]);
      }
      L.sketchBox(x0 - 0.3, x1 + 0.3, 0, hW + 1.0, zg - gw - 0.7, zg + gw + 0.7);
    } else {
      // two lattice windows in tile frames, seen from the lane and from the court
      pl(zB, zA, 0.32, hW, tc + 0.1);
      coping(xc, zB, zA, hW, 0.28, tc + 0.4);
      for (const k of [0, 1]) {
        const z = zB + COURT_D * (k ? 0.72 : 0.28), wy = 1.55, hw = 0.42, hh = 0.42;
        for (const e of [-1, 1]) {
          const xf = (e > 0 ? x1 : x0) + e * 0.006;
          L.add('lattice', [xf, wy, z], [0, e * Math.PI / 2, 0], [hw * 2, hh * 2, 1], at(tc + 0.5 + k * 0.1), [[5, 2, 6][(spec.seed + k) % 3], 0, 0.15, r() * 0.99]);
          for (const q of [-1, 1]) {
            L.box('ridge', xf - 0.03, xf + 0.03, wy - hh - 0.06, wy + hh + 0.06, z + q * (hw + 0.03) - 0.03, z + q * (hw + 0.03) + 0.03, at(tc + 0.55), [0, 0, spec.tone, age * 0.5]);
            L.box('ridge', xf - 0.03, xf + 0.03, wy + q * (hh + 0.03) - 0.03, wy + q * (hh + 0.03) + 0.03, z - hw - 0.06, z + hw + 0.06, at(tc + 0.55), [0, 0, spec.tone, age * 0.5]);
          }
        }
      }
      void xo;
    }
    L.sketchBox(x0, x1, 0, hW + 0.2, zB, zA);
  }
  const nx = Math.max(3, Math.round(W / 1.1)), nz = Math.max(3, Math.round(COURT_D / 1.0));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const xa = -W / 2 + 0.06 + (i * (W - 0.12)) / nx, za = zB + (j * COURT_D) / nz;
      L.box('granite', xa + 0.012, xa + (W - 0.12) / nx - 0.012, -0.2, 0.1, za + 0.012, za + COURT_D / nz - 0.012, at(tc + 0.2 + (i + j) * 0.02, 0.3, MODE.DROP, 0.4), [0.55 + r() * 0.25, 0.35 + age * 0.45, 0, r()]);
    }
  // the water vat (太平缸) on its stone, lotus in it, toward the side away from the gateway; a potted tree in the
  // corner by the gate; pots along the hall's step
  const zm = zA - 1.25, xv = -gateSide * (W / 2 - 1.15);
  L.box('granite', xv - 0.62, xv + 0.62, 0.1, 0.34, zm - 0.62, zm + 0.62, at(tc + 0.55, 0.35, MODE.DROP, 0.5), gV(0.55));
  L.add('ware', [xv, 0.34 + 0.48, zm], [0, r() * 6.28, 0], [1.15, 0.96, 1.15], at(tc + 0.6, 0.4), [6, 0, 0.9, r()]);
  const xt = gateSide * (W / 2 - 0.85), zt = zB + 0.9;
  L.add('plant', [xt, 0.1, zt], [0, r() * 6.28, 0], [2.1, 2.5, 2.1], at(tc + 0.75, 0.5), [0.9, 0.35, 0, r()]);
  for (let k = 0; k < 4; k++) {
    const x = -W / 2 + 0.7 + (k * (W - 1.4)) / 3, sc = 0.7 + r() * 0.3;
    if (Math.abs(x - xt) < 0.8 || Math.abs(x - xv) < 1.0) continue;
    L.add('plant', [x, 0.1, zB + 0.45], [0, r() * 6.28, 0], [sc, sc, sc], at(tc + 0.8 + k * 0.05, 0.4), [r(), r(), 0, r()]);
  }
  // a lamp in the court at night, its light on the paving and the walls
  (L.lights = L.lights || []).push({ c: [0, 2.3, (zA + zB) / 2], kind: 'lamp', t: T(tc + 0.9), power: 0.7 });
  L.court = { c: [xt, zt], r: 1.0 };
  return L;
}

// the house's parts. speed scales the whole schedule.
export function houseParts(spec, speed = 1) {
  if (spec.court) return courtHouse(spec, speed);
  const L = new PartList();
  L.ownOutline = true;
  let r = seeded(spec.seed * 104729 + 7);
  const T = (t) => t * speed;
  const at = (t, dur = 0.35, mode = MODE.POP, dy = 0) => ({ t: T(t), dur, dy, mode });
  const W = spec.bays * spec.bayW, D = spec.depth, zW = D / 2, wt = 0.32;
  const hp = 0.42; // plinth
  const two = spec.storeys === 2;
  // a covered corridor (廊棚) in front: the ground floor stands tall enough for its roof to slip under the eave or
  // the projecting floor, and the corridor takes over the waist eave, the door hood and the hanging lanterns
  const C = spec.corridor ? corridorPlan(spec) : null;
  const h1 = C ? Math.max(spec.h1 ?? 3.3, two ? 3.5 : 3.65) : spec.h1 ?? 3.3, h2 = spec.h2 ?? 2.8;
  const yF = hp + h1, yE = yF + (two ? h2 : 0); // upper floor, wall plate
  const ov = two && spec.upper === 'over' ? spec.ov : 0;
  const zU = zW + ov; // the front face of the top storey
  // roof: one concave slope a side from the eave tip to the ridge, centred between the back wall and the top front
  const zc = ov / 2, half = zW + ov / 2, eave = spec.eave ?? 0.95, Rn = half + eave;
  const k = spec.pitch ?? 0.54, sag = Rn * 0.045;
  const vW = eave / Rn;
  const yTip = yE + 0.24 - eave * k + sag * 4 * vW * (1 - vW);
  const yR = yTip + Rn * k;
  const roofY = (z) => { const v = 1 - Math.abs(z - zc) / Rn; return yTip + v * Rn * k - sag * 4 * v * (1 - v); };
  // where the season's things can go, noted as the front is built: the doorway, the front windows, the shop bays, the
  // things already standing at the foot of the front (x, half-width)
  const sea = { doors: [], wins: [], shop: [], ground: [], doorBay: -1, laundryBay: -1, lastOpen: 0 };
  const zTipF = zc + Rn, zTipB = zc - Rn;
  const age = spec.age, tone = spec.tone;
  const sd = (spec.seed * 0.6180339887) % 1;
  const xi = W / 2 - wt / 2; // inner faces of the gables
  const woodV = (axis, k0 = tone) => [0.2 + k0 * 0.55 + (r() - 0.5) * 0.15, axis, 0, r()];
  const mossW = () => age * (0.35 + 0.65 * r());
  const wallV = (foot, band = 0) => [age, foot, -band, sd];
  const postLines = [];
  for (let i = 0; i <= spec.bays; i++) postLines.push(-W / 2 + i * spec.bayW);
  const bayX = (i, inset = 0) => [Math.max(postLines[i], -xi) + inset, Math.min(postLines[i + 1], xi) - inset];
  const midBay = Math.floor(spec.bays / 2);
  const lats = spec.lats ?? [spec.lattice, spec.lattice2, spec.lattice, spec.lattice2];
  const latAt = (i, floor) => lats[(i + floor * 2) % lats.length];

  // ---- stage 0: the granite plinth, block by block around the footprint (blocks reach below grade for slopes)
  let t = 0;
  const course = (x0, z0, x1, z1, y0, y1, depth, k0) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / (0.95 + r() * 0.5)));
    const ang = Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n;
      const cx = x0 + (x1 - x0) * a, cz = z0 + (z1 - z0) * a;
      L.add('granite', [cx, (y0 + y1) / 2 + (r() - 0.5) * 0.012, cz], [0, -ang, 0], [len / n - 0.014, y1 - y0, depth], { t: T(t), dur: 0.42, dy: 1.4, mode: MODE.DROP }, [r(), 0.4 + age * 0.6, 0, r()]);
      t += 0.022 * k0;
    }
  };
  const px = W / 2 + 0.1, pz = zW + 0.12;
  course(-px - 0.12, pz + 0.55, px + 0.12, pz + 0.55, -0.6, hp, 0.62, 1); // front step (阶沿石)
  course(px, pz - 0.2, px, -pz, -0.6, hp, 0.45, 1);
  course(px, -pz, -px, -pz, -0.6, hp, 0.45, 1);
  course(-px, -pz, -px, pz - 0.2, -0.6, hp, 0.45, 1);
  L.sketch([0, (hp - 0.3) / 2, 0.275], [0, 0, 0], [2 * px, hp + 0.3, 2 * pz + 0.55]);
  L.box('granite', -px + 0.2, px - 0.2, hp - 0.12, hp - 0.02, -pz + 0.2, pz + 0.2, { t: T(t), dur: 0.4, mode: MODE.RISE }, [0.6, 0.2, 0, r()]);

  // ---- stage 1: timber frame
  t = Math.max(t, 0.75);
  const yTopG = two ? yF : yE; // top of the ground floor front
  const posts = [];
  for (const x of postLines) {
    const xx = Math.min(Math.max(x, -xi + 0.1), xi - 0.1);
    posts.push([xx, spec.ground === 'wall' ? zW - 0.17 : zW - 0.06, yTopG]);
    posts.push([xx, -zW + 0.1, yE]);
    if (two) posts.push([xx, spec.upper === 'wall' ? zW - 0.17 : zU - 0.07, yE]);
  }
  posts.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  for (const [x, z, top] of posts) {
    const from = top === yE && z > -0.5 && two ? yF : hp;
    L.add('post', [x, (from + top) / 2, z], [0, 0, 0], [0.2, top - from, 0.2], { t: T(t), dur: 0.5, mode: MODE.RISE }, woodV(0));
    t += 0.03;
  }
  t += 0.1;
  const beam = (x0, x1, y, z, hh = 0.28, dd = 0.2) => {
    L.box('wood', x0, x1, y - hh, y, z - dd / 2, z + dd / 2, { t: T(t), dur: 0.45, dy: 1.6, mode: MODE.DROP }, woodV(1));
    t += 0.05;
  };
  beam(-xi, xi, yTopG, zW - 0.06, 0.3, 0.22); // the front beam over the ground floor (额枋)
  beam(-xi, xi, yE, -zW + 0.1);
  if (two) beam(-xi, xi, yE, zU - 0.07, 0.26, 0.2);
  for (const x of postLines) {
    const xx = Math.min(Math.max(x, -xi + 0.1), xi - 0.1);
    L.add('wood', [xx, yE - 0.1, zc], [0, 0, 0], [0.18, 0.24, 2 * half], { t: T(t), dur: 0.45, dy: 1.6, mode: MODE.DROP }, woodV(2));
    t += 0.04;
  }
  for (const z of [zc - half * 0.5, zc + half * 0.5]) {
    L.add('wood', [0, roofY(z) - 0.22, z], [0, 0, 0], [2 * xi, 0.18, 0.18], { t: T(t), dur: 0.4, dy: 1.2, mode: MODE.DROP }, woodV(1));
    t += 0.04;
  }
  L.add('wood', [0, yR - 0.24, zc], [0, 0, 0], [2 * xi, 0.2, 0.2], { t: T(t), dur: 0.4, dy: 1.2, mode: MODE.DROP }, woodV(1));

  // ---- stage 2: walls
  t = Math.max(t, 1.9);
  const tWalls = t;
  const zFr = zTipF + 0.1, zBk = zTipB - 0.1; // gable ends
  const zLoF = zW + 0.9, zLoB = -zW - 0.32; // where the gable meets the ground, front and back
  const yCh = two ? yF - 0.12 : yE - 1.15; // above this the gable steps out over the lane on corbels (墀头)
  const gables = [-W / 2, W / 2];
  // a gable column from the plinth to `top` over z0..z1, cut back at the ground where it would stand in the lane
  // `slopeH`: a 硬山 gable's triangle stands on this column, so its streaks run on down from the verge
  const colV = (foot, band, slopeH, za, zb) => {
    const v = wallV(foot, band);
    if (slopeH) v[2] = 1000 + Math.floor(slopeH * 100) + (Math.max(-4.9, Math.min(4.9, (za + zb) / 2 - zc)) + 5) / 10;
    return v;
  };
  const column = (gx, z0, z1, top, tt, band, slopeH = 0) => {
    const x0 = gx - wt / 2, x1 = gx + wt / 2;
    const lo = Math.max(z0, zLoB), hi = Math.min(z1, zLoF);
    if (hi > lo) L.box('plaster', x0, x1, hp, top, lo, hi, { t: T(tt), dur: 0.7, mode: MODE.RISE }, colV(0, band, slopeH, lo, hi));
    for (const [a, b, s] of [[Math.max(z0, zLoF), z1, 1], [z0, Math.min(z1, zLoB), -1]]) {
      if (b - a < 0.02) continue;
      L.box('plaster', x0, x1, yCh, top, a, b, { t: T(tt + 0.2), dur: 0.6, mode: MODE.RISE }, colV(yCh - hp, band, slopeH, a, b));
      // the corbel under the overhang, three courses stepping in
      const zIn = s > 0 ? a : b, zOut = s > 0 ? b : a;
      for (let c = 0; c < 3; c++) {
        const zz = zIn + (zOut - zIn) * (1 - (c + 1) / 3.6);
        const cx0 = x0 + 0.02 * (c + 1), cx1 = x1 - 0.02 * (c + 1);
        L.box('plaster', cx0, cx1, yCh - 0.13 * (c + 1), yCh - 0.13 * c, Math.min(zIn, zz), Math.max(zIn, zz), { t: T(tt + 0.25 + c * 0.05), dur: 0.3, mode: MODE.POP }, wallV(yCh - 0.13 * (c + 1) - hp, 0.04));
      }
    }
  };
  const copings = [];
  if (spec.gable === 'step') {
    // 马头墙: a high middle and one or two steps down to each end, every top long and level
    const n = spec.levels;
    const reach = zFr - zc;
    const c0 = reach * (n === 2 ? 0.38 + spec.jit * 0.08 : 0.22 + spec.jit * 0.06);
    const sw = (reach - c0) / (n - 1);
    const tops = [yR + 0.55 + spec.jit * 0.12];
    for (let i = 1; i < n; i++) {
      const inner = c0 + (i - 1) * sw;
      tops.push(Math.min(tops[i - 1] - 0.7, roofY(zc + inner) + 0.6));
    }
    for (const gx of gables) {
      let tt = tWalls;
      column(gx, zc - c0, zc + c0, tops[0], tt, 0.16);
      L.sketchBox(gx - wt / 2, gx + wt / 2, hp, tops[0], zc - c0, zc + c0);
      copings.push({ x: gx, z0: zc - c0, z1: zc + c0, y: tops[0], ends: [-1, 1], k: 0 });
      for (let i = 1; i < n; i++) {
        tt += 0.15;
        const a = c0 + (i - 1) * sw, b = i === n - 1 ? reach : c0 + i * sw;
        for (const s of [-1, 1]) {
          const z0 = s > 0 ? zc + a : zc - b, z1 = s > 0 ? zc + b : zc - a;
          column(gx, z0, z1, tops[i], tt, 0.16);
          L.sketchBox(gx - wt / 2, gx + wt / 2, hp, tops[i], z0, z1);
          copings.push({ x: gx, z0, z1, y: tops[i], ends: [s], k: i });
        }
      }
    }
  } else {
    // 硬山: the gable follows the roof, a tiled verge along its top
    const yB = yTip - 0.1 * k + 0.3, yA = yB + (zFr - zc) * k;
    for (const gx of gables) {
      column(gx, zBk, zFr, yB, tWalls, 0, yA - yB);
      L.add('gable', [gx, (yB + yA) / 2, zc], [0, 0, 0], [wt, yA - yB, zFr - zBk], { t: T(tWalls + 0.45), dur: 0.6, mode: MODE.RISE }, [age, -1 - (yB - hp), 0, sd]);
      L.sketchBox(gx - wt / 2, gx + wt / 2, hp, yB, zBk, zFr);
      for (const s of [-1, 1]) L.sketch([gx, (yB + yA) / 2, zc + s * (zFr - zc) / 2], [s * Math.atan(k), 0, 0], [wt + 0.3, 0.08, Math.hypot(zFr - zc, yA - yB)]);
    }
    copings.push({ verge: true, yB, yA });
  }
  // on each gable's outer face: the iron ties (扒锔) that hold it to the purlins, and on some a small high window
  for (const sx of [-1, 1]) {
    const xf = sx * (W / 2 + wt / 2);
    const iron = [age * 0.15, 1, 0, 0.1];
    for (const dz of [0, -0.55, 0.55]) {
      if (dz !== 0 && r() < 0.35) continue;
      const zz = zc + dz * Rn * (0.8 + r() * 0.2), yy = roofY(zz) - 0.35;
      const yaw = sx * Math.PI / 2;
      L.add('wood', [xf + sx * 0.012, yy, zz], [0, yaw, 0], [0.34, 0.035, 0.022], at(tWalls + 0.6, 0.2, MODE.POP), iron);
      L.add('wood', [xf + sx * 0.018, yy, zz], [0, yaw, Math.PI / 4], [0.08, 0.08, 0.02], at(tWalls + 0.62, 0.2, MODE.POP), iron);
    }
    if (r() < 0.55) {
      const ww = 0.42 + r() * 0.2, wh = 0.5 + r() * 0.18;
      const wz = zc + (r() - 0.5) * Math.min(1.6, W * 0.2);
      const wy = two ? yF + h2 * (0.42 + r() * 0.12) : yE + 0.1;
      const f = 0.075, fx = xf + sx * 0.02;
      const gv = () => [0.55 + r() * 0.3, 0.3 + age * 0.4, 0, r()];
      const yaw = sx * Math.PI / 2;
      L.add('granite', [fx, wy + wh / 2 + f / 2, wz], [0, yaw, 0], [ww + 2 * f, f, 0.06], at(tWalls + 0.5, 0.3), gv());
      L.add('granite', [fx, wy - f / 2 - 0.02, wz], [0, yaw, 0], [ww + 0.22, f + 0.04, 0.1], at(tWalls + 0.5, 0.3), gv());
      for (const e of [-1, 1]) L.add('granite', [fx, wy, wz + e * (ww / 2 + f / 2)], [0, yaw, 0], [f, wh, 0.06], at(tWalls + 0.52, 0.3), gv());
      L.add('lattice', [xf + sx * 0.005, wy, wz], [0, yaw, 0], [ww, wh, 1], at(tWalls + 0.55), [r() < 0.5 ? 7 : 0, 0.55, tone, r()]);
    }
  }
  t = tWalls + 0.3;

  // the back, on the lane or the fields behind: each bay its own openings at its own height (a small high window, a
  // big lattice window sometimes propped open, a tall one, or blank lime), a back door with its steps down, on some
  // upper floors a timber bay (水阁) or a little balcony out on brackets, a bamboo pole of washing, a tiled hood.
  // Drawn with its own random stream so the front keeps its draws
  const backLaundry = [];
  {
    const rMain = r;
    r = seeded(spec.seed * 31337 + 5);
    const zB = -zW - 0.12, th = 0.28;
    const openings = [];
    const doorBay = r() < 0.5 ? 0 : spec.bays - 1;
    // window kinds bay by bay: 0 small and high, 1 big, 2 tall and narrow, 3 none; never the same twice running
    let lastK = -1;
    const pickK = (w = [0.38, 0.32, 0.16, 0.14]) => {
      let k = 0;
      for (let n = 0; n < 3; n++) {
        let u = r();
        k = 0;
        while (k < 3 && u >= w[k]) { u -= w[k]; k++; }
        if (k !== lastK) break;
      }
      lastK = k;
      return k;
    };
    // a two-storey house may carry a timber bay or a balcony on one upper bay, not over the door
    let outBay = -1, outKind = null;
    if (two && r() < 0.45) {
      outBay = spec.bays > 2 ? 1 + Math.floor(r() * (spec.bays - 2)) : (doorBay === 0 ? 1 : 0);
      outKind = r() < 0.6 ? 'bay' : 'balcony';
    }
    for (let i = 0; i < spec.bays; i++) {
      const [xa, xb] = bayX(i, 0.35);
      const bw = xb - xa;
      const win = (yMid, k = pickK()) => {
        let ww, wh, prop = false, dy = 0, frame = r() < 0.4 ? 'wood' : 'granite';
        if (k === 0) { ww = 0.5 + r() * 0.3; wh = 0.4 + r() * 0.22; dy = 0.15 + r() * 0.35; }
        else if (k === 1) { ww = Math.min(bw - 0.2, 1.0 + r() * 0.45); wh = 0.8 + r() * 0.3; prop = r() < 0.5; dy = -0.15; }
        else if (k === 2) { ww = 0.42 + r() * 0.12; wh = 1.05 + r() * 0.3; }
        else return null;
        const xc = xa + ww / 2 + 0.1 + r() * Math.max(0, bw - ww - 0.2);
        const y = yMid + dy + (r() - 0.5) * 0.25;
        return { x0: xc - ww / 2, x1: xc + ww / 2, y0: y - wh / 2, y1: y + wh / 2, kind: 'win', frame, prop, pat: latAt(i + 1, 1) };
      };
      if (i === doorBay) {
        const xd = xa + 0.05 + r() * Math.max(0, bw - 1.05);
        openings.push({ x0: xd, x1: xd + 0.95, y0: hp, y1: hp + 2.05, kind: 'door' });
        if (two) { const o = win(yF + h2 * 0.5, pickK([0.45, 0.3, 0.25, 0])); if (o) openings.push(o); }
      } else if (i === outBay) {
        // the bay's opening: the full width of the upper bay, closed by the bay's own front
        openings.push({ x0: xa + 0.05, x1: xb - 0.05, y0: yF + 0.05, y1: yE - 0.3, kind: outKind });
        const o = win(hp + h1 * 0.55, pickK([0.4, 0.2, 0.1, 0.3]));
        if (o && o.y1 < yF - 0.4) openings.push(o);
      } else {
        if (two) {
          const o = win(yF + h2 * (0.42 + r() * 0.12));
          if (o) openings.push(o);
          if (r() < 0.45) { const g = win(hp + h1 * 0.55, r() < 0.6 ? 0 : 2); if (g && g.y1 < yF - 0.35) openings.push(g); }
        } else {
          const o = win(hp + h1 * 0.55);
          if (o) openings.push(o);
        }
      }
    }
    wallWith(-xi, xi, hp, yE, zB, th, -1, openings, t + 0.1);
    L.sketchBox(-xi, xi, hp, yE, zB, zB + th);
    const tb = t + 0.6;
    const zo = zB; // the back face
    for (const o of openings) {
      if (o.kind === 'door') {
        // two granite steps down from the sill to the ground, and on some a small tiled hood
        const xa = o.x0 - 0.2, xb = o.x1 + 0.2;
        sea.back = { x0: o.x0, x1: o.x1, y1: o.y1, z: zo, hood: null, clear: !openings.some((q) => q !== o && q.y0 < o.y1 + 1.3 && q.x1 > o.x1 - 0.2 && q.x0 < o.x1 + 1.0) };
        L.box('granite', xa, xb, -0.3, 0.36, zo - 0.46, zo - 0.18, at(tb, 0.35, MODE.DROP, 0.6), [0.5 + r() * 0.3, 0.5 + age * 0.4, 0, r()]);
        L.box('granite', xa + 0.06, xb - 0.06, -0.3, 0.18, zo - 0.76, zo - 0.44, at(tb + 0.05, 0.35, MODE.DROP, 0.6), [0.5 + r() * 0.3, 0.6 + age * 0.4, 0, r()]);
        if (!openings.some((q) => q !== o && q.x1 > o.x0 - 0.5 && q.x0 < o.x1 + 0.5 && q.y0 < o.y1 + 1.0) && r() < 0.6) {
          const y0 = o.y1 + 0.42, hw = (o.x1 - o.x0) / 2 + 0.45, xc = (o.x0 + o.x1) / 2;
          if (y0 + 0.45 < yE) {
            sea.back.hood = { xc, hw, y0 };
            L.box('granite', xc - hw + 0.1, xc + hw - 0.1, y0 - 0.12, y0, zo - 0.2, zo, at(tb + 0.3, 0.3), [0.6, 0.3, 0, r()]);
            tileSlope(L, xc - hw, xc + hw, [y0 - 0.02, zo - 0.6], [y0 + 0.3, zo - 0.04], -1, T(tb + 0.4), 0.012 * speed, { pool: 'tileS', scale: 0.85, tone: 0.5 + (tone - 0.5) * 0.3, lichen: age, dur: 0.35 });
            L.box('ridge', xc - hw, xc + hw, y0 + 0.28, y0 + 0.4, zo - 0.12, zo, at(tb + 0.7, 0.3, MODE.DROP, 0.5), [0, 1, tone, mossW()]);
          }
        }
      } else if (o.kind === 'bay' || o.kind === 'balcony') {
        const dz = o.kind === 'bay' ? 0.62 : 0.75, zf = zo - dz;
        const yb = yF - 0.02, xa = o.x0 - 0.1, xb = o.x1 + 0.1;
        // the floor on two beams run out of the wall, and the brackets under them
        L.box('wood', xa, xb, yb - 0.1, yb, zf, zo, at(tb, 0.35, MODE.DROP, 0.6), woodV(1, tone * 0.7));
        for (const x of [xa + 0.12, xb - 0.12]) {
          L.box('wood', x - 0.06, x + 0.06, yb - 0.26, yb - 0.1, zf + 0.05, zo + 0.15, at(tb - 0.05, 0.3, MODE.DROP, 0.6), woodV(2));
          const bl = Math.hypot(dz * 0.75, 0.7);
          L.add('wood', [x, yb - 0.26 - 0.35, zo - dz * 0.375], [-Math.atan2(0.7, dz * 0.75), Math.PI, 0], [0.07, 0.08, bl], at(tb - 0.02, 0.3, MODE.POP), woodV(2));
        }
        for (const x of [xa + 0.04, xb - 0.04]) L.box('post', x - 0.05, x + 0.05, yb, yE - 0.32, zf, zf + 0.1, at(tb + 0.1, 0.4, MODE.RISE), woodV(0));
        L.box('wood', xa, xb, yE - 0.42, yE - 0.3, zf, zo, at(tb + 0.2, 0.3, MODE.DROP, 0.4), woodV(1));
        const pat = latAt(outBay, 0);
        if (o.kind === 'bay') {
          // board dado, a run of casements above, board sides
          L.add('lattice', [(xa + xb) / 2, yb + 0.25, zf - 0.005], [0, Math.PI, 0], [xb - xa - 0.1, 0.5, 1], at(tb + 0.25), [6, 0, tone, r()]);
          casements(xa + 0.05, xb - 0.05, yb + 0.52, yE - 0.44, zf + 0.04, pat, r() < 0.5 ? 1 : 0, tb + 0.3, 0.8, -1);
          for (const x of [xa, xb]) L.add('lattice', [x, (yb + yE - 0.3) / 2, zf + dz / 2], [0, Math.PI / 2, 0], [dz, yE - 0.3 - yb, 1], at(tb + 0.3), [6, 0, tone, r()]);
        } else {
          // a little balcony: a rail on balusters, a lattice door and window behind it in the wall
          L.box('wood', xa, xb, yb + 0.85, yb + 0.92, zf, zf + 0.07, at(tb + 0.3, 0.3), woodV(1));
          L.box('wood', xa, xb, yb + 0.1, yb + 0.16, zf, zf + 0.06, at(tb + 0.3, 0.3), woodV(1));
          for (let x = xa + 0.15; x < xb - 0.1; x += 0.16) L.box('wood', x - 0.018, x + 0.018, yb + 0.16, yb + 0.85, zf + 0.01, zf + 0.05, at(tb + 0.32 + (x - xa) * 0.02, 0.25, MODE.RISE), woodV(0));
          for (const x of [xa, xb]) L.box('wood', x - 0.03, x + 0.03, yb + 0.1, yb + 0.92, zf, zo, at(tb + 0.3, 0.3), woodV(1));
          casements(o.x0 + 0.05, o.x1 - 0.05, yb + 0.05, yE - 0.44, zo + 0.06, pat + 10, r() < 0.5 ? 1 : 0, tb + 0.35, 0.8, -1);
          backLaundry.push([xa + 0.2, xb - 0.2, zf - 0.05, yE - 0.55, 'along']);
        }
        L.sketchBox(xa, xb, yb - 0.3, yE - 0.3, zf, zo);
      }
    }
    // a bamboo pole of washing run out from an upper window on some houses
    const upper = openings.filter((o) => o.kind === 'win' && o.y0 > yF);
    if (two && upper.length && r() < 0.5) {
      const o = upper[Math.floor(r() * upper.length)];
      backLaundry.push([(o.x0 + o.x1) / 2, 0, zo, o.y0 + 0.05, 'out']);
    }
    r = rMain;
  }

  // ---- the front
  let tf = t + 0.25;
  const zF = zW; // the ground floor's face
  // walls with real openings: piers, sills and lintels around each hole; dir +1 faces +z, -1 faces -z
  function wallWith(x0, x1, y0, y1, zf, th, dir, openings, tt) {
    const zo = zf, zi = zf - dir * th;
    const zlo = Math.min(zo, zi), zhi = Math.max(zo, zi);
    const ops = openings.slice().sort((a, b) => a.x0 - b.x0);
    let cur = x0;
    // each piece knows how far the wall goes on above it, so the run-off reads on down across the joints
    const put = (a, b, c, d, dt, sill = false) => {
      if (b - a < 0.01 || d - c < 0.01) return;
      const v = wallV(c - hp);
      if (y1 - d > 0.01) v[2] = (sill ? 2000 : 500) + (y1 - d);
      L.box('plaster', a, b, c, d, zlo, zhi, { t: T(tt + dt), dur: 0.6, mode: MODE.RISE }, v);
    };
    // openings that share a span of the wall (a door with a window over it) stand in one column
    const cols = [];
    for (const o of ops) {
      const c = cols[cols.length - 1];
      if (c && o.x0 < c.x1) { c.items.push(o); c.x1 = Math.max(c.x1, o.x1); } else cols.push({ x0: o.x0, x1: o.x1, items: [o] });
    }
    for (const c of cols) {
      put(cur, c.x0, y0, y1, 0);
      let yc = y0;
      for (const o of c.items.sort((a, b) => a.y0 - b.y0)) {
        put(c.x0, c.x1, yc, o.y0, 0.05, o.kind === 'win');
        put(c.x0, o.x0, o.y0, o.y1, 0.05);
        put(o.x1, c.x1, o.y0, o.y1, 0.05);
        yc = o.y1;
      }
      put(c.x0, c.x1, yc, y1, 0.1);
      cur = c.x1;
    }
    put(cur, x1, y0, y1, 0);
    for (const o of ops) {
      if (o.kind === 'door') stoneDoor(o, zf, th, dir, tt + 0.35);
      else if (o.kind === 'win') stoneWindow(o, zf, th, dir, tt + 0.35, o.pat ?? lats[2], o.frame ?? 'granite', o.prop);
      L.sketchBox(o.x0, o.x1, o.y0, o.y1, zf - 0.02, zf + dir * 0.04);
    }
  }
  // a door in a granite frame (石库门): jambs, lintel, sill, two black leaves, one sometimes standing open
  function stoneDoor(o, zf, th, dir, tt) {
    const yaw = dir > 0 ? 0 : Math.PI;
    const zA = zf - dir * 0.06, zB = zf + dir * 0.05;
    const g = (a, b, c, d, z0, z1, dt) => L.box('granite', a, b, c, d, Math.min(z0, z1), Math.max(z0, z1), at(tt + dt, 0.3), [0.55 + r() * 0.3, 0.3 + age * 0.5, 0, r()]);
    g(o.x0 - 0.17, o.x0, o.y0, o.y1, zA, zB, 0);
    g(o.x1, o.x1 + 0.17, o.y0, o.y1, zA, zB, 0.04);
    g(o.x0 - 0.24, o.x1 + 0.24, o.y1, o.y1 + 0.26, zA, zB + dir * 0.02, 0.1);
    g(o.x0, o.x1, o.y0, o.y0 + 0.14, zf - dir * th, zf + dir * 0.12, 0.02);
    const zl = zf - dir * (th - 0.07);
    const lw = (o.x1 - o.x0) / 2;
    const open = spec.doorOpen && dir > 0;
    if (dir > 0) sea.doors.push({ kind: 'stone', x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, zf, zl, lw, open, xL: o.x0 - 0.17, xR: o.x1 + 0.17 });
    for (const s of [0, 1]) {
      const xa = o.x0 + s * lw;
      if (open && s === 1) {
        // swung in against the reveal
        const hx = o.x1;
        L.add('wood', [hx - 0.06, (o.y0 + 0.14 + o.y1) / 2, zl - dir * lw / 2], [0, Math.PI / 2, 0], [lw, o.y1 - o.y0 - 0.14, 0.05], at(tt + 0.2, 0.3), [0.04, 0, 0, r()]);
      } else {
        L.box('wood', xa + 0.005, xa + lw - 0.005, o.y0 + 0.14, o.y1, Math.min(zl, zl - dir * 0.05), Math.max(zl, zl - dir * 0.05), at(tt + 0.2 + s * 0.05, 0.3), [0.03 + r() * 0.05, 0, 0, r()]);
      }
    }
    if (open) { r(); r(); r(); r(); hall(o.x0, o.x1, o.y0, o.y1, zf - dir * th, tt + 0.1); }
    // a small tiled hood over the door on some houses (门罩)
    if (spec.hood && dir > 0 && !two && !C) {
      const y0 = o.y1 + 0.42, hw = (o.x1 - o.x0) / 2 + 0.55, xc = (o.x0 + o.x1) / 2;
      sea.hood = { xc, hw, y0, zf };
      L.box('granite', xc - hw + 0.1, xc + hw - 0.1, y0 - 0.12, y0, zf, zf + 0.2, at(tt + 0.5, 0.3), [0.6, 0.3, 0, r()]);
      for (const x of [xc - hw + 0.18, xc + hw - 0.18]) L.box('wood', x - 0.04, x + 0.04, y0 - 0.3, y0, zf, zf + 0.5, at(tt + 0.55, 0.3), woodV(2));
      tileSlope(L, xc - hw, xc + hw, [y0 - 0.02, zf + 0.62], [y0 + 0.32, zf + 0.04], 1, T(tt + 0.6), 0.012 * speed, { pool: 'tileS', scale: 0.85, tone: 0.5 + (tone - 0.5) * 0.3, lichen: age, dur: 0.35 });
      L.box('ridge', xc - hw, xc + hw, y0 + 0.3, y0 + 0.42, zf, zf + 0.12, at(tt + 0.9, 0.3, MODE.DROP, 0.5), [0, 1, tone, mossW()]);
    }
  }
  // a small window in a granite (or timber) frame with a sill stone, its lattice set back in the reveal, sometimes
  // propped open (支摘窗) on a dark room
  // the dark room behind an opening (x0..x1, y0..y1 in a face at zf, facing dir): back, sides and ceiling, so a
  // look in at an angle finds the gloom of a room and never the lime of the far wall
  function room(x0, x1, y0, y1, zf, dir, dz, lit, tt) {
    const xa = Math.max(x0 - 0.25, -xi + 0.02), xb = Math.min(x1 + 0.25, xi - 0.02);
    const yaw = dir > 0 ? 0 : Math.PI, zb = zf - dir * dz, zm = zf - dir * dz / 2;
    L.add('lattice', [(xa + xb) / 2, (y0 + y1) / 2 + 0.05, zb], [0, yaw, 0], [xb - xa, y1 - y0 + 0.3, 1], at(tt), [9, lit, tone, r()]);
    for (const x of [xa, xb]) L.add('lattice', [x, (y0 + y1) / 2 + 0.05, zm], [0, Math.PI / 2, 0], [dz, y1 - y0 + 0.3, 1], at(tt), [9, lit * 0.7, tone, r()]);
    L.add('lattice', [(xa + xb) / 2, y1 + 0.2, zm], [-Math.PI / 2, 0, 0], [xb - xa, dz, 1], at(tt), [9, lit * 0.5, tone, r()]);
  }
  // ---- interiors seen through open fronts, drawn from their own random stream
  const ri = seeded(spec.seed * 6151 + 23);
  const ROOM_D = 2.7;
  // where the room's lamp hangs from a part, for the shader (kit.js IN_VERT): in the part's own turn, 1/16 m steps,
  // with how much of its light is kept off (shade 0..3)
  const packLamp = (R, p, rot, shade) => {
    const v = new THREE.Vector3(R.lamp[0] - p[0], R.lamp[1] - p[1], R.lamp[2] - p[2]);
    if (rot) v.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')).invert());
    const b = (x) => Math.min(127, Math.max(0, Math.round((x + 4) * 16)));
    return 2 + b(v.x) + b(v.y) * 128 + b(v.z) * 16384 + shade * 2097152;
  };
  // a part's variation: kind + the daylight reaching it from the front, its nearness to the room's lamp, tone
  const inV = (R, kind, p, t = ri(), rot = null) => {
    const day = Math.min(0.97, Math.max(0.03, 1 - (R.zf - p[2]) / (R.dz + 0.3)));
    return [kind + day, packLamp(R, p, rot, R.shade ?? 0), t, ri()];
  };
  const F = (R, kind, x0, x1, y0, y1, z0, z1, tt, t) => L.box('furn', x0, x1, y0, y1, z0, z1, at(tt, 0.3), inV(R, kind, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], t));
  const Wr = (R, kind, p, size, tt, t) => { const a = ri() * 6.28; L.add('ware', p, [0, a, 0], size, at(tt, 0.3), inV(R, kind, p, t, [0, a, 0])); };
  // the room behind a front opening at zf (facing +z), dz deep: board walls and ceiling, a floor of square bricks,
  // a paper lamp hung in the middle
  function roomShell(xa, xb, y0, yC, zf, dz, tt, tables = 0) {
    xa = Math.max(xa, -xi + 0.03);
    xb = Math.min(xb, xi - 0.03);
    const zb = zf - dz, xc = (xa + xb) / 2;
    const R = { xa, xb, y0, yC, zf, dz, zb, lamp: [xc, yC - 0.62, zf - dz * 0.5] };
    const tw = 0.2 + ri() * 0.5;
    F(R, 5, xa - 0.04, xb + 0.04, y0, yC + 0.04, zb - 0.04, zb, tt, tw);
    for (const x of [xa - 0.04, xb]) F(R, 5, x, x + 0.04, y0, yC + 0.04, zb, zf - 0.1, tt, tw);
    F(R, 5, xa, xb, yC, yC + 0.04, zb, zf - 0.1, tt, tw);
    F(R, 6, xa, xb, y0 - 0.02, y0 + 0.004, zb, zf - 0.1, tt, tables || ri() * 0.9);
    F(R, 0, R.lamp[0] - 0.006, R.lamp[0] + 0.006, R.lamp[1] + 0.15, yC, R.lamp[2] - 0.006, R.lamp[2] + 0.006, tt + 0.3);
    Wr(R, 5, R.lamp, [0.26, 0.32, 0.26], tt + 0.35);
    return R;
  }
  // what is made under something else stands in its shade (k of 3)
  const under = (R, k, fn) => { const was = R.shade; R.shade = k; fn(); R.shade = was; };
  function table(R, x, z, tt) {
    const y = R.y0, t = 0.05 + ri() * 0.25;
    F(R, 0, x - 0.44, x + 0.44, y + 0.77, y + 0.81, z - 0.44, z + 0.44, tt, t);
    under(R, 2, () => {
      // the apron set back under the top, a rail low between the legs
      F(R, 0, x - 0.38, x + 0.38, y + 0.67, y + 0.77, z - 0.38, z + 0.38, tt, t * 0.7);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) F(R, 0, x + a * 0.37 - 0.028, x + a * 0.37 + 0.028, y, y + 0.67, z + b * 0.37 - 0.028, z + b * 0.37 + 0.028, tt, t);
      for (const b of [-1, 1]) F(R, 0, x - 0.36, x + 0.36, y + 0.2, y + 0.235, z + b * 0.37 - 0.014, z + b * 0.37 + 0.014, tt, t);
    });
  }
  // a long bench (长凳) running along z
  function bench(R, x, z, len, tt) {
    const y = R.y0, t = 0.05 + ri() * 0.3;
    under(R, 1, () => F(R, 0, x - 0.105, x + 0.105, y + 0.425, y + 0.46, z - len / 2, z + len / 2, tt, t));
    under(R, 3, () => { for (const s of [-1, 1]) for (const e of [-1, 1]) F(R, 0, x + e * 0.075 - 0.02, x + e * 0.075 + 0.02, y, y + 0.425, z + s * (len / 2 - 0.1) - 0.02, z + s * (len / 2 - 0.1) + 0.02, tt, t); });
  }
  // an armchair facing +z
  function chair(R, x, z, tt) {
    const y = R.y0;
    F(R, 0, x - 0.27, x + 0.27, y + 0.46, y + 0.51, z - 0.23, z + 0.23, tt);
    F(R, 0, x - 0.27, x + 0.27, y + 0.51, y + 1.08, z - 0.25, z - 0.2, tt);
    for (const s of [-1, 1]) {
      F(R, 0, x + s * 0.25 - 0.02, x + s * 0.25 + 0.02, y, y + 0.46, z - 0.22, z + 0.22, tt);
      F(R, 0, x + s * 0.25 - 0.02, x + s * 0.25 + 0.02, y + 0.51, y + 0.72, z - 0.2, z + 0.2, tt);
    }
  }
  function teaSet(R, x, z, y, tt) {
    Wr(R, 1, [x + (ri() - 0.5) * 0.2, y + 0.065, z + (ri() - 0.5) * 0.2], [0.17, 0.13, 0.17], tt);
    const n = 2 + Math.floor(ri() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + ri();
      Wr(R, 1, [x + Math.cos(a) * 0.27, y + 0.025, z + Math.sin(a) * 0.27], [0.075, 0.05, 0.075], tt + 0.05);
    }
  }
  // a hanging scroll on the back wall, or (red) one of a pair of couplets
  function scroll(R, xc, yc, w, h, red, tt) {
    F(R, 2, xc - w / 2, xc + w / 2, yc - h / 2, yc + h / 2, R.zb, R.zb + 0.02, tt, red ? 0.8 : 0.2);
    if (!red) for (const y of [yc - h / 2 - 0.02, yc + h / 2 + 0.02]) F(R, 0, xc - w / 2 - 0.05, xc + w / 2 + 0.05, y - 0.02, y + 0.02, R.zb + 0.005, R.zb + 0.045, tt);
  }
  // shelving along the back wall, stocked: 'cloth' bolts, 'tea' caddies, 'goods' jars and baskets
  function shelves(R, x0, x1, what, tt, levels = [0.06, 0.66, 1.26, 1.86]) {
    const y = R.y0, z0 = R.zb + 0.02, z1 = R.zb + 0.42, H = Math.min(levels[levels.length - 1] + 0.05, R.yC - y - 0.1);
    const nU = Math.max(2, Math.ceil((x1 - x0) / 1.2) + 1);
    for (let i = 0; i < nU; i++) { const x = x0 + (i * (x1 - x0)) / (nU - 1); F(R, 0, x - 0.025, x + 0.025, y, y + H, z0, z1, tt); }
    for (const ly of levels) {
      if (ly > H) break;
      F(R, 0, x0 - 0.02, x1 + 0.02, y + ly - 0.03, y + ly, z0, z1, tt + 0.05);
      R.shade = ly < 0.9 ? 2 : ly < levels[levels.length - 1] ? 1 : 0;
      const yb = y + ly, space = Math.min(0.56, R.yC - yb - 0.05);
      let x = x0 + 0.08;
      while (x < x1 - 0.14) {
        if (what === 'cloth') {
          // a pile of bolts, each its own thickness and none quite square on the one below; now and then a bay of rolls
          // stood on end
          if (ri() < 0.16 && space > 0.5) {
            for (let k = 0; k < 3; k++) { F(R, 3, x + k * 0.105, x + k * 0.105 + 0.095, yb, yb + 0.4 + ri() * 0.09, z0 + 0.1, z0 + 0.2 + ri() * 0.04, tt + 0.1); }
          } else {
            const n = 3 + Math.floor(ri() * 4);
            for (let k = 0, h = 0; k < n; k++) {
              const th = 0.062 + ri() * 0.04, dx = (ri() - 0.5) * 0.024, dz = ri() * 0.035;
              if (h + th > space - 0.03) break;
              F(R, 3, x + 0.012 + dx, x + 0.312 + dx, yb + h, yb + h + th, z0 + 0.03, z1 - 0.005 - dz, tt + 0.1);
              h += th;
            }
          }
          x += 0.345;
        } else {
          const kind = what === 'tea' ? (ri() < 0.6 ? 0 : 1) : [0, 0, 1, 2][Math.floor(ri() * 4)];
          const d = kind === 2 ? 0.34 : 0.15 + ri() * 0.1, h = Math.min(space, kind === 2 ? 0.22 : d * (1.1 + ri() * 0.5));
          Wr(R, kind, [x + d / 2, yb + h / 2, (z0 + z1) / 2 + (ri() - 0.5) * 0.08], [d, h, d], tt + 0.1);
          x += d + 0.04 + ri() * 0.08 + (ri() < 0.12 ? 0.25 : 0);
        }
      }
      R.shade = 0;
    }
  }
  // the counter's front, framed and panelled; what stands on it for the passer-by, and what hangs from the head beam
  // over it, by the trade
  function dressCounter(R, trade, x0, x1, zf, tt) {
    const y = R.y0, w = x1 - x0, zp = zf - 0.435, zo = zf - 0.4, t = 0.1 + ri() * 0.25;
    F(R, 0, x0, x1, y, y + 0.1, zp, zo + 0.01, tt, t);
    F(R, 0, x0, x1, y + 0.83, y + 0.92, zp, zo, tt, t);
    const n = Math.max(2, Math.round(w / 0.62)), cw = w / n;
    for (let i = 0; i <= n; i++) { const x = Math.min(x1 - 0.03, Math.max(x0 + 0.03, x0 + i * cw)); F(R, 0, x - 0.03, x + 0.03, y + 0.1, y + 0.83, zp, zo, tt, t); }
    for (let i = 0; i < n; i++) F(R, 0, x0 + i * cw + 0.085, x0 + (i + 1) * cw - 0.085, y + 0.17, y + 0.76, zp, zp + 0.014, tt, t + 0.3);
    const rice = spec.sign === 2, sauce = trade === 'jiu' || spec.sign === 6, top = y + 0.97, zc = zf - 0.6;
    if (spec.sign !== 3) {
      // from one end: a few of the same thing set out together, as a shop does
      const end = ri() < 0.5 ? 1 : -1, at0 = end > 0 ? x1 - 0.2 : x0 + 0.2;
      if (rice) {
        for (let i = 0; i < Math.min(3, Math.floor(w / 0.55)); i++) Wr(R, 2, [at0 - end * i * 0.44, top + 0.09, zc], [0.4, 0.18, 0.4], tt + 0.1, 0.8);
        const mx = at0 - end * 1.34; if ((mx - x0) * (x1 - mx) > 0) F(R, 0, mx - 0.1, mx + 0.1, top, top + 0.16, zc - 0.1, zc + 0.1, tt + 0.1, 0.8);
      } else if (sauce) {
        const m = Math.min(5, Math.floor(w / 0.4));
        for (let i = 0; i < m; i++) Wr(R, 4, [at0 - end * i * 0.23, top + 0.125, zc + 0.02], [0.2, 0.25, 0.2], tt + 0.1);
        for (let i = 0; i + 1 < Math.min(m, 3); i++) Wr(R, 4, [at0 - end * (i + 0.5) * 0.23, top + 0.35, zc + 0.02], [0.18, 0.21, 0.18], tt + 0.16);
        for (let i = 0; i < 4; i++) Wr(R, 1, [at0 - end * (m * 0.23 + 0.1), top + 0.03 + i * 0.028, zc], [0.15, 0.055, 0.15], tt + 0.2);
      } else if (trade === 'yao') {
        for (let i = 0; i < 4; i++) Wr(R, i % 2, [at0 - end * i * 0.17, top + 0.09, zc - 0.06], [0.14, 0.18, 0.14], tt + 0.1);
      } else {
        for (let i = 0; i < Math.min(4, Math.floor(w / 0.42)); i++) Wr(R, 2, [at0 - end * i * 0.36, top + 0.08, zc], [0.32, 0.16, 0.32], tt + 0.1, ri());
      }
    }
    if (trade === 'yao' || spec.sign === 3) return;
    const m = Math.max(2, Math.floor(w / 0.5)), zh = zf - 0.62;
    for (let i = 0; i < m; i++) {
      if (ri() < 0.25) continue;
      const x = x0 + ((i + 0.5) * w) / m + (ri() - 0.5) * 0.12, d = sauce ? 0.13 + ri() * 0.04 : 0.22 + ri() * 0.12, h = sauce ? d * 1.5 : d * 0.62, yb = R.yC - 0.22 - ri() * 0.2 - h / 2;
      F(R, 0, x - 0.005, x + 0.005, yb + h / 2 - 0.01, R.yC, zh - 0.005, zh + 0.005, tt + 0.2, 0.9);
      Wr(R, sauce ? 0 : 2, [x, yb, zh], [d, h, d], tt + 0.2);
    }
  }
  // what a shop keeps behind its counter, by its trade
  function furnishShop(R, trade, tt) {
    const { xa, xb, y0, zb, zf } = R;
    if (trade === 'yao') {
      // a wall of small drawers (百子柜), jars along its top, the balance on the counter
      const top = Math.min(2.0, R.yC - y0 - 0.42);
      F(R, 1, xa + 0.1, xb - 0.1, y0, y0 + top, zb, zb + 0.45, tt, 0.3 + ri() * 0.4);
      for (let x = xa + 0.35; x < xb - 0.3; x += 0.45 + ri() * 0.3) Wr(R, ri() < 0.5 ? 0 : 1, [x, y0 + top + 0.13, zb + 0.22], [0.2, 0.26, 0.2], tt + 0.2);
      const bx = (xa + xb) / 2 + (ri() - 0.5) * 0.6, bz = zf - 0.62, by = y0 + 0.97;
      F(R, 0, bx - 0.012, bx + 0.012, by, by + 0.36, bz - 0.012, bz + 0.012, tt + 0.3);
      F(R, 0, bx - 0.22, bx + 0.22, by + 0.34, by + 0.355, bz - 0.006, bz + 0.006, tt + 0.3);
      for (const s of [-1, 1]) Wr(R, 3, [bx + s * 0.2, by + 0.2, bz], [0.13, 0.025, 0.13], tt + 0.35);
    } else if (trade === 'tea') {
      // square tables with a bench either side, a pot and cups on each; the stove and its kettle at the back
      const w = xb - xa, n = Math.max(1, Math.round(w / 2.3)), zt = zf - 1.2;
      for (let i = 0; i < n; i++) {
        const x = xa + (w * (i + 0.5)) / n;
        table(R, x, zt, tt);
        for (const s of [-1, 1]) {
          bench(R, x + s * 0.64, zt, 0.86, tt + 0.05);
          // where a guest sits, facing the table (life.js draws them)
          (L.seats ||= []).push({ x: x + s * 0.64, y: y0, z: zt + (hash(spec.seed + i * 3.1 + s) - 0.5) * 0.2, yaw: -s * Math.PI / 2 });
        }
        teaSet(R, x, zt, y0 + 0.81, tt + 0.15);
      }
      const left = ri() < 0.5, sx = left ? xa + 0.72 : xb - 0.72, sz = zb + 0.42, fx = sx + (left ? -0.3 : 0.3);
      F(R, 4, sx - 0.55, sx + 0.55, y0, y0 + 0.8, sz - 0.35, sz + 0.35, tt + 0.1);
      F(R, 4, fx - 0.12, fx + 0.12, y0 + 0.8, R.yC, zb + 0.04, zb + 0.28, tt + 0.12);
      Wr(R, 3, [sx + (left ? 0.18 : -0.18), y0 + 0.91, sz + 0.05], [0.3, 0.22, 0.3], tt + 0.2);
      const s0 = left ? sx + 0.75 : xa + 0.15, s1 = left ? xb - 0.15 : sx - 0.75;
      if (s1 - s0 > 0.7) shelves(R, s0, s1, 'tea', tt + 0.1);
      else scroll(R, (xa + xb) / 2, y0 + 1.7, 0.6, 1.0, false, tt + 0.2);
    } else if (trade === 'xiu') {
      // embroidery (绣庄): finished pieces framed along the back wall; in the bay the frames (绷架) the work is done
      // at in the light from the street, each on two trestles and tipped toward the window, a stool and a basket of
      // thread by it
      const w = xb - xa, n = Math.max(1, Math.round(w / 1.1));
      for (let i = 0; i < n; i++) {
        const xc = xa + (w * (i + 0.5)) / n, pw = Math.min(0.75, w / n - 0.3), ph = pw * 1.3, yc = y0 + 1.72;
        F(R, 0, xc - pw / 2 - 0.05, xc + pw / 2 + 0.05, yc - ph / 2 - 0.05, yc + ph / 2 + 0.05, zb, zb + 0.03, tt);
        L.add('sbox', [xc, yc, zb + 0.04], [0, 0, 0], [pw, ph, 0.012], at(tt + 0.1, 0.3), [64 + 9, ri(), 0, ri()]);
      }
      const nf = Math.max(1, Math.floor(w / 1.35)), th = -0.8, ct = Math.cos(th), st = Math.sin(th);
      for (let i = 0; i < nf; i++) {
        const c = [xa + (w * (i + 0.5)) / nf, y0 + 0.92, zf - 0.9], fw = Math.min(1.05, w / nf - 0.3), fh = 0.62;
        const rp = (lx, ly) => [c[0] + lx, c[1] + ly * ct, c[2] + ly * st];
        for (const sx of [-1, 1]) F(R, 0, c[0] + sx * (fw / 2 - 0.05) - 0.03, c[0] + sx * (fw / 2 - 0.05) + 0.03, y0, c[1] - 0.18, c[2] - 0.25, c[2] + 0.25, tt + 0.1);
        for (const sy of [-1, 1]) {
          const p = rp(0, sy * (fh / 2 + 0.035));
          L.add('furn', p, [0, 0, Math.PI / 2], [0.05, fw + 0.3, 0.05], at(tt + 0.15, 0.3), inV(R, 0, p, 0.4, [0, 0, Math.PI / 2]));
        }
        for (const sx of [-1, 1]) {
          const p = rp(sx * (fw / 2 + 0.03), 0);
          L.add('furn', p, [th, 0, 0], [0.035, fh + 0.12, 0.035], at(tt + 0.15, 0.3), inV(R, 0, p, 0.4, [th, 0, 0]));
        }
        L.add('sbox', rp(0, 0), [th, 0, 0], [fw, fh, 0.008], at(tt + 0.2, 0.3), [64 + 9, ri(), 0, ri()]);
        F(R, 0, c[0] - 0.17, c[0] + 0.17, y0, y0 + 0.45, c[2] - 0.7, c[2] - 0.4, tt + 0.2, 0.5);
        Wr(R, 2, [c[0] + fw / 2 - 0.1, y0 + 0.1, c[2] + 0.42], [0.3, 0.2, 0.3], tt + 0.25, 0.2);
      }
    } else if (trade === 'jiu' || spec.sign === 6 || spec.sign === 2) {
      // wine, sauce or rice: big sealed jars (or baskets heaped with rice) along the back, a board of small ones above
      const rice = spec.sign === 2;
      for (let x = xa + 0.38; x < xb - 0.3; x += rice ? 0.56 : 0.62) {
        if (rice) Wr(R, 2, [x, y0 + 0.21, zb + 0.4], [0.5, 0.42, 0.5], tt, 0.8);
        else Wr(R, 4, [x, y0 + 0.36, zb + 0.4], [0.56, 0.72, 0.56], tt);
      }
      shelves(R, xa + 0.12, xb - 0.12, 'goods', tt + 0.1, [1.5]);
    } else {
      shelves(R, xa + 0.12, xb - 0.12, spec.sign === 3 ? 'cloth' : 'goods', tt);
      if (spec.sign === 3) {
        const bx = xa + 0.6 + ri() * Math.max(0.1, xb - xa - 1.6), by = y0 + 0.97, w = 0.42, pr = ri();
        F(R, 3, bx - w / 2, bx + w / 2, by, by + 0.085, zf - 0.84, zf - 0.66, tt + 0.3);
        L.add('sbox', [bx, by + 0.006, zf - 0.52], [Math.PI / 2, 0, 0], [w, 0.32, 0.008], at(tt + 0.35, 0.3), [64 + 2, pr, 0, ri()]);
        L.add('sbox', [bx, by - 0.17, zf - 0.362], [0, 0, 0], [w, 0.36, 0.008], at(tt + 0.35, 0.3), [64 + 2, pr, 0, ri()]);
        for (let k = 0, h = 0; k < 3; k++) { const th = 0.065 + ri() * 0.03, x = bx + (bx > (xa + xb) / 2 ? -0.62 : 0.62) + (ri() - 0.5) * 0.03; F(R, 3, x - 0.16, x + 0.16, by + h, by + h + th, zf - 0.8, zf - 0.46, tt + 0.3); h += th; }
      }
    }
  }
  // a house's hall (堂屋) seen through its open door: the long table against the back wall under a scroll and its
  // couplets, the square table (八仙桌) with an armchair either side
  function hall(x0, x1, y0, y1, zf, tt) {
    const xc = (x0 + x1) / 2;
    const R = roomShell(xc - 1.55, xc + 1.55, y0, y1 + 0.45, zf, 2.9, tt);
    const zb = R.zb;
    F(R, 0, xc - 1.0, xc + 1.0, y0 + 0.88, y0 + 0.94, zb + 0.06, zb + 0.46, tt + 0.1);
    for (const s of [-1, 1]) F(R, 0, xc + s * 0.9 - 0.03, xc + s * 0.9 + 0.03, y0, y0 + 0.88, zb + 0.08, zb + 0.44, tt + 0.1);
    Wr(R, 1, [xc - 0.55, y0 + 1.14, zb + 0.26], [0.2, 0.4, 0.2], tt + 0.2, 0.7);
    Wr(R, 0, [xc + 0.6, y0 + 1.06, zb + 0.26], [0.18, 0.24, 0.18], tt + 0.2);
    scroll(R, xc, y0 + 1.95, 0.72, 1.25, false, tt + 0.25);
    for (const s of [-1, 1]) scroll(R, xc + s * 0.68, y0 + 1.85, 0.22, 1.35, true, tt + 0.25);
    const zt = zb + 1.15;
    table(R, xc, zt, tt + 0.15);
    teaSet(R, xc, zt, y0 + 0.81, tt + 0.3);
    for (const s of [-1, 1]) chair(R, xc + s * 0.78, zt, tt + 0.2);
  }
  function stoneWindow(o, zf, th, dir, tt, pat, frame, prop) {
    const yaw = dir > 0 ? 0 : Math.PI;
    const pool = frame === 'wood' ? 'wood' : 'granite';
    const fv = () => (pool === 'wood' ? woodV(0) : [0.55 + r() * 0.3, 0.3 + age * 0.4, 0, r()]);
    const f = 0.08;
    const z0 = Math.min(zf - dir * 0.05, zf + dir * 0.03), z1 = Math.max(zf - dir * 0.05, zf + dir * 0.03);
    L.box(pool, o.x0 - f, o.x1 + f, o.y1, o.y1 + f, z0, z1, at(tt, 0.3), fv());
    L.box(pool, o.x0 - f, o.x0, o.y0, o.y1, z0, z1, at(tt + 0.03, 0.3), fv());
    L.box(pool, o.x1, o.x1 + f, o.y0, o.y1, z0, z1, at(tt + 0.03, 0.3), fv());
    L.box('granite', o.x0 - 0.12, o.x1 + 0.12, o.y0 - 0.09, o.y0, Math.min(zf - dir * th, zf + dir * 0.07), Math.max(zf - dir * th, zf + dir * 0.07), at(tt + 0.05, 0.3), [0.6 + r() * 0.3, 0.4 + age * 0.4, 0, r()]);
    const zl = zf - dir * 0.12;
    const w = o.x1 - o.x0, h = o.y1 - o.y0;
    const propped = prop ?? (dir > 0 && r() < 0.3);
    if (dir > 0) sea.wins.push({ x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, zf, propped });
    if (propped) {
      room(o.x0, o.x1, o.y0, o.y1, zf - dir * th, dir, 1.0, 0.8, tt + 0.1);
      L.add('lattice', [(o.x0 + o.x1) / 2, o.y0 + h * 0.25, zl], [0, yaw, 0], [w, h * 0.5, 1], at(tt + 0.15), [pat, 0.6, tone, r()]);
      // the upper leaf hinged at its head, propped out on a stick
      const a = 0.75;
      L.add('lattice', [(o.x0 + o.x1) / 2, o.y1 - Math.cos(a) * h * 0.25, zl + dir * Math.sin(a) * h * 0.25], [-a, yaw, 0], [w, h * 0.5, 1], at(tt + 0.25), [pat, 0.6, tone, r()]);
      // the stick that props it
      const sy0 = o.y0 + h * 0.5, sy1 = o.y1 - Math.cos(a) * h * 0.5, sz1 = zl + dir * Math.sin(a) * h * 0.5;
      L.add('wood', [(o.x0 + o.x1) / 2 + w * 0.3, (sy0 + sy1) / 2, (zl + sz1) / 2], [Math.atan2(sz1 - zl, sy1 - sy0), 0, 0], [0.02, Math.hypot(sz1 - zl, sy1 - sy0), 0.02], at(tt + 0.3), woodV(0));
    } else {
      const nl = w > 0.75 ? 2 : 1;
      for (let i = 0; i < nl; i++) {
        const lw = w / nl;
        L.add('lattice', [o.x0 + lw * (i + 0.5), (o.y0 + o.y1) / 2, zl], [0, yaw, 0], [lw - 0.01, h, 1], at(tt + 0.12 + i * 0.05), [pat, 0.75, tone, r()]);
      }
    }
  }
  // a run of casement leaves between two posts, a few of them swung open on a dark room
  function casements(xa, xb, y0, y1, zf, pat, openN, tt, lit = 0.85, dir = 1, intoHall = false) {
    const bw = xb - xa;
    const nl = Math.max(2, Math.round(bw / 0.62));
    const lw = bw / nl;
    const opens = new Set();
    for (let i = 0; i < openN; i++) opens.add(Math.floor(r() * nl));
    sea.lastOpen = opens.size;
    const h = y1 - y0, yc = (y0 + y1) / 2;
    for (let i = 0; i < nl; i++) {
      const x = xa + lw * i;
      if (opens.has(i)) {
        if (intoHall) { r(); r(); r(); r(); } else room(x, x + lw, y0, y1, zf - dir * 0.02, dir, 1.0, lit, tt);
        const left = i < nl / 2;
        const th = 1.25 + r() * 0.5;
        const hx = left ? x : x + lw;
        L.add('lattice', [hx + (left ? 1 : -1) * Math.cos(th) * lw / 2, yc, zf + dir * Math.sin(th) * lw / 2], [0, (left ? -th : th) * dir, 0], [lw - 0.02, h, 1], at(tt + 0.1 + i * 0.03), [pat, lit, tone, r()]);
      } else {
        L.add('lattice', [x + lw / 2, yc, zf], [0, dir > 0 ? 0 : Math.PI, 0], [lw - 0.02, h, 1], at(tt + i * 0.03), [pat, lit, tone, r()]);
      }
    }
  }

  // ground floor
  const shopBays = [];
  if (spec.shop) {
    // a teahouse stands open across its whole front, its hall lit
    const nOpen = spec.tea ? spec.bays + (r() < 0.45 ? 0 : 0) : 1 + (r() < 0.45 ? 1 : 0);
    const order = [...Array(spec.bays).keys()];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const openSet = new Set(order.slice(0, nOpen));
    for (let i = 0; i < spec.bays; i++) {
      const [xa, xb] = bayX(i, 0.11);
      shopBay(xa, xb, openSet.has(i), tf);
      shopBays.push([xa, xb]);
      tf += 0.12;
    }
    L.sketchBox(-xi, xi, hp, yTopG, zF - 0.12, zF);
    sea.doorBay = midBay;
  } else if (spec.ground === 'timber') {
    const doorBay = spec.bays === 2 ? (r() < 0.5 ? 0 : 1) : midBay;
    sea.doorBay = doorBay;
    for (let i = 0; i < spec.bays; i++) {
      const [xa, xb] = bayX(i, 0.11);
      timberBay(xa, xb, i === doorBay, tf, latAt(i, 0));
      tf += 0.12;
    }
    L.sketchBox(-xi, xi, hp, yTopG, zF - 0.12, zF);
  } else {
    const openings = [];
    const doorBay = spec.bays === 2 ? (r() < 0.5 ? 0 : 1) : midBay;
    sea.doorBay = doorBay;
    for (let i = 0; i < spec.bays; i++) {
      const [xa, xb] = bayX(i);
      const xc = (xa + xb) / 2;
      if (i === doorBay) {
        const dw = 1.15 + r() * 0.2, dh = 2.2 + r() * 0.15;
        openings.push({ x0: xc - dw / 2, x1: xc + dw / 2, y0: hp, y1: hp + dh, kind: 'door' });
      } else {
        const ww = 0.8 + r() * 0.35, wh = 0.75 + r() * 0.3, sill = 1.05 + r() * 0.15;
        openings.push({ x0: xc - ww / 2, x1: xc + ww / 2, y0: hp + sill, y1: hp + sill + wh, kind: 'win', pat: latAt(i, 0) });
      }
    }
    wallWith(-xi, xi, hp, yTopG - 0.3, zF, 0.28, 1, openings, tf);
    L.sketchBox(-xi, xi, hp, yTopG, zF - 0.28, zF);
    tf += 0.4;
  }
  // a house bay in timber: a board dado under casements, or at the door a row of 长窗 leaves, a transom over both
  function timberBay(xa, xb, door, tt, pat) {
    const y0 = hp, y1 = yTopG - 0.3;
    L.box('wood', xa, xb, y0, y0 + 0.13, zF - 0.14, zF + 0.01, at(tt, 0.35, MODE.RISE), woodV(1, tone * 0.6));
    const yt0 = y1 - 0.45;
    L.box('wood', xa, xb, yt0 - 0.08, yt0, zF - 0.12, zF, at(tt + 0.05, 0.3), woodV(1));
    L.add('lattice', [(xa + xb) / 2, (yt0 + y1) / 2, zF - 0.06], [0, 0, 0], [xb - xa, y1 - yt0, 1], at(tt + 0.1), [spec.transom === 2 ? 0 : 2, 0.7, tone, r()]);
    if (door) {
      sea.doors.push({ kind: 'timber', x0: xa, x1: xb, y0: y0 + 0.13, y1: yt0 - 0.08, zf: zF, open: spec.doorOpen, xL: xa - 0.21, xR: xb + 0.21, yTr: yt0 });
      casements(xa, xb, y0 + 0.13, yt0 - 0.08, zF - 0.06, pat + 10, spec.doorOpen ? 1 : 0, tt + 0.15, 0.9, 1, true);
      if (spec.doorOpen) hall(xa, xb, y0 + 0.13, yt0 - 0.08, zF - 0.06, tt + 0.2);
    } else {
      const yd = y0 + 0.95;
      L.box('wood', xa, xb, y0 + 0.13, yd, zF - 0.09, zF - 0.04, at(tt + 0.1, 0.3, MODE.RISE), [0.15 + tone * 0.4, 1, 0, r()]);
      L.box('wood', xa, xb, yd, yd + 0.07, zF - 0.13, zF + 0.01, at(tt + 0.12, 0.3), woodV(1));
      casements(xa, xb, yd + 0.07, yt0 - 0.08, zF - 0.06, pat, r() < 0.4 ? 1 : 0, tt + 0.15);
    }
  }
  // a shop bay: sill, removable boards (排门板) under a lattice transom; an open bay shows the room, its counter and
  // the boards stacked to one side
  function shopBay(xa, xb, open, tt) {
    sea.shop.push({ xa, xb, open });
    const bw = xb - xa;
    const y0 = hp, y1 = yTopG - 0.3;
    L.box('wood', xa, xb, y0, y0 + 0.13, zF - 0.14, zF + 0.01, at(tt, 0.35, MODE.RISE), woodV(1, tone * 0.6));
    const yt0 = y1 - 0.5;
    L.box('wood', xa, xb, yt0 - 0.08, yt0, zF - 0.12, zF, at(tt + 0.05, 0.3), woodV(1));
    L.add('lattice', [(xa + xb) / 2, (yt0 + y1) / 2, zF - 0.06], [0, 0, 0], [bw, y1 - yt0, 1], at(tt + 0.1), [spec.transom, 0.7, tone, r()]);
    const yb0 = y0 + 0.13, yb1 = yt0 - 0.08;
    const nb = Math.max(3, Math.round(bw / 0.36));
    const bwid = bw / nb;
    const keep = open ? 1 + Math.floor(r() * 2) : nb;
    const left = r() < 0.5;
    for (let b = 0; b < nb; b++) {
      const stands = !open || (left ? b < keep : b >= nb - keep);
      if (!stands) continue;
      const x = xa + (b + 0.5) * bwid;
      L.box('wood', x - bwid / 2 + 0.007, x + bwid / 2 - 0.007, yb0, yb1 - 0.01, zF - 0.09, zF - 0.04, at(tt + 0.1 + b * 0.03, 0.3, MODE.RISE), [0.15 + tone * 0.45 + (r() - 0.5) * 0.25, 0, 0, r()]);
    }
    if (open) {
      const xo0 = left ? xa + keep * bwid : xa, xo1 = left ? xb : xb - keep * bwid;
      sea.shop[sea.shop.length - 1].xo = [xo0, xo1, yb1];
      // the draws the room's planes and the counter once took are still taken, so the rest of the house is unchanged
      r(); r(); r(); r();
      const trade = spec.sign === 4 ? 'yao' : spec.sign === 0 || spec.sign === 7 ? 'tea' : spec.sign === 1 ? 'jiu' : spec.sign === 17 ? 'xiu' : 'goods';
      const wide = Math.min(xo1 + 0.1, xi - 0.03) - Math.max(xo0 - 0.1, -xi + 0.03);
      const R = roomShell(xo0 - 0.1, xo1 + 0.1, y0, yb1 + 0.02, zF, ROOM_D, tt + 0.1, trade === 'tea' ? Math.max(1, Math.round(wide / 2.3)) : 0);
      sea.shop[sea.shop.length - 1].lamp = R.lamp;
      // the counter and a few jars on it; a teahouse has its tables instead, an embroidery shop its frames
      const cx0 = xo0 + 0.15, cx1 = xo1 - 0.15;
      woodV(1); woodV(1);
      if (trade !== 'tea' && trade !== 'xiu') {
        F(R, 0, cx0, cx1, y0, y0 + 0.92, zF - 0.85, zF - 0.435, tt + 0.2, 0.25 + tone * 0.4);
        F(R, 0, cx0 - 0.03, cx1 + 0.03, y0 + 0.92, y0 + 0.97, zF - 0.88, zF - 0.37, tt + 0.25, 0.15 + tone * 0.4);
        dressCounter(R, trade, cx0, cx1, zF, tt + 0.28);
      }
      const nj = 1 + Math.floor(r() * 3);
      for (let j = 0; j < nj; j++) {
        const jx = cx0 + 0.25 + r() * (cx1 - cx0 - 0.5), jh = 0.22 + r() * 0.2;
        const sa = 0.22 + r() * 0.08, sb = 0.22 + r() * 0.08, tj = r();
        r();
        if (trade !== 'tea' && trade !== 'xiu') Wr(R, tj < 0.6 ? 0 : 1, [jx, y0 + 0.97 + jh / 2, zF - 0.62], [sa, jh, sb], tt + 0.3 + j * 0.05, tj);
      }
      furnishShop(R, trade, tt + 0.35);
      // the boards taken down, leaning on the post
      const sx = left ? xo0 + 0.12 : xo1 - 0.12;
      for (let b = 0; b < 3 + Math.floor(r() * 3); b++) {
        L.add('wood', [sx + (left ? 1 : -1) * b * 0.035, (yb1 - yb0) * 0.47 + y0, zF - 0.25 - b * 0.06], [0, 0, (left ? -1 : 1) * (0.06 + b * 0.012)], [0.03, (yb1 - yb0) * 0.94, bwid - 0.02], at(tt + 0.2 + b * 0.04, 0.3), [0.2 + tone * 0.4, 0, 0, r()]);
      }
    }
  }

  // upper floor
  const zTop = zU; // the face of the top storey (= zW unless it projects)
  if (two) {
    const tu = tf + 0.1;
    if (spec.upper === 'wall') {
      const openings = [];
      for (let i = 0; i < spec.bays; i++) {
        const [xa, xb] = bayX(i);
        const xc = (xa + xb) / 2 + (r() - 0.5) * 0.2;
        const ww = 0.95 + r() * 0.3, wh = 0.95 + r() * 0.2, sill = 0.85 + r() * 0.1;
        openings.push({ x0: xc - ww / 2, x1: xc + ww / 2, y0: yF + sill, y1: Math.min(yF + sill + wh, yE - 0.35), kind: 'win', frame: r() < 0.5 ? 'wood' : 'granite', pat: latAt(i, 1) });
      }
      wallWith(-xi, xi, yF, yE, zW, 0.28, 1, openings, tu);
      L.sketchBox(-xi, xi, yF, yE, zW - 0.28, zW);
    } else {
      const zf = spec.upper === 'over' ? zU : zW;
      if (ov > 0) {
        // joists cantilevered out over the street, a floor board edge and a soffit under them
        for (let i = 0; i <= spec.bays * 2; i++) {
          const x = Math.min(Math.max(-W / 2 + i * spec.bayW / 2, -xi + 0.1), xi - 0.1);
          L.box('wood', x - 0.06, x + 0.06, yF - 0.2, yF - 0.02, zW - 0.25, zU + 0.08, at(tu + i * 0.02, 0.3, MODE.DROP, 0.8), woodV(2));
        }
        L.box('wood', -xi, xi, yF - 0.22, yF - 0.18, zW, zU, at(tu + 0.1, 0.3), woodV(1, tone * 0.5));
      }
      L.box('wood', -xi, xi, yF - 0.04, yF + 0.16, zf - 0.16, zf + 0.02, at(tu + 0.15, 0.35, MODE.DROP, 0.8), woodV(1));
      const zw = spec.balcony ? zW : zf; // windows stand back behind a balcony
      if (spec.balcony) {
        for (const x of postLines) {
          const xx = Math.min(Math.max(x, -xi + 0.07), xi - 0.07);
          L.box('wood', xx - 0.07, xx + 0.07, yF + 0.16, yE - 0.02, zw - 0.14, zw, at(tu + 0.2, 0.4, MODE.RISE), woodV(0));
        }
      }
      for (let i = 0; i < spec.bays; i++) {
        const [xa0, xb0] = bayX(i);
        const xa = xa0 + 0.07, xb = xb0 - 0.07;
        const tb = tu + 0.3 + i * 0.12;
        const pat = latAt(i, 1);
        if (spec.balcony) {
          // 美人靠: a seat on the balcony edge with its curved back leaning out over the street
          const ys = yF + 0.48;
          L.box('wood', xa, xb, yF + 0.16, ys, zf - 0.06, zf - 0.02, at(tb, 0.3, MODE.RISE), woodV(1));
          L.box('wood', xa, xb, ys, ys + 0.06, zf - 0.36, zf + 0.02, at(tb + 0.05, 0.3), woodV(1, tone * 0.5));
          const lean = 0.42, bh = 0.62;
          L.add('lattice', [(xa + xb) / 2, ys + 0.06 + Math.cos(lean) * bh / 2, zf + Math.sin(lean) * bh / 2], [lean, 0, 0], [xb - xa, bh, 1], at(tb + 0.1), [2, 0, tone, r()]);
          L.add('wood', [(xa + xb) / 2, ys + 0.06 + Math.cos(lean) * bh, zf + Math.sin(lean) * bh], [lean, 0, 0], [xb - xa, 0.05, 0.09], at(tb + 0.15), woodV(1));
          casements(xa, xb, yF + 0.2, yE - 0.36, zw - 0.05, pat + 10, r() < 0.5 ? 1 : 0, tb + 0.2);
        } else {
          // the apron, a sill rail, the casements, a head rail and the frieze
          L.box('wood', xa, xb, yF + 0.16, yF + 0.86, zf - 0.08, zf - 0.04, at(tb, 0.3, MODE.RISE), [0.15 + tone * 0.4, 0, 0, r()]);
          L.box('wood', xa, xb, yF + 0.47, yF + 0.52, zf - 0.04, zf - 0.015, at(tb + 0.05, 0.3), woodV(1));
          L.box('wood', xa, xb, yF + 0.86, yF + 0.95, zf - 0.13, zf + 0.02, at(tb + 0.05, 0.3), woodV(1));
          casements(xa, xb, yF + 0.95, yE - 0.36, zf - 0.06, pat, r() < 0.55 ? 1 : 0, tb + 0.1);
          sea.wins.push({ x0: xa, x1: xb, y0: yF + 0.95, y1: yE - 0.36, zf, timber: true, propped: sea.lastOpen > 0 });
        }
        L.box('wood', xa, xb, yE - 0.36, yE - 0.29, zw - 0.11, zw, at(tb + 0.2, 0.3), woodV(1));
        L.box('wood', xa, xb, yE - 0.29, yE - 0.02, zw - 0.07, zw - 0.03, at(tb + 0.22, 0.3), [0.12 + tone * 0.4, 1, 0, r()]);
      }
      L.sketchBox(-xi, xi, yF, yE, zf - 0.14, zf);
    }
    tf = tu + 0.4 + spec.bays * 0.12;
  }

  // the waist eave (腰檐) between the floors, on its rafters and brackets
  if (two && spec.waist && !C) {
    const zt = zW + 0.95, y0 = yF - 0.06, y1 = yF + 0.46;
    const tw = tf;
    for (let x = -xi + 0.12; x < xi - 0.05; x += 0.3) rafter(x, zW - 0.02, y1 - 0.08, zt - 0.02, y0 - 0.08, tw + (x + xi) * 0.01, 0.05, 0.06);
    deck(-xi, xi, zW - 0.02, y1 - 0.08, zt - 0.02, y0 - 0.08, tw + 0.2, 0.06);
    L.box('wood', -xi, xi, y0 - 0.06, y0 - 0.01, zt - 0.12, zt, at(tw + 0.25, 0.3), woodV(1));
    for (const x of postLines) {
      const xx = Math.min(Math.max(x, -xi + 0.1), xi - 0.1);
      rafter(xx, zW + 0.02, yF - 0.95, zW + 0.72, y0 - 0.12, tw + 0.1, 0.08, 0.08);
    }
    tileSlope(L, -xi + 0.02, xi - 0.02, [y0, zt], [y1, zW + 0.04], 1, T(tw + 0.35), 0.012 * speed, { pool: 'tileS', tone: 0.5 + (tone - 0.5) * 0.3, lichen: age, sag: 0.03, dur: 0.4 });
    L.box('ridge', -xi, xi, y1 - 0.02, y1 + 0.1, zW - 0.02, zW + 0.12, at(tw + 0.9, 0.3, MODE.DROP, 0.5), [0, 1, tone, mossW()]);
    tf = tw + 0.6;
  }

  // ---- stage 3: rafters under the eaves, then the tiles laid row by row from the eaves up, front slope then back
  function rafter(x, za, ya, zb, yb, tt, w = 0.065, h = 0.075) {
    const len = Math.hypot(zb - za, yb - ya), ang = Math.atan2(yb - ya, zb - za);
    L.add('wood', [x, (ya + yb) / 2, (za + zb) / 2], [-ang, 0, 0], [w, h, len], { t: T(tt), dur: 0.3, dy: 0.8, mode: MODE.DROP }, woodV(2, tone * 0.8));
  }
  // the thin brick deck (望砖) on the rafters, seen from below between them
  function deck(x0, x1, za, ya, zb, yb, tt, h = 0.075) {
    const len = Math.hypot(zb - za, yb - ya), ang = Math.atan2(yb - ya, zb - za);
    const o = (h / 2 + 0.015) / Math.max(Math.abs(Math.cos(ang)), 0.5);
    L.add('granite', [(x0 + x1) / 2, (ya + yb) / 2 + o, (za + zb) / 2], [-ang, 0, 0], [x1 - x0, 0.03, len], { t: T(tt), dur: 0.3, mode: MODE.POP }, [0.85, 0.1, 0, r()]);
  }
  t = Math.max(t + 0.6, tf) + 0.1;
  for (const s of [1, -1]) {
    const za = s > 0 ? zTop - 0.3 : -zW + 0.3, zb = s > 0 ? zTipF + 0.02 : zTipB - 0.02;
    let i = 0;
    for (let x = -xi + 0.12; x < xi - 0.05; x += 0.24, i++) rafter(x, za, roofY(za) - 0.1, zb, roofY(zb) - 0.1, t + i * 0.006);
    deck(-xi, xi, za, roofY(za) - 0.1, zb, roofY(zb) - 0.1, t + 0.25);
    // the eave board (连檐) over the rafter ends
    L.box('wood', -xi, xi, yTip - 0.045, yTip - 0.005, Math.min(zb, zb - s * 0.12), Math.max(zb, zb - s * 0.12), at(t + 0.3, 0.3), woodV(1, tone * 0.7));
  }
  t += 0.45;
  const xr0 = -xi + 0.02, xr1 = xi - 0.02;
  const wave = 0.018;
  const nRows = Math.floor((xr1 - xr0) / 0.205);
  for (const s of [1, -1]) {
    tileSlope(L, xr0, xr1, [yTip, s > 0 ? zTipF : zTipB], [yR, zc + 0.02 * s], s, T(t), wave * speed, { tone: 0.5 + (tone - 0.5) * 0.3, lichen: age, sag });
    t += nRows * wave * 0.5 + 0.55;
  }

  // ---- stage 4: the ridge, then the gable copings and their upturned ends
  t += 0.35;
  {
    const plainG = spec.gable !== 'step';
    const x0 = plainG ? -W / 2 - 0.26 : -xi, x1 = -x0;
    L.box('ridge', x0, x1, yR - 0.04, yR + 0.1, zc - 0.2, zc + 0.2, { t: T(t), dur: 0.45, dy: 1.0, mode: MODE.DROP }, [0, 0, tone, mossW()]);
    L.box('ridge', x0 + 0.05, x1 - 0.05, yR + 0.1, yR + 0.36, zc - 0.11, zc + 0.11, { t: T(t + 0.12), dur: 0.45, dy: 1.0, mode: MODE.DROP }, [0, 1, tone, mossW()]);
    L.box('ridge', x0 + 0.03, x1 - 0.03, yR + 0.36, yR + 0.42, zc - 0.15, zc + 0.15, { t: T(t + 0.22), dur: 0.4, dy: 0.8, mode: MODE.DROP }, [0, 0, tone, mossW()]);
    L.sketchBox(x0, x1, yR - 0.04, yR + 0.42, zc - 0.2, zc + 0.2);
    const tM = t + 0.35;
    if (spec.ridgeMid === 'flower') {
      // 亮花筒: the middle of the ridge raised into a low lime band pierced with tile openwork, capped, its ends curled
      const hw = 0.6 + (W > 9 ? 0.2 : 0);
      L.box('plaster', -hw, hw, yR + 0.36, yR + 0.68, zc - 0.1, zc + 0.1, at(tM, 0.35, MODE.RISE), wallV(yR + 0.36 - hp, 0.0));
      for (const s of [-1, 1]) L.add('lattice', [0, yR + 0.52, zc + s * 0.104], [0, s > 0 ? 0 : Math.PI, 0], [2 * hw - 0.14, 0.22, 1], at(tM + 0.1), [8, 0, 0.05, mossW()]);
      L.box('ridge', -hw - 0.08, hw + 0.08, yR + 0.68, yR + 0.75, zc - 0.15, zc + 0.15, at(tM + 0.15, 0.3, MODE.DROP, 0.4), [0, 0, tone, mossW()]);
      for (const s of [-1, 1]) L.add('curl', [s * (hw + 0.02), yR + 0.42, zc], [0, s * Math.PI / 2, 0], [0.15, 0.45, 0.42], at(tM + 0.22, 0.35), [0, 0, tone, age]);
      L.sketchBox(-hw - 0.2, hw + 0.2, yR + 0.36, yR + 0.9, zc - 0.15, zc + 0.15);
    } else if (spec.ridgeMid === 'crown') {
      // 宝顶: a gourd finial on a stepped base
      L.box('ridge', -0.3, 0.3, yR + 0.36, yR + 0.46, zc - 0.17, zc + 0.17, at(tM, 0.3, MODE.DROP, 0.4), [0, 1, tone, mossW()]);
      L.box('ridge', -0.2, 0.2, yR + 0.46, yR + 0.54, zc - 0.12, zc + 0.12, at(tM + 0.05, 0.3, MODE.DROP, 0.4), [0, 0, tone, mossW()]);
      // the gourd in grey clay, its round bellies as crossed octagons (a lantern here would be taken for a lamp)
      for (const [yc, w, h, dt] of [[0.68, 0.3, 0.26, 0.1], [0.85, 0.11, 0.06, 0.13], [0.92, 0.19, 0.17, 0.16]])
        for (const a of [0, Math.PI / 4]) L.add('ridge', [0, yR + yc, zc], [0, a, 0], [w, h, w], at(tM + dt, 0.3, MODE.POP), [0, 0, tone, mossW()]);
      L.box('ridge', -0.025, 0.025, yR + 0.98, yR + 1.12, zc - 0.025, zc + 0.025, at(tM + 0.2, 0.3, MODE.RISE), [0, 0, tone, 0]);
      L.sketchBox(-0.3, 0.3, yR + 0.36, yR + 1.12, zc - 0.17, zc + 0.17);
    }
    if (plainG) {
      for (const s of [-1, 1]) {
        const xe = s * (x1 - 0.3);
        if (spec.ridge === 'cane') {
          L.box('ridge', xe - 0.14, xe + 0.14, yR + 0.36, yR + 0.62, zc - 0.13, zc + 0.13, at(t + 0.4), [0, 0, tone, mossW()]);
        } else {
          const big = spec.ridge === 'horn';
          L.add('curl', [xe, yR + 0.1, zc], [0, s * Math.PI / 2, 0], [0.22, big ? 1.5 : 1.05, big ? 1.7 : 1.0], at(t + 0.4, 0.4), [0, 0, tone, age]);
        }
      }
    }
  }
  t += 0.6;
  const tC = t;
  for (const c of copings) {
    if (c.verge) {
      // 硬山: a tiled verge down each slope of each gable, its drips hanging along both faces
      const { yB, yA } = c;
      const run = zFr - zc, slope = Math.atan(k), len = Math.hypot(run, yA - yB);
      for (const gx of gables) {
        for (const s of [-1, 1]) {
          const zm = zc + s * run / 2, ym = (yB + yA) / 2;
          L.add('ridge', [gx, ym + 0.07, zm], [s * slope, 0, 0], [wt + 0.36, 0.1, len + 0.05], { t: T(tC), dur: 0.4, dy: 0.8, mode: MODE.DROP }, [0, 1, tone, mossW()]);
          L.add('ridge', [gx, ym + 0.16, zm], [s * slope, 0, 0], [0.16, 0.1, len + 0.05], { t: T(tC + 0.1), dur: 0.4, dy: 0.8, mode: MODE.DROP }, [0, 1, tone, mossW()]);
          const nd = Math.floor(len / 0.2);
          for (const fs of [-1, 1]) {
            for (let i = 0; i < nd; i++) {
              const u = (i + 0.5) / nd;
              const zz = zc + s * run * u, yy = yA + (yB - yA) * u + 0.03;
              L.add('eave', [gx + fs * (wt / 2 + 0.17), yy, zz], [0, fs > 0 ? -Math.PI / 2 : Math.PI / 2, -s * fs * slope], [0.95, 0.95, 0.95], at(tC + 0.2 + u * 0.3, 0.25), [i % 2, 0, tone, age]);
            }
          }
        }
      }
      continue;
    }
    // a 马头墙 coping: two little tiled slopes over the wall top, a ridge, drips along both eaves
    const o = 0.17, cy = c.y, ch = (wt / 2 + o) * Math.tan(0.5);
    const tt = tC + c.k * 0.25;
    for (const fs of [-1, 1]) {
      tileSlope(L, c.z0, c.z1, [cy - 0.02, c.x + fs * (wt / 2 + o)], [cy + ch, c.x + fs * 0.03], 1, T(tt), 0.006 * speed, { alongZ: true, pool: 'tileS', scale: 0.82, tone: 0.5 + (tone - 0.5) * 0.3, lichen: age, dur: 0.3, noSketch: true });
    }
    L.box('ridge', c.x - 0.08, c.x + 0.08, cy + ch - 0.03, cy + ch + 0.1, c.z0, c.z1, { t: T(tt + 0.3), dur: 0.35, dy: 0.7, mode: MODE.DROP }, [0, 1, tone, mossW()]);
    L.box('ridge', c.x - wt / 2 - 0.02, c.x + wt / 2 + 0.02, cy - 0.06, cy, c.z0, c.z1, { t: T(tt - 0.05), dur: 0.3, dy: 0.5, mode: MODE.DROP }, [0, 0, tone, mossW()]);
    L.sketchBox(c.x - wt / 2 - o, c.x + wt / 2 + o, cy - 0.04, cy + ch + 0.1, c.z0, c.z1);
    // the 座头 at each outer end: a block a little wider than the coping and an upturned tail
    for (const s of c.ends) {
      const ze = s > 0 ? c.z1 : c.z0;
      L.box('ridge', c.x - wt / 2 - 0.08, c.x + wt / 2 + 0.08, cy - 0.06, cy + 0.1, Math.min(ze, ze - s * 0.42), Math.max(ze, ze - s * 0.42), at(tt + 0.35, 0.3), [0, 0, tone, mossW()]);
      L.add('curl', [c.x, cy + ch - 0.06, ze - s * 0.06], [0, s > 0 ? 0 : Math.PI, 0], [0.2, 0.85, 0.9], at(tt + 0.45, 0.35), [0, 0, tone, age]);
    }
  }
  t = tC + 0.25 * (spec.levels ?? 2) + 0.5;
  if (C) {
    const i0 = L.parts.length;
    t = corridor(C, t);
    L.corridor = [i0, L.parts.length];
  }

  // ---- stage 4b: the corridor (廊棚) out to the canal edge: posts on granite drums, tie beams back to the house front,
  // beams and purlins post to post, rafters with a brick deck, one slope of tiles draining to the water with its
  // drips along the eave, 美人靠 between the posts and a red lantern in each bay. Drawn with its own random stream.
  function corridor(C, t0) {
    let corrStyle = null;
    const rMain = r;
    r = seeded(spec.seed * 4231 + 17);
    const Y = (u) => C.dy + CY0 + CK * u;
    const sec = Math.hypot(1, CK), pitch = Math.atan(CK);
    const lane = C.dy;
    const lerp2 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const E = C.edge, cum = [0];
    for (let i = 1; i < E.length; i++) cum.push(cum[i - 1] + Math.hypot(E[i][0] - E[i - 1][0], E[i][1] - E[i - 1][1]));
    const tot = cum[cum.length - 1];
    const edgeAt = (f) => {
      const d = f * tot;
      let i = 1;
      while (i < E.length - 1 && cum[i] < d) i++;
      const k = (d - cum[i - 1]) / Math.max(cum[i] - cum[i - 1], 1e-6);
      return lerp2(E[i - 1], E[i], Math.min(Math.max(k, 0), 1));
    };
    // the corridor at fraction f from its L end to its R end: foot on the post line, head at the house front
    const row = (f) => {
      const P = edgeAt(f), Wp = lerp2(C.L.w, C.R.w, f);
      const u = Math.hypot(P[0] - Wp[0], P[1] - Wp[1]);
      const o = [(P[0] - Wp[0]) / u, (P[1] - Wp[1]) / u];
      return { P, u, o, yaw: Math.atan2(-o[0], -o[1]) };
    };
    const inward = (R, u) => [R.P[0] - R.o[0] * u, R.P[1] - R.o[1] * u];
    const wWall = Math.hypot(C.R.w[0] - C.L.w[0], C.R.w[1] - C.L.w[1]);
    const wMean = (wWall + tot) / 2;
    const tone2 = 0.5 + (tone - 0.5) * 0.3;
    const stoneV = () => [0.55 + r() * 0.3, 0.3 + age * 0.4, 0, r()];
    const y0 = Y(0);
    // joinery drawn from its own stream, so what the corridor's stream places stays where it was
    const rx = seeded(spec.seed * 977 + 5);
    const polished = (v) => { v[2] = 1; return v; };
    const hung = rx() < 0.55;
    let t = t0;

    // posts and the tie beams (穿枋) from each back to the wall plate
    for (const [px, pz, wx, wz] of C.posts) {
      // a square footing let into the paving, and the drum (鼓磴) that keeps the post's foot out of the wet
      const sv = stoneV(), yawP = Math.atan2(-(pz - wz), px - wx) + Math.PI / 2;
      L.add('granite', [px, lane - 0.24, pz], [0, yawP, 0], [0.4, 0.58, 0.4], at(t, 0.35, MODE.DROP, 0.6), sv);
      L.add('drum', [px, lane + 0.125, pz], [0, sv[3] * 6, 0], [0.31, 0.17, 0.31], at(t + 0.04, 0.35, MODE.DROP, 0.6), [sv[0] * 0.45, sv[1], 0, sv[3]]);
      L.add('post', [px, (lane + 0.2 + y0 - 0.475) / 2, pz], [0, 0, 0], [0.19, y0 - 0.475 - lane - 0.2, 0.19], at(t + 0.1, 0.45, MODE.RISE), woodV(0));
      L.sketch([px, (lane + y0 - 0.3) / 2, pz], [0, 0, 0], [0.22, y0 - 0.3 - lane, 0.22]);
      const uw = Math.hypot(px - wx, pz - wz), o = [(px - wx) / uw, (pz - wz) / uw];
      const uc = (uw - 0.14) / 2;
      L.add('wood', [px - o[0] * uc, Y(uc) - 0.33, pz - o[1] * uc], [-pitch, Math.atan2(-o[0], -o[1]), 0], [0.1, 0.13, (uw + 0.14) * sec], at(t + 0.45, 0.35, MODE.DROP, 0.8), woodV(2));
      t += 0.06;
    }
    t += 0.4;
    // beam and purlin along the posts, the middle purlin on the tie beams
    for (const bay of C.bays) {
      const { a, b, oa, ob } = bay;
      const Lb = Math.hypot(b[0] - a[0], b[1] - a[1]), yawB = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      const m = lerp2(a, b, 0.5);
      L.add('wood', [m[0], y0 - 0.385, m[1]], [0, yawB, 0], [Lb + 0.1, 0.18, 0.11], at(t, 0.35, MODE.DROP, 0.8), woodV(1));
      L.add('post', [m[0], y0 - 0.22, m[1]], [0, yawB, Math.PI / 2], [0.15, Lb + 0.12, 0.15], at(t + 0.1, 0.35, MODE.DROP, 0.8), woodV(1));
      const ai = [a[0] - oa[0] * 2, a[1] - oa[1] * 2], bi = [b[0] - ob[0] * 2, b[1] - ob[1] * 2];
      const mi = lerp2(ai, bi, 0.5), Li = Math.hypot(bi[0] - ai[0], bi[1] - ai[1]);
      L.add('post', [mi[0], Y(2) - 0.205, mi[1]], [0, Math.atan2(-(bi[1] - ai[1]), bi[0] - ai[0]), Math.PI / 2], [0.12, Li + 0.12, 0.12], at(t + 0.15, 0.35, MODE.DROP, 0.8), woodV(1));
      t += 0.05;
    }
    // the wall plate on the house front, and the rafters with their deck of thin bricks (望砖) and the dark bed
    {
      const uL = row(0).u, uR = row(1).u, len = wWall;
      const roll = Math.atan2(Y(uR) - Y(uL), len), yaw = Math.atan2(-(C.R.w[1] - C.L.w[1]), C.R.w[0] - C.L.w[0]);
      const m = lerp2(C.L.w, C.R.w, 0.5);
      L.add('wood', [m[0], (Y(uL) + Y(uR)) / 2 - 0.225, m[1] + 0.07], [0, yaw, roll], [len, 0.16, 0.12], at(t, 0.35, MODE.DROP, 0.8), woodV(1));
    }
    t += 0.25;
    const nR = Math.max(2, Math.round(wMean / 0.4));
    for (let j = 0; j < nR; j++) {
      const R = row((j + 0.5) / nR);
      const uc = (R.u - 0.45) / 2, q = inward(R, uc);
      L.add('wood', [q[0], Y(uc) - 0.1075, q[1]], [-pitch, R.yaw, 0], [0.065, 0.075, (R.u + 0.45) * sec], at(t + j * 0.012, 0.3, MODE.DROP, 0.8), woodV(2, tone * 0.8));
      const qd = inward(R, R.u / 2);
      L.add('granite', [qd[0], Y(R.u / 2) - 0.055, qd[1]], [-pitch, R.yaw, 0], [(wMean / nR) * 0.998, 0.03, R.u * sec], at(t + 0.3 + j * 0.012, 0.3), [0.85, 0.1, 0, r()]);
      const uu = (R.u - 0.48) / 2, qu = inward(R, uu);
      L.add('ridge', [qu[0], Y(uu) - 0.03, qu[1]], [-pitch, R.yaw, 0], [wMean / nR + 0.01, 0.02, (R.u + 0.48) * sec], at(t + 0.35 + j * 0.012, 0.3), [0, 2, 0.2, 0]);
    }
    {
      const a = inward(row(0), -0.45), b = inward(row(1), -0.45);
      const m = lerp2(a, b, 0.5);
      L.add('wood', [m[0], Y(-0.45) - 0.09, m[1]], [0, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), 0], [Math.hypot(b[0] - a[0], b[1] - a[1]), 0.06, 0.04], at(t + 0.3, 0.3), woodV(1, tone * 0.7));
    }
    t += 0.45 + nR * 0.012;
    // the tiles, row by row from the L end: pans and covers from the drip at the eave to the wall
    const nP = Math.max(2, Math.round(wWall / 0.205));
    const tile = (f, cover, ti) => {
      const R = row(f), e = inward(R, -0.5), len = (R.u + 0.5) * sec;
      const j = (r() - 0.5) * 0.25;
      const y = Y(-0.5) + (cover ? 0.036 : 0.004);
      L.add('tile', [e[0], y, e[1]], [-pitch, R.yaw, 0], cover ? [0.15, 0.05, len] : [0.21, 0.034, len], { t: T(ti), dur: 0.55, mode: MODE.LAY }, [cover ? 1 : 0, len, tone2 + j, age]);
      L.add('eave', [e[0], y, e[1]], [-pitch, R.yaw, 0], [1, 1, 1], at(ti + 0.07, 0.25), [cover ? 1 : 0, 0, tone2 + j, age]);
    };
    for (let i = 0; i < nP; i++) {
      tile((i + 0.5) / nP, false, t + i * 0.014);
      if (i > 0) tile(i / nP, true, t + i * 0.014 + 0.18);
    }
    if (C.L.cover) tile(0, true, t + 0.18);
    if (C.R.cover) tile(1, true, t + nP * 0.014 + 0.18);
    {
      const R = row(0.5), uc = (R.u - 0.5) / 2, q = inward(R, uc);
      L.sketch([q[0], Y(uc) + 0.04, q[1]], [-pitch, R.yaw, 0], [wWall, 0.06, (R.u + 0.5) * sec]);
    }
    t += nP * 0.014 + 0.6;
    // the flashing where the slope meets the house, and a verge on each open end
    {
      const uL = row(0).u, uR = row(1).u;
      const roll = Math.atan2(Y(uR) - Y(uL), wWall), yaw = Math.atan2(-(C.R.w[1] - C.L.w[1]), C.R.w[0] - C.L.w[0]);
      const m = lerp2(C.L.w, C.R.w, 0.5);
      L.add('ridge', [m[0], (Y(uL) + Y(uR)) / 2 + 0.07, m[1] + 0.1], [0, yaw, roll], [wWall, 0.12, 0.2], at(t, 0.3, MODE.DROP, 0.5), [0, 1, tone, mossW()]);
    }
    L.verge = {};
    for (const [f, end] of [[0, C.L], [1, C.R]]) {
      if (!end.open) continue;
      L.verge[f === 0 ? 'L' : 'R'] = [L.parts.length, L.parts.length + 2];
      const R = row(f), uc = (R.u - 0.5) / 2, q = inward(R, uc), len = (R.u + 0.5) * sec;
      L.add('ridge', [q[0], Y(uc) + 0.075, q[1]], [-pitch, R.yaw, 0], [0.2, 0.1, len], at(t + 0.1, 0.3, MODE.DROP, 0.5), [0, 1, tone, mossW()]);
      L.add('wood', [q[0], Y(uc) - 0.11, q[1]], [-pitch, R.yaw, 0], [0.04, 0.22, len], at(t + 0.05, 0.3), woodV(2, tone * 0.7));
    }
    t += 0.35;
    // 美人靠 between the posts, the back curving out over the water; a lantern under the eave in each bay
    for (const bay of C.bays) {
      const { a, b, oa, ob } = bay;
      const Lb = Math.hypot(b[0] - a[0], b[1] - a[1]), yawB = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      const e1 = [(b[0] - a[0]) / Lb, (b[1] - a[1]) / Lb];
      const ol = Math.hypot(oa[0] + ob[0], oa[1] + ob[1]), e2 = [(oa[0] + ob[0]) / ol, (oa[1] + ob[1]) / ol];
      const B = (sAl, v) => [a[0] + e1[0] * sAl + e2[0] * v, a[1] + e1[1] * sAl + e2[1] * v];
      if (bay.bench) {
        const lb = Lb - 0.32, mid = Lb / 2;
        let q = B(mid, -0.12);
        L.add('wood', [q[0], lane + 0.445, q[1]], [0, yawB, 0], [lb, 0.05, 0.36], at(t, 0.3, MODE.DROP, 0.5), polished(woodV(1)));
        q = B(mid, 0.03);
        L.add('wood', [q[0], lane + 0.23, q[1]], [0, yawB, 0], [lb, 0.36, 0.024], at(t - 0.05, 0.3, MODE.RISE), woodV(0, tone * 0.6));
        // the boards stand in a frame: a sill off the stone, a rail under the seat, stiles between
        const fr = (s, y, w, h, d, axis) => { const p = B(s, 0.045); L.add('wood', [p[0], y, p[1]], [0, yawB, 0], [w, h, d], at(t - 0.02, 0.3, MODE.RISE), [0.2 + tone * 0.4 + (rx() - 0.5) * 0.12, axis, 0, rx()]); };
        fr(mid, lane + 0.07, lb + 0.12, 0.075, 0.07, 1);
        fr(mid, lane + 0.402, lb + 0.06, 0.045, 0.065, 1);
        const nF = Math.max(2, Math.round(lb / 0.75));
        for (let k = 0; k <= nF; k++) fr(0.16 + 0.03 + (k * (lb - 0.06)) / nF, lane + 0.243, 0.055, 0.275, 0.058, 0);
        const nl = Math.max(2, Math.round(lb / 1.1) + 1);
        for (let k = 0; k < nl; k++) {
          q = B(0.24 + (k * (Lb - 0.48)) / (nl - 1), -0.26);
          L.add('wood', [q[0], lane + 0.21, q[1]], [0, yawB, 0], [0.06, 0.42, 0.06], at(t - 0.05, 0.3, MODE.RISE), woodV(0));
        }
        const l1 = 0.22, h1b = 0.3, l2 = 0.72, h2b = 0.36;
        const v1 = 0.05 + Math.sin(l1) * h1b, y1 = lane + 0.47 + Math.cos(l1) * h1b;
        const v2 = v1 + Math.sin(l2) * h2b, y2 = y1 + Math.cos(l2) * h2b;
        // the back's slats, each bending outward at the middle rail
        const nS = Math.round(lb / 0.105);
        for (let k = 0; k < nS; k++) {
          const sk = 0.16 + ((k + 0.5) * lb) / nS;
          q = B(sk, 0.05 + (Math.sin(l1) * h1b) / 2);
          L.add('wood', [q[0], lane + 0.47 + (Math.cos(l1) * h1b) / 2, q[1]], [l1, yawB, 0], [0.026, h1b + 0.02, 0.03], at(t + 0.1 + k * 0.004, 0.25, MODE.RISE), woodV(0));
          q = B(sk, v1 + (Math.sin(l2) * h2b) / 2);
          L.add('wood', [q[0], y1 + (Math.cos(l2) * h2b) / 2, q[1]], [l2, yawB, 0], [0.026, h2b + 0.02, 0.03], at(t + 0.14 + k * 0.004, 0.25, MODE.RISE), woodV(0));
        }
        q = B(mid, v1);
        L.add('wood', [q[0], y1, q[1]], [l2, yawB, 0], [lb, 0.05, 0.06], at(t + 0.18), woodV(1));
        q = B(mid, v2);
        L.add('wood', [q[0], y2, q[1]], [l2, yawB, 0], [lb + 0.04, 0.05, 0.1], at(t + 0.2), polished(woodV(1)));
      }
      if (hung) {
        // 挂落: a light lattice hung under the beam between the posts, deeper at its ends. Members 24 mm square
        const yT = y0 - 0.478, w = Lb - 0.2, m = 0.024;
        const bar = (s0, s1, y0b, y1b, axis) => { const p = B(0.1 + (s0 + s1) / 2, 0); L.add('wood', [p[0], (y0b + y1b) / 2, p[1]], [0, yawB, 0], [Math.max(s1 - s0, m), Math.max(y1b - y0b, m), m], at(t + 0.12, 0.3, MODE.DROP, 0.4), [0.2 + tone * 0.4, axis, 0, rx()]); };
        const e = 0.44, dE = 0.42, dM = 0.2;
        bar(0, w, yT - m, yT, 1);
        for (const [a0, a1] of [[0, e], [w - e, w]]) {
          const outer = a0 === 0 ? a0 : a1, inner = a0 === 0 ? a1 : a0, dir = a0 === 0 ? 1 : -1;
          const v = (s, yb, yt = 0) => bar(s - m / 2, s + m / 2, yT - yb, yT - yt, 0);
          v(outer + dir * m / 2, dE); v(outer + dir * 0.15, dE - 0.09); v(inner, dM + 0.1); v(outer + dir * 0.3, dM);
          const h = (s0, s1, y) => bar(Math.min(s0, s1), Math.max(s0, s1), yT - y - m / 2, yT - y + m / 2, 1);
          h(outer, outer + dir * 0.15, dE - 0.09); h(outer, inner, dM + 0.1); h(outer, inner, 0.1);
        }
        bar(e, w - e, yT - dM - m, yT - dM, 1);
        const nC = Math.max(3, Math.round((w - 2 * e) / 0.24));
        for (let k = 1; k < nC; k++) { const s = e + ((w - 2 * e) * k) / nC; bar(s - m / 2, s + m / 2, yT - dM, k % 2 ? yT - 0.1 : yT, 0); }
        bar(e, w - e, yT - 0.1 - m / 2, yT - 0.1 + m / 2, 1);
      }
      if (bay.lantern) {
        const q = B(Lb / 2, 0.22), yl = Y(-0.22) - 0.145 - 0.13 - 0.275;
        L.add('wood', [q[0], yl + 0.275 + 0.065, q[1]], [0, 0, 0], [0.015, 0.13, 0.015], at(t + 0.25, 0.3, MODE.RISE), woodV(0));
        const LS = corrStyle ?? (corrStyle = lanternStyle(spec, seeded(spec.seed * 8111 + 41)));
        L.add('lantern', [q[0], yl, q[1]], [0, 0, 0], [0.42, 0.55, 0.42], at(t + 0.3, 0.45), [LS.ch, 1, LS.z + LS.fade, r()]);
      }
      t += 0.08;
    }
    r = rMain;
    return t + 0.3;
  }

  // ---- stage 5: lanterns, the shop's board and flag, washing, pots, firewood
  const tP = t;
  // the draws the old lanterns took are still taken, so the rest of the house is unchanged
  if (spec.lantern && !C) for (let i = 0, n = spec.shop || spec.bays > 2 ? 2 : 1; i < n; i++) r();
  // where the shop's flag hangs, decided here so the lanterns can keep clear of it
  const flagSide = spec.shop && spec.flag >= 0 ? (r() < 0.5 ? -1 : 1) : 0;
  const lamps = [];
  {
    const rL = seeded(spec.seed * 8111 + 41);
    const LS = lanternStyle(spec, rL);
    // a lantern hung from yTop (the underside it hangs from) on a cord: body sx wide and sy tall, its centre below
    const hang = (x, yTop, z, sx, sy, tt, ch = LS.ch, cord = 0.12, own = false) => {
      const yc = yTop - cord - 0.62 * sy;
      L.add('wood', [x, yTop - cord / 2 + 0.01, z], [0, 0, 0], [0.016, cord + 0.02, 0.016], at(tt, 0.3, MODE.RISE), woodV(0, 0.1));
      L.add('lantern', [x, yc, z], [0, 0, 0], [sx, sy, sx], at(tt + 0.1, 0.45), [ch, 1, LS.z + Math.min(0.99, LS.fade + rL() * 0.15), rL()]);
      if (own) L.parts[L.parts.length - 1].ownLamp = true;
      return yc;
    };
    // the line lanterns hang on along the front: under the eave of a one-storey house, under a projecting or waist-eaved
    // upper floor, or under the upper floor's beam
    const yH = two ? (ov > 0 ? yF - 0.24 : spec.waist ? yF - 0.2 : yF - 0.12) : yE - 0.35;
    const zl = two ? (ov > 0 ? zW + ov * 0.55 : spec.waist ? zW + 0.6 : zW + 0.45) : zW + 0.6;
    const S = LS.size;
    if (!C) {
      if (spec.shop) {
        // a shop: one at every post along its front, the rhythm of its bays, but not where its flag hangs
        for (let i = 0; i <= spec.bays; i++) {
          const x = Math.min(Math.max(postLines[i], -xi + 0.45), xi - 0.45);
          if ((i === 0 && flagSide < 0) || (i === spec.bays && flagSide > 0)) continue;
          const big = spec.tea && (i === midBay || i === midBay + 1);
          const yc = hang(x, yH, zl, big ? S[0] * 1.3 : S[0], big ? S[1] * 1.35 : S[1], tP + i * 0.06);
          lamps.push([x, yc, zl]);
        }
      } else {
        // a house: a pair either side of its door, from the brackets of its door hood if it has one
        const door = sea.doors[0];
        const hd = sea.hood;
        let xs;
        if (hd) xs = [hd.xc - hd.hw + 0.18, hd.xc + hd.hw - 0.18];
        else if (door?.kind === 'stone') xs = [door.xL - 0.32, door.xR + 0.32];
        else { const b = Math.max(sea.doorBay, 0); xs = [postLines[b] + 0.22, postLines[b + 1] - 0.22]; }
        for (const [k, x0] of xs.entries()) {
          const x = Math.min(Math.max(x0, -xi + 0.45), xi - 0.45);
          const yc = hd ? hang(x, hd.y0 - 0.3, hd.zf + 0.4, S[0], S[1], tP + k * 0.06, LS.ch, 0.06) : hang(x, yH, zl, S[0], S[1], tP + k * 0.06);
          lamps.push([x, yc, hd ? hd.zf + 0.4 : zl]);
        }
      }
    }
    // a shop's upper floor, projecting or with its balcony: a lantern at the middle of each bay under the eave; a
    // teahouse a close row of small ones right across its front
    if (two && spec.shop && spec.upper !== 'wall') {
      const zE = zU + 0.32, top = Math.min(roofY(zE) - 0.12, yE + 0.12);
      if (spec.tea) {
        const n = Math.max(4, Math.round((2 * xi - 0.6) / 0.85));
        for (let i = 0; i < n; i++) {
          const x = -xi + 0.3 + ((i + 0.5) * (2 * xi - 0.6)) / n;
          hang(x, top, zE, 0.3, 0.36, tP + 0.3 + i * 0.03, LS.ch, 0.05, true);
        }
        // their light, gathered a pair or two at a time
        const nl = Math.max(2, Math.round((2 * xi) / 2.2));
        for (let i = 0; i < nl; i++) L.lights = (L.lights || []).concat([{ c: [-xi + ((i + 0.5) * 2 * xi) / nl, top - 0.4, zE], kind: 'lantern', t: T(tP + 0.6), power: 1.5 }]);
      } else {
        for (let i = 0; i < spec.bays; i++) {
          if (i === sea.laundryBay) continue;
          const [xa, xb] = bayX(i);
          hang((xa + xb) / 2, top, zE, S[0] * 0.9, S[1] * 0.9, tP + 0.3 + i * 0.06);
        }
      }
      sea.upLamps = true;
    }
    // the lane side: a lantern on an iron bracket by the back door, or from the end of its hood
    const bk = sea.back;
    if (bk && bk.clear) {
      const side = rL() < 0.5 ? -1 : 1;
      const x = side > 0 ? bk.x1 + 0.38 : bk.x0 - 0.38;
      if (Math.abs(x) < xi - 0.35) {
        if (bk.hood) hang(x, bk.hood.y0 - 0.14, bk.z - 0.4, S[0] * 0.9, S[1] * 0.9, tP + 0.2, LS.ch, 0.05);
        else {
          const ya = bk.y1 + 0.62;
          L.add('wood', [x, ya, bk.z - 0.24], [0, 0, 0], [0.035, 0.035, 0.5], at(tP + 0.15, 0.3), [0.05, 2, 0, rL()]);
          L.add('wood', [x, ya - 0.14, bk.z - 0.06], [-0.9, 0, 0], [0.025, 0.3, 0.025], at(tP + 0.15, 0.3), [0.05, 0, 0, rL()]);
          hang(x, ya - 0.02, bk.z - 0.42, S[0] * 0.9, S[1] * 0.9, tP + 0.2, LS.ch, 0.08);
        }
      }
    }
    L.lanternStyle = LS;
  }
  if (spec.shop) {
    // the board over the middle bay, and the flag on an arm off the end post
    const [xa, xb] = bayX(midBay, 0.11);
    const sw = Math.min(1.9, xb - xa - 0.3);
    let ys = yTopG - 0.3 - 0.27;
    // under a corridor the board hangs below its wall plate
    if (C) ys = Math.min(ys, C.dy + CY0 + CK * C.uW - 0.62);
    L.box('sign', (xa + xb) / 2 - sw / 2, (xa + xb) / 2 + sw / 2, ys - 0.24, ys + 0.24, zF + 0.01, zF + 0.08, at(tP + 0.3, 0.4), [spec.sign, r() < 0.3 ? 1 : 0, 0, r()]);
    if (spec.flag >= 0) {
      const s = flagSide;
      const xf = s * (xi - 0.25);
      let ya = two ? yF - 0.32 : yE - 0.62;
      if (C) ya = Math.min(ya, C.dy + CY0 + CK * (C.uW - 1.1) - 0.3);
      L.box('wood', xf - 0.04, xf + 0.04, ya - 0.05, ya + 0.03, zF, zF + 1.05, at(tP + 0.35, 0.3), woodV(2));
      L.add('cloth', [xf, ya - 0.05, zF + 0.62], [0, Math.PI / 2, 0], [0.62, 1.45, 1], at(tP + 0.45, 0.45), [spec.flag, [0, 1, 2, 3][Math.floor(r() * 4)] / 5 + 0.1, r(), r()]);
    }
    // a house raised to a shop says so over the roof of the covered walk too, which hides all of its new front from the
    // water: a long cloth sign off an arm at each end of the upper floor (its own draws; the old town has no tiers)
    if (two && spec.tier === 3) {
      const rs = seeded(spec.seed * 3571 + 19), za = zU + (spec.upper === 'wall' ? 0 : 0.1), ya = Math.min(roofY(za + 0.9) - 0.2, yE - 0.1), dye = [0, 1, 2, 3][Math.floor(rs() * 4)] / 5 + 0.1;
      for (const s of [-1, 1]) {
        const x = s * (xi - 0.5);
        L.box('wood', x - 0.035, x + 0.035, ya - 0.04, ya + 0.03, za - 0.1, za + 1.35, at(tP + 0.4, 0.3), woodV(2));
        L.add('cloth', [x, ya - 0.05, za + 0.92], [0, Math.PI / 2, 0], [0.7, Math.min(2.0, ya - yF - 0.3), 1], at(tP + 0.55, 0.45), [spec.flag >= 0 ? spec.flag : 1, dye, rs(), rs()]);
      }
      // and its board over the middle of that floor, leaning out from under the eave
      const bw = Math.min(2.5, 2 * xi - 2.0), bh = 0.62, zb = za + 0.34, yb = Math.min(roofY(zb + 0.1) - 0.2, yE - 0.02) - bh / 2;
      L.add('sign', [0, yb, zb], [0.2, 0, 0], [bw, bh, 0.08], at(tP + 0.7, 0.45), [spec.sign, 1, 0, rs()]);
      for (const s of [-1, 1]) L.box('wood', s * bw * 0.36 - 0.02, s * bw * 0.36 + 0.02, yb + bh / 2 - 0.06, yb + bh / 2 + 0.24, zb - 0.02, zb + 0.02, at(tP + 0.65, 0.3), woodV(2));
    }
    // a bench by the shop
    if (r() < 0.6) {
      const [ba, bb] = shopBays[Math.floor(r() * shopBays.length)];
      const bx = (ba + bb) / 2 + (r() - 0.5) * 0.4, bl = Math.min(1.5, bb - ba - 0.2);
      sea.ground.push([bx, bl / 2 + 0.1]);
      L.box('wood', bx - bl / 2, bx + bl / 2, hp + 0.42, hp + 0.47, zF + 0.3, zF + 0.6, at(tP + 0.5, 0.3), woodV(0, tone * 0.5));
      for (const e of [-1, 1]) L.box('wood', bx + e * (bl / 2 - 0.12) - 0.03, bx + e * (bl / 2 - 0.12) + 0.03, hp, hp + 0.42, zF + 0.33, zF + 0.57, at(tP + 0.45, 0.3), woodV(0));
    }
  }
  if (spec.laundry) {
    // a bamboo pole on two brackets along an upper bay, washing hung from it
    const i = Math.floor(r() * spec.bays);
    sea.laundryBay = i;
    const [xa, xb] = bayX(i, 0.25);
    const zp = zTop + 0.55, yp = yE - 0.55;
    for (const x of [xa, xb]) L.box('wood', x - 0.03, x + 0.03, yp - 0.04, yp + 0.02, zTop - 0.05, zp + 0.05, at(tP + 0.6, 0.3), woodV(2));
    L.add('post', [(xa + xb) / 2, yp + 0.03, zp], [0, 0, Math.PI / 2], [0.045, xb - xa + 0.5, 0.045], at(tP + 0.65, 0.3, MODE.RISE), [0.95, 1, 0, r()]);
    let x = xa + 0.15;
    while (x < xb - 0.35) {
      const w = 0.35 + r() * 0.35, h = 0.45 + r() * 0.5;
      if (x + w > xb) break;
      const kind = r();
      L.add('cloth', [x + w / 2, yp + 0.01, zp], [0, 0, 0], [w, h, 1], at(tP + 0.75 + x * 0.02, 0.35), [kind < 0.3 ? -2 : -1, kind < 0.3 ? 0.05 : [0, 0.25, 0.85, 0.65][Math.floor(r() * 4)], r(), r()]);
      x += w + 0.08 + r() * 0.2;
    }
  }
  {
    // washing at the back: along a balcony rail, or on a bamboo pole run out from an upper window
    const rB = seeded(spec.seed * 7193 + 11);
    const hang = (cx, y, cz, w, h, yaw, k) => {
      const kind = rB();
      L.add('cloth', [cx, y, cz], [0, yaw, 0], [w, h, 1], at(tP + 0.8 + k * 0.08, 0.35), [kind < 0.3 ? -2 : -1, kind < 0.3 ? 0.05 : [0, 0.25, 0.85, 0.65][Math.floor(rB() * 4)], rB(), rB()]);
    };
    for (const [a, b, z, y, how] of backLaundry) {
      if (how === 'along') {
        L.add('post', [(a + b) / 2, y + 0.03, z], [0, 0, Math.PI / 2], [0.045, b - a + 0.3, 0.045], at(tP + 0.65, 0.3, MODE.RISE), [0.95, 1, 0, rB()]);
        let x = a + 0.1, k = 0;
        while (x < b - 0.35) {
          const w = 0.35 + rB() * 0.3;
          if (x + w > b) break;
          hang(x + w / 2, y + 0.01, z, w, 0.45 + rB() * 0.45, Math.PI, k++);
          x += w + 0.1 + rB() * 0.2;
        }
      } else {
        const len = 1.5, tilt = 0.1;
        L.add('post', [a, y + Math.sin(tilt) * len / 2, z - Math.cos(tilt) * len / 2], [-Math.PI / 2 + tilt, 0, 0], [0.045, len, 0.045], at(tP + 0.65, 0.3, MODE.POP), [0.95, 1, 0, rB()]);
        let d = 0.35, k = 0;
        while (d < len - 0.3) {
          const w = 0.3 + rB() * 0.3;
          if (d + w > len) break;
          hang(a, y + Math.sin(tilt) * (d + w / 2) + 0.01, z - (d + w / 2), w, 0.45 + rB() * 0.4, Math.PI / 2, k++);
          d += w + 0.08 + rB() * 0.15;
        }
      }
    }
  }
  {
    // pots by the door and on the upper rails; firewood and a tub against the front
    const spots = [];
    if (!spec.shop) spots.push([-1, hp, zW + 0.45], [1, hp, zW + 0.45]);
    else spots.push([0, hp, zW + 0.4]);
    if (two && spec.upper !== 'wall' && !spec.balcony) spots.push([0.5, yF + 0.95, zTop + 0.02], [-0.5, yF + 0.95, zTop + 0.02]);
    for (let i = 0; i < Math.min(spec.plants, spots.length); i++) {
      const [sx, y, z] = spots[i];
      const x = sx * (spec.bayW * 0.5 + 0.35) + (r() - 0.5) * 0.4;
      const sc = (y > hp ? 0.6 : 0.9) + r() * 0.35;
      if (y === hp) sea.ground.push([Math.min(Math.max(x, -xi + 0.3), xi - 0.3), 0.4]);
      L.add('plant', [Math.min(Math.max(x, -xi + 0.3), xi - 0.3), y, z], [0, r() * 6.28, 0], [sc, sc, sc], at(tP + 0.8 + i * 0.1, 0.4), [r(), r(), 0, r()]);
    }
    if (spec.firewood) {
      const s = r() < 0.5 ? -1 : 1;
      const xw = s * (xi - 0.55);
      sea.ground.push([xw, 0.5], [xw - s * 0.75, 0.3]);
      let j = 0;
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < 4 - layer; i++, j++) {
          L.add('post', [xw + (r() - 0.5) * 0.08, hp + 0.06 + layer * 0.105, zW + 0.22 + (i - (3 - layer) / 2) * 0.115], [0, 0, Math.PI / 2], [0.11 + r() * 0.03, 0.75 + r() * 0.15, 0.11], at(tP + 0.9 + j * 0.04, 0.3), [0.55 + r() * 0.3, 0, 0, r()]);
        }
      }
      L.add('post', [xw - s * 0.75, hp + 0.17, zW + 0.4], [0, 0, 0], [0.4, 0.34, 0.4], at(tP + 1.1, 0.35), [0.45, 0, 0, r()]);
    }
  }

  // ---- the season's things: what the household hangs out and sets out as the year turns, each shown by its season's
  // weight in the shader (kit: sbox, sround). Drawn from a stream of their own, so the house is the same without them.
  {
    const rs = seeded(spec.seed * 3571 + 29);
    const SP = 0, SU = 1, AU = 2, WI = 3, ALL = 4;
    // a roof tray's floor (its centre) above the roof line it is set on: just over the tiles' crowns, its body sunk
    // between them, so the rows' waviness never shows through it nor leaves it floating
    const ROOF_TRAY_DY = 0.125, CORR_TRAY_DY = 0.14;
    let n = 0;
    // they come out with the last of the household's things, never lengthening the build
    const tS = Math.max(tP, L.duration / speed - 0.6);
    const when = () => at(tS + Math.min(n++, 20) * 0.012, 0.35);
    const sv = (season, kind, tone, par) => [season * 16 + kind + 0.12 + rs() * 0.68, tone, par, rs()];
    const B = (season, kind, c, rot, size, tone = rs(), par = 0) => L.add('sbox', c, rot, size, when(), sv(season, kind, tone, par));
    const O = (season, kind, c, rot, size, tone = rs(), par = 0) => L.add('sround', c, rot, size, when(), sv(season, kind, tone, par));
    // under a corridor its roof, d m out from the wall, is the ceiling
    const Yc = (d) => (C ? C.dy + CY0 + CK * (C.uW - d) : Infinity);
    const taken = { [SP]: [], [SU]: [], [AU]: [], [WI]: [] };
    const clear = (season, x, hw) => Math.abs(x) + hw < xi - 0.1 && [...sea.ground, ...taken[season]].every(([gx, gw]) => Math.abs(x - gx) > hw + gw);
    const take = (season, x, hw) => taken[season].push([x, hw]);

    // the doorway: its outer edges, where sprigs and couplets go, and the line the lanterns hang on
    const door = sea.doors[0] ?? null;
    let dX0, dX1, ySpr, zSpr;
    const post = (x) => Math.min(Math.max(x, -xi + 0.1), xi - 0.1);
    if (door?.kind === 'stone') { dX0 = door.xL; dX1 = door.xR; ySpr = door.y1 + 0.2; zSpr = door.zf + 0.09; }
    else { const b = Math.max(sea.doorBay, 0); dX0 = post(postLines[b]) - 0.1; dX1 = post(postLines[b + 1]) + 0.1; ySpr = door ? door.yTr : Math.min(yTopG - 0.45, Yc(0.05) - 0.2); zSpr = zW + 0.07; }
    const yl = C ? Yc(0.6) - 0.78 : two ? (ov > 0 ? yF - 0.65 : spec.waist ? yF - 0.7 : yF - 0.6) : yE - 0.95;
    const zl = C ? zW + 0.6 : two ? (ov > 0 ? zW + ov * 0.55 : spec.waist ? zW + 0.6 : zW + 0.45) : zW + 0.6;

    // winter: new red lanterns either side of the door, where the house has none of its own
    const wLamps = [];
    if (rs() < 0.7) {
      const off = door?.kind === 'stone' ? 0.65 : 0.3;
      for (const x of [dX0 - off, dX1 + off]) {
        if (Math.abs(x) > xi - 0.55 || lamps.some((l) => Math.abs(l[0] - x) < 0.75)) continue;
        B(WI, 8, [x, yl + 0.42, zl], [0, 0, 0], [0.015, 0.32, 0.015], 0.5);
        O(WI, 6, [x, yl, zl], [0, rs() * 3, 0], [0.38, 0.5, 0.38]);
        B(WI, 5, [x, yl - 0.36, zl], [0, 0, 0], [0.04, 0.22, 0.04], 0.6, 0);
        wLamps.push(x);
      }
    }
    // winter: couplets (春联) and a 福 on the door; spring: willow sprigs over it (插柳)
    const gold = rs() < 0.3 ? 1 : 0;
    const couplet = (x, top, w, h, z) => B(WI, 5, [x, top - h / 2, z], [0, 0, 0], [w, h, 0.004], 0.5 + rs() * 0.5, gold);
    const fu = (x, y, z, sz) => B(WI, 6, [x, y, z], [0, 0, Math.PI / 4], [sz, sz, 0.004], rs(), rs() < 0.3 ? 1 : 0);
    if (door?.kind === 'stone') {
      const cw = 0.24 + rs() * 0.04, ch = Math.min(1.6, door.y1 - door.y0 - 0.35);
      couplet(door.xL - 0.03 - cw / 2, door.y1 + 0.02, cw, ch, door.zf + 0.007);
      couplet(door.xR + 0.03 + cw / 2, door.y1 + 0.02, cw, ch, door.zf + 0.007);
      couplet((door.x0 + door.x1) / 2, door.y1 + 0.225, door.x1 - door.x0 + 0.12, 0.19, door.zf + 0.074);
      for (const s of door.open ? [0] : [0, 1]) fu(door.x0 + door.lw * (s + 0.5), door.y0 + 0.14 + (door.y1 - door.y0 - 0.14) * 0.6, door.zl + 0.004, 0.27);
    } else {
      // on the faces of the two posts by the door (or the shop's middle bay), the 横批 on the beam over it
      const top = Math.min(yTopG - 0.36, Yc(0.05) - 0.12), ch = Math.min(1.6, top - hp - 0.8);
      if (ch > 0.7) for (const x of [dX0 + 0.1, dX1 - 0.1]) couplet(x, top, 0.16, ch, zW + 0.046);
      if (!spec.shop && yTopG - 0.25 < Yc(0.05) - 0.1) couplet((dX0 + dX1) / 2, yTopG - 0.05, Math.min(1.3, (dX1 - dX0) * 0.42), 0.2, zW + 0.055);
      if (door && !door.open) {
        const nl = Math.max(2, Math.round((door.x1 - door.x0) / 0.62)), lw = (door.x1 - door.x0) / nl, m = Math.floor(nl / 2);
        for (const i of [m - 1, m]) fu(door.x0 + lw * (i + 0.5), door.y0 + 0.5, zF - 0.045, 0.2);
      } else if (spec.shop) {
        const shut = sea.shop.filter((b) => !b.open);
        if (shut.length) { const b = shut[Math.floor(rs() * shut.length)]; fu((b.xa + b.xb) / 2, hp + 1.35, zF - 0.036, 0.3); }
      }
    }
    for (const [x, out] of [[dX0 + 0.1, -1], [dX1 - 0.1, 1]]) {
      for (let j = 0, nj = 2 + Math.floor(rs() * 2); j < nj; j++) {
        const len = 0.45 + rs() * 0.4, a = out * (0.12 + rs() * 0.55), z = zSpr + (rs() - 0.5) * 0.04;
        const c = [x + Math.sin(a) * len / 2, ySpr - Math.cos(a) * len / 2, z];
        const tone = rs();
        B(SP, 1, c, [0, 0, a], [0.06, len, 0.012], tone);
        B(SP, 1, c, [0, 0, a], [0.012, len, 0.06], tone);
      }
    }

    // spring: potted azaleas at the doorstep
    for (const [x0, s] of [[dX0, -1], [dX1, 1]]) {
      if (rs() < 0.3) continue;
      const x = x0 + s * (0.32 + rs() * 0.15);
      if (!clear(SP, x, 0.3)) continue;
      take(SP, x, 0.3);
      const ps = 0.28 + rs() * 0.08, z = zW + 0.33 + rs() * 0.1;
      O(SP, 0, [x, hp + ps * 0.45, z], [0, 0, 0], [ps, ps * 0.9, ps]);
      const bs = ps * (1.3 + rs() * 0.35);
      L.add('bloom', [x, hp + ps * 0.85 + bs * 0.33, z], [0, rs() * 6.28, 0], [bs * 1.12, bs * 0.9, bs * 1.12], when(), sv(SP, 1, rs(), 0));
    }

    // summer: bamboo blinds half let down over the front windows, more of them upstairs; a canvas over a window or a
    // shop bay; a bamboo recliner at the door with a palm-leaf fan on it
    let awned = false;
    for (const w of sea.wins) {
      if (w.propped) continue;
      const up = two && w.y0 > yF - 0.1;
      if (!awned && up && !w.timber && rs() < 0.4) {
        awned = true;
        const ya = w.y1 + 0.3, za = w.zf + 0.02, yb = w.y1 - 0.05, zb = w.zf + 0.7;
        B(SU, 4, [(w.x0 + w.x1) / 2, (ya + yb) / 2, (za + zb) / 2], [Math.atan2(za - zb, ya - yb), 0, 0], [w.x1 - w.x0 + 0.4, Math.hypot(ya - yb, za - zb), 0.012]);
        B(SU, 0, [(w.x0 + w.x1) / 2, yb - 0.01, zb], [0, 0, Math.PI / 2], [0.035, w.x1 - w.x0 + 0.48, 0.035], 0.5);
        continue;
      }
      if (rs() > (up ? 0.75 : 0.3)) continue;
      if (w.timber) {
        const top = yE - 0.27, len = (top - w.y0) * (0.4 + rs() * 0.3);
        B(SU, 3, [(w.x0 + w.x1) / 2, top - len / 2, w.zf + 0.032], [0, 0, 0], [w.x1 - w.x0 - 0.1, len, 0.012]);
      } else {
        const top = w.y1 + 0.13, len = (w.y1 - w.y0 + 0.13) * (0.45 + rs() * 0.3);
        B(SU, 3, [(w.x0 + w.x1) / 2, top - len / 2, w.zf + 0.085], [0, 0, 0], [w.x1 - w.x0 + 0.22, len, 0.012]);
      }
    }
    sea.shop.forEach((b, i) => {
      if (i === midBay) return;
      const xa = Math.max(b.xa, -xi + 0.4), xb = Math.min(b.xb, xi - 0.4);
      if (xb - xa < 0.8) return;
      const q = rs();
      if (!C && !awned && q < 0.35) {
        awned = true;
        const ya = yTopG - 0.33, za = zF + 0.08, yb = ya - 0.42, zb = zF + 1.15;
        B(SU, 4, [(xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2], [Math.atan2(za - zb, ya - yb), 0, 0], [xb - xa, Math.hypot(ya - yb, za - zb), 0.012]);
        B(SU, 0, [(xa + xb) / 2, yb - 0.01, zb], [0, 0, Math.PI / 2], [0.035, xb - xa + 0.08, 0.035], 0.5);
      } else if (q < 0.75) {
        const top = Math.min(yTopG - 0.32, Yc(0.1) - 0.2), len = 0.75 + rs() * 0.45;
        B(SU, 3, [(xa + xb) / 2, top - len / 2, zF + 0.075], [0, 0, 0], [xb - xa, len, 0.012]);
      }
    });
    if (!spec.shop && rs() < 0.6) {
      const s = rs() < 0.5 ? -1 : 1, x = s < 0 ? dX0 - 0.95 : dX1 + 0.95, z = zW + 0.58;
      if (clear(SU, x, 0.85)) {
        take(SU, x, 0.85);
        const y = hp + 0.36, tn = 0.2 + rs() * 0.6;
        B(SU, 0, [x, y, z], [0, 0, 0], [0.75, 0.035, 0.52], tn);
        B(SU, 0, [x + s * (0.375 + 0.4 * Math.cos(0.7)), y + 0.4 * Math.sin(0.7), z], [0, 0, s * 0.7], [0.8, 0.035, 0.52], tn);
        B(SU, 0, [x - s * (0.375 + 0.2 * Math.cos(0.5)), y - 0.2 * Math.sin(0.5), z], [0, 0, s * 0.5], [0.4, 0.035, 0.5], tn);
        for (const e of [-1, 1]) B(SU, 0, [x + e * 0.28, hp + 0.18, z], [0, 0, 0], [0.04, 0.36, 0.5], tn);
        const fx = x + (rs() - 0.5) * 0.3;
        O(SU, 8, [fx, y + 0.026, z + 0.05], [0, rs() * 6.28, 0], [0.32, 0.016, 0.34]);
        B(SU, 0, [fx - 0.22, y + 0.03, z + 0.05], [0, 0, Math.PI / 2], [0.02, 0.16, 0.02], 0.4);
      }
    }

    // autumn: flat bamboo trays (晒匾) of chillies, maize or beans, most on trestles at the foot of the front, the odd one
    // on a low roof, set a little out of true with its body down between the tiles' crowns
    const roofTray = (c, rot, d) => {
      const tilt = [rot[0] + (rs() - 0.5) * 0.06, rot[1], (rs() - 0.5) * 0.06];
      O(AU, 7, c, tilt, [d, 0.1, d], rs());
    };
    for (let i = 0, nt = 0; i < spec.bays && nt < 2; i++) {
      if (i === sea.doorBay || rs() < 0.2) continue;
      const [xa, xb] = bayX(i);
      const x = (xa + xb) / 2 + (rs() - 0.5) * 0.6, d = 0.85 + rs() * 0.2;
      if (!clear(AU, x, d / 2 + 0.05)) continue;
      take(AU, x, d / 2 + 0.05);
      nt++;
      const z = zW + 0.6;
      for (const e of [-1, 1]) B(AU, 8, [x + e * 0.27, hp + 0.21, z], [0, 0, 0], [0.05, 0.42, 0.55], 0.6);
      O(AU, 7, [x, hp + 0.46, z], [0, rs() * 6.28, 0], [d, 0.08, d], rs());
    }
    if (!two && !C && rs() < 0.4) {
      const [xa, xb] = bayX(Math.floor(rs() * spec.bays), 0.7);
      const x = xa + rs() * Math.max(xb - xa, 0), zr = zW - 0.45 - rs() * 0.5;
      const sl = (roofY(zr + 0.05) - roofY(zr - 0.05)) / 0.1;
      roofTray([x, roofY(zr) + ROOF_TRAY_DY, zr], [Math.atan(-sl), 0, 0], 0.95);
    }

    // bamboo poles under the eave (or the corridor's roof, or the projecting floor) along a bay or two away from the
    // door, and on a two-storey house another along the upper floor: washed indigo cloth airs on them in spring,
    // chillies, corn and persimmons hang from them in autumn, cured pork and sauce ducks in the run-up to New Year
    const hookY = hp + 1.95;
    const line = (hy, hz, hWall, bays, lampX, wLampX, nPole, cordTo) => {
      for (let i = bays.length - 1; i > 0; i--) { const j = Math.floor(rs() * (i + 1)); [bays[i], bays[j]] = [bays[j], bays[i]]; }
      const free = (x, hw, extra) => [...lampX, ...extra].every((lx) => Math.abs(lx - x) > hw + 0.25);
      for (const i of bays.slice(0, nPole)) {
        const [xa0, xb0] = bayX(i, 0.4);
        const xa = Math.max(xa0, -xi + 0.6), xb = Math.min(xb0, xi - 0.6);
        if (xb - xa < 0.8) continue;
        B(ALL, 0, [(xa + xb) / 2, hy, hz], [0, 0, Math.PI / 2], [0.045, xb - xa + 0.3, 0.045], 0.3 + rs() * 0.4);
        for (const x of [xa - 0.05, xb + 0.05]) {
          if (cordTo != null) B(ALL, 8, [x, (hy + cordTo) / 2, hz], [0, 0, 0], [0.012, cordTo - hy, 0.012], 0.5);
          else B(ALL, 8, [x, hy + 0.035, (hWall + hz) / 2 + 0.02], [0, 0, 0], [0.035, 0.035, hz - hWall + 0.05], 0.5);
        }
        // spring
        for (let x = xa + 0.1 + rs() * 0.3; x < xb - 0.35;) {
          const w = 0.42 + rs() * 0.3, h = Math.min(1.6, hy - hookY + 0.6) * (0.6 + rs() * 0.4);
          if (x + w > xb + 0.1) break;
          if (h > 0.5 && free(x + w / 2, w / 2, [])) B(SP, 2, [x + w / 2, hy - 0.02 - h / 2, hz], [0, 0, 0], [w, h, 0.012], rs() < 0.2 ? 0.9 : 0.3);
          x += w + 0.06 + rs() * 0.25 + (rs() < 0.3 ? 0.45 : 0);
        }
        // autumn
        const mix = rs();
        for (let x = xa + 0.1 + rs() * 0.1; x < xb - 0.08;) {
          const q = rs();
          const kind = mix < 0.4 ? (q < 0.55 ? 2 : 3) : mix < 0.7 ? (q < 0.5 ? 4 : 2) : q < 0.4 ? 3 : q < 0.7 ? 4 : 2;
          const room = Math.max(0.3, hy - hookY);
          if (free(x, 0.1, [])) {
            if (kind === 3) {
              const ty = hy - 0.12;
              B(AU, 8, [x, hy - 0.06, hz], [0, 0, 0], [0.012, 0.12, 0.012], 0.5);
              for (const a of [-0.32, 0, 0.32]) {
                const le = 0.25 + rs() * 0.07;
                O(AU, 3, [x + Math.sin(a) * le / 2, ty - Math.cos(a) * le / 2, hz + (rs() - 0.5) * 0.05], [0, 0, a], [0.085, le, 0.085]);
              }
            } else {
              const le = Math.min(kind === 2 ? 0.5 + rs() * 0.4 : 0.45 + rs() * 0.3, room);
              O(AU, kind, [x, hy - 0.03 - le / 2, hz], [0, rs() * 6.28, 0], kind === 2 ? [0.075, le, 0.075] : [0.085, le, 0.085]);
            }
          }
          x += (kind === 3 ? 0.3 : 0.16) + rs() * 0.14;
        }
        // winter
        for (let x = xa + 0.12 + rs() * 0.1; x < xb - 0.1;) {
          const duck = rs() < 0.4;
          const w = duck ? 0.26 : 0.1 + rs() * 0.05;
          if (free(x, w / 2, wLampX)) {
            B(WI, 8, [x, hy - 0.07, hz], [0, 0, 0], [0.01, 0.1, 0.01], 0.5);
            if (duck) O(WI, 5, [x, hy - 0.12 - 0.22, hz], [0, (rs() - 0.5) * 0.6, 0], [w, 0.44, 0.09]);
            else { const h = 0.32 + rs() * 0.2; B(WI, 7, [x, hy - 0.12 - h / 2, hz], [0, (rs() - 0.5) * 0.5, (rs() - 0.5) * 0.08], [w, h, 0.05]); }
          }
          x += w + 0.1 + rs() * 0.16;
        }
      }
    };
    const others = [];
    for (let i = 0; i < spec.bays; i++) if (i !== sea.doorBay) others.push(i);
    if (!two || C || ov > 0 || spec.waist) {
      let hy, hz;
      if (C) { hy = Yc(0.45) - 0.32; hz = zW + 0.42; }
      else if (!two) { hy = yE - 0.42; hz = zW + 0.38; }
      else if (ov > 0) { hy = yF - 0.34; hz = zW + Math.min(ov * 0.5, 0.4); }
      else { hy = yF - 0.28; hz = zW + 0.42; }
      line(hy, hz, zW, others.slice(), lamps.map((l) => l[0]), wLamps, Math.min(others.length, rs() < 0.45 ? 2 : 1), null);
    }
    if (two) {
      // the upper floor's line, out of the laundry's way; a balcony's hangs from the eave on cords
      const ups = [];
      for (let i = 0; i < spec.bays; i++) if (i !== sea.laundryBay) ups.push(i);
      const hz = zTop + (spec.balcony ? 0.45 : 0.42), hy = Math.min(yE - 0.42, roofY(hz) - 0.35);
      // winter: a pair of new lanterns along the upper floor
      const upL = [];
      if (rs() < 0.6 && !sea.upLamps) {
        const lx = Math.min(spec.bayW * 0.5, xi - 0.7);
        for (const x of [-lx, lx]) {
          if (sea.laundryBay >= 0) { const [la, lb] = bayX(sea.laundryBay); if (x > la - 0.4 && x < lb + 0.4) continue; }
          const zL = hz + 0.12, top = Math.min(roofY(zL) - 0.2, yE - 0.2);
          B(WI, 8, [x, top - 0.15, zL], [0, 0, 0], [0.015, 0.3, 0.015], 0.5);
          O(WI, 6, [x, top - 0.53, zL], [0, rs() * 3, 0], [0.36, 0.46, 0.36]);
          B(WI, 5, [x, top - 0.87, zL], [0, 0, 0], [0.04, 0.2, 0.04], 0.6, 0);
          upL.push(x);
        }
      }
      if (ups.length && rs() < 0.85 && !sea.upLamps) line(hy, hz, zTop, ups, [], upL, 1, spec.balcony ? roofY(hz) - 0.2 : null);
      // summer: blinds let down along a balcony's edge, hung from the eave
      if (spec.balcony) {
        const top = Math.min(roofY(zU + 0.12) - 0.22, yE + 0.15);
        for (let i = 0; i < spec.bays; i++) {
          if (rs() < 0.3) continue;
          const [xa, xb] = bayX(i, 0.12), len = (top - yF - 1.3) * (0.5 + rs() * 0.4);
          if (len > 0.3) B(SU, 3, [(xa + xb) / 2, top - len / 2, zU + 0.12], [0, 0, 0], [xb - xa, len, 0.012]);
        }
      }
    }
    // autumn: trays on the corridor's roof, set out from the upper windows
    if (C && C.edge && C.edge.length > 1) {
      const uAt = (x, z) => {
        let best = Infinity, g = [0, 1];
        for (let k = 0; k + 1 < C.edge.length; k++) {
          const [ax, az] = C.edge[k], [bx, bz] = C.edge[k + 1];
          const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
          const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
          const px = ax + dx * f - x, pz = az + dz * f - z, d = Math.hypot(px, pz);
          if (d < best) { best = d; g = [px / (d || 1), pz / (d || 1)]; }
        }
        return [best, g];
      };
      for (let i = 0; i < 3 && rs() < 0.6; i++) {
        const [xa, xb] = bayX(Math.floor(rs() * spec.bays), 0.8);
        const x = xa + rs() * Math.max(xb - xa, 0), z = zW + 1.0 + rs() * 0.8;
        const [u, g] = uAt(x, z);
        if (u < 0.8 || u > C.uW - 0.6) continue;
        roofTray([x, C.dy + CY0 + CK * u + CORR_TRAY_DY, z], [Math.atan(CK), Math.atan2(g[0], g[1]), 0], 0.95);
        break;
      }
    }
  }

  // the kitchen chimney on the back slope, where the smoke rises
  {
    const fp = footprint(spec);
    const cx = fp.hx * 0.45, cz = -fp.hz * 0.3;
    let top = 0;
    for (const p of L.parts) top = Math.max(top, p.m.elements[13] + 0.5 * Math.hypot(p.m.elements[4], p.m.elements[5], p.m.elements[6]));
    const y0 = roofY(cz) - 0.3, y1 = Math.max(top - 0.55, roofY(cz) + 0.6);
    L.box('plaster', cx - 0.26, cx + 0.26, y0, y1, cz - 0.24, cz + 0.24, at(tC + 0.2, 0.5, MODE.RISE), wallV(y0 - hp, 0.08));
    L.box('ridge', cx - 0.36, cx + 0.36, y1, y1 + 0.08, cz - 0.34, cz + 0.34, at(tC + 0.45, 0.3, MODE.DROP, 0.5), [0, 0, tone, mossW()]);
    L.box('ridge', cx - 0.2, cx + 0.2, y1 + 0.08, y1 + 0.2, cz - 0.18, cz + 0.18, at(tC + 0.5, 0.3, MODE.DROP, 0.5), [0, 1, tone, mossW()]);
    L.sketchBox(cx - 0.26, cx + 0.26, y0, y1 + 0.2, cz - 0.24, cz + 0.24);
  }
  // the lime faces a creeper can climb, in the house's frame: both gable ends (马头墙 or plain) and the back wall,
  // plinth to wall plate
  {
    const zg0 = zLoB, zg1 = zLoF, h = yE - hp;
    L.walls = [-1, 1].map((sx) => ({ c: [sx * (W / 2 + wt / 2), hp + h / 2, (zg0 + zg1) / 2], n: [sx, 0, 0], w: zg1 - zg0, h, kind: spec.gable === 'step' ? 'gable' : 'side' }));
    L.walls.push({ c: [0, hp + h / 2, -zW - 0.12], n: [0, 0, -1], w: 2 * xi, h, kind: 'back' });
  }
  // the year-round dressing of a lived-in front, from its own stream so nothing above changes: a little bracketed
  // shelf of pots under some windows, a rolled blind over some upstairs windows, a plant hung in a pot under the
  // eave or the jetty
  {
    const rd = seeded(spec.seed * 9173 + 57);
    const td = tP + 0.9;
    for (const w of sea.wins) {
      const up = two && w.y0 > yF - 0.1, wd = w.x1 - w.x0;
      if (!w.timber && !w.propped && rd() < (up ? 0.45 : 0.35)) {
        const ys = w.y0 - 0.12, z0 = w.zf + 0.06, z1 = w.zf + 0.3;
        L.box('wood', w.x0 - 0.06, w.x1 + 0.06, ys - 0.04, ys, z0, z1, at(td, 0.3), woodV(1, 0.3));
        for (const x of [w.x0 + 0.05, w.x1 - 0.05]) L.add('wood', [x, ys - 0.13, z0 + 0.09], [0.8, 0, 0], [0.035, 0.25, 0.035], at(td, 0.3), woodV(0, 0.3));
        const n = wd > 0.95 ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const x = w.x0 + (wd * (k + 0.5)) / n + (rd() - 0.5) * 0.08, sc = 0.5 + rd() * 0.2;
          if (rd() < 0.35) {
            L.add('sround', [x, ys + 0.07, z0 + 0.12], [0, 0, 0], [0.18, 0.15, 0.18], at(td + 0.1 + k * 0.05, 0.3), [64, 0.8, 0, rd()]);
            L.add('bloom', [x, ys + 0.22, z0 + 0.12], [0, rd() * 6.28, 0], [0.34, 0.27, 0.34], at(td + 0.15 + k * 0.05, 0.3), [1, rd(), 0, rd()]);
          } else L.add('plant', [x, ys, z0 + 0.12], [0, rd() * 6.28, 0], [sc, sc * (0.9 + rd() * 0.4), sc], at(td + 0.1 + k * 0.05, 0.35), [rd() * 0.66, rd(), 0, rd()]);
        }
      }
      if (up && rd() < 0.5) L.add('sbox', [(w.x0 + w.x1) / 2, w.y1 + 0.03, w.zf + 0.05], [0, 0, 0], [wd + 0.06, 0.13, 0.06], at(td, 0.3), [64 + 3, 0.5, 0, rd()]);
    }
    const hangs = [];
    if (!C && !two) for (const w of sea.wins) if (w.x1 + 0.4 < xi - 0.2) hangs.push([w.x1 + 0.36, roofY(zW + 0.45) - 0.18, zW + 0.45]);
    if (!C && ov > 0.3) for (let i = 0; i < spec.bays; i++) hangs.push([-W / 2 + (i + 0.5) * spec.bayW + 0.6, yF - 0.24, zW + ov * 0.6]);
    for (const [x, yH, z] of hangs) {
      if (rd() > 0.55) continue;
      const cord = 0.25 + rd() * 0.2, sc = 0.6 + rd() * 0.2;
      L.add('wood', [x, yH - cord / 2, z], [0, 0, 0], [0.012, cord, 0.012], at(td + 0.2, 0.3, MODE.RISE), woodV(0, 0.2));
      L.add('plant', [x, yH - cord, z], [Math.PI, rd() * 6.28, 0], [sc, sc * 1.3, sc], at(td + 0.3, 0.35), [rd() * 0.66, 0.4 + rd() * 0.5, 0, rd()]);
    }
  }
  // however big the house, it goes up in about seven seconds: a longer schedule is drawn in, its motions a little less
  const dur = L.duration, cap = 7.0 * speed;
  if (dur > cap) {
    const f = cap / dur, g = Math.max(f, 0.8);
    for (const p of L.parts) { p.t *= f; p.dur *= g; }
    for (const l of L.lights || []) l.t *= f;
  }
  litRooms(L, spec, { two, yF, xi, hp, zF, postLines, sea });
  // the open shop bays, for a trade to furnish (trades.js)
  L.shopOpen = { bays: sea.shop.filter((b) => b.xo).map((b) => [b.xo[0], b.xo[1], b.xo[2]]), zF, hp, yF, zU, W };
  return L;
}
