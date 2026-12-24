// Draw only the pieces of the town that can be seen. A pool (town/kit.js) holds every tile row, beam and eave of the
// town in one instanced mesh, and drawn whole it runs its vertex shader for all of them wherever the eye is: standing by
// the water, seven triangles in eight were behind the player or past the edge of the picture. Here the instances are kept
// sorted by ground cell; when the eye has moved or turned enough, the cells in view are copied, in runs, into the
// buffers that are drawn. What the view does not hold but the shadow map does comes after it in the same buffers, so the
// two passes draw the one list to different lengths.
import * as THREE from 'three';

const CELL = 8, NC = 64, ORG = -(CELL * NC) / 2;
const DEG = Math.PI / 180;
const ALOFT = 7; // parts being put up come down from this far above their place (m)

// what can be seen, with room to move before it must be worked out again. Making every list again in one frame sends
// 13 MB to a card that is busy drawing, and the frame waits for it (30 to 50 ms): so the work begins some frames before
// the room runs out and is shared out over them (Lists), each list good for the sight it was made for
class Sight {
  constructor() {
    this.pos = new THREE.Vector3(Infinity, 0, 0);
    this.fwd = new THREE.Vector3(); this.up = new THREE.Vector3();
    this.planes = new Float64Array(20); // left, right, bottom, top, near: inward normal and constant
    this.tx = this.ty = 0; this.m = 0; this.turn = 0;
    this.light = { lx: new THREE.Vector3(), ly: new THREE.Vector3(), k: new THREE.Vector3(), x0: 0, x1: 0, y0: 0, y1: 0 };
  }
  // how much of its room the eye has used up: past 1 the lists made for this sight are no longer good.
  // light: the shadow map's box { k, lx, ly, cx, cy, hw, hh }
  used(camera, light) {
    const e = camera.matrixWorld.elements, p = this.pos, f = this.fwd, u = this.up, L = this.light;
    if (!(this.m > 0)) return Infinity;
    const P = camera.projectionMatrix.elements, tx = 1 / P[0], ty = 1 / P[5], C = 1 - Math.cos(this.turn * 0.9);
    // (an angle goes by the root of what its cosine has lost)
    const ang = (c) => Math.sqrt(Math.max(0, 1 - c) / C);
    const lens = Math.max(tx / this.tx, ty / this.ty), most = lens > 1 ? (lens - 1) / 0.02 : Math.max(1 - tx / this.tx, 1 - ty / this.ty) / 0.2;
    return Math.max(Math.hypot(e[12] - p.x, e[13] - p.y, e[14] - p.z) / this.m, ang(-(e[8] * f.x + e[9] * f.y + e[10] * f.z)), ang(e[4] * u.x + e[5] * u.y + e[6] * u.z), most,
      Math.sqrt(Math.max(0, 1 - light.k.dot(L.k)) / 2e-4), (L.x0 + L.ox - light.cx + light.hw) / L.ox, (light.cx + light.hw - L.x1 + L.ox) / L.ox, (L.y0 + L.oy - light.cy + light.hh) / L.oy, (light.cy + light.hh - L.y1 + L.oy) / L.oy);
  }
  // room to move (m) and to turn (radians)
  look(camera, light, room, turn) {
    const e = camera.matrixWorld.elements, p = this.pos, f = this.fwd, u = this.up, L = this.light;
    const P = camera.projectionMatrix.elements, tx = 1 / P[0], ty = 1 / P[5];
    p.set(e[12], e[13], e[14]); f.set(-e[8], -e[9], -e[10]); u.set(e[4], e[5], e[6]);
    this.tx = tx; this.ty = ty; this.m = room; this.turn = turn;
    // the picture's edges, opened by the angle it may turn
    const ax = Math.min(Math.atan(tx * 1.02) + turn, 1.5), ay = Math.min(Math.atan(ty * 1.02) + turn, 1.5), A = this.planes;
    const side = (i, dx, dy, dz, c, s) => {
      const nx = c * dx + s * f.x, ny = c * dy + s * f.y, nz = c * dz + s * f.z;
      A[i] = nx; A[i + 1] = ny; A[i + 2] = nz; A[i + 3] = this.m - (nx * p.x + ny * p.y + nz * p.z);
    };
    side(0, e[0], e[1], e[2], Math.cos(ax), Math.sin(ax)); side(4, -e[0], -e[1], -e[2], Math.cos(ax), Math.sin(ax));
    side(8, u.x, u.y, u.z, Math.cos(ay), Math.sin(ay)); side(12, -u.x, -u.y, -u.z, Math.cos(ay), Math.sin(ay));
    side(16, 0, 0, 0, 0, 1);
    const ox = light.hw * 0.1 + this.m + 2, oy = light.hh * 0.1 + this.m + 2;
    L.ox = ox; L.oy = oy; L.k.copy(light.k); L.lx.copy(light.lx); L.ly.copy(light.ly);
    L.x0 = light.cx - light.hw - ox; L.x1 = light.cx + light.hw + ox; L.y0 = light.cy - light.hh - oy; L.y1 = light.cy + light.hh + oy;
  }
  // a box by its centre and half size: 1 seen, 2 only its shadow can be, 0 neither
  of(cx, cy, cz, hx, hy, hz, casts) {
    const A = this.planes;
    let seen = true;
    for (let i = 0; i < 20; i += 4) if (A[i] * cx + A[i + 1] * cy + A[i + 2] * cz + A[i + 3] + Math.abs(A[i]) * hx + Math.abs(A[i + 1]) * hy + Math.abs(A[i + 2]) * hz < 0) { seen = false; break; }
    if (seen) return 1;
    if (!casts) return 0;
    const L = this.light, x = L.lx, y = L.ly;
    const a = cx * x.x + cy * x.y + cz * x.z, ra = Math.abs(x.x) * hx + Math.abs(x.y) * hy + Math.abs(x.z) * hz;
    if (a + ra < L.x0 || a - ra > L.x1) return 0;
    const b = cx * y.x + cy * y.y + cz * y.z, rb = Math.abs(y.x) * hx + Math.abs(y.y) * hy + Math.abs(y.z) * hz;
    return b + rb < L.y0 || b - rb > L.y1 ? 0 : 2;
  }
}

// a geometry's shape with instance attributes of its own
export function share(g, own) {
  const o = new THREE.BufferGeometry();
  o.setIndex(g.index);
  for (const k in g.attributes) if (!own[k]) o.setAttribute(k, g.attributes[k]);
  for (const k in own) o.setAttribute(k, own[k]);
  for (const q of g.groups) o.addGroup(q.start, q.count, q.materialIndex);
  o.boundingSphere = g.boundingSphere;
  return o;
}

// One pool's instances, sorted, and the meshes that draw them. src() gives { n, matrix, attrs: { name: array of 4 } }.
// draws: { mesh, from, to } draws what may lie between those distances from the eye (functions, or null)
export class Culled {
  constructor(src, names, radius, { casts, mirrored }) {
    this.src = src; this.names = names; this.radius = radius; this.casts = casts; this.mirrored = mirrored;
    this.draws = []; this.stale = true; this.n = 0;
    this.cellOf = new Uint16Array(0); this.start = new Uint32Array(NC * NC + 1);
    this.cells = new Uint16Array(0); this.box = new Float32Array(0); this.nc = 0;
  }
  // a mesh that draws from the sorted list, and its own buffers
  draw(mesh, cap, from = null, to = null) {
    const own = { matrix: mesh.instanceMatrix };
    for (const k of this.names) own[k] = mesh.geometry.attributes[k];
    const d = { mesh, own, cap, from, to, seen: 0, all: 0 };
    mesh.count = 0; mesh.frustumCulled = false;
    if (mesh.castShadow) { mesh.onBeforeShadow = () => { mesh.count = d.all; }; mesh.onAfterShadow = () => { mesh.count = d.seen; }; }
    this.draws.push(d);
    return mesh;
  }
  // instances it sends, all its draws together
  get size() { let n = 0; for (const d of this.draws) if (!d.off) n += d.all; return n; }
  sort() {
    const { n, matrix: M, attrs } = this.src();
    this.stale = false; this.n = n;
    if (this.cellOf.length < n) {
      const c = Math.ceil(n * 1.3) + 64;
      this.cellOf = new Uint16Array(c); this.matrix = new Float32Array(c * 16); this.attrs = this.names.map(() => new Float32Array(c * 4));
    }
    const { cellOf, start } = this, GONE = 65535;
    start.fill(0);
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      if (M[o + 15] === 0) { cellOf[i] = GONE; continue; } // a slot given up
      const x = Math.min(NC - 1, Math.max(0, Math.floor((M[o + 12] - ORG) / CELL))), z = Math.min(NC - 1, Math.max(0, Math.floor((M[o + 14] - ORG) / CELL)));
      start[(cellOf[i] = z * NC + x) + 1]++;
    }
    let nc = 0;
    for (let c = 0; c < NC * NC; c++) if (start[c + 1]) nc++;
    if (this.cells.length < nc) { this.cells = new Uint16Array(nc + 64); this.box = new Float32Array((nc + 64) * 6); }
    this.nc = nc;
    const at = new Map();
    for (let c = 0, k = 0; c < NC * NC; c++) {
      if (start[c + 1]) { this.cells[k] = c; at.set(c, k); this.box.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], k * 6); k++; }
      start[c + 1] += start[c];
    }
    const put = start.slice(), B = this.box, m = this.matrix;
    for (let i = 0; i < n; i++) {
      const c = cellOf[i];
      if (c === GONE) continue;
      const o = i * 16, j = put[c]++, q = j * 16;
      for (let k = 0; k < 16; k++) m[q + k] = M[o + k];
      for (let a = 0; a < attrs.length; a++) { const s = attrs[a], d = this.attrs[a]; d[j * 4] = s[i * 4]; d[j * 4 + 1] = s[i * 4 + 1]; d[j * 4 + 2] = s[i * 4 + 2]; d[j * 4 + 3] = s[i * 4 + 3]; }
      // how far it can reach: the three axes of its unit shape, whichever way it turns
      const r = this.radius * Math.sqrt(Math.max(M[o] ** 2 + M[o + 1] ** 2 + M[o + 2] ** 2, M[o + 4] ** 2 + M[o + 5] ** 2 + M[o + 6] ** 2, M[o + 8] ** 2 + M[o + 9] ** 2 + M[o + 10] ** 2)) + 0.3;
      const b = at.get(c) * 6;
      for (let k = 0; k < 3; k++) { const v = M[o + 12 + k]; if (v - r < B[b + k]) B[b + k] = v - r; if (v + r > B[b + 3 + k]) B[b + 3 + k] = v + r; }
    }
  }
  fill(sight) {
    if (this.stale) this.sort();
    const { cells, box: B, start, nc, casts } = this, p = sight.pos, m = sight.m;
    const cls = (this.cls && this.cls.length >= nc) ? this.cls : (this.cls = new Uint8Array(nc + 64)), dMin = (this.dMin && this.dMin.length >= nc) ? this.dMin : (this.dMin = new Float32Array(nc + 64)), dMax = (this.dMax && this.dMax.length >= nc) ? this.dMax : (this.dMax = new Float32Array(nc + 64));
    for (let k = 0; k < nc; k++) {
      const b = k * 6;
      let y0 = B[b + 1] - 1, y1 = B[b + 4] + ALOFT;
      const cx = (B[b] + B[b + 3]) / 2, cz = (B[b + 2] + B[b + 5]) / 2, hx = (B[b + 3] - B[b]) / 2, hz = (B[b + 5] - B[b + 2]) / 2;
      const ax = Math.abs(p.x - cx), az = Math.abs(p.z - cz), gx = Math.max(0, ax - hx), gz = Math.max(0, az - hz), gy = Math.max(0, B[b + 1] - p.y, p.y - B[b + 4]);
      dMin[k] = Math.sqrt(gx * gx + gy * gy + gz * gz) - m;
      dMax[k] = Math.sqrt((ax + hx) ** 2 + (az + hz) ** 2 + Math.max(Math.abs(p.y - B[b + 1]), Math.abs(p.y - B[b + 4])) ** 2) + m;
      // the canal's mirror sees the town upside down from under the water: the same as this eye seeing it stand on its head
      if (this.mirrored) { y1 = Math.max(y1, -y0); y0 = -y1; }
      cls[k] = sight.of(cx, (y0 + y1) / 2, cz, hx, (y1 - y0) / 2, hz, casts);
    }
    if (this.close) this.closeAt.x = Infinity; // (its cells in view have changed)
    for (const d of this.draws) {
      if (d.off || d === this.close) continue;
      const from = d.from ? d.from() : -Infinity, to = d.to ? d.to() : Infinity, cast = d.mesh.castShadow;
      // counted first, so that the buffers hold it
      let need = 0;
      for (let k = 0; k < nc; k++) if (cls[k] && (cls[k] === 1 || cast) && dMin[k] <= to && dMax[k] >= from) need += start[cells[k] + 1] - start[cells[k]];
      if (need > d.cap) this.widen(d, Math.ceil(need * 1.25) + 64);
      let at = 0;
      const bufs = [[d.own.matrix, this.matrix, 16], ...this.names.map((q, i) => [d.own[q], this.attrs[i], 4])];
      for (let pass = 1; pass <= (cast ? 2 : 1); pass++) {
        let a = -1, b = -1;
        const flush = () => { if (a >= 0) { for (const [dst, s, w] of bufs) dst.array.set(s.subarray(a * w, b * w), at * w); at += b - a; } };
        for (let k = 0; k < nc; k++) {
          if (cls[k] !== pass || dMin[k] > to || dMax[k] < from) continue;
          const s = start[cells[k]], e = start[cells[k] + 1];
          if (s === b) b = e; else { flush(); a = s; b = e; }
        }
        flush();
        if (pass === 1) d.seen = at;
      }
      d.all = at;
      d.mesh.count = d.seen;
      if (at) for (const [dst, , w] of bufs) { dst.clearUpdateRanges(); dst.addUpdateRange(0, at * w); dst.needsUpdate = true; }
    }
  }
  // The detailed doubles close to the eye (Pool.near) have a list of their own: they are few and each is heavy, so they
  // are picked one by one, no further out than they are drawn, and again whenever the eye has gone a step. Taken by the
  // cell and with the room of the others they were three million triangles a frame, nine in ten of them folded away
  near(d) { this.close = d; this.closeAt = new THREE.Vector3(Infinity, 0, 0); }
  closeUp(x, y, z) {
    const d = this.close, STEP = 1.2, p = this.closeAt;
    if (d.off || Math.hypot(x - p.x, y - p.y, z - p.z) < STEP) return;
    p.set(x, y, z);
    const { cells, box: B, start, nc, cls, matrix: M } = this, R = d.to() + STEP, R2 = R * R, { array: dst } = d.own.matrix, to = this.names.map((q) => d.own[q].array);
    let at = 0;
    for (let k = 0; k < nc; k++) {
      if (cls[k] !== 1) continue;
      const b = k * 6, gx = Math.max(0, B[b] - x, x - B[b + 3]), gy = Math.max(0, B[b + 1] - y, y - B[b + 4]), gz = Math.max(0, B[b + 2] - z, z - B[b + 5]);
      if (gx * gx + gy * gy + gz * gz > R2) continue;
      for (let i = start[cells[k]], e = start[cells[k] + 1]; i < e && at < d.cap; i++) {
        const o = i * 16, dx = M[o + 12] - x, dy = M[o + 13] - y, dz = M[o + 14] - z;
        if (dx * dx + dy * dy + dz * dz > R2) continue;
        for (let j = 0; j < 16; j++) dst[at * 16 + j] = M[o + j];
        for (let a = 0; a < to.length; a++) for (let j = 0; j < 4; j++) to[a][at * 4 + j] = this.attrs[a][i * 4 + j];
        at++;
      }
    }
    d.mesh.count = d.seen = d.all = at;
    if (at) for (const [a, w] of [[d.own.matrix, 16], ...this.names.map((q) => [d.own[q], 4])]) { a.clearUpdateRanges(); a.addUpdateRange(0, at * w); a.needsUpdate = true; }
  }
  widen(d, cap) {
    const fresh = (w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * w), w); a.setUsage(THREE.DynamicDrawUsage); return a; };
    d.mesh.instanceMatrix = d.own.matrix = fresh(16);
    for (const k of this.names) { const a = d.own[k] = fresh(4); d.mesh.geometry.setAttribute(k, a); d.twin?.setAttribute(k, a); }
    // (the old buffers are not given back: disposing of the geometry would take the shape it shares with others too)
    d.cap = cap;
  }
}

// the lists of all the pools, kept good for the eye a few at a time. An eye that travels gets more room, so that a set of
// lists lasts it a dozen frames at any speed; the next set is begun while the frames left still cover the making of it
const FRAMES = 5, LAST = 14;
export class Lists {
  constructor(all) {
    this.all = all; this.now = new Sight(); this.was = new Sight(); this.due = []; this.each = 0;
    this.u = 0; this.rate = 0; this.pace = 0; this.spin = 0; this.at = new THREE.Vector3(Infinity, 0, 0); this.to = new THREE.Vector3();
  }
  // before a frame is drawn
  see(camera, dist, light) {
    this.look(camera, dist, light);
    const e = camera.matrixWorld.elements;
    for (const c of this.all) if (c.close) c.closeUp(e[12], e[13], e[14]);
  }
  look(camera, dist, light) {
    const { all, due, at, to } = this, e = camera.matrixWorld.elements;
    // how far the eye goes and turns in a frame, the last few frames' most
    const step = Math.hypot(e[12] - at.x, e[13] - at.y, e[14] - at.z), bend = Math.acos(Math.min(1, -(e[8] * to.x + e[9] * to.y + e[10] * to.z)));
    this.pace = step < 6 ? Math.max(step, this.pace * 0.9) : 0; this.spin = step < 6 ? Math.max(bend, this.spin * 0.9) : 0;
    at.set(e[12], e[13], e[14]); to.set(-e[8], -e[9], -e[10]);
    const look = (s) => s.look(camera, light, THREE.MathUtils.clamp(Math.max(3.5, dist * 0.06) + this.pace * LAST, 3.5, 12), THREE.MathUtils.clamp(4 * DEG + this.spin * LAST, 5 * DEG, 11 * DEG));
    const u = this.now.used(camera, light);
    this.rate = Math.max(u - this.u, this.rate * 0.8, 0); this.u = u;
    if (!(u <= 1)) { look(this.now); this.u = this.rate = 0; due.length = 0; for (const c of all) c.fill(this.now); return; }
    // what still stands on the sight before must hold for that one
    if (due.length && !(this.was.used(camera, light) <= 1)) { for (const c of due) c.fill(this.now); due.length = 0; }
    if (!due.length && u + this.rate * (FRAMES + 2) > 0.9) {
      [this.was, this.now] = [this.now, this.was];
      look(this.now); this.u = this.rate = 0;
      let sum = 0;
      for (const c of all) { due.push(c); sum += c.size; }
      this.each = sum / FRAMES;
      // the heaviest first: they fill a frame each, and the small ones share what is left
      due.sort((a, b) => b.size - a.size);
    }
    for (let done = 0; due.length && (!done || done + due[0].size <= this.each); ) { const c = due.shift(); c.fill(this.now); done += c.size; }
    for (const c of all) if (c.stale) { c.fill(this.now); const k = due.indexOf(c); if (k >= 0) due.splice(k, 1); }
  }
}
