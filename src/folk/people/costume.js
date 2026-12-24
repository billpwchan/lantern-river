// What is worn or carried over the painted clothes: umbrellas, straw capes, sashes, the stage's costumes.
import * as THREE from 'three';

// 油纸伞, 1.04 m across: a sheet of paper over so many ribs, a stretcher to each, the shaft. What a point is is in the three
// numbers the pose reads (peBrolly's place): the angle, how far out, and which side of a strip or how high. 0 ribs: the far one
export function brollyGeo(ribs) {
  const P = [], uv = [], id = [], ix = [], TAU = Math.PI * 2;
  const v = (x, y, z, part, u = x, w = y) => { P.push(x, y, z); uv.push(u, w); id.push(0, 0, part, 255); return id.length / 4 - 1; };
  const sheet = (nu, rs, part, at) => { const b = id.length / 4, w = nu + 1; for (const r of rs) for (let i = 0; i <= nu; i++) at(i, r, part); for (let k = 0; k < rs.length - 1; k++) for (let i = 0; i < nu; i++) { const a = b + k * w + i; ix.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } };
  const n = ribs ? ribs * 2 : 18;
  sheet(n, ribs ? [0.03, 0.55, 1] : [0.03, 1], 14, (i, r, p) => v(i / n * TAU, r, ribs ? i % 2 : 0, p));
  for (let k = 0; k < ribs; k++) {
    const a = k / ribs * TAU;
    sheet(1, [0.06, 0.5, 0.985], 15, (i, r, p) => v(a, r, i * 2 - 1, p, i, r * 9 + k));
    sheet(1, [0, 1], 16, (i, r, p) => v(a, r, i * 2 - 1, p, i, r * 4 + k));
  }
  if (ribs) sheet(8, [-1, 1], 16, (i, h, p) => v(i / 8 * TAU, -1, h, p, i / 8, h));      // the runner
  // the shaft: a foot, the grip, up through the crown to a blunt finial
  const m = ribs ? 7 : 3; sheet(m, ribs ? [[0.004, -0.135], [0.0105, -0.13], [0.0095, 0.3], [0.0085, 0.86], [0.013, 0.866], [0.011, 0.9], [0.002, 0.905]] : [[0.0105, -0.13], [0.009, 0.9]], 17, (i, [r, h], p) => v(i / m * TAU, r, h, p, i / m, h));
  const at = (a, k, C, nz = false) => new THREE.BufferAttribute(new C(a), k, nz), N = id.length / 4, z = new Uint8Array(N * 4);
  return { position: at(P, 3, Float32Array), normal: at(new Array(N * 3).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3, Float32Array), aPuv: at(uv, 2, Float32Array), aWa: at(z, 4, Uint8Array, true), aWl: at(z, 4, Uint8Array, true), aWb: at(id, 4, Uint8Array, true), index: at(ix, 1, Uint16Array) };
}

// 蓑衣: a cape of palm fibre in three courses over the shoulders and two more tied round the waist, open in front, where
// the arms work. nu: points round it, nv: rows to a course
export function capeGeo(nu, nv) {
  const P = [], uv = [], id = [], wa = [], wl = [], ix = [], ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  // height, half width, half depth
  const top = [[1.425, 0.074, 0.07], [1.412, 0.135, 0.1], [1.372, 0.205, 0.13], [1.3, 0.262, 0.158], [1.2, 0.297, 0.178], [1.08, 0.316, 0.193], [0.93, 0.326, 0.205]], low = [[1.05, 0.2, 0.152], [0.95, 0.228, 0.172], [0.8, 0.262, 0.198], [0.58, 0.3, 0.226]];
  const on = (R, y) => { let i = 0; while (i < R.length - 2 && y < R[i + 1][0]) i++; const t = (y - R[i][0]) / (R[i + 1][0] - R[i][0]); return [1, 2].map((k) => R[i][k] + (R[i + 1][k] - R[i][k]) * t); };
  [[top, 1.425, 1.2, 0.02], [top, 1.31, 1.05, 0.01], [top, 1.17, 0.9, 0], [low, 1.05, 0.78, 0.008], [low, 0.88, 0.58, 0]].forEach(([R, y0, y1, off], row) => {
    const b = P.length / 3, up = R === top;
    for (let j = 0; j <= nv * 2; j++) for (let i = 0; i <= nu; i++) {
      const t = j / (nv * 2), y = y0 + (y1 - y0) * t, gap = up ? 0.42 + 0.5 * ss(1.4, 1.2, y) : 0.62, a = (i / nu * 2 - 1) * (Math.PI - gap), [rx, rz] = on(R, y), k = 1 + 0.02 * Math.sin(a * 11 + row * 2) * t + 0.014 * Math.sin(a * 23 + row) * t;
      const x = Math.sin(a) * (rx + off) * k, z = -0.012 - Math.cos(a) * (rz + off) * k, side = ss(0.5, 1.3, Math.abs(a));
      P.push(x, y + 0.012 * Math.sin(a * 5 + row * 3) * t, z); uv.push(a * 0.27, t); id.push(0, 0, 18, row / 8 * 255);
      wa.push(up ? 0.42 * side * ss(1.4, 1.26, y) * 255 : 0, 0, 0, a > 0 ? 255 : 0); const l = up ? 0 : 0.4 * ss(1, 0.7, y), q = ss(-0.12, 0.12, x); wl.push(l * q * 255, l * (1 - q) * 255, 0, 0);
      if (j < nv * 2 && i < nu) { const v = b + j * (nu + 1) + i; ix.push(v, v + nu + 1, v + 1, v + 1, v + nu + 1, v + nu + 2); }
    }
  });
  const g = new THREE.BufferGeometry(), at = (a, k, C, nz = false) => new THREE.BufferAttribute(new C(a), k, nz);
  g.setAttribute('position', at(P, 3, Float32Array)); g.setIndex(at(ix, 1, Uint16Array)); g.computeVertexNormals();
  return { position: g.attributes.position, normal: g.attributes.normal, aPuv: at(uv, 2, Float32Array), aWa: at(wa, 4, Uint8Array, true), aWl: at(wl, 4, Uint8Array, true), aWb: at(id, 4, Uint8Array, true), index: g.index };
}

// a dragon boat crewman's sash, twice round the waist and knotted at the left hip, and the tied ends of his headband
export function sashGeo(fine) {
  const P = [], uv = [], id = [], wa = [], ix = [], { sin, cos, PI } = Math, n = fine ? 30 : 12;
  const v = (x, y, z, a, b, head, loose = 0) => { P.push(x, y, z); uv.push(a, b); id.push(head * 255, head * 255, 38, 235); wa.push(0, loose * 255, 0, 128); return P.length / 3 - 1; };
  const grid = (nu, nv, f) => { const b = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) f(i / nu, j / nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = b + j * (nu + 1) + i; ix.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); } };
  // the two turns, the upper lapped a little over the lower and not quite level with it
  for (const [y0, y1, o, tl] of fine ? [[0.95, 0.99, 0.003, 0.006], [0.98, 1.022, 0.007, -0.007]] : [[0.95, 1.022, 0.005, 0]]) grid(n, fine ? 3 : 2, (s, t) => { const a = s * PI * 2, r = o + 0.006 * sin(PI * t) + 0.0015 * sin(a * 9 + y0 * 90); v(sin(a) * (0.148 + r), y0 + (y1 - y0) * t + tl * sin(a + 0.6) + 0.002 * sin(a * 5), 0.012 + cos(a) * (0.115 + r), s * 6 % 9, t, 0); });
  // a knot, and two ends hanging from it: C its middle, out the way it faces, down how long the ends are, w how wide
  const knot = (C, out, r, down, w, k, head) => {
    const [ox, oz] = out, sx = oz, sz = -ox, m = fine ? 8 : 5;
    grid(m, fine ? 5 : 3, (s, t) => { const a = s * PI * 2, b = t * PI, q = 1 + 0.12 * sin(a * 3 + b * 2); v(C[0] + (ox * cos(a) * 0.62 + sx * sin(a)) * sin(b) * r * q, C[1] + cos(b) * r * 0.85, C[2] + (oz * cos(a) * 0.62 + sz * sin(a)) * sin(b) * r * q, k + s, t, head); });
    down.forEach((L, e) => { for (const f of [1, -1]) grid(fine ? 2 : 1, fine ? 5 : 2, (s, t) => { const h = (f > 0 ? s : 1 - s) - 0.5, d = r * 0.4 + 0.014 * sin(t * 2.6) + (f > 0 ? 0.0012 : -0.0012) + 0.006 * cos(h * 7) * t, a = (e ? -1 : 1) * (0.012 + 0.03 * t) * (w / 0.03) + h * w * (0.55 + 0.45 * t); v(C[0] + ox * d + sx * a, C[1] - L * t, C[2] + oz * d + sz * a, k + 1 + s, t * L * 12, head, t * t); }); });
  };
  knot([0.157, 0.985, 0.02], [1, 0.12], 0.023, [0.17, 0.135], 0.038, 0, 0); knot([0, 1.578, -0.052], [0, -1], 0.0125, [0.12, 0.095], 0.022, 10, 1);
  const g = new THREE.BufferGeometry(), at = (a, k, C, nz = false) => new THREE.BufferAttribute(new C(a), k, nz), z = new Uint8Array(P.length / 3 * 4);
  g.setAttribute('position', at(P, 3, Float32Array)); g.setIndex(at(ix, 1, Uint16Array)); g.computeVertexNormals();
  return { position: g.attributes.position, normal: g.attributes.normal, aPuv: at(uv, 2, Float32Array), aWa: at(wa, 4, Uint8Array, true), aWl: at(z, 4, Uint8Array, true), aWb: at(id, 4, Uint8Array, true), index: g.index };
}

// 扁担: a shoulder pole and what hangs from its two ends. Laid out as it hangs at rest, the ends of the pole at (YX, 1.4,
// ±0.78); the pose (yoke) bends the pole and swings each load from its end. kind: 0 a porter's grain, 1 greens and radishes,
// 2 bean curd, 3 sweets; 4 a basket for the arm, 5 a tea bowl, 6 a builder's bag. Numbers a point carries: aWa.x how far up its cord, from the load (0) to the pole (1)
export function yokeGeo(kind, fine) {
  const P = [], uv = [], wa = [], id = [], ix = [], TAU = Math.PI * 2, { sin, cos, abs, sign, min, max, PI, hypot } = Math, YX = -0.15, ZT = 0.78;
  const ss = (a, b, x) => { const t = min(max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }, rnd = (k) => { const x = sin(k * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const V = (x, y, z, pt, u, w, ao = 1, t = 0) => { P.push(x, y, z); uv.push(u, w); wa.push(t * 255, 0, 0, 0); id.push(0, 0, pt - 100, min(max(ao, 0), 1) * 255); return id.length / 4 - 1; };
  const sheet = (nu, nv, f, flip) => { const b = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) b.push(f(i / nu, j / nv, i, j)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b[j * (nu + 1) + i], c = b[j * (nu + 1) + i + 1], d = b[(j + 1) * (nu + 1) + i], e = b[(j + 1) * (nu + 1) + i + 1]; flip ? ix.push(a, c, d, c, e, d) : ix.push(a, d, c, c, d, e); } };
  // a box with its own corners to each face; open: without the face below
  const box = (c, h, pt, uvOf, ao = 1, turn = 0) => { const co = cos(turn), si = sin(turn); for (const [n, a, b] of [[[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => { const v = [0, 1, 2].map((k) => (n[k] + a[k] * s + b[k] * t) * h[k]), lu = s * abs(a[0] * h[0] + a[1] * h[1] + a[2] * h[2]), lv = t * abs(b[0] * h[0] + b[1] * h[1] + b[2] * h[2]), [u, w] = uvOf(lu, lv, n, s, t); return V(c[0] + v[0] * co + v[2] * si, c[1] + v[1], c[2] - v[0] * si + v[2] * co, pt, u, w, ao * (n[1] > 0.5 || t > 0 ? 1 : 0.6)); });
    ix.push(q[0], q[1], q[2], q[0], q[2], q[3]); } };
  // a leaf: a stalk opening into a blade that cups and hangs over at the tip. d: which way it lies, up: how steeply
  const leaf = (o, a, up, L, W, stalk, k, roll) => sheet(fine ? 2 : 1, fine ? 6 : 2, (s, t) => { const u = s * 2 - 1, bl = ss(stalk, stalk + 0.22, t), w = (0.16 * (1 - bl * 0.3) + bl * (1 - ss(0.62, 1.06, t) * 0.85)) * W, bend = up - 1.5 * t * t, l = L * t;
    const r = l * cos(up * 0.75 - 0.35 * t * t), y = L * (sin(up) * t - 0.42 * t * t * t), sd = u * w, cu = (u * u * 0.3 - 0.1 * sin(t * 9 + k * 5) * abs(u)) * w; return V(o[0] + cos(a) * r - sin(a) * (sd * cos(roll)) - cos(a) * sin(bend) * cu, o[1] + y + cu * cos(bend) + sd * sin(roll), o[2] + sin(a) * r + cos(a) * (sd * cos(roll)) - sin(a) * sin(bend) * cu, 132, u * 0.45 + 0.5 + (k < 0 ? 4 : 0), t + (stalk < 0.2 ? 2 : 0), 0.45 + 0.55 * ss(0.1, 0.7, t)); });
  const done = () => {
    const g = new THREE.BufferGeometry(), at = (a, k, C, nz = false) => new THREE.BufferAttribute(new C(a), k, nz);
    g.setAttribute('position', at(P, 3, Float32Array)); g.setIndex(at(ix, 1, Uint16Array)); g.computeVertexNormals();
    return { position: g.attributes.position, normal: g.attributes.normal, aPuv: at(uv, 2, Float32Array), aWa: at(wa, 4, Uint8Array, true), aWl: at(new Array(wa.length).fill(0), 4, Uint8Array, true), aWb: at(id, 4, Uint8Array, true), index: g.index };
  };
  if (kind === 4) {
    // 提篮: a woman's oval basket, laid out from the crown of its handle, by which it hangs over her forearm; what she has
    // bought standing up out of one end of it, a cloth over the rest
    const YR = -0.215, YB = -0.345, n = fine ? 26 : 10, at = (a, t, off) => { const r = 0.72 + 0.28 * t ** 0.7; return [cos(a) * (0.108 * r - off), YB + t * (YR - YB), sin(a) * (0.152 * r - off)]; };
    sheet(n, fine ? 4 : 2, (s, t) => V(...at(s * TAU, t, 0), 130, s, t, 0.55 + 0.45 * ss(0, 0.4, t)), true);
    sheet(n, 1, (s, t) => V(...at(s * TAU, 1 - 0.3 * t, 0.009), 130, s + 2, 1 - 0.3 * t, 0.8 - 0.5 * t));
    sheet(n, 1, (s, t) => V(...at(s * TAU, 0, t * 0.09), 130, s, 0.02, 0.4));
    sheet(n, fine ? 5 : 3, (s, t) => { const a = s * TAU, b = t * TAU; return V(cos(a) * (0.108 + cos(b) * 0.007), YR + sin(b) * 0.009, sin(a) * (0.152 + cos(b) * 0.007), 131, s, t, 0.95); });
    // the handle, a bent split of bamboo bound along it, let down inside the rim
    sheet(fine ? 14 : 8, fine ? 6 : 3, (s, t) => { const a = -0.16 + s * (PI + 0.32), b = t * TAU, r = 0.0062, x = cos(a), y = max(sin(a), -0.2); return V(x * (0.105 + cos(b) * r), YR + sign(y) * abs(y) ** 0.85 * -YR + y * cos(b) * r, sin(b) * 0.0105, 131, s * 0.8, t, 0.95); }, true);
    const nb = fine ? 7 : 3; for (let b = 0; b < nb; b++) for (let l = 0; l < (fine ? 4 : 2); l++) leaf([(rnd(b) - 0.5) * 0.09, YR - 0.03, 0.055 + 0.05 * rnd(b + 9)], (b / nb) * 2.2 + 0.45 + (l - 1.5) * 0.4, 0.75 + 0.35 * rnd(b * 5 + l), 0.17 + 0.05 * rnd(b * 3 + l), 0.042, 0.4, rnd(b * 7 + l), (l - 1.5) * 0.4);
    sheet(fine ? 12 : 5, fine ? 8 : 3, (s, t) => { const x = (s - 0.5) * 2, z = -0.147 + t * 0.2, w = 0.103 * Math.sqrt(max(1 - (z / 0.152) ** 2, 0.02)); return V(x * w, YR + 0.006 + 0.026 * (1 - x * x) * ss(0, 0.3, t) * (1 - 0.35 * t) + 0.004 * sin(x * 5 + t * 9), z, 134, 10.5 + x * 0.4, 0.3 + t * 0.63, 0.75 + 0.25 * (1 - abs(x))); });
    return done();
  }
  if (kind === 6) {
    // a builder's bag: homespun on a flat strap over the right shoulder, full at the bottom and creased at the mouth, a chisel's
    // and a saw's handle out of it. The strap lies on the jacket, before and behind (geo.py's, felt for with rays)
    const n = fine ? 18 : 8, R = [[0.952, 0.012, 0.062, 0.224], [0.94, 0.022, 0.078, 0.228], [0.9, 0.026, 0.085, 0.233], [0.84, 0.039, 0.093, 0.24], [0.78, 0.045, 0.096, 0.244], [0.756, 0.036, 0.088, 0.24], [0.745, 0.014, 0.055, 0.236]];
    sheet(n, 6, (s, t, i, j) => { const a = s * TAU, [y, rx, rz, cx] = R[j], f = 1 + 0.06 * sin(a * 7 + j) * (j < 3 ? 1 : 0.3); return V(cx + cos(a) * rx * f, y - 0.012 * abs(sin(a * 2)) * (j < 2 ? 1 : 0), sin(a) * rz - 0.008, 137, s, t, 0.62 + 0.38 * ss(0, 0.3, t)); });
    for (const [z, h, r, l] of [[0.035, 1.03, 0.0125, 0.018], [-0.045, 1.0, 0.0105, -0.02]]) sheet(fine ? 7 : 4, 3, (s, t, i, j) => { const a = s * TAU, q = [0.8, 0.92, 1, 0][j] * r; return V(0.23 + cos(a) * q, 0.9 + (h - 0.9) * [0, 0.8, 1, 1][j], z + l * t + sin(a) * q, 137, 10 + s, t, 0.9); }, true);
    const L = [[[0.215, 0.925, 0.045], [0.16, 1.005, 0.122], [0.098, 1.073, 0.167], [0.035, 1.136, 0.177], [-0.023, 1.199, 0.163], [-0.067, 1.263, 0.142], [-0.093, 1.329, 0.109], [-0.088, 1.385, 0.062], [-0.08, 1.413, 0.0]],
      [[-0.08, 1.413, 0], [-0.082, 1.392, -0.056], [-0.081, 1.329, -0.088], [-0.054, 1.263, -0.104], [-0.016, 1.199, -0.108], [0.027, 1.136, -0.122], [0.08, 1.073, -0.125], [0.13, 1.005, -0.098], [0.215, 0.925, -0.06]]].map((q) => new THREE.CatmullRomCurve3(q.map((v) => new THREE.Vector3(...v))));
    for (const c of L) sheet(1, fine ? 20 : 7, (s, t) => { const p = c.getPoint(t), d = c.getTangent(t), o = new THREE.Vector3(p.x * 0.6, ss(1.34, 1.42, p.y) * 0.2, p.z).normalize(), w = d.cross(o).normalize(), e = (s - 0.5) * 0.026; return V(p.x + w.x * e + o.x * 0.005, p.y + w.y * e, p.z + w.z * e + o.z * 0.005, 137, 20 + s, t * 0.62, 0.95); });
    return done();
  }
  if (kind === 5) {
    // a tea bowl, from the middle of it
    const n = fine ? 14 : 7, R = [[0.015, -0.021], [0.0165, -0.018], [0.027, -0.006], [0.0335, 0.012], [0.0355, 0.022], [0.0335, 0.022], [0.031, 0.011], [0.0005, 0.0105]];
    sheet(n, R.length - 1, (s, t, i, j) => { const a = s * TAU, [r, y] = R[j]; return V(cos(a) * r, y, sin(a) * r, 136, s, j < 6 ? (y + 0.021) / 0.043 : 2, j > 5 ? 0.8 : 1); }, true);
    return done();
  }
  // the pole: a split of old bamboo, broad and flat over the shoulder, narrow at the ends
  { const nu = fine ? 8 : 4, nv = fine ? 20 : 8; sheet(nu, nv, (s, t) => { const z = (t * 2 - 1) * 0.84, k = abs(z) / 0.84, e = k > 0.999 ? 0.3 : 1, w = (0.029 - 0.012 * k * k) * e, h = (0.0095 - 0.002 * k) * e, a = s * TAU, c = cos(a), q = sin(a); return V(YX + sign(c) * abs(c) ** 0.7 * w, 1.4 + sign(q) * abs(q) ** 0.8 * h, z, 128, s, z, q < -0.3 ? 0.75 : 1); }); }
  const round = kind < 2, YB = 0.36, YR = kind === 3 ? 0.74 : kind === 2 ? 0.6 : 0.655;
  for (const e of [1, -1]) {
    const C = [YX, 0, e * ZT], K = (k) => rnd(k + (e > 0 ? 0 : 50));
    // the cords, four, from the pole's end out to the rim, down the side and in under the load
    const rr = round ? 0.226 : kind === 2 ? 0.262 : 0.225, rb = round ? 0.165 : kind === 2 ? 0.235 : 0.225, nc = fine ? 4 : 3;
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) / 4 * TAU, dx = cos(a), dz = sin(a), up = 1.4 - YR, L = hypot(rr, up);
      const pts = [[0.004, 1.397, 1], ...(fine ? [[rr * 0.34, 1.4 - up * 0.34, 0.66], [rr * 0.68, 1.4 - up * 0.68, 0.32]] : []), [rr, YR + 0.004, 0], ...(kind === 2 ? [[rr, YR - 0.03, 0], [0.202, YR - 0.04, 0], [0.183, YB - 0.003, 0]] : [[rb, YB - 0.003, 0]]), [0.02, YB - 0.006, 0]];
      sheet(nc, pts.length - 1, (s, t, i, j) => { const [r, y, h] = pts[j], b = s * TAU, w = fine ? 0.0042 : 0.0062, o = cos(b) * w, v = sin(b) * w; return V(C[0] + dx * (r + o) - dz * v, y + (j > pts.length - 3 ? -o * 0.4 : o * rr / L), C[2] + dz * (r + o) + dx * v, 129, s, (1 - h) * L + (j > pts.length - 3 ? j * 0.2 : 0), h < 0.05 ? 0.75 : 1, h); });
    }
    // the turns of cord round the pole
    if (fine) sheet(8, 3, (s, t) => { const a = s * TAU; return V(C[0] + cos(a) * 0.0235, 1.4 + sin(a) * 0.0145, C[2] + (t - 0.5) * 0.026, 129, s, t * 0.05, 0.9, 1); });
    if (round) {
      // a basket of split bamboo: square in the foot, round at the rim
      const n = fine ? 24 : 10, at = (a, t, off) => { const c = cos(a), q = sin(a), sq = 1 / (abs(c) ** 5 + abs(q) ** 5) ** 0.2, k = ss(0, 0.8, t), r = (0.142 + 0.072 * t ** 0.75) * (sq * (1 - k) + k) - off; return [C[0] + c * r, YB + t * (YR - YB), C[2] + q * r]; };
      sheet(n, fine ? 5 : 2, (s, t) => { const q = at(s * TAU + PI / 4, t, 0); return V(...q, 130, s, t, 0.55 + 0.45 * ss(0, 0.4, t)); }, true);
      sheet(n, 1, (s, t) => { const q = at(s * TAU + PI / 4, 1 - 0.22 * t, 0.012); return V(...q, 130, s + 2, 1 - 0.22 * t, 0.8 - 0.5 * t); });
      sheet(n, fine ? 5 : 3, (s, t) => { const a = s * TAU + PI / 4, b = t * TAU; return V(C[0] + cos(a) * (0.21 + cos(b) * 0.011), YR + sin(b) * 0.013, C[2] + sin(a) * (0.21 + cos(b) * 0.011), 131, s, t, 0.95); });
      sheet(n, 1, (s, t) => { const q = at(s * TAU + PI / 4, 0, t * 0.14); return V(...q, 130, s, 0.02, 0.4); });
    }
    if (kind === 1 && e > 0) {
      // greens, laid heads in and leaves out over the rim, a few standing in the middle of the heap
      const nb = fine ? 12 : 7; for (let b = 0; b < nb; b++) { const mid = b >= nb - (fine ? 4 : 2), a = b / (nb - (fine ? 4 : 2)) * TAU + K(b) * 0.4, r0 = mid ? 0.02 : 0.045, up = mid ? 1.05 : 0.42 + 0.2 * K(b + 9), o = [C[0] + cos(a) * r0, YR + (mid ? 0.0 : -0.015), C[2] + sin(a) * r0];
        for (let l = 0; l < (fine ? 5 : 2); l++) leaf([o[0], o[1] + 0.006 * l, o[2]], a + (l / (fine ? 4 : 1) - 0.5) * 0.95, up + 0.16 * (K(b * 7 + l) - 0.3) + (l % 2) * 0.16, 0.25 + 0.05 * K(b * 5 + l), 0.062, 0.4, K(b * 3 + l), (l / 4 - 0.5) * 0.7); }
      sheet(fine ? 12 : 8, 2, (s, t) => { const a = s * TAU; return V(C[0] + cos(a) * 0.2 * (1 - t), YR - 0.03 + 0.06 * t, C[2] + sin(a) * 0.2 * (1 - t), 132, 0.5, 0.8, 0.4); });
    } else if (kind === 1) {
      // white radishes with their tops on
      const n = fine ? 13 : 7; for (let b = 0; b < n; b++) { const lay = b < n * 0.65 ? 0 : 1, a = b * 2.4 + 0.3, r = lay ? 0.05 : 0.115, d = a + PI / 2 + (K(b) - 0.5) * 0.9, up = (K(b + 4) - 0.35) * 0.3, L = 0.17 + 0.05 * K(b + 2), R = 0.026 + 0.009 * K(b + 3), c = [C[0] + cos(a) * r, YR + 0.012 + lay * 0.052, C[2] + sin(a) * r], D = [cos(d) * cos(up), sin(up), sin(d) * cos(up)], X = [-sin(d), 0, cos(d)], Y = [-cos(d) * sin(up), cos(up), -sin(d) * sin(up)];
        sheet(fine ? 7 : 4, fine ? 6 : 3, (s, t) => { const q = s * TAU, w = R * (t < 0.01 ? 0.35 : t > 0.99 ? 0.04 : 1.02 - 0.5 * ss(0.45, 1, t) * 1.3 - 0.25 * ss(0.2, 0, t)), l = (t - 0.5) * L; return V(c[0] + D[0] * l + (X[0] * cos(q) + Y[0] * sin(q)) * w, c[1] + D[1] * l + (X[1] * cos(q) + Y[1] * sin(q)) * w, c[2] + D[2] * l + (X[2] * cos(q) + Y[2] * sin(q)) * w, 132, 8 + s, t, 0.7 + 0.3 * sin(q)); }, true);
        for (let l = 0; l < (fine ? 4 : 1); l++) leaf([c[0] - D[0] * L * 0.49, c[1] - D[1] * L * 0.49, c[2] - D[2] * L * 0.49], d + PI + (l - 1.5) * 0.42, 0.45 + 0.25 * K(b * 9 + l), 0.13 + 0.05 * K(b * 11 + l), 0.026, 0.1, -1, (l - 1.5) * 0.3); }
      sheet(fine ? 12 : 8, 2, (s, t) => { const a = s * TAU; return V(C[0] + cos(a) * 0.2 * (1 - t), YR - 0.03 + 0.05 * t, C[2] + sin(a) * 0.2 * (1 - t), 132, 4.5, 0.8, 0.35); });
    } else if (kind === 0) {
      sheet(fine ? 20 : 10, fine ? 5 : 2, (s, t) => { const a = s * TAU, r = 0.2 * (1 - t); return V(C[0] + cos(a) * r, YR - 0.02 + 0.075 * (1 - (1 - t) ** 1.6) + 0.006 * sin(a * 3 + e) * sin(t * PI), C[2] + sin(a) * r, 135, cos(a) * r, sin(a) * r, 0.55 + 0.45 * ss(0, 0.4, t)); });
    } else if (kind === 2) {
      // bean curd: a tub of staves, a board across it, the curd cut in squares on a wet cloth, some of it sold
      const n = fine ? 22 : 10; sheet(n, fine ? 3 : 1, (s, t) => { const a = s * TAU, r = 0.178 + 0.02 * t; return V(C[0] + cos(a) * r, YB + 0.205 * t, C[2] + sin(a) * r, 133, s * 4 + 20, t, 0.55 + 0.45 * ss(0, 0.5, t) - 0.3 * ss(0.85, 1, t)); }, true);
      const wood = (u, v) => [u, v]; box([C[0], YR - 0.017, C[2]], [0.215, 0.012, 0.215], 133, wood); for (const s of [1, -1]) { box([C[0] + s * 0.209, YR + 0.006, C[2]], [0.008, 0.022, 0.217], 133, wood); box([C[0], YR + 0.006, C[2] + s * 0.209], [0.201, 0.022, 0.008], 133, wood); }
      const m = 5, st = 0.074; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const h = K(i * 7 + j * 3 + 20), sold = e > 0 ? i + j > 6 || (i === 4 && j > 0) : i > 2 && h > 0.35; if (sold) continue; box([C[0] + (i - 2) * st, YR + 0.022 + 0.002 * h, C[2] + (j - 2) * st], [0.0352, 0.027, 0.0352], 134, (u, v, q) => [u * 12 + 0.5, v * 12 + 0.5 + (q[1] > 0 ? 0 : 2)], 1, (h - 0.5) * 0.05); }
      // the cloth it lay under, thrown back over the edge
      sheet(fine ? 10 : 3, fine ? 12 : 4, (s, t) => { const u = (s - 0.5) * 0.23 + 0.075, l = t * (0.27 + 0.05 * s), x = 0.09 + l, ov = max(0, x - 0.214), f = 0.006 * sin(u * 40 + l * 9 + e) + 0.004 * sin(u * 90); return V(C[0] - min(x, 0.224) - ov * 0.06, YR + 0.02 + (t < 0.06 ? 0.014 : 0) + 0.022 * ss(0.1, 0.2, x) - 0.012 * ss(0.2, 0.23, x) - ov * 0.95 + f * (ov > 0 ? 0.4 : 1), C[2] + u * (1 + 0.1 * t) + (ov > 0 ? f * 1.5 : 0), 134, 10 + s, t, 0.75 + 0.25 * cos(u * 40 + l * 9 + e)); }, true);
    } else {
      // sweets: a little chest of drawers at each end; on one a tray of squares, on the other a sheaf of straw stuck with
      // sugared haws
      const y = (YB + YR) / 2; box([C[0], y, C[2]], [0.158, (YR - YB) / 2 - 0.008, 0.142], 133, (u, v, q) => (abs(q[0]) > 0.5 ? [40 + u + 0.142, v + 0.182] : [u, v])); for (const h of [YR - 0.006, YB + 0.006]) box([C[0], h, C[2]], [0.17, 0.01, 0.154], 133, (u, v) => [u, v]);
      if (e > 0) {
        for (const s of [1, -1]) { box([C[0] + s * 0.158, YR + 0.016, C[2]], [0.006, 0.014, 0.146], 133, (u, v) => [u, v]); box([C[0], YR + 0.016, C[2] + s * 0.14], [0.152, 0.014, 0.006], 133, (u, v) => [u, v]); }
        const nx = 6, nz = 5; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const h = K(i * 5 + j * 11); if (h > 0.86) continue; box([C[0] + (i - (nx - 1) / 2) * 0.05, YR + 0.014 + 0.003 * h, C[2] + (j - (nz - 1) / 2) * 0.053], [0.019, 0.011, 0.02], 134, (u, v) => [20 + (i % 3) * 2 + u * 20 + 0.5, v * 20 + 0.5], 1, (h - 0.43) * 0.5); }
      } else {
        sheet(fine ? 14 : 7, fine ? 6 : 3, (s, t) => { const a = s * TAU, r = t > 0.99 ? 0.012 : 0.062 + 0.014 * sin(t * PI) - 0.012 * (abs(t - 0.2) < 0.09 || abs(t - 0.8) < 0.09 ? 1 : 0); return V(C[0] + cos(a) * r, YR + 0.004 + min(t * 1.02, 0.985) * 0.33, C[2] + sin(a) * r, 134, 30 + s, t, 0.6 + 0.4 * t); }, true);
        const n = fine ? 15 : 10; for (let k = 0; k < n; k++) { const a = k * 2.4, h = YR + 0.11 + 0.2 * (k / n), up = 0.5 + 0.35 * K(k), D = [cos(a) * cos(up), sin(up), sin(a) * cos(up)], X = [-sin(a), 0, cos(a)], Y = [-cos(a) * sin(up), cos(up), -sin(a) * sin(up)], o = [C[0] + cos(a) * 0.05, h, C[2] + sin(a) * 0.05], nb = 5;
          sheet(fine ? 6 : 3, fine ? nb * 3 : 1, (s, t, i, j) => { const q = s * TAU, b = min(Math.floor(j / 3), nb - 1), m = fine ? [0.35, 1, 1][j - b * 3] ?? 0.2 : 0.85, r = m * (0.0165 - 0.0012 * b), l = fine ? 0.045 + (b + [0, 0.28, 0.72][j - b * 3] || 0.045 + nb) * 0.0275 : 0.045 + t * 0.137; const z = fine ? (j === nb * 3 ? 0.045 + nb * 0.0275 : 0.045 + (b + [0, 0.28, 0.72][j - b * 3]) * 0.0275) : l;
            return V(o[0] + D[0] * z + (X[0] * cos(q) + Y[0] * sin(q)) * r, o[1] + D[1] * z + (X[1] * cos(q) + Y[1] * sin(q)) * r, o[2] + D[2] * z + (X[2] * cos(q) + Y[2] * sin(q)) * r, 134, 40 + s, t * nb, m < 0.5 ? 0.45 : 0.75 + 0.25 * sin(q)); }, true);
          if (fine) sheet(3, 1, (s, t) => { const q = s * TAU, z = t ? 0.2 : 0; return V(o[0] + D[0] * z + X[0] * cos(q) * 0.0022 + Y[0] * sin(q) * 0.0022, o[1] + D[1] * z + Y[1] * sin(q) * 0.0022, o[2] + D[2] * z + X[2] * cos(q) * 0.0022 + Y[2] * sin(q) * 0.0022, 129, s, t); }); }
      }
    }
  }
  return done();
}

// ---- the two players of the water stage: a woman's body in what they wear, as the all-women troupes of the river towns
// play it. Cut here rather than in tools/people, for it is laid out round her by rule: a robe to the ground (hers open over
// a pleated skirt), wide sleeves with the long white ends the pose hangs on the arms, sash, and what is on the head.
// at: the body's own table at this level; fine: how finely the rest is cut
export function costume(at, fine, dan) {
  const P = [], N = [], uv = [], wa = [], wl = [], wb = [], ix = [], { PI, sin, cos, abs, max, min, hypot } = Math, TAU = PI * 2;
  const ss = (a, b, x) => { const t = min(max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }, mixn = (a, b, t) => a + (b - a) * t;
  const bp = at.position.array, bn = at.normal.array, bu = at.aPuv.array, bA = at.aWa.array, bL = at.aWl.array, bB = at.aWb.array, bi = at.index.array, part = (i) => bB[i * 4 + 2];
  // ---- the body: skin, eyes, the jacket as far as the elbow, its collar and the shoes; the rest is covered
  const to = new Map(), jacket = [];
  for (let t = 0; t < bi.length; t += 3) {
    const v = [bi[t], bi[t + 1], bi[t + 2]], k = part(v[0]);
    if (!(k === 0 || k === 1 || k === 3 || k === 6 || k === 7)) continue;
    if (k === 7 && v.every((i) => bu[i * 2] < 0.05 && bu[i * 2 + 1] < 0.05)) continue;      // the knot buttons
    if (k === 3 && v.every((i) => bA[i * 4] > 140 && bp[i * 3 + 1] < 1.17)) continue;
    if (k === 3) jacket.push(...v);
    for (const i of v) {
      if (!to.has(i)) {
        // what is left of the jacket's own sleeve is drawn in about the arm, to lie well inside the wide one
        const x = bp[i * 3], y = bp[i * 3 + 1], z = bp[i * 3 + 2], q = k === 3 ? 0.5 * ss(120, 215, bA[i * 4]) * ss(1.345, 1.25, y) : 0, ax = Math.sign(x) * (0.165 + 0.062 * max(0, 1.33 - y));
        to.set(i, P.length / 3); P.push(x + (ax - x) * q, y, z + (-0.004 - z) * q); N.push(bn[i * 4] / 127, bn[i * 4 + 1] / 127, bn[i * 4 + 2] / 127); uv.push(bu[i * 2], bu[i * 2 + 1]); for (let q = 0; q < 4; q++) { wa.push(bA[i * 4 + q]); wl.push(bL[i * 4 + q]); wb.push(bB[i * 4 + q]); } }
      ix.push(to.get(i));
    }
  }
  const n0 = P.length / 3, i0 = ix.length;
  const V = (x, y, z, pt, u, v, o = {}) => { P.push(x, y, z); N.push(0, 1, 0); uv.push(u, v); wa.push(...(o.a ?? [0, 0, 0, 255])); wl.push(...(o.l ?? [0, 0, 0, 0])); wb.push(o.neck ?? 0, o.head ?? 0, pt - 100, (o.ao ?? 1) * 255); return P.length / 3 - 1; };
  // a sheet of nv + 1 rows of nu + 1; f(i, j) puts a point down and gives its number
  const sheet = (nu, nv, f, flip) => { const b = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) b.push(f(i / nu, j / nv, i, j)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1, q = [b[a], b[a + 1], b[c], b[a + 1], b[c + 1], b[c]]; ix.push(...(flip ? q.reverse() : q)); } };
  const HEADW = { neck: 255, head: 255 };
  // ---- where a ray from o along -d (towards the body) first meets the jacket, and what that point goes with
  const hit = (o, d) => {
    let best = 1e9, who = -1;
    for (let t = 0; t < jacket.length; t += 3) {
      const a = jacket[t] * 3, b = jacket[t + 1] * 3, c = jacket[t + 2] * 3, e1 = [bp[b] - bp[a], bp[b + 1] - bp[a + 1], bp[b + 2] - bp[a + 2]], e2 = [bp[c] - bp[a], bp[c + 1] - bp[a + 1], bp[c + 2] - bp[a + 2]];
      const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (abs(det) < 1e-9) continue;
      const s = [o[0] - bp[a], o[1] - bp[a + 1], o[2] - bp[a + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < -0.02 || u > 1.02) continue;
      const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (w < -0.02 || u + w > 1.02) continue;
      const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (r > 0 && r < best) { best = r; who = jacket[t]; }
    }
    return who < 0 ? null : { p: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best], a: [bA[who * 4], bA[who * 4 + 1], 0, bA[who * 4 + 3]] };
  };
  // ---- the robe from the sash down. Deep folds that start at the waist, few of them reaching the hem, sharper on the
  // outside than the inside, as heavy silk hangs; two rows deep at the front, where it laps
  const F = [0.3, 0.95, 1.45, 2.1, 2.62, 3.3, 3.75, 4.4, 4.95, 5.5, 6.02];
  const fold = (a, h, sd) => { let f = 0; for (let k = 0; k < F.length; k++) { let d = a - F[k] - 0.1 * sin(k * 2.7 + sd) * h - 0.05 * sin(h * 4 + k + sd); d = Math.atan2(sin(d), cos(d)); const w = mixn(0.11, 0.2, h) * (0.8 + 0.4 * abs(sin(k * 5.1 + sd))), g = abs(d) / w; if (g < 1.6) f += (g < 1 ? (1 - g) ** 1.25 : 0) * (0.65 + 0.35 * sin(k * 3.3 + sd * 2)) * ss(k % 3 === 1 ? 0.35 : k % 3 ? 0.12 : 0, 0.75, h) - 0.35 * max(0, 1 - abs(g - 1.15) / 0.45); } return f; };
  const gown = (y0, y1, gap, r0, flare, amp, sd, nu, nv, u0, yb) => sheet(nu, nv, (s, t) => {
    const y = mixn(y0, y1, t ** 0.9), h = (y0 - y) / 1.0, g = gap ? mixn(gap[0], gap[1], h) : 0, a = g + s * (TAU - 2 * g), f = gap || s < 1 ? fold(a, min(h * 1.25, 1), sd) : fold(0, min(h * 1.25, 1), sd);
    const rx = r0[0] + flare * (0.62 * ss(0, 0.28, h) + 0.75 * h), rz = r0[1] + flare * (0.42 * ss(0, 0.25, h) + 0.75 * h), k = amp * ss(0, 0.6, h);
    const lap = gap ? 0.012 * ss(0.35, 0, min(s, 1 - s) * 6) * h : 0, m = f * k + lap, ex = sin(a) * (rx + m), ez = 0.045 + cos(a) * (rz + m) - 0.02 * ss(0, 0.2, h);
    return V(ex, y + (yb ?? 0) * f, ez, 119, u0 + a * 0.32, y, { ao: min(1, 0.42 + 0.75 * max(0, f + 0.3)) * mixn(0.75, 1, ss(0, 0.08, h)), a: [0, 0, 255, 255] });
  }, true);
  const nu = fine ? 88 : 30, nv = fine ? 13 : 5;
  if (dan) { gown(1.03, 0.5, [0.16, 0.42], [0.142, 0.118], 0.13, 0.042, 1.3, fine ? 72 : 26, fine ? 9 : 3, 0); gown(1.02, 0.02, null, [0.133, 0.108], 0.12, 0.036, 4.1, nu, nv, 20); }
  else gown(1.03, 0.06, null, [0.14, 0.116], 0.13, 0.05, 2.2, nu + (fine ? 16 : 6), nv, 0);
  // ---- the sleeves, a side at a time: how far along the arm, how far down across, which face of it
  for (const sx of [255, 0]) {
    const nr = fine ? 18 : 8, side = (n, a, b, pt) => sheet(nr, n, (s, t) => V(mixn(a, b, t), (1 - cos(s * TAU)) / 2, Math.sign(sin(s * TAU)) * abs(sin(s * TAU)) ** 0.6, pt, mixn(a, b, t), (1 - cos(s * TAU)) / 2 * (pt === 121 ? 0.3 : 1), { a: [0, 0, 0, sx], ao: 1 }), true);
    side(fine ? 18 : 8, -0.08, 0.5, 120); side(fine ? 16 : 6, 0.485, 1.1, 121);
  }
  // ---- laid on the jacket: a cloud collar in eight lobes for her, crossed bands for him; the sash over the join
  const lay = (r, off, pt, u, v, o) => { const q = hit(r[0], r[1]); if (!q) { const x = r[0][0], c = Math.sqrt(max(0, 1 - (x / 0.074) ** 2)); return V(x, min(r[0][1], 1.4), 0.027 + 0.058 * c + 0.006, pt, u, v, o); } return V(q.p[0] - r[1][0] * off, q.p[1] - r[1][1] * off, q.p[2] - r[1][2] * off, pt, u, v, { ...o, a: q.a }); };
  if (dan) {
    const C = [0, 1.27, 0.02], ray = (th, el) => { const d = [sin(th) * cos(el), sin(el), cos(th) * cos(el)]; return [[C[0] + d[0] * 0.6, C[1] + d[1] * 0.6, C[2] + d[2] * 0.6], [-d[0], -d[1], -d[2]]]; };
    sheet(fine ? 80 : 32, fine ? 7 : 3, (s, t0) => { const t = t0 && max(t0, 1 / 7), th = s * TAU, lobe = abs(cos(th * 4)) ** 0.6, sideways = abs(sin(th)), lo = mixn(0.3, -0.16, 0.3 + 0.7 * lobe) + 0.3 * sideways ** 2; const x = sin(th) * 0.071, y = 1.391 - 0.0225 * cos(th), z = 0.027 + cos(th) * 0.054; if (!t) return V(x, y, z, 122, th, 1, { ao: 0.7 }); const r = ray(th, mixn(Math.atan2(y - C[1], hypot(x, z - C[2])) - 0.09, lo, (t - 1 / 7) * 7 / 6)); return lay(r, 0.013 + 0.012 * sideways ** 3 * t, 122, th, 1 - t, { ao: mixn(0.75, 1, ss(0, 0.3, t)) }); }, true);
    for (const x of [-0.052, 0.052]) sheet(2, fine ? 7 : 3, (s, t) => lay([[x * mixn(0.9, 1, t) + (s - 0.5) * 0.034, mixn(1.27, 1.02, t), 0.6], [0, 0, -1]], 0.007, 123, 10 + s, s), true);
  } else for (const [k, sx] of [[0, -1], [1, 1]]) {
    // the left lapel over the right
    sheet(3, fine ? 12 : 5, (s, t) => { const y = mixn(1.4, k ? 1.04 : 1.2, t), x = sx * mixn(0.056, k ? -0.105 : -0.02, t ** 1.1), w = (s - 0.5) * 0.064; return lay([[x + w * 0.8, y + w * sx * 0.6, 0.6], [0, 0, -1]], 0.0075 + k * 0.004, 123, 10 + s, s); }, true);
  }
  sheet(fine ? 40 : 16, 2, (s, t) => { const a = s * TAU, y = mixn(1.088, 1.005, t), f = 1 + 0.02 * sin(a * 9 + t * 5); return V(sin(a) * 0.151 * f, y - 0.006 * cos(a), 0.046 + cos(a) * 0.122 * f, 123, a * 0.14, t, { ao: 0.95 }); });
  for (const [x, w, L] of dan ? [[0.02, 0.05, 0.62], [-0.028, 0.046, 0.52]] : [[0.045, 0.05, 0.6], [0.0, 0.044, 0.48]])
    sheet(fine ? 4 : 2, fine ? 9 : 4, (s, t) => { const y = 1.03 - t * L, h = (1.03 - y), a = x / 0.15; return V(x + (s - 0.5) * w * (1 + 0.25 * t) + 0.012 * sin(t * 5 + x * 60) * t, y, max(0.172, 0.18 + 0.13 * (0.42 * ss(0, 0.25, h) + 0.75 * h) - 0.02 * ss(0, 0.2, h) + 0.028 * ss(0, 0.5, h)) + 0.006 * sin(s * 6 + t * 3), 123, t * L, s, { ao: 1, a: [0, 0, 255, 255] }); }, true);
  // (the hanging ends go with the robe under them: the pose takes them for it)
  // ---- the head, round this point; a ball and a ring to build with
  const H = [0, 1.555, 0.043], blob = (c, r, m, n, pt, f, o = HEADW, up = [0, 1, 0]) => sheet(m, n, (s, t) => { const a = s * TAU, e = (t - 0.5) * PI, x = cos(a) * cos(e) * r[0], y = sin(e) * r[1], z = sin(a) * cos(e) * r[2]; const [u, v] = f(s, t); return V(c[0] + x + up[0] * y, c[1] + y * up[1], c[2] + z + up[2] * y, pt, u, v, o); });
  const pearl = (x, y, z, r, o = HEADW, k = 4.5) => blob([x, y, z], [r, r, r], fine ? 6 : 4, fine ? 4 : 2, 124, () => [k, 0.5], o);
  const ribbonOf = (pts, w, dir, pt, f, o = () => HEADW) => sheet(1, pts.length - 1, (s, t, i, j) => { const q = pts[j], d = dir(j / (pts.length - 1)); return V(q[0] + d[0] * (i - 0.5) * w(j / (pts.length - 1)), q[1] + d[1] * (i - 0.5) * w(j / (pts.length - 1)), q[2] + d[2] * (i - 0.5) * w(j / (pts.length - 1)), pt, ...f(i, j / (pts.length - 1)), o(j / (pts.length - 1))); });
  // the hair let down the back: it leaves the head at the nape and lies on the back below
  const back = (L, w0) => sheet(fine ? 8 : 4, fine ? 9 : 4, (s, t) => { const y = 1.6 - t * L, a = (s - 0.5), w = w0 * mixn(1, 0.55, ss(0.15, 1, t)), z = mixn(-0.055, -0.112, ss(0, 0.45, t)) + 0.012 * ss(0.5, 1, t); return V(sin(a * 2.3) * w * 0.72, y, z + (1 - cos(a * 2.3)) * w * 0.8 - 0.006 * cos(a * 14) * t, 126, s * 0.5, t, { neck: 255 * ss(1.28, 1.46, y), head: 255 * ss(1.38, 1.5, y), ao: 1, a: [0, 60 * t, 0, 255] }); }, false);
  if (dan) {
    // gummed hair over the crown, drawn up into a knot with two loops standing from it
    blob([0, 1.578, 0.036], [0.094, 0.094, 0.099], fine ? 20 : 10, fine ? 10 : 5, 126, (s, t) => [s * 1.5, t], HEADW); back(0.62, 0.15);
    blob([0, 1.685, 0.015], [0.05, 0.04, 0.046], fine ? 12 : 6, fine ? 7 : 4, 126, (s, t) => [s, t]);
    for (const sx of [1, -1]) { const m = fine ? 14 : 8, n = fine ? 7 : 4; sheet(m, n, (s, t) => { const a = s * TAU, b = t * TAU, R = 0.036, r = 0.0125 * (1 + 0.35 * cos(a)), x = (R + r * cos(b)) * cos(a), y = (R * 1.25 + r * cos(b)) * sin(a), z = r * sin(b) * 1.5; return V(sx * (0.033 + x * 0.8 + y * 0.28), 1.722 + y * 0.9, 0.008 + z - y * 0.15, 126, t * 0.4, s, HEADW); }); }
    // the front piece: an arc of gilt wire set with blue, highest in the middle, pearls trembling on its points
    const arc = (a, r) => [sin(a) * r * 0.93, 0, 0.036 + cos(a) * r];
    sheet(fine ? 30 : 12, fine ? 3 : 1, (s, t) => { const a = (s - 0.5) * 2.5, lobe = abs(cos((s - 0.5) * PI * 5)) ** 0.7, up = 0.012 + (0.04 * cos((s - 0.5) * 2.6) ** 2 + 0.012) * (0.45 + 0.55 * lobe), q = arc(a, 0.099 + 0.006 * t); return V(q[0], 1.618 - 0.022 * (a / 1.25) ** 2 + up * t, q[2], 124, (t > 0.3 && t < 0.95 ? 2 : 0) + s * 0 + abs((s * 5) % 1), t, HEADW); });
    for (let k = -2; k <= 2; k++) { const a = k * 0.5, q = arc(a, 0.107); pearl(q[0], 1.618 - 0.022 * (a / 1.25) ** 2 + 0.066 - abs(k) * 0.009, q[2], k ? 0.0065 : 0.009, { ...HEADW, a: [0, 40, 0, 255] }); if (fine) pearl(q[0], 1.622 - 0.022 * (a / 1.25) ** 2, q[2] + 0.002, 0.005); }
    // flowers at the temples, a smaller one behind; a pin with a string of beads each side
    const bloom = (c, r, d, k) => { const X = [d[2], 0, -d[0]], Y = [-d[1] * d[0], hypot(d[0], d[2]), -d[1] * d[2]]; for (let L = 0; L < (fine ? 2 : 1); L++) sheet(fine ? 20 : 10, 2, (s, t) => { const a = s * TAU + L * 0.63, e = r * (1 - L * 0.35) * t * (0.68 + 0.32 * abs(cos(a * 2.5))), up = (0.35 * t * t + L * 0.18) * r; return V(c[0] + X[0] * cos(a) * e + Y[0] * sin(a) * e + d[0] * up, c[1] + Y[1] * sin(a) * e + d[1] * up, c[2] + X[2] * cos(a) * e + Y[2] * sin(a) * e + d[2] * up, 125, k + s * 0.5, t, HEADW); }); };
    for (const sx of [1, -1]) {
      bloom([sx * 0.092, 1.612, 0.062], 0.03, [sx * 0.8, 0.2, 0.55], 0); bloom([sx * 0.1, 1.582, 0.03], 0.021, [sx * 0.95, 0.05, 0.25], 1.2); bloom([sx * 0.074, 1.65, 0.05], 0.019, [sx * 0.6, 0.65, 0.4], 1.2);
      for (const [dx, L] of [[0, 0.125], [0.011, 0.1], [-0.011, 0.1]].slice(0, fine ? 3 : 1)) { const n = fine ? 8 : 3; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; pearl(sx * (0.107 + 0.002 * t), 1.577 - L * t, 0.058 + dx, i === n - 1 ? 0.0052 : 0.0034, { neck: 255, head: 255, a: [0, 255 * t, 0, 255] }, i % 3 === 2 ? 6.5 : 4.5); } }
      pearl(sx * 0.089, 1.488, 0.03, 0.0055, HEADW, 6.5);
    }
  } else {
    // his cap: a band close about the brow, soft folds rising to a ridge that leans back, a jade at the front, a wing of cloud
    // over each ear and two long ends down the back
    back(0.34, 0.11);
    // (across the brow it is a hand high; behind, half as high again; flat at the sides, widest at the top, where it is pressed to a ridge)
    const capAt = (a, t) => { const c = cos(a), k = ss(0.25, 1, t), sq = 1 / (abs(c) ** 4 + abs(sin(a)) ** 4) ** 0.25, r = mixn(1, sq, 0.75 * k), bd = t <= 0.27 ? 0.0055 : 0; return [sin(a) * (mixn(0.0925, 0.0905, k) * r + bd), 1.612 + 0.016 * c - 0.055 * (1 - t) * ss(0.1, -1, c) + t * (0.092 - 0.04 * c), 0.034 - 0.012 * k + c * (mixn(0.101, 0.074, k) * r + bd)]; };
    sheet(fine ? 44 : 20, fine ? 11 : 5, (s, t) => { const a = s * TAU, q = capAt(a, t); return V(...q, 127, a * 0.1, t, { ...HEADW, ao: t > 0.27 && t < 0.4 ? 0.65 : 1 }); }, true);
    // the top goes in from the edge to the ridge, which runs from side to side
    sheet(fine ? 44 : 20, 3, (s, t) => { const a = s * TAU, q = capAt(a, 1); return V(q[0] * mixn(1, 0.86, t), mixn(q[1], 1.757, t), mixn(q[2], 0.018, t), 127, a * 0.1, 0.95 - t * 0.3, HEADW); }, true);
    blob([0, 1.645, 0.146], [0.013, 0.017, 0.006], fine ? 10 : 6, fine ? 5 : 3, 124, () => [6.5, 0.5]); blob([0, 1.645, 0.143], [0.017, 0.021, 0.005], fine ? 12 : 6, fine ? 4 : 3, 124, () => [0.5, 0.3]);
    for (const sx of [1, -1]) {
      sheet(fine ? 14 : 7, 2, (s, t) => { const a = s * TAU, e = (0.034 + 0.009 * cos(a * 3)) * t; return V(sx * (0.096 + 0.018 * t * (0.6 - cos(a))), 1.652 + sin(a) * e, 0.012 + cos(a) * e * 1.3, 127, a * 0.06, 0.32 + 0.65 * t, HEADW); }, sx < 0);
      const n = fine ? 9 : 4, pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [sx * mixn(0.03, 0.062, t), 1.64 - t * 0.52, mixn(-0.075, -0.1, ss(0, 0.5, t)) + 0.02 * ss(0.6, 1, t)]; });
      ribbonOf(pts, () => 0.03, () => [1, 0, 0.15], 127, (i, t) => [i * 0.12, 0.31 + 0.66 * (i ? 1 : 0) * 1], (t) => { const y = 1.64 - t * 0.52; return { neck: 255 * ss(1.26, 1.46, y), head: 255 * ss(1.36, 1.5, y), a: [0, 170 * t, 0, 255] }; });
    }
  }
  // ---- normals of what was made here (the body brings its own), and the tables put together
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(ix.slice(i0)); g.computeVertexNormals(); const gn = g.attributes.normal.array;
  // a sheet closed on itself has two points at the join: they share a normal
  const seam = new Map(); for (let i = n0; i < P.length / 3; i++) { const k = `${wb[i * 4 + 2]},${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`, q = seam.get(k); if (q === undefined) seam.set(k, i); else for (let c = 0; c < 3; c++) gn[q * 3 + c] = gn[i * 3 + c] = gn[q * 3 + c] + gn[i * 3 + c]; }
  const n8 = new Int8Array(P.length / 3 * 4); for (let i = 0; i < P.length / 3; i++) { const q = i < n0 ? [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]] : [gn[i * 3], gn[i * 3 + 1], gn[i * 3 + 2]], l = hypot(...q) || 1; for (let c = 0; c < 3; c++) n8[i * 4 + c] = Math.round(q[c] / l * 127); }
  const u8 = (a) => new THREE.BufferAttribute(new Uint8Array(a.map((v) => min(255, max(0, Math.round(v))))), 4, true);
  return { position: g.attributes.position, normal: new THREE.BufferAttribute(n8, 4, true), aPuv: new THREE.BufferAttribute(new Float32Array(uv), 2), aWa: u8(wa), aWl: u8(wl), aWb: u8(wb), index: new THREE.BufferAttribute(new Uint16Array(ix), 1) };
}
