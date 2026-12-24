// The crew (工匠) who build what the player places: they come along the lane, put up scaffolding, carry, saw, lay and
// climb in step with the pieces as they are laid, and go home.
import * as THREE from 'three';
import { dustPuff } from '../../engine/particles.js';
import { nearestCanal, heightAt, LANE_W } from '../../land/site.js';
import { BU, MODE } from '../../town/kit/state.js';
import { createWares } from '../wares.js';
import { propGeo } from './figures.js';
import { UP, LANE_Y, TAU, LANE_OFF, sampleLine } from './ground.js';

export function createBuilders({ group, mk, R, bridges, crewSites, runAt, meshes }) {
  const hitN = { d: 0 }, _b = {};
  // ---------------------------------------------------------------- the crew (工匠) who build what the player places
  // Each craftsman follows a script worked out once, at placement, from the building's own part schedule: walk in
  // (carrying), work at a spot with the mallet's blows timed to parts landing, climb the ladder, look up when it is
  // done, walk off. The scaffold, ladder, timber and baskets they bring are props in one instanced mesh.
  const props = mk(propGeo(), 640, true, 'props', 1);
  meshes.push(props);
  const wares = createWares();
  group.add(wares.group);
  const crafts = [];
  const crewProps = [];
  const nearLane = (x, z) => { const h = nearestCanal(x, z, hitN, null, 14); return !!h.canal && h.d - h.canal.hw < LANE_W + 0.25; };
  const gy = (x, z) => (nearLane(x, z) ? LANE_Y : heightAt(x, z));
  const crewMember = () => ({ segs: [], si: 0, hi: 0, seed: R(), scale: 0.95 + R() * 0.08, x: 0, y: 0, z: 0, yaw: 0, ph0: R() * TAU });
  // a place on the ground for a builder's feet: a front close to the water has its work done on the bank, not off its edge
  const ashore = (x, z) => {
    const h = nearestCanal(x, z, { d: 0 }), short = h.canal ? h.canal.hw + 0.6 - h.d : 0;
    if (!(short > 0)) return [x, z];
    const p = sampleLine(h.canal, h.s, h.side * (h.canal.hw + 0.6), _bw);
    return [p.x, p.z];
  };
  const _bw = {};
  const walkTo = (m, t, pts, v, carry = 0) => {
    pts = pts.map(([x, z]) => ashore(x, z));
    const n = pts.length, P3 = new Float32Array(n * 3), cum = new Float32Array(n);
    let L = 0;
    for (let i = 0; i < n; i++) {
      const [x, z] = pts[i];
      P3[i * 3] = x; P3[i * 3 + 1] = gy(x, z); P3[i * 3 + 2] = z;
      if (i) L += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      cum[i] = L;
    }
    if (!m.segs.length) m.yaw = Math.atan2(pts[n - 1][0] - pts[0][0], pts[n - 1][1] - pts[0][1]);
    m.segs.push({ k: 0, t0: t, t1: t + L / v, P3, cum, n, L, v, carry, stride: (carry > 1.5 ? 0.36 + 0.14 * v : 0.44 + 0.17 * v) * m.scale });
    return t + L / v;
  };
  const stay = (m, t0, t1, x, z, yaw, gait, hits = null, y = null) => {
    if (y == null) [x, z] = ashore(x, z);
    if (t1 > t0 + 0.01) { if (!m.segs.length) m.yaw = yaw; m.segs.push({ k: 1, t0, t1, x, y: y ?? gy(x, z), z, yaw, gait, hits }); }
    return Math.max(t0, t1);
  };
  const climbSeg = (m, t0, a, b, yaw, v = 1.1) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    m.segs.push({ k: 2, t0, t1: t0 + L / v, a, b, L, yaw });
    return t0 + L / v;
  };
  const _pd = new THREE.Vector3();
  const addProp = (kind, a, b, r, tIn, tOut, grow = 0.45) => {
    _pd.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _pd.length();
    if (len < 1e-3) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, _pd.multiplyScalar(1 / len));
    crewProps.push({ x: a[0], y: a[1], z: a[2], q, len, r, kind, tIn, tOut, grow, seed: R() });
  };
  // blows of the mallet: this striker's share of the landings in the window, never quicker than a man can swing,
  // the gaps filled with a steady beat so he never stands idle with the mallet up
  const blows = (hits, a, b, every, share, T0) => {
    const out = [];
    let last = a - 1, j = 0;
    const fill = (until) => {
      while (until - last > 1.6) {
        last = last < a ? a + 0.25 + R() * 0.35 : last + 0.75 + R() * 0.3;
        if (until - last < 0.5) break;
        out.push(last);
      }
    };
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (h < a + 0.3 || h > b) continue;
      if (j++ % every !== share) continue;
      if (h - last < 0.55) continue;
      fill(h);
      out.push(h); last = h;
    }
    fill(b);
    return Float64Array.from(out, (x) => T0 + x);
  };

  const addBuild = (rec, t0) => {
    const T0 = rec.t0 ?? t0;
    // instant placements (a town loaded or laid out) come with t0 0: nobody builds those
    if (!(T0 > 0) || !rec.parts || !(rec.dur > 0) || BU.uBuildT.value > T0 + rec.dur - 0.5) return;
    const D = rec.dur;
    const cs = Math.cos(rec.yaw), sn = Math.sin(rec.yaw);
    const W = (lx, lz) => [rec.x + lx * cs + lz * sn, rec.z - lx * sn + lz * cs];
    const toL = (wx, wz) => { const dx = wx - rec.x, dz = wz - rec.z; return [dx * cs - dz * sn, dx * sn + dz * cs]; };
    const yawL = (dx, dz) => Math.atan2(dx, dz) + rec.yaw;
    // the schedule, read from the parts: when stone and timber land, when the roof goes on, where plinth and eave are
    const parts = rec.parts.parts;
    const land = (p) => p.t + p.dur * (p.mode === MODE.LAY ? 0.15 : 0.9);
    const stone = [], wood = [], heavy = [];
    let r0 = 1e9, r1 = 0, eaveY = 1e9, lowEnd = 0;
    let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9;
    for (const p of parts) {
      if (p.mode === MODE.VANISH) continue;
      const e = p.m.elements;
      if (p.pool === 'granite') {
        const tl = land(p);
        stone.push(tl);
        if (e[13] < 0.7) { lowEnd = Math.max(lowEnd, tl); px0 = Math.min(px0, e[12]); px1 = Math.max(px1, e[12]); pz0 = Math.min(pz0, e[14]); pz1 = Math.max(pz1, e[14]); }
        const sy = Math.hypot(e[4], e[5], e[6]), vol = Math.hypot(e[0], e[1], e[2]) * sy * Math.hypot(e[8], e[9], e[10]);
        if (vol > 0.03 && (p.mode === MODE.DROP || p.mode === MODE.RISE)) heavy.push([tl, vol, e[12], e[13] - sy / 2, e[14]]);
      } else if (p.pool === 'wood' || p.pool === 'post' || p.pool === 'lattice') wood.push(land(p));
      if (p.pool === 'tile' || p.pool === 'tileS' || p.pool === 'eave' || p.pool === 'ridge') { r0 = Math.min(r0, p.t); r1 = Math.max(r1, p.t + p.dur); }
      if (p.pool === 'eave') eaveY = Math.min(eaveY, e[13]);
    }
    stone.sort((a, b) => a - b);
    wood.sort((a, b) => a - b);
    // dust where the heaviest stones come down on dry ground
    heavy.sort((a, b) => b[1] - a[1]);
    const used = [];
    for (const h of heavy) {
      if (used.length >= (rec.type === 'bridge' ? 9 : 6)) break;
      const wy = rec.y + h[3];
      if (wy < 0.5 || used.some((u) => Math.abs(u - h[0]) < 0.35)) continue;
      used.push(h[0]);
      const [wx, wz] = W(h[2], h[4]);
      dustPuff(wx, wy, wz, T0 + h[0], 0.6 + Math.min(0.7, Math.cbrt(h[1]) * 0.8));
    }
    const gang = [];
    const S = (t) => T0 + t;

    if (rec.type === 'bridge') {
      // a mason at the foot of each flight and a man bringing stone along the lane, on both banks
      const hx = rec.fp.hx, hw = rec.spec?.hw ?? 6, lz = hw + LANE_OFF;
      let k = 0;
      for (const sz of [1, -1]) {
        if (!rec.canal || !runAt(rec.canal, sz, rec.s)) continue;
        const sxm = sz;
        const mason = crewMember();
        const ms = W(sxm * (hx + 0.5), sz * (lz + 0.15));
        const myaw = yawL(-sxm, 0);
        let t = stay(mason, S(0), S(D * 0.55), ms[0], ms[1], myaw, 10, blows(stone, 0, D * 0.55, 4, k, T0));
        t = stay(mason, t, t + 0.4, ms[0], ms[1], myaw, 0);
        t = stay(mason, t, S(D - 0.1), ms[0], ms[1], myaw, 7, blows(stone, D * 0.55 + 0.4, D - 0.1, 4, k + 2, T0));
        gang.push({ m: mason, at: ms, look: k === 0, face: yawL(-sxm * hx, -sz * lz), off: [W(sxm * (hx + 1.2), sz * lz), W(sxm * (hx + 20), sz * lz)] });
        const carrier = crewMember();
        const cs0 = W(-sxm * (hx + 6.5), sz * lz), cspot = W(-sxm * (hx + 0.75), sz * (lz - 0.1));
        let tc = walkTo(carrier, S(0.1), [cs0, cspot], 1.05, 2);
        const b1 = W(-sxm * (hx + 1.35), sz * (lz + 0.45)), b2 = W(-sxm * (hx + 1.4), sz * (lz - 0.35));
        for (const b of [b1, b2]) { const y = gy(b[0], b[1]); addProp(12, [b[0], y, b[1]], [b[0], y + 0.27, b[1]], 0.19, tc, 1e9, 0.1); }
        const cyaw = yawL(sxm, 0);
        tc = stay(carrier, tc, S(D - 0.1), cspot[0], cspot[1], cyaw, 7, blows(stone, tc - T0 + 0.3, D - 0.1, 4, k + 1, T0));
        gang.push({ m: carrier, at: cspot, carry: 2, bag: crewProps.length - 2, face: yawL(sxm * hx, -sz * lz), off: [W(-sxm * (hx + 2), sz * lz), W(-sxm * (hx + 22), sz * lz)] });
        k++;
      }
      finish(gang, S(D), T0);
      return;
    }

    // a standing building: two masons at the front corners of the plinth, a carpenter with a timber on trestles, a
    // tiler up a ladder on the scaffold at the eave, a man bringing tiles in baskets on a shoulder pole to pass up
    if (px0 > px1) { px0 = -rec.fp.hx * 0.8; px1 = rec.fp.hx * 0.8; pz0 = -rec.fp.hz * 0.8; pz1 = rec.fp.hz * 0.8; }
    let zE = -1e9, zEb = 1e9;
    for (const p of parts) if (p.pool === 'eave' && p.m.elements[13] < eaveY + 0.4) { zE = Math.max(zE, p.m.elements[14]); zEb = Math.min(zEb, p.m.elements[14]); }
    if (eaveY > 1e8) { eaveY = 3; zE = pz1 + 0.6; zEb = pz0 - 0.6; r0 = D * 0.4; r1 = D * 0.85; }
    const zF = pz1 + 0.2;
    // where they come from: the lane in front if there is one near, else the open ground before the front
    const hc = nearestCanal(rec.x, rec.z, { d: 0 });
    const run = hc.canal ? runAt(hc.canal, hc.side, hc.s) : null;
    const big = Math.max(rec.fp.hx, rec.fp.hz);
    const lane = run && hc.d - hc.canal.hw < LANE_W + big * 2 + 8;
    const laneS = (ds) => { const p = sampleLine(hc.canal, Math.max(run.s0, Math.min(run.s1, hc.s + ds)), hc.side * (hc.canal.hw + LANE_OFF), _b); return toL(p.x, p.z); };
    // the lane's direction against the building's own x, so 'from the left' means the same on every bank
    const dirX = lane && laneS(1)[0] < laneS(-1)[0] ? -1 : 1;
    const laneL = (dx) => laneS(dirX * dx);
    const from = (side, d) => (lane ? laneL(side * d) : [side * (rec.fp.hx + 2.5) + side * d * 0.4, rec.fp.hz + 3.5]);
    // where a man bound for local x = sx enters: d metres further out along the lane on his own side
    const startFor = (sx, d) => { const sg = sx < 0 ? -1 : 1; return lane ? laneL(sx + sg * d) : from(sg, d); };
    const bx = Math.max(-px0, px1) + 0.5, bz = Math.max(-pz0, pz1) + 0.5;
    const route = (a, b) => {
      // local points from a to b that keep off the plinth, round its corners the short way if the straight line would cross it
      const inside = (x, z) => Math.abs(x) < bx - 0.05 && Math.abs(z) < bz - 0.05;
      let hit = false;
      for (let i = 1; i < 16 && !hit; i++) { const u = i / 16; hit = inside(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u); }
      if (!hit) return [a, b];
      const C = [[bx + 0.5, bz + 0.5], [-bx - 0.5, bz + 0.5], [-bx - 0.5, -bz - 0.5], [bx + 0.5, -bz - 0.5]];
      const near = (q) => { let bi = 0, bd = 1e9; for (let i = 0; i < 4; i++) { const d = Math.hypot(C[i][0] - q[0], C[i][1] - q[1]); if (d < bd) { bd = d; bi = i; } } return bi; };
      const ia = near(a), ib = near(b), step = (ib - ia + 4) % 4 <= 2 ? 1 : -1;
      const out = [a, C[ia]];
      for (let i = ia; i !== ib; ) { i = (i + step + 4) % 4; out.push(C[i]); }
      out.push(b);
      return out;
    };
    const wpath = (pts) => pts.map((q) => W(q[0], q[1]));

    // the scaffold: two standards before the front eave and two behind the back, ledgers lashed across at a man's
    // height and just under the eave, putlogs back to the wall
    const yU = eaveY - 0.3;
    // (how far out before the front there is ground to stand on; where the eave reaches out over the water the poles stand
    // under it on the bank)
    const zW = Math.min(pz1, rec.fp.hz);
    let zB = pz1 + 7;
    const dry = (z) => [px0, 0, px1].every((x) => { const p = W(x, z), h = nearestCanal(p[0], p[1], { d: 0 }); return !h.canal || h.d > h.canal.hw + 0.6; });
    while (zB > zW + 0.5 && !dry(zB)) zB -= 0.15;
    const zS0 = Math.max(zE, pz1 + 0.3) + 0.3, zS = Math.min(zS0, Math.max(zW + 0.2, zB - 0.6)), zSb = Math.min(zEb, pz0 - 0.3) - 0.3;
    const sxs = [px0 + 0.1, px1 - 0.1];
    const scafIn = S(0.15);
    const scaf = crewProps.length;
    for (const [zz, back] of [[zS, 0], [zSb, 1]]) {
      sxs.forEach((sx, i) => {
        const [x, z] = W(sx, zz), y = gy(x, z);
        addProp(9, [x, y - 0.1, z], [x, rec.y + eaveY + (back || zS === zS0 ? 1.1 : -0.12), z], 0.045, scafIn + (i + back * 2) * 0.12, 1e9, 0.55);
      });
      for (const ly of [1.9, yU]) {
        const a = W(sxs[0] - 0.35, zz), b = W(sxs[1] + 0.35, zz);
        addProp(9, [a[0], rec.y + ly, a[1]], [b[0], rec.y + ly, b[1]], 0.035, scafIn + 0.6 + back * 0.15 + (ly > 2 ? 0.12 : 0), 1e9, 0.35);
      }
      for (const sx of sxs) {
        const a = W(sx, zz), b = W(sx, back ? zEb + 0.7 : zE - 0.7);
        addProp(9, [a[0], rec.y + yU + 0.06, a[1]], [b[0], rec.y + yU + 0.06, b[1]], 0.03, scafIn + 0.9, 1e9, 0.3);
      }
    }
    const scafEnd = crewProps.length;
    // the ladder, leaning on the upper ledger left of the middle
    const lx = px0 * 0.45;
    const topW = W(lx, zS + 0.06), topY = rec.y + yU + 0.14;
    let baseY = gy(topW[0], topW[1]);
    const H0 = topY - baseY;
    const baseZ = Math.min(zS + 0.06 + H0 * 0.3, Math.max(zB, zS + 0.3));
    const baseW = W(lx, baseZ);
    baseY = gy(baseW[0], baseW[1]);
    const H = topY - baseY;
    const lad = crewProps.length;
    for (const dx of [-0.22, 0.22]) {
      const a = W(lx + dx, baseZ), b = W(lx + dx, zS + 0.06);
      addProp(9, [a[0], baseY, a[1]], [b[0], topY + 0.25, b[1]], 0.024, S(1.05), 1e9, 0.35);
    }
    for (let h = 0.28; h < H - 0.05; h += 0.3) {
      const u = h / H, zz = baseZ + (zS + 0.06 - baseZ) * u;
      const a = W(lx - 0.22, zz), b = W(lx + 0.22, zz);
      addProp(9, [a[0], baseY + h, a[1]], [b[0], baseY + h, b[1]], 0.015, S(1.25 + u * 0.3), 1e9, 0.12);
    }
    const ladEnd = crewProps.length;
    const toFront = yawL(0, -1);

    // masons
    const cEnd = Math.min(Math.max(lowEnd + 0.3, 1.0), D * 0.6);
    const masonAt = [[px0 + 0.05, zF + 0.55, 0.3], [px1 - 0.05, zF + 0.55, -0.3]];
    masonAt.forEach(([x, z, dx], i) => {
      const m = crewMember();
      const [wx, wz] = W(x, z), yaw = yawL(dx, -1);
      let t = walkTo(m, S(0), wpath(route(startFor(x, 1.8 + i * 0.5), [x, z])), 1.35);
      t = stay(m, t, Math.max(t + 0.6, S(cEnd)), wx, wz, yaw, 10, blows(stone, t - T0 + 0.2, Math.max(t - T0 + 0.6, cEnd), 2, i, T0));
      t = stay(m, t, t + 0.35, wx, wz, yaw, 0);
      t = stay(m, t, S(D - 0.1), wx, wz, yaw, 7, blows(i ? wood : stone, cEnd + 0.35, D - 0.1, i ? 3 : 2, i, T0));
      gang.push({ m, at: [wx, wz], local: [x, z], face: yawL(-x * 0.3, -1) });
    });
    // the carpenter brings a timber, lays it on two trestles and works it
    {
      const m = crewMember();
      const bxl = px1 * 0.32;
      let bzl = zF + 1.15; // out before the front, as far as there is ground
      bzl = Math.max(zW + 0.35, Math.min(bzl, zB - 0.75));
      const spot = [bxl + 0.25, bzl + 0.72];
      const start = startFor(spot[0], 3.2);
      let t = walkTo(m, S(0.1), wpath(route(start, spot)), 1.25, 1);
      const [sx, sz] = W(spot[0], spot[1]);
      t = stay(m, t, S(D - 0.1), sx, sz, toFront, 7, blows(wood, t - T0 + 0.15, D - 0.1, 1, 0, T0));
      const bag = crewProps.length;
      const ba = W(bxl - 1.15, bzl), bb = W(bxl + 1.15, bzl), by = gy(ba[0], ba[1]);
      for (const e of [-0.85, 0.85]) {
        for (const s of [-1, 1]) {
          const a = W(bxl + e, bzl - s * 0.22), b = W(bxl + e, bzl + s * 0.04);
          addProp(10, [a[0], by, a[1]], [b[0], by + 0.42, b[1]], 0.03, m.segs[0].t1, 1e9, 0.1);
        }
      }
      addProp(10, [ba[0], by + 0.47, ba[1]], [bb[0], by + 0.47, bb[1]], 0.07, m.segs[0].t1, 1e9, 0.1);
      gang.push({ m, at: [sx, sz], carry: 1, bag, bagN: crewProps.length - bag, face: toFront, off: null });
    }
    // the tiler: in to the ladder's foot, up when it stands, on it while the roof goes on, down again
    let down = S(D);
    {
      const m = crewMember();
      const foot = [lx + 0.05, baseZ + 0.45];
      const start = startFor(foot[0], 3.0);
      let t = walkTo(m, S(0), wpath(route(start, foot)), 1.3);
      const [fx, fz] = W(foot[0], foot[1]);
      t = stay(m, t, Math.max(t, S(1.75)), fx, fz, toFront, 11);
      const hf = Math.max(0.6, H - 1.5), u = hf / H;
      const onL = W(lx + 0.05, baseZ + (zS + 0.06 - baseZ) * u + 0.24);
      const a = [fx, gy(fx, fz), fz], b = [onL[0], baseY + hf, onL[1]];
      t = climbSeg(m, t, a, b, toFront);
      t = stay(m, t, Math.max(t + 0.8, S(r1)), b[0], b[2], toFront, 12, null, b[1]);
      t = climbSeg(m, t, b, a, toFront);
      down = t;
      gang.push({ m, at: [fx, fz], look: true, face: toFront, ladder: [lad, ladEnd] });
    }
    // the man with the tiles
    {
      const m = crewMember();
      const spot = [lx + 0.85, baseZ + 0.4];
      const start = startFor(spot[0], 3.4);
      let t = walkTo(m, S(0.05), wpath(route(start, spot)), 1.15, 2);
      const [sx, sz] = W(spot[0], spot[1]);
      const bag = crewProps.length;
      for (const [dx, dz] of [[0.65, -0.25], [0.75, 0.3]]) {
        const [x, z] = W(spot[0] + dx, spot[1] + dz), y = gy(x, z);
        addProp(11, [x, y, z], [x, y + 0.27, z], 0.19, t, 1e9, 0.1);
      }
      const passTo = Math.max(t + 1, S(r1) - 0.3);
      t = stay(m, t, passTo, sx, sz, yawL(-0.45, -1), 9);
      gang.push({ m, at: [sx, sz], carry: 2, bag, bagN: 2, face: yawL(-0.45, -1) });
    }
    // every walk off: back to the lane (or out before the front) and away along it
    for (const g of gang) if (g.off === undefined || g.off === null) {
      const l = toL(g.at[0], g.at[1]);
      const side = l[0] < 0 ? -1 : 1;
      const pts = lane ? [...route(l, laneL(l[0] + side * 1.5)).slice(1), laneL(side * 9), laneL(side * 24)] : [...route(l, from(side, 0)).slice(1), from(side, 10)];
      g.off = wpath(pts);
    }
    finish(gang, Math.max(S(D), down), T0, [scaf, scafEnd], [lad, ladEnd], [rec.x, rec.z]);
  };

  // the end, the same for every crew: they stop, one stands back to look up at it, they pick up their things and go;
  // the scaffold comes down behind them in a little dust
  function finish(gang, tEnd, T0, scaf = null, lad = null, site = null) {
    tEnd += 0.15;
    for (let i = crewSites.length - 1; i >= 0; i--) if (crewSites[i].free < BU.uBuildT.value) crewSites.splice(i, 1);
    if (site) crewSites.push({ x: site[0], z: site[1], free: tEnd + 3 + gang.length * 0.3 });
    let lookDone = false;
    gang.forEach((g, i) => {
      const m = g.m;
      const last = m.segs[m.segs.length - 1];
      let t = Math.max(last.t1, tEnd - 0.01);
      const [x, z] = g.at;
      if (last.t1 < tEnd) t = stay(m, last.t1, tEnd, x, z, g.face, 0);
      const looker = g.look && !lookDone;
      if (looker) lookDone = true;
      t = stay(m, t, tEnd + 0.2 + (looker ? 1.7 : 1.0 + i * 0.12), x, z, g.face, looker ? 11 : 0);
      const tOff = tEnd + 1.9 + i * 0.25;
      t = stay(m, t, tOff, x, z, g.face, 0);
      if (g.bag !== undefined) for (let k = g.bag; k < g.bag + (g.bagN ?? 2); k++) crewProps[k].tOut = tOff - 0.05;
      walkTo(m, tOff, [[x, z], ...g.off], g.carry === 2 ? 1.05 : 1.2, g.carry ?? 0);
      crafts.push(m);
    });
    if (lad) for (let k = lad[0]; k < lad[1]; k++) crewProps[k].tOut = tEnd + 0.3;
    if (scaf) {
      for (let k = scaf[0]; k < scaf[1]; k++) {
        const p = crewProps[k];
        const vertical = p.q.y * p.q.y + p.q.w * p.q.w > 0.9;
        p.tOut = tEnd + (vertical ? 1.0 : 0.55) + R() * 0.15;
        if (vertical) dustPuff(p.x, p.y + 0.1, p.z, p.tOut + p.grow * 0.8, 0.55);
      }
    }
  }
  return { addBuild, crafts, crewProps, props, wares };
}
