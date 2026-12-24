// 镇志: what the people of the town have wished for, and the day each wish came true. One is spoken at a time
// (wishes.js, in order); it stays until it is met, or until the town as it stands has no way to meet it. A wish that is
// already true when its turn comes is written down without being asked. Festivals and pieces come with the quarters
// (quarters.js), not with the wishes, so nothing the player needs ever waits behind one.
import { QUARTERS, UNLOCKS } from './quarters.js';
import { WISHES, STEP } from './wishes.js';

export const FESTIVALS = {
  yuanxiao: { zh: '元宵灯会', en: 'Lantern Festival', season: 0 },
  duanwu: { zh: '端午龙舟', en: 'Dragon Boat Race', season: 1 },
  zhongqiu: { zh: '中秋赏月', en: 'Mid-Autumn Moon', season: 2 },
  chuxi: { zh: '除夕', en: "New Year's Eve", season: 3 },
};
const CHAPTERS = [...QUARTERS, { id: 'river', zh: '灯河', en: 'Lantern River', subZh: '四乡的船都摇过来看灯', subEn: 'Boats come in from all around to see the lamps', sites: [] }];
const RIVER = WISHES.findIndex((w) => w.id === 'river');
const REST = 3.2; // seconds between a wish granted and the next one asked

// s: the game's view of the town (game.js `facts`); voice(w) -> who asks: { by, at }; step(w) -> what is to be done next
export function createChronicle({ emit, facts, voice, step }) {
  const done = {}; // wish id -> the day it came true (0: it was so from the start)
  const from = {}; // where a count stood when it was asked for
  let current = null, rest = 0;
  const byId = Object.fromEntries(WISHES.map((w) => [w.id, w]));
  const progress = (w, s) => { const [n, of] = w.test(s, from[w.id]); return [Math.min(n, of), of]; };
  const met = (w, s) => { const [n, of] = w.test(s, from[w.id]); return n >= of; };
  // a count from now on ('three more') cannot already be true; anything else can
  const open = (w, s) => done[w.id] == null && (w.kind !== 'build' || s.unlocked(w.piece)) && (w.when ? w.when(s) : true) && (w.can ? w.can(s) : true);

  const ch = {
    done,
    get current() { return current; },
    get wish() { return current ? byId[current] : null; },
    wishes: WISHES,
    // advance: returns the wish that came true now, if one did
    tick(dt, s, day) {
      rest = Math.max(0, rest - dt);
      const w = ch.wish;
      if (w) {
        if (met(w, s)) {
          done[w.id] = day;
          const goal = ch.view(w, s);
          current = null;
          rest = REST;
          ch.settle(s, day);
          emit('goal', { goal, next: ch.peek(s) });
          return w;
        }
        // nothing in the town can do this any more, or its time has not come after all
        if (!open(w, s)) { current = null; delete from[w.id]; }
        // the river's own night has come while something smaller was being asked: that waits, and is asked again after
        else if (WISHES.indexOf(w) > RIVER && open(WISHES[RIVER], s)) { current = null; rest = 0; }
        else return null;
      }
      if (rest > 0) return null;
      const n = ch.pick(s, day);
      if (n) {
        if (n.from) from[n.id] ??= n.from(s);
        if (met(n, s)) { current = n.id; return ch.tick(0, s, day); } // aloud, and already so
        current = n.id;
        emit('wish', { goal: ch.view(n, s) });
      }
      return null;
    },
    // write down what is already so and nobody had to ask for
    settle(s, day) { for (const w of WISHES) if (!w.aloud && !w.from && open(w, s) && w.id !== current && met(w, s)) done[w.id] = day; },
    pick(s, day) { ch.settle(s, day); return WISHES.find((w) => open(w, s)) ?? null; },
    peek(s) { const w = WISHES.find((q) => open(q, s)); return w ? ch.view(w, s) : null; },
    view(w, s) {
      const C = CHAPTERS.find((c) => c.id === w.q), v = voice(w), isDone = done[w.id] != null;
      const g = {
        id: w.id, zh: w.title.zh, en: w.title.en, kind: w.kind, piece: w.piece ?? null, pieces: null, tier: w.tier ?? null, way: w.way ?? null, festival: w.festival ?? null, link: !!w.link,
        sites: w.sites ? [...w.sites] : [], home: null, to: null,
        chapter: { id: C.id, zh: C.zh, en: C.en }, done: isDone, day: done[w.id] || null, reward: w.reward ?? {}, gift: w.gift ? { ...w.gift } : null,
        by: v.by, at: v.at, say: { ...w.say }, thanks: { ...w.thanks },
      };
      if (isDone || !s) return g;
      const p = progress(w, s);
      if (p[1] > 1) g.progress = p;
      const next = step(w);
      if (next) Object.assign(g, next);
      return g;
    },
    // the chronicle as a book: a chapter for each quarter with what has been asked there so far. What nobody has asked
    // yet is not in it
    list(s, quarterOf) {
      return CHAPTERS.map((C) => {
        const q = quarterOf(C.id), U = UNLOCKS[C.id] ?? { pieces: [], tiers: [], festivals: [] };
        const goals = WISHES.filter((w) => w.q === C.id && (done[w.id] > 0 || w.id === current)).sort((a, b) => (done[a.id] ?? 1e9) - (done[b.id] ?? 1e9)).map((w) => ch.view(w, s));
        return {
          chapter: { id: C.id, zh: C.zh, en: C.en, subZh: C.subZh, subEn: C.subEn, open: goals.length > 0 || (q?.lit ?? 0) > 0, complete: C.id === 'river' ? done.river != null : !!q?.done, lit: q?.lit ?? 0, total: q?.total ?? 0 },
          unlocks: { pieces: U.pieces, tiers: U.tiers, festivals: U.festivals.map((f) => ({ id: f, ...FESTIVALS[f] })) },
          goals,
        };
      });
    },
    serialize() { return { done: { ...done }, current, from: { ...from } }; },
    load(d) {
      if (!d) return;
      Object.assign(done, d.done);
      Object.assign(from, d.from);
      current = byId[d.current] && done[d.current] == null ? d.current : null;
      rest = current ? 0 : 1.5;
    },
    // everything asked before the light was lit everywhere is behind this town (a save from version 1)
    past(ids) { for (const id of ids) done[id] ??= 0; if (done[current] != null) current = null; },
    clear() { for (const k in done) delete done[k]; for (const k in from) delete from[k]; current = null; rest = 0; },
  };
  return ch;
}
export { STEP };
