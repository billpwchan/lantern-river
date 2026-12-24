// The shadows lamps throw. Every lamp near the eye keeps a small picture of what stands round it, six ways, in one sheet
// of depth (tLampSh). What stands does not move, so a picture is drawn once, and again only when something goes up or
// comes down beside the lamp: the frame pays for looking the shadows up, not for drawing them. One plain program draws
// them all, from the kit's own pools and the canal's stones. People walk, so theirs are worked out where they fall
// instead (lrWalkers in glsl.js).
import * as THREE from 'three';
import { U, SHADE, WALK, markLampsDirty } from './uniforms.js';
import { Culled } from './cull.js';

const { F, EDGE, NEAR, FAR } = SHADE;
const AWAY = 95; // lamps further off than this are not given a picture (m)
// which pools stand in a lamp's light, and as what
const CAST = { granite: 0, plaster: 0, wood: 0, ridge: 0, furn: 0, sbox: 0, gable: 1, post: 2, tile: 3, tileS: 3 };
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();

export class LampShade {
  constructor(renderer, lite) {
    this.r = renderer;
    const f = this.f = lite ? F / 2 : F, W = lite ? 2048 : 4096, H = lite ? 2048 : 6144;
    this.cols = Math.floor(W / (f * 3)); this.rows = Math.floor(H / (f * 2));
    this.cap = Math.min(this.cols * this.rows, 1000);
    const rt = this.rt = new THREE.WebGLRenderTarget(W, H, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const d = rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedShortType);
    d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    rt.scissorTest = true;
    U.tLampSh.value = d;
    U.uShade.value.set(f / W, f / H, this.cols, 0); U.uShadeF.value.set(1 / f, 1 + 2 * EDGE / f);
    // six eyes, the same way round as lrLampSeen's faces
    const wide = 1 + 2 * EDGE / f, mk = (dx, dy, dz, ux, uy, uz) => {
      const c = new THREE.PerspectiveCamera();
      c.projectionMatrix.makePerspective(-NEAR * wide, NEAR * wide, NEAR * wide, -NEAR * wide, NEAR, FAR);
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      c.up.set(ux, uy, uz); c.userData.d = new THREE.Vector3(dx, dy, dz); c.matrixAutoUpdate = false;
      return c;
    };
    this.eyes = [mk(1, 0, 0, 0, 1, 0), mk(-1, 0, 0, 0, 1, 0), mk(0, 0, 1, 0, 1, 0), mk(0, 0, -1, 0, 1, 0), mk(0, -1, 0, 0, 0, 1), mk(0, 1, 0, 0, 0, 1)];
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, colorWrite: false,
      vertexShader: 'precision highp float;\nin vec3 position;\nin mat4 instanceMatrix;\nuniform mat4 projectionMatrix, viewMatrix;\nvoid main(){ gl_Position = projectionMatrix * viewMatrix * (instanceMatrix * vec4(position, 1.0)); }',
      fragmentShader: 'precision lowp float;\nout vec4 o;\nvoid main(){ o = vec4(1.0); }',
    });
    this.src = null;
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(false, true, false); renderer.setRenderTarget(was);
    this.of = new Map(); // lamp -> { tile, drawn }
    this.free = Array.from({ length: this.cap }, (_, i) => this.cap - 1 - i);
    this.queue = []; this.at = new THREE.Vector3(Infinity, 0, 0); this.frame = 0;
    this.off = false;
    const n = WALK.N * 2;
    this.near = new Float32Array(n * n * 4); this.far2 = new Float32Array(n * n);
    const w = this.tw = new THREE.DataTexture(this.near, n, n, THREE.RGBAFormat, THREE.FloatType); w.minFilter = w.magFilter = THREE.NearestFilter; w.needsUpdate = true;
    U.tWalk.value = w;
  }

  // the people of this frame into the squares their shadows can reach, the nearest four of each
  people(focus) {
    const { N, C, n, list } = WALK, A = this.near, D = this.far2, W = N * 2, R = 3.2;
    const x0 = (Math.round(focus.x / C) - N / 2) * C, z0 = (Math.round(focus.z / C) - N / 2) * C;
    U.uWalk.value.set(x0, z0, 1 / C, n > 0 && !this.off ? 1 : 0);
    if (!n && !this.had) return;
    this.had = n;
    A.fill(0); D.fill(1e9);
    for (let i = 0; i < n; i++) {
      const o = i * 4, x = list[o] - x0, z = list[o + 2] - z0;
      const i0 = Math.max(0, Math.floor((x - R) / C)), i1 = Math.min(N - 1, Math.floor((x + R) / C)), j0 = Math.max(0, Math.floor((z - R) / C)), j1 = Math.min(N - 1, Math.floor((z + R) / C));
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
        let d = ((k + 0.5) * C - x) ** 2 + ((j + 0.5) * C - z) ** 2;
        if (d > (R + 0.7) ** 2) continue;
        let a = x, y = list[o + 1], b = z, h = list[o + 3];
        for (let q = 0; q < 4; q++) {
          const p = (j * 2 + (q >> 1)) * W + k * 2 + (q & 1);
          if (d >= D[p]) continue;
          const t = p * 4, da = D[p], ta = A[t], ty = A[t + 1], tb = A[t + 2], th = A[t + 3];
          D[p] = d; A[t] = a; A[t + 1] = y; A[t + 2] = b; A[t + 3] = h;
          d = da; a = ta; y = ty; b = tb; h = th;
          if (d > 1e8) break;
        }
      }
    }
    this.tw.needsUpdate = true;
  }

  attach(scene, shapes) {
    const g = scene.getObjectByName('town'); if (!g) return false;
    const plain = (s) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', s.attributes.position); o.setIndex(s.index); return o; };
    this.draws = shapes.map((s) => {
      const m = new THREE.InstancedMesh(plain(s), this.mat, 2048); m.instanceMatrix.setUsage(THREE.StreamDrawUsage); m.frustumCulled = false; m.count = 0; m.matrixAutoUpdate = false;
      this.scene.add(m); return m;
    });
    this.src = [];
    const add = (get, reach, k) => this.src.push({ C: new Culled(get, [], reach, {}), k });
    for (const m of g.children) {
      const n = m.name.replace('pool:', '');
      if (!m.isInstancedMesh || CAST[n] == null || !m.name.startsWith('pool:')) continue;
      // parts taken away stand no more
      add(() => ({ n: m.count, matrix: m.instanceMatrix.array, attrs: [] }), 0.9, CAST[n]);
      this.src.at(-1).m = m; this.src.at(-1).ver = -1;
    }
    // the canal's stones: a unit box each, its size in an attribute of its own
    const canal = scene.getObjectByName('canal');
    if (canal) {
      const M = new Float32Array(canal.count * 16), s = canal.geometry.attributes.aSize.array;
      for (let i = 0; i < canal.count; i++) { _m.fromArray(canal.instanceMatrix.array, i * 16); _m.scale(_v.set(s[i * 3], s[i * 3 + 1], s[i * 3 + 2])); _m.toArray(M, i * 16); }
      add(() => ({ n: canal.count, matrix: M, attrs: [] }), 0.9, 0);
    }
    return true;
  }

  // something went up or came down on this stretch of ground: the lamps that see it are drawn again, once it stands
  changed(box) {
    if (!this.src) return;
    for (const s of this.src) if (s.m) s.C.stale = true;
    for (const [e, t] of this.of) if (e.pos.x + FAR > box[0] && e.pos.x - FAR < box[2] && e.pos.z + FAR > box[1] && e.pos.z - FAR < box[3]) t.drawn = false;
  }

  // which lamps have a picture: the nearest to the eye, whether lit or not (one lit later must not have to wait)
  choose(lists, eye) {
    this.at.copy(eye);
    const near = [];
    for (const l of lists) for (const e of l) {
      if (!e || e.hide || !e.pos || e.kind === 'window' || e.kind === 'string') continue;
      const d = e.pos.distanceToSquared(eye);
      if (d < AWAY * AWAY) near.push([d, e]);
    }
    near.sort((a, b) => a[0] - b[0]);
    const keep = new Set(near.slice(0, this.cap).map((q) => q[1]));
    let moved = false;
    for (const [e, t] of this.of) if (!keep.has(e)) { this.free.push(t.tile); this.of.delete(e); e.shade = null; moved = true; }
    for (const e of keep) if (!this.of.has(e)) this.of.set(e, { tile: this.free.pop(), drawn: false });
    // shadows are gone, softly, before the first lamp without a picture
    this.reach = near.length > this.cap ? Math.sqrt(near[this.cap][0]) : AWAY;
    this.queue = near.slice(0, this.cap).map((q) => q[1]);
    if (moved) markLampsDirty();
  }

  // a frame's worth: ms to spend, at most
  update(lists, eye, ms = 0.8) {
    if (this.off || !this.src) { U.uShade.value.w = 0; return; }
    let n = 0; for (const l of lists) n += l.length;
    if (n !== this.nl || this.at.distanceToSquared(eye) > 64) { this.nl = n; this.choose(lists, eye); }
    U.uShade.value.w = Math.max(this.reach - 8, 1);
    const t0 = performance.now(); let fresh = 0;
    for (const e of this.queue) {
      const t = this.of.get(e); if (!t || t.drawn) continue;
      this.draw(e, t.tile); t.drawn = true; if (e.shade !== t.tile) { e.shade = t.tile; fresh++; }
      if (performance.now() - t0 > ms) break;
    }
    // (told to the lamps' own list in one go when the nearest are done, or every so often: each telling makes it again)
    this.owed = (this.owed || 0) + fresh;
    if (this.owed && (!fresh || ++this.frame % 12 === 0)) { this.owed = 0; markLampsDirty(); }
  }
  get pending() { let k = 0; for (const e of this.queue) if (!this.of.get(e)?.drawn) k++; return k; }

  draw(e, tile) {
    const p = e.pos, R = FAR, count = this.draws.map(() => 0);
    for (const { C, k } of this.src) {
      if (C.stale) C.sort();
      const mesh = this.draws[k], B = C.box, M = C.matrix;
      for (let c = 0; c < C.nc; c++) {
        const b = c * 6;
        if (B[b] > p.x + R || B[b + 3] < p.x - R || B[b + 2] > p.z + R || B[b + 5] < p.z - R || B[b + 1] > p.y + R || B[b + 4] < p.y - R) continue;
        for (let i = C.start[C.cells[c]], z = C.start[C.cells[c] + 1]; i < z; i++) {
          const o = i * 16, dx = M[o + 12] - p.x, dy = M[o + 13] - p.y, dz = M[o + 14] - p.z;
          const r = R + 0.9 * Math.sqrt(Math.max(M[o] ** 2 + M[o + 1] ** 2 + M[o + 2] ** 2, M[o + 4] ** 2 + M[o + 5] ** 2 + M[o + 6] ** 2, M[o + 8] ** 2 + M[o + 9] ** 2 + M[o + 10] ** 2));
          if (dx * dx + dy * dy + dz * dz > r * r) continue;
          let a = mesh.instanceMatrix;
          if (count[k] >= a.count) { const w = new THREE.InstancedBufferAttribute(new Float32Array(a.count * 32), 16); w.setUsage(THREE.StreamDrawUsage); w.array.set(a.array); a = mesh.instanceMatrix = w; }
          a.array.set(M.subarray(o, o + 16), count[k]++ * 16);
        }
      }
    }
    this.draws.forEach((m, k) => { m.count = count[k]; m.visible = count[k] > 0; const a = m.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, count[k] * 16); a.needsUpdate = true; });
    const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, sm = r.shadowMap.autoUpdate, due = r.shadowMap.needsUpdate, f = this.f;
    const x = (tile % this.cols) * f * 3, y = Math.floor(tile / this.cols) * f * 2;
    r.autoClear = false; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    this.rt.scissor.set(x, y, f * 3, f * 2); this.rt.viewport.set(x, y, f * 3, f * 2);
    r.setRenderTarget(this.rt); r.clear(false, true, false);
    this.eyes.forEach((c, i) => {
      c.position.copy(p); c.lookAt(_v.copy(p).add(c.userData.d)); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert();
      this.rt.viewport.set(x + (i % 3) * f, y + (i > 2 ? f : 0), f, f); this.rt.scissor.copy(this.rt.viewport);
      r.setRenderTarget(this.rt); r.render(this.scene, c);
    });
    r.setRenderTarget(was); r.autoClear = auto; r.shadowMap.autoUpdate = sm; r.shadowMap.needsUpdate = due;
  }
}
