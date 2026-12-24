// Every piece the player can build, as the build bar shows it: its town type, how its spec is drawn, its tiers and
// what unlocks it. Costs are economy.js's. A piece whose town type has not been made yet is listed with ready false.
import { houseParts } from '../town/house.js';
import { houseSpec, houseTier } from '../town/house/plan.js';
import { bridgeSpec, bridgeParts, BRIDGE_TIERS } from '../town/bridge.js';
import { pagodaSpec, pagodaParts, pavilionSpec, pavilionParts } from '../town/tower.js';
import { TYPES } from '../town/town.js';
import { PIECES } from '../town/pieces/index.js';
import { COSTS } from './economy.js';

export const TIER_NAMES = {
  house: [
    { zh: '平屋', en: 'Low house' },
    { zh: '楼屋', en: 'Two-storey house' },
    { zh: '前店后宅', en: 'Shop house' },
    { zh: '院落大宅', en: 'Courtyard mansion' },
  ],
  bridge: [
    { zh: '石板平桥', en: 'Slab bridge' },
    { zh: '拱桥', en: 'Arch bridge' },
    { zh: '廊桥', en: 'Covered bridge' },
  ],
};

// a house's tier as its spec shows it (the seeded old town was drawn without tiers)
export function tierOf(rec) {
  const s = rec.spec;
  if (rec.type === 'house') return s.tier ?? (s.court ? 4 : s.shop ? 3 : s.storeys === 2 ? 2 : 1);
  if (rec.type === 'bridge') return s.tier ?? 2;
  return 1;
}
export function maxTier(rec) {
  if (rec.type === 'house') return 4;
  if (rec.type === 'bridge') return BRIDGE_TIERS;
  return 1;
}
// the spec of rec one tier up (or at tier t): same seed, same width, same age, its corridor kept
export function tierSpec(rec, t) {
  const old = rec.spec;
  if (rec.type === 'house') {
    // a shop that grows a court behind it goes on trading at the front: rebuilt as a plain mansion, the player had paid
    // to lose the teahouse
    const front = t === 4 && old.shop ? { shop: true, tea: !!old.tea } : null;
    const s = { ...houseTier(old.seed, t, { bays: old.bays, ...front }), age: old.age };
    if (s.shop && old.shop) { s.sign = old.sign; s.flag = old.flag; }
    if (old.corridor) s.corridor = old.corridor;
    s.tier = t;
    return s;
  }
  if (rec.type === 'bridge') return { ...bridgeSpec(old.seed, { tier: t }), hw: old.hw, tier: t };
  return { ...old };
}

const type = (t) => TYPES[t];
const piece = (o) => ({ cost: COSTS[o.id]?.[0] ?? {}, ...o, get ready() { return !!TYPES[o.type] && (o.needs ? o.needs() : true); } });

export const CATALOG = [
  piece({
    id: 'house', cat: 'home', type: 'house', zh: '民居', en: 'House', tipZh: '沿河岸摆放，自动面水；一户人家迁入', tipEn: 'Snaps to the bank and faces the water. A family moves in',
    spec: (k) => houseTier(k, 1), parts: houseParts,
  }),
  piece({
    id: 'shop', cat: 'home', type: 'house', zh: '茶楼', en: 'Teahouse', tipZh: '两层临河铺面，楼下卖茶，楼上住家', tipEn: 'Two storeys on the canal: tea below, a family above',
    spec: (k) => ({ ...houseSpec(k, { storeys: 2, shop: true, lantern: true, bays: 3, sign: 7, flag: 1 }), tier: 3 }), parts: houseParts, tier: 3,
  }),
  piece({ id: 'wharf', cat: 'trade', type: 'wharf', zh: '埠头渔家', en: 'Fisher wharf', tipZh: '临水的石埠和渔船，出米', tipEn: 'Water steps, boats and cormorants. Makes rice', spec: (k) => type('wharf').spec(k), parts: (spec, speed) => type('wharf').parts(spec, speed) }),
  piece({ id: 'timber', cat: 'trade', type: 'timber', zh: '木行', en: 'Timber yard', tipZh: '船运原木靠岸，出木', tipEn: 'Boats unload logs here. Makes timber', spec: (k) => type('timber').spec(k), parts: (spec, speed) => type('timber').parts(spec, speed) }),
  piece({ id: 'kiln', cat: 'trade', type: 'kiln', zh: '窑', en: 'Kiln', tipZh: '烧砖烧瓦，炊烟不断', tipEn: 'Fires brick and roof tile. Makes brick', spec: (k) => type('kiln').spec(k), parts: (spec, speed) => type('kiln').parts(spec, speed) }),
  piece({ id: 'dye', cat: 'trade', type: 'dye', zh: '染坊', en: 'Dye works', tipZh: '高架晾布，靛青、茜红、赭黄，出银', tipEn: 'Indigo, madder and ochre on tall racks. Makes silver', spec: (k) => type('dye').spec(k), parts: (spec, speed) => type('dye').parts(spec, speed) }),
  piece({ id: 'embroidery', cat: 'trade', type: 'embroidery', zh: '绣庄', en: 'Embroidery house', tipZh: '临窗刺绣，出银', tipEn: 'Silk work by the window. Makes silver', spec: (k) => type('embroidery').spec(k), parts: (spec, speed) => type('embroidery').parts(spec, speed) }),
  piece({
    id: 'bridge', cat: 'way', type: 'bridge', zh: '石桥', en: 'Bridge', tipZh: '指向河道，横跨两岸', tipEn: 'Point at a canal to span it',
    spec: (k) => ({ ...bridgeSpec(k, { tier: 1 }), tier: 1 }), parts: bridgeParts, view: [1, 0.42, 0.35], zoom: 0.92,
  }),
  piece({ id: 'pavilion', cat: 'landmark', type: 'pavilion', zh: '凉亭', en: 'Pavilion', tipZh: '水边或田间，歇脚看景', tipEn: 'By the water or in the fields', spec: (k) => pavilionSpec(k), parts: pavilionParts, view: [0.9, 0.5, 1] }),
  piece({ id: 'arch', cat: 'landmark', type: 'arch', zh: '牌坊', en: 'Memorial arch', tipZh: '立在镇口，刻着镇名', tipEn: 'Stands at the edge of town, carved with its name', spec: (k) => type('arch').spec(k), parts: (spec, speed) => type('arch').parts(spec, speed) }),
  piece({ id: 'stage', cat: 'landmark', type: 'stage', zh: '水上戏台', en: 'Water stage', tipZh: '临河搭台，船上看戏', tipEn: 'A stage over the water, watched from the boats', spec: (k) => type('stage').spec(k), parts: (spec, speed) => type('stage').parts(spec, speed) }),
  piece({ id: 'pagoda', cat: 'landmark', type: 'pagoda', zh: '宝塔', en: 'Pagoda', tipZh: '镇上的地标，远远就能看见', tipEn: 'A landmark seen from afar', spec: (k) => pagodaSpec(k), parts: pagodaParts, view: [0.9, 0.35, 1], zoom: 0.95 }),
  ...PIECES.map((p) => piece({ ...p, cat: 'landmark', type: p.id })),
  ...[
    ['willow', '垂柳', 'Willow', '岸边最好，枝条垂到水面', 'Best on a bank, its fronds touching the water'],
    ['peach', '桃树', 'Peach', '春天开花', 'Blossoms in spring'],
    ['plum', '梅树', 'Plum', '雪里开花', 'Flowers in the snow'],
    ['osmanthus', '桂花', 'Osmanthus', '秋天满街香', 'Scents the whole lane in autumn'],
    ['bamboo', '竹丛', 'Bamboo', '屋后一丛，四季常青', 'A clump behind the house, green all year'],
  ].map(([id, zh, en, tipZh, tipEn]) => ({
    id, cat: 'plant', type: null, plant: true, zh, en, tipZh, tipEn, cost: COSTS[id][0],
    get ready() { return !!globalThis.__river?.trees?.plant; },
  })),
];
export const PIECE = Object.fromEntries(CATALOG.map((p) => [p.id, p]));

// the catalog id a building on the map was built as (the old town's houses count as homes, its shops as teahouses)
export function pieceOf(rec) {
  if (rec.piece) return rec.piece;
  if (rec.type === 'house') return 'house';
  return PIECE[rec.type] ? rec.type : null;
}
