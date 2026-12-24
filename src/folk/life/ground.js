// Where feet can go: the lanes as continuous runs along the water, and a few small sums everyone uses.
import * as THREE from 'three';
import { CANALS, nearestCanal, lakeDist, SITE, LANE_W, LAND_Y } from '../../land/site.js';

export const UP = new THREE.Vector3(0, 1, 0);
export const LANE_Y = LAND_Y + 0.04; // top of the lane slabs
export const TAU = Math.PI * 2;
export const hash1 = (x) => { const v = Math.sin(x * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };

// ------------------------------------------------------------------ where people can walk: continuous lane runs
export const LANE_OFF = 1.7;
export function laneRuns() {
  const runs = [];
  const hit = { d: 0 };
  for (const c of CANALS) {
    for (const side of [-1, 1]) {
      let start = null;
      for (let s = 0; s <= c.length; s += 1) {
        const p = sampleLine(c, s, side * (c.hw + LANE_OFF));
        let ok = Math.abs(p.x) < SITE - 4 && Math.abs(p.z) < SITE - 4 && lakeDist(p.x, p.z) > 3;
        if (ok) { const o = nearestCanal(p.x, p.z, hit, c, 14); if (o.canal && o.d - o.canal.hw < LANE_W + 0.3) ok = false; }
        if (ok && start === null) start = s;
        if ((!ok || s + 1 > c.length) && start !== null) { if (s - start > 12) runs.push({ c, side, s0: start + 1, s1: s - 1 }); start = null; }
      }
    }
  }
  return runs;
}

const _t = { x: 0, z: 0, tx: 1, tz: 0 };
export function sampleLine(c, s, off = 0, out = _t) {
  s = Math.max(0, Math.min(c.length - 1e-3, s));
  let lo = 0, hi = c.seg.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c.seg[m].s0 <= s) lo = m; else hi = m - 1; }
  const g = c.seg[lo];
  const t = (s - g.s0) / g.L;
  const tx = g.dx / g.L, tz = g.dz / g.L;
  out.x = g.ax + g.dx * t - tz * off; out.z = g.az + g.dz * t + tx * off; out.tx = tx; out.tz = tz;
  return out;
}
