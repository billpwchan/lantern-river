// The hand in town. What is held (a piece to build, a tree, the flame, a river lantern), where it would go, what a
// click or a tap chooses, and the keys. The rules of what may be built are the game's; this only asks.
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { BU } from '../town/kit/state.js';
import { extendCorridor } from '../town/house/corridors.js';
import { heightAt, nearestCanal } from '../land/site.js';
import { setRipple } from '../land/water.js';

export function createHands({ canvas, camera, rig, pipe, town, trees, ghost, spots, life, play, flame, audio, hud }) {
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let game = null;
  const catalogList = () => game?.catalog() ?? [];
  const byId = (id) => catalogList().find((i) => i.id === id);
  const state = { tool: null, spec: null, yawTurn: 0, hover: null, onBuilding: null, justBuilt: null, lastKey: '', ext: null, moving: null, px: -1, py: -1 };
  // (not with a tree in hand: its crown is what is being looked at)
  flame.building = () => !!(state.tool && !byId(state.tool)?.plant && state.tool !== 'lantern' && state.tool !== 'flame')
    || town.buildings.some((b) => b.id[0] === 'p' && b.t0 > 0 && U.uWakeP.value.w < b.t0 + (b.dur ?? 7) + 5 && Math.hypot(b.x - rig.target.x, b.z - rig.target.z) < 14);
  const newSpec = () => {
    const it = state.tool === 'move' || state.tool === 'flame' ? null : byId(state.tool);
    // plants have no spec of their own
    state.spec = it?.spec ? it.spec(town.seed++ * 31 + 1000) : state.tool === 'move' && state.moving ? { ...state.moving.spec } : it ? {} : null;
    state.lastKey = ''; state.ext = null;
  };
  function nameOf(rec) { const i = game?.inspect?.(rec); if (i) return hud.lang === 'zh' ? i.nameZh : i.nameEn; const it = catalogList().find((c) => (c.type ?? c.id) === rec.type); return it ? (hud.lang === 'zh' ? it.zh : it.en) : ''; }
  // what the card of a building asks for: raise it, change its trade, take it down
  function act(k, rec) {
    if (!game?.[k]) return { ok: false, reason: { zh: '还不能', en: 'Not yet' } };
    const was = nameOf(rec), r = game[k](rec);
    if (r?.ok && k === 'demolish') { hud.select(null); hud.removed(was); }
    return r;
  }

  // ------------------------------------------------------------------ where the piece in hand fits, and "show me"
  let townVer = 0, spotKey = '', spotFocus = null, pinFrom = null; // pinFrom: where the mouse was once the eye had come to a suggested plot
  // Two pads at most: the footprint of the piece in hand, seen through roofs, where it does not fit (red ink) or where
  // another house stands before it (gold; in plain sight the building itself is there and needs no frame), and the spot
  // a goal points at, pulsing. A field of every free spot near the eye overlapped itself and promised places the pointer
  // could not reach.
  function updateSpots(dt) {
    const list = [], ks = [];
    const f = state.hover, show = state.tool && state.tool !== 'lantern' && inTown() && ghost.visible && f?.fp && !byId(state.tool)?.plant, pit = state.tool && inTown() && byId(state.tool)?.plant && !state.justBuilt ? f : null;
    if (show && (!state.hoverOk || [2.4, ghost.top - 0.8].every((h) => blocked(camera.position, f.x, heightAt(f.x, f.z) + h, f.z, false)))) { list.push(f); ks.push(state.hoverOk ? 0 : 2); }
    if (pit?.x != null && state.plantOk) { list.push({ x: pit.x, z: pit.z, yaw: 0, fp: { hx: 0.8, hz: 0.8 } }); ks.push(0); } // the hole a tree goes into
    const focus = spotFocus && spotFocus.tool === state.tool ? spotFocus : null;
    if (focus && inTown() && !(show && Math.hypot(f.x - focus.x, f.z - focus.z) < 1.5)) { list.push(focus); ks.push(1); }
    else if (!focus && state.nearSpot && show && !state.hoverOk) { list.push(state.nearSpot); ks.push(1); }
    const la = state.lanternAt;
    if (la && la.x != null && la.why !== 'far') { list.push({ x: la.x, z: la.z, yaw: 0, fp: { hx: 0.4, hz: 0.4 } }); ks.push(la.ok ? 0 : 2); }
    const k = list.map((q, i) => `${q.x.toFixed(2)},${q.z.toFixed(2)},${(q.yaw ?? 0).toFixed(3)},${ks[i]}`).join('|');
    if (k !== spotKey) { spotKey = k; if (list.length) spots.set(list, ks); else spots.clear(); }
    spots.update(dt, pipe, camera);
  }
  // the ray from an eye to a point, blocked by a building's box on the way?
  const _o = new THREE.Vector3(), _d = new THREE.Vector3();
  function blocked(from, x, y, z, bridges = true) {
    _d.set(x - from.x, y - from.y, z - from.z);
    const len = _d.length(); _d.divideScalar(len);
    for (const b of town.buildings) {
      if (!b.fp || (!bridges && b.type === 'bridge')) continue; // (a bridge is a box here, and mostly air)
      const c = Math.cos(b.yaw), sn = Math.sin(b.yaw), ox = from.x - b.x, oz = from.z - b.z;
      const lo = [ox * c - oz * sn, from.y - b.y, ox * sn + oz * c], ld = [_d.x * c - _d.z * sn, _d.y, _d.x * sn + _d.z * c];
      const hi = [b.fp.hx, Math.max(b.top - b.y, 1), b.fp.hz], mn = [-b.fp.hx, -0.3, -b.fp.hz];
      let t0 = 0, t1 = len - 1;
      for (let i = 0; i < 3 && t0 <= t1; i++) {
        if (Math.abs(ld[i]) < 1e-9) { if (lo[i] < mn[i] || lo[i] > hi[i]) t0 = Infinity; continue; }
        let a = (mn[i] - lo[i]) / ld[i], e = (hi[i] - lo[i]) / ld[i];
        if (a > e) [a, e] = [e, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, e);
      }
      if (t0 <= t1) return true;
    }
    return false;
  }
  // fly the eye to a spot, turning as little as it can so that nothing stands in front of it
  // (looking down a little more than usual, so trees beside the spot do not cover it)
  // front: the way its door looks (either: a bridge, whose length lies that way; it is seen along the canal, up or down), which the eye would rather see
  function flyTo(x, z, dist = 46, bias = 0.22, { front = null, either = false, r = 3, skip = null } = {}) {
    const y = Math.max(heightAt(x, z), 0) + 1.5, d = THREE.MathUtils.clamp(dist, rig.lo ?? 20, 60);
    let best = rig.yawGoal, least = Infinity;
    for (const dy of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.75, -1.75, 2.1, -2.1, 2.45, -2.45, 2.8, -2.8, 3.14]) {
      const yaw = rig.yawGoal + dy, pitch = rig.pitchFor(d) + bias, h = Math.cos(pitch) * d;
      _o.set(x + Math.sin(yaw) * h, y + Math.sin(pitch) * d, z + Math.cos(yaw) * h);
      let off = front == null ? 0 : Math.abs(Math.atan2(Math.sin(yaw - front), Math.cos(yaw - front)));
      if (either) off = Math.abs(off - Math.PI / 2);
      const st = rig.stand(x, z, yaw, d), cost = (blocked(_o, x, y, z) ? 1.5 : 0) + flame.veil(_o, x, z, r, skip) + flame.wall(st, yaw, skip) * 0.6 + st.strain * 0.6 + Math.abs(dy) * 0.22 + Math.max(0, off - 0.7) * 0.9;
      if (cost < least) { least = cost; best = yaw; }
    }
    rig.goal.set(x, rig.goal.y, z);
    rig.yawGoal = best;
    rig.distGoal = d;
    rig.pitchBiasGoal = Math.max(rig.pitchBiasGoal ?? 0, bias);
  }
  function locateGoal() {
    const g = game?.goal;
    if (!g) return hud.openAlbum();
    const S = hud.lang === 'zh' ? 0 : 1, B = hud.text?.beckon;
    if (g.kind === 'net') return hud.beckon('boat', B?.net);
    if (g.kind === 'lantern') { if (state.tool !== 'lantern') setTool('lantern'); return hud.say(B?.lantern, { ms: 3400 }); }
    if (g.kind === 'festival') { const L = play.festivals ?? [], own = L.find((f) => f.id === g.festival), ready = own ? own.ready : L.some((f) => f.ready); return hud.beckon(ready ? 'festival' : 'album', ready ? B?.festReady : B?.festival); }
    if (g.kind === 'upgrade') {
      const type = typeOf(g.piece ?? 'house');
      // the house the wish is about, else the nearest that can be raised
      let best = g.home != null ? town.buildings.find((b) => b.id === g.home) ?? null : null, bd = best ? 0 : Infinity;
      for (const b of town.buildings) {
        if (best && bd === 0) break;
        if (b.type !== type) continue;
        const i = game.inspect?.(b);
        if (!i?.next || i.tier >= (g.tier ?? 9)) continue;
        const d = Math.hypot(b.x - rig.goal.x, b.z - rig.goal.z);
        if (d < bd) { bd = d; best = b; }
      }
      if (!best) return hud.openAlbum();
      setTool(null);
      flyTo(best.x, best.z, 34, 0.12, { front: best.yaw, r: best.fp?.hx ?? 3, skip: best });
      game.select({ kind: 'building', rec: best });
      return hud.beckonRadial?.('upgrade', B?.upgrade);
    }
    const pieces = g.pieces ?? (g.piece ? [g.piece] : ['house']);
    const have = (p) => town.buildings.some((b) => b.type === typeOf(p) && (p !== 'shop' || b.spec?.shop));
    const open = pieces.filter((p) => byId(p) && !byId(p).locked);
    const id = open.find((p) => !have(p)) ?? open[0] ?? pieces[0];
    const it = byId(id);
    if (!it) return hud.openAlbum();
    if (it.locked) return hud.say(S ? it.needEn : it.needZh, { warn: true, ms: 2600 });
    // it is going up at this moment: to be watched, not built a second time
    const rising = town.buildings.find((b) => b.id[0] === 'p' && b.type === typeOf(id) && b.t0 > 0 && U.uWakeP.value.w < b.t0 + b.dur);
    if (rising) { setTool(null); return flyTo(rising.x, rising.z, 34, 0.12, { front: rising.yaw, either: rising.type === 'bridge', r: 3, skip: rising }); }
    setTool(id);
    showNearest(id);
  }
  // the nearest spot in town where the piece in hand fits, flown to and marked until something is built
  function showNearest(id) {
    // a wish that wants the light carried across a gap: only a plot that carries it will do
    const g = game?.goal, link = g?.link && (g.piece ?? 'house') === id ? game.linkSpots?.(id, { to: g.sites, count: 1, spec: state.spec })?.[0] : null;
    const s = link ?? game?.suggestSpot?.(id, { near: { x: rig.goal.x, z: rig.goal.z }, count: 1, spec: state.spec })?.[0];
    if (!s) return hud.flash(hud.lang === 'zh' ? '镇上放不下了' : 'There is no room for it anywhere in town');
    spotFocus = { ...s, tool: id };
    // the piece stands there in outline when the eye arrives, whatever the pointer is over, until the mouse sets off
    state.pin = new THREE.Vector3(s.x, heightAt(s.x, s.z), s.z);
    pinFrom = TOUCH ? null : { t: performance.now() + 1400, x: null, y: null };
    // the plot a family asked for is looked at from the water, where its door will be
    const asked = link && s.yaw != null, look = { front: s.yaw ?? null, either: typeOf(id) === 'bridge', r: s.fp ? Math.min(s.fp.hx, 5) : 2 };
    if (asked) rig.yawGoal += Math.atan2(Math.sin(s.yaw + 0.45 - rig.yawGoal), Math.cos(s.yaw + 0.45 - rig.yawGoal));
    if (asked) flyTo(s.x, s.z, innerWidth < innerHeight ? 42 : 34, 0.12, look); else flyTo(s.x, s.z, 40, 0.16, look);
    // a little above the middle, clear of the open scroll and the line over it
    rig.goal.x += Math.sin(rig.yawGoal) * 3.5; rig.goal.z += Math.cos(rig.yawGoal) * 3.5;
  }
  function setTool(id) {
    const was = state.tool;
    if (was === 'flame' && id && id !== 'flame') state.lent = true; else if (id === 'flame') state.lent = false; // (put down for a piece: main's 'built')
    state.tool = id === 'move' || id === 'lantern' || id === 'flame' || (id && byId(id)) ? id : null;
    // river lanterns are a few hand-spans across: from builder height they were specks, so the eye comes down closer
    // and over the nearest stretch of canal, so the frame is water and not the lane the eye was looking at
    if (state.tool === 'lantern' && was !== 'lantern' && inTown()) {
      const c = nearestCanal(rig.goal.x, rig.goal.z, { d: 0 }, null, 60);
      if (c.canal) {
        rig.goal.set(c.px, rig.goal.y, c.pz);
        // looking along the canal, with the eye over the water and not on the roofs along the bank: of the headings
        // near the canal's line, the one turning least whose eye stands over open water
        const along = Math.atan2(c.tx, c.tz), turn = (a) => Math.abs(Math.atan2(Math.sin(a - rig.yawGoal), Math.cos(a - rig.yawGoal)));
        const d = Math.min(rig.distGoal, 26), p = rig.pitchFor(d), h = Math.cos(p) * d, ey = Math.sin(p) * d;
        // and no tree crown (a willow on the bank) between the eye and the water it looks at
        const crowns = trees.list?.filter((t) => !t.gone && Math.hypot(t.x - c.px, t.z - c.pz) < h + 6) ?? [];
        const screened = (ex, ez) => crowns.some((t) => {
          const vx = c.px - ex, vz = c.pz - ez, L2 = vx * vx + vz * vz, q = ((t.x - ex) * vx + (t.z - ez) * vz) / L2;
          if (q < 0.05 || q > 0.92) return false;
          const lat = Math.hypot(ex + vx * q - t.x, ez + vz * q - t.z), H = (t.e?.v?.height ?? 6) * t.scale;
          return lat < t.r * 0.8 && ey * (1 - q) < (t.y ?? 0) + H;
        });
        let yaw = along, best = Infinity;
        for (const base of [along, along + Math.PI]) for (const o of [0, 0.2, -0.2, 0.4, -0.4]) {
          const a = base + o, ex = c.px + Math.sin(a) * h, ez = c.pz + Math.cos(a) * h;
          const cost = turn(a) + (heightAt(ex, ez) > 0.2 ? 4 : 0) + (screened(ex, ez) ? 3 : 0) + Math.abs(o) * 0.5;
          if (cost < best) { best = cost; yaw = a; }
        }
        rig.yawGoal = rig.yawGoal + Math.atan2(Math.sin(yaw - rig.yawGoal), Math.cos(yaw - rig.yawGoal));
      }
      if (rig.distGoal > 30) rig.distGoal = 26;
    }
    if (state.tool !== 'move') state.moving = null;
    state.yawTurn = 0;
    newSpec();
    // touch has no hover: a piece taken up shows at once where it would go, near the middle of the view (or on the
    // spot the town suggests to a newcomer); a tap moves it, a tap on it builds
    state.pin = null;
    if (TOUCH && state.tool && state.tool !== 'lantern' && inTown()) {
      const at = state.tool === 'move' && state.moving ? state.moving : spotFocus?.tool === state.tool ? spotFocus : null;
      state.pin = at ? new THREE.Vector3(at.x, heightAt(at.x, at.z), at.z) : pick(innerWidth / 2, innerHeight * 0.42);
      if (state.tool !== 'move' && was !== state.tool) hud.say(hud.lang === 'zh' ? '点地面挪到那里，再点它一下就造' : 'Tap the ground to move it there, tap it again to build', { ms: 3600 });
    }
    // the piece a wish is waiting for: the view goes to the plot that was asked for, wherever it was picked up from
    if (state.tool && was !== state.tool && spotFocus?.tool !== state.tool && inTown() && game?.goal?.link && (game.goal.piece ?? 'house') === state.tool) showNearest(state.tool);
    flame.take(state.tool === 'flame');
    // a light taken up by day brings the dusk on
    if ((state.tool === 'flame' || state.tool === 'lantern') && was !== state.tool) game?.dusk?.();
    hud.setTool(state.tool);
    if (!state.tool || state.tool === 'lantern' || state.tool === 'flame') { ghost.show(false); hud.refuse(); }
  }

  const _p = new THREE.Vector3();
  // the ground under the pointer: march the ray over the height field
  function pick(clientX, clientY) {
    ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let t = 0, prev = null;
    for (let i = 0; i < 400; i++) {
      _p.copy(o).addScaledVector(d, t);
      const h = Math.max(heightAt(_p.x, _p.z), 0);
      if (_p.y <= h) {
        if (!prev) return _p.clone();
        // refine between the last step above and this one
        let a = prev, b = t;
        for (let k = 0; k < 8; k++) {
          const m = (a + b) / 2;
          _p.copy(o).addScaledVector(d, m);
          if (_p.y <= Math.max(heightAt(_p.x, _p.z), 0)) b = m; else a = m;
        }
        return _p.copy(o).addScaledVector(d, b).clone();
      }
      prev = t;
      t += Math.max(0.5, (t * 0.01));
      if (t > 1200) break;
    }
    return null;
  }
  // is the pointer on the piece as it is shown, walls and roof and all? (The ground behind a roof is a field away: a click
  // on the roof of the house one was offered sent the house there)
  function onGhost(x, y) {
    const f = state.hover;
    if (!f?.fp || !typeOf(state.tool)) return false;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction, c = Math.cos(f.yaw), s = Math.sin(f.yaw), gy = heightAt(f.x, f.z), ox = o.x - f.x, oz = o.z - f.z;
    let t0 = 0, t1 = 400;
    for (const [p, q, a, b] of [[ox * c - oz * s, d.x * c - d.z * s, -f.fp.hx, f.fp.hx], [ox * s + oz * c, d.x * s + d.z * c, -f.fp.hz, f.fp.hz], [o.y - gy, d.y, 0, 6.5]]) {
      if (Math.abs(q) < 1e-9) { if (p < a || p > b) return false; continue; }
      const u = (a - p) / q, v = (b - p) / q; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 <= t1;
  }
  const typeOf = (id) => (id === 'move' ? state.moving?.type : byId(id)?.type ?? id);
  const inTown = () => (play?.mode ?? 'town') === 'town' && !hud.photo.on;
  let pointer = null;
  let byMouse = false; // only a mouse hovers: where a finger was last is not where the player is pointing now
  const _v = new THREE.Vector3(), pinPt = { x: 0, y: 0 };
  // a touch on the water: rings go out from it, now and then with a fish out of them; on a boat tied up: it rocks
  // (and touched again while it still rocks, one steps aboard: the only word of the boat used to be a key nobody knew)
  let touches = 0, rocked = null;
  function touchWater(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    if (d.y > -0.01) return false;
    for (const h of [0.7, 0.35, 1.0]) {
      const t = (h - o.y) / d.y, b = life.nudge?.(o.x + d.x * t, o.z + d.z * t);
      if (!b) continue;
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
      for (const k of [-1.6, 1.4]) setRipple(b.x + s * k, b.z + c * k, U.uTime.value, 0.6, 0.8);
      audio.knock?.(0.35); audio.plip?.(b.x, b.z);
      const now = performance.now(), again = rocked && now - rocked.t < 6000 && Math.hypot(rocked.x - b.x, rocked.z - b.z) < 2;
      rocked = again ? null : { x: b.x, z: b.z, t: now };
      if (again) play.boat?.enter?.({ near: [b.x, b.z] }); else hud.note('board', 5000);
      return true;
    }
    const g = pick(x, y);
    if (!g || g.y > 0.02 || heightAt(g.x, g.z) > -0.05) return false;
    const n = play.net?.api ?? play.net;
    setRipple(g.x, g.z, U.uTime.value, 0.22, 1);
    n?.splash?.(g.x, g.z, 0.25);
    audio.plip?.(g.x, g.z);
    if (++touches % 3 === 0) setTimeout(() => n?.leap?.(g.x, g.z), 350);
    return true;
  }
  function undo() { if (!game.canUndo) return hud.note('nothingUndo'); game.undo(); audio.click(); }
  function redo() { if (!game.canRedo) return hud.note('nothingRedo'); game.redo(); audio.click(); }

  const refuseCost = { k: '' }, hoverMemo = { k: '', n: 0, hit: null, rec: null, name: '', lang: '' };
  // Where the piece goes for a pointer at ground point g: the spot there if it fits, otherwise the nearest spot that
  // fits within a few metres of it, so the ghost settles into the free place beside the one aimed at instead of
  // turning red; red only when nothing near fits. Asked again only when the pointer moves half a metre or the town
  // changes.
  const snapMemo = { k: '', f: null, pk: '', p: null };
  function snapNear(type, g) {
    const at = (x, z) => (state.moving && game?.suggestMove ? game.suggestMove(state.moving, x, z, state.yawTurn) : town.offer(type, x, z, state.spec, state.yawTurn));
    const k = `${state.tool}|${state.spec?.seed}|${state.yawTurn}|${Math.round(g.x * 2)},${Math.round(g.z * 2)}|${townVer}|${town.buildings.length}`;
    if (k === snapMemo.k) return snapMemo.f;
    let f = at(g.x, g.z);
    if (!f.ok && f.fp !== null) {
      let best = null, bd = Infinity;
      for (const r of [2.5, 5, 7.5, 10]) {
        const n = Math.ceil((2 * Math.PI * r) / 2.5);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const c = at(g.x + Math.cos(a) * r, g.z + Math.sin(a) * r);
          if (!c.ok || !c.fp) continue;
          const d = Math.hypot(c.x - g.x, c.z - g.z);
          if (d < bd) { bd = d; best = c; }
        }
        if (best) break;
      }
      if (best) f = best;
    }
    snapMemo.k = k; snapMemo.f = f;
    return f;
  }
  // why a tree cannot go where the pointer is, when nothing near it will do either
  const PLANT_WHY = {
    water: { zh: '水里种不了，挪到岸上', en: 'Not in the water: try the bank' },
    building: { zh: '房子挡着', en: 'A building is in the way' },
    lane: { zh: '这是河边的路', en: 'That is the towpath' },
    tree: { zh: '离别的树太近', en: 'Too close to another tree' },
    slope: { zh: '太陡了', en: 'Too steep here' },
  };
  function updateGhost(dt) {
    const tool = state.tool;
    state.nearSpot = null;
    if (state.pin && tool) {
      _v.copy(state.pin).project(camera);
      pinPt.x = ((_v.x + 1) / 2) * innerWidth; pinPt.y = ((1 - _v.y) / 2) * innerHeight; pointer = pinPt;
    }
    if (tool === 'flame') { trees.ghost?.(null); hud.hoverName(); return; }
    if (!tool || tool === 'lantern' || !pointer || !inTown() || !byId(tool)?.plant) trees.ghost?.(null);
    // a river lantern in hand: a small pad on the water where it would float, red over land
    state.lanternAt = tool === 'lantern' && pointer && inTown() ? play.lanterns?.probe?.(pointer.x, pointer.y) ?? null : null;
    if (!tool || tool === 'lantern' || !pointer || !inTown()) {
      ghost.show(false); state.hover = null; state.onBuilding = null;
      if (refuseCost.k) { refuseCost.k = ''; hud.refuse(); }
      // nothing in hand: whatever would open under a click answers the pointer first, a building with its rim and
      // anything that opens (a house, one of the people, the cargo boat) with a hand. Asked again when the pointer
      // moves, and every few frames for people walking under a still one
      let on = null;
      if (!tool && pointer && byMouse && !game?.finalePhase && inTown() && !rig.drag && game?.pick) {
        const k = pointer.x + ',' + pointer.y;
        if (k !== hoverMemo.k || ++hoverMemo.n > 8) { hoverMemo.k = k; hoverMemo.n = 0; hoverMemo.hit = game.pick(pointer.x, pointer.y); }
        on = hoverMemo.hit;
      } else hoverMemo.hit = null;
      game?.hover?.(on?.kind === 'building' ? on.rec : null);
      const who = on?.kind === 'person' ? game?.residents?.people?.get(on.id) : null;
      const zh = hud.lang === 'zh';
      let nm = '';
      // the chosen building's ring (or the open card of the boat or person) already says what it is
      if (on && hud.selected?.kind === on.kind && (on.kind === 'building' ? hud.selected.rec === on.rec : hud.selected.id === on.id)) on = { kind: 'chosen' };
      if (on?.kind === 'building') {
        if (hoverMemo.rec !== on.rec || hoverMemo.lang !== hud.lang) {
          const i = game?.inspect?.(on.rec);
          const what = i?.trade ? (zh ? i.trade.zh : i.trade.en) : nameOf(on.rec);
          hoverMemo.name = i?.family ? `${zh ? i.family.zh : i.family.en} · ${what}` : what;
          hoverMemo.rec = on.rec; hoverMemo.lang = hud.lang;
        }
        nm = hoverMemo.name;
      } else if (on?.kind === 'trader') nm = zh ? '过路货船' : 'Cargo boat';
      else if (who) nm = zh ? who.zh : who.en;
      hud.hoverName(pointer?.x, pointer?.y, nm);
      const cur = on ? 'pointer' : '';
      if (canvas.style.cursor !== cur) canvas.style.cursor = cur;
      return;
    }
    hud.hoverName();
    // (the plot that was offered keeps the piece while the pointer is anywhere on it)
    const kept = spotFocus && spotFocus.tool === state.tool && state.hover && Math.hypot(state.hover.x - spotFocus.x, state.hover.z - spotFocus.z) < 4 && onGhost(pointer.x, pointer.y);
    const g = kept ? new THREE.Vector3(spotFocus.x, heightAt(spotFocus.x, spotFocus.z), spotFocus.z) : pick(pointer.x, pointer.y);
    // the pointer on a building that stands in front of the ground: no ghost there; the building's rim shows instead
    // and a click chooses it. The ghost comes back as soon as the ray leaves it.
    const jb = state.justBuilt;
    if (jb && (Math.hypot(pointer.x - jb.x, pointer.y - jb.y) > 28 || !(jb.plant || town.buildings.includes(jb.rec)))) state.justBuilt = null;
    // with a piece in hand the pointer looks through roofs to the ground: a building never takes it, or a click aimed
    // at a spot behind a roof chose the house and dropped the piece. Only the one just built, while the pointer still
    // rests where it clicked, keeps the ghost away so the new house is seen going up.
    if (state.justBuilt) {
      ghost.show(false); trees.ghost?.(null); state.hover = null; state.onBuilding = null; game?.hover?.(null);
      if (refuseCost.k) { refuseCost.k = ''; hud.refuse(); }
      return;
    }
    state.onBuilding = null; game?.hover?.(null);
    if (canvas.style.cursor) canvas.style.cursor = '';
    if (!g) { ghost.show(false); state.hover = null; return; }
    const pl = byId(tool);
    if (pl?.plant) {
      ghost.show(false);
      // as with buildings, the nearest ground it can grow on within a few metres (a willow aimed at the water takes
      // the bank)
      let px = g.x, pz = g.z, can = trees.canPlant?.(tool, px, pz) ?? { ok: false };
      if (!can.ok && trees.canPlant) {
        const k = `${tool}|${Math.round(g.x * 2)},${Math.round(g.z * 2)}|${townVer}`;
        if (k !== snapMemo.pk) {
          snapMemo.pk = k; snapMemo.p = null;
          let bd = Infinity;
          // fine rings: a willow's bank edge is a strip under a metre wide
          for (let r = 0.75; r <= 7.5; r += 0.75) {
            const n = Math.ceil((2 * Math.PI * r) / 1.1);
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2, x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r;
              if (r < bd && trees.canPlant(tool, x, z)?.ok) { bd = r; snapMemo.p = { x, z }; break; }
            }
            if (snapMemo.p) break;
          }
        }
        if (snapMemo.p) { px = snapMemo.p.x; pz = snapMemo.p.z; can = { ok: true }; }
      }
      const miss = pl.cost && game?.missing ? game.missing(pl.cost) : null;
      const poor = miss && Object.keys(miss).length > 0;
      state.hover = can.ok ? { x: px, z: pz } : null;
      state.plantOk = can.ok && !poor;
      trees.ghost?.(tool, px, pz, state.plantOk);
      const rk = poor ? 'm' + JSON.stringify(miss) : can.ok ? '' : 'b' + can.reason;
      if (rk !== refuseCost.k || (rk && (pointer.x !== state.px || pointer.y !== state.py))) { refuseCost.k = rk; if (rk) hud.refuse(pointer.x, pointer.y, poor ? { missing: miss } : { reason: PLANT_WHY[can.reason] ?? null }); else hud.refuse(); }
      state.px = pointer.x; state.py = pointer.y;
      return;
    }
    const type = typeOf(tool);
    if (!type) { ghost.show(false); return; }
    // a moved building is not in its own way
    const f = snapNear(type, g);
    state.hover = f;
    if (!f.fp) { ghost.show(false); return; }
    // a house next to the end of a corridor run carries the run on; the ghost shows it before the click
    if (type === 'house' && tool !== 'move') {
      state.ext = extendCorridor(town, f, state.spec);
      if (state.ext) state.spec.corridor = state.ext.plan; else delete state.spec.corridor;
    }
    const it = tool === 'move' ? null : byId(tool);
    const cor = state.ext && type === 'house' ? ':c' + f.x.toFixed(2) + ',' + f.z.toFixed(2) + ',' + f.yaw.toFixed(3) : '';
    const key = tool + ':' + (tool === 'move' ? state.moving.id : '') + ':' + state.spec?.seed + ':' + state.yawTurn + ':' + (state.spec?.hw ?? 0) + cor;
    if (key !== state.lastKey) {
      ghost.set(tool === 'move' ? state.moving.parts : it.parts(state.spec));
      state.lastKey = key;
    }
    // what is missing, shown at the pointer as the goods themselves; a spot that does not fit says so there too
    const miss = it?.cost && game?.missing ? game.missing(it.cost) : null;
    const poor = miss && Object.keys(miss).length > 0;
    const ok = f.ok && !poor;
    state.hoverOk = ok;
    ghost.place(f.x, type === 'bridge' ? 0 : town.groundY(f), f.z, f.yaw, ok, f.fp);
    ghost.show(true);
    ghost.update(dt);
    // nothing fits within reach of the pointer: once it rests a moment, the nearest spot in town that does is marked,
    // so "no room" also says where there is room (a timber yard in the packed old town had nowhere to go, and nothing
    // said where to look)
    state.nearSpot = null;
    if (!f.ok && tool !== 'move' && !poor) {
      const ck = `${tool}|${Math.round(g.x / 8)},${Math.round(g.z / 8)}|${townVer}|${town.buildings.length}`;
      if (ck !== nearMemo.k) { nearMemo.k = ck; nearMemo.t = performance.now(); nearMemo.s = undefined; }
      else if (nearMemo.s === undefined && performance.now() - nearMemo.t > 260 && game?.suggestSpot) {
        // the nearest one the eye can see: a spot behind a house showed through its roof and read as on the roof
        const qs = game.suggestSpot(tool, { near: { x: Math.round(g.x / 8) * 8, z: Math.round(g.z / 8) * 8 }, count: 8, radius: 48, spec: state.spec });
        // (and in the open part of the picture: "where it glows" was said of a spot under the shelf, or off the screen)
        const inView = (c) => { _o.set(c.x, heightAt(c.x, c.z) + 0.4, c.z).project(camera); const h = innerHeight; return _o.z < 1 && Math.abs(_o.x) < 0.9 && _o.y < 0.82 && _o.y > -1 + (2 * Math.min(300, h * 0.4)) / h; };
        const q = qs.find((c) => inView(c) && !blocked(camera.position, c.x, heightAt(c.x, c.z) + 0.4, c.z));
        nearMemo.s = q ? { x: q.x, z: q.z, yaw: q.yaw, fp: town.suggest(type, q.x, q.z, state.spec, 0)?.fp } : null;
      }
      state.nearSpot = nearMemo.s ?? null;
    }
    const rk = poor ? 'm' + JSON.stringify(miss) : f.ok ? '' : f.dry ? 'dry' : state.nearSpot ? 'bn' : nearMemo.s === null ? 'bg' : 'b';
    if (rk !== refuseCost.k || ((rk && (pointer.x !== state.px || pointer.y !== state.py)))) {
      refuseCost.k = rk;
      if (rk) hud.refuse(pointer.x, pointer.y, poor ? { missing: miss } : { reason: f.dry ? DRY : state.nearSpot ? NO_ROOM_NEAR : nearMemo.s === null && !TOUCH ? NO_ROOM_G : null }); else hud.refuse();
    }
    state.px = pointer.x; state.py = pointer.y;
  }
  const nearMemo = { k: '', t: 0, s: undefined };
  const DRY = { zh: '要挨着河岸', en: 'Needs to stand on the bank' };
  const NO_ROOM_NEAR = { zh: '这里放不下 · 发光处有地方', en: 'No room here · there is room where it glows' };
  const NO_ROOM_G = { zh: '附近没有地方 · 按 G 去最近的空地', en: 'No room nearby · G takes you to the nearest spot' };

  function listen() {
    for (const t of ['pointermove', 'pointerdown']) canvas.addEventListener(t, (e) => { byMouse = e.pointerType === 'mouse'; }, { passive: true });
    // on touch a piece in hand stays where it was set down (state.pin) while a finger pans the view
    canvas.addEventListener('pointermove', (e) => {
      // a mouse on a touch device (or a finger on a touch laptop, then the mouse again): the mouse leads
      if (e.pointerType === 'mouse' && state.pin) {
        if (pinFrom && (performance.now() < pinFrom.t || Math.hypot(e.clientX - (pinFrom.x ??= e.clientX), e.clientY - (pinFrom.y ??= e.clientY)) < 50)) return;
        state.pin = pinFrom = null;
      }
      if (!state.pin) pointer = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerleave', () => { pointer = null; hud.refuse(); });
    // the flame: a press near a lamp begins a stroke and the view stays put; anywhere else the hand moves the view
    rig.claim = (e) => (state.stroke = e.button === 0 && state.tool === 'flame' && inTown() && flame.claim(e.clientX, e.clientY, e.pointerType === 'touch') && (flame.press(e.clientX, e.clientY, e.pointerType === 'touch'), true));
    canvas.addEventListener('pointermove', (e) => { for (const q of e.getCoalescedEvents?.() ?? [e]) flame.move(q.clientX, q.clientY); if (!e.getCoalescedEvents?.().length) flame.move(e.clientX, e.clientY); });
    addEventListener('pointerup', () => { if (flame.hand.down) flame.release(); });
    addEventListener('pointercancel', () => { if (flame.hand.down) flame.release(); }); // a call, a system gesture
    canvas.addEventListener('pointerup', (e) => {
      // a right click that did not turn the view puts down what is in hand, or lets go of what is chosen
      if (e.button === 2 && rig.moved <= 6 && inTown()) { if (state.tool) { setTool(null); audio.click(); } else if (hud.selected) hud.select(null); return; }
      // (nor in the finale: the press that lights its lamp ends here, with the flame already put away)
      if (e.button !== 0 || rig.moved > 6 || !inTown() || game?.finalePhase) return;
      if (state.tool === 'flame') { if (!state.stroke) touchWater(e.clientX, e.clientY); return; }
      // touch has no hover: a tap on the piece where it stands builds it there; a tap anywhere else moves it
      if (e.pointerType !== 'mouse' && state.tool && state.tool !== 'lantern') {
        const h = state.hover, ok = h && (h.ok ?? true) && !state.justBuilt;
        let on = false;
        if (ok && state.pin) {
          _v.set(h.x, heightAt(h.x, h.z) + 1, h.z).project(camera);
          const sx = ((_v.x + 1) / 2) * innerWidth, sy = ((1 - _v.y) / 2) * innerHeight;
          // (a tree is tapped on its crown as often as on its foot)
          _v.set(h.x, heightAt(h.x, h.z) + (h.fp ? 1 : 4.5), h.z).project(camera);
          const ty = ((1 - _v.y) / 2) * innerHeight, ny = THREE.MathUtils.clamp(e.clientY, Math.min(sy, ty), Math.max(sy, ty));
          on = Math.hypot(sx - e.clientX, ny - e.clientY) < (h.fp ? 64 : 44);
        }
        // a tap off the ghost moves it there; on the sky it does nothing (it must never build at the old spot)
        if (!on && !onGhost(e.clientX, e.clientY)) {
          const g = pick(e.clientX, e.clientY);
          if (g) { state.pin = g; state.justBuilt = null; }
          return;
        }
        pointer = { x: e.clientX, y: e.clientY };
      } else if (e.pointerType !== 'mouse') pointer = { x: e.clientX, y: e.clientY };
      if (state.tool === 'lantern') {
        const r = play.lanterns?.placeAt?.(e.clientX, e.clientY);
        if (r && !r.ok) hud.flash(r.why === 'day' ? hud.text.lanternDay : hud.lang === 'zh' ? '点在河面上' : 'Click on the water');
        return;
      }
      if (!state.tool) {
        // nothing in hand: choose what is under the pointer
        const hit = game.pick(e.clientX, e.clientY);
        const had = !!hud.selected;
        if (!hit && !had && touchWater(e.clientX, e.clientY)) return;
        game.select(hit);
        // a click on open ground is how a choice is let go, and how anyone looks around: it says nothing, except to a
        // newcomer who has built nothing yet, once
        if (!hit && !had && !state.nudged && !(Number(localStorage.getItem('denghe.built')) > 0)) {
          state.nudged = true;
          hud.say(hud.lang === 'zh' ? '点一座房子看看；要造东西，打开画卷' : 'Tap a house to look inside; open the scroll to build', { ms: 2800 });
        }
        return;
      }
      const it = byId(state.tool);
      // a spot that does not fit says what would
      const noRoom = () => hud.flash((hud.lang === 'zh' ? '这里放不下' : 'No room here') + (it ? ' · ' + (hud.lang === 'zh' ? it.tipZh : it.tipEn) : ''));
      if (it?.plant) {
        if (state.justBuilt) return; // (still over the one just planted)
        if (!state.hover) return noRoom();
        const wished = game?.goal?.kind === 'build' && game.goal.piece === state.tool;
        const r = game.plant(state.tool, state.hover.x, state.hover.z);
        if (r?.ok) {
          audio.click(); hud.built(it);
          if (e.pointerType === 'mouse') state.justBuilt = { x: e.clientX, y: e.clientY, plant: true };
          else { state.pin = null; pointer = null; } // (by touch the next one waits for the next tap)
          // (the tree a wish asked for: planted, the hands are empty)
          if (wished) setTool(null);
        }
        return;
      }
      // a second click where the last one built, before the pointer has moved off it: nothing, not a refusal
      if (state.justBuilt) return;
      // a click on the sky, off the land altogether, puts the piece down
      if (!state.hover && !pick(e.clientX, e.clientY) && !state.onBuilding) { setTool(null); return; }
      if (!state.hover || !state.hover.fp || !state.hover.ok) return noRoom();
      const t0 = BU.uBuildT.value + 0.05;
      if (state.tool === 'move') {
        const rec = state.moving;
        if (!game.move(rec, state.hover).ok) return; // (the game's 'refused' event says why)
        setTool(null);
        return;
      }
      // the piece a wish asked for: once it stands, the hands are empty and the eye is on it
      const q = game?.goal, asked = (q?.link || q?.kind === 'build' || q?.kind === 'people') && (q.piece ?? 'house') === state.tool;
      if (!game.build(state.tool, state.hover, state.spec, { ext: state.ext }).ok) return;
      audio.scheduleBuild(it.parts(state.spec), state.hover.x, state.hover.z, t0, BU.uBuildT.value);
      hud.built(it);
      // the pointer still rests on the spot just filled: that spot reads as the new building, not as a refusal
      // One thing at a time: a house or a bridge stands, and the hand is free to touch it. (The tool used to stay armed, so
      // a click to look at the new house put another beside it.) Runs of corridor go on, and Shift keeps the piece
      if (asked || (it.type ?? it.id) !== 'corridor' && !e.shiftKey) { setTool(null); hud.rollUp?.(); return; }
      state.justBuilt = { x: e.clientX, y: e.clientY, rec: town.buildings[town.buildings.length - 1] };
      newSpec();
    });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
      if (mod) return;
      if (hud.photo.on) { if (e.code === 'Escape' || e.code === 'KeyP') hud.photo.exit(); return; }
      if (!inTown()) return;
      if (e.code === 'Escape') { if (!hud.escape() && state.tool) setTool(null); return; }
      if (e.code === 'KeyP') { hud.photo.enter(); return; }
      // G: with a piece in hand, where it fits; otherwise where the goal wants doing
      if (e.code === 'KeyG') { if (state.tool === 'move') return; if (state.tool && state.tool !== 'lantern') showNearest(state.tool); else locateGoal(); return; }
      if (e.code === 'KeyJ') { if (hud.albumOpen) hud.closeAlbum(); else hud.openAlbum(); return; }
      if (e.code === 'KeyB') { hud.select(null); play.boat?.enter?.(); return; }
      if (e.code === 'KeyL') { hud.lantern?.(); return; }
      if (e.code === 'Space') { e.preventDefault(); if (game?.setSpeed) game.setSpeed(game.speed > 0 ? 0 : 1); return; }
      if (e.code === 'KeyR') {
        const it = byId(state.tool);
        if (state.tool && (it?.free || typeOf(state.tool) === 'pavilion' || typeOf(state.tool) === 'pagoda')) { state.yawTurn += Math.PI / 2; state.lastKey = ''; }
        else if (state.tool) hud.note('autoFace');
        else if (hud.selected?.kind === 'building' && game?.rotate) game.rotate(hud.selected.rec);
        return;
      }
      if ((e.code === 'Delete' || e.code === 'Backspace') && hud.selected?.kind === 'building') act('demolish', hud.selected.rec);
      const n = Number(e.key);
      if (n >= 1 && n <= 9) { const id = hud.pieceAt?.(n - 1); if (id) setTool(id); }
    });
  }

  return {
    state, setTool, act, undo, redo, inTown, locateGoal, listen,
    get pieces() { return catalogList(); },
    // the game attaches once it exists
    setGame(g) {
      game = g;
      g.on('changed', () => { townVer++; });
      // planting, undo and redo announce themselves only as history; the snap memos key on townVer
      g.on('history', () => { townVer++; });
      g.on('built', () => { townVer++; spotFocus = null; });
    },
    update(dt) { updateGhost(dt); updateSpots(dt); },
  };
}
