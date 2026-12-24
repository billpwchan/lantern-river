// Where a piece would carry the light on. The flame passes between two lamps at most flame.REACH apart with no canal
// between them; this finds the plots where a new building's own lamps would stand that close to a dark house, best of
// all with a burning one in reach on the other side.
import { TYPES } from '../town/town.js';

// the lamps a building of this spec hangs, as the flame counts them (flame.js cluster), in its own frame
const memo = new Map();
function localNodes(type, spec, f) {
  const key = type + JSON.stringify(spec);
  let out = memo.get(key);
  if (out) return out;
  const L = TYPES[type].parts(spec, 1, f), pts = [];
  for (const p of L.parts) {
    if (p.lamp ? (p.lamp.kind ?? 'lantern') !== 'window' : p.pool === 'lantern' && !p.ownLamp) { const e = p.m.elements; pts.push([e[12], e[13], e[14]]); }
  }
  for (const l of L.lights || []) if (l.kind !== 'window') pts.push(l.c);
  out = [];
  for (const [x, y, z] of pts) if (!out.some((q) => Math.hypot(q[0] - x, q[2] - z) < 1.3 && Math.abs(q[1] - y) < 3.5)) out.push([x, y, z]);
  if (!out.length) out.push([0, 2.2, f.fp.hz + 0.4]);
  if (memo.size > 400) memo.clear();
  memo.set(key, out);
  return out;
}
function lampNodes(type, spec, f) {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return localNodes(type, spec, f).map(([x, , z]) => ({ x: f.x + x * c + z * s, z: f.z - x * s + z * c }));
}

export function createLinks({ town, flame }) {
  // the ids of these sites that a building with lamps at nodes would pass the light to
  const reached = (nodes, sites) => sites.filter((S) => S.nodes.some((b) => !b.post && nodes.some((a) => Math.hypot(a.x - b.x, a.z - b.z) < flame.REACH && !flame.crosses(a.x, a.z, b.x, b.z))));
  let cache = new Map(), cacheVer = '';
  // plots for a piece of this type and spec from which the light would reach one of the dark sites `to`, best first
  function spots(type, spec, { to, near = null, count = 5, ver = '' }) {
    if (!flame || !to.length) return [];
    if (ver !== cacheVer) { cache = new Map(); cacheVer = ver; }
    const key = type + JSON.stringify(spec) + to.join();
    let out = cache.get(key);
    if (!out) {
      const all = [...flame.sites.values()], dark = to.map((id) => flame.sites.get(id)).filter((S) => S && !S.lit), lit = all.filter((S) => S.lit);
      const seen = new Set(), found = [];
      for (const S of dark) {
        const R = Math.max(S.rec.fp.hx, S.rec.fp.hz) + flame.REACH + 6;
        for (let dz = -R; dz <= R; dz += 2) for (let dx = -R; dx <= R; dx += 2) {
          const f = town.offer(type, S.x + dx, S.z + dz, type === 'bridge' ? { ...spec } : spec, 0);
          if (!f?.ok) continue;
          const k = Math.round(f.x * 2) + ',' + Math.round(f.z * 2);
          if (seen.has(k)) continue;
          seen.add(k);
          const sp = type === 'bridge' ? { ...spec, hw: f.canal.hw } : spec;
          const nodes = lampNodes(type, sp, f), hit = reached(nodes, dark);
          if (!hit.length) continue;
          const from = reached(nodes, lit);
          let gap = Infinity;
          for (const L of lit) gap = Math.min(gap, Math.hypot(L.x - f.x, L.z - f.z));
          found.push({ x: f.x, z: f.z, yaw: f.yaw, fp: f.fp, f, snap: f, spec, to: hit.map((q) => q.id), from: from.map((q) => q.id), score: (from.length ? 30 : 0) + 4 * hit.length + (f.canal ? 8 : 0) - 0.2 * Math.min(gap, 200) });
        }
      }
      found.sort((a, b) => b.score - a.score);
      out = [];
      for (const c of found) if (out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 4)) out.push(c);
      cache.set(key, out);
    }
    if (near) {
      // among the plots that join burning lamps to dark ones, the nearest to the eye first
      // one that joins a burning lamp first, then one on the bank, where its door is seen from the water
      const k = (o) => (o.from.length ? 0 : 1e4) + (o.f.canal ? 0 : 400) + Math.hypot(o.x - near.x, o.z - near.z) - o.score;
      return [...out].sort((a, b) => k(a) - k(b)).slice(0, count);
    }
    return out.slice(0, count);
  }
  return { spots, reached: (rec, ids) => ids.filter((id) => flame?.passes(rec.id, id)) };
}
