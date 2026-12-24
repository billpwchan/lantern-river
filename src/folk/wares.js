// Small things people have about them, close enough to the eye to need modelling: the washerwoman's staved basin and her
// basket of washing, and at the night market the toy seller's table (clay tigers and birds, rattle drums, pinwheels,
// paper kites) and the water bucket under every stall. life.js says where they stand (the washers' and the stalls' own
// matrices); all are drawn with one material, which paints each piece from where the point lies on it.
import * as THREE from 'three';
import { patch } from '../engine/patch.js';

const TAU = Math.PI * 2;
const hash1 = (x) => { const v = Math.sin(x * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
const mat4 = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// what a surface is made of (aCol.w); aLoc is where the point lies on its piece, by kind:
const PLAIN = 0, // painted, glazed or lacquered: nothing
  STAVE = 1, // staves: round them (whole numbers at the joints), up them (m)
  WEAVE = 2, // woven bamboo: round in stakes, up in rows
  WATER = 3,
  CLOTH = 4, // metres over the cloth, and 1 where it is printed blue and white
  WOOD = 5, // across and along the grain (m)
  STRAW = 6, // round and along (m): straw, split bamboo
  TIGER = 7, BIRD = 8, DRUM = 9, SWALLOW = 10, FISH = 11, DOLL = 12; // the toy's own frame (m), painted there
const HEAD = /* glsl */ `
varying vec4 vWc; varying vec3 vWl;
`;

// ------------------------------------------------------------------ building
// a heap of pieces, each with its matrix, colour, kind and the function that says where its points lie on it
class Heap {
  constructor() { this.p = []; this.n = []; this.c = []; this.l = []; this.s = []; this.i = []; }
  add(g, m, col, kind, loc = null, spin = null) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, D = g.attributes.shade, base = this.p.length / 3;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      const q = loc ? loc(v.x, v.y, v.z, U ? U.getX(i) : 0, U ? U.getY(i) : 0) : [v.x, v.y, v.z];
      v.applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      const d = D ? D.getX(i) : 1; this.c.push(col[0] * d, col[1] * d, col[2] * d, kind); this.l.push(q[0], q[1], q[2] || 0);
      this.s.push(...(spin || [0, 0, 0, 0]));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(base + i);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['aCol', this.c, 4], ['aLoc', this.l, 3], ['aSpin', this.s, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(this.i);
    return g;
  }
}
// turned on the y axis through [r, y] points, smooth along the run; uv: round 0..1, along in metres
function turned(prof, seg, wob = null) {
  const p = [], uv = [], ix = [], n = prof.length;
  let run = 0;
  prof.forEach(([r, y], k) => {
    if (k) run += Math.hypot(r - prof[k - 1][0], y - prof[k - 1][1]);
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, w = wob ? wob(a, y) : 0; p.push(Math.cos(a) * (r + w), y, Math.sin(a) * (r + w)); uv.push(j / seg, run); }
  });
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < seg; j++) { const a = k * (seg + 1) + j, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  g.computeVertexNormals();
  // the seam's two rows of points are one edge
  const N = g.attributes.normal;
  for (let k = 0; k < n; k++) { const a = k * (seg + 1), b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), L = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / L, y / L, z / L); N.setXYZ(b, x / L, y / L, z / L); }
  return g;
}
// a tube of radius r (or r(t)) along the points of f(t), t 0..1; uv: round 0..1, along in metres
function tube(f, r, steps, seg, closed = false) {
  const p = [], nr = [], uv = [], ix = [], a = new THREE.Vector3(), b = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), W = new THREE.Vector3(), up = new THREE.Vector3();
  let run = 0; const last = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, e = 1e-3;
    a.set(...f(closed ? t : Math.max(0, t - e))); b.set(...f(closed ? t + e : Math.min(1, t + e)));
    T.subVectors(b, a).normalize(); up.set(0, 1, 0); if (Math.abs(T.y) > 0.9) up.set(1, 0, 0);
    S.crossVectors(T, up).normalize(); W.crossVectors(S, T);
    const c = f(t), R = typeof r === 'function' ? r(t) : r;
    if (i) run += last.distanceTo(b.set(...c)); last.set(...c);
    for (let j = 0; j <= seg; j++) {
      const q = (j / seg) * TAU, x = Math.cos(q), y = Math.sin(q), n = [S.x * x + W.x * y, S.y * x + W.y * y, S.z * x + W.z * y];
      p.push(c[0] + n[0] * R, c[1] + n[1] * R, c[2] + n[2] * R); nr.push(...n); uv.push(j / seg, run);
    }
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < seg; j++) { const q = i * (seg + 1) + j, w = q + seg + 1; ix.push(q, q + 1, w, w, q + 1, w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  return g;
}
const line = (a, b) => (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ball = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
// value noise over the plane, for creased cloth
const vn = (x, y, s) => { const h = (i, j) => hash1(i * 7.31 + j * 13.7 + s * 3.1), i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
// wet washing dropped in a heap: a low mound rx by rz, h high, its creases running mostly one way, its edge tucked under
function crumple(rx, rz, h, seed, n = 18) {
  const p = [], uv = [], ix = [], shade = [], dir = hash1(seed) * 3.14, cd = Math.cos(dir), sd = Math.sin(dir);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    // a square of cloth pressed into a round
    const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1, x = u * Math.sqrt(1 - v * v / 2), z = v * Math.sqrt(1 - u * u / 2), r = Math.min(1, Math.hypot(x, z));
    const a = x * cd + z * sd, b = z * cd - x * sd;
    const ridge = 1 - Math.pow(Math.abs(vn(a * 2.2 + seed, b * 5.5, seed) * 2 - 1), 0.7), fine = 1 - Math.pow(Math.abs(vn(a * 4.5 + 9, b * 10 + seed, seed + 4) * 2 - 1), 0.8);
    const e = Math.sqrt(Math.max(0, 1 - r * r)), out = 1 + 0.16 * (vn(Math.atan2(z, x) * 1.6 + 5, seed, seed) - 0.5);
    p.push(x * rx * out, h * (e * (0.38 + 0.52 * ridge + 0.26 * fine) - (r > 0.97 ? 0.12 : 0)), z * rz * out);
    uv.push(u * rx * 1.7, v * rz * 1.7);
    // the bottom of a crease is in the shade of its sides
    shade.push(Math.min(1.06, 0.42 + 0.5 * ridge + 0.34 * fine) * (0.72 + 0.28 * Math.min(1, e * 2)));
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i, w = q + n + 1; ix.push(q, w, q + 1, w, w + 1, q + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  g.computeVertexNormals();
  return g;
}

// linear colours
const FIR = [0.36, 0.215, 0.105], FIR_IN = [0.25, 0.15, 0.08], CANE = [0.5, 0.37, 0.17], CANE_OLD = [0.36, 0.25, 0.115];
const LINEN = [0.47, 0.44, 0.37], INDIGO = [0.026, 0.042, 0.088], MADDER = [0.2, 0.055, 0.042], RED = [0.52, 0.035, 0.022], GOLD = [0.78, 0.45, 0.06];

// a vessel of staves held by plaited hoops: r1 at the lip, r0 at the foot, h high, t thick, n staves; water to `fill`
function staved(H, m, { r1, r0, h, t, n, hoops, fill, seg = 40, ears = 0 }) {
  const at = (y) => r0 + (r1 - r0) * (y / h), S = (x, y, z, u, v) => [u * n, v, n];
  // no two staves quite as long
  const lip = turned([[r1, h], [r1 - t * 0.2, h + 0.003], [r1 - t * 0.8, h + 0.003], [r1 - t, h]], seg), L = lip.attributes.position;
  for (let i = 0; i < L.count; i++) L.setY(i, L.getY(i) + (hash1(Math.floor((lip.attributes.uv.getX(i) * n) % n) + n) - 0.5) * 0.004);
  H.add(turned([[at(0.006) - 0.004, 0], [at(0.006), 0.006], [at(h * 0.5), h * 0.5], [r1, h]], seg), m, FIR, STAVE, S);
  H.add(lip, m, [FIR[0] * 1.15, FIR[1] * 1.15, FIR[2] * 1.15], STAVE, S);
  H.add(turned([[r1 - t, h], [at(fill) - t, fill - 0.004]], seg), m, FIR_IN, STAVE, S);
  for (const y of hoops) H.add(turned([-1, -0.6, 0, 0.6, 1].map((k) => [at(y + k * 0.009) + 0.0065 * Math.sqrt(Math.max(0, 1 - k * k)) - 0.001, y + k * 0.009]), seg), m, CANE_OLD, STRAW, (x, yy, z, u, v) => [v + u * 1.4, u * 9, 1]);
  H.add(new THREE.CircleGeometry(at(fill) - t + 0.002, 28), new THREE.Matrix4().multiplyMatrices(m, mat4(0, fill, 0, 1, 1, 1, -Math.PI / 2)), [0.028, 0.034, 0.03], WATER);
  // two staves left long to lift it by, a hole through each
  for (let k = 0; k < ears; k++) {
    const a = k * Math.PI + 0.35, w = 0.034, sh = new THREE.Shape();
    sh.moveTo(-w, -0.02); sh.lineTo(w, -0.02); sh.lineTo(w, 0.024); sh.quadraticCurveTo(w * 0.8, 0.045, 0, 0.046); sh.quadraticCurveTo(-w * 0.8, 0.045, -w, 0.024);
    const ho = new THREE.Path(); ho.absellipse(0, 0.016, 0.015, 0.0085, 0, TAU); sh.holes.push(ho);
    const g = new THREE.ExtrudeGeometry(sh, { depth: t * 0.9, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1, curveSegments: 6 });
    H.add(g, new THREE.Matrix4().multiplyMatrices(m, mat4(Math.sin(a) * (r1 - t * 1.0), h, Math.cos(a) * (r1 - t * 1.0), 1, 1, 1, 0, a, 0)), FIR, WOOD, (x, y) => [x, y, 3 + k]);
  }
}

// the washing: the basin beside her on the stone (its origin its own centre), clothes soaking in it
function basinGeo() {
  const H = new Heap();
  staved(H, mat4(), { r1: 0.205, r0: 0.176, h: 0.135, t: 0.015, n: 19, hoops: [0.032, 0.1], fill: 0.1, ears: 2 });
  H.add(crumple(0.115, 0.1, 0.05, 3.7), mat4(-0.035, 0.09, 0.02, 1, 1, 1, 0.06, 0.4, 0.05), [LINEN[0] * 0.72, LINEN[1] * 0.72, LINEN[2] * 0.7], CLOTH, (x, y, z, u, v) => [u, v, 0]);
  H.add(crumple(0.075, 0.09, 0.04, 8.2, 14), mat4(0.085, 0.092, -0.045, 1, 1, 1, -0.05, 1.2, 0), INDIGO, CLOTH, (x, y, z, u, v) => [u, v, 1]);
  return H.geometry();
}
// her basket, 0.24 m high to the rim: a foot, the woven side bellied out, a rim of two canes laid round each other, the
// handle over it, and the washing heaped in it, a sleeve over the edge
function basketGeo() {
  const H = new Heap(), P = [[0.128, 0.012], [0.142, 0.03], [0.163, 0.08], [0.174, 0.13], [0.177, 0.17], [0.174, 0.205]];
  H.add(turned([[0.12, 0], [0.132, 0.004], [0.134, 0.016], [0.128, 0.022]], 36), mat4(), CANE_OLD, STRAW, (x, y, z, u, v) => [v, u * 5, 2]);
  H.add(turned(P, 40), mat4(), CANE, WEAVE, (x, y, z, u, v) => [u * 34, v / 0.0098, 1]);
  H.add(turned([[0.17, 0.205], [0.158, 0.15]], 32), mat4(), CANE_OLD, WEAVE, (x, y, z, u, v) => [u * 34, v / 0.0098, 1]);
  for (const k of [0, 1]) H.add(tube((t) => { const a = t * TAU, q = a * 17 + k * Math.PI, r = 0.175 + 0.0055 * Math.cos(q); return [Math.cos(a) * r, 0.209 + 0.0055 * Math.sin(q), Math.sin(a) * r]; }, 0.0062, 102, 5, true), mat4(), k ? CANE : [CANE[0] * 0.8, CANE[1] * 0.78, CANE[2] * 0.75], STRAW, (x, y, z, u, v) => [u * 0.04, v, 3]);
  for (const dx of [-0.008, 0.008]) H.add(tube((t) => { const a = Math.PI * t; return [Math.cos(a) * (0.17 + 0.012 * Math.sin(a)), 0.17 + Math.pow(Math.sin(a), 0.7) * 0.235, dx * (1 + 0.5 * Math.sin(a * 6))]; }, 0.0062, 30, 6), mat4(0, 0, 0, 1, 1, 1, 0, 0.5, 0), CANE, STRAW, (x, y, z, u, v) => [u * 0.04, v, 4]);
  const C = (print) => (x, y, z, u, v) => [u, v, print];
  H.add(crumple(0.13, 0.125, 0.115, 1.3, 22), mat4(-0.022, 0.185, 0.02), LINEN, CLOTH, C(0));
  H.add(crumple(0.09, 0.1, 0.095, 5.1), mat4(0.07, 0.2, -0.035, 1, 1, 1, 0, 0.6, -0.12), INDIGO, CLOTH, C(1));
  H.add(crumple(0.07, 0.075, 0.075, 9.4, 14), mat4(-0.05, 0.205, -0.085, 1, 1, 1, 0.1, 0.2, 0.1), MADDER, CLOTH, C(0));
  // the sleeve hanging out: a strip over the rim and down the side
  const g = new THREE.PlaneGeometry(0.085, 0.2, 6, 14), q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const s = 0.1 - q.getY(i), x = q.getX(i), fold = 0.006 * Math.sin(x * 130 + s * 9) * (0.4 + s * 4);
    const over = Math.max(0, s - 0.06);
    q.setXYZ(i, x * (1 - s * 0.9), 0.232 - over * 0.97 - 0.02 * Math.max(0, 0.03 - s) / 0.03 + (s < 0.06 ? fold : 0), 0.13 + Math.min(s, 0.06) + 0.004 + (s >= 0.06 ? fold + 0.007 * Math.sin(Math.min(1, over / 0.05) * Math.PI / 2) - over * 0.06 : 0));
  }
  g.computeVertexNormals();
  H.add(g, mat4(0, 0, 0, 1, 1, 1, 0, 0.75, 0), LINEN, CLOTH, (x, y, z, u, v) => [u * 0.085, v * 0.2, 0]);
  return H.geometry();
}
// what she beats on the stone: a wet thing folded over on itself (on the washer's own frame)
function beatenGeo() {
  const H = new Heap();
  H.add(crumple(0.15, 0.1, 0.03, 6.4, 20), mat4(-0.12, 0, 0.43, 1, 1, 1, 0, 0.3, 0), [0.08, 0.12, 0.22], CLOTH, (x, y, z, u, v) => [u, v, 1]);
  H.add(crumple(0.07, 0.08, 0.022, 2.9, 12), mat4(-0.02, 0.004, 0.47, 1, 1, 1, 0, 1.1, 0), [0.4, 0.4, 0.37], CLOTH, (x, y, z, u, v) => [u, v, 0]);
  return H.geometry();
}
// under a stall's table: a bucket of water with its rope
function bucketGeo() {
  const H = new Heap(), m = mat4(-0.35, 0.236, 0.02);
  staved(H, m, { r1: 0.142, r0: 0.118, h: 0.225, t: 0.013, n: 15, hoops: [0.045, 0.172], fill: 0.17, seg: 32 });
  H.add(tube((t) => { const a = Math.PI * t; return [Math.cos(a) * 0.137, 0.2 + 0.055 * Math.sin(a) - 0.0, 0.05 * Math.sin(a)]; }, 0.0055, 18, 5), m, [0.33, 0.25, 0.14], STRAW, (x, y, z, u, v) => [u * 0.035 + v * 0.7, v, 5]);
  // and a lidded hamper of split bamboo, bound at the rims
  const wv = (w, h, d, y, col) => {
    const g = new THREE.BoxGeometry(w, h, d), N = g.attributes.normal, P = g.attributes.position; let i = 0;
    H.add(g, mat4(0.32, y, 0, 1, 1, 1, 0, 0.03, 0), col, WEAVE, (a, b, c) => { const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)); i = (i + 1) % P.count; return nx > 0.5 ? [c / 0.0165, b / 0.0105, 1] : ny > 0.5 ? [a / 0.0165, c / 0.0105, 1] : [a / 0.0165, b / 0.0105, 1]; });
  };
  wv(0.4, 0.13, 0.28, 0.3, CANE_OLD); wv(0.42, 0.045, 0.3, 0.375, CANE);
  for (const [y, w, d] of [[0.243, 0.404, 0.284], [0.356, 0.424, 0.304], [0.396, 0.424, 0.304]]) for (const s of [1, -1]) {
    const m = mat4(0.32, y, 0, 1, 1, 1, 0, 0.03, 0), G = (x, yy, z, u, v) => [u * 0.05, v, 12];
    H.add(tube(line([-w / 2, 0, s * d / 2], [w / 2, 0, s * d / 2]), 0.0065, 1, 6), m, CANE, STRAW, G); H.add(tube(line([s * w / 2, 0, -d / 2], [s * w / 2, 0, d / 2]), 0.0065, 1, 6), m, CANE, STRAW, G);
  }
  return H.geometry();
}

// ------------------------------------------------------------------ the toys, each about its own foot
function tiger(H, m) { // 泥老虎: sitting up, all head and chest, 0.13 m high
  const T = (g, k) => H.add(g, new THREE.Matrix4().multiplyMatrices(m, k), GOLD, TIGER, (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(k); return [v.x, v.y, v.z]; });
  T(ball(1, 14, 10), mat4(0, 0.043, -0.016, 0.043, 0.045, 0.052, -0.35));
  T(ball(1, 16, 12), mat4(0, 0.087, 0.018, 0.046, 0.04, 0.036));
  T(ball(1, 10, 7), mat4(0, 0.077, 0.048, 0.021, 0.015, 0.014));
  for (const s of [1, -1]) {
    T(ball(1, 8, 6), mat4(s * 0.034, 0.122, 0.012, 0.014, 0.014, 0.008));
    T(ball(1, 8, 6), mat4(s * 0.026, 0.022, 0.032, 0.0145, 0.026, 0.0165));
    T(ball(1, 8, 5), mat4(s * 0.04, 0.02, -0.02, 0.018, 0.022, 0.03));
  }
  T(tube((t) => [0.014 * Math.sin(t * 3), 0.03 + t * 0.07, -0.062 - 0.016 * Math.sin(t * Math.PI)], (t) => 0.0085 - 0.003 * t, 7, 6), mat4());
}
function clayBird(H, m, col) { // 泥叫叫: a clay whistle in the shape of a bird
  const B = (g, k, c = col) => H.add(g, new THREE.Matrix4().multiplyMatrices(m, k), c, BIRD, (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(k); return [v.x, v.y, v.z]; });
  B(ball(1, 12, 9), mat4(0, 0.032, 0, 0.023, 0.024, 0.034, 0.15));
  B(ball(1, 10, 8), mat4(0, 0.061, 0.023, 0.0165, 0.016, 0.0175));
  B(new THREE.ConeGeometry(0.0055, 0.016, 7), mat4(0, 0.059, 0.046, 1, 1, 1, Math.PI / 2), GOLD);
  B(new THREE.ConeGeometry(0.014, 0.045, 8), mat4(0, 0.043, -0.042, 1, 1, 0.45, -1.15));
  B(new THREE.CylinderGeometry(0.015, 0.019, 0.012, 10), mat4(0, 0.005, 0));
}
function doll(H, m, col) { // 泥人: a round child in a red jacket
  const D = (g, k) => H.add(g, new THREE.Matrix4().multiplyMatrices(m, k), col, DOLL, (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(k); return [v.x, v.y, v.z]; });
  D(ball(1, 14, 9), mat4(0, 0.036, 0, 0.041, 0.038, 0.034));
  D(ball(1, 14, 10), mat4(0, 0.092, 0.003, 0.03, 0.028, 0.027));
  for (const s of [1, -1]) { D(ball(1, 7, 5), mat4(s * 0.024, 0.119, -0.002, 0.0095, 0.0095, 0.0095)); D(ball(1, 7, 5), mat4(s * 0.03, 0.045, 0.022, 0.013, 0.012, 0.012)); }
}
function rattle(H, m, col) { // 拨浪鼓: hide heads on a red shell, a bead each side on its cord
  const R = (g, k, c, kind, loc) => H.add(g, new THREE.Matrix4().multiplyMatrices(m, k), c, kind, loc);
  R(tube(line([0, 0, 0], [0, 0.245, 0]), 0.0046, 1, 7), mat4(), [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45], PLAIN);
  R(ball(0.0075, 7, 5), mat4(0, 0.247, 0), GOLD, PLAIN);
  const c = mat4(0, 0.195, 0, 1, 1, 1, Math.PI / 2);
  R(turned([[0.0375, -0.015], [0.0415, -0.008], [0.0425, 0], [0.0415, 0.008], [0.0375, 0.015]], 22), c, col, DRUM, (x, y, z) => [x, z, 2 + y * 100]);
  for (const s of [1, -1]) R(turned([[0.0385, s * 0.0148], [0.03, s * 0.0166], [0.0001, s * 0.0168]], 22), c, [0.72, 0.62, 0.44], DRUM, (x, y, z) => [x, z, 0]);
  for (const s of [1, -1]) {
    R(tube((t) => [s * (0.042 + 0.016 * Math.sin(t * 2.2)), 0.197 - 0.045 * t * t, 0.006 * Math.sin(t * 3)], 0.0013, 5, 4), mat4(), RED, PLAIN);
    R(ball(0.0072, 8, 6), mat4(s * (0.042 + 0.016 * Math.sin(2.2)), 0.147, 0.001), GOLD, PLAIN);
  }
}
// 风车: each vane a corner of the paper brought round to the pin, the paper bellied between; it turns about the pin
function pinwheel(H, x, y, z, R, cA, cB, rate, vanes = 4, tilt = 0) {
  const spin = [x, y, z, rate], n = 5;
  for (let k = 0; k < vanes; k++) {
    const p = [], ix = [], a0 = (k / vanes) * TAU, w = (TAU / vanes) * 0.86;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / n, a = a0 + v * w, r = u * R * (1 - v * v * u * 0.94);
      p.push(Math.cos(a) * r, Math.sin(a) * r, R * 0.42 * Math.sin(Math.PI * Math.pow(u, 0.8)) * v * v + 0.004);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i, e = q + n + 1; ix.push(q, q + 1, e, e, q + 1, e + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    H.add(g, mat4(x, y, z), k % 2 ? cA : cB, PLAIN, () => [0, 0, 1], spin);
  }
  H.add(ball(0.0075, 7, 5), mat4(x, y, z + 0.012), GOLD, PLAIN);
}
// a kite of paper on split cane, hung flat by its bridle and stirring there: an outline drawn on one half
function kite(H, half, x, y, z, sc, kind, col, tails) {
  const sh = new THREE.Shape(), pts = [...half, ...half.slice().reverse().map(([a, b]) => [-a, b])];
  sh.moveTo(...pts[0]); sh.splineThru(pts.slice(1).map((p) => new THREE.Vector2(...p))); sh.closePath();
  const g = new THREE.ShapeGeometry(sh, 3), spin = [x, y + 0.24 * sc, z, -100 - hash1(x * 7)], P = g.attributes.position;
  // the wings bowed back by the cross cane
  for (let i = 0; i < P.count; i++) P.setZ(i, -0.28 * P.getX(i) * P.getX(i));
  g.computeVertexNormals();
  H.add(g, mat4(x, y, z, sc, sc, sc), col, kind, (a, b) => [a, b, 0], spin);
  H.add(tube(line([0, 0.24, 0], [0, 0.05, 0.004]), 0.0016, 1, 3), mat4(x, y, z, sc, sc, sc), [0.4, 0.36, 0.28], PLAIN, null, spin);
  for (const [tx, ty, L, c] of tails) {
    const q = new THREE.PlaneGeometry(0.014, L, 1, 12), T = q.attributes.position;
    for (let i = 0; i < T.count; i++) { const s = L / 2 - T.getY(i); T.setXYZ(i, T.getX(i) + tx + 0.012 * Math.sin(s * 22 + tx * 40), ty - s, 0.012 * Math.sin(s * 16 + tx * 9) * Math.min(1, s * 6)); }
    q.computeVertexNormals();
    H.add(q, mat4(x, y, z, sc, sc, sc), c, PLAIN, () => [0, 0, 1], spin);
  }
}
const SWALLOW_HALF = [[0, 0.205], [0.035, 0.198], [0.052, 0.168], [0.046, 0.138], [0.09, 0.142], [0.19, 0.17], [0.275, 0.165], [0.315, 0.115], [0.268, 0.082], [0.16, 0.062], [0.075, 0.03], [0.062, -0.03], [0.1, -0.12], [0.125, -0.2], [0.085, -0.19], [0.03, -0.105], [0, -0.075]];
const FISH_HALF = [[0, 0.2], [0.05, 0.185], [0.085, 0.13], [0.092, 0.09], [0.17, 0.1], [0.2, 0.05], [0.15, 0.015], [0.085, 0.01], [0.055, -0.06], [0.1, -0.11], [0.17, -0.2], [0.1, -0.21], [0.035, -0.165], [0, -0.13]];

// the toy seller's table, in the stall's own frame (life.js stallGeo): the table's top at T, the lane along +z, the
// vendor behind it, a lantern rack on the back edge which his kites hang above
const T = 0.825;
function toysGeo() {
  const H = new Heap();
  // a cloth under it all, indigo printed with white, down over the front board, its hem not quite straight
  const g = new THREE.PlaneGeometry(1.22, 0.86, 40, 22), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), s = 0.43 - p.getY(i), edge = 0.56, r = 0.012;
    uv.setXY(i, x, s);
    const d = Math.max(0, s - edge), f = Math.min(1, d / 0.1), wave = 0.012 * Math.sin(x * 21 + 1.3 * Math.sin(x * 7)) * f;
    p.setXYZ(i, x * (1 + 0.01 * f), T + 0.004 + 0.0025 * vn(x * 9, s * 9, 2) - Math.max(0, d - r) - (d > 0.2 ? 0.012 * Math.sin(x * 9 + 1) : 0), -0.235 + Math.min(s, edge) + Math.min(d, r) + 0.006 + wave + 0.004 * f);
  }
  g.computeVertexNormals();
  H.add(g, mat4(), INDIGO, CLOTH, (x, y, z, u, v) => [u, v, 2]);
  tiger(H, mat4(-0.2, T + 0.004, 0.14, 1.25, 1.25, 1.25, 0, -0.25, 0));
  tiger(H, mat4(-0.045, T + 0.004, 0.2, 0.95, 0.95, 0.95, 0, 0.15, 0));
  tiger(H, mat4(0.085, T + 0.004, 0.12, 1.1, 1.1, 1.1, 0, 0.35, 0));
  // the ones turned to whoever looks in from the water
  tiger(H, mat4(0.02, T + 0.004, -0.13, 1.1, 1.1, 1.1, 0, Math.PI - 0.3, 0));
  doll(H, mat4(0.225, T + 0.004, 0.17, 1.05, 1.05, 1.05, 0, 0.1, 0), RED);
  doll(H, mat4(0.31, T + 0.004, 0.2, 0.95, 0.95, 0.95, 0, -0.2, 0), [0.05, 0.2, 0.1]);
  doll(H, mat4(0.17, T + 0.004, -0.12, 1.05, 1.05, 1.05, 0, Math.PI + 0.2, 0), RED);
  const BC = [[0.5, 0.34, 0.06], [0.07, 0.24, 0.13], [0.5, 0.06, 0.04], [0.06, 0.13, 0.32], [0.62, 0.55, 0.42]];
  for (let i = 0; i < 6; i++) clayBird(H, mat4(-0.36 + i * 0.062, T + 0.004, 0.265 - (i % 2) * 0.022, 0.95, 0.95, 0.95, 0, -0.5 + hash1(i + 3) * 1.1, 0), BC[i % 5]);
  for (let i = 0; i < 3; i++) clayBird(H, mat4(-0.26 + i * 0.075, T + 0.004, -0.17 + (i % 2) * 0.03, 1, 1, 1, 0, 2.6 + hash1(i + 9), 0), BC[(i + 2) % 5]);
  // rattle drums stood in a brown glazed jar, one laid down by it
  const J = mat4(0.46, T + 0.004, 0.1);
  H.add(turned([[0.04, 0], [0.052, 0.012], [0.062, 0.045], [0.058, 0.08], [0.046, 0.097], [0.05, 0.106], [0.044, 0.108], [0.04, 0.09]], 20), J, [0.12, 0.06, 0.03], PLAIN);
  [[0.0, 0.0, 0.1, 0.0, 0.02], [0.02, 0.012, -0.34, 0.5, 0.0], [-0.02, 0.008, 0.4, -0.6, 0.015], [0.004, -0.02, -0.04, 0.9, 0.05]].forEach(([x, z, rz, ry, dy], i) => rattle(H, mat4(0.46 + x, T + 0.03 + dy, 0.1 + z, 1, 1, 1, i === 3 ? -0.32 : 0.12, ry, rz), i % 2 ? [0.04, 0.17, 0.1] : RED));
  rattle(H, mat4(0.6, T + 0.049, 0.13, 1, 1, 1, 0.0, 0.25, 1.571), RED);
  // pinwheels stuck in a bound sheaf of straw on a turned foot
  const sx = -0.5, sz = 0.06;
  H.add(turned([[0.075, 0], [0.075, 0.018], [0.03, 0.03], [0.018, 0.05], [0.018, 0.12]], 18), mat4(sx, T + 0.004, sz), FIR, WOOD, (x, y, z, u, v) => [u * 0.3, v, 2]);
  H.add(turned([[0.02, 0.1], [0.04, 0.115], [0.046, 0.16], [0.041, 0.2], [0.047, 0.25], [0.046, 0.32], [0.04, 0.345], [0.047, 0.38], [0.034, 0.42], [0.004, 0.428]], 18, (a, y) => 0.0022 * Math.sin(a * 13 + y * 30)), mat4(sx, T, sz), [0.5, 0.36, 0.14], STRAW, (x, y, z, u, v) => [u * 0.28, y, 6]);
  for (let i = 0; i < 74; i++) {
    const a = i * 2.39996, h = hash1(i + 0.3), top = i < 46, y = top ? 0.375 + 0.05 * h : 0.13 + 0.03 * h, r = top ? 0.012 + 0.03 * hash1(i * 3.1) : 0.043, o = top ? 0.3 + r * 12 * h : 0.25 + 0.4 * h, L = top ? 0.05 + 0.055 * hash1(i * 5.7) : -0.035 - 0.03 * h;
    H.add(tube(line([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * (r + Math.abs(L) * o), y + L, Math.sin(a) * (r + Math.abs(L) * o)]), 0.0017, 1, 3), mat4(sx, T, sz), [0.56, 0.41, 0.17], STRAW, (x, yy, z, u, v) => [u * 0.01, v, i]);
  }
  for (const y of [0.2, 0.345]) H.add(turned([[0.0425, y - 0.007], [0.0455, y], [0.0425, y + 0.007]], 18), mat4(sx, T, sz), RED, PLAIN);
  const Y = [0.62, 0.42, 0.06], G = [0.03, 0.2, 0.09], W = [0.7, 0.66, 0.56], B = [0.05, 0.14, 0.4], O = [0.62, 0.16, 0.03], K = [0.55, 0.1, 0.16];
  // [out along x, up, toward the lane, radius, colours, rate]: the front ones face the lane, the back ones the water
  [[-0.13, 0.4, 0.09, 0.088, RED, Y, 1.0], [0.11, 0.44, 0.08, 0.08, G, W, -1.3], [-0.01, 0.58, 0.05, 0.09, B, O, 0.8], [0.19, 0.27, 0.12, 0.07, K, W, 1.6], [-0.17, 0.2, 0.13, 0.066, Y, G, -1.1], [-0.12, 0.56, -0.08, 0.082, K, Y, 0.9], [0.13, 0.6, -0.07, 0.078, RED, W, -1.2]].forEach(([dx, dy, dz, r, a, b, w], i) => {
    const base = [sx + dx * 0.16, T + 0.16 + dy * 0.36, sz + dz * 0.2], tip = [sx + dx, T + dy + 0.06, sz + dz];
    H.add(tube(line(base, tip), 0.0028, 1, 5), mat4(), CANE, STRAW, (x, y, z, u, v) => [u * 0.02, v, i]);
    pinwheel(H, tip[0], tip[1], tip[2] + (dz < 0 ? -0.012 : 0.004), r, a, b, w * 2.2, i === 2 ? 6 : 4);
  });
  // the kites: two canes lashed on above the lantern rack, a cross cane, and two kites hung from it
  for (const x of [-0.62, 0.62]) H.add(tube(line([x, T + 0.8, -0.252], [x * 0.98, T + 1.4, -0.262]), (t) => 0.0105 - 0.003 * t, 4, 7), mat4(), CANE, STRAW, (a, b, c, u, v) => [u * 0.06, v, 7]);
  H.add(tube(line([-0.68, T + 1.375, -0.262], [0.68, T + 1.385, -0.262]), 0.0085, 4, 7), mat4(), CANE, STRAW, (a, b, c, u, v) => [u * 0.05, v, 8]);
  for (const x of [-0.615, 0.615]) for (const y of [T + 0.88, T + 1.378]) H.add(turned([[0.013, -0.012], [0.0165, 0], [0.013, 0.012]], 8), mat4(x, y, y > 2 ? -0.262 : -0.252), CANE_OLD, STRAW, (a, b, c, u, v) => [v, u, 9]);
  kite(H, SWALLOW_HALF, -0.27, T + 1.15, -0.25, 0.92, SWALLOW, [0.72, 0.68, 0.58], [[0.1, -0.19, 0.16, RED], [-0.1, -0.19, 0.17, RED]]);
  kite(H, FISH_HALF, 0.33, T + 1.15, -0.25, 0.95, FISH, [0.7, 0.2, 0.03], [[0.05, -0.19, 0.12, Y], [-0.05, -0.19, 0.13, Y]]);
  return H.geometry();
}

// ------------------------------------------------------------------ the surface
// woven bamboo at q (stakes round, rows up), px its width in a pixel of the finer of the two: returns the light left on
// it, h how high the weave stands there (0..1). Each row passes in front of one stake and behind the next, the row
// above the other way about; finer than a pixel it is its own mean
export const WEAVE_GLSL = /* glsl */ `
float wvBasket(vec2 q, float px, out float h) {
  float row = floor(q.y), v = fract(q.y) * 2.0 - 1.0, a = cos(3.14159265 * (q.x + row));
  float weft = sqrt(max(0.0, 1.0 - v * v)) * (0.62 + 0.38 * a), s = fract(q.x + 0.5) * 2.0 - 1.0;
  float stake = 0.55 * sqrt(max(0.0, 1.0 - s * s * 2.2)) * step(a, 0.0);
  float far = smoothstep(0.35, 0.8, px);
  h = mix(max(weft, stake), 0.55, far);
  return mix(0.24 + 0.86 * smoothstep(0.05, 0.85, h), 0.78, far);
}
`;
const SURFACE = /* glsl */ `
float wrRough = 0.8, wrHt = 0.0, wrThin = 0.0;
float wrDisc(vec2 p, vec2 c, float r, float px) { return smoothstep(r + px, r - px, length(p - c)); }
vec3 wrPaint(vec3 c, float kind, vec3 L) {
  float px = max(length(dFdx(L)), length(dFdy(L))) * 0.6;
  if (kind < 0.5) { wrRough = L.z > 0.5 ? 0.75 : 0.34; wrThin = step(0.5, L.z); return c; }
  if (kind < 1.5) {
    // staves: each its own board, a dark joint between, the grain up it, darker where the wet has stood
    float n = floor(L.x), j = abs(fract(L.x) - 0.5) * 2.0, w = fwidth(L.x) * 2.0, k = lrHash12(vec2(n, L.z));
    c *= 0.76 + 0.42 * k;
    float gr = lrNoise(vec2(L.x * 9.0 + k * 40.0, L.y * 14.0)) * 0.6 + lrNoise(vec2(L.x * 26.0, L.y * 30.0 + k * 9.0)) * 0.4;
    c *= mix(0.72 + 0.5 * gr, 0.97, smoothstep(0.1, 0.35, w));
    float jt = smoothstep(0.86 - w, 1.0, j) * (1.0 - smoothstep(0.35, 0.9, w));
    c *= 1.0 - 0.62 * jt; wrHt = -0.0016 * jt + 0.0005 * gr;
    c *= mix(0.62, 1.0, smoothstep(0.0, 0.06, L.y + (gr - 0.5) * 0.03));
    wrRough = 0.62;
    return c;
  }
  if (kind < 2.5) {
    float h, w = max(fwidth(L.x), fwidth(L.y)), l = wvBasket(L.xy, w, h);
    c *= l * (0.8 + 0.4 * lrHash12(vec2(floor(L.y), 3.0))) * mix(vec3(1.0), vec3(1.0, 0.9, 0.74), lrNoise(L.xy * vec2(0.3, 0.12)));
    wrHt = 0.0035 * h; wrRough = 0.58;
    return c;
  }
  if (kind < 3.5) { wrRough = 0.07; return c; }
  if (kind < 4.5) {
    // cotton: its creases caught pale on the ridges by the geometry; printed cloth, flowers in rows and dots between
    if (L.z > 0.5) {
      vec2 q = L.xy * (L.z > 1.5 ? 17.0 : 24.0); float w = max(fwidth(q.x), fwidth(q.y)), pf = 1.0 - smoothstep(0.25, 0.6, w); q.x += step(0.5, fract(floor(q.y) * 0.5)) * 0.5;
      vec2 g = fract(q) - 0.5; float r = length(g), a = atan(g.y, g.x); w = min(w, 0.2) * 0.6;
      float fl = smoothstep(0.31 + w, 0.27 - w, r / (0.6 + 0.4 * abs(cos(a * 2.5)))) * smoothstep(0.03, 0.08, r), dt = smoothstep(0.075 + w, 0.05 - w, length(vec2(fract(q.x + 0.5) - 0.5, g.y)));
      if (L.z > 1.5) {
        // the runner's border: two white lines and a row of fish-scale arcs
        float e = min(0.61 - abs(L.x), 0.86 - L.y), lw = fwidth(e);
        float bd = smoothstep(0.052, 0.052 + lw, e); fl *= bd; dt *= bd;
        dt = max(dt, smoothstep(0.004 + lw, 0.0032, abs(e - 0.05)) + smoothstep(0.004 + lw, 0.0032, abs(e - 0.014)));
      }
      c = mix(c, vec3(0.42, 0.44, 0.45), min(1.0, mix(0.2, max(fl, dt), pf)));
    }
    c *= 0.86 + 0.22 * lrNoise(L.xy * 60.0);
    wrRough = 0.9;
    return c;
  }
  if (kind < 5.5) { float g = lrNoise(vec2(L.x * 260.0, L.y * 22.0) + L.z * 7.0); c *= 0.74 + 0.46 * g; wrHt = 0.0004 * g; wrRough = 0.66; return c; }
  if (kind < 6.5) {
    // straw and split cane: strands side by side
    float w = fwidth(L.x) * 420.0, s = lrNoise(vec2(L.x * 420.0, L.y * 7.0 + L.z * 11.0)), n = lrNoise(vec2(L.x * 90.0, L.y * 24.0 + L.z));
    c *= mix(0.6 + 0.62 * s, 0.91, smoothstep(0.4, 1.0, w)) * (0.82 + 0.32 * n);
    wrHt = 0.0009 * s * (1.0 - smoothstep(0.3, 0.8, w)); wrRough = 0.6;
    return c;
  }
  wrRough = 0.32;
  vec2 f = vec2(abs(L.x), L.y);
  vec3 ink = vec3(0.012, 0.011, 0.012), white = vec3(0.74, 0.7, 0.6), red = vec3(0.5, 0.03, 0.02);
  if (kind < 7.5) {
    // the tiger: ochre yellow, white chest and muzzle, black brush strokes over the back, a painted face
    float hd = step(0.062, L.y) * smoothstep(-0.02, 0.0, L.z);
    c = mix(c, vec3(0.62, 0.2, 0.025), smoothstep(0.02, -0.05, L.z) * 0.6);
    c = mix(c, white, smoothstep(0.022, 0.014, f.x) * step(L.y, 0.07) * smoothstep(0.012, 0.022, L.z));
    float st = sin((L.y + f.x * 0.7) * 260.0 + 1.0), b = smoothstep(0.35, 0.6, st) * smoothstep(0.012, 0.024, f.x + smoothstep(0.02, -0.03, L.z) * 0.03) * (1.0 - hd);
    c = mix(c, ink, b);
    if (hd > 0.5) {
      float fr = smoothstep(0.008, 0.02, L.z);
      c = mix(c, white, wrDisc(f, vec2(0.011, 0.075), 0.0125, px) * fr);
      c = mix(c, red, wrDisc(vec2(f.x * 0.7, L.y), vec2(0.0, 0.0675), 0.0052, px) * fr);
      c = mix(c, white, wrDisc(f, vec2(0.0195, 0.094), 0.0105, px) * fr);
      c = mix(c, ink, wrDisc(f, vec2(0.0185, 0.0935), 0.0062, px) * fr);
      c = mix(c, white, wrDisc(f, vec2(0.0165, 0.0962), 0.0018, px) * fr);
      c = mix(c, vec3(0.03, 0.2, 0.09), smoothstep(0.0024 + px, 0.0024 - px, abs(L.y - 0.1085 + (f.x - 0.02) * (f.x - 0.02) * 26.0)) * step(0.008, f.x) * step(f.x, 0.033) * fr);
      c = mix(c, ink, wrDisc(vec2(f.x, L.y * 1.5), vec2(0.0, 0.1275), 0.0062, px) * fr);
      // 王 on the brow
      float wg = smoothstep(0.0012 + px, 0.0012 - px, min(abs(L.y - 0.1185), min(abs(L.y - 0.113), abs(L.y - 0.1075)))) * step(f.x, 0.0075) + smoothstep(0.0012 + px, 0.0012 - px, f.x) * step(0.107, L.y) * step(L.y, 0.119);
      c = mix(c, ink, min(1.0, wg) * fr);
      c = mix(c, ink, smoothstep(0.3, 0.6, sin(L.y * 330.0)) * smoothstep(0.034, 0.039, f.x) * step(L.y, 0.108));
      c = mix(c, red, smoothstep(0.114, 0.118, L.y) * wrDisc(f, vec2(0.034, 0.122), 0.0085, px) * fr);
    }
    return c;
  }
  if (kind < 8.5) {
    // the bird: a pale breast, a wing drawn in curls, a dot for the eye
    c = mix(c, white, smoothstep(0.012, 0.004, L.y - 0.022 - L.z * 0.35) * step(-0.02, L.z) * 0.85);
    float wg = length(vec2(L.z + 0.004, L.y - 0.034)); c = mix(c, white, smoothstep(0.0012 + px, 0.0012 - px, abs(wg - 0.013)) * step(0.012, f.x) * 0.9 + smoothstep(0.0012 + px, 0.0012 - px, abs(wg - 0.007)) * step(0.012, f.x) * 0.9);
    c = mix(c, ink, wrDisc(vec2(L.z, L.y), vec2(0.03, 0.065), 0.0034, px) * step(0.006, f.x));
    if (L.y < 0.011) c = mix(c, red, 0.8);
    return c;
  }
  if (kind < 9.5) {
    // the rattle drum: a flower on the hide, brass nails round the shell
    if (L.z < 1.0) { float r = length(L.xy), a = atan(L.y, L.x); wrRough = 0.7; c = mix(c, red, wrDisc(L.xy, vec2(0.0), 0.017 * (0.62 + 0.38 * abs(cos(a * 2.5))), px)); c = mix(c, vec3(0.7, 0.42, 0.05), wrDisc(L.xy, vec2(0.0), 0.0045, px)); return mix(c, red, smoothstep(0.034 - px, 0.034 + px, r)); }
    float a = atan(L.y, L.x) * 18.0 / 6.2831853, y = (L.z - 2.0) / 100.0;
    return mix(c, vec3(0.72, 0.46, 0.1), wrDisc(vec2((fract(a) - 0.5) * 0.0145, abs(y) - 0.0098), vec2(0.0), 0.0021, px));
  }
  if (kind < 11.5) {
    // the kites' paper, painted: the swallow in black and blue with red cheeks and a flowered breast, the goldfish in scales
    wrRough = 0.8; wrThin = 1.0;
    if (kind < 10.5) {
      vec3 blue = vec3(0.03, 0.09, 0.26);
      float hd = smoothstep(0.132, 0.14, L.y) * step(f.x, 0.06);
      c = mix(c, blue, smoothstep(0.05, 0.058, f.x) * step(0.0, L.y));
      float fe = fract((f.x - L.y * 0.5) * 17.0), wf = fwidth(f.x) * 17.0;
      c = mix(c, white, smoothstep(0.14 + wf, 0.1, abs(fe - 0.5)) * smoothstep(0.1, 0.12, f.x) * step(L.y, 0.128) * step(0.0, L.y));
      c = mix(c, red, smoothstep(0.006 + px, 0.006 - px, abs(L.y - 0.145 - f.x * 0.045)) * smoothstep(0.075, 0.09, f.x));
      c = mix(c, red, wrDisc(f, vec2(0.205, 0.118), 0.018, px)); c = mix(c, vec3(0.7, 0.45, 0.06), wrDisc(f, vec2(0.205, 0.118), 0.007, px));
      c = mix(c, ink, hd); c = mix(c, white, hd * wrDisc(f, vec2(0.022, 0.172), 0.0125, px)); c = mix(c, ink, hd * wrDisc(f, vec2(0.021, 0.171), 0.0065, px));
      c = mix(c, red, wrDisc(f, vec2(0.024, 0.143), 0.011, px)); c = mix(c, vec3(0.7, 0.45, 0.06), wrDisc(vec2(f.x, L.y), vec2(0.0, 0.15), 0.008, px));
      float r = length(L.xy - vec2(0.0, 0.055)), a = atan(L.y - 0.055, L.x);
      c = mix(c, red, step(f.x, 0.05) * wrDisc(L.xy, vec2(0.0, 0.055), 0.03 * (0.7 + 0.3 * abs(cos(a * 2.5))), px)); c = mix(c, vec3(0.7, 0.45, 0.06), wrDisc(L.xy, vec2(0.0, 0.055), 0.0085, px));
      if (L.y < 0.0) { c = mix(c, blue, smoothstep(0.0, -0.02, L.y)); c = mix(c, white, smoothstep(0.004 + px, 0.004 - px, abs(f.x - 0.02 + L.y * 0.42)) * step(L.y, -0.03)); }
    } else {
      vec2 q = vec2(L.x * 34.0, L.y * 40.0); q.x += 0.5 * mod(floor(q.y), 2.0); float r = length(vec2(fract(q.x) - 0.5, fract(q.y) - 1.0)), wq = fwidth(q.y);
      float bd = step(f.x, 0.092) * step(L.y, 0.105) * step(-0.07, L.y);
      c = mix(c, vec3(0.75, 0.5, 0.1), bd * smoothstep(0.1 + wq, 0.05, abs(r - 0.6)));
      float ry = fract(atan(L.x, 0.02 - L.y) * 9.0), fin = (1.0 - bd) * step(L.y, 0.1);
      c = mix(c, vec3(0.76, 0.42, 0.12), fin * smoothstep(0.2, 0.05, abs(ry - 0.5)) * 0.8);
      c = mix(c, red, smoothstep(0.105, 0.112, L.y) * 0.75);
      c = mix(c, white, wrDisc(f, vec2(0.056, 0.14), 0.0185, px)); c = mix(c, ink, wrDisc(f, vec2(0.058, 0.142), 0.0105, px));
      c = mix(c, vec3(0.05, 0.2, 0.1), smoothstep(0.003 + px, 0.003 - px, abs(L.y - 0.108)) * step(f.x, 0.09));
    }
    // the cane frame through the paper
    c *= 1.0 - 0.3 * smoothstep(0.0025 + px, 0.0025 - px, min(f.x, abs(L.y - 0.1 - f.x * 0.12)));
    return c;
  }
  // the clay child: hair and brow, a jacket with a gold fish over it, green trousers
  vec3 skin = vec3(0.68, 0.45, 0.32);
  if (L.y > 0.066) {
    c = skin;
    c = mix(c, ink, max(smoothstep(0.102, 0.106, L.y + smoothstep(0.012, -0.012, L.z) * 0.03), step(0.111, L.y)));
    if (L.z > 0.0) { c = mix(c, ink, wrDisc(vec2(f.x, L.y * 1.5), vec2(0.0105, 0.1395), 0.0032, px)); c = mix(c, red, wrDisc(vec2(f.x, L.y * 1.4), vec2(0.0, 0.1125), 0.0032, px)); c = mix(c, red, 0.35 * wrDisc(f, vec2(0.016, 0.086), 0.006, px * 2.0)); }
    return c;
  }
  c = mix(c, skin, smoothstep(0.004, 0.0, length(vec3(f.x - 0.03, L.y - 0.045, L.z - 0.022)) - 0.0125) * step(0.026, L.z));
  c = mix(c, vec3(0.72, 0.46, 0.08), smoothstep(0.0022 + px, 0.0022 - px, abs(length(vec2(L.x, L.y - 0.04)) - 0.013)) * step(0.01, L.z) + wrDisc(L.xy, vec2(0.0, 0.04), 0.0055, px) * step(0.01, L.z));
  return mix(c, vec3(0.03, 0.13, 0.07), step(L.y, 0.02));
}
`;
function wareMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'life-wares', snow: 0.3, wet: 0.5, wrap: 0.25,
    vertexHead: `attribute vec4 aCol; attribute vec3 aLoc; attribute vec4 aSpin;\n${HEAD}`,
    fragHead: `${HEAD}\n${WEAVE_GLSL}\n${SURFACE}`,
    hooks: {
      // pinwheels turn about their pins as the wind takes them; what hangs from a string stirs on it
      beginNormal: /* glsl */ `
      vec3 wrP = position;
      if (aSpin.w != 0.0) {
        vec3 d = wrP - aSpin.xyz; float gust = 0.35 + 0.9 * uWind.z;
        if (aSpin.w > -50.0) {
          float a = uTime * aSpin.w * gust * 2.0 + sin(uTime * 0.7 + aSpin.w * 5.0) * 1.6 * sign(aSpin.w), c = cos(a), s = sin(a);
          d.xy = mat2(c, s, -s, c) * d.xy; objectNormal.xy = mat2(c, s, -s, c) * objectNormal.xy;
        } else {
          float a = (0.05 + 0.07 * uWind.z) * sin(uTime * 1.3 + aSpin.w * 9.0) + 0.03 * sin(uTime * 2.9 + aSpin.x * 20.0), c = cos(a), s = sin(a), b = 0.12 * sin(uTime * 0.6 + aSpin.w * 4.0), cb = cos(b), sb = sin(b);
          d.yz = mat2(c, s, -s, c) * d.yz; objectNormal.yz = mat2(c, s, -s, c) * objectNormal.yz;
          d.xz = mat2(cb, sb, -sb, cb) * d.xz; objectNormal.xz = mat2(cb, sb, -sb, cb) * objectNormal.xz;
        }
        wrP = aSpin.xyz + d;
      }`,
      vertex: 'transformed = wrP; vWc = aCol; vWl = aLoc;',
      map: 'diffuseColor.rgb = wrPaint(vWc.rgb, vWc.w, vWl);',
      normal: /* glsl */ `
      roughnessFactor = wrRough;
      if (vWc.w > 2.5 && vWc.w < 3.5) {
        // the water rocks a little in the basin
        vec2 q = vLrWP.xz * 26.0; float t = uTime * 0.9;
        vec3 wn = normalize(vec3(lrNoise(q + t) - lrNoise(q + vec2(1.7, 0.0) + t), 9.0, lrNoise(q - t) - lrNoise(q + vec2(0.0, 1.7) - t)));
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      } else if (wrHt != 0.0) {
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dh = vec2(dFdx(wrHt), dFdy(wrHt));
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
        if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
      }`,
      // paper lets the light behind it through
      light: 'if (wrThin > 0.5) { reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * (uSunCol * max(-dot(lrNW, uSunDir), 0.0) * 0.45 * lrShadow + lrLamps(vLrWP, -lrNW, 0.25) * 0.4); }',
    },
  });
  return mat;
}

// the pools life.js fills each frame: begin(), put(name, matrix) for each, end()
export function createWares() {
  const mat = wareMaterial(), group = new THREE.Group(), pools = {};
  group.name = 'wares';
  for (const [name, geo, cap] of [['basin', basinGeo(), 12], ['basket', basketGeo(), 12], ['beaten', beatenGeo(), 12], ['bucket', bucketGeo(), 12], ['toys', toysGeo(), 4]]) {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.name = `wares-${name}`; m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pools[name] = m; group.add(m);
  }
  return {
    group,
    begin() { for (const k in pools) pools[k].count = 0; },
    put(name, m) { const o = pools[name]; if (o.count < o.instanceMatrix.count) o.setMatrixAt(o.count++, m); },
    end() { for (const k in pools) if (pools[k].count) pools[k].instanceMatrix.needsUpdate = true; },
  };
}
