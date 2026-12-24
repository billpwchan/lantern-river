// Trees of the water town. The weeping willow (垂柳) leans over the canals: a gnarled trunk, a few limbs each carrying
// a rounded lobe of the crown, branches arching over onto the lobes, and from them a thousand hanging twigs, each a
// narrow strip carrying a line of small leaves drawn in the leaf atlas (foliage.js). Camphor (香樟), osmanthus (桂花), peach, plum (梅),
// Chinese tallow (乌桕) and ginkgo (银杏) carry their crowns as clumps of leaf sprays lit as one volume; bamboo (竹) stands in clumps
// behind the houses, and Boston ivy (爬山虎) climbs a few old walls. Every tree has a near and a far build, dithered
// into each other across a band; the mirror pass always takes the far one. Wood and leaves sway with the shared wind.
import { breathe, due } from '../engine/breathe.js';
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { makeFoliageTextures } from './foliage.js';
import { bridgeLayout } from '../town/bridge.js';
import { createWaterPlants } from './lotus.js';
import { LAYER_FX } from '../engine/layers.js';
import { BU } from '../town/kit/state.js';
import { V, smooth, LOD_NEAR, LOD_BAND, LOD_XFAR, LOD_XBAND, LOD_MIRROR, footAt, willow, broadleaf, plum, ginkgo, ivy, wisteriaWall, wisteriaBridge, wisteriaPergola, bamboo } from './trees/species.js';
import { PX_H, ASIDE_N, ASIDE, PART, foliageMaterial, barkMaterial, depthMaterial, GHOST_VERT, GHOST_FRAG } from './trees/surface.js';
import { dropLanterns } from './trees/lanterns.js';
import { WISTERIA_WALLS, BRIDGE_VINES, climbOn } from './trees/climbers.js';

export async function createTrees(tex) {
  const group = new THREE.Group();
  group.name = 'trees';
  const T = await makeFoliageTextures();
  const bark = barkMaterial(tex), leaves = foliageMaterial(T);
  // each kind's builds, three distances of each
  const builds3 = async (list, fn) => {
    const out = [];
    for (const [i, x] of list.entries()) {
      const t = [];
      for (const l of [0, 1, 2]) { if (due()) await breathe(); t.push(fn(x, l, i)); }
      out.push(t);
    }
    return out;
  };
  const variants = {
    willow: await builds3([1, 2, 3, 4, 5], (sd, l) => willow(sd, l)),
    willowLane: await builds3([11, 12, 13], (sd, l) => willow(sd, l, true)),
    camphor: await builds3([5, 6, 7, 15, 16, 17], (sd, l) => broadleaf(sd, 'camphor', l)),
    osmanthus: await builds3([8, 9, 10], (sd, l) => broadleaf(sd, 'osmanthus', l)),
    // two red, then two pale: trees.add picks by variant
    plum: await builds3([21, 22, 23, 24], (sd, l, i) => plum(sd, l, i > 1)),
    peach: await builds3([7, 8, 9], (sd, l) => broadleaf(sd, 'peach', l)),
    bamboo: await builds3([3, 4], (sd, l) => bamboo(sd, l)),
    tallow: await builds3([31, 32, 33], (sd, l) => broadleaf(sd, 'tallow', l)),
    ginkgo: await builds3([41, 42], (sd, l) => ginkgo(sd, l)),
    // built for a wall of about this width and height (m)
    ivy: await builds3([[51, 4.2, 5.2], [52, 5.5, 4.4], [53, 3.2, 5.6], [54, 6.4, 5.0]], ([sd, w, h], l) => ivy(sd, l, w, h)),
    magnolia: await builds3([61, 62, 63], (sd, l) => broadleaf(sd, 'magnolia', l)),
    crab: await builds3([71, 72, 73], (sd, l) => broadleaf(sd, 'crab', l)),
    pomegranate: await builds3([81, 82], (sd, l) => broadleaf(sd, 'pomegranate', l)),
    maple: await builds3([91, 92, 93], (sd, l) => broadleaf(sd, 'maple', l)),
    wisteria: await builds3(WISTERIA_WALLS, ([sd, w, h], l) => wisteriaWall(sd, l, w, h)),
    pergola: await builds3([[111, 4.4, 2.4], [112, 3.2, 2.2]], ([sd, lx, lz], l) => wisteriaPergola(sd, l, lx, lz)),
  };
  let wv = 0, wi = 0, fv = 0, fi = 0;
  for (const list of Object.values(variants))
    for (const builds of list) for (const b of builds) {
      wv += b.wood.attributes.position.count; wi += b.wood.index.count;
      fv += b.foliage.attributes.position.count; fi += b.foliage.index.count;
    }
  // slots for the vines built to fit each bridge (trees.addBuilt), each with room for a bigger bridge than the one
  // measured; a bridge rebuilt or taken down hands its slot back
  const lay0 = bridgeLayout({ hw: 7.5, width: 3.4, riseK: 0.5 });
  const vine0 = [0, 1, 2].map((l) => wisteriaBridge(1, l, lay0, 1.7, 1, 1));
  const room = (g) => [Math.ceil(g.attributes.position.count * 1.8), Math.ceil(g.index.count * 1.8)];
  for (const b of vine0) {
    wv += room(b.wood)[0] * BRIDGE_VINES; wi += room(b.wood)[1] * BRIDGE_VINES;
    fv += room(b.foliage)[0] * BRIDGE_VINES; fi += room(b.foliage)[1] * BRIDGE_VINES;
  }
  const CAP = 2400;
  const mk = (verts, idx, mat, depth) => {
    const m = new THREE.BatchedMesh(CAP, verts, idx, mat);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    m.perObjectFrustumCulled = true; m.sortObjects = true;
    m.customDepthMaterial = depth;
    group.add(m);
    return m;
  };
  const woodBM = mk(wv, wi, bark, depthMaterial(false, T));
  const leafBM = mk(fv, fi, leaves, depthMaterial(true, T));
  // lotus, sweet flag and reed in the water (lotus.js)
  const water = createWaterPlants();
  group.add(water.near, water.far);
  const vineSlots = [];
  for (let k = 0; k < BRIDGE_VINES; k++)
    vineSlots.push({ wood: vine0.map((b) => woodBM.addGeometry(b.wood, ...room(b.wood))), leaf: vine0.map((b) => leafBM.addGeometry(b.foliage, ...room(b.foliage))) });
  const sets = {};
  for (const [name, list] of Object.entries(variants)) {
    if (due()) await breathe();
    sets[name] = list.map((builds) => ({
      v: builds[0],
      wood: builds.map((b) => woodBM.addGeometry(b.wood)),
      leaf: builds.map((b) => leafBM.addGeometry(b.foliage)),
    }));
  }

  const list = [];
  // which builds each instance shows in this pass, by the eye's distance: in the main view both of a pair across
  // each band; in the shadow map and the mirror one only (t.one, t.mir)
  let pass = '', shown = null; // shown: the tree held over the ground before it is planted (api.ghost)
  const setPass = (p) => {
    if (pass === p) return;
    pass = p;
    // (it throws no shadow: the shadows are not drawn again for every move of the hand)
    // (all three of its builds: the shader fades between them by distance, as for the rest)
    if (shown) for (let i = 0; i < 6; i++) (i < 3 ? woodBM : leafBM).setVisibleAt(shown.ids[i], shown.on && (p === 'main' || (p === 'mirror' && i % 3 === 1)));
    for (const t of list) {
      if (t.gone) continue;
      const one = p === 'shadow' ? t.one : p === 'mirror' ? t.mir : -1;
      const v0 = one < 0 ? t.tier[0] : one === 0, v1 = one < 0 ? t.tier[1] : one === 1, v2 = one < 0 ? t.tier[2] : one === 2;
      woodBM.setVisibleAt(t.ids[0], v0); woodBM.setVisibleAt(t.ids[1], v1); woodBM.setVisibleAt(t.ids[2], v2);
      leafBM.setVisibleAt(t.ids[3], v0); leafBM.setVisibleAt(t.ids[4], v1); leafBM.setVisibleAt(t.ids[5], v2);
    }
  };
  for (const bm of [woodBM, leafBM]) {
    bm.onBeforeRender = function (renderer, scene, camera, geometry, material, grp) {
      setPass(camera.isOrthographicCamera ? 'shadow' : camera.matrixWorld.elements[13] < 0 ? 'mirror' : 'main');
      const rt = renderer.getRenderTarget();
      PX_H.value = rt ? rt.height : renderer.domElement.height;
      THREE.BatchedMesh.prototype.onBeforeRender.call(this, renderer, scene, camera, geometry, material, grp);
    };
    bm.onBeforeShadow = function (...args) {
      setPass('main');
      THREE.BatchedMesh.prototype.onBeforeShadow.apply(this, args);
    };
  }
  const _gm = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
  // Which trees stand in the eye's way: the eye is in the crown or right up against it, or the crown, large in the
  // frame, hangs across the line to the point looked at. Those hung with lanterns stay (the lanterns would hang in
  // the air), and so do vines, which belong to their bridge or wall
  const aside = new Map(); // tree -> how far it has gone
  let asideT = 0;
  // (one she has just planted is what she is looking at)
  const mine = (t, now) => t.planted && t.growT0 && now - t.growT0 < 20;
  const stepAside = (eye, at, on) => {
    const now = performance.now() / 1000, dt = Math.min(now - asideT, 0.1);
    asideT = now;
    if (on)
      for (const t of list) {
        if (t.gone || t.slot || t.lanterns || aside.has(t) || mine(t, now)) continue;
        if (aside.size < ASIDE_N && inTheWay(t, eye, at, 0)) aside.set(t, 0);
      }
    let i = 0;
    for (const [t, k0] of aside) {
      const k = THREE.MathUtils.clamp(k0 + (on && !t.gone && !mine(t, now) && inTheWay(t, eye, at, 1) ? dt : -dt) / 0.35, 0, 1);
      if (k <= 0 || t.gone) { aside.delete(t); continue; }
      aside.set(t, k);
      ASIDE.value[i++].set(t.x, t.z, k);
    }
    while (i < ASIDE_N) ASIDE.value[i++].z = 0;
  };
  // hold: 1 for a tree already gone, which comes back only once it is well clear, so none flickers at the edge
  const inTheWay = (t, eye, at, hold) => {
    const H = t.e.v.height * t.scale, r = Math.max(t.r, 0.6), hy = Math.max(H * 0.45, 0.6), cy = t.y + H * 0.58;
    const far = r + 60;
    if (Math.abs(t.x - eye.x) > far || Math.abs(t.z - eye.z) > far) return false;
    const ex = (eye.x - t.x) / r, ey = (eye.y - cy) / hy, ez = (eye.z - t.z) / r, e = Math.hypot(ex, ey, ez);
    if (e < 1 + (1.6 + hold * 1.2) / r) return true;
    if (r / Math.hypot(eye.x - t.x, eye.y - cy, eye.z - t.z) < 0.17 - hold * 0.03) return false;
    const L = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), dx = (at.x - eye.x) / r, dy = (at.y - eye.y) / hy, dz = (at.z - eye.z) / r;
    // (not the tree looked at itself: the line stops short of the point)
    const u = THREE.MathUtils.clamp(-(ex * dx + ey * dy + ez * dz) / Math.max(dx * dx + dy * dy + dz * dz, 1e-6), 0, Math.max(0, 1 - (r * 0.6 + 1.5) / L));
    return Math.hypot(ex + dx * u, ey + dy * u, ez + dz * u) < 0.8 + hold * 0.25;
  };
  const api = {
    clearWay: false, // the builder's own camera is in hand (main.js): trees step out of its way
    group,
    list,
    water,
    // form 'lane': a willow grown at the canal edge of a lane, its crown thrown out over the water
    add(species, x, y, z, yaw, scale = 1, variant = null, form = '') {
      const set = sets[species + (form === 'lane' ? 'Lane' : '')] ?? sets[species];
      const k = variant ?? (list.length * 7 + Math.floor(Math.abs(x * 13 + z * 7)));
      const e = set[((k % set.length) + set.length) % set.length];
      _q.setFromAxisAngle(_y, yaw);
      const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
      const ids = [...e.wood.map((g) => woodBM.addInstance(g)), ...e.leaf.map((g) => leafBM.addInstance(g))];
      for (let i = 0; i < 6; i++) (i < 3 ? woodBM : leafBM).setMatrixAt(ids[i], m);
      const rec = { species, form, x, y, z, yaw, scale, m, e, r: e.v.radius * scale, gone: false, ids, tier: [false, true, false], one: 1, mir: 1 };
      list.push(rec);
      pass = '';
      return rec;
    },
    // a tree built for one spot (a vine to fit a bridge): its three builds go into a free slot
    addBuilt(species, builds, x, y, z, yaw) {
      const slot = vineSlots.pop();
      if (!slot) return null;
      try {
        builds.forEach((b, i) => { woodBM.setGeometryAt(slot.wood[i], b.wood); leafBM.setGeometryAt(slot.leaf[i], b.foliage); });
      } catch (err) {
        vineSlots.push(slot);
        console.warn('[trees] vine too big for its slot', err.message);
        return null;
      }
      for (const b of builds) { b.wood.dispose(); b.foliage.dispose(); }
      const e = { v: builds[0], wood: slot.wood, leaf: slot.leaf };
      _q.setFromAxisAngle(_y, yaw);
      const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
      const ids = [...e.wood.map((g) => woodBM.addInstance(g)), ...e.leaf.map((g) => leafBM.addInstance(g))];
      for (let i = 0; i < 6; i++) (i < 3 ? woodBM : leafBM).setMatrixAt(ids[i], m);
      const rec = { species, form: '', x, y, z, yaw, scale: 1, m, e, r: 1, gone: false, ids, tier: [false, true, false], one: 1, mir: 1, slot };
      list.push(rec);
      pass = '';
      return rec;
    },
    // take one tree out, and what it dropped round it
    remove(t) {
      if (!t || t.gone) return;
      t.gone = true;
      for (let i = 0; i < 6; i++) (i < 3 ? woodBM : leafBM).deleteInstance(t.ids[i]);
      if (t.slot) vineSlots.push(t.slot);
      dropLanterns(t);
      growing.delete(t);
      water.clear(() => false);
      // the grove's clumps are cut and regrown for the whole game: their old records must not pile up in the list
      const i = list.indexOf(t);
      if (i >= 0) list.splice(i, 1);
      pass = '';
    },
    clear(test) {
      for (const t of list)
        if (!t.gone && !t.court && test(t.x, t.z)) {
          t.gone = true;
          for (let i = 0; i < 6; i++) (i < 3 ? woodBM : leafBM).deleteInstance(t.ids[i]);
          if (t.slot) vineSlots.push(t.slot);
          dropLanterns(t);
        }
      water.clear(test);
    },
    // a building's face open to the water: a wild willow hanging before it goes down as the walls go up (live: seen by
    // the player) or was never there (a town being loaded). One the player planted stays
    openFront(b, live) {
      if (!b.fp || b.type === 'bridge') return;
      const k = Math.cos(b.yaw), l = Math.sin(b.yaw);
      for (const t of list.filter((t) => t.species === 'willow' && !t.gone && !t.planted && !t.felling)) {
        const dx = t.x - b.x, dz = t.z - b.z, across = dx * k - dz * l, out = dx * l + dz * k;
        if (out < 0 || out > b.fp.hz + 7 || Math.abs(across) > b.fp.hx - 0.6 + 3.6 * t.scale) continue;
        if (live) { t.felling = 'sink'; t.growT0 = performance.now() / 1000; growing.add(t); } else api.remove(t);
      }
    },
    // which builds each tree needs at its distance from the eye (last frame's), both of a pair across each band
    update(center) {
      // main.js passes plantSite only a footprint test; the town's own record (__river.town) is there from the first frame
      const town = globalThis.__river?.town;
      if (api.pending && town) { const f = api.pending; api.pending = null; f(town); }
      if (town && ++courtTick % 20 === 0) syncCourts(town);
      if (growing.size) grow(performance.now() / 1000);
      const vp = U.uViewPos.value.lengthSq() > 0 ? U.uViewPos.value : center;
      water.update(vp);
      let changed = false;
      for (const t of list) {
        if (t.gone) continue;
        const d = Math.hypot(t.x - vp.x, t.y - vp.y, t.z - vp.z);
        const a = d < LOD_NEAR + LOD_BAND, b = d > LOD_NEAR - LOD_BAND && d < LOD_XFAR + LOD_XBAND, c = d > LOD_XFAR - LOD_XBAND;
        const one = d < LOD_NEAR ? 0 : d < LOD_XFAR ? 1 : 2, mir = d < LOD_MIRROR ? 1 : 2;
        if (a !== t.tier[0] || b !== t.tier[1] || c !== t.tier[2] || one !== t.one || mir !== t.mir) {
          t.tier[0] = a; t.tier[1] = b; t.tier[2] = c; t.one = one; t.mir = mir; changed = true;
        }
      }
      if (changed) pass = '';
      stepAside(vp, center, api.clearWay && PART.value.w < 0.01);
    },
  };
  // ---------------------------------------------------------------- 植: the player's own trees, and the timber grove
  // A planted tree rises from the ground and its leaves unfurl after it: the wood's instance grows from its root,
  // the leaves' a beat behind with a little overshoot as they open
  const growing = new Set();
  const _mw = new THREE.Matrix4();
  const scaleTo = (t, kw, kl) => {
    _q.setFromAxisAngle(_y, t.yaw);
    _p.set(t.x, t.y, t.z);
    _mw.compose(_p, _q, _s.setScalar(t.scale * Math.max(kw, 1e-3)));
    for (let i = 0; i < 3; i++) woodBM.setMatrixAt(t.ids[i], _mw);
    _mw.compose(_p, _q, _s.setScalar(t.scale * Math.max(kl, 1e-3)));
    for (let i = 3; i < 6; i++) leafBM.setMatrixAt(t.ids[i], _mw);
  };
  const GROW_S = 2.6, FALL_S = 1.1;
  function grow(now) {
    for (const t of growing) {
      if (t.gone) { growing.delete(t); continue; }
      const u = Math.min(1, (now - t.growT0) / (t.felling ? FALL_S : GROW_S));
      if (t.felling === 'sink') {
        // one that makes way for a house goes back into the ground the way it grew
        const e = 1 - u * u * (3 - 2 * u);
        scaleTo(t, 0.04 + 0.96 * e, e * e);
        if (u >= 1) api.remove(t);
        continue;
      }
      if (t.felling) {
        // a cut clump leans over from its foot and is gone
        const a = u * u * 1.45;
        _q.setFromAxisAngle(_y, t.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a));
        _mw.compose(_p.set(t.x, t.y, t.z), _q, _s.setScalar(t.scale * (1 - 0.3 * u)));
        for (let i = 0; i < 6; i++) (i < 3 ? woodBM : leafBM).setMatrixAt(t.ids[i], _mw);
        if (u >= 1) api.remove(t);
        continue;
      }
      const e = 1 - Math.pow(1 - u, 3);
      const l = smooth(u, 0.32, 1), lo = l * (1 + 0.07 * Math.sin(Math.PI * smooth(u, 0.6, 1)));
      scaleTo(t, 0.04 + 0.96 * e, lo);
      if (u >= 1) { scaleTo(t, 1, 1); growing.delete(t); }
    }
  }
  const hash = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
  // what the player plants: footprint radius for the test, scale range
  const PLANT = { willow: { r: 2.2, s: [0.85, 1.15] }, peach: { r: 1.8, s: [0.9, 1.15] }, plum: { r: 1.8, s: [1.0, 1.25] }, osmanthus: { r: 1.6, s: [0.85, 1.1] }, bamboo: { r: 2.0, s: [0.85, 1.15] } };
  const hitP = { d: 0 };
  let plantIds = 0;
  Object.assign(api, {
    // can one of these go here? reason: 'species', 'building', 'water', 'lane', 'tree' or 'slope'
    canPlant(species, x, z) {
      const S = api.site, P = PLANT[species];
      if (!S || !P) return { ok: false, reason: 'species' };
      if (api.blocked(x, z, P.r * 0.55)) return { ok: false, reason: 'building' };
      const h = S.heightAt(x, z);
      if (h < 0.35 || S.lakeDist(x, z) < 1.5) return { ok: false, reason: 'water' };
      const o = S.nearestCanal(x, z, hitP), fromEdge = o.canal ? o.d - o.canal.hw : 1e9;
      // a willow may stand at the canal's edge, in the lane's outer metre, and lean out over the water
      const edge = species === 'willow' && fromEdge > 0.4 && fromEdge < 1.15;
      if (!edge && fromEdge < S.LANE_W + 0.35) return { ok: false, reason: fromEdge < 0.4 ? 'water' : 'lane' };
      const d = 0.9;
      if (Math.max(...[[d, 0], [-d, 0], [0, d], [0, -d]].map(([i, j]) => Math.abs(S.heightAt(x + i, z + j) - h))) > 0.6) return { ok: false, reason: 'slope' };
      for (const t of list)
        if (!t.gone && t.species !== 'ivy' && t.species !== 'wisteria' && Math.hypot(t.x - x, t.z - z) < Math.min(t.r, 3.2) * 0.5 + P.r * 0.5) return { ok: false, reason: 'tree' };
      return { ok: true, reason: '', edge };
    },
    // plant one: { grow: false } stands it at once (loading a save). The handle's species, x, z and yaw are what to save
    plant(species, x, z, yaw = null, { grow: g = true } = {}) {
      const S = api.site, P = PLANT[species];
      if (!S || !P) return null;
      const edge = species === 'willow' && api.canPlant(species, x, z).edge;
      let yw = yaw;
      if (yw == null) {
        const o = S.nearestCanal(x, z, hitP);
        yw = species === 'willow' && o.canal ? Math.atan2(o.px - x, o.pz - z) + (hash(x, z, 1) - 0.5) * 0.4 : hash(x, z, 1) * 6.283;
      }
      const t = api.add(species, x, footAt(S, x, z), z, yw, P.s[0] + (P.s[1] - P.s[0]) * hash(x, z, 2), Math.floor(hash(x, z, 3) * 997), edge ? 'lane' : '');
      t.id = ++plantIds;
      t.planted = true;
      if (species === 'osmanthus') water.fallen(t, t.r * 0.9, S.heightAt);
      if (g) { t.growT0 = performance.now() / 1000; growing.add(t); scaleTo(t, 1e-3, 1e-3); }
      return { id: t.id, species, x, z, yaw: yw, rec: t };
    },
    unplant(handle) {
      const t = handle?.rec ?? list.find((q) => q.id === handle?.id && !q.gone);
      api.remove(t);
    },
    part(p, k, wide = 1) { if (p) { PART.value.x = p.x; PART.value.y = wide; PART.value.z = p.z; } PART.value.w = k; },
    // the placement preview: the tree itself; a sketch in red ink where it cannot go
    ghost(species, x = 0, z = 0, ok = true) {
      const hide = () => { if (shown?.on) { shown.on = false; pass = ''; } };
      if (!species || !PLANT[species] || !api.site) { ghostG.visible = false; hide(); return; }
      const o = api.site.nearestCanal(x, z, hitP), y = footAt(api.site, x, z);
      const yaw = species === 'willow' && o.canal ? Math.atan2(o.px - x, o.pz - z) : 0, sc = (PLANT[species].s[0] + PLANT[species].s[1]) / 2;
      if (ok) {
        // the very tree stands there, in its own leaves and the light of the hour, as a house does before it is built
        ghostG.visible = false;
        const kind = species === 'willow' && sets.willowLane && api.canPlant(species, x, z).edge ? 'willowLane' : species;
        if (shown?.kind !== kind) {
          if (shown) shown.ids.forEach((id, i) => (i < 3 ? woodBM : leafBM).deleteInstance(id));
          const e = sets[kind][0];
          shown = { kind, on: false, ids: [...e.wood.map((g) => woodBM.addInstance(g)), ...e.leaf.map((g) => leafBM.addInstance(g))] };
          ghostT0 = performance.now() / 1000;
        }
        if (!shown.on) { shown.on = true; pass = ''; ghostT0 = performance.now() / 1000; }
        // up out of the ground in a quarter of a second
        const u = Math.min(1, (performance.now() / 1000 - ghostT0) / 0.25), g = sc * (1 - (1 - u) ** 3 * 0.6);
        _q.setFromAxisAngle(_y, yaw); _gm.compose(_p.set(x, y, z), _q, _s.set(g, g, g));
        for (let i = 0; i < 6; i++) (i < 3 ? woodBM : leafBM).setMatrixAt(shown.ids[i], _gm);
        return;
      }
      hide();
      if (ghostG.userData.species !== species) {
        const b = variants[species][0][1];
        ghostWood.geometry = b.wood; ghostLeaf.geometry = b.foliage;
        ghostG.userData.species = species;
        ghostT0 = performance.now() / 1000;
      }
      ghostG.position.set(x, y, z);
      ghostG.rotation.y = yaw;
      ghostG.scale.setScalar(sc);
      GHOST_U.uInk.value.set(0xa3241c).multiplyScalar(1 - 0.35 * U.uNight.value);
      GHOST_U.uBase.value = y;
      GHOST_U.uReveal.value = Math.min(1, (performance.now() / 1000 - ghostT0) / 0.5);
      ghostG.visible = true;
    },
    // a bamboo grove for the timber trade (木行): clumps the workers cut, each growing back after some days
    woodlot(x, z, n = 6) {
      const lot = { x, z, clumps: [] };
      for (let k = 0, got = 0; k < 24 && got < n; k++) {
        const a = k * 2.39996, d = k ? 1.6 + 0.55 * Math.sqrt(k) * 1.6 : 0;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (!api.canPlant('bamboo', px, pz).ok) continue;
        const h = api.plant('bamboo', px, pz, null, { grow: false });
        lot.clumps.push({ id: h.id, x: px, z: pz, ready: true, days: 0, rec: h.rec });
        got++;
      }
      woodlots.push(lot);
      return lot;
    },
    // cut a clump: it falls and is gone; it comes back once REGROW_DAYS have passed (tickDays)
    cut(id) {
      for (const lot of woodlots)
        for (const c of lot.clumps)
          if (c.id === id && c.ready) {
            c.ready = false; c.days = 0;
            c.rec.felling = true; c.rec.growT0 = performance.now() / 1000; growing.add(c.rec);
            return true;
          }
      return false;
    },
    tickDays(days) {
      for (const lot of woodlots)
        for (const c of lot.clumps) {
          if (c.ready) continue;
          c.days += days;
          if (c.days >= REGROW_DAYS) {
            const h = api.plant('bamboo', c.x, c.z, null, { grow: true });
            c.id = h.id; c.rec = h.rec; c.ready = true;
          }
        }
    },
    woodlots: () => woodlots,
    // a building taken down or rebuilt: its climbers come off its walls (and a bridge's off its balustrade), and
    // regrowWalls puts as many back on its walls as they are now
    clearWalls(b) {
      const on = list.filter((t) => !t.gone && t.host === b);
      for (const t of on) api.remove(t);
      const vines = on.filter((t) => !t.court);
      if (vines.length) shed.set(b, vines.map((t) => ({ species: t.species, wall: t.wall ?? null })));
    },
    regrowWalls(b) {
      courtTree(b);
      const had = shed.get(b);
      if (!had) return;
      shed.delete(b);
      climbOn(api, b, had);
    },
  });
  // 天井 trees: one small tree in the paved corner of each courtyard house's court (houses' rec.parts.court), so the
  // court reads from above over the roofs. It is the house's: clearWalls takes it with the vines, regrowWalls puts it
  // back once the house stands, and a sync every few frames catches the ways a house comes back without regrowWalls
  // (a save loaded, a demolition undone). Picked by the house's seed, so the same house always has the same tree
  // the share each takes, and the height each is grown to: tall enough that osmanthus and magnolia show over a
  // two-storey ridge (9.5-10.6 m) from the front, with a crown 5-7 m across; pomegranate stays low and wide
  const COURT = [['osmanthus', 0.42, 6.8, 7.6], ['magnolia', 0.38, 7.0, 8.0], ['pomegranate', 0.2, 5.1, 5.5]];
  let courtTick = 0;
  const courtKey = (b) => `${b.rev ?? 0}|${b.x.toFixed(2)}|${b.z.toFixed(2)}|${b.yaw.toFixed(3)}`;
  function courtTree(b) {
    const c = b.parts?.court;
    const old = list.find((t) => !t.gone && t.court && t.host === b);
    if (old && c && old.courtKey === courtKey(b)) return old;
    if (old) api.remove(old);
    if (!c || b.type !== 'house') return null;
    const seed = Math.abs(Math.floor((b.spec?.seed ?? 0) * 7919 + 13)) % 997;
    let u = (seed % 100) / 100, pick = COURT[0];
    for (const q of COURT) { pick = q; if ((u -= q[1]) < 0) break; }
    const [sp, , h0, h1] = pick, k = Math.floor(seed / 7) % variants[sp].length;
    // in from the corner, clear of the potted tree on the spot and of the back hall's eaves, towards the middle
    const lx = c.c[0] - Math.sign(c.c[0]) * 0.6, lz = c.c[1] + 1.0;
    const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw);
    const x = b.x + lx * cs + lz * sn, z = b.z - lx * sn + lz * cs;
    const H = h0 + (h1 - h0) * ((seed % 11) / 10);
    const t = api.add(sp, x, b.y + 0.1, z, b.yaw + seed * 0.37, H / variants[sp][k][0].height, k);
    t.host = b; t.court = true; t.courtKey = courtKey(b);
    // a house just finished has its tree grow in; one that was standing already (a save loaded) has it standing
    if (b.t0 > 0 && BU.uBuildT.value - (b.t0 + b.dur) < 4) { t.growT0 = performance.now() / 1000; growing.add(t); scaleTo(t, 1e-3, 1e-3); }
    return t;
  }
  function syncCourts(town) {
    const now = BU.uBuildT.value;
    for (const b of town.buildings)
      if (b.type === 'house' && b.parts?.court && (!(b.t0 > 0) || now >= b.t0 + b.dur)) courtTree(b);
    for (const t of list.filter((q) => !q.gone && q.court))
      if (!town.buildings.includes(t.host) || !t.host.parts?.court) api.remove(t);
  }
  const woodlots = [], shed = new WeakMap();
  const REGROW_DAYS = 3;
  const GHOST_U = { uInk: { value: new THREE.Color(0x101214) }, uBase: { value: 0 }, uReveal: { value: 1 }, tStrand: { value: T.strand }, tSpray: { value: T.spray } };
  const ghostMat = (leaf) => new THREE.ShaderMaterial({ vertexShader: GHOST_VERT, fragmentShader: GHOST_FRAG, uniforms: { ...GHOST_U, uLeaf: { value: leaf ? 1 : 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const ghostWood = new THREE.Mesh(variants.willow[0][1].wood, ghostMat(false)), ghostLeaf = new THREE.Mesh(variants.willow[0][1].foliage, ghostMat(true));
  const ghostG = new THREE.Group();
  ghostG.add(ghostWood, ghostLeaf);
  ghostG.visible = false;
  ghostG.name = 'treeGhost';
  for (const m of [ghostWood, ghostLeaf]) { m.layers.set(LAYER_FX); m.frustumCulled = false; m.renderOrder = 5; }
  let ghostT0 = 0;
  group.add(ghostG);
  return api;
}
