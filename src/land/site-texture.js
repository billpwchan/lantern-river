// The site baked into one float texture for shaders that place things on the ground:
// R ground height (m), G no-planting (walls, lanes, water), B shore (wet margin where reeds grow), A farmland.
import * as THREE from 'three';
import { breathe, due } from '../engine/breathe.js';
import { heightAt, nearestCanal, lakeDist, SITE, LANE_W } from './site.js';

const SITE_N = 512;

export async function createSiteTexture() {
  const n = SITE_N;
  const data = new Float32Array(n * n * 4);
  const hit = { d: 0 };
  for (let j = 0; j < n; j++) {
    if (due()) await breathe();
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 * SITE - SITE, z = (j / (n - 1)) * 2 * SITE - SITE;
      const o = (j * n + i) * 4;
      const h = heightAt(x, z);
      const c = nearestCanal(x, z, hit, null, 14);
      const e = c.canal ? c.d - c.canal.hw : 99;
      const ld = lakeDist(x, z);
      data[o] = h;
      // walls and lanes take no plants; a thin strip just past the lane does (weeds at the slab edge)
      data[o + 1] = e < LANE_W + 0.15 ? 1 : h < 0.15 ? 1 : 0;
      // shore: the lake's wet margin
      data[o + 2] = THREE.MathUtils.clamp(1 - Math.abs(ld - 1.5) / 7, 0, 1) * (h > -0.6 ? 1 : 0);
      // farmland: away from the canal rows and the lake shore
      const e2 = c.canal ? e : (nearestCanal(x, z, hit, null, 40).canal ? hit.d - hit.canal.hw : 99);
      data[o + 3] = THREE.MathUtils.smoothstep(e2, LANE_W + 10, LANE_W + 18) * THREE.MathUtils.smoothstep(ld, 8, 16) * (h > 0.5 ? 1 : 0);
    }
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
