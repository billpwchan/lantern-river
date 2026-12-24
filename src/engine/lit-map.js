// Where the town has been lit. A lamp, a window, a shop board, anything that glows after dusk glows only where the
// player has carried the light: one texture over the site holds, for each 0.8 m of ground, the build-clock second its
// lamps caught (R) and how much later each metre above the ground follows (G), so a tower lights from the foot up.
// Shaders read it through lrWake() (engine/glsl.js); the light grid reads the same second from each lamp's `wake`.
import * as THREE from 'three';
import { U, WAKE_N, WAKE_SPAN } from './uniforms.js';

const N = WAKE_N, S = WAKE_SPAN, K = N / S, H = S / 2;
export const DARK = 1e9; // never lit
export const READY = 2e9; // dark, but the light could reach it now: its lamps breathe an ember (lrWake)
export const EMBER = 3e9; // the hand has passed: a live coal, waiting for whoever opens it (play/habits.js)

export class WakeField {
  constructor() {
    this.data = new Float32Array(N * N * 2);
    const t = this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    U.tWake.value = t;
    // (the same numbers under another name, from which only the ground just touched is sent)
    this.src = new THREE.DataTexture(this.data, N, N, THREE.RGFormat, THREE.FloatType);
    this.new = new THREE.Box2(); this.at = new THREE.Vector2();
    this.fill(-1e6);
  }
  fill(t) { for (let i = 0; i < N * N; i++) { this.data[i * 2] = t; this.data[i * 2 + 1] = 0; } this.tex.needsUpdate = true; this.new.makeEmpty(); }
  _touch(i0, i1, j0, j1) {
    const c = (v) => Math.min(N, Math.max(0, v)), b = this.new;
    b.min.x = Math.min(b.min.x, c(i0)); b.max.x = Math.max(b.max.x, c(i1 + 1)); b.min.y = Math.min(b.min.y, c(j0)); b.max.y = Math.max(b.max.y, c(j1 + 1));
  }
  // before a frame is drawn: what has changed since the last (the whole sheet is 2 MB, a house 20 kB)
  flush(renderer) {
    const b = this.new;
    if (b.max.x > b.min.x && b.max.y > b.min.y) renderer.copyTextureToTexture(this.src, this.tex, b, this.at.copy(b.min));
    if (b.max.x > -Infinity) b.makeEmpty();
  }

  // set the ground under a shape to second t; keep: only where that is earlier than what stands there
  _put(i, j, t, lift, keep) {
    if (i < 0 || j < 0 || i >= N || j >= N) return;
    const o = (j * N + i) * 2, d = this.data;
    if (keep && d[o] <= t) return;
    d[o] = t; d[o + 1] = lift;
  }
  disc(x, z, r, t, lift = 0, keep = false) {
    const cx = (x + H) * K, cz = (z + H) * K, R = r * K + 0.5;
    for (let j = Math.floor(cz - R); j <= cz + R; j++) for (let i = Math.floor(cx - R); i <= cx + R; i++) {
      if (Math.hypot(i + 0.5 - cx, j + 0.5 - cz) <= R) this._put(i, j, t, lift, keep);
    }
    this._touch(Math.floor(cx - R), Math.floor(cx + R), Math.floor(cz - R), Math.floor(cz + R));
  }
  // an oriented box; t may be a function of the local (along, out) metres
  box(x, z, hx, z0, z1, yaw, t, lift = 0, keep = false) {
    const c = Math.cos(yaw), s = Math.sin(yaw), R = Math.hypot(hx, Math.max(Math.abs(z0), Math.abs(z1))) + 1;
    const i0 = Math.floor((x - R + H) * K), i1 = Math.ceil((x + R + H) * K), j0 = Math.floor((z - R + H) * K), j1 = Math.ceil((z + R + H) * K);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) / K - H - x, dz = (j + 0.5) / K - H - z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= hx && lz >= z0 && lz <= z1) this._put(i, j, typeof t === 'function' ? t(lx, lz) : t, lift, keep);
    }
    this._touch(i0, i1, j0, j1);
  }
}
