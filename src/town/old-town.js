// The old town (老街) that is already here when you arrive: unbroken rows of houses and teahouses along both banks of the
// market canal round the landing, gables all but touching, a lane left open here and there where a bridge can land, a
// few farmsteads further out, and the landmarks. Everything comes from fixed seeds, so it is the same on every load: a
// save keeps only what the player has changed (see README, "Two layouts").
import { breathe, due } from '../engine/breathe.js';
import { CANALS, LANE_W, canalEdge, seeded } from '../land/site.js';
import { houseWalls, houseSpec } from './house/plan.js';
import { planCorridors, canalFlights } from './house/corridors.js';
import { bridgeSpec } from './bridge.js';
import { stageSpec } from './stage.js';
import { pagodaSpec, pavilionSpec } from './tower.js';

// town: an empty Town; oldLayout: lay it as it was before 23 December 2026. Returns the runs of covered walk.
export async function layOldTown(town, kit, oldLayout) {
  const corridorSpans = [];
  const canals = Object.fromEntries(CANALS.map((c) => [c.id, c]));
  const pointAt = (c, s) => {
    for (const g of c.seg) if (s <= g.s0 + g.L) { const t = (s - g.s0) / g.L; return [g.ax + g.dx * t, g.az + g.dz * t, g.dx / g.L, g.dz / g.L]; }
    const g = c.seg[c.seg.length - 1];
    return [g.ax + g.dx, g.az + g.dz, g.dx / g.L, g.dz / g.L];
  };
  const arcOf = (c, x, z) => {
    let best = 1e9, sb = 0;
    for (const g of c.seg) {
      const t = Math.max(0, Math.min(1, ((x - g.ax) * g.dx + (z - g.az) * g.dz) / (g.L * g.L)));
      const d = Math.hypot(g.ax + g.dx * t - x, g.az + g.dz * t - z);
      if (d < best) { best = d; sb = g.s0 + t * g.L; }
    }
    return sb;
  };
  const rows = [
    ['main', -1, [-112, 3], [-80, -1]],
    ['main', -1, [-66, -4], [-21, -6]],
    ['main', -1, [-13, -4], [30, 8]],
    ['main', 1, [-66, -4], [-21, -6]],
    ['main', 1, [-13, -4], [2, 1]],
    ['south', 1, [3, 10], [4, 23]],
    ['south', 1, [4, 30], [-6, 62]],
    ['south', -1, [6, 31], [-2, 64]],
    ['main', -1, [36, 9], [64, 9]],
    ['north', 1, [-74, -8], [-77, -44]],
  ];
  const tea = { storeys: 2, shop: true, lantern: true, bays: 3 };
  let k = 0;
  // first lay the rows out without building (stand-ins in the town keep the spacing), so the covered corridors can
  // be planned across neighbours before any house goes up
  const nPlaced = town.buildings.length;
  const plan = [];
  for (const [id, side, a, b] of rows) {
    const c = canals[id];
    let s0 = arcOf(c, a[0], a[1]), s1 = arcOf(c, b[0], b[1]);
    if (s0 > s1) [s0, s1] = [s1, s0];
    let edge = s0, prev = null;
    while (edge < s1) {
      const spec = houseSpec(500 + k * 7, (k * 0.618) % 1 < 0.24 ? tea : {});
      k++;
      const hx = (spec.bays * spec.bayW) / 2 + 0.36;
      if (edge + 2 * hx > s1 + 1.5) break;
      const [px, pz, tx, tz] = pointAt(c, edge + hx);
      const nx = -tz * side, nz = tx * side;
      const f = town.suggest('house', px + nx * (c.hw + 8), pz + nz * (c.hw + 8), spec);
      let g = null;
      if (f.fp && f.canal === c) {
        // where the bank bends, keep the row's line: nudge along, turn toward the last house, or step back from the lane
        const yaws = [f.yaw];
        if (prev) yaws.push(Math.atan2(Math.sin(f.yaw) + Math.sin(prev.yaw), Math.cos(f.yaw) + Math.cos(prev.yaw)), prev.yaw);
        search: for (const d of [0, 0.3, 0.7, 1.2]) for (const yaw of yaws) for (const back of [0, 0.4, 0.9]) {
          const h = { ...f, yaw, x: f.x + tx * d + nx * back, z: f.z + tz * d + nz * back };
          if (town.fits(h)) { g = h; break search; }
        }
      }
      if (g) {
        // the houses round the landing are the oldest; fresh whitewash is for the edges of town
        if (spec.age < 0.4 && Math.hypot(g.x + 5, g.z + 12) < 40) spec.age = 0.5 + 0.15 * ((k * 0.37) % 1);
        prev = { type: 'house', x: g.x, y: town.groundY(g), z: g.z, yaw: g.yaw, fp: g.fp, canal: g.canal, side: g.side, spec, g, row: id + side + a[0], s: arcOf(c, g.x, g.z) };
        town.buildings.push(prev);
        plan.push(prev);
        edge = arcOf(c, g.x, g.z) + hx + 0.02;
      } else edge += 1.0;
    }
  }
  // the covered corridors (廊棚): on about half the houses of the market canal, in runs of two to five neighbours,
  // never where a bridge lands nor in front of a house set back from the lane
  const landings = [[-16, -2, 41], [5, 24, 42]].map(([x, z, sd]) => town.suggest('bridge', x, z, bridgeSpec(sd)));
  town.buildings.length = nPlaced;
  {
    const main = canals.main, rr = seeded(7701);
    const ok = (h) => {
      const hx = h.fp.hx, c = Math.cos(h.yaw), sn = Math.sin(h.yaw), zW = h.spec.depth / 2;
      for (const lx of [-hx, 0, hx]) {
        const e = canalEdge(h.x + lx * c + zW * sn, h.z - lx * sn + zW * c);
        const de = e - (LANE_W + 0.12 + h.fp.hz - zW);
        if (de < -0.25 || de > 1.0) return false;
      }
      for (const l of landings) if (l.ok && l.canal === main && Math.abs(l.s - h.s) < hx + l.fp.hx + 0.4) return false;
      return true;
    };
    const rowsOf = new Map();
    for (const h of plan) if (h.canal === main) { if (!rowsOf.has(h.row)) rowsOf.set(h.row, []); rowsOf.get(h.row).push(h); }
    for (const list of rowsOf.values()) {
      list.sort((p, q) => p.s - q.s);
      let i = 0;
      while (i < list.length) {
        let j = i;
        while (j < list.length && ok(list[j]) && (j === i || list[j].s - list[j - 1].s < list[j].fp.hx + list[j - 1].fp.hx + 1.6)) j++;
        if (j - i >= 2) {
          const len = Math.min(j - i, 2 + Math.floor(rr() * 4)), run = list.slice(i, i + len);
          // its open ends stop short of a bridge's landing
          const lim = [-Infinity, Infinity];
          for (const l of landings) {
            if (!l.ok || l.canal !== main) continue;
            if (l.s < run[0].s) lim[0] = Math.max(lim[0], l.s + l.fp.hx + 1.4);
            else lim[1] = Math.min(lim[1], l.s - l.fp.hx - 1.4);
          }
          corridorSpans.push(planCorridors(run, main, lim, canalFlights(kit)));
          i += len + 1;
        } else i = Math.max(i + 1, j);
      }
    }
  }
  for (const h of plan) { if (due()) await breathe(); const rec = town.place('house', h.g, h.spec, 0, { instant: true }); rec.walls = houseWalls(rec); }
  // where the corridors run ({canal, sgn: bank side, s0, s1}), for whatever sits on the canal's coping there
  town.corridors = corridorSpans;
  // landmarks: stone bridges over the lanes the rows leave open, a pagoda on the open ground beyond the landing, a
  // pavilion on the bank across from where the north canal joins
  // (the south canal has none: its far bank stays dark until the player bridges it; a town begun before that rule
  // keeps the bridge it was built round, or its save would not fit the ground)
  for (const [x, z, sd] of oldLayout ? [[-16, -2, 41], [5, 24, 42]] : [[-16, -2, 41]]) {
    const spec = bridgeSpec(sd);
    const f = town.suggest('bridge', x, z, spec);
    if (f.ok) town.place('bridge', f, spec, 0, { instant: true });
  }
  for (const [type, x, z, sd] of [['pagoda', -105, -44, 43], ['pavilion', -76, 18, 44]]) {
    const spec = type === 'pagoda' ? pagodaSpec(sd) : pavilionSpec(sd);
    const f = town.suggest(type, x, z, spec);
    if (f.ok) town.place(type, f, spec, 0, { instant: true });
  }
  for (const [x, z, sd] of [[-84, -40, 31], [-66, -78, 32], [18, 64, 33], [-14, 76, 34], [-30, 100, 35]]) {
    const spec = houseSpec(sd, { storeys: 1, shop: false });
    const f = town.suggest('house', x, z, spec);
    if (f.ok) { const rec = town.place('house', f, spec, 0, { instant: true }); rec.walls = houseWalls(rec); }
  }
  // the water stage (水上戏台) out over the market canal, in sight of the landing
  {
    const spec = stageSpec(45);
    const f = town.suggest('stage', -60, -12, spec);
    if (f.ok) town.place('stage', f, spec, 0, { instant: true });
  }
  return corridorSpans;
}
