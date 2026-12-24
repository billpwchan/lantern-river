// Ivy on old walls, wisteria on pergolas, walls and bridges.
import { bridgeLayout } from '../../town/bridge.js';
import { smooth, rngf, wisteriaBridge } from './species.js';
import { VIEWS, seen } from './sight.js';

// ------------------------------------------------------------------ the forest of the town
// wall wisteria builds: seed, wall width and height (m)
export const WISTERIA_WALLS = [[101, 5.0, 4.6], [102, 7.0, 5.0], [103, 4.0, 4.2]];
export const GAP_FLOWERS = ['crab', 'magnolia', 'pomegranate', 'crab', 'maple'];
export const BRIDGE_VINES = 3;

// 10. Boston ivy (爬山虎) on about one old wall in seven: side walls, gable ends and backs with open ground in front,
// most of them where the opening view looks
export function plantIvy(trees, site, blocked, town, R, vined = new Set()) {
  const { heightAt } = site;
  const walls = [];
  for (const b of town.buildings) {
    if (b.type !== 'house' || !b.walls) continue;
    for (const w of b.walls) {
      if (vined.has(w)) continue;
      const [cx, cy, cz] = w.c, [nx, , nz] = w.n;
      if (w.w < 3 || w.h < 2.6) continue;
      const fx = cx + nx * 1.2, fz = cz + nz * 1.2;
      if (blocked(fx, fz, 0.5) || heightAt(fx, fz) < b.y - 0.5) continue;
      const cam = VIEWS[0].position, d = Math.hypot(cam.x - cx, cam.z - cz);
      const face = (nx * (cam.x - cx) + nz * (cam.z - cz)) / d;
      walls.push({ w, b, v: (face > 0.2 ? 1 : 0) * (1 - smooth(d, 40, 120)) + 0.5 * R() });
    }
  }
  walls.sort((a, b) => b.v - a.v);
  const n = Math.round(town.buildings.filter((b) => b.type === 'house').length * 3 * 0.15);
  const sets = [[4.2, 5.2], [5.5, 4.4], [3.2, 5.6], [6.4, 5.0]];
  for (const { w, b } of walls.slice(0, n)) ivyOn(trees, b, w, R);
}

// ivy on one wall: one fan or two of the builds that best fit its width, scaled to its height
const IVY_SETS = [[4.2, 5.2], [5.5, 4.4], [3.2, 5.6], [6.4, 5.0]];
function ivyOn(trees, b, w, R) {
  const [cx, cy, cz] = w.c, [nx, , nz] = w.n;
  const yaw = Math.atan2(nx, nz), tx = nz, tz = -nx;
  const fans = w.w > 8 && R() < 0.5 ? 2 : 1;
  for (let f = 0; f < fans; f++) {
    let k = Math.floor(R() * 4);
    for (let j = 0; j < 4 && IVY_SETS[k][0] > w.w - 0.6; j++) k = (k + 1) % 4;
    const s = Math.min(1.1, Math.max(0.6, (w.h * (0.75 + 0.2 * R())) / IVY_SETS[k][1]));
    const room = Math.max(0, w.w / 2 - (IVY_SETS[k][0] * s) / 2 - 0.2);
    const off = fans === 2 ? (f ? 1 : -1) * room * (0.6 + 0.4 * R()) : (R() - 0.5) * 2 * room;
    const t = trees.add('ivy', cx + tx * off + nx * 0.05, cy - w.h / 2 - 0.3, cz + tz * off + nz * 0.05, yaw, s, k);
    t.host = b; t.wall = w;
  }
}
function wisteriaOnWall(trees, b, w) {
  const [cx, cy, cz] = w.c, [nx, , nz] = w.n;
  let k = 0, best = 1e9;
  WISTERIA_WALLS.forEach(([, ww], i) => { const e = Math.abs(ww - (w.w - 0.4)) + (ww > w.w - 0.2 ? 5 : 0); if (e < best) { best = e; k = i; } });
  const s = Math.min(1.15, Math.max(0.75, w.h / WISTERIA_WALLS[k][2]));
  const t = trees.add('wisteria', cx + nx * 0.06, cy - w.h / 2 - 0.25, cz + nz * 0.06, Math.atan2(nx, nz), s, k);
  t.host = b; t.wall = w;
}
// along the balustrade on the side the street view sees, rooted at the bank nearer it
function wisteriaOnBridge(trees, b) {
  if (!b.spec) return;
  const lay = bridgeLayout(b.spec), hx = b.spec.width / 2;
  const c = Math.cos(b.yaw), sn = Math.sin(b.yaw);
  // the bridge's own +x and +z in the world
  const ex = [c, -sn], ez = [sn, c];
  const cam = VIEWS[1].position, dx = cam.x - b.x, dz = cam.z - b.z;
  const sx = dx * ex[0] + dz * ex[1] > 0 ? 1 : -1, sz = dx * ez[0] + dz * ez[1] > 0 ? 1 : -1;
  const t = trees.addBuilt('wisteria', [0, 1, 2].map((l) => wisteriaBridge(Math.round(b.x * 13 + b.z), l, lay, hx, sx, sz)), b.x, 0, b.z, b.yaw);
  if (t) t.host = b;
}
// a building rebuilt: as many climbers as it had go back on its walls as they are now, biggest walls first
export function climbOn(trees, b, had) {
  if (b.type === 'bridge') { if (had.some((h) => h.species === 'wisteria')) wisteriaOnBridge(trees, b); return; }
  if (!b.walls) return;
  const R = rngf(Math.floor(Math.abs(b.x * 7 + b.z * 13)) + 5);
  const walls = b.walls.filter((w) => w.w >= 3 && w.h >= 2.6).sort((p, q) => q.w * q.h - p.w * p.h);
  const kinds = [];
  for (const h of had) if (!kinds.some((k) => k.wall === h.wall)) kinds.push(h);
  kinds.forEach((h, i) => {
    const w = walls[i];
    if (!w) return;
    if (h.species === 'wisteria' && w.w >= 3.6) wisteriaOnWall(trees, b, w);
    else ivyOn(trees, b, w, R);
  });
}

// 10b. wisteria (紫藤): on the two or three old walls the views see best, facing them over open ground, and along the
// balustrade of each stone bridge on the side the street sees, rooted at the bank nearer it
export function plantWisteria(trees, site, blocked, town, R) {
  const { heightAt } = site;
  const used = new Set();
  const walls = [];
  for (const b of town.buildings) {
    if (b.type !== 'house' || !b.walls) continue;
    for (const w of b.walls) {
      const [cx, cy, cz] = w.c, [nx, , nz] = w.n;
      if (w.w < 3.6 || w.h < 3.4) continue;
      const fx = cx + nx * 1.5, fz = cz + nz * 1.5;
      if (blocked(fx, fz, 0.6) || heightAt(fx, fz) < b.y - 0.5) continue;
      let v = 0;
      for (const k of [0, 1]) {
        const cam = VIEWS[k].position, d = Math.hypot(cam.x - cx, cam.z - cz);
        const face = (nx * (cam.x - cx) + nz * (cam.z - cz)) / d;
        // facing the view and near it; seen whole counts double
        v = Math.max(v, smooth(face, 0.2, 0.7) * (0.35 + 0.65 * seen(town, k, cx + nx * 0.4, cy - w.h / 2, cz + nz * 0.4, w.h, b)) * (1 - smooth(d, 40, 110)));
      }
      if (v > 0.1) walls.push({ w, b, v: v + 0.15 * R() });
    }
  }
  walls.sort((a, b) => b.v - a.v);
  const picked = [];
  for (const it of walls) {
    if (picked.length >= 3) break;
    if (picked.some((p) => p.b === it.b || Math.hypot(p.w.c[0] - it.w.c[0], p.w.c[2] - it.w.c[2]) < 12)) continue;
    picked.push(it);
  }
  for (const { w, b } of picked) { wisteriaOnWall(trees, b, w); used.add(w); }
  for (const b of town.buildings) if (b.type === 'bridge') wisteriaOnBridge(trees, b);
  return used;
}
