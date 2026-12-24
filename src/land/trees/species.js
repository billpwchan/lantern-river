// Each kind of tree grown from a seed: willow, camphor and its broadleaved kin, plum and peach, ginkgo, bamboo, and what
// climbs (ivy, wisteria). Wood is tubes, leaves are cards; every kind comes in several levels of detail.
import * as THREE from 'three';
import { STRAND, CELL } from '../foliage.js';
import { bridgeDeckAt } from '../../town/bridge.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
export const smooth = THREE.MathUtils.smoothstep;
export function rngf(seed) { let s = (seed * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// aTree.z: what a vertex belongs to; +FAR on the far build
// 0..9, 14 and 16..20 are leaves, the rest wood
const K = {
  strand: 0, lock: 1, camphor: 2, osmanthus: 3, peach: 4, bamboo: 5, plum: 6, plumPale: 7, tallow: 8, ginkgo: 9, bark: 10, culm: 11, peachBark: 12, plumBark: 13, ivy: 14, ivyStem: 15,
  wisteria: 16, magnolia: 17, crab: 18, pomegranate: 19, maple: 20, vine: 21, smooth: 22,
};
// each build's kinds are offset by FAR per tier: near, far, distant
const FAR = 32;
export const FARF = FAR.toFixed(1);
export const LOD_NEAR = 72, LOD_BAND = 10, LOD_XFAR = 150, LOD_XBAND = 15;
// the mirror never takes the near build, and the far one from here out
export const LOD_MIRROR = 100;
// twigs drawn side by side on one of the willow's wide strips
export const LOCK_REP = 4;

// ------------------------------------------------------------------ geometry
// attributes: aTree = (sway, phase, kind, ao); aLeaf = strands: (t down the strand, atlas column, height it hangs
// from), cards: (0, 0, -1), wood: (0, 0, -1); flat leaf strips and cards also carry aAcross = (unit vector from
// their middle out to this vertex, half width / ACROSS_M) and aAlong = their length axis, so the vertex shader can
// keep them at least a pixel wide
export const ACROSS_M = 4;
class Mesher {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.tree = []; this.leaf = []; this.acr = []; this.alg = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, u, v, sway, phase, kind, ao, l0 = 0, l1 = 0, l2 = -1, acr = null, hw = 0, alg = null) {
    this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.uv.push(u, v);
    this.tree.push(sway, phase, kind, ao); this.leaf.push(l0, l1, l2);
    if (acr) { this.acr.push(acr.x, acr.y, acr.z, hw / ACROSS_M); this.alg.push(alg.x, alg.y, alg.z, 0); }
    else { this.acr.push(0, 0, 0, 0); this.alg.push(0, 0, 0, 0); }
  }
  // a tube along pts with parallel-transported frames; gnarl ripples the surface
  tube(pts, radii, sides, o) {
    const base = this.count;
    const T = V(), N = V(), B = V(), P = V(), n = V();
    let v = o.v0 ?? 0;
    for (let i = 0; i < pts.length; i++) {
      T.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) N.crossVectors(T, Math.abs(T.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0)).normalize();
      else N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N).normalize();
      if (i > 0) v += pts[i].distanceTo(pts[i - 1]);
      const r = radii[i], uS = o.uScale ?? Math.max(1, Math.round(r * 5));
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        n.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        const g = o.gnarl ? 1 + o.gnarl * (Math.sin(a * 3 + v * 2.3 + o.phase) * 0.6 + Math.sin(a * 5 - v * 4.1 + o.phase * 2) * 0.4) : 1;
        P.copy(pts[i]).addScaledVector(n, r * g);
        this.vert(P, n, (s / sides) * uS, v, o.sway(i), o.phase, o.kind, o.ao(pts[i], i));
      }
    }
    for (let i = 0; i < pts.length - 1; i++)
      for (let s = 0; s < sides; s++) {
        const a = base + i * (sides + 1) + s, b = a + 1, c = a + sides + 1, d = c + 1;
        this.idx.push(a, c, b, b, c, d);
      }
  }
  // a hanging strip along pts, its face turning slowly round the strand. o: width, side0, twist (rad/m), col, v0,
  // rep (strands drawn across it), flip, sway (tip travel, m), phase, kind, attachH, nrm(p, t), ao(p, t)
  strand(pts, o) {
    const base = this.count;
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
    const T = V(), S = V(), P = V();
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) s += pts[i].distanceTo(pts[i - 1]);
      const t = s / len;
      T.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      S.copy(o.side0).applyAxisAngle(T, o.twist * s);
      S.addScaledVector(T, -S.dot(T)).normalize();
      const w = o.width * (t > 0.8 ? lerp(1, 0.4, (t - 0.8) / 0.2) : 1) * (i === 0 ? 0.7 : 1);
      const n = o.nrm(pts[i], t), ao = o.ao(pts[i], t), v = o.v0 + s / STRAND.metres;
      P.copy(pts[i]).addScaledVector(S, -w / 2);
      this.vert(P, n, o.flip ? o.rep : 0, v, o.sway * t * t, o.phase, o.kind, ao, t, o.col, o.attachH, S.clone().negate(), w / 2, T);
      P.copy(pts[i]).addScaledVector(S, w / 2);
      this.vert(P, n, o.flip ? 0 : o.rep, v, o.sway * t * t, o.phase, o.kind, ao, t, o.col, o.attachH, S, w / 2, T);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2;
      this.idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  // a leaf card hanging from p: A runs from the attachment out to the far edge (v), B across (u)
  card(p, A, B, o) {
    const base = this.count;
    const cell = o.cell, cu = cell % 4, cv = Math.floor(cell / 4);
    const P = V(), Bn = B.clone().normalize(), An = A.clone().normalize(), hw = B.length() / 2;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      P.copy(p).addScaledVector(B, u - 0.5).addScaledVector(A, v);
      this.vert(P, o.nrm(P), cu + (o.flip ? 1 - u : u), cv + v, o.sway, o.phase, o.kind, o.ao(P), 0, 0, -1, u ? Bn : Bn.clone().negate(), hw, An);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aTree', new THREE.Float32BufferAttribute(this.tree, 4));
    g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.leaf, 3));
    g.setAttribute('aAcross', new THREE.Int16BufferAttribute(Int16Array.from(this.acr, (x) => Math.round(x * 32767)), 4, true));
    g.setAttribute('aAlong', new THREE.Int8BufferAttribute(Int8Array.from(this.alg, (x) => Math.round(x * 127)), 4, true));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

function curve(p0, dir, len, steps, pull, R, wander) {
  const pts = [p0.clone()];
  const d = dir.clone().normalize();
  const p = p0.clone();
  for (let i = 0; i < steps; i++) {
    d.addScaledVector(pull, 1 / steps).add(V((R() - 0.5) * wander, (R() - 0.5) * wander, (R() - 0.5) * wander)).normalize();
    p.addScaledVector(d, len / steps);
    pts.push(p.clone());
  }
  return pts;
}
function along(pts, t) {
  const f = Math.min(0.9999, Math.max(0, t)) * (pts.length - 1), i = Math.floor(f);
  return pts[i].clone().lerp(pts[i + 1], f - i);
}
const randDir = (R) => { const z = R() * 2 - 1, a = R() * 6.2832, r = Math.sqrt(1 - z * z); return V(r * Math.cos(a), z, r * Math.sin(a)); };

// where a tree's foot stands. Behind the canal wall the ground is carved away down to the bed, out of sight under the
// lane's slabs: a tree at the lane's edge stands on the slabs, not down there with its trunk under them
export const footAt = (site, x, z) => {
  const h = site.heightAt(x, z), c = site.nearestCanal(x, z, { d: 0 }), e = c?.canal ? c.d - c.canal.hw : 9;
  return e > 0 && e < site.LANE_W + 0.35 ? Math.max(h, site.LAND_Y + 0.02) : h;
};

// ------------------------------------------------------------------ weeping willow
// leans toward +z (turned to face the water when placed). Wide strips of LOCK_REP twigs side by side give the crown
// its mass; the near build adds the single twigs of the curtain's face, the far build more wide strips instead.
export function willow(seed, lod = 0, lane = false) {
  const R = rngf(seed);
  const wood = new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const lean = lane ? 0.42 + R() * 0.2 : 0.2 + R() * 0.32;
  const H = lane ? 2.0 + R() * 0.8 : 2.3 + R() * 1.0;
  // trunk: leans out over the water, then turns back up
  const tp = curve(V(0, -0.4, 0), V((R() - 0.5) * 0.2, 1, Math.tan(lean)), H, 8, V((R() - 0.5) * 0.2, 0.7, -0.15), R, 0.1);
  const r0 = 0.32 + R() * 0.1;
  const top = tp[tp.length - 1];
  wood.tube(tp, tp.map((_, i) => r0 * (1 - 0.3 * i / (tp.length - 1)) * (i === 0 ? 1.5 : i === 1 ? 1.12 : 1)), [14, 7, 5][lod], { sway: () => 0, phase: R() * 6.28, kind: K.bark + far, ao: (p) => 0.5 + 0.4 * smooth(p.y, -0.3, H), gnarl: 0.1, v0: R() * 5 });
  // the crown's envelope: a dome over the trunk head, pushed a little further out over the water (a lane willow's
  // much further, its back kept clear of the house fronts across the lane)
  const Rx = lane ? 3.1 + R() * 0.7 : 3.5 + R() * 1.1, Rz = Rx * (0.9 + R() * 0.25), Ry = 2.5 + R() * 0.8;
  const C = V(top.x, top.y + Ry * 0.42, top.z + (lane ? 1.1 + R() * 0.5 : 0.5 + R() * 0.5));
  const zMin = lane ? -1.5 : -1e9;
  const keep = (p) => { if (p.z < zMin) p.z = zMin + (p.z - zMin) * 0.15; return p; };
  const onDome = (az, el, k = 1) => keep(V(C.x + Math.cos(az) * Math.cos(el) * Rx * k, C.y + Math.sin(el) * Ry * k, C.z + Math.sin(az) * Math.cos(el) * Rz * k));
  const onLobe = (L, az, el, k) => keep(V(L.c.x + Math.cos(az) * Math.cos(el) * L.r * k, L.c.y + Math.sin(el) * L.ry * k, L.c.z + Math.sin(az) * Math.cos(el) * L.r * k));
  // each limb carries its own rounded lobe of hanging twigs; the hollows between lobes read as depth.
  // Limbs fork into branches that climb and arch over onto the lobe's shell, and the twigs hang from those.
  const lobes = [], tips = [];
  const nl = 3 + Math.floor(R() * 3);
  for (let b = 0; b < nl; b++) {
    const az = lane ? -0.35 + (b / Math.max(1, nl - 1)) * (Math.PI + 0.7) + (R() - 0.5) * 0.4 : (b / nl) * Math.PI * 2 + R() * 0.9;
    const el = 0.35 + R() * 0.6;
    const goal = onDome(az, el, 0.5 + R() * 0.12);
    const start = top.clone().add(V((R() - 0.5) * 0.3, -R() * 0.4, (R() - 0.5) * 0.3));
    const len = goal.distanceTo(start);
    const lp = curve(start, goal.clone().sub(start).add(V(0, len * 0.5, 0)), len * 1.08, 9, V(0, -0.55, 0), R, 0.22);
    const ph = R() * 6.28;
    wood.tube(lp, lp.map((_, i) => lerp(0.15, 0.05, Math.pow(i / (lp.length - 1), 0.85))), [9, 5, 4][lod], { sway: (i) => (i / lp.length) * 0.2, phase: ph, kind: K.bark + far, ao: () => 0.4, gnarl: 0.06, v0: R() * 5 });
    const r = Rx * (0.5 + R() * 0.14);
    const L = { c: onDome(az, el, 0.5).add(V(0, -r * 0.1, 0)), r, ry: r * (0.72 + R() * 0.2), hem: 0.8 + R() * 0.4 };
    lobes.push(L);
    const nb = lod ? 4 : 6 + Math.floor(R() * 3);
    for (let k = 0; k < nb; k++) {
      const st = along(lp, 0.45 + R() * 0.55);
      const g = onLobe(L, R() * Math.PI * 2, 0.15 + R() * 1.1, 0.88 + R() * 0.12);
      const dist = g.distanceTo(st);
      const sp = curve(st, g.clone().sub(st).add(V(0, dist * 0.9, 0)), dist * 1.2, 6, V(0, -1.5, 0), R, 0.18);
      if (lod < 2) wood.tube(sp, sp.map((_, i) => lerp(lod ? 0.05 : 0.045, lod ? 0.02 : 0.012, i / (sp.length - 1))), lod ? 4 : 5, { sway: (i) => 0.08 + i * 0.05, phase: ph, kind: K.bark + far, ao: () => 0.45, v0: R() * 5 });
      for (let i = 3; i < sp.length; i++) tips.push({ p: sp[i], L });
      if (lod) continue;
      for (let t = 0; t < 3; t++) {
        const s2 = along(sp, 0.35 + R() * 0.6);
        const out = V(s2.x - L.c.x, 0, s2.z - L.c.z).normalize().add(V((R() - 0.5) * 0.8, 0.5 + R() * 0.4, (R() - 0.5) * 0.8));
        const tw = curve(s2, out, 0.5 + R() * 0.6, 4, V(0, -2.2, 0), R, 0.2);
        wood.tube(tw, tw.map((_, i) => lerp(0.012, 0.004, i / (tw.length - 1))), 3, { sway: (i) => 0.2 + i * 0.06, phase: ph, kind: K.bark, ao: () => 0.5, v0: R() * 5 });
        tips.push({ p: keep(tw[2]), L }, { p: keep(tw[4]), L });
      }
    }
  }
  // a crowning lobe over the trunk head, so the top is never a hollow ring
  lobes.push({ c: V(C.x, C.y + Ry * 0.38, C.z), r: Rx * 0.5, ry: Ry * 0.42, hem: 1 });
  const nearLobe = (p) => {
    let best = lobes[0], bd = 1e9;
    for (const L of lobes) {
      const d = Math.hypot((p.x - L.c.x) / L.r, (p.y - L.c.y) / L.ry, (p.z - L.c.z) / L.r);
      if (d < bd) { bd = d; best = L; }
    }
    return { L: best, d: bd };
  };
  // lit as hanging volumes: facing out of the nearest lobe and the whole crown, tipping skyward toward the top
  const q = V(), q2 = V();
  const nrm = (p) => {
    const { L } = nearLobe(p);
    q.set((p.x - C.x) / Rx, Math.max(0, (p.y - C.y) / Ry) * 1.2 + 0.2, (p.z - C.z) / Rz).normalize();
    q2.set((p.x - L.c.x) / L.r, Math.max(0, (p.y - L.c.y) / L.ry) * 1.1 + 0.15, (p.z - L.c.z) / L.r).normalize();
    return q.multiplyScalar(0.45).addScaledVector(q2, 0.55).normalize().clone();
  };
  // darker toward the trunk, in the hollows between lobes and inside the curtain; lighter on the lobes' crowns
  const aoF = (p) => {
    const r = Math.hypot((p.x - C.x) / Rx, (p.z - C.z) / Rz);
    const up = (p.y - C.y) / Ry;
    const { L, d } = nearLobe(p);
    const lobeUp = (p.y - L.c.y) / L.ry;
    const crown = (0.36 + 0.64 * smooth(r, 0.25, 1.0)) * (0.78 + 0.22 * smooth(p.y, 0, C.y)) + 0.3 * smooth(up, 0.25, 0.95);
    return Math.min(1, crown * (0.72 + 0.28 * smooth(d, 0.45, 1.0)) * (0.84 + 0.22 * smooth(lobeUp, -0.2, 0.8)));
  };
  const hang = (p0, outH, o) => {
    // leaves the twig heading out (and up, where it arches over a lobe), then falls plumb under its weight
    const d = outH.clone().multiplyScalar(Math.cos(o.e0)).add(V(0, Math.sin(o.e0), 0)).normalize();
    const step = 0.05, raw = [p0.clone()], p = p0.clone();
    for (let walked = 0; walked < o.L; walked += step) {
      d.y -= o.g * step; d.addScaledVector(outH, o.drift * step * 4); d.normalize();
      p.addScaledVector(d, step);
      // over a lane's walking line the curtain stops above head height
      if (lane && p.z < -0.3 && p.y < 2.15 && raw.length > 2) break;
      raw.push(p.clone());
    }
    const pts = [];
    for (let k = 0; k <= o.seg; k++) pts.push(raw[Math.min(raw.length - 1, Math.round((k / o.seg) * (raw.length - 1)))]);
    fol.strand(pts, {
      width: o.width, side0: V(-outH.z, 0, outH.x).applyAxisAngle(V(0, 1, 0), (R() - 0.5) * o.turn), twist: o.twist,
      col: Math.floor(R() * STRAND.cols), v0: R() * 8, rep: o.rep, flip: R() < 0.5, sway: 0.22 * o.L + 0.1, phase: o.phase,
      kind: (o.rep > 1 ? K.lock : K.strand) + far, attachH: p0.y, nrm, ao: aoF,
    });
  };
  const segStep = [0.45, 0.45, 0.8][lod];
  const segs = (L, coarse) => (coarse ? Math.max(2, Math.min(8, Math.round(L / segStep))) : Math.max(3, Math.min(16, Math.round(L / 0.24))));
  const outOf = (p, c) => { const v = V(p.x - c.x, 0, p.z - c.z); return v.lengthSq() < 1e-6 ? V(1, 0, 0) : v.normalize(); };
  const rrOf = (p) => Math.hypot((p.x - C.x) / Rx, (p.z - C.z) / Rz);
  // how far a twig hanging from p falls: nearly to the water on that side, cut back above head height over the
  // lane; each lobe ends its curtain at its own height, so the hem scallops
  const wet = lane ? 0.9 : 1.6;
  const drop = (p, L) => {
    const floor = p.z > wet ? -1.0 + R() * 0.9 : 1.9 + R() * 0.6;
    return Math.max(0.5, (p.y - floor) * (0.45 + 0.55 * smooth(rrOf(p), 0.3, 0.95)) * (0.6 + 0.4 * R()) * L.hem);
  };
  const jit = (p, s) => keep(p.clone().add(V((R() - 0.5) * s, (R() - 0.5) * s * 0.5, (R() - 0.5) * s)));
  // where no branch reaches (the crowning lobe), the twigs spring from the shell itself
  const fromTip = () => {
    if (R() < 0.12) { const L = lobes[lobes.length - 1]; return { p: onLobe(L, R() * Math.PI * 2, Math.asin(lerp(0.1, 1, R())), 0.85 + R() * 0.15), L }; }
    const t = tips[Math.floor(R() * tips.length)];
    return { p: jit(t.p, 0.35), L: t.L };
  };
  const wide = lod === 2 ? 0.72 : 0.44;
  // a lobe's crown: wide strips of several twigs arching out over it from the branch ends
  for (let i = 0, n = [270, 300, 120][lod]; i < n; i++) {
    const { p: p0, L } = fromTip();
    if (rrOf(p0) > 1.05) continue;
    const up = Math.max(0, (p0.y - L.c.y) / L.ry);
    const len = 1.0 + R() * 1.4 * (1 - 0.45 * up);
    hang(p0, outOf(p0, L.c), { L: len, e0: 0.05 + R() * 0.4, g: 2.0 + R() * 1.4, drift: 0, seg: lod === 2 ? 2 : Math.max(3, Math.round(len / 0.28)), width: wide + R() * 0.16, rep: LOCK_REP, turn: 1.0, twist: (R() - 0.5) * 0.3, phase: R() * 6.28 });
  }
  // the curtain's body: wide strips falling the full height, so the crown has mass behind the single twigs
  for (let i = 0, n = [75, 260, 110][lod]; i < n; i++) {
    const { p: p0, L } = fromTip();
    const len = drop(p0, L);
    hang(p0, outOf(p0, C), { L: len, e0: (R() - 0.4) * 0.5, g: 3 + R() * 2, drift: 0.03, seg: segs(len, true), width: wide + R() * 0.16, rep: LOCK_REP, turn: 2, twist: (R() - 0.5) * 0.3, phase: R() * 6.28 });
  }
  if (!lod) {
    // the curtain's face in single twigs, a few hanging deep inside
    for (let li = 0; li < 230; li++) {
      const { p: t0, L } = fromTip();
      const inner = li < 40;
      const p0 = inner ? t0 : keep(t0.clone().add(outOf(t0, L.c).multiplyScalar(0.25 + R() * 0.3)));
      const outH = outOf(p0, inner ? C : L.c), baseLen = drop(p0, L), phase = R() * 6.28;
      const nStr = 3 + Math.floor(R() * 4), spread = 0.1 + R() * 0.14;
      for (let s = 0; s < nStr; s++) {
        const o = p0.clone().add(V((R() - 0.5) * spread * 2, (R() - 0.5) * 0.12, (R() - 0.5) * spread * 2));
        const len = Math.min(6.5, baseLen * (0.65 + 0.6 * R()));
        hang(o, outH, { L: len, e0: (R() - 0.4) * 0.6, g: 2.4 + R() * 2.4, drift: (R() - 0.2) * 0.05, seg: segs(len, false), width: STRAND.width * (0.9 + R() * 0.2), rep: 1, turn: 2, twist: (R() - 0.5) * 1.6, phase: phase + (R() - 0.5) * 0.7 });
      }
    }
  }
  return { wood: wood.geometry(), foliage: fol.geometry(), height: C.y + Ry, radius: Math.max(Rx, Rz) };
}

// ------------------------------------------------------------------ broadleaf crowns
const CROWN = {
  camphor: { kind: K.camphor, bark: K.bark, dome: true, crownR: [4.0, 6.0], trunkH: [2.5, 3.5], trunkR: [0.45, 0.6], limbs: [4, 6], grav: 0.12, wander: 0.12, clumpR: [1.45, 1.95], card: [0.72, 0.98], dens: 40, cells: [CELL.camphorA, CELL.camphorB, CELL.camphorC, CELL.camphorD] },
  // osmanthus: a dense rounded dome, often taller than wide, low on a short trunk that forks at once; in autumn cards
  // of flower clusters lie over its leaves
  osmanthus: { kind: K.osmanthus, bark: K.bark, dome: true, crownR: [1.75, 2.3], ry: [1.0, 1.2], trunkH: [0.75, 1.1], trunkR: [0.1, 0.14], limbs: [5, 7], grav: 0.04, wander: 0.15, clumpR: [0.72, 0.95], card: [0.46, 0.6], dens: 60, cells: [CELL.osmA, CELL.osmB], flowers: { cell: CELL.osmFlower, n: 0.45, size: [0.22, 0.3] } },
  // Chinese tallow: a short trunk, a few limbs spreading into an airy, irregular round crown; its white seed stays
  // on the bare twig tips through the winter
  tallow: { kind: K.tallow, bark: K.bark, trunkH: [1.8, 2.5], trunkR: [0.17, 0.22], limbs: [4, 5], elev: [0.45, 0.85], limbLen: [2.6, 3.5], grav: 0.12, wander: 0.3, sec: [3, 4], secLen: [1.2, 1.9], clumpR: [0.9, 1.2], card: [0.6, 0.8], dens: 32, cells: [CELL.tallow], fillUp: 0, seeds: { cell: CELL.tallowSeed, n: 0.22, size: [0.4, 0.55] } },
  peach: { kind: K.peach, bark: K.peachBark, trunkH: [0.6, 1.0], trunkR: [0.1, 0.14], limbs: [3, 4], elev: [0.65, 0.95], limbLen: [1.8, 2.5], grav: 0.3, wander: 0.4, sec: [2, 3], secLen: [0.9, 1.4], clumpR: [0.55, 0.85], card: [0.55, 0.75], dens: 40, cells: [CELL.peach], fillUp: 0 },
  // yulan magnolia (玉兰): a straight trunk, limbs climbing steeply into an egg-shaped crown; in spring every shoot tip
  // carries a white goblet before a leaf shows (bloom: cards of flowering shoot over the crown's skin)
  magnolia: { kind: K.magnolia, bark: K.smooth, trunkH: [1.4, 1.9], trunkR: [0.15, 0.19], limbs: [4, 6], elev: [1.0, 1.32], limbLen: [2.6, 3.6], grav: 0.02, wander: 0.16, sec: [3, 4], secLen: [1.1, 1.7], clumpR: [0.8, 1.05], card: [0.75, 0.95], dens: 22, cells: [CELL.magnoliaLeaf], fillUp: 0.7, bloom: { cell: CELL.magnolia, n: 1.3, size: [0.6, 0.8], up: 1.0 } },
  // crabapple (垂丝海棠): a small tree of many upright limbs arching out at the top, foamed over with rose flowers
  crab: { kind: K.crab, bark: K.peachBark, trunkH: [0.7, 1.0], trunkR: [0.1, 0.13], limbs: [5, 6], elev: [0.85, 1.2], limbLen: [1.9, 2.6], grav: 0.2, wander: 0.3, sec: [2, 3], secLen: [0.9, 1.4], clumpR: [0.6, 0.82], card: [0.5, 0.66], dens: 30, cells: [CELL.camphorA, CELL.camphorC], fillUp: 0.6, bloom: { cell: CELL.crab, n: 1.4, size: [0.52, 0.7], up: 0.2 } },
  // pomegranate (石榴): a multi-stemmed small tree, a dense rounded crown of small glossy leaves
  pomegranate: { kind: K.pomegranate, bark: K.bark, trunkH: [0.35, 0.6], trunkR: [0.08, 0.11], limbs: [5, 7], elev: [0.9, 1.25], limbLen: [1.5, 2.2], grav: 0.2, wander: 0.35, sec: [2, 3], secLen: [0.8, 1.2], clumpR: [0.55, 0.75], card: [0.45, 0.6], dens: 52, cells: [CELL.pomegranate], fillUp: 0.6 },
  // Japanese maple (鸡爪槭): sinuous limbs spreading wide from a short trunk, the leaves in flat layered sprays
  maple: { kind: K.maple, bark: K.smooth, trunkH: [0.9, 1.3], trunkR: [0.13, 0.17], limbs: [5, 6], elev: [0.35, 0.75], limbLen: [2.4, 3.3], grav: -0.04, wander: 0.28, sec: [3, 4], secLen: [1.2, 1.8], clumpR: [0.85, 1.15], card: [0.55, 0.72], dens: 30, cells: [CELL.maple], fillUp: 0.35, squash: 0.45 },
};

// cards per clump and their size on each build: near, far, distant
const CARD_N = [1, 0.36, 0.1], CARD_S = [1, 1.6, 2.6];

export function broadleaf(seed, species, lod = 0) {
  const S = typeof species === 'string' ? CROWN[species] : CROWN[species === 1 ? 'camphor' : 'peach'];
  if (S.dome) return domeCrown(seed, S, lod);
  const R = rngf(seed * 7 + S.kind * 977);
  const rr = (a) => a[0] + R() * (a[1] - a[0]);
  const wood = new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const H = rr(S.trunkH), r0 = rr(S.trunkR);
  const tp = curve(V(0, -0.3, 0), V((R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3), H, 5, V(0, 0, 0), R, 0.12);
  wood.tube(tp, tp.map((_, i) => r0 * (1 - 0.25 * i / (tp.length - 1)) * (i === 0 ? 1.4 : 1)), [12, 6, 4][lod], { sway: () => 0, phase: R() * 6.28, kind: S.bark + far, ao: (p) => 0.5 + 0.3 * smooth(p.y, 0, H), gnarl: 0.07, v0: R() * 5 });
  const top = tp[tp.length - 1];
  const ends = [];
  const nl = Math.floor(rr(S.limbs) + 0.5);
  for (let b = 0; b < nl; b++) {
    const az = (b / nl) * Math.PI * 2 + R() * 0.8;
    const out = V(Math.cos(az), 0, Math.sin(az));
    const elev = rr(S.elev);
    const dir = out.clone().multiplyScalar(Math.cos(elev)).add(V(0, Math.sin(elev), 0));
    const start = top.clone().add(V(0, -R() * H * 0.25, 0));
    const lp = curve(start, dir, rr(S.limbLen), 6, V(0, -S.grav, 0), R, S.wander);
    const ph = R() * 6.28;
    wood.tube(lp, lp.map((_, i) => lerp(r0 * 0.55, r0 * 0.12, i / (lp.length - 1))), [8, 5, 3][lod], { sway: (i) => i * 0.02, phase: ph, kind: S.bark + far, ao: () => 0.6, gnarl: 0.05, v0: R() * 5 });
    ends.push({ p: lp[lp.length - 1], from: lp[lp.length - 2], ph });
    const ns = Math.floor(rr(S.sec) + 0.5);
    for (let k = 0; k < ns; k++) {
      const st = along(lp, 0.35 + R() * 0.5);
      const d2 = dir.clone().add(V((R() - 0.5) * 1.4, 0.2 + R() * 0.5, (R() - 0.5) * 1.4)).normalize();
      const sp = curve(st, d2, rr(S.secLen), 4, V(0, -S.grav * 0.6, 0), R, S.wander * 1.3);
      if (!lod) wood.tube(sp, sp.map((_, i) => lerp(r0 * 0.22, r0 * 0.05, i / (sp.length - 1))), 5, { sway: (i) => 0.05 + i * 0.03, phase: ph, kind: S.bark, ao: () => 0.6 });
      ends.push({ p: sp[sp.length - 1], from: sp[sp.length - 2], ph });
    }
  }
  // the crown: a clump of sprays round every branch end, then more clumps where the dome would show a hole
  const clumps = ends.map((e) => ({ c: e.p.clone().add(V(0, 0.2, 0)), r: rr(S.clumpR), ph: e.ph }));
  const box = new THREE.Box3();
  clumps.forEach((c) => box.expandByPoint(c.c));
  const cc = box.getCenter(V()), half = box.getSize(V()).multiplyScalar(0.5).addScalar(0.3);
  // limbs ending level would leave a flat, notched top: the dome rises at least this far over them
  half.y = Math.max(half.y, 0.42 * Math.max(half.x, half.z));
  if (S.fillUp > 0) {
    for (let i = 0; i < 140; i++) {
      const d = randDir(R);
      if (d.y < -0.5) continue;
      const p = cc.clone().add(V(d.x * half.x, d.y * half.y * S.fillUp + half.y * 0.15, d.z * half.z).multiplyScalar(0.92));
      if (clumps.some((c) => c.c.distanceTo(p) < c.r * 1.05)) continue;
      // a twig out to it from the nearest clump
      const near = clumps.reduce((a, c) => (c.c.distanceTo(p) < a.c.distanceTo(p) ? c : a));
      if (!lod) wood.tube([near.c.clone(), p.clone()], [r0 * 0.08, r0 * 0.04], 4, { sway: () => 0.12, phase: near.ph, kind: S.bark, ao: () => 0.6 });
      clumps.push({ c: p, r: rr(S.clumpR) * 0.9, ph: near.ph });
    }
  }
  const crownC = V(), lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
  for (const c of clumps) { lo.min(c.c.clone().subScalar(c.r)); hi.max(c.c.clone().addScalar(c.r)); }
  crownC.addVectors(lo, hi).multiplyScalar(0.5);
  const crownH = hi.clone().sub(lo).multiplyScalar(0.5);
  const q = V();
  // each clump lit as its own rounded mass inside the crown's; AO deepens toward the middle and the underside
  const mkNrm = (c) => (p) => {
    q.subVectors(p, crownC).divide(crownH);
    return V().subVectors(p, c.c).normalize().multiplyScalar(0.55).addScaledVector(q.normalize(), 0.45).normalize();
  };
  const aoF = (p) => {
    q.subVectors(p, crownC).divide(crownH);
    const r = q.length();
    return (0.22 + 0.78 * smooth(r, 0.25, 1.0)) * (0.7 + 0.3 * smooth(q.y, -0.9, 0.5));
  };
  for (const c of clumps) {
    const n = Math.max(3, Math.round(c.r * c.r * S.dens * CARD_N[lod]));
    const nrm = mkNrm(c);
    // each clump shades its own heart too, so the crown reads as heaped masses rather than one ball
    const ao = (p) => aoF(p) * (0.55 + 0.45 * smooth(p.distanceTo(c.c) / c.r, 0.35, 1.0));
    for (let i = 0; i < n; i++) {
      const d = randDir(R);
      d.y = d.y * 0.85 + 0.12;
      d.normalize();
      const p = c.c.clone().addScaledVector(d, c.r * (0.4 + 0.6 * Math.pow(R(), 0.6)));
      // buried inside a neighbour: never seen, only paid for
      if (clumps.some((o) => o !== c && o.c.distanceTo(p) < o.r * 0.55)) continue;
      const size = rr(S.card) * CARD_S[lod];
      // the card lies across the clump's surface, its spray pointing on out of the clump; a maple's lie flat in layers
      const N = d.clone().add(randDir(R).multiplyScalar(0.55)).normalize();
      if (S.squash) { p.y = c.c.y + (p.y - c.c.y) * S.squash; N.lerp(V(0, 1, 0), 0.6).normalize(); }
      let A = randDir(R);
      A.addScaledVector(N, -A.dot(N));
      if (A.lengthSq() < 1e-4) continue;
      A.normalize().add(d.clone().addScaledVector(N, -d.dot(N)).multiplyScalar(0.8)).normalize();
      const B = V().crossVectors(N, A).normalize().multiplyScalar(size);
      A.multiplyScalar(size);
      fol.card(p.clone().addScaledVector(A, -0.5), A, B, { cell: S.cells[Math.floor(R() * S.cells.length)], flip: R() < 0.5, sway: 0.6 + 0.4 * R(), phase: R() * 6.28, kind: S.kind + far, nrm, ao });
    }
  }
  // flowering shoots over the crown's skin, where they are seen, pointing out and up from it
  if (S.bloom)
    for (const c of clumps) {
      const n = Math.max(2, Math.round(c.r * c.r * S.dens * S.bloom.n * CARD_N[lod]));
      const nrm = mkNrm(c);
      const out = V().subVectors(c.c, crownC).normalize();
      for (let i = 0; i < n; i++) {
        const d = randDir(R);
        if (d.dot(out) < -0.1) d.addScaledVector(out, -2 * d.dot(out));
        const p = c.c.clone().addScaledVector(d, c.r * (0.75 + 0.3 * R()));
        if (clumps.some((o) => o !== c && o.c.distanceTo(p) < o.r * 0.6)) continue;
        const size = rr(S.bloom.size) * CARD_S[lod];
        const Nn = d.clone().add(randDir(R).multiplyScalar(0.6)).normalize();
        const A = d.clone().add(V(0, S.bloom.up, 0)).add(randDir(R).multiplyScalar(0.35));
        A.addScaledVector(Nn, -A.dot(Nn));
        if (A.lengthSq() < 1e-4) continue;
        A.normalize();
        const B = V().crossVectors(Nn, A).normalize().multiplyScalar(size);
        A.multiplyScalar(size);
        fol.card(p.clone().addScaledVector(A, -0.35), A, B, { cell: S.bloom.cell, flip: R() < 0.5, sway: 0.6 + 0.3 * R(), phase: R() * 6.28, kind: S.kind + far, nrm, ao: (q) => Math.min(1, aoF(q) * 1.15) });
      }
    }
  // seed on the twig tips round the crown's skin, for when the leaves are down
  if (S.seeds)
    for (const c of clumps) {
      const n = Math.max(1, Math.round(c.r * c.r * S.dens * S.seeds.n * CARD_N[lod]));
      const nrm = mkNrm(c);
      const out = V().subVectors(c.c, crownC).normalize();
      for (let i = 0; i < n; i++) {
        const d = randDir(R);
        if (d.dot(out) < 0) d.addScaledVector(out, -2 * d.dot(out));
        const p = c.c.clone().addScaledVector(d, c.r * (0.7 + 0.35 * R()));
        const size = rr(S.seeds.size) * CARD_S[lod];
        const Nn = d.clone().add(randDir(R).multiplyScalar(0.55)).normalize();
        const A = d.clone().add(V(0, 0.5, 0));
        A.addScaledVector(Nn, -A.dot(Nn));
        if (A.lengthSq() < 1e-4) continue;
        A.normalize();
        const B = V().crossVectors(Nn, A).normalize().multiplyScalar(size);
        A.multiplyScalar(size);
        fol.card(p.clone().addScaledVector(A, -0.3), A, B, { cell: S.seeds.cell, flip: R() < 0.5, sway: 0.6, phase: R() * 6.28, kind: S.kind + far, nrm, ao: aoF });
      }
    }
  return { wood: wood.geometry(), foliage: fol.geometry(), height: hi.y, radius: Math.max(crownH.x, crownH.z) };
}

// a camphor's crown: one broad dome, low and wide or rounder and taller, never quite symmetric; leaf clumps tile its
// shell a little inside it so the surface heaves, and a few more fill its heart
function domeCrown(seed, S, lod) {
  const R = rngf(seed * 7 + S.kind * 977);
  const rr = (a) => a[0] + R() * (a[1] - a[0]);
  const wood = new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const habit = R();
  const rx = rr(S.crownR), rz = rx * (0.85 + R() * 0.3), ry = rx * (S.ry ? lerp(S.ry[0], S.ry[1], habit) : lerp(0.5, 0.78, habit));
  const H = rr(S.trunkH) * lerp(0.9, 1.15, habit), r0 = rr(S.trunkR);
  const tp = curve(V(0, -0.3, 0), V((R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3), H, 5, V(0, 0, 0), R, 0.12);
  wood.tube(tp, tp.map((_, i) => r0 * (1 - 0.25 * i / (tp.length - 1)) * (i === 0 ? 1.4 : 1)), [12, 6, 4][lod], { sway: () => 0, phase: R() * 6.28, kind: S.bark + far, ao: (p) => 0.5 + 0.3 * smooth(p.y, 0, H), gnarl: 0.07, v0: R() * 5 });
  const top = tp[tp.length - 1];
  const E = V(top.x + (R() - 0.5) * rx * 0.25, top.y + ry * 0.62, top.z + (R() - 0.5) * rz * 0.25);
  // a few broad swells and dips round the rim and over the top, so no two domes share a silhouette
  const p1 = R() * 6.28, p2 = R() * 6.28, a1 = 0.06 + R() * 0.07, a2 = 0.04 + R() * 0.05;
  const onE = (az, el, k0) => {
    const k = k0 * (1 + a1 * Math.sin(2 * az + p1) + a2 * Math.sin(3 * az + p2 + 2 * el));
    return V(E.x + Math.cos(az) * Math.cos(el) * rx * k, E.y + Math.sin(el) * ry * k, E.z + Math.sin(az) * Math.cos(el) * rz * k);
  };
  // limbs fork low off the trunk and climb out toward the dome's flanks
  const limbPts = [];
  const nl = Math.floor(rr(S.limbs) + 0.5);
  for (let b = 0; b < nl; b++) {
    const az = (b / nl) * Math.PI * 2 + R() * 0.7;
    const goal = onE(az, 0.1 + R() * 0.45, 0.6 + R() * 0.15);
    const start = top.clone().add(V(0, -R() * H * 0.3, 0));
    const dist = goal.distanceTo(start);
    const lp = curve(start, goal.clone().sub(start).add(V(0, dist * 0.35, 0)), dist * 1.08, 6, V(0, -S.grav, 0), R, S.wander);
    wood.tube(lp, lp.map((_, i) => lerp(r0 * 0.55, r0 * 0.14, i / (lp.length - 1))), [8, 5, 3][lod], { sway: (i) => i * 0.02, phase: R() * 6.28, kind: S.bark + far, ao: () => 0.55, gnarl: 0.05, v0: R() * 5 });
    lp.forEach((p, i) => { if (i > 1) limbPts.push(p); });
  }
  // the shell's clumps, spread evenly over all but the underside, then the heart's
  const cr = (S.clumpR[0] + S.clumpR[1]) / 2;
  const p16 = 1.6, area = 4 * Math.PI * Math.pow((Math.pow(rx * rz, p16) + Math.pow(rx * ry, p16) + Math.pow(rz * ry, p16)) / 3, 1 / p16) * 0.8;
  const N = Math.round(area / (1.9 * cr * cr));
  const clumps = [];
  const off = R() * 6.28;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i + 0.5) / N * 1.38;
    const az = i * 2.39996 + off + (R() - 0.5) * 0.35;
    const el = Math.asin(Math.max(-1, Math.min(1, y))) + (R() - 0.5) * 0.12;
    clumps.push({ c: onE(az, el, 0.84 + R() * 0.1), r: rr(S.clumpR), heart: false });
  }
  for (let i = 0; i < 5; i++) clumps.push({ c: onE(R() * 6.28, -0.1 + R() * 0.6, 0.4 + R() * 0.15), r: cr * 1.2, heart: true });
  if (lod === 0)
    for (const c of clumps) {
      if (c.heart) continue;
      const from = limbPts.reduce((a, p) => (p.distanceToSquared(c.c) < a.distanceToSquared(c.c) ? p : a));
      wood.tube([from.clone(), from.clone().lerp(c.c, 0.5).add(V(0, 0.25, 0)), c.c.clone()], [r0 * 0.09, r0 * 0.06, r0 * 0.03], 4, { sway: (i) => 0.06 * i, phase: 0, kind: S.bark, ao: () => 0.55 });
    }
  const q = V();
  const mkNrm = (c) => (p) => {
    q.set((p.x - E.x) / rx, (p.y - E.y) / ry, (p.z - E.z) / rz);
    return V().subVectors(p, c.c).normalize().multiplyScalar(0.55).addScaledVector(q.normalize(), 0.45).normalize();
  };
  const aoF = (p) => {
    q.set((p.x - E.x) / rx, (p.y - E.y) / ry, (p.z - E.z) / rz);
    const r = q.length();
    return (0.22 + 0.78 * smooth(r, 0.3, 1.0)) * (0.66 + 0.34 * smooth(q.y, -0.8, 0.6));
  };
  let hiY = 0;
  for (const c of clumps) {
    const n = Math.max(3, Math.round(c.r * c.r * S.dens * CARD_N[lod] * (c.heart ? 0.35 : 1)));
    const nrm = mkNrm(c);
    const ao = (p) => aoF(p) * (0.55 + 0.45 * smooth(p.distanceTo(c.c) / c.r, 0.35, 1.0));
    for (let i = 0; i < n; i++) {
      const d = randDir(R);
      d.y = d.y * 0.85 + 0.12;
      d.normalize();
      const p = c.c.clone().addScaledVector(d, c.r * (0.4 + 0.6 * Math.pow(R(), 0.6)));
      // buried inside a neighbour: never seen, only paid for
      if (clumps.some((o) => o !== c && o.c.distanceTo(p) < o.r * 0.55)) continue;
      const size = rr(S.card) * CARD_S[lod];
      // the card lies across the clump's surface, its spray pointing on out of the clump
      const Nn = d.clone().add(randDir(R).multiplyScalar(0.55)).normalize();
      let A = randDir(R);
      A.addScaledVector(Nn, -A.dot(Nn));
      if (A.lengthSq() < 1e-4) continue;
      A.normalize().add(d.clone().addScaledVector(Nn, -d.dot(Nn)).multiplyScalar(0.8)).normalize();
      const B = V().crossVectors(Nn, A).normalize().multiplyScalar(size);
      A.multiplyScalar(size);
      fol.card(p.clone().addScaledVector(A, -0.5), A, B, { cell: S.cells[Math.floor(R() * S.cells.length)], flip: R() < 0.5, sway: 0.6 + 0.4 * R(), phase: R() * 6.28, kind: S.kind + far, nrm, ao });
      hiY = Math.max(hiY, p.y);
    }
  }
  // flowers laid over the leaves on the crown's outer skin, where they are seen
  if (S.flowers)
    for (const c of clumps) {
      if (c.heart) continue;
      const n = Math.max(1, Math.round(c.r * c.r * S.dens * S.flowers.n * CARD_N[lod]));
      const nrm = mkNrm(c);
      const out = V(c.c.x - E.x, c.c.y - E.y, c.c.z - E.z).normalize();
      for (let i = 0; i < n; i++) {
        const d = randDir(R);
        if (d.dot(out) < -0.1) d.addScaledVector(out, -2 * d.dot(out));
        const p = c.c.clone().addScaledVector(d, c.r * (0.8 + 0.25 * R()));
        if (clumps.some((o) => o !== c && o.c.distanceTo(p) < o.r * 0.7)) continue;
        const size = rr(S.flowers.size) * CARD_S[lod];
        const Nn = d.clone().add(randDir(R).multiplyScalar(0.55)).normalize();
        let A = randDir(R);
        A.addScaledVector(Nn, -A.dot(Nn));
        if (A.lengthSq() < 1e-4) continue;
        A.normalize();
        const B = V().crossVectors(Nn, A).normalize().multiplyScalar(size);
        A.multiplyScalar(size);
        fol.card(p.clone().addScaledVector(A, -0.5), A, B, { cell: S.flowers.cell, flip: R() < 0.5, sway: 0.6 + 0.4 * R(), phase: R() * 6.28, kind: S.kind + far, nrm, ao: aoF });
      }
    }
  return { wood: wood.geometry(), foliage: fol.geometry(), height: hiY, radius: Math.max(rx, rz) };
}


// ------------------------------------------------------------------ plum (梅)
// An old garden plum: a short trunk leaning off true, a few crooked limbs of straight runs that turn at sharp elbows,
// side branches as angular, and from them long straight shoots held up at a slant. In winter the blossom sits right on
// the bare wood: cards of flowering twig laid along the shoots and spurs. Spring to autumn a light crown of leaves.
// n straight runs from p0, turning by up to `turn` at each elbow, lifted a little each time
function zig(p0, dir, len, n, turn, lift, R) {
  const pts = [p0.clone()];
  const d = dir.clone().normalize(), p = p0.clone();
  for (let i = 0; i < n; i++) {
    if (i) d.addScaledVector(randDir(R), turn).add(V(0, lift, 0)).normalize();
    const L = (len / n) * (0.7 + 0.6 * R());
    pts.push(p.clone().addScaledVector(d, L * 0.5));
    p.addScaledVector(d, L);
    pts.push(p.clone());
  }
  return pts;
}

// red blossom, or pale (pink or white, the shader picks by tree)
export function plum(seed, lod = 0, pale = false) {
  const R = rngf(seed * 11 + 3);
  const rr = (a, b) => a + R() * (b - a);
  const wood = new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const r0 = rr(0.13, 0.18);
  const lean = rr(0.25, 0.5), laz = R() * 6.28;
  const tp = zig(V(0, -0.25, 0), V(Math.cos(laz) * Math.sin(lean), Math.cos(lean), Math.sin(laz) * Math.sin(lean)), rr(1.1, 1.6), 3, 0.3, 0.12, R);
  const tube = (pts, ra, rb, sides, sw, ph) => wood.tube(pts, pts.map((_, i) => lerp(ra, rb, i / (pts.length - 1)) * (i === 0 && ra > 0.1 ? 1.3 : 1)), sides, { sway: (i) => (sw * i) / (pts.length - 1), phase: ph, kind: K.plumBark + far, ao: (p) => 0.45 + 0.35 * smooth(p.y, 0, 3), gnarl: sides > 4 ? 0.16 : 0, v0: R() * 5 });
  tube(tp, r0 * 1.2, r0 * 0.75, [10, 6, 4][lod], 0, 0);
  const shoots = [], spurs = [], limbs = [];
  const shoot = (a, parent, ph) => {
    const d = V(0, rr(0.45, 1.1), 0).addScaledVector(parent, 0.8).addScaledVector(randDir(R), 0.55).normalize();
    shoots.push({ a: a.clone(), d, L: rr(0.5, 1.1), ph });
  };
  const nl = 3 + Math.floor(R() * 2.5);
  for (let b = 0; b < nl; b++) {
    // the limbs crowd the side the trunk leans to (欹)
    const az = laz + ((b + 0.5) / nl - 0.5) * 4.2 + (R() - 0.5) * 0.6;
    const elev = rr(0.3, 0.9);
    const ph = R() * 6.28;
    const lp = zig(along(tp, 0.62 + R() * 0.38), V(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)), rr(1.7, 2.6), 4, 0.95, 0.1, R);
    tube(lp, r0 * 0.62, r0 * 0.16, [7, 5, 3][lod], 0.06, ph);
    limbs.push({ pts: lp, ph });
    for (let j = 2; j < lp.length; j += 2) {
      const d0 = lp[j].clone().sub(lp[j - 1]).normalize();
      const ns = j === lp.length - 1 ? 1 : R() < 0.7 ? 1 : 2;
      for (let k = 0; k < ns; k++) {
        const sp = zig(lp[j], d0.clone().addScaledVector(randDir(R), 1.0).add(V(0, 0.25, 0)), rr(0.6, 1.2), 2, 0.8, 0.1, R);
        if (lod < 2) tube(sp, r0 * 0.2, r0 * 0.07, lod ? 3 : 4, 0.1, ph);
        spurs.push({ pts: sp, ph });
        const ds = sp[sp.length - 1].clone().sub(sp[sp.length - 2]).normalize();
        for (let m = 2 + Math.floor(R() * 2); m > 0; m--) shoot(along(sp, 0.35 + R() * 0.65), ds, ph);
      }
    }
    const dl = lp[lp.length - 1].clone().sub(lp[lp.length - 2]).normalize();
    for (let m = 3 + Math.floor(R() * 2); m > 0; m--) shoot(along(lp, 0.35 + R() * 0.65), dl, ph);
  }
  // the crown's volume, for the cards' lighting
  const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
  for (const s of shoots) { lo.min(s.a); hi.max(s.a.clone().addScaledVector(s.d, s.L)); lo.min(s.a.clone().addScaledVector(s.d, s.L)); }
  for (const s of spurs) for (const p of s.pts) { lo.min(p); hi.max(p); }
  const C = lo.clone().add(hi).multiplyScalar(0.5), H = hi.clone().sub(lo).multiplyScalar(0.5).addScalar(0.3);
  const q = V();
  const nrm = (p) => { q.subVectors(p, C).divide(H); return q.normalize().multiplyScalar(0.75).add(V(0, 0.35, 0)).normalize(); };
  const ao = (p) => { q.subVectors(p, C).divide(H); return (0.35 + 0.65 * smooth(q.length(), 0.2, 1.0)) * (0.7 + 0.3 * smooth(q.y, -0.8, 0.6)); };
  // a card of blossoming twig laid along a run of wood, crossed near by so it never vanishes edge on
  const across = V();
  const bloom = (a, d, L, ph, crossed) => {
    across.crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize().applyAxisAngle(d, R() * 3.14);
    const A = d.clone().multiplyScalar(L);
    for (let k = 0; k < (crossed ? 2 : 1); k++) {
      const B = (k ? V().crossVectors(d, across) : across.clone()).normalize().multiplyScalar(L);
      fol.card(a.clone().addScaledVector(A, -0.04), A, B, { cell: CELL.plumBlossom, flip: R() < 0.5, sway: 0.5 + 0.3 * R(), phase: ph + R(), kind: (pale ? K.plumPale : K.plum) + far, nrm, ao });
    }
  };
  const S1 = [1, 1, 1.3][lod];
  for (const s of shoots) {
    if (lod === 0) wood.tube([s.a, s.a.clone().addScaledVector(s.d, s.L * 0.5), s.a.clone().addScaledVector(s.d, s.L)], [0.01, 0.007, 0.004], 3, { sway: (i) => 0.08 * i, phase: s.ph, kind: K.plumBark, ao: () => 0.7 });
    bloom(s.a, s.d, s.L * 1.05 * S1, s.ph, lod === 0);
  }
  // the outer runs of the limbs flower too
  for (const s of limbs)
    for (let j = 2; j + 2 < s.pts.length; j += 2) {
      const a = s.pts[j], b = s.pts[j + 2];
      bloom(a, b.clone().sub(a).normalize(), a.distanceTo(b) * 1.05, s.ph, lod === 0);
    }
  if (lod < 2)
    for (const s of spurs)
      for (let j = 0; j + 2 < s.pts.length; j += 2) {
        const a = s.pts[j], b = s.pts[j + 2];
        bloom(a, b.clone().sub(a).normalize(), a.distanceTo(b) * 1.1, s.ph, lod === 0);
      }
  // leaves round the shoots and spurs
  const leafAt = (p, ph) => {
    const size = rr(0.32, 0.42) * CARD_S[lod];
    const N = nrm(p).add(randDir(R).multiplyScalar(0.6)).normalize();
    let A = randDir(R);
    A.addScaledVector(N, -A.dot(N));
    if (A.lengthSq() < 1e-4) return;
    A.normalize();
    const B = V().crossVectors(N, A).normalize().multiplyScalar(size);
    A.multiplyScalar(size);
    fol.card(p.clone().addScaledVector(A, -0.3), A, B, { cell: CELL.peach, flip: R() < 0.5, sway: 0.6 + 0.4 * R(), phase: ph + R() * 6.28, kind: (pale ? K.plumPale : K.plum) + far, nrm, ao });
  };
  for (const s of shoots) {
    const n = Math.max(1, Math.round(7 * CARD_N[lod]));
    for (let i = 0; i < n; i++) leafAt(s.a.clone().addScaledVector(s.d, s.L * (0.2 + 0.8 * R())).add(randDir(R).multiplyScalar(0.12)), s.ph);
  }
  for (const s of spurs) {
    const n = Math.round(4 * CARD_N[lod]);
    for (let i = 0; i < n; i++) leafAt(along(s.pts, 0.3 + 0.7 * R()).add(randDir(R).multiplyScalar(0.15)), s.ph);
  }
  return { wood: wood.geometry(), foliage: fol.geometry(), height: hi.y, radius: Math.max(H.x, H.z) - 0.3 };
}

// ------------------------------------------------------------------ ginkgo (银杏)
// A tall straight leader with branches in tiers up it, long and nearly level low down, short and rising near the
// top, so the crown is an open cone. The leaves come in rosettes on short spurs all along the branches: a clumpy,
// see-through crown that turns a clear butter yellow all at once, then drops into a carpet.
export function ginkgo(seed, lod = 0) {
  const R = rngf(seed * 17 + 9);
  const rr = (a, b) => a + R() * (b - a);
  const wood = new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const H = rr(8.5, 10), r0 = rr(0.3, 0.36);
  const tp = curve(V(0, -0.3, 0), V((R() - 0.5) * 0.08, 1, (R() - 0.5) * 0.08), H, 8, V(0, 0, 0), R, 0.04);
  wood.tube(tp, tp.map((_, i) => r0 * (1 - 0.85 * i / (tp.length - 1)) * (i === 0 ? 1.35 : 1)), [12, 6, 4][lod], { sway: (i) => i * 0.008, phase: R() * 6.28, kind: K.bark + far, ao: (p) => 0.5 + 0.3 * smooth(p.y, 0, H), gnarl: 0.06, v0: R() * 5 });
  const clumps = [];
  const nb = Math.round(rr(13, 17));
  for (let b = 0; b < nb; b++) {
    const u = b / (nb - 1), t = 0.28 + 0.66 * u + (R() - 0.5) * 0.03;
    const az = b * 2.39996 + R() * 0.6, elev = lerp(0.3, 0.95, u) + (R() - 0.5) * 0.2;
    const L = lerp(4.2, 1.3, Math.pow(u, 0.85)) * rr(0.8, 1.1);
    const dir = V(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
    const lp = curve(along(tp, t), dir, L, 5, V(0, -0.12, 0), R, 0.14);
    const ph = R() * 6.28;
    wood.tube(lp, lp.map((_, i) => lerp(r0 * lerp(0.42, 0.2, u), r0 * 0.05, i / (lp.length - 1))), [6, 4, 3][lod], { sway: (i) => i * 0.025, phase: ph, kind: K.bark + far, ao: () => 0.6, gnarl: 0.03, v0: R() * 5 });
    // spur-clad all along: a clump every metre or so, and short side branches off the longer ones
    for (let f = 1; f > 0.2; f -= 0.8 / Math.max(1, L)) clumps.push({ c: along(lp, f).add(V(0, 0.15, 0)), r: rr(0.8, 1.05) * lerp(1, 0.8, u), ph });
    for (let k = 0; k < Math.floor(L / 1.3); k++) {
      const st = along(lp, 0.3 + R() * 0.5), d2 = dir.clone().add(randDir(R).multiplyScalar(0.9)).add(V(0, 0.3, 0)).normalize();
      const sp = curve(st, d2, rr(0.8, 1.5), 3, V(0, -0.1, 0), R, 0.2);
      if (lod < 2) wood.tube(sp, sp.map((_, i) => lerp(r0 * 0.09, r0 * 0.03, i / (sp.length - 1))), lod ? 3 : 4, { sway: (i) => 0.04 + i * 0.03, phase: ph, kind: K.bark + far, ao: () => 0.6 });
      clumps.push({ c: sp[sp.length - 1].clone(), r: rr(0.7, 0.9), ph });
    }
  }
  clumps.push({ c: tp[tp.length - 1].clone().add(V(0, 0.3, 0)), r: 0.85, ph: 0 });
  const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
  for (const c of clumps) { lo.min(c.c.clone().subScalar(c.r)); hi.max(c.c.clone().addScalar(c.r)); }
  const C = lo.clone().add(hi).multiplyScalar(0.5), Hc = hi.clone().sub(lo).multiplyScalar(0.5);
  const q = V();
  const mkNrm = (c) => (p) => { q.subVectors(p, C).divide(Hc); return V().subVectors(p, c.c).normalize().multiplyScalar(0.55).addScaledVector(q.normalize(), 0.45).normalize(); };
  const aoF = (p) => { q.subVectors(p, C).divide(Hc); return (0.42 + 0.58 * smooth(q.length(), 0.2, 1.0)) * (0.75 + 0.25 * smooth(q.y, -0.9, 0.5)); };
  for (const c of clumps) {
    const n = Math.max(2, Math.round(c.r * c.r * 26 * CARD_N[lod]));
    const nrm = mkNrm(c);
    const ao = (p) => aoF(p) * (0.6 + 0.4 * smooth(p.distanceTo(c.c) / c.r, 0.3, 1.0));
    for (let i = 0; i < n; i++) {
      const d = randDir(R);
      d.y = d.y * 0.8 + 0.15;
      d.normalize();
      const p = c.c.clone().addScaledVector(d, c.r * (0.35 + 0.65 * Math.pow(R(), 0.6)));
      const size = rr(0.55, 0.75) * CARD_S[lod];
      const Nn = d.clone().add(randDir(R).multiplyScalar(0.55)).normalize();
      let A = randDir(R);
      A.addScaledVector(Nn, -A.dot(Nn));
      if (A.lengthSq() < 1e-4) continue;
      A.normalize().add(d.clone().addScaledVector(Nn, -d.dot(Nn)).multiplyScalar(0.8)).normalize();
      const B = V().crossVectors(Nn, A).normalize().multiplyScalar(size);
      A.multiplyScalar(size);
      fol.card(p.clone().addScaledVector(A, -0.5), A, B, { cell: CELL.ginkgo, flip: R() < 0.5, sway: 0.6 + 0.4 * R(), phase: c.ph + R() * 6.28, kind: K.ginkgo + far, nrm, ao });
    }
  }
  return { wood: wood.geometry(), foliage: fol.geometry(), height: hi.y, radius: Math.max(Hc.x, Hc.z) };
}

// ------------------------------------------------------------------ Boston ivy (爬山虎)
// Built flat in its wall's plane (x along the wall, y up from its foot, +z out of it): a stem or two from the foot
// that climb and fork into a fan, the leaves lapped over them like tiles, thinning out toward the fan's ragged edge.
export function ivy(seed, lod = 0, W = 4, Hh = 5) {
  const R = rngf(seed * 19 + 7);
  const rr = (a, b) => a + R() * (b - a);
  const wood = new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const stems = [];
  const reach = rr(0.8, 1.0) * Hh;
  // a run of stem from p, at a from the vertical; it forks at its end, the forks splaying out
  const grow = (p, a, depth) => {
    const L = rr(0.9, 1.5), pts = [p.clone()];
    let ang = a;
    for (let i = 0; i < 6; i++) {
      ang += (R() - 0.5) * 0.35;
      const q = pts[pts.length - 1].clone().add(V(Math.sin(ang) * L / 6, Math.cos(ang) * L / 6, 0));
      if (q.y > reach || Math.abs(q.x) > W / 2) break;
      pts.push(q);
    }
    if (pts.length < 3) return;
    stems.push({ pts, depth });
    const end = pts[pts.length - 1];
    if (depth > 6 || stems.length > 70) return;
    const two = R() < 0.7;
    for (let k = 0; k < (two ? 2 : 1); k++) grow(end, ang + (two ? (k ? 1 : -1) * rr(0.3, 0.7) : (R() - 0.5) * 0.4), depth + 1);
  };
  for (let i = 0, n = 2 + Math.floor(R() * 2); i < n; i++) grow(V((R() - 0.5) * W * 0.35, 0, 0.03), (R() - 0.5) * 0.7, 0);
  for (const s of stems) {
    if (lod === 2 || (lod === 1 && s.depth > 2)) continue;
    const r = 0.028 * Math.pow(0.72, s.depth);
    wood.tube(s.pts, s.pts.map(() => r), lod ? 3 : 4, { sway: () => 0, phase: 0, kind: K.ivyStem + far, ao: () => 0.6 });
  }
  const Nw = V(0, 0, 1);
  for (const s of stems) {
    // fewer leaves out at the fan's edge
    const per = (7.5 - 0.6 * s.depth) * CARD_N[lod];
    let len = 0;
    for (let i = 1; i < s.pts.length; i++) len += s.pts[i].distanceTo(s.pts[i - 1]);
    const n = Math.max(lod === 2 ? 0 : 1, Math.round(len * per));
    const dir = s.pts[s.pts.length - 1].clone().sub(s.pts[0]).normalize();
    for (let i = 0; i < n; i++) {
      const p = along(s.pts, (i + R()) / n).add(V((R() - 0.5) * 0.45, (R() - 0.5) * 0.25, 0.04 + R() * 0.12));
      const size = rr(0.6, 0.9) * CARD_S[lod];
      const A = dir.clone().applyAxisAngle(Nw, (R() - 0.5) * 1.6).add(V(0, 0, rr(-0.05, 0.25))).normalize();
      const N = V((R() - 0.5) * 0.4, rr(0.1, 0.4), 1).normalize();
      const B = V().crossVectors(N, A).normalize().multiplyScalar(size);
      A.multiplyScalar(size);
      const ao = 0.62 + 0.3 * R();
      fol.card(p.clone().addScaledVector(A, -0.15), A, B, { cell: CELL.ivy, flip: R() < 0.5, sway: 0.4 + 0.3 * R(), phase: R() * 6.28, kind: K.ivy + far, nrm: () => N, ao: () => ao });
    }
  }
  return { wood: wood.geometry(), foliage: fol.geometry(), height: Hh, radius: 0.4 };
}

// ------------------------------------------------------------------ wisteria (紫藤)
// An old vine trained on something: two stems twining up from the foot, then runs trained level along what holds it
// (under a wall's eaves, along a bridge's balustrade). From the runs hang, in spring, a curtain of racemes in layers
// out from the wall, and through the summer a curtain of long pinnate leaves; in winter the bare rope of the stems.
// runs: polylines of the trained stems; out: unit vector away from what holds the vine
function wisteriaOn(R, lod, root, top, runs, outW, o = {}) {
  const rr = (a, b) => a + R() * (b - a);
  const outAt = typeof outW === 'function' ? outW : () => outW;
  let out = outAt(top);
  const wood = o.wood ?? new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const ph = R() * 6.28;
  const sides = [6, 4, 3][lod];
  // the twining pair: each winds round the line from the foot to the top of the climb
  const ax = V().subVectors(top, root), len = ax.length();
  ax.normalize();
  const s1 = V().crossVectors(ax, out).normalize(), s2 = V().crossVectors(ax, s1).normalize();
  for (let k = 0; k < 2; k++) {
    const pts = [];
    for (let i = 0, n = Math.max(8, Math.round(len / 0.12)); i <= n; i++) {
      const t = i / n, a = t * len * 2.6 + k * Math.PI + ph, rad = 0.05 * (1 - 0.3 * t);
      pts.push(root.clone().addScaledVector(ax, t * len).addScaledVector(s1, Math.cos(a) * rad).addScaledVector(s2, Math.sin(a) * rad));
    }
    wood.tube(pts, pts.map((_, i) => lerp(0.05, 0.035, i / (pts.length - 1)) * (k ? 0.85 : 1)), sides, { sway: () => 0, phase: ph, kind: K.vine + far, ao: () => 0.55, gnarl: 0.12, v0: R() * 5 });
  }
  const nrm = () => out.clone().add(V((R() - 0.5) * 0.5, 0.25 + R() * 0.3, (R() - 0.5) * 0.5)).normalize();
  const up = V(0, 1, 0);
  const s1c = s1.clone();
  for (const run of runs) {
    wood.tube(run, run.map((_, i) => lerp(0.04, 0.018, i / (run.length - 1))), sides, { sway: () => 0, phase: ph, kind: K.vine + far, ao: () => 0.6, gnarl: 0.08, v0: R() * 5 });
    let L = 0;
    for (let i = 1; i < run.length; i++) L += run[i].distanceTo(run[i - 1]);
    // racemes: cards of a stem's length with its racemes hanging, in two or three layers out from the wall; on the near
    // build some are turned across the curtain so it has depth seen along the wall
    const step = (o.step ?? 0.24) / CARD_N[lod] ** 0.6;
    for (let s = R() * step; s < L; s += step * (0.7 + 0.6 * R())) {
      const p = along(run, s / L), T = along(run, Math.min(1, s / L + 0.01)).sub(along(run, Math.max(0, s / L - 0.01))).normalize();
      out = outAt(p);
      const layers = lod === 2 ? 1 : 2 + (R() < 0.4 ? 1 : 0);
      for (let k = 0; k < layers; k++) {
        const size = rr(0.7, 0.95) * (lod ? CARD_S[lod] * 0.7 : 1) * (o.scale ?? 1);
        const off = 0.04 + k * 0.17 + R() * 0.12;
        const q = p.clone().addScaledVector(out, off).add(V(0, rr(-0.12, 0.06) - k * 0.08, 0));
        const A = V(0, -1, 0).addScaledVector(out, 0.12 + R() * 0.1).add(V((R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15)).normalize().multiplyScalar(size);
        const across = lod === 0 && R() < 0.22;
        const An = A.clone().normalize();
        const Bd = across ? out.clone() : T.clone().applyAxisAngle(up, (R() - 0.5) * 0.7);
        Bd.addScaledVector(An, -Bd.dot(An)).normalize().multiplyScalar(size);
        const aoV = 0.72 + 0.22 * R() - 0.08 * (layers - 1 - k);
        fol.card(q, A, Bd, { cell: CELL.wisteria, flip: R() < 0.5, sway: 1.2 + 0.6 * R(), phase: R() * 6.28, kind: K.wisteria + far, nrm, ao: () => aoV });
      }
    }
    // leaves along the run and lapped down from it
    const lstep = 0.32 / CARD_N[lod] ** 0.7;
    for (let s = R() * lstep; s < L; s += lstep * (0.7 + 0.6 * R())) {
      const p = along(run, s / L);
      out = outAt(p);
      for (let k = 0; k < 2; k++) {
        const size = rr(0.6, 0.85) * CARD_S[lod] * (o.scale ?? 1);
        const q = p.clone().addScaledVector(out, 0.05 + R() * 0.35).add(V(0, rr(-0.35, 0.2), 0));
        const N = out.clone().multiplyScalar(0.8).add(V((R() - 0.5) * 0.6, 0.4 + R() * 0.4, (R() - 0.5) * 0.6)).normalize();
        const A = V(0, -1, 0).addScaledVector(out, 0.4 + R() * 0.4).add(randDir(R).multiplyScalar(0.6));
        A.addScaledVector(N, -A.dot(N));
        if (A.lengthSq() < 1e-4) continue;
        A.normalize();
        const B = V().crossVectors(N, A).normalize().multiplyScalar(size);
        A.multiplyScalar(size);
        const aoV = 0.6 + 0.3 * R();
        fol.card(q, A, B, { cell: CELL.wisteriaLeaf, flip: R() < 0.5, sway: 0.7 + 0.4 * R(), phase: R() * 6.28, kind: K.wisteria + far, nrm: () => N, ao: () => aoV });
      }
    }
  }
  // a few leaves up the climb
  out = outAt(top);
  for (let i = 0, n = Math.round(6 * CARD_N[lod]); i < n; i++) {
    const p = root.clone().addScaledVector(ax, len * (0.3 + 0.65 * R())).addScaledVector(out, 0.08 + R() * 0.2);
    const N = out.clone().add(V(0, 0.5, 0)).normalize(), A = V(0, -1, 0).addScaledVector(s1c, R() - 0.5).normalize().multiplyScalar(0.6), B = V().crossVectors(N, A).normalize().multiplyScalar(0.6);
    fol.card(p, A, B, { cell: CELL.wisteriaLeaf, flip: R() < 0.5, sway: 0.6, phase: R() * 6.28, kind: K.wisteria + far, nrm: () => N, ao: () => 0.65 });
  }
  return { wood: wood.geometry(), foliage: fol.geometry() };
}

// on a wall, built flat in its plane as the ivy is (x along the wall, y up from its foot, +z out of it): the climb near
// one end, a run trained under the eaves the length of the wall, a second lower on a tall one
export function wisteriaWall(seed, lod = 0, W = 6, Hh = 4.8) {
  const R = rngf(seed * 29 + 11);
  const side = R() < 0.5 ? -1 : 1, x0 = side * (W / 2 - 0.45 - R() * 0.5), Ht = Hh * (0.86 + R() * 0.06);
  const ph = R() * 6.28;
  const run = (y0, xa, xb) => {
    const pts = [];
    const n = Math.max(3, Math.round(Math.abs(xb - xa) / 0.25));
    for (let i = 0; i <= n; i++) {
      const x = lerp(xa, xb, i / n);
      // sagging a little between the nails it is tied to
      const sag = 0.07 * Math.sin(Math.PI * (((x + 9) / 1.4) % 1));
      pts.push(V(x, y0 + 0.06 * Math.sin(x * 1.3 + ph) - sag, 0.13 + 0.04 * Math.sin(x * 2.1 + ph)));
    }
    return pts;
  };
  const top = V(x0 + (R() - 0.5) * 0.3, Ht, 0.13);
  const runs = [run(Ht, top.x, -side * (W / 2 - 0.3)), run(Ht, top.x, side * (W / 2 - 0.2))];
  if (Hh > 4.4) runs.push(run(Ht - 1.35, x0, -side * (W / 2 - 0.9 - R() * 0.8)));
  const g = wisteriaOn(R, lod, V(x0, -0.2, 0.1), top, runs, V(0, 0, 1));
  return { ...g, height: Hh, radius: 0.5 };
}

// along a stone bridge's balustrade, in the bridge's own frame (x along the canal, z across it, y up from the water):
// rooted on the bank by one foot of the bridge on side sx, it climbs onto the rail at the drum stone and runs along the
// rail over the crown, hanging its curtain down the outside of the balustrade and the deck band
export function wisteriaBridge(seed, lod, lay, hx, sx, sz) {
  const R = rngf(seed * 31 + 17);
  const railY = (z) => bridgeDeckAt(lay, z) + 0.15 + 0.82;
  const z0 = sz * (lay.reach - 0.55);
  const root = V(sx * (hx + 0.3), bridgeDeckAt(lay, lay.reach) - 0.15, sz * (lay.reach + 0.2));
  const top = V(sx * (hx + 0.02), railY(z0), z0);
  const pts = [], z1 = -sz * lay.R * (0.25 + R() * 0.25), n = Math.round(Math.abs(z1 - z0) / 0.22), ph = R() * 6.28;
  for (let i = 0; i <= n; i++) {
    const z = lerp(z0, z1, i / n);
    pts.push(V(sx * (hx - 0.02 + 0.05 * Math.sin(z * 1.7 + ph)), railY(z) + 0.05 + 0.04 * Math.sin(z * 2.3 + ph), z));
  }
  const g = wisteriaOn(R, lod, root, top, [pts], V(sx, 0, 0), { step: 0.2 });
  return { ...g, height: lay.crownY + 1, radius: 1 };
}

// on a pergola (花架) of rough poles: posts, two beams along it and rafters across them; the vine climbs a corner post
// and runs out along the beams and rafters, the racemes hanging under the whole roof and out round its eaves.
// Centred on its origin, long along x
export function wisteriaPergola(seed, lod = 0, Lx = 4.4, Lz = 2.4, Hp = 2.5) {
  const R = rngf(seed * 37 + 3);
  const wood = new Mesher();
  const far = lod * FAR;
  const pole = (a, b, r) => wood.tube([a, a.clone().lerp(b, 0.5).add(V((R() - 0.5) * 0.03, 0, (R() - 0.5) * 0.03)), b], [r, r * 0.92, r * 0.85], [6, 4, 3][lod], { sway: () => 0, phase: 0, kind: K.bark + far, ao: () => 0.62, gnarl: 0.05, v0: R() * 5 });
  const nPost = Lx > 3.6 ? 3 : 2, hx = Lx / 2, hz = Lz / 2;
  for (let i = 0; i < nPost; i++)
    for (const sz of [-1, 1]) {
      const x = lerp(-hx + 0.2, hx - 0.2, i / (nPost - 1));
      pole(V(x, -0.3, sz * (hz - 0.15)), V(x + (R() - 0.5) * 0.04, Hp, sz * (hz - 0.15)), 0.075);
    }
  for (const sz of [-1, 1]) pole(V(-hx - 0.25, Hp + 0.06, sz * (hz - 0.15)), V(hx + 0.25, Hp + 0.06, sz * (hz - 0.15)), 0.065);
  const nRaf = Math.round(Lx / 0.6) + 1, rafX = [];
  for (let i = 0; i < nRaf; i++) {
    const x = lerp(-hx - 0.05, hx + 0.05, i / (nRaf - 1));
    rafX.push(x);
    pole(V(x, Hp + 0.17, -hz - 0.25), V(x, Hp + 0.17, hz + 0.25), 0.045);
  }
  const seg = (a, b) => { const n = Math.max(2, Math.round(a.distanceTo(b) / 0.22)), pts = []; for (let i = 0; i <= n; i++) pts.push(a.clone().lerp(b, i / n).add(V(0, 0.03 * Math.sin(i * 1.7 + seed), 0))); return pts; };
  const y = Hp + 0.24, runs = [];
  for (const sz of [-1, 1]) runs.push(seg(V(-hx - 0.2, y, sz * (hz - 0.1)), V(hx + 0.2, y, sz * (hz - 0.1))));
  rafX.forEach((x, i) => { if (i % 2 === 0) runs.push(seg(V(x, y + 0.02, -hz - 0.2), V(x, y + 0.02, hz + 0.2))); });
  const corner = V(-hx + 0.32, -0.2, -hz + 0.05);
  // out from under the roof toward its nearest eave, and upward over it, so the curtain is fullest round the edges
  const out = (p) => { const v = V(p.x / hx, 0, p.z / hz); return v.lengthSq() < 0.04 ? V(0, 0, 1) : v.normalize(); };
  const g = wisteriaOn(R, lod, corner, V(-hx + 0.25, Hp + 0.2, -hz + 0.15), runs, out, { step: 0.26, scale: 0.95, wood });
  return { ...g, height: Hp + 0.6, radius: Math.max(hx, hz) + 0.4 };
}

// ------------------------------------------------------------------ bamboo
export function bamboo(seed, lod = 0) {
  const R = rngf(seed * 13 + 5);
  const wood = new Mesher(), fol = new Mesher();
  const far = lod * FAR;
  const n = 16 + Math.floor(R() * 10);
  let hiY = 0;
  const culms = [];
  for (let i = 0; i < n; i++) {
    const a = R() * 6.2832, rad = 1.3 * Math.sqrt(R());
    const base = V(Math.cos(a) * rad, -0.2, Math.sin(a) * rad);
    const young = R() < 0.2;
    const Hc = young ? 3 + R() * 2 : 5.5 + R() * 3.5;
    const out = V(base.x, 0, base.z).normalize();
    const dir = V(0, 1, 0).addScaledVector(out, 0.06 + rad * 0.1).add(V((R() - 0.5) * 0.08, 0, (R() - 0.5) * 0.08)).normalize();
    // straight and stiff below, the top bowing outward under its leaves
    const pts = curve(base, dir, Hc, 9, out.clone().multiplyScalar(0.25).add(V(0, -0.12, 0)), R, 0.015);
    hiY = Math.max(hiY, ...pts.map((p) => p.y));
    culms.push({ pts, out, Hc, ph: R() * 6.28, rad });
  }
  const nrm = (p) => V(p.x, 0.5 + 0.6 * smooth(p.y, 2, hiY), p.z).normalize();
  const aoF = (p) => (0.35 + 0.65 * smooth(Math.hypot(p.x, p.z), 0.2, 2.6)) * (0.7 + 0.3 * smooth(p.y, 1, hiY));
  culms.forEach((c, i) => {
    if (lod && i % 3 === 2) return;
    if (lod === 2 && i % 3 === 1) return;
    const r = 0.028 + R() * 0.018;
    wood.tube(c.pts, c.pts.map((_, k) => r * (1 - 0.4 * k / (c.pts.length - 1))), [7, 4, 3][lod], { sway: (k) => (k / c.pts.length) * 0.15, phase: c.ph, kind: K.culm + far, ao: (p) => aoF(p) * 0.9 + 0.1, uScale: 1, v0: R() * 3 });
    // leaf fans from the upper culm, drooping off short branches at the nodes
    const node = [0.2, 0.5, 1.1][lod];
    for (let h = c.Hc * 0.4; h < c.Hc + 0.1; h += node * (0.8 + R() * 0.4)) {
      const p = along(c.pts, h / c.Hc);
      const k = [3 + (R() < 0.5 ? 1 : 0), 3, 2][lod];
      for (let j = 0; j < k; j++) {
        const az = Math.atan2(c.out.z, c.out.x) + (R() - 0.5) * 3.4;
        const outH = V(Math.cos(az), 0, Math.sin(az));
        const droop = 0.25 + R() * 0.65 - (h / c.Hc) * 0.25;
        const A = outH.clone().multiplyScalar(Math.cos(droop)).add(V(0, -Math.sin(droop), 0));
        const roll = (R() - 0.5) * 1.2;
        const Bd = V(-outH.z, 0, outH.x).applyAxisAngle(A.clone().normalize(), roll);
        const size = (0.7 + R() * 0.35) * [1, 1.35, 1.9][lod] * (1.15 - 0.3 * h / c.Hc);
        // carried out from the culm on a short node branch, so the clump is feathery rather than columnar
        const reach = (0.12 + R() * 0.4) * (1 - 0.5 * h / c.Hc);
        fol.card(p.clone().addScaledVector(outH, reach).addScaledVector(A, -0.06), A.clone().multiplyScalar(size), Bd.multiplyScalar(size), { cell: R() < 0.5 ? CELL.bamboo : CELL.bambooB, flip: R() < 0.5, sway: 0.8 + 0.4 * R(), phase: c.ph + R(), kind: K.bamboo + far, nrm, ao: aoF });
      }
    }
  });
  return { wood: wood.geometry(), foliage: fol.geometry(), height: hiY, radius: 2.8 };
}
