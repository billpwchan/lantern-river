// Where a hull can float: the canals between their granite walls, narrowed by the stone steps (河埠头) and by a
// bridge's piers, and the lake inside its muddy shore. free(x, z) is the clearance in metres (negative: aground),
// normal() the way back to open water, and bridges are kept with their arch for the camera passing under them.
import { CANALS, nearestCanal, lakeDist, SITE } from '../land/site.js';
import { bridgeLayout } from '../town/bridge.js';
import { canalFlights } from '../town/house/corridors.js';

export const LIMIT = SITE - 20; // the rig keeps its target inside this square too
const FLIGHT_OUT = 1.1; // the steps stand this far out from the wall
const SHORE = 1.2; // the lake shelves: a hull grounds this far out from the waterline

export function sampleLine(c, s, off = 0, out = { x: 0, z: 0, tx: 1, tz: 0 }) {
  s = Math.max(0, Math.min(c.length - 1e-3, s));
  let lo = 0, hi = c.seg.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c.seg[m].s0 <= s) lo = m; else hi = m - 1; }
  const g = c.seg[lo];
  const t = (s - g.s0) / g.L;
  const tx = g.dx / g.L, tz = g.dz / g.L;
  out.x = g.ax + g.dx * t - tz * off; out.z = g.az + g.dz * t + tx * off; out.tx = tx; out.tz = tz;
  return out;
}

export function createWaterway({ town, kit }) {
  const byId = Object.fromEntries(CANALS.map((c) => [c.id, c]));
  const h1 = { d: 0 }, h2 = { d: 0 };
  let flights = null;
  const bridgeCache = new WeakMap();
  // every bridge on the water, with its arch: { x, z, tx, tz (along the canal), canal, s, half (along), R, cy, crown }
  const bridges = [];
  // what else stands in the water (the 水上戏台, a yard's log raft): oriented boxes { x, z, c, s, hx, hz }
  const blocks = [];
  let seen = 0;
  function syncBridges() {
    const B = town.buildings;
    if (B.length === seen) return;
    bridges.length = 0;
    blocks.length = 0;
    for (const b of B) {
      if (b.type === 'stage' && b.fp) blocks.push({ x: b.x, z: b.z, c: Math.cos(b.yaw), s: Math.sin(b.yaw), hx: b.fp.hx + 0.15, hz: b.fp.hz + 0.15 });
      // a timber yard's log raft along the wall
      const rf = b.parts?.raft;
      if (rf) { const c = Math.cos(b.yaw), sn = Math.sin(b.yaw), lx = (rf.x0 + rf.x1) / 2, lz = (rf.z0 + rf.z1) / 2; blocks.push({ x: b.x + lx * c + lz * sn, z: b.z - lx * sn + lz * c, c, s: sn, hx: (rf.x1 - rf.x0) / 2 + 0.2, hz: (rf.z1 - rf.z0) / 2 + 0.1 }); }
      if (b.type !== 'bridge') continue;
      let e = bridgeCache.get(b);
      if (!e) {
        const L = bridgeLayout(b.spec);
        const h = nearestCanal(b.x, b.z, { d: 0 }, null, 1e9);
        e = { rec: b, x: h.px, z: h.pz, tx: h.tx, tz: h.tz, canal: h.canal, s: h.s, half: b.spec.width / 2 + 0.45, R: L.R, cy: L.cy, crown: L.cy + L.R };
        bridgeCache.set(b, e);
      }
      bridges.push(e);
      // a 石板平桥 stands on stone piers in the water at ±0.46·hw across the canal, each a row of columns along the deck
      if (b.spec.tier === 1) {
        const c = Math.cos(b.yaw), sn = Math.sin(b.yaw);
        for (const sg of [-1, 1]) {
          const pz = sg * 0.46 * e.canal.hw;
          blocks.push({ x: b.x + pz * sn, z: b.z + pz * c, c, s: sn, hx: b.spec.width / 2 + 0.15, hz: 0.17 + 0.15 });
        }
      }
    }
    seen = B.length;
  }

  // clearance across one canal at (x, z), given its nearest-line hit
  function canalFree(h) {
    const c = h.canal;
    let f = c.hw - h.d;
    if (!flights) flights = canalFlights(kit);
    for (const g of flights) if (g.canal === c.id && g.sgn === h.side && h.s > g.s0 - 1.2 && h.s < g.s1 + 1.2) { f = Math.min(f, c.hw - FLIGHT_OUT - h.d); break; }
    for (const b of bridges) if (b.canal === c && Math.abs(h.s - b.s) < b.half) f = Math.min(f, b.R - 0.1 - h.d);
    return f;
  }

  function free(x, z) {
    syncBridges();
    let f = -1e3;
    const a = nearestCanal(x, z, h1, null, 14);
    if (a.canal) {
      f = canalFree(a);
      const b = nearestCanal(x, z, h2, a.canal, 14);
      if (b.canal) f = Math.max(f, canalFree(b));
    }
    f = Math.max(f, -lakeDist(x, z) - SHORE);
    for (const k of blocks) {
      const dx = x - k.x, dz = z - k.z;
      const qx = Math.abs(dx * k.c - dz * k.s) - k.hx, qz = Math.abs(dx * k.s + dz * k.c) - k.hz;
      const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
      if (d < f) f = d;
    }
    return Math.min(f, LIMIT - Math.max(Math.abs(x), Math.abs(z)));
  }

  // unit vector toward open water (the clearance's gradient), into out {x, z}
  function normal(x, z, out) {
    const e = 0.2;
    const gx = free(x + e, z) - free(x - e, z), gz = free(x, z + e) - free(x, z - e);
    const L = Math.hypot(gx, gz);
    if (L < 1e-6) { out.x = 0; out.z = 0; return out; }
    out.x = gx / L; out.z = gz / L;
    return out;
  }

  // the highest the eye may be at (x, z) to pass under any bridge there (Infinity clear of them), and how far
  // across it may stand from the canal's line (Infinity likewise)
  function headroom(x, z, out) {
    syncBridges();
    out.y = Infinity; out.lat = Infinity;
    for (const b of bridges) {
      const dx = x - b.x, dz = z - b.z;
      const along = Math.abs(dx * b.tx + dz * b.tz);
      if (along > b.half + 1.6) continue;
      const lat = Math.abs(dx * b.tz - dz * b.tx);
      const k = Math.min(1, (b.half + 1.6 - along) / 1.2);
      const under = lat < b.R - 0.2 ? b.cy + Math.sqrt(b.R * b.R - lat * lat) : b.cy;
      out.y = Math.min(out.y, under + (1 - k) * 20);
      out.lat = Math.min(out.lat, b.R - 0.5 + (1 - k) * 20);
    }
    return out;
  }

  // a point in open water near (x, z): along the nearest canal's line toward the middle, or into the lake
  function nearestWater(x, z, need = 1.5) {
    if (free(x, z) >= need) return { x, z };
    const h = nearestCanal(x, z, { d: 0 }, null, 1e9);
    if (h.canal) {
      const p = sampleLine(h.canal, h.s, h.side * Math.min(h.d, Math.max(0, h.canal.hw - need - 1.2)));
      if (free(p.x, p.z) >= need) return { x: p.x, z: p.z };
      return { x: h.px, z: h.pz };
    }
    return null;
  }

  return { free, normal, headroom, nearestWater, bridges, syncBridges, byId };
}
