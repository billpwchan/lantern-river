// 灯河, the closing picture. The game keeps the time and lights the houses (its event 'finale' { phase, … }); this is
// what it looks like: the lamps go out along the river toward one, last; the player lights it; the eye goes down the
// river with the light, house to house, and up the pagoda with it; the families come out to the water's edge as their
// lamps catch, and when all of it burns they set the river full of lanterns.
//   dusk    the eye goes up over the river, to see it whole
//   dark    a breath of wind: the lamps go out, farthest first
//   one     one lamp left, an ember; the flame is put in the player's hand
//   run     { from, order: [{ id, t, x, z }], dur }
//   top     the pagoda catches: nothing to do here
//   river   { dur }
//   scroll, end   the town as it was
import * as THREE from 'three';
import { CANALS, nearestCanal } from '../land/site.js';
import { DARK, READY } from '../engine/lit-map.js';
import { markLampsDirty } from '../engine/uniforms.js';
import { sampleLine } from './waterway.js';

const GUST = 2.1; // seconds the lamps take to go out
const START = 's8';
const ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;

export function createFinale({ town, life, lan, rig, env, setTool, emit }) {
  let flame = null, phase = null, t = 0, data = {}, queue = [], free = false, reach = 0, way = null, since = 0;
  const seen = new Set(); // the houses whose people are out
  const main = CANALS.find((c) => c.id === 'main') ?? CANALS[0];
  const from = { x: 23, z: -11 };
  const _p = { x: 0, z: 0, tx: 1, tz: 0 }, hit = { d: 0 };
  const river = (x) => {
    // the point of the main canal at this x, and which way it runs there (toward the pagoda)
    let lo = 0, hi = main.length;
    const up = sampleLine(main, main.length, 0, _p).x > sampleLine(main, 0, 0, _p).x;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (sampleLine(main, m, 0, _p).x < x === up) lo = m; else hi = m; }
    return sampleLine(main, lo, 0, _p);
  };

  // ---------------------------------------------------------------- the lamps going out
  // The lamps are all out the moment the game says so (flame.load([])). For two seconds the picture runs behind: the
  // town still burns, and goes dark from the far ends in toward the one lamp
  function gust() {
    if (!flame) return;
    const S0 = flame.sites.get(START) ?? [...flame.sites.values()][0];
    if (S0) { from.x = S0.x; from.z = S0.z; }
    flame.field.fill(-1e6);
    const L = [...flame.sites.values()];
    for (const S of L) for (const e of [...S.windows, ...S.nodes.flatMap((n) => n.lamps)]) e.wake = -1e6;
    markLampsDirty();
    const far = Math.max(1, ...L.map((S) => Math.hypot(S.x - from.x, S.z - from.z)));
    queue = L.map((S) => ({ S, at: 0.25 + (GUST - 0.4) * (1 - Math.hypot(S.x - from.x, S.z - from.z) / far) })).sort((a, b) => a.at - b.at);
  }
  function out(S) {
    const b = S.rec;
    for (const e of [...S.windows, ...S.nodes.flatMap((n) => n.lamps)]) e.wake = DARK;
    for (const n of S.nodes) flame.field.disc(n.x, n.z, 1.6, DARK);
    if (b?.fp) flame.field.box(b.x, b.z, b.fp.hx + 0.4, -b.fp.hz - 1, b.fp.hz + 2.2, b.yaw, DARK);
  }
  // one lamp and no other: what a survey would leave ready besides (a house the player built takes the light from
  // anywhere) waits for its turn
  function only() {
    flame.survey();
    for (const S of flame.sites.values()) if (S.ready && S.id !== START && flame.sites.has(START)) {
      S.ready = false;
      for (const n of S.nodes) flame.field.disc(n.x, n.z, 1.6, DARK);
    }
    const S = flame.sites.get(START);
    if (S) { S.ready = true; for (const n of S.nodes) if (!n.lit) flame.field.disc(n.x, n.z, n.lamps.length > 1 ? 1.5 : 1.0, READY); }
  }

  // ---------------------------------------------------------------- the eye
  // Where it would be, over the river, and what it looks at. It keeps over the water, so nothing comes between (the
  // rig's own rising over roofs is off while this holds it: main.js hands it the houses again every frame). The player's hand on the view ends it till the next part
  let k0 = 0, dim = 0, reachK = 0, front = null;
  const E = { x: 0, y: 8, z: 0 }, T = { x: 0, z: 0 };
  const eye = (dt, rate) => {
    if (!rig || free || data?.eye === false) return;
    if (rig.drag) { free = true; return; }
    rig.obstacles = null;
    k0 += (rate - k0) * Math.min(1, dt * 0.8);
    const k = 1 - Math.exp(-dt * k0), dx = E.x - T.x, dz = E.z - T.z, h = Math.hypot(dx, dz), d = Math.hypot(h, E.y - 1.2);
    const yaw = Math.atan2(dx, dz), tilt = Math.asin((E.y - 1.2) / d) - rig.pitchFor(d);
    rig.goal.x += (T.x - rig.goal.x) * k; rig.goal.z += (T.z - rig.goal.z) * k;
    rig.yawGoal += Math.atan2(Math.sin(yaw - rig.yawGoal), Math.cos(yaw - rig.yawGoal)) * k;
    rig.distGoal += (d - rig.distGoal) * k;
    rig.pitchBiasGoal += (tilt - rig.pitchBiasGoal) * k;
  };
  const wide = () => (innerWidth < innerHeight ? 1.35 : 1);
  // over the water at ex, looking up the river to d metres on. It stops short of what stands in the river (a bridge, the
  // stage), so that is seen whole, and then goes over it at one swoop
  let at = null;
  const over = (ex, d, y, dt) => {
    d *= wide();
    let up = 0;
    const inRiver = town.buildings.filter((b) => b.type === 'bridge' || b.type === 'stage').filter((b) => nearestCanal(b.x, b.z, hit, null, 1e9).canal === main);
    for (const b of inRiver) { const r = b.type === 'stage' ? 17 : 21; if (Math.abs(ex - b.x) < r) ex = b.x + (ex > b.x - 4 ? r : -r); }
    at = at == null ? ex : at + THREE.MathUtils.clamp(ex - at, -15 * dt, 15 * dt);
    ex = at;
    const p = river(ex); E.x = p.x; E.z = p.z + 1.2;
    for (const b of inRiver) { const q = Math.hypot(b.x - E.x, b.z - E.z) / 12; up = Math.max(up, ((b.top ?? 6) + 4 - y) * Math.exp(-q * q)); }
    E.y = y + Math.max(0, up);
    const q = river(ex - d); T.x = q.x; T.z = q.z;
  };

  // ---------------------------------------------------------------- lanterns on the water
  const spots = [];
  function fill() {
    // from the hands of whoever stands at the edge, a few each, and from the banks between, spreading from where the
    // light set out
    spots.length = 0;
    for (const [x, z, nx, nz] of life.vigils?.() ?? []) for (let i = 0; i < 2; i++) spots.push([x + (Math.random() - 0.5) * 0.7, z + (Math.random() - 0.5) * 0.7, nx * (0.3 + Math.random() * 0.4), nz * (0.3 + Math.random() * 0.4), 1.2 + i * 2.6 + Math.random() * 2]);
    for (const c of CANALS) {
      if (c.hw < 4) continue;
      let thick = 1;
      for (let s = 6; s < c.length - 6; s += (c === main ? 1.7 : 4.8) * thick) for (const sd of [1, -1]) {
        if (Math.random() < 0.25) continue;
        let p = sampleLine(c, s + Math.random() * 1.5, sd * (c.hw - 0.75), _p);
        const d = Math.hypot(p.x - from.x, p.z - from.z), v = 0.2 + Math.random() * 1.3;
        // thickest where the last picture is taken
        thick = c === main && p.x > -34 && p.x < 40 ? 0.3 : 1;
        if (d > 170) continue;
        // pushed off from the bank where the eye is on them; elsewhere they are already well out
        if (life.debug?.sees?.(p.x, p.z, 1, 0) ?? true) spots.push([p.x, p.z, p.tz * sd * v, -p.tx * sd * v, 0.4 + d * 0.03 + Math.random() * 6]);
        else { p = sampleLine(c, s + Math.random() * 1.5, (Math.random() * 2 - 1) * (c.hw - 0.8), _p); spots.push([p.x, p.z, 0, 0, Math.random() * 3]); }
      }
    }
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    if (spots.length > 480) spots.length = 480;
    spots.sort((a, b) => a[4] - b[4]);
    lan.setOut?.(spots);
  }

  const api = {
    get active() { return phase != null; },
    get phaseName() { return phase; },
    setFlame(f) { flame = f; },
    // game's 'finale' event, or its phase's name alone; eye: false in it leaves the view to somebody else
    phase(e) {
      const d = typeof e === 'string' ? { phase: e } : e ?? {}, p = d.phase;
      if (!p || p === phase) return;
      if (!flame && p !== 'end') return;
      const was = phase;
      // (the pagoda catching is part of the run: river follows at once)
      if (p === 'top') return;
      phase = p; t = 0; data = { eye: data.eye, ...d };
      if (p === 'dusk' || (p === 'dark' && was !== 'dusk')) { free = false; k0 = 0; at = null; life.hold?.(true); setTool?.(null); flame.take?.(false); }
      if (p === 'dark') gust();
      else if (p === 'one') { queue = []; only(); free = false; setTool?.('flame'); if (!flame.hand?.on) flame.take?.(true); }
      else if (p === 'run') {
        free = false; k0 = 0; reach = 0; reachK = 0; seen.clear(); front = null; way = null; at = rig ? rig.target.x + Math.sin(rig.yaw) * rig.dist : null;
        if (d.from) { from.x = d.from.x; from.z = d.from.z; }
        if (data.eye !== false) { flame.take?.(false); setTool?.(null); } // (else finale-eye.js has the view, and the hand keeps its flame)
        life.vigil?.(town.byId?.(d.from?.id) ?? town.buildings.find((b) => b.id === d.from?.id));
      } else if (p === 'river') { since = 0; life.kneel?.(true); fill(); }
      else if (p === 'scroll' || p === 'end') {
        life.kneel?.(false);
        if (p === 'end') { life.vigil?.(null); life.hold?.(false); queue = []; if (was !== 'river' && was !== 'scroll' && was !== 'run') flame?.survey?.(); phase = null; }
      }
    },
    update(dt) {
      // what the people carry and the boats hang out comes back when it is over, however it ended
      if (!phase) { env.storm = 0; if (dim > 0) { dim = Math.max(0, dim - dt / 2); life.lamps?.({ x: from.x, z: from.z, r: reachK, out: dim }); lan.hush?.(1); } return; }
      t += dt;
      // the wind that takes the lamps is the one off the creek (habits.js), over the whole town this time; it drops to
      // nothing while the one lamp stands, and does not come back
      env.storm = phase === 'dusk' ? 0.35 * ss(t, 1, 5) : phase === 'dark' ? 1 : (env.storm ?? 0) * Math.exp(-dt * 0.55);
      if (phase === 'dusk') { over(46, 56, 15, dt); eye(dt, 1.3); }
      else if (phase === 'dark') {
        let n = 0;
        while (queue.length && queue[0].at <= t) { out(queue.shift().S); n++; }
        if (n) markLampsDirty();
        dim = ss(t, 0.5, GUST); reach = -20;
        life.lamps?.({ x: from.x, z: from.z, r: reach, out: dim });
        lan.hush?.(1 - dim);
        over(46, 56, 15, dt); eye(dt, 1.3);
      } else if (phase === 'run') {
        const dur = data.dur ?? 34, L = data.order ?? [], u = t / dur;
        // how far the light has come, for everything that is not a house; and the families of what has caught
        // (a house the player's own hand reached first has its people out at once)
        for (const o of L) if (!seen.has(o.id) && (o.t + 1.2 < t || flame.isLit(o.id) && o.t > t)) { seen.add(o.id); const b = town.buildings.find((q) => q.id === o.id); if (b) life.vigil?.(b); }
        for (const o of L) if (o.t < t) reach = Math.max(reach, Math.min(400, Math.hypot(o.x - from.x, o.z - from.z))); else break;
        // the eye keeps with the front that goes down the river, between the house that caught last and the next
        way ??= [{ t: 0, x: from.x }, ...L.filter((o) => o.front !== 1 && nearestCanal(o.x, o.z, hit, null, 1e9).canal === main)];
        let i = 0;
        while (i < way.length - 1 && way[i + 1].t < t - 1.5) i++;
        const a0 = way[i], a1 = way[Math.min(i + 1, way.length - 1)], x = lerp(a0.x, a1.x, a1.t > a0.t ? THREE.MathUtils.clamp((t - 1.5 - a0.t) / (a1.t - a0.t), 0, 1) : 0);
        reachK += (reach - reachK) * Math.min(1, dt * 1.5);
        life.lamps?.({ x: from.x, z: from.z, r: reachK, out: 1 });
        const P = town.buildings.find((b) => b.type === 'pagoda'), tP = P && (L.find((o) => o.id === P.id)?.t ?? dur - 6);
        front = front == null ? from.x : front + THREE.MathUtils.clamp(x - front, -9 * dt, 9 * dt);
        over(front + 27, 42, lerp(6.5, 10, ss(u, 0, 0.3)), dt);
        if (P && t > tP - 5) {
          // the pagoda, from over the river, drawing back as the light climbs it
          const k = ss(t, tP - 5, tP), q = river(P.x + lerp(30, 40, ss(t, tP, dur)) * wide());
          E.x = lerp(E.x, q.x, k); E.z = lerp(E.z, q.z, k); E.y = lerp(E.y, lerp(7, 11, ss(t, tP, dur)), k);
          at = E.x;
          T.x = lerp(T.x, P.x, k); T.z = lerp(T.z, P.z, k);
        }
        eye(dt, 1.5);
      } else if (phase === 'river' || phase === 'scroll') {
        since += dt;
        dim = Math.max(0, dim - dt / 3); reachK += 40 * dt;
        life.lamps?.({ x: from.x, z: from.z, r: reachK, out: dim });
        // a moment longer on the pagoda, then back down the river over the lanterns, to where the light set out, the
        // whole of it ahead (into the scroll, if the river's own time is short)
        if (since > 2.4) over(lerp(-60, 44, ss(since, 2.4, 14)), 48, 7, dt);
        eye(dt, 1.6);
      }
      if (phase !== 'dark' && phase !== 'one') lan.hush?.(1);
    },
  };
  return api;
}
