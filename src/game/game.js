// The game: what the player has lit, the people that brings home, their wishes, the town's goods, the clock, the saves
// and the selection, and every verb the player has on buildings (build, upgrade, move, turn, change trade, take down),
// each undoable. A town begins dark and empty: a house counts for anything (people, work, goods, its storeys) only once
// its lamps burn. No DOM: the ui reads the state through getters and listens for events (game.on).
import { joinCorridor, corridorClear } from '../town/house/corridors.js';
import { houseWalls } from '../town/house/plan.js';
import { createEconomy, COSTS, REFUND, GOODS, GOOD_NAMES, TRADES, SHOP_TRADES, TRADE_SIGN, addCost, scaleCost } from './economy.js';
import { createResidents, workOf, isHome, doorOf, HEART } from './residents.js';
import { createChronicle, FESTIVALS, STEP } from './chronicle.js';
import { QUARTERS, UNLOCKS, GATE, NEED, createQuarters } from './quarters.js';
import { createLinks } from './links.js';
import { createFinale } from './finale.js';
import { createClock, BLUE, DAWN } from './clock.js';
import { createSave } from './save.js';
import { fromV1, oldId, LAYOUT_1, SOUTH_BRIDGE } from './migrate.js';
import { createSelection } from './selection.js';
import { createFarm } from '../land/fields.js';
import { nearestCanal, LANE_W } from '../land/site.js';
import { LAMPS } from '../engine/uniforms.js';
import { TYPES, WATERSIDE } from '../town/town.js';
import { createTrader } from './trader.js';
import { CATALOG, PIECE, TIER_NAMES, tierOf, maxTier, tierSpec, pieceOf } from './catalog.js';

// which quarter's unlock an upgrade to this tier needs (house2 is open from the start)
const TIER_GATE = { house3: 'house3', house4: 'house4', bridge2: 'bridge2', bridge3: 'bridge3' };
// the first night there is one thing to build; the rest of the shelf comes with the morning
const FIRST = new Set(['house']);
const MORNING = { zh: '天亮以后', en: 'In the morning' };
// what the player has met (game.has, event reveal), in the order it comes
const REVEALS = ['counter', 'goal', 'goods', 'shelf', 'clock', 'chronicle', 'lanterns', 'photo', 'boat', 'boatlight'];
const FINALE_LAMPS = 1000;
const TRADE_FLAG = { tea: 1, wine: 0, rice: 2, cloth: 3, herb: 5, goods: -1, sauce: 7 };

const R = (code, zh, en) => ({ code, zh, en });
const missingText = (m) => {
  const k = Object.keys(m);
  return { zh: '还缺' + k.map((g) => GOOD_NAMES[g].zh + ' ' + m[g]).join('、'), en: 'Short of ' + k.map((g) => `${m[g]} ${GOOD_NAMES[g].en.toLowerCase()}`).join(', ') };
};

export function createGame({ town, flame = null, env, life, trees, fx, camera, rig, play, U, BU, params = new URLSearchParams() }) {
  const listeners = new Map();
  const emit = (name, data) => { for (const fn of listeners.get(name) || []) { try { fn(data); } catch (e) { console.error(e); } } };

  const eco = createEconomy(emit);
  // every building whose lamps have caught, once and for all: the finale puts the lamps out, not the town
  const lit = new Set();
  const isLit = (id) => !flame || lit.has(id);
  const residents = createResidents({ town, emit, isLit });
  // a town from version 1 stands on the old town of its day, where the buildings are numbered otherwise
  const old = town.seeded === LAYOUT_1, here = (id) => (old ? oldId(id) : id);
  const quarters = createQuarters({ town, isLit, old: () => old });
  const links = createLinks({ town, flame });
  // ?rate sets the pace and runs the clock even under the shot harness (title=0), which otherwise starts it still
  const rate = params.has('rate') ? Number(params.get('rate')) : null;
  const clock = createClock({ env, emit, rate, speed: params.has('speed') ? Number(params.get('speed')) : rate > 0 ? 1 : params.get('title') === '0' ? 0 : 1 });
  const save = createSave();
  const trader = createTrader({ town, emit, heart: HEART, play });
  const sel = createSelection({ town, camera, life, rig, U, play, emit, trader, company: (p) => flame?.company?.(p) });
  // what the cargo boat reads when it comes in: the title's 点灯 and a festival on the water hold it off
  const tradeCtx = { get sailing() { return !!life?.traderSailing; }, get hold() { return play?.mode === 'festival' || finale.active || !!document.getElementById('lr-title'); }, get browsing() { return sel.selected?.kind === 'trader'; }, get works() { return residents.works.values(); }, get stock() { return eco.stock; }, get rates() { return eco.rates; }, get season() { return Math.round(env.season ?? 0) % 4; } };
  const now = () => BU.uBuildT.value;

  // the counts the chronicle reads; built and tiers only ever grow (a goal met stays met)
  const stats = { built: {}, tiers: {}, moveins: 0, notes: {}, festivals: new Set(), people: 0, lamps: 0, peak: 0, working: {} };
  // timed jobs on the build clock: [{at, fn}]
  const jobs = [];
  const later = (at, fn) => jobs.push({ at, fn });
  // undo history: done (to undo) and undone (to redo)
  const done = [], undone = [];
  const plants = []; // [{handle, species, x, z, yaw}]
  let riverTonight = 0, lastProduce = new Map(), dirty = false;
  // each farmstead's paddies (ground's fields.js), by building id; pendingFarms holds the saved progress until made
  const farms = new Map();
  let pendingFarms = null;

  // ---------------------------------------------------------------- lamps (the score): those burning now, in the
  // buildings, along the street, and set on the river by the player tonight
  // (a festival's strings come down in the morning: they are not in the count, only in the most that ever burned)
  const countLamps = (strings = false) => {
    const t = now();
    let n = 0;
    const burns = (l) => !l.hide && !l.behind && (strings || l.kind !== 'string') && !(l.t > t) && !(l.wake > t);
    for (const L of [town.lamps, LAMPS]) for (const l of L) if (burns(l)) n++;
    for (const b of town.buildings) if (b.held) {
      const now1 = b.lamps.filter(burns).length;
      if (now1 >= b.held.n || t > b.held.until) b.held = null; else n += b.held.n - now1;
    }
    return n + riverTonight;
  };

  // ---------------------------------------------------------------- house keeping around each building
  const chimneyAt = (b) => {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    // a kiln names its own chimney top (local frame, y from rec.y)
    if (b.parts?.smoke) { const [lx, ly, lz] = b.parts.smoke; return [b.x + lx * c + lz * s, b.y + ly, b.z - lx * s + lz * c]; }
    const lx = b.fp.hx * 0.45, lz = -b.fp.hz * 0.3;
    return [b.x + lx * c + lz * s, b.top - 0.6, b.z - lx * s + lz * c];
  };
  const dropChimney = (b) => { if (b.chimney) { fx?.removeChimney?.(b.chimney); b.chimney = null; } };
  const keepChimneys = () => {
    const t = now();
    for (const b of town.buildings) {
      if ((b.type !== 'house' && b.type !== 'wharf' && b.type !== 'kiln') || b.chimney || (b.t0 > 0 && t < b.t0 + b.dur)) continue;
      const h = fx?.addChimney?.(...chimneyAt(b));
      b.chimney = h ?? true;
    }
  };
  const beforeRebuild = (rec) => { dropChimney(rec); trees?.clearWalls?.(rec); };
  const afterRebuild = (rec) => {
    if (rec.parts?.walls) rec.walls = houseWalls(rec);
    life?.addBuild?.(rec, rec.t0);
    later(rec.t0 + rec.dur, () => { if (town.buildings.includes(rec)) trees?.regrowWalls?.(rec); });
  };
  const changed = () => {
    dirty = true;
    version++;
    syncNow();
    emit('history', { canUndo: done.length > 0, canRedo: undone.length > 0 });
    save.soon(() => game.save());
  };

  // ---------------------------------------------------------------- costs
  const invested = (rec) => {
    const P = COSTS[pieceOf(rec)] || [];
    const t = tierOf(rec), from = rec.piece === 'shop' ? 3 : 1;
    let c = { ...(P[0] || {}) };
    for (let k = from; k < t; k++) c = addCost(c, P[k] || {});
    return c;
  };
  const refundOf = (rec) => scaleCost(invested(rec), REFUND);
  const upgradeCost = (rec) => (COSTS[pieceOf(rec)] || [])[tierOf(rec)] ?? COSTS.house[tierOf(rec)] ?? null;
  const isOpen = (id) => !GATE[id] || quarters.isDone(GATE[id]);
  const lockedPiece = (id) => !isOpen(id) || (!FIRST.has(id) && !revealed.has('clock'));
  const lockedTier = (rec, t) => { const k = rec.type + t; return !!TIER_GATE[k] && !isOpen(TIER_GATE[k]); };
  const needOf = (id) => (isOpen(id) ? MORNING : NEED[GATE[id]]);
  // a house still dark belongs to people who are not back yet
  const AWAY = R('dark', '屋里的人还没回来，先把灯点上', 'Nobody is home yet. Light its lamps first');

  const refuse = (action, reason, missing) => {
    emit('refused', { action, reason, missing: missing || null });
    return { ok: false, reason, missing: missing || undefined };
  };
  const pay = (action, cost) => {
    const m = eco.missing(cost);
    if (Object.keys(m).length) { const t = missingText(m); return refuse(action, R('cost', t.zh, t.en), m); }
    eco.spend(cost, action);
    return null;
  };

  // a house that carries a corridor run on (rec.join) came or went: clear the trees on the run, and life re-reads the
  // runs for its lanes once it stands
  const corridorsChanged = (rec, t) => {
    if (rec?.join && town.buildings.includes(rec)) trees?.clear?.(corridorClear([rec.join.span]));
    later(t + (rec?.dur ?? 7) + 0.5, () => life?.setCorridors?.(town.corridors));
  };

  // ---------------------------------------------------------------- the verbs (each returns {ok, reason?, missing?})
  function placeRec(id, f, spec, t, ext) {
    const P = PIECE[id];
    const rec = town.place(P.type, f, spec, t);
    town.name(rec, 'p');
    rec.piece = id;
    rec.tier = spec.tier ?? tierOf(rec);
    if (ext) {
      joinCorridor(town, ext, rec);
      corridorsChanged(rec, t);
    }
    return rec;
  }
  const build = (id, f, spec, { ext = null } = {}) => {
    const P = PIECE[id];
    if (!P || P.plant) return refuse('build', R('unknown', '没有这样东西', 'Nothing by that name'));
    if (!P.ready) return refuse('build', R('not-ready', '还在营造', 'Not ready yet'));
    if (lockedPiece(id)) return refuse('build', R('locked', needOf(id).zh, needOf(id).en));
    if (!f?.ok) return refuse('build', R('blocked', '这里放不下', 'No room here'));
    const cost = P.cost;
    const no = pay('build:' + id, cost);
    if (no) return no;
    const t = now() + 0.05;
    const rec = placeRec(id, f, spec, t, ext);
    stats.built[id] = (stats.built[id] || 0) + 1;
    done.push({ kind: 'build', id: rec.id, desc: town.describe(rec), cost });
    undone.length = 0;
    emit('built', { rec });
    changed();
    return { ok: true, rec };
  };
  const plant = (species, x, z, yaw) => {
    const P = PIECE[species];
    if (!P?.plant || !trees?.plant) return refuse('plant', R('not-ready', '还在营造', 'Not ready yet'));
    if (lockedPiece(species)) return refuse('plant', R('locked', needOf(species).zh, needOf(species).en));
    const can = trees.canPlant(species, x, z);
    if (!can.ok) return refuse('plant', R('blocked:' + can.reason, '这里种不下', "It won't grow here"));
    const no = pay('plant:' + species, P.cost);
    if (no) return no;
    const handle = trees.plant(species, x, z, yaw);
    const entry = { handle, species, x: handle.x, z: handle.z, yaw: handle.yaw };
    plants.push(entry);
    stats.built[species] = (stats.built[species] || 0) + 1;
    done.push({ kind: 'plant', entry, cost: P.cost });
    undone.length = 0;
    changed();
    return { ok: true, handle };
  };
  const canDemolish = (rec) => !(rec.id[0] === 's' && !isLit(rec.id)) && town.canRemove(rec) && !(rec.spec?.corridor?.arc && !rec.join && (!rec.spec.corridor.arc.loOpen || !rec.spec.corridor.arc.hiOpen));
  const demolish = (rec) => {
    if (!town.buildings.includes(rec)) return refuse('demolish', R('gone', '已经拆了', 'Already gone'));
    if (rec.id[0] === 's' && !isLit(rec.id)) return refuse('demolish', AWAY);
    if (!canDemolish(rec)) return refuse('demolish', R('tied', '廊棚连着邻家，拆不得', 'Its covered walkway runs on into the neighbours'));
    const desc = town.describe(rec), refund = refundOf(rec);
    beforeRebuild(rec);
    if (sel.selected?.rec === rec) sel.select(null);
    town.remove(rec, now() + 0.05);
    eco.give(refund, 'demolish');
    done.push({ kind: 'demolish', id: rec.id, desc, refund });
    undone.length = 0;
    emit('removed', { id: rec.id });
    changed();
    return { ok: true, refund };
  };
  const upgrade = (rec) => {
    if (!town.buildings.includes(rec)) return refuse('upgrade', R('gone', '已经拆了', 'Already gone'));
    if (!isLit(rec.id)) return refuse('upgrade', AWAY);
    const t0 = tierOf(rec);
    if (t0 >= maxTier(rec)) return refuse('upgrade', R('max', '已是最好', 'Already at its finest'));
    if (lockedTier(rec, t0 + 1)) { const n = needOf(rec.type + (t0 + 1)); return refuse('upgrade', R('locked', n.zh, n.en)); }
    const spec = tierSpec(rec, t0 + 1);
    const f = town.canRebuild(rec, spec);
    if (!f) return refuse('upgrade', R('no-room', '后面没有地方扩建', 'No room to build out behind'));
    const cost = upgradeCost(rec);
    const no = pay('upgrade', cost);
    if (no) return no;
    const from = { snap: rec.snap, tier: t0 };
    beforeRebuild(rec);
    town.rebuild(rec, f, spec, now() + 0.05);
    rec.tier = t0 + 1;
    afterRebuild(rec);
    const key = rec.type + (t0 + 1);
    stats.tiers[key] = (stats.tiers[key] || 0) + 1;
    done.push({ kind: 'upgrade', id: rec.id, from, to: { snap: rec.snap, tier: t0 + 1 }, cost });
    undone.length = 0;
    emit('changed', { rec, what: 'upgrade' });
    changed();
    return { ok: true, rec };
  };
  // a building's frame as plain data (canal by id), for the history and the save
  const frameOf = (rec) => ({ x: rec.x, z: rec.z, yaw: rec.yaw, yawTurn: rec.yawTurn, fp: { hx: rec.fp.hx, hz: rec.fp.hz }, canal: rec.canal?.id ?? null, side: rec.side ?? 0, s: rec.s ?? null, snap: rec.snap });
  const move = (rec, f) => {
    if (!town.buildings.includes(rec)) return refuse('move', R('gone', '已经拆了', 'Already gone'));
    if (!town.canMove(rec)) return refuse('move', R('tied', '廊棚连着邻家，挪不动', 'Its covered walkway ties it to the neighbours'));
    if (!f?.ok) return refuse('move', R('blocked', '这里放不下', 'No room here'));
    const from = frameOf(rec);
    beforeRebuild(rec);
    town.move(rec, { ...f, yawTurn: f.yawTurn ?? rec.yawTurn }, now() + 0.05);
    afterRebuild(rec);
    done.push({ kind: 'move', id: rec.id, from, to: frameOf(rec) });
    undone.length = 0;
    emit('changed', { rec, what: 'move' });
    changed();
    return { ok: true, rec };
  };
  // where rec would go if moved to (x, z): it is not in its own way. A bridge takes the width of the canal it spans
  const suggestMove = (rec, x, z, yawTurn = rec.yawTurn) => {
    const spec = { ...rec.spec };
    const f = town.offer(rec.type, x, z, spec, yawTurn, rec);
    f.yawTurn = yawTurn;
    f.spec = spec;
    return f;
  };
  const rotate = (rec) => {
    if (!town.buildings.includes(rec)) return refuse('rotate', R('gone', '已经拆了', 'Already gone'));
    if (!town.canRotate(rec)) return refuse('rotate', R('fixed', '临河的屋子要面水', 'A house on the bank faces the water'));
    const from = frameOf(rec);
    beforeRebuild(rec);
    town.rotate(rec, now() + 0.05);
    afterRebuild(rec);
    done.push({ kind: 'move', id: rec.id, from, to: frameOf(rec) });
    undone.length = 0;
    emit('changed', { rec, what: 'rotate' });
    changed();
    return { ok: true, rec };
  };
  const RETRADE_COST = { silver: 6 };
  const shopSpec = (rec, trade) => {
    const s = JSON.parse(rec.snap);
    if (rec.spec.corridor) s.corridor = rec.spec.corridor;
    s.sign = TRADE_SIGN[trade];
    s.flag = TRADE_FLAG[trade];
    return s;
  };
  const retrade = (rec, trade) => {
    if (!town.buildings.includes(rec)) return refuse('retrade', R('gone', '已经拆了', 'Already gone'));
    if (!isLit(rec.id)) return refuse('retrade', AWAY);
    if (rec.type !== 'house' || !rec.spec.shop) return refuse('retrade', R('no-shop', '这里不是铺面', 'Not a shop'));
    if (!SHOP_TRADES.includes(trade)) return refuse('retrade', R('unknown', '没有这一行', 'No such trade'));
    if (workOf(rec)?.trade === trade) return { ok: true, rec };
    const spec = shopSpec(rec, trade);
    const f = town.canRebuild(rec, spec);
    if (!f) return refuse('retrade', R('no-room', '这里放不下', 'No room here'));
    const no = pay('retrade', RETRADE_COST);
    if (no) return no;
    const from = { snap: rec.snap, tier: rec.tier ?? tierOf(rec) };
    beforeRebuild(rec);
    town.rebuild(rec, f, spec, now() + 0.05, { speed: 0.35 });
    afterRebuild(rec);
    done.push({ kind: 'upgrade', id: rec.id, from, to: { snap: rec.snap, tier: from.tier }, cost: RETRADE_COST });
    undone.length = 0;
    emit('changed', { rec, what: 'retrade' });
    changed();
    return { ok: true, rec };
  };
  // buy one lot off the cargo boat: silver for goods, undoable while the goods are still in stock
  const buy = (offerId) => {
    const o = trader.offer(offerId);
    if (!o) return refuse('buy', R('gone', '货船已经开走了', 'The boat has gone'));
    if (o.left <= 0) return refuse('buy', R('sold', '这一份卖完了', 'Sold out'));
    const no = pay('buy', o.give);
    if (no) return no;
    eco.give(o.get, 'buy');
    trader.take(o);
    stats.notes.buy = (stats.notes.buy || 0) + 1;
    done.push({ kind: 'buy', offerId, give: { ...o.give }, get: { ...o.get } });
    undone.length = 0;
    emit('trader', { phase: 'buy', offer: { id: o.id, good: o.good, give: { ...o.give }, get: { ...o.get }, left: o.left }, trader: trader.view });
    changed();
    return { ok: true, got: { ...o.get }, left: o.left };
  };
  const assign = (pid, workRec) => {
    const r = residents.reassign(pid, workRec ? workRec.id ?? workRec : null);
    if (!r.ok) {
      const why = { full: R('full', '那边人手已满', 'No room there'), 'not-adult': R('not-adult', '还小，或者年纪大了', 'Too young, or retired'), 'no-work': R('no-work', '那里不招人', 'No work there') }[r.code];
      return refuse('assign', why);
    }
    changed();
    return { ok: true };
  };

  // ---------------------------------------------------------------- undo / redo
  const specFrom = (rec, snap) => { const s = JSON.parse(snap); if (rec.spec.corridor && s.corridor) s.corridor = rec.spec.corridor; return s; };
  const apply = (op, back) => {
    const t = now() + 0.05;
    const rec = op.id ? town.byId(op.id) : null;
    switch (op.kind) {
      case 'build': {
        if (back) {
          if (!rec || !canDemolish(rec)) return R('tied', '廊棚连着邻家，撤不回', 'Its covered walkway runs on into a later house');
          beforeRebuild(rec);
          if (sel.selected?.rec === rec) sel.select(null);
          town.remove(rec, t);
          if (rec.join) corridorsChanged(rec, t);
          eco.give(op.cost, 'undo');
          emit('removed', { id: op.id });
        } else {
          const m = eco.missing(op.cost);
          if (Object.keys(m).length) return { ...R('cost', missingText(m).zh, missingText(m).en), missing: m };
          eco.spend(op.cost, 'redo');
          const r2 = town.restore(op.desc, t);
          if (r2.join) corridorsChanged(r2, t);
          emit('built', { rec: r2 });
        }
        return null;
      }
      case 'demolish': {
        if (back) {
          const m = eco.missing(op.refund);
          if (Object.keys(m).length) return { ...R('cost', missingText(m).zh, missingText(m).en), missing: m };
          const f = town.frameOf(op.desc);
          if (op.desc.type !== 'bridge' && !town.fits(f)) return R('blocked', '原地已经有东西了', 'Something stands there now');
          eco.spend(op.refund, 'undo');
          const r2 = town.restore(op.desc, t);
          if (r2.join) corridorsChanged(r2, t);
          emit('built', { rec: r2 });
        } else {
          if (!rec || !canDemolish(rec)) return R('tied', '廊棚连着邻家，拆不得', 'Its covered walkway runs on into the neighbours');
          beforeRebuild(rec);
          town.remove(rec, t);
          eco.give(op.refund, 'redo');
          emit('removed', { id: op.id });
        }
        return null;
      }
      case 'upgrade': {
        if (!rec) return R('gone', '已经拆了', 'Already gone');
        const to = back ? op.from : op.to;
        const spec = specFrom(rec, to.snap);
        const f = town.canRebuild(rec, spec);
        if (!f) return R('no-room', '这里放不下', 'No room here');
        if (!back) { const m = eco.missing(op.cost); if (Object.keys(m).length) return { ...R('cost', missingText(m).zh, missingText(m).en), missing: m }; eco.spend(op.cost, 'redo'); } else eco.give(op.cost, 'undo');
        beforeRebuild(rec);
        town.rebuild(rec, f, spec, t);
        rec.tier = to.tier;
        afterRebuild(rec);
        emit('changed', { rec, what: back ? 'undo' : 'redo' });
        return null;
      }
      case 'move': {
        if (!rec) return R('gone', '已经拆了', 'Already gone');
        const to = back ? op.from : op.to;
        const f = town.frameOf(to);
        if (!town.canMove(rec)) return R('tied', '廊棚连着邻家，挪不动', 'Its covered walkway ties it to the neighbours');
        if (rec.type !== 'bridge' && !town.fits(f, rec)) return R('blocked', '原地已经有东西了', 'Something stands there now');
        beforeRebuild(rec);
        rec.yawTurn = to.yawTurn ?? rec.yawTurn;
        town.rebuild(rec, f, to.snap ? JSON.parse(to.snap) : rec.spec, t);
        afterRebuild(rec);
        emit('changed', { rec, what: back ? 'undo' : 'redo' });
        return null;
      }
      case 'buy': {
        const o = trader.offer(op.offerId);
        if (back) {
          const m = eco.missing(op.get);
          if (Object.keys(m).length) return R('used', '买来的已经用掉了', 'What you bought is already spent');
          eco.spend(op.get, 'undo');
          eco.give(op.give, 'undo');
          if (o) trader.take(o, true);
          stats.notes.buy = Math.max(0, (stats.notes.buy || 0) - 1);
        } else {
          if (!o || o.left <= 0) return R('gone', '货船已经开走了', 'The boat has gone');
          const m = eco.missing(op.give);
          if (Object.keys(m).length) return { ...R('cost', missingText(m).zh, missingText(m).en), missing: m };
          eco.spend(op.give, 'redo');
          eco.give(op.get, 'redo');
          trader.take(o);
          stats.notes.buy = (stats.notes.buy || 0) + 1;
        }
        emit('trader', { phase: 'buy', trader: trader.view });
        return null;
      }
      case 'plant': {
        if (back) {
          if (op.entry.handle) trees?.unplant?.(op.entry.handle);
          const i = plants.indexOf(op.entry);
          if (i >= 0) plants.splice(i, 1);
          eco.give(op.cost, 'undo');
        } else {
          const m = eco.missing(op.cost);
          if (Object.keys(m).length) return { ...R('cost', missingText(m).zh, missingText(m).en), missing: m };
          if (!trees.canPlant(op.entry.species, op.entry.x, op.entry.z).ok) return R('blocked', '这里种不下', "It won't grow here");
          eco.spend(op.cost, 'redo');
          op.entry.handle = trees.plant(op.entry.species, op.entry.x, op.entry.z, op.entry.yaw);
          plants.push(op.entry);
        }
        return null;
      }
    }
    return null;
  };
  const undo = () => {
    const op = done[done.length - 1];
    if (!op) return refuse('undo', R('empty', '没有可撤回的', 'Nothing to undo'));
    const no = apply(op, true);
    if (no) return refuse('undo', no, no.missing);
    undone.push(done.pop());
    changed();
    return { ok: true, op: op.kind };
  };
  const redo = () => {
    const op = undone[undone.length - 1];
    if (!op) return refuse('redo', R('empty', '没有可重做的', 'Nothing to redo'));
    const no = apply(op, false);
    if (no) return refuse('redo', no, no.missing);
    done.push(undone.pop());
    changed();
    return { ok: true, op: op.kind };
  };

  // ---------------------------------------------------------------- the light, and whom it brings home
  // T: seconds this page has been played; lastCatch, homeAt: when a lamp last caught, when the first house was lit
  let T = 0, lastCatch = -1e9, homeAt = null, landingAt = null, dawnAt = null, hush = 0, booting = true, version = 0;
  flame?.on('catch', (e) => { lastCatch = T; if (e.by === 'boat' && !finale.active) reveal('boatlight'); });
  flame?.on('change', () => {
    const fresh = [];
    for (const id of flame.lit) if (!lit.has(id)) { lit.add(id); fresh.push(id); }
    if (booting || !fresh.length) return;
    version++;
    homeAt ??= T;
    dirty = true;
    // a whole town lit at one go (a tool, a test) is a town that was always lit
    if (fresh.length > 3) return settleIn();
    syncT = 1;
    save.soon(() => game.save());
  });
  const settleIn = () => {
    residents.sync(now(), true);
    quarters.check();
    for (const id of REVEALS) reveal(id);
    clock.still = false; clock.sweep = null; clock.day = Math.max(1, clock.day);
    chron.past(LIT_WISHES);
    syncNow();
    updateStats();
  };
  // the wishes that ask for light, or for a house to carry it: behind a town that is lit already
  const LIT_WISHES = ['door', 'street', 'lu', 'stage', 'yu', 'gallery', 'bow', 'below', 'jiang', 'creek', 'bridge', 'far', 'pagoda', 'fields'];

  // the middle of the lane before a point, on its side of the water, `along` metres down it
  const laneBy = (x, z, along = 0) => {
    const h = nearestCanal(x, z, { d: 0 }, null, 1e9);
    if (!h.canal) return { x, z };
    const nx = (x - h.px) / Math.max(h.d, 1e-3), nz = (z - h.pz) / Math.max(h.d, 1e-3), o = h.canal.hw + LANE_W * 0.55;
    return { x: h.px + nx * o + h.tx * along, z: h.pz + nz * o + h.tz * along };
  };
  // a family coming home walks the last stretch along the lit lane, from a neighbour's door some way off; where no
  // neighbour is home yet they step off a boat a few doors down
  residents.cameFrom = (rec) => {
    const [x, z] = doorOf(rec);
    let best = null, bk = Infinity;
    for (const f of residents.families.values()) {
      if (f.rec === rec) continue;
      const [a, b] = doorOf(f.rec), d = Math.hypot(a - x, b - z);
      if (d < 14 || d > 48 || flame?.crosses(a, b, x, z)) continue;
      if (Math.abs(d - 26) < bk) { bk = Math.abs(d - 26); best = laneBy(a, b); }
    }
    return best ?? laneBy(x, z, 13);
  };
  // the family a house of the player's is for: the one waiting to carry the light where this house carries it
  residents.guestFor = (rec) => {
    if (rec.id[0] !== 'p') return null;
    for (const w of chron.wishes) {
      const keys = w.guests ? (chron.current === w.id ? w.guests : []) : w.link && w.by[0].includes('.') && residents.isGuest(w.by[0]) && links.reached(rec, w.sites).length ? [w.by[0].split('.')[0]] : [];
      const g = keys.find((k) => !residents.houseOf(k));
      if (g) return g;
    }
    return null;
  };

  // ---------------------------------------------------------------- what the player has met
  const revealed = new Set();
  let revealWait = 0;
  const reveal = (id) => {
    if (revealed.has(id)) return false;
    revealed.add(id);
    dirty = true;
    emit('reveal', { id });
    // the morning's pieces are on the shelf now
    if (id === 'clock') emit('unlock', { ids: CATALOG.filter((P) => !FIRST.has(P.id) && !GATE[P.id]).map((P) => P.id), chapter: null, festivals: [], zh: [], en: [] });
    return true;
  };
  // each thing as it is first needed, one at a time
  const meet = (dt) => {
    if ((revealWait -= dt) > 0) return;
    const w = chron.wish, day = !clock.still, met = Object.keys(chron.done).length;
    const due = {
      counter: stats.lamps > 0,
      // the first wish shows once the first house has been lit and the hand has paused; the street's own show comes first
      goal: homeAt != null && (landingAt != null ? T - landingAt > 4 : T - homeAt > 6 && T - lastCatch > 3),
      goods: revealed.has('goal') && landingAt != null && w?.kind === 'build',
      shelf: revealed.has('goods'),
      clock: day,
      chronicle: day && met >= 3 && T - (dawnAt ?? -1e9) > 12,
      lanterns: revealed.has('clock') && clock.hour >= 18.9 && clock.hour < 23,
      photo: day && quarters.done.size >= 2 && T - (dawnAt ?? -1e9) > 40,
      // (whoever lights on ahead of the wishes needs it too: what is left then lies along the water)
      boat: day && (w?.kind === 'boat' || w?.kind === 'net' || w?.way === 'boat' || quarters.isDone('gallery') || quarters.isDone('south')),
      boatlight: revealed.has('boat') && play?.mode === 'boat',
    };
    for (const id of REVEALS) if (due[id] && reveal(id)) { revealWait = id === 'goods' ? 0.15 : 1.4; return; }
  };

  // ---------------------------------------------------------------- the first night and its dawn
  // it ends when the first quarter burns and a new house has carried the light on (or it got there some other way)
  const nightDone = () => quarters.isDone('landing') && [...lit].some((id) => id[0] === 'p' ? isHome(town.byId(id) ?? { type: '' }) : !QUARTERS[0].sites.includes(id));
  // the neighbours bring what a piece still lacks; true if there was anything to bring
  const chipIn = (cost) => {
    const m = eco.missing(cost);
    if (!Object.keys(m).length) return false;
    eco.give(m, 'neighbours');
    emit('gift', { why: 'neighbours', goods: m, zh: '邻居们凑了些料过来', en: 'The neighbours have brought what they could spare' });
    return true;
  };
  // the light has stopped at a gap and there is nothing left to build with: they see to that too, once for each wish
  let shortT = 0;
  const helpAcross = (dt) => {
    const g = goalView;
    if (clock.still || finale.active || !(g?.link && g.kind === 'build' && g.to) || eco.canAfford(COSTS[g.piece][0]) || stats.notes['help:' + g.id]) { shortT = 0; return; }
    if ((shortT += dt) > 20 && chipIn(COSTS[g.piece][0])) stats.notes['help:' + g.id] = 1;
  };
  const firstNight = () => {
    if (!clock.still || clock.sweep || finale.active || !quarters.isDone('landing')) return;
    if (!nightDone()) {
      // nothing is earned while the clock stands, so the neighbours see to it that one house can always be built
      const waiting = town.buildings.some((b) => b.id[0] === 'p' && !isLit(b.id) && isHome(b));
      if (!waiting) chipIn(COSTS.house[0]);
      return;
    }
    // not while the player is still carrying the light down the next street
    if (T - lastCatch < (quarters.isDone('stage') ? 5 : 40)) return;
    emit('dawn', {});
    clock.runTo(DAWN, { free: true, then: () => { clock.still = false; clock.day = Math.max(1, clock.day); dawnAt = T; trader.after(24 * (clock.day - 1) + 9); dirty = true; } });
  };

  // ---------------------------------------------------------------- the wishes: who asks, what is to be done, what follows
  const up = (b) => !(b.t0 > 0) || now() >= b.t0 + b.dur;
  const facts = {
    get lamps() { return stats.lamps; }, get peak() { return stats.peak; }, get people() { return stats.people; },
    get notes() { return stats.notes; }, get festivals() { return stats.festivals; },
    get all() { return quarters.done.size === QUARTERS.length; },
    get finaleReady() { return game.finaleReady; },
    get homes() { let n = 0; for (const id of residents.families.keys()) if (id[0] === 'p') n++; return n; },
    lit: (ids) => ids.filter((id) => isLit(id) && town.byId(id)).length,
    standing: (ids) => ids.filter((id) => town.byId(id)).length,
    open: (ids) => ids.filter((id) => town.byId(id) && (isLit(id) || flame?.isReady(id))).length,
    stands: (piece) => (PIECE[piece].plant ? plants.filter((p) => p.species === piece && !p.gift).length : town.buildings.filter((b) => b.id[0] === 'p' && b.piece === piece && isLit(b.id) && up(b)).length),
    raised: (type, t) => (stats.tiers[type + t] || 0),
    canRaise: () => true,
    quarter: (id) => quarters.isDone(id),
    has: (id) => revealed.has(id),
    unlocked: (id) => isOpen(id),
  };
  const brief = (p, more = {}) => {
    const tr = residents.tradeOf(p);
    return { pid: p.id, zh: p.zh, en: p.en, callZh: p.callZh ?? null, sex: p.sex, age: p.age, stage: p.stage, trade: tr ? { id: tr, zh: TRADES[tr].zh, en: TRADES[tr].en } : null, waiting: false, ...more };
  };
  // where the light could be carried across for a wish, kept until the town changes
  let plotMemo = new Map(), plotVer = -1;
  const plotFor = (piece, sites) => {
    if (plotVer !== version) { plotMemo = new Map(); plotVer = version; }
    const k = piece + sites.join();
    if (!plotMemo.has(k)) plotMemo.set(k, links.spots(PIECE[piece].type, PIECE[piece].spec(town.seed * 31 + 1000), { to: sites, count: 1, ver: String(version) })[0] ?? null);
    return plotMemo.get(k);
  };
  const landingFor = (w) => {
    if (w.id === 'door') { const [x, z] = doorOf(town.byId('s8')); return laneBy(x, z, -9); }
    const q = w.sites && plotFor(w.piece ?? 'house', w.sites);
    return q ? laneBy(q.x, q.z) : laneBy(HEART[0], HEART[1]);
  };
  const voice = (w) => {
    const present = (pid) => { const p = residents.people.get(pid); if (!p) return null; const f = residents.families.get(p.homeId), at = life?.where?.(pid), d = doorOf(f.rec); return { by: brief(p, { family: residents.familyName(f) }), at: at ? { x: at.x, z: at.z } : { x: d[0], z: d[1] } }; };
    for (const c of w.by.map(here)) {
      const [key, i] = c.split('.');
      if (i == null) {
        // anyone of that age, from the quarter itself if somebody is home there
        const Q = QUARTERS.find((q) => q.id === w.q), L = [...residents.people.values()].filter((p) => p.stage === c);
        const p = L.find((q) => Q?.sites.includes(q.homeId)) ?? L[0];
        if (p) return present(p.id);
      } else if (residents.isGuest(c)) {
        const f = residents.houseOf(key);
        if (f) return present(f.people[+i]);
        if (w.link && chron.done[w.id] == null) { const g = residents.waiting(key), p = g.people[+i]; return { by: brief(p, { pid: null, family: g.family, waiting: true }), at: landingFor(w) }; }
      } else {
        const v = present(c);
        if (v) return v;
        if (w.id === 'door' && town.byId(key)) { const g = residents.absent(town.byId(key)), p = g.people[+i]; return { by: brief(p, { family: g.family, waiting: true }), at: landingFor(w) }; }
      }
    }
    const any = residents.people.keys().next().value;
    return any ? present(any) : { by: null, at: null };
  };
  const middle = (b) => ({ x: b.x, z: b.z, id: b.id });
  const nearestOf = (ids, at) => { let best = null, bd = Infinity; for (const id of ids) { const b = town.byId(id); const d = Math.hypot(b.x - (at?.x ?? HEART[0]), b.z - (at?.z ?? HEART[1])); if (d < bd) { bd = d; best = b; } } return best && middle(best); };
  // the next thing to do toward a wish, as the town stands
  const step = (w) => {
    if (w.kind === 'upgrade') {
      const goal = (b) => b.type === PIECE[w.piece].type && isLit(b.id) && tierOf(b) < w.tier && up(b);
      const home = residents.isGuest(w.home + '.0') ? residents.houseOf(w.home)?.rec : town.byId(here(w.home ?? ''));
      const b = home && goal(home) && town.canRebuild(home, tierSpec(home, w.tier)) ? home : raisable(w.piece, w.tier, goal);
      return b ? { home: b.id, to: middle(b) } : { kind: 'build' };
    }
    if (w.sites) {
      const dark = w.sites.filter((id) => town.byId(id) && !isLit(id));
      if (!dark.length) return w.link ? { kind: 'light', sites: [] } : null; // lit, the last lamps still catching
      const ready = dark.filter((id) => flame?.isReady(id));
      if (ready.length) return { kind: 'light', way: ready.length < dark.length ? w.way ?? null : null, sites: dark, to: nearestOf(ready, null) };
      const mine = town.buildings.find((b) => b.id[0] === 'p' && !isLit(b.id) && up(b) && links.reached(b, dark).length);
      if (mine) return { kind: 'light', sites: [mine.id], to: middle(mine), say: { ...(w.up ?? STEP.lamp) } };
      if (w.way === 'boat') return { sites: dark, to: nearestOf(dark, play?.boatState) };
      // the first night: a house stands somewhere else, still dark, and there is nothing left to build with. That one first
      const other = clock.still && !eco.canAfford(COSTS.house[0]) && town.buildings.find((b) => b.id[0] === 'p' && isHome(b) && !isLit(b.id) && up(b));
      if (other) return { kind: 'light', sites: [other.id], to: middle(other), say: { ...(w.up ?? STEP.lamp) } };
      const q = plotFor(w.piece ?? 'house', dark), to = q && { x: q.x, z: q.z, yaw: q.yaw };
      return w.link ? { sites: dark, to } : { kind: 'build', piece: 'house', link: true, sites: dark, to, say: { ...STEP.gap } };
    }
    if (w.kind === 'build' && !PIECE[w.piece].plant) {
      const mine = town.buildings.find((b) => b.id[0] === 'p' && b.piece === w.piece && !isLit(b.id) && up(b));
      if (mine) return { kind: 'light', sites: [mine.id], to: middle(mine), say: { ...(w.up ?? STEP.lamp) } };
    }
    if (w.kind === 'people') {
      const mine = town.buildings.find((b) => b.id[0] === 'p' && isHome(b) && !isLit(b.id) && up(b));
      if (mine) return { kind: 'light', sites: [mine.id], to: middle(mine), say: { ...(w.up ?? STEP.lamp) } };
    }
    return null;
  };
  // the nearest building of a kind with room to be raised as far as tier t, kept until the town changes
  let raiseMemo = { k: '', b: null };
  const raisable = (piece, t, goal) => {
    const k = piece + t + ':' + version;
    if (raiseMemo.k !== k) {
      const L = town.buildings.filter(goal).sort((a, b) => tierOf(b) - tierOf(a) || Math.hypot(a.x - HEART[0], a.z - HEART[1]) - Math.hypot(b.x - HEART[0], b.z - HEART[1]));
      raiseMemo = { k, b: L.find((b) => town.canRebuild(b, tierSpec(b, t))) ?? null };
    }
    return raiseMemo.b && goal(raiseMemo.b) ? raiseMemo.b : null;
  };
  // no plot is left from which a building could pass the light on (the gap has been filled some other way): whoever asked
  // takes a lantern across on foot, so a wish for light can always be met
  let stuckT = 0;
  const carryOver = (dt) => {
    const g = goalView;
    if (!(g?.link && g.kind === 'build' && g.sites.length && !g.to) || finale.active || flame?.hand.down) { stuckT = 0; return; }
    if ((stuckT += dt) < 6) return;
    stuckT = 0;
    const near = g.sites.map((id) => flame.sites.get(id)).filter((S) => S && !S.lit && S.built).sort((a, b) => Math.hypot(a.x - g.at.x, a.z - g.at.z) - Math.hypot(b.x - g.at.x, b.z - g.at.z))[0];
    if (near) flame.lightSite(near.id, { x: g.at.x, z: g.at.z, by: 'walk' });
  };
  const granted = (w) => {
    if (w.reward) eco.give(w.reward, 'wish:' + w.id);
    // whoever asked for a place of work goes to work there
    if (w.hire) {
      const v = voice(w), b = town.buildings.find((q) => q.id[0] === 'p' && q.piece === w.piece && isLit(q.id));
      if (v.by?.pid && b) residents.hire(v.by.pid, b.id);
    }
    const g = w.gift;
    if (g?.boat) trader.send(g.boat);
    if (g?.tree) for (const id of g.at) plantBy(town.byId(id), g.tree);
    if (g?.opens) openShop(town.byId(g.opens), g.trade);
    dirty = true;
    save.soon(() => game.save());
  };
  // a tree by somebody's door, theirs and not the player's to undo
  const plantBy = (rec, species) => {
    if (!rec || !trees?.canPlant) return;
    const [x, z] = doorOf(rec);
    for (let r = 2; r < 12; r += 0.75) for (let a = 0; a < 6.28; a += 0.45) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (flame?.crosses(x, z, px, pz) || !trees.canPlant(species, px, pz).ok) continue;
      const handle = trees.plant(species, px, pz);
      if (handle) plants.push({ handle, species, x: handle.x, z: handle.z, yaw: handle.yaw, gift: true });
      return;
    }
  };
  // a family takes its shutters down and trades from the front room: the house is rebuilt as a shop on its own footing
  const openShop = (rec, trade) => {
    if (!rec || rec.type !== 'house' || rec.spec.shop || !isLit(rec.id)) return;
    const spec = tierSpec(rec, 3);
    spec.sign = TRADE_SIGN[trade]; spec.flag = TRADE_FLAG[trade];
    const f = town.canRebuild(rec, spec);
    if (!f) return;
    beforeRebuild(rec);
    town.rebuild(rec, f, spec, now() + 0.05);
    rec.tier = 3;
    afterRebuild(rec);
    emit('changed', { rec, what: 'opens' });
    changed();
  };
  const finale = createFinale({
    town, flame, clock, emit, now,
    portrait: () => ({ day: Math.max(1, clock.day), lamps: Math.max(countLamps(), stats.peak), people: residents.people.size, families: residents.families.size, houses: town.buildings.filter((b) => b.type === 'house').length, quarters: quarters.list() }),
    onScroll: () => { dirty = true; save.soon(() => game.save()); },
    onEnd: (done) => { if (done) stats.notes.finale = (stats.notes.finale || 0) + 1; syncT = 1; dirty = true; save.soon(() => game.save()); },
  });

  // ---------------------------------------------------------------- the tick
  let syncT = 0, lampT = 0, lastVersion = -1;
  const syncNow = () => {
    // a building placed straight through town.place (a test, a tool) joins the town as the player's
    for (const b of town.buildings) if (b.id == null) { town.name(b, 'p'); b.piece ??= PIECE[b.type] ? b.type : null; b.tier ??= tierOf(b); }
    const before = residents.families.size;
    const was = new Set(residents.families.keys());
    residents.sync(now(), false);
    for (const [id, f] of residents.families) if (!was.has(id)) f.since = Math.max(1, clock.day);
    // families that moved into homes the player built (or put back) count toward the chronicle
    for (const id of residents.families.keys()) if (!was.has(id) && id?.[0] === 'p') stats.moveins++;
    if (residents.families.size !== before || residents.version !== lastVersion) refreshRates();
    keepChimneys();
    stats.people = residents.people.size;
    if (residents.version !== lastVersion) {
      lastVersion = residents.version;
      life?.setPeople?.(residents.list());
    }
  };
  const refreshRates = () => {
    eco.refreshRates(residents.works.values(), residents.people.size);
    stats.working = {};
    for (const w of residents.works.values()) if (w.workers.length) stats.working[w.trade] = true;
  };
  const updateStats = () => {
    if (!finale.active) stats.peak = Math.max(stats.peak, countLamps(true));
    const n = countLamps();
    if (n === stats.lamps) return;
    const delta = n - stats.lamps;
    stats.lamps = n;
    emit('lamps', { count: n, n, delta });
  };

  // farms follow the farmsteads: dropped when the house goes, moves or stops farming, made again one a frame (each
  // claims its nearest free plots, so they are made in the works order, the same on every load)
  const keepFarms = () => {
    for (const [id, f] of farms) {
      const w = residents.works.get(id);
      if (!w || w.trade !== 'farm' || w.rec !== f.rec || f.x0 !== f.rec.x || f.z0 !== f.rec.z) { f.release(); farms.delete(id); }
    }
    for (const w of residents.works.values()) {
      if (w.trade !== 'farm') continue;
      const p = residents.people;
      w.atWork = w.workers.filter((pid) => residents.at(p.get(pid), clock.hour)?.at === 'work').length;
    }
  };
  const growFarms = (dDays) => {
    let made = false;
    for (const w of residents.works.values()) {
      if (w.trade !== 'farm') continue;
      let f = farms.get(w.rec.id);
      if (!f) {
        if (made) continue;
        f = createFarm(w.rec, town.buildings, 2);
        f.x0 = w.rec.x; f.z0 = w.rec.z;
        if (pendingFarms?.[w.rec.id]) f.load(pendingFarms[w.rec.id]);
        farms.set(w.rec.id, f);
        made = true;
      }
      f.work(w.atWork || 0, dDays);
    }
  };
  residents.spotFor = (w, pid, out) => farms.get(w.rec.id)?.spot(w.workers.indexOf(pid), w.workers.length, out) ?? null;

  const onMade = (w, good, n) => {
    const t = performance.now(), last = lastProduce.get(w.rec.id) || 0;
    w.pend = (w.pend || 0) + n;
    if (t - last < 3000) return;
    lastProduce.set(w.rec.id, t);
    emit('produce', { rec: w.rec, goods: { [good]: w.pend } });
    w.pend = 0;
  };
  let saveT = 0;
  let goalView = null;
  // the slow turn, two or three times a second: who is home, what is complete, what is asked, what is shown next
  const turn = (dt) => {
    syncNow();
    keepFarms();
    updateStats();
    if (flame && !finale.active) {
      const L = quarters.check((id) => flame.sites.get(id)?.done !== false);
      for (const q of L) {
        if (q.id === 'landing') landingAt = T;
        hush = 3.6; // the quarter has its moment before anyone speaks
        dirty = true;
        emit('quarter', { quarter: q });
        const U = UNLOCKS[q.id];
        if (U) later(now() + 4.5, () => {
          const names = U.festivals.map((f) => FESTIVALS[f]);
          emit('unlock', { ids: [...U.pieces, ...U.tiers, ...U.festivals.map((f) => 'fest:' + f)], chapter: q.id, festivals: U.festivals, zh: names.map((n) => n.zh), en: names.map((n) => n.en) });
        });
      }
      firstNight();
    }
    // the night waits at its end for a hand that still has somewhere to carry the light: a dawn that broke over the
    // stroke left the stage lit in full daylight, with nothing to see
    const toLight = flame?.hand.on && clock.speed < 3 && [...flame.sites.values()].some((S) => S.ready);
    clock.slow = toLight && clock.hour > 3.6 && clock.hour < 5.4 ? 0 : flame?.hand.on && clock.isNight && clock.speed < 3 && [...flame.sites.values()].some((S) => S.ready) ? 0.3 : clock.hour > 6.5 && clock.hour < 16.5 && clock.speed < 3 ? 0.65 : 1; // (and the daylight is long enough to see the town by)
    hush = Math.max(0, hush - dt);
    // a street just lit, its last lamps still catching: its quarter speaks first
    const catching = quarters.list().some((q) => !q.done && q.lit === q.total);
    // and nobody asks for anything new while the first morning is coming up
    const waking = clock.still ? !!clock.sweep : !revealed.has('clock');
    if (hush <= 0 && !catching && !waking && (!finale.active || finale.phase === 'scroll')) {
      const w = chron.tick(dt, facts, Math.max(1, clock.day));
      if (w) granted(w);
    }
    goalView = chron.wish ? chron.view(chron.wish, facts) : null;
    carryOver(dt);
    helpAcross(dt);
    meet(dt);
  };
  const update = (dt) => {
    T += dt;
    // the first evening goes down with the lamps: the afterglow for the first house, night when the landing is whole
    clock.glide = clock.still && !params.has('h') && !quarters.isDone('landing') ? 18.8 + 0.8 * Math.min(1, lit.size / 7) : clock.still ? 19.6 : 0;
    const dDays = clock.tick(dt);
    finale.update(dt);
    town.reap(now());
    for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].at <= now()) { const j = jobs[i]; jobs.splice(i, 1); j.fn(); }
    syncT += dt;
    if (syncT > 0.4) { const d = Math.min(syncT, 0.5); syncT = 0; turn(d); }
    // while lamps are catching the count keeps up with them
    lampT += dt;
    if (lampT > 0.08 && (T - lastCatch < 6 || finale.active)) { lampT = 0; updateStats(); }
    growFarms(dDays);
    trader.tick((clock.day - 1) * 24 + clock.hour, clock.hour, tradeCtx);
    if (dDays > 0) {
      eco.tick(dDays, residents.works.values(), residents.people.size, onMade);
      trees?.tickDays?.(dDays);
      // the river lanterns set adrift tonight count until dawn
      if (riverTonight && clock.hour > 6 && clock.hour < 7) { riverTonight = 0; updateStats(); }
    }
    sel.update(dt);
    saveT += dt;
    if (saveT > 15) { saveT = 0; if (dDays > 0 || dirty) game.save(); }
  };

  // ---------------------------------------------------------------- views for the ui
  const nameOfRec = (rec) => {
    const P = PIECE[pieceOf(rec)];
    if (rec.type === 'house' || rec.type === 'bridge') { const T = TIER_NAMES[rec.type][tierOf(rec) - 1]; if (T) return { zh: T.zh, en: T.en }; }
    return P ? { zh: P.zh, en: P.en } : { zh: '屋', en: 'Building' };
  };
  const goodsView = (c) => { const o = {}; for (const g of GOODS) if (c?.[g]) o[g] = c[g]; return o; };
  const inspect = (rec) => {
    if (!rec || !town.buildings.includes(rec)) return null;
    const name = nameOfRec(rec);
    const fam = residents.families.get(rec.id);
    const work = residents.works.get(rec.id);
    // what the building offers as it now stands (a changed trade shows at once, before the rebuild finishes)
    const offer = workOf(rec);
    const W = offer ? TRADES[offer.trade] : null;
    const t = tierOf(rec), mt = maxTier(rec);
    const names = TIER_NAMES[rec.type];
    const tiers = names ? names.slice(0, mt).map((T, i) => ({ zh: T.zh, en: T.en, cost: i === 0 ? null : goodsView((COSTS[pieceOf(rec)] || COSTS.house)[i]), current: i + 1 === t, locked: lockedTier(rec, i + 1) })) : [];
    const lamps = (rec.lamps || []).filter((l) => l.kind !== 'window').length;
    const people = fam ? fam.people.map((pid) => residents.people.get(pid)) : [];
    const shopTrades = rec.type === 'house' && rec.spec.shop ? SHOP_TRADES.map((id) => ({ id, zh: TRADES[id].work.zh, en: TRADES[id].work.en, current: offer?.trade === id })) : null;
    const next = t < mt ? { tier: t + 1, zh: names?.[t]?.zh, en: names?.[t]?.en, cost: goodsView(upgradeCost(rec)), locked: lockedTier(rec, t + 1), gain: { lamps: rec.type === 'house' ? 2 : 4, people: rec.type === 'house' && (t + 1 === 2 || t + 1 === 4) ? 1 : 0 } } : null;
    return {
      id: rec.id, type: rec.type, piece: pieceOf(rec), nameZh: name.zh, nameEn: name.en,
      // a dark house: nobody in it yet, and whose it is
      lit: isLit(rec.id), awaits: !fam && isHome(rec) && !(rec.id[0] === 'p') ? residents.absent(rec).family : null,
      family: fam ? residents.familyName(fam) : null,
      people: people.map((p) => ({ id: p.id, zh: p.zh, en: p.en, role: residents.role(p), age: p.age })),
      trade: W ? { id: offer.trade, zh: W.zh, en: W.en } : null,
      workers: work ? work.workers.map((pid) => { const p = residents.people.get(pid); return { id: pid, zh: p.zh, en: p.en }; }) : [],
      slots: offer ? offer.slots : 0,
      makes: work && W ? { [W.good]: Math.round(W.rate * work.workers.length * 10) / 10 } : {},
      lamps, windows: (rec.lamps || []).length - lamps,
      tier: t, tiers, next,
      can: { upgrade: !!next && !next.locked && isLit(rec.id) && eco.canAfford(next.cost), move: town.canMove(rec), rotate: town.canRotate(rec), retrade: !!shopTrades && isLit(rec.id), demolish: canDemolish(rec) },
      trades: shopTrades, retradeCost: goodsView(RETRADE_COST),
      refund: goodsView(refundOf(rec)),
      building: rec.t0 > 0 && now() < rec.t0 + rec.dur,
      bank: !!rec.canal, // it stands on a bank, and so faces the water
    };
  };
  const resident = (pid) => {
    const p = residents.people.get(pid);
    if (!p) return null;
    const fam = residents.families.get(p.homeId);
    const tr = residents.tradeOf(p);
    return {
      id: p.id, zh: p.zh, en: p.en, callZh: p.callZh ?? null, age: p.age, sex: p.sex, stage: p.stage,
      family: fam ? residents.familyName(fam) : null,
      role: residents.role(p),
      trade: tr ? { id: tr, zh: TRADES[tr].zh, en: TRADES[tr].en } : null,
      doing: residents.doing(p, env.hours, life?.doing?.(pid)),
      // whoever has a wish says that; everyone else has their own talk
      line: goalView?.by?.pid === pid ? { ...goalView.say } : residents.line(p, env.season ?? 0, Math.max(1, clock.day)),
      home: p.homeId, work: p.workId, pinned: p.pinned,
    };
  };
  // where a piece fits, best first: [{x, z, yaw, snap, spec, score}]. The same test as the ghost (town.suggest, or
  // trees.canPlant), sampled round the town; scored to grow the town in one piece: close to a neighbour, near the
  // heart (or opts.near), a kiln a little apart, a bridge near the town and away from other bridges
  let spotCache = null;
  const suggestSpot = (id, opts = {}) => {
    const P = PIECE[id];
    if (!P) return [];
    const count = opts.count ?? 5;
    // a wish wants this very piece to carry the light across: those plots come first (within the radius asked for)
    if (goalView?.link && goalView.kind === 'build' && goalView.piece === id && !opts.plain) {
      const L = linkSpots(id, { spec: opts.spec, near: opts.near, count }).filter((q) => !opts.radius || Math.hypot(q.x - opts.near.x, q.z - opts.near.z) <= opts.radius);
      if (L.length) return [...L, ...suggestSpot(id, { ...opts, plain: true }).filter((q) => L.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 6))].slice(0, count);
    }
    const near = opts.near ?? { x: HEART[0], z: HEART[1] };
    const spec = opts.spec ?? (P.spec ? P.spec(town.seed * 31 + 1000) : {});
    const ver = town.buildings.length + ':' + town.buildings.reduce((a, b) => a + (b.rev || 0), 0) + ':' + town.nextId + ':' + plants.length;
    const key = id + ':' + (spec.seed ?? '') + ':' + (spec.bays ?? '') + ':' + near.x.toFixed(1) + ',' + near.z.toFixed(1) + ':' + (opts.radius ?? '') + ':' + ver;
    if (spotCache?.key === key) return spotCache.out.slice(0, count);
    const type = P.type, plant = P.cat === 'plant' || !!P.plant;
    const bridges = town.buildings.filter((b) => b.type === 'bridge');
    const gapTo = (x, z, hx, hz) => {
      let g = Infinity;
      for (const b of town.buildings) {
        if (b.type === 'bridge') continue;
        const d = Math.hypot(b.x - x, b.z - z) - Math.max(b.fp.hx, b.fp.hz) - Math.max(hx, hz);
        if (d < g) g = d;
      }
      return Math.max(0, g);
    };
    const found = [];
    const seen = new Set();
    const R = opts.radius ?? 95, step = type === 'bridge' ? 4 : 3.5;
    for (let dz = -R; dz <= R; dz += step) for (let dx = -R; dx <= R; dx += step) {
      if (dx * dx + dz * dz > R * R) continue;
      const x = near.x + dx, z = near.z + dz;
      let f;
      if (plant) { const c = trees?.canPlant?.(id, x, z); if (!c?.ok) continue; f = { ok: true, x, z, yaw: 0, fp: { hx: 1.5, hz: 1.5 } }; }
      else { f = town.offer(type, x, z, spec, 0); if (!f?.ok) continue; }
      const k = Math.round(f.x / 2) + ',' + Math.round(f.z / 2);
      if (seen.has(k)) continue;
      seen.add(k);
      const gap = gapTo(f.x, f.z, f.fp.hx, f.fp.hz);
      const dh = Math.hypot(f.x - near.x, f.z - near.z);
      let score = -0.35 * dh;
      if (type === 'bridge') {
        const bd = bridges.reduce((m, b) => Math.min(m, Math.hypot(b.x - f.x, b.z - f.z)), Infinity);
        score += bd < 22 ? -40 : 0;
        score -= 0.6 * gap;
      } else if (type === 'kiln') score -= Math.abs(gap - 10) * 1.2;
      else if (!plant) score -= gap * 2.2;
      // never with its door against the back of another house: nobody would see it, nor its lamps
      if (!plant && type !== 'bridge') {
        const sx = Math.sin(f.yaw), sz = Math.cos(f.yaw);
        for (const q of [3, 6, 9, 12]) if (gapTo(f.x + sx * (f.fp.hz + q), f.z + sz * (f.fp.hz + q), 0, 0) < 0.5) { score -= 150 - q; break; }
      }
      // a door on the water is what the town is made of; and nets, logs and dyed cloth need the bank
      if (!plant && type !== 'bridge' && type !== 'kiln' && !f.canal) score -= WATERSIDE.has(type) ? 60 : 12;
      else score -= Math.abs(gap - 3) * 1.5;
      found.push({ x: f.x, z: f.z, yaw: f.yaw, fp: f.fp, f, snap: f, spec, score });
    }
    found.sort((a, b) => b.score - a.score);
    // spread the choices out a little so the first few are distinct places
    const out = [];
    for (const c of found) if (out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 6)) out.push(c);
    spotCache = { key, out };
    return out.slice(0, count);
  };

  // plots for a piece from which the light would pass on to a dark building, best first (those that join a burning lamp
  // to a dark one, then the nearest to the eye): [{ x, z, yaw, fp, f, spec, to: [dark sites it reaches], from: [lit] }].
  // opts: to (site ids; the current wish's, else every dark one), near {x, z}, count, spec
  const linkSpots = (id, opts = {}) => {
    const P = PIECE[id];
    if (!P?.type || !flame) return [];
    const to = opts.to ?? (goalView?.sites.length && goalView.link ? goalView.sites : [...flame.sites.values()].filter((S) => !S.lit && !S.ready).map((S) => S.id));
    // the walk-on roof a house takes over from its neighbour is decided where it is put down: plots go by the house alone
    const { corridor, ...spec } = opts.spec ?? P.spec(town.seed * 31 + 1000);
    return links.spots(P.type, spec, { to, near: opts.near ?? null, count: opts.count ?? 5, ver: String(version) });
  };
  // the house the player is handed while a wish wants one in a gap is one that fits it: from this seed on, the first
  // that carries the light from a burning lamp to a dark one
  let fitMemo = { k: '', seed: 0 };
  const fitted = (P) => (seed) => {
    const g = goalView;
    if (!(g?.link && g.kind === 'build' && g.piece === P.id)) return P.spec(seed);
    const k = `${P.id}:${g.sites}:${version}:${seed}`;
    if (fitMemo.k !== k) {
      let best = seed, any = false;
      for (let j = 0; j < 12; j++) {
        const s = links.spots(P.type, P.spec(seed + j * 977), { to: g.sites, count: 1, ver: String(version) })[0];
        if (!s?.from.length || (any && !s.f.canal)) continue;
        best = seed + j * 977; any = true;
        if (s.f.canal) break;
      }
      fitMemo = { k, seed: best };
    }
    return P.spec(fitMemo.seed);
  };

  // hidden: nobody has asked for anything like it yet (the first night), so the shelf need not show it
  const catalog = () => CATALOG.map((P) => {
    const locked = lockedPiece(P.id), need = locked ? needOf(P.id) : null;
    return {
      id: P.id, cat: P.cat, type: P.type, zh: P.zh, en: P.en, tipZh: P.tipZh, tipEn: P.tipEn, spec: P.id === 'house' || P.id === 'bridge' ? fitted(P) : P.spec, parts: P.parts, view: P.view, zoom: P.zoom,
      cost: goodsView(P.cost), locked, hidden: locked && !revealed.has('clock'), needZh: need?.zh ?? null, needEn: need?.en ?? null, ready: P.ready, plant: !!P.plant,
      afford: eco.canAfford(P.cost),
    };
  });

  // ---------------------------------------------------------------- save
  const snapshot = () => ({
    // what the title shows of it
    card: card(),
    origin,
    town: town.serialize(),
    // the houses that burn: those that stand, and those an undo could bring back
    lit: flame ? [...lit].filter((id) => town.byId(id) || [...done, ...undone].some((op) => op.id === id)) : null,
    quarters: [...quarters.done],
    revealed: [...revealed],
    eco: eco.serialize(),
    people: residents.serialize(),
    chronicle: chron.serialize(),
    clock: { ...clock.serialize(), ...(finale.active ? { still: false } : null) }, // (the end holds the hour; the town does not)
    stats: { built: stats.built, tiers: stats.tiers, moveins: stats.moveins, notes: finale.phase === 'scroll' ? { ...stats.notes, finale: (stats.notes.finale || 0) + 1 } : stats.notes, festivals: [...stats.festivals], peak: stats.peak },
    plants: plants.map((p) => ({ species: p.species, x: p.x, z: p.z, yaw: p.yaw, ...(p.gift ? { gift: true } : null) })),
    farms: Object.fromEntries([...farms].map(([id, f]) => [id, f.save()])),
    trader: trader.serialize(),
    // a planting's live handle holds the tree's geometry: saved, it blew the storage quota and no save was written
    history: { done: done.slice(-40).map(plainOp), undone: undone.slice(-40).map(plainOp) },
    extra: Object.fromEntries([...extras].map(([k, x]) => [k, x.serialize()])),
  });
  const extras = new Map();
  const plainOp = (op) => (op.kind === 'plant' ? { kind: 'plant', entry: { species: op.entry.species, x: op.entry.x, z: op.entry.z, yaw: op.entry.yaw }, cost: op.cost } : op);

  // a town that was played on from a version 1 save remembers which: { key, at }
  let origin = null, loaded = null, suppress = false, pendingExtra = null;
  const card = () => ({ day: Math.max(1, clock.day), lamps: finale.active ? stats.peak : stats.lamps, people: residents.people.size, quarters: quarters.done.size });
  const chron = createChronicle({ emit, facts, voice, step });
  // nothing has been done in this town yet
  const untouched = () => !loaded && !lit.size && !done.length && !undone.length && !plants.length;
  // the town as it stands, written down. An untouched one is not worth a save, nor is anything while the title is up
  const persist = () => {
    dirty = false;
    if (suppress || untouched() || document.getElementById('lr-title')) return false;
    const ok = save.write(snapshot());
    dirty = !ok; // storage full: what has been done since is still to be written
    if (ok) emit('saved', {});
    return ok;
  };

  // what the title says of a town saved by version 1 while another is up. It kept no counts, so they are read off its
  // buildings, and nothing is built: the old town's own as they stand on this page, and its descriptions of the rest
  const lampsIn = (L) => L.parts.filter((p) => p.lamp || (p.pool === 'lantern' && !p.ownLamp)).length + (L.lights?.length ?? 0);
  const seeds = town.buildings.map((b) => ({ id: b.id, type: b.type, spec: b.spec, x: b.x, z: b.z, lamps: b.lamps.length }));
  const cards = new Map();
  let streetLamps = 0;
  const cardOfV1 = (d) => {
    const T = d.town, day = Math.max(1, d.clock?.day | 0);
    let L = seeds;
    if (T.seeded === LAYOUT_1 && !old) {
      const spec = { ...PIECE.bridge.spec(SOUTH_BRIDGE.seed), tier: 2, hw: 5.5 };
      L = [...seeds.map((b) => ({ ...b, id: oldId(b.id) })), { id: 's26', type: 'bridge', spec, lamps: lampsIn(TYPES.bridge.parts(spec, 1)) }];
    } else if (T.seeded !== town.seeded) return { day, lamps: null, people: null, quarters: QUARTERS.length };
    const gone = new Set(T.removed), redone = new Set(T.builds.map((b) => b.id));
    let lamps = streetLamps, people = 0;
    const home = (b) => { if (isHome(b)) people += residents.size(b); };
    for (const b of L) if (!gone.has(b.id) && !redone.has(b.id)) { lamps += b.lamps; home(b); }
    for (const b of T.builds) { lamps += lampsIn(TYPES[b.type].parts(structuredClone(b.spec), 1, town.frameOf(b))); home(b); }
    return { day, lamps, people, quarters: QUARTERS.length };
  };

  // bring back a saved town over the old one that has just gone up: buildings, light, people, goods, the hour
  const open = ({ key, d: raw }) => {
    const d = raw.v === 1 ? fromV1(raw) : raw;
    booting = true;
    // shops that were raised to a mansion before 12-23 lost their front in the raising: they get it back
    for (const b of d.town?.builds ?? []) {
      if (b.type !== 'house' || !b.spec?.court || b.spec.shop) continue;
      const was = b.piece === 'shop' ? PIECE.shop.spec(b.spec.seed) : town.byId(b.id)?.spec;
      if (was?.shop) b.spec = tierSpec({ type: 'house', spec: { ...was, bays: b.spec.bays, corridor: b.spec.corridor } }, 4);
    }
    if (!town.load(d.town)) { booting = false; console.warn('[river] save is from another layout of the old town'); return false; }
    for (const b of town.buildings) b.tier = tierOf(b);
    const joined = town.buildings.filter((b) => b.join);
    if (joined.length) { trees?.clear?.(corridorClear(joined.map((b) => b.join.span))); life?.setCorridors?.(town.corridors); }
    // null: a town from before the light had to be carried, burning everywhere
    // (a town from version 1 was lit throughout, what had been pulled down by then too, should it be put back)
    const burning = d.lit ?? [...town.buildings.map((b) => b.id), ...(T.removed ?? [])];
    flame?.load(burning);
    for (const id of burning) lit.add(id);
    for (const id of d.quarters ?? QUARTERS.map((q) => q.id)) quarters.done.add(id);
    for (const id of d.revealed ?? REVEALS) revealed.add(id);
    eco.load(d.eco);
    clock.load(d.clock);
    if (d.stats) {
      Object.assign(stats.built, d.stats.built || {});
      Object.assign(stats.tiers, d.stats.tiers || {});
      stats.moveins = d.stats.moveins || 0;
      Object.assign(stats.notes, d.stats.notes || {});
      stats.peak = d.stats.peak || 0;
      for (const f of d.stats.festivals || []) stats.festivals.add(f);
    }
    residents.load(d.people, now());
    for (const p of d.plants || []) {
      const handle = trees?.plant?.(p.species, p.x, p.z, p.yaw, { grow: false });
      if (handle) plants.push({ handle, ...p });
    }
    if (d.history) {
      done.push(...(d.history.done || [])); undone.push(...(d.history.undone || []));
      // a planting in the history points again at the tree standing there, so undo takes that one away
      for (const op of [...done, ...undone]) {
        if (op.kind !== 'plant' || !op.entry) continue;
        const e = op.entry, live = plants.find((q) => q.species === e.species && Math.abs(q.x - e.x) < 1e-3 && Math.abs(q.z - e.z) < 1e-3);
        op.entry = live ?? { species: e.species, x: e.x, z: e.z, yaw: e.yaw };
      }
    }
    pendingExtra = d.extra || null;
    pendingFarms = d.farms || null;
    trader.load(d.trader);
    origin = raw.v === 1 ? { key, at: raw.at ?? 0 } : d.origin ?? null;
    chron.load(d.chronicle);
    if (d.lit === null) chron.past(LIT_WISHES);
    loaded = key;
    game.fresh = false;
    homeAt = lit.size ? 0 : null; landingAt = quarters.isDone('landing') ? 0 : null; dawnAt = clock.still ? null : 0;
    booting = false;
    ready();
    return true;
  };
  // the counts and the people follow the town just put up
  const ready = () => {
    version++;
    refreshRates();
    stats.people = residents.people.size;
    updateStats();
    lastVersion = residents.version;
    life?.setPeople?.(residents.list());
    keepChimneys();
    goalView = chron.wish ? chron.view(chron.wish, facts) : null;
  };
  const game = {
    on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); return () => listeners.get(name).delete(fn); },
    off(name, fn) { listeners.get(name)?.delete(fn); },
    emit,
    // state
    get stock() { const s = {}; for (const g of GOODS) s[g] = Math.floor(eco.stock[g] + 1e-6); return s; },
    get rates() { return eco.rates; },
    get people() { return residents.people.size; },
    get lamps() { return stats.lamps; },
    get day() { return Math.max(1, clock.day); },
    get dayFrac() { return clock.frac; },
    get speed() { return clock.speed; },
    get held() { return clock.held; },
    // the wish being asked, or null between two: { id, zh, en (what the chronicle calls it), kind, piece, tier, way, festival,
    // by: { pid, zh, en, sex, age, stage, trade, family, waiting }, say, at: { x, z } where they stand, sites, link,
    // to: { x, z } where it is to be done, home: the building to raise, progress, reward, thanks }
    get goal() { return goalView; },
    get quarters() { return quarters.list(); },
    has: (id) => revealed.has(id),
    // families standing on the landing until they have a house: [{ key, family, people, x, z, yaw }] (yaw: facing the water)
    get waiting() {
      const w = chron.wish, by = goalView?.by;
      if (!by?.waiting) return [];
      const key = w.by[0].split('.')[0], g = residents.isGuest(w.by[0]) ? residents.waiting(key) : residents.absent(town.byId(key));
      const at = goalView.at, h = nearestCanal(at.x, at.z, { d: 0 });
      return [{ key, family: g.family, people: g.people.map(({ id, zh, en, sex, age, stage }) => ({ id, zh, en, sex, age, stage })), x: at.x, z: at.z, yaw: Math.atan2(h.px - at.x, h.pz - at.z) }];
    },
    // (not on a festival's own night: its strings of lanterns hang until morning, and the river has to go dark first)
    get finaleReady() { return quarters.done.size === QUARTERS.length && stats.peak >= FINALE_LAMPS && play?.mode !== 'festival' && (finale.active || clock.held || clock.speed === 0 || clock.hour > 17.2 || clock.hour < 3.5) && (finale.active || !LAMPS.some((e) => e.kind === 'string')); },
    get finalePhase() { return finale.phase; },
    // the end, at the player's own signal; game.finale(false) closes the scroll, or calls it off
    finale(on = true) {
      if (!on) { finale.stop(); return { ok: true }; }
      if (!flame || !game.finaleReady) return { ok: false, reason: R('not-ready', '河还没有点满', 'The river is not all lit yet') };
      if (finale.active) return { ok: true };
      if (play?.mode && play.mode !== 'town') return { ok: false, reason: R('busy', '先上岸', 'Come ashore first') };
      finale.start(lit);
      return { ok: true };
    },
    // the flame taken up by day brings the dusk on; the hours between pass as they always do, only faster
    dusk() {
      if (clock.isNight || clock.sweep || finale.active) return false;
      clock.runTo(BLUE, { free: clock.still });
      return true;
    },
    get canUndo() { return done.length > 0; },
    get canRedo() { return undone.length > 0; },
    get selected() { return sel.selected; },
    chronicle: () => chron.list(facts, (id) => { const q = QUARTERS.find((c) => c.id === id); return q ? quarters.view(q) : null; }),
    catalog,
    missing: (cost) => eco.missing(cost),
    canAfford: (cost) => eco.canAfford(cost),
    costOf: (id) => goodsView(PIECE[id]?.cost),
    inspect, resident,
    unlocked: (id) => isOpen(id),
    festivals: () => Object.entries(FESTIVALS).map(([id, F]) => ({ id, ...F, unlocked: isOpen('fest:' + id), held: stats.festivals.has(id) })),
    // verbs
    build, plant, upgrade, move, rotate, retrade, demolish, assign, undo, redo, suggestMove, suggestSpot, linkSpots, buy,
    // 过路货船: {present, x, z, yaw, until, next, visit, offers: [{id, good, bulk, give: {silver}, get: {good: n}, left}]}
    get trader() { return trader.view; },
    tradeStats: () => trader.stats(),
    setSpeed: (s) => clock.setSpeed(s),
    hold: (on) => clock.hold(on),
    setHour: (h) => clock.setHour(h),
    // play reports what happened on the water: 'catch' (a net landed, with goods), 'festival' {id}, 'riverLamp'
    note(kind, data = {}) {
      if (kind === 'riverLamp') { riverTonight++; stats.notes.riverMax = Math.max(stats.notes.riverMax || 0, riverTonight); updateStats(); return; }
      if (kind === 'boatlight') { reveal('boatlight'); return; }
      stats.notes[kind] = (stats.notes[kind] || 0) + 1;
      if (kind === 'festival' && data.id) stats.festivals.add(data.id);
      if (data.goods) eco.give(data.goods, kind);
      dirty = true;
    },
    // selection
    pick: (x, y) => sel.pick(x, y),
    pickBuilding: (x, y) => sel.pickBuilding(x, y),
    hover: (rec) => sel.hover(rec),
    select: (hit) => sel.select(hit),
    anchor: () => sel.anchor(),
    follow: (pid) => sel.follow(pid),
    get following() { return sel.following; },
    // a system outside the game that keeps state in the save: {serialize(), load(data)}
    register(key, x) { extras.set(key, x); if (pendingExtra?.[key] != null) x.load(pendingExtra[key]); },
    update,
    save: persist,
    snapshot,
    // the towns there are, the one on this page first, then the latest: [{ key, v, current, day, lamps, people, quarters,
    // at }] (at: ms since 1970; v 1: from before the light had to be carried)
    saves() {
      const L = save.list(), out = [];
      for (const { key, d } of L) {
        const current = loaded ? key === (save.key ?? loaded) : key === save.key;
        // a version 1 save that has been played on since shows as the town it became
        if (d.v === 1 && !current && L.some((q) => q.d.origin && q.d.origin.at === (d.at ?? 0))) continue;
        const k = key + ':' + d.at;
        if (!current && !cards.has(k)) { let c = d.card; try { c ??= cardOfV1(d); } catch { c = null; } cards.set(k, c ?? { day: Math.max(1, d.clock?.day | 0), lamps: null, people: null, quarters: QUARTERS.length }); }
        out.push({ key, v: d.v, current, ...(current ? card() : cards.get(k)), at: d.at ?? null });
      }
      return out.sort((a, b) => b.current - a.current);
    },
    // how the page was asked to open, by restore() or startAnew() on the page before: 'continue', 'anew' (no choice to
    // offer again), or null
    entering: null,
    // go on with the town that is up; if a new one is, with the latest there is (the page loads again)
    continue() {
      if (loaded) return { ok: true, reload: false };
      const last = game.saves().find((q) => !q.current);
      return last ? game.restore(last.key) : { ok: false, reason: R('none', '还没有存下的镇', 'There is no saved town') };
    },
    // a new dark town. The one on this page is written and stays in saves(); the page loads again unless it is new already
    startAnew() {
      if (untouched()) return { ok: true, reload: false };
      return leaveFor('new', 'anew');
    },
    // open another town from saves(): this one is written, and the page loads again on that one
    restore(key) {
      if (loaded && key === (save.key ?? loaded)) return { ok: true, reload: false };
      if (!save.read(key)) return { ok: false, reason: R('unreadable', '这份存档打不开', 'This town cannot be opened') };
      return leaveFor(key, 'continue');
    },
    // tests and tools: a new town whatever is up; nothing saved is lost
    reset() { return leaveFor('new', 'anew'); },
    // for tests
    advance(days) { const s = clock.speed; clock.speed = 1; const step = 1 / 240; let d = 0; while (d < days) { const k = Math.min(step, days - d); clock.speed = 1; update((k * 24) / clock.base); d += k; } clock.speed = s; },
    eco, residents, clock, town, stats, sel,
    get chron() { return chron; },
  };
  // write down the town on this page, note which one the next page view opens, and load it
  // the GPU let go of the page (engine/gpu-lost.js): the same town again, straight back into it
  game.reopen = () => {
    save.cancel();
    if (!document.getElementById('lr-title') && dirty) persist();
    if (!document.getElementById('lr-title') && save.key) save.next(save.key, 'back');
    suppress = true;
    location.reload();
  };
  const leaveFor = (key, enter) => {
    save.cancel();
    const title = !!document.getElementById('lr-title');
    if ((dirty && !title && !untouched() && !persist() && !save.blocked) || !save.next(key, enter)) return { ok: false, reason: R('full', '这里存不下了', 'There is no room left to keep both towns') };
    suppress = true;
    location.reload();
    return { ok: true, reload: true };
  };
  addEventListener('pagehide', () => { if (dirty) persist(); });
  // mobile browsers drop a hidden tab without a pagehide
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persist(); });

  // ---------------------------------------------------------------- boot: the old town is up, dark and empty; bring
  // back the town being played, if there is one
  // trees dress the old town (landmark planting, lanterns in trees) on their first frame; do it now, before the save
  // brings the player's buildings back, so a loaded town is dressed exactly as a session that never reloaded
  if (trees?.pending) { const f = trees.pending; trees.pending = null; f(town); }
  streetLamps = LAMPS.filter((l) => !l.hide).length;
  for (const b of town.buildings) b.tier = tierOf(b);
  game.entering = save.takeEnter();
  game.fresh = true;
  {
    const p = save.pending();
    let up = false;
    try { up = !!p && open(p); } catch (e) {
      // half of it may be standing: the page starts again, on a new town, with this save kept
      console.error(e);
      suppress = true;
      if (save.refuse()) location.reload();
    }
    if (up) {
      save.opened(p);
      setTimeout(() => emit('loaded', { day: clock.day }), 0);
    } else {
      // whatever was to open and could not is kept whole before this town may be written
      save.refuse();
      if (game.entering === 'continue' || game.entering === 'back') game.entering = null;
      // a new town: the first dusk, standing still until the first streets burn
      clock.still = !!flame; clock.day = flame ? 0 : 1;
      if (!params.has('h')) clock.setHour(flame ? 18.8 : 7.5);
      flame?.load([]);
      booting = false;
      ready();
    }
    console.log(`[river] game: ${residents.families.size} families, ${residents.people.size} people, ${stats.lamps} lamps${loaded ? ', save loaded (day ' + clock.day + ')' : ''}`);
  }
  return game;
}
