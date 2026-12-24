// The player's own hands in the town (游): rowing a 乌篷船 through the canals, casting a net from it, setting river
// lanterns on the water at night, and the four festivals. No DOM here: the HUD reads this API and listens to its
// events (mode, net, lantern, festival, prompt, bump).
import * as THREE from 'three';
import { heightAt } from '../land/site.js';
import { clearPlayerBoat } from '../land/water.js';
import { createWaterway } from './waterway.js';
import { createBoat } from './boat.js';
import { createBoatCam, BOAT_FOV } from './boat-camera.js';
import { createNet } from './net.js';
import { createLanterns } from './river-lanterns.js';
import { createFestivals } from './festival.js';
import { createCarry } from './carry.js';
import { createFinale } from './finale-river.js';

const TOWN_FOV = 38;
// until the game says otherwise; with the game, its own list decides what is open
const FESTIVALS_DEFAULT = [
  { id: 'yuanxiao', zh: '元宵灯会', en: 'Lantern Festival', season: 0, unlocked: true, ready: true, needZh: '镇志「成市」', needEn: 'Chronicle: Market Town' },
  { id: 'duanwu', zh: '端午龙舟', en: 'Dragon Boat Race', season: 1, unlocked: true, ready: true, needZh: '镇志「成市」', needEn: 'Chronicle: Market Town' },
  { id: 'zhongqiu', zh: '中秋赏月', en: 'Mid-Autumn Moon', season: 2, unlocked: false, ready: false, needZh: '镇志「立镇」', needEn: 'Chronicle: Town Founded' },
  { id: 'chuxi', zh: '除夕', en: "New Year's Eve", season: 3, unlocked: false, ready: false, needZh: '镇志「名镇」', needEn: 'Chronicle: Famed Town' },
];
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createPlay({ scene, camera, rig, town, life, env, kit, trees, canvas, setTool }) {
  const listeners = new Map();
  const on = (name, fn) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    return () => listeners.get(name).delete(fn);
  };
  const emit = (name, data) => { const L = listeners.get(name); if (L) for (const fn of L) { try { fn(data); } catch (e) { console.error(e); } } };

  const way = createWaterway({ town, kit });
  const boat = createBoat({ way, life });
  const cam = createBoatCam({ way, boat });
  boat.moor();
  // life's boats ease aside for it or wait behind it
  life.playerBoat = boat.s;
  boat.events.onBump = (k) => emit('bump', { strength: k, x: boat.s.bumpX, z: boat.s.bumpZ });
  boat.events.onStroke = (k, side) => emit('stroke', { effort: k, side, x: boat.s.x, z: boat.s.z, speed: Math.hypot(boat.s.vx, boat.s.vz) });
  const lights = [];
  const net = createNet({ boat, way, emit, scene, life });
  boat.events.onSplash = (x, z, k) => net.api.splash(x, z, k);
  const stats = { casts: 0, fish: 0 };
  const carry = createCarry({ boat, life, emit, getGame: () => game });
  const lan = createLanterns({ scene, camera, canvas, way, boat, env, town, life, carry, emit, getGame: () => game });
  const finale = createFinale({ town, life, lan: lan.api, rig, env, setTool, emit });
  const fest = createFestivals({ scene, camera, way, lan: lan.api, life, town, env, trees, emit, getGame: () => game });

  // the game (src/game): pays for the catch, keeps the chronicle, says which festivals are open, saves this
  let game = null;
  on('net', (e) => {
    if (e.state !== 'result') return;
    stats.casts++; stats.fish += e.fish;
    game?.note?.('catch', { goods: e.goods, fish: e.fish, quality: e.quality });
  });
  function setGame(g) {
    game = g;
    g?.register?.('play', {
      serialize: () => ({ v: 1, boat: { x: +boat.s.x.toFixed(2), z: +boat.s.z.toFixed(2), h: +boat.s.h.toFixed(3) }, net: { ...stats }, lanterns: { total: api.lanterns.total } }),
      load(j) {
        if (!j || j.v !== 1) return;
        // tied up where it was left, if the water there is still open
        if (j.boat && mode === 'town' && way.free(j.boat.x, j.boat.z) > 1.3) boat.place(j.boat.x, j.boat.z, j.boat.h);
        if (j.net) { stats.casts = j.net.casts | 0; stats.fish = j.net.fish | 0; }
        if (j.lanterns) api.lanterns.total = j.lanterns.total | 0;
      },
    });
  }

  let mode = 'town';
  const setMode = (m) => { if (m === mode) return; const prev = mode; mode = m; api.mode = m; emit('mode', { mode: m, prev }); };

  // ---------------------------------------------------------------- input while boating
  const keys = new Set();
  const ext = { row: 0, steer: 0 };
  const touch = { id: null, x0: 0, y0: 0, x: 0, y: 0, t: 0, down: false };
  // a mouse pressed on the water and held: the boat makes for it. Pressed and swept at once (or the right button): a
  // look round
  const pull = { on: false, x: 0, y: 0, t: 0, d: 0 };
  let drag = null;
  let lampFlame = null; // play/flame.js
  const boating = () => mode === 'boat' && !move;
  addEventListener('keydown', (e) => {
    if (mode !== 'boat' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Escape') api.boat.leave();
    if (e.code === 'KeyF' || e.code === 'Space') { e.preventDefault(); api.net.cast(); }
    if (e.code === 'KeyL') api.lanterns.release();
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (mode === 'boat' && (e.code === 'KeyF' || e.code === 'Space')) api.net.land();
  });
  addEventListener('blur', () => { keys.clear(); pull.on = false; drag = null; });
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'boat') return;
    if (e.pointerType === 'touch') {
      if (touch.id === null) { touch.id = e.pointerId; touch.x0 = touch.x = e.clientX; touch.y0 = touch.y = e.clientY; touch.t = 0; touch.down = true; }
    } else if (e.button === 0) { pull.on = true; pull.x = e.clientX; pull.y = e.clientY; pull.t = 0; pull.d = 0; } else drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (mode !== 'boat') return;
    if (e.pointerId === touch.id) {
      touch.x = e.clientX; touch.y = e.clientY;
    } else if (pull.on) {
      pull.d += Math.hypot(e.clientX - pull.x, e.clientY - pull.y);
      pull.x = e.clientX; pull.y = e.clientY;
      if (pull.t < 0.18 && pull.d > 14) { pull.on = false; drag = { x: e.clientX, y: e.clientY }; }
    } else if (drag) {
      cam.look(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX; drag.y = e.clientY;
    }
  });
  const up = (e) => {
    if (e.pointerId === touch.id) { touch.id = null; touch.down = false; }
    drag = null; pull.on = false;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { if (mode === 'boat') cam.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: true });

  // a finger held down rows; to either side of where it went down it steers, drawn well back it backs water
  function byTouch(dt) {
    if (!touch.down) return [0, 0];
    touch.t += dt;
    const R = Math.min(innerWidth, innerHeight) * 0.13, dx = (touch.x - touch.x0) / R, dy = (touch.y - touch.y0) / R;
    // (the thumb wanders: where it went down comes along behind it)
    const over = Math.hypot(dx, dy) - 1.6;
    if (over > 0) { touch.x0 += dx * R * Math.min(1, over); touch.y0 += dy * R * Math.min(1, over); }
    const st = Math.sign(dx) * Math.max(0, Math.min(1, (Math.abs(dx) - 0.12) / 0.75));
    return [dy > 0.55 ? -Math.min(1, dy) : Math.min(1, touch.t / 0.15) * (1 - 0.35 * Math.abs(st)), st];
  }
  // a mouse held on the water: make for the spot under it, easing off as the bow comes round and as it is reached
  const _ray = new THREE.Vector3();
  function byPull(dt) {
    if (!pull.on) return [0, 0];
    pull.t += dt;
    if (pull.t < 0.12) return [0, 0];
    _ray.set((pull.x / innerWidth) * 2 - 1, 1 - (pull.y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    const s = boat.s, t = _ray.y < -0.03 ? -camera.position.y / _ray.y : 60, x = camera.position.x + _ray.x * Math.min(t, 60), z = camera.position.z + _ray.z * Math.min(t, 60);
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), a = wrap(Math.atan2(dx, dz) - s.h);
    if (d < 2.6) return [0, 0];
    // (steer + is to starboard, which is the heading going down; the turn it already has counts)
    const steer = THREE.MathUtils.clamp(-(a - s.r * 0.9) * 1.7, -1, 1), row = Math.abs(a) > 2.2 ? -0.6 : Math.max(0.15, Math.cos(a)) * Math.min(1, (d - 2) / 3);
    return [row, Math.abs(a) > 2.2 ? -steer : steer];
  }
  function readInput(dt = 1 / 60) {
    const K = keys;
    let row = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    let steer = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
    const [tr, ts] = byTouch(dt), [pr, ps] = byPull(dt);
    row += ext.row + tr + pr; steer += ext.steer + ts + ps;
    // a gamepad's left stick
    const pads = navigator.getGamepads?.() || [];
    for (const p of pads) {
      if (!p || !p.axes || p.axes.length < 2) continue;
      const ax = Math.abs(p.axes[0]) > 0.15 ? p.axes[0] : 0, ay = Math.abs(p.axes[1]) > 0.15 ? p.axes[1] : 0;
      steer += ax; row -= ay;
      const a = !!p.buttons?.[0]?.pressed;
      if (a && !padA) api.net.cast();
      if (!a && padA) api.net.land();
      padA = a;
      break;
    }
    // both hands are on the net while it is out
    const k = net.api.busy ? 0 : 1;
    boat.input.row = THREE.MathUtils.clamp(row, -1, 1) * k;
    boat.input.steer = THREE.MathUtils.clamp(steer, -1, 1) * k;
  }
  let padA = false;
  const letGo = () => { keys.clear(); ext.row = ext.steer = 0; touch.id = null; touch.down = false; pull.on = false; drag = null; };

  // ---------------------------------------------------------------- the camera moves in and out of the boat
  // a move blends two eyes, each a look point with a heading, a pitch and a distance, so the eye swings round and
  // down (or up and out) on an arc instead of cutting through the roofs between
  let move = null;
  let festPrev = 'town', festHold = false, festSpeed = 0, festSky = null;
  const _flip = new THREE.Matrix4().makeRotationY(Math.PI);
  let dof0 = 0;
  const _focus = new THREE.Vector3();
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _la = new THREE.Vector3(), _lb = new THREE.Vector3();
  const sph = (pos, look) => {
    const ox = pos.x - look.x, oy = pos.y - look.y, oz = pos.z - look.z;
    const d = Math.max(0.01, Math.hypot(ox, oy, oz));
    return { yaw: Math.atan2(ox, oz), pitch: Math.asin(THREE.MathUtils.clamp(oy / d, -1, 1)), d };
  };
  function rigEye(pos, look) {
    look.copy(rig.target);
    const pitch = rig.pitchFor(rig.dist) + rig.pitchBias, h = Math.cos(pitch) * rig.dist;
    pos.set(look.x + Math.sin(rig.yaw) * h, look.y + Math.sin(pitch) * rig.dist, look.z + Math.cos(rig.yaw) * h);
    const gy = Math.max(heightAt(pos.x, pos.z), 0.4);
    if (pos.y < gy + 2) pos.y = gy + 2;
  }
  // how far the eye at p would have to rise to clear the roofs round it
  function roofNeed(p) {
    let need = 0;
    for (const b of town.buildings) {
      if (b.type === 'bridge') continue;
      const dx = p.x - b.x, dz = p.z - b.z;
      if (dx * dx + dz * dz > 900) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const ex = Math.abs(dx * c - dz * s) - b.fp.hx, ez = Math.abs(dx * s + dz * c) - b.fp.hz;
      const inside = 1 - THREE.MathUtils.smoothstep(Math.max(ex, ez), 0.5, 3.0);
      need = Math.max(need, (b.top + 1.5 - p.y) * inside);
    }
    return need;
  }
  // over a roof on the way: lift the eye clear of it
  function roofLift(p) {
    p.y += Math.max(0, roofNeed(p));
    p.y = Math.max(p.y, Math.max(heightAt(p.x, p.z), 0) + 0.9);
  }
  function blendEyes(k) {
    const A = sph(_a, _la), B = sph(_b, _lb);
    const look = _la.clone().lerp(_lb, k);
    const yaw = A.yaw + wrap(B.yaw - A.yaw) * k;
    const pitch = A.pitch + (B.pitch - A.pitch) * k;
    const d = Math.exp(Math.log(A.d) + (Math.log(B.d) - Math.log(A.d)) * k);
    const pos = new THREE.Vector3(look.x + Math.sin(yaw) * Math.cos(pitch) * d, look.y + Math.sin(pitch) * d, look.z + Math.cos(yaw) * Math.cos(pitch) * d);
    roofLift(pos);
    camera.position.copy(pos);
    camera.lookAt(look);
  }
  function setFov(f) { if (Math.abs(camera.fov - f) > 1e-3) { camera.fov = f; camera.updateProjectionMatrix(); } }

  // the build view's focus follows the boat, so grass, trees, lamps and sound centre on it
  function focusRig() {
    const s = boat.s;
    rig.goal.set(s.x, 0.8, s.z);
    rig.target.set(s.x, 0.8, s.z);
    rig.yaw = rig.yawGoal = cam.st.camH + Math.PI;
  }

  // ---------------------------------------------------------------- the API
  const api = {
    mode,
    on,
    lights,
    way,
    focus: 30, dofPx: 0,
    boatState: boat.s,
    get ownsCamera() { return mode !== 'town' || !!move; },
    boat: {
      get speed() { return Math.hypot(boat.s.vx, boat.s.vz); },
      get busy() { return !!move; },
      get pos() { return { x: boat.s.x, z: boat.s.z, heading: boat.s.h }; },
      enter(opts = {}) {
        if (mode === 'boat' || move) return false;
        if (opts.near) boat.moor(opts.near[0], opts.near[1]);
        else if (opts.at) { const p = way.nearestWater(opts.at[0], opts.at[1], 1.6); if (p) boat.place(p.x, p.z, boat.s.h); }
        // somebody has tied up right astern since, just where the eye will sit: board a few lengths further along
        else if (boat.cramped() && camera.position.distanceTo(_a.set(boat.s.x, 0, boat.s.z)) > 16) boat.moor(boat.s.x, boat.s.z);
        setTool?.(null);
        rig.enabled = false;
        rigEye(_a, _la);
        cam.reset();
        cam.update(0, null, false);
        move = { kind: 'in', t: 0, T: 2.4, fov0: camera.fov };
        setMode('boat');
        return true;
      },
      leave() {
        if (mode !== 'boat' || move) return false;
        letGo();
        api.net.abort?.();
        // the build view comes back over the boat, looking the way the boat was heading
        const s = boat.s;
        rig.goal.set(s.x, 0.8, s.z); rig.target.copy(rig.goal);
        rig.dist = rig.distGoal = 34;
        rig.pitchBias = rig.pitchBiasGoal = 0;
        // from behind the boat, or the nearest heading round from there whose eye stands over open water rather than
        // over a roof or the covered walkways along the bank (those are not buildings, and the eye sat on their tiles)
        let best = 0, bestCost = Infinity;
        for (let i = 0; i <= 24; i++) {
          const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.2;
          rig.yaw = cam.st.camH + Math.PI + o;
          rigEye(_b, _lb);
          const cost = roofNeed(_b) * 4 + Math.abs(o) + (heightAt(_b.x, _b.z) > 0.2 ? 2.5 : 0);
          if (cost < bestCost) { bestCost = cost; best = o; }
        }
        rig.yaw = rig.yawGoal = cam.st.camH + Math.PI + best;
        move = { kind: 'out', t: 0, T: 2.0, fov0: camera.fov };
        return true;
      },
      input(v) { ext.row = THREE.MathUtils.clamp(v?.row ?? 0, -1, 1); ext.steer = THREE.MathUtils.clamp(v?.steer ?? 0, -1, 1); },
    },
    // ---- 撒网
    net: net.api,
    _net: net,
    // ---- 放河灯
    lanterns: lan.api,
    _lan: lan,
    // ---- 节庆 (filled in by festival.js)
    get festivals() {
      const g = game?.festivals?.();
      if (!g) return FESTIVALS_DEFAULT;
      return g.map((f) => ({ ...FESTIVALS_DEFAULT.find((d) => d.id === f.id), ...f, ready: !!f.unlocked }));
    },
    setGame,
    // src/play/flame.js: whose lamps are lit, and how the light is handed over (by the boat, by a river lantern)
    setFlame(f) { lampFlame = f; carry.setFlame(f); finale.setFlame(f); life.useFlame?.(f); },
    // the closing picture, by game's 'finale' event (or its phase's name alone); see finale.js
    finale: (e) => finale.phase(e),
    stats,
    festival: {
      get current() { return fest.current; },
      get t() { return fest.t; },
      // opts.force: whatever the chronicle says (for screenshots and checks)
      start(id, opts = {}) {
        if (fest.current || move || mode === 'festival') return false;
        const f = api.festivals.find((x) => x.id === id);
        if (!f || (!f.unlocked && !opts.force)) return false;
        const night = id !== 'duanwu';
        const h = env.hours;
        if (night && !(h >= 19 && h <= 23.5)) (game?.setHour ? game.setHour(19.8, false) : env.setHours(19.8, false));
        if (!night && !(h >= 9 && h <= 16)) (game?.setHour ? game.setHour(10, false) : env.setHours(10, false));
        if (mode === 'boat') { letGo(); net.abort(); }
        // the race needs the main canal: the boat is taken round to a mooring on the south canal
        if (id === 'duanwu') boat.moor(6, 45);
        setTool?.(null);
        if (!fest.start(id)) return false;
        // the festival's own season, on a clear night (or day), all at once behind the opening cut; the player's
        // come back at the end, eased in under the flight home
        festSky = { season: env.season, weather: env.weather };
        if (f.season != null) env.setSeason(f.season);
        env.setWeather('clear');
        env.update(0, true);
        // the set piece is composed for its hour: the light holds there while it plays (the days still count), and
        // at 1×, since its lamps are stamped on the build clock, which 3× runs fast
        festHold = game?.held === false;
        if (festHold) game.hold(true);
        festSpeed = game?.speed === 3 ? 3 : 0;
        if (festSpeed) game.setSpeed(1);
        rig.enabled = false;
        festPrev = mode;
        setMode('festival');
        return true;
      },
      leave() { return fest.leave(); },
    },

    // every frame, after the build rig and before life.update (which draws the puppets)
    update(dt) {
      if (boating()) readInput(dt);
      life.rowing = mode === 'boat';
      if (lampFlame) lampFlame.through = mode === 'boat' && move?.kind !== 'out' ? boat.s : null;
      boat.update(dt, mode === 'boat' && !(move && move.kind === 'out'));
      if (mode === 'boat' || (move && move.kind !== 'festout')) {
        if (move) {
          move.t += dt;
          const k = ease(move.t / move.T);
          if (move.kind === 'in') {
            cam.update(dt, null, false);
            _b.copy(cam.st.pos); _lb.copy(cam.st.look);
            blendEyes(k);
            setFov(move.fov0 + (BOAT_FOV - move.fov0) * k);
            // the hand takes the scull before the eye has quite arrived
            if (move.t > move.T * 0.6) readInput(dt);
            if (move.t >= move.T) { move = null; }
          } else {
            cam.update(dt, null, false);
            _a.copy(cam.st.pos); _la.copy(cam.st.look);
            rigEye(_b, _lb);
            blendEyes(k);
            setFov(move.fov0 + (TOWN_FOV - move.fov0) * k);
            if (move.t >= move.T) { move = null; rig.enabled = true; setFov(TOWN_FOV); setMode('town'); }
          }
        } else {
          cam.update(dt, camera, !!drag);
          setFov(BOAT_FOV);
        }
        if (mode === 'boat' && !(move && move.kind === 'out')) {
          focusRig();
          rig.dist = rig.distGoal = Math.max(rig.minDist, cam.st.pos.distanceTo(cam.st.look));
        }
      }
      if (fest.update(dt)) {
        const e = fest.eye.clone();
        roofLift(e);
        camera.position.copy(e);
        camera.lookAt(fest.look);
        setFov(fest.fov);
        rig.goal.copy(fest.look); rig.target.copy(fest.look);
      } else if (mode === 'festival' && !move) {
        if (festHold) { game.hold(false); festHold = false; }
        if (festSpeed) { game.setSpeed(festSpeed); festSpeed = 0; }
        if (festSky) { env.setSeason(festSky.season); env.setWeather(festSky.weather); festSky = null; }
        // the set piece is over: back to the build view over the town, from where the last shot left the eye
        _a.copy(camera.position); _la.copy(fest.look);
        rig.goal.set(fest.look.x, 0.8, fest.look.z); rig.target.copy(rig.goal);
        rig.dist = rig.distGoal = 60;
        rig.pitchBias = rig.pitchBiasGoal = 0;
        const yaw0 = Math.atan2(camera.position.x - fest.look.x, camera.position.z - fest.look.z);
        let best = 0, bestCost = Infinity;
        for (let i = 0; i <= 16; i++) {
          const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.2;
          rig.yaw = yaw0 + o;
          rigEye(_b, _lb);
          const cost = roofNeed(_b) * 4 + Math.abs(o);
          if (cost < bestCost) { bestCost = cost; best = o; }
        }
        rig.yaw = rig.yawGoal = yaw0 + best;
        move = { kind: 'festout', t: 0, T: 3.0, fov0: camera.fov };
      }
      if (move && move.kind === 'festout') {
        move.t += dt;
        const k = ease(move.t / move.T);
        rigEye(_b, _lb);
        blendEyes(k);
        setFov(move.fov0 + (TOWN_FOV - move.fov0) * k);
        if (move.t >= move.T) { move = null; rig.enabled = true; setFov(TOWN_FOV); setMode('town'); }
      }
      net.update(dt, mode === 'boat' && !move);
      carry.update(dt, mode === 'boat' && !(move && move.kind === 'out'));
      lan.update(dt);
      finale.update(dt);
      lights.length = 0;
      for (const L of carry.lights) lights.push(L);
      for (const L of lan.lights) lights.push(L);
      for (const L of fest.lights) lights.push(L);
      // the eye follows the net out to where it falls, then the bag back in, close on the catch as it comes aboard
      const ns = net.st.state;
      if (ns === 'flight' || ns === 'sink') cam.aim(net.st.cx, net.st.cz, net.st.side);
      else if (ns === 'haul' || ns === 'show') cam.aim(net.api.bag.x, net.api.bag.z, net.st.side, ns === 'show' ? 1 : 0.5);
      else cam.aim(null);
      // the boatman casting or hauling instead of sculling: turned to face the side he casts to
      const np = net.pose();
      if (np) {
        boat.puppetMan.a.set(np[1], np[0], boat.puppetMan.a.z, 5);
        if (np[2] < 0) boat.puppetMan.m.multiply(_flip);
      }
      // the boat on the water, drawn by life.js
      const P = life.puppets;
      if (P) {
        P.boats.length = 0; P.people.length = 0;
        P.boats.push(boat.puppetBoat);
        P.people.push(boat.puppetMan);
        fest.puppets(P);
      }
      api.boatSpeed = Math.hypot(boat.s.vx, boat.s.vz);
      // the lens: focused on the boat, the background only just soft, easing in from the build view's blur
      if (mode === 'festival' || (move && move.kind === 'festout')) {
        const k = move ? ease(move.t / move.T) : 1;
        api.focus = camera.position.distanceTo(fest.look);
        api.dofPx = move ? THREE.MathUtils.lerp(0.4, dof0, k) : 0.4;
      } else if (api.ownsCamera) {
        const k = move ? ease(move.t / move.T) : 1, inK = move && move.kind === 'out' ? 1 - k : k;
        api.focus = camera.position.distanceTo(_focus.set(boat.s.x, 1.2, boat.s.z));
        api.dofPx = THREE.MathUtils.lerp(dof0, 1.1, inK);
      } else dof0 = Math.min(150 / Math.max(1, camera.position.distanceTo(rig.target)), 8) * (1 - THREE.MathUtils.smoothstep(rig.dist, 35, 80));
    },
    dispose() { clearPlayerBoat(0); },
    _boat: boat, _cam: cam, _fest: fest, _carry: carry, _finale: finale,
  };
  return api;
}
