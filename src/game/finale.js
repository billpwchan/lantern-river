// 灯河, the end: every lamp in town goes out, the player lights one, and the light runs down the river from house to
// house to the top of the pagoda. This holds the order of things and tells the time (game event 'finale'); what it
// looks and sounds like is drawn by whoever listens. What the town is (who lives there, which quarters are lit) does
// not change for it, and a page closed half way through comes back with every lamp burning.
//   { phase: 'dusk' }                         the hour runs on to night
//   { phase: 'dark', ids }                    the lamps go out
//   { phase: 'one', id, x, z }                one house, the player's to light; nothing moves until it is
//   { phase: 'run', from, order, dur, marks } it burns, and the music begins: order is [{ id, t, x, z, front }], the
//                                             seconds after now at which each building catches
//   { phase: 'top', id, x, z }                the pagoda catches, the last of all
//   { phase: 'river', dur }                   all of it burns
//   { phase: 'scroll', town }                 the town on a scroll: { day, lamps, people, families, houses, quarters }
//   { phase: 'end' }                          the town goes on (game.finale(false) comes here from any phase)
// The music leads: these are its marks (src/audio/bank.js, FINALE), in seconds after the lamp is lit.
const MARKS = { run: 7.75, street: 20.2, bridge: 31.4, town: 42.4, river: 52.9, top: 63.55, end: 74 };
const NIGHT = 20.6;
const CLIMB = 7.4; // seconds the light takes over the bridge
const AHEAD = 9; // seconds of the way that the player's own hand may light before the families come to it
const LEAP = 30; // metres: a step much longer than this reads as a jump

// The way the light goes from the house `from`. It runs along the first street to the bridge. There it parts: one front
// (0) goes on down the river toward the pagoda, along both banks now, the other (1) turns away, up the creek. What lies
// behind the first house, the other way along the street, is the second front's until the bridge is reached.
function route(from, all, crosses) {
  let wade = 40;
  const water = (a, b) => (a.kind === 'bridge' || b.kind === 'bridge' ? 0 : crosses(a.x, a.z, b.x, b.z) ? wade : 0);
  // the price of a step: short ones by far the cheapest, so that nothing leaps where it could walk
  const step = (a, b) => { const d = Math.hypot(a.x - b.x, a.z - b.z) + water(a, b); return d + (d * d) / LEAP; };
  const L = all.filter((s) => s !== from);
  // the old town's pagoda is the last; without one, whatever stands farthest off
  const pick = (f) => L.filter(f).sort((a, b) => step(from, b) - step(from, a))[0];
  const top = pick((s) => s.kind === 'pagoda' && s.id[0] === 's') ?? pick((s) => s.kind === 'pagoda') ?? pick(() => true);
  if (!top) return [];
  // who catches it from whom
  const cost = new Map([[from, 0]]), up = new Map(), open = new Set([from, ...L]);
  while (open.size) {
    let a = null;
    for (const s of open) if (cost.has(s) && (!a || cost.get(s) < cost.get(a))) a = s;
    open.delete(a);
    for (const b of open) { const c = cost.get(a) + step(a, b); if (c < (cost.get(b) ?? Infinity)) { cost.set(b, c); up.set(b, a); } }
  }
  const line = (s) => { const out = [s]; while (up.has(s)) out.unshift((s = up.get(s))); return out; };
  // the bridge the music waits for is the old one on the way to the pagoda, whatever the player has laid across nearer by
  const off0 = (s) => { const dx = top.x - from.x, dz = top.z - from.z; return Math.abs((s.x - from.x) * dz - (s.z - from.z) * dx) / (Math.hypot(dx, dz) || 1); };
  const spans = L.filter((s) => s.kind === 'bridge'), old = spans.filter((s) => s.id[0] === 's');
  const bridge = old.sort((a, b) => off0(a) - off0(b))[0] ?? spans.sort((a, b) => cost.get(a) - cost.get(b))[0];
  const street = bridge ? line(bridge) : line(top).slice(0, Math.ceil(line(top).length / 2));
  const way = new Set(line(top)), first = [], back = [], north = [], south = [];
  for (const s of L) {
    if (s === top || s === bridge) continue;
    const l = line(s);
    let k = 0;
    while (k < street.length && l[k] === street[k]) k++;
    const at = street[k - 1]; // where its own way leaves the street
    // over the water from the first street, by a leap or a bridge of the player's: that side waits for the old bridge
    const dry = l.every((q, i) => !i || (q.kind !== 'bridge' && !water(l[i - 1], q) && Math.hypot(q.x - l[i - 1].x, q.z - l[i - 1].z) < LEAP));
    // a bridge of the player's off the first street burns with it: the eye passes over it on the way
    if (s.kind === 'bridge' && street.some((q) => q !== bridge && Math.hypot(q.x - s.x, q.z - s.z) < 20)) first.push(s);
    else if (bridge && l.includes(bridge)) south.push(s);
    else if (street.includes(s)) first.push(s);
    else if (l.some((q) => way.has(q) && !street.includes(q)) || at === street[street.length - (bridge ? 2 : 1)]) north.push(s);
    else if (!dry) (bridge ? south : north).push(s);
    else (at === from ? back : first).push(s);
  }
  // which of the far side lies on toward the pagoda from the bridge
  const mid = bridge ?? street[street.length - 1];
  const ahead = (s) => (s.x - mid.x) * (top.x - mid.x) + (s.z - mid.z) * (top.z - mid.z) > 0;
  const on = [...north, ...south.filter(ahead)], off = south.filter((s) => !ahead(s));
  // a walk through all of S from a, ending at z if there is one: the cheapest, by turning stretches of it round
  const walk = (a, S, z = null) => {
    const P = [a], left = new Set(S);
    while (left.size) { const p = P[P.length - 1]; let b = null; for (const s of left) if (!b || step(p, s) < step(p, b)) b = s; left.delete(b); P.push(b); }
    if (z) P.push(z);
    const n = P.length, e = (i, j) => (i < 0 || j >= n ? 0 : step(P[i], P[j])), fix = z ? n - 2 : n - 1;
    for (let go = true, k = 0; go && k < 60; k++) {
      go = false;
      for (let i = 1; i < fix; i++) for (let j = i + 1; j <= fix; j++) {
        if (e(i - 1, j) + (j + 1 < n ? e(i, j + 1) : 0) < e(i - 1, i) + (j + 1 < n ? e(j, j + 1) : 0) - 1e-6) { P.splice(i, j - i + 1, ...P.slice(i, j + 1).reverse()); go = true; }
      }
      for (let i = 1; i <= fix; i++) for (let j = 1; j <= fix; j++) {
        if (i === j) continue;
        const Q = [...P], [s] = Q.splice(i, 1); Q.splice(j, 0, s);
        let c = 0, d = 0;
        for (let q = 1; q < n; q++) { c += step(P[q - 1], P[q]); d += step(Q[q - 1], Q[q]); }
        if (d < c - 1e-6) { P.splice(0, n, ...Q); go = true; }
      }
    }
    return P;
  };
  const out = [];
  // the walk P, whose first house burns already: the next one catches at t0 and the last at t1, the rest between them
  // by the ground they cover
  const time = (P, t0, t1, front) => {
    const at = [0];
    for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.max(4, Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)));
    const len = at[at.length - 1] - at[1] || 1;
    for (let i = 1; i < P.length; i++) out.push({ id: P[i].id, t: +(t0 + ((t1 - t0) * (at[i] - at[1])) / len).toFixed(2), x: P[i].x, z: P[i].z, front });
  };
  const M = MARKS;
  // the street is alight before the eye has passed it, and the bridge climbs lamp by lamp out of its last house, to stand
  // whole on the music's mark: from the first lamp to the last there is always one just catching
  if (first.length) time(walk(from, first), M.run, M.street + 1, 0);
  if (bridge) time([from, bridge], M.bridge - CLIMB, M.bridge - CLIMB, 0);
  if (back.length) time(walk(from, back), M.run + 1.4, M.bridge - 2, 1);
  if (off.length) time(walk(mid, off), M.bridge + 1.6, M.river - 0.6, 1);
  wade = 4; // both banks burn at the bridge: from here they go together
  if (on.length) time(walk(mid, on, top).slice(0, -1), M.bridge + 1.6, M.river - 0.6, 0);
  out.sort((a, b) => a.t - b.t);
  // each one's lamps go on catching until the next house on its front takes over; it comes in from the side of the last
  for (const f of [0, 1]) {
    const F = out.filter((q) => q.front === f);
    F.forEach((q, i) => { const n = F[i + 1], p = F[i - 1] ?? from; q.over = q.id === bridge?.id ? CLIMB : n ? Math.min(6, Math.max(1.2, n.t - q.t)) : 3; q.near = { x: p.x, z: p.z }; });
  }
  out.push({ id: top.id, t: M.top, x: top.x, z: top.z, front: 0 });
  return out;
}

// clock: seconds that really pass, not the frames' own: a slow frame must not let the light fall behind the music
export function createFinale({ town, flame, clock, emit, now, portrait, onEnd, onScroll, real = () => performance.now() / 1000 }) {
  let phase = null, t0 = 0, queue = [], keep = [], off = null, one = null, last = null;
  const go = (p, data = {}) => { phase = p; emit('finale', { phase: p, ...data }); };
  const enter = (p, data) => { t0 = real(); go(p, data); };
  // only the houses whose turn it is may take the light, whatever the hand passes over
  const only = (id) => { for (const S of flame.sites.values()) if (!S.lit && S.id !== id) S.ready = false; };
  const light = (S) => {
    off?.(); off = null;
    // the houses that burned before: one the player has not lit yet stays theirs to light
    const was = new Set(keep), order = route(S, [...flame.sites.values()].filter((q) => q.built && was.has(q.id)), flame.crosses);
    queue = [...order];
    last = queue.pop() ?? null;
    flame.slow(MARKS.run - 0.6);
    enter('run', { from: { id: S.id, x: S.x, z: S.z }, order, dur: MARKS.end, marks: MARKS });
  };
  const finish = (done) => {
    off?.(); off = null; queue = []; last = null;
    // whatever was still dark burns again, and what was waiting for a light waits for one again
    if ([...flame.sites.values()].some((S) => !S.lit)) flame.load(keep);
    clock.still = false;
    go('end');
    phase = null;
    onEnd(done);
  };
  return {
    get phase() { return phase; },
    get active() { return phase != null; },
    get lit() { return keep; },
    start(ids) {
      keep = [...ids];
      clock.still = false;
      enter('dusk');
      if (clock.hour > NIGHT || clock.hour < 3) this.dark(); else clock.runTo(NIGHT, { quick: true, then: () => this.dark() });
    },
    dark() {
      if (phase !== 'dusk') return;
      clock.still = true;
      flame.load([]);
      enter('dark', { ids: keep });
    },
    stop() { if (phase) finish(phase === 'top' || phase === 'river' || phase === 'scroll'); },
    update() {
      if (!phase) return;
      const t = real() - t0;
      // the hour was set by hand on the way
      if (phase === 'dusk') { if (!clock.sweep || t > 20) this.dark(); } else if (phase === 'dark') {
        only(null);
        if (t < 2.6) return;
        // the first house by the landing, where it all began; if that is gone, the nearest there is
        const L = [...flame.sites.values()].filter((S) => S.built && keep.includes(S.id) && S.kind !== 'bridge' && S.kind !== 'pagoda');
        const at = flame.sites.get('s8') ?? { x: 22.8, z: -10.6 };
        one = L.sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
        if (!one) return finish(false);
        off = flame.on('catch', (e) => { if (e.site.id === one.id) light(e.site); });
        enter('one', { id: one.id, x: one.x, z: one.z });
      } else if (phase === 'one') {
        only(one.id);
        const S = flame.sites.get(one.id);
        if (S) S.ready = true;
      } else if (phase === 'run') {
        // the families hand it on from door to door, and the hand still has its flame: it may run a few houses ahead of
        // them, no farther (one stroke through the arch of the bridge lit the stage before the street had burned). The
        // pagoda waits for the river, and then for whoever is there first
        const soon = new Set(); for (const q of queue) if (q.t < t + AHEAD) soon.add(q.id); else break;
        for (const S of flame.sites.values()) if (!S.lit && S.built) S.ready = S.id === last?.id ? t > MARKS.river + 1.5 : soon.has(S.id);
        while (queue.length && queue[0].t <= t) { const q = queue.shift(); flame.lightSite(q.id, { ...q.near, by: 'chain', over: q.over }); }
        if (t < MARKS.top) return;
        if (last) flame.lightSite(last.id, { by: 'chain' });
        go('top', last ? { id: last.id, x: last.x, z: last.z } : {});
      } else if (phase === 'top') go('river', { dur: MARKS.end - MARKS.top });
      // (the scroll stays until the player rolls it up; the town keeps from here on that the night was seen)
      else if (phase === 'river' && t > MARKS.end) { enter('scroll', { town: portrait() }); onScroll?.(); }
    },
  };
}
