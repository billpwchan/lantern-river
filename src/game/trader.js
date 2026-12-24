// 过路货船: a cargo boat that comes by every few game hours, moors at the town's landing (or the player's busiest
// wharf) for four game hours (40 s at 1×) and sells timber, brick and tile, sometimes rice or a cheap boatload, for
// silver. Prices drift with the season and with what the town is short of; each visit has only a few lots of each.
// Everything is drawn from the visit's number, so a reload brings back the same boat with the same lots left.
import { nearestCanal, seeded } from '../land/site.js';
import { sampleLine } from '../play/waterway.js';

const STAY = 4; // game hours moored, from the time she ties up
const GAP = [2, 3]; // game hours between one boat leaving and the next coming
const DAY = [5.5, 18]; // boats set in between these hours, so the last (a lantern-lit dusk boat) is gone by midnight
const LEAD = 1.5; // game hours from the start, or from the end of a set piece, to the first boat
const WAIT = 2; // game hours a boatman will wait past his time while someone is looking over his goods
// a lot: so many of a good for so much silver at the base price
const LOTS = {
  wood: { get: 10, silver: 8 },
  brick: { get: 10, silver: 10 },
  rice: { get: 12, silver: 6 },
};
// season (0 spring .. 3 winter) on price: timber floats down cheap in spring, rice is dear in winter
const SEASON = { wood: [0.9, 1, 1.05, 1.15], brick: [1, 0.95, 1, 1.1], rice: [1.05, 1, 0.9, 1.2] };

const HALF = 5.5; // half the hull, bow to stern, as life draws it
const CLEAR = 4; // from the player's moored sampan and from any bridge

export function createTrader({ town, emit, heart, play }) {
  const st = { H: 0, visit: 0, next: null, coming: null, present: false, until: 0, x: 0, z: 0, yaw: 0, bx: 0, bz: 1, offers: [], bought: { wood: 0, brick: 0, rice: 0 }, buys: 0, sent: null };

  // the player's sampan: where it lies when the game starts, and where it lies now if it is tied up
  let home = null;
  const sampans = () => {
    const b = play?.boatState, out = [];
    if (b && play.mode === 'town') { home ??= { x: b.x, z: b.z }; out.push({ x: b.x, z: b.z }); }
    if (home) out.push(home);
    return out;
  };
  const _p = { x: 0, z: 0, tx: 1, tz: 0 }, _q = { x: 0, z: 0, tx: 1, tz: 0 };
  // the whole hull, bow to stern, clear of the sampan and of every bridge
  const hullClear = (x, z, tx, tz, boats) => {
    for (let u = -HALF; u <= HALF + 1e-6; u += 1) {
      const px = x + tx * u, pz = z + tz * u;
      for (const o of boats) if (Math.hypot(px - o.x, pz - o.z) < CLEAR) return false;
      for (const b of town.buildings) {
        if (b.type !== 'bridge' || !b.fp) continue;
        const c = Math.cos(b.yaw), sn = Math.sin(b.yaw), ox = px - b.x, oz = pz - b.z;
        const lx = Math.abs(ox * c - oz * sn) - b.fp.hx, lz = Math.abs(ox * sn + oz * c) - b.fp.hz;
        if (Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) < CLEAR) return false;
      }
    }
    return true;
  };
  // where it moors: by the player's wharf with the most hands, else the old town's landing, stepping along the
  // bank in 2 m steps from there until the hull lies clear
  const mooring = (works) => {
    let best = null, bn = -1;
    for (const w of works) if (w.rec.type === 'wharf' && w.workers.length > bn) { bn = w.workers.length; best = w.rec; }
    const ax = best ? best.x : heart[0], az = best ? best.z : heart[1];
    const h = nearestCanal(ax, az, { d: 0 });
    const c = h.canal;
    if (!c) return { x: ax, z: az, yaw: 0, bx: 0, bz: 1 };
    const off = h.side * (c.hw - 1.5), boats = sampans();
    let pick = null;
    for (let k = 0; k <= 40 && !pick; k++) {
      const sk = h.s + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2;
      if (sk < HALF + 2 || sk > c.length - HALF - 2) continue;
      sampleLine(c, sk, off, _p);
      if (hullClear(_p.x, _p.z, _p.tx, _p.tz, boats)) pick = sk;
    }
    sampleLine(c, pick ?? h.s, off, _p);
    sampleLine(c, pick ?? h.s, 0, _q);
    const n = Math.hypot(_p.x - _q.x, _p.z - _q.z) || 1;
    return { x: _p.x, z: _p.z, yaw: Math.atan2(_p.tx, _p.tz), bx: (_p.x - _q.x) / n, bz: (_p.z - _q.z) / n };
  };

  // the lots on this visit, priced for the town as it stands
  const draw = (stock, rates, season) => {
    const r = seeded(9173 + st.visit * 131);
    const offers = [];
    for (const good of ['wood', 'brick', 'rice']) {
      if (good === 'rice' && r() > 0.45) continue;
      const L = LOTS[good];
      // scarce goods cost more, a glut sells cheap
      const short = stock[good] < 15 || rates[good] < 0 ? 1.25 : stock[good] > 80 ? 0.85 : 1;
      const silver = Math.max(3, Math.round(L.silver * SEASON[good][season] * short * (0.92 + r() * 0.16)));
      offers.push({ id: `v${st.visit}:${good}`, good, give: { silver }, get: { [good]: L.get }, left: 2 + (r() < 0.5 ? 1 : 0) });
    }
    // a boat somebody sent for (tr.send) brings one boatload of it at a friend's price
    if (st.sent) {
      const good = st.sent, L = LOTS[good];
      const o = { id: `v${st.visit}:${good}-load`, good, bulk: true, give: { silver: Math.max(3, Math.round(L.silver * 1.1)) }, get: { [good]: L.get * 2 }, left: 1 };
      st.sent = null;
      return [o, ...offers];
    }
    // now and then one boatload at a good price
    if (r() < 0.3) {
      const good = r() < 0.5 ? 'wood' : 'brick', L = LOTS[good];
      offers.push({ id: `v${st.visit}:${good}-load`, good, bulk: true, give: { silver: Math.round(L.silver * 2.4) }, get: { [good]: L.get * 3 }, left: 1 });
    }
    return offers;
  };

  const view = () => ({
    // (x, z) on the water 1.5 m off the bank, yaw along the flow (local +z), (bx, bz) toward the bank
    present: st.present, x: st.x, z: st.z, yaw: st.yaw, bx: st.bx, bz: st.bz, until: st.present ? st.until : null, next: st.next, visit: st.visit,
    // game hours until it casts off (at 1× a game hour is 10 s)
    hoursLeft: st.present ? Math.max(0, st.until - st.H) : 0,
    // where the next boat will tie up {x, z, yaw, bx, bz}, known from the time the last one left
    coming: st.present ? null : st.coming && { ...st.coming },
    offers: st.present ? st.offers.map((o) => ({ id: o.id, good: o.good, bulk: !!o.bulk, give: { ...o.give }, get: { ...o.get }, left: o.left })) : [],
  });

  const tr = {
    get view() { return view(); },
    stats: () => ({ buys: st.buys, bought: { ...st.bought } }),
    // H: absolute game hours (day * 24 + hour); ctx.hold: a set piece is on; ctx.browsing: its card is open
    tick(H, hour, ctx) {
      st.H = H;
      if (st.next == null) st.next = H + LEAD;
      if (!st.present && !st.coming) st.coming = mooring(ctx.works);
      // her stay is counted from when she ties up: rowing in from the bend took most of it, and she cast off as she came
      if (st.present && ctx.sailing && H < (st.came ?? H) + 10) st.until = Math.max(st.until, H + STAY);
      if (st.present && H >= st.until && !(ctx.browsing && H < st.until + WAIT)) {
        st.present = false;
        st.offers = [];
        st.next = H + GAP[0] + seeded(4111 + st.visit)() * (GAP[1] - GAP[0]);
        emit('trader', { phase: 'leave', trader: view() });
        st.coming = mooring(ctx.works);
      }
      // a set piece is on: the boat comes a while after it, not straight in at its end
      if (!st.present && ctx.hold) st.next = Math.max(st.next, H + LEAD);
      if (!st.present && H >= st.next) {
        if (hour < DAY[0] || hour >= DAY[1]) { st.next = Math.floor(H / 24) * 24 + (hour >= DAY[1] ? 24 : 0) + DAY[0]; return; }
        st.visit++;
        Object.assign(st, mooring(ctx.works));
        st.coming = null;
        st.offers = draw(ctx.stock, ctx.rates, ctx.season);
        st.present = true;
        st.came = H;
        st.until = H + STAY;
        emit('trader', { phase: 'arrive', trader: view() });
      }
    },
    // someone in town has sent for a boat with this on it: it is the next to come, within the hour
    send(good) {
      st.sent = good;
      if (!st.present) st.next = Math.min(st.next ?? Infinity, st.H + 0.6);
    },
    // no boat before game hour H (the first night)
    after(H) { st.next = Math.max(st.next ?? H, H); },
    offer: (id) => (st.present ? st.offers.find((o) => o.id === id) : null),
    // take a lot (the game has checked and paid); back: put one back (undo)
    take(o, back = false) {
      o.left += back ? 1 : -1;
      st.bought[o.good] += back ? -o.get[o.good] : o.get[o.good];
      st.buys += back ? -1 : 1;
    },
    serialize: () => ({ ...st, offers: st.offers.map((o) => ({ ...o })), bought: { ...st.bought } }),
    load(d) {
      if (!d) return;
      Object.assign(st, d, { offers: (d.offers || []).map((o) => ({ ...o })), bought: { wood: 0, brick: 0, rice: 0, ...d.bought } });
    },
  };
  return tr;
}
