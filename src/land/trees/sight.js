// What a tree would hide: the lit fronts as they are seen from across the water and from the bridges.
import * as THREE from 'three';
import { V, smooth } from './species.js';

// the opening view and the street below it, where autumn's colour has to show (main.js's starting rig)
export const VIEWS = [
  { eye: [38.23, 11.45, 18.92], q: [-0.079, 0.4555, 0.0406, 0.8858] },
  { eye: [-3.88, 5.76, 6.26], q: [-0.0788, 0.1735, 0.0139, 0.9816] },
].map((v) => {
  const c = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 3000);
  c.position.set(...v.eye); c.quaternion.set(...v.q); c.updateMatrixWorld(true);
  return c;
});
// how much of a crown of height h at (x, y, z) view k sees: three points up it, each inside the frame and clear of
// every house's roof on the way to the eye
export function seen(town, k, x, y, z, h, skip = null) {
  const cam = VIEWS[k], e = cam.position, p = V();
  let n = 0;
  for (const f of [0.45, 0.7, 0.95]) {
    p.set(x, y + h * f, z).project(cam);
    if (p.z > 1 || Math.abs(p.x) > 0.92 || p.y < -0.7 || p.y > 0.85) continue;
    const tx = x - e.x, ty = y + h * f - e.y, tz = z - e.z, L = Math.hypot(tx, ty, tz);
    let hid = false;
    for (let t = 0.03; t < 0.97 && !hid; t += 1.5 / L) {
      const sx = e.x + tx * t, sy = e.y + ty * t, sz = e.z + tz * t;
      for (const b of town.buildings) {
        if (sy > b.top || b === skip) continue;
        const dx = sx - b.x, dz = sz - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
        if (Math.abs(dx * c - dz * s) < b.fp.hx && Math.abs(dx * s + dz * c) < b.fp.hz) { hid = true; break; }
      }
    }
    if (!hid) n++;
  }
  return n / 3;
}

// seen whole and from far enough off to read as a tree in the scene, not a screen across it
export function viewScore(town, heightAt, p, h) {
  const y = heightAt(p.x, p.z);
  const d0 = VIEWS[0].position.distanceTo(V(p.x, y, p.z)), d1 = VIEWS[1].position.distanceTo(V(p.x, y, p.z));
  return Math.max(seen(town, 0, p.x, y, p.z, h) * smooth(d0, 30, 42) * (1 - smooth(d0, 100, 150)), seen(town, 1, p.x, y, p.z, h) * smooth(d1, 18, 26) * 0.8);
}
