// 节庆: the festivals, each a minute-long set piece with its own camera, unlocked by the chronicle. The director runs
// a festival's beats on a clock of its own, emits them (play.on('festival')) for main's music to land on, and hands
// the camera a shot list; each festival dresses the town for the night and leaves it dressed until dawn.
// 端午龙舟: two crews race the main canal under 彩旗 to the drum, through the bridge and on to the finish banner.
// 元宵灯会: the houses light up lane by lane, lantern strings fill across the canal, the crowds gather on the bridge
// and the banks with lanterns in their hands, the 天灯 go up, and the families set river lanterns adrift.
// 中秋赏月: the moon comes up beyond the bridge; women walk the moon over it, households make offerings on the quays.
// 除夕: firecrackers down the lane, the midnight bell, then fireworks over the canal beyond the bridge.
import * as THREE from 'three';
import { U, LAMPS, markLampsDirty } from '../engine/uniforms.js';
import { BU } from '../town/kit/state.js';
import { CANALS, LAND_Y, LANE_W, heightAt, seeded } from '../land/site.js';
import { flowAt, setPlayerBoat, clearPlayerBoat } from '../land/water.js';
import { bridgeLayout, bridgeDeckAt } from '../town/bridge.js';
import { corridorClear } from '../town/house/corridors.js';
import { sampleLine } from './waterway.js';
import { haloMesh } from './river-lanterns.js';
import { createDragonBoats, DB_LEN, glyphTexture } from './dragon-boat.js';
import { TAU, clamp01, ease, FU, FESTIVAL_DUR, hangingGeometry, hangingMaterial, skyGeometry, skyMaterial, pennantGeometry, pennantMaterial, bannerMaterial, ropeMaterial, shapedGeometry, shapedMaterial, altarGeometry, altarMaterial, fireworkMesh, CRACK_L, CRACK_TIP, crackerGeometry, crackerMaterial, dragonGeometry, dragonMaterial, DB_S, DB_R, dragonBodyGeometry, dragonBodyMaterial, tube } from './festival/props.js';

const HANG_MAX = 1400, SKY_MAX = 320, CROWD_MAX = 110, SHAPE_MAX = 120, DRAGON_N = 11, DRAGON_GAP = 1.55;

export function createFestivals({ scene, camera, way, lan, life, town, env, trees, emit, getGame }) {
  // ---- the meshes, in the scene from the first frame (drawn with nothing until a festival dresses the town)
  const hGeo = hangingGeometry();
  const hFest = new THREE.InstancedBufferAttribute(new Float32Array(HANG_MAX * 2), 2);
  hGeo.setAttribute('aFest', hFest);
  const hang = new THREE.InstancedMesh(hGeo, hangingMaterial(), HANG_MAX);
  hang.name = 'festLanterns'; hang.count = 0; hang.frustumCulled = false;
  scene.add(hang);

  const sky = new THREE.InstancedMesh(skyGeometry(), skyMaterial(), SKY_MAX);
  sky.name = 'skyLanterns'; sky.count = 0; sky.frustumCulled = false;
  sky.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(sky);
  const skyHalo = haloMesh(SKY_MAX, [1.0, 0.62, 0.28], 'skyLanternGlow', 0.45);
  scene.add(skyHalo.m);

  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  ropeGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  ropeGeo.setAttribute('color', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  ropeGeo.setDrawRange(0, 0);
  const ropes = new THREE.Mesh(ropeGeo, ropeMaterial());
  ropes.name = 'festRopes'; ropes.frustumCulled = false;
  scene.add(ropes);
  const banGeo = new THREE.BufferGeometry();
  banGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  banGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  banGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
  banGeo.setDrawRange(0, 0);
  const banner = new THREE.Mesh(banGeo, bannerMaterial(glyphTexture('龍舟競渡', 256)));
  banner.name = 'festBanner'; banner.frustumCulled = false;
  scene.add(banner);

  const PEN_MAX = 900;
  const penGeo = pennantGeometry();
  const penHue = new THREE.InstancedBufferAttribute(new Float32Array(PEN_MAX), 1);
  penGeo.setAttribute('aHue', penHue);
  const pennants = new THREE.InstancedMesh(penGeo, pennantMaterial(), PEN_MAX);
  pennants.name = 'festPennants'; pennants.count = 0; pennants.frustumCulled = false;
  scene.add(pennants);
  const boats = createDragonBoats({ scene });

  const shGeo = shapedGeometry();
  const shAttr = new THREE.InstancedBufferAttribute(new Float32Array(SHAPE_MAX * 2), 2);
  shGeo.setAttribute('aShape', shAttr);
  const shapes = new THREE.InstancedMesh(shGeo, shapedMaterial(), SHAPE_MAX);
  shapes.name = 'festShapes'; shapes.count = 0; shapes.frustumCulled = false;
  scene.add(shapes);
  const FW_MAX = 5000;
  const fw = fireworkMesh(FW_MAX);
  scene.add(fw.m);
  let fwN = 0;
  const CRACK_MAX = 4;
  const crGeo = crackerGeometry();
  const crBurn = new THREE.InstancedBufferAttribute(new Float32Array(CRACK_MAX * 2), 2);
  crGeo.setAttribute('aBurn', crBurn);
  const crackers = new THREE.InstancedMesh(crGeo, crackerMaterial(), CRACK_MAX);
  crackers.name = 'festCrackers'; crackers.count = 0; crackers.frustumCulled = false;
  scene.add(crackers);

  // ---- fireworks: each written whole at its launch into a ring of streaks; the CPU keeps only its burst, for the
  // light it throws (three at most, on the town, the haze and the water) and its bang
  const FWA = fw.at;
  let fwHead = 0, fwLo = FW_MAX, fwHi = -1;
  const bursts = [];
  const burstLights = Array.from({ length: 3 }, () => ({ pos: new THREE.Vector3(), col: new THREE.Vector3(), r: 90, kind: 'burst' }));
  function streak(x, y, z, t0, vx, vy, vz, life, r, g, b, kind, w, seed, trail, k) {
    const i = fwHead, o = i * 4;
    fwHead = (fwHead + 1) % FW_MAX;
    const O = FWA.aO.array, V = FWA.aV.array, C = FWA.aC.array, Dd = FWA.aD.array;
    O[o] = x; O[o + 1] = y; O[o + 2] = z; O[o + 3] = t0;
    V[o] = vx; V[o + 1] = vy; V[o + 2] = vz; V[o + 3] = life;
    C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = kind;
    Dd[o] = w; Dd[o + 1] = seed; Dd[o + 2] = trail; Dd[o + 3] = k;
    if (i < fwLo) fwLo = i;
    if (i > fwHi) fwHi = i;
    if (fw.g.instanceCount < i + 1) fw.g.instanceCount = i + 1;
  }
  const FW_COL = {
    red: [1, 0.13, 0.06], gold: [1, 0.6, 0.2], green: [0.3, 1, 0.38], silver: [0.82, 0.88, 1],
    purple: [0.78, 0.28, 1], orange: [1, 0.38, 0.08], teal: [0.22, 0.85, 0.95],
  };
  // a shell from the ground at (gx, gy, gz) bursting at (x, y, z) `rise` seconds from now. type: peony (a ball of
  // steady stars), chrys (菊: the same with long tails), willow (gold that hangs), ring (a tilted ring round a core),
  // double (a shell inside a shell)
  function launch(R, gx, gy, gz, x, y, z, rise, type, col, col2, size = 1) {
    const now = FU.uFestT.value, tb = now + rise;
    // the rocket: k and g as the shader's kind 2, its speed solved to arrive
    const k = 0.05, f = (1 - Math.exp(-k * rise)) / k;
    const vx = (x - gx) / f, vz = (z - gz) / f, vy = (y - gy + 1.5 * rise * rise) / f;
    streak(gx, gy, gz, now, vx, vy, vz, rise, 2.6, 1.6, 0.8, 2, 0.07, R(), 0.22, k);
    for (let i = 1; i < 9; i++) {
      const tt = rise * i / 9, e = (1 - Math.exp(-k * tt)) / k;
      streak(gx + vx * e, gy + vy * e - 1.5 * tt * tt, gz + vz * e, now + tt, (R() - 0.5) * 1.2, -0.5 - R(), (R() - 0.5) * 1.2, 0.35 + R() * 0.25, 1.6, 0.9, 0.4, 3, 0.03, R(), 0.06, 5);
    }
    const [cr, cg, cb] = FW_COL[col], c2 = FW_COL[col2 || col];
    const B = 9 * Math.min(size, 1.3);
    streak(x, y, z, tb, 0, 0, 0, 0.1, 2.2 + cr * 0.6, 2.2 + cg * 0.6, 2.2 + cb * 0.6, 4, 0.55 * size, 0, 0, 1);
    let v0 = 22 * Math.sqrt(size), kk = 1.9, life = 2.3;
    const ball = (n, sp, c, kind, w, tr, kd, lf) => {
      for (let i = 0; i < n; i++) {
        // a Fibonacci sphere, jittered, so the ball is even but not a lattice
        const yy = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - yy * yy), ph = i * 2.39996 + R() * 0.3;
        const s = sp * (0.93 + R() * 0.1);
        streak(x, y, z, tb, Math.cos(ph) * rr * s, yy * s + 1.2, Math.sin(ph) * rr * s, lf * (0.85 + R() * 0.3), c[0] * B, c[1] * B, c[2] * B, kind, w, R(), tr, kd);
      }
    };
    if (type === 'peony') ball(Math.round(150 * size), v0, [cr, cg, cb], 0, 0.13, 0.08, kk, life);
    else if (type === 'chrys') ball(Math.round(140 * size), v0, [cr, cg, cb], 0, 0.09, 0.3, kk, 2.6);
    else if (type === 'double') { ball(Math.round(140 * size), v0, [cr, cg, cb], 0, 0.12, 0.08, kk, life); ball(Math.round(70 * size), v0 * 0.55, c2, 0, 0.11, 0.06, kk, life * 0.9); }
    else if (type === 'willow') { v0 = 17 * Math.sqrt(size); kk = 2.4; life = 4.4; ball(Math.round(110 * size), v0, FW_COL.gold, 1, 0.08, 0.8, kk, life); }
    else if (type === 'ring') {
      // a ring in a plane tipped toward the town, round a small core
      const n = Math.round(64 * size), a0 = R() * TAU, tilt = 0.5 + R() * 0.6;
      const ux = Math.cos(a0), uz = Math.sin(a0);
      // each star a little off the ring in speed, angle and plane, unequal in brightness and life, so it reads as a
      // ring of stars and not a drawn hoop
      for (let i = 0; i < n; i++) {
        const a = ((i + (R() - 0.5) * 0.5) / n) * TAU, ca = Math.cos(a), sa = Math.sin(a), s = v0 * (0.88 + R() * 0.2);
        const px = ca * ux, pz = ca * uz, py = sa * Math.cos(tilt);
        const qx = -uz * sa * Math.sin(tilt), qz = ux * sa * Math.sin(tilt);
        const off = (R() - 0.5) * 0.18, nx = -uz * Math.cos(tilt), ny = -Math.sin(tilt), nzz = ux * Math.cos(tilt);
        const b = B * (0.5 + 0.5 * R());
        streak(x, y, z, tb, (px + qx + nx * off) * s, (py + ny * off) * s + 1.2, (pz + qz + nzz * off) * s, life * (0.7 + R() * 0.45), cr * b, cg * b, cb * b, 0, 0.1, R(), 0.07, kk);
      }
      ball(Math.round(36 * size), v0 * 0.35, c2, 0, 0.1, 0.05, kk, life * 0.8);
    }
    const m = Math.max(cr, cg, cb);
    bursts.push({ t: tb, x, y, z, r: cr / m, g: cg / m, b: cb / m, v0, k: kk, life, size, boomed: false, e: 0, rad: 0 });
  }
  // a set piece may want a deeper night sky than the hour gives (除夕's fireworks): the sky alone, eased
  let skyDim = 0, skyDimTo = 0;
  function updateSkyDim(dt) {
    if (!cur) skyDimTo = 0;
    skyDim += (skyDimTo - skyDim) * Math.min(1, dt * 1.6);
    if (skyDim < 0.002) return;
    const k = 1 - 0.55 * skyDim;
    U.uSkyZen.value.multiplyScalar(k);
    U.uSkyHor.value.multiplyScalar(k);
    env.cloud *= 1 - 0.55 * skyDim;
    env.dark = Math.max(env.dark, 0.6 * skyDim);
  }
  function updateFireworks() {
    const T = FU.uFestT.value;
    if (fwHi >= 0) {
      for (const k in FWA) { const a = FWA[k]; a.clearUpdateRanges(); a.addUpdateRange(fwLo * 4, (fwHi - fwLo + 1) * 4); a.needsUpdate = true; }
      fwLo = FW_MAX; fwHi = -1;
    }
    let cr = 0, cg = 0, cb = 0, dx = 0, dy = 0, dz = 0;
    const top = [];
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], tau = T - b.t;
      if (tau > b.life + 0.3) { bursts.splice(i, 1); continue; }
      if (tau < 0) continue;
      if (!b.boomed) { b.boomed = true; emit('festival', { id: 'chuxi', phase: 'sfx', name: 'firework', data: { x: b.x, y: b.y, z: b.z, size: b.size } }); }
      // the flash, then the stars' own light dying with them
      b.e = (2.4 * Math.exp(-tau / 0.1) + 0.7 * clamp01(1 - tau / b.life)) * b.size;
      b.rad = (b.v0 / b.k) * (1 - Math.exp(-b.k * tau));
      cr += b.r * b.e; cg += b.g * b.e; cb += b.b * b.e;
      const l = Math.hypot(b.x - camera.position.x, b.y - camera.position.y, b.z - camera.position.z) || 1;
      dx += ((b.x - camera.position.x) / l) * b.e; dy += ((b.y - camera.position.y) / l) * b.e; dz += ((b.z - camera.position.z) / l) * b.e;
      top.push(b);
    }
    top.sort((p, q) => q.e - p.e);
    for (let i = 0; i < 3; i++) {
      const b = top[i], L = U.uFwL.value[i], C = U.uFwC.value[i];
      if (!b) { L.w = 0; continue; }
      L.set(b.x, b.y, b.z, Math.min(1, b.e));
      C.set(b.r * 5, b.g * 5, b.b * 5, Math.max(b.rad, 1));
      const bl = burstLights[i];
      bl.pos.set(b.x, b.y, b.z);
      bl.col.set(b.r * b.e, b.g * b.e, b.b * b.e);
      lights.push(bl);
    }
    // the haze and the town lit by all the bursts together, held under a ceiling so a barrage doesn't wash the sky out
    const fk = 0.2 / Math.max(1, Math.max(cr, cg, cb) * 0.2 / 0.7);
    U.uFwCol.value.set(cr, cg, cb).multiplyScalar(fk);
    const dl = Math.hypot(dx, dy, dz);
    if (dl > 1e-4) U.uFwDir.value.set(dx / dl, dy / dl, dz / dl);
  }
  const ALTAR_MAX = 6;
  const alGeo = altarGeometry();
  const alOn = new THREE.InstancedBufferAttribute(new Float32Array(ALTAR_MAX), 1);
  alGeo.setAttribute('aOn', alOn);
  const altars = new THREE.InstancedMesh(alGeo, altarMaterial(), ALTAR_MAX);
  altars.name = 'festAltars'; altars.count = 0; altars.frustumCulled = false;
  scene.add(altars);

  const dGeo = dragonGeometry();
  const dKind = new THREE.InstancedBufferAttribute(new Float32Array(DRAGON_N + 1), 1);
  for (let i = 0; i <= DRAGON_N; i++) dKind.array[i] = i === 0 ? 1 : i === DRAGON_N - 1 ? 2 : i === DRAGON_N ? 3 : 0;
  dGeo.setAttribute('aKind', dKind);
  const dragon = new THREE.InstancedMesh(dGeo, dragonMaterial(), DRAGON_N + 1);
  dragon.name = 'festDragon'; dragon.count = 0; dragon.frustumCulled = false;
  dragon.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(dragon);
  const body = new THREE.Mesh(dragonBodyGeometry(), dragonBodyMaterial());
  // kept visible with nothing drawn, so the prewarm compiles it
  body.name = 'festDragonBody'; body.frustumCulled = false; body.geometry.setDrawRange(0, 0);
  scene.add(body);
  const spine = Array.from({ length: DRAGON_N }, () => new THREE.Vector3());
  const curve = new THREE.CatmullRomCurve3(spine, false, 'centripetal');
  const carriers = Array.from({ length: DRAGON_N + 1 }, (_, i) => ({ m: new THREE.Matrix4(), a: new THREE.Vector4(0, 1, 0.13 + i * 0.061, i % 3 === 0 ? 4 : 0), b: new THREE.Vector4(0.6, 0, 0, 0) }));
  let dragonOn = false;
  const dragonLights = Array.from({ length: 4 }, () => ({ pos: new THREE.Vector3(), col: new THREE.Vector3(), r: 4.5, kind: 'lantern' }));

  const lights = [];
  const lightPool = Array.from({ length: 12 }, () => ({ pos: new THREE.Vector3(), col: new THREE.Vector3(), r: 4, kind: 'lantern' }));
  const crowd = [];
  // people walking during a piece (中秋's 走月亮): { m, a, b, path, s, v, rabbit }
  const strollers = [];
  const myLamps = [];
  const skies = [];
  let dressed = null; // which festival's dressing is up (until dawn)
  let cur = null;

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
  const UP = new THREE.Vector3(0, 1, 0);
  const tmp = { x: 0, z: 0, tx: 1, tz: 0 }, fl = { x: 0, z: 0, lake: 0 };

  function undress() {
    hang.count = 0;
    pennants.count = 0;
    boats.hide();
    race = null;
    shapes.count = 0;
    altars.count = 0;
    crackers.count = 0;
    strollers.length = 0;
    dragon.count = 0; body.geometry.setDrawRange(0, 0);
    ropeGeo.setDrawRange(0, 0);
    banGeo.setDrawRange(0, 0);
    if (myLamps.length) {
      for (const e of myLamps) { const i = LAMPS.indexOf(e); if (i >= 0) LAMPS.splice(i, 1); }
      myLamps.length = 0;
      markLampsDirty();
    }
    dressed = null;
  }

  // the main bridge of the town and the canal's frame there: every shot is laid out from it
  function anchor() {
    let best = null, bd = Infinity;
    for (const b of way.bridges) { if (b.canal?.id !== 'main') continue; const d = Math.hypot(b.x, b.z); if (d < bd) { bd = d; best = b; } }
    if (!best) { const c = CANALS.find((k) => k.id === 'main'); const p = sampleLine(c, c.length / 2, 0, tmp); best = { x: p.x, z: p.z, tx: p.tx, tz: p.tz, canal: c, s: c.length / 2, crown: 5, rec: null }; }
    const T = { x: best.tx, z: best.tz }, N = { x: -best.tz, z: best.tx };
    flowAt(best.x + N.x * 0.1, best.z + N.z * 0.1, fl);
    const D = Math.sign(fl.x * T.x + fl.z * T.z) || 1;
    // P(a, n, y): a along the canal's own line from the bridge, n across it (to its left), y up; following the bends,
    // n = 0 stays mid-canal
    const _pl = { x: 0, z: 0, tx: 1, tz: 0 };
    const P = (a, n, y, out = new THREE.Vector3()) => { const q = sampleLine(best.canal, best.s + a, n, _pl); return out.set(q.x, y, q.z); };
    return { b: best, T, N, D, P, L: best.rec ? bridgeLayout(best.rec.spec) : null };
  }

  // ---------------------------------------------------------------- dressing: lanterns, strings, crowds
  let hn = 0, race = null;
  const _sl = { x: 0, z: 0, tx: 1, tz: 0 }, _sl2 = { x: 0, z: 0, tx: 1, tz: 0 }, _fl = { x: 0, z: 0, tx: 1, tz: 0 }, _fo = { x: 0, z: 0, tx: 1, tz: 0 };
  function hangAt(x, y, z, on, kind, scale, yaw) {
    if (hn >= HANG_MAX) return -1;
    _q.setFromAxisAngle(UP, yaw);
    _m.compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
    hang.setMatrixAt(hn, _m);
    hFest.array[hn * 2] = on; hFest.array[hn * 2 + 1] = kind;
    return hn++;
  }
  // light's small festival lantern ('string'): a ribbon of warm light along a row, not a lamp each
  function lampAt(x, y, z, on, power) {
    const e = { pos: new THREE.Vector3(x, y, z), kind: 'string', t: BU.uBuildT.value + on, power };
    LAMPS.push(e); myLamps.push(e);
  }

  // under every eave that has lanterns, more of them in a row, lit outward from the bridge; on-times come in a few
  // waves for the light grid, which rebuilds as each passes
  // the houses with their lamps burning: a festival hangs its lanterns where people have a light, so that what is still
  // dark goes on looking dark
  const burning = () => { const t = BU.uBuildT.value; return town.buildings.filter((b) => b.type === 'house' && b.lamps?.some((l) => !l.hide && !(l.wake > t))); };
  function dressEaves(A, t0, t1, R) {
    const homes = burning();
    let maxD = 1;
    for (const h of homes) maxD = Math.max(maxD, Math.hypot(h.x - A.b.x, h.z - A.b.z));
    let k = 0;
    for (const h of homes) {
      const tx = Math.cos(h.yaw), tz = -Math.sin(h.yaw);
      const rows = new Map();
      for (const l of h.lamps) if (l.kind === 'lantern') { const key = Math.round(l.pos.y * 4); if (!rows.has(key)) rows.set(key, []); rows.get(key).push(l.pos); }
      const dk = Math.hypot(h.x - A.b.x, h.z - A.b.z) / maxD;
      const on = t0 + (t1 - t0) * dk;
      const wave = t0 + Math.round(((t1 - t0) * dk) / 2) * 2;
      for (const pts of rows.values()) {
        const p0 = pts[0];
        // the eave line: through the existing lanterns, along the facade
        const ox = p0.x - h.x, oz = p0.z - h.z, along0 = ox * tx + oz * tz;
        const bx = p0.x - tx * along0, bz = p0.z - tz * along0;
        const span = h.fp.hx - 0.5;
        for (let a = -span; a <= span + 1e-3; a += 1.15) {
          if (pts.some((q) => Math.abs((q.x - bx) * tx + (q.z - bz) * tz - a) < 0.55)) continue;
          const x = bx + tx * a, z = bz + tz * a;
          const i = hangAt(x, p0.y + 0.18, z, on + R() * 0.6, R() < 0.18 ? 1 : 0, 0.82 + R() * 0.12, R() * TAU);
          if (i >= 0 && k++ % 2 === 0) lampAt(x, p0.y - 0.1, z, wave, 0.55);
        }
      }
    }
  }

  // strings of lanterns looping across the canals in town, and along both quays from pole to pole, with a fish
  // lantern here and there; each lantern lights the stone and water as one of light's 'string' lamps. They pop in
  // near to far from the bridge
  let sn = 0;
  function shapeAt(x, y, z, shape, on, scale, yaw) {
    if (sn >= SHAPE_MAX) return;
    _q.setFromAxisAngle(UP, yaw);
    _m.compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
    shapes.setMatrixAt(sn, _m);
    shAttr.array[sn * 2] = shape; shAttr.array[sn * 2 + 1] = on;
    sn++;
  }
  function dressStrings(A, t0, t1, R) {
    const P = [], C = [], I = [];
    const runs = []; // [ax, az, bx, bz, sag, top, d]
    const bamboo = [0.42, 0.34, 0.2], cord = [0.12, 0.09, 0.07];
    const nearBridge = (x, z, r) => way.bridges.some((b) => Math.hypot(b.x - x, b.z - z) < r);
    const onLand = (c, s, side) => { const q = sampleLine(c, s, side * (c.hw + LANE_W + 0.5), { x: 0, z: 0 }); return heightAt(q.x, q.z) > LAND_Y - 0.3; };
    for (const c of CANALS) {
      if (c.hw < 3) continue;
      // across the canal
      for (let s = 6; s < c.length - 6; s += 14 + R() * 4) {
        const m = sampleLine(c, s, 0, tmp);
        if (Math.hypot(m.x, m.z) > 95 || nearBridge(m.x, m.z, 8)) continue;
        if (!onLand(c, s, 1) || !onLand(c, s, -1)) continue;
        let clear = true;
        for (let k = 1; k < 8; k++) { const q = sampleLine(c, s, (k / 8 - 0.5) * 2 * (c.hw - 0.5), { x: 0, z: 0 }); if (way.free(q.x, q.z) < 0.3) clear = false; }
        if (!clear) continue;
        const L = sampleLine(c, s, c.hw + 0.7, { x: 0, z: 0 }), Rr = sampleLine(c, s, -(c.hw + 0.7), { x: 0, z: 0 });
        const span = Math.hypot(Rr.x - L.x, Rr.z - L.z);
        runs.push([L.x, L.z, Rr.x, Rr.z, 0.07 * span, LAND_Y + 4.7, Math.hypot(m.x - A.b.x, m.z - A.b.z), 1.4]);
      }
      // along each quay, pole to pole
      for (const side of [-1, 1]) {
        let prev = null;
        for (let s = 4; s < c.length - 4; s += 7.5) {
          const p = sampleLine(c, s, side * (c.hw + 0.7), { x: 0, z: 0 });
          const ok = Math.hypot(p.x, p.z) < 95 && !nearBridge(p.x, p.z, 7.5) && onLand(c, s, side) && way.free(p.x, p.z) < -0.3;
          if (ok && prev) runs.push([prev.x, prev.z, p.x, p.z, 0.35, LAND_Y + 3.5, Math.hypot(p.x - A.b.x, p.z - A.b.z), 1.25]);
          prev = ok ? p : null;
        }
      }
    }
    const homes = burning();
    for (let i = runs.length - 1; i >= 0; i--) { const r = runs[i], x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2; if (r[6] > 26 && !homes.some((h) => Math.hypot(h.x - x, h.z - z) < 20)) runs.splice(i, 1); }
    let maxD = 1;
    for (const r of runs) maxD = Math.max(maxD, r[6]);
    const poles = new Set();
    for (const [ax, az, bx, bz, sag, top, d, step] of runs) {
      for (const [x, z] of [[ax, az], [bx, bz]]) {
        const key = Math.round(x * 4) + ',' + Math.round(z * 4);
        if (poles.has(key)) continue;
        poles.add(key);
        tube(P, C, I, x, LAND_Y, z, x, LAND_Y + 5.0, z, 0.045, bamboo);
      }
      const on = t0 + (t1 - t0) * Math.pow(d / maxD, 0.8);
      let px = ax, py = top, pz = az;
      for (let k = 1; k <= 16; k++) {
        const u = k / 16, x = ax + (bx - ax) * u, z = az + (bz - az) * u, y = top - sag * 4 * u * (1 - u);
        tube(P, C, I, px, py, pz, x, y, z, 0.01, cord);
        px = x; py = y; pz = z;
      }
      const span = Math.hypot(bx - ax, bz - az), n = Math.max(3, Math.round(span / step));
      const yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2;
      for (let k = 1; k < n; k++) {
        const u = k / n, x = ax + (bx - ax) * u, z = az + (bz - az) * u, y = top - sag * 4 * u * (1 - u);
        if (step < 1.3 && k === Math.floor(n / 2) && R() < 0.55) shapeAt(x, y, z, 0, on + u * 0.5, 0.9 + R() * 0.2, yaw);
        else hangAt(x, y, z, on + u * 0.5, 2 + (R() < 0.22 ? 1 : 0), 0.62 + R() * 0.08, R() * TAU);
        lampAt(x, y - 0.3, z, Math.round(on), 0.5);
      }
    }
    ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    ropeGeo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    ropeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3));
    ropeGeo.setIndex(I);
    ropeGeo.computeVertexNormals();
    ropeGeo.setDrawRange(0, Infinity);
    return runs.length;
  }

  // a seed whose cloth, by lifeCol in life.js, is one of the dark winter dyes (or a child's red)
  function winterSeed(R, role) {
    let sd = R();
    for (let k = 0; k < 24; k++) {
      const h = (sd * 13.7) % 1, h2 = (sd * 5.91) % 1, ind = h2 < 0.6;
      const ok = role === 17 ? true
        : role === 4 ? h >= 0.5
          : role === 2 || role === 3 || role === 6 ? (h < 0.45 && ind) || (h >= 0.62 && h < 0.88)
            : role === 16 ? ((sd * 3.17) % 1 < 0.5 ? h < 0.35 : (h < 0.4 && ind) || h >= 0.85)
              : (h < 0.4 && ind) || (h >= 0.55 && h < 0.68) || h >= 0.8;
      if (ok) return sd;
      sd = R();
    }
    return sd;
  }
  // people on the bridge deck and along both quays near it, facing the water, many with a lantern in hand, children
  // with rabbit lanterns at their feet; on the dragon's quay they keep to the house fronts to let it by
  function gatherCrowd(A, R, { rabbits = 0.4, faceYaw = null } = {}) {
    crowd.length = 0;
    const add = (x, y, z, yaw, role, gait, lamp) => {
      if (crowd.length >= CROWD_MAX) return;
      const sc = role === 16 ? 0.62 : 0.92 + R() * 0.12;
      // where the piece has something to look at (the moon), most turn to it
      if (faceYaw != null && R() < 0.8) yaw = faceYaw + (R() - 0.5) * 0.9;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(sc, sc, sc));
      crowd.push({ m, a: new THREE.Vector4(R() * 6, gait, R(), role), b: new THREE.Vector4(0.6, lamp ? 2 : 0, 0, 0) });
      if (role === 16 && R() < rabbits) shapeAt(x + Math.sin(yaw) * 0.75, y, z + Math.cos(yaw) * 0.75, 1, 0, 0.66, yaw + Math.PI / 2);
    };
    const roles = [0, 2, 3, 4, 16, 17, 0, 2, 16, 2, 0, 16];
    const pick = () => roles[Math.floor(R() * roles.length)];
    const br = A.b.rec;
    if (br) {
      const L = bridgeLayout(br.spec), hx = br.spec.width / 2 - 0.45;
      const c = Math.cos(br.yaw), s = Math.sin(br.yaw);
      for (let z = -L.reach * 0.92; z <= L.reach * 0.92; z += 0.7) {
        for (const side of [-1, 1]) {
          if (R() < 0.2) continue;
          const lx = side * (hx - R() * 0.25), lz = z + (R() - 0.5) * 0.3, y = bridgeDeckAt(L, lz) + 0.02;
          add(br.x + lx * c + lz * s, y, br.z - lx * s + lz * c, br.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + (R() - 0.5) * 0.6, pick(), R() < 0.2 ? 4 : 0, R() < 0.45);
        }
      }
    }
    const c = A.b.canal;
    for (const side of [-1, 1]) {
      for (let a = -34; a <= 30; a += 0.85) {
        if (Math.abs(a) < 7.5 || R() < 0.3) continue;
        const off = c.hw + 0.8 + R() * (LANE_W - 1.6);
        const p = sampleLine(c, A.b.s + a, side * off, { x: 0, z: 0, tx: 1, tz: 0 });
        const q = sampleLine(c, A.b.s + a, side * (c.hw + LANE_W + 0.5), { x: 0, z: 0 });
        if (heightAt(q.x, q.z) < LAND_Y - 0.3 || way.free(p.x, p.z) > -0.5) continue;
        const yaw = Math.atan2(side * p.tz, -side * p.tx) + (R() - 0.5) * 0.7;
        add(p.x, LAND_Y + 0.04, p.z, yaw, pick(), R() < 0.25 ? 4 : 0, R() < 0.4);
      }
    }
  }

  // the dragon on its poles, up out of the lane, over the bridge between the crowds on its parapets and down into
  // the lane beyond, weaving, its body rolling in a wave from the head; z is along the bridge's own axis
  function dragonAt(A, z, out, amp = 0.5, ph = 0) {
    const br = A.b.rec, L = A.L;
    const c = Math.cos(br.yaw), s = Math.sin(br.yaw);
    const x = Math.sin(z * 0.45 + ph) * Math.min(amp, br.spec.width / 2 - 0.8);
    out.x = br.x + x * c + z * s; out.z = br.z - x * s + z * c;
    out.y = Math.abs(z) < L.reach ? bridgeDeckAt(L, z) : Math.max(heightAt(out.x, out.z), LAND_Y);
    return out;
  }
  const _d0 = { x: 0, y: 0, z: 0 }, _d1 = { x: 0, y: 0, z: 0 }, _dp = { x: 0, y: 0, z: 0 };
  function updateDragon(A, head, T) {
    // the 龙珠 ahead on its pole, weaving wider and bobbing; the head turns to chase it
    const pz = head + 2.6;
    const pp = dragonAt(A, pz, _dp, 1.0, 1.7);
    const py = pp.y + 2.6 + 0.35 * Math.sin(T * 3.1);
    _q.identity();
    _m.compose(_p.set(pp.x, py, pp.z), _q, _s.set(1.2, 1.2, 1.2));
    dragon.setMatrixAt(DRAGON_N, _m);
    const pc = carriers[DRAGON_N];
    pc.a.x = pz * 2.6;
    const pyaw = Math.atan2(pp.x - dragonAt(A, pz - 0.3, _d1, 1.0, 1.7).x, pp.z - _d1.z);
    _q.setFromAxisAngle(UP, pyaw);
    pc.m.compose(_p.set(pp.x, pp.y + 0.02, pp.z), _q, _s.set(0.97, 0.97, 0.97));
    for (let i = 0; i < DRAGON_N; i++) {
      const z = head - i * DRAGON_GAP;
      const p = dragonAt(A, z, _d0), q = dragonAt(A, z + 0.3, _d1);
      const ph = T * 2.4 - i * 0.62;
      const y = p.y + 2.5 + 0.45 * Math.sin(ph);
      let yaw = Math.atan2(q.x - p.x, q.z - p.z) - Math.PI / 2, pitch = -Math.cos(ph) * 0.35 + Math.atan2(q.y - p.y, 0.3);
      if (i === 0) { yaw = Math.atan2(pp.x - p.x, pp.z - p.z) - Math.PI / 2; pitch = Math.atan2(py - y, Math.hypot(pp.x - p.x, pp.z - p.z)) * 0.8; }
      spine[i].set(p.x, y, p.z);
      // the body axis is local x, so a turn about z pitches it: with the wave, and up or down the deck
      _e.set(0, yaw, pitch, 'YXZ');
      _q.setFromEuler(_e);
      const k = i === 0 ? 1.5 : i === DRAGON_N - 1 ? 0.95 : 1.2 - i * 0.012;
      _m.compose(_p.set(p.x, y, p.z), _q, _s.set(k, k, k));
      dragon.setMatrixAt(i, _m);
      // the carrier under it, walking, hands up on the pole
      const cm = carriers[i];
      cm.a.x = z * 2.6;
      _q.setFromAxisAngle(UP, yaw + Math.PI / 2);
      cm.m.compose(_p.set(p.x, p.y + 0.02, p.z), _q, _s.set(0.97, 0.97, 0.97));
    }
    dragon.count = DRAGON_N + 1;
    dragon.instanceMatrix.needsUpdate = true;
    buildBody();
    // the candles inside light the deck, the parapets and the faces round it
    const at = [0, 4, 8, -1];
    for (let j = 0; j < 4; j++) {
      const L = dragonLights[j];
      if (at[j] < 0) { L.pos.set(pp.x, py, pp.z); L.col.set(1.1, 0.45, 0.15); L.r = 3.5; }
      else { L.pos.copy(spine[at[j]]); L.pos.y -= 0.2; L.col.set(1.2, 0.72, 0.25); L.r = 5; }
      lights.push(L);
    }
  }
  const _t = new THREE.Vector3(), _sd = new THREE.Vector3(), _up = new THREE.Vector3(), _c = new THREE.Vector3();
  function buildBody() {
    const pos = body.geometry.attributes.position.array, nor = body.geometry.attributes.normal.array;
    for (let j = 0; j <= DB_S; j++) {
      const u = 0.04 + 0.92 * j / DB_S;
      curve.getPointAt(u, _c);
      curve.getTangentAt(u, _t);
      _sd.crossVectors(_t, UP).normalize();
      _up.crossVectors(_sd, _t).normalize();
      // full behind the head, tapering to the tail
      // cloth slung between the drums: narrow and sagging midway between two poles
      const fr = (u * (DRAGON_N - 1)) % 1, sag = Math.sin(Math.PI * fr);
      const r = (0.25 - 0.06 * sag) * (1 - 0.35 * u);
      _c.y -= 0.12 * sag;
      for (let k = 0; k <= DB_R; k++) {
        const a = (k / DB_R) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        const nx = _up.x * ca + _sd.x * sa, ny = _up.y * ca + _sd.y * sa, nz = _up.z * ca + _sd.z * sa;
        const o = (j * (DB_R + 1) + k) * 3;
        pos[o] = _c.x + nx * r; pos[o + 1] = _c.y + ny * r * 0.9; pos[o + 2] = _c.z + nz * r;
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
      }
    }
    body.geometry.attributes.position.needsUpdate = true;
    body.geometry.attributes.normal.needsUpdate = true;
    body.geometry.setDrawRange(0, Infinity);
  }

  // ---------------------------------------------------------------- 天灯
  function releaseSky(x, y, z, R, delay = 0) {
    if (skies.length >= SKY_MAX) return;
    skies.push({ x, y, z, vy: 0, t: -delay, ph: R() * TAU, k: 0.85 + R() * 0.3, rise: 0.75 + R() * 0.55, yaw: R() * TAU });
  }
  function updateSky(dt, A) {
    const T = U.uTime.value;
    const wx = A ? A.T.x * 0.45 * A.D + A.N.x * 0.12 : 0.4, wz = A ? A.T.z * 0.45 * A.D + A.N.z * 0.12 : 0.1;
    let n = 0, nl = 0;
    lights.length = 0;
    for (let i = skies.length - 1; i >= 0; i--) {
      const s = skies[i];
      s.t += dt;
      if (s.t < 0) continue;
      // held a moment while it fills, then away, gathering speed, the wind taking it as it climbs
      const lift = clamp01((s.t - 1.2) / 3);
      s.vy += (s.rise * lift - s.vy) * Math.min(1, dt * 0.8);
      const wk = clamp01((s.y - 6) / 20);
      s.x += (wx * wk + Math.sin(T * 0.4 + s.ph) * 0.12) * dt;
      s.z += (wz * wk + Math.cos(T * 0.33 + s.ph) * 0.12) * dt;
      s.y += s.vy * dt;
      if (s.y > 230 || s.t > 260) { skies.splice(i, 1); continue; }
    }
    for (const s of skies) {
      if (s.t < 0 || n >= SKY_MAX) continue;
      const grow = clamp01(s.t / 0.8);
      _e.set(Math.sin(T * 0.9 + s.ph) * 0.06, s.yaw + T * 0.05, Math.cos(T * 0.7 + s.ph) * 0.06);
      _q.setFromEuler(_e);
      _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(s.k * grow, s.k * grow, s.k * grow));
      sky.setMatrixAt(n, _m);
      const H = skyHalo.aH.array, o = n * 4;
      H[o] = s.x; H[o + 1] = s.y + 0.07 * s.k; H[o + 2] = s.z; H[o + 3] = grow * (1 - clamp01((s.y - 110) / 80)) * 0.6;
      n++;
      // only those still low light the quay and the hands that let them go
      if (s.y < 5 && nl < lightPool.length) {
        const L = lightPool[nl++];
        L.pos.set(s.x, s.y - 0.45, s.z); L.col.set(1.0 * grow, 0.55 * grow, 0.22 * grow); L.r = 3.5;
        lights.push(L);
      }
    }
    sky.count = n;
    sky.instanceMatrix.needsUpdate = true;
    skyHalo.g.instanceCount = n;
    skyHalo.aH.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 元宵灯会
  // the shot list: [t0, t1, eye from, eye to, look from, look to], in the bridge's frame (along, across, up);
  // neighbours overlap to cross-blend. Low shots keep to mid-canal, clear of the willows over the walls
  function yuanxiao(A, R) {
    const beats = [
      { t: 4, name: 'light', zh: '天黑了，一家一家点起灯来', en: 'Dusk, and one door after another lights up' },
      { t: 14, name: 'strings', zh: '灯都挂到河面上去了', en: "They've strung lanterns right across the water" },
      { t: 24, name: 'crowd', zh: '龙灯上桥了', en: 'Here comes the dragon, over the bridge' },
      { t: 32, name: 'tiandeng', zh: '放一盏天灯，许个愿', en: 'Let one go, and make a wish' },
      { t: 46, name: 'riverlamps', zh: '剩下的，让河水带走', en: 'The river carries the rest' },
    ];
    const D = A.D, c = A.b.canal;
    const crown = [0, 0, (A.b.crown ?? 5) + 0.6];
    const _dk = { x: 0, y: 0, z: 0 };
    const dragonKey = () => (dragonOn ? Object.assign(_dk, { x: _dp.x, y: _dp.y + 2.0, z: _dp.z }) : null);
    const shots = [
      // the town from high upstream as dusk falls, the houses lighting toward the eye
      { t0: 0, t1: 14, keys: [crown], eye: [[-74, 0, 22], [-58, 0, 13]], look: [[0, 0, 2], [-8, 0, 4]] },
      // down the middle of the canal under the strings as they fill across it
      { t0: 12, t1: 25, keys: [crown], eye: [[-48, 0, 3.0], [-35, 0, 3.0]], look: [[-30, 0, 4.2], [-12, -1, 4.4]] },
      // the dragon weaving along the quay toward the bridge and its crowd
      // the dragon coming up over the bridge between its crowds
      { t0: 23.5, t1: 32, fov: 22, keys: [crown, dragonKey], eye: [[-30, -2.2, 1.9], [-27.5, -2.2, 1.9]], look: [[0, -1.1, 4.8], [0, -1.1, 5.2]] },
      // from beyond the bridge, low on the water: the 天灯 lift off the quays round the eye and the bridge and away
      // up the canal, their light doubled below
      { t0: 32, t1: 47, fov: 50, keys: [crown], eye: [[D * 20, 0, 1.1], [D * 25, 0, 1.5]], look: [[0, 0, 5.0], [-D * 8, 0, 7.5]] },
      // the river lanterns coming down on the current toward the eye
      { t0: 46, t1: 60, keys: [[D * 8, 0, 0.3], [0, 0, 2.6]], eye: [[D * 16, 0, 1.25], [D * 13, 0, 1.2]], look: [[-D * 2, -0.5, 0.7], [-D * 4, -0.5, 0.8]] },
    ];
    // families setting lamps out from the steps all along the canal through the festival, so the water fills
    let flowT = 0, skyT = 0, farT = 0;
    function stream(n) {
      const spots = [];
      for (let k = 0; k < n; k++) {
        const a = -45 * D + R() * 75 * D, sd = R() < 0.5 ? -1 : 1;
        const p = sampleLine(c, A.b.s + a, sd * (c.hw - 0.45), { x: 0, z: 0, tx: 1, tz: 0 });
        const push = 0.5 + R() * 1.3;
        spots.push([p.x, p.z, p.tz * sd * push, -p.tx * sd * push, R()]);
      }
      lan.setOut(spots);
    }
    return {
      beats, shots, fov: 40,
      start() {
        hn = 0; sn = 0;
        dressEaves(A, 4, 13, R);
        dressStrings(A, 14, 23, R);
        gatherCrowd(A, R);
        hang.count = hn; shapes.count = sn;
        hFest.needsUpdate = true; shAttr.needsUpdate = true;
        hang.instanceMatrix.needsUpdate = true; shapes.instanceMatrix.needsUpdate = true;
        markLampsDirty();
        dressed = 'yuanxiao';
      },
      update(t, dt, prev) {
        const T = U.uTime.value;
        // the dragon: out along the quay from upstream at 'crowd', to the bridge's foot by the 天灯
        dragonOn = !!A.L && t > 18 && t < 58;
        if (dragonOn) updateDragon(A, -A.L.reach - 3 + (t - 20) * 1.3, T);
        else { dragon.count = 0; body.geometry.setDrawRange(0, 0); }
        if (t > 8 && t < 45) { flowT += dt * 9; const n = Math.floor(flowT); if (n) { flowT -= n; stream(n); } }
        // the 天灯: one off the crown, then a steady stream from the people on the quays round the eye and on the
        // bridge, and from all up the canal beyond, so they recede along it
        if (prev < 32 && t >= 32) releaseSky(A.b.x, (A.b.crown ?? 5) + 1.1, A.b.z, R);
        // the far town's go up first, while the dragon crosses, so that by the climax they are a river of light high
        // up the canal; then the people round the eye and on the bridge let theirs go
        const sky = (a, n) => { const p = sampleLine(c, A.b.s + a, n, { x: 0, z: 0 }); releaseSky(p.x, Math.max(heightAt(p.x, p.z), LAND_Y) + 1.7, p.z, R); };
        if (t > 25 && t < 45) for (farT += dt * 6; farT >= 1; farT--) sky(-D * (6 + R() * 110), (R() < 0.5 ? -1 : 1) * (c.hw + 1 + R() * 16));
        if (t > 32.3 && t < 45) {
          for (skyT += dt * 13; skyT >= 1; skyT--) {
            if (R() < 0.2) releaseSky(A.b.x + (R() - 0.5) * 3, (A.b.crown ?? 5) + 0.9 + R() * 0.4, A.b.z + (R() - 0.5) * 6, R);
            else sky(D * (2 + R() * 19), (R() < 0.5 ? -1 : 1) * (c.hw + 0.9 + R() * 2.5));
          }
        }
        // and the families at the water's edge between the eye and the bridge, each pushing off a few
        if (prev < 46 && t >= 46) {
          const spots = [];
          for (let k = 0; k < 16; k++) {
            const a = D * (1 + R() * 15), sd = k % 2 ? 1 : -1;
            const p = sampleLine(c, A.b.s + a, sd * (c.hw - 0.45), { x: 0, z: 0, tx: 1, tz: 0 });
            for (let j = 0; j < 3; j++) spots.push([p.x + p.tx * j * 0.5, p.z + p.tz * j * 0.5, p.tz * sd, -p.tx * sd, R() * 1.5 + j * 0.9 + k * 0.3]);
          }
          lan.setOut(spots);
        }
      },
    };
  }

  // ---------------------------------------------------------------- 中秋赏月
  // The moon comes up beyond the bridge, low down the canal, and climbs through the piece; women walk the moon over
  // the bridge (走月亮), households set out altars on the quay facing it (拜月), and the town watches it from the
  // bridge and the water's edge. env.moonAt hangs it where the shots look: the sky draws the disc lower than the light,
  // so a drawn elevation e needs a light at height y with tan e = (0.06 + 0.2 y) / sqrt(1 − y²)
  function zhongqiu(A, R) {
    const beats = [
      // (the words wait for its rim to clear the bridge)
      { t: 3, name: 'moonrise', zh: '月亮出来了', en: "There's the moon", data: { after: 4.8 } },
      { t: 14, name: 'walk', zh: '走月亮，要走过三座桥', en: 'Tonight you walk the bridges, for luck' },
      { t: 26, name: 'offering', zh: '供桌摆好了，请月亮先尝', en: 'The table is laid, and the moon eats first' },
      { t: 38, name: 'viewing', zh: '谁也不急着回去', en: 'Nobody is in a hurry to go home' },
      { t: 48, name: 'chanjuan', zh: '千里共婵娟', en: 'A thousand miles apart, and the same moon' },
    ];
    const D = A.D, c = A.b.canal;
    // the moon's bearing: over the bridge as seen from 58 m up the canal for the first shot, drifting (unseen, across
    // the cuts) to over it from 22 m for the last, however the canal bends between
    const b0 = A.P(0, 0, 0);
    const bearing = (a, n = 0) => { const e = A.P(-D * a, n, 0); return Math.atan2(b0.x - e.x, b0.z - e.z); };
    // the long lens's place on the water, of a few, the one the willows leave clearest
    let m1 = { a: 58, n: 0 };
    {
      let best = Infinity;
      const ce = new THREE.Vector3(), cl = new THREE.Vector3();
      for (const a of [58, 54, 62]) for (const n of [0, -1.2, 1.2, -2.4, 2.4]) {
        if (Math.abs(n) > c.hw - 1.4) continue;
        A.P(-D * a, n, 1.8, ce); A.P(0, 0, (A.b.crown ?? 5), cl);
        const cost = leafCover(ce, cl, 13, 0.9) + Math.abs(a - 58) * 0.003 + Math.abs(n) * 0.01;
        if (cost < best) { best = cost; m1 = { a, n }; }
      }
    }
    const y58 = bearing(m1.a, m1.n);
    let y22 = bearing(22);
    if (y22 - y58 > Math.PI) y22 -= TAU; else if (y58 - y22 > Math.PI) y22 += TAU;
    const yawAt = (t) => y58 + (y22 - y58) * ease(t / 47);
    // the altars face it, the crowd turns to it, the altar shot is laid out on it, as it stands mid-piece
    const moonYaw = yawAt(32), MX = Math.sin(moonYaw), MZ = Math.cos(moonYaw);
    const moon = new THREE.Vector3();
    const lightY = (e) => {
      const te = Math.tan(e);
      let lo = 0.02, hi = 0.98;
      for (let k = 0; k < 18; k++) { const y = (lo + hi) / 2; if (te * Math.sqrt(1 - y * y) > 0.06 + 0.2 * y) lo = y; else hi = y; }
      return (lo + hi) / 2;
    };
    // up from behind the bridge in the first shot, 21° by the climax
    const setMoon = (t) => {
      const e = (3.0 + 18 * Math.pow(clamp01(t / 47), 1.2)) * (Math.PI / 180), y = lightY(e), h = Math.sqrt(1 - y * y), yw = yawAt(t);
      env.moonAt = moon.set(Math.sin(yw) * h, y, Math.cos(yw) * h);
    };
    // the altars, on the quays upstream of the bridge: the first, far enough back that the moon clears the bridge
    // over it, is the one the camera stands behind
    const spots = [];
    for (const [a, sd] of [[22, 1], [22, -1], [25, 1], [25, -1], [19, 1], [19, -1], [9, -1], [12, 1], [15, -1], [9, 1]]) {
      if (spots.length >= 4) break;
      const p = sampleLine(c, A.b.s - D * a, sd * (c.hw + 1.7), { x: 0, z: 0, tx: 1, tz: 0 });
      const q = sampleLine(c, A.b.s - D * a, sd * (c.hw + LANE_W + 0.5), { x: 0, z: 0 });
      if (heightAt(q.x, q.z) < LAND_Y - 0.3 || way.free(p.x, p.z) > -0.5) continue;
      if (spots.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 4)) continue;
      const nx = -p.tz * sd, nz = p.tx * sd;
      // the 斗香 stands to the side away from the water
      spots.push({ x: p.x, z: p.z, mirror: Math.cos(moonYaw) * nx - Math.sin(moonYaw) * nz < 0 ? -1 : 1 });
    }
    // the camera stands on the water side (the house side would put it under the eaves)
    const FX = MX, FZ = MZ, SX = MZ, SZ = -MX;
    // over a woman's shoulder at her altar: of the altars and the places to stand behind each, the one whose frame
    // the trees leave clearest (the willows along the water fill it otherwise)
    let alt = null;
    {
      let best = Infinity;
      const c0 = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3(), c3 = new THREE.Vector3();
      // the moon as drawn when the shot is on
      const e32 = (3.0 + 18 * Math.pow(32 / 47, 1.2)) * (Math.PI / 180), md = new THREE.Vector3(MX * Math.cos(e32), Math.sin(e32), MZ * Math.cos(e32));
      spots.forEach((sp, si) => {
        // an altar under a corridor or the eaves: the eye would look up into the rafters
        if (underRoof(sp.x, sp.z)) return;
        for (const d of [2.4, 3.0, 3.6, 4.4]) for (const o of [-1.0, -0.5, 0, 0.5, 1.0]) {
          const ex = sp.x - FX * d + SX * o, ez = sp.z - FZ * d + SZ * o, ex1 = sp.x - FX * (d - 0.4) + SX * o * 0.85, ez1 = sp.z - FZ * (d - 0.4) + SZ * o * 0.85;
          if (underRoof(ex, ez) || underRoof(ex1, ez1)) continue;
          // an eye lifted over a roof is no longer over her shoulder
          const lift = liftEye(_p.copy(c0.set(ex, LAND_Y + 2.2, ez))).y - c0.y;
          c2.set(ex1, LAND_Y + 2.1, ez1);
          // looking over the altar from wherever the eye is, or turned a little off it, keeping it in frame, where
          // that turns a willow out of the frame
          const hl = Math.hypot(sp.x - ex, sp.z - ez), ux = (sp.x - ex) / hl, uz = (sp.z - ez) / hl;
          for (const dl of [0, -0.22, 0.22, -0.4, 0.4]) {
            const cd = Math.cos(dl), sd = Math.sin(dl), vx = ux * cd + uz * sd, vz = -ux * sd + uz * cd;
            c1.set(ex + vx * (hl + 8), LAND_Y + 0.2, ez + vz * (hl + 8));
            c3.set(ex1 + vx * (hl + 14), LAND_Y + 4.6, ez1 + vz * (hl + 14));
            let cost = leafCover(c0, c1, 44) + leafCover(c2, c3, 44) + lift * 0.5 + si * 0.04 + Math.abs(d - 3) * 0.03 + Math.abs(o) * 0.02 + Math.abs(dl) * 0.15;
            if (cost >= best) continue;
            cost += (1 - sightClear(c2, md)) * 1.5;
            if (cost < best) { best = cost; alt = { sp, eye: [[ex, LAND_Y + 2.2, ez], [ex1, LAND_Y + 2.1, ez1]], look: [[c1.x, c1.y, c1.z], [c3.x, c3.y, c3.z]] }; }
          }
        }
      });
    }
    const crown = [0, 0, (A.b.crown ?? 5) + 0.6], arch = [0, 0, 1.1];
    // the first shot's line: between the bridge and the moon from 58 m up the canal
    const e1 = A.P(-D * m1.a, m1.n, 0);
    const d1x = Math.sin(y58), d1z = Math.cos(y58);
    const shots = [
      // the moon coming up behind the bridge, far down the canal on a long lens
      { t0: 0, t1: 13, fov: 13, world: 1, keys: ['moon', crown], pv: -0.4, eye: [[e1.x, 1.8, e1.z], [e1.x + d1x * 3, 1.8, e1.z + d1z * 3]], look: [[e1.x + d1x * 58, 1.8 + 58 * 0.044, e1.z + d1z * 58], [e1.x + d1x * 58, 1.8 + 58 * 0.056, e1.z + d1z * 58]] },
      // the bridge from the quay upstream: women walking the moon over it, children pulling their rabbits, the moon
      // low through the arch
      { t0: 12.5, t1: 25, fov: 46, keys: ['moon', crown, arch], eye: [[-D * 11, -0.8, 1.4], [-D * 9.5, -0.6, 1.4]], look: [[0, 0.3, 4.6], [0, 0.3, 4.9]] },
      // down on the mooncakes, the candles and the 斗香, then up past her to the moon over the canal
      alt
        ? { t0: 24.5, t1: 37, fov: 44, world: 1, keys: [{ x: alt.sp.x, y: LAND_Y + 0.9, z: alt.sp.z }, 'moon'], eye: alt.eye, look: alt.look }
        : { t0: 24.5, t1: 37, fov: 38, keys: [crown], eye: [[-D * 20, 3, 2.2], [-D * 18, 3, 2.2]], look: [[0, 0, 4.5], [0, 0, 5]] },
      // up off the water: the bridge full of people watching it, their lanterns, the town
      { t0: 36.5, t1: 47, fov: 42, keys: [crown, 'moon'], eye: [[-D * 9, -2.5, 1.0], [-D * 13, -2.5, 6.5]], look: [[0, 0, 5.5], [D * 6, 0, 7.5]] },
      // low on the water: the moon over the bridge, the arch and its reflection one ring between the willows
      { t0: 46.5, t1: 60, fov: 50, keys: ['moon', crown, [0, 0, 1.0 - ((A.b.crown ?? 5) - 1.0) * 0.8]], eye: [[-D * 25, -1.2, 0.85], [-D * 21.5, -1.2, 0.85]], look: [[0, -0.6, 2.4], [0, -0.6, 2.6]] },
    ];
    // walking the moon: back and forth over the bridge and on into the lanes beyond its feet
    const paths = [];
    const br = A.b.rec, L = A.L;
    if (br && L) {
      const cy = Math.cos(br.yaw), sy = Math.sin(br.yaw), end = L.reach + 12;
      for (const lx of [-0.45, -0.15, 0.2, 0.45]) {
        const pts = [];
        for (let z = -end; z <= end + 1e-3; z += 0.5) {
          const x = br.x + lx * cy + z * sy, zz = br.z - lx * sy + z * cy;
          pts.push(x, Math.abs(z) < L.reach ? bridgeDeckAt(L, z) + 0.02 : Math.max(heightAt(x, zz), LAND_Y) + 0.04, zz);
        }
        const fwd = { p: pts, n: pts.length / 3 }, back = { p: [], n: pts.length / 3 };
        for (let i = fwd.n - 1; i >= 0; i--) back.p.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
        paths.push(lx < 0 ? fwd : back);
      }
    }
    const at = (path, s, out) => {
      const f = Math.max(0, Math.min(path.n - 1.001, s / 0.5)), i = Math.floor(f), u = f - i, P = path.p;
      out.x = P[i * 3] + (P[i * 3 + 3] - P[i * 3]) * u; out.y = P[i * 3 + 1] + (P[i * 3 + 4] - P[i * 3 + 1]) * u; out.z = P[i * 3 + 2] + (P[i * 3 + 5] - P[i * 3 + 2]) * u;
      out.yaw = Math.atan2(P[i * 3 + 3] - P[i * 3], P[i * 3 + 5] - P[i * 3 + 2]);
      return out;
    };
    const _w = { x: 0, y: 0, z: 0, yaw: 0 };
    return {
      beats, shots, fov: 40,
      start() {
        hn = 0; sn = 0;
        dressEaves(A, 2, 10, R);
        gatherCrowd(A, R, { rabbits: 0.75, faceYaw: moonYaw });
        // the households at their altars, each lit in turn as the moon comes up the sky
        let k = 0;
        for (const sp of spots) {
          for (let i = crowd.length - 1; i >= 0; i--) { _p.setFromMatrixPosition(crowd[i].m); if (Math.hypot(_p.x - sp.x, _p.z - sp.z) < 1.8) crowd.splice(i, 1); }
          const mirror = sp.mirror;
          _q.setFromAxisAngle(UP, moonYaw);
          _m.compose(_p.set(sp.x, LAND_Y, sp.z), _q, _s.set(mirror, 1, 1));
          altars.setMatrixAt(k, _m);
          const on = 17 + k * 2;
          alOn.array[k] = on;
          lampAt(sp.x, LAND_Y + 1.15, sp.z, on, 0.45);
          const wr = R() < 0.5 ? 2 : 17;
          crowd.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(sp.x - FX * 0.75, LAND_Y + 0.04, sp.z - FZ * 0.75), _q.clone(), new THREE.Vector3(0.97, 0.97, 0.97)), a: new THREE.Vector4(R() * 6, 0, R(), wr), b: new THREE.Vector4(0.6, 0, 0, 0) });
          if (R() < 0.6) crowd.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(sp.x - FX * 0.65 - SX * 0.55 * mirror, LAND_Y + 0.04, sp.z - FZ * 0.65 - SZ * 0.55 * mirror), _q.clone(), new THREE.Vector3(0.62, 0.62, 0.62)), a: new THREE.Vector4(R() * 6, 0, R(), 16), b: new THREE.Vector4(0.6, R() < 0.5 ? 2 : 0, 0, 0) });
          k++;
        }
        altars.count = k; alOn.needsUpdate = true; altars.instanceMatrix.needsUpdate = true;
        // the walkers: mostly women in pairs, children with their rabbits behind them
        strollers.length = 0;
        const roles = [2, 2, 3, 17, 2, 16, 3, 2, 0, 16, 17, 4];
        for (let i = 0; i < 18 && paths.length; i++) {
          const path = paths[i % paths.length], len = (path.n - 1) * 0.5;
          const role = roles[i % roles.length], sc = role === 16 ? 0.62 : 0.93 + R() * 0.1;
          const st = { m: new THREE.Matrix4(), a: new THREE.Vector4(0, 1, R(), role), b: new THREE.Vector4(0.6, role !== 16 && R() < 0.6 ? 2 : 0, 0, 0), path, s0: R() * Math.max(1, len - 27), v: 0.85 + R() * 0.3, sc, rabbit: -1 };
          if (role === 16 && sn < SHAPE_MAX) { st.rabbit = sn; shapeAt(0, -50, 0, 1, 0, 0.66, 0); }
          strollers.push(st);
        }
        hang.count = hn; shapes.count = sn;
        hFest.needsUpdate = true; shAttr.needsUpdate = true;
        hang.instanceMatrix.needsUpdate = true; shapes.instanceMatrix.needsUpdate = true;
        markLampsDirty();
        setMoon(0);
        dressed = 'zhongqiu';
      },
      update(t) {
        setMoon(t);
        // on the long lens the moon stands huge behind the crown; back to its own size as the lens widens
        env.moonSize = 1 + 1.6 * (1 - THREE.MathUtils.smoothstep(t, 12.5, 13.0));
        for (const st of strollers) {
          const len = (st.path.n - 1) * 0.5, s = Math.min(st.s0 + st.v * t, len);
          at(st.path, s, _w);
          st.a.x = s * 2.6;
          st.a.y = s < len ? 1 : 0;
          _q.setFromAxisAngle(UP, _w.yaw);
          st.m.compose(_p.set(_w.x, _w.y, _w.z), _q, _s.set(st.sc, st.sc, st.sc));
          if (st.rabbit >= 0) {
            // the rabbit trundling behind on its stick
            at(st.path, Math.max(0, s - 0.8), _w);
            _q.setFromAxisAngle(UP, _w.yaw - Math.PI / 2);
            _m.compose(_p.set(_w.x, _w.y, _w.z), _q, _s.set(0.66, 0.66, 0.66));
            shapes.setMatrixAt(st.rabbit, _m);
          }
        }
        if (strollers.some((st) => st.rabbit >= 0)) shapes.instanceMatrix.needsUpdate = true;
      },
      end() {
        env.moonAt = null;
        env.moonSize = 1;
        // the walkers stop where they are and go home with the rest
        for (const st of strollers) { st.a.y = 0; crowd.push(st); }
        strollers.length = 0;
      },
    };
  }

  // ---------------------------------------------------------------- 除夕
  // The last night of the year: lanterns under every eave, the town out on the bridge and the quays; strings of
  // firecrackers go off down the lane one after another (爆竹声中一岁除), the midnight bell, and then fireworks over the
  // canal beyond the bridge, doubled in the water, building to the new year
  function chuxi(A, R) {
    const beats = [
      { t: 3, name: 'shousui', zh: '今晚谁也不睡', en: 'Nobody sleeps tonight' },
      { t: 13, name: 'baozhu', zh: '放爆竹了，捂好耳朵', en: 'Firecrackers! Cover your ears' },
      { t: 27, name: 'bell', zh: '听，寺里敲钟了', en: 'Listen. The midnight bell' },
      { t: 31, name: 'fireworks', zh: '火树银花', en: 'Trees of fire, flowers of silver', data: { after: 1.9 } },
      { t: 45, name: 'newyear', zh: '又是新的一年', en: "And it's a new year" },
    ];
    const D = A.D, c = A.b.canal;
    // the fireworks go up off the water beyond the bridge
    const fc = A.P(D * 32, 0, 0);
    const faceYaw = Math.atan2(fc.x - A.b.x, fc.z - A.b.z);
    // the last night of the lunar month has no moon: its light is kept, from off to the side of the canal, which
    // every shot looks along
    const moonDir = new THREE.Vector3(A.N.x * 0.84, 0.55, A.N.z * 0.84);
    // the firecrackers: on poles leant out over the water from the bridge's downstream parapet, so the flashes and
    // the falling sparks double in the canal; lit one after another across it. (The bridge and the canal are the
    // site's; the quays are the player's, and may be anything.)
    const cracks = [];
    const br = A.b.rec, bL = A.L;
    const bxX = br ? Math.cos(br.yaw) : 1, bxZ = br ? -Math.sin(br.yaw) : 0;
    const sx = Math.sign(bxX * A.T.x * D + bxZ * A.T.z * D) || 1;
    if (br && bL) {
      const hx = br.spec.width / 2 - 0.12, span = Math.min(c.hw - 1.2, bL.reach * 0.6);
      for (let i = 0; i < CRACK_MAX; i++) {
        const z = -span + (2 * span * i) / (CRACK_MAX - 1), lx = sx * hx;
        cracks.push({ x: br.x + lx * bxX + z * Math.sin(br.yaw), y: bridgeDeckAt(bL, z), z: br.z + lx * bxZ + z * Math.cos(br.yaw), yaw: Math.atan2(sx * bxX, sx * bxZ), a: i });
      }
    }

    const RATE = 0.3, BURN = CRACK_L / RATE, SNOW = 0.32;
    cracks.forEach((k, i) => { k.on = 13.5 + i * 2.6; k.sfx = 0; k.acc = 0; });
    const crackLights = cracks.map(() => ({ pos: new THREE.Vector3(), col: new THREE.Vector3(), r: 2.6, kind: 'lantern' }));
    // the show: one rocket for the bell's last stroke, then a shell every second or so, the barrage, and three
    // great gold willows to close
    const show = [];
    const types = ['peony', 'chrys', 'ring', 'double', 'peony', 'chrys', 'peony', 'double', 'ring', 'peony'];
    const cols = ['red', 'gold', 'green', 'purple', 'silver', 'orange', 'teal'];
    const pickCol = () => cols[Math.floor(R() * cols.length)];
    // a ring only reads as stars in a colour: in silver it is a hard white hoop
    const ringCol = () => ['red', 'green', 'purple', 'gold', 'teal'][Math.floor(R() * 5)];
    show.push({ t: 29.6, a: 32, n: 0, y: 27, type: 'peony', col: 'red', col2: 'gold', size: 1.2 });
    let tt = 32.4, j = 0;
    const shell = (type) => ({ type, col: type === 'ring' ? ringCol() : pickCol(), col2: pickCol() });
    while (tt < 44) { show.push({ t: tt, a: 26 + R() * 14, n: (j % 2 ? 1 : -1) * (2 + R() * 7), y: 22 + R() * 9, ...shell(types[j % types.length]), size: 0.9 + R() * 0.3 }); tt += 0.9 + R() * 0.6; j++; }
    tt = 44.6;
    while (tt < 53) { show.push({ t: tt, a: 24 + R() * 18, n: (R() - 0.5) * 20, y: 21 + R() * 13, ...shell(types[j % types.length]), size: 0.9 + R() * 0.4 }); tt += 0.3 + R() * 0.35; j++; }
    for (const n of [-8, 0, 8]) show.push({ t: 52.6 + (n === 0 ? 0 : 0.25), a: 32 + (n ? 2 : 0), n: n * 1.4, y: n ? 28 : 32, type: 'willow', col: 'gold', size: 1.45 });
    show.push({ t: 54.0, a: 31, n: 0, y: 23, type: 'double', col: 'red', col2: 'gold', size: 1.25 });
    show.sort((p, q) => p.t - q.t);
    let si = 0;
    const cy0 = (A.b.crown ?? 5) - 0.4;
    const crown = [0, 0, cy0 + 1.0], heads = [0, 0, cy0 + 2.0], burst = [D * 32, 0, LAND_Y + 27];
    const strings = cracks.map((k) => ({ x: k.x + Math.sin(k.yaw) * CRACK_TIP[2], y: k.y + 2.1, z: k.z + Math.cos(k.yaw) * CRACK_TIP[2] }));
    // the bell: of a few places low on the water up the canal, the one the willows leave clearest
    let bell = null;
    {
      let best = Infinity;
      const c0 = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3(), c3 = new THREE.Vector3();
      for (const a of [30, 27, 33, 24, 36]) for (const n of [0, -2, 2, -3.5, 3.5, -5, 5]) {
        if (Math.abs(n) > c.hw - 1.6) continue;
        A.P(-D * a, n, 1.35, c0); A.P(D * 4, 0, 4.5, c1); A.P(-D * (a - 3), n, 1.35, c2); A.P(D * 10, 0, 11, c3);
        const cost = leafCover(c0, c1, 48) + leafCover(c2, c3, 48) + Math.abs(a - 30) * 0.004 + Math.abs(n) * 0.006;
        if (cost < best) { best = cost; bell = { a, n }; }
      }
    }
    const shots = [
      // the town from high over the roofs as the eaves light, down toward the bridge
      { t0: 0, t1: 13, fov: 42, keys: [crown], eye: [[-D * 66, 5, 26], [-D * 48, 3, 15]], look: [[0, 0, 2], [-D * 5, 0, 3]] },
      // low on the water below the bridge: the strings going off one after another across it, their flashes and
      // sparks doubled in the canal
      { t0: 12.5, t1: 27, fov: 44, keys: strings, eye: [[D * 13.5, -0.9, 1.6], [D * 11.5, -0.6, 1.65]], look: [[0, 0.4, 4.7], [0, 0.4, 5.0]] },
      // still, low on the water: the bell, the bridge, the sky over it where the first rocket goes up
      { t0: 26.5, t1: 33, fov: 48, keys: [crown, burst], eye: [[-D * bell.a, bell.n, 1.35], [-D * (bell.a - 3), bell.n, 1.35]], look: [[D * 4, 0, 4.5], [D * 10, 0, 11]] },
      // wide from up the canal: the bridge black against the bursts and both doubled in the water
      { t0: 32.5, t1: 40, fov: 52, keys: [crown, burst], eye: [[-D * 24, -1.5, 1.15], [-D * 21, -1.0, 1.15]], look: [[D * 12, 0, 11], [D * 12, 0, 12]] },
      // from below and behind the people along the crown: their backs black against the bursts
      { t0: 39.5, t1: 46, fov: 40, keys: [heads, burst], eye: [[-D * 14, 0.9, 2.2], [-D * 12.8, -0.5, 2.2]], look: [[D * 8, 0, 13.5], [D * 8, 0, 15]] },
      // up and back off the water as the barrage builds and the gold willows come down over the town
      { t0: 45.5, t1: 60, fov: 50, keys: [crown, [D * 32, 0, LAND_Y + 31]], eye: [[-D * 15, 0, 2.5], [-D * 40, 0, 21]], look: [[D * 14, 0, 13], [D * 10, 0, 9]] },
    ];
    const _w = new THREE.Vector3();
    return {
      beats, shots, fov: 42,
      start() {
        hn = 0; sn = 0;
        dressEaves(A, 2, 10, R);
        gatherCrowd(A, R, { rabbits: 0, faceYaw });
        // everyone on the bridge turns to the bursts, so from up the canal it is all backs, and no lantern in hand
        // lights them from behind
        if (bL) for (const cr of crowd) {
          _p.setFromMatrixPosition(cr.m);
          if (Math.hypot(_p.x - br.x, _p.z - br.z) > bL.reach) continue;
          const sc = _s.setFromMatrixScale(cr.m).x;
          _q.setFromAxisAngle(UP, faceYaw + (R() - 0.5) * 0.5);
          cr.m.compose(_p, _q, _s.set(sc, sc, sc));
          cr.b.y = 0;
        }
        // nobody stands at a pole, and those near one turn to watch it
        for (const k of cracks) for (let i = crowd.length - 1; i >= 0; i--) { _p.setFromMatrixPosition(crowd[i].m); if (Math.hypot(_p.x - k.x, _p.z - k.z) < 0.6) crowd.splice(i, 1); }
        // a family on the deck in front of the eye, to stand black against the bursts
        if (bL) for (const [a, n, role] of [[0.45, 0.9, 0], [0.55, 0.35, 2], [0.4, -0.15, 16], [0.6, -0.75, 17]]) {
          const q = A.P(D * a, n, 0), lz = (q.x - br.x) * Math.sin(br.yaw) + (q.z - br.z) * Math.cos(br.yaw), sc = role === 16 ? 0.62 : 0.95;
          crowd.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(q.x, bridgeDeckAt(bL, lz) + 0.02, q.z), new THREE.Quaternion().setFromAxisAngle(UP, faceYaw + (R() - 0.5) * 0.4), new THREE.Vector3(sc, sc, sc)), a: new THREE.Vector4(R() * 6, 0, R(), role), b: new THREE.Vector4(0.6, 0, 0, 0) });
        }
        // a winter night: padded cotton in indigo, black and brown, the children in red (each one's dye comes from its
        // seed in life's people shader, so the seed is drawn again until it falls on a dark one)
        for (const cr of crowd) cr.a.z = winterSeed(R, cr.a.w);
        for (const cr of crowd) {
          _p.setFromMatrixPosition(cr.m);
          let best = null, bd = 3;
          for (const k of cracks) { const d = Math.hypot(_p.x - k.x, _p.z - k.z); if (d < bd) { bd = d; best = k; } }
          if (!best) continue;
          const sc = _s.setFromMatrixScale(cr.m).x;
          _q.setFromAxisAngle(UP, Math.atan2(best.x - _p.x, best.z - _p.z) + (R() - 0.5) * 0.5);
          cr.m.compose(_p, _q, _s.set(sc, sc, sc));
        }
        cracks.forEach((k, i) => {
          _q.setFromAxisAngle(UP, k.yaw);
          _m.compose(_p.set(k.x, k.y, k.z), _q, _s.set(1, 1, 1));
          crackers.setMatrixAt(i, _m);
          crBurn.array[i * 2] = k.on; crBurn.array[i * 2 + 1] = RATE;
        });
        crackers.count = cracks.length; crackers.instanceMatrix.needsUpdate = true; crBurn.needsUpdate = true;
        hang.count = hn; shapes.count = sn;
        hFest.needsUpdate = true; shAttr.needsUpdate = true;
        hang.instanceMatrix.needsUpdate = true; shapes.instanceMatrix.needsUpdate = true;
        markLampsDirty();
        si = 0;
        env.moonAt = moonDir;
        // the town's boats keep to the walls round the bridge and the water the shells go up from
        if (life) life.closeWater = { canal: c.id, s0: A.b.s + Math.min(-36 * D, 48 * D), s1: A.b.s + Math.max(-36 * D, 48 * D) };
        dressed = 'chuxi';
      },
      end() { env.moonAt = null; if (life) life.closeWater = null; },
      update(t, dt) {
        // 瑞雪: a light fall, held under the clear sky (env eases its weather toward the clear night it was set to);
        // from the strings on, where the eye is low enough to see it fall (over the roofs it only costs frame time)
        env.w.snow = SNOW * THREE.MathUtils.smoothstep(t, 11.5, 13.5);
        // a deep night for the fireworks: the sky alone darkens, the town stays lit by the bursts
        skyDimTo = t > 30.6 ? 1 : 0;
        // the strings: sparks and light from the point burning up each, and its crackle
        cracks.forEach((k, i) => {
          const u = t - k.on;
          if (u < 0 || u > BURN) return;
          if (u >= k.sfx) { k.sfx += 2.2; emit('festival', { id: 'chuxi', phase: 'sfx', name: 'crackers', data: { x: k.x, z: k.z } }); }
          const cy = Math.cos(k.yaw), sy = Math.sin(k.yaw);
          _w.set(k.x + sy * CRACK_TIP[2], k.y + CRACK_TIP[1] - CRACK_L + u * RATE, k.z + cy * CRACK_TIP[2]);
          for (k.acc += dt * 110; k.acc >= 1; k.acc--) {
            const a = R() * TAU, up = R() * 1.4 - 0.3, sp = 2 + R() * 4.5;
            streak(_w.x, _w.y, _w.z, FU.uFestT.value - R() * dt, Math.cos(a) * sp, up * sp, Math.sin(a) * sp, 0.12 + R() * 0.2, 6, 4.4, 2.4, 3, 0.022, R(), 0.04, 5);
          }
          if (R() < dt * 14) streak(_w.x + (R() - 0.5) * 0.2, _w.y + (R() - 0.5) * 0.2, _w.z + (R() - 0.5) * 0.2, FU.uFestT.value, 0, 0, 0, 0.07, 6, 5, 3.2, 4, 0.7, 0, 0, 1);
          const L = crackLights[i], f = 0.8 + R() * 2.4;
          L.pos.copy(_w); L.col.set(1.0 * f, 0.72 * f, 0.42 * f);
          lights.push(L);
        });
        while (si < show.length && t >= show[si].t) {
          const s = show[si++];
          const p = A.P(D * s.a, s.n, 0), g = A.P(D * (s.a + (R() - 0.5) * 3), s.n * 0.3, 0);
          launch(R, g.x, 1.0, g.z, p.x, LAND_Y + s.y, p.z, s === show[0] ? 1.4 : 1.2 + R() * 0.5, s.type, s.col, s.col2, s.size);
        }
      },
    };
  }

  // ---------------------------------------------------------------- 端午龙舟
  // r is the race's own distance from the start line, down the current; on the canal that is a = K·(r − R0) from the
  // bridge. The music is locked at 132 bpm from t = 0: one stroke every two beats, the catch on the downbeat, the drum
  // on every beat; 'go' falls on beat 18
  const BPS = 132 / 60, GO_T = 18 / BPS, SPRINT_T = 96 / BPS;
  function duanwu(A, R) {
    const K = A.D, c = A.b.canal;
    const winner = R() < 0.5 ? 0 : 1;
    const TEAMS = [{ zh: '赤龙', en: 'the red dragon' }, { zh: '金龙', en: 'the gold dragon' }];
    // the mean progress: off the line over four seconds, cruising, then the sprint
    const VC = 4.7, VS = 5.35;
    const mean = (t) => {
      const x = t - GO_T;
      if (x <= 0) return 0;
      const ramp = Math.min(x, 4), d0 = VC * (ramp * ramp) / 8 + (x > 4 ? VC * Math.min(x - 4, SPRINT_T - GO_T - 4) : 0);
      return d0 + (t > SPRINT_T ? VS * (t - SPRINT_T) : 0);
    };
    // the bridge comes 62 m before the line, short of the sprint (the start is then clear of the edge of the map)
    const FIN_T = 52.2, RF = mean(FIN_T), R0 = RF - 62;
    // the gap between them (red ahead when positive): red out first and through the bridge ahead, gold pulling level
    // and past, level again into the sprint, and the winner by a length of bow at the line
    const gapAt = (t) => {
      const x = clamp01((t - GO_T) / (FIN_T - GO_T)), w = winner === 0 ? 1 : -1;
      return 2.4 * Math.sin(Math.PI * Math.min(1, x / 0.42)) * (x < 0.42 ? 1 : 0) - 1.8 * Math.sin(Math.PI * clamp01((x - 0.42) / 0.36)) + w * 1.3 * clamp01((x - 0.8) / 0.2) ** 1.5;
    };
    const lane = [[], []], LN = Math.ceil(RF + 60);
    const canalA = (r) => K * (r - R0);
    const sAt = (r) => A.b.s + canalA(r);
    // each lane as near ±2.6 m as the water allows (the stage, a pier), smoothed along the course
    for (const [i, sg] of [[0, 1], [1, -1]]) {
      const raw = [];
      for (let r = -20; r <= LN; r++) {
        let n = 2.6;
        for (; n > 0.9; n -= 0.1) {
          let ok = true;
          for (const dz of [-5.5, 0, 5.5]) for (const dn of [-1.0, 1.0]) { const q = sampleLine(c, sAt(r + dz), sg * n + dn, _sl); if (way.free(q.x, q.z) < 0.15) ok = false; }
          if (ok) break;
        }
        raw.push(n);
      }
      // the narrowest within 8 m either way, then eased over 10 m so the boats drift across rather than step
      const er = raw.map((_, k) => { let m = 9; for (let j = -8; j <= 8; j++) m = Math.min(m, raw[Math.max(0, Math.min(raw.length - 1, k + j))]); return m; });
      for (let k = 0; k < er.length; k++) { let a = 0, n = 0; for (let j = -10; j <= 10; j++) { const q = k + j; if (q >= 0 && q < er.length) { a += er[q]; n++; } } lane[i].push(sg * (a / n)); }
    }
    const laneAt = (i, r) => { const x = Math.max(0, Math.min(lane[i].length - 1.001, r + 20)), k = Math.floor(x), f = x - k; return lane[i][k] * (1 - f) + lane[i][k + 1] * f; };
    const beats = [
      { t: 14 / BPS, name: 'gong', zh: '就等这一声锣', en: 'Wait for the gong' },
      { t: GO_T, name: 'drum', data: { bpm: 132 } },
      { t: GO_T, name: 'go', zh: '划起来了！', en: "They're off!" },
      { t: SPRINT_T, name: 'sprint', zh: '最后一程，鼓越敲越急', en: 'The last stretch. Listen to those drums' },
    ];
    // the boats' state: r, speed, and life's crews
    const st = [0, 1].map((i) => ({ r: 0, v: 0, n: laneAt(i, 0), m: new THREE.Matrix4(), x: 0, z: 0, h: 0, rig: life?.crewRig ? life.crewRig({ len: DB_LEN, beam: 1.1, floorY: 0.05, pairs: 9, color: i, seed: 31 + i * 17, sweepSide: -1, flag: true }) : null }));
    let phase = GO_T * BPS * Math.PI, effort = 0, bridged = false, finished = false, finT = 0, tNow = 0;
    const lead = () => Math.max(st[0].r, st[1].r);
    function placeBoat(i, t, T) {
      const b = st[i];
      const p = sampleLine(c, sAt(b.r), b.n, _sl), q = sampleLine(c, sAt(b.r + 2), laneAt(i, b.r + 2), _sl2), o = sampleLine(c, sAt(b.r - 2), laneAt(i, b.r - 2), _fl);
      b.x = p.x; b.z = p.z; b.h = Math.atan2(q.x - o.x, q.z - o.z);
      // the hull heaves on the strokes and rocks a little
      const surge = effort * Math.sin(phase - 0.6);
      _e.set(-0.012 * surge, b.h, 0.012 * Math.sin(T * 1.7 + i * 2), 'YXZ');
      _q.setFromEuler(_e);
      b.m.compose(_p.set(b.x, 0.015 * surge - 0.02, b.z), _q, _s.set(1, 1, 1));
      boats.set(i, b.m);
      setPlayerBoat(b.x, b.z, b.h, b.v, i);
    }
    // spectators along both quays at the start, the bridge and the finish, and on the bridge; children on shoulders
    // would be nice, so are the hats
    function gather() {
      crowd.length = 0;
      const add = (x, y, z, yaw, role, gait) => {
        if (crowd.length >= CROWD_MAX) return;
        const sc = role === 16 ? 0.62 : 0.92 + R() * 0.12;
        crowd.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(sc, sc, sc)), a: new THREE.Vector4(R() * 6, gait, R(), role), b: new THREE.Vector4(0.6, 0, 0, 0) });
      };
      const roles = [0, 2, 3, 4, 16, 17, 0, 2, 16, 1, 0];
      for (const [r0, span] of [[0, 12], [R0 - 14, 14], [RF - 4, 18]]) {
        for (const side of [-1, 1]) for (let r = r0 - span; r <= r0 + span; r += 0.9) {
          if (R() < 0.35 || Math.abs(canalA(r)) < 7.5) continue;
          const off = c.hw + 0.8 + R() * (LANE_W - 1.6);
          const p = sampleLine(c, sAt(r), side * off, { x: 0, z: 0, tx: 1, tz: 0 });
          const q = sampleLine(c, sAt(r), side * (c.hw + LANE_W + 0.5), { x: 0, z: 0 });
          if (heightAt(q.x, q.z) < LAND_Y - 0.3 || way.free(p.x, p.z) > -0.5) continue;
          add(p.x, LAND_Y + 0.04, p.z, Math.atan2(side * p.tz, -side * p.tx) + (R() - 0.5) * 0.8, roles[Math.floor(R() * roles.length)], R() < 0.3 ? 4 : 0);
        }
      }
      const br = A.b.rec;
      if (br) {
        const L = A.L, hx = br.spec.width / 2 - 0.45, cs = Math.cos(br.yaw), sn = Math.sin(br.yaw);
        for (let z = -L.reach * 0.85; z <= L.reach * 0.85; z += 0.75) for (const side of [-1, 1]) {
          if (R() < 0.25) continue;
          const lx = side * (hx - R() * 0.25), y = bridgeDeckAt(L, z) + 0.02;
          add(br.x + lx * cs + z * sn, y, br.z - lx * sn + z * cs, br.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + (R() - 0.5) * 0.6, roles[Math.floor(R() * roles.length)], 0);
        }
      }
    }
    // 彩旗 strung across the canal along the course, and the finish banner between two tall poles
    function dress() {
      const P = [], C = [], I = [];
      let pn = 0;
      const bamboo = [0.42, 0.34, 0.2], cord = [0.15, 0.12, 0.1];
      const across = (r, top, sag, flags) => {
        const L = sampleLine(c, sAt(r), c.hw + 0.7, { x: 0, z: 0 }), Rr = sampleLine(c, sAt(r), -(c.hw + 0.7), { x: 0, z: 0 });
        tube(P, C, I, L.x, LAND_Y, L.z, L.x, top + 0.4, L.z, 0.05, bamboo);
        tube(P, C, I, Rr.x, LAND_Y, Rr.z, Rr.x, top + 0.4, Rr.z, 0.05, bamboo);
        let px = L.x, py = top, pz = L.z;
        const yaw = Math.atan2(Rr.x - L.x, Rr.z - L.z) + Math.PI / 2;
        for (let k = 1; k <= 24; k++) {
          const u = k / 24, x = L.x + (Rr.x - L.x) * u, z = L.z + (Rr.z - L.z) * u, y = top - sag * 4 * u * (1 - u);
          tube(P, C, I, px, py, pz, x, y, z, 0.01, cord);
          px = x; py = y; pz = z;
        }
        if (!flags) return [L, Rr];
        const span = Math.hypot(Rr.x - L.x, Rr.z - L.z), n = Math.round(span / 0.55);
        for (let k = 1; k < n && pn < PEN_MAX; k++) {
          const u = k / n, x = L.x + (Rr.x - L.x) * u, z = L.z + (Rr.z - L.z) * u, y = top - sag * 4 * u * (1 - u);
          _q.setFromAxisAngle(UP, yaw + Math.PI / 2);
          _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
          pennants.setMatrixAt(pn, _m);
          penHue.array[pn++] = (k * 0.2 + 0.05) % 1;
        }
        return [L, Rr];
      };
      for (let r = -14; r < RF + 20; r += 15 + R() * 4) {
        if (Math.abs(canalA(r)) < 9 || Math.abs(r - RF) < 5) continue;
        const m = sampleLine(c, sAt(r), 0, { x: 0, z: 0 });
        if (way.free(m.x, m.z) < 2) continue;
        across(r, LAND_Y + 5.2, 0.9, true);
      }
      // the finish: a red banner with gold hems across the canal
      const [L, Rr] = across(RF, LAND_Y + 5.5, 0.45, false);
      // the finish banner: red silk slung from the rope so it sags and hangs in soft folds, gold characters across its
      // middle and a gold fringe along its foot
      const ux = Rr.x - L.x, uz = Rr.z - L.z, ul = Math.hypot(ux, uz), NB = 64, H = 1.05, top = LAND_Y + 5.5, cell = 0.95;
      const tx = uz / ul, tz = -ux / ul;
      const row = (u, dy) => {
        const w = 0.35 / ul + (1 - 0.7 / ul) * u, fold = Math.sin(u * ul * 4.2) * 0.035 * (0.3 + dy);
        return [L.x + ux * w + tx * fold, top - 0.45 * 4 * u * (1 - u) - dy, L.z + uz * w + tz * fold];
      };
      const tu = (u) => (((0.35 / ul + (1 - 0.7 / ul) * u) - 0.5) * ul) / (4 * cell) + 0.5;
      const BP = [], BU = [], BI = [];
      const quad = (a, b, c, d, ua, ub, uc, ud, back) => {
        const b0 = BP.length / 3;
        BP.push(...a, ...b, ...c, ...d);
        BU.push(...ua, ...ub, ...uc, ...ud);
        if (back) BI.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); else BI.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
      };
      for (let k = 0; k < NB; k++) {
        const u0 = k / NB, u1 = (k + 1) / NB;
        for (let j = 0; j < 4; j++) {
          const d0 = (j / 4) * H, d1 = ((j + 1) / 4) * H, v0 = 1 - d0 / H, v1 = 1 - d1 / H;
          for (const back of [0, 1]) {
            const a = back ? tu(u0) : 1 - tu(u0), b = back ? tu(u1) : 1 - tu(u1);
            quad(row(u0, d0), row(u1, d0), row(u1, d1), row(u0, d1), [a, v0], [b, v0], [b, v1], [a, v1], back);
          }
        }
      }
      // the fringe: a strand every 5 cm
      for (let u = 0.01; u < 0.99; u += 0.05 / ul) {
        const p0 = row(u, H), p1 = row(u + 0.018 / ul, H), q0 = row(u, H + 0.16), q1 = row(u + 0.018 / ul, H + 0.16);
        for (const back of [0, 1]) quad(p0, p1, q1, q0, [u, -0.5], [u, -0.5], [u, -0.5], [u, -0.5], back);
      }
      banGeo.setAttribute('position', new THREE.Float32BufferAttribute(BP, 3));
      banGeo.setAttribute('uv', new THREE.Float32BufferAttribute(BU, 2));
      banGeo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(BP.length), 3));
      banGeo.setIndex(BI);
      banGeo.computeVertexNormals();
      banGeo.setDrawRange(0, Infinity);
      ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      ropeGeo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      ropeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3));
      ropeGeo.setIndex(I);
      ropeGeo.computeVertexNormals();
      ropeGeo.setDrawRange(0, Infinity);
      pennants.count = pn; penHue.needsUpdate = true; pennants.instanceMatrix.needsUpdate = true;
    }
    const ra = (r) => K * (r - R0);
    // the boats' heads and tails, for keeping them in a narrow frame
    const boatEnd = (i, ahead) => { const q = { x: 0, y: 1.3, z: 0 }; return () => { const b = st[i]; q.x = b.x + Math.sin(b.h) * ahead; q.z = b.z + Math.cos(b.h) * ahead; return q; }; };
    const bows = [boatEnd(0, 5.4), boatEnd(1, 5.4)], boatsAll = [...bows, boatEnd(0, -5), boatEnd(1, -5)];
    // the eye down between them is ahead of the bows: the crews behind it are what it frames
    const crews = [boatEnd(0, 0), boatEnd(1, 0), boatEnd(0, -3.5), boatEnd(1, -3.5)];
    const shots = [
      // high ahead of the line, looking back at the two boats waiting with their heads up and the banks packed
      { t0: 0, t1: 8.6, keys: boatsAll, eye: [[ra(22), 4, 10], [ra(17), 3.5, 8]], look: [[ra(-2), -0.5, 0.6], [ra(-2), -0.5, 0.6]] },
      // low on the water between the lanes ahead of them as they come off the line, the heads charging the eye
      { t0: 8.6, t1: 16, follow: 1, keys: bows, eye: [[13, 0, 0.9], [11, 0, 0.95]], look: [[-2, 0, 1.0], [-2, 0, 1.0]] },
      // high above the canal behind them: both crews, the wakes, the banks
      { t0: 16, t1: 24.5, follow: 1, keys: boatsAll, eye: [[-20, 0, 13.5], [-14, 0, 12.5]], look: [[8, 0, 0], [8, 0, 0]] },
      // down between the two boats, the blades flashing either side
      { t0: 24.5, t1: 31.5, follow: 1, keys: crews, eye: [[4, 0, 2.4], [3, 0, 2.4]], look: [[-4, 0, 0.7], [-4, 0, 0.7]] },
      // beyond the bridge, low: they come on through the arch
      { t0: 31.5, t1: 41, keys: [[0, 0, (A.b.crown ?? 5) + 0.4], ...bows], eye: [[K * 19, 0, 1.3], [K * 16, 0, 1.3]], look: [[K * -6, 0, 2.0], [K * -6, 0, 2.0]] },
      // into the sprint, low ahead of them again
      { t0: 41, t1: 47, follow: 1, keys: bows, eye: [[10, 0, 1.0], [8.5, 0, 1.0]], look: [[-3, 0, 1.1], [-3, 0, 1.1]] },
      // head on beyond the line, under the banner
      { t0: 47, t1: 53.5, keys: bows, eye: [[K * (RF - R0 + 17), -1.2, 1.3], [K * (RF - R0 + 15), -1.2, 1.3]], look: [[K * (RF - R0 - 25), -0.5, 1.8], [K * (RF - R0 - 25), -0.5, 1.7]] },
      // high over the line as the winner glides through and the banks cheer
      { t0: 53.5, t1: 60, keys: boatsAll, eye: [[K * (RF - R0 + 22), 6, 13], [K * (RF - R0 + 28), 7, 16]], look: [[K * (RF - R0 - 4), 0, 0], [K * (RF - R0), 0, 0]] },
    ];
    return {
      beats, shots, fov: 42,
      follow: () => {
        const r = (st[0].r + st[1].r) * 0.5, p = sampleLine(c, sAt(r), 0, _fl), q = sampleLine(c, sAt(r + 3), 0, _sl2);
        const dx = q.x - p.x, dz = q.z - p.z, dl = Math.hypot(dx, dz) || 1;
        _fo.x = p.x; _fo.z = p.z; _fo.tx = dx / dl; _fo.tz = dz / dl;
        return _fo;
      },
      start() {
        hn = 0; sn = 0;
        hang.count = 0; shapes.count = 0;
        dress();
        gather();
        life && (life.closeWater = { canal: c.id, s0: sAt(-25), s1: sAt(RF + 30) });
        race = this;
        dressed = 'duanwu';
      },
      update(t, dt, prev) {
        tNow = t;
        const T = U.uTime.value;
        // the strokes run on the music's beat; the crews rest once over the line
        if (t >= GO_T && !(finished && t > finT + 1.5)) phase = t * BPS * Math.PI;
        effort = t < GO_T ? 0 : finished ? Math.max(0, effort - dt * 0.6) : t > SPRINT_T ? 1 : 0.6 + 0.15 * clamp01((t - GO_T) / 3);
        const m = mean(Math.min(t, FIN_T + 0.01)), g = gapAt(t);
        for (const i of [0, 1]) {
          const b = st[i];
          const want = t <= FIN_T ? m + (i === 0 ? g / 2 : -g / 2) : null;
          if (want != null) { b.v = (want - b.r) / Math.max(dt, 1e-3); b.r = want; }
          else { b.v = Math.max(0, b.v - dt * 0.8); b.r += b.v * dt; }
          // a lunge on each stroke
          const lunge = t > GO_T && !finished ? 0.1 * effort * Math.sin(phase - 0.8) : 0;
          b.r += lunge * dt;
          b.n = laneAt(i, b.r);
          placeBoat(i, t, T);
        }
        if (!bridged && lead() + DB_LEN / 2 > R0) {
          bridged = true;
          emit('festival', { id: 'duanwu', phase: 'beat', name: 'bridge', t, dur: FESTIVAL_DUR.duanwu, zh: '钻桥洞了', en: 'Under the bridge they go', data: { x: A.b.x, z: A.b.z, caption: { zh: '钻桥洞了', en: 'Under the bridge they go' } } });
        }
        if (!finished && lead() + DB_LEN / 2 > RF) {
          finished = true; finT = t;
          const w = st[0].r > st[1].r ? 0 : 1;
          emit('festival', { id: 'duanwu', phase: 'beat', name: 'finish', t, dur: FESTIVAL_DUR.duanwu, zh: TEAMS[w].zh + '夺标', en: TEAMS[w].en[0].toUpperCase() + TEAMS[w].en.slice(1) + ' wins', data: { winner: w, team: TEAMS[w], caption: { zh: TEAMS[w].zh + '夺标', en: TEAMS[w].en + ' wins' } } });
        }
        boats.update(dt);
      },
      pose(P) {
        for (const i of [0, 1]) {
          const b = st[i];
          if (!b.rig) continue;
          if (b.rig.pose(b.m, phase, effort, P.people, phase * 2) && effort > 0.05) {
            for (const sp of b.rig.splash) {
              const side = Math.sign((sp.x - b.x) * Math.cos(b.h) - (sp.z - b.z) * Math.sin(b.h)) || 1;
              boats.splash(sp, b.h, side, effort);
            }
          }
        }
      },
      // out of sight and far enough off, the crews take their boats home
      gone(fr, eye) {
        return st.every((b) => { _p.set(b.x, 0.5, b.z); return !fr.containsPoint(_p) || _p.distanceTo(eye) > 120; });
      },
      end() {
        if (life) life.closeWater = null;
        clearPlayerBoat(1);
      },
    };
  }

  // ---------------------------------------------------------------- the director
  const _ea = new THREE.Vector3(), _la = new THREE.Vector3();
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  function shotAt(A, sh, t, outE, outL) {
    const u = ease((t - sh.t0) / (sh.t1 - sh.t0));
    const [e0, e1] = sh.eye, [l0, l1] = sh.look;
    const L = (a, b) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    const e = L(e0, e1), l = L(l0, l1);
    // a following shot rides with whatever it follows (the race), laid out straight along its heading so a bend in
    // the canal doesn't swing the eye round the corner: [ahead, to the left, up]
    if (sh.follow) {
      const f = cur.piece.follow(t);
      outE.set(f.x + f.tx * e[0] - f.tz * e[1], e[2], f.z + f.tz * e[0] + f.tx * e[1]);
      outL.set(f.x + f.tx * l[0] - f.tz * l[1], l[2], f.z + f.tz * l[0] + f.tx * l[1]);
      return;
    }
    if (sh.world) { outE.set(e[0], e[1], e[2]); outL.set(l[0], l[1], l[2]); return; }
    A.P(e[0], e[1], e[2], outE);
    A.P(l[0], l[1], l[2], outL);
  }

  // ---- framing helpers
  const _kf = new THREE.Vector3(), _kr = new THREE.Vector3(), _ku = new THREE.Vector3(), _kd = new THREE.Vector3(), _kp = new THREE.Vector3();
  // play's roofLift: an eye within a few metres of a house is lifted over its roof, so a shot is judged from there
  function liftEye(p) {
    let need = 0;
    for (const b of town.buildings) {
      if (b.type === 'bridge' || !b.fp) continue;
      const dx = p.x - b.x, dz = p.z - b.z;
      if (dx * dx + dz * dz > 900) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const ex = Math.abs(dx * c - dz * s) - b.fp.hx, ez = Math.abs(dx * s + dz * c) - b.fp.hz;
      const inside = 1 - THREE.MathUtils.smoothstep(Math.max(ex, ez), 0.5, 3.0);
      need = Math.max(need, (b.top + 1.5 - p.y) * inside);
    }
    p.y += Math.max(0, need);
    p.y = Math.max(p.y, Math.max(heightAt(p.x, p.z), 0) + 0.9);
    return p;
  }
  // under a roof: a house and its eaves, or a covered corridor (廊棚) along the water
  function underRoof(x, z) {
    if (town.corridors?.length && corridorClear(town.corridors)(x, z)) return true;
    for (const b of town.buildings) {
      if (b.type === 'bridge' || !b.fp) continue;
      const dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz > 900) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      if (Math.abs(dx * c - dz * s) < b.fp.hx + 1.3 && Math.abs(dx * s + dz * c) < b.fp.hz + 1.3) return true;
    }
    return false;
  }
  // how far along a line of sight (to the moon) gets before a roof or a crown stops it: 1 clear, 0 at once
  function sightClear(e, dir, far = 60) {
    for (let d = 1; d < far; d += 1) {
      const x = e.x + dir.x * d, y = e.y + dir.y * d, z = e.z + dir.z * d;
      for (const b of town.buildings) {
        if (b.type === 'bridge' || !b.fp || y > b.top) continue;
        const dx = x - b.x, dz = z - b.z;
        if (dx * dx + dz * dz > 400) continue;
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
        if (Math.abs(dx * c - dz * s) < b.fp.hx + 0.6 && Math.abs(dx * s + dz * c) < b.fp.hz + 0.6) return d / far;
      }
      for (const tr of trees?.list || []) {
        if (tr.gone) continue;
        const h = (tr.e?.v?.height ?? 6) * (tr.scale ?? 1);
        if (y > tr.y + h || y < tr.y + h * 0.3) continue;
        if (Math.hypot(x - tr.x, z - tr.z) < (tr.r ?? 2) * 0.8) return d / far;
      }
    }
    return 1;
  }
  // the share of a frame the trees fill, each taken as a column as wide as its crown from a little above its foot to
  // its top: for choosing, of a few places to stand, the one with the clearest sightline
  function leafCover(e0, l, fov, asp = 16 / 9) {
    const e = liftEye(_kp.copy(e0));
    _kf.subVectors(l, e).normalize(); _kr.crossVectors(_kf, UP).normalize(); _ku.crossVectors(_kr, _kf);
    const tv = Math.tan((fov * Math.PI) / 360), th = tv * asp;
    let c = 0;
    for (const tr of trees?.list || []) {
      if (tr.gone) continue;
      const dx = tr.x - e.x, dz = tr.z - e.z;
      if (dx * dx + dz * dz > 1600) continue;
      const h = (tr.e?.v?.height ?? 6) * (tr.scale ?? 1), r = tr.r ?? 2;
      if (Math.hypot(dx, dz) < r) { c += 1; continue; }
      const y0 = tr.y + Math.min(1.2, h * 0.3) - e.y, y1 = tr.y + h - e.y;
      _kd.set(dx, (y0 + y1) / 2, dz);
      const z = _kd.dot(_kf);
      if (z < 0.3) continue;
      const x = _kd.dot(_kr) / z / th, w = r / z / th;
      const ha = dx * _ku.x + dz * _ku.z, s0 = (ha + y0 * _ku.y) / z / tv, s1 = (ha + y1 * _ku.y) / z / tv;
      const ox = Math.max(0, Math.min(1, x + w) - Math.max(-1, x - w)) / 2;
      const oy = Math.max(0, Math.min(1, Math.max(s0, s1)) - Math.max(-1, Math.min(s0, s1))) / 2;
      c += ox * oy;
    }
    return c;
  }
  // a frame narrower than tall (a phone held upright): the shots are laid out wide, so each names the points it is
  // about (keys) and these are kept in frame, first by turning toward them, then by widening the lens
  function keyPoint(A, k, e, out) {
    if (k === 'moon') { const m = env.moonAt || U.uMoonDir.value; return out.set(m.x, 0.06 + 0.2 * m.y, m.z).normalize().multiplyScalar(600).add(e); }
    if (typeof k === 'function') { const q = k(); return q ? out.set(q.x, q.y, q.z) : null; }
    if (Array.isArray(k)) return A.P(k[0], k[1], k[2], out);
    return out.set(k.x, k.y, k.z);
  }
  const FIT_FOV = 76;
  function fitKeys(A, sh, e, l, fov) {
    const asp = camera.aspect;
    if (!(asp < 1) || !sh.keys?.length) return fov;
    const dist = _kf.subVectors(l, e).length();
    _kf.divideScalar(dist);
    _kr.crossVectors(_kf, UP).normalize();
    const fh = Math.hypot(_kf.x, _kf.z), fy = _kf.y;
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity, zs = 0, zn = 0;
    const pitch = Math.atan2(fy, fh);
    for (const k of sh.keys) {
      if (!keyPoint(A, k, e, _kp)) continue;
      _kp.sub(e);
      const z = _kp.x * _kf.x / fh + _kp.z * _kf.z / fh, x = _kp.dot(_kr);
      if (z < 0.5) continue;
      const ph = Math.atan2(x, z), el = Math.atan2(_kp.y, Math.hypot(x, z)) - pitch;
      p0 = Math.min(p0, ph); p1 = Math.max(p1, ph); q0 = Math.min(q0, el); q1 = Math.max(q1, el);
      if (k !== 'moon') { zs += z; zn++; }
    }
    if (p0 > p1) return fov;
    const M = 0.8, rad = Math.PI / 180;
    let H = Math.atan(Math.tan((fov * rad) / 2) * asp);
    let yaw = 0, dp = 0;
    if (p0 < -H * M || p1 > H * M) yaw = (p0 + p1) / 2;
    const need = (p1 - p0) / 2 / M;
    if (need > H) { fov = Math.min(FIT_FOV, (2 * Math.atan(Math.tan(need) / asp)) / rad); H = Math.atan(Math.tan((fov * rad) / 2) * asp); }
    // wider than the lens will go: stand back until they fit
    const back = need > H + 1e-3 && zn ? Math.min(24, (zs / zn) * (Math.tan(need) / Math.tan(H) - 1)) : 0;
    const V = (fov * rad) / 2;
    if (q0 < -V * M || q1 > V * M) dp = (q0 + q1) / 2;
    // or where the shot wants them, upright (low in the frame, under a tall sky)
    if (sh.pv != null) dp = (q0 + q1) / 2 - sh.pv * V;
    if ((q1 - q0) / 2 / M > V) fov = Math.min(FIT_FOV, ((q1 - q0) / M) / rad);
    if (yaw || dp || back) {
      const c = Math.cos(yaw), s = Math.sin(yaw), np = pitch + dp;
      const hx = (_kf.x / fh) * c + _kr.x * s, hz = (_kf.z / fh) * c + _kr.z * s;
      l.set(e.x + hx * Math.cos(np) * dist, e.y + Math.sin(np) * dist, e.z + hz * Math.cos(np) * dist);
      e.x -= hx * back; e.z -= hz * back;
    }
    return fov;
  }

  let fovNow = 40;
  function frame(t) {
    const { A, piece } = cur;
    const S = piece.shots;
    let i = 0;
    while (i < S.length - 1 && t >= S[i + 1].t0) i++;
    shotAt(A, S[i], t, eye, look);
    fovNow = fitKeys(A, S[i], eye, look, S[i].fov ?? piece.fov);
    // into the next shot where they overlap
    if (i > 0 && t < S[i - 1].t1) {
      shotAt(A, S[i - 1], t, _ea, _la);
      const f0 = fitKeys(A, S[i - 1], _ea, _la, S[i - 1].fov ?? piece.fov);
      const w = ease((t - S[i].t0) / (S[i - 1].t1 - S[i].t0));
      eye.lerpVectors(_ea, eye, w); look.lerpVectors(_la, look, w);
      fovNow += (f0 - fovNow) * (1 - w);
    }
  }

  const api = {
    get current() { return cur ? cur.id : null; },
    get t() { return cur ? cur.t : 0; },
    lights,
    crowd,
    eye, look,
    get fov() { return cur ? fovNow : 40; },
    // begin a festival on a cut to its first shot (the season and the hour change behind it)
    start(id) {
      if (cur) return false;
      const A = anchor();
      const R = seeded(id === 'yuanxiao' ? 1501 : id === 'duanwu' ? 505 : id === 'zhongqiu' ? 815 : 1231);
      let piece = null;
      if (id === 'yuanxiao') piece = yuanxiao(A, R);
      if (id === 'duanwu') piece = duanwu(A, R);
      if (id === 'zhongqiu') piece = zhongqiu(A, R);
      if (id === 'chuxi') piece = chuxi(A, R);
      if (!piece) return false;
      if (dressed) undress();
      cur = { id, A, R, piece, t: 0, dur: FESTIVAL_DUR[id], ended: false, beat: 0 };
      afterT = 0;
      // the festival clock starts over: no star left in the ring may come due on it
      if (fw.g.instanceCount) { const O = FWA.aO.array; for (let i = 3; i < O.length; i += 4) O[i] = -1e4; FWA.aO.clearUpdateRanges(); FWA.aO.needsUpdate = true; }
      bursts.length = 0;
      FU.uFestT.value = 0;
      piece.start();
      const f = (getGame?.()?.festivals?.() || []).find((x) => x.id === id);
      emit('festival', { id, phase: 'start', zh: f?.zh, en: f?.en, t: 0, dur: cur.dur });
      return true;
    },
    // ends the set piece now (the beats left are skipped); the dressing stays till dawn
    leave() {
      if (!cur || cur.ended) return false;
      cur.ended = true;
      emit('festival', { id: cur.id, phase: 'end', t: cur.t, dur: cur.dur, early: cur.t < cur.dur - 2 });
      if (cur.t > cur.dur * 0.6) getGame?.()?.note?.('festival', { id: cur.id });
      return true;
    },
    // every frame; returns true while the festival holds the camera
    update(dt) {
      // 元宵's dressing comes down at dawn, 端午's at dusk
      if (dressed && !cur && (dressed === 'duanwu' ? env.lampOn > 0.5 : env.lampOn < 0.3)) undress();
      // after the set piece the crowd goes home, each as the eye looks elsewhere
      if (!cur && (crowd.length || race)) {
        afterT += dt;
        if (afterT > 12) {
          _proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
          _fr.setFromProjectionMatrix(_proj);
          for (let i = crowd.length - 1; i >= 0; i--) { _p.setFromMatrixPosition(crowd[i].m); if (!_fr.containsPoint(_p) || _p.distanceTo(camera.position) > 90) crowd.splice(i, 1); }
          if (race && race.gone(_fr, camera.position)) { boats.hide(); race = null; }
        }
      }
      FU.uFestT.value += dt;
      updateSky(dt, cur?.A ?? last);
      updateFireworks();
      updateSkyDim(dt);
      if (!cur) return false;
      const prev = cur.t;
      cur.t += dt;
      const t = cur.t;
      const B = cur.piece.beats;
      while (cur.beat < B.length && t >= B[cur.beat].t) {
        const b = B[cur.beat++];
        if (!cur.ended) emit('festival', { id: cur.id, phase: 'beat', name: b.name, t: b.t, dur: cur.dur, zh: b.zh, en: b.en, data: { ...b.data, caption: { zh: b.zh, en: b.en } } });
      }
      cur.piece.update(t, dt, prev);
      frame(Math.min(t, cur.dur));
      if (!cur.ended && t >= cur.dur - 2) api.leave();
      if (cur.ended) { cur.piece.end?.(); last = cur.A; cur = null; return false; }
      return true;
    },
    // the crowd and anything else the festival poses in life's meshes
    puppets(P) {
      if (!dressed) return;
      for (const c of crowd) P.people.push(c);
      if (dragonOn) for (const c of carriers) P.people.push(c);
      for (const c of strollers) P.people.push(c);
      if (race) race.pose(P);
    },
  };
  let last = null, afterT = 0;
  const _proj = new THREE.Matrix4(), _fr = new THREE.Frustum();
  return api;
}
