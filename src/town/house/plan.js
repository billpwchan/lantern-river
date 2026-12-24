// What a house is before it is built: its size, bays, storeys, trade and age from a seed, its footprint and walls, and
// what it becomes when it is raised.
import { SIGNS, FLAGS } from '../kit/signs.js';
import { seeded } from '../../land/site.js';

// the old town's own house, drawn from its seed: massing, gable, fronts, age and the things in front of it.
// Every random draw is taken up front, so an override never shifts the rest.
export function houseSpec(seed, over = {}) {
  const r = seeded(seed * 7919 + 13);
  const R = Array.from({ length: 33 }, () => r());
  const storeys = over.storeys ?? (R[1] < 0.62 ? 2 : 1);
  const bays = over.bays ?? (R[0] < 0.55 ? 2 : R[0] < 0.9 ? 3 : 4);
  const shop = over.shop ?? R[5] < 0.45;
  // the teahouse of the build scroll: a projecting upper floor with a 美人靠 balcony over the shop
  const tea = over.tea ?? (over.shop === true && over.storeys === 2);
  const upper = storeys === 2 ? (tea ? 'over' : R[6] < 0.45 ? 'over' : R[6] < 0.85 ? 'flush' : 'wall') : null;
  const balcony = tea ? R[7] < 0.75 : upper === 'over' && shop && R[7] < 0.25;
  // the classic Jiangnan set: 步步锦, 冰裂纹, 万字, 灯笼锦, 直棂; each house uses four of them in its own order
  const latt = [3, 1, 8, 4, 2];
  const l0 = Math.floor(R[19] * 5) % 5, lStep = 1 + (Math.floor(R[20] * 4) % 4);
  const lats = [0, 1, 2, 3].map((i) => latt[(l0 + i * lStep) % 5]);
  const k16 = R[16];
  return {
    seed,
    tea,
    bays,
    bayW: 3.2 + R[2] * 0.6,
    depth: 6.3 + R[3] * 2.6,
    storeys,
    h1: 3.1 + R[4] * 0.4,
    h2: 2.6 + R[8] * 0.35,
    gable: R[9] < 0.68 ? 'step' : 'plain',
    levels: storeys === 2 && R[10] < 0.6 ? 3 : 2,
    jit: R[11],
    shop,
    // a house that is not a shop fronts the lane with timber (board dado, casements, 长窗 at the door) or lime
    ground: shop ? 'shop' : R[30] < 0.5 ? 'timber' : 'wall',
    upper,
    balcony,
    ov: balcony ? 0.9 : 0.42 + R[12] * 0.18,
    waist: upper === 'flush' || (upper === 'wall' && shop),
    eave: storeys === 1 ? 0.85 + R[13] * 0.3 : upper === 'over' ? 0.7 + R[13] * 0.2 : 0.85 + R[13] * 0.25,
    pitch: 0.5 + R[14] * 0.08,
    ridge: R[15] < 0.4 ? 'scroll' : R[15] < 0.7 ? 'horn' : 'cane',
    // the middle of the ridge: plain, an openwork 亮花筒 in lime, or a stacked 宝顶
    ridgeMid: R[32] < 0.4 ? 'plain' : R[32] < 0.72 ? 'flower' : 'crown',
    // a third of the old town dark with age, nearly half weathered, a few freshly whitewashed
    age: k16 < 0.36 ? 0.8 + R[31] * 0.2 : k16 < 0.82 ? 0.45 + R[31] * 0.22 : 0.1 + R[31] * 0.2,
    tone: R[17],
    lantern: R[18] < 0.65,
    lats,
    lattice: lats[0],
    lattice2: lats[1],
    transom: R[21] < 0.5 ? 2 : 0,
    sign: tea ? (R[22] < 0.5 ? 0 : 7) : Math.floor(R[22] * SIGNS.length) % SIGNS.length,
    flag: shop && R[23] < 0.7 ? (tea ? 1 : Math.floor(R[24] * FLAGS.length) % FLAGS.length) : -1,
    laundry: storeys === 2 && R[25] < 0.4,
    plants: Math.floor(R[26] * 3.4),
    firewood: R[27] < 0.35,
    hood: R[28] < 0.55,
    doorOpen: R[29] < 0.4,
    ...over,
  };
}

// a placed house's climbable faces (from its parts' walls) in world space, for its town record
export function houseWalls(rec) {
  const c = Math.cos(rec.yaw), s = Math.sin(rec.yaw);
  return (rec.parts?.walls || []).map((w) => ({
    c: [rec.x + w.c[0] * c + w.c[2] * s, rec.y + w.c[1], rec.z - w.c[0] * s + w.c[2] * c],
    n: [w.n[0] * c + w.n[2] * s, 0, -w.n[0] * s + w.n[2] * c],
    w: w.w, h: w.h, kind: w.kind,
  }));
}

export function footprint(spec) {
  const W = spec.bays * spec.bayW;
  return { hx: W / 2 + 0.36, hz: spec.depth / 2 + 0.95 + (spec.court ? (COURT_D + HALL_D) / 2 : 0) };
}

// the four tiers a house is raised through, as overrides of its own spec so its seed keeps its look: 1 平屋 one
// storey, 2 楼屋 two, 3 前店后宅 a shop below the rooms, 4 院落大宅 a courtyard (天井) and a back hall behind, the
// front line kept and the plot reaching back (COURT_D + HALL_D)
const HOUSE_TIERS = [
  null,
  { storeys: 1, shop: false, tea: false },
  { storeys: 2, shop: false, tea: false },
  { storeys: 2, shop: true, tea: false },
  { storeys: 2, shop: false, tea: false, court: true },
];
export function houseTier(seed, tier, over = {}) {
  return { ...houseSpec(seed, { ...HOUSE_TIERS[tier], ...over }), tier };
}
export const COURT_D = 4.8, HALL_D = 3.6;
