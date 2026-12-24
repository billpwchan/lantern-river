// Lanterns hung in the trees along the water.
import * as THREE from 'three';
import { LAMPS, markLampsDirty } from '../../engine/uniforms.js';
import { V, rngf } from './species.js';
import { seen } from './sight.js';

export const edgeAt = (c, s, side, off) => {
  const seg = c.seg.find((q) => s >= q.s0 && s < q.s0 + q.L) ?? c.seg[c.seg.length - 1];
  const t = Math.min(1.2, (s - seg.s0) / seg.L);
  const tx = seg.dx / seg.L, tz = seg.dz / seg.L;
  return { x: seg.ax + seg.dx * t - tz * side * off, z: seg.az + seg.dz * t + tx * side * off };
};

// 8f. lanterns in a tree for the night: in the one standing over the pavilion, and in a tree by each of two teahouses
// that the views see best, hung from the outer, lower limbs on the side the building faces. Not in a willow: its
// curtain hides them. Houses' lantern pool draws them, glow and sway included, and each is a lamp for light's grid
export function hangTreeLanterns(trees, site, town) {
  const pool = trees.kit?.pools?.lantern;
  if (!pool) return 0;
  const R = rngf(613);
  const crowns = trees.list.filter((t) => !t.gone && t.e.v.wood && t.e.v.height * t.scale > 3.4 && !['ivy', 'wisteria', 'bamboo', 'pergola', 'willow'].includes(t.species));
  const nearest = (b, r) => {
    let best = null, bd = r;
    for (const t of crowns) { const d = Math.hypot(t.x - b.x, t.z - b.z) - b.fp.hx * 0.5; if (d < bd && !t.lanterns) { bd = d; best = t; } }
    return best ? { t: best, d: bd } : null;
  };
  const jobs = [];
  for (const b of town.buildings) if (b.type === 'pavilion') { const n = nearest(b, 14); if (n) jobs.push([n.t, b, 4]); }
  const teas = [];
  for (const b of town.buildings) {
    if (b.type !== 'house' || (b.spec?.sign !== 0 && b.spec?.sign !== 7)) continue;
    for (const t of crowns) {
      const d = Math.hypot(t.x - b.x, t.z - b.z) - b.fp.hx * 0.5;
      if (d > 11 || t.lanterns) continue;
      const H = t.e.v.height * t.scale;
      teas.push({ b, t, e: Math.max(seen(town, 0, t.x, t.y, t.z, H), seen(town, 1, t.x, t.y, t.z, H)) - d * 0.03 });
    }
  }
  teas.sort((p, q) => q.e - p.e);
  const used = new Set();
  for (const q of teas) {
    if (jobs.length >= 3 || used.has(q.b) || used.has(q.t)) continue;
    used.add(q.b); used.add(q.t);
    jobs.push([q.t, q.b, 3]);
  }
  let count = 0;
  for (const [t, b, n] of jobs) count += hangIn(trees, site, pool, t, b, n, R);
  pool.commit();
  if (count) markLampsDirty();
  return count;
}
function hangIn(trees, site, pool, t, b, n, R) {
  const v = t.e.v, P = v.wood.attributes.position.array, H = v.height, r0 = v.radius;
  const dx = b.x - t.x, dz = b.z - t.z, dl = Math.hypot(dx, dz) || 1;
  const c = [], p = V();
  for (let i = 0; i < P.length; i += 9) {
    const x = P[i], y = P[i + 1], z = P[i + 2], rad = Math.hypot(x, z);
    // out at the skirt of the crown, where a lantern hangs free below the leaves rather than buried in them
    if (y < 0.34 * H || y > 0.7 * H || rad < 0.5 * r0 || rad > 1.0 * r0) continue;
    p.set(x, y, z).applyMatrix4(t.m);
    const face = ((p.x - t.x) * dx + (p.z - t.z) * dz) / (Math.hypot(p.x - t.x, p.z - t.z) * dl || 1);
    // the tassel above the grass and the heads of anyone passing at the crown's edge
    if (p.y - 0.75 < site.heightAt(p.x, p.z) + 1.25) continue;
    c.push({ x: p.x, y: p.y, z: p.z, e: face + 0.35 * R() });
  }
  c.sort((a, q) => q.e - a.e);
  const got = [];
  for (const q of c) {
    if (got.length >= n) break;
    if (got.some((g) => Math.hypot(g.x - q.x, g.z - q.z) < 1.1 && Math.abs(g.y - q.y) < 0.9)) continue;
    got.push(q);
  }
  const m = new THREE.Matrix4(), id = new THREE.Quaternion();
  t.lanterns = { ids: [], lamps: [], pool };
  for (const g of got) {
    const sx = 0.32 + 0.05 * R(), sy = sx * 1.18;
    m.compose(V(g.x, g.y - 0.62 * sy, g.z), id, V(sx, sy, sx));
    t.lanterns.ids.push(pool.add(m, [-1e6, 1, 0, 3], [R() < 0.25 ? 9 : 0, 1, R() * 0.3, R()]));
    // dim: the leaves round it are close enough to blow out at a house lantern's strength
    const lamp = { pos: V(g.x, g.y - 0.62 * sy, g.z), kind: 'lantern', t: -1e6, power: 0.4 };
    LAMPS.push(lamp);
    t.lanterns.lamps.push(lamp);
  }
  return got.length;
}
// a tree that goes takes its lanterns with it
export function dropLanterns(t) {
  const L = t.lanterns;
  if (!L) return;
  for (const i of L.ids) L.pool.free(i);
  L.pool.commit();
  const gone = new Set(L.lamps);
  for (let i = LAMPS.length - 1; i >= 0; i--) if (gone.has(LAMPS[i])) LAMPS.splice(i, 1);
  markLampsDirty();
  t.lanterns = null;
}
