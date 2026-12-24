// Carrying the light. The town starts dark; the player holds a flame. A lamp it touches catches, the rest of its
// house follows one by one, the windows come up behind them, and the houses within reach begin to breathe an ember.
// The light goes from house to house: along a bank, over a bridge, never across open water, and never over a gap
// wider than REACH, which is where a new house is wanted. What the player builds brings its own flame. The boat's
// bow lantern lights what it passes. One press lights a house; one long stroke lights a street, a lamp to a note.
//
// A site is one building with its lamps, plus the lamp posts and tree lanterns nearest to it; its nodes are the lamps
// the flame can touch (lanterns closer than a hand's breadth on screen are one node).
// Events (flame.on): catch { x, y, z, lamps, by: 'hand'|'chain'|'boat', site, k: how many so far in this stroke },
// site { site, rec } once every lamp of a house burns, stroke { n }, far { site, x, y, z } a press on a lamp the light
// cannot reach yet, change {} whenever the lit set changed.
import * as THREE from 'three';
import { U, LAMPS, markLampsDirty } from '../engine/uniforms.js';
import { LAYER_FX } from '../engine/layers.js';
import { WakeField, DARK, READY, EMBER } from '../engine/lit-map.js';
import { CANALS, nearestCanal } from '../land/site.js';
import { bridgeLayout, deckAt } from '../town/bridge.js';
import { TYPES } from '../town/town.js';

const REACH = 10; // metres from a burning lamp to the next the flame can be carried to
const LIFT = { pagoda: 0.16, house: 0.05 }; // seconds later per metre up
const _v = new THREE.Vector3(), _q = new THREE.Vector3();

// does the line between two points on the ground cross the middle of a canal?
function crossesWater(ax, az, bx, bz) {
  for (const c of CANALS) for (const g of c.seg) {
    const rX = bx - ax, rZ = bz - az, d = rX * g.dz - rZ * g.dx;
    if (Math.abs(d) < 1e-9) continue;
    const t = ((g.ax - ax) * g.dz - (g.az - az) * g.dx) / d, u = ((g.ax - ax) * rZ - (g.az - az) * rX) / d;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) return true;
  }
  return false;
}

export function createFlame({ town, camera, rig, BU, heightAt, getTrees = () => null, start = 's8' }) {
  const listeners = new Map();
  const emit = (k, e) => { for (const f of listeners.get(k) || []) { try { f(e); } catch (x) { console.error(x); } } };
  const field = new WakeField();
  const now = () => BU.uBuildT.value;
  let sites = new Map();
  const lit = new Set(); // site ids the player has lit
  const queue = []; // [{ at, fn }] on the build clock
  let sig = '', waiting = 0;

  const cluster = (lamps, r = 1.3) => {
    const nodes = [];
    for (const e of lamps) {
      const n = nodes.find((q) => Math.hypot(q.x - e.pos.x, q.z - e.pos.z) < r && Math.abs(q.y - e.pos.y) < 3.5);
      if (n) { n.lamps.push(e); continue; }
      nodes.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, lamps: [e], lit: false, sx: 0, sy: 0, on: false });
    }
    return nodes;
  };

  // read the town's lamps into sites; what was lit stays lit, whatever was rebuilt meanwhile
  function survey() {
    const next = new Map(), node = (x, y, z) => ({ x, y, z, lamps: [], lit: false, sx: 0, sy: 0, on: false });
    waiting = 0;
    for (const b of town.buildings) {
      const nodes = cluster(b.lamps.filter((e) => e.kind !== 'window'));
      if (!nodes.length) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), f = b.fp.hz + 0.4; nodes.push(node(b.x + s * f, b.y + 2.2, b.z + c * f)); }
      const S = { id: b.id, kind: b.type, rec: b, x: b.x, z: b.z, nodes, windows: b.lamps.filter((e) => e.kind === 'window'), lit: lit.has(b.id), ready: false, done: lit.has(b.id), built: true };
      if (b.t0 > 0 && now() < b.t0 + b.dur) { S.built = false; waiting++; }
      next.set(b.id, S);
    }
    // the street's own lamps go with the nearest house on their side of the water
    for (const n of cluster(LAMPS.filter((e) => !e.hide), 2.6)) {
      let best = null, bd = 1e9;
      for (const S of next.values()) {
        const d = Math.max(0, Math.hypot(S.x - n.x, S.z - n.z) - Math.max(S.rec.fp.hx, S.rec.fp.hz));
        if (d < bd && (S.kind === 'bridge' || !crossesWater(S.x, S.z, n.x, n.z))) { bd = d; best = S; }
      }
      // (a house she has just built takes over the posts beside it only once it is lit itself: until then they stay
      // with the lit house they burn with. Building never puts a light out)
      if (best && best.id[0] === 'p' && !best.done) {
        let own = null, od = 1e9;
        for (const S of next.values()) {
          if (S.id[0] === 'p' && !S.done) continue;
          const d = Math.max(0, Math.hypot(S.x - n.x, S.z - n.z) - Math.max(S.rec.fp.hx, S.rec.fp.hz));
          if (d < od && (S.kind === 'bridge' || !crossesWater(S.x, S.z, n.x, n.z))) { od = d; own = S; }
        }
        if (own?.done) best = own;
      }
      if (best) { n.post = true; best.nodes.push(n); }
    }
    // the lanes behind take their light from the house before them, or from whatever stands nearest now that it is gone
    for (const b of town.behind) {
      let S = next.get(b.host);
      if (!S) { let bd = 40; for (const Q of next.values()) { const d = Math.hypot(Q.x - b.x, Q.z - b.z); if (Q.kind !== 'bridge' && d < bd) { bd = d; S = Q; } } }
      if (S) (S.back ??= []).push(b);
      for (const e of b.lamps) e.wake = DARK;
    }
    for (const S of next.values()) for (const n of S.nodes) n.site = S;
    sites = next;
    field.fill(DARK);
    for (const S of sites.values()) {
      if (S.lit) { for (const n of S.nodes) { n.lit = true; burn(n, -1e5); } glowHouse(S, -1e5); }
      else for (const e of [...S.windows, ...S.nodes.flatMap((n) => n.lamps)]) e.wake = DARK;
    }
    spread();
    markLampsDirty();
    if (tide) runFrom(...tide);
  }
  // every lamp in town given its own second, as if the light had run out from (x, z) at v metres a second (ui/apart.js)
  let tide = null;
  function runFrom(x, z, v, t) {
    tide = [x, z, v, t];
    const at = (p) => t + Math.hypot(p.x - x, p.z - z) / v;
    field.fill(DARK);
    for (const S of sites.values()) {
      for (const n of S.nodes) burn(n, at(n));
      const first = S.nodes.filter((n) => !n.post).sort((a, b) => at(a) - at(b))[0];
      if (first) glowHouse(S, at(first), first);
    }
    markLampsDirty();
  }

  function burn(n, t) {
    const lift = LIFT[n.site.kind] ?? 0;
    for (const e of n.lamps) e.wake = t + lift * Math.max(e.pos.y - 3, 0);
    field.disc(n.x, n.z, n.lamps.length > 1 ? 1.5 : 1.0, t, lift);
  }
  // the rooms behind: they come up from where the flame touched outward along the front
  function glowHouse(S, t, from = null, over = 0) {
    const b = S.rec;
    if (!b?.fp) return;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), lift = LIFT[S.kind] ?? 0;
    const lx0 = from ? (from.x - b.x) * c - (from.z - b.z) * s : 0;
    const pace = over ? over / (2 * b.fp.hx) : 0.09;
    const at = (lx) => (from ? t + pace * Math.abs(lx - lx0) : t);
    field.box(b.x, b.z, b.fp.hx - 0.1, -b.fp.hz - 0.5, b.fp.hz + (b.type === 'house' ? 1.4 : 0.6), b.yaw, (lx) => at(lx), lift, true);
    for (const e of S.windows) e.wake = at((e.pos.x - b.x) * c - (e.pos.z - b.z) * s) + lift * Math.max(e.pos.y - 3, 0);
    // and on into the lanes behind, row by row, a little after the street
    for (const q of S.back || []) {
      const tq = from ? t + 0.9 + 0.8 * q.behind + 0.5 * ((q.x * 7.3 + q.z) % 1) : t;
      field.box(q.x, q.z, q.fp.hx + 0.2, -q.fp.hz - 0.4, q.fp.hz + 0.4, q.yaw, tq, 0, true);
      for (const e of q.lamps) e.wake = tq;
    }
  }

  const near = (A, B) => {
    if (Math.hypot(A.x - B.x, A.z - B.z) > REACH + 30) return false;
    for (const a of A.nodes) if (!a.post) for (const b of B.nodes) if (!b.post && Math.hypot(a.x - b.x, a.z - b.z) < REACH && !crossesWater(a.x, a.z, b.x, b.z)) return true;
    return false;
  };
  // where the light could go next
  function spread() {
    const L = [...sites.values()];
    const burning = L.filter((S) => S.lit || S.woken); // (woken: its lamps are embers the children are on their way to)
    for (const S of L) {
      if (S.lit || S.ready || !S.built) continue;
      if (S.id[0] === 'p' || (S.id === start && !burning.length) || burning.some((B) => near(B, S))) {
        S.ready = true;
        for (const n of S.nodes) if (!n.lit) field.disc(n.x, n.z, n.lamps.length > 1 ? 1.5 : 1.0, READY);
      }
    }
  }
  // seconds the next site takes to light from its first lamp to its last (0: a lamp every fifth of a second)
  let over = 0;
  function light(n, by = 'hand') {
    if (n.lit || !(n.site.ready || n.site.lit)) return false;
    const S = n.site, t = now(), habit = by === 'hand' ? api.habitOf?.(S) : null;
    // (a quarter with a habit of its own, play/habits.js: here the hand only wakes the lamp, and somebody else opens it)
    if (habit === 'chase') {
      if (n.ember) return false;
      n.ember = true; hand.stroke++;
      if (!S.woken) { S.woken = true; spread(); }
      field.disc(n.x, n.z, n.lamps.length > 1 ? 1.5 : 1.0, EMBER);
      emit('ember', { node: n, x: n.x, y: n.y, z: n.z, site: S, k: hand.stroke });
      return true;
    }
    n.lit = true; n.ember = false;
    burn(n, t);
    markLampsDirty();
    if (by === 'hand') hand.stroke++;
    emit('catch', { x: n.x, y: n.y, z: n.z, lamps: n.lamps.length, by, site: S, k: hand.stroke });
    // (where the wind blows a house is not won by its first lamp: every one of its own must burn. Those out of the
    // hand's sight, round a corner or behind a wall, follow by themselves)
    if (!S.lit && habit === 'wind' && S.nodes.some((q) => !q.lit && !q.post && q.on)) return true;
    if (!S.lit) {
      S.lit = true; S.ready = false;
      if (by === 'hand' && S.kind !== 'bridge') wonAt = t;
      lit.add(S.id);
      const slow = over; over = 0;
      queue.push({ at: t + 0.3, fn: () => glowHouse(S, now(), n, S.kind === 'bridge' ? slow : 0) });
      // left alone, the rest of its lamps catch from this one, nearest first
      const rest = S.nodes.filter((q) => q !== n).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z));
      const gap = slow ? Math.min(0.9, slow / Math.max(1, rest.length)) : 0.2;
      if (by !== 'chase') rest.forEach((q, i) => queue.push({ at: t + (slow ? gap : 0.7) + i * gap, fn: () => light(q, by === 'boat' ? 'boat' : 'chain') }));
      spread();
      emit('change', {});
    }
    if (!S.done && S.nodes.every((q) => q.lit)) { S.done = true; emit('site', { site: S, rec: S.rec }); }
    return true;
  }

  // ---------------------------------------------------------------- the flame in the hand
  const hand = { on: false, down: false, seen: false, // no pointer has been over the river yet: there is nowhere to show the flame
    x: 0, y: 0, px: 0, py: 0, pos: new THREE.Vector3(), k: 0, stroke: 0 };
  const FLAME = new THREE.Vector3(1.25, 0.62, 0.24), flameLight = { pos: hand.pos, col: FLAME.clone(), r: 3.6 };
  // a hand over lamps the light cannot reach yet: the flame starts and draws in, and the dark house that could be lit
  // from here glows once
  let caught = -9, balkT = -9, callT = -9, unseen = false;
  function balk(n) {
    // (a stroke that is lighting lamps brushes others behind them: that is no refusal, and nothing is said of it)
    if (hand.balk === n.site || hand.stroke > 0 || now() - caught < 1.2) return;
    hand.balk = n.site; balkT = now();
    let to = null, bd = Infinity;
    for (const S of sites.values()) if (S.ready) for (const q of S.nodes) { if (q.post) continue; const d = Math.hypot(q.x - n.x, q.z - n.z) + (q.on ? 0 : 60); if (d < bd) { bd = d; to = q; } }
    // (out of sight, it glows when the hand has let go and the eye has gone to it)
    if (to) { U.uCall.value.set(to.x, to.z, 0); unseen = !to.on; callT = unseen ? Infinity : balkT + 0.25; }
    // (with a lamp in view that can be lit, its glow is the answer; what to build comes up when there is none)
    emit('far', { site: n.site, x: n.x, y: n.y, z: n.z, shown: !!to?.on });
  }
  const lights = [];
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uK: { value: 0 }, uLean: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 vP; uniform vec2 uLean; void main(){ vP = position.xy; vec4 c = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); float s = -c.z * 0.02; vec2 q = position.xy; c.xy += q * s; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vP; uniform float uTime, uK; uniform vec2 uLean;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 p = vP; p.y += 0.55;
        float w = (n(vec2(p.x * 1.4, p.y * 1.6 - uTime * 3.2)) - 0.5) * 0.55 * smoothstep(0.1, 1.8, p.y);
        float y = p.y / 1.9; w -= uLean.x * max(p.y, 0.0) * max(p.y, 0.0) * 0.6;
        float r = 0.42 * pow(max(1.0 - y, 0.0), 0.75) * smoothstep(-0.18, 0.22, y);
        float d = abs(p.x + w) / max(r, 1e-3);
        float body = (y > -0.18 && y < 1.0) ? smoothstep(1.0, 0.2, d) : 0.0;
        vec3 c = mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.82, 0.5), smoothstep(0.75, 0.05, d) * smoothstep(1.0, 0.1, y)) * body * 3.2;
        c = mix(c, vec3(0.25, 0.45, 1.0) * body * 0.7, smoothstep(0.16, -0.1, y) * 0.8);
        float g = exp(-dot(vP, vP) * 1.6);
        c += vec3(1.0, 0.42, 0.12) * g * 0.16;
        gl_FragColor = vec4(c * uK, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), mat);
  mesh.layers.set(LAYER_FX); mesh.frustumCulled = false; mesh.renderOrder = 50;

  // which way a site looks: a house out of its front, anything else toward its water
  const WHOLE = { bridge: [27, 22, 18, 15], stage: [24, 28, 20, 17], pagoda: [58, 50, 44] }; // how far the eye may stand from it
  function facing(S, n) {
    if (S.rec && S.kind !== 'bridge') return [Math.sin(S.rec.yaw), Math.cos(S.rec.yaw)];
    if (S.kind === 'bridge') { const c = nearestCanal(S.x, S.z, { d: 0 }, null, 30), k = Math.sin(rig.yaw) * c.tx + Math.cos(rig.yaw) * c.tz > 0 ? 1 : -1; return [c.tx * k, c.tz * k]; }
    const c = nearestCanal(n.x, n.z, { d: 0 }, null, 30);
    if (!c.canal) return [Math.sin(rig.yaw), Math.cos(rig.yaw)];
    const x = c.px - n.x, z = c.pz - n.z, l = Math.hypot(x, z) || 1;
    return [x / l, z / l];
  }
  // The eye for carrying the light: low over the water, looking at the fronts and along the way the light is going.
  // It rides on a line along the front (through n, facing f, travelling along t): the hand ahead of it pulls it on, as
  // fast as the hand is far ahead, and a hand that rests lets it rest. The way it travels is chosen once, by where the
  // dark lamps are, and turns round only when the hand insists, so the view never swings back and forth in a stroke
  const eye = { on: false, n: null, f: [0, 1], t: [0, 0], yaw: 0, dist: 27, v: 0, back: 0, peek: null };
  const PREF = 0.7;
  const FIRST = { way: [-0.97, -0.2], wide: { x: -14, z: -3.5, yaw: 1.4, dist: 43, pitch: -0.05 }, tall: { x: -4, z: -9, yaw: 1.28, dist: 35, pitch: -0.05 } };
  let last = null; // the lamp the hand lit last
  // A new house: look for its best view; along the same one the eye only rides on. But never in the middle of a stroke
  // that can be seen well from where the eye is: a hand that brushed the bridge and the house by its foot in turn had the
  // view swing from one to the other and back. The next house of the same row is ridden on to; anything else waits
  // (owed) until the hand is lifted, or its lamp is about to leave the frame
  let owed = null;
  const plain = (n) => n.sx > innerWidth * 0.1 && n.sx < innerWidth * 0.9 && n.sy > innerHeight * 0.1 && n.sy < innerHeight * 0.86;
  const took = (n) => {
    if (api.still) { last = n; return; }
    if (!last || !eye.on || !eye.n) { owed = null; aim(n.site, n); }
    else if (n.site === eye.n.site) { owed = null; if (!n.post) eye.n = n; }
    else if (!hand.down || !plain(n)) { owed = null; aim(n.site, n); }
    else {
      const f = WHOLE[n.site.kind] || WHOLE[eye.n.site.kind] ? null : facing(n.site, n);
      if (f && f[0] * eye.f[0] + f[1] * eye.f[1] > 0.93) { owed = null; if (!n.post) eye.n = n; } else owed = n;
    }
    last = n;
  };
  // does anything stand between an eye at (ex, ey, ez) and p: a house, a tree's crown?
  const crossesHouse = (ex, ey, ez, p, skip, onto = false) => {
    for (const b of town.buildings) {
      if (!b.fp || b.type === 'bridge' || b === skip) continue;
      if (Math.hypot(b.x - p.x, b.z - p.z) > 60) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), hy = (b.top ?? b.y + 6) - 1;
      let t0 = 0, t1 = 0.97;
      const ox = ex - b.x, oz = ez - b.z, dx = p.x - ex, dz = p.z - ez;
      for (const [q, d, h] of [[ox * c - oz * s, dx * c - dz * s, b.fp.hx + 0.4], [ox * s + oz * c, dx * s + dz * c, b.fp.hz + 0.4]]) {
        if (Math.abs(d) < 1e-9) { if (Math.abs(q) > h) t0 = 2; continue; }
        const a = (-h - q) / d, e = (h - q) / d;
        t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
      }
      // (onto: a line that comes down on the roof from above counts as well)
      if (t0 <= t1 && ey + (p.y - ey) * (onto ? t1 : t0) < hy) return true;
    }
    return false;
  };
  // a bridge between them: through the arch one sees, through the stone and the balustrade over it one does not
  const crossesBridge = (ex, ey, ez, p, skip) => town.buildings.some((b) => {
    if (b.type !== 'bridge' || b === skip || !b.fp || Math.hypot(b.x - p.x, b.z - p.z) > 60) return false;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), long = b.fp.hz >= b.fp.hx, W = long ? b.fp.hx : b.fp.hz, L = long ? b.fp.hz : b.fp.hx;
    const ox = ex - b.x, oz = ez - b.z, qx = p.x - b.x, qz = p.z - b.z;
    const A = [ox * c - oz * s, ox * s + oz * c], B = [qx * c - qz * s, qx * s + qz * c], i = long ? 0 : 1;
    const top = (b.top ?? 6) - 1, R = Math.min(L * 0.5, top - 1);
    // where the line passes over the near and the far side of the deck
    return [-W, W].some((w) => {
      const d = B[i] - A[i], t = Math.abs(d) < 1e-6 ? -1 : (w - A[i]) / d;
      if (t < 0.02 || t > 0.97) return false;
      const u = Math.abs(A[1 - i] + (B[1 - i] - A[1 - i]) * t), y = ey + (p.y - ey) * t;
      return u < L && y < Math.max(1.2, top * (1 - (u / L) ** 2) + 1.2) && !(u < R && y < Math.sqrt(R * R - u * u) - 0.3);
    });
  });
  const crossesCrown = (ex, ey, ez, p, list) => list.some((t) => {
    const dx = p.x - ex, dz = p.z - ez, L2 = dx * dx + dz * dz, q = ((t.x - ex) * dx + (t.z - ez) * dz) / L2;
    if (q < -0.05 || q > 0.94) return false;
    return Math.hypot(ex + dx * q - t.x, ez + dz * q - t.z) < t.r * 0.85 && ey + (p.y - ey) * q < (t.y ?? 0) + (t.e?.v?.height ?? 6) * t.scale;
  });
  // how much stands between an eye and a place (x, z) about as wide as r: houses, bridges, crowns, and a crown the eye
  // itself would be in. 0 is a clear view
  function veil(e, x, z, r = 3, skip = null) {
    const crowns = (getTrees()?.list ?? []).filter((t) => !t.gone && Math.hypot(t.x - x, t.z - z) < 70);
    const dx = z - e.z, dz = e.x - x, l = Math.hypot(dx, dz) || 1, y = Math.max(heightAt(x, z), 0) + 2;
    let c = 0;
    for (const u of [-r, 0, r]) {
      const p = { x: x + (dx / l) * u, y, z: z + (dz / l) * u };
      c += (crossesHouse(e.x, e.y, e.z, p, skip) ? 1 : 0) + (crossesBridge(e.x, e.y, e.z, p, skip) ? 0.7 : 0) + (crossesCrown(e.x, e.y, e.z, p, crowns) ? 0.7 : 0);
    }
    for (const t of crowns) if (Math.hypot(t.x - e.x, t.z - e.z) < t.r + 3 && e.y < (t.y ?? 0) + (t.e?.v?.height ?? 6) * t.scale + 1) c += 1.5;
    return c;
  }
  // a wall close before the lens on one side or both: how much of the frame it takes. (The place looked at may be in
  // plain view and half the picture still be the back of the next house)
  function wall(e, yaw, skip = null) {
    let c = 0;
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    for (const [a, w] of [[0.3, 1.1], [0.62, 0.8], [0.9, 0.45]]) for (const g of [-1, 1]) {
      const q = yaw + Math.PI + a * g * half, p = { x: e.x + Math.sin(q) * 11, y: e.y - 0.8, z: e.z + Math.cos(q) * 11 };
      if (crossesHouse(e.x, e.y, e.z, p, skip)) c += w;
    }
    return c;
  }
  // the lower half of a tall frame: a roof under the eye fills it from side to side, where a wide one shows only a rim.
  // How much of it is somebody's roof (at: the place looked at)
  const onWalk = (e, p) => town.buildings.some((b) => {
    if (!b.spec?.corridor || !b.fp || Math.hypot(b.x - e.x, b.z - e.z) > 60) return false;
    // (the covered walk before a house is outside its footprint: 4 m deep, its tiles some 3.3 m up)
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ox = e.x - b.x, oz = e.z - b.z, dx = p.x - e.x, dz = p.z - e.z;
    let t0 = 0, t1 = 1;
    for (const [q, d, lo, hi] of [[ox * c - oz * s, dx * c - dz * s, -b.fp.hx - 0.5, b.fp.hx + 0.5], [ox * s + oz * c, dx * s + dz * c, b.fp.hz, b.fp.hz + 4]]) {
      if (Math.abs(d) < 1e-9) { if (q < lo || q > hi) return false; continue; }
      const a = (lo - q) / d, f = (hi - q) / d;
      t0 = Math.max(t0, Math.min(a, f)); t1 = Math.min(t1, Math.max(a, f));
    }
    return t0 <= t1 && e.y + (p.y - e.y) * t1 < (b.y ?? 0) + 3.3;
  });
  function underfoot(e, at) {
    if (camera.aspect >= 1) return 0;
    const dx = at.x - e.x, dz = at.z - e.z, l = Math.hypot(dx, dz) || 1, down = Math.atan2(e.y - at.y, l);
    const v = Math.tan((camera.fov * Math.PI) / 360), h = v * camera.aspect, yaw = Math.atan2(dx, dz);
    let c = 0;
    for (const [u, w, k] of [[-0.7, 0.4, 0.5], [0.7, 0.4, 0.5], [-0.7, 0.78, 0.4], [0, 0.78, 0.7], [0.7, 0.78, 0.4]]) {
      const a = down + Math.atan(w * v), q = yaw - Math.atan(u * h), far = Math.min(45, (e.y - 1) / Math.max(Math.tan(a), 0.02));
      const p = { x: e.x + Math.sin(q) * far, y: e.y - far * Math.tan(a), z: e.z + Math.cos(q) * far };
      if (onWalk(e, p) || crossesHouse(e.x, e.y, e.z, p, null, true)) c += k;
    }
    return c;
  }
  // a street lamp's post right before the lens
  const postsBy = (x, z, but = null) => { const L = []; for (const Q of sites.values()) for (const q of Q.nodes) if (q.post && q !== but && Math.hypot(q.x - x, q.z - z) < 45) L.push(q); return L; };
  const inFace = (posts, ex, ey, ez, yaw) => {
    let c = 0;
    for (const p of posts) { const dx = p.x - ex, dz = p.z - ez, u = -(dx * Math.sin(yaw) + dz * Math.cos(yaw)), v = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)); if (u > -0.5 && u < 9 && v < 1 + u * 0.55 && Math.abs(p.y - ey) < 3 + u * 0.4) c += 1.5 * (1 - u / 12); }
    return c;
  };
  function aim(S, n, way = null, free = false, near = 1) {
    const f = facing(S, n);
    let tx = f[1], tz = -f[0];
    if (way) { if (tx * way[0] + tz * way[1] < 0) { tx = -tx; tz = -tz; } }
    else if (eye.t[0] || eye.t[1]) { if (tx * eye.t[0] + tz * eye.t[1] < 0) { tx = -tx; tz = -tz; } }
    else {
      // toward the side with more dark lamps the light can run to
      let w = 0;
      for (const Q of sites.values()) if (!Q.lit) { const u = (Q.x - n.x) * tx + (Q.z - n.z) * tz, d = Math.hypot(Q.x - n.x, Q.z - n.z); if (d > 3 && d < 45) w += Math.sign(u) * Q.nodes.length / (d + 8); }
      if (w < 0) { tx = -tx; tz = -tz; }
    }
    const crowns = (getTrees()?.list ?? []).filter((t) => !t.gone && Math.hypot(t.x - n.x, t.z - n.z) < 45);
    const posts = postsBy(n.x, n.z, n);
    const far = innerWidth < innerHeight ? 1.25 : 1;
    // what stands by itself with lamps all round it is seen whole, as a bridge is
    const bridge = WHOLE[S.kind] != null;
    const tx0 = tx, tz0 = tz;
    let best = Infinity, way1 = 1;
    // a stroke keeps the way it is going; a first look may be taken from either side
    for (const g of free && !bridge ? [1, -1] : [1]) {
    tx = tx0 * g; tz = tz0 * g;
    const gx = bridge ? S.x : n.x + f[0] * 2.5 + tx * 3, gz = bridge ? S.z : n.z + f[1] * 2.5 + tz * 3;
    const see = [-3, 0, 4, 9].map((u) => ({ x: n.x + tx * u + f[0] * 0.4, y: n.y, z: n.z + tz * u + f[1] * 0.4 }));
    // the whole front, at the height of its doors: what the light is brought to
    const own = S.nodes.filter((q) => !q.post).map((q) => (q.x - n.x) * tx0 + (q.z - n.z) * tz0), o0 = Math.min(0, ...own), o1 = Math.max(0, ...own);
    const door = bridge ? [] : [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => ({ x: n.x + tx0 * (o0 + (o1 - o0) * k), y: n.y - 1.4, z: n.z + tz0 * (o0 + (o1 - o0) * k) }));
    for (const A of S.kind !== 'bridge' && bridge ? [0.25, 0, -0.25, 0.5, -0.5, 0.8, -0.8, 1.1, -1.1] : bridge ? (camera.aspect < 1 ? [0.25, 0, -0.25, -0.12, 0.12, 0.5, -0.5] : [0.25, 0, -0.25, 0.5, -0.5]) : [0.7, 0.55, 0.85, 0.4, 1.0, 1.12, 1.25, 0.1, -0.3, -0.6]) for (const D of WHOLE[S.kind] ?? [27, 22, 18, 15, 34, 42]) {
      const vx = f[0] * Math.cos(A) - tx * Math.sin(A), vz = f[1] * Math.cos(A) - tz * Math.sin(A), d = D * far;
      const yaw = Math.atan2(vx, vz), { x: ex, y: ey, z: ez, strain } = rig.stand(gx, gz, yaw, d), turn = Math.abs(Math.atan2(Math.sin(yaw - rig.yawGoal), Math.cos(yaw - rig.yawGoal)));
      let cost = Math.abs(A - (bridge ? 0.25 : PREF)) * 1.1 + Math.abs((WHOLE[S.kind]?.[0] ?? 27) - D) * 0.05 + turn * 0.22 + strain + wall({ x: ex, y: ey, z: ez }, yaw, S.rec) * 0.8;
      // the near half of the view is water, not the paving of the bank behind the eye
      for (const q of [0, 0.18, 0.36]) cost += heightAt(ex + (gx - ex) * q, ez + (gz - ez) * q) > 0.3 ? 0.45 : 0;
      for (const q of see) cost += (crossesHouse(ex, ey, ez, q, S.rec) ? 1.1 : 0) + (crossesBridge(ex, ey, ez, q, S.rec) ? 0.9 : 0) + (crossesCrown(ex, ey, ez, q, crowns) ? 0.35 : 0);
      for (const q of door) cost += crossesCrown(ex, ey, ez, q, crowns) ? 0.55 : 0;
      for (const b of town.buildings) if (b.type === 'bridge' && b !== S.rec && Math.hypot(b.x - ex, b.z - ez) < b.fp.hx + 3 && ey < (b.top ?? 5) + 1.5) cost += 2.5;
      for (const t of crowns) if (Math.hypot(t.x - ex, t.z - ez) < t.r + 2 && ey < (t.y ?? 0) + (t.e?.v?.height ?? 6) * t.scale + 1) cost += 2;
      cost += inFace(posts, ex, ey, ez, yaw) + underfoot({ x: ex, y: ey, z: ez }, { x: gx, y: 1.5, z: gz });
      if (g < 0) cost += 0.25;
      // a first look goes the way the front lies, so the shop fills the view and not what is next to it
      if (free && door.length) cost += Math.abs(((o0 + o1) / 2) * g - 3) * 0.12;
      if (cost < best) { best = cost; eye.yaw = yaw; eye.dist = d; way1 = g; }
    }
    }
    tx = tx0 * way1; tz = tz0 * way1;
    eye.cost = best; eye.dist *= near;
    eye.n = n; eye.f = f; eye.t = [tx, tz]; eye.on = true;
    eye.peek = bridge ? null : eye.peek?.S === S ? eye.peek : peek(S, n.x + f[0] * 2.5 + tx * 3, n.z + f[1] * 2.5 + tz * 3, eye.yaw, eye.dist);
    if (eye.peek) { eye.yaw = eye.peek.yaw; eye.dist = eye.peek.dist; }
  }
  // where the pointer's line meets the plane of the fronts: how far along it (from the world's origin), how high
  const _at = { u: 0, y: 0 };
  function onFront() {
    const n = eye.n, [fx, fz] = eye.f, [tx, tz] = eye.t, o = camera.position;
    _v.set((hand.x / innerWidth) * 2 - 1, 1 - (hand.y / innerHeight) * 2, 0.5).unproject(camera).sub(o).normalize();
    const den = _v.x * fx + _v.z * fz, k = Math.min(den < -0.02 ? ((n.x - o.x) * fx + (n.z - o.z) * fz) / den : 60, 60);
    _at.u = (o.x + _v.x * k) * tx + (o.z + _v.z * k) * tz;
    _at.y = o.y + _v.y * k;
    return _at;
  }
  // The flame runs along the eaves after the hand: a stroke need not trace the lamps one by one. Between the lamp lit
  // last and the hand, the next along the row catches every tenth of a second, until a gap stops it
  let ran = 0, part = 0, dead = 0;
  function run() {
    if (!last || !eye.on || now() - ran < 0.1) return;
    const [fx, fz] = eye.f, [tx, tz] = eye.t, h = onFront(), u0 = last.x * tx + last.z * tz, s = Math.sign(h.u - u0);
    if (Math.abs(h.u - u0) < 0.6) return;
    // (what may take the light at all is spread()'s: within reach of a burning house, never over open water)
    let best = null, bd = Infinity;
    for (const S of sites.values()) if (S.ready || S.lit) for (const n of S.nodes) {
      if (n.lit || n.ember || !n.on) continue;
      const u = (n.x * tx + n.z * tz - u0) * s;
      if (u < -0.6 || u > Math.abs(h.u - u0) + 0.8 || Math.abs((n.x - last.x) * fx + (n.z - last.z) * fz) > 5 || Math.abs(h.y - n.y) > 7) continue;
      // the row at the hand's height first: the lanterns upstairs follow by themselves
      const d = u + Math.abs(n.y - h.y) * 0.8 + (n.post ? 2 : 0);
      if (d < bd) { bd = d; best = n; }
    }
    if (best && light(best)) { ran = caught = now(); took(best); }
  }
  // is there still a lamp of this row to carry the light to that way?
  const more = (s) => {
    const [tx, tz] = eye.t, [fx, fz] = eye.f, q = eye.n;
    for (const S of sites.values()) if (S.ready || S.lit) for (const n of S.nodes) if (!n.lit && !n.post) {
      const u = ((n.x - rig.goal.x) * tx + (n.z - rig.goal.z) * tz) * s;
      if (u > -2 && u < 40 && Math.abs((n.x - q.x) * fx + (n.z - q.z) * fz) < 6) return true;
    }
    return false;
  };
  // the point the eye rides on stays out of the houses
  const inHouse = (x, z) => town.buildings.some((b) => {
    if (!b.fp || b.type === 'bridge') return false;
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    return Math.abs(dx * c - dz * s) < b.fp.hx + 0.8 && Math.abs(dx * s + dz * c) < b.fp.hz + 0.8;
  });
  // A finger that strokes again soon after a stroke goes on with the light, wherever on the picture it comes down: the
  // dark lamp nearest to it takes it; and among the first few houses always, while the stroke is being learnt. (Taken for a drag of the view, the second stroke of a first game left the player
  // looking at a cabbage field.) A mouse sees its flame before it presses, and keeps to what is under it
  let strokeAt = -9;
  const dark = (q) => !q.lit && (q.site.ready || q.site.lit);
  const learning = () => { let k = 0; for (const S of sites.values()) if (S.lit && ++k > 6) return false; return true; };
  const reach = (touch) => (touch && (now() - strokeAt < 4 || learning()) ? Math.max(110, Math.min(innerWidth, innerHeight) * 0.4) : 110);
  // no house burns yet, and one may
  const untouched = () => { let ready = false; for (const S of sites.values()) { if (S.lit) return false; ready ||= S.ready; } return ready; };
  let seek = 0;
  let wonAt = -9, turnAt = null, seekAt = null; // when a house last took the light; the turn that follows a stroke
  const clearTurn = () => { for (const q of [turnAt, seekAt]) { const i = queue.indexOf(q); if (i >= 0) queue.splice(i, 1); } turnAt = seekAt = null; };
  let lookT = 0; // until when the crowns part for a place someone asked the eye to look at
  let lost = 0; // since when, before the first lamp, the eye has been left where no lamp that can be lit is in sight
  // the stroke is over: if nothing the light could go on to is in sight, the eye turns to where it is
  function onward() {
    if (api.still || !hand.on || hand.down || rig.drag) return false;
    return next(true);
  }
  // is a lamp the light can go on to in plain sight? If not, and turn is asked for, the eye turns to the nearest
  function next(turn) {
    project();
    const w = innerWidth, h = innerHeight, o = camera.position;
    const crowns = (getTrees()?.list ?? []).filter((t) => !t.gone && Math.hypot(t.x - o.x, t.z - o.z) < 60);
    let best = null, bd = Infinity;
    for (const S of sites.values()) if (S.ready) for (const n of S.nodes) {
      if (n.post) continue;
      if (n.on && n.sx > w * 0.08 && n.sx < w * 0.92 && n.sy > h * 0.16 && n.sy < h * 0.85 && Math.hypot(n.x - o.x, n.z - o.z) < 38 && !hidden(n) && !crossesCrown(o.x, o.y, o.z, n, crowns)) return true;
      const d = Math.hypot(n.x - rig.goal.x, n.z - rig.goal.z);
      if (d < bd) { bd = d; best = n; }
    }
    if (turn && best && bd < 60) { last = null; aim(best.site, best, null, true); return true; }
    return false;
  }
  function follow(dt) {
    if (!eye.on || api.still) { owed = null; return; }
    if (owed && (!hand.down || !plain(owed))) { const q = owed; owed = null; aim(q.site, q); }
    const n = eye.n, [fx, fz] = eye.f, [tx, tz] = eye.t;
    if (eye.peek) {
      const q = eye.peek, k = 1 - Math.exp(-dt * 2.2);
      rig.goal.x += (q.x - rig.goal.x) * k; rig.goal.z += (q.z - rig.goal.z) * k; rig.clampGoal();
      rig.yawGoal += Math.atan2(Math.sin(q.yaw - rig.yawGoal), Math.cos(q.yaw - rig.yawGoal)) * (1 - Math.exp(-dt * 1.7));
      rig.distGoal += (q.dist - rig.distGoal) * k; rig.pitchBiasGoal += (q.tilt - rig.pitchBiasGoal) * k;
      if (!hand.down && Math.hypot(q.x - rig.goal.x, q.z - rig.goal.z) < 0.3 && Math.abs(Math.atan2(Math.sin(q.yaw - rig.yaw), Math.cos(q.yaw - rig.yaw))) < 0.02) eye.on = false;
      return;
    }
    let want = 0;
    // a bridge is seen whole: the eye keeps to its middle
    if (WHOLE[n.site.kind]) want = THREE.MathUtils.clamp(((n.site.x - rig.goal.x) * tx + (n.site.z - rig.goal.z) * tz) * 1.4, -9, 9);
    else if (hand.down && !last && untouched()) want = 0;
    else if (hand.down) {
      let u = onFront().u - (rig.target.x * tx + rig.target.z * tz);
      const s = Math.sign(u);
      // never far past the last lamp that caught: the eye goes with the light, not ahead of it
      if (last) { const led = ((rig.goal.x - last.x) * tx + (rig.goal.z - last.z) * tz) * s; u *= THREE.MathUtils.clamp((11 - led) / 5, 0, 1); }
      // the eye likes the hand a little ahead of the middle; past that the pull grows
      const pull = u > 0 ? Math.max(0, u - 3) : Math.min(0, u + 3);
      if (pull && more(s)) want = THREE.MathUtils.clamp(pull * 1.15, -11, 11);
      // the hand insists on the other way, and this way has nothing left to light: the eye turns round
      eye.back = want < -4 && !more(1) ? eye.back + dt : Math.max(0, eye.back - dt * 2);
      if (eye.back > 0.7) { eye.back = 0; aim(n.site, n, [-tx, -tz]); return; }
    } else {
      // at rest, the eye settles where the last lamp caught
      // (and a little past it when the row goes on, so the next dark lamp is what the middle of the view holds)
      const u = (n.x - rig.goal.x) * tx + (n.z - rig.goal.z) * tz + Math.min(now() - wonAt < 4.4 ? -1 : !WHOLE[n.site.kind] && more(1) ? 8 : 3, Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * rig.dist * 0.45);
      want = THREE.MathUtils.clamp(u * 1.4, -9, 9);
    }
    eye.v += (want - eye.v) * (1 - Math.exp(-dt * 5));
    const k = 1 - Math.exp(-dt * 2.2), off = (n.x - rig.goal.x) * fx + (n.z - rig.goal.z) * fz + 2.5;
    const gx = rig.goal.x + tx * eye.v * dt + fx * off * k, gz = rig.goal.z + tz * eye.v * dt + fz * off * k;
    // it stops short of riding into a house, or to where one (the water stage) would stand before the lens
    const shut = (x, z) => {
      if (inHouse(x, z)) return true;
      const e = rig.stand(x, z, eye.yaw, rig.dist);
      return crossesHouse(e.x, e.y, e.z, _q.set(x, 1.5, z), n.site.rec);
    };
    const now0 = shut(rig.goal.x, rig.goal.z);
    if (!now0 && shut(gx, gz)) eye.v = 0;
    else { rig.goal.x = gx; rig.goal.z = gz; }
    // behind something and staying there while the hand is down: look for another view of the same lamps
    eye.shut = now0 && Math.abs(want) < 1 ? (eye.shut || 0) + dt : 0;
    if (eye.shut > 0.8) { eye.shut = -3; aim(n.site, n, null, true); }
    rig.clampGoal();
    rig.yawGoal += Math.atan2(Math.sin(eye.yaw - rig.yawGoal), Math.cos(eye.yaw - rig.yawGoal)) * (1 - Math.exp(-dt * 1.7));
    rig.distGoal += (eye.dist - rig.distGoal) * k;
    rig.pitchBiasGoal *= 1 - k;
    if (!hand.down && Math.abs(eye.v) < 0.1 && Math.abs(off) < 0.3 && Math.abs(Math.atan2(Math.sin(eye.yaw - rig.yaw), Math.cos(eye.yaw - rig.yaw))) < 0.02) { eye.on = false; eye.rest = [rig.goal.x, rig.goal.z, rig.yawGoal, rig.distGoal]; }
  }
  // does the line of sight (from a, along d, in the bridge's own frame, heights from the water) meet its stone? The arch is open
  const arcs = new WeakMap();
  const inBridge = (b, a, d, own) => {
    let L = arcs.get(b.spec);
    if (!L) arcs.set(b.spec, (L = bridgeLayout(b.spec)));
    if (Math.abs(d[0]) < 1e-6) return false;
    for (const x of [-b.fp.hx * 0.8, 0, b.fp.hx * 0.8]) {
      if (own && x * (a[0] + d[0]) > 0) continue; // (a lamp on its own rail: the far one is behind the deck's hump)
      const t = (x - a[0]) / d[0];
      if (t <= 0 || t > 0.985) continue;
      const z = a[2] + d[2] * t, y = a[1] + d[1] * t;
      if (Math.abs(z) > L.reach || y > deckAt(L, z) + (own ? 0.05 : 0.35)) continue;
      if (L.flat ? Math.abs(z) < L.zt && y < L.crownY - 0.55 : Math.hypot(z, y - L.cy) < L.R) continue;
      return true;
    }
    return false;
  };
  // does the segment from p along d enter this box before it gets there?
  const inBox = (p, d, X, y0, y1, Z) => {
    let t0 = 0, t1 = 0.985;
    for (let i = 0; i < 3; i++) {
      const mn = i === 0 ? X[0] : i === 1 ? y0 : Z[0], mx = i === 0 ? X[1] : i === 1 ? y1 : Z[1];
      if (Math.abs(d[i]) < 1e-9) { if (p[i] < mn || p[i] > mx) return false; continue; }
      const a = (mn - p[i]) / d[i], e = (mx - p[i]) / d[i];
      t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
    }
    return t0 <= t1;
  };
  // behind a house or a bridge from here? (a lantern under the eaves hangs inside its house's outline: the wall is behind it)
  const hidden = (n) => covered(camera.position, n);
  const covered = (o, n) => {
    const dx = n.x - o.x, dy = n.y - o.y, dz = n.z - o.z;
    for (const b of town.buildings) {
      if (!b.fp) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ox = o.x - b.x, oz = o.z - b.z;
      const lo = [ox * c - oz * s, o.y - b.y, ox * s + oz * c], ld = [dx * c - dz * s, dy, dx * s + dz * c];
      if (b.type === 'bridge') { if (inBridge(b, [lo[0], o.y, lo[2]], ld, n.site?.id === b.id)) return true; continue; }
      const slim = b.type === 'pagoda' ? 0.52 : 1; // (its outline is that of its eaves)
      const hx = (b.fp.hx - 0.3) * slim, hz = (b.fp.hz - 0.4) * slim, hy = Math.max(b.top - b.y - 1.5, 1), open = TYPES[b.type].open;
      const px = lo[0] + ld[0], pz = lo[2] + ld[2], X = [-hx, hx], Z = [-hz, b.type === 'stage' ? 0 : hz]; // (a stage is open in front)
      const inside = Math.abs(px) < hx && Math.abs(pz) < hz;
      if (inside) {
        if (hz - Math.abs(pz) < (pz > 0 ? 3 : 1.2)) { if (pz > 0) Z[1] = Math.min(Z[1], pz - 0.15); else Z[0] = pz + 0.15; }
        else if (hx - Math.abs(px) < 1.2) { if (px > 0) X[1] = px - 0.15; else X[0] = px + 0.15; }
      }
      if (inBox(lo, ld, X, open ? hy * 0.55 : -0.3, hy, Z)) return true;
      // over a lamp inside the outline, the storey or the eaves above it; over the lamps of a covered walk, its roof
      if (inside && b.type === 'house' && inBox(lo, ld, [-hx, hx], lo[1] + ld[1] + 0.9, hy, [-hz, hz])) return true;
      if (b.spec?.corridor && inBox(lo, ld, [-hx, hx], 2.75, 3.5, [hz, b.fp.hz + 3.7])) return true;
    }
    return false;
  };

  const project = () => {
    const w = innerWidth, h = innerHeight;
    for (const S of sites.values()) for (const n of S.nodes) {
      _v.set(n.x, n.y, n.z).project(camera);
      n.on = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && !hidden(n);
      n.sx = ((_v.x + 1) / 2) * w; n.sy = ((1 - _v.y) / 2) * h; n.sz = _v.z;
    }
  };
  // A house shut in behind others (the player may build one there) shows none of its lamps from the place aim() finds in
  // front of it. Then the eye goes to wherever most of them are seen, over the roofs in front or from the back, and
  // stays there while they are lit: { x, z, yaw, dist, tilt }, or null when the front serves
  let late = null; // a place the eye was sent to: once it is there, are its lamps really seen?
  function peek(S, x0, z0, yaw0, d0, sure = false) {
    const all = S.nodes.filter((q) => !q.post), dark = all.filter((q) => !q.lit), own = dark.length ? dark : all;
    // (seen from a step to either side as well: the eye never stops quite where it was sent)
    const at = (x, z, yaw, d, tilt) => {
      const e = rig.stand(x, z, yaw, d, tilt), k = e.strain, sx = Math.cos(yaw) * 1.6, sz = -Math.sin(yaw) * 1.6, O = [0, 1, -1].map((u) => ({ x: e.x + sx * u, y: e.y, z: e.z + sz * u }));
      return [own.reduce((c, q) => c + (O.some((o) => covered(o, q)) ? 0 : 1), 0), k];
    };
    if (!own.length || (!sure && at(x0, z0, yaw0, d0, 0)[0])) return null;
    let best = 0, to = null;
    for (let i = 0; i < 16; i++) for (const dist of [24, 32, 42]) for (const tilt of [0, 0.2, 0.4]) {
      const yaw = rig.yaw + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8, [n, strain] = at(S.x, S.z, yaw, dist, tilt);
      const v = n ? 1.5 + Math.min(n, 4) * 0.5 - strain * 0.3 - tilt - dist * 0.012 - Math.ceil(i / 2) * 0.05 : 0;
      if (v > best) { best = v; to = { S, x: S.x, z: S.z, yaw, dist, tilt }; }
    }
    return to;
  }
  // the lamp nearest a screen point (of those test accepts)
  const nearest = (x, y, R, test) => {
    let best = null, bd = R;
    for (const S of sites.values()) for (const n of S.nodes) { if (!n.on || !test(n)) continue; const d = Math.hypot(n.sx - x, n.sy - y); if (d < bd) { bd = d; best = n; } }
    return best;
  };
  // (the first stroke of all is read very generously: it is how the game is learnt, and a near miss that did nothing
  // looked like a game that did not work)
  const coarse = matchMedia('(pointer: coarse)');
  const touchR = () => (untouched() ? 95 : coarse.matches ? 54 : 44);
  // everything along the pointer's path since last time
  function sweep(x0, y0, x1, y1) {
    const R = touchR(), dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
    const hits = [];
    for (const S of sites.values()) for (const n of S.nodes) {
      if (n.lit || n.ember || !n.on) continue;
      const u = L2 ? Math.max(0, Math.min(1, ((n.sx - x0) * dx + (n.sy - y0) * dy) / L2)) : 0;
      if (Math.hypot(x0 + dx * u - n.sx, y0 + dy * u - n.sy) < R) hits.push([u, n]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    let k = 0;
    // one stroke can carry the light from house to house: each lamp that catches opens the next
    for (const [, n] of hits) if (light(n)) {
      k++;
      caught = now();
      took(n);
    }
    if (!k && hand.down) { const far = hits.find(([, n]) => !n.site.ready && !n.site.lit); if (far) balk(far[1]); }
    return k;
  }

  const api = {
    building: null, // is something being placed, or going up, where the eye is? (main.js)
    through: null, // the player's boat, which the crowns give way to as they do to the lamps (play.js)
    veil, wall, field, mesh, lights, hand, lit,
    get sites() { return sites; },
    on(k, f) { if (!listeners.has(k)) listeners.set(k, new Set()); listeners.get(k).add(f); return () => listeners.get(k).delete(f); },
    isLit: (id) => lit.has(id),
    // the light could reach this site now
    isReady: (id) => !!sites.get(id)?.ready,
    // would the light pass between these two sites / to a building standing at footprint f?
    passes: (a, b) => { const A = sites.get(a), B = sites.get(b); return !!A && !!B && near(A, B); },
    REACH, crosses: crossesWater,
    survey, light,
    habitOf: null, // (site) => 'chase' | 'wind' | null (play/habits.js)
    still: false, // the view is somebody else's (the finale's take): the hand lights, and moves nothing
    // somebody opens a lamp the hand has woken; the wind takes one that no whole house keeps
    bloom(n) { n.site.ready = true; const k = light(n, 'chase'); if (k && !hand.down && hand.on && !api.still) took(n); return k; },
    snuff(n) {
      if (!n.lit) return false;
      n.lit = false; n.ember = false; n.site.done = false;
      for (const e of n.lamps) e.wake = DARK;
      field.disc(n.x, n.z, n.lamps.length > 1 ? 1.5 : 1.0, n.site.ready ? READY : DARK);
      markLampsDirty();
      emit('out', { x: n.x, y: n.y, z: n.z, site: n.site });
      return true;
    },
    // light a whole site from its lamp nearest (x, z): by the boat, by a festival, by a load
    lightSite(id, { x, z, by = 'boat', over: o = 0 } = {}) {
      const S = sites.get(id);
      if (!S || S.lit || !S.built) return false;
      S.ready = true;
      const n = x == null ? S.nodes[0] : [...S.nodes].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      over = o;
      return light(n, by);
    },
    slow(s) { over = s; },
    // the sites with an unlit lamp within r metres of (x, z)
    around: (x, z, r) => [...sites.values()].filter((S) => S.built && !S.lit && S.nodes.some((n) => !n.post && Math.hypot(n.x - x, n.z - z) < r)),
    serialize: () => [...lit],
    // ids: what was lit in the save; null: everything (a town from before the light had to be carried)
    load(ids) { tide = null; lit.clear(); for (const id of ids ?? town.buildings.map((b) => b.id)) lit.add(id); queue.length = 0; survey(); emit('change', {}); },
    reset() { api.load([]); },
    runFrom,
    // take up the flame: the eye goes down to the water where the light can next be carried
    take(on) {
      const was = hand.on;
      hand.on = on;
      if (!on) { hand.down = false; eye.on = false; return; }
      if (was || api.still) return;
      // the first lamp of all is lit in the title's own picture, come a little closer: the row of lanterns running along
      // the covered walk to the bridge, and the evening beyond it. The light goes that way too
      if (!lit.size && untouched()) {
        const v = innerWidth < innerHeight ? FIRST.tall : FIRST.wide;
        last = null; eye.on = false; eye.v = 0; eye.t = [...FIRST.way]; lost = 0;
        rig.goal.set(v.x, rig.goal.y, v.z); rig.distGoal = v.dist; rig.pitchBiasGoal = v.pitch;
        rig.yawGoal = rig.yaw + Math.atan2(Math.sin(v.yaw - rig.yaw), Math.cos(v.yaw - rig.yaw));
        return;
      }
      // a lamp the light can go to is already before the player: the view stays theirs
      if (next(false)) return;
      const S = [...sites.values()].filter((q) => q.ready).sort((a, b) => Math.hypot(a.x - rig.goal.x, a.z - rig.goal.z) - Math.hypot(b.x - rig.goal.x, b.z - rig.goal.z))[0];
      if (S) { last = null; eye.t = [0, 0]; eye.v = 0; aim(S, S.nodes.find((n) => !n.post) ?? S.nodes[0], null, true); }
    },
    // someone asks for a light at one place of these (sites; the nearest to `at` first): the eye goes to where its lamps
    // are seen from, whatever else can be lit on the way there, and once it has come they answer
    show(ids, at = null) {
      const o = at ?? rig.goal, L = (ids ?? []).map((id) => sites.get(id)).filter((S) => S && S.ready && !S.lit).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z));
      if (!hand.on || !L.length) return false;
      const S = L[0], own = S.nodes.filter((n) => !n.post), N = own.length ? own : S.nodes;
      const cx = N.reduce((a, n) => a + n.x, 0) / N.length, cz = N.reduce((a, n) => a + n.z, 0) / N.length;
      const n = [...N].sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
      last = null; eye.t = [0, 0]; eye.v = 0; clearTurn();
      aim(S, n, null, true); late = [S, now() + 2.6];
      U.uCall.value.set(n.x, n.z, 0); callT = now() + 1.9; unseen = false;
      return true;
    },
    // the same for a place no hand can light from where it stands (someone asks for the boat to come by): the eye goes to
    // where its lamps are seen from, once, and the lamps answer
    look(ids, at = null) {
      const o = at ?? rig.goal, S = (ids ?? []).map((id) => sites.get(id)).filter(Boolean).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z))[0];
      if (!S) return false;
      const own = S.nodes.filter((q) => !q.post), n = own[own.length >> 1] ?? S.nodes[0];
      eye.t = [0, 0]; clearTurn(); aim(S, n, null, true);
      const [fx, fz] = eye.f, [tx, tz] = eye.t;
      rig.goal.x = n.x + fx * 2.5 + tx * 3; rig.goal.z = n.z + fz * 2.5 + tz * 3; rig.vel?.set?.(0, 0); rig.clampGoal();
      rig.yawGoal = rig.yaw + Math.atan2(Math.sin(eye.yaw - rig.yaw), Math.cos(eye.yaw - rig.yaw)); rig.distGoal = eye.dist; rig.pitchBiasGoal = 0;
      if (eye.peek) { rig.goal.x = eye.peek.x; rig.goal.z = eye.peek.z; rig.clampGoal(); rig.pitchBiasGoal = eye.peek.tilt; }
      eye.on = false; eye.n = null; U.uCall.value.set(n.x, n.z, 0); callT = now() + 1.9; lookT = now() + 9; late = [S, now() + 2.6];
      return true;
    },
    // where to walk along with somebody at p (their head; h: how tall they are): near enough to know them, from the side
    // nothing stands on. Under a covered walk that is from over the water, square to it: along it the posts, the
    // lanterns and the eaves are all one saw. now: how much stands between them and the eye where it is
    company(p, h = 1.55) {
      const crowns = (getTrees()?.list ?? []).filter((t) => !t.gone && Math.hypot(t.x - p.x, t.z - p.z) < 26), posts = postsBy(p.x, p.z);
      const body = [0.12, 0.5].map((k) => ({ x: p.x, y: p.y - h * k, z: p.z }));
      // the posts and lanterns of the walk they are in, which a slanting look puts before them
      const walk = town.buildings.find((b) => b.spec?.corridor && b.fp && Math.hypot(b.x - p.x, b.z - p.z) < 16 && (() => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = p.x - b.x, dz = p.z - b.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) < b.fp.hx + 0.5 && v > b.fp.hz - 0.3 && v < b.fp.hz + 3.9; })());
      const price = (ex, ey, ez, yaw) => {
        let c = 0;
        for (const q of body) c += (covered({ x: ex, y: ey, z: ez }, q) ? 1.4 : 0) + (crossesBridge(ex, ey, ez, q, null) ? 1 : 0) + (crossesCrown(ex, ey, ez, q, crowns) ? 0.8 : 0);
        for (const t of crowns) if (Math.hypot(t.x - ex, t.z - ez) < t.r + 1.5 && ey < (t.y ?? 0) + (t.e?.v?.height ?? 6) * t.scale + 1) c += 1.5;
        c += inFace(posts, ex, ey, ez, yaw) * 0.6 + wall({ x: ex, y: ey, z: ez }, yaw, null) * 0.5;
        if (walk) c += (1 - Math.cos(yaw - walk.yaw)) * 1.6;
        return c;
      };
      const e = camera.position, now = price(e.x, e.y, e.z, Math.atan2(e.x - p.x, e.z - p.z));
      let best = null;
      for (let i = 0; i < 16; i++) for (const D of [10.5, 13]) {
        const yaw = rig.yaw + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8, { x, y, z, strain } = rig.stand(p.x, p.z, yaw, D);
        const cost = price(x, y, z, yaw) + strain * 1.2 + Math.ceil(i / 2) * 0.09 + (D > 11 ? 0.12 : 0);
        if (!best || cost < best.cost) best = { cost, yaw, dist: D };
      }
      return { ...best, now };
    },
    // a boat at (x, z) lying along (tx, tz), its bank toward (bx, bz): the eye goes over the water to where all of it is seen
    watch(x, z, tx, tz, bx, bz, far = 1) {
      const crowns = (getTrees()?.list ?? []).filter((t) => !t.gone && Math.hypot(t.x - x, t.z - z) < 45);
      const posts = postsBy(x, z), see = [-4.5, -2, 0, 2, 4.5].map((u) => ({ x: x + tx * u, y: 1.1, z: z + tz * u }));
      let best = Infinity, yaw1 = rig.yaw, d1 = 26;
      for (const A of [0.35, -0.35, 0.6, -0.6, 0.1, 0.85, -0.85, 1.1, -1.1, 1.35, -1.35]) for (const D of [24, 20, 30, 16]) {
        const vx = -bx * Math.cos(A) + tx * Math.sin(A), vz = -bz * Math.cos(A) + tz * Math.sin(A), yaw = Math.atan2(vx, vz);
        const { x: ex, y: ey, z: ez, strain } = rig.stand(x, z, yaw, D * far);
        let c = Math.abs(Math.abs(A) - 0.5) * 0.7 + Math.abs(D - 24) * 0.03 + strain + wall({ x: ex, y: ey, z: ez }, yaw, null) * 0.8 + inFace(posts, ex, ey, ez, yaw);
        for (const q of see) c += (crossesHouse(ex, ey, ez, q, null) ? 1 : 0) + (crossesBridge(ex, ey, ez, q, null) ? 1 : 0) + (crossesCrown(ex, ey, ez, q, crowns) ? 0.5 : 0);
        for (const b of town.buildings) if (b.type === 'bridge' && Math.hypot(b.x - ex, b.z - ez) < b.fp.hx + 3 && ey < (b.top ?? 5) + 1.5) c += 2.5;
        for (const t of crowns) if (Math.hypot(t.x - ex, t.z - ez) < t.r + 2 && ey < (t.y ?? 0) + (t.e?.v?.height ?? 6) * t.scale + 1) c += 2;
        if (c < best) { best = c; yaw1 = yaw; d1 = D * far; }
      }
      eye.on = false; eye.n = null; clearTurn(); lookT = now() + 9;
      rig.goal.x = x; rig.goal.z = z; rig.vel?.set?.(0, 0); rig.clampGoal();
      rig.yawGoal = rig.yaw + Math.atan2(Math.sin(yaw1 - rig.yaw), Math.cos(yaw1 - rig.yaw)); rig.distGoal = d1; rig.pitchBiasGoal = 0;
      return best;
    },
    // how many of a house's lamps are in the picture and not behind anything, and how many it has (for the checks)
    seen(id) { project(); const own = sites.get(id)?.nodes.filter((q) => !q.post) ?? []; return [own.filter((q) => q.on && Math.abs(q.sx / innerWidth - 0.5) < 0.5 && Math.abs(q.sy / innerHeight - 0.5) < 0.5).length, own.length]; },
    aim, eye,
    // may a press here begin a stroke, rather than move the view?
    // (before the first house is lit there is nothing else to do with a hand: wherever it presses, it strokes, and the
    // view does not slip away from the one row of lamps that can be lit)
    claim(x, y, touch = false) {
      if (!hand.on) return false;
      if (untouched()) return true;
      project();
      return !!nearest(x, y, 110, (n) => n.lit || n.site.ready || n.site.lit) || !!nearest(x, y, touchR(), () => true) || (touch && !!nearest(x, y, reach(touch), dark));
    },
    press(x, y, touch = false) {
      emit('press', {});
      hand.touch = touch;
      hand.seen = true; hand.down = true; hand.stroke = 0; hand.balk = null; hand.x = hand.px = x; hand.y = hand.py = y; project();
      let k = sweep(x, y, x, y);
      // a press the flame took always lights something: the nearest lamp it can, if none is right under it
      if (!k) { const n = nearest(x, y, reach(touch), dark); if (n && light(n)) { k = 1; caught = now(); took(n); } }
      if (!k) { const n = nearest(x, y, touchR(), (q) => !q.lit); if (n && !n.site.ready && !n.site.lit) balk(n); }
      return k;
    },
    move(x, y) { hand.seen = true; if (hand.down) sweep(hand.x, hand.y, x, y); hand.x = x; hand.y = y; },
    // (a finger lifted off the glass is nowhere: the flame does not hang where it was)
    release() {
      // still nothing lit in this town, and the hand swept past every lamp: the nearest one takes the light all the same
      if (hand.down && !hand.stroke && untouched()) { project(); const n = nearest(hand.x, hand.y, 1e4, (q) => q.site.ready && !q.lit && q.sx > 0 && q.sx < innerWidth && q.sy > 0 && q.sy < innerHeight); if (n && light(n)) { caught = now(); took(n); } }
      if (hand.stroke) strokeAt = now();
      hand.down = false; if (hand.touch) hand.seen = false; if (hand.balk && unseen) { callT = now() + 2.3; unseen = false; } if (hand.stroke || hand.balk) {
      // a house was won in this stroke: its people are coming home, and the eye stays to see them in before it goes on
      const won = now() - wonAt < 2.5; clearTurn(); turnAt = { at: now() + (won ? 4.2 : 1.1), fn: onward }; queue.push(turnAt); seek = won ? 0 : 9; if (won) queue.push(seekAt = { at: now() + 4.4, fn: () => { seek = 6; } });
    } emit('stroke', { n: hand.stroke }); },
    update(dt) {
      const s = town.buildings.length + ':' + LAMPS.reduce((a, e) => a + (e.hide ? 0 : 1), 0) + ':' + town.lamps.length;
      const t = now();
      if (s !== sig) { sig = s; survey(); }
      // a house just finished: its lamps are hung, and it can take the light
      else if (waiting) for (const S of sites.values()) if (!S.built && t >= S.rec.t0 + S.rec.dur) { S.built = true; waiting--; spread(); emit('built', { site: S, rec: S.rec }); }
      U.uWakeP.value.w = t;
      for (let i = 0; i < queue.length; i++) if (queue[i].at <= t) { const q = queue.splice(i--, 1)[0]; q.fn(); }
      lights.length = 0;
      // the crowns in front of the street part while the flame is held
      // (and while a plot is being chosen or a house goes up in the middle of the view: that is what the eye came for)
      const B = api.through, site = !B && !hand.on && (now() < lookT || !!api.building?.());
      part += ((hand.on || B || site ? 1 : 0) - part) * (1 - Math.exp(-dt * 3));
      getTrees()?.part?.(B ?? (eye.n || site ? rig.target : null), part < 0.02 ? 0 : part, B ? 0.55 : 1);
      // after a stroke, once the eye has come to rest, it looks again for a few seconds: a view that moved may have
      // left the next lamp behind a house. The hand on the view ends that
      // (so does the keyboard: what a hand steers, the flame does not pull at)
      const steer = rig.keys.size && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((k) => rig.keys.has(k));
      if (rig.drag || steer) { seek = 0; clearTurn(); }
      if (hand.on && !hand.down && !rig.drag && !eye.on && (seek > 0 || untouched())) { seek -= dt; lost += dt; if (lost > (untouched() ? 2.5 : 0.6)) { lost = 0; if (onward()) seek = 0; } } else lost = 0;
      hand.k += ((hand.on ? 1 : 0) - hand.k) * (1 - Math.exp(-dt * 8));
      const q = t - balkT, ease = (a) => a * a * (3 - 2 * a);
      const wince = q < 1.6 ? 0.6 * ease(Math.min(1, Math.max(0, (q - 0.05) / 0.1))) * Math.exp(-q * 3.4) - 0.22 * Math.exp(-q * q / 0.003) : 0;
      const c = t - callT;
      // (three quick breaths, well short of a burning lamp: one long glow that died away looked like a lamp lit and lost)
      U.uCall.value.z = c > 0 && c < 2.7 ? 0.2 * Math.sin((c / 0.9) * Math.PI) ** 2 : 0;
      mat.uniforms.uK.value = hand.k * (hand.down ? 1.25 : 1) * (1 - wince * 0.8);
      mesh.scale.setScalar(1 - wince);
      flameLight.col.copy(FLAME).multiplyScalar(1 - wince);
      mesh.visible = hand.seen && hand.k > 0.01;
      if (hand.k <= 0.01) return;
      project();
      // the flame hangs at the depth of the lamps round it, else a hand above the ground
      const n = nearest(hand.x, hand.y, 170, () => true);
      _v.set((hand.x / innerWidth) * 2 - 1, 1 - (hand.y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      let d;
      if (n) d = _q.set(n.x, n.y, n.z).sub(camera.position).dot(_v);
      else if (eye.on && _v.x * eye.f[0] + _v.z * eye.f[1] < -0.15) d = Math.min(((eye.n.x - camera.position.x) * eye.f[0] + (eye.n.z - camera.position.z) * eye.f[1]) / (_v.x * eye.f[0] + _v.z * eye.f[1]), 45);
      else { const y = Math.max(heightAt(rig.target.x, rig.target.z), 0) + 2; d = _v.y < -0.02 ? (y - camera.position.y) / _v.y : rig.dist; d = Math.min(d, rig.dist * 1.6); }
      // never under the paving or the water: held over the canal it went in behind the bank at the depth of the lamps
      // beyond it, and left its light on the wall with nothing there to give it
      if (_v.y < -0.02) { const px = camera.position.x + _v.x * d, pz = camera.position.z + _v.z * d; d = Math.min(d, (Math.max(heightAt(px, pz), 0) + 0.9 - camera.position.y) / _v.y); }
      hand.d = hand.d == null ? d : hand.d + (d - hand.d) * (1 - Math.exp(-dt * 12));
      hand.pos.copy(camera.position).addScaledVector(_v, hand.d * 0.97);
      mesh.position.copy(hand.pos);
      const lean = mat.uniforms.uLean.value;
      lean.x += (THREE.MathUtils.clamp((hand.px - hand.x) * 0.02, -0.5, 0.5) - lean.x) * (1 - Math.exp(-dt * 10));
      hand.px += (hand.x - hand.px) * (1 - Math.exp(-dt * 14));
      if (hand.seen) lights.push(flameLight);
      if (hand.down) {
        sweep(hand.x, hand.y, hand.x, hand.y);
        run();
      }
      // built where no eye can look at its lamps (a yard squeezed in behind the houses): the light goes round by itself
      const Z = eye.n?.site;
      const R = eye.rest, still = R && Math.hypot(rig.goal.x - R[0], rig.goal.z - R[1]) < 0.5 && Math.abs(rig.yawGoal - R[2]) < 0.05 && Math.abs(rig.distGoal - R[3]) < 1;
      dead = Z && Z.ready && !Z.lit && !eye.on && still && !hand.down && !rig.drag && !Z.nodes.some((q) => q.on) ? dead + dt : 0;
      if (dead > 1.4) { dead = 0; light(eye.n); }
      if (rig.drag || steer) { eye.on = false; eye.n = null; } // the player takes the view back
      follow(dt);
      if (late && (rig.drag || steer || hand.down || late[0].lit || rig.staged)) late = null;
      else if (late && now() > late[1]) {
        const S = late[0]; late = null; project();
        if (!S.nodes.some((q) => q.on && !q.lit) && eye.peek?.S !== S) {
          const q = peek(S, 0, 0, 0, 0, true);
          if (q) { eye.on = false; eye.peek = q; rig.goal.x = q.x; rig.goal.z = q.z; rig.clampGoal(); rig.yawGoal = rig.yaw + Math.atan2(Math.sin(q.yaw - rig.yaw), Math.cos(q.yaw - rig.yaw)); rig.distGoal = q.dist; rig.pitchBiasGoal = q.tilt; }
        }
      }
    },
  };
  return api;
}
