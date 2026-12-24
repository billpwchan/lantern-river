// What the light does in one quarter that it does nowhere else. The stroke is always the same stroke; the quarter
// answers it differently (flame.habitOf, asked by flame.light for every lamp the hand passes):
//   gallery  東廊  'chase'  the lamps the hand passes wake to an ember, and two children run down the lane after them:
//                           each lamp opens as they go by under it. However fast the stroke, the street lights at a run
//   south    南浜  'wind'   a gust comes up the creek every so often and takes the lamps of any house not yet whole. A
//                           house whose lamps all burn shuts its doors on it and is safe
// Only while the quarter is dark: once it has been whole these are houses like any other. Nothing is lost by either: an
// ember nobody follows is lit by the children after a while, and what the wind takes waits for the next stroke.
import { nearestCanal } from '../land/site.js';

const PACE = 4.4; // m/s the children run
const CALM = 8.5, WARN = 1.7, FRONT = 15; // seconds between gusts, seconds one is seen coming, m/s it travels up the creek

export function createHabits({ flame, life, env, rig, now, quarterOf, isDone, say }) {
  const listeners = new Map();
  const emit = (k, e) => listeners.get(k)?.forEach((f) => f(e));
  const arc = (x, z) => { const h = nearestCanal(x, z, { d: 0 }, null, 60); return h.canal ? { c: h.canal, s: h.s, side: h.side } : null; };
  const live = () => !!flame.hand.on;
  const nodesOf = (q) => { const L = []; for (const S of flame.sites.values()) if (S.built && quarterOf(S.id) === q) for (const n of S.nodes) L.push(n); return L; };

  flame.habitOf = (S) => {
    const q = quarterOf(S.id);
    if ((q !== 'gallery' && q !== 'south') || isDone(q)) return null;
    return q === 'south' ? 'wind' : life.racers ? 'chase' : null;
  };

  // ---------------------------------------------------------------- the children
  // One lane, one way along it: from the end the light comes from to the other. `lead` is how far the hand has gone
  // before them. They open every lamp they pass, those the hand skipped with the rest
  let run = null;
  function chase(n) {
    if (!run) {
      const L = nodesOf('gallery').map((q) => ({ q, a: arc(q.x, q.z) })).filter((o) => o.a);
      const me = arc(n.x, n.z); if (!me) return false;
      const row = L.filter((o) => o.a.c === me.c && o.a.side === me.side);
      const lo = Math.min(...row.map((o) => o.a.s)), hi = Math.max(...row.map((o) => o.a.s));
      // they come from the side that burns already
      let dir = 1, bd = Infinity;
      for (const S of flame.sites.values()) if (S.lit && quarterOf(S.id) !== 'gallery') { const a = arc(S.x, S.z); if (a?.c !== me.c || a.side !== me.side) continue; const d = Math.min(Math.abs(a.s - lo), Math.abs(a.s - hi)); if (d < bd) { bd = d; dir = Math.abs(a.s - lo) < Math.abs(a.s - hi) ? 1 : -1; } }
      const s0 = dir > 0 ? lo : hi;
      run = { c: me.c, side: me.side, dir, s0, len: hi - lo, lead: 0, idle: 0, row: row.map((o) => ({ n: o.q, u: (o.a.s - s0) * dir })).sort((a, b) => a.u - b.u), k: 0, R: null };
      run.R = life.racers({ c: me.c, side: me.side, s: s0 - dir * 11, dir, len: hi - lo + 26, v: PACE });
      if (!run.R) { run = null; return false; }
      emit('chase', { x: n.x, z: n.z });
    }
    const a = arc(n.x, n.z);
    if (a) run.lead = Math.max(run.lead, (a.s - run.s0) * run.dir);
    run.idle = 0;
    return true;
  }
  flame.on('ember', (e) => { if (!chase(e.node)) flame.light(e.node, 'chase'); });

  // ---------------------------------------------------------------- the wind
  const W = { t: CALM - 3.5, on: false, front: 0, L: [], blown: 0, told: 0, k: 0 };
  function gust() {
    // from the far end of the creek in toward the river, past every lamp of the quarter that is anywhere near the eye
    const g = rig.goal, L = nodesOf('south').filter((n) => Math.hypot(n.x - g.x, n.z - g.z) < 60).map((n) => ({ n, a: arc(n.x, n.z) })).filter((o) => o.a);
    if (!L.length) return;
    const c = L[0].a.c, on = [...flame.sites.values()].filter((S) => S.lit && quarterOf(S.id) !== 'south').map((S) => arc(S.x, S.z)).filter((a) => a?.c === c);
    const ss = L.map((o) => o.a.s), lo = Math.min(...ss), hi = Math.max(...ss), from = on.length && Math.abs(on[0].s - lo) < Math.abs(on[0].s - hi) ? hi : lo;
    W.L = L.map((o) => ({ n: o.n, at: Math.abs(o.a.s - from) / FRONT })).sort((a, b) => a.at - b.at);
    const long = W.L[W.L.length - 1].at; if (long > 2.6) for (const o of W.L) o.at *= 2.6 / long;
    W.on = true; W.front = -WARN; W.blown = 0;
    emit('gust', { x: L[0].n.x, z: L[0].n.z, warn: WARN });
  }

  return {
    on(k, f) { if (!listeners.has(k)) listeners.set(k, new Set()); listeners.get(k).add(f); },
    get chasing() { return !!run; },
    get windy() { return W.on; },
    gust,
    update(dt) {
      if (run) {
        const R = run.R, u = R.u - 11; // the first of them, from where the row begins
        while (run.k < run.row.length && run.row[run.k].u <= u + 0.4) { const n = run.row[run.k++].n; if (!n.lit) { flame.bloom(n); run.idle = 0; } }
        const done = run.k >= run.row.length;
        run.idle += dt;
        // left waiting, they go on by themselves to the next lamp there is
        if (!done && u >= run.lead - 0.3 && run.idle > 6) { run.lead = run.row[run.k].u + 0.5; run.idle = 3.5; }
        // (the street open to its end, they run on out of it)
        R.go(done ? 1e3 : run.lead + 1.6 + 11);
        if (done && R.gone) run = null;
      }
      // the wind: only where the player is at work on the creek with a flame in the hand
      const g = rig.goal;
      let near = false;
      if (live() && !isDone('south')) for (const S of flame.sites.values()) if (!S.lit && S.ready && quarterOf(S.id) === 'south' && Math.hypot(S.x - g.x, S.z - g.z) < 55) { near = true; break; }
      if (!W.on) { if (near) { W.t += dt; if (W.t > CALM) { W.t = 0; gust(); } } }
      else {
        W.front += dt;
        while (W.L.length && W.L[0].at <= W.front) { const { n } = W.L.shift(); if (n.lit && !n.site.lit) { flame.snuff(n); W.blown++; } }
        if (!W.L.length && W.front > 0.6) {
          W.on = false;
          if (W.blown && W.told < 2) { W.told++; say?.('gust'); }
        }
      }
      const want = W.on ? (W.front < 0 ? 0.6 + 0.4 * (1 + W.front / WARN) : 1) : 0;
      W.k += (want - W.k) * (1 - Math.exp(-dt * (want > W.k ? 2.6 : 1.1)));
      env.gale = Math.max(W.k, env.storm ?? 0);
    },
  };
}
