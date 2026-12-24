// Cats, egrets, ducks and geese.
import * as THREE from 'three';
import { mergeGeos, M, rod } from '../boats/timber.js';
import { TAU } from './ground.js';
import { ringsY, loft, bulge } from './loft.js';

// a cat, 0.45 m nose to rump, standing; parts 95 fur, 96 nose, eyes and pads; bones 50 body, 51/52 fore legs
// (left, right), 53/54 hind legs, 55 tail, 56 head
export function catGeo() {
  const sph = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
  const L = [
    [loft(-0.22, 0.2, (u) => 0.068 * bulge(u, 0.55, 0.45), (u) => 0.064 * bulge(u, 0.5, 0.45), (u) => 0.2 + (u - 0.5) * 0.02, 10, 10), M(), 95, 50],
    [sph(0.062), M(0, 0.27, 0.235, 1.05, 0.9, 1.0), 95, 56],
    [sph(0.028, 8, 5), M(0, 0.252, 0.285, 1.1, 0.8, 0.9), 95, 56],
    [new THREE.ConeGeometry(0.024, 0.055, 4), M(-0.034, 0.33, 0.228, 1, 1, 0.6, 0, 0.6, 0.18), 95, 56],
    [new THREE.ConeGeometry(0.024, 0.055, 4), M(0.034, 0.33, 0.228, 1, 1, 0.6, 0, -0.6, -0.18), 95, 56],
    [sph(0.011, 5, 4), M(0, 0.262, 0.312), 96, 56],
    [sph(0.009, 5, 4), M(-0.024, 0.285, 0.29), 96, 56],
    [sph(0.009, 5, 4), M(0.024, 0.285, 0.29), 96, 56],
  ];
  for (const [x, z, b] of [[0.036, 0.14, 51], [-0.036, 0.14, 52], [0.04, -0.15, 53], [-0.04, -0.15, 54]]) {
    // a thigh or shoulder blade into the body, the leg below it
    L.push([sph(b > 52 ? 0.042 : 0.032, 7, 5), M(x * 0.85, 0.175, z - (b > 52 ? 0.01 : 0), 0.8, 1.25, 1.1), 95, b]);
    L.push([...rod([x, 0.17, z], [x, 0.012, z + 0.01], b > 52 ? 0.026 : 0.021, 0.015, 6), 95, b]);
    L.push([sph(0.018, 6, 4), M(x, 0.01, z + 0.02, 1, 0.6, 1.3), 95, b]);
  }
  // the tail is laid out straight behind; the pose bends it up, or round the sleeping cat
  L.push([...rod([0, 0.2, -0.19], [0, 0.2, -0.57], 0.018, 0.012, 6), 95, 55]);
  return mergeGeos(L);
}

// an egret, 0.95 m to the crown (or, dark, a cormorant on a fishing boat): parts 80 plumage, 81 bill, legs and lores,
// 82 a folded wing, 83 an open one, 84 the eye; bones 30 body, 31 the neck held up, 38 the neck drawn in, 37 head and
// bill, 32/33 the wings open (in flight only), 34 the wings folded (standing only), 36 legs
export function egretGeo() {
  const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  // a tube along a smooth line through pts, its radius given at each
  const tube = (pts, rad, sides = 8, per = 4) => {
    const n = (pts.length - 1) * per, cv = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'centripetal'), P = [], I = [];
    const t = new THREE.Vector3(), c = new THREE.Vector3(), a = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i <= n; i++) {
      const u = i / n, f = u * (rad.length - 1), k = Math.min(rad.length - 2, Math.floor(f)), r = rad[k] + (rad[k + 1] - rad[k]) * (f - k);
      cv.getPoint(u, c); cv.getTangent(u, t); a.crossVectors(t, X).normalize();
      for (let j = 0; j < sides; j++) { const q = (j / sides) * TAU, x = Math.cos(q) * r, y = Math.sin(q) * r; P.push(c.x + x + a.x * y, c.y + a.y * y, c.z + a.z * y); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const A = i * sides + j, B = i * sides + ((j + 1) % sides); I.push(A, A + sides, B, B, A + sides, B + sides); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    return g;
  };
  // an open wing: broad, bowed, its leading edge straight to the wrist and swept back past it, the quills' tips cut
  // into the edge behind
  const wing = (sx) => {
    const NX = 14, NZ = 4, P = [], I = [];
    for (let i = 0; i <= NX; i++) for (let k = 0; k <= NZ; k++) {
      const u = i / NX, v = k / NZ, lead = 0.1 + 0.05 * Math.sin(Math.min(1, u / 0.5) * Math.PI * 0.5) - 0.2 * Math.pow(Math.max(0, u - 0.5) / 0.5, 1.7);
      const chord = (0.25 + 0.03 * Math.sin(u * 5)) * Math.pow(1 - Math.pow(u, 5), 0.6) * (1 - 0.25 * u) + 0.012, nick = v === 1 ? (i % 2) * 0.022 * (0.4 + u) : 0;
      P.push(sx * (0.035 + 0.66 * u), 0.6 + 0.05 * Math.sin(u * 2.4) - 0.09 * u * u + 0.03 * Math.sin(v * Math.PI) - 0.015 * v, lead - chord * v + nick);
    }
    for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) { const a = i * (NZ + 1) + k, b = a + NZ + 1; if (sx > 0) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    return g;
  };
  const L = [
    // deep-breasted, drawn out behind; the tail short and square under the wings' tips
    [loft(-0.3, 0.175, (u) => 0.074 * bulge(u, 0.64, 0.62), (u) => 0.084 * bulge(u, 0.66, 0.6), (u) => 0.492 + 0.115 * u + 0.012 * Math.sin(u * Math.PI)), M(), 80, 30],
    [loft(-0.42, -0.16, (u) => 0.03 * bulge(u, 0.4, 0.4) + 0.004, (u) => 0.012 * bulge(u, 0.5, 0.5) + 0.002, (u) => 0.462 + 0.07 * u, 5, 8), M(), 80, 30],
    // the neck up in its S, and drawn in on the breast
    [tube([[0, 0.575, 0.1], [0, 0.625, 0.18], [0, 0.7, 0.205], [0, 0.775, 0.17], [0, 0.845, 0.135], [0, 0.905, 0.15], [0, 0.94, 0.19]], [0.05, 0.036, 0.026, 0.021, 0.019, 0.02, 0.022]), M(), 80, 31],
    [tube([[0, 0.58, 0.08], [0, 0.585, 0.17], [0, 0.625, 0.225], [0, 0.68, 0.205], [0, 0.712, 0.19], [0, 0.722, 0.225]], [0.05, 0.044, 0.036, 0.034, 0.028, 0.022]), M(), 80, 38],
    // the head: long and flat-browed, a dagger of a bill, bare yellow skin from its root to the eye
    [sph(1, 12, 9), M(0, 0.944, 0.213, 0.0215, 0.0235, 0.045, 0.1), 80, 37],
    [new THREE.ConeGeometry(0.0115, 0.135, 7), M(0, 0.938, 0.318, 0.75, 1, 1, Math.PI / 2 + 0.06, 0, 0), 81, 37],
    ...[-1, 1].flatMap((sx) => [
      [sph(0.0078, 7, 5), M(sx * 0.0145, 0.949, 0.238, 0.5, 0.8, 1.6), 81, 37],
      [sph(0.0052, 7, 6), M(sx * 0.0172, 0.9505, 0.236), 84, 37],
      // the wing laid along the flank, its tip crossing over the tail
      [loft(-0.27, 0.23, (u) => 0.022 * bulge(u, 0.62, 0.55) + 0.001, (u) => 0.078 * bulge(u, 0.66, 0.5) * (0.35 + 0.65 * u) + 0.003, (u) => -0.045 + 0.11 * u, 12, 10), M(sx * 0.056, 0.553, -0.115, 1, 1, 1, 0, sx * 0.12, sx * 0.1), 82, 34],
      [wing(sx), M(), 83, sx < 0 ? 32 : 33],
      // the feathered thigh, the long shank with its joint, four thin toes
      [...rod([sx * 0.034, 0.52, -0.01], [sx * 0.036, 0.37, -0.03], 0.026, 0.0095, 7), 80, 36],
      [...rod([sx * 0.036, 0.38, -0.03], [sx * 0.036, 0.25, -0.045], 0.0075, 0.0065, 5), 81, 36],
      [sph(0.0095, 6, 5), M(sx * 0.036, 0.25, -0.045), 81, 36],
      [...rod([sx * 0.036, 0.25, -0.045], [sx * 0.038, 0.008, -0.012], 0.0072, 0.0066, 5), 81, 36],
      ...[[0.4, 0.07], [0, 0.078], [-0.4, 0.07], [Math.PI, 0.045]].map(([a, l]) => [...rod([sx * 0.038, 0.008, -0.012], [sx * 0.038 + Math.sin(a) * l, 0.004, -0.012 + Math.cos(a) * l], 0.0052, 0.0028, 4), 81, 36]),
    ]),
    // the plumes of spring: long loose threads off the back, falling past the tail, and a few at the breast
    ...Array.from({ length: 11 }, (_, k) => { const a = (k - 5) / 5, b = 0.5 + 0.5 * Math.sin(k * 2.3); return [tube([[a * 0.03, 0.625, -0.03], [a * 0.06, 0.6, -0.16], [a * 0.085, 0.535, -0.31], [a * 0.1, 0.455 - 0.03 * b, -0.42 - 0.05 * b]], [0.005, 0.004, 0.0026, 0.0006], 3, 2), M(), 80, 34]; }),
    ...Array.from({ length: 6 }, (_, k) => { const a = (k - 2.5) / 2.5, b = 0.5 + 0.5 * Math.sin(k * 1.9); return [tube([[a * 0.02, 0.6, 0.165], [a * 0.028, 0.54, 0.19], [a * 0.032, 0.485 - 0.03 * b, 0.172]], [0.0055, 0.0034, 0.0005], 3, 2), M(), 80, 34]; }),
  ];
  return mergeGeos(L);
}

// a mallard floating, origin on the waterline, 0.56 m bill to tail (a goose is the same bird scaled up, its neck
// drawn long in the pose): long and low in the water, the tail end tapering up to a point, a small head on a short
// neck, a flat bill. Parts 90 body, 91 head and neck, 92 bill, 93 folded wings, 94 the drake's tail curl;
// bones 40 body, 41 head, 42 the tail, 43 neck, 44 and 45 the left and right wings
// `lo`: the coarser stand-in the rippled mirror draws
export function duckGeo(lo = false) {
  const k = (n) => (lo ? Math.max(4, Math.round(n / 2)) : n);
  const sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, k(w), k(h));
  // u 0 at the tail tip, 1 at the breast: widest a little forward of the middle, the breast round, the tail drawn
  // out to a point that sweeps up off the water
  const MID = 0.48;
  const prof = (u, k) => (u > MID ? Math.sqrt(Math.max(0, 1 - Math.pow((u - MID) / (1 - MID), 2))) : Math.pow(u / MID, k));
  const body = loft(-0.3, 0.21, (u) => 0.096 * prof(u, 0.8), (u) => 0.066 * prof(u, 1.1) * (u < MID ? 0.75 + 0.25 * (u / MID) : 1), (u) => 0.036 + (u < MID ? Math.pow(1 - u / MID, 2.2) * 0.085 : 0) - Math.max(0, u - 0.85) * 0.04, k(22), k(16));
  // a flat back: the top of each ring pressed down a little
  {
    const ps = body.attributes.position;
    for (let i = 0; i < ps.count; i++) {
      const y = ps.getY(i);
      if (y > 0.07) ps.setY(i, 0.07 + (y - 0.07) * 0.7);
    }
    body.computeVertexNormals();
  }
  const wing = (sx) => [loft(-0.24, 0.09, (u) => 0.052 * bulge(u, 0.62, 0.55), (u) => 0.026 * bulge(u, 0.55, 0.6), (u) => 0.068 + Math.pow(1 - u, 2) * 0.03, k(12), k(10)), M(sx * 0.04, 0, 0, 1, 1, 1, 0, sx * 0.05, sx * 0.2), 93, sx > 0 ? 44 : 45];
  return mergeGeos([
    [body, M(), 90, 40],
    wing(1), wing(-1),
    [new THREE.TorusGeometry(0.01, 0.0042, 4, 8, Math.PI * 1.3), M(0, 0.118, -0.262, 1, 1, 1, 0, Math.PI / 2, 0), 94, 42],
    [ringsY([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [0.06 + t * 0.12, 0.04 - t * 0.014, 0.042 - t * 0.016, 0, 0.125 + 0.058 * t]), k(10)), M(), 91, 43],
    [sph(0.033, 12, 9), M(0, 0.196, 0.196, 0.86, 0.92, 1.3), 91, 41],
    // the bill: broad, flat and a little spoon-ended, rising at its base into the forehead
    [loft(0.0, 0.056, (u) => 0.0155 + u * 0.004 - Math.pow(Math.max(0, u - 0.85) / 0.15, 2) * 0.006, (u) => 0.0075 * (1 - u) + 0.0028, (u) => -u * 0.006, k(6), k(8)), M(0, 0.186, 0.228, 1, 1, 1, 0.12, 0, 0), 92, 41],
  ]);
}
