// The town's trades as buildings, each with its own silhouette and the look of work going on: the fisher's house with
// its nets drying and cormorant perches (埠头渔家), the timber yard (木行), the tile kiln (窑), the dye works with its
// tall racks of cloth (染坊), the embroidery shop (绣庄); and the memorial arch (牌坊). Front on +z, ground at y 0.
import * as THREE from 'three';
import { MODE } from './kit/state.js';
import { PartList, tileSlope } from './house/part-list.js';
import { hand, gableRoof, board, lantern, log, brick, bamboo } from './carpentry.js';
import { houseSpec, footprint as houseFootprint } from './house/plan.js';
import { houseParts } from './house.js';
import { seeded, canalEdge, LAND_Y } from '../land/site.js';

const BOARD = { wharf: 13, timber: 14, kiln: 15, dye: 16, embroidery: 17, arch: 18 };

// a cormorant on its perch at (x, y, z) facing yaw: a black body tipped forward, the neck up in an S, a hooked bill;
// spread holds its wings out to dry
function bird(L, H, x, y, z, yaw, tt, spread) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (ox, oy, oz) => [x + ox * c + oz * s, y + oy, z - ox * s + oz * c];
  const v = () => [3, 0, 0, H.r()], w = H.at(tt, 0.3);
  L.add('ware', P(0, 0.2, 0), [0.5, yaw, 0], [0.2, 0.4, 0.22], w, v());
  L.add('ware', P(0, 0.45, 0.1), [-0.25, yaw, 0], [0.065, 0.22, 0.065], w, v());
  L.add('ware', P(0, 0.57, 0.12), [0, yaw, 0], [0.08, 0.075, 0.12], w, v());
  L.add('ware', P(0, 0.56, 0.21), [Math.PI / 2 + 0.2, yaw, 0], [0.025, 0.11, 0.025], w, v());
  if (spread) for (const e of [-1, 1]) L.add('ware', P(e * 0.22, 0.3, -0.02), [0.3, yaw, e * 1.2], [0.32, 0.03, 0.2], w, v());
}

// where the canal's wall runs in front of a building on the bank: its distance from the footprint's front, the
// furthest of five points across the front so that what floats is clear of the wall everywhere; null off the bank
function bankAhead(f, hx, hz) {
  if (!f?.canal) return null;
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  let e = -1e9;
  for (let i = -2; i <= 2; i++) {
    const lx = (i / 2) * hx * 0.9;
    e = Math.max(e, canalEdge(f.x + lx * c + hz * s, f.z - lx * s + hz * c));
  }
  return e < 12 ? { z: hz + e, hw: f.canal.hw } : null;
}

// ---------------------------------------------------------------- 埠头渔家: a fisher's house beside its drying yard
export function wharfSpec(seed, over = {}) {
  return { ...houseSpec(seed, { storeys: 1, shop: false, tea: false, bays: 2, ...over }), kind: 'wharf', corridor: null, plants: 0, laundry: false };
}
export function wharfFootprint(spec) {
  const f = houseFootprint(spec);
  return { hx: f.hx + 1.2, hz: f.hz };
}
export function wharfParts(spec, speed = 1, f = null) {
  const L = houseParts({ ...spec, kind: undefined }, speed);
  const H = hand(spec, speed);
  const fp = houseFootprint(spec), side = spec.seed % 2 ? 1 : -1;
  const M = new THREE.Matrix4().makeTranslation(-side * 1.2, 0, 0);
  for (const p of L.parts) p.m.premultiply(M);
  for (const m of L.outline) m.premultiply(M);
  for (const l of L.lights || []) l.c = [l.c[0] - side * 1.2, l.c[1], l.c[2]];
  for (const w of L.walls || []) w.c = [w.c[0] - side * 1.2, w.c[1], w.c[2]];
  const t0 = L.duration / speed * 0.6;
  // the drying yard beside the house: two bamboo trestles each end and a pole across them, the nets hung over it in
  // deep folds, a second lower pole with a net doubled over it
  const xs = side * (fp.hx - 0.1), z0 = -fp.hz + 0.9, z1 = fp.hz - 0.9, yP = 2.9;
  for (const z of [z0, z1]) for (const e of [-1, 1]) bamboo(L, H, [xs + e * 0.55, 0, z], [xs, yP + 0.15, z], 0.07, t0);
  bamboo(L, H, [xs, yP, z0 - 0.3], [xs, yP, z1 + 0.3], 0.06, t0 + 0.3);
  bamboo(L, H, [xs - side * 0.75, 1.75, z0 + 0.2], [xs - side * 0.75, 1.75, z1 - 0.2], 0.05, t0 + 0.35);
  for (const z of [z0 + 0.2, z1 - 0.2]) bamboo(L, H, [xs - side * 0.75, 0, z], [xs - side * 0.75, 1.8, z], 0.05, t0 + 0.3);
  const n = 3, span = z1 - z0 - 0.3;
  for (let i = 0; i < n; i++) {
    const zc = z0 + 0.15 + (i + 0.5) * (span / n);
    L.add('cloth', [xs, yP - 0.02, zc], [0, Math.PI / 2, 0], [span / n - 0.08, 2.35 + H.r() * 0.4, 1], H.at(t0 + 0.5 + i * 0.1, 0.4), [-3, 0.85, 0.3 + H.r() * 0.6, H.r()]);
  }
  for (const e of [-1, 1]) L.add('cloth', [xs - side * 0.75 + e * 0.02, 1.73, (z0 + z1) / 2], [0, Math.PI / 2, 0], [span - 0.5, 1.2, 1], H.at(t0 + 0.7, 0.4), [-3, 0.85, 0.2 + H.r() * 0.3, H.r()]);
  // baskets (鱼篓) by the house, nested and stacked; long bamboo fish traps laid against the wall
  const xb = side * (fp.hx + 0.6);
  for (let k = 0; k < 4; k++) L.add('ware', [xb - (k % 2) * side * 0.4, 0.2 + (k > 1 ? 0.36 : 0), -0.3 + (k % 2) * 0.35], [0, H.r() * 6, 0], [0.42, 0.4, 0.42], H.at(t0 + 0.7 + k * 0.05), [2, 0.15, H.r() * 0.4, H.r()]);
  for (let k = 0; k < 3; k++) L.add('ware', [side * (fp.hx + 0.2 + (k % 2) * 0.3), 0.14 + (k > 1 ? 0.25 : 0), -fp.hz + 0.35], [0, 0, Math.PI / 2], [0.26, 0.95, 0.26], H.at(t0 + 0.8 + k * 0.05), [2, 0.1, 0.2, H.r()]);
  L.sketchBox(xs - 0.6, xs + 0.6, 0, yP, z0, z1);
  // the cormorants' perches at the front of the yard: T-poles, a bird on each, one with its wings out to dry
  for (const k of [0, 1, 2]) {
    const x = xs - side * (k * 0.5), z = fp.hz - 0.25 - (k % 2) * 0.25, h = 1.25 + (k % 2) * 0.25;
    L.add('post', [x, h / 2, z], [0, 0, 0], [0.06, h, 0.06], H.at(t0 + 0.6, 0.35, MODE.RISE), [0.3, 0, 0.5, H.r()]);
    L.add('post', [x, h, z], [0, 0, Math.PI / 2], [0.045, 0.55, 0.045], H.at(t0 + 0.8, 0.3), [0.3, 0, 0.5, H.r()]);
    bird(L, H, x, h + 0.02, z, side * 0.9 + k * 0.7, t0 + 1.0 + k * 0.1, k === 1);
  }
  // on the bank: the family's landing, granite steps down the canal wall to a stone at the water, a mooring post,
  // a basket at the top and a bird on the post
  const bk = bankAhead(f, fp.hx + 1.2, fp.hz);
  if (bk) {
    const xL = side * (fp.hx - 0.4), zE = bk.z, yW = -LAND_Y;
    for (let k = 0; k < 6; k++) {
      const y = -0.2 * (k + 1), x = xL - side * k * 0.32;
      L.box('granite', x - 0.17, x + 0.17, yW - 0.5, y, zE + 0.05, zE + 1.05, H.at(t0 + 1.2 + k * 0.05, 0.3, MODE.DROP, 0.5), H.granV(0.5));
    }
    const xW = xL - side * 6 * 0.32;
    L.box('granite', xW - 0.7, xW + 0.7, yW - 0.5, yW + 0.12, zE + 0.05, zE + 1.25, H.at(t0 + 1.6, 0.3, MODE.DROP, 0.5), H.granV(0.45));
    L.add('granite', [xW - side * 0.5, yW + 0.5, zE + 1.05], [0, 0, 0], [0.2, 0.8, 0.2], H.at(t0 + 1.7, 0.35, MODE.RISE), H.granV(0.5));
    bird(L, H, xW - side * 0.5, yW + 0.9, zE + 1.05, 0.4, t0 + 1.9, false);
    L.add('ware', [xL + side * 0.3, 0.2, zE - 0.5], [0, H.r() * 6, 0], [0.4, 0.38, 0.4], H.at(t0 + 1.8), [2, 0.15, 0.3, H.r()]);
  }
  return L;
}

// ---------------------------------------------------------------- 木行: a timber yard
export function timberSpec(seed, over = {}) {
  const r = seeded(seed * 4483 + 5);
  return { seed, kind: 'timber', w: 9 + r() * 1.5, d: 7.5 + r() * 1, age: 0.3 + r() * 0.5, tone: 0.3 + r() * 0.3, ...over };
}
export function timberFootprint(spec) { return { hx: spec.w / 2, hz: spec.d / 2 }; }
export function timberParts(spec, speed = 1, f = null) {
  const L = new PartList();
  const H = hand(spec, speed);
  const hx = spec.w / 2, hz = spec.d / 2;
  // the yard's floor of rammed earth and boards, a granite kerb along the lane
  L.box('granite', -hx, hx, -0.3, 0.12, hz - 0.35, hz, H.at(0.1, 0.35, MODE.DROP, 0.6), H.granV(0.5));
  L.box('wood', -hx + 0.1, hx - 0.1, -0.05, 0.06, -hz + 0.1, hz - 0.4, H.at(0.2, 0.35, MODE.DROP, 0.4), H.woodV(1, 0.15));
  // the shed across the back: posts, tie beams and a long roof over the planks drying in its shade
  const zF = -hz + 3.4, zB = -hz + 0.2, yE = 3.0;
  const nb = 3;
  for (let i = 0; i <= nb; i++) {
    const x = -hx + 0.4 + (i * (2 * hx - 0.8)) / nb;
    for (const z of [zF - 0.2, zB + 0.2]) L.add('post', [x, yE / 2, z], [0, 0, 0], [0.2, yE, 0.2], H.at(0.4 + i * 0.06, 0.45, MODE.RISE), H.postV());
    L.box('wood', x - 0.08, x + 0.08, yE - 0.24, yE, zB + 0.1, zF - 0.1, H.at(0.8 + i * 0.05, 0.3, MODE.DROP, 0.8), H.woodV(2));
  }
  for (const z of [zF - 0.2, zB + 0.2]) L.box('wood', -hx + 0.3, hx - 0.3, yE - 0.2, yE, z - 0.08, z + 0.08, H.at(0.9, 0.3, MODE.DROP, 0.8), H.woodV(1));
  gableRoof(L, H, -hx + 0.05, hx - 0.05, zF + 0.55, zB - 0.45, yE + 0.15, 0.48, 1.3, { speed });
  L.sketchBox(-hx, hx, 0, yE + 1.2, zB, zF);
  // planks stacked on bearers in the shed, each course crossing the last with gaps for the air
  let t = 2.6;
  for (const xc of [-hx * 0.5, hx * 0.42]) {
    for (let c = 0; c < 7; c++) {
      const y = 0.2 + c * 0.11;
      if (c % 2 === 0) for (let k = 0; k < 6; k++) L.box('wood', xc - 1.2, xc + 1.2, y, y + 0.06, zB + 0.6 + k * 0.42, zB + 0.9 + k * 0.42, H.at(t + c * 0.05, 0.25, MODE.DROP, 0.5), H.woodV(1, 0.55));
      else for (let k = 0; k < 4; k++) L.box('wood', xc - 1.1 + k * 0.72, xc - 1.0 + k * 0.72, y, y + 0.05, zB + 0.5, zF - 0.6, H.at(t + c * 0.05, 0.25, MODE.DROP, 0.5), H.woodV(2, 0.5));
    }
  }
  // logs stood on end against the shed's front posts, bark on
  for (let k = 0; k < 7; k++) {
    const x = -hx + 0.9 + k * 0.32 + (k > 3 ? hx : 0), lean = 0.12 + H.r() * 0.06, len = 3.2 + H.r() * 0.6;
    L.add('post', [x, (len / 2) * Math.cos(lean), zF + 0.1 + (len / 2) * Math.sin(lean)], [-lean, 0, (H.r() - 0.5) * 0.08], [0.26 + H.r() * 0.08, len, 0.26 + H.r() * 0.08], H.at(t + 0.3 + k * 0.04, 0.35, MODE.RISE), [0.3 + H.r() * 0.4, 3, 0.5, H.r()]);
  }
  // logs in the yard in pyramids on sleepers, their sawn ends to the lane
  t = 3.2;
  for (const [xc, len, n] of [[-hx * 0.42, 3.4, 4], [hx * 0.5, 2.8, 3]]) {
    const zc = (zF + hz - 0.6) / 2 + 0.5;
    for (const dz of [-len / 2 + 0.4, len / 2 - 0.4]) L.box('wood', xc - 0.9, xc + 0.9, 0.06, 0.18, zc + dz - 0.1, zc + dz + 0.1, H.at(t, 0.3), H.woodV(1, 0.2));
    for (let row = 0; row < n; row++)
      for (let k = 0; k < n - row; k++) {
        const d = 0.36 + H.r() * 0.1, x = xc - ((n - row - 1) * 0.42) / 2 + k * 0.42;
        log(L, H, x, 0.38 + row * 0.34, zc + (H.r() - 0.5) * 0.25, len + (H.r() - 0.5) * 0.4, d, t + 0.1 + (row * n + k) * 0.05, true);
      }
  }
  // the sawhorse (木马): two X-legged trestles, a log across their crotches, the frame saw standing in the cut and
  // a heap of sawdust under it
  {
    const x = 0.1, z = zF + 1.0, yL = 1.05;
    for (const s of [-1, 1]) for (const e of [-1, 1]) L.add('wood', [x + s * 0.95, yL / 2, z], [e * 0.42, 0, 0], [0.08, yL * 1.2, 0.08], H.at(t + 1.0), H.woodV(0));
    log(L, H, x, yL + 0.12, z, 2.8, 0.38, t + 1.2);
    L.box('wood', x + 0.2 - 0.025, x + 0.2 + 0.025, 0.55, 1.75, z - 0.42, z - 0.36, H.at(t + 1.3), H.woodV(0, 0.2));
    L.box('wood', x + 0.2 - 0.025, x + 0.2 + 0.025, 0.55, 1.75, z + 0.36, z + 0.42, H.at(t + 1.3), H.woodV(0, 0.2));
    L.box('wood', x + 0.2 - 0.02, x + 0.2 + 0.02, 1.12, 1.18, z - 0.4, z + 0.4, H.at(t + 1.35), H.woodV(2, 0.2));
    L.box('ridge', x + 0.2 - 0.004, x + 0.2 + 0.004, 0.6, 1.7, z - 0.37, z - 0.35, H.at(t + 1.35), [0, 0, 1.5, 0]);
    L.add('ware', [x + 0.2, 0.04, z], [0, 0, 0], [0.9, 0.12, 0.8], H.at(t + 1.4), [2, 0.1, 0.9, H.r()]);
  }
  board(L, H, BOARD.timber, hx - 1.3, 2.2, hz - 0.2, 1.7, t + 1.4, true);
  for (const s of [-1, 1]) lantern(L, H, hx - 1.3 + s * 0.8, 2.65, hz - 0.05, 0.36, 0.42, t + 1.6, [0, 1, 1.2, H.r()]);
  // on the bank: a timber landing out from the canal wall on posts, and a raft of logs lashed together moored
  // along the wall below it, a punt pole across it
  const bk = bankAhead(f, hx, hz);
  if (bk) {
    t = 4.2;
    const zE = bk.z, yW = -LAND_Y, xL = -hx * 0.45;
    L.box('wood', xL - 1.2, xL + 1.2, -0.1, 0.0, zE - 0.3, zE + 0.9, H.at(t, 0.35, MODE.DROP, 0.5), H.woodV(2, 0.25));
    for (const sx of [-1, 1]) {
      L.add('post', [xL + sx * 1.1, (yW - 0.6) / 2, zE + 0.82], [0, 0, 0], [0.18, -yW + 0.6, 0.18], H.at(t - 0.2, 0.35, MODE.RISE), [0.25, 3, 0.5, H.r()]);
      L.add('post', [xL + sx * 1.1, 0.35, zE + 0.82], [0, 0, 0], [0.14, 0.7, 0.14], H.at(t + 0.2, 0.3, MODE.RISE), H.postV(0.2));
    }
    // the raft lies along the whole front, but stops short of a bridge's piers, which the boats need clear
    let r0 = -hx + 0.6, r1 = hx - 0.6;
    for (const b of f.bridges ?? []) {
      const dx = b.x - f.x, dz = b.z - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw), lx = dx * c - dz * s, half = (b.spec?.width ?? 3) / 2 + 1.4;
      if (Math.abs(dx * s + dz * c) > hz + 16 || Math.abs(lx) > hx + half) continue;
      if (lx > 0) r1 = Math.min(r1, lx - half); else r0 = Math.max(r0, lx + half);
    }
    if (bk.hw >= 4.5 && r1 - r0 > 3) {
      const nL = 7, zr0 = zE + 1.05, xm = (r0 + r1) / 2, len = r1 - r0;
      L.raft = { x0: r0, x1: r1, z0: zE, z1: zr0 + nL * 0.36 }; // (the player's boat keeps off it: play/waterway.js)
      for (let k = 0; k < nL; k++) log(L, H, xm + (H.r() - 0.5) * 0.5, yW + 0.06, zr0 + k * 0.36, len + (H.r() - 0.5) * 0.6, 0.34 + H.r() * 0.06, t + 0.4 + k * 0.05);
      for (const sx of [-1, 1]) bamboo(L, H, [xm + sx * (len / 2 - 1.2), yW + 0.26, zr0 - 0.15], [xm + sx * (len / 2 - 1.2), yW + 0.26, zr0 + nL * 0.36 - 0.2], 0.06, t + 0.8);
      bamboo(L, H, [xm - len * 0.1, yW + 0.3, zr0 + 0.6], [xm + len * 0.3, yW + 0.42, zr0 + 1.6], 0.05, t + 0.9);
      L.box('wood', xL + 1.08, xL + 1.12, yW + 0.2, 0.3, zE + 0.85, zr0 + 0.2, H.at(t + 1.0), H.woodV(2, 0.6));
    }
  }
  return L;
}

// ---------------------------------------------------------------- 窑: a tile kiln
export function kilnSpec(seed, over = {}) {
  const r = seeded(seed * 5113 + 9);
  return { seed, kind: 'kiln', w: 9, d: 8.5, rk: 1.9 + r() * 0.3, age: 0.4 + r() * 0.5, tone: 0.3 + r() * 0.3, ...over };
}
export function kilnFootprint(spec) { return { hx: spec.w / 2, hz: spec.d / 2 }; }
export function kilnParts(spec, speed = 1) {
  const L = new PartList();
  const H = hand(spec, speed);
  const hx = spec.w / 2, hz = spec.d / 2, R = spec.rk;
  const xk = -hx + R + 0.6, zk = -0.4;
  // the kiln (馒头窑): a drum of grey brick in courses on a granite footing, bound by two iron hoops, drawn in to a
  // stepped dome; its stoking mouth to the front under a brick arch
  let t = 0.2;
  const ring = (rr, y0, y1, n, tt, rot, pool = 'plaster') => {
    for (let j = 0; j < n; j++) {
      const a = ((j + rot) / n) * Math.PI * 2, w = 2 * rr * Math.tan(Math.PI / n) + 0.03;
      const p = [xk + Math.sin(a) * rr, (y0 + y1) / 2, zk + Math.cos(a) * rr];
      if (pool === 'plaster') L.add('plaster', p, [0, a, 0], [w, y1 - y0, 0.42], H.at(tt + j * 0.01, 0.3, MODE.DROP, 0.4), [2 + H.age * 0.7, y0, 0, H.r()]);
      else L.add('granite', p, [0, a, 0], [w, y1 - y0, 0.46], H.at(tt + j * 0.01, 0.3, MODE.DROP, 0.6), H.granV(0.45));
    }
  };
  ring(R + 0.02, -0.2, 0.3, 18, t, 0, 'granite');
  for (let c = 0; c < 4; c++) ring(R, 0.3 + c * 0.38, 0.68 + c * 0.38, 18, t + 0.2 + c * 0.2, (c % 2) * 0.5);
  for (const y of [0.75, 1.5]) for (let j = 0; j < 18; j++) {
    const a = (j / 18) * Math.PI * 2, rr = R + 0.225;
    L.add('ridge', [xk + Math.sin(a) * rr, y, zk + Math.cos(a) * rr], [0, a, 0], [2 * rr * Math.tan(Math.PI / 18) + 0.02, 0.07, 0.03], H.at(t + 1.0, 0.3), [0, 0, 0.2, 0]);
  }
  const Nd = 9, yD = 1.82;
  for (let c = 0; c < Nd; c++) {
    const a0 = (c / Nd) * Math.PI / 2, a1 = ((c + 1) / Nd) * Math.PI / 2;
    const rr = R * Math.cos((a0 + a1) / 2), y0 = yD + R * 0.8 * Math.sin(a0), y1 = yD + R * 0.8 * Math.sin(a1);
    // each brick course leans in with the curve, so the dome is round from above and not a flight of steps
    const am = (a0 + a1) / 2, tilt = Math.atan2(0.8 * Math.cos(am), Math.sin(am)), lean = Math.PI / 2 - tilt, n = Math.max(8, Math.round(18 * Math.cos(a0)));
    const h = Math.hypot(R * (Math.cos(a0) - Math.cos(a1)), y1 - y0) + 0.05, w = 2 * (rr + 0.12) * Math.tan(Math.PI / n) + 0.05, rot = (c % 2) * 0.5;
    for (let j = 0; j < n; j++) {
      const a = ((j + rot) / n) * Math.PI * 2;
      L.add('plaster', [xk + Math.sin(a) * rr, (y0 + y1) / 2, zk + Math.cos(a) * rr], [-lean, a, 0], [w, h, 0.42], H.at(t + 1.1 + c * 0.12 + j * 0.01, 0.3, MODE.DROP, 0.4), [2 + H.age * 0.7, y0, 0, H.r()]);
    }
  }
  L.add('plaster', [xk, yD + R * 0.8 + 0.08, zk], [0, 0, 0], [0.55, 0.2, 0.55], H.at(t + 2.3), [2 + H.age * 0.7, 3, 0, H.r()]);
  L.sketch([xk, 1.6, zk], [0, 0, 0], [2 * R, 3.2, 2 * R]);
  // the mouth: granite jambs, an arch of brick on edge over it, the fire within showing day and night
  const zm = zk + R + 0.2, ya = 1.1;
  for (const s of [-1, 1]) L.box('granite', xk + s * 0.42 - 0.12, xk + s * 0.42 + 0.12, 0, ya, zm - 0.32, zm + 0.12, H.at(t + 0.8), H.granV(0.55));
  for (let k = 0; k <= 6; k++) {
    const a = Math.PI * (k / 6), rr = 0.5;
    L.add('plaster', [xk + Math.cos(a) * rr, ya + Math.sin(a) * rr, zm - 0.08], [0, 0, a - Math.PI / 2], [0.2, 0.26, 0.46], H.at(t + 0.9 + k * 0.03, 0.3), [2 + H.age * 0.9, 1, 0, H.r()]);
  }
  brick(L, H, xk - 0.75, xk + 0.75, ya + 0.45, ya + 0.75, zm - 0.3, zm + 0.1, t + 1.0);
  L.add('lattice', [xk, 0.62, zm - 0.14], [0, 0, 0], [0.6, 1.2, 1], H.at(t + 1.0), [9, 0.95 * 0.99 + 7 + 8 * 7, 0.2, H.r() * 0.999 + 63 + 64 * 28]);
  L.lights = [{ c: [xk, 0.7, zm + 0.35], kind: 'lamp', t: H.T(t + 1.2), power: 1.6, col: [1, 0.45, 0.15] }];
  // the chimney behind it, square brick stepping in as it climbs; its smoke (L.smoke) from the top
  t = 2.6;
  const xc = xk, zc = zk - R - 0.4;
  let y = 0;
  for (let c = 0; c < 6; c++) {
    const w = 0.95 - c * 0.07, h = c === 0 ? 2.0 : 1.05;
    brick(L, H, xc - w / 2, xc + w / 2, y, y + h, zc - w / 2, zc + w / 2, t + c * 0.15);
    y += h;
  }
  L.box('granite', xc - 0.42, xc + 0.42, y, y + 0.12, zc - 0.42, zc + 0.42, H.at(t + 1.0), [0.2, 0.8, 0, H.r()]);
  L.sketchBox(xc - 0.5, xc + 0.5, 0, y, zc - 0.5, zc + 0.5);
  L.smoke = [xc, y + 0.3, zc];
  // the drying shed for green tiles: open, racks of unfired tiles stood on edge under it
  t = 3.4;
  const sx0 = xk + R + 0.9, sx1 = hx - 0.3, sz0 = -hz + 0.4, sz1 = hz - 3.0, yE = 2.6;
  for (const x of [sx0 + 0.15, (sx0 + sx1) / 2, sx1 - 0.15]) for (const z of [sz0 + 0.15, sz1 - 0.15]) L.add('post', [x, yE / 2, z], [0, 0, 0], [0.18, yE, 0.18], H.at(t, 0.4, MODE.RISE), H.postV());
  L.box('wood', sx0, sx1, yE - 0.2, yE, sz0 + 0.07, sz0 + 0.23, H.at(t + 0.3), H.woodV(1));
  L.box('wood', sx0, sx1, yE - 0.2, yE, sz1 - 0.23, sz1 - 0.07, H.at(t + 0.3), H.woodV(1));
  {
    const sub = new PartList();
    gableRoof(sub, H, sz0 - 0.4, sz1 + 0.4, (sx1 - sx0) / 2 + 0.45, -(sx1 - sx0) / 2 - 0.45, 0.15, 0.5, t + 0.5, { speed, curl: 0.8 });
    const M = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition((sx0 + sx1) / 2, yE, 0);
    for (const p of sub.parts) { p.m.premultiply(M); L.parts.push(p); }
    const nk = 3, dz = (sz1 - sz0 - 1.0) / (nk - 1);
    for (let k = 0; k < nk; k++) {
      const z = sz0 + 0.5 + k * dz;
      for (let c = 0; c < 4; c++) {
        L.box('wood', sx0 + 0.3, sx1 - 0.3, 0.36 + c * 0.5, 0.4 + c * 0.5, z - 0.28, z + 0.28, H.at(t + 1.2 + c * 0.05), H.woodV(1, 0.3));
        for (let j = 0; j < 3; j++) L.box('ridge', sx0 + 0.4 + j * ((sx1 - sx0 - 0.8) / 3) + 0.03, sx0 + 0.4 + (j + 1) * ((sx1 - sx0 - 0.8) / 3) - 0.03, 0.4 + c * 0.5, 0.66 + c * 0.5, z - 0.2, z + 0.2, H.at(t + 1.4 + (c + j) * 0.02), [0, 1, 14 + H.r() * 3, 0]);
      }
    }
  }
  // green bricks drying in open hacks, every course crossing the last with gaps for the wind, a tile coping on top
  t = 4.4;
  for (let h = 0; h < 2; h++) {
    const z = hz - 2.3 + h * 1.0, x0 = sx0 - 0.2, x1 = hx - 0.4;
    for (let c = 0; c < 9; c++) {
      const y = 0.06 + c * 0.13;
      if (c % 2 === 0) for (let x = x0 + 0.1; x < x1 - 0.1; x += 0.34) brick(L, H, x, x + 0.12, y, y + 0.12, z - 0.26, z + 0.26, t + h * 0.2 + c * 0.03, MODE.DROP);
      else for (const e of [-1, 1]) brick(L, H, x0, x1, y, y + 0.12, z + e * 0.2 - 0.06, z + e * 0.2 + 0.06, t + h * 0.2 + c * 0.03, MODE.DROP);
    }
    for (const e of [-1, 1]) tileSlope(L, x0 - 0.1, x1 + 0.1, [1.25, z + e * 0.42], [1.42, z + e * 0.02], e, H.T(t + 0.5 + h * 0.2), 0.01 * speed, { pool: 'tileS', scale: 0.8, tone: 0.45, lichen: H.age, dur: 0.3, noSketch: true });
  }
  // fired tiles stood on edge in rows by the gate, and stacks of fired brick
  t = 4.9;
  for (let p = 0; p < 3; p++) for (let q = 0; q < 2; q++) L.box('ridge', -hx + 0.5 + p * 1.0, -hx + 1.35 + p * 1.0, 0.02, 0.32, hz - 1.3 + q * 0.4, hz - 1.0 + q * 0.4, H.at(t + p * 0.08, 0.3, MODE.DROP, 0.4), [0, 1, 0.6 + H.r() * 0.6, 0]);
  brick(L, H, -0.45, 0.6, 0, 0.9, hz - 1.5, hz - 0.7, t + 0.3, MODE.DROP);
  // firewood stacked against the drum by the mouth
  for (let c = 0; c < 3; c++) for (let k = 0; k < 5 - c; k++) log(L, H, xk - R - 0.25, 0.12 + c * 0.2, zk + 0.9 - k * 0.22 - c * 0.11, 1.0, 0.18, t + 0.6 + c * 0.1, false);
  board(L, H, BOARD.kiln, 3.2, 2.0, hz - 0.2, 1.5, t + 0.8, true);
  lantern(L, H, xk + 0.75, 1.55, zm + 0.25, 0.32, 0.38, t + 1.0, [0, 1, 0.2, H.r()]);
  return L;
}

// ---------------------------------------------------------------- 染坊: a dye works, its cloth high on racks in the wind
export function dyeSpec(seed, over = {}) {
  const r = seeded(seed * 6007 + 3);
  return { seed, kind: 'dye', w: 10 + r() * 1.5, d: 8, age: 0.3 + r() * 0.5, tone: 0.3 + r() * 0.3, ...over };
}
export function dyeFootprint(spec) { return { hx: spec.w / 2, hz: spec.d / 2 }; }
export function dyeParts(spec, speed = 1) {
  const L = new PartList();
  const H = hand(spec, speed);
  const hx = spec.w / 2, hz = spec.d / 2;
  L.box('granite', -hx, hx, -0.3, 0.12, hz - 0.35, hz, H.at(0.1, 0.35, MODE.DROP, 0.6), H.granV(0.5));
  // the vat shed at the back: posts, a roof; the vats sunk to their shoulders in a brick bench, a paddle in each
  const zF = -hz + 3.0, zB = -hz + 0.2, yE = 2.8;
  for (let i = 0; i <= 3; i++) {
    const x = -hx + 0.4 + (i * (2 * hx - 0.8)) / 3;
    for (const z of [zF - 0.2, zB + 0.2]) L.add('post', [x, yE / 2, z], [0, 0, 0], [0.2, yE, 0.2], H.at(0.3 + i * 0.06, 0.45, MODE.RISE), H.postV());
  }
  for (const z of [zF - 0.2, zB + 0.2]) L.box('wood', -hx + 0.3, hx - 0.3, yE - 0.2, yE, z - 0.08, z + 0.08, H.at(0.8, 0.3, MODE.DROP, 0.8), H.woodV(1));
  gableRoof(L, H, -hx + 0.05, hx - 0.05, zF + 0.5, zB - 0.45, yE + 0.15, 0.48, 1.1, { speed });
  L.sketchBox(-hx, hx, 0, yE + 1.1, zB, zF);
  const zv = (zF + zB) / 2;
  brick(L, H, -hx + 0.35, hx - 0.35, 0, 0.5, zv - 0.6, zv + 0.6, 2.0);
  for (let i = 0; i < 6; i++) {
    const x = -hx + 0.95 + (i * (2 * hx - 1.9)) / 5, mad = i === 2 || i === 5;
    L.add('ware', [x, 0.62, zv], [0, H.r() * 6, 0], [1.0, 0.95, 1.0], H.at(2.2 + i * 0.06, 0.4), [6, 0, mad ? 0.5 : 0.1, H.r()]);
    L.add('wood', [x + 0.15, 1.35, zv + 0.12], [0.35, 0, -0.3], [0.04, 1.5, 0.04], H.at(2.4 + i * 0.05), H.woodV(0, 0.4));
  }
  // the racks: tall poles with cross-poles at the top, three rows across the yard, each hung with long cloths in
  // indigo, indigo print, madder, ochre and undyed white; a bamboo ladder and the dyers' long poles against each
  let t = 2.6;
  const rows = [zF + 0.9, zF + 2.1, zF + 3.3].filter((z) => z < hz - 0.9);
  const yTop = 6.2, dyes = [[0, -1], [0, -2], [2, -1], [0, -1], [3, -1], [1, -1], [0, -2], [2, -1]];
  let q = 0;
  for (const [ri, z] of rows.entries()) {
    const np = 4;
    for (let i = 0; i < np; i++) {
      const x = -hx + 0.5 + (i * (2 * hx - 1.0)) / (np - 1);
      L.add('post', [x, yTop / 2, z], [0, 0, 0], [0.14, yTop + 0.3, 0.14], H.at(t + ri * 0.2 + i * 0.05, 0.5, MODE.RISE), [0.48, 0, 0.5, H.r()]);
    }
    bamboo(L, H, [-hx + 0.3, yTop, z], [hx - 0.3, yTop, z], 0.11, t + 0.4 + ri * 0.2);
    const ns = Math.floor((2 * hx - 1.2) / 0.82);
    for (let k = 0; k < ns; k++) {
      const x = -hx + 0.6 + 0.41 + k * ((2 * hx - 1.2) / ns), [dk, fl] = dyes[(q++ + ri * 3) % dyes.length];
      const len = 4.4 + H.r() * 1.0;
      L.add('cloth', [x, yTop - 0.04, z + (k % 2 ? 0.06 : -0.06)], [0, (H.r() - 0.5) * 0.2, 0], [0.72, len, 1], H.at(t + 0.8 + ri * 0.2 + k * 0.04, 0.5), [fl, dk / 5 + 0.1, 0.4 + H.r() * 0.5, H.r()]);
    }
    // the ladder leant on the end post, and two long poles with hooks for lifting the cloth onto the bar
    const xl = (ri % 2 ? 1 : -1) * (hx - 0.5), zl = z + 0.25;
    for (const e of [-1, 1]) bamboo(L, H, [xl - (ri % 2 ? 1 : -1) * 1.1 + e * 0.22, 0, zl + 0.9], [xl + e * 0.2, yTop - 0.3, zl], 0.06, t + 1.2 + ri * 0.1, 0.1);
    for (let k = 1; k < 14; k++) {
      const u = k / 14, xa = xl - (ri % 2 ? 1 : -1) * 1.1 * (1 - u);
      bamboo(L, H, [xa - 0.22 + 0.02 * u, (yTop - 0.3) * u, zl + 0.9 * (1 - u)], [xa + 0.22 - 0.02 * u, (yTop - 0.3) * u, zl + 0.9 * (1 - u)], 0.035, t + 1.25 + ri * 0.1);
    }
    for (const e of [-0.6, 0.9]) bamboo(L, H, [e * hx * 0.6, 0, z + 0.7], [e * hx * 0.6 + 0.3, yTop + 0.4, z + 0.12], 0.045, t + 1.3 + ri * 0.1);
    L.sketchBox(-hx + 0.4, hx - 0.4, 0.8, yTop, z - 0.2, z + 0.2);
  }
  // the mangle stone (踹布石): a granite rocker shaped like an ingot over a wooden roller on a stone bed, the bolt
  // rolled under it, and the frame the dyer holds while he rocks it with his feet
  {
    const x = hx - 1.6, z = hz - 0.85;
    L.box('granite', x - 0.8, x + 0.8, 0, 0.16, z - 0.5, z + 0.5, H.at(t + 1.6, 0.3, MODE.DROP, 0.4), H.granV(0.55));
    L.add('post', [x, 0.29, z], [0, 0, Math.PI / 2], [0.26, 1.1, 0.26], H.at(t + 1.7), H.postV(0.3));
    L.add('sbox', [x, 0.29, z], [0, 0, Math.PI / 2], [0.3, 0.9, 0.3], H.at(t + 1.7), [64 + 2, 0.2, 0, H.r()]);
    L.box('granite', x - 0.5, x + 0.5, 0.44, 0.7, z - 0.3, z + 0.3, H.at(t + 1.8, 0.3, MODE.DROP, 0.4), H.granV(0.5));
    for (const s of [-1, 1]) L.add('granite', [x + s * 0.58, 0.72, z], [0, 0, -s * 0.35], [0.26, 0.5, 0.6], H.at(t + 1.85, 0.3, MODE.DROP, 0.4), H.granV(0.5));
    for (const s of [-1, 1]) L.add('post', [x + s * 0.85, 0.95, z - 0.55], [0, 0, 0], [0.1, 1.9, 0.1], H.at(t + 1.9, 0.35, MODE.RISE), H.postV(0.2));
    bamboo(L, H, [x - 0.95, 1.6, z - 0.55], [x + 0.95, 1.6, z - 0.55], 0.07, t + 2.0);
  }
  // bolts of dyed cloth on a bench by the shed
  for (let k = 0; k < 5; k++) L.add('sbox', [-hx + 1.2 + k * 0.32, 0.62, zF + 0.35], [0, 0, Math.PI / 2], [0.24, 0.9, 0.24], H.at(t + 2.0 + k * 0.03), [64 + 2, k % 3 === 1 ? 0.9 : 0.2, 0, H.r()]);
  L.box('wood', -hx + 0.9, -hx + 2.9, 0.42, 0.5, zF + 0.1, zF + 0.6, H.at(t + 1.95), H.woodV(1, 0.3));
  board(L, H, BOARD.dye, -hx + 1.4, 2.2, hz - 0.2, 1.7, t + 1.6, true);
  for (const s of [-1, 1]) lantern(L, H, -hx + 1.4 + s * 0.8, 2.65, hz - 0.05, 0.36, 0.42, t + 1.8, [0, 1, 1.2, H.r()]);
  return L;
}

// ---------------------------------------------------------------- 绣庄: an embroidery shop
// The frames and the framed pieces inside are the shop's own (house.js, trade 'xiu'); here the finished work hung
// out to be seen: silk scrolls in the open bays, and long embroidered lengths on a pole along the upper floor
export function embroiderySpec(seed, over = {}) {
  return { ...houseSpec(seed, { storeys: 2, shop: true, tea: false, bays: 2, ...over }), kind: 'embroidery', sign: BOARD.embroidery, flag: 3, corridor: null, laundry: false };
}
export function embroideryParts(spec, speed = 1) {
  const L = houseParts({ ...spec, kind: undefined }, speed);
  const H = hand(spec, speed);
  const S = L.shopOpen;
  if (!S) return L;
  const t0 = L.duration / speed * 0.75;
  for (const [x0, x1, y1] of S.bays) {
    const n = Math.max(1, Math.round((x1 - x0) / 0.75));
    for (let k = 0; k < n; k++) {
      const xc = x0 + ((k + 0.5) * (x1 - x0)) / n, w = Math.min(0.5, (x1 - x0) / n - 0.2), h = 0.95;
      L.add('wood', [xc, y1 - 0.06, S.zF - 0.2], [0, 0, Math.PI / 2], [0.03, w + 0.12, 0.03], H.at(t0, 0.3), H.woodV(0, 0.2));
      L.add('sbox', [xc, y1 - 0.08 - h / 2, S.zF - 0.2], [0, 0, 0], [w, h, 0.01], H.at(t0 + 0.1, 0.35), [64 + 9, H.r(), 1, H.r()]);
    }
  }
  if (S.yF) {
    const yP = S.yF + 2.05, zP = S.zU + 0.42, x0 = -S.W / 2 + 0.35, x1 = S.W / 2 - 0.35;
    for (const x of [x0, x1]) L.box('wood', x - 0.04, x + 0.04, yP - 0.04, yP + 0.04, S.zU - 0.05, zP + 0.05, H.at(t0 + 0.2), H.woodV(2, 0.3));
    bamboo(L, H, [x0 - 0.15, yP + 0.06, zP], [x1 + 0.15, yP + 0.06, zP], 0.05, t0 + 0.3);
    const n = Math.max(3, Math.round((x1 - x0) / 0.85));
    for (let k = 0; k < n; k++) {
      const x = x0 + 0.3 + (k * (x1 - x0 - 0.6)) / (n - 1), len = 1.25 + H.r() * 0.3;
      L.add('sbox', [x, yP + 0.03 - len / 2, zP + 0.03], [0, 0, 0], [0.5, len, 0.01], H.at(t0 + 0.4 + k * 0.05, 0.35), [64 + 9, H.r(), 1, H.r()]);
    }
  }
  return L;
}
export function embroideryFootprint(spec) { return houseFootprint(spec); }

// ---------------------------------------------------------------- 牌坊: a granite memorial arch of three bays
export function archSpec(seed, over = {}) {
  const r = seeded(seed * 7121 + 1);
  return { seed, kind: 'arch', wc: 2.4 + r() * 0.3, ws: 1.8 + r() * 0.2, age: 0.4 + r() * 0.5, tone: 0.4, ...over };
}
export function archFootprint(spec) { return { hx: spec.wc / 2 + spec.ws + 0.7, hz: 1.1 }; }
export function archParts(spec, speed = 1) {
  const L = new PartList();
  const H = hand(spec, speed);
  const c = spec.wc / 2, xo = c + spec.ws, hc = 5.4, hs = 4.3, p = 0.38;
  const g = (k = 0.55) => [k + H.r() * 0.15, 0.4 + H.age * 0.45, 0, H.r()];
  let t = 0.2;
  // the pillars on their bases, braced fore and aft by drum stones (抱鼓石)
  for (const s of [-1, 1]) for (const [x, h] of [[s * c, hc], [s * xo, hs]]) {
    L.box('granite', x - 0.34, x + 0.34, -0.3, 0.25, -0.34, 0.34, H.at(t, 0.3, MODE.DROP, 0.6), g(0.5));
    L.box('granite', x - p / 2, x + p / 2, 0.25, h, -p / 2, p / 2, H.at(t + 0.15, 0.5, MODE.RISE), g());
    for (const e of [-1, 1]) {
      L.box('granite', x - 0.14, x + 0.14, 0.25, 0.75, e * 0.2, e * 0.75, H.at(t + 0.3), g(0.5));
      L.add('granite', [x, 0.95, e * 0.5], [0, 0, Math.PI / 2], [0.5, 0.26, 0.5], H.at(t + 0.35), g(0.6));
    }
    L.sketchBox(x - p / 2, x + p / 2, 0, h, -p / 2, p / 2);
    t += 0.08;
  }
  // lintels and the plaque in the middle bay; carved friezes; the side bays a lintel pair each
  t = 1.2;
  const beam = (x0, x1, y0, y1, tt) => L.box('granite', x0, x1, y0, y1, -0.2, 0.2, H.at(tt, 0.35, MODE.DROP, 0.8), g(0.6));
  beam(-c - 0.25, c + 0.25, hc - 2.0, hc - 1.7, t);
  beam(-c - 0.25, c + 0.25, hc - 0.55, hc - 0.2, t + 0.1);
  L.add('sign', [0, hc - 1.12, 0.12], [0, 0, 0], [spec.wc - 0.4, 0.62, 0.1], H.at(t + 0.3, 0.35, MODE.DROP, 0.5), [BOARD.arch, 0, 0, H.r()]);
  L.add('sign', [0, hc - 1.12, -0.12], [0, Math.PI, 0], [spec.wc - 0.4, 0.62, 0.1], H.at(t + 0.3, 0.35, MODE.DROP, 0.5), [BOARD.arch, 0, 0, H.r()]);
  for (const e of [-1, 1]) L.add('lattice', [0, hc - 1.86, e * 0.205], [0, e > 0 ? 0 : Math.PI, 0], [spec.wc - 0.3, 0.22, 1], H.at(t + 0.2), [8, 0, 0.6, H.r() * 0.99]);
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? c : -xo, x1 = s > 0 ? xo : -c;
    beam(x0 - 0.1, x1 + 0.1, hs - 1.4, hs - 1.15, t + 0.2);
    beam(x0 - 0.1, x1 + 0.1, hs - 0.45, hs - 0.15, t + 0.25);
    for (const e of [-1, 1]) L.add('lattice', [(x0 + x1) / 2, hs - 0.8, e * 0.205], [0, e > 0 ? 0 : Math.PI, 0], [x1 - x0 - 0.3, 0.6, 1], H.at(t + 0.3), [5, 0, 0.6, H.r() * 0.99]);
  }
  // a small tiled roof over each bay, the middle one raised, with curled ends
  t = 2.0;
  const roofs = [[-c - 0.55, c + 0.55, hc - 0.2, 0.95], [c - 0.1, xo + 0.6, hs - 0.15, 0.75], [-xo - 0.6, -c + 0.1, hs - 0.15, 0.75]];
  for (const [x0, x1, y, curl] of roofs) {
    L.box('granite', x0 + 0.1, x1 - 0.1, y, y + 0.12, -0.32, 0.32, H.at(t, 0.3, MODE.DROP, 0.6), g(0.5));
    gableRoof(L, H, x0, x1, 0.75, -0.75, y + 0.1, 0.5, t + 0.2, { speed, curl, scale: 0.8 });
    t += 0.25;
  }
  // lanterns under the middle bay
  for (const s of [-1, 1]) lantern(L, H, s * (c - 0.45), hc - 2.0, 0, 0.42, 0.5, 3.2, [9, 1, 2, H.r()]);
  return L;
}
