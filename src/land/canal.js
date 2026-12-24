// Canal banks: granite walls (驳岸) of irregular blocks in wavering courses under a worn coping, the paved lane (河街)
// of slabs laid across it, stone steps down to the water (河埠头) and mooring stones (系缆石) set into the walls, and
// the grass and ferns rooted in the joints. Every stone is its own block: chamfered, a little pillowed, its corners
// out of true. One shader weathers them all by where they sit: algae at the waterline, damp above it, moss in the
// joints, lichen on old faces, tops worn pale where feet go, puddles in the hollows near the water.
// Stones and weeds live in their own instanced meshes (added to the kit's group), so the house kit can change freely.
import * as THREE from 'three';
import { U, LAMPS, markLampsDirty } from '../engine/uniforms.js';
import { LAYER_NOREFL } from '../engine/layers.js';
import { CANALS, CORNERS, nearestCanal, lakeDist, LANE_W, LAND_Y, SITE, seeded } from './site.js';
import { groundAssets } from './terrain.js';
import { addMirrorStandIn } from './water.js';
import { K, PUD, stoneGeometry, stoneBoxGeometry, stoneMaterial, stoneDepth } from './canal/stone.js';
import { tuftGeometry, tuftMaterial, pillowGeometry, pillowMaterial, ringMaterial, drainMesh } from './canal/growth.js';
import { LANTERN_Y, postGeometry, lanternGeometry, postMaterial, lanternPaperMaterial, postState, bankPoint, postTick } from './canal/lamp-posts.js';

export function buildCanals(kit) {
  const tex = groundAssets.tex;
  const r = seeded(4242);
  const hit = { d: 0 };
  // stone instances: matrix (yaw, small tilt, position), size (m), variation, extra
  const S = { m: [], size: [], vari: [], ext: [] };
  const T = { m: [], tuft: [] };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  // drains and rings draw on their own generator, so the stones keep their layout
  const rd = seeded(5151);
  // and the small ferns and grass in the joints near the water on their own, so earlier layouts hold too
  const rt = seeded(7373);
  const drains = [], rings = [];
  // the lamp posts on their own generator too
  const rp = seeded(9191);
  const postCand = [];
  const stone = (x, y, z, yaw, sx, sy, sz, kind, tone, moss, ext = 0, tilt = 0.004, rn = r) => {
    E.set((rn() - 0.5) * tilt, yaw, (rn() - 0.5) * tilt, 'YXZ');
    Q.setFromEuler(E);
    M.compose(P.set(x, y, z), Q, ONE);
    S.m.push(M.clone());
    S.size.push(sx, sy, sz);
    S.vari.push(tone, moss, rn(), kind);
    S.ext.push(ext, 0, 0, 0);
  };
  const tuft = (x, y, z, size, kind, droop = 0, pitch = 0, yaw = r() * 6.283) => {
    E.set(pitch, yaw, 0, 'YXZ');
    Q.setFromEuler(E);
    M.compose(P.set(x, y, z), Q, ONE);
    T.m.push(M.clone());
    T.tuft.push(size, kind, r(), droop);
  };
  // is this point open to another canal or the lake (so no wall), or off the site?
  const open = (x, z, self) => {
    if (Math.abs(x) > SITE + 40 || Math.abs(z) > SITE + 40) return true;
    if (lakeDist(x, z) < 1.5) return true;
    const o = nearestCanal(x, z, hit, self, 14);
    return o.canal && o.d < o.canal.hw + 0.4;
  };
  let walls = 0, slabs = 0, steps = 0, moor = 0;
  const COPE_BOT = LAND_Y - 0.18, COPE_TOP = LAND_Y + 0.08;
  // the lane as such lanes are paved (青石板路): a run of slabs side by side across the way, where people walk, kerbed
  // on both sides by slabs laid end to end along it, and a last ragged course against the houses' soil. Each about
  // half a metre by a metre and more, close-jointed, on a bed of grit that fills the joints to a finger from the top
  const LANE_0 = 0.71, LANE_IN = 1.17, LANE_OUT = 2.42;
  const pave = (c, at, bankOpen, span, rn, turns) => {
    const lay = (s, o, along, across) => {
      const q = at(s, o);
      const sunk = rn() < 0.07 ? 0.01 : 0;
      stone(q.x, LAND_Y - 0.03 + (rn() - 0.5) * 0.009 - sunk, q.z, q.yaw + (rn() - 0.5) * 0.008, along, 0.16, across, K.SLAB, 0.15 + rn() * 0.8, 0.2 + rn() * 0.6, o, 0.016, rn);
      slabs++;
      // where the lanes of two walls lie over one another at a corner, no trodden track: each drew its own across the
      // other, and the snow there was cut into scraps along the edges of the slabs
      const n = nearestCanal(q.x, q.z, hit, c, 14);
      if (n.canal && n.d - n.canal.hw < LANE_W + 0.9) S.ext[S.ext.length - 2] = Math.min(1, LANE_W + 0.9 - (n.d - n.canal.hw));
    };
    const run = (o0, o1, lo, hi, ragged) => {
      for (let s = rn(); s < c.length - 0.5;) {
        const want = lo + rn() * (hi - lo), k = span(s + want / 2, want, (o0 + o1) / 2);
        const arc = want / k, mid = s + arc / 2, len = want, gap = 0.006 + rn() * 0.005;
        s += arc;
        if (bankOpen(mid, (o0 + o1) / 2) || bankOpen(mid, 0.9)) continue;
        const e1 = o1 - (ragged ? rn() * 0.2 : 0);
        // across the way a slab is whole, or two meeting somewhere about its middle
        if (o1 - o0 > 0.8 && rn() < 0.24) {
          const cut = o0 + (e1 - o0) * (0.38 + rn() * 0.24);
          lay(mid, (o0 + cut) / 2, len - gap, cut - o0 - gap);
          lay(mid, (cut + e1) / 2, len - gap, e1 - cut);
        } else lay(mid, (o0 + e1) / 2, len - gap, e1 - o0);
      }
    };
    run(LANE_0, LANE_IN - 0.009, 0.75, 1.35);
    run(LANE_IN, LANE_OUT, 0.34, 0.58);
    run(LANE_OUT + 0.009, 2.83, 0.75, 1.3);
    run(2.839, LANE_W + 0.04, 0.5, 1.0, true);
    for (let s = 0.8; s < c.length - 0.5; s += 1.6) {
      if (bankOpen(s, 1.8) || bankOpen(s, 0.9)) continue;
      // (where another canal comes in at a sharp angle, cut to the other wall's line, or it stood out through that wall)
      let a = s - 0.8, b = s + 0.8;
      for (const t of turns) {
        const e = t.s + t.dir * (0.6 + Math.max(0, 2.95 / Math.tan(t.angle)));
        if (t.dir > 0) { if (a < e && b > t.s) a = Math.min(e, b); } else if (b > e && a < t.s) b = Math.max(e, a);
      }
      const q = at((a + b) / 2, (LANE_0 + 2.95) / 2);
      stone(q.x, LAND_Y - 0.012, q.z, q.yaw, b - a < 0.05 ? 0.01 : (b - a) * span(s, 1.6, 2.6) + (b - a < 1.59 ? 0 : 0.1), 0.1, 2.95 - LANE_0, K.SLAB, 0.5, 0.5, (LANE_0 + 2.95) / 2, 0, rn);
      S.ext[S.ext.length - 1] = 1; // the bed
    }
  };
  for (const c of CANALS) {
    const lineAt = (sArc) => {
      for (const sg of c.seg) if (sArc <= sg.s0 + sg.L) {
        const t = Math.max(0, (sArc - sg.s0) / sg.L);
        return [sg.ax + sg.dx * t, sg.az + sg.dz * t, sg.dx / sg.L, sg.dz / sg.L];
      }
      const sg = c.seg[c.seg.length - 1];
      return [sg.ax + sg.dx, sg.az + sg.dz, sg.dx / sg.L, sg.dz / sg.L];
    };
    for (const side of [-1, 1]) {
      // a point on this bank: arc length along the canal, metres out from the water's edge (negative over the water)
      const at = (sArc, out) => {
        const [cx, cz, tx, tz] = lineAt(sArc);
        const nx = -tz * side, nz = tx * side;
        return { x: cx + nx * (c.hw + out), z: cz + nz * (c.hw + out), yaw: Math.atan2(-tz, tx) + (side < 0 ? Math.PI : 0), nx, nz, tx, tz };
      };
      // how much longer than along the canal's middle a stretch of this bank is, out metres from the water's edge: where
      // the canal bends, stones cut to the middle's length would stand apart on the outside and overlap on the inside
      const span = (sArc, len, out) => {
        const a = at(sArc - len / 2 - 0.5, out), b = at(sArc + len / 2 + 0.5, out);
        return Math.hypot(b.x - a.x, b.z - a.z) / (len + 1);
      };
      const bankOpen = (sArc, out) => { const q = at(sArc, out); return open(q.x, q.z, c); };
      // steps down to the water every so often: where they stand the wall keeps its courses but a flight runs along it
      const flights = [];
      for (let s0 = 14 + r() * 30; s0 < c.length - 14; s0 += 38 + r() * 46) {
        const len = 3.0;
        let ok = true;
        for (let u = -2; u <= len + 2; u += 0.5) if (bankOpen(s0 + u, 0.3) || bankOpen(s0 + u, -1.3)) { ok = false; break; }
        if (ok) flights.push({ s0, len, dir: r() < 0.5 ? 1 : -1 });
      }
      const wallRec = [], moorRec = [];
      // a corner where another canal comes in: a corner post (角柱石) stands in the arris under a square capstone, and the
      // courses of both walls run in behind it. `lap` is how far short of the arris a stone stops; the stones laid by the
      // stream are cut to it, and what is left open is filled
      const turns = CORNERS.filter((q) => q.canal === c && q.side === side);
      const cut = (a, b, lap) => {
        for (const q of turns) {
          const e = q.s + q.dir * lap;
          if (Math.abs((a + b) / 2 - q.s) > 3) continue;
          if (q.dir > 0) { if (a < e) a = e; } else if (b > e) b = e;
        }
        return [a, b];
      };
      const fill = (laid, lap, put) => {
        for (const q of turns) {
          const e = q.s + q.dir * lap;
          let near = 1e9;
          for (const [a, b] of laid) { const d = q.dir > 0 ? a - e : e - b; if (d > -0.05 && d < near) near = d; }
          if (near > 3 || near < 0.03) continue;
          // no longer than a stone is: a long gap takes two
          const n = Math.ceil(near / 1.35);
          for (let i = 0; i < n; i++) { const u0 = e + q.dir * (near * i) / n, u1 = e + q.dir * ((near * (i + 1)) / n - 0.012); put(Math.min(u0, u1), Math.max(u0, u1)); }
        }
      };
      const rq = seeded(3131 + Math.round(c.length) + side);
      for (const q of turns) {
        if (c.hw >= 7) continue; // once for each corner, with the side canal's bank
        // squared to the middle of the angle; pushed out until both its faces stand proud of the walls
        const yaw = Math.atan2(-q.bz, q.bx) + Math.PI / 4, over = Math.max(0, Math.sin(q.angle / 2 - Math.PI / 4));
        const set = (w, proud, y0, y1, kind, ch) => {
          const o = w / Math.SQRT2 - Math.SQRT2 * (proud + over * w);
          stone(q.x + q.bx * o, (y0 + y1) / 2, q.z + q.bz * o, yaw, w, y1 - y0, w, kind, 0.55 + rq() * 0.35, 0.3 + rq() * 0.4, 0, 0.002, rq);
        };
        set(0.66, 0.025, -0.85, 0.3, K.WALL);
        set(0.66, 0.025, 0.306, COPE_BOT - 0.006, K.WALL);
        set(0.92, 0.12, COPE_BOT, COPE_TOP + 0.012, K.COPE);
      }
      // wall: courses whose heights waver along the bank, blocks of uneven length, the odd header set end-on
      const courseY = (k, sArc) => {
        const base = [-0.85, -0.32, 0.16, 0.6, COPE_BOT][k];
        if (k === 0 || k === 4) return base;
        return base + Math.sin(sArc * 0.07 + k * 2.1 + side) * 0.035 + Math.sin(sArc * 0.23 + k) * 0.015;
      };
      for (let k = 0; k < 4; k++) {
        let sArc = (k % 2) * 0.5 + r() * 0.4;
        const laid = [], lap = 0.34;
        while (sArc < c.length - 0.5) {
          const header = r() < 0.09;
          const len = header ? 0.38 + r() * 0.12 : 0.6 + r() * 1.1;
          const mid = sArc + len / 2;
          sArc += len + 0.012 + r() * 0.01;
          const y0 = courseY(k, mid) + 0.006, y1 = courseY(k + 1, mid) - 0.006;
          const dep = header ? 0.95 : 0.6;
          const setOut = (r() - 0.5) * 0.03;
          const q = at(mid, dep / 2 - setOut);
          if (bankOpen(mid, 0.3) || bankOpen(mid, -0.1)) continue;
          const [ca, cb] = turns.length ? cut(mid - len / 2, mid + len / 2, lap) : [mid - len / 2, mid + len / 2];
          const cl = Math.max(cb - ca, 0.05), cq = cl < len - 0.001 ? at((ca + cb) / 2, dep / 2 - setOut) : q;
          laid.push([ca, cb]);
          stone(cq.x, (y0 + y1) / 2, cq.z, cq.yaw, (cl + 0.012) * span(mid, len, 0) - 0.004, y1 - y0, dep, K.WALL, 0.25 + r() * 0.75, 0.25 + r() * 0.75, 0, 0.012);
          wallRec.push({ k, a: mid - len / 2, b: mid + len / 2, mid, y: (y0 + y1) / 2, idx: S.ext.length / 4 - 1 });
          walls++;
          // ferns and weeds rooted in the joints of the upper courses, a few water weeds at the waterline
          if (k >= 2 && r() < 0.05) {
            const f = at(mid + (r() - 0.5) * len * 0.8, -0.02);
            tuft(f.x, y1 - 0.01, f.z, 0.22 + r() * 0.2, 1, 0.6 + r() * 0.4, -1.0 - r() * 0.4, f.yaw + (r() - 0.5) * 0.8);
          } else if (k === 1 && r() < 0.06) {
            const f = at(mid + (r() - 0.5) * len * 0.8, -0.02);
            tuft(f.x, 0.04, f.z, 0.14 + r() * 0.12, 2, 0, -0.5, f.yaw);
          }
          // in the joint at this stone's end, low on the wall: more of them on walls turned from the sun (south is +z;
          // the face looks against the bank's landward normal)
          if ((k === 1 || k === 2) && rt() < (q.nz > 0.3 ? 0.1 : 0.035)) {
            const fern = rt() < 0.6;
            const f = at(mid + len / 2 + 0.006, -0.015);
            const fy = Math.max(0.06, y0 + (y1 - y0) * (0.25 + rt() * 0.6));
            tuft(f.x, fy, f.z, fern ? 0.1 + rt() * 0.12 : 0.07 + rt() * 0.07, fern ? 1 : 0, fern ? 0.5 + rt() * 0.4 : 0, -1.0 - rt() * 0.4, f.yaw + (rt() - 0.5) * 0.8);
          }
        }
        if (turns.length) fill(laid, lap, (u0, u1) => {
          const mid = (u0 + u1) / 2, y0 = courseY(k, mid) + 0.006, y1 = courseY(k + 1, mid) - 0.006, q = at(mid, 0.3 - (rq() - 0.5) * 0.02);
          stone(q.x, (y0 + y1) / 2, q.z, q.yaw, u1 - u0, y1 - y0, 0.6, K.WALL, 0.25 + rq() * 0.75, 0.25 + rq() * 0.75, 0, 0.01, rq);
        });
      }
      // mooring stones set into the top course, proud of the face
      for (let s = 6 + r() * 8; s < c.length - 4; s += 9 + r() * 10) {
        if (bankOpen(s, 0.3) || bankOpen(s, -0.6)) continue;
        if (flights.some((f) => s > f.s0 - 1.5 && s < f.s0 + f.len + 1.5)) continue;
        const q = at(s, 0.2 - 0.035);
        stone(q.x, 0.86, q.z, q.yaw, 0.36, 0.3, 0.4, K.MOOR, 0.5 + r() * 0.4, 0.4 + r() * 0.5);
        moorRec.push({ s, idx: S.ext.length / 4 - 1 });
        moor++;
      }
      // coping: long capstones, bevelled and worn, overhanging the face a hand's width
      let sArc = r();
      const coped = [];
      while (sArc < c.length - 0.5) {
        const len = 1.1 + r() * 1.1;
        const mid = sArc + len / 2;
        sArc += len + 0.012 + r() * 0.008;
        if (bankOpen(mid, 0.3) || bankOpen(mid, -0.1)) continue;
        const [ca, cb] = turns.length ? cut(mid - len / 2, mid + len / 2, 0.42) : [mid - len / 2, mid + len / 2];
        const cl = Math.max(cb - ca, 0.05), q = at(cl < len - 0.001 ? (ca + cb) / 2 : mid, 0.3);
        coped.push([ca, cb]);
        stone(q.x, (COPE_BOT + COPE_TOP) / 2 + (r() - 0.5) * 0.012, q.z, q.yaw, (cl + 0.012) * span(mid, len, 0.1) - 0.012, COPE_TOP - COPE_BOT, 0.8, K.COPE, 0.3 + r() * 0.7, 0.3 + r() * 0.7, 0, 0.006);
        walls++;
        if (r() < 0.18) { const f = at(sArc - (r() * 0.4), 0.7); tuft(f.x, COPE_TOP - 0.02, f.z, 0.12 + r() * 0.1, 0); }
        if (r() < 0.07) { const f = at(sArc, -0.06); tuft(f.x, COPE_BOT, f.z, 0.2 + r() * 0.15, 1, 0.8, -1.4, f.yaw); }
      }
      if (turns.length) fill(coped, 0.42, (u0, u1) => {
        const q = at((u0 + u1) / 2, 0.3);
        stone(q.x, (COPE_BOT + COPE_TOP) / 2, q.z, q.yaw, u1 - u0, COPE_TOP - COPE_BOT, 0.8, K.COPE, 0.3 + rq() * 0.7, 0.3 + rq() * 0.7, 0, 0.004, rq);
      });
      pave(c, at, bankOpen, span, seeded(Math.round(c.length * 131) + (side > 0 ? 7 : 3)), turns);
      // grass in the lane: in its joints here and there, and where the paving ends and the soil begins
      sArc = r() * 0.5;
      const L0 = 0.71;
      while (sArc < c.length - 0.5) {
        const wid = 0.36 + r() * 0.34;
        const mid = sArc + wid / 2;
        sArc += wid + 0.012 + r() * 0.014;
        const across = LANE_W - L0 + (r() - 0.6) * 0.22;
        if (bankOpen(mid, L0 + across / 2) || bankOpen(mid, 0.9)) continue;
        const pieces = r() < 0.3 ? 2 : r() < 0.08 ? 3 : 1;
        let o = L0;
        for (let i = 0; i < pieces; i++) {
          const a = i === pieces - 1 ? L0 + across - o : (across / pieces) * (0.75 + r() * 0.5);
          for (let k = 0; k < 8; k++) r(); // the draws a slab here once took, so all that is laid after it stays put
          o += a + 0.012;
          if (r() < 0.07) { const f = at(sArc - 0.006, o - a * r()); tuft(f.x, LAND_Y + 0.04, f.z, 0.08 + r() * 0.07, 0); }
        }
        // weeds where the slabs end and the grass begins
        if (r() < 0.55) { const f = at(mid + (r() - 0.5) * wid, L0 + across + 0.02 + r() * 0.08); tuft(f.x, LAND_Y + 0.02, f.z, 0.16 + r() * 0.16, 0); }
        if (r() < 0.04) { const f = at(sArc, 0.75); tuft(f.x, LAND_Y + 0.04, f.z, 0.08 + r() * 0.06, 0); }
      }
      // the flights: treads descending along the wall to a landing at the water, each on its own masonry
      for (const f of flights) {
        const n = 5, rise = (LAND_Y + 0.04 - 0.08) / n, run = 0.36, D = 1.05;
        for (let i = 0; i < n; i++) {
          const landing = i === n - 1;
          const tl = landing ? 1.0 : run;
          const u0 = f.dir > 0 ? f.s0 + i * run : f.s0 + f.len - i * run - tl;
          const mid = u0 + tl / 2;
          const topY = landing ? 0.08 : LAND_Y + 0.04 - rise * (i + 1);
          const q = at(mid, -D / 2 + 0.005);
          stone(q.x, topY - 0.07, q.z, q.yaw, tl - 0.01, 0.14, D, K.STEP, 0.3 + r() * 0.6, 0.3 + r() * 0.6, 0, 0.008);
          // the tread's nosing, over the next one down, is at this end of it along its length
          S.ext[S.ext.length - 1] = f.dir * side;
          // the fill under the tread, in courses
          let yb = topY - 0.145;
          while (yb > -0.9) {
            const hgt = Math.min(0.48, yb + 0.9);
            const qq = at(mid, -D / 2 + 0.03);
            stone(qq.x, yb - hgt / 2, qq.z, qq.yaw, tl - 0.02, hgt - 0.012, D - 0.06, K.WALL, 0.3 + r() * 0.6, 0.3 + r() * 0.6, 0, 0.01);
            yb -= hgt;
          }
          if (r() < 0.35) { const t = at(u0 + r() * tl, -0.06); tuft(t.x, topY, t.z, 0.08 + r() * 0.06, 0); }
          steps++;
        }
        // a mooring stone beside every flight
        const ms = f.dir > 0 ? f.s0 + f.len + 0.9 : f.s0 - 0.9;
        const q = at(ms, 0.2 - 0.035);
        stone(q.x, 0.86, q.z, q.yaw, 0.36, 0.3, 0.4, K.MOOR, 0.5 + r() * 0.4, 0.5);
        moorRec.push({ s: ms, idx: S.ext.length / 4 - 1, flight: true });
        moor++;
      }
      // iron rings on most of the mooring stones by the steps and on some of the rest; rust runs down from each
      const top3 = wallRec.filter((w) => w.k === 3);
      for (const m of moorRec) {
        if (rd() > (m.flight ? 0.8 : 0.4)) continue;
        S.ext[m.idx * 4 + 1] = 1;
        for (const w of wallRec) if (w.k >= 2 && m.s > w.a - 0.02 && m.s < w.b + 0.02 && S.ext[w.idx * 4 + 1] === 0) { S.ext[w.idx * 4 + 1] = 4; S.ext[w.idx * 4 + 2] = (m.s - w.mid) * side; }
        const q = at(m.s, -0.035 - 0.011);
        E.set(-0.08 - rd() * 0.1, q.yaw, (rd() - 0.5) * 0.3, 'YXZ');
        Q.setFromEuler(E);
        rings.push(new THREE.Matrix4().compose(new THREE.Vector3(q.x, 0.812, q.z), Q.clone(), ONE));
      }
      // drain outlets: in a long stone of the top course, clear of the steps and the mooring stones; the stones below
      // carry its trail
      for (let s = 10 + rd() * 20; s < c.length - 10; s += 20 + rd() * 32) {
        if (bankOpen(s, 0.3) || bankOpen(s, -0.6)) continue;
        if (flights.some((f) => s > f.s0 - 2.5 && s < f.s0 + f.len + 2.5)) continue;
        let host = null;
        for (const w of top3) if (w.b - w.a > 0.6 && Math.abs(w.mid - s) < 1.5 && (!host || Math.abs(w.mid - s) < Math.abs(host.mid - s))) host = w;
        if (!host || S.ext[host.idx * 4 + 1] !== 0) continue;
        const sd = host.mid + (rd() - 0.5) * (host.b - host.a - 0.42);
        if (moorRec.some((m) => Math.abs(m.s - sd) < 1.8)) continue;
        const type = rd() < 0.6 ? 1 : 2;
        S.ext[host.idx * 4 + 1] = type;
        S.ext[host.idx * 4 + 2] = (sd - host.mid) * side;
        for (const w of wallRec) if (w.k < 3 && sd > w.a - 0.03 && sd < w.b + 0.03) { S.ext[w.idx * 4 + 1] = 3; S.ext[w.idx * 4 + 2] = (sd - w.mid) * side; }
        const q = at(sd, -0.012);
        drains.push(q.x, host.y + 0.02 - 0.055, q.z, rd(), -q.nx, -q.nz, type, 0);
      }
      // lamp posts: one at the head of each flight of steps, then along the quay between, a lamp's reach apart give or
      // take, each drawn to a mooring stone close by, where boats tie up for the night
      const heads = [];
      for (const f of flights) {
        const s = f.dir > 0 ? f.s0 - 0.5 : f.s0 + f.len + 0.5;
        if (bankOpen(s, 0.3) || bankOpen(s, -0.3)) continue;
        heads.push(s);
        postCand.push({ c, side, s, kind: 'flight' });
      }
      for (let s = 6 + rp() * 12; s < c.length - 6; s += 15 + rp() * 9) {
        let sp = s;
        const m = moorRec.find((mm) => !mm.flight && Math.abs(mm.s - s) < 3.5);
        if (m) sp = m.s + (rp() < 0.5 ? -0.8 : 0.8);
        if (heads.some((h) => Math.abs(h - sp) < 7)) continue;
        if (bankOpen(sp, 0.3) || bankOpen(sp, -0.6) || bankOpen(sp + 1.5, 0.3) || bankOpen(sp - 1.5, 0.3)) continue;
        postCand.push({ c, side, s: sp, kind: 'quay' });
      }
    }
  }

  // once a frame, from whichever stones, weeds or drains are drawn first: the puddles' water level by the shared clock,
  // and the snow and the drains shown only while they have something to show
  let lastT = -1, pm = null, dm = null;
  const tick = () => {
    const t = U.uTime.value;
    if (t === lastT) return;
    const dt = lastT < 0 ? 0 : Math.min(0.25, Math.max(0, t - lastT));
    lastT = t;
    const rain = U.uRain.value;
    PUD.value = rain > 0.05 ? Math.min(1, PUD.value + dt * 0.1 * (0.4 + rain)) : Math.max(0, PUD.value - dt / 70);
    PUD.value = Math.max(PUD.value, U.uWet.value);
    if (pm) pm.visible = U.uSnow.value > 0.12;
    if (dm) dm.visible = rain > 0.012 || PUD.value > 0.55;
    postTick();
  };
  // the stones, in blocks of the site some 60 m across, each culled to the view on its own. Past LOD_FAR a block's
  // stones are plain boxes (their chamfers are under a pixel); in the mirror they are always boxes, and the lane's
  // slabs, hidden there behind the copings, are left out; nor do the slabs cast shadows
  const n = S.m.length;
  const CH = 60, LOD_FAR = 90;
  const blocks = new Map();
  for (let i = 0; i < n; i++) {
    const e = S.m[i].elements;
    const key = Math.floor(e[12] / CH) * 1000 + Math.floor(e[14] / CH);
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key).push(i);
  }
  const share = (src, inst) => {
    const g = new THREE.BufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index);
    for (const k in inst) g.setAttribute(k, inst[k]);
    return g;
  };
  const full = stoneGeometry(), box = stoneBoxGeometry(false), boxM = stoneBoxGeometry(true);
  // an unset attribute reads whatever constant the context last left at its location, so the flag is always given
  full.setAttribute('aProxy', new THREE.Float32BufferAttribute(new Float32Array(full.attributes.position.count), 1));
  const smat = stoneMaterial(tex), sdepth = stoneDepth();
  // lotus.js, life.js and house.js read the stones from the one mesh named 'canal': it is kept whole for them, never drawn
  const index = new THREE.InstancedMesh(share(full, {
    aSize: new THREE.InstancedBufferAttribute(new Float32Array(S.size), 3),
    aVar: new THREE.InstancedBufferAttribute(new Float32Array(S.vari), 4),
    aExt: new THREE.InstancedBufferAttribute(new Float32Array(S.ext), 4),
  }), smat, n);
  for (let i = 0; i < n; i++) index.setMatrixAt(i, S.m[i]);
  index.visible = false;
  index.name = 'canal';
  kit.group.add(index);
  const sphere = new THREE.Sphere(), cP = new THREE.Vector3();
  for (const idx of blocks.values()) {
    const cnt = idx.length;
    const aS = new Float32Array(cnt * 3), aV = new Float32Array(cnt * 4), aE = new Float32Array(cnt * 4);
    let cx = 0, cz = 0;
    idx.forEach((i, j) => {
      aS.set(S.size.slice(i * 3, i * 3 + 3), j * 3);
      aV.set(S.vari.slice(i * 4, i * 4 + 4), j * 4);
      aE.set(S.ext.slice(i * 4, i * 4 + 4), j * 4);
      cx += S.m[i].elements[12] / cnt; cz += S.m[i].elements[14] / cnt;
    });
    const inst = {
      aSize: new THREE.InstancedBufferAttribute(aS, 3),
      aVar: new THREE.InstancedBufferAttribute(aV, 4),
      aExt: new THREE.InstancedBufferAttribute(aE, 4),
    };
    let rad = 0;
    for (const i of idx) {
      const e = S.m[i].elements;
      rad = Math.max(rad, Math.hypot(e[12] - cx, e[13], e[14] - cz) + 0.6 * Math.hypot(S.size[i * 3], S.size[i * 3 + 1], S.size[i * 3 + 2]));
    }
    sphere.set(cP.set(cx, 0, cz), rad);
    const gMirror = share(boxM, inst);
    const lod = new THREE.LOD();
    lod.position.set(cx, 0, cz);
    lod.name = 'canalBlock';
    for (const [g, d] of [[share(full, inst), 0], [share(box, inst), LOD_FAR]]) {
      const m = new THREE.InstancedMesh(g, smat, cnt);
      if (d === 0) for (let j = 0; j < cnt; j++) m.setMatrixAt(j, S.m[idx[j]]);
      else m.instanceMatrix = lod.levels[0].object.instanceMatrix;
      m.position.set(-cx, 0, -cz);
      m.boundingSphere = sphere.clone();
      m.castShadow = true;
      m.receiveShadow = true;
      m.customDepthMaterial = sdepth;
      m.name = d === 0 ? 'canalStones' : 'canalFar';
      m.onBeforeRender = tick;
      lod.addLevel(m, d);
      addMirrorStandIn(m, gMirror);
    }
    lod.levels[0].object.instanceMatrix.needsUpdate = true;
    kit.group.add(lod);
  }

  // snow pillows on the copings and the treads
  const pil = [];
  for (let i = 0; i < n; i++) {
    const kind = S.vari[i * 4 + 3];
    if (kind !== K.COPE && kind !== K.STEP) continue;
    pil.push(i);
  }
  pm = new THREE.InstancedMesh(pillowGeometry(), pillowMaterial(), pil.length);
  const aPil = new Float32Array(pil.length * 4);
  const up = new THREE.Matrix4();
  pil.forEach((i, j) => {
    up.makeTranslation(0, S.size[i * 3 + 1] / 2, 0);
    pm.setMatrixAt(j, M.multiplyMatrices(S.m[i], up));
    aPil[j * 4] = S.size[i * 3]; aPil[j * 4 + 1] = S.size[i * 3 + 2]; aPil[j * 4 + 2] = S.vari[i * 4 + 2]; aPil[j * 4 + 3] = 0;
  });
  pm.geometry.setAttribute('aPil', new THREE.InstancedBufferAttribute(aPil, 4));
  pm.instanceMatrix.needsUpdate = true;
  pm.receiveShadow = true;
  pm.frustumCulled = false;
  pm.name = 'canalSnow';
  kit.group.add(pm);

  // iron mooring rings
  const rm = new THREE.InstancedMesh(new THREE.TorusGeometry(0.062, 0.009, 6, 20), ringMaterial(), rings.length);
  rings.forEach((m, i) => rm.setMatrixAt(i, m));
  rm.instanceMatrix.needsUpdate = true;
  rm.receiveShadow = true;
  rm.frustumCulled = false;
  rm.layers.set(LAYER_NOREFL);
  rm.name = 'canalRings';
  kit.group.add(rm);

  // what the drains pour in the rain
  dm = drainMesh(drains);
  dm.onBeforeRender = tick;
  kit.group.add(dm);

  // the lamp posts, all made now and shown as the town comes to them (postsFollow)
  for (const pc of postCand) {
    const q = bankPoint(pc.c, pc.s, pc.side, 0.42);
    if (Math.abs(q.x) > SITE - 4 || Math.abs(q.z) > SITE - 4) continue;
    postState.posts.push({ x: q.x, y: COPE_TOP, z: q.z, yaw: q.yaw, canal: pc.c, side: pc.side, s: pc.s, kind: pc.kind, seed: rp(), on: false, t0: -1e6 });
  }
  for (const p of postState.posts) {
    p.lamp = { pos: new THREE.Vector3(p.x, p.y + LANTERN_Y, p.z), kind: 'lamp', t: -1e6, hide: true };
    LAMPS.push(p.lamp);
  }
  markLampsDirty();
  {
    const N = postState.posts.length;
    const mp = new THREE.InstancedMesh(postGeometry(), postMaterial(), N);
    const lg = lanternGeometry();
    lg.setAttribute('aLan', new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2));
    const ml = new THREE.InstancedMesh(lg, lanternPaperMaterial(), N);
    mp.count = ml.count = 0;
    mp.castShadow = true; mp.receiveShadow = true;
    ml.castShadow = false; ml.receiveShadow = true;
    mp.frustumCulled = ml.frustumCulled = false;
    mp.name = 'lampPosts'; ml.name = 'postLanterns';
    mp.onBeforeRender = tick;
    postState.mPost = mp; postState.mLan = ml;
    kit.group.add(mp, ml);
  }

  // the weeds
  const tg = tuftGeometry();
  tg.setAttribute('aTuft', new THREE.InstancedBufferAttribute(new Float32Array(T.tuft), 4));
  const tm = new THREE.InstancedMesh(tg, tuftMaterial(), T.m.length);
  for (let i = 0; i < T.m.length; i++) tm.setMatrixAt(i, T.m[i]);
  tm.instanceMatrix.needsUpdate = true;
  tm.castShadow = false;
  tm.receiveShadow = true;
  tm.frustumCulled = false;
  tm.layers.set(LAYER_NOREFL);
  tm.name = 'canalWeeds';
  tm.onBeforeRender = tick;
  kit.group.add(tm);
  return { stones: n, walls, slabs, steps, moor, weeds: T.m.length, drains: drains.length / 8, rings: rings.length, snowPillows: pil.length, posts: postState.posts.length };
}
