// The town's site: canals with granite walls, a lake with a soft shore, land, fields and the hills around.
// Everything that asks "where is the water" asks here, so terrain, walls, lanes, placement and boats agree.
import * as THREE from 'three';

export const SITE = 200; // half-extent of the playable square, metres
export const LAND_Y = 1.2; // town ground above the water
export const BED_Y = -1.7;
export const LANE_W = 3.2; // paved bank lane (河街) behind every canal wall

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// value noise for the land
function hash(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, z) => vnoise(x, z) * 0.5 + vnoise(x * 2.1 + 5.3, z * 2.1 - 1.7) * 0.3 + vnoise(x * 4.3 - 2.9, z * 4.3 + 8.1) * 0.2;

// centripetal-ish Catmull-Rom through control points, resampled every `step` metres
function smoothLine(pts, step = 1.5) {
  const out = [];
  const P = [pts[0], ...pts, pts[pts.length - 1]];
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// canals: centre lines and half-widths. The main canal (市河) crosses the site; a branch runs south to the lake;
// a narrower one runs north past the back lanes.
const CANAL_DEFS = [
  { id: 'main', hw: 7.5, pts: [[-260, -10], [-170, -2], [-100, 6], [-45, -6], [0, 0], [50, 9], [110, 4], [170, -8], [260, -14]] },
  { id: 'south', hw: 5.5, pts: [[3, 4], [6, 34], [-4, 66], [-22, 96], [-42, 118]] },
  { id: 'north', hw: 5, pts: [[-72, 0], [-78, -36], [-70, -74], [-80, -112], [-96, -150], [-104, -260]] },
];
export const LAKE = { x: -62, z: 148, rx: 58, rz: 38 };

export const CANALS = CANAL_DEFS.map((c) => {
  const line = smoothLine(c.pts, 1.5);
  const seg = [];
  let run = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz);
    seg.push({ ax: a[0], az: a[1], dx, dz, L, s0: run, minx: Math.min(a[0], b[0]), maxx: Math.max(a[0], b[0]), minz: Math.min(a[1], b[1]), maxz: Math.max(a[1], b[1]) });
    run += L;
  }
  return { ...c, line, seg, length: run };
});

// segments bucketed in 20 m cells (each within 14 m of its cell), for the short-range queries terrain and walls make
const CELL = 20, NEAR = 14;
const grid = new Map();
for (const c of CANALS)
  for (const s of c.seg) {
    const i0 = Math.floor((s.minx - NEAR) / CELL), i1 = Math.floor((s.maxx + NEAR) / CELL);
    const j0 = Math.floor((s.minz - NEAR) / CELL), j1 = Math.floor((s.maxz + NEAR) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i * 4096 + j;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push([c, s]);
    }
  }

// and, for whoever looks farther, what lies within 40 m of each cell; past that, runs of eight segments with one box round each
const REACH = 40, wide = new Map();
for (const c of CANALS) {
  for (const s of c.seg) {
    const i0 = Math.floor((s.minx - REACH) / CELL), i1 = Math.floor((s.maxx + REACH) / CELL);
    const j0 = Math.floor((s.minz - REACH) / CELL), j1 = Math.floor((s.maxz + REACH) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i * 4096 + j;
      if (!wide.has(key)) wide.set(key, []);
      wide.get(key).push([c, s]);
    }
  }
  c.runs = [];
  for (let i = 0; i < c.seg.length; i += 8) {
    const L = c.seg.slice(i, i + 8);
    c.runs.push({ seg: L, minx: Math.min(...L.map((s) => s.minx)), maxx: Math.max(...L.map((s) => s.maxx)), minz: Math.min(...L.map((s) => s.minz)), maxz: Math.max(...L.map((s) => s.maxz)) });
  }
}

function testSeg(x, z, c, s, out) {
  const qx = x - s.ax, qz = z - s.az;
  const t = Math.max(0, Math.min(1, (qx * s.dx + qz * s.dz) / (s.L * s.L)));
  const fx = s.ax + s.dx * t, fz = s.az + s.dz * t;
  const d = Math.hypot(x - fx, z - fz);
  if (d < out.d) {
    out.d = d; out.canal = c; out.s = s.s0 + t * s.L;
    out.tx = s.dx / s.L; out.tz = s.dz / s.L; out.px = fx; out.pz = fz;
    out.side = (out.tx * (z - fz) - out.tz * (x - fx)) > 0 ? 1 : -1;
  }
}

const _hit = { d: 1e9, canal: null, s: 0, tx: 1, tz: 0, px: 0, pz: 0, side: 1 };
// nearest canal centre line: distance, the canal, arc length, unit tangent, foot point, which side (+1 left of flow).
// With maxD <= 14 only the local bucket is searched and nothing farther than maxD is reported.
export function nearestCanal(x, z, out = _hit, skip = null, maxD = 1e9) {
  out.d = maxD; out.canal = null;
  if (maxD <= NEAR) {
    const list = grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (list) for (const [c, s] of list) if (c !== skip) testSeg(x, z, c, s, out);
    return out;
  }
  // most askers stand near a canal: whatever the bucket finds within its reach is the nearest there is
  const near = grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
  if (near) {
    out.d = NEAR;
    for (const [c, s] of near) if (c !== skip) testSeg(x, z, c, s, out);
    if (out.canal) return out;
    out.d = maxD;
  }
  if (maxD <= REACH) {
    const list = wide.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (list) for (const [c, s] of list) if (c !== skip) testSeg(x, z, c, s, out);
    return out;
  }
  for (const c of CANALS) {
    if (c === skip) continue;
    for (const g of c.runs) {
      const pad = out.d;
      if (x < g.minx - pad || x > g.maxx + pad || z < g.minz - pad || z > g.maxz + pad) continue;
      for (const s of g.seg) testSeg(x, z, c, s, out);
    }
  }
  return out;
}

// signed distance to the canal water edge (negative in the water), from the nearest canal
export function canalEdge(x, z) {
  const h = nearestCanal(x, z);
  return h.canal ? h.d - h.canal.hw : 1e9;
}

export function lakeDist(x, z) {
  // ellipse with a wandering shore
  const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz;
  const a = Math.atan2(dz, dx);
  const wob = 1 + 0.12 * Math.sin(a * 3 + 0.7) + 0.07 * Math.sin(a * 5 - 1.3) + 0.05 * Math.sin(a * 9 + 2.1);
  const r = Math.hypot(dx, dz);
  return (r - wob) * Math.min(LAKE.rx, LAKE.rz);
}

const _h2 = { ..._hit }, _h3 = { ..._hit };
// ground height before anything is built
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  // town plateau, the fields a little lower, then the land rising into low hills
  let h = LAND_Y + (fbm(x * 0.02, z * 0.02) - 0.5) * 0.25;
  const out = THREE.MathUtils.smoothstep(r, 150, 230);
  h -= out * 0.35;
  // hills ring the plain: rounded near ranges, then taller ridges behind, lower where valleys open
  const hill = THREE.MathUtils.smoothstep(r, 270, 720);
  const ridge = 1 - Math.abs(fbm(x * 0.0035 + 3.1, z * 0.0035 - 2.2) * 2 - 1);
  h += Math.pow(hill, 1.6) * (10 + 70 * fbm(x * 0.005 + 3.1, z * 0.005 - 2.2) * (0.6 + 0.6 * ridge));
  const far = THREE.MathUtils.smoothstep(r, 900, 1900);
  h += far * (30 + 170 * ridge * fbm(x * 0.0016 - 1.7, z * 0.0016 + 4.4));
  // canals: carved a little wider than the water so the slope hides behind the granite wall, then back up under the lane
  const c = nearestCanal(x, z, _h2, null, 12);
  if (c.canal) {
    let e = c.d - c.canal.hw;
    // where two canals meet, the bank that is nearest need not be the nearer canal's: the wider one's wall may stand
    // closer, and the ground must hide behind that one too
    const o = nearestCanal(x, z, _h3, c.canal, 12);
    if (o.canal && o.d - o.canal.hw < e) { e = o.d - o.canal.hw; c.canal = o.canal; c.d = o.d; }
    if (e < 1.2) {
      const t = Math.max(0, Math.min(1, -e / c.canal.hw));
      const bed = BED_Y + 0.35 * (1 - t) * (1 - t);
      h = e < 0 ? bed : Math.min(h, bed + 0.4);
    } else if (e < 2.2) {
      const k = THREE.MathUtils.smoothstep(e, 1.2, 2.2);
      h = THREE.MathUtils.lerp(BED_Y + 0.4, Math.min(h, LAND_Y - 0.12), k);
    } else if (e < LANE_W + 0.35) {
      // under the lane's slabs
      h = Math.min(h, LAND_Y - 0.1);
    }
  }
  // lake: a soft muddy shore
  const ld = lakeDist(x, z);
  if (ld < 9) {
    const k = THREE.MathUtils.smoothstep(ld, -14, 9);
    const shore = THREE.MathUtils.lerp(-2.2, h, k);
    h = Math.min(h, shore + (fbm(x * 0.15, z * 0.15) - 0.5) * 0.25 * (1 - Math.abs(k - 0.5) * 2));
  }
  return h;
}

// the corners where a side canal's banks run into another's: on canal c's bank `side`, at arc length s, the bank goes on
// toward `dir`. Two entries for each corner, one for either bank
export const CORNERS = [];
for (const c of CANALS) for (const o of CANALS) {
  if (o === c || o.hw < c.hw) continue;
  for (const side of [-1, 1]) {
    const pt = (s) => {
      const g = c.seg.find((q) => s <= q.s0 + q.L) ?? c.seg[c.seg.length - 1], t = (s - g.s0) / g.L, tx = g.dx / g.L, tz = g.dz / g.L;
      return { x: g.ax + g.dx * t - tz * side * c.hw, z: g.az + g.dz * t + tx * side * c.hw, tx, tz };
    };
    const wet = (s) => { const p = pt(s), h = nearestCanal(p.x, p.z, { ..._hit }, c); return h.canal === o ? h.d - o.hw : 1; };
    if (wet(0) >= 0) continue;
    let a = 0, b = 30;
    for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (wet(m) < 0) a = m; else b = m; }
    const p = pt(b), h = nearestCanal(p.x, p.z, { ..._hit }, c);
    // which way along the other's bank the land lies: away from the side canal's middle
    const q = pt(b), mx = q.x + q.tz * side * c.hw, mz = q.z - q.tx * side * c.hw;
    const dir = (p.x - mx) * h.tx + (p.z - mz) * h.tz > 0 ? 1 : -1;
    // the way into the land between the two walls (their landward normals' middle), and the angle between the walls
    const nx = -p.tz * side - h.tz * h.side, nz = p.tx * side + h.tx * h.side, nl = Math.hypot(nx, nz);
    const at = { x: p.x, z: p.z, bx: nx / nl, bz: nz / nl, angle: Math.acos((p.tx * h.tx + p.tz * h.tz) * dir) };
    CORNERS.push({ canal: c, side, s: b, dir: 1, ...at }, { canal: o, side: h.side, s: h.s, dir, ...at });
  }
}

// is this ground part of the walled canal network (wall, lane) rather than buildable land?
export function laneZone(x, z) {
  const c = nearestCanal(x, z);
  if (!c.canal) return false;
  const e = c.d - c.canal.hw;
  return e < LANE_W + 0.2;
}

export function seeded(seed) { return rng(seed); }
