// The light grid behind lrLamps (engine/glsl.js): every static lamp in town binned into 2 m cells by its reach, written
// with the lamp data into one half-float texture; rebuilt only when the lit set changes (a building finishes, a room's
// lamp goes out, an entry is added, hidden or removed). Moving lamps go to a short uniform list each frame.
import * as THREE from 'three';
import { U, LAMP_TEX, lampState } from './uniforms.js';
import { UNIFORMS_GLSL, LAMPS_GLSL } from './glsl.js';

// per kind: hue, intensity (irradiance at 1 m, in the scene's linear units), reach (m), source size (m), shader code
// (< 1 a flickering flame: the fraction is its phase; 2 a steady lamp; 4 + azimuth/2pi a window lighting only out of
// its facade; the shader takes the source size from the kind)
const LAMP_KINDS = {
  lantern: { col: [1.0, 0.36, 0.12], I: 8.0, R: 5.5, s: 0.3, code: 0 },
  lamp: { col: [1.0, 0.64, 0.34], I: 9.0, R: 6.5, s: 0.3, code: 2 },
  window: { col: [1.0, 0.6, 0.28], I: 5.0, R: 4.6, s: 0.5, code: 4 },
  // one of the small lanterns of a festival string: dimmer and shorter-reaching, so a string reads as a ribbon of
  // light along the eaves rather than each lantern a lamp
  string: { col: [1.0, 0.34, 0.1], I: 3.2, R: 3.4, s: 0.2, code: 0 },
  // a firework's burst (moving list only): col is its colour times brightness, r its reach (default 90 m); lit
  // everywhere in reach without the cells' masks, at most WIDE at once
  burst: { col: [1.0, 0.8, 0.6], I: 1400, R: 90, s: 3, code: 2 },
};
const WIDE = 3;
const LEGACY_COL = [1.0, 0.42, 0.16];

// the share of a room's lamp still lit at this hour; the same ramp as the lattice shader (town/town.js lampLit)
function lit(e, hours) {
  if (e.off == null) return 1;
  const hs = (((hours + 2) % 24) + 24) % 24;
  const ss = (a, x) => { const k = Math.min(Math.max((x - a) / 0.06, 0), 1); return k * k * (3 - 2 * k); };
  return 1 - ss(e.off, hs) * (1 - ss(e.on, hs));
}

const toHalf = THREE.DataUtils.toHalfFloat;

export class LampField {
  constructor() {
    const { W, ROWS, NC } = LAMP_TEX;
    this.data = new Uint16Array(W * ROWS * 4);
    const tex = new THREE.DataTexture(this.data, W, ROWS, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.texture = tex;
    U.tLamps.value = tex;
    this.counts = new Int32Array(NC * NC);
    this.offs = new Int32Array(NC * NC + 1);
    this.fill = new Int32Array(NC * NC);
    this.cand = new Int32Array(1 << 17);
    // the lit lamps, resolved: x y z R | r g b code | nx ny nz s2 | score weight
    this.cap = 4096;
    this.L = new Float32Array(this.cap * 13);
    this.shade = new Int16Array(this.cap); // its place among the pictures of shadows, or -1 (engine/lamp-shadows.js)
    this.n = 0;
    this.key = '';
    this.litQ = new Map();
    this.nextT = Infinity; this.pastT = -Infinity; // when the next lamp catches, and when the last one did
    this.entries = 0;
    this.rebuilds = 0;
    this.lastMs = 0;
    this.version = -1;
    this.lens = [];
    this._dyn = [];
    this.touched = [];
    this.mask = new Uint16Array(LAMP_TEX.NC * LAMP_TEX.NC);
    this.rowsDirty = new Uint8Array(LAMP_TEX.HR);
    this.full = false;
    this.job = null;
    this.budget = 1.2;
  }

  // the static lists, the build clock and the hour: rebuilds when the lit set has changed since the last call. After
  // the first build (whole, behind the loader) a rebuild runs in slices of about a millisecond a frame into a second
  // buffer, and the texture swaps when it is done: a festival's few hundred lamps arrive a few frames late, never as a
  // hitch. Changes made while a build runs are picked up by the next one.
  sync(lists, now, hours) {
    // A/B switch for profiling: the grid reads as empty
    U.uLampGrid.value.w = this.disabled || this.noStatic ? 0 : LAMP_TEX.NC;
    if (this.job) { this.step(this.budget); return; }
    let dirty = lampState.version !== this.version || now >= this.nextT || now < this.pastT;
    for (let i = 0; i < lists.length; i++) if (this.lens[i] !== lists[i].length) dirty = true;
    if (!dirty) {
      // rooms going dark late at night (and the few lit again before dawn), in eighths of their ramp
      for (const [e, q] of this.litQ) if (Math.round(lit(e, hours) * 8) !== q) { dirty = true; break; }
    }
    if (!dirty) return;
    this.job = this.build(lists, now, hours);
    this.step(this.rebuilds === 0 ? Infinity : this.budget);
  }

  step(budget) {
    const t0 = performance.now();
    while (this.job) {
      if (this.job.next().done) this.job = null;
      else if (performance.now() - t0 > budget) break;
    }
    this.lastMs += performance.now() - t0;
  }

  // whole, in one call
  rebuild(lists, now, hours) {
    this.job = this.build(lists, now, hours);
    this.step(Infinity);
  }

  *build(lists, now, hours) {
    this.lastMs = 0;
    this.version = lampState.version;
    this.lens = lists.map((l) => l.length);
    this.litQ.clear();
    let nextT = Infinity, pastT = -Infinity, n = 0;
    const L = this.L;
    for (const list of lists) for (const e of list) {
      if (!e || e.hide || !e.pos) continue;
      // built, and lit by the player (e.wake: engine/lit-map.js)
      const t = Math.max(e.t ?? -1e9, e.wake ?? -1e9);
      if (t > now) { nextT = Math.min(nextT, t); continue; }
      if (t > pastT) pastT = t;
      let k = 1;
      if (e.off != null) {
        k = lit(e, hours);
        this.litQ.set(e, Math.round(k * 8));
        k = Math.round(k * 8) / 8;
        if (k <= 0) continue;
      }
      const K = LAMP_KINDS[e.kind] || LAMP_KINDS.lantern;
      if (n >= this.cap) break;
      const power = (e.power ?? 1) * k;
      let cr = K.col[0], cg = K.col[1], cb = K.col[2];
      // windows carry their room's own hue; the old lantern colour from before the kinds is not a hue
      if (e.col && e.kind !== 'lantern' && !(e.col.x === LEGACY_COL[0] && e.col.y === LEGACY_COL[1] && e.col.z === LEGACY_COL[2])) {
        const m = Math.max(e.col.x, e.col.y, e.col.z, 1e-6);
        cr = e.col.x / m; cg = e.col.y / m; cb = e.col.z / m;
      }
      const I = K.I * power, R = K.R * Math.sqrt(Math.max(power, 0.05));
      const o = n * 13;
      L[o] = e.pos.x; L[o + 1] = e.pos.y; L[o + 2] = e.pos.z; L[o + 3] = R;
      L[o + 4] = cr * I; L[o + 5] = cg * I; L[o + 6] = cb * I;
      if (K.code === 0) {
        const h = Math.sin(e.pos.x * 12.9898 + e.pos.z * 78.233 + e.pos.y * 37.719) * 43758.5453;
        L[o + 7] = (h - Math.floor(h)) * 0.99;
      } else L[o + 7] = K.code;
      if (K.code === 4) {
        let nx = e.n?.x ?? 0, nz = e.n?.z ?? 1;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        const az = Math.atan2(nx, nz) / (2 * Math.PI);
        L[o + 7] = 4 + (az - Math.floor(az)) * 0.999;
        L[o + 8] = nx; L[o + 9] = 0; L[o + 10] = nz;
      } else { L[o + 8] = 0; L[o + 9] = 0; L[o + 10] = 0; }
      this.shade[n] = K.code !== 4 && e.shade != null ? 8 + e.shade + (K.code === 2 ? 1000 : 0) : -1;
      L[o + 11] = K.s * K.s;
      L[o + 12] = I * (cr * 0.3 + cg * 0.59 + cb * 0.11);
      n++;
    }
    this.n = n;
    this.nextT = nextT; this.pastT = pastT;
    yield;

    const { NC, CELL, W, HR, ROWS, CAP } = LAMP_TEX;
    const half = NC * CELL / 2;
    const counts = this.counts, offs = this.offs, fill = this.fill;
    counts.fill(0);
    // each lamp into every cell whose square its reach touches
    const each = (fn) => {
      for (let i = 0; i < n; i++) {
        const o = i * 13, x = L[o] + half, z = L[o + 2] + half, R = L[o + 3];
        const i0 = Math.max(0, Math.floor((x - R) / CELL)), i1 = Math.min(NC - 1, Math.floor((x + R) / CELL));
        const j0 = Math.max(0, Math.floor((z - R) / CELL)), j1 = Math.min(NC - 1, Math.floor((z + R) / CELL));
        for (let j = j0; j <= j1; j++) {
          const dz = Math.max(j * CELL - z, 0, z - (j + 1) * CELL);
          for (let ii = i0; ii <= i1; ii++) {
            const dx = Math.max(ii * CELL - x, 0, x - (ii + 1) * CELL);
            if (dx * dx + dz * dz < R * R) fn(j * NC + ii, i);
          }
        }
      }
    };
    each((c) => counts[c]++);
    let total = 0;
    for (let c = 0; c < NC * NC; c++) { offs[c] = total; total += counts[c]; }
    offs[NC * NC] = total;
    if (total > this.cand.length) this.cand = new Int32Array(total * 1.5);
    const cand = this.cand;
    fill.set(offs.subarray(0, NC * NC));
    each((c, i) => { cand[fill[c]++] = i; });
    yield;

    // the first build writes straight into the live texture; later ones into the spare, swapped in when complete
    const data = this.rebuilds === 0 ? this.data : (this.back ||= new Uint16Array(this.data.length));
    data.fill(0);
    const cap = (ROWS - HR) * 1024;
    let e = 0, dropped = 0;
    // what a lamp gives a cell: its irradiance at the cell's centre at foot height and at an upper floor's, the
    // window's lobe included; a cell keeps the CAP that give most, strongest first (the shader reads only the first
    // four in the mirror and far off)
    let cx = 0, cz = 0;
    const at = (o, dx, dz, R2, y) => {
      const dy = L[o + 1] - y, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= R2) return 0;
      const x = d2 / R2, w = (1 - x * x) * (1 - x * x);
      const lobe = L[o + 7] > 3.5 ? Math.max(0.05, -(L[o + 8] * dx + L[o + 10] * dz) / Math.sqrt(d2 + 1e-6)) : 1;
      return L[o + 12] * w * lobe / (d2 + L[o + 11]);
    };
    const score = (i) => {
      const o = i * 13, dx = L[o] - cx, dz = L[o + 2] - cz, R2 = L[o + 3] * L[o + 3];
      return Math.max(at(o, dx, dz, R2, 1.5), at(o, dx, dz, R2, 4.5));
    };
    let sc = this._sc || (this._sc = new Float32Array(256));
    for (let c = 0; c < NC * NC; c++) {
      if ((c & 4095) === 4095) yield;
      let a = offs[c], b = offs[c + 1];
      if (a === b) continue;
      cx = (c % NC + 0.5) * CELL - half; cz = (Math.floor(c / NC) + 0.5) * CELL - half;
      const m = b - a;
      if (m > 1) {
        if (m > sc.length) sc = this._sc = new Float32Array(m * 2);
        for (let q = 0; q < m; q++) sc[q] = score(cand[a + q]);
        // the CAP strongest to the front, in order
        const k = Math.min(CAP, m);
        for (let q = 0; q < k; q++) {
          let best = q;
          for (let r = q + 1; r < m; r++) if (sc[r] > sc[best]) best = r;
          if (best !== q) {
            const ts = sc[q]; sc[q] = sc[best]; sc[best] = ts;
            const tc = cand[a + q]; cand[a + q] = cand[a + best]; cand[a + best] = tc;
          }
        }
        if (m > CAP) { dropped += m - CAP; b = a + CAP; }
      }
      if (e + (b - a) > cap) { dropped += b - a; continue; }
      let top = -1e3;
      for (let q = a; q < b; q++) top = Math.max(top, L[cand[q] * 13 + 1]);
      const hp = c * 4;
      data[hp] = toHalf((e >> 10) * 16 + (b - a)); data[hp + 1] = toHalf(e & 1023); data[hp + 2] = toHalf(top);
      for (let q = a; q < b; q++, e++) {
        const o = cand[q] * 13;
        const p = ((HR + (e >> 10)) * W + (e & 1023) * 2) * 4;
        data[p] = toHalf(L[o] - cx); data[p + 1] = toHalf(L[o + 1]); data[p + 2] = toHalf(L[o + 2] - cz); data[p + 3] = toHalf(L[o + 3]);
        data[p + 4] = toHalf(L[o + 4]); data[p + 5] = toHalf(L[o + 5]); data[p + 6] = toHalf(L[o + 6]); data[p + 7] = toHalf(this.shade[cand[q]] > 0 ? this.shade[cand[q]] : L[o + 7]);
      }
    }
    this.entries = e;
    this.dropped = dropped;
    if (data !== this.data) {
      this.back = this.data;
      this.data = data;
      this.texture.image.data = data;
    }
    // the moving lamps' masks start again from nothing: dynamic() writes them, and the whole texture uploads
    this.touched.length = 0;
    this.texture.clearUpdateRanges();
    this.full = true;
    this.texture.needsUpdate = true;
    this.rebuilds++;
  }

  // moving lamps ({ pos, col, r, kind? }) from every list: the nearest to the focus into the uniform list, and each
  // into the mask of every cell its reach touches (only the header rows that changed upload)
  dynamic(lists, focus) {
    // sixteen flames' flicker, shared by every lantern of the same phase
    const t = performance.now() / 1000, F = U.uFlick.value;
    for (let i = 0; i < 16; i++) { const ph = (i + 0.5) / 16; F[i] = 0.9 + 0.1 * Math.sin(t * 2.3 + ph * 61) * Math.sin(t * 3.7 + ph * 23); }
    const P = U.uDynPos.value, C = U.uDynCol.value, D = LAMP_TEX.DYN;
    const sel = this._dyn;
    sel.length = 0;
    let wide = 0;
    for (const list of lists) if (list) for (const l of list) if (l && l.pos) { sel.push(l); if (l.kind === 'burst') wide++; }
    // bursts first (the brightest of them when there are too many), then the lamps nearest the focus
    if (sel.length > D || wide) {
      const key = (l) => (l.kind === 'burst' ? -1e9 * (l.col ? l.col.x + l.col.y + l.col.z : 1) : l.pos.distanceToSquared(focus));
      sel.sort((a, b) => key(a) - key(b));
    }
    if (this.disabled || this.noDyn) sel.length = 0;
    const { NC, CELL, W } = LAMP_TEX;
    const half = NC * CELL / 2, mask = this.mask, data = this.data, rows = this.rowsDirty;
    const prev = this.touched, cur = this._cur || (this._cur = []);
    cur.length = 0;
    let all = 0, nw = 0;
    for (let i = 0; i < D; i++) {
      const l = sel[i];
      if (!l) { P[i].set(0, -999, 0, 0); C[i].set(0, 0, 0, 0); continue; }
      if (l.kind === 'burst') {
        if (nw >= WIDE) { P[i].set(0, -999, 0, 0); C[i].set(0, 0, 0, 0); continue; }
        const K = LAMP_KINDS.burst, c = l.col || { x: K.col[0], y: K.col[1], z: K.col[2] };
        P[i].set(l.pos.x, l.pos.y, l.pos.z, l.r ?? K.R);
        C[i].set(c.x * K.I, c.y * K.I, c.z * K.I, K.code);
        all |= 1 << i;
        nw++;
        continue;
      }
      const K = LAMP_KINDS[l.kind];
      // col is colour times brightness (about 1 for a paper lantern), r the reach of the old loop
      const R = K && !l.r ? K.R : (l.r ?? 2.5) * 2.2;
      P[i].set(l.pos.x, l.pos.y, l.pos.z, R);
      if (l.col) C[i].set(l.col.x * 6, l.col.y * 6, l.col.z * 6, 0);
      else C[i].set(K.col[0] * K.I, K.col[1] * K.I, K.col[2] * K.I, 0);
      const h = Math.sin(i * 17.31 + 3.7) * 43758.5453;
      C[i].w = K && K.code !== 0 ? K.code : (h - Math.floor(h)) * 0.99;
      const x = l.pos.x + half, z = l.pos.z + half;
      const i0 = Math.max(0, Math.floor((x - R) / CELL)), i1 = Math.min(NC - 1, Math.floor((x + R) / CELL));
      const j0 = Math.max(0, Math.floor((z - R) / CELL)), j1 = Math.min(NC - 1, Math.floor((z + R) / CELL));
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const c = j * NC + ii;
        if (mask[c] === 0) cur.push(c);
        mask[c] |= 1 << i;
      }
    }
    U.uDynAll.value = all;
    // cells no longer reached go back to 0, the reached ones take their new mask; only changed header rows upload
    const put = (c, v) => { const hp = c * 4 + 3, hv = toHalf(v); if (data[hp] !== hv) { data[hp] = hv; rows[(c / W) | 0] = 1; } };
    for (const c of prev) if (mask[c] === 0) put(c, 0);
    for (const c of cur) put(c, mask[c]);
    for (const c of cur) mask[c] = 0;
    this.touched = cur;
    this._cur = prev;
    if (this.full) { this.full = false; rows.fill(0); return; }
    let any = false;
    for (let r = 0; r < rows.length; r++) if (rows[r]) { this.texture.addUpdateRange(r * W * 4, W * 4); rows[r] = 0; any = true; }
    if (any) this.texture.needsUpdate = true;
  }
}

// The lamps' glow in the night air: for each lit lamp, the light it scatters toward the eye along every view ray
// through its neighbourhood, integrated in closed form (a point source in uniform haze) and cut where the ray meets the
// scene, so a wall in front of a lantern hides its glow and the canal behind one shows it. Drawn with the effects,
// after the water, on a quad facing the camera.
const GLOW_MAX = 2048;
// windows give none: their light leaves through paper and lattice, too soft to show in the air
const GLOW_KIND = { 0: [2.4, 1.0], 2: [2.8, 0.8], 4: [0, 0] }; // code: glow radius (m), strength

export class LampGlow {
  constructor(field) {
    this.field = field;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(GLOW_MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.iCol = new THREE.InstancedBufferAttribute(new Float32Array(GLOW_MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.iPos);
    geo.setAttribute('iCol', this.iCol);
    geo.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: { ...U, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.1, 1000) }, uGlow: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 iPos, iCol;
        varying vec4 vP, vC;
        varying vec3 vW;
        void main(){
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 toCam = cameraPosition - iPos.xyz;
          float d = length(toCam);
          // pulled toward the eye so the wall a lantern hangs on does not cut the quad; grown to still cover the sphere
          float pull = clamp(d - 0.5, 0.0, iPos.w);
          float grow = d / max(d - pull, 0.5);
          vec3 w = iPos.xyz + toCam / max(d, 1e-3) * pull + (right * position.x + up * position.y) * iPos.w * grow;
          vP = iPos; vC = iCol; vW = w;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        ${UNIFORMS_GLSL}
        ${LAMPS_GLSL}
        uniform sampler2D tDepth;
        uniform vec2 uRes, uNF;
        uniform float uGlow;
        varying vec4 vP, vC;
        varying vec3 vW;
        void main(){
          vec3 rd = normalize(vW - cameraPosition);
          vec3 oc = vP.xyz - cameraPosition;
          float t0 = dot(oc, rd);
          float h2 = max(dot(oc, oc) - t0 * t0, 0.0);
          float Rg = vP.w;
          float win = 1.0 - h2 / (Rg * Rg);
          if (win <= 0.0) discard;
          float d = texture2D(tDepth, gl_FragCoord.xy / uRes).x;
          float vz = uNF.x * uNF.y / ((uNF.y - uNF.x) * d - uNF.y);
          vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          float tmax = d >= 0.99999 ? 1e5 : -vz / max(dot(rd, fwd), 1e-3);
          float lo = max(t0 - Rg, 0.0), hi = min(t0 + Rg, tmax);
          if (hi <= lo) discard;
          // the integral of 1 / (distance^2 + size^2) along the ray between lo and hi
          float a = sqrt(h2 + 0.09);
          float I = (atan((hi - t0) / a) - atan((lo - t0) / a)) / a;
          // a surface standing well in front of the lamp shadows the air around it
          float vis = smoothstep(t0 - 1.5, t0 - 0.2, tmax);
          vec3 c = vC.rgb * (vC.w < 1.0 ? lrFlicker(vC.w) : 1.0);
          gl_FragColor = vec4(c * (I * win * win * vis * uGlow), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.frustumCulled = false;
    mesh.name = 'lampGlow';
    mesh.renderOrder = 10;
    this.mesh = mesh;
    this.geo = geo;
    this.rebuilds = -1;
    this.nStatic = 0;
    this.enabled = true;
  }

  // haze: how thick the night air is (scales the scattered light)
  update(haze) {
    const f = this.field, on = U.uLampOn.value;
    this.material.uniforms.uGlow.value = 0.0005 * haze * on;
    if (on <= 0.01 || !this.enabled || f.disabled) { this.geo.instanceCount = 0; return; }
    const P = this.iPos.array, C = this.iCol.array;
    if (this.rebuilds !== f.rebuilds) {
      this.rebuilds = f.rebuilds;
      const L = f.L;
      let k = 0;
      for (let i = 0; i < f.n && k < GLOW_MAX - LAMP_TEX.DYN; i++) {
        const o = i * 13, code = L[o + 7];
        const g = GLOW_KIND[code < 1 ? 0 : code < 3.5 ? 2 : 4];
        if (g[1] <= 0) continue;
        // a small lantern (shorter reach than the kind's) glows in a smaller sphere
        const rg = code < 1 ? g[0] * Math.min(Math.max(L[o + 3] / LAMP_KINDS.lantern.R, 0.5), 1.3) : g[0];
        P.set([L[o], L[o + 1], L[o + 2], rg], k * 4);
        C.set([L[o + 4] * g[1], L[o + 5] * g[1], L[o + 6] * g[1], code < 1 ? code : 2], k * 4);
        k++;
      }
      this.nStatic = k;
      this.iPos.clearUpdateRanges(); this.iCol.clearUpdateRanges();
      this.iPos.needsUpdate = this.iCol.needsUpdate = true;
    } else {
      this.iPos.clearUpdateRanges(); this.iCol.clearUpdateRanges();
      this.iPos.addUpdateRange(this.nStatic * 4, LAMP_TEX.DYN * 4);
      this.iCol.addUpdateRange(this.nStatic * 4, LAMP_TEX.DYN * 4);
      this.iPos.needsUpdate = this.iCol.needsUpdate = true;
    }
    // the moving lamps after the static ones, every frame
    const DP = U.uDynPos.value, DC = U.uDynCol.value;
    let k = this.nStatic;
    for (let i = 0; i < LAMP_TEX.DYN; i++) {
      const p = DP[i], c = DC[i];
      // a burst high in the sky gives no glow of its own here: the firework draws its own
      if (p.w <= 0 || p.w > 20) { P.set([0, -999, 0, 0.01], k * 4); C.set([0, 0, 0, 2], k * 4); }
      else { P.set([p.x, p.y, p.z, 2.0], k * 4); C.set([c.x * 0.4, c.y * 0.4, c.z * 0.4, c.w], k * 4); }
      k++;
    }
    this.geo.instanceCount = k;
  }
}
