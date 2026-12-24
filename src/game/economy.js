// The town's goods: what everything costs, what each trade makes in a game day, what the people eat. No failure
// state: every good always comes back by itself, so a shortage only ever means waiting.
import { PIECES } from '../town/pieces/index.js';

export const GOODS = ['rice', 'wood', 'brick', 'silver'];
export const GOOD_NAMES = {
  rice: { zh: '米', en: 'Rice' },
  wood: { zh: '木', en: 'Timber' },
  brick: { zh: '砖瓦', en: 'Brick & tile' },
  silver: { zh: '银', en: 'Silver' },
  people: { zh: '人', en: 'People' },
  lamps: { zh: '灯', en: 'Lanterns' },
};

// what lies on the landing on the first night, when nobody is home to eat or work: enough for the first two houses
// and a timber yard
const START = { rice: 30, wood: 44, brick: 28, silver: 24 };

// each person eats this much rice a day
const EAT = 0.3;

// passing boats sell a little of everything each day, whoever is home, so running out is a wait, never a dead end
const BASE = { rice: 4, wood: 8, brick: 6, silver: 4 };
// the last of the rice is kept back for builders' suppers: eating never takes it (more than any one piece costs)
const KEEP = 24;

// what a worker makes in a game day, by trade
export const TRADES = {
  fish: { good: 'rice', rate: 5, zh: '渔家', en: 'Fisher', work: { zh: '打鱼', en: 'Fishing' } },
  farm: { good: 'rice', rate: 5, zh: '农户', en: 'Farmer', work: { zh: '种田', en: 'In the paddies' } },
  timber: { good: 'wood', rate: 6, zh: '木行伙计', en: 'Timber hand', work: { zh: '扛木料', en: 'Hauling timber' } },
  kiln: { good: 'brick', rate: 5, zh: '窑工', en: 'Kiln hand', work: { zh: '守窑', en: 'Minding the kiln' } },
  tea: { good: 'silver', rate: 1.5, zh: '茶倌', en: 'Tea server', work: { zh: '跑堂', en: 'Serving tea' } },
  wine: { good: 'silver', rate: 1.2, zh: '酒保', en: 'Wine seller', work: { zh: '温酒', en: 'Warming wine' } },
  rice: { good: 'rice', rate: 4, zh: '米行掌柜', en: 'Rice merchant', work: { zh: '量米', en: 'Measuring rice' } },
  cloth: { good: 'silver', rate: 1.2, zh: '布庄掌柜', en: 'Cloth merchant', work: { zh: '扯布', en: 'Cutting cloth' } },
  herb: { good: 'silver', rate: 1.2, zh: '药铺郎中', en: 'Herbalist', work: { zh: '抓药', en: 'Weighing herbs' } },
  goods: { good: 'silver', rate: 1.2, zh: '南货店掌柜', en: 'Grocer', work: { zh: '看店', en: 'Minding the shop' } },
  sauce: { good: 'silver', rate: 1.2, zh: '酱园师傅', en: 'Sauce maker', work: { zh: '翻酱', en: 'Turning the vats' } },
  dye: { good: 'silver', rate: 3, zh: '染匠', en: 'Dyer', work: { zh: '染布', en: 'Dyeing cloth' } },
  embroidery: { good: 'silver', rate: 3.5, zh: '绣娘', en: 'Embroiderer', work: { zh: '刺绣', en: 'Embroidering' } },
};
// the shop sign (kit.js SIGNS: 茶樓 酒家 米行 布莊 藥鋪 南貨 醬園 茶館) gives a shop house its trade
export const SIGN_TRADE = ['tea', 'wine', 'rice', 'cloth', 'herb', 'goods', 'sauce', 'tea'];
export const SHOP_TRADES = ['tea', 'wine', 'rice', 'cloth', 'herb', 'goods', 'sauce'];
export const TRADE_SIGN = { tea: 7, wine: 1, rice: 2, cloth: 3, herb: 4, goods: 5, sauce: 6 };

// what each piece costs, by catalog id and tier (index 0 builds it, index n upgrades it to tier n + 1)
export const COSTS = {
  house: [{ wood: 10, brick: 6, rice: 6 }, { wood: 14, brick: 10, rice: 8, silver: 6 }, { wood: 12, brick: 8, silver: 16 }, { wood: 26, brick: 24, rice: 12, silver: 32 }],
  shop: [{ wood: 22, brick: 14, rice: 10, silver: 12 }, null, null, { wood: 26, brick: 24, rice: 12, silver: 32 }],
  wharf: [{ wood: 12, brick: 6 }],
  timber: [{ wood: 8, brick: 6, silver: 6 }],
  kiln: [{ wood: 12, brick: 4, silver: 6 }],
  dye: [{ wood: 18, brick: 10, silver: 18 }],
  embroidery: [{ wood: 16, brick: 12, silver: 24 }],
  bridge: [{ brick: 14, rice: 6, silver: 8 }, { brick: 22, silver: 16 }, { wood: 24, brick: 14, silver: 30 }],
  pavilion: [{ wood: 14, brick: 8, silver: 16 }],
  arch: [{ brick: 36, silver: 44 }],
  stage: [{ wood: 40, brick: 24, rice: 16, silver: 60 }],
  pagoda: [{ wood: 30, brick: 60, rice: 20, silver: 80 }],
  willow: [{ silver: 2 }],
  bamboo: [{ silver: 2 }],
  peach: [{ silver: 3 }],
  plum: [{ silver: 3 }],
  osmanthus: [{ silver: 4 }],
  ...Object.fromEntries(PIECES.map((p) => [p.id, [p.cost ?? {}]])),
};
// taking a building down gives back half of everything put into it
export const REFUND = 0.5;

const clean = (c) => { const o = {}; for (const g of GOODS) if (c?.[g] > 0) o[g] = c[g]; return o; };
export const addCost = (a, b) => { const o = { ...a }; for (const g of GOODS) if (b?.[g]) o[g] = (o[g] || 0) + b[g]; return clean(o); };
export const scaleCost = (c, k) => { const o = {}; for (const g of GOODS) if (c?.[g]) o[g] = Math.floor(c[g] * k); return clean(o); };

export function createEconomy(emit) {
  const stock = { ...START };
  // what the stock showed last time it was announced, so 'stock' fires only when a whole number changes
  const shown = { ...START };
  const eco = {
    stock,
    // per-day production and consumption at the current staffing (refreshed by the game on each change)
    rates: { rice: 0, wood: 0, brick: 0, silver: 0 },
    made: { rice: 0, wood: 0, brick: 0, silver: 0 },
    missing(cost) {
      const m = {};
      for (const g of GOODS) if ((cost?.[g] || 0) > Math.floor(stock[g] + 1e-6)) m[g] = Math.ceil(cost[g] - Math.floor(stock[g] + 1e-6));
      return m;
    },
    canAfford(cost) { return Object.keys(eco.missing(cost)).length === 0; },
    spend(cost, why) {
      if (!eco.canAfford(cost)) return false;
      for (const g of GOODS) if (cost?.[g]) stock[g] -= cost[g];
      eco.announce(why, scaleCost(cost, -1));
      return true;
    },
    give(gift, why) {
      for (const g of GOODS) if (gift?.[g]) stock[g] += gift[g];
      eco.announce(why, gift);
    },
    announce(why, delta) {
      for (const g of GOODS) shown[g] = Math.floor(stock[g] + 1e-6);
      emit('stock', { stock: { ...shown }, delta: delta || {}, why: why || null });
    },
    // advance by d game days: workplaces make their goods, people eat. workplaces: [{rec, trade, workers: [ids]}]
    tick(d, workplaces, people, onMade) {
      if (d <= 0) return;
      for (const w of workplaces) {
        const n = w.workers.length;
        if (!n) continue;
        const T = TRADES[w.trade];
        const k = T.rate * n * d;
        stock[T.good] += k;
        eco.made[T.good] += k;
        w.acc = (w.acc || 0) + k;
        if (w.acc >= 1) { const n = Math.floor(w.acc); w.acc -= n; onMade?.(w, T.good, n); }
      }
      for (const g in BASE) stock[g] += BASE[g] * d;
      if (stock.rice > KEEP) stock.rice = Math.max(KEEP, stock.rice - EAT * people * d);
      let changed = false;
      for (const g of GOODS) if (Math.floor(stock[g] + 1e-6) !== shown[g]) changed = true;
      if (changed) eco.announce('tick');
    },
    refreshRates(workplaces, people) {
      for (const g of GOODS) eco.rates[g] = BASE[g] || 0;
      for (const w of workplaces) if (w.workers.length) { const T = TRADES[w.trade]; eco.rates[T.good] += T.rate * w.workers.length; }
      eco.rates.rice -= EAT * people;
      for (const g of GOODS) eco.rates[g] = Math.round(eco.rates[g] * 10) / 10;
    },
    serialize() { return { stock: { ...stock }, made: { ...eco.made } }; },
    load(d) {
      if (!d?.stock) return;
      for (const g of GOODS) if (Number.isFinite(d.stock[g])) stock[g] = Math.max(0, d.stock[g]);
      if (d.made) for (const g of GOODS) eco.made[g] = d.made[g] || 0;
      for (const g of GOODS) shown[g] = Math.floor(stock[g] + 1e-6);
    },
  };
  return eco;
}
