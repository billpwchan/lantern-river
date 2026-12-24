// The town's people, boats, birds and the green on its bridges. Covered boats (乌篷船) go along the canals, the
// boatman at the stern working the long oar with his feet; others lie moored at the washing steps (河埠头) the houses
// bring, where a woman crouches over the water. Residents walk the bank lanes, each foot planted while the body passes
// over it, stop to talk, carry loads on shoulder poles, and climb over the bridges. Ducks and geese paddle in small
// flocks, leaving wakes; egrets stand on the canal walls and fly low across the town. Fig ivy and ferns grow on each
// bridge where its invisible anchor parts say. Everything is a few instanced meshes; bodies are posed in the vertex
// shader from a phase the CPU advances by distance walked.
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { createPeople } from './people.js';
import { BU } from '../town/kit/state.js';
import { bridgeDeckAt } from '../town/bridge.js';
import { CANALS, nearestCanal, lakeDist, heightAt, SITE, LANE_W, LAND_Y, LAKE, seeded } from '../land/site.js';
import { dustPuff } from '../engine/particles.js';
import { setRipple } from '../land/water.js';
import { lakeClearR } from '../land/lotus.js';
import { corridorClear } from '../town/house/corridors.js';
import { createFronts, frontOf, toWorld } from './fronts.js';
import { createErrands, pathOf, along } from './errands.js';
import { HEART } from '../game/residents.js';
import { boatGeo, huafangGeo, cargoGeo, nearBoats } from './boats/hulls.js';
import { UP, LANE_Y, TAU, hash1, LANE_OFF, laneRuns, sampleLine } from './life/ground.js';
import { personGeo, heldGeo, stallGeo } from './life/figures.js';
import { catGeo, egretGeo, duckGeo } from './life/animals.js';
import { LIFE_HEAD, lifeMaterial, lifeDepth, LIFE_RUN } from './life/surface.js';
import { createBridgeGreen } from './life/bridge-green.js';
import { createBuilders } from './life/builders.js';
import { wakeMesh } from './life/wakes.js';

// the share of the town out of doors at an hour (0-24)
const OUT = [[0, 0.16], [1.5, 0.07], [4.5, 0.07], [6, 0.75], [7, 1], [19.5, 1], [21, 0.72], [22.5, 0.42], [24, 0.16]];
function outAt(h) {
  let i = 0;
  while (i < OUT.length - 2 && OUT[i + 1][0] < h) i++;
  const [h0, a] = OUT[i], [h1, b] = OUT[i + 1];
  return a + (b - a) * Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
}

// world: what else is in town (camera, rig, env, play, game), filled in once it all stands
export function createLife(water, world) {
  const group = new THREE.Group();
  group.name = 'life';
  const mats = new Map(), depths = new Map();
  const mk = (geo, cap, shadow, name, kind, far = false) => {
    const key = kind + (far ? 'f' : '');
    if (!mats.has(key)) mats.set(key, lifeMaterial(kind, far));
    if (!depths.has(kind)) depths.set(kind, lifeDepth(kind));
    const mat = mats.get(key), depth = depths.get(kind);
    const life = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    const pose = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    life.setUsage(THREE.DynamicDrawUsage); pose.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aLife', life); geo.setAttribute('aPose', pose);
    const kit = kind === 1 ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) : null;
    if (kit) { kit.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aKit', kit); }
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.name = name;
    m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
    m.customDepthMaterial = depth;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    return { m, life, pose, kit, cap };
  };
  // people near the camera in full; beyond PEOPLE_LOD m the same figure on fewer sides, which pays for the near ones,
  // and beyond PEOPLE_LOD2 on fewer still, without the shadow that would be a texel or two of the far cascade
  const PEOPLE_CAP = 320;
  const people = mk(personGeo(1), PEOPLE_CAP, true, 'people', 1);
  const peopleFar = mk(personGeo(0), PEOPLE_CAP, true, 'peopleFar', 1, true);
  const peopleVFar = mk(personGeo(-1), PEOPLE_CAP, false, 'peopleVFar', 1, true);
  // what the new bodies (people.js) carry, cut out of the same figure: loads and sticks, and the hand lanterns apart,
  // which half the town has out at night
  const loads = mk(heldGeo(1, 1), 120, true, 'loads', 1), loadsFar = mk(heldGeo(-1, 1), 200, false, 'loadsFar', 1, true);
  const handLamps = mk(heldGeo(1, 2), 120, true, 'handLamps', 1), handLampsFar = mk(heldGeo(-1, 2), PEOPLE_CAP, false, 'handLampsFar', 1, true);
  // (the dragon boats' gear on its own, drawn at the festival only)
  const oars = mk(heldGeo(1, 3), 42, true, 'loadsCrew', 1), oarsFar = mk(heldGeo(-1, 3), 42, false, 'loadsCrewFar', 1, true);
  const folk = createPeople(LIFE_HEAD, LIFE_RUN);
  group.add(folk.group);
  const boats = mk(boatGeo(1), 30, true, 'boats', 2, true);
  const huafang = mk(huafangGeo(1), 1, true, 'huafang', 2, true);
  const cargoM = mk(cargoGeo(1), 2, true, 'cargo', 2, true);
  const stalls = mk(stallGeo(), 12, true, 'stalls', 2);
  for (const [b, g] of [[boats, boatGeo(0)], [huafang, huafangGeo(0)], [cargoM, cargoGeo(0)]]) group.add(nearBoats(b, g, stalls.m.material));
  const birds = mk(egretGeo(), 28, true, 'egrets', 3);
  const ducks = mk(duckGeo(), 40, false, 'ducks', 3);
  const ducksFar = mk(duckGeo(true), 40, false, 'ducksFar', 3);
  const wakes = wakeMesh(96);
  group.add(wakes.mesh);
  const fronts = createFronts(), errands = createErrands();
  group.add(fronts.group);
  // [mesh, geometry]: what the rippled mirror draws in their place (pipe.reflection.lod); a stand-in shares the
  // instances' attributes, so it is posed the same
  const standIn = (o, geo) => { geo.setAttribute('aLife', o.life); geo.setAttribute('aPose', o.pose); if (o.kit) geo.setAttribute('aKit', o.kit); return [o.m, geo]; };
  // the farthest figures, a few pixels in the rippled reflection, are left out of it: drawn there with nothing
  const none = (o) => { const g = o.m.geometry, e = new THREE.BufferGeometry(); for (const k in g.attributes) e.setAttribute(k, g.attributes[k]); e.setIndex(g.index); e.setDrawRange(0, 0); return [o.m, e]; };
  const mirrorLod = [...folk.mirrorLod, standIn(people, personGeo(0)), standIn(peopleFar, personGeo(-1)), none(peopleVFar), standIn(loads, heldGeo(0, 1)), standIn(handLamps, heldGeo(-1, 2)), none(loadsFar), standIn(oars, heldGeo(-1, 3)), standIn(boats, boatGeo(2)), standIn(ducks, duckGeo(true)), standIn(huafang, huafangGeo(2)), standIn(cargoM, cargoGeo(2))];

  // the moving lights (light's contract: { pos, col, r, kind }, re-read every frame; the nearest are lit)
  const lampLights = [];
  const lightPool = Array.from({ length: 192 }, () => ({ pos: new THREE.Vector3(), col: new THREE.Vector3(), r: 3, kind: 'lantern' }));
  // the finale (play/finale-river.js): the lamps people carry and hang on boats and stalls go out with the town's, and come
  // back as the light passes: x, z where it set out from, y how far it has come, w how far gone out (0 as ever)
  const RUN = LIFE_RUN.value;
  const lampAt = (x, z) => 1 - RUN.w * (1 - THREE.MathUtils.smoothstep(RUN.y + 5 - Math.hypot(x - RUN.x, z - RUN.z), 0, 10));
  const addLight = (x, y, z, r, g, b, rad, kind = 'lantern') => {
    if (lampLights.length >= lightPool.length) return;
    if (RUN.w > 0) { const k = lampAt(x, z); if (k < 0.02) return; r *= k; g *= k; b *= k; }
    const L = lightPool[lampLights.length];
    L.pos.set(x, y, z); L.col.set(r, g, b); L.r = rad; L.kind = kind;
    lampLights.push(L);
  };


  const R = seeded(424242);
  const runs = laneRuns();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
  const _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const _a = { x: 0, z: 0, tx: 1, tz: 0 }, _b = { x: 0, z: 0, tx: 1, tz: 0 };
  const hitN = { d: 0 };

  // ---------------------------------------------------------------- whose lamps are lit
  // The light is the player's to carry (src/play/flame.js, asked through api.setLit). A house it has not reached has
  // nobody in it, nobody on the lane before it and no lamp on the water off it; once it has, its people come home, and
  // only then does everything that hangs on them follow: the shop boards, the stall, the neighbours talking, the smoke.
  let litTest = null, flameRef = null, townRef = null;
  const homesNow = new Map(); // house id → { rec, st: 0 dark, 1 lit, nobody back yet, 2 on their way, 3 in; t seconds so; fire: when the stove was lit }
  let homeRev = 0, bldN = -1, bldRev = 0, litShare = 1, everHome = false;
  const isHome = (id) => { if (!litTest || id == null) return true; const h = homesNow.get(id); return h ? h.st === 3 : !!litTest(id); };
  // the houses along the canals, by where they stand on them: { b, c, side, s }
  const rows = { rev: -1, L: [] };
  const rowsNow = () => {
    if (rows.rev === bldRev) return rows.L;
    rows.rev = bldRev; rows.L = [];
    for (const b of townRef?.buildings ?? []) {
      if (b.type !== 'house') continue;
      const h = nearestCanal(b.x, b.z, { d: 0 });
      if (h.canal && h.d < h.canal.hw + 14) rows.L.push({ b, c: h.canal, side: h.side, s: h.s });
    }
    return rows.L;
  };
  // the house a place on the bank belongs to: the nearest on that side, if there is one within 14 m along
  const houseBy = (o, c, side, s) => {
    if (o.hRev !== bldRev) {
      o.hRev = bldRev; o.hId = null;
      let bd = 14;
      for (const q of rowsNow()) {
        if (q.c !== c || q.side !== side) continue;
        const d = Math.max(0, Math.abs(q.s - s) - q.b.fp.hx);
        if (d < bd) { bd = d; o.hId = q.b.id; }
      }
    }
    return o.hId;
  };
  const homeBy = (o, c, side, s) => { if (!litTest) return true; const id = houseBy(o, c, side, s); return id != null && isHome(id); };
  // water between lit banks (or out past the last house): where a boat with a lamp may show itself
  const _wl = { rev: -1, m: new Map() };
  const waterLit = (c, s) => {
    if (!litTest) return true;
    if (_wl.rev !== homeRev + bldRev * 1e4) { _wl.rev = homeRev + bldRev * 1e4; _wl.m.clear(); }
    let a = _wl.m.get(c);
    if (!a) {
      _wl.m.set(c, (a = new Uint8Array(Math.ceil(c.length / 3) + 1).fill(1)));
      const near = rowsNow().filter((q) => q.c === c);
      for (let i = 0; i < a.length; i++) {
        let any = false, lit = false;
        for (const { b, s } of near) if (Math.abs(s - i * 3) < b.fp.hx + 9) { any = true; if (isHome(b.id)) lit = true; }
        a[i] = !any || lit ? 1 : 0;
      }
    }
    return a[Math.max(0, Math.min(a.length - 1, Math.round(s / 3)))] === 1;
  };
  // is this place in the camera's view this frame (r: how much room round it)? Behind a house counts as in view.
  const seenFr = new THREE.Frustum(), seenM = new THREE.Matrix4(), seenS = new THREE.Sphere();
  let seenOk = false;
  const look = () => {
    const cam = world.camera ?? null;
    seenOk = !!cam;
    if (cam) { cam.updateMatrixWorld(); seenFr.setFromProjectionMatrix(seenM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); }
  };
  const guests = []; let guestRev = -1;
  const sees = (x, z, r = 1.2, y = LANE_Y + 0.9) => { if (!seenOk) return true; seenS.center.set(x, y, z); seenS.radius = r; return seenFr.intersectsSphere(seenS); };
  // the water the player is carrying the light along, while the flame is in the hand: nothing but the one boatman on it
  const work = { on: false, x: 0, z: 0 };
  const findWork = () => {
    const F = flameRef, h = F?.hand;
    work.on = !!h?.on;
    if (!work.on) return;
    const n = F.eye?.on && F.eye.n ? F.eye.n : null, g = world.rig?.goal ?? null;
    if (n) { work.x = n.x; work.z = n.z; } else if (g) { work.x = g.x; work.z = g.z; }
  };
  const atWork = (x, z, r = 42) => work.on && Math.hypot(x - work.x, z - work.z) < r;

  // ---------------------------------------------------------------- bridges, and what grows on them
  const { bridges, scan: scanBridges, check: checkBridges } = createBridgeGreen({ group, onBridge: (br) => onBridge(br) });
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  const deckY = (br, z) => (br.arch ? bridgeDeckAt(br.arch, z) + 0.02 : LANE_Y);

  // ---------------------------------------------------------------- washing at the steps (河埠头) the canal walls bring
  // canal.js lays the flights; their landings, found once in its stone mesh, are where the women squat to wash, the
  // ones near houses, in the day and out of the rain
  const landings = [];
  let canalMesh = null, landScan = false, washHomes = -1;
  const scanLandings = () => {
    if (landScan) return;
    if (!canalMesh) { canalMesh = group.parent?.getObjectByName('canal'); if (!canalMesh) return; }
    landScan = true;
    const g = canalMesh.geometry, sz = g.attributes.aSize.array, va = g.attributes.aVar.array, ma = canalMesh.instanceMatrix.array;
    const treads = [];
    for (let i = 0; i < canalMesh.count; i++) {
      if (Math.abs(va[i * 4 + 3] - 3) > 0.1) continue;
      const x = ma[i * 16 + 12], y = ma[i * 16 + 13], z = ma[i * 16 + 14];
      if (Math.abs(sz[i * 3] - 0.99) > 0.03 || Math.abs(y - 0.01) > 0.04) { treads.push([x, y + 0.07, z]); continue; }
      const h = nearestCanal(x, z, { d: 0 });
      if (!h.canal) continue;
      landings.push({ c: h.canal, s: h.s, side: h.side, x, z, used: false, up: null, top: null });
    }
    // the tread above each landing (0.68 m off) and the top one of its flight
    for (const L of landings) {
      let dn = 1e9, ty = -1e9;
      for (const t of treads) {
        const d = Math.hypot(t[0] - L.x, t[2] - L.z);
        if (d > 3.2) continue;
        if (d < dn) { dn = d; L.up = t; }
        if (t[1] > ty) { ty = t[1]; L.top = t; }
      }
    }
  };
  const placeWashers = () => {
    // a washer at each landing within a short walk of a house, up to ten
    washHomes = homes.length;
    for (const L of landings) {
      if (L.used || washers.length >= 10) continue;
      if (!homes.some(([hx, hz]) => Math.hypot(hx - L.x, hz - L.z) < 26)) continue;
      if (bridges.some((br) => { _v.set(L.x, 0, L.z).applyMatrix4(br.inv); return Math.abs(_v.x) < br.W / 2 + 2.5 && Math.abs(_v.z) < br.reach + 1; })) continue;
      L.used = true;
      const c = L.c, hw = c.hw, sd = L.side;
      const p = sampleLine(c, L.s, sd * (hw - 0.42), _a);
      const w = { x: p.x, z: p.z, yaw: Math.atan2(-p.tz * sd, p.tx * sd), seed: R(), scale: 0.92 + R() * 0.06, gone: false, c, side: sd, s: L.s };
      // facing the water: toward the canal's middle line
      const q = sampleLine(c, L.s, 0, _b);
      w.yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const r = sampleLine(c, L.s, sd * (hw - 1.18), _b);
      w.rx = r.x; w.rz = r.z;
      if (L.up) { w.bx = L.up[0]; w.by = L.up[1]; w.bz = L.up[2]; }
      else { const b = sampleLine(c, L.s + 0.3, sd * (hw - 0.2), _b); w.bx = b.x; w.by = 0.08; w.bz = b.z; }
      w.L = L; w.beat = R() < 0.5; w.t = R() * 8; w.ph = R();
      washers.push(w);
      // half of them with a boat tied up at the mooring stone beside the flight
      const ms = L.s + (R() < 0.5 ? -2.9 : 2.9);
      if (hw >= 4 && R() < 0.5 && moored.length < 14 && !hfBerth(c, sd, ms) && !nearBridge(c, ms, sd * (hw - 0.85), 4.2) && !moored.some((b) => b.c === c && b.side === sd && Math.abs(b.s - ms) < 8)) {
        moored.push({ home: null, c, side: sd, s: ms, off: hw - 0.85, seed: R(), phase: R() * 10, yaw: R() < 0.5 ? 0 : Math.PI, cargo: R() < 0.5 ? 0 : 1 + Math.floor(R() * 4) });
      }
    }
  };

  // ---------------------------------------------------------------- boats under way
  const boatList = [];
  const longCanals = CANALS.filter((c) => c.length > 150);
  // what each carries: nothing (passengers under the awnings), rice, wine jars, greens, firewood; the first is worked
  // standing with the scull (摇橹) on the canal through the old town
  const CARGO = [3, 1, 2, 0, 4, 0, 1];
  const townHit = nearestCanal(-5, -12, { d: 0 }), townCanal = townHit.canal, townS = townHit.s;
  for (let i = 0; i < 7; i++) {
    const c = i === 0 && townCanal ? townCanal : longCanals[i % longCanals.length];
    const dir = i % 2 ? 1 : -1;
    const v = i === 0 ? 0.75 + R() * 0.15 : 0.9 + R() * 0.45;
    boatList.push({ c, dir, s: i === 0 ? Math.max(5, Math.min(c.length - 5, townS - dir * 25)) : R() * c.length, v, vNow: v, ph: R() * 10, lane: (0.2 + R() * 0.1) * c.hw, phase: R() * 10, seed: R(), x: 0, z: 0, cargo: CARGO[i], scull: i === 0 });
  }
  // moored boats: at the washing steps, or against the wall near a house
  const moored = [];
  const washers = [];
  // one fishing sampan out on the lake, a man with a rod and two cormorants on the gunwale
  const sampan = { x: -62, z: 148, yaw: 0, t: 0, seed: R() };
  // the pleasure boat (画舫): tied up across from the market by day; in the evening out on the town's stretch of the
  // main canal, slowly up and down it and turning at either end, and home again before midnight.
  // mode 0 moored, 1 under way (toward the stretch's end, or home), 2 turning about
  const HF = { c: townCanal, side: 1, ms: 0, sA: 0, sB: 0, s: 0, dir: 1, mdir: 1, v: 0, off: 0, mode: 0, turn: 0, ph: 0, x: 0, z: 0, yaw: 0 };
  if (townCanal) {
    HF.ms = Math.max(30, Math.min(townCanal.length - 30, townS + 34));
    HF.sA = Math.max(25, townS - 105); HF.sB = Math.min(townCanal.length - 25, townS + 125);
    HF.s = HF.ms; HF.ms0 = HF.ms; HF.off = HF.side * (townCanal.hw - 1.6);
  }
  // water stages built on the canals, and the stretch of water each one takes from the boats going by
  const stages = [], blocks = [];
  let stageT = 0;
  // a boat's lane offset (half-beam hb) kept off whatever stands out from a wall alongside it (a stage, a log raft,
  // a wharf's landing: bl.reach metres out from the wall's edge), eased in and out over 12 m
  const keepClear = (c, s, off, hb) => {
    for (const bl of blocks) {
      if (bl.c !== c) continue;
      const d = Math.abs(s - bl.s) - bl.hx, k = d < 0 ? 1 : Math.max(0, 1 - d / 12);
      const lim = c.hw - bl.reach - (typeof hb === 'function' ? hb(bl.side) : hb) - 0.35;
      if (k > 0 && off * bl.side > lim) off += (bl.side * lim - off) * k * k * (3 - 2 * k);
    }
    return off;
  };
  // the player's boat on the canal at this frame: which canal, how far along, how far out from the middle line
  const pbOn = { c: null, s: 0, off: 0 };
  const findPlayer = () => {
    const pb = api.playerBoat || (world.play?.boatState ?? null);
    pbOn.c = null;
    if (!pb || pb.x == null) return;
    const h = nearestCanal(pb.x, pb.z, { d: 0 });
    if (!h.canal || h.d > h.canal.hw) return;
    pbOn.c = h.canal; pbOn.s = h.s; pbOn.off = h.side * h.d;
  };
  // a boat (half-beam hb) coming up on the player's boat in its lane: over to the other half of the canal, or, with
  // no room to pass, slowing to a stop behind it. Returns the offset; pbSlow the speed factor
  let pbSlow = 1;
  const dodgePlayer = (c, s, dir, off, hb, b = null) => {
    pbSlow = 1;
    if (pbOn.c !== c) return off;
    const ahead = (pbOn.s - s) * dir, room = hb + 0.6 + 0.7;
    if (ahead < -5 || ahead > 26) return off;
    const k = ahead < 0 ? Math.max(0, 1 + ahead / 5) : Math.min(1, (26 - ahead) / 12);
    if (Math.abs(off - pbOn.off) > room) return off;
    const to = pbOn.off + (pbOn.off > 0 ? -room - 0.3 : room + 0.3), lim = b ? wallLim(b, to >= 0 ? 1 : -1) : c.hw - hb - 0.5;
    if (Math.abs(to) <= lim) return off + (to - off) * k * k * (3 - 2 * k);
    pbSlow = ahead > 0 ? Math.max(0, Math.min(1, (ahead - 7) / 10)) : 1;
    return off;
  };
  // the pleasure boat belongs to a town with its landing quarter lit; where the town has none of those houses, to any
  const LANDING = ['s6', 's7', 's8', 's9', 's10', 's11'];
  const landingLit = () => { if (!litTest) return true; const L = LANDING.map((id) => homesNow.get(id)).filter(Boolean); return L.length ? L.every((h) => h.st >= 2) : litShare > 0.25; };
  // room to turn: hull and scull are 14 m from the bow to the blade in a canal of 15, so only where nothing stands out
  // from either wall
  const turnRoom = (s) => {
    const c = HF.c;
    if (s < 12 || s > c.length - 12) return false;
    for (const q of landings) if (q.c === c && Math.abs(q.s - s) < 5) return false;
    for (const b of moored) if (!b.gone && b.c === c && Math.abs(b.s - s) < 6.5) return false;
    for (const bl of blocks) if (bl.c === c && Math.abs(bl.s - s) < bl.hx + 3) return false;
    for (const br of bridges) if (br.canal === c && Math.abs(br.s - s) < br.W / 2 + 9) return false;
    return true;
  };
  const hfRange = () => {
    // the lit water either side of its berth, each end drawn in to where it can turn
    let lo = HF.ms, hi = HF.ms;
    while (lo > HF.sA && waterLit(HF.c, lo - 3)) lo -= 3;
    while (hi < HF.sB && waterLit(HF.c, hi + 3)) hi += 3;
    while (lo < HF.ms - 1 && !turnRoom(lo)) lo += 1;
    while (hi > HF.ms + 1 && !turnRoom(hi)) hi -= 1;
    HF.lo = lo; HF.hi = hi;
  };
  const hfBerth = (c, side, s) => c === HF.c && side === HF.side && Math.abs(s - HF.ms) < 10;
  const evH = {};
  const emit = (name, e) => { const l = evH[name]; if (l) for (const f of l) f(e); };
  // how far a life boat's gear reaches from its middle line toward the wall on offset side sg (the boat's own +x
  // faces offset -dir): the scull's blade swings out to 1.72 on +x, the foot oar's to 1.58 on -x, the hull 0.63
  const gearTo = (b, sg) => (-b.dir * sg > 0 ? (b.scull ? 1.8 : 1.0) : (b.scull ? 0.68 : 1.62));
  const wallLim = (b, sg) => b.c.hw - gearTo(b, sg) - 0.15;
  const shut = { c: null, s0: 0, s1: 0 };
  const findShut = () => {
    const w = api.closeWater;
    shut.c = null;
    if (!w || w.s0 == null || w.s1 == null) return;
    shut.c = typeof w.canal === 'string' ? CANALS.find((k) => k.id === w.canal) || null : w.canal || null;
    shut.s0 = Math.min(w.s0, w.s1); shut.s1 = Math.max(w.s0, w.s1);
  };
  const onShut = (c, s, m) => shut.c === c && s > shut.s0 - m && s < shut.s1 + m;
  // a boat heading up to the shut water: how far it may still go before it stops, behind any already waiting
  const shutRoom = (b) => {
    if (shut.c !== b.c || onShut(b.c, b.s, 4)) return Infinity;
    const edge = b.dir > 0 ? shut.s0 - 4 : shut.s1 + 4, ahead = (edge - b.s) * b.dir;
    if (ahead < 0 || ahead > 80) return Infinity;
    let n = 0;
    for (const o of boatList) {
      if (o === b || o.c !== b.c || o.dir !== b.dir || onShut(o.c, o.s, 4)) continue;
      const a2 = (edge - o.s) * b.dir;
      if (a2 >= 0 && a2 < ahead) n++;
    }
    return ahead - 5 - 9 * n;
  };

  // ---------------------------------------------------------------- residents
  const walkers = [];
  const crewSites = [];
  const talkers = [];
  const homes = [];
  const homeLane = [];
  const runAt = (c, side, s) => {
    for (const r of runs) if (r.c === c && Math.sign(r.side) === Math.sign(side) && s >= r.s0 && s <= r.s1) return r;
    return null;
  };
  const strideFor = (v, role) => (role === 1 ? 0.36 + 0.14 * v : role === 17 ? 0.3 + 0.1 * v : role === 16 ? 0.5 + 0.12 * v : 0.44 + 0.17 * v);
  // men, porters, women, women with baskets, old men in gowns, children (16), old women with a stick (17)
  const roleFor = () => {
    const x = R();
    return x < 0.26 ? 0 : x < 0.42 ? 1 : x < 0.6 ? 2 : x < 0.72 ? 3 : x < 0.83 ? 4 : x < 0.93 ? 16 : 17;
  };
  // two or three neighbours stopped in the lane to talk
  const addTalkers = (x, z) => {
    if (talkers.length >= 30) return;
    const h = nearestCanal(x, z, { d: 0 });
    if (!h.canal) return;
    const r = runAt(h.canal, h.side, h.s);
    if (!r) return;
    const s = Math.max(r.s0 + 2, Math.min(r.s1 - 2, h.s + (R() - 0.5) * 8));
    const n = R() < 0.6 ? 2 : 3;
    const p = sampleLine(r.c, s, r.side * (r.c.hw + LANE_OFF + 0.35), _a);
    const cx = p.x, cz = p.z;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.6;
      const rad = 0.42 + R() * 0.12;
      const px = cx + Math.cos(a) * rad, pz = cz + Math.sin(a) * rad;
      const role = [0, 2, 3, 4, 1, 17, 2][Math.floor(R() * 7)];
      talkers.push({ home: curHome, x: px, z: pz, yaw: Math.atan2(cx - px, cz - pz) + (R() - 0.5) * 0.3, seed: R(), role: role === 1 ? 0 : role, scale: role === 17 ? 0.88 : role === 2 ? 0.9 + R() * 0.08 : 0.94 + R() * 0.12 });
      // a child hanging about its mother's knees
      if (role === 2 && R() < 0.5) {
        const ca = a + 0.6;
        talkers.push({ home: curHome, x: cx + Math.cos(ca) * (rad + 0.45), z: cz + Math.sin(ca) * (rad + 0.45), yaw: Math.atan2(cx - px, cz - pz) + (R() - 0.5) * 1.5, seed: R(), role: 16, scale: 0.6 + R() * 0.1 });
      }
    }
  };
  const addMooring = (x, z) => {
    if (moored.length >= 14) return;
    const h = nearestCanal(x, z, { d: 0 });
    if (!h.canal || h.canal.hw < 4) return;
    const s = h.s + (R() - 0.5) * 16;
    for (const b of moored) if (b.c === h.canal && b.side === h.side && Math.abs(b.s - s) < 8) return;
    const p = sampleLine(h.canal, s, h.side * (h.canal.hw - 1), _a);
    if (lakeDist(p.x, p.z) < 6 || Math.abs(p.x) > SITE - 8 || Math.abs(p.z) > SITE - 8) return;
    if (nearBridge(h.canal, s, h.side * (h.canal.hw - 0.85), 4.2) || hfBerth(h.canal, h.side, s)) return;
    // (a family's boat is tied up while nobody is looking: due, till then)
    const due = clock > 2;
    moored.push({ due, gone: due, home: curHome, c: h.canal, side: h.side, s, off: h.canal.hw - 0.85, seed: R(), phase: R() * 10, yaw: R() < 0.5 ? 0 : Math.PI, cargo: R() < 0.45 ? 0 : 1 + Math.floor(R() * 4) });
  };

  // pedlars (挑担): greens, tofu, sweets, each walking a lane and stopping at the doors along it
  const vendors = [];
  const BUYERS = [2, 3, 2, 4, 0];
  const addVendor = () => {
    // a lane of its own, long enough to walk, in front of some house
    let hl = null, r = null;
    for (let k = 0; k < 10 && !r; k++) {
      hl = homeLane[Math.floor(R() * homeLane.length)];
      r = hl && runAt(hl.c, hl.side, hl.s);
      if (r && !homeBy({}, hl.c, hl.side, hl.s)) r = null;
      if (r) { const p = sampleLine(hl.c, hl.s, hl.side * (hl.c.hw + LANE_OFF), _b); if (sees(p.x, p.z, 14)) r = null; }
      if (r && (r.s1 - r.s0 < 24 || vendors.some((o) => o.r === r))) r = null;
    }
    if (!r) return;
    const v = 0.78 + R() * 0.14, scale = 0.97 + R() * 0.06;
    const dir = R() < 0.5 ? 1 : -1;
    vendors.push({
      r, s: Math.max(r.s0 + 2, Math.min(r.s1 - 2, hl.s - dir * (6 + R() * 8))), dir, v, vNow: 0, wait: 0, phase: R() * TAU, seed: R(),
      role: 13 + vendors.length, scale, stride: strideFor(v, 1) * scale, state: 0, t: 0, cool: 2, stopS: NaN, door: null, buyT: 0,
      down: 0, sw: 0, turn: 0, off: LANE_OFF, yaw: 0, x: 0, z: 0,
      buyer: { on: false, stage: 0, x: 0, z: 0, dx: 0, dz: 0, yaw: 0, seed: 0, role: 2, scale: 1, phase: 0, t: 0, T: 1 },
    });
  };
  // the night market (夜市): a stall in every corridor bay without a bench (one in four, as house.js lays them out),
  // open from dusk to about eleven, each with its vendor and whoever stops to eat or buy
  const market = [];
  let stallsDirty = false, fxRef = null;
  const STALL_OFF = 1.05, BUY_OFF = 1.78;
  const layStalls = () => {
    stallsDirty = false;
    const old = market.splice(0);
    for (const st of old) { if (st.steam >= 0) fxRef?.removeSteam(st.steam); for (const w of st.slots) if (w) { w.shop = null; w.wait = 0; } }
    let n = 0;
    for (const r of corridors || []) {
      const span = r.s1 - r.s0, nB = Math.max(1, Math.round((span - 0.3) / 3.4)), step = (span - 0.3) / nB;
      for (let k = 2; k < nB && market.length < stalls.cap; k += 4) {
        const sc = r.s0 + 0.15 + (k + 0.5) * step;
        if (landings.some((L) => L.c === r.canal && L.side === r.sgn && Math.abs(L.s - sc) < 3)) continue;
        if (nearBridge(r.canal, sc, r.sgn * (r.canal.hw + 1), 3)) continue;
        const h = hash1(sc * 1.37 + n * 7.1);
        const prev = old.find((o) => o.c === r.canal && o.side === r.sgn && Math.abs(o.s - sc) < 0.5);
        const at = sampleLine(r.canal, sc, r.sgn * (r.canal.hw + STALL_OFF), _b);
        market.push({
          c: r.canal, side: r.sgn, s: sc, trade: [0, 3, 1, 2, 1, 0, 2, 3][n % 8], seed: h,
          open: 17.2 + hash1(h * 91.3) * 0.9, close: 22.3 + hash1(h * 47.9) * 0.9,
          role: [2, 0, 4, 2, 0][n % 5], k: prev ? prev.k : 0, slots: [null, null, null], on: false, steam: -1, x: at.x, z: at.z, yaw: 0,
        });
        n++;
      }
    }
  };
  // the covered corridors (廊棚) over the bank ({canal, sgn, s0, s1}, from the town's layout): nothing perches on the
  // coping under them, and their 美人靠 benches (in bays of the posts, as house.js lays them out) are seats
  let corridors = null, underWalk = null;
  const benches = [], sitters = [];
  const underCorridor = (c, side, s, pad) => {
    if (corridors) for (const r of corridors) if (r.canal === c && r.sgn === side && s > r.s0 - pad && s < r.s1 + pad) return true;
    return false;
  };
  // Called again whenever the corridors change (a corridor grows when the player builds beside it): the benches are
  // laid out afresh, and whoever sat on one, the cat included, keeps to the nearest bench of the same corridor
  const setCorridors = (spans) => {
    corridors = spans || [];
    underWalk = corridorClear(corridors);
    benches.length = 0;
    stallsDirty = true;
    for (const r of corridors) {
      const span = r.s1 - r.s0, nB = Math.max(1, Math.round((span - 0.3) / 3.4)), step = (span - 0.3) / nB;
      for (let k = 0; k < nB; k++) if (k % 4 !== 2) benches.push({ c: r.canal, side: r.sgn, s: r.s0 + 0.15 + (k + 0.5) * step, half: (step - 0.32) / 2, used: false });
    }
    const rebench = (c, side, s, minHalf) => {
      let best = null, bd = 4;
      for (const b of benches) {
        if (b.used || b.c !== c || b.side !== side || b.half <= minHalf) continue;
        const d = Math.abs(b.s - s);
        if (d < bd) { bd = d; best = b; }
      }
      if (best) best.used = true;
      return best;
    };
    for (const k of catList) {
      if (k.bench) {
        const b = rebench(k.c, k.side, k.s, 0.4);
        if (b) { k.lo = b.s - b.half + 0.22; k.hi = b.s + b.half - 0.22; k.s = Math.min(k.hi, Math.max(k.lo, k.s)); }
        else { k.bench = false; k.off = k.c.hw + 0.26; k.y = LAND_Y + 0.08; k.lo = 3; k.hi = k.c.length - 3; }
      }
      // a cat on the coping with a corridor now built over it moves out from under it
      if (!k.bench && k.wall) for (const r of corridors) {
        if (r.canal !== k.c || r.sgn !== k.side || k.s < r.s0 - 0.6 || k.s > r.s1 + 0.6) continue;
        const a = r.s0 - 1.5, b = r.s1 + 1.5;
        k.s = Math.min(k.hi, Math.max(k.lo, k.s - a < b - k.s && a > k.lo ? a : b));
      }
    }
    for (let i = sitters.length - 1; i >= 0; i--) {
      const q = sitters[i], b = rebench(q.b.c, q.b.side, q.b.s + q.ds, 0.5);
      if (b) { q.ds = Math.max(-0.5, Math.min(0.5, q.ds / Math.max(q.b.half, 0.5))) * b.half; q.b = b; }
      else sitters.splice(i, 1);
    }
    // egrets already standing where a corridor now is fly off to somewhere else
    for (const b of birdList) {
      if (!b.c || !(underCorridor(b.c, b.side, b.s, 1.5) || byHouses(b.x, b.z))) continue;
      for (let k = 0; k < 12; k++) { const to = egretSpot(); if (to) { Object.assign(b, to); break; } }
    }
    // a resident or two sitting on a bench, turned round to look at the water
    const free = benches.filter((b) => !b.used && b.half > 0.5);
    while (sitters.length < 2 && free.length > 1) {
      const b = free.splice(Math.floor(R() * free.length), 1)[0];
      b.used = true;
      const role = sitters.some((q) => q.role === 0) ? (R() < 0.5 ? 2 : 17) : 0, scale = role === 0 ? 0.95 + R() * 0.08 : 0.9 + R() * 0.06;
      sitters.push({ b, ds: (R() - 0.5) * b.half, role, scale, seed: R(), x: 0, z: 0, yaw: 0 });
    }
  };
  // cats: one asleep on a corridor's bench (or, where there is none, on the canal wall's coping), now and then
  // getting up to walk along it; one on the top step of a flight down to the water
  const catList = [];
  let catsPlaced = false;
  const placeCats = () => {
    if (catsPlaced || homeLane.length < 4 || !landScan || !corridors) return;
    catsPlaced = true;
    const bench = benches.find((b) => !b.used && b.half > 0.4);
    if (bench) {
      bench.used = true;
      catList.push({ c: bench.c, side: bench.side, s: bench.s, lo: bench.s - bench.half + 0.22, hi: bench.s + bench.half - 0.22, off: bench.c.hw + 0.37, bench: true, wall: true, x: 0, y: LANE_Y + 0.47, z: 0, yaw: R() * TAU, dir: 1, state: 0, t: 25 + R() * 30, ph: 0, seed: 0.1 + R() * 0.25 });
    }
    for (let k = 0; k < homeLane.length && catList.length < 1; k++) {
      const hl = homeLane[(k * 7 + 3) % homeLane.length];
      if (!hl || hl.c.hw < 3) continue;
      const s = hl.s + 2.5;
      if (nearBridge(hl.c, s, hl.side * (hl.c.hw + 0.3), 4) || underCorridor(hl.c, hl.side, s, 3)) continue;
      catList.push({ c: hl.c, side: hl.side, s, lo: 3, hi: hl.c.length - 3, off: hl.c.hw + 0.26, wall: true, x: 0, y: LAND_Y + 0.08, z: 0, yaw: R() * TAU, dir: 1, state: 0, t: 25 + R() * 30, ph: 0, seed: 0.1 + R() * 0.25 });
    }
    const L = landings.find((q) => q.used && q.top) || landings.find((q) => q.top);
    if (L) catList.push({ c: L.c, side: L.side, s: L.s, lo: L.s, hi: L.s, wall: false, x: L.top[0], y: L.top[1], z: L.top[2], yaw: R() * TAU, dir: 1, state: 0, t: 30 + R() * 40, ph: 0, seed: 0.45 + R() * 0.5 });
  };

  // ---------------------------------------------------------------- birds
  const birdList = [];
  let egretTick = 0;
  // a wary bird: the quays before the houses are not for it
  const byHouses = (x, z) => (townRef?.buildings ?? []).some((b) => b.fp && Math.hypot(b.x - x, b.z - z) < 13);
  const egretSpot = () => {
    if (R() < 0.6) {
      const c = CANALS[Math.floor(R() * CANALS.length)];
      const side = R() < 0.5 ? -1 : 1;
      const s = 4 + R() * (c.length - 8);
      if (underCorridor(c, side, s, 1.5)) return null;
      const p = sampleLine(c, s, side * (c.hw + 0.22), _b);
      if (Math.abs(p.x) > SITE - 5 || Math.abs(p.z) > SITE - 5 || lakeDist(p.x, p.z) < 6 || byHouses(p.x, p.z)) return null;
      return { x: p.x, z: p.z, y: LAND_Y + 0.08, yaw: Math.atan2(p.tz * side, -p.tx * side) + (R() - 0.5) * 0.8, wade: false, c, side, s };
    }
    for (let k = 0; k < 40; k++) {
      const x = (R() * 2 - 1) * SITE, z = (R() * 2 - 1) * SITE;
      const ld = lakeDist(x, z);
      if (ld > -3 && ld < -0.5) return { x, z, y: -0.2, yaw: R() * TAU, wade: true, c: null, side: 0, s: 0 };
    }
    return null;
  };
  for (let i = 0; i < 20; i++) {
    const s = egretSpot();
    if (s) birdList.push({ ...s, fly: null, t: 10 + R() * 50, phase: R() * 10, seed: R() });
  }
  // ducks and geese: small flocks paddling along the canals, close to one wall, the young ones trailing
  // in single file (a duck and her young, or geese) or a loose V; one flock out on the lake, wide of the sampan
  const flocks = [];
  const addFlock = (goose, n, v, c, lake = false) => {
    const members = [];
    for (let i = 0; i < n; i++) {
      const rank = Math.ceil(i / 2), sd = i % 2 ? 1 : -1;
      members.push(v
        ? { back: rank * 0.62 + R() * 0.18, lat: sd * rank * 0.36 + (R() - 0.5) * 0.1, phase: R() * 10, seed: R(), wob: R() * 10, x: 0, z: 0 }
        : { back: i === 0 ? 0 : 0.5 + i * 0.6 + R() * 0.3, lat: (R() - 0.5) * 0.3, phase: R() * 10, seed: R(), wob: R() * 10, x: 0, z: 0 });
    }
    flocks.push({ c, lake, s: c ? 20 + R() * (c.length - 40) : 0, a: R() * TAU, dir: R() < 0.5 ? 1 : -1, side: R() < 0.5 ? -1 : 1, v: 0.32 + R() * 0.12, pause: 0, goose, members, t: 30 + R() * 60, part: 0, sleep: 0 });
  };
  {
    // not on the north canal nor the south canal's west side, where lotus and sweet flag grow out from the walls
    const wide = CANALS.filter((c) => c.hw >= 3 && c.length > 60 && c.id !== 'north');
    const pick = () => wide[Math.floor(R() * wide.length)] || CANALS[0];
    addFlock(false, 6, false, townCanal && townCanal.hw >= 3 && townCanal.id !== 'north' ? townCanal : pick());
    if (townCanal && flocks[0].c === townCanal) flocks[0].s = Math.max(20, Math.min(townCanal.length - 20, townS - 14));
    addFlock(false, 5, true, pick());
    addFlock(true, 4, false, pick());
    addFlock(true, 7, true, null, true);
    for (const fl of flocks) if (fl.c && fl.c.id === 'south') fl.side = 1;
  }

  const boatU = water?.uniforms?.uBoats?.value;
  let clock = 0;
  // every hull on the canals this frame in canal terms, for the ducks: { c, s, off, hs (half length along), hl (half
  // width across, gear included) }
  const dHulls = [], dhPool = [];
  let dhn = 0;
  const _dh = { d: 0 };
  const addHull = (c, s, off, hs, hl) => {
    const h = dhPool[dhn] || (dhPool[dhn] = {});
    dhn++;
    h.c = c; h.s = s; h.off = off; h.hs = hs; h.hl = hl;
    dHulls.push(h);
  };
  // a capsule (centre, heading, half length, half beam) laid on whichever canal it floats in
  const addCapsule = (x, z, fx, fz, half, hb) => {
    const hit = nearestCanal(x, z, _dh);
    if (!hit.canal || hit.d > hit.canal.hw + 1) return;
    const t = sampleLine(hit.canal, hit.s, 0, _a);
    const ca = Math.abs(fx * t.tx + fz * t.tz), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    addHull(hit.canal, hit.s, hit.side * hit.d, ca * half + sa * hb, sa * half + ca * hb);
  };
  // a bird's offset from its place in the flock after a fright: thrown off at speed, slowing, then drifting back
  const _fo = { x: 0, z: 0 };
  const fright = (m, dt) => {
    if (m.ox == null) { m.ox = 0; m.oz = 0; m.vx = 0; m.vz = 0; m.fl = 0; }
    m.ox += m.vx * dt; m.oz += m.vz * dt;
    const dv = Math.exp(-dt * 1.2);
    m.vx *= dv; m.vz *= dv;
    if (m.fl > 0) m.fl -= dt;
    else { const dr = Math.exp(-dt * 0.22); m.ox *= dr; m.oz *= dr; }
    _fo.x = m.ox; _fo.z = m.oz;
    return _fo;
  };
  const buildHulls = () => {
    dHulls.length = 0; dhn = 0;
    for (const b of boatList) if (b.here !== false) addHull(b.c, b.s, b.offNow ?? 0, 4.4, 1.3);
    for (const f of ferries) addCapsule(f.x, f.z, Math.sin(f.yaw), Math.cos(f.yaw), 3.3, 1.1);
    for (const b of moored) if (!b.gone) addHull(b.c, b.s, b.side * b.off, 4.2, 0.9);
    if (HF.c && HF.here) addHull(HF.c, HF.s, HF.off, 6.2, 1.7);
    for (const t of trips) addHull(t.c, t.s, t.off, 4.9, 1.5);
    const pb = playerW();
    if (pb.on) addCapsule(pb.x, pb.z, pb.fx, pb.fz, 3.3, 0.63 + 0.45);
    for (const h of api.hulls) addCapsule(h.x, h.z, h.fx ?? 0, h.fz ?? 1, h.half ?? 3.3, h.hb ?? 0.63);
  };
  const _pbW = { on: false, rowing: false, x: 0, z: 0, fx: 0, fz: 1, v: 0 };
  const playerW = () => {
    const pb = api.playerBoat || (world.play?.boatState ?? null);
    _pbW.on = !!(pb && pb.x != null);
    _pbW.rowing = _pbW.on && (api.playerBoat ? true : world.play?.mode === 'boat');
    if (_pbW.on) { _pbW.x = pb.x; _pbW.z = pb.z; _pbW.fx = Math.sin(pb.h || 0); _pbW.fz = Math.cos(pb.h || 0); _pbW.v = Math.hypot(pb.vx || 0, pb.vz || 0); }
    return _pbW;
  };
  // the passing cargo boat (the game's trader), told of each visit by api.cargo: it sails in from upstream to where
  // the game moors it, lies there while its goods are on offer with the boatman ashore at the head of a gangplank,
  // and goes on downstream. Its piles are the lots left in sixths of what it came with; a sale takes a unit off in a
  // puff of dust and the boatman bows
  const trips = [];
  const GOODS = ['wood', 'brick', 'rice'];
  const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere();
  const camSees = (x, z) => {
    const cam = world.camera ?? null;
    if (!cam) return true;
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _fr.setFromProjectionMatrix(_pm);
    _sph.center.set(x, 1.2, z); _sph.radius = 6;
    return _fr.intersectsSphere(_sph);
  };
  const setUnits = (t, tr) => {
    GOODS.forEach((g, k) => {
      let n = 0;
      for (const o of tr?.offers || []) if (o.good === g) n += o.left * (o.bulk ? 3 : 1);
      t.l0[k] = Math.max(t.l0[k], n);
      const u = t.l0[k] > 0 ? Math.ceil((6 * n) / t.l0[k] - 1e-6) : 0;
      if (u < t.units[k]) t.drops.push([k, u]);
      t.units[k] = u;
    });
  };
  const newTrip = (tr) => {
    const h = nearestCanal(tr.x, tr.z, { d: 0 });
    if (!h.canal) return null;
    const c = h.canal, side = h.side;
    const dirS = Math.sin(tr.yaw) * h.tx + Math.cos(tr.yaw) * h.tz >= 0 ? 1 : -1;
    // under way in a lane off the bank side's wall by its scull's reach, nearer the middle on a narrow canal; the
    // bank on the hull's +x side when that is -dirS
    const sxp = -dirS * side;
    const t = {
      c, side, dirS, sxp, sM: h.s, offM: side * h.d, s: h.s, off: side * h.d, v: 0, ph: 0, phase: 'moored', t: 9, visit: tr.visit,
      seed: hash1(tr.visit * 3.7 + 0.2), l0: [0, 0, 0], units: [0, 0, 0], drops: [], x: tr.x, z: tr.z, yaw: tr.yaw, slot: -1,
      offL: side * Math.max(0, Math.min(c.hw * 0.45, c.hw - (sxp > 0 ? 2.3 : 1.5) - 0.2)),
      man: { a: 1, x: tr.x, z: tr.z, yaw: 0, ph: 0, bowT: 9 }, arrived: false, cover: 0, D: 0, T: 1, pt: 1, wait: 0,
      block: { c, side, s: h.s, hx: 4.8, reach: 2.9 }, blocking: false, path: null, manL: 1, plankZ: null, face: 0,
    };
    berth(t);
    setUnits(t, tr);
    t.drops.length = 0;
    return t;
  };
  const manLen = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); return L; };
  // How it lies at its mooring and the boatman's way ashore, in the boat's frame. Off whatever stands out from the
  // wall alongside (a fisher's landing stone, the town's flights down to the water, a log raft, a stage), and if
  // that is steps, he goes over the side onto them and up; else over a gangplank onto the bank, through a gap in the
  // 美人靠 where a corridor stands over it; else he stays aboard. It may lie up to 1.5 m along from where the game put
  // it to find a way.
  const gunY = (z) => { const u = Math.abs(z) / 4.5; return 0.65 + 0.3 * Math.pow(u, 2.4); };
  const gunX = (z) => { const u = z / 4.5; return 1.3 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.6 : 3.4))) - 0.16; };
  const berth = (t) => {
    scanLandings();
    const { c, side, sxp: sx } = t, hw = c.hw, outs = [];
    const onWall = (s, off, y) => { const p = sampleLine(c, s, side * (hw - off), _b); return [p.x, y, p.z]; };
    for (const L of landings) {
      if (L.c !== c || L.side !== side || !L.top) continue;
      const sT = nearestCanal(L.top[0], L.top[2], { d: 0 }).s;
      const steps = [[L.x, 0.1, L.z], ...(L.up ? [[L.up[0], L.up[1], L.up[2]]] : []), [L.top[0], L.top[1], L.top[2]], onWall(sT + Math.sign(sT - L.s) * 0.5, -0.5, LANE_Y)];
      outs.push({ s0: Math.min(L.s, sT) - 0.7, s1: Math.max(L.s, sT) + 0.7, reach: 1.05, sStep: L.s, steps });
    }
    for (const st of stages) if (st.c === c && st.side === side) outs.push({ s0: st.s - st.hx, s1: st.s + st.hx, reach: st.reach });
    if (townRef) for (const b of townRef.buildings) {
      if (b.type !== 'timber' && b.type !== 'wharf') continue;
      const h = nearestCanal(b.x, b.z, { d: 0 });
      if (h.canal !== c || h.side !== side || (b.type === 'timber' && hw < 4.5)) continue;
      const hx = (b.fp?.hx ?? 2) + 0.5, o = { s0: h.s - hx, s1: h.s + hx, reach: b.type === 'timber' ? 3.6 : 1.3 };
      // the fisher's landing (trades.js): six granite steps down the wall from beside the house to a stone at the water
      if (b.type === 'wharf' && b.fp && b.spec) {
        const sw = b.spec.seed % 2 ? 1 : -1, cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), base = b.y ?? LAND_Y;
        const sAt = (lx) => nearestCanal(b.x + lx * cy + b.fp.hz * sy, b.z - lx * sy + b.fp.hz * cy, { d: 0 }).s;
        const sS = sAt(sw * (b.fp.hx - 3.52)), sM = sAt(sw * (b.fp.hx - 2.56)), sT = sAt(sw * (b.fp.hx - 1.6));
        o.sStep = sS;
        o.steps = [onWall(sS, 0.65, base - LAND_Y + 0.12), onWall(sM, 0.55, base - 0.8), onWall(sT, 0.55, base - 0.2), onWall(sT + Math.sign(sT - sS) * 0.3, -0.6, LANE_Y)];
      }
      outs.push(o);
    }
    // the corridors' bays with no bench (house.js's plans, in each house's frame)
    const gaps = [];
    if (townRef) for (const b of townRef.buildings) {
      const bays = b.spec?.corridor?.bays;
      if (!bays || Math.hypot(b.x - t.x, b.z - t.z) > 30) continue;
      const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
      for (const y of bays) {
        if (y.bench) continue;
        const lx = (y.a[0] + y.b[0]) / 2, lz = (y.a[1] + y.b[1]) / 2, h = nearestCanal(b.x + lx * cy + lz * sy, b.z - lx * sy + lz * cy, { d: 0 });
        if (h.canal === c && h.side === side) gaps.push([h.s]);
      }
    }
    const covered = (s) => corridors?.some((r) => r.canal === c && r.sgn === side && s > r.s0 - 0.4 && s < r.s1 + 0.4);
    const sOf = (sM, z) => sM + t.dirS * z;
    let best = null;
    for (const dl of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const sM = t.sM + dl;
      let reach = 0, step = null;
      for (const o of outs) {
        if (o.s1 < sM - 4.8 || o.s0 > sM + 4.8) continue;
        reach = Math.max(reach, o.reach);
        if (o.steps && Math.abs(o.sStep - sM) < 3.6) step = o;
      }
      if (step && step.reach >= reach) { best = { dl, reach, step }; break; }
      if (reach > 0) { best ??= { dl, reach }; continue; }
      // a gangplank: as near the stern as it will go onto open bank, or through the middle of a gap in the railing
      let zg = null;
      for (let z = -2.95, i = 0; i < 26 && zg == null; i++, z = -2.95 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.25) {
        if (z >= -3.4 && z <= 2.6 && !covered(sOf(sM, z))) zg = z;
      }
      for (const [g] of gaps) {
        const z = (g - sM) * t.dirS;
        if (z >= -3.4 && z <= 2.6 && (zg == null || Math.abs(z + 2.95) < Math.abs(zg + 2.95))) zg = z;
      }
      if (zg != null) { best = { dl, reach: 0, zg }; break; }
      best ??= { dl, reach: 0 };
    }
    t.sM += best.dl;
    t.s = t.sM;
    const lie = hw - Math.max(1.5, best.reach + 1.3 + 0.12);
    t.offM = side * lie; t.off = t.offM;
    t.block.s = t.sM; t.block.reach = hw - lie + 1.4;
    // into the boat's frame as it lies moored
    const p = sampleLine(c, t.sM, t.offM, _a), yaw = Math.atan2(p.tx * t.dirS, p.tz * t.dirS), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const loc = ([x, y, z]) => [(x - p.x) * cy - (z - p.z) * sy, y, (x - p.x) * sy + (z - p.z) * cy];
    const P = [[-0.38, 0.66, -2.75], [sx * 0.8, 0.69, -2.95]];
    // along the gunwale, round the cabin and the goods
    const along = (z) => { for (let k = 0; k <= 3; k++) { const zz = -2.95 + ((z + 2.95) * k) / 3; P.push([sx * gunX(zz), gunY(zz), zz]); } };
    t.plankZ = null;
    if (best.step) {
      const S = best.step.steps.map(loc), z0 = Math.max(-3.4, Math.min(3.4, S[0][2]));
      if (Math.abs(z0 + 2.95) > 0.3) along(z0);
      else P.push([sx * gunX(z0), gunY(z0), z0]);
      P.push(...S);
    } else if (best.zg != null) {
      const z = best.zg, s = sOf(t.sM, z);
      if (Math.abs(z + 2.95) > 0.3) along(z);
      t.plankZ = Math.round((z + 4) * 4) / 4 - 4;
      P.push([sx * 2.3, LANE_Y + 0.03, t.plankZ], covered(s) ? [sx * 3.0, LANE_Y, t.plankZ] : [sx * 2.8, LANE_Y, t.plankZ + 0.7]);
    }
    t.path = P; t.manL = Math.max(0.5, manLen(P));
    const E = P[P.length - 1];
    t.face = P.length > 2 ? Math.atan2(-E[0], 0.6 - E[2]) : sx * Math.PI / 2;
  };
  // the run in: from D metres upstream to the mooring in T seconds, slowing all the way
  const aim = (t, D, T) => { t.D = Math.max(0, D); t.T = T > 0 ? T : t.D / 3.2 + 1.5; t.pt = 0; t.s = t.sM - t.dirS * t.D; t.off = t.offL; };
  // how far upstream of its mooring a boat is out of the camera's sight (up to max m, or the canal's end)
  const outOfSight = (t, max) => {
    for (let d = 20; d <= max; d += 5) {
      const s0 = t.sM - t.dirS * d;
      if (s0 < 3 || s0 > t.c.length - 3) return Math.max(8, d - 5);
      const q = sampleLine(t.c, s0, t.offL, _b);
      if (!camSees(q.x, q.z)) return d;
    }
    return max;
  };
  // the next boat seen coming before the game has it in, so it is alongside as the gong goes: when it will come (the
  // game's next, put to the morning if it falls out of the day), and where (the game's coming; failing that where
  // the last one lay, or off the town's heart)
  let preT = 0, waitTrip = null, waitT = 0;
  const tradeOk = (tr) => {
    if (!litTest) return true;
    if (tr?.x == null || atWork(tr.x, tr.z, 60)) return false;
    const h = nearestCanal(tr.x, tr.z, { d: 0 });
    return !!h.canal && waterLit(h.canal, h.s) && homeBy({}, h.canal, h.side, h.s);
  };
  const preStart = (dt) => {
    if (waitTrip && (waitT -= dt) < 0) { waitT = 1; const tr = waitTrip; if (!tr.present) waitTrip = null; else if (tradeOk(tr)) api.cargo({ phase: 'arrive', trader: tr }); }
    if ((preT -= dt) > 0 || trips.length > 1 || trips.some((q) => q.phase !== 'out')) return;
    preT = 0.25;
    const g = world.game ?? null;
    if (!g?.speed || world.play?.mode === 'festival' || document.getElementById('lr-title')) return;
    const tr = g.trader;
    if (!tr || tr.present || tr.next == null) return;
    const H = (g.day - 1) * 24 + g.dayFrac * 24;
    let n = tr.next;
    const hr = n - Math.floor(n / 24) * 24;
    if (hr < 5.5) n = Math.floor(n / 24) * 24 + 5.5;
    else if (hr >= 19) n = Math.floor(n / 24) * 24 + 29.5;
    const rt = (n - H) / (0.1 * g.speed);
    if (rt > 45 || rt < 2) return;
    let m = tr.coming || tr;
    if (m.x != null && !tradeOk(m)) return;
    if (!tr.coming && !tr.visit) {
      const h = nearestCanal(HEART[0], HEART[1], { d: 0 });
      if (!h.canal) return;
      const off = h.canal.hw - 1.5;
      m = { x: h.px - h.tz * h.side * off, z: h.pz + h.tx * h.side * off, yaw: Math.atan2(h.tx, h.tz) };
    }
    const t = newTrip({ x: m.x, z: m.z, yaw: m.yaw, visit: (tr.visit || 0) + 1, offers: [] });
    if (!t) return;
    const D = outOfSight(t, 70);
    if (rt > D / 2 + 3) return;
    t.phase = 'in'; t.arrived = false; t.cover = 1; t.man.a = 0;
    aim(t, D, rt);
    trips.push(t);
  };
  // the residents who notice: the one called on (the card opened on them) stops, turns to the camera and bows,
  // then goes on; the one or two on the bank nearest the player's boat turn their heads to watch it by
  let attPid = null, attT = 0, frameN = 0;
  const ATT_T = 3.8;
  const watch = [null, null];
  let watchT = 0;
  // aPose.w packed for the shader: -(1000·bow + 10·weight + 5 + head turn), bow and weight in twentieths
  const lookW = (o, on, tx, tz, bow, dt) => {
    if (o.lw == null) { o.lw = 0; o.lk = 0; }
    if (on) {
      let a = Math.atan2(tx - o.x, tz - o.z) - o.yaw;
      a = Math.max(-1.15, Math.min(1.15, Math.atan2(Math.sin(a), Math.cos(a))));
      o.lk += (a - o.lk) * Math.min(1, dt * 4);
    }
    o.lw = Math.max(0, Math.min(1, o.lw + (on ? dt * 2.5 : -dt * 1.4)));
    const iw = Math.round(o.lw * 20), ib = Math.round(Math.max(0, Math.min(1, bow)) * 20);
    return iw || ib ? -(1000 * ib + 10 * iw + 5 + o.lk) : 0;
  };
  // the one or two nearest who can see the boat, those already watching kept a while longer
  const pickWatch = (pb, dt) => {
    watchT = pb.rowing && pb.v > 0.4 ? 2.5 : watchT - dt;
    if (watchT <= 0) { watch[0] = watch[1] = null; return; }
    let a = null, b = null, da = 1e9, db = 1e9;
    const consider = (o) => {
      const dx = o.x - pb.x, dz = o.z - pb.z;
      if (Math.abs(dx) > 12 || Math.abs(dz) > 12) return;
      const kept = o === watch[0] || o === watch[1];
      const d = pbDist(pb, o.x, o.z) - (kept ? 2 : 0);
      if (d > 9) return;
      let r = Math.atan2(-dx, -dz) - o.yaw;
      r = Math.atan2(Math.sin(r), Math.cos(r));
      if (Math.abs(r) > (kept ? 2.2 : 1.8)) return;
      if (d < da) { b = a; db = da; a = o; da = d; } else if (d < db) { b = o; db = d; }
    };
    for (const w of walkers) if (!w.out && !w.gone && !w.cross && !w.hop) consider(w);
    for (const t of talkers) if (!t.gone) consider(t);
    for (const q of sitters) if (q.seen === frameN - 1) consider(q);
    watch[0] = a; watch[1] = b;
  };
  // a duck's distance from the player's hull (its keel line, 3.3 either way of the middle)
  const pbDist = (pb, x, z) => {
    const dx = x - pb.x, dz = z - pb.z;
    const t = Math.max(-3.3, Math.min(3.3, dx * pb.fx + dz * pb.fz));
    return Math.hypot(dx - pb.fx * t, dz - pb.fz * t);
  };
  // the ducks' lateral place pushed clear of every hull alongside, to whichever side has room
  const clearHulls = (c, s, lat) => {
    for (let j = 0; j < dHulls.length; j++) {
      const h = dHulls[j];
      if (h.c !== c) continue;
      const ds = Math.abs(s - h.s);
      if (ds > h.hs + 2.5) continue;
      const w = h.hl + 0.55, rel = lat - h.off;
      if (Math.abs(rel) >= w) continue;
      let sd = rel >= 0 ? 1 : -1;
      if (Math.abs(h.off + sd * w) > c.hw - 0.3) sd = -sd;
      const k = Math.min(1, Math.max(0, (h.hs + 2.5 - ds) / 2.2));
      lat += (h.off + sd * w - lat) * k * k * (3 - 2 * k);
    }
    return Math.max(-(c.hw - 0.3), Math.min(c.hw - 0.3, lat));
  };
  // the player's boat on them: every bird off across the water, wings going, then back together
  const scatter = (fl, pb) => {
    let cx = 0, cz = 0;
    for (const m of fl.members) {
      cx += m.x; cz += m.z;
      // off to the side of the boat's line, those ahead of the bow a little on ahead as well
      const dx = m.x - pb.x, dz = m.z - pb.z, t = dx * pb.fx + dz * pb.fz;
      let ax = dx - pb.fx * Math.max(-3.3, Math.min(3.3, t)), az = dz - pb.fz * Math.max(-3.3, Math.min(3.3, t));
      if (Math.hypot(ax, az) < 0.3) { const sd = hash1(m.seed * 2.3) < 0.5 ? 1 : -1; ax = -pb.fz * sd; az = pb.fx * sd; }
      const al = Math.hypot(ax, az);
      ax = ax / al + (t > 3.3 ? pb.fx * 0.4 : 0); az = az / al + (t > 3.3 ? pb.fz * 0.4 : 0);
      // (hash, not R: the town's seeded stream is never drawn on at play time)
      const h = (k) => hash1(m.seed * k + clock * 0.731);
      const sp = 2.6 + h(3.1) * 1.6;
      m.vx = (ax + (h(5.7) - 0.5) * 0.6) * sp; m.vz = (az + (h(7.3) - 0.5) * 0.6) * sp;
      m.fl = 0.8 + h(9.9) * 1.0;
    }
    cx /= fl.members.length; cz /= fl.members.length;
    setRipple(cx, cz, U.uTime.value, fl.goose ? 1.6 : 1.2, 0.9);
    fl.cd = 4; fl.sleep = 0;
    emit('squawk', { x: cx, z: cz, goose: fl.goose, n: fl.members.length });
  };
  let wi = 0;
  const wake = (x, z, yaw, kind, size, k, seed, speed) => {
    if (wi >= wakes.cap) return;
    wakes.a.setXYZW(wi, x, z, yaw, kind); wakes.b.setXYZW(wi, size, k, seed, speed); wi++;
  };
  const cats = mk(catGeo(), 4, true, 'cats', 4);
  const meshes = [people, peopleFar, peopleVFar, loads, loadsFar, handLamps, handLampsFar, oars, oarsFar, boats, huafang, cargoM, stalls, birds, ducks, ducksFar, cats];
  // one person into whichever of the three meshes their distance from the camera calls for (the pose is in _m)
  let ni = 0, nf = 0, nv = 0;
  let PEOPLE_LOD = 40, PEOPLE_LOD2 = 65;
  // how far gone from sight the next body is, and what is on its back (aKit); set before putP, spent by it
  let kHide = 0, kBack = 0, kPull = 0;
  // a hull lying right under the eye goes whole, and comes back once the eye has moved off: never a haze of dots across
  // the picture. `o` keeps it: hx, hz the hull's half breadth and length, top the height of its roof; 0..1
  const underEye = (o, x, z, yaw, hx, hz, top, dt, on = true) => {
    const E = U.uViewPos.value, ex = E.x - x, ez = E.z - z, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const d = Math.hypot(Math.max(Math.abs(ex * cy - ez * sy) - hx, 0), Math.max(Math.abs(ex * sy + ez * cy) - hz, 0), Math.max(E.y - top, 0));
    o.near = on && d < (o.near ? 4.4 : 3.7);
    return (o.hide = Math.min(1, Math.max(0, (o.hide ?? (o.near ? 1 : 0)) + (o.near ? dt : -dt) / 0.35)));
  };
  // ---- rain. Whoever has a hand free puts up an umbrella and whoever has not a bamboo hat (people.js, gear), each when
  // it occurs to them; under the covered walk or a bridge's roof the umbrella is shut and hangs from the hand. Kept by
  // seed while it rains and until the last is put away
  const wetK = { on: false, t: 99, snow: 0 }, wetBy = new Map(), dryWet = { k: 0, u: 0 }, outWet = { k: 0, u: 0 };
  const rainTick = (dt) => {
    const w = world.env?.w ?? null, fall = Math.max(U.uRain.value, (w?.snow ?? 0) * 0.8);
    const on = fall > (wetK.on ? 0.12 : 0.22);
    if (on !== wetK.on) { wetK.on = on; wetK.t = 0; }
    wetK.dt = dt; wetK.t += dt;
    if (!on && wetK.t > 16 && wetBy.size) wetBy.clear();
  };
  const roofed = (x, y, z) => {
    if (kHide > 0.05 || underWalk?.(x, z)) return true;
    if (y > LANE_Y + 0.6) for (const b of townRef?.buildings ?? []) if (b.tier === 3 && b.piece === 'bridge' && Math.hypot(b.x - x, b.z - z) < 9) return true;
    return false;
  };
  const rainGear = (x, y, z, gait, seed, role, lamp) => {
    // those who carry for a living, and the boatmen in a head cloth, have the hat with them, slung on the back
    const slung = role === 13 ? 1 : role === 1 || role === 5 || role === 7 || role === 15 ? 0.25 : 0;
    if (!wetK.on && wetK.t > 15) { if (!slung) return dryWet; outWet.k = folk.gear(role, gait, lamp, seed); outWet.u = outWet.k ? slung : 0; return outWet; }
    let o = wetBy.get(seed);
    const k = folk.gear(role, gait, lamp, seed), mine = hash1(seed * 57.3 + 1.7);
    if (!o) { wetBy.set(seed, (o = { k, u: 0, n: 0, roof: false })); o.roof = roofed(x, y, z); if (wetK.on && wetK.t > 3) o.u = o.roof ? (k > 1 ? 1 : 0.2) : 1; else o.u = wetK.on ? slung : 0; }
    if ((o.n = (o.n + 1) % 8) === 0) o.roof = roofed(x, y, z);
    if (o.k !== k) { if (o.u > slung) o.u = Math.max(slung, o.u - wetK.dt * 1.4); if (o.u <= slung) o.k = k; }      // (a lantern taken up: the other hand)
    else {
      const up = wetK.on && k !== 0 && wetK.t > 0.4 + mine * 6, late = !wetK.on && wetK.t < 1 + mine * 8;
      const want = up || late ? (o.roof ? (k > 1 ? 1 : 0.2) : 1) : wetK.on && o.u > slung ? o.u : slung;
      o.u += Math.max(-wetK.dt * 0.75, Math.min(wetK.dt * 0.75, want - o.u));
    }
    outWet.k = o.k; outWet.u = o.k ? o.u : 0; return outWet;
  };
  const inHand = [[1, loads, loadsFar], [2, handLamps, handLampsFar], [4, oars, oarsFar]];
  const putP = (a, b, c, role, e, f, g, h) => {
    const el = _m.elements, v = U.uViewPos.value;
    const dx = el[12] - v.x, dy = el[13] - v.y, dz = el[14] - v.z, d2 = dx * dx + dy * dy + dz * dz;
    const d = Math.sqrt(d2), wet = rainGear(el[12], el[13], el[14], b, c, role, f > 1.5), made = folk.put(_m, d, a, b, c, role, e, f, g, h, kHide, kPull, wet.k, wet.u);
    if (made || !folk.seen(el[12], el[13], el[14])) {
      const has = made ? folk.carries(role, f, kBack, c, b) : 0;
      if (has && folk.seen(el[12], el[13], el[14])) for (const [bit, near, far] of inHand) if (has & bit) {
        const o = d < 24 && near.n < near.cap ? near : far; if (o.n >= o.cap) continue;
        const i = o.n++;
        o.m.setMatrixAt(i, _m); o.life.setXYZW(i, a, b, c, role); o.pose.setXYZW(i, e, f, g, h); o.kit.setXYZW(i, kHide, kBack, kPull, 1);
      }
      kHide = kBack = kPull = 0; return;
    }
    let o = d2 > PEOPLE_LOD2 * PEOPLE_LOD2 ? peopleVFar : d2 > PEOPLE_LOD * PEOPLE_LOD ? peopleFar : people;
    // a festival crowd can fill a tier: the rest are drawn from the next coarser body, and past the last one not at all
    if (o === people && ni >= PEOPLE_CAP) o = peopleFar;
    if (o === peopleFar && nf >= PEOPLE_CAP) o = peopleVFar;
    if (o === peopleVFar && nv >= PEOPLE_CAP) return;
    const i = o === people ? ni++ : o === peopleFar ? nf++ : nv++;
    o.m.setMatrixAt(i, _m); o.life.setXYZW(i, a, b, c, role); o.pose.setXYZW(i, e, f, g, h);
    o.kit.setXYZW(i, kHide, kBack, kPull, 0);
    kHide = kBack = kPull = 0;
  };
  // a duck past DUCK_LOD m is drawn from the coarser body (the one the mirror uses)
  let dn = 0, dfn = 0;
  let DUCK_LOD = 30;
  const putD = (a, b, c, d) => {
    const el = _m.elements, v = U.uViewPos.value;
    const dx = el[12] - v.x, dy = el[13] - v.y, dz = el[14] - v.z;
    const far = dx * dx + dy * dy + dz * dz > DUCK_LOD * DUCK_LOD;
    const o = far ? ducksFar : ducks, i = far ? dfn++ : dn++;
    if (i < o.cap) { o.m.setMatrixAt(i, _m); o.life.setXYZW(i, a, b, c, d); }
  };
  const _qSide = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);
  const _qSideN = new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2);
  const _bm2 = new THREE.Matrix4();

  const { addBuild, crafts, crewProps, props, wares } = createBuilders({ group, mk, R, bridges, crewSites, runAt, meshes });
  const _wm = new THREE.Matrix4();
  function nearBridge(c, s, off, pad) {
    const p = sampleLine(c, s, off, _b);
    for (const br of bridges) {
      _v.set(p.x, 0, p.z).applyMatrix4(br.inv);
      if (Math.abs(_v.x) < br.W / 2 + pad && Math.abs(_v.z) < br.reach + 1) return true;
    }
    return false;
  }
  // bridges cut the lanes at their feet; moored boats and steps inside a new bridge's reach go
  function onBridge(br) {
    const inside = (c, s, off, pad) => {
      const p = sampleLine(c, s, off, _b);
      _v.set(p.x, 0, p.z).applyMatrix4(br.inv);
      return Math.abs(_v.x) < br.W / 2 + pad && Math.abs(_v.z) < br.reach + 1;
    };
    for (const b of moored) if (!b.gone && inside(b.c, b.s, b.side * b.off, 4.2)) b.gone = true;
    for (const w of washers) {
      _v.set(w.x, 0, w.z).applyMatrix4(br.inv);
      if (Math.abs(_v.x) < br.W / 2 + 2.5 && Math.abs(_v.z) < br.reach + 1) w.gone = true;
    }
  }

  // lane position of a walker into w.x/w.z (and heading tangent into _a)
  // (w.door: going in at the door, across the lane to the house front)
  // (door: going in at the house front; mk: stepped up to a market stall; pass: keeping clear of those at one)
  const lanePos = (w) => sampleLine(w.r.c, w.s, w.r.side * (w.r.c.hw + LANE_OFF + w.off * 0.5 + (w.door || 0) * (LANE_W - LANE_OFF - w.off * 0.5 + 0.1) + (w.mk || 0) * (BUY_OFF - LANE_OFF - w.off * 0.5) + (w.pass || 0) * (2.55 - LANE_OFF - w.off * 0.35) + (w.dg || 0)), _a);
  // Whoever walks the lane keeps clear of those standing in it, and passes on the right of whoever comes the other way.
  // w.dg is how far (m, across the lane) that has taken them off their own line; standing: x, z of all who stand there
  const standing = [];
  const sidestep = (w, p, dt) => {
    const side = w.r.side, nx = -p.tz * side, nz = p.tx * side, own = LANE_OFF + w.off * 0.5, cur = own + (w.dg || 0);
    const need = w.role === 1 ? 0.85 : 0.68;
    let lo = 9, hi = -9, aim = own;
    // those standing about, taken as one group when there is no room to go between them
    for (const q of standing) {
      if (q === w || q.r === w) continue;
      const dx = q.x - p.x, dz = q.z - p.z;
      if (dx * dx + dz * dz > 20) continue;
      const along = (dx * p.tx + dz * p.tz) * w.dir, lat = cur + dx * nx + dz * nz;
      if (along < -0.55 || along > 4 || lat < 0.2 || lat > LANE_W + 0.2) continue;
      if (Math.abs(lat - own) < need || (lat > lo - need && lat < hi + need)) { lo = Math.min(lo, lat); hi = Math.max(hi, lat); }
    }
    if (hi > 0) {
      const a = lo - need, b = hi + need, okA = a > 0.8, okB = b < 2.75;
      // the nearer way round, and the same one until they are by
      if (!w.dgS || (w.dgS < 0 ? !okA : !okB)) w.dgS = okA && (!okB || cur - a < b - cur) ? -1 : okB ? 1 : -1;
      aim = w.dgS < 0 ? Math.max(a, 0.8) : b;
    } else {
      w.dgS = 0;
      for (const q of walkers) {
        if (q === w || q.out || q.r !== w.r || q.dir === w.dir || q.cross || q.hop || q.job || q.wait > 0) continue;
        const along = (q.s - w.s) * w.dir;
        if (along < -0.5 || along > 3.6) continue;
        // (by the lines they mean to walk, not where they are: judged by that, both would turn back in half way past)
        const line = LANE_OFF + q.off * 0.5;
        if (Math.abs(line - own) < 0.8) {
          const mid = Math.max(1.3, Math.min(2.2, (line + own) / 2));
          aim = mid + 0.42 * w.dir * side; break;
        }
      }
      // and nobody walks through whoever goes the same way: the one behind takes the other half of the lane, abreast
      // or past them (of two level with each other, the later in the list)
      if (aim === own) for (const q of walkers) {
        if (q === w || q.out || q.r !== w.r || q.dir !== w.dir || q.cross || q.hop || q.job || q.wait > 0) continue;
        const along = (q.s - w.s) * w.dir;
        if (along < -0.7 || along > 1.9 || (Math.abs(along) < 0.35 && Math.abs(w.dg || 0) < 0.2 && walkers.indexOf(q) > walkers.indexOf(w))) continue;
        const at = LANE_OFF + q.off * 0.5 + (q.dg || 0);
        if (Math.abs(at - own) > 0.62) continue;
        const a = at - 0.68, b = at + 0.68, okA = a > 1.0, okB = b < 2.75;
        aim = okA && (!okB || Math.abs(cur - a) <= Math.abs(cur - b)) ? a : Math.min(b, 2.75); break;
      }
    }
    // squeezed onto one line by those standing about, whoever is behind falls in behind
    if (hi > 0 || w.dg) for (const q of walkers) {
      if (q === w || q.out || q.r !== w.r || q.dir !== w.dir || q.cross || q.hop || q.job || q.wait > 0 || q.door > 0.02) continue;
      const along = (q.s - w.s) * w.dir;
      if (along < -0.12 || along > 0.8 || (along < 0.12 && walkers.indexOf(q) > walkers.indexOf(w))) continue;
      if (Math.abs(LANE_OFF + q.off * 0.5 + (q.dg || 0) - cur) < 0.45) { w.vNow = Math.min(w.vNow, q.vNow * (along < 0.6 ? 0.55 : 0.95)); break; }
    }
    // no faster across than a walking step slants
    const most = 0.65 * w.vNow * dt, d = Math.max(-most, Math.min(most, aim - cur));
    w.dg = (w.dg || 0) + d;
    p.x += nx * d; p.z += nz * d;
    return dt > 0 && w.vNow > 0.05 ? Math.atan2(p.tx * w.dir * w.vNow * dt + nx * d, p.tz * w.dir * w.vNow * dt + nz * d) : null;
  };
  // nobody stops where someone else already stands
  const roomToStand = (w) => {
    for (const q of standing) if (q !== w && (q.x - w.x) ** 2 + (q.z - w.z) ** 2 < 0.72) return false;
    return true;
  };
  const leaveStall = (w) => { const st = w.shop; if (st) st.slots[st.slots.indexOf(w)] = null; w.shop = null; };
  // up the near flight, over the crown and down to the far lane; or (back) only round the bridge's foot, to the lane
  // beyond it on the same bank. exit: which way along the lane they come off (+1 up the canal, -1 down)
  const startCross = (w, br, back = false, exit = 0) => {
    const p = lanePos(w);
    _v.set(p.x, LANE_Y, p.z).applyMatrix4(br.inv);
    const sideL = Math.sign(_v.z) || 1;
    const far = back ? w.r : runAt(w.r.c, -w.r.side, br.s);
    if (!far) return false;
    const xj = (R() - 0.5) * (br.W - 1.4);
    w.cross = { br, sideL, xj, z: _v.z, x: _v.x, stage: 0, far, back, exit };
    return true;
  };
  // ---------------------------------------------------------------- the residents' ways about the town
  // The lanes are cut at each bridge's foot into stretches. A stretch meets the others at that bridge (over it to the
  // far bank, or round its foot on the same bank) and, at a lane's end, the lane of the canal it runs into. Rebuilt
  // whenever a bridge goes up or comes down.
  // a straight walk from a to b on dry ground all the way (no canal water under any point between)
  // a step across open ground from a to b: straight, or round the corners of the houses that stand in the way
  const inHouse = (ax, az, bx, bz) => {
    for (const b of townRef?.buildings ?? []) {
      if (b.type === 'bridge' || !b.fp || Math.hypot(b.x - (ax + bx) / 2, b.z - (az + bz) / 2) > 30) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), px = (ax - b.x) * c - (az - b.z) * s, pz = (ax - b.x) * s + (az - b.z) * c, qx = (bx - b.x) * c - (bz - b.z) * s, qz = (bx - b.x) * s + (bz - b.z) * c;
      // (one end at its own wall, at a door: only what goes deeper into it than that counts)
      const deep = (x, z) => Math.min(b.fp.hx - Math.abs(x), b.fp.hz - Math.abs(z), 0.8), pad = Math.min(0.35, -0.05 - Math.max(deep(px, pz), deep(qx, qz)));
      let t0 = 0, t1 = 1;
      for (const [p, d, h] of [[px, qx - px, b.fp.hx + pad], [pz, qz - pz, b.fp.hz + pad]]) {
        if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) t0 = 2; continue; }
        const u = (-h - p) / d, v = (h - p) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 < t1) return b;
    }
    return null;
  };
  const stepOver = (ax, az, bx, bz) => {
    const line = (P) => { const path = pathOf(P.map(([x, z]) => [x, LANE_Y, z]), P.length > 2 ? 1 : 0); return { path, t: 0, len: Math.max(0.1, path.L) }; };
    if (!inHouse(ax, az, bx, bz)) return line([[ax, az], [bx, bz]]);
    const Q = [[ax, az], [bx, bz]];
    for (const b of townRef.buildings) {
      if (b.type === 'bridge' || !b.fp || Math.hypot(b.x - (ax + bx) / 2, b.z - (az + bz) / 2) > 26) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      for (const i of [1, -1]) for (const j of [1, -1]) { const lx = i * (b.fp.hx + 0.7), lz = j * (b.fp.hz + 0.7); Q.push([b.x + lx * c + lz * s, b.z - lx * s + lz * c]); }
    }
    // the shortest way by those corners
    const D = Q.map((_, i) => (i ? Infinity : 0)), from = [], done = new Set();
    for (;;) {
      let i = -1;
      for (let k = 0; k < Q.length; k++) if (!done.has(k) && D[k] < Infinity && (i < 0 || D[k] < D[i])) i = k;
      if (i < 0 || i === 1) break;
      done.add(i);
      for (let k = 1; k < Q.length; k++) {
        const l = D[i] + Math.hypot(Q[k][0] - Q[i][0], Q[k][1] - Q[i][1]);
        if (!done.has(k) && l < D[k] && !inHouse(...Q[i], ...Q[k]) && dryPath(...Q[i], ...Q[k])) { D[k] = l; from[k] = i; }
      }
    }
    if (D[1] === Infinity) return { ...line([[ax, az], [bx, bz]]), shut: true };
    const P = [];
    for (let k = 1; k !== undefined; k = from[k]) P.unshift(Q[k]);
    return line(P);
  };
  const dryPath = (ax, az, bx, bz) => {
    const n = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
    for (let k = 1; k < n; k++) {
      const c = nearestCanal(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, hitN);
      if (c.canal && c.d < c.canal.hw + 0.2) return false;
    }
    return true;
  };
  const junctions = [];
  {
    const ends = [];
    for (const r of runs) for (const s of [r.s0, r.s1]) { const p = sampleLine(r.c, s, r.side * (r.c.hw + LANE_OFF)); ends.push({ r, s, x: p.x, z: p.z }); }
    // two lanes' ends close together, on dry ground all the way between (not the two banks of a narrow canal)
    for (const a of ends) for (const b of ends) if (a.r !== b.r && Math.hypot(a.x - b.x, a.z - b.z) < 9 && dryPath(a.x, a.z, b.x, b.z)) junctions.push({ r: a.r, s: a.s, to: b.r, s2: b.s, x: a.x, z: a.z, x2: b.x, z2: b.z });
  }
  let segs = [], segSig = null;
  const hopCache = new Map();
  const buildSegs = () => {
    const live = bridges.filter((br) => br.arch && BU.uBuildT.value >= br.t);
    const sig = live.map((br) => br.canal.id + ':' + br.s.toFixed(1)).join('|');
    if (sig === segSig) return;
    segSig = sig; segs = []; hopCache.clear();
    for (const r of runs) {
      const feet = live.filter((br) => br.canal === r.c && br.s > r.s0 && br.s < r.s1).sort((a, b) => a.s - b.s);
      let lo = r.s0, loBr = null;
      for (const br of feet) {
        const h = br.W / 2 + 0.9;
        if (br.s - h > lo + 0.5) segs.push({ r, lo, hi: br.s - h, loBr, hiBr: br });
        lo = br.s + h; loBr = br;
      }
      if (r.s1 > lo + 0.5) segs.push({ r, lo, hi: r.s1, loBr, hiBr: null });
    }
    for (const g of segs) {
      g.edges = [];
      for (const [br, s] of [[g.loBr, g.lo], [g.hiBr, g.hi]]) {
        if (!br) continue;
        for (const h of segs) if (h !== g && (h.loBr === br || h.hiBr === br)) g.edges.push({ br, to: h, back: h.r === g.r, exit: h.loBr === br ? 1 : -1, s });
      }
      for (const j of junctions) if (j.r === g.r && j.s >= g.lo - 0.6 && j.s <= g.hi + 0.6) {
        const h = segs.find((q) => q.r === j.to && j.s2 >= q.lo - 0.6 && j.s2 <= q.hi + 0.6);
        if (h) g.edges.push({ j, to: h, s: Math.max(g.lo, Math.min(g.hi, j.s)) });
      }
    }
  };
  const segOf = (r, s) => {
    let best = null, bd = Infinity;
    for (const g of segs) if (g.r === r) { const d = s < g.lo ? g.lo - s : s > g.hi ? s - g.hi : 0; if (d < bd) { bd = d; best = g; } }
    return best;
  };
  // the first step from one stretch toward another, by the fewest changes of stretch
  const hopToward = (a, b) => {
    if (!a || !b || a === b) return null;
    const key = segs.indexOf(a) + ':' + segs.indexOf(b);
    if (hopCache.has(key)) return hopCache.get(key);
    const prev = new Map([[a, null]]), q = [a];
    while (q.length) {
      const g = q.shift();
      if (g === b) break;
      for (const e of g.edges) if (!prev.has(e.to)) { prev.set(e.to, { g, e }); q.push(e.to); }
    }
    let hop = null;
    if (prev.has(b)) { let g = b; while (prev.get(g).g !== a) g = prev.get(g).g; hop = prev.get(g).e; }
    hopCache.set(key, hop);
    return hop;
  };

  // ---------------------------------------------------------------- the residents (game.residents: who they are)
  // Each person the game knows gets a body that lives their day: the plan's line for the hour sends them home, to
  // work, to the market or out into the lane. Indoors they are not drawn. Some trades are seen at work outside.
  const persons = new Map();
  let recMap = null, recN = -1, curH = 12;
  const recOf = (id) => {
    if (!townRef || id == null) return null;
    if (!recMap || recN !== townRef.buildings.length) { recMap = new Map(townRef.buildings.map((b) => [b.id, b])); recN = townRef.buildings.length; }
    return recMap.get(id) || null;
  };
  const lanePt = (x, z) => {
    const h = nearestCanal(x, z, { d: 0 });
    if (!h.canal || h.d > h.canal.hw + LANE_W + 9) return null;
    const r = runAt(h.canal, h.side, h.s) || runAt(h.canal, h.side, h.s - 8) || runAt(h.canal, h.side, h.s + 8);
    return r ? { r, s: Math.max(r.s0 + 0.5, Math.min(r.s1 - 0.5, h.s)) } : null;
  };
  const pidHash = (id) => { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 99991) / 99991; };
  const roleOf = (q, h) => (q.stage === 'child' ? 16 : q.stage === 'elder' ? (q.sex === 'f' ? 17 : 4) : q.sex === 'f' ? (h < 0.35 ? 3 : 2) : q.trade === 'timber' || (!q.trade && h < 0.3) ? 1 : 0);
  const planAt = (plan, h) => { if (!plan?.length) return null; for (const e of plan) if (h >= e.h0 && h < e.h1) return e; return plan[plan.length - 1]; };
  const recW = (rec, lx, lz) => { const c = Math.cos(rec.yaw), s = Math.sin(rec.yaw); return [rec.x + lx * c + lz * s, rec.z - lx * s + lz * c]; };
  const SHOPS = ['tea', 'wine', 'rice', 'cloth', 'herb', 'goods', 'sauce'];
  // where a trade is seen at work, outside its building (rec frame: +z its front, to the water or the lane)
  const jobFor = (w, rec, e) => {
    const t = w.q.trade, k = w.seed;
    // farmers out in the paddies, where the farm's work front is (game: q.spot from fields.js), stooped to plant or
    // weed, reaping with the sickle, or mending a bund
    if (t === 'farm' && typeof w.q.spot === 'function') {
      const sp = w.q.spot({});
      if (sp && sp.x != null) return { key: 'farm', kind: 'stand', x: sp.x, z: sp.z, y: heightAt(sp.x, sp.z) + 0.02, yaw: sp.yaw ?? 0, role: w.q.sex === 'f' ? 3 : 0, gait: sp.act === 'reap' ? 7 : sp.act === 'mend' ? 9 : 10, swing: sp.act !== 'mend', field: true };
    }
    if (!rec) return null;
    const fp = rec.fp || { hx: 2, hz: 2 };
    if (t === 'fish' && rec.type === 'wharf') {
      const [x, z] = recW(rec, (k - 0.5) * 2 * Math.max(0.3, fp.hx - 0.7), fp.hz - 0.55);
      return { key: rec.id, kind: 'stand', x, z, yaw: rec.yaw, role: 7, gait: 6, cormorant: k < 0.6 };
    }
    if (t === 'timber' && rec.type === 'timber') {
      const a = recW(rec, -fp.hx * 0.55, fp.hz * 0.6), b = recW(rec, fp.hx * 0.5 * (k < 0.5 ? 1 : -0.2), -fp.hz * 0.35);
      return { key: rec.id, kind: 'carry', a, b, role: 8, t: k * 20 };
    }
    if (t === 'kiln' && rec.type === 'kiln') {
      const [x, z] = recW(rec, (k - 0.5) * fp.hx, fp.hz + 0.45);
      return { key: rec.id, kind: 'stand', x, z, yaw: rec.yaw + Math.PI, role: 8, gait: 9 };
    }
    if (t === 'dye' && rec.type === 'dye') {
      const [x, z] = recW(rec, (k - 0.5) * 2 * Math.max(0.3, fp.hx - 0.8), fp.hz * 0.25);
      return { key: rec.id, kind: 'stand', x, z, yaw: rec.yaw + (k < 0.5 ? 0 : Math.PI), role: w.q.sex === 'f' ? 2 : 8, gait: 9 };
    }
    if (SHOPS.includes(t) && w.work && e) {
      // at the shop front, a step out from the door toward the lane
      const lp = sampleLine(w.work.r.c, w.work.s, w.work.r.side * (w.work.r.c.hw + LANE_OFF), _b);
      let dx = lp.x - e.x, dz = lp.z - e.z;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const sd = (k - 0.5) * 1.6;
      return { key: rec.id, kind: 'stand', x: e.x + dx * 0.75 - dz * sd, z: e.z + dz * 0.75 + dx * sd, yaw: Math.atan2(dx, dz) + (k - 0.5) * 0.6, role: w.role, gait: 4 };
    }
    return null;
  };
  // a stretch of lane before lit houses, about s: as far each way as the light goes, up to m metres
  const litSpan = (r, s, m) => {
    if (!litTest) return [s - m, s + m];
    const ok = (q) => homeBy({}, r.c, r.side, q);
    let a = s, b = s;
    while (a > s - m && ok(a - 2)) a -= 2;
    while (b < s + m && ok(b + 2)) b += 2;
    return [a, b];
  };
  const goalFor = (w, e) => {
    const g = goalOf(w, e);
    if (!litTest || g.id === w.q.homeId || (g.at === 'home')) return g;
    // no work, no stall and no neighbours yet where the light has not come: about their own door meanwhile
    const dark = g.id != null ? !isHome(g.id) : !homeBy({}, g.r.c, g.r.side, g.s);
    return dark ? { at: 'lane', r: w.home.r, s: w.home.s, door: false, span: 9, id: null } : g;
  };
  const goalOf = (w, e) => {
    if (!e || e.at === 'home' || (e.at === 'work' && !w.work)) return { at: e?.at === 'work' ? 'work' : 'home', r: w.home.r, s: w.home.s, door: true, id: w.q.homeId ?? 'h' };
    if (e.at === 'work') {
      const job = jobFor(w, recOf(e.id), e);
      return { at: 'work', r: w.work.r, s: w.work.s, door: !job, job, id: e.id ?? w.q.workId };
    }
    // an evening at the market: the night market's stalls nearest home
    if (e.at === 'market' && e.h0 >= 18 && market.length) {
      const hd = w.q.home?.door || [w.q.home?.x, w.q.home?.z];
      let best = null, bd = Infinity;
      for (const st of market) { const d = Math.hypot((st.x || 0) - hd[0], (st.z || 0) - hd[1]); if (d < bd && isHome(houseBy(st, st.c, st.side, st.s))) { bd = d; best = st; } }
      const r = best && runAt(best.c, best.side, best.s);
      if (r) return { at: 'market', r, s: best.s + (w.seed - 0.5) * 10, door: false, span: 9, id: null };
    }
    const lp = lanePt(e.x, e.z) || w.home;
    return { at: e.at, r: lp.r, s: lp.s, door: false, span: e.at === 'market' ? 7 : 12, id: null };
  };
  const bodyFor = (q) => {
    if (walkers.length >= 170) return null;
    const hd = q.home?.door || [q.home?.x, q.home?.z];
    const home = hd[0] != null ? lanePt(hd[0], hd[1]) : null;
    if (!home) return null;
    const h = pidHash(q.id), role = roleOf(q, h), rr = (k) => hash1(h * 97.3 + k * 13.1);
    const v = role === 4 ? 0.7 + rr(1) * 0.2 : role === 17 ? 0.5 + rr(1) * 0.15 : role === 1 ? 1.05 + rr(1) * 0.25 : 0.95 + rr(1) * 0.4;
    // the women a little shorter, the old women shrunk, the children by their age
    const scale = role === 16 ? 0.52 + Math.min(1, (q.age ?? 8) / 15) * 0.3 : role === 17 ? 0.86 + rr(2) * 0.06 : role === 2 || role === 3 ? 0.9 + rr(2) * 0.09 : 0.95 + rr(2) * 0.12;
    const w = { pid: q.id, q, home, work: null, r: home.r, s: home.s, a: home.s - 10, b: home.s + 10, dir: rr(3) < 0.5 ? 1 : -1, v, vNow: 0, wait: 0, off: (rr(4) - 0.5) * 1.3, phase: rr(5) * TAU, seed: h, role, scale, stride: strideFor(v, role) * scale, cross: null, hop: null, job: null, yaw: 0, x: 0, y: LANE_Y, z: 0, out: true, inId: q.homeId, inR: home.r, inS: home.s, door: 0, ge: null, goal: null };
    // who carries a lantern after dark: most of those with a hand free (not porters, nor the old with a stick)
    w.lampable = (role === 0 || role === 2 || role === 3 || role === 16 || (role === 4 && (h * 7.31) % 1 <= 0.55)) && (h * 37.3) % 1 < 0.72;
    rebind(w, q);
    // where this hour finds them: indoors at home or work, or already out at the place the plan names
    const e = planAt(q.plan, curH);
    const g = goalFor(w, e);
    w.ge = e; w.goal = g; w.gRev = segSig;
    if (g.door) { w.out = true; w.inId = g.id; w.inR = g.r; w.inS = g.s; }
    else if (g.job) {
      w.out = false; w.job = g.job; w.r = w.work.r; w.s = w.work.s;
      [w.x, w.z] = g.job.kind === 'carry' ? g.job.a : [g.job.x, g.job.z];
    } else { w.out = false; w.r = g.r; w.s = Math.max(g.r.s0, Math.min(g.r.s1, g.s + (rr(6) - 0.5) * 2 * g.span)); }
    if (!isHome(q.homeId)) { w.out = true; w.job = null; w.inId = q.homeId; w.inR = home.r; w.inS = home.s; }
    if (!w.out && !w.job) { const p = lanePos(w); w.x = p.x; w.z = p.z; }
    walkers.push(w);
    return w;
  };
  const rebind = (w, q) => {
    w.q = q;
    const hd = q.home?.door || [q.home?.x, q.home?.z];
    w.home = (hd[0] != null && lanePt(hd[0], hd[1])) || w.home;
    const wd = q.work ? q.work.door || [q.work.x, q.work.z] : null;
    w.work = wd ? lanePt(wd[0], wd[1]) : null;
    w.ge = null;
  };
  // the homes, for the washers, the river lanterns, the neighbours talking and the boats tied up in front
  const homeIds = new Map();
  let curHome = null;
  const addHome = (id, x, z) => {
    curHome = id;
    homes.push([x, z]);
    const h = nearestCanal(x, z, { d: 0 });
    homeLane.push(h.canal && h.d < h.canal.hw + LANE_W + 9 ? { c: h.canal, side: h.side, s: h.s } : null);
    if (homes.length % 3 === 1) addTalkers(x, z);
    if (R() < 0.5) addMooring(x, z);
    curHome = null;
    homeIds.set(id, [x, z]);
  };
  const dropHome = (id) => {
    const p = homeIds.get(id);
    if (!p) return;
    homeIds.delete(id);
    const i = homes.findIndex((q) => q[0] === p[0] && q[1] === p[1]);
    if (i >= 0) { homes.splice(i, 1); homeLane.splice(i, 1); }
    for (let k = talkers.length - 1; k >= 0; k--) if (talkers[k].home === id) talkers.splice(k, 1);
    for (const b of moored) if (b.home === id) { b.gone = true; b.due = false; }
  };
  const setPeople = (list) => {
    const seen = new Set(), homesNow = new Map();
    for (const q of list) {
      seen.add(q.id);
      if (q.homeId != null && q.home && !homesNow.has(q.homeId)) homesNow.set(q.homeId, q.home);
    }
    for (const [id, hm] of homesNow) if (!homeIds.has(id)) addHome(id, hm.x, hm.z);
    for (const id of [...homeIds.keys()]) if (!homesNow.has(id) && !String(id).startsWith('legacy')) dropHome(id);
    for (const q of list) {
      const e = persons.get(q.id);
      if (!e) persons.set(q.id, { q, w: bodyFor(q) });
      else { e.q = q; if (e.w) rebind(e.w, q); else e.w = bodyFor(q); }
    }
    const vp = U.uViewPos.value;
    for (const [id, e] of persons) {
      if (seen.has(id) || id.startsWith('legacy')) continue;
      persons.delete(id);
      const w = e.w;
      if (!w) continue;
      if (w.er) { errands.drop(w.er); w.er = null; }
      // in at the nearest door if it is in sight, else simply gone
      if (!w.out && !w.cross && !w.hop && Math.hypot(w.x - vp.x, w.z - vp.z) < 45) { w.gone = true; leaveStall(w); w.job = null; }
      else { leaveStall(w); walkers.splice(walkers.indexOf(w), 1); }
    }
  };
  let legacyN = 0;
  const addResidentLegacy = (x, z) => {
    const id = 'legacy' + Math.round(x * 10) + ',' + Math.round(z * 10);
    if (!homeIds.has(id)) addHome(id, x, z);
    const j = (hash1(legacyN * 3.7) - 0.5) * 1.6;
    const q = { id: id + '#' + legacyN++, homeId: id, sex: hash1(legacyN * 1.3) < 0.5 ? 'f' : 'm', age: 30, stage: hash1(legacyN * 2.9) < 0.15 ? 'elder' : hash1(legacyN * 5.1) < 0.12 ? 'child' : 'adult', trade: null, workId: null, home: { x, z, door: [x, z] }, work: null,
      plan: [{ h0: 0, h1: 6.5 + j, at: 'home', x, z }, { h0: 6.5 + j, h1: 20.5 + j * 1.4, at: 'lane', x, z }, { h0: 20.5 + j * 1.4, h1: 24, at: 'home', x, z }] };
    persons.set(q.id, { q, w: bodyFor(q) });
  };
  const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _ph = new THREE.Vector3();
  const visibleW = (w) => !w.out && !w.gone;

  // ---------------------------------------------------------------- coming home
  // the way in at a house's door: from its lane up over the plinth's edge to the sill and through it (turned round, out)
  const doorIn = (rec) => {
    const F = rec?.type === 'house' ? frontOf(rec) : null;
    if (!F || !rec.canal) return null;
    const P = (lz, y) => { const [x, z] = toWorld(rec, F.door.x, lz); return [x, y, z]; }, y = rec.y + F.hp;
    const [ex, ez] = toWorld(rec, F.door.x, F.zP + 0.62);
    return { rec, F, s: nearestCanal(ex, ez, { d: 0 }).s, in: [[ex, LANE_Y, ez], P(F.zP + 0.32, LANE_Y + 0.2), P(F.zP - 0.04, y), P(F.zF + 0.4, y), P(F.zF - 0.3, y)] };
  };
  // along a lane, lat m off its middle, round the foot of a bridge that stands on it and behind an open stall
  const laneWay = (r, s0, s1, lat = 0) => {
    const out = [], n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 1.1)), ss = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
    for (let i = 0; i <= n; i++) {
      const s = s0 + ((s1 - s0) * i) / n;
      let off = LANE_OFF + lat;
      for (const br of bridges) if (br.arch && br.canal === r.c && BU.uBuildT.value >= br.t) off += (Math.max(off, br.reach + 0.35 - r.c.hw) - off) * ss((br.W / 2 + 2.4 - Math.abs(s - br.s)) / 1.8);
      for (const st of market) if (st.k > 0 && st.c === r.c && st.side === r.side) off += (Math.max(off, 2.5) - off) * ss((2.6 - Math.abs(s - st.s)) / 1.5);
      const p = sampleLine(r.c, s, r.side * (r.c.hw + off), _b);
      out.push([p.x, LANE_Y, p.z]);
    }
    return out;
  };
  // from the other bank over a bridge, and on along this lane to s1; up: which way along the far lane they come from
  const bridgeWay = (br, r, s1, lat, up) => {
    const far = runAt(br.canal, -r.side, br.s);
    if (!far) return null;
    const q = sampleLine(r.c, br.s, r.side * (r.c.hw + LANE_OFF), _b), sg = Math.sign(_v.set(q.x, 0, q.z).applyMatrix4(br.inv).z) || 1;
    const x = Math.max(-br.W / 2 + 0.6, Math.min(br.W / 2 - 0.6, lat * 1.4)), zf = br.reach + 0.3, over = [];
    for (let z = -zf; z <= zf + 0.01; z += zf / 13) {
      _v.set(x, 0, sg * z).applyMatrix4(br.m);
      over.push([_v.x, Math.abs(z) < br.reach ? Math.max(LANE_Y, deckY(br, z)) : LANE_Y, _v.z]);
    }
    const f0 = Math.max(far.s0 + 0.5, Math.min(far.s1 - 0.5, br.s + up * 34)), f1 = br.s + up * (br.W / 2 + 1.3), dn = Math.sign(s1 - br.s) || 1;
    return [...laneWay(far, f0, f1, lat), ...over, ...laneWay(r, br.s + dn * (br.W / 2 + 1.3), s1, lat)];
  };
  // the last place on a path, going back from its end, that the camera does not see: metres along it, or -1
  const _al = {};
  const unseenOn = (path, min = 3) => {
    for (let d = path.L - min; d >= 0; d -= 0.5) { along(path, d, _al); if (!sees(_al.x, _al.z, 0.9, _al.y + 0.9)) return d; }
    return -1;
  };
  // who comes: the family the game names, else the people it has living there, else one like any other in the street.
  // (role, height and pace are all that is settled here; what they look like is the body's affair)
  const partyOf = (rec, e) => {
    let P = (Array.isArray(e?.people) ? e.people : []).filter((q) => q && typeof q === 'object');
    if (!P.length) for (const q of persons.values()) if (q.q.homeId === rec.id) P.push(q.q);
    const h = hash1((rec.spec?.seed ?? 1) * 0.37);
    if (!P.length) P = [{ id: rec.id + 'a', sex: 'm', stage: 'adult' }, { id: rec.id + 'b', sex: 'f', stage: 'adult' }, { id: rec.id + 'c', sex: h < 0.5 ? 'm' : 'f', stage: 'child', age: 6 + h * 6 }, ...(h > 0.55 ? [{ id: rec.id + 'd', sex: 'f', stage: 'elder' }] : [])];
    const kids = P.filter((q) => q.stage === 'child' && (q.age ?? 8) > 3).slice(0, 2), old = P.filter((q) => q.stage === 'elder').slice(0, 1), up = P.filter((q) => q.stage !== 'child' && q.stage !== 'elder').slice(0, 3);
    let pole = h < 0.7, lamp = true;
    return [...kids, ...up, ...old].map((q, i) => {
      const k = pidHash(String(q.id)), kid = q.stage === 'child', eld = q.stage === 'elder';
      let role = roleOf(q, k);
      if (role === 1) role = 0;
      if (!kid && !eld && q.sex !== 'f' && pole) { role = 1; pole = false; }
      const lit = lamp && !kid && !eld && role !== 1 && role !== 3;
      if (lit) lamp = false;
      const scale = kid ? 0.54 + Math.min(1, (q.age ?? 8) / 15) * 0.28 : eld && q.sex === 'f' ? 0.88 : q.sex === 'f' ? 0.92 + k * 0.06 : 0.97 + k * 0.09;
      const v = kid ? 2.5 + k * 0.4 : eld ? 1.0 : role === 1 ? 1.45 : 1.5 + k * 0.15;
      return { role, seed: k, scale, v, kid, lamp: lit, back: !kid && !eld && role !== 1 && role !== 3 && (k * 7.7) % 1 < 0.8 ? 1 : 0, lat: (i % 2 ? 0.42 : -0.38) + (k - 0.5) * 0.3 };
    });
  };
  const settle = (rec) => {
    const h = homesNow.get(rec.id);
    if (!h || h.st === 3) return;
    h.st = 3; h.t = 0; h.fire = U.uTime.value; homeRev++;
  };
  // one of a family let go along `path` from d on, in at the door at its end; `late` seconds behind the first
  const sendIn = (rec, who, path, d, late, G, fade = 0) => {
    G.n++;
    const inside = () => { if (--G.n === 0) settle(rec); };
    // (the first of them at the door has the boards down: the shop does not wait for the last)
    const near = (a) => { if (a.path.L - a.d < 2.6 && a.indoors) { fronts.ask(rec); const h = homesNow.get(rec.id); if (h) h.door = true; } };
    const hv = who.v * 1.25; // glad to see their own lamp
    const o = { who, v: hv, stride: strideFor(who.kid ? 1.5 : hv, who.role) * who.scale * (who.kid ? 1.25 : 1), delay: late, d, fadeIn: fade };
    if (!who.kid) { const a = errands.send({ ...o, path, indoors: true, sill: rec, tick: near, then: inside }); G.lead ??= a; return a; }
    // the child is there first, turns round at the door to see where the others have got to, and goes in ahead of them
    const way = doorIn(rec), at = way.in[0], sd = who.seed < 0.5 ? 0.75 : -0.75, c = Math.cos(rec.yaw), s = Math.sin(rec.yaw), spot = [at[0] + sd * c, at[1], at[2] - sd * s];
    const cut = path.P.findIndex((q) => Math.hypot(q[0] - at[0], q[2] - at[2]) < 1.3), P = path.P.slice(0, cut < 2 ? path.P.length - 5 : cut);
    return errands.send({
      ...o, path: pathOf([...P, spot], 1), run: true, stay: true, idle: 4,
      tick(a, dt) {
        if (a.indoors) return near(a);
        const L = G.lead;
        if (L) a.face = Math.atan2(L.x - a.x, L.z - a.z);
        if (a.path.L - a.d > 0.05) return;
        a.held = (a.held ?? 0) + dt;
        if (a.held > 0.8 && (!L || L.indoors && L.path.L - L.d < 5.2 || a.held > 14)) { a.indoors = true; a.run = false; errands.on(a, pathOf([[a.x, a.y, a.z], ...way.in], 1), { v: 1.5, stay: false, indoors: true, sill: rec, then: inside }); a.stride = strideFor(1.5, 16) * who.scale; }
      },
    });
  };
  // a family back in its own house (e: game's homecoming, { rec, family, people, from }): along the lane or over the
  // bridge from wherever is nearest out of sight; or by boat to the steps, when nobody is carrying the flame past
  const ferries = [];
  const lately = []; // the ways families have just come by: { key, t }, so a street lit in one stroke fills from both ends
  const comeHome = (e) => {
    const rec = e?.rec ?? recOf(e?.id);
    const h = rec && homesNow.get(rec.id);
    if (!h || h.st >= 2) return;
    const way = doorIn(rec), r = way && runAt(rec.canal, rec.side, way.s);
    if (!way || !r) { h.st = 1; settle(rec); return; }
    h.st = 2; h.t = 0; homeRev++;
    const folk = partyOf(rec, e), G = { n: 0, lead: null };
    if (!work.on && !(api.rowing && Math.hypot(api.playerBoat.x - rec.x, api.playerBoat.z - rec.z) < 60) && ferryIn(rec, way, r, folk, G)) return;
    const ways = [];
    for (const dn of [1, -1]) {
      const far = Math.max(r.s0 + 0.5, Math.min(r.s1 - 0.5, way.s + dn * 48));
      if (Math.abs(far - way.s) > 5) ways.push({ key: r.c.id + r.side + dn, make: (lat) => [...laneWay(r, far, way.s, lat), ...way.in], k: 0 });
    }
    for (const br of bridges) {
      if (br.canal !== r.c || !br.arch || BU.uBuildT.value < br.t || Math.abs(br.s - way.s) > 26 || Math.abs(br.s - way.s) < br.W / 2 + 1.4) continue;
      for (const up of [1, -1]) if (bridgeWay(br, r, way.s, 0, up)) ways.push({ key: 'b' + br.s + up, make: (lat) => [...bridgeWay(br, r, way.s, lat, up), ...way.in], k: -7 });
    }
    let best = null, bc = Infinity;
    while (lately.length && clock - lately[0].t > 6) lately.shift();
    for (const w of ways) {
      w.busy = lately.filter((q) => q.key === w.key).length;
      const p = pathOf(w.make(0)), d = unseenOn(p, 4), run = d < 0 ? 60 : p.L - d;
      along(p, Math.max(0, d), _al);
      const c = run + w.k + w.busy * 11 + (e?.from ? Math.min(8, 0.12 * Math.hypot(_al.x - e.from.x, _al.z - e.from.z)) : 0);
      if (c < bc) { bc = c; best = { ...w, run, d, L: p.L }; }
    }
    if (!best) { settle(rec); return; }
    // nowhere out of sight: out of the dark at the far end of the lane
    const run = best.d < 0 ? Math.min(best.L, 22) : best.run;
    lately.push({ key: best.key, t: clock });
    let late = best.busy * 1.6;
    for (const who of folk) {
      const p = pathOf(best.make(who.lat));
      sendIn(rec, who, p, Math.max(0, p.L - run), late, G, best.d < 0 ? 3 : 0);
      late += who.kid ? 0.35 : 0.75 + who.seed * 0.5;
    }
  };
  // by boat: in from up or down the water to the flight of steps nearest the door, everybody off, and away again
  const ferryIn = (rec, way, r, folk, G) => {
    let L = null, bd = 18;
    for (const q of landings) {
      if (q.c !== r.c || q.side !== r.side || !q.top || !q.up || runAt(q.c, q.side, q.s) !== r) continue;
      const d = Math.abs(q.s - way.s);
      if (d > bd || nearBridge(q.c, q.s, q.side * (q.c.hw - 1.8), 5)) continue;
      if (moored.some((b) => !b.gone && b.c === q.c && b.side === q.side && Math.abs(b.s - q.s) < 7) || washers.some((w) => w.L === q && w.pl) || ferries.some((f) => f.L === q) || trips.some((t) => t.c === q.c && Math.abs(t.sM - q.s) < 9)) continue;
      bd = d; L = q;
    }
    if (!L) return false;
    const c = L.c, from = (dir) => {
      for (let d = 14; d < 80; d += 3) { const s = L.s - dir * d; if (s < 4 || s > c.length - 4) return null; const p = sampleLine(c, s, 0, _b); if (!sees(p.x, p.z, 4, 1)) return d; }
      return null;
    };
    // the scull on the open side if it can be
    let dir = L.side, D = from(dir);
    if (D == null || D > 45) { const D2 = from(-dir); if (D2 != null && (D == null || D2 < D - 12)) { dir = -dir; D = D2; } }
    if (D == null) return false;
    ferries.push({ rec, way, r, folk, G, L, c, dir, s: L.s - dir * D, v: 2.3, ph: 0, seed: rec.spec.seed % 1 || hash1(rec.x), phase: 'in', t: 0, off: 0, offS: L.side * (c.hw - 1.1 - 0.63 - 0.12), x: 0, z: 0, yaw: 0, left: folk.length });
    G.n = folk.length; // (counted from the start: nobody is home before the last of them is off the boat and in)
    return true;
  };
  const SEATS = [[0, 1.35], [0, 0.5], [0, -0.35], [0, -1.15], [0, 2.1], [0, -1.6]];
  const runFerries = (dt, put) => {
    for (let i = ferries.length - 1; i >= 0; i--) {
      const f = ferries[i], c = f.c, rem = (f.L.s - f.s) * f.dir;
      f.t += dt;
      let want = f.phase === 'in' ? Math.min(2.3, Math.sqrt(Math.max(0, rem) * 0.9) + 0.06) : f.phase === 'land' ? 0 : 1.9;
      // never on into the player's boat
      const pb = api.playerBoat, pd = pb ? Math.hypot(pb.x - f.x, pb.z - f.z) : 99, ahead = pd < 11 && (pb.x - f.x) * Math.sin(f.yaw) + (pb.z - f.z) * Math.cos(f.yaw) > -1;
      if (ahead && f.phase !== 'land') want = Math.min(want, Math.max(0, (pd - 6.5) * 0.5));
      f.v += (want - f.v) * Math.min(1, dt * (f.phase === 'out' ? 0.6 : 3));
      if (f.phase === 'in' && rem < 0.12) { f.phase = 'land'; f.t = 0; f.v = 0; f.next = 0.5; }
      f.s += f.dir * f.v * dt;
      if (f.phase === 'out' && (f.s < 4 || f.s > c.length - 4 || (Math.abs(rem) > 14 && !sees(f.x, f.z, 4, 1)) || Math.abs(rem) > 110)) { ferries.splice(i, 1); continue; }
      const u = Math.min(1, Math.abs(rem) / 15), e = u * u * (3 - 2 * u), offL = -f.dir * c.hw * 0.16;
      const off = f.offS + (offL - f.offS) * e, p = sampleLine(c, f.s, off, _a);
      const turn = f.phase === 'land' ? 0 : ((f.offS - offL) * 6 * u * (1 - u) / 15) * (f.phase === 'in' ? 1 : -1) * f.dir;
      f.yaw = Math.atan2(p.tx * f.dir - p.tz * turn, p.tz * f.dir + p.tx * turn);
      f.ph += dt * (f.phase === 'land' ? 0 : 2.4) * (0.4 + 0.6 * f.v / 2.3);
      f.x = p.x; f.z = p.z;
      _e.set(Math.sin(clock * 0.9 + f.seed * 9) * 0.012, f.yaw, Math.sin(clock * 1.2 + f.seed * 5) * 0.014 + Math.sin(f.ph) * 0.015);
      _q.setFromEuler(_e);
      _m.compose(_p.set(p.x, Math.sin(clock * 1.3 + f.seed * 7) * 0.014, p.z), _q, _s.set(1, 1, 1));
      const bm = _bm2.copy(_m);
      put(f, bm);
      // the boatman at the scull, the family on the boards forward of him
      _v.set(-0.38, 0.37, -1.8).applyMatrix4(bm);
      _q2.copy(_q).multiply(_qSide);
      _m.compose(_v, _q2, _s.set(0.98, 0.98, 0.98));
      putP(f.ph, f.phase === 'land' ? 0 : 14, 0.31 + f.seed * 0.1, 5, 0.6, 0, 0, 0);
      for (let k = folk0(f); k < f.folk.length; k++) {
        const w = f.folk[k], [sx, sz] = SEATS[k % SEATS.length], sc = w.scale, up = f.phase === 'land' && k === folk0(f) && f.next < 0.5;
        _v.set(sx, up ? 0.36 : 0.56 - 0.541 * sc, sz).applyMatrix4(bm);
        _m.compose(_v, _q, _s.set(sc, sc, sc));
        kBack = w.back;
        putP(0, up ? 0 : 16, w.seed, w.role === 1 ? 0 : w.role, 0.6, 0, 0, 0);
      }
      if (f.phase !== 'land') continue;
      f.next -= dt;
      if (f.next > 0) continue;
      const k = folk0(f);
      if (k < f.folk.length) {
        // over the side onto the stone, up the flight, along the lane to the door
        const w = f.folk[k], T = f.L.top, sT = nearestCanal(T[0], T[2], { d: 0 }).s, dn = Math.sign(sT - f.L.s) || 1;
        const a = _v.set(SEATS[k % SEATS.length][0], 0.36, SEATS[k % SEATS.length][1]).applyMatrix4(bm).toArray();
        const P = pathOf([a, [f.L.x, 0.1, f.L.z], [f.L.up[0], f.L.up[1], f.L.up[2]], T, ...laneWay(f.r, sT + dn * 0.6, f.way.s, w.lat), ...f.way.in], 1);
        f.G.n--;
        sendIn(f.rec, w, P, 0, 0, f.G);
        f.left--; f.next = w.kid ? 0.7 : 1.25;
      } else { f.phase = 'out'; f.t = 0; f.v = 0; }
    }
  };
  const folk0 = (f) => f.folk.length - f.left;
  // what every house is doing, once a frame
  let held = false;
  const atBank = [];
  const vigil = (rec) => {
    if (!rec) {
      for (const a of atBank.splice(0)) {
        a.idle = 0;
        errands.on(a, a.back, { stay: false, delay: a.who.seed * 6, tick: (q) => { if (q.path.L - q.d < 2.6) fronts.ask(a.rec); }, sill: a.rec });
      }
      return;
    }
    if (atBank.length > 70 || atBank.some((a) => a.rec === rec)) return;
    const way = doorIn(rec), r = way && runAt(rec.canal, rec.side, way.s);
    if (!r) return;
    partyOf(rec, null).slice(0, 3).forEach((who, i) => {
      const s = Math.max(r.s0 + 0.4, Math.min(r.s1 - 0.4, way.s + [0.5, -0.6, 1.5][i] + who.lat * 0.3));
      if (landings.some((q) => q.c === r.c && q.side === r.side && Math.abs(q.s - s) < 1.3) || nearBridge(r.c, s, r.side * (r.c.hw + 0.4), 0.6)) return;
      const p = sampleLine(r.c, s, r.side * (r.c.hw + 0.42), _a), x = p.x, z = p.z, l = sampleLine(r.c, way.s, r.side * (r.c.hw + 1.9), _b);
      const pts = [...[...way.in].reverse(), [l.x, LANE_Y, l.z], [x, LANE_Y, z]], nx = p.tz * r.side, nz = -p.tx * r.side;
      const plain = { ...who, role: who.role === 1 ? 0 : who.role, back: 0, lamp: false, v: who.kid ? 1.7 : 1.1 };
      atBank.push(errands.send({
        who: plain, v: plain.v, stride: strideFor(plain.v, plain.role) * who.scale, delay: 0.4 + i * 0.7, path: pathOf(pts, 1), stay: true, face: Math.atan2(nx, nz),
        rec, sill: rec, spot: [x + nx * 0.75, z + nz * 0.75, nx, nz], back: pathOf([...pts].reverse(), 1), tick: (q) => { if (q.d < 1.6) fronts.ask(rec); },
      }));
    });
  };
  const keepHomes = (dt) => {
    const B = townRef?.buildings;
    if (!B || held) return;
    if (B.length !== bldN) { bldN = B.length; bldRev++; }
    let n = 0, k = 0;
    const now = BU.uBuildT.value;
    for (const b of B) {
      const lit = !litTest || !!litTest(b.id);
      n++; if (lit) k++;
      let h = homesNow.get(b.id);
      if (!h) { homesNow.set(b.id, (h = { st: lit ? 3 : 0, t: 1e3 })); homeRev++; }
      h.rec = b; h.t += dt;
      if (!lit) { h.door = false; if (h.st) { h.st = 0; h.t = 0; h.fire = null; homeRev++; } continue; }
      if (h.st === 0) {
        // burning since before anyone looked (a load, a town that was never dark): they have been in all along
        const old = !b.lamps?.length || b.lamps.some((e) => e.wake != null && e.wake < now - 30);
        h.st = old || b.type !== 'house' ? 3 : 1; h.t = 0; h.fire = null; h.old = old; homeRev++;
      } else if (h.st === 1 && h.t > (everHome ? 4 : 1.4)) comeHome({ rec: b });
      // however it went, nobody is left standing in the street for good
      else if (h.st === 2 && h.t > 75) settle(b);
    }
    if (homesNow.size > n) for (const id of [...homesNow.keys()]) if (!B.some((b) => b.id === id)) { homesNow.delete(id); homeRev++; }
    litShare = n ? k / n : 1;
    // the stoves: smoke only over a house with somebody in it, and over one just come home from now on
    if (fxRef?.hearths && (homeRev !== smokeRev || bldRev !== smokeB)) {
      smokeRev = homeRev; smokeB = bldRev;
      fxRef.hearths((x, z) => {
        let id = null, bd = 1e9;
        for (const b of B) { const d = Math.hypot(b.x - x, b.z - z) - Math.max(b.fp?.hx ?? 2, b.fp?.hz ?? 2); if (d < bd) { bd = d; id = b.id; } }
        return bd > 2 || isHome(id) ? homesNow.get(id)?.fire ?? 0 : -1;
      });
    }
  };
  let smokeRev = -1, smokeB = -1;
  // ---- somebody with a place of their own out of doors (a talker, one on a bench, a washer, a stallkeeper): there while
  // `ok`, else in their house. Out of the camera's sight they are simply in the one or the other; in it, they come out
  // of the door and walk there, and walk back. True: they are at their place, for the caller to draw
  const keepPlace = (o, ok, id, c, side, s, spot, who, dt, via = null) => {
    if (o.pl == null) { o.pl = ok ? 2 : 0; o.plT = 1 + hash1((who.seed ?? 0) * 91.7) * 7; }
    if (o.pl === 1 || o.pl === 3) return false;
    if ((o.pl === 2) === !!ok) return o.pl === 2;
    if (!sees(spot[0], spot[2], 1.4)) { o.pl = ok ? 2 : 0; return o.pl === 2; }
    if ((o.plT -= dt) > 0) return o.pl === 2;
    o.plT = 1 + hash1((who.seed ?? 0) * 37.1 + clock) * 7;
    const rec = recOf(id), way = rec && doorIn(rec), r = way && runAt(c, side, s);
    if (!way || !r || Math.abs(way.s - s) > 40) return o.pl === 2;
    const P = [...laneWay(r, s, way.s, 0.2)], end = [...way.in], a = via ? [...via, ...P] : P;
    let pts = [[...spot], ...a, ...end];
    if (ok) pts = pts.reverse();
    const v = who.v ?? (who.role === 17 || who.role === 4 ? 0.75 : 1.05);
    o.pl = ok ? 1 : 3;
    errands.send({
      who, v, stride: strideFor(v, who.role) * who.scale, delay: 0, path: pathOf(pts, 1),
      tick(q) { if (ok ? q.d < 1.6 : q.path.L - q.d < 2.6) fronts.ask(rec); },
      sill: rec, then(q) { o.pl = ok ? 2 : 0; o.yawIn = q.yaw; },
    });
    return false;
  };
  // a resident in or out by the door of a house with a front
  const byDoor = (w, rec, out, after) => {
    const way = doorIn(rec);
    if (!way || !sees(rec.x, rec.z, Math.max(rec.fp.hx, 5) + 3)) return false;
    const r = runAt(rec.canal, rec.side, way.s);
    if (!r) return false;
    const L = sampleLine(r.c, way.s, r.side * (r.c.hw + LANE_OFF + w.off * 0.5), _b), lane = [L.x, LANE_Y, L.z];
    const P = out ? [...way.in].reverse().concat([lane]) : [[w.x, w.y, w.z], ...(Math.abs(w.s - way.s) > 0.6 ? [lane] : []), ...way.in];
    w.er = errands.send({
      who: { w, role: w.role, seed: w.seed, scale: w.scale, back: 0 }, v: w.v, stride: w.stride, delay: 0, path: pathOf(P, 1), yaw: out ? undefined : w.yaw, phase: w.phase,
      tick(q) { w.x = q.x; w.y = q.y; w.z = q.z; w.yaw = q.yaw; w.phase = q.phase; w.vNow = q.vNow; if (out ? q.d < 1.6 : q.path.L - q.d < 2.6) fronts.ask(rec); },
      sill: rec, then() { w.er = null; after(r, way.s); },
    });
    return true;
  };
  const drawErrand = (a) => {
    const o = a.who, sc = o.scale, lamp = a.idle !== 6 && lampNow > 0.35 && (o.w ? o.w.lampable && lampNow > 0.45 : o.lamp);
    _q.setFromAxisAngle(UP, a.yaw);
    _m.compose(_p.set(a.x, a.y, a.z), _q, _s.set(sc, sc, sc));
    kHide = a.hide; kBack = o.back || 0;
    if (a.sill) {
      // through the open leaves, which are only painted over the shut ones: they are drawn before them for the step it
      // takes, and past the sill the room's own picture of them (fronts.js) takes over
      const b = a.sill, k = frontOf(b).zF + 0.03 - (a.x - b.x) * Math.sin(b.yaw) - (a.z - b.z) * Math.cos(b.yaw);
      if (k > -0.4) {
        kPull = Math.min(1, k + 0.5);
        kHide = Math.max(kHide, Math.min(1, (k - 0.06) / 0.22));
        if (k > 0.04 && !a.took && Math.cos(a.yaw - b.yaw) < 0) { a.took = true; fronts.took(b, 1.62 * sc); }
      }
    }
    putP(a.phase, a.moving ? (a.run ? 25 : 1) : a.idle ?? 0, o.seed, o.role, a.stride / sc, lamp ? 2 : 0, 0, 0);
    if (!lamp) return;
    const cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), lx = -0.19 * sc, lz = 0.57 * sc, red = (o.seed * 23.1) % 1 < 0.55;
    addLight(a.x + lx * cy + lz * sy, a.y + 0.72 * sc, a.z - lx * sy + lz * cy, red ? 0.9 : 1.0, red ? 0.38 : 0.62, red ? 0.14 : 0.32, 2.6);
  };
  let lampNow = 0, playTill = -1;

  const puppets = { boats: [], people: [] };
  // ---------------------------------------------------------------- one frame, part by part
  // what its parts share: the hour and the light, how many boats, people and props stand in the meshes so far
  let dt = 0, season = 0, lampOn = 0, hours = 12, lit = false, out = 1, night = false, rain = false, pbL = null, nowT = 0, underWay = null;
  let bi = 0, pi = 0, qi = 0;

  // boats under way, easing off as they come under a bridge
  function rowBoats() {
    for (let i = 0; i < boatList.length; i++) {
      const b = boatList[i];
      // the one boatman is out whatever the hour; the others come back to the water as the town lights up, keep to
      // where it is lit, and leave the water the player is working. Nobody sees one appear or go
      let hurry = 1;
      if (i) {
        const near = atWork(b.x, b.z), want = litShare > i / 9 && !near && waterLit(b.c, b.s) && waterLit(b.c, b.s + b.dir * 7);
        if (b.here == null) b.here = litShare > i / 9 && waterLit(b.c, b.s);
        else if (b.here && !want) { if (!sees(b.x, b.z, 4, 1)) b.here = false; else if (near) hurry = 1.8; }
        else if (!b.here && litShare > i / 9 && (b.look = (b.look ?? 0) - dt) < 0) {
          b.look = 0.4 + hash1(b.seed + clock) * 0.6;
          const s = 6 + hash1(b.seed * 3.1 + clock * 1.7) * (b.c.length - 12), p = sampleLine(b.c, s, 0, _a);
          if (waterLit(b.c, s) && waterLit(b.c, s + b.dir * 15) && !atWork(p.x, p.z, 55) && !sees(p.x, p.z, 5, 1) && !boatList.some((o) => o !== b && o.here !== false && o.c === b.c && Math.abs(o.s - s) < 14)) { b.s = s; b.here = true; b.offNow = null; b.x = p.x; b.z = p.z; }
        }
        if (!b.here) { b.x = b.z = -9e3; continue; }
      }
      let slow = 0, squeeze = 0;
      for (let j = 0; j < bridges.length; j++) {
        const br = bridges[j];
        if (br.canal !== b.c || nowT < br.t) continue;
        const d = (b.s - br.s) / (br.W * 0.5 + 5);
        const k = Math.exp(-d * d);
        if (k > slow) slow = k;
        if (br.arch?.flat && k > squeeze) squeeze = k;
      }
      // under a beam bridge, through its middle span between the piers
      b.gear ||= (sg) => gearTo(b, sg);
      let offW = dodgePlayer(b.c, b.s, b.dir, keepClear(b.c, b.s, -b.dir * b.lane * (1 - 0.6 * squeeze), b.gear), 0.63, b);
      // on shut water: in to the nearer wall at half speed, then stopped; coming up to it, eased to a stop short
      let hold = 1;
      if (onShut(b.c, b.s, 4)) {
        const cur = b.offNow ?? offW, sg = cur >= 0 ? 1 : -1;
        offW = keepClear(b.c, b.s, sg * wallLim(b, sg), b.gear);
        hold = Math.abs(offW - cur) > 0.4 ? 0.5 : 0;
      } else if (shut.c === b.c) hold = Math.max(0, Math.min(1, shutRoom(b) / 10));
      // never so near a wall (or a stage, a raft) that the oars go into it
      {
        offW = keepClear(b.c, b.s, offW, b.gear);
        const hiO = wallLim(b, 1), loO = -wallLim(b, -1);
        offW = hiO >= loO ? Math.max(loO, Math.min(hiO, offW)) : (hiO + loO) / 2;
      }
      b.offNow = b.offNow == null ? offW : b.offNow + (offW - b.offNow) * Math.min(1, dt * 0.6);
      b.vNow += (b.v * hurry * (1 - 0.55 * slow) * pbSlow * hold - b.vNow) * Math.min(1, dt * (pbSlow < 1 || hold < 1 ? 1.5 : 0.8));
      b.s += b.dir * b.vNow * dt;
      if (b.s > b.c.length - 2) b.s = 2;
      if (b.s < 2) b.s = b.c.length - 2;
      b.ph += dt * (b.scull ? 2.3 : 1.9) * (0.6 + 0.4 * b.vNow / b.v);
      const ph = b.ph;
      const p = sampleLine(b.c, b.s, b.offNow, _a);
      const yaw = Math.atan2(p.tx * b.dir, p.tz * b.dir);
      const bob = Math.sin(clock * 1.3 + b.phase) * 0.018;
      // the sculled boat yaws a little with each stroke
      _e.set(Math.sin(clock * 0.9 + b.phase) * 0.012, yaw + (b.scull ? Math.sin(ph) * 0.025 : 0), Math.sin(ph) * (b.scull ? 0.022 : 0.015));
      _q.setFromEuler(_e);
      _m.compose(_p.set(p.x, bob, p.z), _q, _s.set(1, 1, 1));
      boats.m.setMatrixAt(bi, _m);
      boats.life.setXYZW(bi, ph, 2, b.seed, 0);
      const gone = underEye(b, p.x, p.z, yaw, 0.8, 4, 1.7, dt, U.uNearFade.value.w > 0.5);
      boats.pose.setXYZW(bi, b.cargo, b.scull ? 1 : 0, 1, gone * 1.01);
      if (lit) { const k = lampOn * (1 - gone); _w.set(0, 1.4, 3.75).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 0.75 * k, 0.32 * k, 0.12 * k, 3.0); }
      if (b.scull) {
        // standing on the stern deck, side-on to the scull's handle
        _v.set(-0.38, 0.37, -1.8).applyMatrix4(_m);
        _q2.copy(_q).multiply(_qSide);
        _m.compose(_v, _q2, _s.set(0.98, 0.98, 0.98));
        kHide = gone;
        putP(ph, 14, 0.31 + b.seed * 0.1, 5, 0.6, 0, 0, 0);
      } else {
        // the boatman on the stern thwart, facing the bow
        _v.set(0, 0.36, -2.45).applyMatrix4(_m);
        _m.compose(_v, _q, _s.set(0.98, 0.98, 0.98));
        kHide = gone;
        putP(ph, 2, 0.31 + b.seed * 0.1, 5, 0.6, 0, 0, 0);
      }
      pi++;
      if (boatU && bi < 7) boatU[bi].set(p.x, p.z, yaw, b.vNow);
      b.x = p.x; b.z = p.z;
      bi++;
    }
    underWay = bi;
    if (boatU) for (let k = bi; k < 7; k++) boatU[k].set(0, -99999, 0, 0);
  }

  // families on their way home by water
  function bringFamilies() {
    runFerries(dt, (f, m) => {
      if (bi >= boats.cap) return;
      boats.m.setMatrixAt(bi, m);
      boats.life.setXYZW(bi, f.ph, 2, f.seed, 0);
      boats.pose.setXYZW(bi, 5, 1, 1, 0); // (cargo 5: the fore awnings off, and nothing in their place but the people)
      if (lit) { _w.set(0, 1.4, 3.75).applyMatrix4(m); addLight(_w.x, _w.y, _w.z, 0.75 * lampOn, 0.32 * lampOn, 0.12 * lampOn, 3.0); }
      if (boatU && bi < 7) boatU[bi].set(f.x, f.z, f.yaw, f.v);
      bi++;
    });
  }

  // moored boats: rocking a little, more when one passes
  function rockMoored() {
    for (let i = 0; i < moored.length; i++) {
      const b = moored[i];
      if (b.due) { const q = sampleLine(b.c, b.s, b.side * b.off, _a); if (!sees(q.x, q.z, 4.5, 1)) b.due = b.gone = false; }
      if (b.gone || blocks.some((bl) => bl.c === b.c && bl.side === b.side && Math.abs(b.s - bl.s) < bl.hx + 3)) continue;
      const p = sampleLine(b.c, b.s, b.side * b.off, _a);
      let near = 0;
      for (let j = 0; j < boatList.length; j++) { const o = boatList[j]; const d = Math.hypot(o.x - p.x, o.z - p.z); near = Math.max(near, Math.exp(-d / 7)); }
      if (HF.here && HF.mode !== 0) near = Math.max(near, Math.exp(-Math.hypot(HF.x - p.x, HF.z - p.z) / 10) * Math.min(1, HF.v * 2.5));
      const yaw = Math.atan2(p.tx, p.tz) + b.yaw + Math.sin(clock * 0.07 + b.phase) * 0.03;
      const amp = 1 + near * 3;
      b.px = p.x; b.pz = p.z; b.pyaw = yaw;
      // a hand on it sets it rocking, less and less
      if (b.nudge > 0.01) { b.nudge *= Math.exp(-dt * 0.85); b.nudgeT += dt; } else b.nudge = 0;
      const roll = b.nudge ? b.nudge * Math.sin(b.nudgeT * 3.6) * 0.085 : 0;
      _e.set(Math.sin(clock * 0.8 + b.phase) * 0.006 * amp, yaw, Math.sin(clock * 1.1 + b.phase * 2) * 0.012 * amp + roll);
      _q.setFromEuler(_e);
      _m.compose(_p.set(p.x, Math.sin(clock * 1.2 + b.phase) * 0.01 * amp, p.z), _q, _s.set(1, 1, 1));
      boats.m.setMatrixAt(bi, _m);
      boats.life.setXYZW(bi, b.phase, 0, b.seed, 0);
      // its lantern is lit by whoever lives there: hung out once they are home, while nobody is looking, or with them
      const own = b.home ?? houseBy(b, b.c, b.side, b.s), on = b.seed < 0.45 && (!litTest || (own != null && isHome(own)));
      if (b.lamp == null || (on !== b.lamp && (!sees(p.x, p.z, 4, 1) || (on && homesNow.get(own)?.t > 2.5 + b.seed * 9)))) b.lamp = on;
      const bl = b.lamp ? 1 : 0;
      underEye(b, p.x, p.z, yaw, 0.8, 4, 1.7, dt);
      boats.pose.setXYZW(bi, b.cargo, 0, bl, b.hide * 1.01);
      if (bl && lit) { const k = lampOn * (1 - b.hide); _w.set(0, 1.4, 3.75).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 0.62 * k, 0.27 * k, 0.1 * k, 2.8); }
      if (near > 0.3) wake(p.x, p.z, yaw, 1, 3.2, near * 0.6, b.seed, 0.6);
      bi++;
    }
  }

  // the fishing sampan drifting on the lake
  function driftSampan() {
    {
      sampan.t += dt;
      if (sampan.on == null || (sampan.on !== litShare > 0.2 && !sees(sampan.px ?? -62, sampan.pz ?? 148, 6, 1))) sampan.on = litShare > 0.2;
      const sk = sampan.on ? 1 : 0;
      const a = sampan.t * 0.012 + sampan.seed * 6;
      const x = -62 + Math.cos(a) * 22, z = 146 + Math.sin(a) * 13;
      const yaw = Math.atan2(-Math.sin(a) * 22, Math.cos(a) * 13) + Math.sin(sampan.t * 0.05) * 0.4;
      _e.set(Math.sin(clock * 0.7) * 0.01, yaw, Math.sin(clock * 0.9) * 0.015);
      _q.setFromEuler(_e);
      sampan.px = x; sampan.pz = z;
      _m.compose(_p.set(x, Math.sin(clock * 1.1) * 0.012, z), _q, _s.set(0.82 * sk, 0.9 * sk, 0.7 * sk));
      boats.m.setMatrixAt(bi, _m);
      boats.life.setXYZW(bi, 0, 1, sampan.seed, 1);
      boats.pose.setXYZW(bi, 0, 0, 1, 0);
      if (lit && sk) { _w.set(0, 1.4, 3.75).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 0.75 * lampOn, 0.32 * lampOn, 0.12 * lampOn, 3.0); }
      bi++;
      const bm = _bm2.copy(_m);
      _v.set(0.0, 0.1, 0.6).applyMatrix4(bm);
      _m.compose(_v, _q, _s.set(1, 1, 1));
      if (sk) putP(0, 6, 0.77, 7, 0.6, 0, 0, 0);
      pi++;
      if (boatU) boatU[7].set(x, sk ? z : -99999, yaw, 0.15);
      // cormorants on the gunwale
      for (let k = 0; k < 2; k++) {
        _v.set(k ? 0.5 : -0.5, 0.32, k ? 1.6 : 1.9).applyMatrix4(bm);
        _q2.setFromAxisAngle(UP, yaw + (k ? 1.2 : -1.4));
        _m.compose(_v, _q2, _s.set(0.62 * sk, 0.62 * sk, 0.62 * sk));
        birds.m.setMatrixAt(k, _m);
        birds.life.setXYZW(k, k * 3.1, 0, 0.5, 1);
      }
    }
  }

  // the pleasure boat
  function sailPleasureBoat() {
    if (HF.c) {
      const near = atWork(HF.x, HF.z, 48), want = landingLit() && !near && !held;
      if (HF.here == null) HF.here = want;
      else if (HF.here !== want) {
        const q = want ? sampleLine(HF.c, HF.ms, HF.side * (HF.c.hw - 1.6), _a) : HF;
        // (the finale sets out from its berth: its roof would fill the one view that matters. It slips off as the last lamps blow out)
        const dark = held && RUN.w > 0.9;
        if ((dark || !sees(q.x, q.z, 7, 2)) && !(want && atWork(q.x, q.z, 60))) {
          HF.here = want;
          if (want) { HF.mode = 0; HF.s = HF.ms; HF.off = HF.side * (HF.c.hw - 1.6); HF.v = 0; HF.turn = 0; }
        }
      }
      if (!HF.here) {
        huafang.m.count = 0;
        HF.x = HF.z = -9e3;
        if (boatU && boatU.length > 10) boatU[10].set(0, -99999, 0, 0);
      }
    }
    if (HF.c && HF.here) {
      const c = HF.c, hw = c.hw, berth = HF.side * (hw - 1.6);
      const active = hours > 17.4 && hours < 23.4;
      const vq = U.uViewPos.value;
      const hfShut = onShut(c, HF.s, 8);
      if (active && HF.mode === 0 && !hfShut) { HF.mode = 1; HF.dir = HF.mdir; }
      // sent home while far from the camera (the hour set by hand), it is simply there
      if (!active && HF.mode !== 0 && Math.hypot(HF.x - vq.x, HF.z - vq.z) > 90) { HF.mode = 0; HF.s = HF.ms; HF.off = berth; HF.v = 0; HF.turn = 0; }
      // the stretch it plies, cut short before a bridge too low for its roof
      if (HF.lo == null || HF.rev !== homeRev + bldRev * 1e4 + moored.length * 1e7) { HF.rev = homeRev + bldRev * 1e4 + moored.length * 1e7; hfRange(); }
      let lo = HF.lo, hi = HF.hi, slow = 0;
      for (let j = 0; j < bridges.length; j++) {
        const br = bridges[j];
        if (br.canal !== c || nowT < br.t) continue;
        if (!(br.arch && br.arch.R > 4)) { if (br.s < HF.s) lo = Math.max(lo, br.s + br.W / 2 + 9); else hi = Math.min(hi, br.s - br.W / 2 - 9); }
        const d = (HF.s - br.s) / (br.W * 0.5 + 7);
        slow = Math.max(slow, Math.exp(-d * d));
      }
      // short of shut water, it turns back before it
      if (shut.c === c && !hfShut) { if (HF.s < shut.s0) hi = Math.min(hi, shut.s0 - 14); else lo = Math.max(lo, shut.s1 + 14); }
      const lane = dodgePlayer(c, HF.s, HF.dir, keepClear(c, HF.s, -HF.dir * 0.12 * hw, 1.4), 1.4);
      const hfSlow = pbSlow;
      let vT = 0, offT = lane;
      if (HF.mode === 1 && !hfShut) {
        const goal = active ? (HF.dir > 0 ? hi : lo) : HF.ms;
        const ahead = (goal - HF.s) * HF.dir;
        if (ahead < -0.5) HF.mode = 2;
        else if (ahead < 0.3 && HF.v < 0.08) {
          if (active) HF.mode = 2;
          else { HF.mode = 0; HF.mdir = HF.dir; }
        } else {
          vT = 0.55 * (1 - 0.4 * slow) * hfSlow * Math.max(0.12, Math.min(1, ahead / 16));
          // the player has come to work this water: it makes off, at the pace of a man asked to
          if (atWork(HF.x, HF.z, 48)) vT = Math.max(vT, 1.7);
          if (!active && ahead < 18) offT = berth + (lane - berth) * Math.max(0, ahead - 2) / 16;
        }
      }
      if (HF.mode === 2) {
        offT = 0;
        HF.turn += dt / 34;
        if (HF.turn >= 1) { HF.turn = 0; HF.dir = -HF.dir; HF.mode = 1; }
      }
      if (HF.mode === 0 && atWork(HF.x, HF.z, 48)) { HF.mode = 1; HF.dir = HF.s >= nearestCanal(work.x, work.z, { d: 0 }, null, 1e9).s ? 1 : -1; }
      if (HF.mode === 0) { offT = berth; HF.s += (HF.ms - HF.s) * Math.min(1, dt * 0.2); }
      else if (hfShut && HF.mode === 1) { vT = 0; offT = keepClear(c, HF.s, (HF.off >= 0 ? 1 : -1) * (hw - 1.4 - 0.3), 1.4); }
      // under way the scull's blade swings out 1.72 on the hull's +x side (offset -dir): kept off that wall
      if (HF.mode === 1) offT = Math.max(-(hw - (HF.dir > 0 ? 1.9 : 1.6)), Math.min(hw - (HF.dir < 0 ? 1.9 : 1.6), offT));
      HF.v += (vT - HF.v) * Math.min(1, dt * 0.35);
      HF.s += HF.dir * HF.v * dt;
      const off0 = HF.off;
      HF.off += (offT - HF.off) * Math.min(1, dt * (HF.mode === 0 ? 0.25 : 0.1));
      const dOff = (HF.off - off0) / Math.max(dt, 1e-3);
      const under = HF.mode !== 0;
      HF.ph += dt * (under ? 2.0 * (0.35 + 0.65 * HF.v / 0.55) : 0);
      const tu = HF.mode === 2 ? HF.turn * HF.turn * (3 - 2 * HF.turn) : 0;
      // the scull trails 2 m further astern than the bow reaches ahead: turning, the hull is held that much over
      // toward the wall its bow is passing, so the blade clears the other
      const p = sampleLine(c, HF.s, HF.off - 1.0 * HF.dir * Math.sin(Math.PI * tu), _a);
      const yaw = Math.atan2(p.tx * HF.dir, p.tz * HF.dir) + Math.PI * tu + Math.max(-0.3, Math.min(0.3, Math.atan2(-HF.dir * dOff, HF.v + 0.3)));
      _e.set(Math.sin(clock * 0.6 + 1.3) * 0.005, yaw + (under ? Math.sin(HF.ph) * 0.006 : 0), Math.sin(clock * 0.8) * 0.007);
      _q.setFromEuler(_e);
      _m.compose(_p.set(p.x, Math.sin(clock * 0.9) * 0.012, p.z), _q, _s.set(1, 1, 1));
      huafang.m.setMatrixAt(0, _m);
      huafang.life.setXYZW(0, HF.ph, under ? 2 : 0, 0.37, 2);
      const gone = underEye(HF, p.x, p.z, yaw, 1.4, 5.4, 3.4, dt, U.uNearFade.value.w > 0.5);
      huafang.pose.setXYZW(0, 0, 1, 0, gone * 1.01);
      huafang.m.count = 1;
      HF.x = p.x; HF.z = p.z; HF.yaw = yaw;
      if (boatU && boatU.length > 10) boatU[10].set(p.x, p.z, yaw, HF.v);
      if (lit) {
        const k = lampOn * (1 - gone);
        _w.set(0, 1.8, -0.4).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 1.15 * k, 0.66 * k, 0.32 * k, 4.6);
        _w.set(0, 2.35, 3.0).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 1.0 * k, 0.4 * k, 0.15 * k, 3.6);
        _w.set(0, 2.35, -3.3).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 1.0 * k, 0.4 * k, 0.15 * k, 3.6);
      }
      if (under) {
        const hm = _bm2.copy(_m);
        // the boatman at the scull on the stern deck, side-on to its handle
        _v.set(-0.38, 0.77, -4.15).applyMatrix4(hm);
        _q2.copy(_q).multiply(_qSide);
        _m.compose(_v, _q2, _s.set(0.98, 0.98, 0.98));
        kHide = gone;
        putP(HF.ph, 14, 0.43, 5, 0.6, 0, 0, 0);
        pi++;
        // four at the table in the cabin, on the benches either side
        for (let k = 0; k < 4; k++) {
          const sx = k & 1 ? -1 : 1, z = k < 2 ? -0.95 : 0.15, sc = [0.97, 0.93, 0.95, 0.91][k];
          _v.set(sx * (0.78 + 0.08 * sc), 1.16 - 0.541 * sc, z).applyMatrix4(hm);
          _q2.copy(_q).multiply(sx > 0 ? _qSideN : _qSide);
          _m.compose(_v, _q2, _s.set(sc, sc, sc));
          kHide = gone;
          putP(0, 16, [0.13, 0.57, 0.71, 0.29][k], [4, 2, 0, 2][k], 0.6, 0, 0, 0);
          pi++;
        }
      }
    }
  }

  // the passing cargo boat
  function sailCargoBoat() {
    {
      const gs = world.game?.speed === 3 ? 1.7 : 1;
      const vmax = 2.6 * gs, acc = 0.4 * gs * gs;
      let ci = 0;
      preStart(dt);
      for (let k = trips.length - 1; k >= 0; k--) {
        const t = trips[k], c = t.c;
        t.t += dt;
        if (t.phase === 'in') {
          // the run in, timed; alongside, waiting for the game to have it in, or after a while sailing on
          t.pt += dt;
          const u = Math.min(1, t.pt / t.T);
          t.s = t.sM - t.dirS * t.D * Math.pow(1 - u, 1.8);
          t.v = u < 1 ? (1.8 * t.D / t.T) * Math.pow(1 - u, 0.8) : 0;
          if (u >= 1 && t.arrived) { t.phase = 'moored'; t.t = 0; }
          else if (u >= 1 && (t.wait += dt) > 12) { t.phase = 'out'; t.v = 0; }
        } else if (t.phase === 'out') {
          t.v = Math.min(vmax, t.v + acc * 0.5 * dt);
          t.s += t.dirS * t.v * dt;
          const far = Math.abs(t.s - t.sM);
          if (t.s < 3 || t.s > c.length - 3 || (far > 25 && !camSees(t.x, t.z)) || far > 140) {
            if (t.slot >= 0 && boatU) boatU[t.slot].set(0, -99999, 0, 0);
            trips.splice(k, 1);
            continue;
          }
        }
        // in: the matting rolled back off the goods, then the boatman ashore; going: he comes back aboard and rolls
        // it over them again before it casts off
        const M0 = t.man;
        const cT = t.phase === 'moored' ? 0 : t.phase === 'board' && M0.a > 0 ? t.cover : 1;
        t.cover = cT > t.cover ? Math.min(cT, t.cover + dt / 1.6) : Math.max(cT, t.cover - dt / 1.6);
        const aT = t.phase === 'moored' && t.cover <= 0 ? 1 : t.phase === 'board' ? 0 : M0.a;
        const da = (0.95 * dt) / t.manL;
        const walking = Math.abs(aT - M0.a) > 1e-4;
        M0.a = aT > M0.a ? Math.min(aT, M0.a + da) : Math.max(aT, M0.a - da);
        if (t.phase === 'board' && M0.a <= 0 && t.cover >= 1) { t.phase = 'out'; t.t = 0; t.v = 0; }
        t.blocking = t.phase === 'moored' || t.phase === 'board' || (t.phase === 'in' && t.pt >= t.T);
        const bi0 = blocks.indexOf(t.block);
        if (t.blocking && bi0 < 0) blocks.push(t.block);
        else if (!t.blocking && bi0 >= 0) blocks.splice(bi0, 1);
        // in its lane under way, eased in to the mooring over the last 16 m; through the middle span under a beam bridge
        let squeeze = 0;
        for (let j = 0; j < bridges.length; j++) {
          const br = bridges[j];
          if (br.canal !== c || nowT < br.t || !br.arch?.flat) continue;
          const d = (t.s - br.s) / (br.W * 0.5 + 5);
          squeeze = Math.max(squeeze, Math.exp(-d * d));
        }
        const offAt = (s) => { const u = Math.min(1, Math.max(0, (Math.abs(s - t.sM) - 1.5) / 14.5)); return t.offM + (t.offL - t.offM) * u * u * (3 - 2 * u); };
        t.off = offAt(t.s) * (1 - 0.75 * squeeze);
        const kOff = ((offAt(t.s + 0.5) - offAt(t.s - 0.5)) * t.dirS) * (1 - 0.75 * squeeze);
        const p = sampleLine(c, t.s, t.off, _a);
        const hx = p.tx * t.dirS - p.tz * kOff, hz = p.tz * t.dirS + p.tx * kOff;
        const under = t.v > 0.05;
        t.ph += under ? dt * 2.3 * (0.45 + 0.55 * t.v / vmax) : 0;
        const yaw = Math.atan2(hx, hz) + (under ? Math.sin(t.ph) * 0.012 : 0);
        const bob = Math.sin(clock * 1.1 + t.seed * 9) * 0.015;
        t.x = p.x; t.z = p.z; t.yaw = yaw;
        _e.set(Math.sin(clock * 0.7 + t.seed * 5) * 0.006, yaw, Math.sin(clock * 0.9 + t.seed * 3) * 0.008 + (under ? Math.sin(t.ph) * 0.01 : 0));
        _q.setFromEuler(_e);
        _m.compose(_p.set(p.x, bob, p.z), _q, _s.set(1, 1, 1));
        const plank = (t.phase === 'moored' || t.phase === 'board') && t.cover < 1 && t.t > 0.4 && t.plankZ != null;
        cargoM.m.setMatrixAt(ci, _m);
        cargoM.life.setXYZW(ci, t.ph, under ? 2 : 0, t.seed, 4);
        const gone = underEye(t, p.x, p.z, yaw, 1.1, 4.8, 2.0, dt, U.uNearFade.value.w > 0.5);
        cargoM.pose.setXYZW(ci, t.units[0], t.units[1], t.units[2], 1 + (plank ? (t.sxp > 0 ? 2 : 4) : 0) + 8 * Math.round(t.cover * 20) + 200 * Math.round(((t.plankZ ?? -2.95) + 4) * 4) + 0.9 * gone);
        if (lit) { const k = lampOn * (1 - gone); _w.set(0, 1.88, 4.56).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 0.75 * k, 0.32 * k, 0.12 * k, 3.2); }
        // a sale: the unit off the top of its pile in a puff of dust, the boatman's bow
        for (const [g, u] of t.drops) {
          _w.set((hash1(t.seed + u) - 0.5) * 0.6, 0.3 + 0.12 * u, [2.36, 0, 1.08][g]).applyMatrix4(_m);
          dustPuff(_w.x, _w.y, _w.z, nowT, 0.45);
          M0.bowT = 0;
        }
        t.drops.length = 0;
        // its wake in a boat slot the town's boats have left free
        t.slot = underWay + ferries.length + ci < 7 ? 6 - ci : -1;
        if (t.slot >= 0 && boatU) boatU[t.slot].set(p.x, p.z, yaw, t.v);
        // the boatman: at the scull, on his way along the plank, or ashore by his goods
        _q.setFromAxisAngle(UP, yaw);
        _m.compose(_p.set(p.x, 0, p.z), _q, _s.set(1, 1, 1));
        let gait = 0, mph = t.ph, myaw;
        if (M0.a <= 0) {
          _v.set(-0.38, 0.66, -2.75).applyMatrix4(_m);
          myaw = yaw + Math.PI / 2;
          gait = under ? 14 : 0;
        } else {
          const P = t.path;
          let d = M0.a * t.manL, i = 1;
          for (; i < P.length - 1; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); if (d <= l) break; d -= l; }
          const A = P[i - 1], Bp = P[i], l = Math.max(1e-3, Math.hypot(Bp[0] - A[0], Bp[1] - A[1], Bp[2] - A[2])), f = Math.min(1, d / l);
          _v.set(A[0] + (Bp[0] - A[0]) * f, A[1] + (Bp[1] - A[1]) * f, A[2] + (Bp[2] - A[2]) * f).applyMatrix4(_m);
          const dir = aT < M0.a ? -1 : 1;
          myaw = walking ? yaw + Math.atan2((Bp[0] - A[0]) * dir, (Bp[2] - A[2]) * dir) : yaw + t.face;
          if (walking) { gait = 1; M0.ph += (0.95 * dt / (2 * 0.55)) * TAU; mph = M0.ph; }
        }
        M0.x = _v.x; M0.z = _v.z; M0.yaw = myaw;
        M0.bowT += dt;
        const bw = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (M0.bowT - 0.3) / 1.2))));
        _q.setFromAxisAngle(UP, myaw);
        _m.compose(_v, _q, _s.set(0.98, 0.98, 0.98));
        kHide = gone;
        putP(mph, gait, 0.31 + t.seed * 0.1, 5, 0.55, 0, 0, lookW(M0, M0.bowT < 2.4 && M0.a >= 1, U.uViewPos.value.x, U.uViewPos.value.z, bw, dt));
        pi++;
        ci++;
      }
      cargoM.m.count = ci;
    }
  }

  // the water stage (水上戏台): on a summer evening, or any evening, a play — the 旦 and the 生 come out by the
  // 出將 door, sing at their marks, cross between them; a few boats lie in front to watch, lanterns lit
  function playStage() {
    stageT -= dt;
    if (stageT <= 0 && townRef) {
      stageT = 1;
      const now = BU.uBuildT.value;
      const live = townRef.buildings.filter((b) => b.type === 'stage' && b.parts?.stage && now > b.t0 + (b.dur ?? 7));
      for (let k = stages.length - 1; k >= 0; k--) if (!live.includes(stages[k].rec)) stages.splice(k, 1);
      for (const rec of live) if (!stages.some((q) => q.rec === rec)) {
        const h = nearestCanal(rec.x, rec.z, { d: 0 });
        if (!h.canal) continue;
        const sh = hash1(rec.x * 0.37 + rec.z * 1.13);
        stages.push({ rec, c: h.canal, side: h.side, s: h.s, hx: (rec.fp?.hx ?? 3.6) + 1.5, reach: h.canal.hw + 1.2, seed: sh, players: [0, 1].map((k) => ({ k, seed: hash1(sh * 31.7 + k * 5.3), mark: 0, t: k * 3, x: 0, z: 0, yaw: 0, ph: 0, walking: false })) });
      }
      // the 画舫's berth out from under any bridge built over it (and home again once the bridge is gone)
      const berthFree = (s) => s > HF.sA + 10 && s < HF.sB - 10 && !bridges.some((br) => br.canal === HF.c && Math.abs(br.s - s) < br.W / 2 + 8);
      if (!berthFree(HF.ms) || (HF.ms !== HF.ms0 && berthFree(HF.ms0))) {
        for (let k = 0; k < 40; k++) {
          const s1 = HF.ms0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 4;
          if (berthFree(s1)) { HF.ms = s1; break; }
        }
      }
      blocks.length = 0;
      for (const st of stages) blocks.push(st);
      for (const t of trips) if (t.blocking) blocks.push(t.block);
      // a timber yard's log raft along the wall (on the wider canals), a fisher's steps and landing
      for (const b of townRef.buildings) {
        if ((b.type !== 'timber' && b.type !== 'wharf') || now < b.t0) continue;
        const h = nearestCanal(b.x, b.z, { d: 0 });
        if (!h.canal || (b.type === 'timber' && h.canal.hw < 4.5)) continue;
        blocks.push({ c: h.canal, side: h.side, s: h.s, hx: (b.fp?.hx ?? 2) + 0.5, reach: b.type === 'timber' ? 3.6 : 1.3 });
      }
    }
    for (const st of stages) {
      const rec = st.rec, S = rec.parts.stage, F = S.floor, cy = Math.cos(rec.yaw), sy = Math.sin(rec.yaw);
      const W = (lx, lz) => [rec.x + lx * cy + lz * sy, rec.z - lx * sy + lz * cy];
      const show = (clock < playTill || hours > 18.8 && hours < 22.6) && lampOn > 0.3 && U.uRain.value < 0.6 && (!litTest || isHome(rec.id));
      // the boats come to it and go while nobody is looking, and not across the player's hand
      const crowd = show && !atWork(rec.x, rec.z);
      if (st.crowd == null) st.crowd = crowd;
      else if (st.crowd !== crowd && !sees(...W(0, F.z1 + 1.3), 7, 1)) st.crowd = crowd;
      // the audience: two boats lying before the stage, bows along the canal, two aboard each
      if (st.crowd) for (let k = 0; k < 2 && bi < boats.cap; k++) {
        const hb = hash1(st.seed * 7.1 + k * 3.3);
        const [x, z] = W((k ? 3.5 : -3.5) + (hb - 0.5) * 0.5, F.z1 + 1.3 + (hb - 0.5) * 0.3);
        const yaw = rec.yaw + Math.PI / 2 + (hb - 0.5) * 0.12 + (k ? Math.PI : 0);
        _e.set(Math.sin(clock * 0.8 + k) * 0.006, yaw, Math.sin(clock * 1.1 + k * 2) * 0.01);
        _q.setFromEuler(_e);
        _m.compose(_p.set(x, Math.sin(clock * 1.2 + k) * 0.01, z), _q, _s.set(1, 1, 1));
        boats.m.setMatrixAt(bi, _m); boats.life.setXYZW(bi, k, 0, hb, 0); boats.pose.setXYZW(bi, 0, 0, 1, 0);
        _w.set(0, 1.4, 3.75).applyMatrix4(_m); addLight(_w.x, _w.y, _w.z, 0.62 * lampOn, 0.27 * lampOn, 0.1 * lampOn, 2.8);
        bi++;
        // on the open decks before and behind the awnings, turned to the stage
        const bm = _bm2.copy(_m);
        for (let j = 0; j < 2; j++) {
          const sc = 0.92 + hash1(hb * 9.1 + j) * 0.08;
          _v.set(0, j ? 0.4 : 0.37, j ? 2.05 : -2.25).applyMatrix4(bm);
          _q2.setFromAxisAngle(UP, rec.yaw + Math.PI + (j - 0.5) * 0.3);
          _m.compose(_v, _q2, _s.set(sc, sc, sc));
          putP(0, 0, hash1(hb * 13.3 + j * 2.1), [2, 0, 4, 2, 0, 17][(k * 2 + j) % 6], 0.6, 0, 0, 0);
          pi++;
        }
      }
      // the players: out of the 出將 door at the start, from mark to mark, in at the 入相 door at the end
      const marks = [[F.x0 * 0.45, F.z0 + (F.z1 - F.z0) * 0.6], [F.x1 * 0.5, F.z0 + (F.z1 - F.z0) * 0.72], [0, F.z1 - 0.7], [F.x0 * 0.2, F.z0 + (F.z1 - F.z0) * 0.35]];
      // what lights them (people.js): the lantern at the front to their right, the other lower and weaker, one behind
      [[-1.5, 2.7, F.z1 + 1.2, 12], [1.9, 1.7, F.z1 + 0.5, 3.4], [0.5, 2.5, F.z0 + 0.1, 5]].forEach(([x, y, z, k], i) => { const [wx, wz] = W(x, z); folk.stage[i].set(wx, F.y + y, wz, k * lampOn * (1 + 0.03 * Math.sin(clock * (7 + i * 2.3)) * Math.sin(clock * (3.1 + i)))); });
      for (const pl of st.players) {
        if (!show && !pl.on) continue;
        if (show && !pl.on) { if (pl.k && Math.hypot(st.players[0].x - S.doors[0][0], st.players[0].z - S.doors[0][1]) < 1.2) continue; pl.on = true; [pl.x, pl.z] = S.doors[0]; pl.mark = pl.k; pl.walking = true; pl.leaving = false; }      // (one after the other)
        if (!show && !pl.leaving) { pl.leaving = true; pl.walking = true; }
        let tx, tz;
        if (pl.leaving) [tx, tz] = S.doors[1];
        else [tx, tz] = marks[(pl.mark + pl.k * 2) % marks.length];
        if (pl.walking) {
          const dx = tx - pl.x, dz = tz - pl.z, d = Math.hypot(dx, dz), v = 0.32 * dt;
          if (d <= v) {
            pl.x = tx; pl.z = tz; pl.walking = false; pl.t = 8 + hash1(pl.seed + clock) * 7;
            if (pl.leaving) { pl.on = false; continue; }
          } else {
            // round each other, not through
            const o = st.players[1 - pl.k], rx = pl.x - o.x, rz = pl.z - o.z, r = Math.hypot(rx, rz), a = o.on && r < 1.7 && r > 1e-3 ? (1.7 - r) / 1.7 * 3.2 : 0, s = dx * rz - dz * rx > 0 ? 1 : -1;
            let vx = dx / d + a * (rx / r * 0.7 - rz / r * s * 0.7 || 0), vz = dz / d + a * (rz / r * 0.7 + rx / r * s * 0.7 || 0); const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
            pl.x = Math.min(F.x1 - 0.35, Math.max(F.x0 + 0.35, pl.x + vx * v)); pl.z += vz * v; pl.ph += (v / (2 * 0.26)) * TAU;
            const to = Math.atan2(vx, vz) - pl.yaw; pl.yaw += Math.atan2(Math.sin(to), Math.cos(to)) * Math.min(1, dt * 4);
          }
        } else {
          pl.t -= dt;
          // at the mark: to the boats mostly, now and then to the other player
          const o = st.players[1 - pl.k];
          const toO = Math.atan2(o.x - pl.x, o.z - pl.z);
          const look = Math.sin(clock * 0.07 + pl.seed * 9.0) > 0.55 ? Math.max(-1.05, Math.min(1.05, toO)) : 0;      // (never the back to those who came to see)
          pl.yaw += (Math.atan2(Math.sin(look - pl.yaw), Math.cos(look - pl.yaw))) * Math.min(1, dt * 1.5);
          if (pl.t <= 0) { pl.mark = (pl.mark + 1) % marks.length; pl.walking = true; }
        }
        const [x, z] = W(pl.x, pl.z);
        _q.setFromAxisAngle(UP, rec.yaw + pl.yaw);
        const sc = pl.k ? 0.98 : 0.93;
        _m.compose(_p.set(x, F.y, z), _q, _s.set(sc, sc, sc));
        pl.st = Math.min(1, Math.max(0, (pl.st ?? 0) + (pl.walking ? -dt : dt) / 1.4));      // out of the walk and into a pose, and back
        putP(pl.ph, pl.walking ? 1 : 22, pl.seed, pl.k ? 20 : 19, 0.26, 0, pl.st * pl.st * (3 - 2 * pl.st), 0);
        pi++;
      }
    }
  }

  // the player's boat and whatever else play.js poses in these meshes (filled before update each frame)
  function posePuppets() {
    for (let i = 0; i < puppets.boats.length && bi < boats.cap; i++) {
      const e = puppets.boats[i];
      boats.m.setMatrixAt(bi, e.m); boats.life.setXYZW(bi, e.a.x, e.a.y, e.a.z, e.a.w); boats.pose.setXYZW(bi, e.b.x, e.b.y, e.b.z, e.b.w);
      if (lit && e.b.z > 0.5) { _w.set(0, 1.4, 3.75).applyMatrix4(e.m); addLight(_w.x, _w.y, _w.z, 0.75 * lampOn, 0.32 * lampOn, 0.12 * lampOn, 3.0); }
      bi++;
    }
    for (let i = 0; i < puppets.people.length; i++) {
      const e = puppets.people[i];
      _m.copy(e.m); putP(e.a.x, e.a.y, e.a.z, e.a.w, e.b.x, e.b.y, e.b.z, e.b.w);
      pi++;
    }
    boats.m.count = bi;
  }

  // the residents: each goes where the hour's line of their day sends them, by the lanes and over the
  // bridges; indoors they are not drawn
  function walkResidents() {
    curH = hours;
    buildSegs();
    const goalSig = segSig + '#' + homeRev;
    const vpw = U.uViewPos.value;
    // (as they stood last frame)
    standing.length = 0;
    for (const t of talkers) if (!t.gone) standing.push(t);
    for (const w of walkers) if (!w.out && !w.cross && !w.hop && !w.job && w.wait > 0.3 && w.door < 0.02 && !w.shop) standing.push(w);
    for (let i = walkers.length - 1; i >= 0; i--) {
      const w = walkers[i];
      if (w.er) continue; // on the way through a door (errands walks and draws them)
      const hm = litTest ? homesNow.get(w.q.homeId) : null;
      if (!isHome(w.q.homeId)) {
        // nobody lives in a dark house
        if (w.gone) { walkers.splice(i, 1); continue; }
        if (!w.out && !sees(w.x, w.z)) { leaveStall(w); w.out = true; w.job = w.cross = w.hop = null; w.door = 0; w.inId = w.q.homeId; w.inR = w.home.r; w.inS = w.home.s; }
        if (w.out) continue;
      }
      const e = planAt(w.q.plan, hours);
      // the paddies' work front moves on, and a farm's plots are claimed only after it is built: farmers look again
      if (w.q.trade === 'farm' && w.goal?.at === 'work' && hash1(w.seed * 5.3 + Math.floor(clock * 0.5)) < dt * 0.1) w.gRev = null;
      if (w.ge !== e || w.gRev !== goalSig) {
        w.ge = e; w.gRev = goalSig; w.goal = goalFor(w, e); w.span = null;
        // the same work spot found again (a rebind, a bridge built elsewhere) is the same job, not the end of it
        if (w.job && w.goal.job && w.goal.job.key === w.job.key && w.goal.job.kind === w.job.kind) {
          const J = w.goal.job;
          // (the work moved on across a canal: they stay at this end of it until nobody would see them change fields)
          const near = J.kind !== 'stand' || dryPath(w.x, w.z, J.x, J.z);
          if (!near && !sees(w.x, w.z) && !sees(J.x, J.z)) { w.x = J.x; w.z = J.z; }
          if (J.kind === 'stand' && (near || w.x === J.x)) Object.assign(w.job, { x: J.x, z: J.z, y: J.y, yaw: J.yaw, gait: J.gait, swing: J.swing });
          w.goal.job = w.job;
        }
      }
      const g = w.goal;
      if (w.gone && (w.out || w.cross || w.hop || w.door >= 1)) { walkers.splice(i, 1); continue; }
      if (w.out) {
        if (g.door && g.id === w.inId) continue;
        // just come home, they put things down first
        if (hm?.fire != null && hm.t < 5 + w.seed * 40) continue;
        // out of the door again, the day calling them somewhere else
        const rec = recOf(w.inId);
        if (rec && byDoor(w, rec, true, (r, s) => { w.out = false; w.r = r; w.s = s; w.door = 0; w.wait = 0.2; w.dir = w.seed < 0.5 ? 1 : -1; })) continue;
        w.out = false; w.r = w.inR; w.s = w.inS; w.door = 1; w.wait = 0.4 + hash1(w.seed * 7.7 + hours) * 1.2;
      }
      const entering = w.gone || (!w.cross && !w.hop && !w.job && g.door && segOf(w.r, w.s) === segOf(g.r, g.s) && Math.abs(g.s - w.s) < 0.4);
      if (w.door > 0 && !entering) w.door = Math.max(0, w.door - dt * 0.8);
      if (w.shop && (!w.shop.on || g.door || g.job || w.cross)) { leaveStall(w); w.wait = Math.min(w.wait, 0.4); }
      w.mk = Math.max(0, Math.min(1, (w.mk || 0) + dt * (w.shop ? 1.1 : -0.9)));
      if (w.shop) w.s += (w.shopS - w.s) * Math.min(1, dt * 1.5);
      // and those walking past an open stall keep to the house side of the lane
      let pass = 0;
      if (!w.shop && !w.cross && !w.hop && !w.job) for (let j = 0; j < market.length; j++) {
        const st = market[j];
        if (st.k <= 0 || st.c !== w.r.c || st.side !== w.r.side) continue;
        const d = (w.s - st.s) / 1.8;
        if (d * d < 9) pass = Math.max(pass, Math.exp(-d * d) * st.k);
      }
      w.pass = pass;
      if (w.wait > 0) { w.wait -= dt; w.vNow = Math.max(0, w.vNow - dt * 2.5); }
      else w.vNow = Math.min(w.v * (w.cross && w.cross.stage === 1 ? 0.72 : 1), w.vNow + dt * 1.8);
      const att = attPid != null && w.pid === attPid && attT < ATT_T;
      const attFree = att && !w.job && !w.cross && !w.hop && !w.shop && w.door < 0.02;
      if (attFree && attT < ATT_T - 0.9) w.vNow = Math.max(0, w.vNow - dt * 4.8);
      let ds = w.vNow * dt;
      let yaw = w.yaw, role = w.role, gaitJ = -1, carryJ = 0;
      if (w.job && g.job !== w.job) {
        // done for the day: back to the lane in front of the work
        const J = w.job, wl = w.work || w.home, lp = sampleLine(wl.r.c, wl.s, wl.r.side * (wl.r.c.hw + LANE_OFF), _b);
        w.job = null;
        // a few steps from the work spot back to its lane; never a long straight walk, which could cross water
        if (Math.hypot(lp.x - w.x, lp.z - w.z) < 9) w.hop = { ...stepOver(w.x, w.z, lp.x, lp.z), then: 'lane', r: wl.r, s: wl.s };
        else { w.r = wl.r; w.s = wl.s; }
        if (J.kind === 'carry') w.y = LANE_Y;
      }
      if (w.job) {
        const J = w.job;
        role = J.role ?? w.role;
        if (J.kind === 'carry') {
          // timber off the boats: out to the pile with a log on the shoulder, back for the next
          J.t += dt;
          const leg = Math.hypot(J.b[0] - J.a[0], J.b[1] - J.a[1]), per = leg / 0.85 + 3.0, u = J.t % (2 * per), out = u < per;
          const k = Math.max(0, Math.min(1, ((out ? u : u - per) - 1.5) / (per - 3.0)));
          const [ax, az] = out ? J.a : J.b, [bx, bz] = out ? J.b : J.a;
          w.x = ax + (bx - ax) * k; w.z = az + (bz - az) * k; w.y = LANE_Y;
          const moving = k > 0 && k < 1;
          yaw = Math.atan2(bx - ax, bz - az);
          if (moving) w.phase += (0.85 * dt / (2 * w.stride)) * TAU;
          gaitJ = moving ? 1 : 0; carryJ = out ? 1 : 0;
        } else {
          const mv = Math.hypot(J.x - w.x, J.z - w.z);
          if (mv > 0.05) {
            // a few steps over to where the work has moved on
            const st = Math.min(mv, 0.7 * dt);
            w.x += ((J.x - w.x) / mv) * st; w.z += ((J.z - w.z) / mv) * st;
            w.phase += (st / (2 * w.stride)) * TAU;
          }
          w.y = J.y ?? LANE_Y;
          yaw = mv > 0.3 ? Math.atan2(J.x - w.x, J.z - w.z) : J.yaw; gaitJ = mv > 0.3 ? 1 : J.gait;
          if (J.swing) carryJ = 0.5 + 0.5 * Math.sin(clock * (J.gait === 7 ? 2.2 : 1.3) + w.seed * 20);
        }
      } else if (w.hop) {
        const H = w.hop;
        H.t += ds;
        const k = Math.min(1, H.t / H.len);
        along(H.path, H.t, H);
        w.x = H.x; w.z = H.z; w.y = LANE_Y;
        yaw = H.dir ?? w.yaw ?? 0;
        if (k >= 1) {
          w.hop = null;
          if (H.then === 'job') w.job = g.job;
          else { w.r = H.r; w.s = H.s; }
        }
      } else if (w.cross) {
        const c = w.cross, br = c.br;
        // stage 0: across the lane to the foot; 1: over the bridge; 2: off it to the far lane
        const endZ = -c.sideL * (br.reach + 0.3);
        let tx, tz;
        if (c.stage === 0) { tx = c.xj; tz = c.sideL * (br.reach + 0.3); }
        else if (c.stage === 1) { tx = c.xj; tz = c.back ? c.sideL * (br.reach + 0.3) : endZ; }
        else { tx = c.exitX; tz = c.exitZ; }
        const dx = tx - c.x, dz = tz - c.z;
        const d = Math.hypot(dx, dz);
        if (d < Math.max(ds, 0.02)) {
          c.x = tx; c.z = tz;
          if (c.stage === 0) c.stage = 1;
          else if (c.stage === 1) {
            c.stage = 2;
            const tr = c.back ? w.r : c.far;
            const sideW = c.back ? c.sideL : -c.sideL;
            // the lane point on that side, past the bridge's foot on the side the way goes on
            const s = br.s + (c.exit || (R() < 0.5 ? 1 : -1)) * (br.W / 2 + 1.2);
            const lp = sampleLine(tr.c, s, tr.side * (tr.c.hw + LANE_OFF), _b);
            _v.set(lp.x, 0, lp.z).applyMatrix4(br.inv);
            c.exitX = _v.x; c.exitZ = _v.z; c.exitS = s; c.tr = tr;
            if (Math.sign(_v.z) !== Math.sign(sideW)) c.exitZ = sideW * Math.abs(_v.z);
          } else {
            w.r = c.tr; w.s = c.exitS; w.cross = null;
            w.dir = Math.sign(c.exitS - br.s) || 1;
          }
        } else { c.x += (dx / d) * ds; c.z += (dz / d) * ds; }
        if (w.cross) {
          _v.set(c.x, 0, c.z).applyMatrix4(br.m);
          w.x = _v.x; w.z = _v.z;
          w.y = Math.abs(c.z) < br.reach ? Math.max(LANE_Y, deckY(br, c.z)) : LANE_Y;
          const hx = c.stage === 2 ? c.exitX - c.x : 0, hz = c.stage === 2 ? c.exitZ - c.z : (c.stage === 0 ? c.sideL * (br.reach + 0.3) - c.z : (c.back ? c.sideL : -c.sideL));
          yaw = Math.atan2(hx, hz) + Math.atan2(br.ax, br.az);
        }
      } else {
        // on a lane: toward the goal's stretch by the next bridge or lane's end, or about the goal itself
        const here = segOf(w.r, w.s), there = segOf(g.r, g.s);
        let target = null, hop = null;
        if (here && there && here !== there && !w.gone) {
          hop = hopToward(here, there);
          if (hop) target = hop.s;
          else if (Math.hypot(w.x - vpw.x, w.z - vpw.z) > 40) {
            // no way there by the lanes: off out of sight, and there
            w.r = g.r; w.s = Math.max(g.r.s0, Math.min(g.r.s1, g.s + (hash1(w.seed * 3.3 + hours) - 0.5) * 8));
          }
        } else if (g.door || g.job || w.gone) target = here ? Math.max(here.lo, Math.min(here.hi, w.gone ? w.s : g.s)) : g.s;
        if (target != null) {
          const d = target - w.s;
          if (Math.abs(d) < 0.3 + ds) {
            w.s = target; ds = 0;
            if (hop?.br) { if (!startCross(w, hop.br, hop.back, hop.exit)) hop = null; }
            else if (hop?.j) {
              const J = hop.j;
              w.hop = { ...stepOver(J.x, J.z, J.x2, J.z2), then: 'lane', r: J.to, s: J.s2 };
            } else if (g.job && !w.gone) {
              const J = g.job, jx = J.kind === 'carry' ? J.a[0] : J.x, jz = J.kind === 'carry' ? J.a[1] : J.z;
              const H = stepOver(w.x, w.z, jx, jz);
              // (no way there on foot, or a front that is all wall: the work is done indoors)
              if (H.shut || inHouse(jx, jz, jx + 0.01, jz)) w.goal = { ...g, job: null, door: true };
              else if (!J.field || dryPath(w.x, w.z, jx, jz)) w.hop = { ...H, then: 'job' };
              else if (Math.hypot(w.x - vpw.x, w.z - vpw.z) > 40 && Math.hypot(jx - vpw.x, jz - vpw.z) > 40) { w.job = J; w.x = jx; w.z = jz; }
              else w.goal = { ...g, job: null, door: true };
            } else {
              // in at the door
              const rec = recOf(w.gone ? w.q.homeId : g.id);
              if (rec && w.door < 0.02 && byDoor(w, rec, false, (r, s) => { w.out = true; w.inId = g.id; w.inR = r; w.inS = s; w.door = 0; leaveStall(w); })) continue;
              w.vNow = 0; w.door = Math.min(1, (w.door || 0) + dt * 0.8);
              if (w.door >= 1) {
                if (w.gone) { walkers.splice(i, 1); continue; }
                w.out = true; w.inId = g.id; w.inR = w.r; w.inS = w.s; w.door = 0; leaveStall(w);
                continue;
              }
            }
          } else if (!w.shop) w.dir = Math.sign(d);
        } else if (here) {
          // about the place: back and forth over a stretch of the lane, stopping now and then
          w.span ??= litSpan(g.r, g.s, g.span || 10);
          w.a = Math.max(here.lo, w.span[0]); w.b = Math.min(here.hi, w.span[1]);
          if (w.b - w.a < 2) { w.a = Math.max(here.lo, g.s - 3); w.b = Math.min(here.hi, g.s + 3); }
          if (w.wait <= 0) {
            // (only when still going outward: once turned they walk back in, however far past the end they stood)
            if (w.s > w.b ? w.dir > 0 : w.s < w.a && w.dir < 0) { w.dir = -w.dir; w.wait = roomToStand(w) ? 0.8 + hash1(w.seed + clock * 0.37) * 4 : 0; }
            else if (hash1(w.seed * 11.3 + Math.floor(clock * 2)) < dt * 0.03 && roomToStand(w)) w.wait = 2 + hash1(w.seed + clock) * 6;
          }
        }
        if (!w.cross && !w.hop) {
          if (w.wait <= 0 && w.door < 0.02) {
            w.s += w.dir * ds;
            if (here) w.s = Math.max(here.lo, Math.min(here.hi, w.s));
            // coming up to an open stall: some stop to eat or buy a while
            if (!g.door && !g.job && !w.shop && w.mk < 0.05) for (let j = 0; j < market.length; j++) {
              const st = market[j];
              if (!st.on || st.c !== w.r.c || st.side !== w.r.side) continue;
              const d = (st.s - w.s) * w.dir;
              if (d < 0 || d > 0.8 + ds) continue;
              const slot = st.slots.indexOf(null);
              if (slot >= 0 && hash1(w.seed * 13.7 + st.seed * 5.1 + Math.floor(clock / 75)) < 0.5) {
                st.slots[slot] = w; w.shop = st; w.shopS = st.s + (slot - 1) * 0.48 + (w.seed - 0.5) * 0.1;
                w.wait = 14 + hash1(w.seed * 3.1 + clock) * 32;
              }
              break;
            }
          }
          if (w.shop && w.wait <= 0) leaveStall(w);
          const p = lanePos(w);
          const way = w.wait > 0 || w.shop || w.door > 0.02 ? null : sidestep(w, p, dt);
          w.x = p.x; w.z = p.z; w.y = LANE_Y;
          yaw = (way ?? Math.atan2(p.tx * w.dir, p.tz * w.dir)) + (w.wait > 0 && !w.shop ? (w.seed - 0.5) * 2.0 : 0);
          // turned to the door going in or just come out; to the stall when at one
          if (w.door > 0.02) yaw = Math.atan2(-p.tz * w.r.side, p.tx * w.r.side) + (entering ? 0 : Math.PI);
          if (w.shop && w.mk > 0.25) yaw = Math.atan2(p.tz * w.r.side, -p.tx * w.r.side) + (w.seed - 0.5) * 0.4;
        }
      }
      if (!w.job) w.phase += (ds / (2 * w.stride)) * TAU;
      if (attFree && attT < ATT_T - 0.7) yaw = Math.atan2(vpw.x - w.x, vpw.z - w.z);
      // turn smoothly
      let dy = yaw - w.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      w.yaw += dy * Math.min(1, dt * 6);
      _q.setFromAxisAngle(UP, w.yaw);
      _m.compose(_p.set(w.x, w.y, w.z), _q, _s.set(w.scale, w.scale, w.scale));
      const carry = lampOn > 0.45 && w.lampable && !w.job;
      let gaitW = gaitJ >= 0 ? gaitJ : w.shop && w.mk > 0.9 ? (w.shop.trade <= 1 && !carry ? 6 : 4) : w.vNow > 0.08 || w.door > 0.02 || (w.mk > 0.02 && w.mk < 0.9) ? 1 : 0;
      if (gaitW === 1 && w.vNow <= 0.08 && !w.job) w.phase += dt * 4.5;
      const bow = att ? Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (attT - 1.0) / 1.4)))) : 0;
      const onW = w === watch[0] || w === watch[1];
      const lookA = att && attT < ATT_T - 0.6;
      // where there is no front to walk in at (a yard, a kiln), they go from sight between the lane and the wall
      kHide = Math.max(0, Math.min(1, (w.door - 0.55) / 0.4));
      putP(w.phase, gaitW, w.seed, role, w.stride / w.scale, carry ? 2 : 0, carryJ, lookW(w, lookA || onW, lookA ? vpw.x : pbL.x, lookA ? vpw.z : pbL.z, bow, dt));
      if (carry) {
        // the lantern hangs about a stride's length ahead of the right hip
        const sc = w.scale, cy = Math.cos(w.yaw), sy = Math.sin(w.yaw), lx = -0.19 * sc, lz = 0.57 * sc, red = (w.seed * 23.1) % 1 < 0.55;
        addLight(w.x + lx * cy + lz * sy, w.y + 0.72 * sc, w.z - lx * sy + lz * cy, red ? 0.9 : 1.0, red ? 0.38 : 0.62, red ? 0.14 : 0.32, 2.6);
      }
      pi++;
    }
  }

  // people talking in the lane
  function talkInLane() {
    for (let i = 0; i < talkers.length; i++) {
      const t = talkers[i];
      // late on, most of them have gone in: only out of the camera's way, so nobody vanishes in front of it
      const late = (t.seed * 53.7) % 1 > out + 0.1;
      if (t.at == null) t.at = nearestCanal(t.x, t.z, { d: 0 });
      t.gone = !keepPlace(t, isHome(t.home) && !late, t.home, t.at.canal, t.at.side, t.at.s, [t.x, LANE_Y, t.z], t, dt);
      if (t.gone) continue;
      _q.setFromAxisAngle(UP, t.yaw);
      _m.compose(_p.set(t.x, LANE_Y, t.z), _q, _s.set(t.scale, t.scale, t.scale));
      putP(0, 4, t.seed, t.role, 0.6, 0, 0, lookW(t, t === watch[0] || t === watch[1], pbL.x, pbL.z, 0, dt));
      pi++;
    }
  }

  // on the corridor benches, in the dry, until late: the hip on the seat, turned round to the water
  function sitOnBenches() {
    for (let i = 0; i < sitters.length && pi < people.cap; i++) {
      const q = sitters[i], b = q.b, c = b.c;
      const f = sampleLine(c, b.s + q.ds, b.side * (c.hw + 0.85), _a), own = houseBy(b, c, b.side, b.s);
      if (!keepPlace(q, out > 0.5 && homeBy(b, c, b.side, b.s), own, c, b.side, b.s + q.ds, [f.x, LANE_Y, f.z], q, dt)) continue;
      const p = sampleLine(c, b.s + q.ds, b.side * (c.hw + 0.25 + 0.08 * q.scale), _a);
      q.x = p.x; q.z = p.z; q.yaw = Math.atan2(-p.tz * b.side, p.tx * b.side); q.seen = frameN;
      _q.setFromAxisAngle(UP, q.yaw);
      _m.compose(_p.set(p.x, LANE_Y + 0.54 - 0.541 * q.scale, p.z), _q, _s.set(q.scale, q.scale, q.scale));
      putP(0, 16, q.seed, q.role, 0.6, 0, 0, lookW(q, q === watch[0] || q === watch[1], pbL.x, pbL.z, 0, dt));
      pi++;
    }
  }

  // guests at the teahouse tables while it is lit or by day: more of them in the rain and of an evening
  function seatGuests() {
    if (guestRev !== bldRev && townRef) {
      guestRev = bldRev; guests.length = 0;
      for (const rec of townRef.buildings) (rec.parts?.seats || []).forEach((g, k) => {
        const [x, z] = recW(rec, g.x, g.z), h = hash1(x * 3.7 + z * 9.1);
        guests.push({ rec, k, x, z, y: rec.y + g.y, yaw: rec.yaw + g.yaw, seed: h, tab: hash1(rec.x * 1.7 + (k >> 1) * 5.9), second: k & 1, role: [0, 4, 2, 0, 2, 0][Math.floor(hash1(h * 71.3) * 6)], scale: 0.93 + 0.05 * hash1(h * 17.7), on: null });
      });
    }
    for (const g of guests) {
      if (pi >= people.cap) break;
      const want = isHome(g.rec.id) && clock > (g.rec.t0 ?? 0) + (g.rec.dur ?? 7) && hours > 7 && hours < 22.5
        && hash1(g.tab * 13.7 + Math.floor((hours + g.tab * 3) / 2.5) * 5.3) < (U.uRain.value > 0.3 ? 0.95 : hours > 16 ? 0.85 : 0.65)
        && (!g.second || hash1(g.seed * 31.3 + Math.floor((hours + g.tab * 3) / 2.5)) < 0.75);
      // they come and go while nobody is looking
      if (g.on == null || (g.on !== want && !sees(g.x, g.z, 1.4, g.y + 1))) g.on = want;
      const v = U.uViewPos.value;
      if (!g.on || (g.x - v.x) ** 2 + (g.y - v.y) ** 2 + (g.z - v.z) ** 2 > 900) continue;
      _q.setFromAxisAngle(UP, g.yaw);
      _m.compose(_p.set(g.x, g.y + 0.53 - 0.541 * g.scale, g.z), _q, _s.set(g.scale, g.scale, g.scale));
      putP(0, 17, g.seed, g.role, 0.6, 0, 0, 0);
      pi++;
    }
    night = U.uNight.value, rain = U.uRain.value;
  }

  // the night market under the corridors
  function keepNightMarket() {
    if (stallsDirty && landScan) layStalls();
    let si = 0;
    wares.begin();
    for (let i = 0; i < market.length; i++) {
      const st = market[i];
      const due = hours > st.open && hours < st.close && rain < 0.5 && homeBy(st, st.c, st.side, st.s);
      // the keeper comes out first and sets up; packs up, then goes in
      const v0 = sampleLine(st.c, st.s, st.side * (st.c.hw + STALL_OFF), _a), vy = Math.atan2(-v0.tz * st.side, v0.tx * st.side), vl = -0.12 + (st.seed - 0.5) * 0.3;
      const vAt = [v0.x + vl * Math.cos(vy) - 0.6 * Math.sin(vy), LANE_Y, v0.z - vl * Math.sin(vy) - 0.6 * Math.cos(vy)];
      st.who ??= { role: st.role, seed: st.seed, scale: 0.95 };
      const here = keepPlace(st, due || st.k > 0.02, houseBy(st, st.c, st.side, st.s), st.c, st.side, st.s, vAt, st.who, dt), first = st.k0 == null;
      st.k0 = 1;
      const open = due && here;
      if (first && open) st.k = 1;
      st.k = open ? Math.min(1, st.k + dt / 1.4) : Math.max(0, st.k - dt / 1.1);
      st.on = st.k > 0.6;
      if (st.steam >= 0 && !st.on) { fxRef?.removeSteam(st.steam); st.steam = -1; }
      if (st.k <= 0) {
        if (here && pi < people.cap) { _q.setFromAxisAngle(UP, vy); _m.compose(_p.set(...vAt), _q, _s.set(0.95, 0.95, 0.95)); putP(0, 6, st.seed, st.role, 0.6, 0, 0, 0); pi++; }
        continue;
      }
      const p = sampleLine(st.c, st.s, st.side * (st.c.hw + STALL_OFF), _a);
      // +z of the stall to the lane, toward the houses
      const yaw = Math.atan2(-p.tz * st.side, p.tx * st.side), cy = Math.cos(yaw), sy = Math.sin(yaw);
      st.x = p.x; st.z = p.z; st.yaw = yaw;
      const t1 = st.k - 1, up = 1 + 2.7 * t1 * t1 * t1 + 1.7 * t1 * t1, wide = 0.85 + 0.15 * st.k;
      _q.setFromAxisAngle(UP, yaw);
      _m.compose(_p.set(p.x, LANE_Y, p.z), _q, _s.set(wide, up, wide));
      stalls.m.setMatrixAt(si, _m); stalls.life.setXYZW(si, 0, 0, st.seed, 3); stalls.pose.setXYZW(si, st.trade, 0, 0, 0);
      wares.put('bucket', _m); if (st.trade === 3) wares.put('toys', _m);
      si++;
      const W = (lx, lz) => [p.x + lx * cy + lz * sy, p.z - lx * sy + lz * cy];
      if (lit) { const [lx, lz] = W(0.38, -0.12); addLight(lx, LANE_Y + 1.66 * up, lz, 1.05 * lampOn * st.k, 0.52 * lampOn * st.k, 0.2 * lampOn * st.k, 3.4); }
      if (st.on && st.trade <= 1 && st.steam < 0 && fxRef) { const [sx, sz] = W(st.trade ? -0.3 : -0.38, 0); st.steam = fxRef.addSteam(sx, LANE_Y + (st.trade ? 1.52 : 1.28), sz); }
      // the vendor behind the table, facing the lane
      if (here && pi < people.cap) {
        _m.compose(_p.set(vAt[0], LANE_Y, vAt[2]), _q, _s.set(0.95, 0.95, 0.95));
        putP(0, st.trade <= 1 ? 6 : 4, st.seed, st.role, 0.6, 0, 0, 0);
        pi++;
      }
    }
    stalls.m.count = si;
    fxRef?.setSteam(si > 0 ? 1 - rain : 0);
  }

  // washing at the steps, in the day and out of the rain: beating the cloth on the stone a while, then rinsing
  function washAtSteps() {
    for (let i = 0; i < washers.length; i++) {
      const w = washers[i];
      if (w.gone || pi >= people.cap) continue;
      const up = w.L?.up ? [[w.L.x, 0.1, w.L.z], [w.L.up[0], w.L.up[1], w.L.up[2]], [w.L.top[0], w.L.top[1], w.L.top[2]]] : null;
      w.role = 6;
      if (!keepPlace(w, rain <= 0.25 && night <= 0.2 + w.seed * 0.15 && homeBy(w, w.c, w.side, w.s), houseBy(w, w.c, w.side, w.s), w.c, w.side, w.s, [w.x, 0.08, w.z], w, dt, up)) continue;
      w.t -= dt;
      if (w.t < 0) { w.beat = !w.beat; w.t = w.beat ? 7 + R() * 9 : 6 + R() * 7; }
      w.ph += dt * 1.15;
      _q.setFromAxisAngle(UP, w.yaw);
      _m.compose(_p.set(w.x, 0.08, w.z), _q, _s.set(w.scale, w.scale, w.scale));
      putP(w.ph, 15, w.seed, 6, 0.6, w.beat ? 1 : 0, 0, 0);
      pi++;
      if (w.beat) wake(w.rx, w.rz, 0, 1, 0.8, 0.3, w.seed, 0.7);
      else wake(w.rx, w.rz, 0, 1, 1.2, 0.6, w.seed, 1.0);
      // her basin beside her, away from the steps, the wet cloth she beats, her basket of washing on the step above
      const cy = Math.cos(w.yaw), sy = Math.sin(w.yaw), far = (w.bx - w.x) * cy - (w.bz - w.z) * sy > 0 ? -1 : 1;
      if (w.beat) wares.put('beaten', _m);
      _q.setFromAxisAngle(UP, w.seed * TAU);
      wares.put('basin', _wm.compose(_p.set(w.x + far * 0.31 * cy - 0.03 * sy, 0.08, w.z - far * 0.31 * sy - 0.03 * cy), _q, _s.set(1, 1, 1)));
      wares.put('basket', _wm.compose(_p.set(w.bx, w.by, w.bz), _q, _s));
    }
    wares.end();
  }

  // pedlars with their carrying poles, stopping at a door; someone comes out to buy
  function walkPedlars() {
    if (vendors.length < 3 && homeLane.length >= 6 && R() < dt) addVendor();
    for (let i = 0; i < vendors.length; i++) {
      const v = vendors[i], r = v.r, c = r.c, B = v.buyer;
      let gait = 0;
      // he keeps to the lit part of his lane, and goes for good (unseen) if it goes dark
      if (v.hRev2 !== homeRev) { v.hRev2 = homeRev; const near = homeBy({}, c, r.side, v.s); v.lit = near ? litSpan(r, v.s, 60) : v.lit ?? [v.s - 4, v.s + 4]; v.dark = !near; }
      if (v.dark && !sees(v.x, v.z)) { vendors.splice(i--, 1); continue; }
      const lo = Math.max(r.s0 + 1, v.lit[0]), hi = Math.min(r.s1 - 1, v.lit[1]);
      if (v.state === 0) {
        if (v.wait > 0) { v.wait -= dt; v.vNow = Math.max(0, v.vNow - dt * 2.5); }
        else v.vNow = Math.min(v.v, v.vNow + dt * 1.5);
        const ds = v.vNow * dt;
        v.s += v.dir * ds;
        v.phase += (ds / (2 * v.stride)) * TAU;
        if (v.s > hi || v.s < lo) { v.dir = v.s > hi ? -1 : 1; v.s = Math.max(lo, Math.min(hi, v.s)); v.wait = 1 + R() * 2; v.stopS = NaN; }
        for (let j = 0; j < bridges.length; j++) {
          const br = bridges[j];
          if (br.canal !== c || nowT < br.t) continue;
          const ahead = (br.s - v.s) * v.dir;
          if (ahead > 0 && ahead < br.W / 2 + 1.2) { v.dir *= -1; v.wait = 1 + R(); v.stopS = NaN; break; }
        }
        v.cool -= dt;
        if (v.stopS !== v.stopS && v.cool <= 0) {
          let best = 30;
          v.door = null;
          for (let j = 0; j < homeLane.length; j++) {
            const hl = homeLane[j];
            if (!hl || hl.c !== c || hl.side !== r.side || hl.s < lo + 0.5 || hl.s > hi - 0.5) continue;
            const a = (hl.s - v.s) * v.dir;
            if (a > 3 && a < best) { best = a; v.door = hl; }
          }
          if (v.door) v.stopS = v.door.s + (R() - 0.5) * 1.6;
          else v.cool = 4;
        }
        if (v.stopS === v.stopS && (v.stopS - v.s) * v.dir <= 0) {
          v.state = 1; v.t = 18 + R() * 17; v.buyT = 2.5 + R() * 2.5; v.cool = 25 + R() * 25; v.stopS = NaN;
        }
        gait = v.vNow > 0.08 ? 1 : 0;
      } else {
        v.t -= dt;
        if (v.buyT > 0 && !B.on) {
          v.buyT -= dt;
          if (v.buyT <= 0) {
            const d = sampleLine(c, v.door.s, r.side * (c.hw + LANE_W + 0.05), _b);
            B.on = true; B.stage = 0; B.x = d.x; B.z = d.z; B.dx = d.x; B.dz = d.z;
            B.seed = R(); B.role = BUYERS[Math.floor(R() * BUYERS.length)]; B.scale = B.role === 2 || B.role === 3 ? 0.92 + R() * 0.06 : 0.97 + R() * 0.06;
            B.phase = R() * TAU; B.t = 0;
          }
        }
        if (v.t <= 0 && !B.on) { v.state = 0; v.wait = 2.6 + R(); }
        gait = B.on && B.stage === 1 && (B.t < 0.3 * B.T || B.t > 0.72 * B.T) ? 4 : 0;
      }
      // set down beside him while he waits; up again on the shoulder before he goes
      // (at an even pace: the pose, people.js, has its moments along it, and moves him out from under the pole)
      v.down += Math.max(-dt / 2.4, Math.min(dt / 2.4, (v.state === 1 && v.t > 2.6 && (v.down > 0 || Math.abs(v.turn) < 0.08) ? 1 : 0) - v.down));
      v.sw += ((gait === 1 ? 1 : 0) - v.sw) * Math.min(1, dt * 3.5);
      v.off += ((v.state === 1 ? (underWalk?.(v.x, v.z) ? 1.6 : 1.0) : LANE_OFF) - v.off) * Math.min(1, dt * 1.2);
      const p = sampleLine(c, v.s, r.side * (c.hw + v.off), _a);
      const yaw = v.state === 1 ? Math.atan2(-p.tz * r.side, p.tx * r.side) : Math.atan2(p.tx * v.dir, p.tz * v.dir);
      let dy = yaw - v.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      v.yaw += dy * Math.min(1, dt * 4); v.turn = dy;
      v.x = p.x; v.z = p.z;
      const out = 0.42 * THREE.MathUtils.smoothstep(v.down, 0.5, 0.95);
      if (pi < people.cap) {
        _q.setFromAxisAngle(UP, v.yaw);
        _m.compose(_p.set(p.x + Math.cos(v.yaw) * out * v.scale, LANE_Y, p.z - Math.sin(v.yaw) * out * v.scale), _q, _s.set(v.scale, v.scale, v.scale));
        putP(v.phase, gait, v.seed, v.role, v.stride / v.scale, 0, v.sw, v.down);
        pi++;
      }
      if (B.on && pi < people.cap) {
        // out of the door to the front basket, a word, down on her heels to pick through it, a word, and back in
        const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
        const mx = v.x + sy * 1.3 - cy * 0.12, mz = v.z + cy * 1.3 + sy * 0.12;
        let bg = 0, byaw = B.yaw;
        if (B.stage !== 1) {
          const tx = B.stage === 0 ? mx : B.dx, tz = B.stage === 0 ? mz : B.dz;
          const ddx = tx - B.x, ddz = tz - B.z, d = Math.hypot(ddx, ddz), st = 0.75 * dt;
          if (d <= st) {
            B.x = tx; B.z = tz;
            if (B.stage === 0) { B.stage = 1; B.t = 0; B.T = Math.max(6, v.t - 3); }
            else { B.on = false; v.buyT = 0; }
          } else { B.x += (ddx / d) * st; B.z += (ddz / d) * st; byaw = Math.atan2(ddx, ddz); bg = 1; }
          B.phase += (st / (2 * 0.5)) * TAU;
        } else {
          B.t += dt;
          byaw = v.yaw + Math.PI;
          const u = B.t / B.T;
          bg = u > 0.3 && u < 0.72 ? 5 : 4;
          if (u >= 1) B.stage = 2;
        }
        let db = byaw - B.yaw;
        db = Math.atan2(Math.sin(db), Math.cos(db));
        B.yaw += db * Math.min(1, dt * 5);
        if (B.on) {
          _q.setFromAxisAngle(UP, B.yaw);
          _m.compose(_p.set(B.x, LANE_Y, B.z), _q, _s.set(B.scale, B.scale, B.scale));
          kHide = B.stage === 1 ? 0 : 1 - Math.min(1, Math.hypot(B.x - B.dx, B.z - B.dz) / 0.7);
          putP(B.phase, bg, B.seed, B.role, 0.5 / B.scale, 0, 0, 0);
          pi++;
        }
      }
    }
  }

  // whoever is on the way somewhere (coming home, in or out of a door), and the fronts they go in by
  function crossDoorways() {
    errands.update(dt, drawErrand);
    fronts.update(dt, townRef?.buildings ?? [], (id) => isHome(id) || !!homesNow.get(id)?.door, (x, z) => sees(x, z, 6, 3), U.uViewPos.value, lampOn);
    if (lit) for (const q of fronts.openDoors()) addLight(q.x, q.y, q.z, 1.1 * q.k * lampOn, 0.6 * q.k * lampOn, 0.26 * q.k * lampOn, 3.6);
  }

  // the crews at work
  function workCrews() {
    const nowB = BU.uBuildT.value;
    for (let i = crafts.length - 1; i >= 0; i--) {
      const m = crafts[i];
      const segs = m.segs;
      if (nowB < segs[0].t0) continue;
      while (m.si < segs.length - 1 && nowB > segs[m.si].t1) { m.si++; m.hi = 0; }
      const sg = segs[m.si];
      if (nowB > sg.t1 && m.si === segs.length - 1) { crafts[i] = crafts[crafts.length - 1]; crafts.length--; continue; }
      if (pi >= people.cap) continue;
      let gait = 0, A = 0, carry = 0, ph = 0, stride = 0.6, yaw = m.yaw;
      if (sg.k === 0) {
        const d = Math.min(sg.L, Math.max(0, (nowB - sg.t0) * sg.v));
        let j = 0;
        while (j < sg.n - 2 && sg.cum[j + 1] < d) j++;
        const a = j * 3, b = a + 3, P3 = sg.P3;
        const u = Math.min(1, (d - sg.cum[j]) / Math.max(1e-4, sg.cum[j + 1] - sg.cum[j]));
        m.x = P3[a] + (P3[b] - P3[a]) * u; m.y = P3[a + 1] + (P3[b + 1] - P3[a + 1]) * u; m.z = P3[a + 2] + (P3[b + 2] - P3[a + 2]) * u;
        if (Math.abs(P3[b] - P3[a]) + Math.abs(P3[b + 2] - P3[a + 2]) > 1e-4) yaw = Math.atan2(P3[b] - P3[a], P3[b + 2] - P3[a + 2]);
        gait = d < sg.L - 0.01 ? 1 : 0; carry = sg.carry; stride = sg.stride;
        ph = m.ph0 + (d / (2 * stride)) * TAU;
      } else if (sg.k === 1) {
        m.x = sg.x; m.y = sg.y; m.z = sg.z; yaw = sg.yaw; gait = sg.gait;
        const H = sg.hits;
        if (H) {
          // the mallet goes up over a third of a second and comes down on the beat
          while (m.hi < H.length && H[m.hi] < nowB - 0.12) m.hi++;
          if (m.hi < H.length) {
            const tn = H[m.hi] - nowB;
            if (tn >= 0 && tn <= 0.1) A = tn / 0.1;
            else if (tn > 0.1 && tn < 0.46) { const u = (0.46 - tn) / 0.36; A = u * u * (3 - 2 * u); }
          }
        }
      } else {
        const u = Math.min(1, Math.max(0, (nowB - sg.t0) / (sg.t1 - sg.t0)));
        m.x = sg.a[0] + (sg.b[0] - sg.a[0]) * u; m.y = sg.a[1] + (sg.b[1] - sg.a[1]) * u; m.z = sg.a[2] + (sg.b[2] - sg.a[2]) * u;
        yaw = sg.yaw; gait = 13; ph = ((u * sg.L) / 0.3) * Math.PI;
      }
      let dyaw = yaw - m.yaw;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      m.yaw += dyaw * Math.min(1, dt * 7);
      _q.setFromAxisAngle(UP, m.yaw);
      _m.compose(_p.set(m.x, m.y, m.z), _q, _s.set(m.scale, m.scale, m.scale));
      putP(ph, gait, m.seed, 8, stride / m.scale, A, carry, 0);
      pi++;
    }
    for (let i = crewProps.length - 1; i >= 0; i--) {
      const p = crewProps[i];
      if (nowB > p.tOut + p.grow) { crewProps[i] = crewProps[crewProps.length - 1]; crewProps.length--; continue; }
      const k = Math.min(1, Math.max(0, (nowB - p.tIn) / p.grow), Math.max(0, (p.tOut + p.grow - nowB) / p.grow));
      if (k < 0.002 || qi >= props.cap) continue;
      _m.compose(_p.set(p.x, p.y, p.z), p.q, _s.set(p.r, p.len * k, p.r));
      props.m.setMatrixAt(qi, _m);
      props.life.setXYZW(qi, p.len, 0, p.seed, p.kind);
      qi++;
    }
    props.m.count = qi;
  }

  // egrets (the first two slots are the cormorants on the sampan)
  function flyEgrets() {
    let ei = 2;
    egretTick++;
    const stay = 1 - season.w * 0.8;
    for (let i = 0; i < birdList.length; i++) {
      const e = birdList[i];
      if (e.seed > stay) continue;
      e.t -= dt;
      // off as soon as anyone comes near, or a house goes up beside it
      if (!e.fly && e.t > 0.4 && (egretTick + i) % 12 === 0 && (walkers.some((w) => !w.out && !w.gone && Math.abs(w.x - e.x) < 4.5 && Math.hypot(w.x - e.x, w.z - e.z) < 4.5) || (e.c && byHouses(e.x, e.z)))) e.t = 0.4 * e.seed;
      // drawn in on itself at rest: some by day, all of them by night
      const calm = hours < 5.2 || hours > 19 || (e.phase * 3.7) % 1 < 0.35;
      if (e.rest == null || (calm !== e.rest && (e.fly || !sees(e.x, e.z, 1, 1)))) e.rest = calm;
      if (!e.fly && e.t < 0) {
        const to = egretSpot();
        if (to) {
          e.fly = { x0: e.x, z0: e.z, y0: e.y, x1: to.x, z1: to.z, y1: to.y, yaw1: to.yaw, wade: to.wade, u: 0, len: Math.max(10, Math.hypot(to.x - e.x, to.z - e.z)) };
          e.yaw = Math.atan2(to.x - e.x, to.z - e.z);
        } else e.t = 20;
      }
      let y = e.y, gait = e.rest ? 0.4 : 0;
      if (e.fly) {
        const f = e.fly;
        f.u += (dt * 6) / f.len;
        const u = Math.min(1, f.u);
        e.x = f.x0 + (f.x1 - f.x0) * u; e.z = f.z0 + (f.z1 - f.z0) * u;
        y = f.y0 + (f.y1 - f.y0) * u + Math.sin(u * Math.PI) * Math.min(14, 5 + f.len * 0.04);
        gait = 3;
        if (u >= 1) { e.fly = null; e.y = f.y1; e.yaw = f.yaw1; e.wade = f.wade; e.t = 25 + R() * 70; y = e.y; gait = e.rest ? 0.4 : 0; }
      }
      _q.setFromAxisAngle(UP, e.yaw);
      _m.compose(_p.set(e.x, y - (gait > 2 ? 0.55 : 0.0), e.z), _q, _s.set(1, 1, 1));
      birds.m.setMatrixAt(ei, _m);
      birds.life.setXYZW(ei, e.phase + clock, gait, e.seed, 0);
      if (e.wade && !gait) {
        const peck = Math.sin((e.phase + clock) * 0.6);
        if (peck > 0.9) wake(e.x + Math.sin(e.yaw) * 0.35, e.z + Math.cos(e.yaw) * 0.35, 0, 1, 0.9, 0.9, e.seed, 1.2);
      }
      ei++;
    }
    birds.m.count = ei;
  }

  // ducks and geese. A boat coming along their canal: they draw into a tight line and hurry clear of its
  // track. At night they tuck up asleep against the bank (somewhere no boat is tied up).
  function swimDucks() {
    dn = 0; dfn = 0;
    buildHulls();
    const pbW = playerW();
    for (let f = 0; f < flocks.length; f++) {
      const fl = flocks[f];
      const c = fl.c;
      fl.t -= dt;
      if (fl.t < 0) { fl.t = 40 + R() * 80; if (R() < 0.4) fl.dir *= -1; else fl.pause = 8 + R() * 15; }
      let clear = true;
      if (night > 0.4 && c) {
        const mid = fl.s - fl.dir * 1.5;
        for (let j = 0; j < moored.length; j++) { const b = moored[j]; if (!b.gone && b.c === c && b.side === fl.side && Math.abs(b.s - mid) < 8) { clear = false; break; } }
        for (let j = 0; clear && j < landings.length; j++) { const L = landings[j]; if (L.c === c && L.side === fl.side && Math.abs(L.s - mid) < 6) clear = false; }
        for (let j = 0; clear && j < bridges.length; j++) { const br = bridges[j]; if (br.canal === c && Math.abs(br.s - mid) < br.W / 2 + 5) clear = false; }
      }
      fl.sleep += ((night > 0.55 && clear ? 1 : 0) - fl.sleep) * Math.min(1, dt * 0.08);
      const awake = 1 - fl.sleep;
      let near = 0;
      if (c) for (let j = 0; j < boatList.length; j++) { const o = boatList[j]; if (o.c !== c) continue; const d = (o.s - fl.s) / 10; const k = Math.exp(-d * d); if (k > near) near = k; }
      fl.part += (near - fl.part) * Math.min(1, dt * 1.2);
      fl.cd = (fl.cd || 0) - dt;
      if (pbW.rowing && fl.cd <= 0 && (pbW.v > 0.3 || fl.members.some((m) => pbDist(pbW, m.x, m.z) < 2.5))) {
        // put up again only if the boat keeps on at them
        const rd = clock - (fl.upT ?? -99) < 15 ? 2.5 : 4;
        for (const m of fl.members) if (pbDist(pbW, m.x, m.z) < rd) { scatter(fl, pbW); fl.upT = clock; break; }
      }
      const v = (fl.pause > 0 ? 0.04 : fl.v) * (1 + fl.part * 0.7) * (fl.sleep > 0.5 && clear ? 0 : 1) * (0.25 + 0.75 * awake);
      if (fl.pause > 0) fl.pause -= dt;
      const scale = fl.goose ? 1.6 : 1;
      // (one in three keeps its head up, taking turns: a raft of birds all tucked up was a row of white stones)
      const gait = fl.sleep > 0.6 ? 2 : 1;
      if (fl.lake) {
        // round the lake on an ellipse well outside the sampan's, drawing in to the shore for the night
        fl.a += (fl.dir * v * dt) / 34;
        const f0 = 0.62 + 0.06 * Math.sin(clock * 0.011 + fl.members[0].wob) + 0.24 * fl.sleep;
        for (let k = 0; k < fl.members.length; k++) {
          const m = fl.members[k];
          const a = fl.a - (fl.dir * m.back * scale * (1 - 0.1 * fl.sleep)) / 34;
          const ca = Math.cos(a), sa = Math.sin(a);
          let tx = -sa * 58 * fl.dir, tz = ca * 38 * fl.dir;
          const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
          const lat = (m.lat * scale + Math.sin(clock * 0.15 + m.wob) * 0.3 * awake) * (1 - 0.15 * fl.sleep);
          // drawn in for the night only as far as open water: they sleep at the edge of the lotus and the reeds
          const f = Math.min(f0, lakeClearR(a) - 0.06 - Math.max(0, -lat * fl.dir) / Math.min(LAKE.rx, LAKE.rz));
          const off = fright(m, dt);
          const x = LAKE.x + ca * LAKE.rx * f - tz * lat + off.x, z = LAKE.z + sa * LAKE.rz * f + tx * lat + off.z;
          const yaw = (m.fl > 0 ? Math.atan2(m.vx, m.vz) : Math.atan2(tx, tz) + Math.sin(clock * 0.21 + m.wob) * 0.25 * awake) + (fl.sleep * (m.seed - 0.5) * 1.2);
          _q.setFromAxisAngle(UP, yaw);
          _m.compose(_p.set(x, -0.005, z), _q, _s.set(scale, scale, scale));
          m.x = x; m.z = z;
          putD(clock + m.phase, m.fl > 0 ? 3 : gait === 2 && (fl.members.indexOf(m) + Math.floor(clock / 23)) % 3 === 0 ? 1 : gait, m.seed, fl.goose ? 1 : 0);
          if (m.fl > 0) wake(x, z, yaw, 0, 1.0 * scale, 0.7, m.seed, 2.0);
          if (gait === 1 && v > 0.1) wake(x, z, yaw, 0, 0.8 * scale, 0.3, m.seed, v);
        }
        continue;
      }
      fl.s += fl.dir * v * dt;
      if (fl.s > c.length - 15 || fl.s < 15) { fl.dir *= -1; fl.s = Math.max(15, Math.min(c.length - 15, fl.s)); }
      const spread = (1 - 0.8 * fl.part) * (1 - 0.7 * fl.sleep);
      const base = c.hw * (0.55 + 0.1 * fl.part) * (1 - fl.sleep) + (c.hw - 0.4) * fl.sleep;
      for (let k = 0; k < fl.members.length; k++) {
        const m = fl.members[k];
        const s = fl.s - fl.dir * m.back * scale * (1 - 0.05 * fl.sleep);
        let lat = fl.side * (base + (m.lat * scale + Math.sin(clock * 0.15 + m.wob) * 0.4 * awake) * spread);
        // the fright's offset, laid along and across the canal so the wall holds them
        const off = fright(m, dt);
        const t0 = sampleLine(c, s, 0, _a);
        const sF = s + off.x * t0.tx + off.z * t0.tz;
        lat = clearHulls(c, sF, lat - off.x * t0.tz + off.z * t0.tx);
        const p = sampleLine(c, sF, lat, _a);
        const yaw = m.fl > 0 ? Math.atan2(m.vx, m.vz) : Math.atan2(p.tx * fl.dir, p.tz * fl.dir) + Math.sin(clock * 0.21 + m.wob) * 0.25 * awake * (1 - fl.part) + fl.sleep * (m.seed - 0.5) * 1.0;
        _q.setFromAxisAngle(UP, yaw);
        _m.compose(_p.set(p.x, -0.005, p.z), _q, _s.set(scale, scale, scale));
        m.x = p.x; m.z = p.z;
        putD(clock + m.phase, m.fl > 0 ? 3 : gait === 2 && (fl.members.indexOf(m) + Math.floor(clock / 23)) % 3 === 0 ? 1 : gait, m.seed, fl.goose ? 1 : 0);
        if (m.fl > 0) wake(p.x, p.z, yaw, 0, 1.0 * scale, 0.7, m.seed, 2.0);
        else if (gait === 1) {
          if (v > 0.1) wake(p.x, p.z, yaw, 0, 0.8 * scale, 0.3, m.seed, v);
          else if (Math.sin((clock + m.phase) * 0.37 + m.seed * 9) > 0.9) wake(p.x, p.z, yaw, 1, 0.7 * scale, 0.6, m.seed, 1.0);
        }
      }
    }
    ducks.m.count = Math.min(dn, ducks.cap); ducksFar.m.count = Math.min(dfn, ducksFar.cap);
  }

  // cats
  function prowlCats() {
    placeCats();
    let ci = 0;
    for (let i = 0; i < catList.length; i++) {
      const k = catList[i];
      if (rain > 0.4) continue;
      k.t -= dt;
      let gait = k.state === 1 ? 1 : k.state === 0 ? 0 : 2;
      if (k.state === 0 && k.t < 0) { k.state = 2; k.t = 2 + R() * 2; }
      else if (k.state === 2 && k.t < 0) {
        if (k.wall && !k.walked) { k.state = 1; k.t = 8 + R() * 14; k.dir = R() < 0.5 ? 1 : -1; k.walked = true; }
        else { k.state = 0; k.t = 50 + R() * 70; k.walked = false; }
      } else if (k.state === 1) {
        const ds = 0.42 * dt;
        k.s += k.dir * ds;
        k.ph += (ds / 0.3) * TAU;
        let stop = k.t < 0 || k.s < k.lo || k.s > k.hi || (!k.bench && underCorridor(k.c, k.side, k.s + k.dir * 0.6, 0));
        k.s = Math.max(k.lo, Math.min(k.hi, k.s));
        for (let j = 0; j < bridges.length; j++) { const br = bridges[j]; if (br.canal === k.c && (br.s - k.s) * k.dir > 0 && (br.s - k.s) * k.dir < br.W / 2 + 1.5) stop = true; }
        if (stop) { k.state = 2; k.t = 1.5 + R(); }
      }
      if (k.wall) {
        const p = sampleLine(k.c, k.s, k.side * k.off, _a);
        k.x = p.x; k.z = p.z;
        if (k.state === 1) k.yaw = Math.atan2(p.tx * k.dir, p.tz * k.dir);
      }
      _q.setFromAxisAngle(UP, k.yaw);
      _m.compose(_p.set(k.x, k.y, k.z), _q, _s.set(1, 1, 1));
      cats.m.setMatrixAt(ci, _m);
      cats.life.setXYZW(ci, k.ph, gait, k.seed, 0);
      ci++;
    }
    cats.m.count = ci;
  }

  const api = {
    group,
    mirrorLod,
    // the townspeople's meshes and paint, for the boot to wait on behind the loader; resolves whatever happens
    loadPeople: (renderer) => folk.load(renderer),
    // play.js fills these every frame before update: { m: Matrix4, a: aLife Vector4, b: aPose Vector4 }
    puppets,
    // the boatman's net: gait 18 the cast (aLife.x its progress 0..1), 19 hauling (aLife.x the stroke's phase); the
    // dragon boat crew (role 18): 20 paddling, 21 the drum, 23 the steering sweep, 24 the flag (see crewRig)
    gaits: { cast: 18, haul: 19, paddle: 20, drum: 21, steer: 23, flag: 24 },
    // A dragon boat's crew for play's boats: paddlers in pairs on the thwarts, the drummer at the bow facing aft over
    // his drum, the helmsman standing on the stern sweep, a flag-waver in the bow. rig.pose(m, phase, k, out) puts
    // them aboard the boat at matrix m (origin on the waterline, +z the bow) for one beat phase in radians (every
    // blade goes in, and the drum is struck, at each whole turn) and a 0..1 effort, pushing puppets into out (by
    // default life.puppets.people, so call it after play fills that); it returns true on the frame the blades go
    // in, with rig.splash holding where (on the water, in the world). drumPhase, if given, drives the drum alone
    crewRig({ len = 11.5, beam = 1.1, floorY = 0.05, pairs = 9, color = 0, seed = 1, sweepSide = -1, flag = true } = {}) {
      const rr = (k) => hash1(seed * 31.7 + k * 7.13);
      const seats = [];
      const za = len / 2 - 2.6, zb = -len / 2 + 1.9;
      for (let i = 0; i < pairs; i++) for (const sd of [1, -1]) {
        seats.push({ x: sd * (beam / 2 - 0.14), z: pairs > 1 ? za + ((zb - za) * i) / (pairs - 1) : 0, sd, gait: 20, yaw: 0, seed: rr(i * 2 + (sd > 0 ? 0 : 1)), sc: 0.95 + rr(i * 5 + sd + 40) * 0.08 });
      }
      seats.push({ x: 0, z: len / 2 - 1.0, sd: 1, gait: 21, yaw: Math.PI, seed: rr(91), sc: 1 });
      seats.push({ x: 0, z: -len / 2 + 0.75, sd: sweepSide, gait: 23, yaw: 0, seed: rr(92), sc: 1.02 });
      if (flag) seats.push({ x: 0, z: len / 2 - 0.47, sd: 1, gait: 24, yaw: 0, seed: rr(93), sc: 1 });
      const pool = seats.map(() => ({ m: new THREE.Matrix4(), a: new THREE.Vector4(), b: new THREE.Vector4() }));
      const wet = seats.filter((q) => q.gait === 20).map(() => new THREE.Vector3());
      const sm = new THREE.Matrix4(), sq = new THREE.Quaternion(), sp = new THREE.Vector3(), ss = new THREE.Vector3();
      let last = null;
      const rig = {
        seats, splash: [],
        pose(m, phase, k = 0.5, out = puppets.people, drumPhase = phase) {
          const caught = last != null && Math.floor(phase / TAU) !== Math.floor(last / TAU);
          last = phase;
          rig.splash.length = 0;
          let wi2 = 0;
          for (let i = 0; i < seats.length; i++) {
            const q = seats[i], e = pool[i];
            sq.setFromAxisAngle(UP, q.yaw);
            sm.compose(sp.set(q.x, floorY + (q.gait === 24 ? 0.1 : 0), q.z), sq, ss.set(q.sc, q.sc, q.sc));
            e.m.multiplyMatrices(m, sm);
            // the helmsman's sway and the flag's sweeps go slower than the beat
            e.a.set(q.gait === 23 ? phase * 0.125 : q.gait === 24 ? phase * 0.25 : q.gait === 21 ? drumPhase : phase, q.gait, q.seed, 18);
            e.b.set(0.6, q.sd, k, color);
            out.push(e);
            if (q.gait === 20 && caught) {
              const v = wet[wi2++].set(q.x + q.sd * 0.25 * q.sc, 0, q.z + 1.06 * q.sc).applyMatrix4(m);
              v.y = m.elements[13];
              rig.splash.push(v);
            }
          }
          return caught;
        },
      };
      return rig;
    },
    // play.js's boat ({ x, z, h, vx, vz }), for the boats going by to keep clear of
    playerBoat: null,
    // is the trader's boat tied up (it is on its way in for a while after the game says it has come)?
    get traderIn() { return trips.some((t) => t.phase === 'moored' && !t.gone); },
    get traderSailing() { return trips.some((t) => t.phase === 'in'); },
    // where the trader's boat lies, or will when it next comes: { x, z, yaw }, null if nowhere
    traderBerth() {
      const t = trips.find((q) => q.phase !== 'out');
      if (t) { const p = sampleLine(t.c, t.sM, t.offM, _b); return { x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }; }
      const tr = world.game?.trader ?? null, m = tr?.coming || tr;
      if (m?.x != null) return { x: m.x, z: m.z, yaw: m.yaw };
      const h = nearestCanal(HEART[0], HEART[1], { d: 0 });
      if (!h.canal) return null;
      const off = h.canal.hw - 1.5;
      return { x: h.px - h.tz * h.side * off, z: h.pz + h.tx * h.side * off, yaw: Math.atan2(h.tx, h.tz) };
    },
    // play's own hulls on the water this frame (festival boats and the like), as capsules { x, z, fx, fz, half, hb }:
    // the ducks keep clear of them as of the town's boats
    hulls: [],
    // events: 'squawk' { x, z, goose, n } when a flock takes fright at the player's boat
    on(name, fn) { (evH[name] ||= []).push(fn); },
    // a stretch of canal shut to the town's boats (play's races): { canal: its id or the canal, s0, s1 } or null.
    // Boats on it pull in to the nearer wall and stop, boats coming up to it wait short of it; the moored stay put
    closeWater: null,
    // which houses the light has reached (flame.isLit); with none given every house counts as lit
    setLit(fn) { litTest = fn || null; homeRev++; },
    // play/flame.js itself, for where the stroke's eye is and whether the flame is in the hand
    useFlame(f) { flameRef = f; },
    // game's 'homecoming' { rec, family, people, from: { x, z } }: they come back to their own door and in
    homecoming(e) { everHome = true; keepHomes(0); comeHome(e); },
    // the finale: hold(true) keeps everybody where they live though the lamps go out (the town is dark for a minute, not
    // empty); lamps({ x, z, r, out }) puts out what they carry and hang out, but within r of where the light set out
    hold(on) { held = on; if (!on) homeRev++; },
    // Two children running down a lane (play/habits.js says how far): from arc s on the bank of canal c, `len` metres
    // the way dir goes. go(u): as far as u metres past where they were asked for; u: where the first of them is now
    racers({ c, side, s, dir, len, v = 4.4 }) {
      const a0 = Math.max(1, Math.min(c.length - 1, s)), a1 = Math.max(1, Math.min(c.length - 1, s + dir * len)), pre = Math.abs(a0 - s), all = Math.abs(a1 - a0);
      if (all < 6) return null;
      const kids = [0, 1].map((i) => {
        const pts = [];
        for (let k = 0, n = Math.ceil(all / 2.5); k <= n; k++) { const p = sampleLine(c, a0 + ((a1 - a0) * k) / n, side * (c.hw + LANE_OFF + (i ? 0.5 : -0.35)), _b); pts.push([p.x, LANE_Y, p.z]); }
        const who = { role: 16, seed: i ? 0.31 : 0.83, scale: i ? 0.62 : 0.72, kid: true, lamp: !i, back: 0, lat: 0 };
        return errands.send({ who, v: v * (i ? 1.04 : 1), path: pathOf(pts, 1), run: true, stride: strideFor(1.9, 16) * who.scale * 1.3, delay: i * 0.45, fadeIn: 2.5, fadeOut: 3, goal: 0,
          tick(a) { if (a.d >= a.goal - i * 1.3) { a.wait = 0.06; const e = U.uViewPos.value; a.face = Math.atan2(e.x - a.x, e.z - a.z); } } });
      });
      const toD = (u) => ((u - pre) / all) * kids[0].path.L;
      return {
        go(u) { for (const a of kids) a.goal = Math.min(toD(u), a.path.L + 1); },
        get u() { return (kids[0].d / kids[0].path.L) * all + pre; },
        get x() { return kids[0].x; }, get z() { return kids[0].z; },
        get gone() { return !kids.some((a) => errands.list.includes(a)); },
      };
    },
    // the stage's own lamps have just caught: the play begins there and then, whatever the hour, and runs its course
    strikeUp(secs = 150) { playTill = clock + secs; },
    lamps({ x = 0, z = 0, r = 0, out = 0 } = {}) { RUN.set(x, r, z, out); },
    lampAt, // how far a lamp out there is alight for all that (1 but in the finale)
    // a family out of its door and down to the edge of the bank to watch (rec), or everybody in again (null).
    // vigils(): where they stand, [x, z, out over the water x, z]; kneel(true): they go down to the water
    vigil, vigils: () => atBank.filter((a) => a.path.L - a.d < 0.1 && a.stay).map((a) => a.spot), kneel(on) { for (const a of atBank) if (a.spot) a.idle = on && a.who.role !== 4 && a.who.role !== 17 ? 6 : 0; },
    // a hand on a boat tied up at (x, z): it rocks. True if there is one
    nudge(x, z) {
      for (const b of moored) {
        if (b.gone || b.px == null) continue;
        const dx = x - b.px, dz = z - b.pz, c = Math.cos(b.pyaw), s = Math.sin(b.pyaw);
        if (Math.abs(dx * c - dz * s) > 0.95 || Math.abs(dx * s + dz * c) > 3.5) continue;
        b.nudge = 1; b.nudgeT = 0;
        return { x: b.px, z: b.pz, yaw: b.pyaw };
      }
      return null;
    },
    // is anybody in at this house (their family back, not only the lamps lit)
    isHome,
    get fx() { return fxRef; },
    debug: { birdList, fronts, errands, ferries, homesNow, sees, waterLit, work, HF, trips, market, boatList, walkers, talkers, washers, moored, flocks, bridges, sampan, crafts, crewProps, vendors, catList, landings, benches, sitters, lod: (m, m2 = PEOPLE_LOD2) => { PEOPLE_LOD = m; PEOPLE_LOD2 = m2; }, duckLod: (m) => (DUCK_LOD = m) },
    // a building was placed (its record from town.place) at build-clock time t0: send a crew to build it
    addBuild,
    setCorridors,
    // fx.js, for the steam over the market's pots
    useFx(fx) { fxRef = fx; },
    // before the game hands over its people: a walker for a house, living a plain day
    addResident(x, z) { addResidentLegacy(x, z); },
    // game.residents.list(): [{ id, homeId, sex, age, stage, trade, workId, home {x, z, door}, work, plan }], again
    // whenever it changes; bodies are kept by id, so nobody already about is reshuffled
    setPeople(list) {
      for (const [id, e] of persons) if (id.startsWith('legacy')) { if (e.w) walkers.splice(walkers.indexOf(e.w), 1); persons.delete(id); }
      for (const id of [...homeIds.keys()]) if (String(id).startsWith('legacy')) dropHome(id);
      setPeople(list);
    },
    useTown(t) { townRef = t; fxRef?.useTown?.(t); },
    // the person under a ray (a THREE.Raycaster): { pid, pos (the head) } or null
    pick(raycaster) {
      const ray = raycaster.ray;
      let best = null, bt = Infinity;
      for (const w of walkers) {
        if (!visibleW(w)) continue;
        const sc = w.scale;
        _pa.set(w.x, w.y + 0.15 * sc, w.z); _pb.set(w.x, w.y + 1.62 * sc, w.z);
        const d2 = ray.distanceSqToSegment(_pa, _pb, _ph);
        const r = 0.3 * sc + 0.05, t = _ph.distanceTo(ray.origin), far = r + Math.min(t, 90) * 0.005;
        if (d2 > far * far) continue;
        // (far off a person is a few pixels wide: a near miss counts, after anyone hit squarely)
        const k = d2 <= r * r ? t : 1e4 + Math.sqrt(d2) / t;
        if (k < bt) { bt = k; best = w; }
      }
      return best ? { pid: best.pid, pos: new THREE.Vector3(best.x, best.y + 1.55 * best.scale, best.z) } : null;
    },
    // the game's trader: { phase: 'arrive' | 'leave' | 'buy' | 'loaded', trader: game.trader } ('loaded' at boot and
    // after a load: a boat already in lies moored, nothing sails)
    cargo(e) {
      const tr = e?.trader;
      if (!e) return;
      // no trader puts in to a dark bank, nor under the player's hand: the visit is kept till the water is clear
      waitTrip = null;
      if ((e.phase === 'loaded' || e.phase === 'arrive') && tr?.present && !tradeOk(tr)) { trips.length = e.phase === 'loaded' ? 0 : trips.length; waitTrip = tr; return; }
      if (e.phase === 'loaded') {
        for (const q of trips) if (q.slot >= 0 && boatU) boatU[q.slot].set(0, -99999, 0, 0);
        trips.length = 0;
        const t = tr?.present && newTrip(tr);
        if (t) { t.arrived = true; t.cover = 0; trips.push(t); }
      } else if (e.phase === 'arrive' && tr?.present) {
        for (const q of trips) if (q.arrived) { q.phase = 'out'; q.v = 0; }
        const q = trips.find((q) => q.phase === 'in' && !q.arrived);
        const t = newTrip(tr);
        if (!t) return;
        if (q && q.c === t.c && Math.abs(q.sM - t.sM) < 1) {
          // the boat seen coming is this one, in on time
          q.arrived = true; q.visit = t.visit; q.l0 = t.l0; q.units = t.units;
          // (early, if the clock was put on: in now at a boat's pace)
          const rem = Math.max(0, (q.sM - q.s) * q.dirS);
          if (q.pt < q.T) aim(q, rem, Math.min(q.T - q.pt, rem / 3.2 + 1.5));
          return;
        }
        t.phase = 'in'; t.arrived = true; t.cover = 1; t.man.a = 0;
        if (q && q.c === t.c && (t.sM - q.s) * t.dirS > 3) {
          // coming to another mooring down the same water: on to there
          trips.splice(trips.indexOf(q), 1);
          aim(t, (t.sM - q.s) * t.dirS, 0);
        } else {
          // not seen coming: in quickly from as far up as is out of sight, or 30 m; one that was coming elsewhere
          // sails on by
          if (q) { q.offM = q.offL; q.phase = 'out'; }
          aim(t, Math.min(30, outOfSight(t, 30)), 0);
        }
        trips.push(t);
      } else if (e.phase === 'leave') {
        for (const q of trips) if (q.arrived) {
          if (q.phase === 'in') q.phase = 'out';
          else if (q.phase === 'moored') q.phase = 'board';
        }
      } else if (e.phase === 'buy' && tr) {
        const q = trips.find((q) => q.visit === tr.visit && q.arrived && q.phase !== 'out');
        if (q) setUnits(q, tr);
      }
    },
    // the card opened on a resident (null when it closes): they stop, turn to the camera, bow a little, go on
    attend(pid) {
      if (pid === attPid && pid != null) return;
      attPid = pid ?? null; attT = 0;
    },
    // where a person is (the head), indoors their door; null if they have no body
    where(pid) {
      const w = persons.get(pid)?.w;
      if (!w) return null;
      if (w.out) { const p = sampleLine(w.inR.c, w.inS, w.inR.side * (w.inR.c.hw + LANE_W - 0.2), _b); return new THREE.Vector3(p.x, LAND_Y + 1.6, p.z); }
      return new THREE.Vector3(w.x, w.y + 1.55 * w.scale, w.z);
    },
    // 'home' | 'working' | 'walking' | 'crossing' | 'shopping' | 'strolling' | 'resting', or null
    doing(pid) {
      const w = persons.get(pid)?.w;
      if (!w) return null;
      if (w.er) return 'walking';
      if (w.out) return w.goal?.at === 'work' ? 'working' : 'home';
      if (w.job) return 'working';
      if (w.cross) return 'crossing';
      if (w.shop) return 'shopping';
      if (w.vNow > 0.1) return w.goal && !w.goal.door && !w.goal.job ? 'strolling' : 'walking';
      return 'resting';
    },
    lights: lampLights,
    update(step, inSeason, lamps = 0, hour = 12) {
      dt = step; season = inSeason; lampOn = lamps; hours = hour;
      clock += dt;
      // how many of the town's people are out at this hour: everyone by day, fewer through the evening, a few
      // late walkers after midnight
      out = outAt(hours);
      lit = lampOn > 0.05;
      lampNow = lampOn;
      look();
      findWork();
      keepHomes(dt);
      scanBridges();
      checkBridges(dt);
      scanLandings();
      if (landScan && washHomes !== homes.length) placeWashers();
      wi = 0;
      lampLights.length = 0;

      findPlayer();
      findShut();
      frameN++;
      attT += dt;
      pbL = playerW();
      pickWatch(pbL, dt);
      bi = pi = qi = 0;
      rainTick(dt);
      ni = 0; nf = 0; nv = 0; folk.begin(seenOk ? world.camera : null, seenOk ? seenFr : null); for (const h of inHand) h[1].n = h[2].n = 0;
      nowT = BU.uBuildT.value;
      rowBoats();
      bringFamilies();
      rockMoored();
      driftSampan();
      sailPleasureBoat();
      sailCargoBoat();
      playStage();
      posePuppets();
      walkResidents();
      talkInLane();
      sitOnBenches();
      seatGuests();
      keepNightMarket();
      washAtSteps();
      walkPedlars();
      crossDoorways();
      workCrews();
      people.m.count = ni; peopleFar.m.count = nf; peopleVFar.m.count = nv;
      for (const h of inHand) for (let i = 1; i < 3; i++) h[i].m.count = h[i].n;
      folk.end();
      flyEgrets();
      swimDucks();
      prowlCats();
      wakes.mesh.geometry.instanceCount = wi;
      wakes.a.needsUpdate = true; wakes.b.needsUpdate = true;
      for (let k = 0; k < meshes.length; k++) { const o = meshes[k]; o.m.instanceMatrix.needsUpdate = true; o.life.needsUpdate = true; o.pose.needsUpdate = true; if (o.kit) o.kit.needsUpdate = true; }
    },
  };
  return api;
}
