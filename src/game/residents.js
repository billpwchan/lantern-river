// The people: a family in every home whose lamps burn, drawn from its seed (the same family whatever the session), each
// adult at a trade. A dark house stands empty: its family comes home when it is lit, and what it makes waits till then.
// Families with no house of their own wait on the landing (GUESTS) for one the player builds. Adults take the nearest open place of work by default; the player can move them. Each person has a day
// plan (home, work, market, home) that life.js's walkers follow.
import { seeded } from '../land/site.js';
import { TRADES, SIGN_TRADE } from './economy.js';
import { SURNAMES, MEN, WOMEN, BOYS, GIRLS, OLD_MEN, LINES, LINE_SET, BACK } from './voices.js';
import { tierOf } from './catalog.js';

// places of work that are not houses: [trade, slots, also a home]
const WORKS = { wharf: ['fish', 3, true], timber: ['timber', 3, false], kiln: ['kiln', 3, false], dye: ['dye', 3, false], embroidery: ['embroidery', 2, false] };

const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export function isHome(rec) { return rec.type === 'house' || !!WORKS[rec.type]?.[2]; }
// the landing at the heart of the old town; a house more than FARM_R from it stands among the paddies
export const HEART = [-5, -12];
const FARM_R = 62;
// what work a building offers: {trade, slots} or null. A shop house sells what its sign says, the family's own trade
// (a teahouse takes two); a plain house out among the fields is a farmstead with its paddies
export function workOf(rec) {
  const w = WORKS[rec.type];
  if (w) return { trade: w[0], slots: w[1] };
  if (rec.type !== 'house') return null;
  if (rec.spec.shop) { const trade = SIGN_TRADE[rec.spec.sign] ?? 'goods'; return { trade, slots: trade === 'tea' ? 2 : 1 }; }
  if (Math.hypot(rec.x - HEART[0], rec.z - HEART[1]) > FARM_R) return { trade: 'farm', slots: 3 };
  return null;
}
// the point in front of a building's door, on its lane
export function doorOf(rec) {
  const zf = rec.spec?.depth ? rec.spec.depth / 2 + 0.6 : rec.fp.hz + 0.3;
  return [rec.x + Math.sin(rec.yaw) * zf, rec.z + Math.cos(rec.yaw) * zf];
}

// families who come by boat when they hear of the light, and wait for a house: [surname], [who]
const who = (sex, age, zh, py, stage, rel) => ({ sex, age, given: [zh, py], stage, rel });
const granny = (age, zh, py) => ({ sex: 'f', age, maiden: [zh, py], stage: 'elder', rel: 'granny' });
const GUESTS = {
  lu: { surname: ['陆', 'Lu'], members: [who('m', 36, '长庚', 'Changgeng', 'adult', 'head'), who('f', 33, '杏芳', 'Xingfang', 'adult', 'wife'), granny(66, '俞', 'Yu'), who('f', 9, '阿莲', 'Alian', 'child', 'child'), who('m', 5, '龙官', 'Longguan', 'child', 'child')] },
  yu: { surname: ['俞', 'Yu'], members: [who('m', 41, '炳坤', 'Bingkun', 'adult', 'head'), who('f', 38, '巧珍', 'Qiaozhen', 'adult', 'wife'), who('m', 12, '阿根', 'Agen', 'child', 'child')] },
  jiang: { surname: ['蒋', 'Jiang'], members: [who('m', 29, '德林', 'Delin', 'adult', 'head'), who('f', 25, '月娥', "Yue'e", 'adult', 'wife'), who('m', 68, '有财', 'Youcai', 'elder', 'grandpa')] },
  tang: { surname: ['唐', 'Tang'], members: [who('m', 35, '荣根', 'Ronggen', 'adult', 'head'), who('f', 36, '桂芳', 'Guifang', 'adult', 'wife'), who('f', 11, '小凤', 'Xiaofeng', 'child', 'child')] },
  zhu: { surname: ['朱', 'Zhu'], members: [who('m', 52, '茂林', 'Maolin', 'adult', 'head'), who('f', 49, '兰芬', 'Lanfen', 'adult', 'wife'), granny(76, '金', 'Jin')] },
  jin: { surname: ['金', 'Jin'], members: [who('m', 27, '友松', 'Yousong', 'adult', 'head'), who('f', 24, '翠宝', 'Cuibao', 'adult', 'wife'), who('f', 2, '巧囡', 'Qiaonan', 'child', 'child')] },
};

// a family for this home: a 姓, two parents, maybe a grandparent, children; a better house takes in one or two more
// (guest: a family of GUESTS moves in instead)
function drawFamily(rec, guest = null) {
  const r = seeded(hashStr(rec.id + ':' + (rec.spec.seed ?? 0)) % 2147483647 || 7);
  const pick = (list, used) => { for (let k = 0; k < 20; k++) { const e = list[Math.floor(r() * list.length)]; if (!used.has(e[0])) { used.add(e[0]); return e; } } return list[0]; };
  const used = new Set();
  const sn = SURNAMES[Math.floor(r() * SURNAMES.length)];
  const base = 3 + Math.floor(r() * 3);
  const head = 26 + Math.floor(r() * 26);
  const out = [];
  out.push({ sex: 'm', age: head, given: pick(MEN, used), stage: 'adult', rel: 'head' });
  out.push({ sex: 'f', age: Math.max(20, head - 1 - Math.floor(r() * 6)), given: pick(WOMEN, used), stage: 'adult', rel: 'wife' });
  const elder = r() < 0.45;
  const old = r() < 0.65; // a grandmother, else a grandfather
  const maiden = SURNAMES[Math.floor(r() * SURNAMES.length)];
  if (elder && base > 3) out.push(old ? { sex: 'f', age: 62 + Math.floor(r() * 18), maiden, stage: 'elder', rel: 'granny' } : { sex: 'm', age: 62 + Math.floor(r() * 16), given: pick(OLD_MEN, used), stage: 'elder', rel: 'grandpa' });
  const kids = [];
  const child = () => { const boy = r() < 0.5; return { sex: boy ? 'm' : 'f', age: 2 + Math.floor(r() * Math.min(14, out[1].age - 19)), given: pick(boy ? BOYS : GIRLS, used), stage: 'child', rel: 'child' }; };
  while (out.length + kids.length < base) kids.push(child());
  kids.sort((a, b) => b.age - a.age);
  out.push(...kids);
  // who joins as the house grows: a baby once it has an upper floor, a younger brother to work when it has a court
  const extra = [child(), { sex: 'm', age: 18 + Math.floor(r() * 6), given: pick(MEN, used), stage: 'adult', rel: 'brother' }];
  extra[0].age = 1 + Math.floor(r() * 2);
  if (!elder && r() < 0.5) extra[1] = old ? { sex: 'f', age: 64 + Math.floor(r() * 14), maiden, stage: 'elder', rel: 'granny' } : extra[1];
  const t = tierOf(rec);
  const G = GUESTS[guest];
  if (G) {
    // the baby is theirs: a name nobody in the house has
    if (G.members.some((m) => m.given?.[0] === extra[0].given[0])) extra[0].given = extra[0].sex === 'm' ? BOYS[1] : GIRLS[1];
    return { surname: G.surname, members: [...G.members.map((m) => ({ ...m })), ...extra].slice(0, G.members.length + (t >= 2 ? 1 : 0) + (t >= 4 ? 1 : 0)) };
  }
  const n = out.length + (t >= 2 ? 1 : 0) + (t >= 4 ? 1 : 0);
  return { surname: sn, members: [...out, ...extra].slice(0, n) };
}

export function createResidents({ town, emit, isLit = () => true }) {
  const families = new Map(); // home id -> {id, surname, people: [pid]}
  const people = new Map(); // pid -> person
  const works = new Map(); // building id -> {rec, trade, slots, workers: [pid], acc}
  const res = {
    families, people, works, version: 0, count: 0, implicit: [],
    guests: {}, // building id -> the family of GUESTS living there
    // which waiting family a house just lit is for (the game says; null: whoever comes)
    guestFor: null,
  };
  const draw = (rec) => drawFamily(rec, res.guests[rec.id]);

  const nameOf = (p, fam) => {
    const [sz, sp] = fam.surname;
    if (p.rel === 'granny') return { zh: sz + p.maiden[0] + '氏', en: `Granny ${sp} (née ${p.maiden[1]})`, callZh: sz + '家阿婆' };
    return { zh: sz + p.given[0], en: `${sp} ${p.given[1]}` };
  };
  const familyName = (fam) => ({ zh: fam.surname[0] + '家', en: `The ${fam.surname[1]} family` });

  const brief = (p) => ({ id: p.id, zh: p.zh, en: p.en, sex: p.sex, age: p.age, stage: p.stage, role: res.role(p) });

  // the family that belongs to a house nobody is home in yet, and one of its people ('s8.0'), to speak before they are
  res.absent = (rec) => { const d = draw(rec), fam = { id: rec.id, surname: d.surname }; return { family: familyName(fam), people: d.members.map((m, i) => ({ id: rec.id + '.' + i, homeId: rec.id, ...m, ...nameOf(m, fam) })) }; };
  // a family of GUESTS as they wait on the landing
  res.waiting = (key) => { const G = GUESTS[key], fam = { surname: G.surname }; return { key, family: familyName(fam), people: G.members.map((m, i) => ({ id: key + '.' + i, homeId: null, ...m, ...nameOf(m, fam) })) }; };
  res.isGuest = (c) => c.split('.')[0] in GUESTS;
  // how many live in a building described by its save, without anyone moving in
  res.size = (rec) => drawFamily(rec).members.length;
  // the house a family of GUESTS lives in, once they have one
  res.houseOf = (key) => { for (const f of families.values()) if (f.guest === key) return f; return null; };

  const ready = (rec, now) => !(rec.t0 > 0) || now >= rec.t0 + rec.dur - 0.2;

  // bring families and places of work in line with what stands in the town (and has finished building). quiet: no
  // events (the town as it is when the page opens)
  res.sync = (now, quiet = false) => {
    let changed = false;
    const live = new Set(), back = [];
    for (const rec of town.buildings) {
      if (!ready(rec, now)) continue;
      live.add(rec.id);
      // nobody lives or works in a dark house
      if (!isLit(rec.id)) continue;
      // places of work
      const w = workOf(rec);
      const cur = works.get(rec.id);
      if (w && (!cur || cur.trade !== w.trade || cur.slots !== w.slots)) {
        const keep = cur ? cur.workers.slice(0, w.slots) : [];
        if (cur) for (const pid of cur.workers.slice(w.slots)) { const p = people.get(pid); if (p) { p.workId = null; p.pinned = false; } }
        works.set(rec.id, { rec, trade: w.trade, slots: w.slots, workers: keep, acc: cur?.acc ?? 0 });
        changed = true;
      } else if (!w && cur) {
        for (const pid of cur.workers) { const p = people.get(pid); if (p) { p.workId = null; p.pinned = false; } }
        works.delete(rec.id);
        changed = true;
      } else if (cur) cur.rec = rec;
      // homes
      if (!isHome(rec)) continue;
      let fam = families.get(rec.id);
      const tier = tierOf(rec);
      if (fam && fam.tier === tier) { fam.rec = rec; continue; }
      if (!fam && !quiet && !res.guests[rec.id]) { const g = res.guestFor?.(rec); if (g) res.guests[rec.id] = g; }
      const now2 = draw(rec);
      const fresh = !fam;
      if (!fam) {
        fam = { id: rec.id, surname: now2.surname, people: [], tier, guest: res.guests[rec.id] ?? null };
        families.set(rec.id, fam);
        changed = true;
      }
      fam.rec = rec;
      fam.tier = tier;
      // a family grows with its house and never shrinks with it: nobody is sent away by a rebuild
      for (let i = fam.people.length; i < now2.members.length; i++) {
        const m = now2.members[i];
        const pid = rec.id + '.' + i;
        const p = { id: pid, homeId: rec.id, ...m, workId: null, pinned: false, seed: hashStr(pid) };
        Object.assign(p, nameOf(p, fam));
        people.set(pid, p);
        fam.people.push(pid);
        changed = true;
      }
      if (fresh && !quiet) back.push(fam);
    }
    // gone: buildings taken down
    for (const [id, w] of works) if (!live.has(id) && !town.byId(id)) {
      for (const pid of w.workers) { const p = people.get(pid); if (p) { p.workId = null; p.pinned = false; } }
      works.delete(id);
      changed = true;
    }
    for (const [id, fam] of families) if (!live.has(id) && !town.byId(id)) {
      for (const pid of fam.people) {
        const p = people.get(pid);
        if (p?.workId) { const w = works.get(p.workId); if (w) w.workers = w.workers.filter((q) => q !== pid); }
        people.delete(pid);
      }
      families.delete(id);
      if (!quiet) emit('moveout', { family: familyName(fam), id });
      changed = true;
    }
    if (res.assign()) changed = true;
    for (const fam of back) {
      emit('homecoming', { rec: fam.rec, family: familyName(fam), guest: fam.guest, people: fam.people.map((pid) => brief(people.get(pid))), from: res.cameFrom?.(fam.rec) ?? null });
      if (fam.id[0] === 'p') emit('movein', { family: familyName(fam), rec: fam.rec, n: fam.people.length });
    }
    if (changed) { res.version++; res.count = people.size; }
    return changed;
  };

  // everyone of working age without work takes the nearest place with room; a family's own shop or farm first
  res.assign = () => {
    let changed = false;
    for (const fam of families.values()) {
      const own = works.get(fam.id);
      for (const pid of fam.people) {
        const p = people.get(pid);
        if (p.stage !== 'adult' || p.workId) continue;
        let best = null, bd = Infinity;
        if (own && own.workers.length < own.slots) best = own;
        else {
          for (const w of works.values()) {
            if (w.workers.length >= w.slots) continue;
            const d = Math.hypot(w.rec.x - fam.rec.x, w.rec.z - fam.rec.z);
            if (d < bd) { bd = d; best = w; }
          }
        }
        if (!best) continue;
        best.workers.push(pid);
        p.workId = best.rec.id;
        changed = true;
      }
    }
    return changed;
  };

  // the player moves someone to another place of work (null: home, idle). Refused when it is full
  res.reassign = (pid, workId) => {
    const p = people.get(pid);
    if (!p || p.stage !== 'adult') return { ok: false, code: 'not-adult' };
    const to = workId ? works.get(workId) : null;
    if (workId && !to) return { ok: false, code: 'no-work' };
    if (to && to.workers.length >= to.slots && !to.workers.includes(pid)) return { ok: false, code: 'full' };
    const from = p.workId;
    if (from) { const w = works.get(from); if (w) w.workers = w.workers.filter((q) => q !== pid); }
    p.workId = workId;
    p.pinned = true;
    if (to && !to.workers.includes(pid)) to.workers.push(pid);
    res.version++;
    return { ok: true, from };
  };

  // someone goes to work at a place they asked for; if every place is taken, the last to come gives theirs up
  res.hire = (pid, workId) => {
    const w = works.get(workId), p = people.get(pid);
    if (!w || p?.stage !== 'adult' || p.workId === workId) return;
    if (w.workers.length >= w.slots) { const q = people.get(w.workers.pop()); if (q) q.workId = null; }
    res.reassign(pid, workId);
  };

  res.tradeOf = (p) => (p.workId ? works.get(p.workId)?.trade ?? null : null);

  // where a person is through the day: [{h0, h1, at, x, z, id}], covering 0..24
  res.plan = (p) => {
    const fam = families.get(p.homeId);
    if (!fam) return [];
    const [hx, hz] = doorOf(fam.rec);
    const home = { at: 'home', x: hx, z: hz, id: fam.id };
    const j = ((p.seed % 1000) / 1000 - 0.5) * 0.8;
    const w = p.workId ? works.get(p.workId) : null;
    let mk = null, md = Infinity;
    for (const o of works.values()) {
      if (!['tea', 'wine', 'rice', 'cloth', 'herb', 'goods', 'sauce'].includes(o.trade) || o.rec.id === fam.id) continue;
      const d = Math.hypot(o.rec.x - fam.rec.x, o.rec.z - fam.rec.z);
      if (d < md) { md = d; mk = o; }
    }
    const market = mk ? (() => { const [x, z] = doorOf(mk.rec); return { at: 'market', x, z, id: mk.rec.id }; })() : { ...home, at: 'lane' };
    const lane = { ...home, at: 'lane' }, water = { ...home, at: 'water' };
    const seq = (...a) => {
      const out = [];
      for (let i = 0; i < a.length; i += 2) out.push({ h0: a[i], h1: a[i + 2] ?? 24, ...a[i + 1] });
      return out;
    };
    // the evening, drawn per person: after supper most adults go out to the night market or the lanes until 20.5–22.3,
    // some elders take a turn, a few children stay out with a parent, and a couple of the town are about past midnight
    const fr = (x) => x - Math.floor(x);
    const u = fr(p.seed * 0.6180339887 + 0.31), v = fr(p.seed * 0.7548776662 + 0.57), v2 = fr(v * 7.31 + 0.13);
    const night = { at: 'market', x: hx, z: hz, id: null, night: true };
    let out = null, late = 0;
    if (p.stage === 'adult') {
      if (u < 0.55) out = [18.5 + v, night, 20.5 + v2 * 1.8];
      else if (u < 0.8) out = [18.6 + v * 0.9, lane, 21 + v2];
      else if (u < 0.83) { out = [21.5 + v, lane, 24]; late = 0.5 + v2; }
    } else if (p.stage === 'elder') {
      if (u < 0.4) out = [18.6 + v * 0.6, lane, 20 + v2 * 0.3];
    } else if (u < 0.2) out = [18.7 + v * 0.5, u < 0.1 ? night : lane, 20.5];
    const day = (...a) => {
      if (out) {
        const back = a[a.length - 2];
        const from = Math.max(out[0], back);
        if (out[2] - from >= 0.5) {
          if (from === back) a.splice(a.length - 2, 2);
          a.push(from, out[1]);
          if (out[2] < 24) a.push(out[2], home);
        }
      }
      if (late && a[2] > late + 0.5) a.splice(0, 2, 0, lane, late, home);
      return seq(...a);
    };
    if (p.stage === 'child') return day(0, home, 8 + j, lane, 12, home, 14 + j, water, 17.5 + j, home);
    if (p.stage === 'elder') return day(0, home, 8.5 + j, market, 11, home, 15 + j, water, 18 + j, home);
    if (!w) return day(0, home, 8 + j, lane, 11.5, home, 14 + j, market, 17 + j, home);
    const [wx, wz] = doorOf(w.rec);
    const work = { at: 'work', x: wx, z: wz, id: w.rec.id };
    // shops keep open into the evening, so the lanes have their lit fronts and hawkers
    const hrs = { fish: [5, 15], farm: [6, 17], timber: [7, 17], kiln: [6, 18], tea: [8, 22], dye: [7, 17], embroidery: [8, 18] }[w.trade] ?? [8, 21];
    if (w.rec.id === fam.id) return day(0, home, hrs[0] + j, work, hrs[1] + j, home);
    return day(0, home, hrs[0] + j, work, hrs[1] + j, market, Math.min(hrs[1] + 1.5, 23) + j, home);
  };
  res.at = (p, hours) => { for (const e of res.plan(p)) if (hours >= e.h0 && hours < e.h1) return e; return null; };

  // what a person is doing at this hour, in words
  res.doing = (p, hours, bodyState) => {
    if (bodyState === 'crossing') return { zh: '过桥', en: 'Crossing a bridge' };
    if (bodyState === 'boat') return { zh: '摇船', en: 'Sculling a boat' };
    const e = res.at(p, hours);
    if (!e || e.at === 'home') return hours >= 22 || hours < 5 ? { zh: '睡了', en: 'Asleep' } : { zh: '在家', en: 'At home' };
    if (e.at === 'work') return TRADES[res.tradeOf(p)]?.work ?? { zh: '做活', en: 'At work' };
    if (e.at === 'market' && e.night) return { zh: '逛夜市', en: 'At the night market' };
    if (e.at === 'market') return p.stage === 'elder' ? { zh: '吃茶', en: 'Taking tea' } : { zh: '买东西', en: 'Shopping' };
    if (e.at === 'lane' && (hours >= 18.5 || hours < 5)) return p.stage === 'child' ? { zh: '跟着大人逛', en: 'Out with a parent' } : { zh: '夜里走走', en: 'An evening walk' };
    if (e.at === 'water') return p.stage === 'child' ? { zh: '河边玩水', en: 'Playing by the water' } : { zh: '河边乘风凉', en: 'Sitting by the water' };
    return p.stage === 'child' ? { zh: '巷子里玩', en: 'Playing in the lane' } : { zh: '街上走走', en: 'Out for a stroll' };
  };
  // one of their own lines for the season, a different one on another day
  res.line = (p, season, day) => {
    // just home: the first day's talk is of coming back
    const home = families.get(p.homeId)?.since;
    if (home != null && day <= home) { const [zh, en] = BACK[p.stage][p.seed % BACK[p.stage].length]; return { zh, en }; }
    const set = p.stage === 'child' ? 'child' : p.stage === 'elder' ? 'elder' : LINE_SET[res.tradeOf(p)] ?? 'idle';
    const L = LINES[set][((season % 4) + 4) % 4];
    const [zh, en] = L[(p.seed + day) % L.length];
    return { zh, en };
  };
  res.familyName = familyName;
  res.role = (p) => {
    if (p.stage === 'child') return p.age < 6 ? { zh: '孩童', en: 'Little one' } : { zh: '学童', en: 'Schoolchild' };
    if (p.stage === 'elder') return p.sex === 'f' ? { zh: '阿婆', en: 'Grandmother' } : { zh: '阿爹', en: 'Grandfather' };
    const t = TRADES[res.tradeOf(p)];
    return t ? { zh: t.zh, en: t.en } : { zh: '闲着', en: 'Out of work' };
  };

  // what life.js needs to walk them
  res.list = () => {
    const out = [];
    for (const p of people.values()) {
      const fam = families.get(p.homeId);
      const w = p.workId ? works.get(p.workId) : null;
      out.push({
        id: p.id, homeId: p.homeId, sex: p.sex, age: p.age, stage: p.stage, trade: res.tradeOf(p), workId: p.workId,
        home: { x: fam.rec.x, z: fam.rec.z, door: doorOf(fam.rec) }, work: w ? { x: w.rec.x, z: w.rec.z, door: doorOf(w.rec) } : null,
        plan: res.plan(p),
        // a farmer's place in the paddies right now: (out?) -> {x, z, yaw, act} or null
        spot: w?.trade === 'farm' ? (out) => res.spotFor?.(w, p.id, out) ?? null : null,
      });
    }
    return out;
  };

  res.serialize = () => {
    const a = {};
    for (const p of people.values()) if (p.workId) a[p.id] = [p.workId, p.pinned ? 1 : 0];
    const acc = {};
    for (const [id, w] of works) if (w.acc) acc[id] = Math.round(w.acc * 1000) / 1000;
    const since = {};
    for (const [id, f] of families) if (f.since != null) since[id] = f.since;
    return { assign: a, acc, guests: { ...res.guests }, since };
  };
  // after the town has loaded: families appear quietly, then everyone goes back to the work they had
  res.load = (d, now) => {
    Object.assign(res.guests, d?.guests);
    res.sync(now, true);
    for (const [id, day] of Object.entries(d?.since ?? {})) { const f = families.get(id); if (f) f.since = day; }
    if (!d?.assign) return;
    for (const w of works.values()) w.workers = [];
    for (const p of people.values()) { p.workId = null; p.pinned = false; }
    for (const [pid, [wid, pin]] of Object.entries(d.assign)) {
      const p = people.get(pid), w = works.get(wid);
      if (!p || !w || w.workers.length >= w.slots) continue;
      w.workers.push(pid); p.workId = wid; p.pinned = !!pin;
    }
    for (const [id, v] of Object.entries(d.acc || {})) { const w = works.get(id); if (w) w.acc = v; }
    res.assign();
    res.version++;
  };
  return res;
}
