// Pads, flowers, pods, fallen petals, flag and reed, built once and scattered.
import * as THREE from 'three';

export const smooth = THREE.MathUtils.smoothstep;
export function rngf(seed) { let s = (seed * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// parts, in aPart.x
const P = { pad: 0, padStalk: 1, petal: 2, head: 3, blade: 4, culm: 5, plume: 6, flowerStalk: 7, reedLeaf: 9, fall: 10 };
export const LOD_D = 34, LOD_B = 5;
export const CELL = 10;

// ------------------------------------------------------------------ builds
class Build {
  constructor() { this.pos = []; this.part = []; this.idx = []; }
  v(x, y, z, p, a = 0, b = 0, c = 0) { this.pos.push(x, y, z); this.part.push(p, a, b, c); return this.pos.length / 3 - 1; }
  // a strip along a stalk or blade: u 0..1 up it, two sides; the shader lays it out
  ribbon(p, segs, a, b, c, z = 0) {
    const first = this.v(0, -1, z, p, a, b, c);
    this.v(0, 1, z, p, a, b, c);
    for (let i = 1; i <= segs; i++) {
      const u = i / segs;
      this.v(u, -1, z, p, a, b, c); this.v(u, 1, z, p, a, b, c);
      const k = first + (i - 1) * 2;
      this.idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
  geometry(box) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(this.pos.length), 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 4));
    g.setIndex(this.idx);
    // the shader moves everything: bounds by hand, for the per-plant culling
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  }
}

export function padBuild(far) {
  const b = new Build();
  // the rim runs just outside the leaf's own edge, which the fragment shader cuts as a true curve
  const n = far ? 10 : 28, k1 = 1 / Math.cos(Math.PI / n), rings = far ? [k1] : [0.35, 0.7, k1];
  const c = b.v(0, 0, 0, P.pad);
  const ring = rings.map((r) => Array.from({ length: n + 1 }, (_, j) => b.v(r, (j / n) * Math.PI * 2, 0, P.pad)));
  for (let j = 0; j < n; j++) b.idx.push(c, ring[0][j], ring[0][j + 1]);
  for (let k = 1; k < rings.length; k++)
    for (let j = 0; j < n; j++) b.idx.push(ring[k - 1][j], ring[k][j], ring[k][j + 1], ring[k - 1][j], ring[k][j + 1], ring[k - 1][j + 1]);
  b.ribbon(P.padStalk, far ? 2 : 8);
  return b.geometry(new THREE.Box3(new THREE.Vector3(-1.4, -0.1, -1.4), new THREE.Vector3(1.4, 1.6, 1.4)));
}

export function flowerBuild(far) {
  const b = new Build();
  b.ribbon(P.flowerStalk, far ? 2 : 8);
  // petals in three whorls, outer to inner
  const whorls = far ? [[0, 4], [1, 4]] : [[0, 5], [1, 6], [2, 6]];
  const us = far ? [-1, 1] : [-1, -0.5, 0, 0.5, 1], vs = far ? [0, 1] : [0, 0.16, 0.34, 0.52, 0.68, 0.81, 0.91, 0.97, 1];
  let i = 0;
  for (const [L, n] of whorls)
    for (let k = 0; k < n; k++, i++) {
      const az = ((k + (L % 2) * 0.5) / n) * Math.PI * 2 + L * 0.31;
      const grid = vs.map((v) => us.map((u) => b.v(u, v, i, P.petal, L, az, (i * 0.618) % 1)));
      for (let r = 0; r < vs.length - 1; r++)
        for (let q = 0; q < us.length - 1; q++) b.idx.push(grid[r][q], grid[r][q + 1], grid[r + 1][q + 1], grid[r][q], grid[r + 1][q + 1], grid[r + 1][q]);
    }
  // the head: a flat top (the seed pod to come) on an inverted cone, a fringe of stamens round it
  const n = far ? 6 : 18;
  const c = b.v(0, 0, 0, P.head);
  const top = Array.from({ length: n + 1 }, (_, j) => b.v(1, (j / n) * Math.PI * 2, 0, P.head));
  const rim = Array.from({ length: n + 1 }, (_, j) => b.v(1, (j / n) * Math.PI * 2, 1, P.head));
  const side = [...(far ? [0] : [0, 0.25, 0.6]).map((h) => Array.from({ length: n + 1 }, (_, j) => b.v(h, (j / n) * Math.PI * 2, 1, P.head))), rim];
  for (let j = 0; j < n; j++) {
    b.idx.push(c, top[j], top[j + 1]);
    for (let k = 1; k < side.length; k++) b.idx.push(side[k - 1][j], side[k][j], side[k][j + 1], side[k - 1][j], side[k][j + 1], side[k - 1][j + 1]);
  }
  if (!far) {
    const si = Array.from({ length: n + 1 }, (_, j) => b.v(0, (j / n) * Math.PI * 2, 2, P.head));
    const so = Array.from({ length: n + 1 }, (_, j) => b.v(1, (j / n) * Math.PI * 2, 2, P.head));
    for (let j = 0; j < n; j++) b.idx.push(si[j], so[j], so[j + 1], si[j], so[j + 1], si[j + 1]);
  }
  return b.geometry(new THREE.Box3(new THREE.Vector3(-1.4, -0.1, -1.4), new THREE.Vector3(1.4, 1.8, 1.4)));
}

// what a tree drops under it: one flat quad, the shader scatters it over it. type 0 osmanthus flowers, 1 ginkgo
// leaves, 2 Chinese tallow leaves
export function fallBuild(far, type = 0) {
  const b = new Build();
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => b.v(x, y, 0, P.fall, type));
  b.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  return b.geometry(new THREE.Box3(new THREE.Vector3(-1, -0.05, -1), new THREE.Vector3(1, 0.05, 1)));
}

// sweet flag: a fan of sword leaves
export function flagBuild(far, R) {
  const b = new Build();
  const n = far ? 7 : 14;
  for (let i = 0; i < n; i++) {
    const az = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.5;
    b.ribbon(P.blade, far ? 2 : 4, az, 0.55 + 0.45 * R(), 0.05 + 0.4 * R() * R());
  }
  return b.geometry(new THREE.Box3(new THREE.Vector3(-1.2, -0.1, -1.2), new THREE.Vector3(1.2, 1.3, 1.2)));
}

// reed: culms with strap leaves along them and a plume on top
export function reedBuild(far, R) {
  const b = new Build();
  const n = far ? 5 : 12;
  for (let i = 0; i < n; i++) {
    const az = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.8, hF = 0.65 + 0.35 * R(), lean = 0.04 + 0.2 * R();
    b.ribbon(P.culm, far ? 2 : 6, az, hF, lean);
    b.ribbon(P.plume, far ? 1 : 3, az, hF, lean);
    const leaves = far ? 2 : 4;
    for (let k = 0; k < leaves; k++) {
      const ta = 0.18 + (k / leaves) * 0.6 + R() * 0.08, laz = az + (k % 2 ? 1 : -1) * (1.2 + R() * 0.8) + R() * 0.4;
      const pack = Math.floor(ta * 64) + (((laz / (Math.PI * 2)) % 1) + 1) % 1 * 0.999;
      b.ribbon(P.reedLeaf, far ? 1 : 3, az, hF, lean, pack);
    }
  }
  return b.geometry(new THREE.Box3(new THREE.Vector3(-1.4, -0.1, -1.4), new THREE.Vector3(1.4, 2.8, 1.4)));
}
