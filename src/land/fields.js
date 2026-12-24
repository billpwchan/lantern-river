// The farmland round the town, shared by the ground and the crops standing on it. Blocks are irregular cells of a
// jittered 120 m grid, each farmed at its own angle and bounded by a path or an irrigation ditch; inside, strips of
// uneven width are cut into plots of uneven length by bunds (田埂), the lines bent a little by a slow warp so nothing
// runs ruler-straight. Each plot keeps one rotation of crops through the year.
// The layout is worked out once, on the CPU, into textures; the shaders only look it up.
// lrField(p, w) -> (rotation 0..5, bund 0..1 (2 on a block path), in-plot 0..1, plot hash), and fills the lr* globals.
// Rotations: 0 rapeseed then rice, 1 paddy (flooded seedlings or milk vetch in spring), 2 vegetables, 3 wheat then rice,
// 4 mulberry rows, 5 fallow meadow.
import { breathe, due } from '../engine/breathe.js';
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { nearestCanal, lakeDist, heightAt, SITE, LANE_W } from './site.js';

// the baked square, metres from the centre (fields end by 320 m, the warp adds up to 6), and its texels
const HALF = 336;
const N = 768;
const TS = (2 * HALF) / N;
const B = 120;

const fract = (x) => x - Math.floor(x);
// the same hash the shaders use (lrHash12)
export function hash12(x, y) {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = fract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fract((a + b) * c);
}
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash12(ix, iy), b = hash12(ix + 1, iy), c = hash12(ix, iy + 1), d = hash12(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function warp(x, y, out) {
  out[0] = (vnoise(x * 0.009 + 3.1, y * 0.009 + 3.1) - 0.5) * 10 + (vnoise(x * 0.04 + 1.3, y * 0.04 + 1.3) - 0.5) * 1.2;
  out[1] = (vnoise(x * 0.009 - 5.7, y * 0.009 - 5.7) - 0.5) * 10 + (vnoise(x * 0.04 - 2.9, y * 0.04 - 2.9) - 0.5) * 1.2;
}
const cut = (k, s, seed) => (k + (hash12(k, seed) - 0.5) * 0.56) * s;

// the field layout at a warped point q: block, strip, plot
// feature points of the block grid, one per 120 m cell, hashed once
const CELLS = Math.ceil(HALF / B) + 3;
const fpx = new Float64Array((2 * CELLS) ** 2), fpy = new Float64Array((2 * CELLS) ** 2);
for (let j = -CELLS; j < CELLS; j++)
  for (let i = -CELLS; i < CELLS; i++) {
    const t = (j + CELLS) * 2 * CELLS + (i + CELLS);
    fpx[t] = 0.18 + 0.64 * hash12(i + 1.7, j + 1.7);
    fpy[t] = 0.18 + 0.64 * hash12(i + 8.3, j + 8.3);
  }
// per block: angle, its cosine and sine, strip width, seed, the rotation it leans to
const BK = 2 * CELLS;
const blk = new Float64Array(BK * BK * 6);
for (let j = -CELLS; j < CELLS; j++)
  for (let i = -CELLS; i < CELLS; i++) {
    const t = ((j + CELLS) * BK + (i + CELLS)) * 6;
    const ang = (hash12(i + 4.7, j + 4.7) - 0.5) * 1.7;
    blk[t] = ang; blk[t + 1] = Math.cos(ang); blk[t + 2] = Math.sin(ang);
    blk[t + 3] = 10 + 10 * hash12(i + 1.3, j + 1.3);
    blk[t + 4] = i * 7 + j * 13;
    blk[t + 5] = hash12(i + 21.7, j + 21.7);
  }
const px = new Float64Array(9), py = new Float64Array(9);
// the block at a warped point q: o.mi (nearest of the nine), o.blockE (signed), o.ditch, and its feature point
function block(qx, qy, o) {
  const gx = Math.floor(qx / B), gy = Math.floor(qy / B), fx = qx / B - gx, fy = qy / B - gy;
  let d1 = 9, mi = 4;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const idx = (j + 1) * 3 + (i + 1);
      const t = (gy + j + CELLS) * 2 * CELLS + (gx + i + CELLS);
      const rx = i + fpx[t] - fx, ry = j + fpy[t] - fy;
      px[idx] = rx; py[idx] = ry;
      const d = rx * rx + ry * ry;
      if (d < d1) { d1 = d; mi = idx; }
    }
  const mrx = px[mi], mry = py[mi];
  const midx = gx + (mi % 3) - 1, midy = gy + Math.floor(mi / 3) - 1;
  let be = 9, nidx = midx, nidy = midy;
  for (let k = 0; k < 9; k++) {
    if (k === mi) continue;
    const dx = px[k] - mrx, dy = py[k] - mry;
    const L = Math.max(Math.sqrt(dx * dx + dy * dy), 1e-4);
    const d = (0.5 * (mrx + px[k]) * dx + 0.5 * (mry + py[k]) * dy) / L;
    if (d < be) { be = d; nidx = gx + (k % 3) - 1; nidy = gy + Math.floor(k / 3) - 1; }
  }
  // signed so that the two blocks either side of an edge disagree: linear across it, so the texture can filter it
  o.blockE = be * B * (midx * 1000 + midy > nidx * 1000 + nidy ? 1 : -1);
  o.ditch = hash12(midx + nidx + 0.37, midy + nidy + 0.37) >= 0.62 ? 1 : 0;
  o.midx = midx; o.midy = midy;
  o.bcx = qx + mrx * B; o.bcy = qy + mry * B;
}
// strip and plot within the block
function layout(qx, qy, o) {
  block(qx, qy, o);
  const midx = o.midx, midy = o.midy;
  const b = ((midy + CELLS) * BK + (midx + CELLS)) * 6;
  const ang = blk[b], ca = blk[b + 1], sa = blk[b + 2], sw = blk[b + 3], seed = blk[b + 4];
  const vx = qx - o.bcx, vy = qy - o.bcy;
  const lx = ca * vx + sa * vy, ly = -sa * vx + ca * vy;
  let k = Math.floor(lx / sw);
  let xa = cut(k, sw, seed), xb = cut(k + 1, sw, seed);
  if (lx < xa) { k -= 1; xb = xa; xa = cut(k, sw, seed); } else if (lx > xb) { k += 1; xa = xb; xb = cut(k + 1, sw, seed); }
  const sl = 26 + 34 * hash12(k, seed + 3);
  const off = hash12(k, seed + 5) * sl;
  const qy2 = ly + off;
  const sd = seed + k * 3.7;
  let m = Math.floor(qy2 / sl);
  let ya = cut(m, sl, sd), yb = cut(m + 1, sl, sd);
  if (qy2 < ya) { m -= 1; yb = ya; ya = cut(m, sl, sd); } else if (qy2 > yb) { m += 1; ya = yb; yb = cut(m + 1, sl, sd); }
  o.lx = lx - xa; o.ly = qy2 - ya;
  o.dx = xb - xa; o.dy = yb - ya;
  o.xa = xa; o.ya0 = ya - off; o.ca = ca; o.sa = sa; o.k = k; o.m = m;
  o.ang = ang;
  const h = hash12(k + midx * 13.1, m + midy * 13.1);
  o.h = h;
  o.h2 = hash12(m + midx * 5.3 + 2, k + midy * 5.3 + 2);
  const hc = h < 0.62 ? blk[b + 5] : h;
  o.crop = hc < 0.4 ? 0 : hc < 0.62 ? 1 : hc < 0.76 ? 2 : hc < 0.88 ? 3 : hc < 0.94 ? 4 : 5;
}

// the paddies farmed by the town's farmsteads, as the shaders see them: centre x, z, plot hash, work done (0..1)
const WORK_N = 12;
const WORK_U = { value: Array.from({ length: WORK_N }, () => new THREE.Vector4(-1e5, -1e5, -1, 0)) };

let baked = null;
// lrPlot (nearest, at warped points): plot-local x, y of the texel centre, plot size x, y
// lrMeta (nearest, at warped points): block angle, rotation, plot hash, second plot hash
// lrWarpT (linear, at unwarped points): the warp, the signed distance to the block edge there, ditch
async function bake() {
  const plot = new Float32Array(N * N * 4);
  const meta = new Float32Array(N * N * 4);
  const wt = new Float32Array(N * N * 4);
  const o = {};
  const w = [0, 0];
  // the warp is smooth over tens of metres: worked out every fourth texel and interpolated (the texture is the warp)
  const WC = N / 4 + 1;
  const wc = new Float64Array(WC * WC * 2);
  for (let j = 0; j < WC; j++)
    for (let i = 0; i < WC; i++) {
      warp((i * 4 + 0.5) * TS - HALF, (j * 4 + 0.5) * TS - HALF, w);
      wc[(j * WC + i) * 2] = w[0]; wc[(j * WC + i) * 2 + 1] = w[1];
    }
  for (let j = 0; j < N; j++) {
    if (due()) await breathe();
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * TS - HALF, y = (j + 0.5) * TS - HALF;
      const t = (j * N + i) * 4;
      layout(x, y, o);
      plot[t] = o.lx; plot[t + 1] = o.ly; plot[t + 2] = o.dx; plot[t + 3] = o.dy;
      meta[t] = o.ang; meta[t + 1] = o.crop; meta[t + 2] = o.h; meta[t + 3] = o.h2;
      const ci = Math.min(i >> 2, WC - 2), cj = Math.min(j >> 2, WC - 2), fi = (i - ci * 4) / 4, fj = (j - cj * 4) / 4;
      for (let c = 0; c < 2; c++) {
        const a = wc[(cj * WC + ci) * 2 + c], b2 = wc[(cj * WC + ci + 1) * 2 + c];
        const c2 = wc[((cj + 1) * WC + ci) * 2 + c], d = wc[((cj + 1) * WC + ci + 1) * 2 + c];
        w[c] = (a + (b2 - a) * fi) * (1 - fj) + (c2 + (d - c2) * fi) * fj;
      }
      block(x + w[0], y + w[1], o);
      wt[t] = w[0]; wt[t + 1] = w[1]; wt[t + 2] = o.blockE; wt[t + 3] = o.ditch;
    }
  }
  await breathe();
  const tex = (data, filter, type) => {
    const tx = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, type);
    tx.minFilter = tx.magFilter = filter;
    tx.generateMipmaps = false;
    tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
    tx.needsUpdate = true;
    return tx;
  };
  const half = (f32) => { const u = new Uint16Array(f32.length); for (let i = 0; i < f32.length; i++) u[i] = THREE.DataUtils.toHalfFloat(f32[i]); return u; };
  return {
    lrPlot: { value: tex(plot, THREE.NearestFilter, THREE.FloatType) },
    lrMeta: { value: tex(half(meta), THREE.NearestFilter, THREE.HalfFloatType) },
    lrWarpT: { value: tex(half(wt), THREE.LinearFilter, THREE.HalfFloatType) },
    lrWork: WORK_U,
  };
}
// the uniforms every material that includes FIELD_GLSL must carry
export function fieldUniforms() { return baked; }
// made once, before the ground that wears them (main.js)
export async function layFields() {
  if (baked) return;
  baked = await bake();
  if (due()) await breathe();
  indexPlots();
}

export const FIELD_GLSL = /* glsl */ `
uniform sampler2D lrPlot, lrMeta, lrWarpT;
uniform vec4 lrWork[${WORK_N}];
vec2 lrL;       // plot-local metres: x across the strip, y along it
vec2 lrDim;     // plot size, metres
vec2 lrEdgeN;   // world direction out of the plot through its nearest edge
float lrEdge;   // metres to the plot's nearest edge
float lrBlockE; // metres to the block's edge
float lrDitch;  // 1 where the block edge is an irrigation ditch
float lrAng;    // the block's angle
float lrPlotH2; // a second hash for the plot

vec4 lrField(vec2 p, float w) {
  const float HALF = ${HALF.toFixed(1)}, TS = ${TS.toFixed(6)};
  vec4 W = texture2D(lrWarpT, (p + HALF) / (2.0 * HALF));
  vec2 q0 = p + W.xy;
  ivec2 ti = clamp(ivec2(floor((q0 + HALF) / TS)), ivec2(0), ivec2(${N - 1}));
  vec4 P = texelFetch(lrPlot, ti, 0), M = texelFetch(lrMeta, ti, 0);
  float ca = cos(M.x), sa = sin(M.x);
  mat2 R = mat2(ca, -sa, sa, ca);
  vec2 L = P.xy + R * (q0 - ((vec2(ti) + 0.5) * TS - HALF));
  // the texel's centre can lie in the next plot over: step toward the edge the point is past and look again
  for (int it = 0; it < 2; it++) {
    vec2 o = vec2(L.x < 0.0 ? -1.0 : (L.x > P.z ? 1.0 : 0.0), L.y < 0.0 ? -1.0 : (L.y > P.w ? 1.0 : 0.0));
    if (o.x == 0.0 && o.y == 0.0) break;
    vec2 d = o * R;
    ti = clamp(ti + ivec2(sign(d) * step(0.38, abs(d))), ivec2(0), ivec2(${N - 1}));
    P = texelFetch(lrPlot, ti, 0); M = texelFetch(lrMeta, ti, 0);
    ca = cos(M.x); sa = sin(M.x);
    R = mat2(ca, -sa, sa, ca);
    L = P.xy + R * (q0 - ((vec2(ti) + 0.5) * TS - HALF));
  }
  lrL = L;
  lrDim = P.zw;
  lrAng = M.x;
  lrPlotH2 = M.w;
  lrBlockE = abs(W.z);
  lrDitch = step(0.5, W.w);
  float ex = min(L.x, P.z - L.x), ey = min(L.y, P.w - L.y);
  float e = max(min(ex, ey), 0.0);
  vec2 nb = ex < ey ? vec2(L.x < P.z - L.x ? -1.0 : 1.0, 0.0) : vec2(0.0, L.y < P.w - L.y ? -1.0 : 1.0);
  lrEdgeN = nb * R;
  // the block edge also bounds the plot
  float bEdge = lrBlockE - (lrDitch > 0.5 ? 1.5 : 0.9);
  if (bEdge < e) { e = bEdge; }
  lrEdge = e;
  // bunds are 0.45 m of grass; the block edge a 1.4 m path or a ditch with its banks
  float bund = 1.0 - smoothstep(0.2, 0.3, e);
  float path = 1.0 - smoothstep(0.65, 0.8, lrBlockE);
  float inF = w * (1.0 - max(bund, path)) * step(0.0, bEdge + 0.25);
  return vec4(M.y, max(bund, path * 2.0) * w, inF, M.z);
}
// a paddy someone farms: how far this season's work has gone over it (0..1), -1 if no one works it. hs is lrField's
// plot hash (the half float the texture holds); the centre test keeps a far plot with the same hash out
float lrTend(vec2 p, float hs) {
  for (int i = 0; i < ${WORK_N}; i++) {
    vec4 w = lrWork[i];
    // the slots are filled from the first: an empty one ends the list
    if (w.z < 0.0) break;
    if (abs(w.z - hs) < 1e-6 && distance(p, w.xy) < 45.0) return w.w;
  }
  return -1.0;
}
// 1 where the work has passed: transplanting and reaping go up the strip from its near end, the line of workers a
// little ragged
float lrWorkDone(float tp, float hs) {
  float front = tp * (lrDim.y + 1.2) - 0.6 + (fract(sin(floor(lrL.x / 1.1) * 12.9898 + hs * 78.233) * 43758.5453) - 0.5) * 0.9;
  return 1.0 - smoothstep(front - 0.08, front + 0.08, lrL.y);
}
// kitchen gardens (菜地) on the town's spare ground, laid out on the same plots as the fields: about half the plots are
// gardens, cut across into strips a few metres long, one crop to a strip, a trodden path between strips, now and then a
// strip left to grass. -> (cover, crop 0..1, 1 if the strip is freshly dug, 1 on a path); lrGL is the point in its strip
vec2 lrGL;
vec4 lrGarden(vec2 p, float w) {
  vec4 F = lrField(p, w);
  if (F.z < 0.01 || fract(lrPlotH2 * 7.31) > 0.5) return vec4(0.0);
  float sw = 2.8 + 2.6 * fract(lrPlotH2 * 3.7);
  float si = floor(lrL.y / sw);
  float sy = lrL.y - si * sw;
  float sh = fract(sin(si * 12.9898 + lrPlotH2 * 78.233) * 43758.5453);
  lrGL = vec2(lrL.x, sy);
  float path = 1.0 - smoothstep(0.2, 0.3, min(sy, sw - sy));
  return vec4(F.z * step(sh, 0.9), fract(sh * 7.3), step(0.78, sh), path);
}
// rows across a strip run along its length; px is metres per pixel, so rows too fine to draw fade to their mean
float lrRowsAA(float x, float pitch, float px) {
  float r = abs(fract(x / pitch) - 0.5) * 2.0;
  return mix(r, 0.5, smoothstep(0.25, 0.7, px / pitch));
}
`;

// Paddies as places of work. A farmstead claims the nearest rice plots (rotations 0, 1, 3) that lie on open farmland;
// farmers transplant them in spring and reap them in autumn, the work sweeping up each plot in turn, and weed or mend
// bunds the rest of the year. The game drives it: farm.work(farmers, game days) each tick; farm.spot(i, n) is where
// farmer i of n stands and what they do. Claims go in the order farms are made, so the same town claims the same
// plots on every load.
const _w = [0, 0], _o = {}, _hit = { d: 0 };
const smooth = THREE.MathUtils.smoothstep;
// the farmland weight the ground and crops use (sitetex A outside the fields' fade)
function farmland(x, z) {
  let a = 1;
  if (Math.max(Math.abs(x), Math.abs(z)) <= SITE - 2) {
    const c = nearestCanal(x, z, _hit, null, 40);
    const e = c.canal ? c.d - c.canal.hw : 99;
    a = smooth(e, LANE_W + 10, LANE_W + 18) * smooth(lakeDist(x, z), 8, 16) * (heightAt(x, z) > 0.5 ? 1 : 0);
  }
  return a * (1 - smooth(Math.hypot(x, z), 250, 320));
}
function layoutAt(x, z) {
  warp(x, z, _w);
  layout(x + _w[0], z + _w[1], _o);
  return _o;
}
// a point standing in a paddy's water (where nothing but rice is planted)
export const inPaddy = (x, z) => farmland(x, z) > 0.4 && layoutAt(x, z).crop === 1;
const plotId = (o) => o.midx + ',' + o.midy + ',' + o.k + ',' + o.m;
// a point of plot P (u across the strip, v along it, metres) in the world: the layout is drawn at warped points, so
// the warp is taken back off by a fixed-point step
function plotPoint(P, u, v, out) {
  const lx = P.xa + u, ly = P.ya0 + v;
  const qx = P.bcx + P.ca * lx - P.sa * ly, qz = P.bcy + P.sa * lx + P.ca * ly;
  warp(qx, qz, _w);
  let x = qx - _w[0], z = qz - _w[1];
  for (let it = 0; it < 2; it++) { warp(x, z, _w); x = qx - _w[0]; z = qz - _w[1]; }
  out.x = x; out.z = z;
  return out;
}
const CLAIMED = new Map();
const FARMS = [];
const blocked = (x, z, buildings) => buildings.some((b) => {
  if (!b.fp) return false;
  const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), sn = Math.sin(b.yaw);
  return Math.abs(dx * c - dz * sn) < b.fp.hx + 1.5 && Math.abs(dx * sn + dz * c) < b.fp.hz + 1.5;
});
// every rice plot that lies on open farmland, worked out once behind the loader (the scan would cost a frame its
// budget each time a farmstead went up): its frame, centre and 25 sample points; only the buildings are checked live
let PLOTS = null, MULB = null;
function indexPlots() {
  const seen = new Map(), mulb = new Map();
  const R = 300, st = 4;
  for (let z = -R; z <= R; z += st)
    for (let x = -R; x <= R; x += st) {
      if (x * x + z * z > R * R) continue;
      const o = layoutAt(x, z);
      if (o.crop === 4) {
        const id = plotId(o);
        if (!mulb.has(id)) mulb.set(id, { id, xa: o.xa, ya0: o.ya0, ca: o.ca, sa: o.sa, bcx: o.bcx, bcy: o.bcy, w: o.dx, l: o.dy });
        continue;
      }
      // the rice plots: paddies, and the rapeseed and wheat plots that go to rice after them
      if (o.crop !== 0 && o.crop !== 1 && o.crop !== 3) continue;
      const id = plotId(o);
      if (seen.has(id) || o.dx * o.dy < 180) continue;
      seen.set(id, { id, xa: o.xa, ya0: o.ya0, ca: o.ca, sa: o.sa, bcx: o.bcx, bcy: o.bcy, w: o.dx, l: o.dy, ang: o.ang, h: o.h, rot: o.crop });
    }
  MULB = [...mulb.values()];
  PLOTS = [];
  const p = { x: 0, z: 0 };
  for (const P of seen.values()) {
    // on open farmland, and the layout there agrees it is this plot
    const pts = new Float32Array(50);
    let ok = 0;
    for (let b = 0; b < 5; b++)
      for (let a = 0; a < 5; a++) {
        plotPoint(P, 0.9 + (P.w - 1.8) * a / 4, 0.9 + (P.l - 1.8) * b / 4, p);
        const good = farmland(p.x, p.z) > 0.6 && plotId(layoutAt(p.x, p.z)) === P.id;
        if (good) { pts[ok * 2] = p.x; pts[ok * 2 + 1] = p.z; ok++; }
      }
    if (ok < 21) continue;
    P.pts = pts.subarray(0, ok * 2);
    plotPoint(P, P.w / 2, P.l / 2, p);
    P.x = p.x; P.z = p.z;
    P.area = P.w * P.l;
    P.hs = THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(P.h));
    // facing up the strip
    P.yaw = Math.atan2(-P.sa, P.ca);
    PLOTS.push(P);
  }
}
// the mulberry plots, each with the points its pollards stand on, on the rows the ground draws
export function mulberryPlots(row, step) {
  if (!MULB) indexPlots();
  const p = { x: 0, z: 0 }, out = [];
  for (const P of MULB) {
    P.pts = [];
    for (let u = row / 2; u < P.w - 0.8; u += row)
      for (let v = step / 2; v < P.l - 0.7; v += step) {
        if (u < 0.8 || v < 0.7) continue;
        plotPoint(P, u, v, p);
        if (farmland(p.x, p.z) > 0.6 && plotId(layoutAt(p.x, p.z)) === P.id) P.pts.push([p.x, p.z]);
      }
    if (P.pts.length < 6) continue;
    P.x = P.pts.reduce((s, q) => s + q[0], 0) / P.pts.length; P.z = P.pts.reduce((s, q) => s + q[1], 0) / P.pts.length;
    out.push(P);
  }
  return out;
}
export const fieldBlocked = (x, z, buildings) => blocked(x, z, buildings);
function findPaddies(x, z, n, buildings) {
  if (!PLOTS) indexPlots();
  const near = [];
  for (const P of PLOTS) {
    if (CLAIMED.has(P.id)) continue;
    const d = Math.hypot(P.x - x, P.z - z);
    if (d < 120) near.push({ P, d });
  }
  near.sort((a, b) => a.d - b.d || (a.P.id < b.P.id ? -1 : 1));
  const free = (P) => {
    let ok = P.pts.length / 2;
    for (let i = 0; i < P.pts.length && ok >= 21; i += 2) if (blocked(P.pts[i], P.pts[i + 1], buildings)) ok--;
    return ok >= 21;
  };
  // a paddy first, so there is transplanting in spring, then the nearest of the rest
  const out = [];
  const paddy = near.find((e) => e.P.rot === 1 && free(e.P));
  if (paddy) out.push(paddy.P);
  for (const e of near) {
    if (out.length >= n) break;
    if (e.P !== paddy?.P && free(e.P)) out.push(e.P);
  }
  return out;
}
const seasonNow = () => {
  const s = U.uSeason.value;
  return s.x >= s.y && s.x >= s.z && s.x >= s.w ? 0 : s.y >= s.z && s.y >= s.w ? 1 : s.z >= s.w ? 2 : 3;
};
// what a farmer does by season
const ACTS = ['plant', 'weed', 'reap', 'mend'];
export const farmState = { version: 0 };
// rec: the farmstead; buildings: town.buildings (plots under a house are passed over). -> farm
export function createFarm(rec, buildings, n = 2) {
  const plots = findPaddies(rec.x, rec.z, n, buildings);
  const farm = {
    rec, plots,
    season: seasonNow(),
    // work done this season, in plots (1.5 = the first done, the second half done)
    p: 0,
    active: false,
    t: 0,
    work(farmers, dDays) {
      const s = seasonNow();
      if (s !== farm.season) { farm.season = s; farm.p = 0; farm.active = false; farmState.version++; }
      if (farmers > 0 && !farm.active && plots.length) { farm.active = true; farmState.version++; }
      farm.t += dDays;
      // in spring only the paddies are planted out; rapeseed and wheat are weeded till they come off
      if (s === 0) while (farm.p < plots.length && plots[Math.floor(farm.p)].rot !== 1) farm.p = Math.floor(farm.p) + 1;
      if (farmers <= 0 || (s !== 0 && s !== 2) || farm.p >= plots.length) return;
      const P = plots[Math.min(plots.length - 1, Math.floor(farm.p))];
      // three farmers set out or cut a mu-sized plot in a day or so
      const before = farm.p;
      farm.p = Math.min(plots.length, farm.p + dDays * farmers * 260 / P.area);
      if (Math.floor(farm.p * 40) !== Math.floor(before * 40)) farmState.version++;
    },
    // where farmer i of n works now: {x, z, yaw, act} (act: plant, reap, weed, mend), or null with no paddy
    spot(i, n, out = {}) {
      if (!plots.length) return null;
      const s = farm.season, front = (s === 0 || s === 2) && farm.p < plots.length && (s === 2 || plots[Math.floor(farm.p)].rot === 1);
      if (front) {
        const k = Math.floor(farm.p), P = plots[k], v = (farm.p - k) * (P.l + 1.2) - 0.6;
        const u = 0.8 + (P.w - 1.6) * (i + 0.5) / Math.max(n, 1);
        // planters back away down the strip, facing the rows they set; reapers face the standing crop
        plotPoint(P, u, s === 0 ? Math.min(P.l - 0.4, v + 0.45) : Math.max(0.4, v - 0.55), out);
        out.yaw = s === 0 ? P.yaw + Math.PI : P.yaw;
      } else {
        // a new place in the paddies every couple of game hours
        const P = plots[i % plots.length], c = Math.floor(farm.t * 12 + i * 0.37);
        const hu = fract(Math.sin(c * 12.9898 + i * 4.1) * 43758.5453), hv = fract(Math.sin(c * 78.233 + i * 1.7) * 43758.5453);
        plotPoint(P, 0.8 + (P.w - 1.6) * hu, 0.8 + (P.l - 1.6) * hv, out);
        out.yaw = P.yaw + (hu > 0.5 ? Math.PI : 0);
      }
      out.act = front || s !== 0 ? ACTS[s] : 'weed';
      return out;
    },
    release() {
      for (const P of plots) if (CLAIMED.get(P.id) === farm) CLAIMED.delete(P.id);
      const k = FARMS.indexOf(farm);
      if (k >= 0) FARMS.splice(k, 1);
      farmState.version++;
    },
    save() { return { s: farm.season, p: Math.round(farm.p * 1000) / 1000, a: farm.active ? 1 : 0 }; },
    load(d) {
      if (!d) return;
      farm.season = d.s | 0; farm.p = Math.max(0, Math.min(plots.length, +d.p || 0)); farm.active = !!d.a;
      farmState.version++;
    },
  };
  for (const P of plots) CLAIMED.set(P.id, farm);
  FARMS.push(farm);
  farmState.version++;
  return farm;
}
// the plots being worked, nearest the view first, into the shaders' slots; fills list with {P, done} for the sheaves
export function syncWork(cx, cz, list) {
  const all = [];
  for (const f of FARMS) {
    if (!f.active) continue;
    f.plots.forEach((P, k) => all.push({ P, done: Math.max(0, Math.min(1, f.p - k)), d: (P.x - cx) ** 2 + (P.z - cz) ** 2, season: f.season }));
  }
  all.sort((a, b) => a.d - b.d);
  const W = WORK_U.value;
  for (let i = 0; i < WORK_N; i++) {
    const e = all[i];
    if (e) W[i].set(e.P.x, e.P.z, e.P.hs, e.done);
    else W[i].set(-1e5, -1e5, -1, 0);
  }
  if (list) { list.length = 0; for (let i = 0; i < Math.min(WORK_N, all.length); i++) list.push(all[i]); }
}
export { plotPoint };
