// Boatbuilding: planks, ribs, decks, awnings, lashings and what lies aboard, as pieces of geometry.
import * as THREE from 'three';
import { chamferBoxGeometry } from '../../town/kit/shapes.js';

export const hash1 = (x) => { const v = Math.sin(x * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
export const PI = Math.PI;

// ------------------------------------------------------------------ building pieces
// list of [geometry, matrix, part, bone]; out: positions, normals, aPart (colour class), aBone (how it moves). tx: also
// aTx, taken from the geometry's own 'tx' or, for a plain solid, laid out with the grain along its longest side
export function mergeGeos(list, tx = false) {
  const pos = [], nrm = [], part = [], bone = [], idx = [], txs = [];
  const _n = new THREE.Matrix3();
  const v = new THREE.Vector3(), w = new THREE.Vector3(), s = new THREE.Vector3();
  let piece = 0;
  for (const [g, m, id, b = 0] of list) {
    const p = g.attributes.position, n = g.attributes.normal;
    _n.getNormalMatrix(m);
    const base = pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      w.fromBufferAttribute(n, i).applyMatrix3(_n).normalize();
      pos.push(v.x, v.y, v.z); nrm.push(w.x, w.y, w.z); part.push(id); bone.push(typeof b === 'function' ? b(v.x, v.y, v.z) : b);
    }
    if (tx) {
      const t = g.attributes.tx, h = hash1(++piece * 3.7), num = h < 0.5 ? h * 0.9 : 0.1 + h * 0.9; // (0.5 marks a surface shaped as one sheet)
      if (t) for (let i = 0; i < p.count; i++) txs.push(t.getX(i), t.getY(i), t.getZ(i) >= 0 ? t.getZ(i) : num);
      else {
        g.computeBoundingBox();
        s.setFromMatrixScale(m);
        const e = g.boundingBox.getSize(w).multiply(s).toArray(), k = e.indexOf(Math.max(...e)), f = s.toArray();
        for (let i = 0; i < p.count; i++) {
          const q = [p.getX(i) * f[0], p.getY(i) * f[1], p.getZ(i) * f[2]], c = (k + 1) % 3, d = (k + 2) % 3;
          const N = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs);
          // across: the way that lies in the face; round a turned piece, both ways together
          txs.push(q[k], N[c] < 0.05 ? q[c] : N[d] < 0.05 ? q[d] : q[c] + q[d], num);
        }
      }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  out.setAttribute('aBone', new THREE.Float32BufferAttribute(bone, 1));
  if (tx) out.setAttribute('aTx', new THREE.Float32BufferAttribute(txs, 3));
  out.setIndex(idx);
  return out;
}
export const M = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// a cylinder from a to b (points), radii at each end
const _ya = new THREE.Vector3(0, 1, 0);
export function rod(a, b, ra, rb, seg = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  const len = d.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(_ya, d.normalize());
  return [g, new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))];
}

// a surface over (0..1, 0..1) from f(a, b) -> [x, y, z, along, across, piece]
export function sheet(nx, nz, f, flip = false) {
  const pos = [], tx = [], idx = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const q = f(i / nx, j / nz); pos.push(q[0], q[1], q[2]); tx.push(q[3] ?? 0, q[4] ?? 0, q[5] ?? -1); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = i * (nz + 1) + j, c = a + nz + 1;
    if (flip) idx.push(a, c, a + 1, a + 1, c, c + 1); else idx.push(a, a + 1, c, a + 1, c + 1, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('tx', new THREE.Float32BufferAttribute(tx, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// a sawn board, its arrises taken off by c metres
export function board(sx, sy, sz, c = 0.005) {
  const g = chamferBoxGeometry(), p = g.attributes.position, n = g.attributes.normal, S = [sx, sy, sz];
  const k = Math.min(c, 0.3 * Math.min(sx, sy, sz));
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], m = [n.getX(i), n.getY(i), n.getZ(i)];
    for (let a = 0; a < 3; a++) q[a] = q[a] * S[a] - Math.sign(q[a]) * (1 - Math.abs(m[a])) * k;
    p.setXYZ(i, q[0], q[1], q[2]);
  }
  return g;
}
// a round bar along a path of points, r metres thick (or r(t), t 0..1 along it), its ends closed
export function bar(path, r, seg = 6, piece = -1) {
  const P = path.map((q) => new THREE.Vector3(...q)), pos = [], nrm = [], tx = [], idx = [];
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), d = new THREE.Vector3();
  const R = typeof r === 'function' ? r : () => r;
  let s = 0;
  P.forEach((q, i) => {
    T.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize();
    if (i === 0) N.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0);
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(T, N);
    if (i) s += q.distanceTo(P[i - 1]);
    const rr = R(i / (P.length - 1));
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * PI * 2;
      d.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      pos.push(q.x + d.x * rr, q.y + d.y * rr, q.z + d.z * rr); nrm.push(d.x, d.y, d.z); tx.push(s, a * rr, piece);
    }
  });
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, c = a + seg + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  for (const [i, sg] of [[0, -1], [P.length - 1, 1]]) {
    T.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize().multiplyScalar(sg);
    const o = pos.length / 3;
    pos.push(P[i].x, P[i].y, P[i].z); nrm.push(T.x, T.y, T.z); tx.push(0, 0, piece);
    for (let k = 0; k <= seg; k++) { const a = (i * (seg + 1) + k) * 3; pos.push(pos[a], pos[a + 1], pos[a + 2]); nrm.push(T.x, T.y, T.z); tx.push(0.02, 0.02, piece); }
    for (let k = 0; k < seg; k++) sg > 0 ? idx.push(o, o + 1 + k, o + 2 + k) : idx.push(o, o + 2 + k, o + 1 + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('tx', new THREE.Float32BufferAttribute(tx, 3));
  g.setIndex(idx);
  return g;
}
// a smooth path through points, n steps
export const curve = (pts, n) => new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'centripetal').getPoints(n).map((q) => q.toArray());
// rope wound n turns round the line a-b (radius R from it) over the stretch f0..f1 of it
export function winding(a, b, f0, f1, R, n, r = 0.0055, seg = 5) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), T = D.clone().normalize();
  const N = new THREE.Vector3(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); N.addScaledVector(T, -N.dot(T)).normalize();
  const B = new THREE.Vector3().crossVectors(T, N), path = [], q = new THREE.Vector3(), K = n * 8;
  for (let i = 0; i <= K; i++) { const t = i / K, w = t * n * PI * 2; q.copy(A).addScaledVector(D, f0 + (f1 - f0) * t).addScaledVector(N, Math.cos(w) * R).addScaledVector(B, Math.sin(w) * R); path.push(q.toArray()); }
  return bar(path, r, seg);
}
// an oar's blade, len along -z from the origin, thick at its spine and thin at its edges, its end cut square and worn
export function blade(w, th, len) {
  return sheet(14, 12, (a, b) => {
    const t = a, ph = b * PI * 2;
    const ww = w * (0.32 + 0.68 * Math.min(1, t * 2.6) ** 0.7) * (t > 0.97 ? 0.93 : 1) * (t === 0 ? 0.3 : 1), tt = th * (1 - 0.6 * t) * (t === 1 ? 0.2 : 1);
    const x = Math.cos(ph), y = Math.sin(ph);
    return [(Math.sign(x) * Math.abs(x) ** 0.75 * ww) / 2, (Math.sign(y) * Math.abs(y) ** 1.2 * tt) / 2, -t * len, t * len, (x * ww) / 2, 0.37];
  });
}

// ------------------------------------------------------------------ the hull
// planked over sections sec (x of the half-beam, y from the bottom to the sheer) at nu + 1 stations over its length Lh:
// the outer skin, the inner one with its frames, the ends, a rounded gunwale and a rubbing strake below it. The strakes
// narrow toward the ends, as they do: across a plank is measured on the midship section
export function hullParts(Lh, nu, sec, half, top, bot, o) {
  const L = [], ns = sec.length - 1;
  const girth = [0];
  for (let k = 1; k <= ns; k++) girth.push(girth[k - 1] + Math.hypot((sec[k][0] - sec[k - 1][0]) * half(0), (sec[k][1] - sec[k - 1][1]) * (top(0) - bot(0))));
  const mid = girth[ns] / 2;
  const skin = (inset, flip) => sheet(nu, ns, (a, b) => {
    const u = a * 2 - 1, k = Math.round(b * ns), [sx, sy] = sec[k];
    const h = Math.max(half(u) - inset, 0.01), lo = bot(u) + inset;
    return [sx * h, lo + (top(u) - lo) * sy, (u * Lh) / 2, (u * Lh) / 2, girth[k] - mid, 0.5];
  }, flip);
  L.push([skin(0, false), M(), o.skin, 20]);
  for (const u of [-1, 1]) {
    // the section fanned from its top middle, so no slot between the sides shows the inside from ahead or astern
    L.push([sheet(ns, 1, (a, b) => { const k = Math.round(a * ns), [sx, sy] = sec[k]; return [sx * half(u) * b, b ? bot(u) + (top(u) - bot(u)) * sy : top(u), (u * Lh) / 2, sx * half(u) * b, sy * 0.4, 0.5]; }, u > 0), M(), o.skin, 20]);
  }
  // the gunwale: a heavy rounded rail capping the planks, G its half section (in from the planks' outside, up)
  const G = [[-0.026, -0.075], [-0.03, -0.02], [-0.03, 0.012], [-0.022, 0.024], [-0.008, 0.03], [0.03, 0.03], [0.044, 0.022], [0.048, 0.01], [0.048, -0.05]].map(([x, y]) => [x * o.rail, y * o.rail]);
  const gm = o.mirror ? [G[0], G[2], G[4], G[6]] : G, gs = [0];
  for (let k = 1; k < gm.length; k++) gs.push(gs[k - 1] + Math.hypot(gm[k][0] - gm[k - 1][0], gm[k][1] - gm[k - 1][1]));
  for (const sx of [-1, 1]) L.push([sheet(nu, gm.length - 1, (a, b) => {
    const u = a * 2 - 1, k = Math.round(b * (gm.length - 1)), h = half(u);
    return [sx * Math.max(h - gm[k][0], 0.004), top(u) + gm[k][1], (u * Lh) / 2, (u * Lh) / 2, gs[k], sx > 0 ? 0.3 : 0.6];
  }, sx < 0), M(), o.railPart, 20]);
  if (o.mirror) return L;
  L.push([skin(0.028, true), M(), 61, 20]);
  // the rubbing strake: a half-round pole nailed along the side, dented by landings
  const [rk, ry] = o.rub ?? [0.93, 0.66];
  for (const sx of [-1, 1]) {
    const path = [];
    for (let i = 1; i < 28; i++) { const u = (i / 28) * 2 - 1; path.push([sx * (half(u) * rk + 0.004), bot(u) + (top(u) - bot(u)) * ry, (u * Lh) / 2]); }
    L.push([bar(path, 0.021 * o.rail, 7, 0.44), M(), o.rubPart ?? 63, 20]);
  }
  // frames inside, from gunwale to gunwale
  for (const z of o.frames ?? []) {
    const u = (2 * z) / Lh, path = sec.map(([sx, sy]) => [sx * (half(u) - 0.045), bot(u) + 0.045 + (top(u) - bot(u) - 0.06) * sy, z]);
    L.push([bar(path, 0.024, 4), M(), 61, 20]);
  }
  return L;
}
// boards laid across the hull from z0 to z1, their tops at y(u), each a separate piece a little out of line
export function decking(L, Lh, half, z0, z1, y, wid, inset = 0.045, bone = 20) {
  const n = Math.max(1, Math.round((z1 - z0) / wid)), w = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * w, k = hash1(z * 7.7 + 0.3), u = (2 * z) / Lh, ua = (2 * (z - w / 2)) / Lh, ub = (2 * (z + w / 2)) / Lh;
    const l = 2 * (Math.min(half(ua), half(ub)) - inset);
    if (l < 0.06) continue;
    const slope = Math.atan2(y(ub) - y(ua), w);
    L.push([board(l, 0.028, w - 0.006 - 0.005 * k, 0.006), M((k - 0.5) * 0.012, y(u) - 0.014 + (k - 0.5) * 0.005, z, 1, 1, 1, -slope, (k - 0.5) * 0.008, (hash1(z + 5) - 0.5) * 0.008), 61, bone]);
  }
}
// the same deck or floor as one sheet, for a boat far off
export function flatDeck(L, Lh, half, z0, z1, y, k = 0.95) {
  L.push([sheet(8, 1, (a, b) => { const z = z0 + (z1 - z0) * a, u = (2 * z) / Lh; return [(b * 2 - 1) * half(u) * k, y(u), z, z, (b * 2 - 1) * half(u), 0.5]; }), M(), 61, 20]);
}
// a bulkhead of boards across the hull at z from its bottom up to y1, cut to the planks' curve
export function bulkhead(L, Lh, half, top, bot, z, y1) {
  const u = (2 * z) / Lh, lo = bot(u) + 0.03, side = SEC.slice(9);
  const wide = (y) => { const f = Math.max(0, (y - bot(u)) / (top(u) - bot(u))); let k = 1; while (k < side.length - 1 && side[k][1] < f) k++; const [xa, ya] = side[k - 1], [xb, yb] = side[k]; return half(u) * (yb > ya ? xa + (xb - xa) * Math.min(1, Math.max(0, (f - ya) / (yb - ya))) : xb) - 0.035; };
  for (const s of [-1, 1]) L.push([sheet(8, 2, (a, b) => { const y = lo + (y1 - lo) * a, x = (b * 2 - 1) * Math.max(wide(y), 0.02); return [x, y, z + s * 0.013, x, y, 0.5]; }, s > 0), M(), 61, 20]);
  L.push([board(2 * wide(y1) + 0.01, 0.03, 0.05, 0.005), M(0, y1, z), 61, 20]);
}
// boards laid along the hull, on its floor
export function flooring(L, half, Lh, z0, z1, y, k, wid = 0.2) {
  const hw = Math.min(half((2 * z0) / Lh), half((2 * z1) / Lh)) * k, n = Math.round((2 * hw) / wid), w = (2 * hw) / n;
  for (let i = 0; i < n; i++) {
    const h = hash1(i * 3.1 + z0), cut = z0 + (z1 - z0) * (0.3 + 0.4 * h);
    for (const [a, b] of [[z0, cut], [cut, z1]]) L.push([board(w - 0.007, 0.026, b - a - 0.006, 0.005), M(-hw + (i + 0.5) * w, y - 0.013 + (hash1(i + a) - 0.5) * 0.006, (a + b) / 2), 61, 20]);
  }
}
// a mat awning (篷): two skins of woven bamboo with leaves between them bent over hoops, battens lashed along it outside,
// its foot and ends bound. r its radius, ky its height's share of that
export function awning(L, z, r, len, y, ky, bone, mirror) {
  const nA = mirror ? 12 : 28, at = (th, rr, zz) => [-Math.cos(th) * rr, y + Math.sin(th) * rr * ky, zz];
  const sag = (th, zz) => 0.006 * Math.sin(th * 5 + zz * 9) * Math.sin(((zz - z) / len + 0.5) * PI * 2);
  const skin = (rr, inner) => sheet(nA, mirror ? 1 : 8, (a, b) => { const th = a * PI, zz = z + (b - 0.5) * len; return [...at(th, rr + sag(th, zz), zz), th * r, zz, inner]; }, inner < 0.5);
  L.push([skin(r, 0), M(), 62, bone]);
  if (mirror) return;
  L.push([skin(r - 0.016, 1), M(), 62, bone]);
  const hoop = (zz, rr, t, part) => { const p = []; for (let i = 0; i <= 26; i++) p.push(at((i / 26) * PI, rr, zz)); return [bar(p, t, 6), M(), part, bone]; };
  for (const zz of [z - len / 2 + 0.008, z + len / 2 - 0.008]) L.push(hoop(zz, r - 0.006, 0.017, 65));
  L.push(hoop(z, r - 0.028, 0.012, 65));
  const bat = [0.0, 0.17, 0.335, 0.5, 0.665, 0.83, 1.0];
  for (const f of bat) {
    const th = f * PI, rr = r + (f > 0 && f < 1 ? 0.011 : -0.004), q0 = at(th, rr, z - len / 2 - 0.012), q1 = at(th, rr, z + len / 2 + 0.012);
    L.push([bar([q0, at(th, rr + 0.002, z), q1], f > 0 && f < 1 ? 0.0095 : 0.016, 6), M(), 65, bone]);
    // tied down with split bamboo at each hoop and between
    for (const k of [0.03, 0.36, 0.68, 0.97]) L.push([winding(q0, q1, k - 0.006 / len, k + 0.006 / len, 0.0135, 1, 0.0045, 3), M(), 88, bone]);
  }
}

// a paper lantern on its hoops: the paper drawn in between them, r wide and h high, its middle at (x, y, z)
export function paperLantern(L, x, y, z, r, h, bone, mirror) {
  const n = mirror ? 5 : 22, seg = mirror ? 8 : 24;
  L.push([sheet(seg, n, (a, b) => {
    const v = b * 2 - 1, th = a * PI * 2, rr = r * Math.sqrt(Math.max(1 - (v * 0.86) ** 2, 0)) * (mirror ? 1 : 1 - 0.016 * (Math.round(b * n) % 2));
    return [Math.sin(th) * rr, (v * h) / 2, Math.cos(th) * rr, th, v, 0.5];
  }), M(x, y, z), 73, bone]);
  const cap = [[0, 0.022], [0.3, 0.022], [0.42, 0.016], [0.56, 0.012], [0.58, 0.0], [0.54, -0.012], [0, -0.012]].map(([a, b]) => new THREE.Vector2(a * r, b));
  for (const s of [-1, 1]) L.push([new THREE.LatheGeometry(cap, mirror ? 6 : 18), M(x, y + (s * h) / 2, z, 1, s, 1), 74, bone]);
}
// coil of rope lying flat, its end led off
export function coil(L, x, y, z, R, turns, bone, tail) {
  const p = [], n = turns * 18;
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * PI * 2, rr = R * (0.45 + 0.55 * ((t * turns) % 1 < 0.5 ? t : t)); p.push([x + Math.cos(a) * rr, y + 0.011 + (hash1(i) - 0.5) * 0.004 + (Math.floor(t * turns) % 2) * 0.012, z + Math.sin(a) * rr]); }
  for (const q of tail ?? []) p.push(q);
  L.push([bar(p, 0.0105, 6), M(), 88, bone]);
}
// a staved bucket with its hoops and handle
export function bucket(L, x, y, z, r, h, bone) {
  L.push([new THREE.LatheGeometry([[0, 0.02], [r * 0.82, 0.02], [r * 0.84, 0], [r, h], [r - 0.014, h], [r * 0.82 - 0.014, 0.05], [0, 0.05]].map(([a, b]) => new THREE.Vector2(a, b)), 20), M(x, y, z), 61, bone]);
  for (const k of [0.2, 0.72]) { const p = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * PI * 2, rr = r * (0.84 + 0.16 * k) + 0.004; p.push([x + Math.cos(a) * rr, y + h * k, z + Math.sin(a) * rr]); } L.push([bar(p, 0.007, 5), M(), 65, bone]); }
  const p = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * PI; p.push([x + Math.cos(a) * r, y + h + Math.sin(a) * r * 0.85, z]); }
  L.push([bar(p, 0.008, 5), M(), 65, bone]);
}

export const SEC = [[-1, 1], [-0.997, 0.86], [-0.985, 0.72], [-0.955, 0.55], [-0.9, 0.38], [-0.8, 0.22], [-0.64, 0.1], [-0.42, 0.025], [-0.2, 0], [0, 0], [0.2, 0], [0.42, 0.025], [0.64, 0.1], [0.8, 0.22], [0.9, 0.38], [0.955, 0.55], [0.985, 0.72], [0.997, 0.86], [1, 1]];
export const thin = (sec) => sec.filter((_, i) => i % 2 === 0);

// one oar of a boat worked standing (橹, bone 27): the loom to a grip at the boatman's chest, the blade scarfed to it and
// lashed, a rope from the handle to the deck, a rope grommet holding it on its pin. P its pin, H its handle
export function scull(L, P, H, U, d0, d1, w, deckY, pinBone, mirror) {
  const at = (d) => [P[0], P[1] + U[0] * d, P[2] + U[1] * d];
  const E = at(d0);
  if (mirror) L.push([...rod(H, E, 0.032, 0.036, 6), 70, 27]);
  else {
    const n = 8, path = [];
    for (let i = 0; i <= n; i++) { const t = i / n; path.push(H.map((h, k) => h + (E[k] - h) * t - (k === 1 ? 0.03 * Math.sin(t * PI) : 0))); }
    L.push([bar(path, (t) => (t < 0.09 ? 0.02 : 0.026 + 0.012 * t), 10, 0.21), M(), 70, 27]);
    L.push([bar([[H[0], H[1] + 0.012, H[2] - 0.16], [H[0], H[1] + 0.018, H[2]], [H[0], H[1] + 0.012, H[2] + 0.12]], (t) => 0.019 + 0.004 * Math.sin(t * PI), 8, 0.7), M(), 70, 27]);
    for (const [a, b] of [[0.86, 0.9], [0.95, 0.99]]) L.push([winding(H, E, a, b, 0.043, 6), M(), 88, 27]);
    L.push([winding(H, E, 0.02, 0.05, 0.027, 5, 0.004), M(), 88, 27]);
    L.push([winding(at(-0.05), at(0.05), 0, 1, 0.05, 3, 0.008), M(), 88, 27]);
    const s = []; for (let i = 0; i <= 10; i++) { const t = i / 10; s.push([H[0] - 0.03 * t, H[1] + (deckY - H[1]) * t, H[2] + 0.2 * t - 0.05 * Math.sin(t * PI)]); }
    L.push([bar(s, 0.0065, 5), M(), 88, 27]);
  }
  const b0 = at(d0 - 0.22);
  L.push([mirror ? new THREE.BoxGeometry(w, 0.03, d1).translate(0, 0, -d1 / 2) : blade(w, 0.05, d1), M(b0[0], b0[1], b0[2], 1, 1, 1, Math.atan2(U[0], -U[1]), 0, 0), 71, 27]);
  L.push([new THREE.CylinderGeometry(0.02, 0.045, 0.26, mirror ? 5 : 10), M(P[0], P[1] - 0.1, P[2]), 63, pinBone]);
}

// ------------------------------------------------------------------ what a boat carries
export function greens(L, x, y, z, s, seed, lod = 0) {
  // a head of 青菜: white fleshy stalks in a rosette opening into dark spooned leaves
  const n = lod ? 5 : 9;
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996 + seed, out = 0.35 + 0.65 * (k / n), len = s * (0.95 + 0.25 * hash1(k + seed * 7));
    const g = sheet(lod ? 2 : 5, lod ? 2 : 4, (t, b) => {
      const v = b * 2 - 1, w = s * (t < 0.42 ? 0.15 - 0.04 * t : 0.13 + 0.36 * Math.sin(Math.min(1, (t - 0.42) / 0.58) * PI * 0.86));
      const rr = s * (0.05 + out * (0.16 * t + 0.62 * t * t)), yy = len * (0.96 * t - 0.42 * out * t * t * t) - Math.abs(v) * 0.06 * s * t + 0.02 * s * Math.sin(v * 9 + k) * t;
      return [v * w, yy, rr + v * v * s * 0.07 * (t < 0.42 ? -1 : 1), t, v, 0.5];
    });
    L.push([g, M(x, y, z, 1, 1, 1, 0, a, 0), 68, 26]);
  }
}
export function sack(L, x, y, z, sx, sy, sz, ry, part, bone, seed, lean = 0, lod = 0) {
  // a filled sack lying down: slack at its corners, its mouth gathered and tied. The light one lies just inside the full
  // one, for which it casts the shadow
  if (lod) { sx *= 0.9; sy *= 0.9; sz *= 0.92; }
  L.push([sheet(lod ? 7 : 16, lod ? 5 : 10, (a, b) => {
    const th = a * PI * 2, v = b * 2 - 1, r = Math.pow(Math.max(1 - Math.abs(v) ** 3.2, 0), 0.42), k = 1 + 0.07 * Math.sin(th * 3 + seed * 9 + v * 4) + 0.04 * Math.sin(th * 7 + v * 11 + seed);
    const c = Math.cos(th), sn = Math.sin(th);
    return [Math.sign(c) * Math.abs(c) ** 0.8 * r * k * sx, Math.max(Math.sign(sn) * Math.abs(sn) ** 0.85 * r * k, -0.86) * sy, v * sz * (1 + 0.04 * Math.sin(th * 2 + seed)), v * sz, th * sx, seed];
  }), M(x, y, z, 1, 1, 1, 0, ry, lean), part, bone]);
  if (lod) return;
  const nk = M(x, y, z, 1, 1, 1, 0, ry, lean).multiply(M(0, 0, sz * 0.97));
  L.push([new THREE.LatheGeometry([[0.0, -0.05], [0.055, -0.03], [0.026, 0.012], [0.05, 0.05], [0.062, 0.075], [0.02, 0.07]].map(([a, b]) => new THREE.Vector2(a, b)), 9), nk.multiply(M(0, 0, 0, 1, 1, 1, PI / 2, 0, 0)), part, bone]);
}
export function woodBundle(L, x, y, z, R, len, bone, lod = 0) {
  if (lod) { L.push([new THREE.CylinderGeometry(R * 0.9, R * 0.9, len * 0.94, 9).rotateX(PI / 2), M(x, y, z), 69, bone]); return; }
  for (let k = 0; k < 15; k++) {
    const a = k * 2.39996, q = Math.sqrt((k + 0.4) / 15) * (R - 0.025), h = hash1(k * 5 + x * 9 + y), l = len * (0.9 + 0.16 * h);
    L.push([new THREE.CylinderGeometry(0.026 + 0.012 * h, 0.028 + 0.012 * hash1(k + 7), l, k % 3 ? 5 : 7).rotateX(PI / 2), M(x + Math.cos(a) * q, y + Math.sin(a) * q, z + (h - 0.5) * 0.09, 1, 1, 1, (h - 0.5) * 0.03, (hash1(k + 3) - 0.5) * 0.04, h * 6), 69, bone]);
  }
}
