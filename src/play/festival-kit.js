// 节庆 kit: small geometry helpers shared by the festival props, and the dragon's head, which the 龙灯 and the
// 龙舟 both carry
import * as THREE from 'three';

// merge [geometry, part, matrix?] into one indexed geometry with an aPart attribute
export function merged(list) {
  const P = [], N = [], A = [], I = [];
  for (const [g0, part, m] of list) {
    const g = m ? g0.clone().applyMatrix4(m) : g0;
    const base = P.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); A.push(part); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) I.push(base + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(A, 1));
  geo.setIndex(I);
  return geo;
}
export const M4 = (x, y, z, sx = 1, sy = 1, sz = 1, rz = 0, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz));
export const fin = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };

// a tapered stick from a to b
export function seg(ax, ay, az, bx, by, bz, r, r1 = r) {
  const d = new THREE.Vector3(bx - ax, by - ay, bz - az), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r, len, 5);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(ax, ay, az);
  return g;
}

// the dragon's head, local x forward from the back of the skull, in the 龙灯's parts: 3 head, 4 mouth, 5 eye, 6 pupil,
// 7 horn, 8 whisker, 9 mane and brows, 12 teeth
export function dragonHead() {
  const sph = (w = 14, h = 10) => new THREE.SphereGeometry(1, w, h);
  return [
    // the head: skull, snout and nose, the open jaw on its red mouth, teeth and fangs
    [sph(), 3, M4(0, 0.04, 0, 0.36, 0.27, 0.27)],
    [sph(), 3, M4(0.42, 0.07, 0, 0.34, 0.12, 0.19, 0.12)],
    [sph(), 3, M4(0.72, 0.12, 0, 0.1, 0.08, 0.13)],
    [sph(), 4, M4(0.36, -0.07, 0, 0.3, 0.09, 0.15)],
    [sph(), 3, M4(0.4, -0.2, 0, 0.32, 0.055, 0.16, -0.32)],
    ...[0.32, 0.45, 0.58].flatMap((x) => [1, -1].map((sg) => [new THREE.ConeGeometry(0.02, 0.07, 5), 12, M4(x, -0.01, sg * 0.13, 1, 1, 1, Math.PI)])),
    ...[1, -1].map((sg) => [new THREE.ConeGeometry(0.025, 0.1, 5), 12, M4(0.6, -0.2, sg * 0.1, 1, 1, 1, -0.4)]),
    // bulging eyes under fierce brows
    ...[1, -1].flatMap((sg) => [
      [sph(10, 8), 5, M4(0.2, 0.2, sg * 0.16, 0.085, 0.085, 0.085)],
      [sph(8, 6), 6, M4(0.255, 0.22, sg * 0.21, 0.045, 0.045, 0.045)],
      [fin([0.08, 0.27, sg * 0.17, 0.34, 0.27, sg * 0.17, 0.02, 0.42, sg * 0.21]), 9],
      // antlers, branched, swept back
      [seg(0, 0.24, sg * 0.1, -0.27, 0.62, sg * 0.21, 0.035, 0.012), 7],
      [seg(-0.13, 0.42, sg * 0.15, -0.03, 0.6, sg * 0.22, 0.02, 0.008), 7],
      // long whiskers from the snout, back and down
      [seg(0.7, 0.04, sg * 0.12, 0.55, -0.12, sg * 0.45, 0.012, 0.009), 8],
      [seg(0.55, -0.12, sg * 0.45, 0.22, -0.34, sg * 0.66, 0.009, 0.004), 8],
    ]),
    // beard, and the mane flaring back from the skull
    [fin([0.3, -0.24, 0, 0.05, -0.22, 0, 0.12, -0.55, 0]), 9],
    ...[-0.16, -0.08, 0, 0.08, 0.16].flatMap((z, k) => [[fin([-0.12, 0.3 - Math.abs(z), z, -0.18, 0.02, z, -0.68, 0.36 - k * 0.1, z * 1.8]), 9]]),
  ];
}
