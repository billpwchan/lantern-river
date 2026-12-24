// The carved stones of a bridge's balustrade: the lotus-bud cap of a post (望柱头) and the drum stone at its foot
// (抱鼓石). In metres and at their own size, so a part's scale is 1 (or the bridge's). They are cut from the kit's
// granite: uv.x over 3 tells its shader so, uv.y is how much of the sky the carving leaves that point.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a grid of points f(i, j) -> [x, y, z, sky], nu round (closed) or across, nv along
function sheet(nu, nv, f, closed = true, flip = false) {
  const p = [], uv = [], ix = [], w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(closed && i === nu ? 0 : i / nu, j / nv); p.push(q[0], q[1], q[2]); uv.push(4, q[3] ?? 1); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (flip) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  g.computeVertexNormals();
  if (closed) {
    const N = g.attributes.normal;
    for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), L = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / L, y / L, z / L); N.setXYZ(b, x / L, y / L, z / L); }
  }
  return g;
}
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
// round (k 0) to nearly square (k 1): the radius at angle a of a square of half-side 1 with its corners eased
const squared = (a, k) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), n = 9; return 1 + k * (1 / Math.pow(Math.pow(c, n) + Math.pow(s, n), 1 / n) - 1); };

// a post's cap, from the post's top (y 0) to the bud's tip (0.35): a square collar, a necking, a ring of petals turned
// down and a bud of two rows of petals standing, each overlapping the ones behind
// lo: the same stone in a tenth of the triangles, for the far side of the water and for the mirror
export function postCapGeometry(lo = false) {
  const n = (hi, low) => (lo ? low : hi);
  // [y, radius, how square]
  const foot = [[0, 0.1, 1], [0.012, 0.121, 1], [0.052, 0.121, 1], [0.062, 0.112, 1], [0.07, 0.082, 0.4], [0.082, 0.07, 0]];
  const G = [];
  // (edges kept crisp: each run of the collar its own sheet)
  for (let k = 0; k < foot.length - 1; k++) G.push(sheet(n(k < 4 ? 32 : 24, 8), 1, (u, v) => {
    const a = u * TAU + Math.PI / 4, A = foot[k], B = foot[k + 1], y = A[0] + (B[0] - A[0]) * v, r = (A[1] + (B[1] - A[1]) * v) * squared(a, A[2] + (B[2] - A[2]) * v);
    return [Math.cos(a) * r, y, Math.sin(a) * r, k === 4 ? 0.55 : k === 3 ? 0.9 - 0.3 * v : 1];
  }));
  // the petals turned down: eight, their round tips below
  G.push(sheet(n(40, 16), n(6, 2), (u, v) => {
    const a = u * TAU, c = Math.abs(Math.cos(a * 4)), tip = 0.018 * (1 - Math.pow(c, 1.4)); // (tips where cos is 1)
    const y = 0.112 - v * (0.034 - tip), r = 0.07 + 0.036 * Math.sin(Math.min(1, v * 1.05) * Math.PI * 0.5) + 0.009 * c * v;
    return [Math.cos(a) * r, y, Math.sin(a) * r, 0.55 + 0.45 * c * (0.4 + 0.6 * v)];
  }, true, true));
  if (!lo) G.push(sheet(24, 1, (u, v) => { const a = u * TAU, r = 0.1 - 0.03 * v; return [Math.cos(a) * r, 0.082 + 0.0 * v, Math.sin(a) * r, 0.35]; }, true, true));
  // the bud
  const body = (t) => 0.071 + 0.034 * Math.sin(Math.pow(t, 0.72) * Math.PI) - 0.071 * Math.pow(t, 3.2);
  G.push(sheet(n(48, 16), n(15, 6), (u, v) => {
    const a = u * TAU, t = v, y = 0.108 + 0.245 * t;
    // height a petal of each row reaches at this angle, its tip pointed; the front row's edge stands off the one behind
    const c1 = Math.abs(((a / TAU) * 8 + 100) % 1 - 0.5) * 2, c2 = Math.abs(((a / TAU) * 8 + 100.5) % 1 - 0.5) * 2;
    const h1 = 0.56 * (1 - Math.pow(c1, 2.2)) + 0.03, h2 = 0.93 * (1 - 0.45 * Math.pow(c2, 2.0));
    const in1 = 1 - sm(h1 - 0.05, h1 + 0.02, t), in2 = 1 - sm(h2 - 0.04, h2 + 0.02, t);
    const swell1 = in1 * (0.009 + 0.006 * (1 - c1 * c1)), swell2 = (1 - in1) * in2 * (0.0045 * (1 - c2 * c2));
    const r = Math.max(0.0012, body(t) + (swell1 + swell2) * (1 - sm(0.75, 1, t)));
    const crease = (1 - in1) * sm(h1 + 0.12, h1 + 0.02, t);
    return [Math.cos(a) * r, y, Math.sin(a) * r, 1 - 0.5 * crease - 0.35 * in1 * Math.pow(c1, 6) - 0.25 * (1 - in1) * Math.pow(c2, 8) - 0.35 * sm(0.09, 0, t)];
  }));
  return mergeGeometries(G);
}

// a drum stone about its own middle (0.76 high, 0.74 long, the way out along +z): a moulded plinth, cloud scrolls rolled
// up fore and aft of the drum, and the drum on edge between them, a row of nails round each rim, a lotus on each face
export function drumStoneGeometry(lo = false) {
  const n = (hi, low) => (lo ? low : hi);
  const G = [], y0 = -0.38;
  // the plinth: a rectangle with eased corners taken up through its mouldings
  const M = [[0, 0.112, 0.37], [0.045, 0.112, 0.37], [0.058, 0.103, 0.361], [0.07, 0.09, 0.348], [0.1, 0.086, 0.344], [0.122, 0.095, 0.352], [0.13, 0.108, 0.364], [0.165, 0.108, 0.364]];
  const rect = (u, hx, hz) => { // round the rectangle, points gathered at its corners
    const s = u * 4, k = Math.floor(s) % 4, f = s - Math.floor(s), e = 0.012, w = f * 2 - 1, q = Math.sign(w) * (Math.abs(w) < 0.67 ? Math.abs(w) / 0.67 : 1), over = Math.max(0, (Math.abs(w) - 0.67) / 0.33) * e;
    const [L, D] = k % 2 ? [hx, hz] : [hz, hx], a = q * (L - e) + Math.sign(w) * over * 0.7, d = D - over * 0.3 * (over / e) * 2;
    return k === 0 ? [d, a] : k === 1 ? [-a, d] : k === 2 ? [-d, -a] : [a, -d];
  };
  for (let k = 0; k < M.length - 1; k++) G.push(sheet(n(32, 8), 1, (u, v) => { const A = M[k], B = M[k + 1], [x, z] = rect(u, A[1] + (B[1] - A[1]) * v, A[2] + (B[2] - A[2]) * v); return [x, y0 + A[0] + (B[0] - A[0]) * v, z, k > 1 && k < 6 ? 0.68 : 1]; }, true, true));
  G.push(sheet(n(4, 1), n(6, 2), (u, v) => [(u * 2 - 1) * 0.108, y0 + 0.165, (v * 2 - 1) * 0.364, 0.9 - 0.5 * sm(0.3, 0.1, Math.abs(v * 2 - 1))], false));
  // a petal border sunk in each long side is too fine to model; the scrolls: an S of stone, rolled up at the ends
  const scroll = (zc, yc, R, dir, hw) => {
    // the roll's rim, then its two faces, a spiral groove cut in them
    G.push(sheet(n(22, 10), n(4, 1), (u, v) => { const a = u * TAU, q = v * 2 - 1, r = R * (1 - 0.07 * Math.pow(Math.abs(q), 5)); return [q * hw, yc + Math.sin(a) * r, zc + Math.cos(a) * r, 0.75 + 0.25 * sm(-0.5, 0.6, Math.sin(a))]; }, true));
    for (const s of [1, -1]) G.push(sheet(n(30, 10), n(7, 2), (u, v) => {
      const a = u * TAU, r = R * 0.985 * (1 - v), f = ((r / R) * 1.9 + dir * (a / TAU) + 10) % 1, g = v < 0.02 || r < R * 0.12 ? 0 : sm(0.3, 0.12, Math.abs(f - 0.5));
      return [s * (hw + 0.004 + 0.012 * (1 - r / R) - 0.011 * g), yc + Math.sin(a) * r, zc + Math.cos(a) * r, 1 - 0.55 * g];
    }, true, s < 0));
  };
  scroll(0.258, y0 + 0.262, 0.094, 1, 0.09);
  scroll(-0.262, y0 + 0.255, 0.086, -1, 0.09);
  // the band of cloud running under the drum from one roll to the other
  G.push(sheet(1, n(14, 5), (u, v) => { const z = -0.262 + v * 0.52, y = y0 + 0.165 + 0.09 * Math.pow(Math.abs(v * 2 - 1), 2.2); return [(u * 2 - 1) * 0.088, y, z, 0.6]; }, false));
  for (const s of [1, -1]) G.push(sheet(n(14, 5), 1, (u, v) => { const z = -0.262 + u * 0.52, t = y0 + 0.165 + 0.09 * Math.pow(Math.abs(u * 2 - 1), 2.2); return [s * 0.088, y0 + 0.16 + (t - y0 - 0.16) * v, z, 0.75]; }, false, s > 0));
  // the drum
  const yc = 0.112, R = 0.268, hw = 0.088, zc = 0.0;
  const rim = lo ? [[-1, 0.9], [-0.86, 0.985], [0.86, 0.985], [1, 0.9]] : [[-1, 0.9], [-0.97, 0.955], [-0.86, 0.985], [-0.6, 1.0], [0, 1.012], [0.6, 1.0], [0.86, 0.985], [0.97, 0.955], [1, 0.9]];
  G.push(sheet(n(40, 18), rim.length - 1, (u, v) => { const a = u * TAU, [q, k] = rim[Math.round(v * (rim.length - 1))]; return [q * hw, yc + Math.sin(a) * R * k, zc + Math.cos(a) * R * k, 0.8 + 0.2 * sm(-0.7, 0.3, Math.sin(a))]; }, true));
  // each face from the rim in: a flat border, a sunk field, a lotus of eight petals round a seed head
  const lotus = (r, a) => {
    const c = Math.abs(((a / TAU) * 8 + 100) % 1 - 0.5) * 2, reach = 0.68 * (1 - 0.3 * Math.pow(c, 2));
    const pet = sm(reach + 0.03, reach - 0.04, r) * sm(0.2, 0.25, r) * (0.55 + 0.45 * (1 - c * c)), head = sm(0.21, 0.17, r);
    const field = sm(0.8, 0.76, r);
    return [-0.02 * field + 0.02 * pet + 0.026 * head, 1 - 0.5 * field * (1 - Math.max(pet, head)) - 0.25 * pet * Math.pow(c, 4)];
  };
  const RR = lo ? [0.9, 0.79, 0.74, 0.5, 0.2, 0.0] : [0.9, 0.81, 0.76, 0.7, 0.62, 0.5, 0.36, 0.25, 0.2, 0.15, 0.0];
  for (const s of [1, -1]) G.push(sheet(n(48, 16), RR.length - 1, (u, v) => { const a = u * TAU, r = RR[Math.round(v * (RR.length - 1))], [d, sky] = lotus(r, a); return [s * (hw + d), yc + Math.sin(a) * R * r, zc + Math.cos(a) * R * r, sky]; }, true, s < 0));
  // the nails that hold its hides
  if (!lo) for (const s of [1, -1]) for (let k = 0; k < 20; k++) {
    const a = (k / 20) * TAU, g = new THREE.SphereGeometry(0.0125, 6, 3, 0, TAU, 0, Math.PI / 2), U = g.attributes.uv;
    for (let i = 0; i < U.count; i++) U.setXY(i, 4, 1);
    g.rotateZ(-s * Math.PI / 2);
    G.push(at(g, s * (hw - 0.001), yc + Math.sin(a) * R * 0.858, zc + Math.cos(a) * R * 0.858));
  }
  // the shoulder that runs from the drum down to the last post behind it
  G.push(sheet(1, n(8, 3), (u, v) => { const z = -0.2 - 0.168 * v, y = yc + 0.215 - 0.26 * sm(0, 1, v) * 0.9; return [(u * 2 - 1) * 0.062, y, z, 1]; }, false, true));
  for (const s of [1, -1]) G.push(sheet(8, 1, (u, v) => { const z = -0.2 - 0.168 * u, t = yc + 0.215 - 0.26 * sm(0, 1, u) * 0.9; return [s * 0.062, t + (y0 + 0.3 - t) * v, z, 0.8]; }, false, s < 0));
  return mergeGeometries(G);
}
