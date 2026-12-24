// A body drawn as rings along a line, which is how every simple creature here is made.
import * as THREE from 'three';
import { TAU } from './ground.js';

// ------------------------------------------------------------------ geometry
// A person 1.62 m tall, feet at the origin, facing +z, left at +x. Joints: hip 0.84, knee 0.45, shoulder 1.33,
// elbow 1.06. Parts (colour): 0 top, 1 skin, 2 hair, 3 straw hat, 4 trousers, 5 bamboo, 6 basket,
// 8 shoes, 9 skirt, 10 gown, 11 felt hat, 12 headscarf, 13 sash, 14 rope, 15 rod, 17 lower leg, 18 bun.
// Bones: 0 body, 1/2 left thigh/shin, 3/4 right, 5/6 left upper arm/forearm, 7/8 right, 9 skirt, 10 pole, 15 head, 16 still.
// a body part lofted up the y axis through rings [y, rx, rz, cx, cz]; capped at the bottom when `cap`
export function ringsY(R, seg, cap = false) {
  const p = [], ix = [];
  for (const [y, rx, rz, cx = 0, cz = 0] of R)
    for (let j = 0; j < seg; j++) { const a = (j / seg) * TAU; p.push(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz); }
  for (let i = 0; i < R.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
      ix.push(a, c, b, b, c, d);
    }
  if (cap) {
    const [y, , , cx = 0, cz = 0] = R[R.length - 1];
    const ci = p.length / 3, base = (R.length - 1) * seg;
    p.push(cx, y - 0.004, cz);
    for (let j = 0; j < seg; j++) ix.push(base + j, ci, base + ((j + 1) % seg));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

// a closed body lofted along z: at u in [0,1] from z0 to z1 an ellipse of half-width w(u), half-height h(u) centred
// at height c(u); both ends pinch to a point
export function loft(z0, z1, w, h, c, rings = 14, seg = 12) {
  const p = [], ix = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings, z = z0 + (z1 - z0) * u;
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU;
      p.push(Math.cos(a) * w(u), c(u) + Math.sin(a) * h(u), z);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c2 = a + seg, d = b + seg;
      ix.push(a, b, c2, b, d, c2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
export const bulge = (u, a = 0.5, k = 0.5) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, Math.log(0.5) / Math.log(a)))), k);
