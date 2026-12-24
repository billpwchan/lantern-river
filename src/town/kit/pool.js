// One pool of instances to a shape and surface. A building is a list of pieces; it borrows them here and hands them back
// when it comes down.
import * as THREE from 'three';
import { Culled, share } from '../../engine/cull.js';
import { TILE_LOD_BAND, MODE } from './state.js';

// ------------------------------------------------------------------ pools
const _zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
export class Pool {
  // far: { geometry, material }, a second draw of the same instances (sharing their matrices and attributes) that
  // the materials split with the first by distance from the eye; with `at` (m) the lists split them there instead, each
  // piece in one or the other, for a coarse twin that needs no shader of its own (only in a culled kit)
  // near: { geometry, material, R, cap }, a detailed double of the instances within R metres of the eye, copied out as
  // the eye moves (nearTick), so detail costs only what stands near it
  constructor(name, geometry, material, capacity, { castShadow = true, receiveShadow = true, far = null, near = null } = {}) {
    this.name = name;
    const g = geometry;
    this.aBuild = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.aVar = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.aBuild.setUsage(THREE.DynamicDrawUsage);
    this.aVar.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aBuild', this.aBuild);
    g.setAttribute('aVar', this.aVar);
    const mesh = new THREE.InstancedMesh(g, material, capacity);
    mesh.count = 0;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.customDepthMaterial = material.userData.depth;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.name = 'pool:' + name;
    this.mesh = mesh;
    this.far = null;
    if (far) {
      const fg = far.geometry;
      fg.setAttribute('aBuild', this.aBuild);
      fg.setAttribute('aVar', this.aVar);
      const fm = new THREE.InstancedMesh(fg, far.material, 1);
      fm.instanceMatrix = mesh.instanceMatrix;
      fm.count = 0;
      fm.castShadow = castShadow;
      fm.receiveShadow = receiveShadow;
      fm.customDepthMaterial = far.material.userData.depth;
      fm.frustumCulled = false;
      fm.name = 'pool:' + name + 'Far';
      this.far = fm; this.farAt = far.at ?? null;
    }
    this.near = null;
    if (near) {
      const ng = near.geometry, cap = near.cap;
      const nb = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), nv = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      nb.setUsage(THREE.DynamicDrawUsage); nv.setUsage(THREE.DynamicDrawUsage);
      ng.setAttribute('aBuild', nb);
      ng.setAttribute('aVar', nv);
      const nm = new THREE.InstancedMesh(ng, near.material, cap);
      nm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      nm.count = 0;
      nm.castShadow = castShadow;
      nm.receiveShadow = receiveShadow;
      nm.customDepthMaterial = near.material.userData.depth;
      nm.frustumCulled = false;
      nm.name = 'pool:' + name + 'Near';
      this.near = nm; this.nearR = near.R; this.nearAt = new THREE.Vector3(Infinity, 0, 0);
    }
    this.capacity = capacity;
    this.dirty = false;
    this.lo = Infinity; this.hi = -1;
    // slots given up by buildings taken down (free), taken again by the next add; each must already be invisible
    this.freed = [];
  }
  // give up a slot whose instance has gone (vanished and finished): it stays shrunk to nothing until reused
  free(i) {
    this.aBuild.setXYZW(i, -1e6, 1, 1e6, 5);
    // no stale copy for find() or a scan of the pool to meet
    this.mesh.setMatrixAt(i, _zeroM);
    this.aVar.setXYZW(i, 0, 0, 0, 0);
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
    this.dirty = true;
    this.freed.push(i);
  }
  add(m, build, v) {
    let i;
    if (this.freed.length) i = this.freed.pop();
    else {
      if (this.mesh.count >= this.capacity) this.grow();
      i = this.mesh.count++;
    }
    if (this.far && !this.cull) this.far.count = this.mesh.count;
    this.mesh.setMatrixAt(i, m);
    this.aBuild.setXYZW(i, build[0], build[1], build[2], build[3]);
    this.aVar.setXYZW(i, v[0], v[1], v[2], v[3]);
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
    this.dirty = true;
    return i;
  }
  // the instance whose matrix is m (as add stored it), or -1
  find(m) {
    const a = this.mesh.instanceMatrix.array, e = m.elements;
    for (let i = this.mesh.count - 1; i >= 0; i--) {
      let k = 0;
      while (k < 16 && a[i * 16 + k] === Math.fround(e[k])) k++;
      if (k === 16) return i;
    }
    return -1;
  }
  // take an instance away: it lowers and shrinks out from time t over dur seconds
  vanish(i, t, dur) {
    this.aBuild.setXYZW(i, t, dur, 1e6, 5);
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
    this.dirty = true;
  }
  // bring back an instance taken away with vanish: it pops in again from time t
  restore(i, t, dur) {
    this.aBuild.setXYZW(i, t, dur, 0, MODE.POP);
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
    this.dirty = true;
  }
  grow() {
    const cap = this.capacity * 2;
    const g = this.mesh.geometry;
    const nb = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    nb.array.set(this.aBuild.array);
    const nv = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    nv.array.set(this.aVar.array);
    nb.setUsage(THREE.DynamicDrawUsage); nv.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aBuild', nb); g.setAttribute('aVar', nv);
    if (this.twin && !this.cull) { this.twin.setAttribute('aBuild', nb); this.twin.setAttribute('aVar', nv); }
    if (this.far && !this.cull) { this.far.geometry.setAttribute('aBuild', nb); this.far.geometry.setAttribute('aVar', nv); }
    this.aBuild = nb; this.aVar = nv;
    const im = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16);
    im.array.set(this.mesh.instanceMatrix.array);
    im.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceMatrix = im;
    if (this.far && !this.cull) this.far.instanceMatrix = im;
    this.capacity = cap;
    this.lo = 0; this.hi = this.mesh.count;
  }
  // copy out what stands within the near set's reach, with a margin the eye may cross before the next copy
  nearTick(eye) {
    const M = 2.5, nm = this.near;
    if (this.nearAt.distanceToSquared(eye) < M * M) return;
    this.nearAt.copy(eye);
    const R2 = (this.nearR + M) ** 2, src = this.mesh.instanceMatrix.array, dst = nm.instanceMatrix.array;
    const b = this.aBuild.array, v = this.aVar.array, nb = nm.geometry.attributes.aBuild, nv = nm.geometry.attributes.aVar;
    const cap = nm.instanceMatrix.count;
    let k = 0;
    for (let i = 0, n = this.mesh.count; i < n && k < cap; i++) {
      const o = i * 16, dx = src[o + 12] - eye.x, dy = src[o + 13] - eye.y, dz = src[o + 14] - eye.z;
      if (dx * dx + dy * dy + dz * dz > R2 || src[o + 15] === 0) continue;
      for (let j = 0; j < 16; j++) dst[k * 16 + j] = src[o + j];
      for (let j = 0; j < 4; j++) { nb.array[k * 4 + j] = b[i * 4 + j]; nv.array[k * 4 + j] = v[i * 4 + j]; }
      k++;
    }
    nm.count = k;
    for (const [a, size] of [[nm.instanceMatrix, 16], [nb, 4], [nv, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * size); a.needsUpdate = true; }
  }
  // from here on `mesh` only holds the instances, and what is drawn is what can be seen of them (engine/cull.js)
  culled(lod) {
    const g = this.mesh.geometry, src = this.mesh, names = ['aBuild', 'aVar'];
    g.computeBoundingSphere();
    const reach = g.boundingSphere.radius + g.boundingSphere.center.length();
    const C = this.cull = new Culled(() => ({ n: src.count, matrix: src.instanceMatrix.array, attrs: [this.aBuild.array, this.aVar.array] }), names, reach, { casts: src.castShadow, mirrored: src.layers.isEnabled(0) });
    const fresh = (w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * w), w); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const make = (shape) => {
      const im = fresh(16), m = new THREE.InstancedMesh(share(shape.geometry, { aBuild: fresh(4), aVar: fresh(4) }), shape.material, 1);
      m.instanceMatrix = im;
      m.castShadow = shape.castShadow; m.receiveShadow = shape.receiveShadow; m.customDepthMaterial = shape.customDepthMaterial;
      m.layers.mask = shape.layers.mask; m.name = shape.name.replace('pool:', 'town:');
      return m;
    };
    const at = this.farAt, from = at ? () => at : lod, to = at ? () => at : () => lod() + TILE_LOD_BAND;
    const out = [C.draw(make(this.mesh), this.capacity, null, this.far ? to : null)];
    if (this.far) out.push(C.draw(make(this.far), this.capacity, from, null));
    if (this.near) { C.draw(this.near, this.near.instanceMatrix.count, null, () => this.nearR); C.draws.at(-1).mesh = this.near; C.near(C.draws.at(-1)); }
    src.visible = false;
    if (this.far) this.far.visible = false;
    return out;
  }
  commit() {
    if (this.cull) {
      if (!this.dirty) return;
      // nobody uploads these, but the bounced light watches their versions
      this.mesh.instanceMatrix.needsUpdate = this.aBuild.needsUpdate = this.aVar.needsUpdate = true;
      this.cull.stale = true; this.dirty = false; this.lo = Infinity; this.hi = -1;
      return;
    }
    if (this.far) this.far.count = this.mesh.count;
    if (!this.dirty) return;
    this.nearAt?.set(Infinity, 0, 0);
    const lo = this.lo, n = this.hi - this.lo + 1;
    // ranges accumulate until three uploads them (it clears them then): two commits in one frame must both land
    for (const [a, size] of [[this.mesh.instanceMatrix, 16], [this.aBuild, 4], [this.aVar, 4]]) {
      a.addUpdateRange(lo * size, n * size);
      a.needsUpdate = true;
    }
    this.dirty = false;
    this.lo = Infinity; this.hi = -1;
  }
}
