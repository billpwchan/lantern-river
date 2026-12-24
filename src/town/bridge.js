// A single-arch stone bridge (石拱桥) across a canal, in its own frame: origin on the canal's centre line at the water,
// +z across the canal, x along it. A semicircular arch springs from two piers standing out from the canal walls, so
// arch and reflection close into a full ring; the deck humps over it and runs down in straight flights to the lanes.
// It goes up the way one is built: piers, timber centering on the water, voussoirs from both springings to the
// keystone, the centering struck, spandrel walls course by course, the deck-edge band and sills, the steps from the
// banks to the crown, then the balustrade and its drum stones. Last, life.js grows fig ivy and ferns where the
// invisible anchor parts say.
import * as THREE from 'three';
import { MODE } from './kit/state.js';
import { PartList, tileSlope } from './house/part-list.js';
import { LAND_Y, LANE_W, seeded } from '../land/site.js';

// v[0] of an invisible granite part that tells life.js where to grow something (it scans the pool for this value)
export const BRIDGE_MARK = -77;
const ARCH_CY = -0.12; // centre of the arch circle, a little under the water

// the bridge's upgrades: 1 石板平桥 (granite beams on stone piers, low, a few steps up), 2 拱桥 (the arch), 3 廊桥 (the
// arch under a stepped timber gallery hung with lanterns). The same seed keeps its width, stone and age at every tier.
export const BRIDGE_TIERS = 3;
const FLAT_S = 0.62; // a beam bridge's flights
export function bridgeSpec(seed, over = {}) {
  const r = seeded(seed * 4111 + 7);
  return { seed, kind: 'bridge', tier: 2, hw: 7.5, width: 3.1 + r() * 0.5, riseK: r(), age: 0.45 + r() * 0.55, ...over };
}

// the arch and the deck profile: the deck is a circle concentric with the arch over the crown, running out tangent
// into straight flights at slope s, which must land inside the bank lane
export function bridgeLayout(spec) {
  const hw = spec.hw;
  if (spec.tier === 1) {
    // the deck level across the canal, high enough for a covered boat under the middle span, then the flights
    const crownY = LAND_Y + 1.25, zt = hw - 0.25, reach = zt + (crownY - LAND_Y) / FLAT_S;
    const N = Math.max(5, Math.round((crownY - LAND_Y) / 0.156)), riser = (crownY - LAND_Y) / N;
    return { flat: true, R: 0, ring: 0, Re: 0, Rd: 0, cy: -10, s: FLAT_S, zt, yt: crownY, reach, crownY, N, riser, span: hw, rise: crownY, flatHalf: zt, nSteps: N, tread: riser / FLAT_S, pier: hw * 0.46 };
  }
  const maxReach = hw + LANE_W - 0.35;
  const cy = ARCH_CY;
  let R = Math.min(5.6, Math.max(3.2, hw - 1.75 + (spec.riseK ?? 0.5) * 0.35));
  for (let tries = 0; tries < 40; tries++) {
    const ring = 0.44 + R * 0.012;
    const Re = R + ring;
    const Rd = Re + 0.36;
    for (let s = 0.55; s <= 0.74; s += 0.01) {
      const zt = (Rd * s) / Math.hypot(1, s);
      const yt = cy + Math.sqrt(Rd * Rd - zt * zt);
      const reach = zt + (yt - LAND_Y) / s;
      if (reach <= maxReach || (tries === 39 && s > 0.73)) {
        const crownY = cy + Rd;
        const N = Math.max(8, Math.round((crownY - LAND_Y) / 0.158));
        const riser = (crownY - LAND_Y) / N;
        return { R, ring, Re, Rd, cy, s, zt, yt, reach, crownY, N, riser, span: R, rise: R + cy, flatHalf: 0, nSteps: N, tread: riser / s };
      }
    }
    R -= 0.12;
  }
}

// deck height at |z|, and its inverse (the |z| where the deck is at height y)
export const deckAt = (L, z) => {
  const a = Math.abs(z);
  if (a <= L.zt) return L.flat ? L.crownY : L.cy + Math.sqrt(Math.max(0, L.Rd * L.Rd - a * a));
  return Math.max(LAND_Y, L.yt - L.s * (a - L.zt));
};
const deckInv = (L, y) => {
  if (y >= L.crownY) return 0;
  if (L.flat) return L.zt + (L.yt - y) / L.s;
  if (y >= L.yt) return Math.sqrt(Math.max(0, L.Rd * L.Rd - (y - L.cy) * (y - L.cy)));
  return L.zt + (L.yt - y) / L.s;
};

// for life.js: a bridge's arch and deck from the two numbers its anchor carries (deck radius, flight slope)
// and a beam bridge's, from its deck level and the half length of its level part
export function flatFromAnchor(crownY, zt) {
  return { flat: true, R: 0, ring: 0, Re: 0, Rd: 0, cy: -10, s: FLAT_S, zt, yt: crownY, crownY };
}
export function bridgeFromAnchor(Rd, s) {
  const R = (Rd - 0.8) / 1.012;
  const ring = 0.44 + R * 0.012;
  const cy = ARCH_CY;
  const zt = (Rd * s) / Math.hypot(1, s);
  const yt = cy + Math.sqrt(Rd * Rd - zt * zt);
  return { R, ring, Re: R + ring, Rd, s, cy, zt, yt, crownY: cy + Rd };
}
export const bridgeDeckAt = deckAt;

export function bridgeFootprint(spec) {
  const L = bridgeLayout(spec);
  return { hx: spec.width / 2 + 0.35, hz: L.reach + 0.3 };
}


// what every tier lays its stone with
function stoneKit(L, r, age, S) {
  const jit = (a) => (r() - 0.5) * a;
  // granite variation: tone, moss, -, seed. Moss gathers low and near the water, treads stay worn clean
  const gv = (tone, moss) => [Math.min(1, Math.max(0, tone)), Math.min(1, Math.max(0, moss * (0.55 + age * 0.6))), 0, r()];
  const lowMoss = (y) => 0.45 + 0.5 * THREE.MathUtils.smoothstep(2.6, 0.0, y);
  // a box whose top edge runs from (za, ya) to (zb, yb) in the yz plane, h deep below that edge, x from x0 to x1
  const along = (pool, x0, x1, za, ya, zb, yb, h, when, v, extra = 0) => {
    const dz = zb - za, dy = yb - ya;
    const len = Math.hypot(dz, dy);
    const th = -Math.atan2(dy, dz);
    const cx = (x0 + x1) / 2;
    const my = (ya + yb) / 2 - Math.cos(th) * (h / 2), mz = (za + zb) / 2 - Math.sin(th) * (h / 2);
    L.add(pool, [cx, my, mz], [th, 0, 0], [Math.abs(x1 - x0), h, len + extra], when, v);
  };
  // an invisible marker part for life.js: where (on a face, facing out along +-x), what (kind) and how big
  const anchor = (x, y, z, face, kind, a, b, t) => {
    L.add('granite', [x, y, z], [0, face > 0 ? Math.PI / 2 : -Math.PI / 2, 0], [0.001, 0.001, 0.001], { t, dur: S(0.01), dy: 0, mode: MODE.VANISH }, [BRIDGE_MARK, kind, a, b]);
  };
  // a lamp post at a corner of the feet (side sx, end sz), its lantern hung in over the way on and off the bridge
  const footLamp = (sx, sz, reach, hx, tt) => {
    const z = sz * (reach + 0.12), xp = sx * (hx - 0.08), xa = sx * (hx - 0.5), top = LAND_Y + 3.05;
    L.add('granite', [xp, LAND_Y + 0.1, z], [0, 0, 0], [0.26, 0.2, 0.26], { t: tt, dur: S(0.3), mode: MODE.POP }, gv(0.5, 0.7));
    L.add('post', [xp, (LAND_Y + top) / 2, z], [0, 0, 0], [0.1, top - LAND_Y, 0.1], { t: tt, dur: S(0.4), mode: MODE.RISE }, [0.24, 0, 0.5, r()]);
    L.add('wood', [(xp + xa) / 2 + sx * 0.04, top - 0.06, z], [0, 0, 0], [Math.abs(xa - xp) + 0.12, 0.07, 0.07], { t: tt + S(0.25), dur: S(0.25), mode: MODE.POP }, [0.24, 1, 0.5, r()]);
    // the brace under the arm
    const bx = (xa - xp) * 0.55, by = 0.34, bl = Math.hypot(bx, by);
    L.add('wood', [xp + bx / 2, top - 0.42 + by / 2, z], [0, 0, Math.asin(-bx / bl)], [0.05, bl, 0.05], { t: tt + S(0.3), dur: S(0.25), mode: MODE.POP }, [0.24, 0, 0.5, r()]);
    L.add('post', [xa, top - 0.16, z], [0, 0, 0], [0.014, 0.16, 0.014], { t: tt + S(0.35), dur: S(0.2), mode: MODE.POP }, [0.05, 0, 0.5, 0]);
    L.add('lantern', [xa, top - 0.24 - 0.62 * 0.58, z], [0, 0, 0], [0.46, 0.58, 0.46], { t: tt + S(0.4), dur: S(0.4), mode: MODE.POP }, [9, 1, 2, r()]);
  };
  return { jit, gv, lowMoss, along, anchor, footLamp };
}

export function bridgeParts(spec, speed = 1) {
  if (spec.tier === 1) return beamParts(spec, speed);
  const L = new PartList();
  const S = (t) => t * speed;
  const lay = bridgeLayout(spec);
  const r = seeded(spec.seed * 7177 + 29);
  const W = spec.width;
  const hx = W / 2;
  const { R, ring, Re, Rd, cy, reach, crownY, N, riser } = lay;
  const age = spec.age;
  const { jit, gv, lowMoss, along, anchor, footLamp } = stoneKit(L, r, age, S);
  const P = (z) => deckAt(lay, z);
  const Pinv = (y) => deckInv(lay, y);

  // a voussoir-like box tangent to a circle (centre z 0, y cy) at angle phi from the crown, radial depth d
  const radial = (pool, x0, x1, rIn, d, phi, len, when, v) => {
    const rm = rIn + d / 2;
    L.add(pool, [(x0 + x1) / 2, cy + rm * Math.cos(phi), rm * Math.sin(phi)], [phi, 0, 0], [Math.abs(x1 - x0), d, len], when, v);
  };

  // ------------------------------------------------ the arch: how many stones, and when each is set
  const nB = Math.max(15, Math.round((Math.PI * (R + ring / 2)) / 0.5) | 1); // barrel rings
  const nF = Math.max(13, Math.round((Math.PI * (R + ring / 2)) / 0.78) | 1); // face ring stones (long, 券脸石)
  const vTime = (frac) => S(1.5 + (0.5 - Math.abs(frac - 0.5)) * 2 * 2.2); // from both springings to the crown
  const tKey = vTime(0.5) + S(0.45);
  const strike = tKey + S(0.8);

  // ------------------------------------------------ piers: the faces below the springing, out from the canal walls
  // (laid with the spandrels below; the core fills behind every face so the joints never show daylight)
  const xIn = hx - 0.36; // inner face of the face stones
  // timber centering on the water: trestle posts, two curved ribs and the lagging the voussoirs rest on
  for (let i = -3; i <= 3; i++) {
    const z = (i / 3.5) * (R - 0.25);
    const top = cy + Math.sqrt(R * R - z * z) - 0.17;
    for (const x of [-hx + 0.45, 0, hx - 0.45]) {
      L.add('post', [x + jit(0.05), (top - 1.6) / 2, z], [jit(0.03), 0, jit(0.03)], [0.15, top + 1.6, 0.15], { t: strike + S(0.25 + Math.abs(i) * 0.06), dur: S(0.7), dy: strike - S(0.35 + (i + 3) * 0.05), mode: MODE.VANISH }, [0.55, 0, 0.3, r()]);
    }
    if (i < 3) {
      // diagonal braces between the post rows
      const z1 = ((i + 1) / 3.5) * (R - 0.25);
      const yA = -0.2, yB = cy + Math.sqrt(R * R - z1 * z1) - 0.5;
      const len = Math.hypot(z1 - z, yB - yA);
      L.add('wood', [hx - 0.45, (yA + yB) / 2, (z + z1) / 2], [-Math.atan2(yB - yA, z1 - z), 0, 0], [0.08, 0.12, len], { t: strike + S(0.2), dur: S(0.6), dy: strike - S(0.3 + (i + 3) * 0.05), mode: MODE.VANISH }, [0.5, 2, 0.3, r()]);
    }
  }
  {
    const nl = Math.max(15, Math.round((Math.PI * R) / 0.45));
    for (let i = 0; i < nl; i++) {
      const a0 = -Math.PI / 2 + (i / nl) * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / nl) * Math.PI, am = (a0 + a1) / 2;
      const rr = R - 0.12;
      L.add('wood', [0, cy + rr * Math.cos(am), rr * Math.sin(am)], [am, 0, 0], [W - 0.3, 0.07, rr * (a1 - a0) * 1.02], { t: strike + S(0.1), dur: S(0.6), dy: strike - S(0.75 + i * 0.025), mode: MODE.VANISH }, [0.6, 2, 0.4, r()]);
      for (const x of [-hx + 0.45, hx - 0.45]) {
        const rb = R - 0.3;
        L.add('wood', [x, cy + rb * Math.cos(am), rb * Math.sin(am)], [am, 0, 0], [0.12, 0.3, rb * (a1 - a0) * 1.03], { t: strike + S(0.2), dur: S(0.6), dy: strike - S(0.6 + i * 0.02), mode: MODE.VANISH }, [0.5, 2, 0.4, r()]);
      }
    }
  }

  // ------------------------------------------------ the arch barrel: rings of stones across the width, joints staggered
  for (let i = 0; i < nB; i++) {
    const a0 = -Math.PI / 2 + (i / nB) * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / nB) * Math.PI, am = (a0 + a1) / 2;
    const frac = (i + 0.5) / nB;
    const len = R * (a1 - a0) - 0.014;
    const cuts = [-xIn + 0.02];
    let x = -xIn + 0.02 + (i % 2 ? 0.55 : 0.95) + jit(0.2);
    while (x < xIn - 0.5) { cuts.push(x); x += 0.85 + r() * 0.5; }
    cuts.push(xIn - 0.02);
    const t = vTime(frac) + S(0.06);
    for (let k = 0; k < cuts.length - 1; k++) {
      radial('granite', cuts[k] + 0.006, cuts[k + 1] - 0.006, R + jit(0.012), ring - 0.02, am + jit(0.004), len, { t: t + S(k * 0.03), dur: S(0.4), dy: 2.2, mode: MODE.DROP }, gv(0.38 + jit(0.3), 0.7 + lowMoss(cy + R * Math.cos(am)) * 0.4));
    }
  }
  // face ring stones (券脸石), standing a little proud of the spandrel, the keystone (龙门石) deeper and proudest
  for (const sx of [-1, 1]) {
    for (let i = 0; i < nF; i++) {
      const a0 = -Math.PI / 2 + (i / nF) * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / nF) * Math.PI, am = (a0 + a1) / 2;
      const key = i === (nF - 1) / 2;
      const frac = (i + 0.5) / nF;
      const len = R * (a1 - a0) - 0.016;
      const d = ring + (key ? 0.1 : jit(0.05));
      const out = key ? 0.06 : 0.035 + jit(0.012);
      const x0 = sx > 0 ? xIn - 0.04 : -hx - out, x1 = sx > 0 ? hx + out : -xIn + 0.04;
      radial('granite', x0, x1, R + jit(0.01), d, am + jit(0.003), len, { t: vTime(frac) + (key ? S(0.35) : 0), dur: S(key ? 0.55 : 0.4), dy: key ? 3.2 : 2.4, mode: MODE.DROP }, gv(0.3 + jit(0.25), 0.6 + lowMoss(cy + R * Math.cos(am)) * 0.5));
    }
    // the arch eyebrow (拱眉): a thin moulding over the ring, proud of everything below it
    const nE = Math.round((Math.PI * (Re + 0.1)) / 0.42);
    for (let i = 0; i < nE; i++) {
      const a0 = -Math.PI / 2 + (i / nE) * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / nE) * Math.PI, am = (a0 + a1) / 2;
      const frac = (i + 0.5) / nE;
      const x0 = sx > 0 ? hx - 0.16 : -hx - 0.1, x1 = sx > 0 ? hx + 0.1 : -hx + 0.16;
      radial('granite', x0, x1, Re + 0.02, 0.13, am, (Re + 0.08) * (a1 - a0) + 0.02, { t: tKey + S(0.15 + (0.5 - Math.abs(frac - 0.5)) * 0.8), dur: S(0.3), mode: MODE.POP }, gv(0.3, 0.8));
    }
  }
  for (let i = 0; i < 11; i++) {
    const a0 = -Math.PI / 2 + (i / 11) * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / 11) * Math.PI, am = (a0 + a1) / 2;
    L.sketch([0, cy + (R + ring / 2) * Math.cos(am), (R + ring / 2) * Math.sin(am)], [am, 0, 0], [W, ring, (R + ring / 2) * (a1 - a0)]);
  }

  // ------------------------------------------------ spandrels and piers: coursed granite on both faces
  // Courses run the whole height; each is clipped inside by the arch (or the pier below the springing) and outside
  // by the deck-edge band, whose last stone reaches under the band so no notch is left where the deck slopes.
  const bandH = 0.42, sillDown = 0.1;
  const bandBot = sillDown + bandH; // band bottom below the deck line
  const courses = [];
  {
    let y = -0.95;
    const forced = [cy, LAND_Y - 0.28];
    while (y < crownY - bandBot) {
      let h = 0.27 + r() * 0.12;
      for (const f of forced) if (y < f - 0.05 && y + h > f - 0.05) h = f - y;
      courses.push([y, y + h]);
      y += h;
    }
  }
  const wallEnd = spec.hw + 0.35;
  const tSp = strike + S(0.25);
  let lastFaceT = tSp;
  courses.forEach(([y0, y1], ci) => {
    const above = y0 >= cy - 0.01;
    // where this course's face runs, measured out from the centre
    let zin;
    if (!above) zin = R;
    else if (y1 >= cy + Re + 0.08) zin = 0;
    else zin = Math.sqrt(Math.max(0, (Re + 0.08) ** 2 - (y1 - cy) ** 2));
    let zout = Pinv(y0 + bandBot);
    if (y0 + bandBot >= crownY) return;
    // below the lane the face stops at the canal wall: the ground covers the rest
    if (y0 < LAND_Y - 0.3) zout = Math.min(zout, wallEnd);
    if (zout - zin < 0.12) return;
    const t0 = above ? tSp + S(ci * 0.07) : S(0.15 + ci * 0.06);
    const moss = lowMoss((y0 + y1) / 2);
    for (const sx of [-1, 1]) {
      for (const sz of zin === 0 ? [1] : [-1, 1]) {
        // stones of varied length, staggered course to course; a course across the crown runs side to side
        const a = zin === 0 ? -zout : zin, b = zout;
        let z = a;
        const first = (ci % 2 ? 0.35 : 0.75) + r() * 0.3;
        let len = first;
        while (z < b - 0.02) {
          let z1 = Math.min(b, z + len);
          if (b - z1 < 0.3) z1 = b;
          const zm = (z + z1) / 2;
          const ww = z1 - z - 0.014;
          const zz = sz * zm;
          const proud = jit(0.018);
          const x0 = sx > 0 ? xIn : -hx - proud, x1 = sx > 0 ? hx + proud : -xIn;
          const tt = t0 + S(Math.abs(zz) * 0.025);
          L.add('granite', [(x0 + x1) / 2, (y0 + y1) / 2 + jit(0.008), zz], [jit(0.006), 0, jit(0.006)], [x1 - x0, y1 - y0 - 0.013, ww], { t: tt, dur: S(0.4), mode: MODE.RISE }, gv(0.45 + jit(0.5), moss + jit(0.2)));
          lastFaceT = Math.max(lastFaceT, tt);
          z = z1 + 0.002;
          len = 0.6 + r() * 0.75;
        }
      }
    }
    // tie stones (长系石): long stones run through the bridge every other course, their ends a little proud of the face
    if (above && ci % 2 === 0) {
      for (const zc of [Re + 0.6, Re + 2.0]) {
        if (zc < zin + 0.35 || zc > zout - 0.35) continue;
        for (const sx of [-1, 1]) for (const sz of [-1, 1])
          L.add('granite', [sx * (hx - 0.12), (y0 + y1) / 2, sz * zc], [0, 0, 0], [0.31, y1 - y0 - 0.013, 0.34], { t: t0 + S(0.25 + zc * 0.025), dur: S(0.35), mode: MODE.RISE }, gv(0.5, moss));
      }
    }
  });
  // the core behind the faces: slabs of fill from the arch (or the bed) up under the steps; over the arch each
  // slab stands on the ring where it is highest, so none shows inside the opening
  {
    const cuts = [];
    for (let z = 0; z < R - 0.05; z += 0.4) cuts.push(z);
    for (let z = R; z < reach - 0.05; z += 0.7) cuts.push(z);
    cuts.push(reach);
    for (let i = 0; i < cuts.length - 1; i++) {
      const za = cuts[i], zb = cuts[i + 1], zm = (za + zb) / 2;
      const lo = zb <= R + 1e-6 ? cy + Math.sqrt(Math.max(0, R * R - za * za)) + ring * 0.85 : zm < wallEnd ? -1.0 : LAND_Y - 0.4;
      const hi = P(zb) - 0.2;
      if (hi - lo < 0.05) continue;
      for (const sz of [-1, 1]) L.add('granite', [0, (lo + hi) / 2, sz * zm], [0, 0, 0], [2 * xIn + 0.1, hi - lo, zb - za + 0.01], { t: tSp + S(0.4 + zm * 0.04), dur: S(0.5), mode: MODE.RISE }, gv(0.4, 0.3));
    }
  }

  // ------------------------------------------------ deck-edge band (压面石) and sills (地栿), following the deck line
  const tBand = lastFaceT + S(0.35);
  const chain = (fn) => {
    // stones along the deck line: short over the hump, long down the flights
    const pts = [0];
    let z = 0;
    while (z < reach - 0.05) {
      z += z < lay.zt ? 0.55 + r() * 0.15 : 1.0 + r() * 0.5;
      pts.push(Math.min(z, reach));
    }
    if (reach - pts[pts.length - 2] < 0.35) pts.splice(pts.length - 2, 1);
    for (let i = 0; i < pts.length - 1; i++) fn(pts[i], pts[i + 1], i, pts.length - 1);
  };
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      chain((za, zb, i, n) => {
        const ya = P(za) - sillDown, yb = P(zb) - sillDown;
        const zA = sz * za, zB = sz * zb;
        const [zl, zh, yl, yh] = zA < zB ? [zA, zB, ya, yb] : [zB, zA, yb, ya];
        const x0 = sx > 0 ? hx - 0.3 : -hx - 0.045, x1 = sx > 0 ? hx + 0.045 : -hx + 0.3;
        along('granite', x0, x1, zl, yl, zh, yh, bandH, { t: tBand + S((n - i) * 0.05), dur: S(0.35), dy: 1.0, mode: MODE.DROP }, gv(0.42 + jit(0.3), 0.75), 0.012);
        const s0 = sx > 0 ? hx - 0.36 : -hx - 0.075, s1 = sx > 0 ? hx + 0.075 : -hx + 0.36;
        along('granite', s0, s1, zl, yl + 0.25, zh, yh + 0.25, 0.25, { t: tBand + S(0.4 + (n - i) * 0.05), dur: S(0.35), dy: 1.0, mode: MODE.DROP }, gv(0.55 + jit(0.25), 0.55), 0.01);
      });
    }
  }

  // ------------------------------------------------ steps: from each bank up to the crown, treads widening over the hump
  const tStep = tBand + S(0.9);
  const zr = []; // riser positions, zr[k] between step k-1 and step k (k = 1..N)
  for (let k = 1; k <= N; k++) zr[k] = Pinv(LAND_Y + (k - 0.5) * riser);
  const sx0 = -hx + 0.33, sx1 = hx - 0.33;
  // the crown platform: a few long slabs across, the middle one the carved dragon-gate stone
  {
    const zc = zr[N];
    const pieces = Math.max(2, Math.round((2 * zc) / 0.75));
    for (let i = 0; i < pieces; i++) {
      const za = -zc + (i / pieces) * 2 * zc, zb = -zc + ((i + 1) / pieces) * 2 * zc;
      L.box('granite', sx0, sx1, crownY - 0.22 + jit(0.006), crownY + jit(0.008), za + 0.007, zb - 0.007, { t: tStep + S(N * 0.045 + 0.2), dur: S(0.4), dy: 1.4, mode: MODE.DROP }, gv(0.72 + jit(0.2), 0.12));
    }
  }
  for (let k = 1; k < N; k++) {
    const y = LAND_Y + k * riser;
    const zo = zr[k], zi = zr[k + 1];
    for (const sz of [-1, 1]) {
      // one long slab across, or two with the joint off centre; each set a little out of true
      const two = r() < 0.4;
      const cut = two ? sx0 + (0.35 + r() * 0.3) * (sx1 - sx0) : sx1;
      const segs = two ? [[sx0, cut - 0.006], [cut + 0.006, sx1]] : [[sx0, sx1]];
      const nose = 0.02 + r() * 0.02;
      for (const [xa, xb] of segs) {
        const za = sz > 0 ? zi - 0.06 : -zo - nose, zb = sz > 0 ? zo + nose : -zi + 0.06;
        const top = y + jit(0.012);
        const below = Math.max(LAND_Y - 0.25, top - riser - 0.28);
        L.add('granite', [(xa + xb) / 2, (top + below) / 2, (za + zb) / 2], [sz * jit(0.012), jit(0.008), jit(0.01)], [xb - xa, top - below, zb - za], { t: tStep + S(k * 0.045), dur: S(0.35), dy: 1.2, mode: MODE.DROP }, gv(0.68 + jit(0.3), 0.15 + (k < 3 ? 0.3 : 0)));
      }
    }
  }
  {
    // the ink drawing of the deck for the placement preview
    let za = 0;
    for (const zb of [lay.zt * 0.5, lay.zt, (lay.zt + reach) / 2, reach]) {
      for (const sz of [-1, 1]) {
        const ya = P(za), yb = P(zb);
        const len = Math.hypot(zb - za, yb - ya);
        L.sketch([0, (ya + yb) / 2 + 0.05, sz * (za + zb) / 2], [-Math.atan2(yb - ya, zb - za) * sz, 0, 0], [W, 0.25, len]);
      }
      za = zb;
    }
  }

  // ------------------------------------------------ balustrade: posts (望柱) with lotus-bud caps, framed panels (栏板)
  const tPar = tStep + S(N * 0.045 + 0.6);
  {
    // posts at even steps of length along the deck line, from the crown out; the drum stone takes the last bay
    const arc = [0];
    const zs = [0];
    let acc = 0;
    for (let z = 0.05; z <= reach + 1e-6; z += 0.05) { acc += Math.hypot(0.05, P(z) - P(z - 0.05)); arc.push(acc); zs.push(z); }
    const endZ = reach - 0.75;
    const endA = arc[Math.min(arc.length - 1, Math.round(endZ / 0.05))];
    const nb = Math.max(2, Math.round(endA / 1.38));
    const posts = [];
    for (let i = 0; i <= nb; i++) {
      const target = (i / nb) * endA;
      let j = 0;
      while (j < arc.length - 1 && arc[j] < target) j++;
      posts.push(zs[j]);
    }
    const postH = 0.78;
    for (const sx of [-1, 1]) {
      const px = sx * (hx - 0.15);
      const all = [...posts.slice(1).reverse().map((z) => -z), ...posts];
      all.forEach((z, i) => {
        const y0 = P(z) + 0.15;
        const tt = tPar + S(Math.abs(reach - Math.abs(z)) * 0.04);
        L.add('granite', [px, y0 + postH / 2, z], [0, jit(0.03), 0], [0.21, postH, 0.21], { t: tt, dur: S(0.35), mode: MODE.RISE }, gv(0.55 + jit(0.25), 0.7));
        // the cap, one carved stone (it was three blocks, and three numbers are still drawn for it: all that follows on a
        // bridge comes from the same row of them)
        const cap = gv(0.5, 0.8); gv(0.5, 0.85); gv(0.5, 0.9);
        L.add('postCap', [px, y0 + postH, z], [0, 0, 0], [1, 1, 1], { t: tt + S(0.25), dur: S(0.35), mode: MODE.POP }, cap);
        if (i < all.length - 1) {
          const za = z + 0.1, zb = all[i + 1] - 0.1;
          const ya = P(za) + 0.16, yb = P(zb) + 0.16;
          // the panel, a little thinner than its frame, so its face reads sunk inside a raised border
          along('granite', px - 0.045, px + 0.045, za, ya + 0.5, zb, yb + 0.5, 0.5, { t: tt + S(0.15), dur: S(0.4), mode: MODE.RISE }, gv(0.5 + jit(0.3), 0.65));
          along('granite', px - 0.065, px + 0.065, za, ya + 0.56, zb, yb + 0.56, 0.1, { t: tt + S(0.25), dur: S(0.35), mode: MODE.RISE }, gv(0.55, 0.7));
          along('granite', px - 0.065, px + 0.065, za, ya + 0.09, zb, yb + 0.09, 0.09, { t: tt + S(0.2), dur: S(0.35), mode: MODE.RISE }, gv(0.55, 0.8));
          // the carved field (心板) standing a little proud inside a margin
          const zi0 = za + 0.13, zi1 = zb - 0.13;
          if (zi1 - zi0 > 0.3) along('granite', px - 0.053, px + 0.053, zi0, P(zi0) + 0.16 + 0.39, zi1, P(zi1) + 0.16 + 0.39, 0.23, { t: tt + S(0.3), dur: S(0.3), mode: MODE.POP }, gv(0.5, 0.75));
        }
      });
      // lanterns along the parapet: on every other post a slim pole strapped to its outer face, an arm out over the
      // water and a red lantern under it, so the hump is traced in lights, doubled below, and the ring face lit
      if (spec.tier !== 3) all.forEach((z, i) => {
        if (i % 2 === 0) return;
        const y0 = P(z) + 0.25, top = P(z) + 0.15 + postH + 1.0;
        const xp = sx * (hx - 0.02), xa = sx * (hx + 0.27);
        const tt = tPar + S(0.9 + Math.abs(reach - Math.abs(z)) * 0.04);
        L.add('post', [xp, (y0 + top) / 2, z], [0, 0, 0], [0.055, top - y0, 0.055], { t: tt, dur: S(0.35), mode: MODE.RISE }, [0.3, 0, 0.5, r()]);
        L.add('wood', [(xp + xa) / 2 + sx * 0.03, top - 0.03, z], [0, 0, 0], [Math.abs(xa - xp) + 0.08, 0.05, 0.05], { t: tt + S(0.2), dur: S(0.25), mode: MODE.POP }, [0.3, 1, 0.5, r()]);
        L.add('post', [xa, top - 0.1, z], [0, 0, 0], [0.012, 0.1, 0.012], { t: tt + S(0.25), dur: S(0.2), mode: MODE.POP }, [0.05, 0, 0.5, 0]);
        L.add('lantern', [xa, top - 0.15 - 0.62 * 0.42, z], [0, 0, 0], [0.34, 0.42, 0.34], { t: tt + S(0.3), dur: S(0.4), mode: MODE.POP }, [0, 1, 0, r()]);
      });
      for (const sz of [-1, 1]) footLamp(sx, sz, reach, hx, tPar + S(0.6));
      // drum stones (抱鼓石) at the feet, holding the end of the balustrade
      for (const sz of [-1, 1]) {
        const zc = sz * (reach - 0.38);
        const yb = LAND_Y + 0.14;
        const tt = tPar + S(0.05);
        // one carved stone too, for the five blocks it was
        const v = gv(0.5, 0.9); for (let k = 0; k < 4; k++) gv(0.5, 0.9);
        L.add('drumStone', [px, yb + 0.38, zc], [0, sz > 0 ? 0 : Math.PI, 0], [1, 1, 1], { t: tt, dur: S(0.4), mode: MODE.POP }, v);
      }
    }
  }

  const tGal = tPar + S(1.4);
  if (spec.tier === 3) gallery(L, lay, hx, P, r, age, tGal, S);

  // ------------------------------------------------ where life.js grows things, once the bridge stands
  const tGrow = (spec.tier === 3 ? tGal + S(3.2) : tPar) + S(1.6);
  // the bridge itself (for walkers): reach and width, then the deck circle and flight slope
  L.add('granite', [0, 0, 0], [0, 0, 0], [0.001, 0.001, 0.001], { t: tGrow, dur: S(0.01), mode: MODE.VANISH }, [BRIDGE_MARK, 9, reach, W]);
  L.add('granite', [0, 0, 0], [0, 0, 0], [0.001, 0.001, 0.001], { t: tGrow, dur: S(0.01), mode: MODE.VANISH }, [BRIDGE_MARK, 10, Rd, lay.s]);
  for (const sx of [-1, 1]) {
    const fx = sx * (hx + 0.05);
    // fig ivy curtains hanging from under the band over the spandrels and the ring
    const nc = 2 + Math.floor(r() * 2.5);
    for (let i = 0; i < nc; i++) {
      const sz = r() < 0.5 ? -1 : 1;
      const z = sz * (R * (0.25 + r() * 0.75));
      const top = P(Math.abs(z)) - sillDown - 0.05;
      anchor(fx, top, z, sx, 0, 1.2 + r() * 2.4 * (0.5 + age), 0.7 + r() * 1.1, tGrow + S(i * 0.6));
    }
    // a curtain where the flights meet the banks, and ferns in the joints just above the water
    for (const sz of [-1, 1]) {
      if (r() < 0.6) { const z = sz * (R + 0.6 + r() * (spec.hw - R - 0.4)); anchor(fx, P(Math.abs(z)) - sillDown - 0.05, z, sx, 0, 1.0 + r() * 1.6, 0.6 + r() * 0.8, tGrow + S(1.2)); }
      const nf = 1 + Math.floor(r() * 2.2);
      for (let i = 0; i < nf; i++) anchor(fx, 0.15 + r() * 0.7, sz * (R + 0.2 + r() * (spec.hw - R)), sx, 1, 0.5 + r() * 0.4, 0, tGrow + S(0.4 + i * 0.3));
      if (r() < 0.7) anchor(fx, LAND_Y - 0.05, sz * (spec.hw + 0.9 + r() * 1.2), sx, 1, 0.35 + r() * 0.3, 0, tGrow + S(0.8));
    }
  }
  return L;
}

// ------------------------------------------------------------------ tier 1: the beam bridge (石板平桥)
// Long granite beams laid side by side over three spans: two piers of stone columns under cap beams in the water, the
// end spans resting on abutments built up from the canal walls, flights of steps down to the lanes, a low rail of
// posts and bars. The middle span leaves a covered boat room underneath.
function beamParts(spec, speed) {
  const L = new PartList();
  const S = (t) => t * speed;
  const lay = bridgeLayout(spec);
  const r = seeded(spec.seed * 7177 + 29);
  const W = spec.width, hx = W / 2, age = spec.age, hw = spec.hw;
  const { zt, reach, crownY: yD, N, riser, pier } = lay;
  const { jit, gv, lowMoss, along, anchor, footLamp } = stoneKit(L, r, age, S);
  const P = (z) => deckAt(lay, z), Pinv = (y) => deckInv(lay, y);
  const xIn = hx - 0.34, capB = yD - 0.34, zf = hw - 0.45;
  const zr = [];
  for (let k = 1; k <= N; k++) zr[k] = Pinv(LAND_Y + (k - 0.5) * riser);

  // piers: a footing on the bed, the columns, the cap beam (盖梁) across them
  for (const sz of [-1, 1]) {
    const z = sz * pier, tp = S(0.2 + (sz > 0 ? 0.2 : 0));
    L.box('granite', -hx - 0.3, hx + 0.3, -0.95, -0.55, z - 0.42, z + 0.42, { t: tp, dur: S(0.35), dy: 1.5, mode: MODE.DROP }, gv(0.35, 1));
    const cols = W > 3.3 ? [-hx + 0.3, 0, hx - 0.3] : [-hx + 0.3, hx - 0.3];
    const h = capB - 0.28 + 0.55;
    cols.forEach((x, i) => L.add('granite', [x + jit(0.03), -0.55 + h / 2, z + jit(0.03)], [0, jit(0.04), 0], [0.34, h, 0.34], { t: tp + S(0.3 + i * 0.12), dur: S(0.5), mode: MODE.RISE }, gv(0.45 + jit(0.2), 0.6 + lowMoss(0.5) * 0.5)));
    L.box('granite', -hx - 0.22, hx + 0.22, capB - 0.28, capB, z - 0.24, z + 0.24, { t: tp + S(0.9), dur: S(0.4), dy: 1.2, mode: MODE.DROP }, gv(0.5, 0.6));
    L.sketch([0, (capB - 0.9) / 2, z], [0, 0, 0], [W + 0.4, capB + 0.9, 0.5]);
  }
  // abutments: coursed granite from the canal bed up under the beams and the flights, their faces cut by the
  // flight line, a cap beam along the front for the end spans to rest on
  const tA = S(0.5);
  let y = -0.6, ci = 0, lastA = tA;
  while (y < capB - 0.3) {
    const h = Math.min(capB - 0.28 - y, 0.28 + r() * 0.1), y1 = y + h;
    let zout = Math.min(reach, Pinv(y1 + 0.3));
    if (y < LAND_Y - 0.3) zout = Math.min(zout, hw + 0.35);
    for (const sz of [-1, 1]) {
      const t0 = tA + S(ci * 0.08);
      // the front over the water, two or three stones across
      const cuts = [-hx];
      let x = -hx + 0.6 + r() * 0.5;
      while (x < hx - 0.5) { cuts.push(x); x += 0.7 + r() * 0.5; }
      cuts.push(hx);
      for (let k = 0; k < cuts.length - 1; k++) L.box('granite', cuts[k] + 0.006, cuts[k + 1] - 0.006, y, y1 - 0.012, sz * zf, sz * (zf + 0.4), { t: t0 + S(k * 0.03), dur: S(0.4), mode: MODE.RISE }, gv(0.45 + jit(0.4), lowMoss(y) + jit(0.2)));
      // the sides, long stones staggered course to course, and the core between
      for (const sx of [-1, 1]) {
        let z = zf + 0.4, len = (ci % 2 ? 0.4 : 0.8) + r() * 0.3;
        while (z < zout - 0.05) {
          let z1 = Math.min(zout, z + len);
          if (zout - z1 < 0.3) z1 = zout;
          const x0 = sx > 0 ? xIn : -hx - jit(0.02), x1 = sx > 0 ? hx + jit(0.02) : -xIn;
          L.box('granite', x0, x1, y, y1 - 0.012, sz * (z + 0.006), sz * (z1 - 0.006), { t: t0 + S(0.05 + z * 0.02), dur: S(0.4), mode: MODE.RISE }, gv(0.45 + jit(0.45), lowMoss((y + y1) / 2) + jit(0.2)));
          z = z1; len = 0.6 + r() * 0.7;
        }
      }
      if (zout > zf + 0.45) L.box('granite', -xIn, xIn, y, y1, sz * (zf + 0.4), sz * zout, { t: t0, dur: S(0.4), mode: MODE.RISE }, gv(0.4, 0.3));
      lastA = Math.max(lastA, t0 + S(0.3));
    }
    y = y1; ci++;
  }
  for (const sz of [-1, 1]) L.box('granite', -hx - 0.15, hx + 0.15, capB - 0.28, capB, sz * (zf - 0.05), sz * (zf + 0.45), { t: lastA + S(0.1), dur: S(0.35), dy: 1.0, mode: MODE.DROP }, gv(0.5, 0.5));

  // the beams: side by side across the width, one length to each span, set a little out of true
  const tB = lastA + S(0.5), nb = Math.max(4, Math.round(W / 0.62)), bw = W / nb;
  const spans = [[-zr[N], -pier], [-pier, pier], [pier, zr[N]]];
  spans.forEach(([za, zb], j) => {
    for (let i = 0; i < nb; i++) {
      const x0 = -hx + i * bw + 0.006, x1 = -hx + (i + 1) * bw - 0.006;
      const edge = i === 0 || i === nb - 1;
      L.box('granite', x0, x1, capB - (edge ? 0.06 : 0), yD - 0.02 + jit(0.012), za - (j === 0 ? 0 : 0.14), zb + (j === 2 ? 0 : 0.14), { t: tB + S(j * 0.35 + i * 0.07), dur: S(0.45), dy: 1.6, mode: MODE.DROP }, gv(0.62 + jit(0.25), edge ? 0.55 : 0.15));
    }
  });
  L.sketch([0, yD - 0.15, 0], [0, 0, 0], [W, 0.3, 2 * zt]);

  // the flights, slab on slab down to the lanes, a band along each edge under the rail
  const tS = tB + S(1.4);
  const sx0 = -hx + 0.26, sx1 = hx - 0.26;
  for (let k = 1; k < N; k++) {
    const yk = LAND_Y + k * riser;
    for (const sz of [-1, 1]) {
      const zo = zr[k], zi = zr[k + 1], nose = 0.02 + r() * 0.02;
      const za = sz > 0 ? zi - 0.06 : -zo - nose, zb = sz > 0 ? zo + nose : -zi + 0.06;
      const top = yk + jit(0.012), below = Math.max(LAND_Y - 0.25, top - riser - 0.28);
      L.add('granite', [(sx0 + sx1) / 2, (top + below) / 2, (za + zb) / 2], [sz * jit(0.012), jit(0.008), jit(0.01)], [sx1 - sx0, top - below, zb - za], { t: tS + S((N - k) * 0.05), dur: S(0.35), dy: 1.2, mode: MODE.DROP }, gv(0.68 + jit(0.3), 0.15 + (k < 3 ? 0.3 : 0)));
    }
  }
  for (const sz of [-1, 1]) {
    const len = Math.hypot(reach - zr[N], yD - LAND_Y);
    L.sketch([0, (yD + LAND_Y) / 2 + 0.05, sz * (zr[N] + reach) / 2], [Math.atan2(yD - LAND_Y, reach - zr[N]) * sz, 0, 0], [W, 0.25, len]);
    for (const sx of [-1, 1]) {
      const x0 = sx > 0 ? hx - 0.26 : -hx - 0.03, x1 = sx > 0 ? hx + 0.03 : -hx + 0.26;
      const [za, ya, zb, yb] = sz > 0 ? [zr[N] - 0.1, yD + 0.04, reach, LAND_Y + 0.04] : [-reach, LAND_Y + 0.04, -zr[N] + 0.1, yD + 0.04];
      along('granite', x0, x1, za, ya, zb, yb, 0.34, { t: tS + S(0.2), dur: S(0.4), dy: 1.0, mode: MODE.DROP }, gv(0.5 + jit(0.2), 0.6));
    }
  }

  // the rail: plain square posts with a small bud for a cap, a bar along the top and one low down
  const tR = tS + S(N * 0.05 + 0.4);
  const deckZs = [];
  const nFlat = Math.max(4, Math.round((2 * zt) / 1.7));
  for (let i = 0; i <= nFlat; i++) deckZs.push(-zt + (i * 2 * zt) / nFlat);
  deckZs.unshift(-(reach - 0.3)); deckZs.push(reach - 0.3);
  const postH = 0.62;
  for (const sx of [-1, 1]) {
    const px = sx * (hx - 0.13);
    deckZs.forEach((z, i) => {
      const y0 = P(z) + 0.04, tt = tR + S(Math.abs(z) * 0.03);
      L.add('granite', [px, y0 + postH / 2, z], [0, jit(0.03), 0], [0.18, postH, 0.18], { t: tt, dur: S(0.35), mode: MODE.RISE }, gv(0.55 + jit(0.25), 0.6));
      L.add('postCap', [px, y0 + postH, z], [0, 0, 0], [0.8, 0.62, 0.8], { t: tt + S(0.2), dur: S(0.3), mode: MODE.POP }, gv(0.5, 0.7));
      if (i < deckZs.length - 1) {
        const za = z + 0.09, zb = deckZs[i + 1] - 0.09;
        along('granite', px - 0.06, px + 0.06, za, P(za) + 0.04 + postH - 0.04, zb, P(zb) + 0.04 + postH - 0.04, 0.12, { t: tt + S(0.25), dur: S(0.35), mode: MODE.RISE }, gv(0.55, 0.6));
        along('granite', px - 0.045, px + 0.045, za, P(za) + 0.2, zb, P(zb) + 0.2, 0.08, { t: tt + S(0.3), dur: S(0.35), mode: MODE.RISE }, gv(0.5, 0.7));
      }
    });
  }
  footLamp(1, 1, reach, hx, tR + S(0.6));
  footLamp(-1, -1, reach, hx, tR + S(0.6));

  // for life.js: the bridge (reach, width) and its deck (level, half length of the level part); ivy and ferns
  const tGrow = tR + S(1.8);
  L.add('granite', [0, 0, 0], [0, 0, 0], [0.001, 0.001, 0.001], { t: tGrow, dur: S(0.01), mode: MODE.VANISH }, [BRIDGE_MARK, 9, reach, W]);
  L.add('granite', [0, 0, 0], [0, 0, 0], [0.001, 0.001, 0.001], { t: tGrow, dur: S(0.01), mode: MODE.VANISH }, [BRIDGE_MARK, 11, yD, zt]);
  for (const sx of [-1, 1]) {
    const fx = sx * (hx + 0.05);
    for (const sz of [-1, 1]) {
      if (r() < 0.65) anchor(fx, yD - 0.06, sz * (pier + 0.5 + r() * (zf - pier - 1.0)), sx, 0, 0.5 + r() * 1.2 * (0.5 + age), 0.6 + r() * 0.8, tGrow + S(0.4));
      if (r() < 0.55) anchor(fx, LAND_Y - 0.05, sz * (zf + 0.6 + r() * 1.2), sx, 0, 0.8 + r() * 0.9, 0.5 + r() * 0.6, tGrow + S(0.9));
      anchor(fx, 0.15 + r() * 0.5, sz * (zf + 0.5 + r() * 0.6), sx, 1, 0.45 + r() * 0.35, 0, tGrow + S(0.6));
    }
  }
  return L;
}

// ------------------------------------------------------------------ tier 3: the gallery over the arch (廊桥)
// A timber gallery stepping down the hump in three roofs a side of the crown's, each on its own pair of post rows
// inside the balustrade; tie beams and a fretted valance under each roof, lanterns hung at every post from the eaves.
function gallery(L, lay, hx, P, r, age, t0, S) {
  const xp = hx - 0.4, reach = lay.reach;
  const timber = 0.2 + r() * 0.1, tone = 0.5 + (r() - 0.5) * 0.15;
  const wv = (axis) => [timber + (r() - 0.5) * 0.06, axis, 0.5, r()];
  const zc = lay.zt * 0.5, ze = reach - 0.9, zm = (zc + ze) / 2;
  const H = 2.35, rise = 0.78, out = 0.62;
  const yE = (z) => P(z) + H; // a roof's eave over its highest deck point
  const segs = [[-zc, zc, 0], [zc, zm, zc], [zm, ze, zm], [-zm, -zc, zc], [-ze, -zm, zm]];
  // the post rows, each as tall as the higher roof it carries
  [-ze, -zm, -zc, zc, zm, ze].forEach((z, i) => {
    const top = yE(Math.abs(z) === zc ? 0 : Math.abs(z) === zm ? zc : zm), y0 = P(Math.abs(z)), tp = t0 + S(Math.abs(Math.abs(z) - ze) * 0.04 + i * 0.03);
    for (const sx of [-1, 1]) {
      L.add('granite', [sx * xp, y0 + 0.05, z], [0, 0, 0], [0.26, 0.1, 0.26], { t: tp, dur: S(0.25), mode: MODE.POP }, [0.55, 0.4, 0, r()]);
      L.add('post', [sx * xp, (y0 + top) / 2, z], [0, 0, 0], [0.16, top - y0, 0.16], { t: tp + S(0.1), dur: S(0.5), mode: MODE.RISE }, [timber - 0.04, 0, 0.5, r()]);
      // a lantern from the eave at every post, out over the water
      const ly = top - 0.12, cord = 0.12;
      L.add('post', [sx * (xp + 0.36), ly - cord / 2, z], [0, 0, 0], [0.012, cord, 0.012], { t: t0 + S(3.0), dur: S(0.2), mode: MODE.POP }, [0.05, 0, 0.5, 0]);
      L.add('lantern', [sx * (xp + 0.36), ly - cord - 0.62 * 0.4, z], [0, 0, 0], [0.32, 0.4, 0.32], { t: t0 + S(3.1 + i * 0.05), dur: S(0.4), mode: MODE.POP }, [0, 1, 0, r()]);
    }
  });
  // and one between the posts, under each roof: a bridge roofed over burns more lamps than it did bare
  segs.forEach(([za, zb, zHi], j) => {
    const z = (za + zb) / 2, ly = yE(zHi) - 0.12, cord = 0.12;
    for (const sx of [-1, 1]) {
      L.add('post', [sx * (xp + 0.36), ly - cord / 2, z], [0, 0, 0], [0.012, cord, 0.012], { t: t0 + S(3.05), dur: S(0.2), mode: MODE.POP }, [0.05, 0, 0.5, 0]);
      L.add('lantern', [sx * (xp + 0.36), ly - cord - 0.62 * 0.4, z], [0, 0, 0], [0.32, 0.4, 0.32], { t: t0 + S(3.15 + j * 0.05), dur: S(0.4), mode: MODE.POP }, [0, 1, 0, (0.31 + j * 0.23 + sx * 0.17) % 1]);
    }
  });
  segs.forEach(([za, zb, zHi], j) => {
    const e0 = yE(zHi), yR = e0 + rise, tb = t0 + S(0.9 + j * 0.12), z0 = za - 0.32, z1 = zb + 0.32;
    // tie beams at the segment's ends, the eave purlins along each side, a fretted valance between the posts
    for (const z of [za, zb]) L.box('wood', -xp - 0.1, xp + 0.1, e0 - 0.2, e0 - 0.02, z - 0.07, z + 0.07, { t: tb, dur: S(0.3), dy: 1, mode: MODE.DROP }, wv(1));
    for (const z of [za, zb]) L.box('wood', -0.05, 0.05, e0 - 0.02, yR - 0.08, z - 0.05, z + 0.05, { t: tb + S(0.1), dur: S(0.25), mode: MODE.POP }, wv(0));
    for (const sx of [-1, 1]) {
      L.box('wood', sx * xp - 0.09, sx * xp + 0.09, e0 - 0.14, e0 + 0.02, za - 0.1, zb + 0.1, { t: tb + S(0.15), dur: S(0.3), dy: 1, mode: MODE.DROP }, wv(2));
      L.box('wood', sx * xp - 0.02, sx * xp + 0.02, e0 - 0.42, e0 - 0.38, za + 0.1, zb - 0.1, { t: tb + S(0.25), dur: S(0.25), mode: MODE.POP }, wv(2));
      const nv = Math.max(3, Math.round((zb - za - 0.2) / 0.2));
      for (let i = 0; i <= nv; i++) {
        const z = za + 0.1 + (i * (zb - za - 0.2)) / nv;
        L.box('wood', sx * xp - 0.015, sx * xp + 0.015, e0 - 0.38, e0 - 0.14, z - 0.014, z + 0.014, { t: tb + S(0.3), dur: S(0.2), mode: MODE.POP }, wv(0));
      }
    }
    // the roof: small tiles down both slopes, a ridge, barge boards at the gable ends
    for (const e of [-1, 1]) tileSlope(L, z0, z1, [e0 + 0.02, e * (xp + out)], [yR, e * 0.03], e, tb + S(0.5), S(0.008), { alongZ: true, pool: 'tileS', scale: 0.82, tone, lichen: age, dur: S(0.3), noSketch: true });
    L.add('ridge', [0, yR + 0.06, (za + zb) / 2], [0, 0, 0], [0.16, 0.13, z1 - z0], { t: tb + S(1.4), dur: S(0.35), dy: 0.8, mode: MODE.DROP }, [0, 1, tone, age]);
    const th = Math.atan2(rise, xp + out), bl = Math.hypot(rise, xp + out);
    for (const z of [z0, z1]) for (const e of [-1, 1]) L.add('wood', [e * (xp + out) / 2, (e0 + yR) / 2 + 0.04, z], [0, 0, -e * th], [bl + 0.1, 0.16, 0.035], { t: tb + S(1.3), dur: S(0.3), mode: MODE.POP }, wv(1));
    L.sketch([0, (e0 + yR) / 2, (za + zb) / 2], [0, 0, 0], [2 * (xp + out), yR - e0, z1 - z0]);
  });
}
