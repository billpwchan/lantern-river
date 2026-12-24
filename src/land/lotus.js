// Lotus (荷) in the lake and in a quiet stretch of canal, and sweet flag (菖蒲) and reed (芦苇) where the water meets
// the shore and the canal walls, through the year: in spring the first small pads lie flat on the water; in summer
// the leaves stand on their stalks at every height, cupped and wavy, with pink and white flowers and seed heads among
// them; in autumn they yellow, brown, tear and fall; in winter only 残荷 is left, dry stalks bent and snapped with
// their crumpled leaves hanging over their reflections. Every plant is a parametric build the vertex shader shapes for
// the season from random numbers hashed from where it stands. A near build for close by, a far one beyond and in the
// mirror; thin stalks and blades are kept a pixel wide and thinned by as much.
import * as THREE from 'three';
import { LAYER_NOREFL } from '../engine/layers.js';
import { smooth, rngf, LOD_D, LOD_B, CELL, padBuild, flowerBuild, fallBuild, flagBuild, reedBuild } from './lotus/shapes.js';
import { PX_H, plantMaterial, depthMaterial } from './lotus/surface.js';

// ------------------------------------------------------------------ where they grow
// a point off a canal's centre line: s along it, off towards side
const at = (c, s, side, off) => {
  const seg = c.seg.find((q) => s >= q.s0 && s < q.s0 + q.L) ?? c.seg[c.seg.length - 1];
  const t = Math.min(1.2, (s - seg.s0) / seg.L);
  const tx = seg.dx / seg.L, tz = seg.dz / seg.L;
  return { x: seg.ax + seg.dx * t - tz * side * off, z: seg.az + seg.dz * t + tx * side * off };
};
// canal.js's flights of steps down to the water and its mooring stones: people wash there and boats tie up. The
// test: within r0 of a step or r1 of a mooring stone (a boat tied there lies along the wall either side of it)
const keptCache = new WeakMap();
function keptBy(scene) {
  const canalMesh = scene?.getObjectByName('canal');
  if (canalMesh && keptCache.has(canalMesh)) return keptCache.get(canalMesh);
  const keep = new Map();
  const va = canalMesh?.geometry.attributes.aVar?.array;
  if (va) {
    const ma = canalMesh.instanceMatrix.array;
    for (let i = 0; i < canalMesh.count; i++) {
      const k = va[i * 4 + 3];
      if (Math.abs(k - 3) > 0.1 && Math.abs(k - 4) > 0.1) continue;
      const x = ma[i * 16 + 12], z = ma[i * 16 + 14], key = Math.floor(x / 8) * 4096 + Math.floor(z / 8);
      if (!keep.has(key)) keep.set(key, []);
      keep.get(key).push(x, z, Math.abs(k - 4) < 0.1 ? 1 : 0);
    }
  }
  const kept = (x, z, r0, r1) => {
    const kx = Math.floor(x / 8), kz = Math.floor(z / 8);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const L = keep.get((kx + i) * 4096 + kz + j);
      if (L) for (let q = 0; q < L.length; q += 3) if ((L[q] - x) ** 2 + (L[q + 1] - z) ** 2 < (L[q + 2] ? r1 : r0) ** 2) return true;
    }
    return false;
  };
  if (canalMesh) keptCache.set(canalMesh, kept);
  return kept;
}
// The lake's shore wanders round an ellipse (site.lakeDist); this is that wander, as a radius in ellipse units.
const wob = (a) => 1 + 0.12 * Math.sin(a * 3 + 0.7) + 0.07 * Math.sin(a * 5 - 1.3) + 0.05 * Math.sin(a * 9 + 2.1);
// lotus keeps to the outer band of the lake: the sampan circles well inside it, the geese inside 0.74 by day
const LOTUS_R0 = 0.79;

export function createWaterPlants() {
  const R = rngf(4711);
  const kinds = ['pad', 'flower', 'flag', 'reed', 'fall', 'fallGinkgo', 'fallTallow'];
  const builds = { pad: padBuild, flower: flowerBuild, flag: (f) => flagBuild(f, rngf(f ? 31 : 37)), reed: (f) => reedBuild(f, rngf(f ? 41 : 43)), fall: (f) => fallBuild(f, 0), fallGinkgo: (f) => fallBuild(f, 1), fallTallow: (f) => fallBuild(f, 2) };
  const geos = [0, 1].map((far) => Object.fromEntries(kinds.map((k) => [k, builds[k](far)])));
  const CAP = 9000;
  const mk = (far) => {
    const gs = geos[far ? 1 : 0];
    let v = 0, ix = 0;
    for (const k of kinds) { v += gs[k].attributes.position.count; ix += gs[k].index.count; }
    const m = new THREE.BatchedMesh(CAP, v, ix, plantMaterial(far));
    m.name = far ? 'waterPlantsFar' : 'waterPlantsNear';
    m.frustumCulled = false; m.perObjectFrustumCulled = true; m.sortObjects = false;
    m.receiveShadow = true;
    m.castShadow = !far;
    if (!far) { m.customDepthMaterial = depthMaterial(); m.layers.set(LAYER_NOREFL); }
    const ids = Object.fromEntries(kinds.map((k) => [k, m.addGeometry(gs[k])]));
    m.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
      const rt = renderer.getRenderTarget();
      PX_H.value = rt ? rt.height : renderer.domElement.height;
      THREE.BatchedMesh.prototype.onBeforeRender.call(this, renderer, scene, camera, geometry, material, group);
    };
    return { m, ids };
  };
  const near = mk(false), far = mk(true);
  for (const g of [...Object.values(geos[0]), ...Object.values(geos[1])]) g.dispose();

  const plants = []; // { kind, x, z, s, ids: [near, far], gone, probe, owner }
  const cells = new Map(); // near build visibility, by 10 m cell
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
  const add = (kind, x, y, z, s, probe = null, owner = null) => {
    if (plants.length >= CAP) return;
    _q.setFromAxisAngle(_y, R() * Math.PI * 2);
    _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
    const a = near.m.addInstance(near.ids[kind]), b = far.m.addInstance(far.ids[kind]);
    near.m.setMatrixAt(a, _m); far.m.setMatrixAt(b, _m);
    near.m.setVisibleAt(a, false);
    const rec = { kind, x, z, s, ids: [a, b], gone: false, probe, owner };
    plants.push(rec);
    const key = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
    if (!cells.has(key)) cells.set(key, { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, list: [], on: false });
    cells.get(key).list.push(rec);
  };

  const api = {
    near: near.m, far: far.m, plants, clearR: lakeClearR,
    plant(site, blocked, scene) {
      const { LAKE, lakeDist, heightAt, fbm, vnoise, CANALS, nearestCanal, LANE_W } = site;
      const hit = { d: 0 };
      const kept = keptBy(scene);
      const mouth = CANALS.find((c) => c.id === 'south');
      const mouthP = mouth ? mouth.line[mouth.line.length - 1] : [1e9, 1e9];

      // 1. lotus colonies round the lake's outer band, in the bays where it is widest; a big colony's middle stands
      // tallest, its edge low
      const lotusHere = (x, z) => lakeLotus(site, x, z);
      const g = 0.42;
      for (let z = LAKE.z - LAKE.rz * 1.3; z < LAKE.z + LAKE.rz * 1.3; z += g)
        for (let x = LAKE.x - LAKE.rx * 1.3; x < LAKE.x + LAKE.rx * 1.3; x += g) {
          const px = x + (R() - 0.5) * g * 0.9, pz = z + (R() - 0.5) * g * 0.9;
          const core = lotusHere(px, pz);
          if (core < 0 || R() > 0.65 + 0.35 * core) continue;
          add('pad', px, 0, pz, 0.75 + 0.5 * core * (0.7 + 0.6 * R()));
        }
      for (let z = LAKE.z - LAKE.rz * 1.3; z < LAKE.z + LAKE.rz * 1.3; z += 1.9)
        for (let x = LAKE.x - LAKE.rx * 1.3; x < LAKE.x + LAKE.rx * 1.3; x += 1.9) {
          const px = x + (R() - 0.5) * 1.7, pz = z + (R() - 0.5) * 1.7;
          const core = lotusHere(px, pz);
          if (core < 0.25) continue;
          add('flower', px, 0, pz, 0.85 + 0.4 * core * (0.7 + 0.3 * R()));
        }

      // 2. a quiet stretch of canal: the south canal's last reach into the lake, on the side the ducks keep off, and the
      // inside of the north canal's first bend, outside the boats' lane
      const reaches = [];
      for (const c of CANALS) {
        if (c.id === 'south') reaches.push({ c, side: -1, s0: c.length - 36, s1: c.length + 1, w0: 1.5, w1: 2.4 });
        // north: boats keep within 2.5 m of the centre line, hull included
        if (c.id === 'north') reaches.push({ c, side: -1, s0: 58, s1: 92, w0: 0.9, w1: 1.3 });
      }
      for (const q of reaches) {
        const { c, side } = q;
        for (let s = q.s0; s < q.s1; s += 0.55) {
          // a ragged inner edge, thinning out at both ends of the reach
          const ends = smooth(s, q.s0, q.s0 + 6) * (1 - smooth(s, q.s1 - 2, q.s1));
          const width = (q.w0 + (q.w1 - q.w0) * vnoise(s * 0.09 + c.hw, side * 3.3)) * ends;
          for (let w = 0.25; w < width; w += 0.55) {
            const p = at(c, s + (R() - 0.5) * 0.5, side, c.hw - w - R() * 0.3);
            const home = at(c, s, side, c.hw + LANE_W + 4);
            if (blocked(home.x, home.z, 2) || kept(p.x, p.z, 4, 4.5)) continue;
            add('pad', p.x, 0, p.z, 0.6 + 0.45 * smooth(width - w, 0, 1.2) * (0.8 + 0.4 * R()), home);
            if (R() < 0.12 && w < width - 0.6) add('flower', p.x + (R() - 0.5) * 0.4, 0, p.z + (R() - 0.5) * 0.4, 0.85 + 0.2 * R(), home);
          }
        }
      }

      // 3. sweet flag and reed in the shallows round the lake, in stands, where the grass stops short of the water
      const shore = new Map();
      for (let i = 0; i < 6000; i++) {
        const a = R() * Math.PI * 2, w = wob(a);
        const rr = w + (-4.8 + R() * 5.2) / 38;
        const x = LAKE.x + Math.cos(a) * rr * LAKE.rx, z = LAKE.z + Math.sin(a) * rr * LAKE.rz;
        // the geese's daytime round reaches 0.72 of the lake's radii
        if (rr < 0.78) continue;
        const h = heightAt(x, z);
        if (h > 0.1 || h < -0.8) continue;
        if (Math.hypot(x - mouthP[0], z - mouthP[1]) < 7) continue;
        const stand = fbm(x * 0.07 + 1.3, z * 0.07 + 8.2);
        if (stand < 0.46) continue;
        const reed = fbm(x * 0.03 - 5.1, z * 0.03 + 2.2) > 0.37;
        const key = Math.floor(x / 2) * 4096 + Math.floor(z / 2);
        let close = false;
        for (let j = -1; j <= 1 && !close; j++) for (let i = -1; i <= 1 && !close; i++)
          for (const q of shore.get(key + i * 4096 + j) || []) if ((q.x - x) ** 2 + (q.z - z) ** 2 < (reed ? 1.0 : 0.75) ** 2) { close = true; break; }
        if (close) continue;
        if (!shore.has(key)) shore.set(key, []);
        shore.get(key).push({ x, z });
        add(reed ? 'reed' : 'flag', x, Math.max(h, 0), z, (reed ? 0.85 : 0.8) + 0.35 * R());
      }
      // 4. sweet flag at the foot of the canal walls, out of town where no house fronts the lane, on the stretches the
      // duck flocks keep off (the north canal, the south canal's ducks-free side)
      for (const c of CANALS) {
        for (const side of [-1, 1]) {
          if (c.id === 'main' || (c.id === 'south' && side === 1)) continue;
          let s = 10 + R() * 20;
          while (s < c.length - 10) {
            const run = vnoise(s * 0.05 + side * 4.4, c.hw * 1.7);
            if (run < 0.45) { s += 6 + R() * 10; continue; }
            const home = at(c, s, side, c.hw + LANE_W + 4);
            const p = at(c, s, side, c.hw - 0.3 - R() * 0.25);
            if (Math.abs(p.x) < 230 && Math.abs(p.z) < 230 && !blocked(home.x, home.z, 3) && !kept(p.x, p.z, 4.5, 5) && nearestCanal(p.x, p.z, hit).canal === c && lakeDist(p.x, p.z) > 4)
              add(R() < 0.75 ? 'flag' : 'reed', p.x, 0, p.z, 0.65 + 0.3 * R(), home);
            s += 1.2 + R() * 2.4;
          }
        }
      }
      // how far out from the lake's middle the water stays open, by bearing
      CLEAR.fill(0);
      for (let i = 0; i < CLEAR.length; i++) CLEAR[i] = wob(((i + 0.5) / CLEAR.length) * Math.PI * 2 - Math.PI);
      for (const p of plants) {
        if (p.probe || p.owner) continue;
        const dx = (p.x - LAKE.x) / LAKE.rx, dz = (p.z - LAKE.z) / LAKE.rz;
        // a plant's leaves and culms reach about 0.7 m round its root
        const r = Math.hypot(dx, dz) - 0.7 / LAKE.rz;
        const i = Math.floor(((Math.atan2(dz, dx) + Math.PI) / (Math.PI * 2)) * CLEAR.length) % CLEAR.length;
        for (let j = -1; j <= 1; j++) { const k = (i + j + CLEAR.length) % CLEAR.length; CLEAR[k] = Math.min(CLEAR[k], r); }
      }
      this.stats = Object.fromEntries(kinds.map((k) => [k, plants.filter((p) => p.kind === k).length]));
      return this.stats;
    },
    // a bed of lotus out from one canal wall, over s0..s1 along it, w0..w1 wide with a ragged inner edge, never past
    // the inner edge of the centre third, where the boats keep. home: a point on the bank per stretch, so a house
    // raised there clears them (false: none, for a bed that belongs to a building, as the pavilion's)
    bed(site, blocked, scene, { c, side, s0, s1, w0, w1, flowers = 0.28, home = true, keep = [4, 4.5], step = 0.45 }) {
      const { vnoise, LANE_W } = site;
      const kept = keptBy(scene);
      const wMax = c.hw * (2 / 3) - 0.3;
      let n = 0;
      for (let s = s0; s < s1; s += step) {
        const ends = smooth(s, s0, s0 + 5) * (1 - smooth(s, s1 - 5, s1));
        const width = Math.min(wMax, (w0 + (w1 - w0) * vnoise(s * 0.11 + c.hw, side * 3.3 + 7.1)) * (0.25 + 0.75 * ends));
        for (let w = 0.25; w < width; w += step) {
          const p = at(c, s + (R() - 0.5) * step, side, c.hw - w - R() * step * 0.6);
          const hm = home ? at(c, s, side, c.hw + LANE_W + 4) : null;
          if ((hm && blocked(hm.x, hm.z, 2)) || kept(p.x, p.z, keep[0], keep[1])) continue;
          // full and tall in the middle of the bed, low at its open edge
          add('pad', p.x, 0, p.z, 0.62 + 0.5 * smooth(width - w, 0, 1.6) * (0.8 + 0.4 * R()), hm);
          n++;
          if (R() < flowers && w < width - 0.5) add('flower', p.x + (R() - 0.5) * 0.4, 0, p.z + (R() - 0.5) * 0.4, 0.85 + 0.25 * R(), hm);
        }
      }
      this.stats = Object.fromEntries(kinds.map((k) => [k, plants.filter((p) => p.kind === k).length]));
      return n;
    },
    // what a tree drops round it (owner, its trees.js record), on the ground or afloat under its crown: osmanthus
    // flowers, or the leaves of a ginkgo ('ginkgo') or a Chinese tallow ('tallow')
    fallen(owner, r, heightAt, what = '') {
      const kind = what === 'ginkgo' ? 'fallGinkgo' : what === 'tallow' ? 'fallTallow' : 'fall';
      const n = what === 'ginkgo' ? 16 : what === 'tallow' ? 9 : 7, s0 = what === 'ginkgo' ? 0.9 : 0.6;
      for (let k = 0; k < n; k++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r * 0.8, s = (s0 + 0.4 * R()) * (what ? 1 : 1.7);
        const x = owner.x + Math.cos(a) * d, z = owner.z + Math.sin(a) * d;
        const hs = [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]].map(([i, j]) => heightAt(x + i, z + j));
        const lo = Math.min(...hs), hi = Math.max(...hs);
        if (hi < -0.05) add(kind, x, 0.012 + k * 0.0004, z, s, null, owner);
        else if (lo > 0.05 && hi - lo < 0.12) add(kind, x, hs[0] + 0.04 + k * 0.0004, z, s, null, owner);
      }
    },
    // a house raised by the water: the plants at its foot go, and the flowers under a tree that went
    clear(test) {
      for (const p of plants)
        if (!p.gone && (test(p.x, p.z) || (p.probe && test(p.probe.x, p.probe.z)) || (p.owner && p.owner.gone))) {
          p.gone = true;
          near.m.deleteInstance(p.ids[0]); far.m.deleteInstance(p.ids[1]);
        }
    },
    update(vp) {
      for (const c of cells.values()) {
        const on = Math.hypot(c.x - vp.x, c.z - vp.z) < LOD_D + LOD_B + CELL * 0.71 + 1;
        if (on === c.on) continue;
        c.on = on;
        for (const p of c.list) if (!p.gone) near.m.setVisibleAt(p.ids[0], on);
      }
    },
  };
  return api;
}

// the lake's three colonies, in its bays (lake azimuth, half width in radians): north-west, south-east, south-west
const COLONIES = [[-1.92, 0.5], [0.5, 0.36], [2.3, 0.62]];
// the lake's open water: at bearing a (atan2 in the ellipse's own units, as life.js steers by), the fraction of the
// ellipse's radii out to which nothing grows (to the shore where nothing does)
const CLEAR = new Float32Array(144).fill(1);
export function lakeClearR(a) {
  const i = Math.floor((((a + Math.PI) / (Math.PI * 2)) % 1 + 1) % 1 * CLEAR.length) % CLEAR.length;
  return CLEAR[i];
}

// how deep inside a lake lotus colony (x, z) is, 0 at its edge to 1 well inside (negative outside): also for anything
// on the lake that wants to keep out of it
function lakeLotus(site, x, z) {
  const { LAKE, heightAt, fbm } = site;
  const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz;
  const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx), w = wob(a);
  // a ragged inner edge, never inside the geese's daytime round
  const r0 = LOTUS_R0 + 0.12 * fbm(a * 2.3 + 3.1, 0.7);
  if (r < r0 || r > w - 0.012) return -1;
  let ka = -1;
  for (const [ac, hw] of COLONIES) {
    let d = Math.abs(a - ac);
    d = Math.min(d, Math.PI * 2 - d);
    ka = Math.max(ka, 1 - d / (hw * (0.7 + 0.6 * fbm(r * 6.0 + ac, a * 1.7))));
  }
  if (ka <= 0) return -1;
  // open pockets inside
  if (fbm(x * 0.09 + 2.2, z * 0.09 - 6.1) < 0.3) return -1;
  if (heightAt(x, z) > -0.25) return -1;
  return Math.min(1, ka * 2.5, (r - r0) / 0.08, (w - r) / 0.06);
}
