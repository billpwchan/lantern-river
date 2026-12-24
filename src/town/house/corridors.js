// The covered walks (廊棚) along the water: runs of roof on posts over the lane, planned across neighbours so that posts
// and eaves carry through from house to house.
import * as THREE from 'three';
import { nearestCanal, canalEdge, LAND_Y, LANE_W } from '../../land/site.js';

// ---- the covered corridor (廊棚) along the canal in front of a house
// Its tiles' laid line stands CY0 above the lane at the post line and rises CK per metre back to the house front.
// The posts stand on the canal wall's coping, CPOST in front of the house's wall where a house sits on the lane in
// the usual way; a lane walker (hw + 1.7) passes under the tie beams with 2.4 m to spare. Where the bank curves away
// from a house front the slope runs on up to a metre further, which the house's ground floor height allows for.
export const CY0 = 2.53, CK = 0.19;
const CPOST = 4.02;

// spec.corridor === true: a corridor square to the house, both ends open. Otherwise the plan planCorridors laid out
// for a run of neighbours, in this house's own frame: dy (the lane's height over the house's base), L and R ends
// ({w: foot at the house front, p: on the post line, open, cover}), edge (the post line from L to R), posts
// ([x, z, wall x, wall z]) and bays ({a, b, oa, ob: post points and outward units, lantern, bench}).
export function corridorPlan(spec) {
  const c = spec.corridor;
  if (c && c.edge) return c;
  const zW = spec.depth / 2, hx = (spec.bays * spec.bayW) / 2 + 0.36, zP = zW + CPOST;
  const nB = Math.max(1, Math.round((2 * hx - 0.3) / 3.4));
  const posts = [], bays = [];
  for (let k = 0; k <= nB; k++) { const x = -hx + 0.15 + (k * (2 * hx - 0.3)) / nB; posts.push([x, zP, x, zW]); }
  for (let k = 0; k < nB; k++) bays.push({ a: posts[k].slice(0, 2), b: posts[k + 1].slice(0, 2), oa: [0, 1], ob: [0, 1], lantern: true, bench: nB < 3 || k % 3 !== 1 });
  return { dy: 0.04, L: { w: [-hx, zW], p: [-hx, zP], open: true, cover: false }, R: { w: [hx, zW], p: [hx, zP], open: true, cover: false }, edge: [[-hx, zP], [hx, zP]], posts, bays, uW: CPOST };
}

function canalAt(c, s) {
  for (const g of c.seg) if (s <= g.s0 + g.L) { const t = Math.max(0, (s - g.s0) / g.L); return [g.ax + g.dx * t, g.az + g.dz * t, g.dx / g.L, g.dz / g.L]; }
  const g = c.seg[c.seg.length - 1];
  return [g.ax + g.dx, g.az + g.dz, g.dx / g.L, g.dz / g.L];
}
function canalArc(c, x, z) {
  let best = 1e9, sb = 0;
  for (const g of c.seg) {
    const t = Math.max(0, Math.min(1, ((x - g.ax) * g.dx + (z - g.az) * g.dz) / (g.L * g.L)));
    const d = Math.hypot(g.ax + g.dx * t - x, g.az + g.dz * t - z);
    if (d < best) { best = d; sb = g.s0 + t * g.L; }
  }
  return sb;
}

// the post line of a bank (sgn: which side of the canal) at arc s: the point hw + 0.25 out and the outward unit
const postAt = (canal, sgn, s) => {
  const [px, pz, tx, tz] = canalAt(canal, s), nx = -tz * sgn, nz = tx * sgn, k = canal.hw + 0.25;
  return { p: [px + nx * k, pz + nz * k], o: [-nx, -nz] };
};
const bankSide = (canal, x, z) => { const P = canalAt(canal, canalArc(canal, x, z)); return Math.sign(-P[3] * (x - P[0]) + P[2] * (z - P[1])) || 1; };
// a house ({x, y, z, yaw, fp, spec}) as seen along the canal: its frame, and the arcs of its front corners
function houseOnBank(h, canal) {
  const c = Math.cos(h.yaw), sn = Math.sin(h.yaw), zW = h.spec.depth / 2, hx = h.fp.hx;
  const F = {
    loc: ([wx, wz]) => { const dx = wx - h.x, dz = wz - h.z; return [dx * c - dz * sn, dx * sn + dz * c]; },
    dir: ([ox, oz]) => [ox * c - oz * sn, ox * sn + oz * c],
    world: (lx, lz) => [h.x + lx * c + lz * sn, h.z - lx * sn + lz * c],
  };
  const a = F.world(-hx, zW), b = F.world(hx, zW);
  const sa = canalArc(canal, a[0], a[1]), sb = canalArc(canal, b[0], b[1]);
  return { h, F, zW, lo: Math.min(sa, sb), hi: Math.max(sa, sb), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
}
// one house's share of a corridor, from arc sLo to sHi on the post line, in its own frame. ends: {lo, hi} each
// {open, cover}; postS: arcs of the posts it stands; bayS: [arc a, arc b, index along the run] of the bays it builds.
// arc keeps the same in canal terms, so a house placed next to it later can carry the run on.
function sharePlan(e, canal, sgn, sLo, sHi, ends, postS, bayS, flights = []) {
  const seen = (s) => {
    const k = postAt(canal, sgn, s), p = e.F.loc(k.p), o = e.F.dir(k.o);
    const t = (p[1] - e.zW) / o[1];
    return { p, o, w: [p[0] - o[0] * t, e.zW] };
  };
  const E = [{ ...seen(sLo), ...ends.lo }, { ...seen(sHi), ...ends.hi }];
  const loc = [];
  for (let j = 0; j <= 6; j++) loc.push(e.F.loc(postAt(canal, sgn, sLo + ((sHi - sLo) * j) / 6).p));
  const flip = E[0].p[0] > E[1].p[0];
  if (flip) { E.reverse(); loc.reverse(); }
  const [Le, Re] = E;
  const bays = bayS.map(([a, b, k]) => {
    let A = seen(a), B = seen(b);
    if (A.p[0] > B.p[0]) [A, B] = [B, A];
    // no bench across the top of steps down to the water
    const steps = flights.some((g) => g.canal === canal.id && g.sgn === sgn && g.s1 + 0.4 > Math.min(a, b) && g.s0 - 0.4 < Math.max(a, b));
    return { a: A.p, b: B.p, oa: A.o, ob: B.o, lantern: true, bench: k % 4 !== 2 && !steps };
  });
  return {
    dy: LAND_Y + 0.04 - e.h.y,
    L: { w: Le.w, p: Le.p, open: Le.open, cover: Le.cover },
    R: { w: Re.w, p: Re.p, open: Re.open, cover: Re.cover },
    edge: loc,
    posts: postS.map((s) => { const q = seen(s); return [q.p[0], q.p[1], q.w[0], q.w[1]]; }),
    bays,
    uW: Math.min(Math.hypot(Le.w[0] - Le.p[0], Le.w[1] - Le.p[1]), Math.hypot(Re.w[0] - Re.p[0], Re.w[1] - Re.p[1])),
    arc: { canal: canal.id, sgn, lo: sLo, hi: sHi, loOpen: ends.lo.open, hiOpen: ends.hi.open, posts: postS.slice(), loIs: flip ? 'R' : 'L', nBay: bayS.length ? bayS[bayS.length - 1][2] + 1 : 0 },
  };
}

// lay one continuous corridor in front of a run of neighbouring houses on one bank ({x, y, z, yaw, fp, spec} in order
// along the canal): the post line follows the canal's curve, the posts are spaced evenly over the whole run whatever
// the house widths, and each pair of neighbours shares the line between them, so the tiles, rafters and beams
// carry straight across. lim [s0, s1] keeps the run's ends inside that stretch of the canal (clear of a bridge's
// landing). Sets each spec.corridor; returns the run's span for clearing the trees there.
export function planCorridors(run, canal, lim = [-Infinity, Infinity], flights = []) {
  const sgn = bankSide(canal, run[0].x, run[0].z);
  const H = run.map((h) => houseOnBank(h, canal));
  const n = H.length;
  const bS = [H[0].lo];
  for (let i = 1; i < n; i++) bS.push((H[i - 1].hi + H[i].lo) / 2);
  bS.push(H[n - 1].hi);
  if (n > 1 || bS[1] - lim[0] > 2) bS[0] = Math.min(Math.max(bS[0], lim[0]), bS[1] - 2);
  bS[n] = Math.max(Math.min(bS[n], lim[1]), bS[n - 1] + 2);
  const span = bS[n] - bS[0];
  const sA = bS[0] + 0.15, nB = Math.max(1, Math.round((span - 0.3) / 3.4));
  const sK = Array.from({ length: nB + 1 }, (_, k) => sA + (k * (span - 0.3)) / nB);
  const owner = (s) => { for (let i = 0; i < n; i++) if (s < bS[i + 1] || i === n - 1) return i; return n - 1; };
  const postS = H.map(() => []), bayS = H.map(() => []);
  for (const s of sK) postS[owner(s)].push(s);
  for (let k = 0; k < nB; k++) bayS[owner((sK[k] + sK[k + 1]) / 2)].push([sK[k], sK[k + 1], k]);
  H.forEach((e, i) => {
    e.h.spec.corridor = sharePlan(e, canal, sgn, bS[i], bS[i + 1], { lo: { open: i === 0, cover: i > 0 }, hi: { open: i === n - 1, cover: false } }, postS[i], bayS[i], flights);
  });
  return { canal, sgn, s0: bS[0], s1: bS[n] };
}

// a house about to go up where f suggests: if a neighbour on the same bank, at most 1.6 m off, ends a corridor run
// there, and this house keeps to the lane as the run's houses do, the run carries on in front of it: from the
// neighbour's end (or between two runs' ends) with the posts stepping on from the neighbour's last one, the open end
// clear of any bridge. Returns {plan, A, B (the neighbours joined at its low and high arcs), span} or null.
export function extendCorridor(town, f, spec) {
  const canal = f.canal;
  if (!f.ok || !f.fp || !canal || !town.corridors?.length) return null;
  const h = { x: f.x, y: town.groundY(f), z: f.z, yaw: f.yaw, fp: f.fp, spec };
  const e = houseOnBank(h, canal);
  const zW = e.zW;
  for (const lx of [-f.fp.hx, 0, f.fp.hx]) {
    const q = e.F.world(lx, zW), de = canalEdge(q[0], q[1]) - (LANE_W + 0.12 + f.fp.hz - zW);
    if (de < -0.25 || de > 1.0) return null;
  }
  const sgn = bankSide(canal, e.mid[0], e.mid[1]);
  let A = null, B = null;
  for (const b of town.buildings) {
    const a = b.spec?.corridor?.arc;
    if (!a || a.canal !== canal.id || a.sgn !== sgn) continue;
    if (a.hiOpen && e.lo - a.hi > -0.3 && e.lo - a.hi < 1.6) A = b;
    if (a.loOpen && a.lo - e.hi > -0.3 && a.lo - e.hi < 1.6) B = b;
  }
  if (!A && !B) return null;
  const aA = A?.spec.corridor.arc, aB = B?.spec.corridor.arc;
  let sLo = A ? aA.hi : e.lo, sHi = B ? aB.lo : e.hi;
  for (const br of town.buildings) {
    if (br.type !== 'bridge' || br.canal !== canal) continue;
    const b0 = br.s - br.fp.hx - 1.4, b1 = br.s + br.fp.hx + 1.4;
    if (b1 <= sLo || b0 >= sHi) continue;
    if (A && B) return null;
    if (A) sHi = Math.min(sHi, b0); else sLo = Math.max(sLo, b1);
  }
  if (sHi - sLo < 2) return null;
  const p0 = A ? Math.max(...aA.posts) : sLo + 0.15, p1 = B ? Math.min(...aB.posts) : sHi - 0.15;
  const nB = Math.max(1, Math.round((p1 - p0) / 3.4));
  const sK = Array.from({ length: nB + 1 }, (_, k) => p0 + (k * (p1 - p0)) / nB);
  const k0 = A ? aA.nBay ?? 0 : 0;
  const plan = sharePlan(e, canal, sgn, sLo, sHi, { lo: { open: !A, cover: !!A }, hi: { open: !B, cover: !!B } }, sK.slice(A ? 1 : 0, B ? nB : nB + 1), sK.slice(0, nB).map((s, k) => [s, sK[k + 1], k0 + k]), canalFlights(town.kit));
  return { plan, A, B, span: { canal, sgn, s0: sLo, s1: sHi } };
}

// the steps down to the water (河埠头) canal.js cut into the walls, found once in its stone mesh as life.js finds
// them: [{canal id, sgn, s0, s1}]
const flightCache = new WeakMap();
export function canalFlights(kit) {
  const m = kit.group.getObjectByName('canal');
  if (!m) return [];
  if (flightCache.has(m)) return flightCache.get(m);
  const va = m.geometry.attributes.aVar.array, ma = m.instanceMatrix.array, q = { d: 0 }, out = [];
  for (let i = 0; i < m.count; i++) {
    if (Math.abs(va[i * 4 + 3] - 3) > 0.1) continue;
    const h = nearestCanal(ma[i * 16 + 12], ma[i * 16 + 14], q);
    if (!h.canal) continue;
    const g = out.find((f) => f.canal === h.canal.id && f.sgn === h.side && h.s > f.s0 - 4 && h.s < f.s1 + 4);
    if (g) { g.s0 = Math.min(g.s0, h.s); g.s1 = Math.max(g.s1, h.s); } else out.push({ canal: h.canal.id, sgn: h.side, s0: h.s, s1: h.s });
  }
  flightCache.set(m, out);
  return out;
}

// once the house of an extension is placed (rec): the ends it meets lose their verges as its tiles arrive, and the
// town's record of corridor runs takes in the new stretch
export function joinCorridor(town, ext, rec) {
  const P = town.kit.pools, L = rec.parts;
  let tJ = Infinity;
  if (L.corridor) for (let i = L.corridor[0]; i < L.corridor[1]; i++) if (L.parts[i].pool === 'tile') tJ = Math.min(tJ, rec.t0 + L.parts[i].t);
  if (!Number.isFinite(tJ)) tJ = rec.t0;
  const W = new THREE.Matrix4(), M = new THREE.Matrix4();
  // what it changed, so that taking the house down again (town.remove) can give it back
  const join = { A: ext.A, B: ext.B, span: ext.span, verges: [], ends: [] };
  rec.join = join;
  for (const [b, end] of [[ext.A, 'hi'], [ext.B, 'lo']]) {
    if (!b) continue;
    const C = b.spec.corridor, a = C.arc;
    const side = (end === 'lo') === (a.loIs === 'L') ? 'L' : 'R';
    a[end + 'Open'] = false;
    C[side].open = false;
    join.ends.push([a, end, C, side]);
    const rg = b.parts?.verge?.[side];
    if (!rg) continue;
    W.makeRotationY(b.yaw).setPosition(b.x, b.y, b.z);
    for (let i = rg[0]; i < rg[1]; i++) {
      const p = b.parts.parts[i];
      M.multiplyMatrices(W, p.m);
      const k = P[p.pool].find(M);
      if (k >= 0) { P[p.pool].vanish(k, tJ, 0.35); join.verges.push([p.pool, k]); }
    }
  }
  town.kit.commit();
  const sp = ext.span;
  const near = town.corridors.filter((r) => r.canal === sp.canal && r.sgn === sp.sgn && r.s1 > sp.s0 - 0.5 && r.s0 < sp.s1 + 0.5);
  const s0 = Math.min(sp.s0, ...near.map((r) => r.s0)), s1 = Math.max(sp.s1, ...near.map((r) => r.s1));
  for (const r of near) town.corridors.splice(town.corridors.indexOf(r), 1);
  town.corridors.push({ canal: sp.canal, sgn: sp.sgn, s0, s1 });
}

// the trees standing where corridor runs go: on that bank, along the run, from the water's edge to the house fronts
// (over, end: how far past the bank's edge and past the ends of a run it still counts)
export function corridorClear(spans, over = 1.5, end = 1) {
  const q = { d: 0 };
  return (x, z) => {
    const h = nearestCanal(x, z, q, null, 14);
    if (!h.canal) return false;
    const e = h.d - h.canal.hw;
    return spans.some((r) => r.canal === h.canal && h.side === r.sgn && h.s > r.s0 - end && h.s < r.s1 + end && e > -over && e < LANE_W + 0.6);
  };
}
