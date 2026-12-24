// Where trees stand: landmarks first, then gardens, the autumn trees and the banks, never between a lit shop front and
// the eyes across the water.
import { breathe, due } from '../../engine/breathe.js';
import { inPaddy } from '../fields.js';
import { hillForest } from '../hills.js';
import { V, smooth, rngf, footAt } from './species.js';
import { edgeAt, hangTreeLanterns } from './lanterns.js';
import { GAP_FLOWERS, plantIvy, plantWisteria } from './climbers.js';
import { VIEWS, seen, viewScore } from './sight.js';

// 8e. lotus where the eye goes: a bed under the pavilion, out from the canal wall it overlooks, and patches along
// quiet stretches and bends the landing and street views see; never in the centre third of a canal, where boats go,
// nor where houses front the water (boats moor there), nor at steps, mooring stones, bridges or the landing
function plantLotus(trees, site, blocked, town) {
  const { CANALS, nearestCanal, heightAt, lakeDist, LANE_W } = site;
  const water = trees.water, scene = trees.group.parent, hit = { d: 0 };
  const out = [];
  const bridges = town.buildings.filter((b) => b.type === 'bridge');
  const nearBridge = (x, z, r) => bridges.some((b) => Math.hypot(b.x - x, b.z - z) < r + (b.spec?.hw ?? 7));
  const taken = [];
  for (const b of town.buildings) {
    if (b.type !== 'pavilion') continue;
    const h = nearestCanal(b.x, b.z, hit);
    if (!h.canal || h.d - h.canal.hw > LANE_W + 12) continue;
    const c = h.canal, len = 19;
    // a pond's worth, so it may close round the pavilion's own steps and the stones a boat ties to, leaving each a gap
    const n = water.bed(site, blocked, scene, { c, side: h.side, s0: Math.max(4, h.s - len), s1: Math.min(c.length - 4, h.s + len), w0: c.hw * 0.45, w1: c.hw * 0.64, flowers: 0.34, home: false, keep: [2.0, 3.2], step: 0.4 });
    taken.push({ c, s: h.s, side: h.side, r: len + 8 });
    out.push(['pavilion', Math.round(b.x), Math.round(b.z), n]);
  }
  // quiet stretches: no house within reach of the bank, scored by how much of them the two views see, bends first
  const cands = [];
  for (const c of CANALS) {
    if (c.hw < 2.5) continue;
    for (const side of [-1, 1])
      for (let s = 12; s < c.length - 12; s += 3) {
        const p = edgeAt(c, s, side, c.hw - 1.4), home = edgeAt(c, s, side, c.hw + LANE_W + 4);
        if (lakeDist(p.x, p.z) < 8 || Math.hypot(p.x + 5, p.z + 12) < 32 || nearBridge(p.x, p.z, 10)) continue;
        if (blocked(home.x, home.z, 7) || heightAt(home.x, home.z) < 0.3) continue;
        if (nearestCanal(p.x, p.z, hit).canal !== c) continue;
        if (water.plants.some((q) => !q.gone && q.kind === 'pad' && Math.abs(q.x - p.x) < 6 && Math.abs(q.z - p.z) < 6)) continue;
        // the wide view looks down on all of the town's water within ~110 m of the landing
        const v = Math.max(seen(town, 0, p.x, 0, p.z, 0.6) * (1 - smooth(VIEWS[0].position.distanceTo(V(p.x, 0, p.z)), 70, 130)), seen(town, 1, p.x, 0, p.z, 0.6) * smooth(VIEWS[1].position.distanceTo(V(p.x, 0, p.z)), 8, 14), 0.4 * (1 - smooth(Math.hypot(p.x + 5, p.z + 4), 90, 130)));
        if (v < 0.3) continue;
        // a bend's inside: the wall turns towards this side
        const a = edgeAt(c, s - 6, 0, 0), b2 = edgeAt(c, s + 6, 0, 0), m = edgeAt(c, s, 0, 0);
        const bend = side * ((b2.x - m.x) * (m.z - a.z) - (b2.z - m.z) * (m.x - a.x)) / 36;
        cands.push({ c, side, s, v: v + 3 * Math.max(0, bend) });
      }
  }
  cands.sort((p, q) => q.v - p.v);
  for (const k of cands) {
    if (out.length >= 6) break;
    if (taken.some((t) => t.c === k.c && Math.abs(t.s - k.s) < t.r + 10)) continue;
    const len = 6 + 4 * Math.min(1, k.v);
    const n = water.bed(site, blocked, scene, { c: k.c, side: k.side, s0: k.s - len, s1: k.s + len, w0: k.c.hw * 0.3, w1: k.c.hw * 0.5, flowers: 0.3 });
    taken.push({ c: k.c, s: k.s, side: k.side, r: len });
    if (n) out.push([k.c.id, Math.round(k.s), k.side, n]);
  }
  return out;
}


// 8. where the eye goes, once the town stands: plum by the pagoda, the pavilion and the ends of the stone bridges,
// osmanthus by the pavilion and in a few back yards near the landing; under every osmanthus the flowers it drops
async function plantLandmarks(trees, site, blocked, town) {
  const { heightAt, nearestCanal, lakeDist, LANE_W } = site;
  const R = rngf(91);
  const hit = { d: 0 };
  const free = (x, z, r) => {
    if (blocked(x, z, r) || heightAt(x, z) < 0.6 || lakeDist(x, z) < 2.5) return false;
    // off the lane, where people walk
    const o = nearestCanal(x, z, hit);
    if (o.canal && o.d - o.canal.hw < LANE_W + 0.4 + r * 0.5) return false;
    return !trees.list.some((t) => !t.gone && (t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + r * 0.9) ** 2);
  };
  // a free spot within r0..r1 of (cx, cz): near `want`, and standing clear of the other trees where it can
  const spot = (cx, cz, r0, r1, want, r) => {
    let best = null, bd = 1e9;
    for (let d = r0; d <= r1; d += 0.6)
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (!free(x, z, r)) continue;
        let clr = 4;
        for (const t of trees.list) if (!t.gone) clr = Math.min(clr, Math.hypot(t.x - x, t.z - z) - t.r - r);
        const e = Math.hypot(x - want.x, z - want.z) - 1.2 * clr;
        if (e < bd) { bd = e; best = { x, z }; }
      }
    return best;
  };
  // plum variants 0, 1 are red, 2, 3 pale
  const put = (sp, p, s, v = null) => p && trees.add(sp, p.x, heightAt(p.x, p.z), p.z, R() * 6.28, s, v);
  const towardTown = (b, k) => { const d = Math.hypot(b.x, b.z) || 1; return { x: b.x - (b.x / d) * k, z: b.z - (b.z / d) * k }; };
  for (const b of town.buildings) {
    if (b.type === 'pagoda') {
      // a pair on its side toward the town, either hand of the way in
      const w = towardTown(b, b.fp.hx + 4), d = Math.hypot(w.x - b.x, w.z - b.z);
      for (const sg of [-1, 1]) {
        const want = { x: w.x + (-(w.z - b.z) / d) * sg * 4.5, z: w.z + ((w.x - b.x) / d) * sg * 4.5 };
        put('plum', spot(b.x, b.z, b.fp.hx + 2.2, b.fp.hx + 8, want, 2.0), 1.2 + 0.2 * R(), sg > 0 ? 0 : 2);
      }
    } else if (b.type === 'pavilion') {
      // a red plum at its side away from the town, framing it from the water; the osmanthus behind it
      const o = nearestCanal(b.x, b.z, hit), nx = (b.x - o.px) / (o.d || 1), nz = (b.z - o.pz) / (o.d || 1);
      const sg = -nz * b.x + nx * b.z > 0 ? 1 : -1, k = b.fp.hx + 3;
      put('plum', spot(b.x, b.z, b.fp.hx + 1.8, b.fp.hx + 7, { x: b.x - nz * sg * k, z: b.z + nx * sg * k }, 2.0), 1.3 + 0.1 * R(), 0);
      put('osmanthus', spot(b.x, b.z, b.fp.hx + 2.4, b.fp.hx + 9, { x: b.x + nx * (k + 1) + nz * sg * 2, z: b.z + nz * (k + 1) - nx * sg * 2 }, 2.2), 1.05 + 0.15 * R());
    } else if (b.type === 'bridge') {
      // at each end, to one side of the foot of the steps
      const ax = Math.sin(b.yaw), az = Math.cos(b.yaw);
      for (const e of [-1, 1]) {
        const ex = b.x + ax * e * (b.fp.hz + 1), ez = b.z + az * e * (b.fp.hz + 1), sg = R() < 0.5 ? -1 : 1;
        const want = { x: ex + az * sg * (b.fp.hx + 3), z: ez - ax * sg * (b.fp.hx + 3) };
        // a small tree already at the foot of the steps gives way: that is where the eye lands
        let old = null;
        for (const t of trees.list)
          if (!t.gone && (t.species === 'osmanthus' || t.species === 'peach') && Math.hypot(t.x - ex, t.z - ez) < (old ? Math.hypot(old.x - ex, old.z - ez) : 8)) old = t;
        if (old) trees.clear((x, z) => x === old.x && z === old.z);
        put('plum', old ? { x: old.x, z: old.z } : spot(ex, ez, 2.5, 10, want, 2.0), 1.2 + 0.15 * R(), e > 0 ? 1 : 0);
      }
    }
  }
  // back yards: every third house of the fifteen nearest the landing
  const houses = town.buildings.filter((b) => b.type === 'house').sort((p, q) => Math.hypot(p.x + 8, p.z + 6) - Math.hypot(q.x + 8, q.z + 6)).slice(0, 15);
  houses.forEach((b, i) => {
    if (i % 3 !== 1) return;
    const sx = Math.sin(b.yaw), cz = Math.cos(b.yaw), lat = (R() - 0.5) * b.fp.hx;
    const bx = b.x - sx * (b.fp.hz + 3) + cz * lat, bz = b.z - cz * (b.fp.hz + 3) - sx * lat;
    const sp = i === 7 ? 'plum' : 'osmanthus', s = i === 7 ? 1.15 : 0.95 + 0.2 * R();
    let p = spot(bx, bz, 0, 4, { x: bx, z: bz }, 1.9);
    if (!p) {
      // the yard is bamboo: one clump gives way
      const bam = trees.list.find((t) => !t.gone && t.species === 'bamboo' && Math.hypot(t.x - bx, t.z - bz) < 6);
      if (bam) { trees.clear((x, z) => x === bam.x && z === bam.z); p = { x: bam.x, z: bam.z }; }
    }
    put(sp, p, s, sp === 'plum' ? 3 : null);
  });
  if (due()) await breathe();
  const gardens = await plantGardens(trees, site, town, free, spot, put, R);
  if (due()) await breathe();
  plantAutumn(trees, site, town, free, spot, put, R);
  if (due()) await breathe();
  const vined = plantWisteria(trees, site, blocked, town, R);
  if (due()) await breathe();
  plantIvy(trees, site, blocked, town, R, vined);
  if (due()) await breathe();
  const beds = plantLotus(trees, site, blocked, town);
  // nothing but rice stands in a paddy's water
  for (const t of trees.list.filter((t) => !t.gone && !t.slot && !['willow', 'camphor', 'ivy', 'wisteria', 'pergola'].includes(t.species) && inPaddy(t.x, t.z))) trees.remove(t);
  if (due()) await breathe();
  const lit = hangTreeLanterns(trees, site, town);
  for (const t of trees.list) {
    if (t.gone) continue;
    if (t.species === 'osmanthus') trees.water.fallen(t, t.r * 0.9, heightAt);
    if (t.species === 'ginkgo' || t.species === 'tallow') trees.water.fallen(t, t.r * 1.05, heightAt, t.species);
    if (t.species === 'maple') trees.water.fallen(t, t.r * 0.95, heightAt, 'tallow');
  }
  if (typeof console !== 'undefined') {
    const n = (sp) => trees.list.filter((t) => !t.gone && t.species === sp).length;
    console.log('[trees] landmarks', n('plum'), 'plum,', n('osmanthus'), 'osmanthus,', n('tallow'), 'tallow,', n('ginkgo'), 'ginkgo,', n('ivy'), 'ivy,', n('wisteria'), 'wisteria,', JSON.stringify(gardens), 'lotus beds', JSON.stringify(beds), 'tree lanterns', lit);
  }
}

// 8b. the garden trees, each where the eye finds it against the white walls and dark roofs: magnolia (玉兰) and
// crabapple (海棠) foaming over the yards in spring, pomegranate (石榴) flowering scarlet in summer, Japanese maple
// (鸡爪槭) turning by the pavilion and the bridges in autumn, and a stand of bamboo (竹) at the edge of the old town
async function plantGardens(trees, site, town, free, spot, put, R) {
  const { heightAt } = site;
  // every open spot within reach of the houses, in sight of the views; yards are the ground behind a house
  const cands = [];
  const houses = town.buildings.filter((b) => b.type === 'house');
  for (let z = -60; z <= 40; z += 1.5)
    for (let x = -70; x <= 60; x += 1.5) {
      let dh = 1e9, yard = 0;
      for (const b of houses) {
        const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), sn = Math.sin(b.yaw);
        const lx = Math.abs(dx * c - dz * sn) - b.fp.hx, lz = dx * sn + dz * c;
        const d = Math.max(lx, Math.abs(lz) - b.fp.hz, 0);
        if (d < dh) { dh = d; yard = lz < 0 && lx < 0 ? 1 : 0; }
      }
      if (dh > 9) continue;
      cands.push({ x: x + (R() - 0.5) * 0.8, z: z + (R() - 0.5) * 0.8, yard });
    }
  const taken = [];
  const pick = async (sp, n, r, h, s0, s1, apart, filt = () => true, vMin = 0.3) => {
    const sc = [];
    for (const p of cands) {
      if (due()) await breathe();
      if (!filt(p) || !free(p.x, p.z, r)) continue;
      const v = viewScore(town, heightAt, p, h);
      if (v > vMin) sc.push({ ...p, v: v + 0.25 * R() });
    }
    sc.sort((a, b) => b.v - a.v);
    let k = 0;
    for (const p of sc) {
      if (k >= n) break;
      if (taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < apart) || !free(p.x, p.z, r)) continue;
      taken.push(p);
      put(sp, p, s0 + (s1 - s0) * R(), k);
      k++;
    }
    return k;
  };
  const got = {};
  // a wisteria pergola or two over a yard or a corner of open ground the views look into
  got.pergola = await pick('pergola', 2, 2.8, 3.2, 1.0, 1.0, 16, undefined, 0.15);
  got.magnolia = await pick('magnolia', 3, 2.2, 8, 1.0, 1.2, 12);
  got.crab = await pick('crab', 4, 1.9, 6, 1.0, 1.15, 8, undefined, 0.12);
  got.pomegranate = await pick('pomegranate', 3, 1.6, 5, 0.95, 1.1, 8, undefined, 0.12);
  // maples by the pavilion and at the bridges' feet, then wherever else the eye goes
  for (const b of town.buildings) {
    if (b.type !== 'pavilion' && b.type !== 'bridge') continue;
    const r0 = b.type === 'bridge' ? b.fp.hz * 0.7 : b.fp.hx + 2.2;
    const p = spot(b.x, b.z, r0, r0 + 7, { x: b.x + 6, z: b.z + 6 }, 2.6);
    if (p) { put('maple', p, 1.0 + 0.2 * R(), b.type === 'pavilion' ? 0 : 1); taken.push(p); }
  }
  got.maple = await pick('maple', 3, 2.6, 6, 0.95, 1.15, 10, undefined, 0.12);
  // a stand of bamboo, five or six clumps close together, in the best open yard left
  const sc = cands.filter((p) => p.yard && free(p.x, p.z, 3.5)).map((p) => ({ ...p, v: viewScore(town, heightAt, p, 8) + 0.2 * R() })).sort((a, b) => b.v - a.v);
  const at = sc.find((p) => !taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 8));
  got.bamboo = 0;
  if (at)
    for (let k = 0; k < 9 && got.bamboo < 6; k++) {
      const a = k * 2.4 + R(), d = k ? 2.2 + R() * 1.6 : 0, p = { x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d };
      if (!free(p.x, p.z, 1.2) && k) continue;
      put('bamboo', p, 0.95 + 0.3 * R());
      got.bamboo++;
    }
  return got;
}

// 9. autumn's colour where the eye goes: Chinese tallow (乌桕) on the canal banks and at the field edges in sight of
// the landing and the street, ginkgo (银杏) by the pavilion and in a back yard, standing over the roofs
function plantAutumn(trees, site, town, free, spot, put, R) {
  const { CANALS, nearestCanal, heightAt, LANE_W } = site;
  const hit = { d: 0 };
  const cands = [];
  // banks out of town and the edges of the open ground, in sight of either view
  for (const c of CANALS)
    for (const side of [-1, 1])
      for (let s = 2; s < c.length; s += 2.5) {
        const seg = c.seg.find((g) => s >= g.s0 && s < g.s0 + g.L) ?? c.seg[c.seg.length - 1];
        const t = (s - seg.s0) / seg.L, tx = seg.dx / seg.L, tz = seg.dz / seg.L;
        for (const off of [LANE_W + 1.5, LANE_W + 4, LANE_W + 8]) {
          const x = seg.ax + seg.dx * t - tz * side * (c.hw + off), z = seg.az + seg.dz * t + tx * side * (c.hw + off);
          if (Math.abs(x) > 150 || Math.abs(z) > 150 || nearestCanal(x, z, hit).canal !== c) continue;
          cands.push({ x, z });
        }
      }
  // and the open ground round the town
  for (let z = -120; z <= 120; z += 6)
    for (let x = -120; x <= 120; x += 6) {
      const o = nearestCanal(x, z, hit);
      if (o.d - o.canal.hw > 14 && o.d - o.canal.hw < 40) cands.push({ x: x + (R() - 0.5) * 4, z: z + (R() - 0.5) * 4 });
    }
  const score = (p, h) => viewScore(town, heightAt, p, h);
  const scored = [];
  for (const p of cands) {
    if (!free(p.x, p.z, 2.0)) continue;
    const v = score(p, 7);
    if (v >= 0.3) scored.push({ ...p, v: v + 0.3 * R() });
  }
  scored.sort((a, b) => b.v - a.v);
  const took = [];
  for (const p of scored) {
    if (took.length >= 6) break;
    if (took.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 14) || !free(p.x, p.z, 2.0)) continue;
    took.push(p);
    put('tallow', p, 1.15 + 0.25 * R(), took.length);
  }
  // ginkgo: by the pavilion, where the opening view sees it best, and in the back yard the view sees best
  for (const b of town.buildings) {
    if (b.type !== 'pavilion') continue;
    let best = null, bv = 0;
    for (let d = b.fp.hx + 3; d < b.fp.hx + 12; d += 1)
      for (let k = 0; k < 24; k++) {
        const p = { x: b.x + Math.cos(k * 0.2618) * d, z: b.z + Math.sin(k * 0.2618) * d };
        if (!free(p.x, p.z, 3)) continue;
        const v = score(p, 10) - d * 0.01;
        if (v > bv) { bv = v; best = p; }
      }
    // out of sight from both, it still stands by the pavilion
    put('ginkgo', best ?? spot(b.x, b.z, b.fp.hx + 3, b.fp.hx + 10, b, 3), 1.0 + 0.1 * R(), 0);
  }
  let best = null, bv = 0, bam = null;
  for (const b of town.buildings) {
    if (b.type !== 'house') continue;
    const sx = Math.sin(b.yaw), cz = Math.cos(b.yaw);
    for (const lat of [-0.4, 0, 0.4]) {
      const p = { x: b.x - sx * (b.fp.hz + 3.5) + cz * lat * b.fp.hx, z: b.z - cz * (b.fp.hz + 3.5) - sx * lat * b.fp.hx };
      // a bamboo clump in the yard gives way
      const old = trees.list.find((t) => !t.gone && t.species === 'bamboo' && Math.hypot(t.x - p.x, t.z - p.z) < 3);
      if (!old && !free(p.x, p.z, 3)) continue;
      const v = score(old ?? p, 11);
      if (v > bv) { bv = v; best = old ? { x: old.x, z: old.z } : p; bam = old; }
    }
  }
  if (best && bv > 0.6) {
    if (bam) trees.clear((x, z) => x === bam.x && z === bam.z);
    put('ginkgo', best, 1.05, 1);
  }
}

// ------------------------------------------------------------------ the wooded hills (hills.js)
// the ground as drawn: the terrain grid is coarse out on the hills, so trees stand on its facets, not on heightAt
function groundSampler(site, scene) {
  const t = scene && scene.getObjectByName('terrain');
  const P = t && t.geometry && t.geometry.attributes.position;
  const nx = P ? Math.round(Math.sqrt(P.count)) : 0;
  if (!P || nx * nx !== P.count) return site.heightAt;
  const xs = new Float64Array(nx), zs = new Float64Array(nx);
  for (let i = 0; i < nx; i++) { xs[i] = P.getX(i); zs[i] = P.getZ(i * nx); }
  const find = (a, v) => {
    let lo = 0, hi = nx - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; }
    return lo;
  };
  const oy = t.position.y;
  return (x, z) => {
    const i = find(xs, x), j = find(zs, z);
    const u = Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i]))), v = Math.min(1, Math.max(0, (z - zs[j]) / (zs[j + 1] - zs[j])));
    const a = P.getY(j * nx + i), b = P.getY(j * nx + i + 1), c = P.getY((j + 1) * nx + i), d = P.getY((j + 1) * nx + i + 1);
    // the grid's quads are split along (i+1, j)-(i, j+1)
    return oy + (u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d));
  };
}

// ------------------------------------------------------------------ where trees stand when you arrive
// Willows in irregular groups along the canal walls leaning over the water, the odd peach among them (桃红柳绿);
// camphors near the town, at field corners and out across the plain; bamboo behind the houses, osmanthus beside them.
// `blocked(x, z, r)` says whether a building already stands there.
export async function plantSite(trees, site, blocked, buildings = []) {
  const { CANALS, nearestCanal, heightAt, lakeDist, SITE, vnoise, LAKE } = site;
  trees.site = site; trees.blocked = blocked;
  const R = rngf(77);
  const hit = { d: 0 };
  const placed = [];
  const room = (x, z, r) => !placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2);
  const plant = (sp, x, z, yaw, s, r, form = '') => { trees.add(sp, x, footAt(site, x, z), z, yaw, s, null, form); placed.push({ x, z, r: r * s }); };
  const bank = (c, s, side, off) => {
    const seg = c.seg.find((g) => s >= g.s0 && s < g.s0 + g.L) ?? c.seg[c.seg.length - 1];
    const t = (s - seg.s0) / seg.L;
    const tx = seg.dx / seg.L, tz = seg.dz / seg.L;
    const nx = -tz * side, nz = tx * side;
    return { x: seg.ax + seg.dx * t + nx * off, z: seg.az + seg.dz * t + nz * off, nx, nz };
  };
  const onBank = (x, z, c) => {
    if (Math.abs(x) > SITE + 60 || Math.abs(z) > SITE + 60) return false;
    const o = nearestCanal(x, z, hit, c, 14);
    if (o.canal && o.d - o.canal.hw < 5) return false;
    return lakeDist(x, z) > 6;
  };
  // a house stands across the lane here
  const fronted = (c, s, side) => { const b = bank(c, s, side, c.hw + 6); return blocked(b.x, b.z, 0.3); };

  // 1. canal banks, away from the houses (the old town's lane willows come next)
  for (const c of CANALS) {
    for (const side of [-1, 1]) {
      let s = R() * 10;
      while (s < c.length) {
        const wooded = vnoise(s * 0.013 + side * 7.7 + c.hw * 3.1, 5.3 + side);
        if (wooded < 0.32) { s += 8 + R() * 14; continue; }
        const n = 1 + Math.floor(R() * (wooded > 0.55 ? 4.5 : 2.6));
        for (let i = 0; i < n && s < c.length; i++) {
          const b = bank(c, s, side, c.hw + 0.65 + R() * 0.7);
          const peach = R() < (Math.hypot(b.x + 5, b.z + 12) < 140 ? 0.34 : 0.2);
          if (!fronted(c, s, side) && onBank(b.x, b.z, c) && !blocked(b.x, b.z, 1.5) && room(b.x, b.z, 2.2)) {
            const yaw = Math.atan2(-b.nx, -b.nz) + (R() - 0.5) * 0.6;
            plant(peach ? 'peach' : 'willow', b.x, b.z, peach ? R() * 6.28 : yaw, peach ? 0.9 + R() * 0.25 : 0.85 + R() * 0.35, peach ? 2 : 3);
          }
          s += 4.5 + R() * 4.5;
        }
        s += 12 + R() * 24;
      }
    }
  }
  const dry = [];
  // 1b. the old town: where houses front the lane, willows stand in loose groups at its canal edge and lean out over
  // the water, their trunks inside the lane's outer metre so the walking line (hw + 1.7) stays clear
  for (const c of CANALS) {
    for (const side of [-1, 1]) {
      let s = 2 + R() * 10;
      while (s < c.length) {
        if (!fronted(c, s, side)) { s += 3; continue; }
        const n = 1 + Math.floor(R() * 3.2);
        for (let i = 0; i < n && s < c.length; i++) {
          const b = bank(c, s, side, c.hw + 0.6 + R() * 0.15);
          if (onBank(b.x, b.z, c) && !blocked(b.x, b.z, 1.2) && room(b.x, b.z, 2.4) && !dry.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 5)) {
            const yaw = Math.atan2(-b.nx, -b.nz) + (R() - 0.5) * 0.3;
            dry.push({ x: b.x, z: b.z, yaw, s: 0.8 + R() * 0.2 });
          }
          s += 5.5 + R() * 4;
        }
        s += 9 + R() * 22;
      }
    }
  }
  // each then stands before the wall between two houses, never before a front: the shop it would hide is what the
  // lamps are lit for. One it can't be moved clear of, or that would close the gap a front is seen through, is left out
  const front = (x, z) => {
    let m = Infinity;
    for (const b of buildings) {
      if (b.type !== 'house' || !b.fp) continue;
      const dx = x - b.x, dz = z - b.z, k = Math.cos(b.yaw), l = Math.sin(b.yaw);
      if (Math.abs(dx * l + dz * k) < b.fp.hz + 7) m = Math.min(m, b.fp.hx - Math.abs(dx * k - dz * l) < 0 ? Infinity : Math.abs(b.fp.hx - Math.abs(dx * k - dz * l)));
    }
    return m; // how far in from its corner; Infinity where no house faces the water
  };
  // and its curtain is four metres to a side: it hangs clear of a shop's front, not only the trunk
  const veils = (x, z, r) => buildings.some((b) => {
    if (b.type !== 'house' || !b.fp || !b.spec?.shop) return false;
    const dx = x - b.x, dz = z - b.z, k = Math.cos(b.yaw), l = Math.sin(b.yaw), across = dx * k - dz * l, out = dx * l + dz * k;
    return out > 0 && out < b.fp.hz + 7 && Math.abs(across) < b.fp.hx - 0.6 + r;
  });
  const kept = [];
  for (const t of dry) {
    const c = nearestCanal(t.x, t.z, { d: 0 });
    let to = null;
    for (let k = 0; k <= 20 && !to; k++) for (const g of k ? [1, -1] : [1]) {
      const x = t.x + c.tx * k * 0.5 * g, z = t.z + c.tz * k * 0.5 * g, f = front(x, z), q = nearestCanal(x, z, { d: 0 });
      if ((f < 0.9 || f === Infinity) && !veils(x, z, 3.0 * t.s + 0.4)) if (Math.abs(q.d - q.canal.hw - 0.65) < 0.35 && onBank(x, z, q.canal) && !blocked(x, z, 1.2) && !kept.some((p) => Math.hypot(p.x - x, p.z - z) < 15)) { to = { x, z }; break; }
    }
    if (!to) continue;
    kept.push(to);
    if (room(to.x, to.z, 2.4)) plant('willow', to.x, to.z, t.yaw, t.s, 3, 'lane');
  }
  if (due()) await breathe();
  // 2. the lake shore: willow groups round the bank, a peach grove on the north side
  for (let a = R(); a < Math.PI * 2; a += 0.09 + R() * 0.1) {
    if (vnoise(a * 2.2, 9.1) < 0.42) continue;
    let x = LAKE.x + Math.cos(a) * LAKE.rx * 1.12, z = LAKE.z + Math.sin(a) * LAKE.rz * 1.12;
    for (let k = 0; k < 6; k++) { const d = lakeDist(x, z); x += Math.cos(a) * (2.0 - d) * 0.8; z += Math.sin(a) * (2.0 - d) * 0.8; }
    if (blocked(x, z, 2) || !room(x, z, 2.5)) continue;
    plant('willow', x, z, Math.atan2(-Math.cos(a), -Math.sin(a)) + (R() - 0.5) * 0.6, 0.95 + R() * 0.35, 3);
  }
  // 3. behind the houses: bamboo where the ground behind a house is free; osmanthus in the gaps between houses
  for (const c of CANALS)
    for (const side of [-1, 1])
      for (let s = 2; s < c.length; s += 3) {
        const f = bank(c, s, side, c.hw + 7);
        if (!blocked(f.x, f.z, 0.3)) continue;
        // walk back through the house to the first free ground
        for (let off = c.hw + 9; off < c.hw + 30; off += 1.5) {
          const b = bank(c, s, side, off);
          if (blocked(b.x, b.z, 0.5)) continue;
          const bx = b.x + b.nx * 2.2, bz = b.z + b.nz * 2.2;
          if (!blocked(bx, bz, 2.2) && room(bx, bz, 4) && nearestCanal(bx, bz, hit).d - hit.canal.hw > 6) plant('bamboo', bx, bz, R() * 6.28, 0.85 + R() * 0.3, 2.4);
          break;
        }
      }
  let gapN = 0, gapF = 0;
  for (const c of CANALS)
    for (const side of [-1, 1])
      for (let s = 2; s < c.length; s += 2.5) {
        const f = bank(c, s, side, c.hw + 6);
        if (blocked(f.x, f.z, 0.3)) continue;
        // free here, a house within a few metres along the bank on either hand
        const nb = [-5, 5].some((ds) => { const g = bank(c, s + ds, side, c.hw + 6); return blocked(g.x, g.z, 0.3); });
        if (!nb || blocked(f.x, f.z, 1.6) || !room(f.x, f.z, 3) || R() < 0.4) continue;
        // its crown as big as the gap leaves it, clear of the eaves
        let fr = 1.6;
        while (fr < 3.2 && !blocked(f.x, f.z, fr + 0.2)) fr += 0.2;
        const yaw = R() * 6.28, sj = R();
        if (heightAt(f.x, f.z) < 0.6) continue;
        // in the old town round the landing every other gap flowers instead: crabapple, magnolia or pomegranate in turn
        const sc = Math.min(1.25, Math.max(0.7, (fr - 0.5) / 2.0)) * (0.95 + 0.1 * sj);
        if (Math.hypot(f.x + 5, f.z + 12) < 75 && gapN++ % 2 === 0) {
          const sp = GAP_FLOWERS[gapF++ % GAP_FLOWERS.length];
          plant(sp, f.x, f.z, yaw, sc * (sp === 'magnolia' ? 0.85 : 1.0), 1.6);
        } else plant('osmanthus', f.x, f.z, yaw, sc, 1.6);
      }
  // 4. camphors: a few big ones near the town, landmarks out in the fields, groves far off to break the horizon
  const openGround = (x, z, clear) => {
    const o = nearestCanal(x, z, hit);
    if (o.canal && o.d - o.canal.hw < clear) return false;
    return lakeDist(x, z) > 10 && heightAt(x, z) > 0.75 && !blocked(x, z, 6);
  };
  let n = 0;
  for (let i = 0; i < 600 && n < 9; i++) {
    const a = R() * 6.28, r = 22 + R() * 60;
    const x = Math.cos(a) * r - 10, z = Math.sin(a) * r + 10;
    if (!openGround(x, z, 11) || !room(x, z, 9)) continue;
    plant('camphor', x, z, R() * 6.28, 1.0 + R() * 0.35, 6); n++;
  }
  n = 0;
  for (let i = 0; i < 900 && n < 30; i++) {
    const a = R() * 6.28, r = 85 + Math.pow(R(), 0.7) * 160;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!openGround(x, z, 12) || !room(x, z, 16)) continue;
    // a landmark alone, or a small grove round a farmstead
    const k = R() < 0.45 ? 1 : 2 + Math.floor(R() * 3);
    for (let j = 0; j < k; j++) {
      const gx = x + (j ? (R() - 0.5) * 18 : 0), gz = z + (j ? (R() - 0.5) * 18 : 0);
      if (j && (!openGround(gx, gz, 10) || !room(gx, gz, 4))) continue;
      plant(R() < 0.8 || !j ? 'camphor' : (R() < 0.5 ? 'bamboo' : 'osmanthus'), gx, gz, R() * 6.28, 0.85 + R() * 0.45, 5);
    }
    n++;
  }
  n = 0;
  for (let i = 0; i < 900 && n < 26; i++) {
    const a = R() * 6.28, r = 250 + R() * 220;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (heightAt(x, z) > 14 || lakeDist(x, z) < 12 || !room(x, z, 20)) continue;
    const k = 2 + Math.floor(R() * 5);
    for (let j = 0; j < k; j++) {
      const gx = x + (R() - 0.5) * 26, gz = z + (R() - 0.5) * 26;
      if (!room(gx, gz, 5)) continue;
      plant(R() < 0.75 ? 'camphor' : 'bamboo', gx, gz, R() * 6.28, 0.9 + R() * 0.5, 5);
    }
    n++;
  }
  // 5. peach groves near the water
  for (let g = 0; g < 7; g++) {
    const a = R() * 6.28, r = 30 + R() * 110;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const o = nearestCanal(cx, cz, hit);
    if (!o.canal || o.d - o.canal.hw > 30) continue;
    const k = 3 + Math.floor(R() * 4);
    for (let i = 0; i < k; i++) {
      const x = cx + (R() - 0.5) * 14, z = cz + (R() - 0.5) * 14;
      if (!openGround(x, z, 6) || !room(x, z, 2.4)) continue;
      plant('peach', x, z, R() * 6.28, 0.85 + R() * 0.3, 2.2);
    }
  }
  if (due()) await breathe();
  // 6. lotus in the lake and a quiet reach of canal, sweet flag and reed at the water's edge
  // (and 8., by the landmarks, once the town is standing: trees.update runs it)
  trees.pending = (town) => plantLandmarks(trees, site, blocked, town);
  if (!trees.water.plants.length) trees.water.plant(site, blocked, trees.group.parent);
  // 7. the wooded hills
  if (trees.hills) { trees.group.remove(trees.hills); trees.hills.dispose(); }
  await breathe();
  const hills = await hillForest(site, groundSampler(site, trees.group.parent));
  trees.group.add(hills);
  trees.hills = hills;
  if (typeof console !== 'undefined') {
    const by = {};
    for (const t of trees.list) { const k = t.species + (t.form ? '/' + t.form : ''); by[k] = (by[k] || 0) + 1; }
    console.log('[trees]', JSON.stringify(by));
  }
}
