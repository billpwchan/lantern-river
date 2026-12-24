// Buildings on a polygon plan: the pagoda (宝塔, eight sides, storey on storey) and the pavilion (亭, six posts under
// one roof). Each face is built in a face frame (+z out of the face, x along it, the face's right corner at u = +1)
// and turned into place. Roofs are concave and sweep up and out toward every corner (嫩戗发戗).
import * as THREE from 'three';
import { MODE } from './kit/state.js';
import { PartList } from './house/part-list.js';
import { seeded } from '../land/site.js';

const _r = new THREE.Matrix4();

// copy a face's parts into the building, turned by `yaw` about the vertical axis
export function merge(L, sub, yaw) {
  _r.makeRotationY(yaw);
  for (const p of sub.parts) { p.m.premultiply(_r); L.parts.push(p); }
  for (const m of sub.outline) { m.premultiply(_r); L.outline.push(m); }
}

// euler (YXZ) turning a part's local +z, +x or +y onto direction d
export const rotZ = (dx, dy, dz) => [-Math.asin(dy / Math.hypot(dx, dy, dz)), Math.atan2(dx, dz), 0];
const rotX = (dx, dy, dz) => [0, Math.atan2(-dz, dx), Math.asin(dy / Math.hypot(dx, dy, dz))];
const rotY = (dx, dy, dz) => [Math.acos(dy / Math.hypot(dx, dy, dz)), Math.atan2(dx, dz), 0];
const _bm = new THREE.Matrix4(), _be = new THREE.Euler();
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3();
// euler (YXZ) turning a part's local +z onto d and its local x onto c (made square to d), its local +y kept upward
function rotZX(d, c) {
  _bz.set(d[0], d[1], d[2]).normalize();
  _bx.set(c[0], c[1], c[2]);
  _bx.addScaledVector(_bz, -_bx.dot(_bz)).normalize();
  _by.crossVectors(_bz, _bx);
  if (_by.y < 0) { _bx.negate(); _by.negate(); }
  _bm.makeBasis(_bx, _by, _bz);
  _be.setFromRotationMatrix(_bm, 'YXZ');
  return [_be.x, _be.y, _be.z];
}
export const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// the shape of one roof face. f: n faces, ro / ri the apothems at the eave and at the top, y the eave's height at
// mid-face, yt the top's, lift / out how far the corners rise and reach, flat the share of the eave that stays level,
// pow the sweep's curve, sag the concave dip of the slope
function roofFrame(f) {
  const half = Math.PI / f.n, tn = Math.tan(half), sh = Math.sin(half), ch = Math.cos(half);
  const sweep = (u) => Math.pow(Math.max(0, (Math.abs(u) - f.flat) / (1 - f.flat)), f.pow);
  const eave = (u) => {
    const w = sweep(u), s = Math.sign(u);
    return [u * f.ro * tn + s * f.out * w * sh, f.y + f.lift * w, f.ro + f.out * w * ch];
  };
  const top = (u) => [u * f.ri * tn, f.yt, f.ri];
  // a point on the face from the eave (t 0) to the top (t 1), down in the slope's curve, then dn higher
  const at = (u, t, dn = 0) => {
    const a = eave(u), b = top(u), k = f.sag * 4 * t * (1 - t);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - k + dn, a[2] + (b[2] - a[2]) * t];
  };
  // the slope's height at apothem r on the face's middle line
  const ySurf = (r) => at(0, (f.ro - r) / (f.ro - f.ri))[1];
  return { half, tn, sh, ch, eave, top, at, ySurf };
}
// the eave height that puts the slope at height yr where it crosses apothem r
export function eaveFor(f, r, yr) {
  const t = (f.ro - r) / (f.ro - f.ri);
  return yr - (f.yt - f.y) * t + f.sag * 4 * t * (1 - t);
}

// one face of the roof: tile rows fanning from the swept eave to the top, the drips and caps closing them, round
// rafters under the eave, the hip on the right corner turning up into a horn, the corner beam and a wind bell
export function roofFace(sub, f) {
  const R = roofFrame(f);
  const { half, tn, sh, ch, eave, top, at } = R;
  const S = f.S;
  const nr = Math.max(4, Math.round((2 * f.ro * tn) / 0.205));
  // the dark boarding under the tiles, in patches that follow the face's twist toward the corners, so the slits
  // between rows show it and never the rafters or the sky. The patches are flat: they are cut small where the eave
  // sweeps up into a corner, and begin a hand's breadth up from it, or a patch's low outer corner pokes out under the
  // tiles as a pale wedge
  const UB = [-1, -0.94, -0.86, -0.77, -0.68, -0.42, 0, 0.42, 0.68, 0.77, 0.86, 0.94, 1], TB = [0.075, 0.16, 0.36, 0.68, 1];
  for (let a = 0; a < UB.length - 1; a++) {
    for (let g = 0; g < TB.length - 1; g++) {
      const uc = (UB[a] + UB[a + 1]) / 2, tc = (TB[g] + TB[g + 1]) / 2;
      const p0 = at(uc, TB[g]), p1 = at(uc, TB[g + 1]);
      const q0 = at(UB[a], tc), q1 = at(UB[a + 1], tc);
      const d = sub3(p1, p0), c = sub3(q1, q0);
      const len = Math.hypot(d[0], d[1], d[2]);
      const wid = Math.sqrt(Math.max(0, c[0] * c[0] + c[1] * c[1] + c[2] * c[2] - ((c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / len) ** 2));
      const r = rotZX(d, c);
      _by.set(0, 1, 0).applyEuler(_be.set(r[0], r[1], r[2], 'YXZ'));
      const m = at(uc, tc), k = 0.05;
      sub.add('ridge', [m[0] - _by.x * k, m[1] - _by.y * k, m[2] - _by.z * k], r, [wid + 0.06, 0.02, len + 0.06], { t: f.t0, dur: S(0.3), mode: MODE.POP }, [0, 2, 0.2, 0]);
    }
  }
  // the tile rows, each laid in three lengths so it keeps to the face as the face twists up into a corner, and
  // widened where the rows fan apart, so no row stands proud of its neighbour and no gap opens between them
  const du = 0.99 / nr;
  const SEGS = [[0, 1], [0, 0.4, 1], [0, 0.3, 0.62, 1]];
  for (let j = 0; j < 2 * nr - 1; j++) {
    const cover = j % 2 === 1;
    const u = (-1 + (j + 1) / nr) * 0.99;
    const up = cover ? 0.034 : 0.004;
    const t = f.t0 + f.wave * j;
    const tone = f.tone + (hash(f.seed + j * 1.37) - 0.5) * 0.25;
    // only rows where the face has begun to twist need breaking; the middle ones stay one straight sagging length
    const twist = Math.abs(eave(u + du)[1] - eave(u - du)[1]);
    const SEG = SEGS[twist < 0.012 ? 0 : f.full ? 2 : 1];
    for (let g = 0; g < SEG.length - 1; g++) {
      const ta = Math.max(0, SEG[g] - 0.015), tb = SEG[g + 1];
      const lo = at(u, ta, up), hi = at(u, tb, up);
      const d = sub3(hi, lo), len = Math.hypot(d[0], d[1], d[2]);
      // the spacing of the rows across this one, at the low end of the length, against the 0.205 they are laid at
      const c = sub3(at(u + du, ta), at(u - du, ta));
      const cl = (c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / len;
      const cc = Math.hypot(c[0], c[1], c[2]), cp = Math.sqrt(Math.max(1e-8, cc * cc - cl * cl));
      const k = Math.max(1, cp / 0.205);
      const r = rotZX(d, c);
      const ws = cover ? 1 + (k - 1) * 0.6 : k;
      const sag = f.sag * (tb - ta) * (tb - ta);
      // toward the corners the eave meets the rows aslant: the square end is drawn back up the row until its outer
      // corner just meets the eave line, so no row end stands out past its neighbour's
      const back = g === 0 ? (((cover ? 0.15 : 0.21) * ws) / 2) * (Math.abs(cl) / cp) : 0;
      const l0 = [lo[0] + (d[0] / len) * back, lo[1] + (d[1] / len) * back, lo[2] + (d[2] / len) * back];
      sub.add(f.pool, l0, r, cover ? [0.15 * ws, 0.05, len - back] : [0.21 * ws, 0.034, len - back], { t: t + g * f.dur * 0.1, dur: f.dur, mode: MODE.LAY }, [(cover ? 1 : 0) + sag / 2, len - back, tone, f.lichen]);
      if (g === 0) {
        // the drips and caps stand square to the eave line itself, closing up along it into one fringe
        const cx = c[0] / cc, cy = c[1] / cc, cz = c[2] / cc;
        const dd = (d[0] * cx + d[1] * cy + d[2] * cz) / len;
        const ke = Math.max(1, cc / 0.205);
        const re = rotZX([d[0] / len - dd * cx, d[1] / len - dd * cy, d[2] / len - dd * cz], c);
        sub.add('eave', lo, re, [cover ? 1 + (ke - 1) * 0.6 : ke, 1, 1], { t: t + f.dur * 0.15, dur: S(0.25), mode: MODE.POP }, [cover ? 1 : 0, 0, tone, f.lichen]);
      }
    }
  }
  // the eave board (连檐) the row ends sit on, laid in short straight lengths along the swept eave: seen flat from the
  // side it gives the eave one clean line, where the rows' square-cut ends would step up toward the corners
  const NB = f.full ? 18 : 10;
  const ub = (i) => { const v = -1 + (2 * i) / NB; return Math.sign(v) * Math.pow(Math.abs(v), 0.6); };
  for (let i = 0; i < NB; i++) {
    const a = at(ub(i), 0), b = at(ub(i + 1), 0), c = sub3(b, a);
    const cl = Math.hypot(c[0], c[1], c[2]);
    const out = [-c[2], 0, c[0]];
    const r = rotZX(out, c);
    _by.set(0, 1, 0).applyEuler(_be.set(r[0], r[1], r[2], 'YXZ'));
    _bz.set(0, 0, 1).applyEuler(_be);
    const m = mid(a, b), hgt = 0.075, th = 0.04, down = hgt / 2 + 0.006, back = th / 2 + 0.02;
    sub.add('wood', [m[0] - _by.x * down - _bz.x * back, m[1] - _by.y * down - _bz.y * back, m[2] - _by.z * down - _bz.z * back], r, [cl + 0.02, hgt, th], { t: f.tR + S(0.05 + i * 0.01), dur: S(0.3), mode: MODE.POP }, [f.wood, 0, 0.5, hash(f.seed + i * 1.7)]);
  }
  if (!f.noSketch) {
    const a = at(0, 0), b = at(0, 1), d = sub3(b, a);
    sub.sketch(mid(a, b), rotZ(d[0], d[1], d[2]), [2 * f.ro * tn, 0.06, Math.hypot(d[0], d[1], d[2])]);
  }
  // rafters (椽): round, fanning toward the corners with the rows, their ends showing under the drips
  const m = Math.max(3, Math.round((2 * f.ro * tn) / 0.3));
  const segs = f.full ? 3 : 1, tEnd = f.full ? 0.9 : 0.42;
  for (let i = 0; i < m; i++) {
    const u = (-1 + (2 * i + 1) / m) * 0.96;
    for (let g = 0; g < segs; g++) {
      const a = at(u, 0.015 + ((tEnd - 0.015) * g) / segs, -0.12), b = at(u, 0.015 + ((tEnd - 0.015) * (g + 1)) / segs, -0.12);
      const d = sub3(a, b);
      sub.add('post', mid(a, b), rotY(d[0], d[1], d[2]), [0.085, Math.hypot(d[0], d[1], d[2]) + 0.02, 0.085], { t: f.tR + S(i * 0.015), dur: S(0.3), mode: MODE.POP }, [f.wood, 0, 0.5, hash(f.seed + i * 3.1)]);
    }
  }
  // the hip (戗脊): standing tiles down the curve of the corner, turning up at its end into the horn
  const NS = f.full ? 8 : 5;
  let prev = at(1, 1, 0.08), rise = 0;
  for (let i = 1; i <= NS; i++) {
    const p = at(1, 1 - i / NS, 0.08);
    const d = sub3(p, prev);
    sub.add('ridge', mid(prev, p), rotX(d[0], d[1], d[2]), [Math.hypot(d[0], d[1], d[2]) + 0.05, f.hipH, 0.2], { t: f.tH + S(i * 0.04), dur: S(0.3), mode: MODE.POP }, [0, 1, f.tone, f.lichen]);
    if (i === NS) rise = Math.atan2(d[1], Math.hypot(d[0], d[2]));
    prev = p;
  }
  const B = eave(1);
  // (it goes on the way the hip was going, and no taller than the hip where the two meet)
  sub.add('curl', [B[0], B[1] - 0.02, B[2]], [-rise, half, 0], [f.curlW * 1.05, f.curl * 0.8, f.curl * 1.1], { t: f.tH + S(NS * 0.04 + 0.1), dur: S(0.35), mode: MODE.POP }, [0, 0, f.tone, f.lichen]);
  // the corner beam (老角梁 and the 嫩戗 on it) carrying the corner out and up
  const R0 = f.ro / ch;
  const ci = [sh * (R0 - f.beamIn), f.y - 0.3, ch * (R0 - f.beamIn)];
  const co = [B[0] - sh * 0.12, B[1] - 0.16, B[2] - ch * 0.12];
  const dc = sub3(co, ci);
  sub.add('wood', mid(ci, co), rotZ(dc[0], dc[1], dc[2]), [0.13, 0.16, Math.hypot(dc[0], dc[1], dc[2])], { t: f.tR - S(0.1), dur: S(0.3), dy: 1, mode: MODE.DROP }, [f.wood, 2, 0.5, hash(f.seed + 7)]);
  if (f.bell) {
    sub.add('post', [co[0], co[1] - 0.16, co[2]], [0, 0, 0], [0.012, 0.16, 0.012], { t: f.tH + S(0.6), dur: S(0.3), mode: MODE.POP }, [0.05, 0, 0.5, 0]);
    sub.add('post', [co[0], co[1] - 0.3, co[2]], [0, 0, 0], [0.11, 0.15, 0.11], { t: f.tH + S(0.6), dur: S(0.3), mode: MODE.POP }, [0.05, 0, 0.5, 0]);
    sub.add('post', [co[0], co[1] - 0.39, co[2]], [0, 0, 0], [0.05, 0.05, 0.05], { t: f.tH + S(0.6), dur: S(0.3), mode: MODE.POP }, [0.05, 0, 0.5, 0]);
  }
  if (f.lamp) {
    // a red lantern on a cord from the corner beam (inboard of the bell, which keeps the beam's end), lit at dusk
    // with the town's; the corner lanterns trace each eave against the night sky
    const k = f.lamp, dl = Math.hypot(dc[0], dc[1], dc[2]), u = f.bell ? 0.4 : 0.06;
    const hx = co[0] - (dc[0] / dl) * u, hy = co[1] - (dc[1] / dl) * u - 0.08, hz = co[2] - (dc[2] / dl) * u;
    const cord = 0.12 + 0.1 * k, lh = 0.55 * k;
    sub.add('post', [hx, hy - cord / 2, hz], [0, 0, 0], [0.014, cord, 0.014], { t: f.tH + S(0.7), dur: S(0.3), mode: MODE.RISE }, [0.05, 0, 0.5, 0]);
    // (the pool's lantern carries its own hook, caps and tassel: its hook top is 0.62 of its height over its centre)
    sub.add('lantern', [hx, hy - cord - 0.62 * lh, hz], [0, 0, 0], [0.42 * k, lh, 0.42 * k], { t: f.tH + S(0.8), dur: S(0.4), mode: MODE.POP }, [0, 1, 0, hash(f.seed + 11)]);
  }
  return R;
}

// a granite ring course of n faces between heights y0 and y1, its outer face at apothem r, `depth` deep, filled to
// the middle when `core`
function course(L, n, r, y0, y1, depth, when, v, core = false) {
  const half = Math.PI / n, tn = Math.tan(half);
  for (let k = 0; k < n; k++) {
    const sub = new PartList();
    const w = 2 * r * tn + 0.03;
    // two stones a face, the joint off centre
    const j = (hash(r * 13.1 + y0 * 7.7 + k) - 0.5) * w * 0.4;
    sub.box('granite', -w / 2, j - 0.006, y0, y1, r - depth, r, { ...when, t: when.t + k * (when.k ?? 0) }, [v[0] + (hash(k + y0) - 0.5) * 0.3, v[1], 0, hash(k * 3.3 + r)]);
    sub.box('granite', j + 0.006, w / 2, y0, y1, r - depth, r, { ...when, t: when.t + k * (when.k ?? 0) }, [v[0] + (hash(k + y0 + 0.5) - 0.5) * 0.3, v[1], 0, hash(k * 5.1 + r)]);
    if (core) {
      const rc = r - depth + 0.02;
      sub.box('granite', -rc * tn, rc * tn, y0, y1 - 0.01, 0, rc, { ...when, mode: MODE.RISE }, [v[0] - 0.1, 0, 0, hash(k)]);
    }
    merge(L, sub, k * 2 * half);
  }
}

// a carved finial built up from turned pieces: [diameter, height] from the bottom
export function turned(L, y, pieces, t, S, v) {
  for (let i = 0; i < pieces.length; i++) {
    const [d, h] = pieces[i];
    L.add('post', [0, y + h / 2, 0], [0, 0, 0], [d, h, d], { t: t + S(i * 0.06), dur: S(0.3), mode: MODE.POP }, v);
    y += h;
  }
  return y;
}

export function pagodaSpec(seed, over = {}) {
  const r = seeded(seed * 2741 + 5);
  return { seed, kind: 'pagoda', storeys: r() < 0.5 ? 7 : 5, base: 3.2 + r() * 0.5, age: r(), ...over };
}
export function pagodaFootprint(spec) { const a = spec.base + 2.6; return { hx: a, hz: a }; }

export function pagodaParts(spec, speed = 1) {
  const L = new PartList();
  const S = (t) => t * speed;
  const rnd = seeded(spec.seed * 4111 + 17);
  const n = 8, half = Math.PI / n, tn = Math.tan(half), ch = Math.cos(half);
  const age = spec.age, lich = 0.25 + age * 0.55;
  const timber = 0.22 + rnd() * 0.12;
  const wv = (axis) => [timber + (rnd() - 0.5) * 0.08, axis, 0.5, rnd()];

  // the plinth: a low paved terrace, then a 须弥座 of three courses, the middle one set back; steps on the front
  const A = spec.base + 1.6;
  course(L, n, A + 0.75, -0.45, 0.08, 1.0, { t: S(0.1), dur: S(0.4), dy: 2, mode: MODE.DROP, k: S(0.04) }, [0.5, 0.5 + age * 0.4], true);
  course(L, n, A - 0.3, 0.08, 0.26, 0.5, { t: S(0.5), dur: S(0.35), dy: 1.5, mode: MODE.DROP, k: S(0.03) }, [0.55, 0.35 + age * 0.4], true);
  course(L, n, A - 0.45, 0.26, 0.54, 0.4, { t: S(0.7), dur: S(0.35), dy: 1.5, mode: MODE.DROP, k: S(0.03) }, [0.42, 0.3 + age * 0.3], true);
  course(L, n, A - 0.25, 0.54, 0.72, 0.6, { t: S(0.9), dur: S(0.35), dy: 1.5, mode: MODE.DROP, k: S(0.03) }, [0.6, 0.2 + age * 0.3], true);
  for (let i = 0; i < 3; i++) {
    const yTop = 0.08 + ((i + 1) * 0.64) / 3;
    L.box('granite', -0.95, 0.95, 0.06, yTop, A - 0.3, A - 0.3 + (3 - i) * 0.33, { t: S(1.0 + i * 0.08), dur: S(0.3), dy: 1, mode: MODE.DROP }, [0.55 + rnd() * 0.2, 0.3 + age * 0.4, 0, rnd()]);
  }
  L.sketch([0, 0.15, 0], [0, half, 0], [2 * A * 0.83, 0.6, 2 * A * 0.83]);

  let y0 = 0.72, a = spec.base, H = 3.0;
  let t = S(1.4);
  for (let s = 0; s < spec.storeys; s++) {
    const last = s === spec.storeys - 1;
    const wt = y0 + H;
    const over = 1.15 - s * 0.04;
    const w = 2 * a * tn;
    // the roof over this storey: a waist eave, or the pyramid on the last
    const f = {
      n, S, seed: spec.seed * 31 + s * 7, ro: a + over, ri: last ? 0.24 : a - 0.15,
      lift: last ? 0.62 : 0.42, out: last ? 0.42 : 0.34, flat: 0.12, pow: 2.2, sag: last ? 0.34 : 0.05,
      pool: last ? 'tile' : 'tileS', tone: 0.5, lichen: lich, wood: timber, dur: S(0.4), wave: S(0.011),
      hipH: last ? 0.18 : 0.15, curl: last ? 1.3 : 0.95, curlW: last ? 0.18 : 0.15, beamIn: 1.0, bell: true, full: false,
      lamp: 1.12 * Math.sqrt(a / spec.base),
    };
    // the slope rests, over its rafters, on the brackets' outer beam (撩檐枋: at a + 0.64, its top at wt + 0.6)
    const rise = last ? a + 0.6 : 0.62;
    f.y = eaveFor({ ...f, y: 0, yt: rise }, a + 0.64, wt + 0.6 + 0.165);
    f.yt = f.y + rise;

    // the balcony (平座) this storey stands in, on the eave below
    if (s > 0) {
      const rr = a + 0.62, wr = 2 * rr * tn;
      for (let k = 0; k < n; k++) {
        const sub = new PartList();
        const tb = t + S(k * 0.03);
        sub.box('wood', -(a + 0.74) * tn, (a + 0.74) * tn, y0 - 0.12, y0, a - 0.1, a + 0.74, { t: tb, dur: S(0.3), dy: 1, mode: MODE.DROP }, wv(1));
        sub.box('wood', -(a + 0.74) * tn, (a + 0.74) * tn, y0 - 0.42, y0 - 0.12, a + 0.62, a + 0.74, { t: tb, dur: S(0.3), dy: 1, mode: MODE.DROP }, wv(1));
        const tr = t + S(0.25 + k * 0.03);
        // the corner post (望柱) and its cap, the rails, the balusters between the lower rails, short posts above
        sub.add('wood', [rr * tn, y0 + 0.46, rr], [0, half, 0], [0.11, 0.92, 0.11], { t: tr, dur: S(0.3), mode: MODE.RISE }, wv(0));
        sub.add('wood', [rr * tn, y0 + 0.95, rr], [0, half, 0], [0.15, 0.07, 0.15], { t: tr + S(0.1), dur: S(0.2), mode: MODE.POP }, wv(0));
        sub.box('wood', -wr / 2 + 0.05, wr / 2 - 0.05, y0 + 0.76, y0 + 0.82, rr - 0.035, rr + 0.035, { t: tr + S(0.1), dur: S(0.3), mode: MODE.POP }, wv(1));
        sub.box('wood', -wr / 2 + 0.05, wr / 2 - 0.05, y0 + 0.46, y0 + 0.51, rr - 0.03, rr + 0.03, { t: tr + S(0.1), dur: S(0.3), mode: MODE.POP }, wv(1));
        sub.box('wood', -wr / 2 + 0.05, wr / 2 - 0.05, y0 + 0.05, y0 + 0.11, rr - 0.035, rr + 0.035, { t: tr, dur: S(0.3), mode: MODE.POP }, wv(1));
        const nb = Math.max(4, Math.round(wr / 0.21));
        for (let i = 1; i < nb; i++) {
          const x = -wr / 2 + (i * wr) / nb;
          sub.box('wood', x - 0.016, x + 0.016, y0 + 0.11, y0 + 0.46, rr - 0.016, rr + 0.016, { t: tr + S(0.15 + i * 0.01), dur: S(0.2), mode: MODE.RISE }, wv(0));
          if (i % 3 === 0) sub.box('wood', x - 0.025, x + 0.025, y0 + 0.51, y0 + 0.76, rr - 0.025, rr + 0.025, { t: tr + S(0.2), dur: S(0.2), mode: MODE.RISE }, wv(0));
        }
        merge(L, sub, k * 2 * half);
      }
      t += S(0.5);
    }

    for (let k = 0; k < n; k++) {
      const sub = new PartList();
      const yaw = k * 2 * half;
      const door = (k + s) % 2 === 0;
      const tw = t + S(0.25 + k * 0.04);
      const pv = () => [age, y0 - 0.72, -0.0, rnd()];
      // the face: plaster either side of a door, or a blank wall with a slatted window (直棂窗)
      if (door) {
        const dw = Math.min(1.15, w * 0.36), dh = Math.min(2.15, H - 0.55);
        sub.box('plaster', -w / 2, -dw / 2 - 0.1, y0, wt - 0.22, a - 0.42, a, { t: tw, dur: S(0.55), mode: MODE.RISE }, pv());
        sub.box('plaster', dw / 2 + 0.1, w / 2, y0, wt - 0.22, a - 0.42, a, { t: tw, dur: S(0.55), mode: MODE.RISE }, pv());
        sub.box('plaster', -dw / 2 - 0.1, dw / 2 + 0.1, y0 + dh + 0.16, wt - 0.22, a - 0.42, a, { t: tw + S(0.25), dur: S(0.4), mode: MODE.RISE }, pv());
        // the frame: jambs, a lintel, the stone sill; two lattice leaves set back in it
        for (const sx of [-1, 1]) sub.box('wood', sx * dw / 2, sx * (dw / 2 + 0.12), y0, y0 + dh, a - 0.44, a + 0.03, { t: tw + S(0.2), dur: S(0.3), mode: MODE.RISE }, wv(0));
        sub.box('wood', -dw / 2 - 0.16, dw / 2 + 0.16, y0 + dh, y0 + dh + 0.16, a - 0.44, a + 0.05, { t: tw + S(0.35), dur: S(0.3), dy: 1, mode: MODE.DROP }, wv(1));
        if (s === 0) sub.box('granite', -dw / 2 - 0.1, dw / 2 + 0.1, y0 - 0.02, y0 + 0.1, a - 0.5, a + 0.08, { t: tw, dur: S(0.3), mode: MODE.RISE }, [0.6, 0.3, 0, rnd()]);
        for (const sx of [-1, 1]) sub.add('lattice', [sx * dw / 4, y0 + dh / 2, a - 0.28], [0, 0, 0], [dw / 2 - 0.01, dh, 1], { t: tw + S(0.5), dur: S(0.35), mode: MODE.POP }, [13, 1.15, 0.5, rnd()]);
        // the votive lamp inside lights the balcony and the eave over the door
        (L.lights ||= []).push({ c: [a * Math.sin(yaw), y0 + dh * 0.55, a * Math.cos(yaw)], kind: 'window', n: [Math.sin(yaw), 0, Math.cos(yaw)], w: dw, power: 1.1, t: tw + S(0.85) });
      } else {
        sub.box('plaster', -w / 2, w / 2, y0, wt - 0.22, a - 0.42, a, { t: tw, dur: S(0.55), mode: MODE.RISE }, pv());
        const ww = Math.min(0.78, w * 0.3), wh = Math.min(0.85, H * 0.3), wy = y0 + H * 0.52;
        sub.add('lattice', [0, wy, a + 0.012], [0, 0, 0], [ww, wh, 1], { t: tw + S(0.5), dur: S(0.35), mode: MODE.POP }, [2, 0.95, 0.5, rnd()]);
        sub.box('wood', -ww / 2 - 0.07, ww / 2 + 0.07, wy - wh / 2 - 0.07, wy - wh / 2, a, a + 0.05, { t: tw + S(0.45), dur: S(0.3), mode: MODE.POP }, wv(1));
        sub.box('wood', -ww / 2 - 0.07, ww / 2 + 0.07, wy + wh / 2, wy + wh / 2 + 0.07, a, a + 0.05, { t: tw + S(0.45), dur: S(0.3), mode: MODE.POP }, wv(1));
        for (const sx of [-1, 1]) sub.box('wood', sx * ww / 2, sx * (ww / 2 + 0.07), wy - wh / 2, wy + wh / 2, a, a + 0.05, { t: tw + S(0.45), dur: S(0.3), mode: MODE.POP }, wv(0));
      }
      sub.sketch([0, (y0 + wt) / 2, a - 0.2], [0, 0, 0], [w, H, 0.42]);
      // the corner column, the architrave (额枋) and the plate the brackets stand on
      const cr = a / ch - 0.03;
      sub.add('post', [cr * Math.sin(half), y0 + H / 2, cr * Math.cos(half)], [0, 0, 0], [0.27, H, 0.27], { t: t + S(0.1 + k * 0.03), dur: S(0.45), mode: MODE.RISE }, [timber - 0.05, 0, 0.5, rnd()]);
      const tbm = t + S(0.85 + k * 0.02);
      sub.box('wood', -w / 2, w / 2, wt - 0.22, wt, a - 0.12, a + 0.06, { t: tbm, dur: S(0.3), dy: 1.2, mode: MODE.DROP }, wv(1));
      sub.box('wood', -w / 2 - 0.04, w / 2 + 0.04, wt, wt + 0.07, a - 0.14, a + 0.14, { t: tbm + S(0.08), dur: S(0.3), dy: 1.2, mode: MODE.DROP }, wv(1));
      // brackets (斗拱): a bearing block, the cross arm and its small blocks, the arm reaching out to the eave beam
      const nbk = Math.max(2, Math.round(w / 0.62));
      const tk = t + S(1.05 + k * 0.02);
      for (let i = 0; i < nbk; i++) {
        const bx = -w / 2 + ((i + 0.5) * w) / nbk, zb = a + 0.04;
        const tt = tk + S(i * 0.025);
        sub.add('wood', [bx, wt + 0.13, zb], [0, 0, 0], [0.2, 0.12, 0.2], { t: tt, dur: S(0.2), mode: MODE.POP }, wv(0));
        sub.add('wood', [bx, wt + 0.235, zb], [0, 0, 0], [0.6, 0.09, 0.11], { t: tt + S(0.04), dur: S(0.2), mode: MODE.POP }, wv(1));
        for (const sx of [-1, 1]) sub.add('wood', [bx + sx * 0.25, wt + 0.315, zb], [0, 0, 0], [0.11, 0.075, 0.13], { t: tt + S(0.08), dur: S(0.2), mode: MODE.POP }, wv(0));
        sub.add('wood', [bx, wt + 0.3, zb + 0.32], [0.1, 0, 0], [0.1, 0.1, 0.74], { t: tt + S(0.06), dur: S(0.2), mode: MODE.POP }, wv(2));
        sub.add('wood', [bx, wt + 0.39, zb + 0.6], [0, 0, 0], [0.14, 0.08, 0.14], { t: tt + S(0.1), dur: S(0.2), mode: MODE.POP }, wv(0));
      }
      sub.box('wood', -w / 2 - 0.02, w / 2 + 0.02, wt + 0.35, wt + 0.45, a - 0.02, a + 0.1, { t: tk + S(0.2), dur: S(0.25), mode: MODE.POP }, wv(1));
      const wo = 2 * (a + 0.64) * tn;
      sub.box('wood', -wo / 2, wo / 2, wt + 0.43, wt + 0.6, a + 0.58, a + 0.7, { t: tk + S(0.25), dur: S(0.25), dy: 0.8, mode: MODE.DROP }, wv(1));
      // the roof over it
      roofFace(sub, { ...f, t0: t + S(1.5 + k * 0.06), tR: t + S(1.35 + k * 0.03), tH: t + S(2.1 + k * 0.03), noSketch: false });
      merge(L, sub, yaw);
    }
    // a floor inside, closing the storey above the doors
    L.add('wood', [0, wt - 0.05, 0], [0, half, 0], [2 * a * 0.74, 0.1, 2 * a * 0.74], { t: t + S(0.9), dur: S(0.3), mode: MODE.POP }, wv(1));

    if (last) {
      // the spire (塔刹): base drum, the inverted bowl, seven rings on the mast, the canopy, the pearl and its gourd,
      // and the eight chains down to the horns
      const ft = t + S(2.8);
      const v = [0.06, 0, 0.5, 0.3];
      let yy = f.yt - 0.1;
      yy = turned(L, yy, [[0.95, 0.22], [0.82, 0.12], [0.9, 0.14], [0.78, 0.12], [0.62, 0.1], [0.42, 0.08]], ft, S, v);
      const mast0 = yy;
      L.add('post', [0, yy + 1.7, 0], [0, 0, 0], [0.13, 3.4, 0.13], { t: ft + S(0.4), dur: S(0.5), mode: MODE.RISE }, v);
      for (let i = 0; i < 7; i++) L.add('post', [0, yy + 0.25 + i * 0.3, 0], [0, 0, 0], [0.6 - i * 0.035, 0.07, 0.6 - i * 0.035], { t: ft + S(0.6 + i * 0.07), dur: S(0.25), mode: MODE.POP }, v);
      yy += 0.25 + 7 * 0.3;
      L.add('post', [0, yy + 0.04, 0], [0, 0, 0], [1.0, 0.06, 1.0], { t: ft + S(1.15), dur: S(0.3), mode: MODE.POP }, v);
      L.add('post', [0, yy - 0.06, 0], [0, 0, 0], [0.94, 0.14, 0.94], { t: ft + S(1.15), dur: S(0.3), mode: MODE.POP }, v);
      const canopy = yy;
      yy = turned(L, yy + 0.4, [[0.2, 0.1], [0.32, 0.14], [0.38, 0.12], [0.3, 0.1], [0.14, 0.12], [0.26, 0.16], [0.3, 0.14], [0.22, 0.1], [0.07, 0.3]], ft + S(1.3), S, v);
      L.sketch([0, (mast0 + yy) / 2, 0], [0, 0, 0], [0.4, yy - mast0, 0.4]);
      const fr = roofFrame(f);
      const B = fr.eave(1);
      for (let k = 0; k < n; k++) {
        const ca = (k + 0.5) * 2 * half;
        const rB = Math.hypot(B[0], B[2]);
        const p0 = [Math.sin(ca) * 0.45, canopy - 0.05, Math.cos(ca) * 0.45], p1 = [Math.sin(ca) * (rB - 0.2), B[1] + 0.35, Math.cos(ca) * (rB - 0.2)];
        const d = sub3(p1, p0);
        L.add('post', mid(p0, p1), rotY(d[0], d[1], d[2]), [0.025, Math.hypot(d[0], d[1], d[2]), 0.025], { t: ft + S(1.8 + k * 0.05), dur: S(0.3), mode: MODE.POP }, v);
      }
    }
    // the next storey: lower, narrower, standing on this eave
    y0 = f.yt + 0.12;
    t += S(2.6);
    a *= 0.91;
    H = Math.max(2.1, H * 0.88);
  }
  return L;
}

export function pavilionSpec(seed, over = {}) {
  const r = seeded(seed * 9137 + 3);
  return { seed, kind: 'pavilion', r: 2.4 + r() * 0.4, age: r(), ...over };
}
export function pavilionFootprint(spec) { const a = spec.r + 1.5; return { hx: a, hz: a }; }

export function pavilionParts(spec, speed = 1) {
  const L = new PartList();
  const S = (t) => t * speed;
  const rnd = seeded(spec.seed * 5323 + 11);
  const n = 6, half = Math.PI / n, tn = Math.tan(half), ch = Math.cos(half);
  const age = spec.age, lich = 0.25 + age * 0.55;
  const timber = 0.2 + rnd() * 0.12;
  const wv = (axis) => [timber + (rnd() - 0.5) * 0.08, axis, 0.5, rnd()];
  const a = spec.r - 0.2; // the post line
  const P = spec.r + 0.25; // the platform's edge
  const fl = 0.42; // floor

  // the platform: footing, faced sides, the coping slabs (阶条石) round its edge; two steps up on the front
  course(L, n, P + 0.06, -0.35, 0.02, 0.5, { t: S(0.1), dur: S(0.35), dy: 1.5, mode: MODE.DROP, k: S(0.04) }, [0.5, 0.5 + age * 0.4], true);
  course(L, n, P, 0.02, 0.3, 0.35, { t: S(0.35), dur: S(0.35), dy: 1.5, mode: MODE.DROP, k: S(0.04) }, [0.45, 0.35 + age * 0.4], true);
  course(L, n, P + 0.04, 0.3, fl, 0.55, { t: S(0.6), dur: S(0.35), dy: 1.5, mode: MODE.DROP, k: S(0.04) }, [0.62, 0.25 + age * 0.3], true);
  L.box('granite', -0.85, 0.85, -0.02, 0.14, P, P + 0.9, { t: S(0.75), dur: S(0.3), dy: 1, mode: MODE.DROP }, [0.55 + rnd() * 0.2, 0.35 + age * 0.4, 0, rnd()]);
  L.box('granite', -0.85, 0.85, -0.02, 0.28, P, P + 0.58, { t: S(0.82), dur: S(0.3), dy: 1, mode: MODE.DROP }, [0.55 + rnd() * 0.2, 0.35 + age * 0.4, 0, rnd()]);
  L.sketch([0, 0.05, 0], [0, half, 0], [2 * P * 1.0, 0.75, 2 * P * 1.0]);

  const H = 2.95;
  const top = fl + 0.14 + H;
  const f = {
    n, S, seed: spec.seed * 17, ro: a + 0.95, ri: 0.2, lift: 0.82, out: 0.46, flat: 0.08, pow: 2.0, sag: 0.32,
    pool: 'tile', tone: 0.5, lichen: lich, wood: timber, dur: S(0.45), wave: S(0.009),
    hipH: 0.16, curl: 1.45, curlW: 0.18, beamIn: 1.1, bell: false, full: true, lamp: 1.0,
  };
  const rise = a * 0.92 + 0.8;
  f.y = eaveFor({ ...f, y: 0, yt: rise }, a, top + 0.42);
  f.yt = f.y + rise;
  const fr = roofFrame(f);

  for (let k = 0; k < n; k++) {
    const sub = new PartList();
    const yaw = k * 2 * half;
    const w = 2 * a * tn;
    const cx = a * tn, cz = a; // the right corner, where this face's post stands
    // the post on its stone base (柱础)
    sub.add('granite', [cx, fl + 0.07, cz], [0, 0, 0], [0.36, 0.14, 0.36], { t: S(0.9 + k * 0.06), dur: S(0.3), mode: MODE.POP }, [0.6, 0.3, 0, rnd()]);
    sub.add('granite', [cx, fl + 0.07, cz], [0, Math.PI / 4, 0], [0.36, 0.14, 0.36], { t: S(0.9 + k * 0.06), dur: S(0.3), mode: MODE.POP }, [0.6, 0.3, 0, rnd()]);
    sub.add('post', [cx, fl + 0.14 + H / 2, cz], [0, 0, 0], [0.24, H, 0.24], { t: S(1.05 + k * 0.08), dur: S(0.5), mode: MODE.RISE }, [timber - 0.04, 0, 0.5, rnd()]);
    sub.sketch([cx, fl + 0.14 + H / 2, cz], [0, 0, 0], [0.24, H, 0.24]);
    // the architrave (额枋), a board over it and the purlin under the rafters
    const tb = S(1.7 + k * 0.05);
    sub.box('wood', -w / 2, w / 2, top - 0.24, top, a - 0.08, a + 0.08, { t: tb, dur: S(0.3), dy: 1.2, mode: MODE.DROP }, wv(1));
    const yp = fr.ySurf(a) - 0.12 - 0.05;
    sub.box('wood', -w / 2 - 0.04, w / 2 + 0.04, yp - 0.16, yp, a - 0.08, a + 0.08, { t: tb + S(0.1), dur: S(0.3), dy: 1.2, mode: MODE.DROP }, wv(1));
    if (yp - 0.16 > top + 0.02) sub.box('wood', -w / 2, w / 2, top, yp - 0.16, a - 0.03, a + 0.03, { t: tb + S(0.05), dur: S(0.3), mode: MODE.POP }, wv(1));
    sub.add('wood', [cx, top + 0.05, cz], [0, half, 0], [0.26, 0.1, 0.26], { t: tb, dur: S(0.25), mode: MODE.POP }, wv(0));
    // the hanging valance (挂落): a frame of thin sticks in a 步步锦 fret between the posts
    const xv = w / 2 - 0.14, yb = top - 0.24 - 0.3, tv = S(2.1 + k * 0.05);
    sub.box('wood', -xv, xv, yb, yb + 0.04, a - 0.02, a + 0.02, { t: tv, dur: S(0.25), mode: MODE.POP }, wv(1));
    const nv = Math.max(4, Math.round((2 * xv) / 0.19));
    for (let i = 0; i <= nv; i++) {
      const x = -xv + (i * 2 * xv) / nv;
      sub.box('wood', x - 0.016, x + 0.016, yb, top - 0.24, a - 0.018, a + 0.018, { t: tv + S(0.05), dur: S(0.25), mode: MODE.POP }, wv(0));
      if (i < nv) {
        const ym = yb + (i % 2 ? 0.1 : 0.19);
        sub.box('wood', x, x + (2 * xv) / nv, ym, ym + 0.03, a - 0.016, a + 0.016, { t: tv + S(0.08), dur: S(0.25), mode: MODE.POP }, wv(1));
      }
    }
    // the seat with its curved back (美人靠) on all but the entrance
    if (k !== 0) {
      const xs = w / 2 - 0.14, ys = fl + 0.46, ts = S(2.0 + k * 0.06);
      sub.box('wood', -xs, xs, fl, ys - 0.05, a - 0.02, a + 0.06, { t: ts, dur: S(0.3), mode: MODE.RISE }, wv(1));
      sub.box('wood', -xs, xs, ys - 0.05, ys, a - 0.34, a + 0.08, { t: ts + S(0.1), dur: S(0.3), dy: 0.8, mode: MODE.DROP }, wv(1));
      const ns = Math.max(6, Math.round((2 * xs) / 0.11));
      const p0 = [0, ys + 0.02, a + 0.06], p1 = [0, ys + 0.3, a + 0.25], p2 = [0, ys + 0.54, a + 0.33];
      for (let i = 0; i <= ns; i++) {
        const x = -xs + 0.04 + (i * (2 * xs - 0.08)) / ns;
        for (const [q0, q1] of [[p0, p1], [p1, p2]]) {
          const d = sub3(q1, q0);
          sub.add('wood', [x, (q0[1] + q1[1]) / 2, (q0[2] + q1[2]) / 2], rotY(d[0], d[1], d[2]), [0.034, Math.hypot(d[0], d[1], d[2]) + 0.02, 0.045], { t: ts + S(0.2 + i * 0.012), dur: S(0.2), mode: MODE.POP }, wv(0));
        }
      }
      sub.box('wood', -xs, xs, p2[1] - 0.03, p2[1] + 0.035, p2[2] - 0.04, p2[2] + 0.045, { t: ts + S(0.4), dur: S(0.25), mode: MODE.POP }, wv(1));
      sub.box('wood', -xs, xs, p1[1] - 0.025, p1[1] + 0.025, p1[2] - 0.03, p1[2] + 0.03, { t: ts + S(0.4), dur: S(0.25), mode: MODE.POP }, wv(1));
    }
    // the hip beam inside, from the post top up under the hip toward the apex
    for (let g = 0; g < 3; g++) {
      const q0 = fr.at(1, 0.22 + g * 0.22, -0.2), q1 = fr.at(1, 0.22 + (g + 1) * 0.22, -0.2);
      const d = sub3(q1, q0);
      sub.add('wood', mid(q0, q1), rotZ(d[0], d[1], d[2]), [0.14, 0.18, Math.hypot(d[0], d[1], d[2]) + 0.04], { t: S(2.3 + k * 0.04), dur: S(0.3), mode: MODE.POP }, wv(2));
    }
    roofFace(sub, { ...f, t0: S(2.8 + k * 0.12), tR: S(2.4 + k * 0.04), tH: S(4.1 + k * 0.05) });
    merge(L, sub, yaw);
  }
  // the crown (宝顶): a turned pot of fired clay on a drum
  turned(L, f.yt - 0.12, [[0.5, 0.16], [0.4, 0.08], [0.3, 0.1], [0.42, 0.14], [0.48, 0.12], [0.4, 0.1], [0.22, 0.1], [0.3, 0.16], [0.24, 0.1], [0.08, 0.24]], S(4.7), S, [0.04, 0, 0.5, 0.5]);
  L.sketch([0, f.yt + 0.6, 0], [0, 0, 0], [0.45, 1.3, 0.45]);
  return L;
}
