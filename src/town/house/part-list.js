// A building as a list of pieces: what, where, how large, when it is laid. And the slope of a tiled roof, which every
// building with a roof lays the same way.
import * as THREE from 'three';
import { MODE } from '../kit/state.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export class PartList {
  constructor() { this.parts = []; this.outline = []; }
  // a box for the placement drawing only
  sketch(c, rot, size) {
    _e.set(rot[0], rot[1], rot[2], 'YXZ');
    _q.setFromEuler(_e);
    this.outline.push(new THREE.Matrix4().compose(_p.set(c[0], c[1], c[2]), _q, _s.set(size[0], size[1], size[2])));
  }
  sketchBox(x0, x1, y0, y1, z0, z1) {
    this.sketch([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [0, 0, 0], [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)]);
  }
  // pool, centre, euler (x, y, z, order YXZ), size, when {t, dur, dy, mode}, variation [4]
  add(pool, c, rot, size, when, v) {
    _e.set(rot[0], rot[1], rot[2], 'YXZ');
    _q.setFromEuler(_e);
    const m = new THREE.Matrix4().compose(_p.set(c[0], c[1], c[2]), _q, _s.set(size[0], size[1], size[2]));
    this.parts.push({ pool, m, t: when.t, dur: when.dur ?? 0.5, dy: when.dy ?? 0, mode: when.mode ?? MODE.RISE, v });
  }
  // a box between two heights, axis-aligned in the local frame
  box(pool, x0, x1, y0, y1, z0, z1, when, v) {
    this.add(pool, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [0, 0, 0], [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)], when, v);
  }
  get duration() { let d = 0; for (const p of this.parts) d = Math.max(d, p.t + p.dur); return d; }
}

export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// a run of tile rows covering a sloped rectangle: from (x0..x1) at the lower edge point (yLo, zLo) up to (yHi, zHi)
// (z measured outward; dir = +1 front slope, -1 back slope). Rows are laid in a wave along x, pan (仰瓦) and cover
// (合瓦) alternating, and each row closed at the eave by its drip or cap. opts: sag (m, the concave curve of the
// slope), scale (tile size), pool, ends (false for a run that does not start at an eave), alongZ (rows spaced along
// z instead, running across x: lo/hi are then [y, x])
export function tileSlope(L, x0, x1, lo, hi, dir, t0, wave, opts = {}) {
  const alongZ = !!opts.alongZ;
  const da = hi[1] - lo[1], dy = hi[0] - lo[0];
  const len = Math.hypot(da, dy);
  const pitch = Math.atan2(dy, Math.abs(da)); // rise over run
  const sc = opts.scale ?? 1;
  const pan = opts.pan ?? 0.21 * sc, step = opts.step ?? 0.205 * sc;
  const n = Math.max(1, Math.floor((x1 - x0) / step));
  const off = (x1 - x0 - n * step) / 2;
  const tone = opts.tone ?? 0.5;
  const lichen = opts.lichen ?? 0.5;
  const sag = Math.min(Math.max(opts.sag ?? 0, 0), 0.88);
  const pool = opts.pool ?? 'tile';
  const ends = opts.ends ?? true;
  const dur = opts.dur ?? 0.55;
  // the row's local +z points up the slope (toward the ridge); local y is the slope's normal
  const yaw = alongZ ? (da < 0 ? -Math.PI / 2 : Math.PI / 2) : (dir > 0 ? Math.PI : 0);
  const at = (u, y, a) => (alongZ ? [a, y, u] : [u, y, a]);
  if (!opts.noSketch) {
    const cy = (lo[0] + hi[0]) / 2, ca = (lo[1] + hi[1]) / 2;
    const span = x1 - x0 + 0.1;
    L.sketch(at((x0 + x1) / 2, cy + 0.04, ca), [-pitch, yaw, 0], [span, 0.06, len]);
  }
  const seed = (x0 * 13.7 + lo[1] * 7.3 + lo[0] * 3.1) * (alongZ ? 1.7 : 1);
  // the dark boarding (望板 and its mortar bed) under the tiles, following the slope's curve a little below the
  // pans, so the slits between rows show it and never the hollow roof or the sky
  if (!alongZ && opts.under !== false) {
    const nS = sag > 0.02 ? 4 : 1, c = 0.03 + sag / (nS * nS);
    const na = da < 0 ? dy / len : -dy / len, ny = Math.abs(da) / len;
    const P = (v) => {
      const k = sag * 4 * v * (1 - v) + c;
      return [lo[1] + da * v - na * k, lo[0] + dy * v - ny * k];
    };
    for (let s = 0; s < nS; s++) {
      const a = P(0.02 + (0.98 * s) / nS), b = P(0.02 + (0.98 * (s + 1)) / nS);
      const sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sp = Math.atan2(b[1] - a[1], Math.abs(b[0] - a[0]));
      L.add('ridge', at((x0 + x1) / 2, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2), [-sp, yaw, 0], [x1 - x0 - 0.03, 0.02, sl + 0.03], { t: t0, dur: 0.3, mode: MODE.POP }, [0, 2, 0.2, 0]);
    }
  }
  for (let i = 0; i <= n; i++) {
    const x = x0 + off + i * step;
    const ti = t0 + i * wave;
    const j1 = (hash(seed + i) - 0.5) * 0.25, j2 = (hash(seed + i + 0.5) - 0.5) * 0.25;
    // pan tiles: concave, side by side
    L.add(pool, at(x, lo[0] + 0.004 * sc, lo[1]), [-pitch, yaw, 0], [pan, 0.034 * sc, len], { t: ti, dur, mode: MODE.LAY }, [sag / 2, len, tone + j1, lichen]);
    if (ends) L.add('eave', at(x, lo[0] + 0.004 * sc, lo[1]), [-pitch, yaw, 0], [sc, sc, sc], { t: ti + dur * 0.12, dur: 0.25, mode: MODE.POP }, [0, 0, tone + j1, lichen]);
    // cover tiles: convex, over the joints
    if (i < n) {
      L.add(pool, at(x + step / 2, lo[0] + 0.036 * sc, lo[1]), [-pitch, yaw, 0], [0.15 * sc, 0.05 * sc, len], { t: ti + 0.18, dur, mode: MODE.LAY }, [1 + sag / 2, len, tone + j2, lichen]);
      if (ends) L.add('eave', at(x + step / 2, lo[0] + 0.036 * sc, lo[1]), [-pitch, yaw, 0], [sc, sc, sc], { t: ti + 0.18 + dur * 0.12, dur: 0.25, mode: MODE.POP }, [1, 0, tone + j2, lichen]);
    }
  }
}
