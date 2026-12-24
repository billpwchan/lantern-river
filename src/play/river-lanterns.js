// 放河灯: paper lotus lanterns on the canals at night. Families along the canals set small flotillas afloat from the
// bank in front of their houses; the player sets their own by clicking the water, or with L from the boat. Each one
// is a candle in two rings of paper petals on a lotus leaf, glowing through the paper, carried off by the canal's
// own current (water.js flowAt), slack along the walls, turning slowly, nudged aside by the boat, until the candle
// burns down or the dawn comes and it sinks.
import * as THREE from 'three';
import { nearestCanal, seeded } from '../land/site.js';
import { flowAt, setRipple } from '../land/water.js';
import { sampleLine, LIMIT } from './waterway.js';
import { U } from '../engine/uniforms.js';
import { patch } from '../engine/patch.js';
import { UNIFORMS_GLSL, NOISE, ATMOS } from '../engine/glsl.js';
import { LAYER_FX, LAYER_FXREFL } from '../engine/layers.js';

const MAX = 520, TOWN_MAX = 72, MINE_MAX = 84;
const DRIFT = 0.2; // share of the surface current a floating lamp takes up
const DRIFT_MINE = 0.5; // the player's own ride higher and go further: they carry the light somewhere
const SEP = 0.42; // lamps keep this far apart, centre to centre
const FAR = 140;
const TAU = Math.PI * 2;

// one petal along +y from its root, cupped across and bent outward at the tip; into the arrays, transformed by m
function petal(P, N, T, A, I, part, m, L, W, cup, bend) {
  const nt = 4, ns = 3, base = P.length / 3;
  const v = new THREE.Vector3();
  for (let i = 0; i <= nt; i++) {
    const t = i / nt;
    const w = W * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.08 + t * 0.92)), 0.75) * (1 - 0.25 * t);
    for (let j = 0; j <= ns; j++) {
      const s = (j / ns) * 2 - 1;
      v.set(s * w, t * L, cup * s * s * w - bend * t * t * L).applyMatrix4(m);
      P.push(v.x, v.y, v.z); N.push(0, 1, 0); T.push(t); A.push(part);
    }
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < ns; j++) {
    const a = base + i * (ns + 1) + j, b = a + 1, c = a + ns + 1, d = c + 1;
    I.push(a, c, b, b, c, d);
  }
}
function addGeo(P, N, T, A, I, g, part, m) {
  const base = P.length / 3, p = g.attributes.position, idx = g.index;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); N.push(0, 1, 0); T.push(0); A.push(part); }
  for (let i = 0; i < idx.count; i++) I.push(base + idx.getX(i));
}

function lotusGeometry() {
  const P = [], N = [], T = [], A = [], I = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // the leaf: a shallow dish, its rim lifting a little and scalloped
  const leaf = new THREE.CircleGeometry(0.2, 20, 0, TAU);
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), y = lp.getY(i), rr = Math.hypot(x, y), a = Math.atan2(y, x);
    const k = 1 + 0.06 * Math.sin(a * 9);
    lp.setXYZ(i, x * k, y * k, rr * rr * 0.9);
  }
  addGeo(P, N, T, A, I, leaf, 0, m.makeRotationX(-Math.PI / 2).setPosition(0, 0.012, 0));
  // outer ring: eight broad petals opening outward; inner ring: eight narrower ones between them, nearly upright
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    e.set(0.95, a, 0, 'YXZ'); q.setFromEuler(e);
    m.compose(new THREE.Vector3(Math.sin(a) * 0.055, 0.02, Math.cos(a) * 0.055), q, new THREE.Vector3(1, 1, 1));
    petal(P, N, T, A, I, 1, m, 0.13, 0.05, 0.35, 0.18);
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TAU;
    e.set(0.42, a, 0, 'YXZ'); q.setFromEuler(e);
    m.compose(new THREE.Vector3(Math.sin(a) * 0.032, 0.025, Math.cos(a) * 0.032), q, new THREE.Vector3(1, 1, 1));
    petal(P, N, T, A, I, 2, m, 0.11, 0.036, 0.45, 0.12);
  }
  // the candle and its flame
  addGeo(P, N, T, A, I, new THREE.CylinderGeometry(0.014, 0.016, 0.06, 8), 3, m.makeTranslation(0, 0.05, 0));
  const flame = new THREE.SphereGeometry(1, 6, 4);
  flame.scale(0.011, 0.026, 0.011);
  addGeo(P, N, T, A, I, flame, 4, m.makeTranslation(0, 0.103, 0));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(A, 1));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

function lotusMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'lotuslamp', snow: 0,
    vertexHead: 'attribute float aT; attribute float aPart; attribute float aLit; varying float vT; varying float vPart; varying float vLit; varying float vFl;',
    fragHead: 'varying float vT; varying float vPart; varying float vLit; varying float vFl;',
    hooks: {
      vertex: /* glsl */ `
        vT = aT; vPart = aPart; vLit = aLit;
        float fid = float(gl_InstanceID);
        // a candle in the open air: a slow sway and a quicker gutter, each lamp its own
        vFl = 0.86 + 0.08 * sin(uTime * 7.3 + fid * 2.31) + 0.06 * sin(uTime * 17.9 + fid * 5.13);
        if (aPart > 3.5) {
          float h = max(position.y - 0.09, 0.0);
          transformed.x += sin(uTime * 5.1 + fid) * h * 0.25;
          transformed.y = 0.09 + (position.y - 0.09) * (0.75 + 0.35 * vFl);
        }`,
      map: /* glsl */ `
        if (vPart < 0.5) diffuseColor.rgb = vec3(0.06, 0.14, 0.05);
        else if (vPart < 2.5) diffuseColor.rgb = mix(vec3(0.97, 0.91, 0.82), vec3(0.93, 0.42, 0.52), smoothstep(0.4, 1.0, vT) * (vPart < 1.5 ? 1.0 : 0.75));
        else if (vPart < 3.5) diffuseColor.rgb = vec3(0.78, 0.16, 0.1);
        else diffuseColor.rgb = vec3(1.0, 0.85, 0.5);`,
      // its own candle's light, a hand's breadth away, would burn the leaf and petals white; they are lit from within
      light: 'reflectedLight.directDiffuse -= BRDF_Lambert(material.diffuseColor) * lrLamps(vLrWP, lrNW, 0.0) * 0.9;',
      post: /* glsl */ `
        // the candle through the paper: brightest low in the cup, the inner ring more than the outer
        float lit = vLit * vFl;
        vec3 glow = vPart > 3.5 ? vec3(7.5, 3.8, 1.3)
          : vPart > 2.5 ? vec3(0.9, 0.35, 0.15)
          : vPart > 1.5 ? vec3(1.05, 0.38, 0.24) * (1.0 - 0.6 * vT)
          : vPart > 0.5 ? vec3(0.6, 0.2, 0.14) * (1.0 - 0.55 * vT)
          : vec3(0.05, 0.05, 0.015);
        gl_FragColor.rgb += glow * lit;`,
    },
  });
  return mat;
}

// the candle's glow in the air over each lamp, and (drawn in the mirror too) its long broken reflection on the water
export function haloMesh(max = MAX, col = [1.0, 0.52, 0.2], name = 'riverLanternGlow', minSize = 0.75) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const aH = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  aH.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aH', aH);
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uCol: { value: new THREE.Vector3(...col) }, uMin: { value: minSize } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      attribute vec4 aH;
      uniform float uMin;
      varying vec2 vUv; varying vec3 vWP; varying float vI;
      void main(){
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float d = distance(aH.xyz, cameraPosition);
        // never smaller than a few pixels, so a lamp far down the canal is still a point of light
        float size = max(uMin, d * 0.016);
        vI = aH.w * (uMin / size + 0.25);
        vec3 wp = aH.xyz + (cr * position.x + cu * position.y) * size;
        vUv = position.xy + 0.5; vWP = aH.xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      ${NOISE}
      ${ATMOS}
      uniform vec3 uCol;
      varying vec2 vUv; varying vec3 vWP; varying float vI;
      void main(){
        vec3 v = vWP - cameraPosition; float d = length(v);
        float tr = exp(-lrOptical(cameraPosition, v / max(d, 1e-4), d));
        vec2 q = vUv * 2.0 - 1.0;
        float r2 = dot(q, q);
        vec3 col = uCol * (exp(-r2 * 26.0) * 0.9 + exp(-r2 * 5.0) * 0.1);
        gl_FragColor = vec4(col * vI * tr, 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.layers.set(LAYER_FX);
  m.layers.enable(LAYER_FXREFL);
  m.renderOrder = 10;
  m.name = name;
  return { m, aH, g };
}

export function createLanterns({ scene, camera, canvas, way, boat, env, town, life, carry, emit, getGame }) {
  const geo = lotusGeometry();
  const aLit = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  aLit.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aLit', aLit);
  const mesh = new THREE.InstancedMesh(geo, lotusMaterial(), MAX);
  mesh.name = 'riverLanterns';
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  const halo = haloMesh();
  scene.add(halo.m);

  const R = seeded(20261213);
  const list = [];
  const lights = [];
  const lightPool = Array.from({ length: MAX }, () => ({ pos: new THREE.Vector3(), col: new THREE.Vector3(), r: 2.6, kind: 'lantern' }));
  let hushK = 1, riverLit = false, flotT = 0, nightOn = false, frame = 0;
  const grid = new Map();
  const st = { tonight: 0, total: 0 };
  const tmp = { x: 0, z: 0, tx: 1, tz: 0 }, hit = {}, fl = { x: 0, z: 0, lake: 0 }, nrm = { x: 0, z: 0 };

  function spawn(x, z, o) {
    const l = { x, z, y: 0, yaw: R() * TAU, spin: (R() - 0.5) * 0.12, age: o.age ?? 0, life: 380 + R() * 260, lit: o.age ? 1 : 0,
      sink: 0, mine: !!o.mine, delay: o.delay ?? 0, drop: o.drop ? 0.7 : 0, ph: R() * TAU, fr: 9, wx: (R() - 0.5) * 0.05, wz: (R() - 0.5) * 0.05, px: o.px ?? 0, pz: o.pz ?? 0, vx0: 0, vz0: 0, spent: false, to: null };
    list.push(l);
    return l;
  }

  // a family sets a few afloat from its bank, one after another; at nightfall by hand, some are already well out
  function flotilla(afloat, at = null, count = 0, cap = TOWN_MAX) {
    if (list.filter((l) => !l.mine).length > cap - 4) return;
    let b = at;
    if (!b) {
      // only from a house the light has reached, whose people are home
      const homes = town.buildings.filter((r) => r.type === 'house' && (life?.isHome?.(r.id) ?? true));
      if (!homes.length) return;
      b = homes[Math.floor(R() * homes.length)];
    }
    const h = nearestCanal(b.x, b.z, hit);
    if (!h.canal || h.d > h.canal.hw + 16 || h.canal.hw < 2.5) return;
    const c = h.canal, hw = c.hw;
    const p0 = sampleLine(c, h.s, 0, tmp);
    flowAt(p0.x, p0.z, fl);
    const along = Math.sign(fl.x * p0.tx + fl.z * p0.tz) || (hw > 6 ? 1 : -1);
    const n = count || 4 + Math.floor(R() * 6), age0 = afloat ? 20 + R() * 220 : 0;
    for (let k = 0; k < n; k++) {
      const age = age0 * (0.9 + R() * 0.2);
      const offT = (R() - 0.5) * hw * 1.3, off0 = h.side * hw * (0.62 + R() * 0.25);
      const off = afloat ? offT + (off0 - offT) * Math.exp(-age * 0.025) : off0;
      const s = h.s + (R() - 0.5) * 1.2 + along * 0.13 * age;
      if (s < 2 || s > c.length - 2) continue;
      const p = sampleLine(c, s, off, tmp);
      if (way.free(p.x, p.z) < 0.4) continue;
      spawn(p.x, p.z, { age, delay: afloat ? 0 : k * (1.2 + R() * 2.2) });
    }
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
  const api = {
    get enabled() { return env.lampOn > 0.3; },
    get tonight() { return st.tonight; },
    get total() { return st.total; },
    get count() { return list.length; },
    set total(v) { st.total = v; },
    // the water under the pointer
    placeAt(clientX, clientY) {
      if (!api.enabled) return { ok: false, why: 'day' };
      const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      _o.copy(ray.ray.origin); _d.copy(ray.ray.direction);
      if (_d.y > -1e-3) return { ok: false, why: 'far' };
      const t = -_o.y / _d.y, x = _o.x + _d.x * t, z = _o.z + _d.z * t;
      if (t > FAR) return { ok: false, why: 'far', x, z };
      return api.place(x, z);
    },
    // where a click would set one down, without setting it: { ok, x, z, why }
    probe(clientX, clientY) {
      const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      _o.copy(ray.ray.origin); _d.copy(ray.ray.direction);
      if (_d.y > -1e-3) return { ok: false, why: 'far' };
      const t = -_o.y / _d.y, x = _o.x + _d.x * t, z = _o.z + _d.z * t;
      if (t > FAR) return { ok: false, why: 'far', x, z };
      if (!api.enabled) return { ok: false, why: 'day', x, z };
      return way.free(x, z) < 0.35 || boat.hullDist(x, z) < 0.25 ? { ok: false, why: 'land', x, z } : { ok: true, x, z };
    },
    // with no spot given (the HUD's button in the boat): over the side
    place(x, z) {
      if (!api.enabled) return { ok: false, why: 'day' };
      if (x == null) return api.release();
      if (way.free(x, z) < 0.35 || boat.hullDist(x, z) < 0.25) return { ok: false, why: 'land', x, z };
      const mine = list.filter((l) => l.mine && l.sink === 0);
      if (mine.length >= MINE_MAX) mine[0].life = Math.min(mine[0].life, mine[0].age);
      spawn(x, z, { mine: true, drop: true });
      st.tonight++; st.total++;
      getGame()?.note?.('riverLamp');
      emit('lantern', { tonight: st.tonight, total: st.total, x, z });
      return { ok: true, x, z };
    },
    // a festival's families, each setting a few out from the bank nearest (x, z)
    burst(x, z, families = 4, cap = 120) {
      for (let k = 0; k < families; k++) flotilla(false, { x: x + (R() - 0.5) * 30, z: z + (R() - 0.5) * 30 }, 5 + Math.floor(R() * 5), cap);
    },
    // set out by hand from the water's edge: each [x, z, outward x, outward z, delay], pushed off toward mid-canal
    setOut(spots) {
      for (const [x, z, nx, nz, delay] of spots) {
        if (list.length >= MAX - 8) break;
        if (way.free(x, z) > 0.2) spawn(x, z, { delay, px: nx, pz: nz });
      }
    },
    // the finale: every candle on the water put out (0) or let burn again (1)
    hush(k) { hushK = k; },
    // from the boat: set down over the side by the boatman's hand
    release() {
      if (!api.enabled) return { ok: false, why: 'day' };
      const s = boat.s, fx = Math.sin(s.h), fz = Math.cos(s.h), ex = fz, ez = -fx;
      const a = -1.4 + (Math.random() - 0.5) * 1.6, o = 1.15 + Math.random() * 0.3;
      for (const side of [1, -1]) {
        const x = s.x + fx * a + ex * side * o, z = s.z + fz * a + ez * side * o;
        if (way.free(x, z) >= 0.35) return api.place(x, z);
      }
      return { ok: false, why: 'land' };
    },
  };

  // a lantern of the player's, a few metres on its way, that comes by a dark house: it leans over to that bank, and
  // the light goes up to the eave. One house each
  function lead(l, dt) {
    if (!carry?.flame || l.spent || l.age < 1.5 || l.lit < 0.6) return;
    if ((l.look = (l.look ?? 0) - dt) < 0) { l.look = 0.3; l.to = carry.dark(l.x, l.z, 15); }
    const h = l.to;
    if (!h) return;
    const dx = h.n.x - l.x, dz = h.n.z - l.z, d = Math.hypot(dx, dz);
    l.vx0 += ((dx / d) * 0.2 - l.vx0) * Math.min(1, dt); l.vz0 += ((dz / d) * 0.2 - l.vz0) * Math.min(1, dt);
    if (l.age > 2.6 && h.d < 11.5 && !h.S.lit && !getGame()?.finalePhase) { carry.send({ x: l.x, y: 0.16, z: l.z }, { ...h, d }, 'river'); l.spent = true; l.vx0 = l.vz0 = 0; }
  }

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function update(dt) {
    frame++;
    const lampOn = env.lampOn, T = U.uTime.value;
    // a new night: the count starts again
    if (lampOn > 0.6 && !nightOn) { nightOn = true; st.tonight = 0; }
    if (lampOn < 0.3) nightOn = false;
    if (lampOn > 0.6) {
      // as many families at it as the light has brought home
      let all = 0, home = 0;
      for (const b of town.buildings) if (b.type === 'house') { all++; if (life?.isHome?.(b.id) ?? true) home++; }
      const share = all ? home / all : 0;
      if (!riverLit) for (let k = 0; k < Math.round(5 * share); k++) flotilla(true);
      flotT -= dt * share;
      if (flotT <= 0) { flotilla(false, null, 0, Math.ceil(TOWN_MAX * share) + 6); flotT = 22 + R() * 30; }
    }
    riverLit = lampOn > 0.6;

    const bs = boat.s, bx = bs.x, bz = bs.z;
    for (let i = list.length - 1; i >= 0; i--) {
      const l = list[i];
      if (l.delay > 0) { l.delay -= dt; continue; }
      l.age += dt;
      // the candle catches as it is set down, burns down, and the dawn takes the rest
      const burning = l.age < l.life && lampOn > 0.3 && hushK > 0.5;
      l.lit = burning ? Math.min(1, l.lit + dt * 1.5) : Math.max(0, l.lit - dt / (hushK < 1 ? 0.6 : 12));
      if (lampOn < 0.3 || (!burning && l.lit === 0 && l.age > l.life + 15)) l.sink += dt * 0.3;
      if (l.sink >= 1) { list.splice(i, 1); continue; }
      if (l.drop > 0) {
        l.drop = Math.max(0, l.drop - dt);
        if (l.drop === 0) setRipple(l.x, l.z, T, 0.4, 0.45);
        l.y = 0.22 * Math.pow(l.drop / 0.7, 2);
        continue;
      }
      // the current, slack by the walls and nothing on the lake, a breath of wander, and the lake's breeze
      flowAt(l.x, l.z, fl);
      if (l.mine) lead(l, dt);
      const dr = l.mine ? DRIFT_MINE : DRIFT;
      let vx = fl.x * dr + l.vx0 + l.wx + Math.sin(T * 0.11 + l.ph) * 0.025, vz = fl.z * dr + l.vz0 + l.wz + Math.cos(T * 0.13 + l.ph) * 0.025;
      if (fl.lake > 0.5) { vx += 0.035; vz += 0.018; }
      // pushed aside by the boat's hull
      const dbx = l.x - bx, dbz = l.z - bz;
      if (dbx * dbx + dbz * dbz < 25) {
        const d = boat.hullDist(l.x, l.z);
        if (d < 0.7) {
          const fx = Math.sin(bs.h), fz = Math.cos(bs.h), lat = dbx * fz - dbz * fx;
          const sg = lat >= 0 ? 1 : -1, k = (0.7 - d) * 2.2;
          vx += fz * sg * k + bs.vx * 0.5; vz += -fx * sg * k + bs.vz * 0.5;
        }
      }
      if (l.px || l.pz) { vx += l.px; vz += l.pz; const k = Math.exp(-dt * 0.35); l.px *= k; l.pz *= k; if (Math.abs(l.px) + Math.abs(l.pz) < 0.005) l.px = l.pz = 0; }
      l.x += vx * dt; l.z += vz * dt;
      // the walls, the piers and the stage: kept off them, and they slide along
      if ((frame + i) % 4 === 0 || l.fr < 1.2) {
        l.fr = way.free(l.x, l.z);
        if (l.fr < 0.32) {
          way.normal(l.x, l.z, nrm);
          const k = 0.32 - l.fr;
          l.x += nrm.x * k; l.z += nrm.z * k;
          if (l.fr < -1) l.sink = Math.max(l.sink, 0.7);
        }
      }
      if (Math.max(Math.abs(l.x), Math.abs(l.z)) > LIMIT) l.sink += dt;
      l.yaw += l.spin * dt;
    }
    // apart from each other, as paper boats on still water drift into a loose spacing rather than a pile (neighbours
    // found through a hash of SEP-sized cells)
    grid.clear();
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.delay > 0 || a.drop > 0) continue;
      const key = Math.floor(a.x / SEP) * 8192 + Math.floor(a.z / SEP);
      let cell = grid.get(key);
      if (!cell) grid.set(key, (cell = []));
      cell.push(a);
    }
    for (const a of list) {
      if (a.delay > 0 || a.drop > 0) continue;
      const cx = Math.floor(a.x / SEP), cz = Math.floor(a.z / SEP);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const cell = grid.get((cx + ox) * 8192 + cz + oz);
        if (!cell) continue;
        for (const b of cell) {
          if (b === a) continue;
          const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
          if (d2 > SEP * SEP || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), k = (SEP - d) * 0.25 * Math.min(1, dt * 4) / d;
          a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
        }
      }
    }

    lights.length = 0;
    let n = 0, theirs = 0;
    for (const l of list) {
      if (l.delay > 0 || n >= MAX) continue;
      const k = Math.min(1, l.age * 2 + (l.drop > 0 ? 1 : 0)) * (1 - l.sink);
      const bob = Math.sin(T * 1.7 + l.ph) * 0.012;
      _q.setFromAxisAngle(UP, l.yaw);
      _m.compose(_p.set(l.x, l.y - 0.035 - l.sink * 0.12 + bob, l.z), _q, _s.set(k, k, k));
      mesh.setMatrixAt(n, _m);
      aLit.array[n] = l.lit * (1 - l.sink);
      const H = halo.aH.array, o = n * 4;
      H[o] = l.x; H[o + 1] = l.y + 0.1 + bob; H[o + 2] = l.z; H[o + 3] = l.lit * (1 - l.sink) * (0.85 + 0.15 * Math.sin(T * 7.3 + l.ph * 3.0));
      n++;
      // the player's own all light the water; a town flotilla does so as a few lamps, not one each
      const lit = l.lit * (1 - l.sink);
      if (lit > 0.05 && (l.mine || (theirs++ & 1) === 0)) {
        const L = lightPool[lights.length];
        const f = 0.88 + 0.12 * Math.sin(T * 7.3 + l.ph * 3.0);
        L.pos.set(l.x, 0.5, l.z); L.col.set(1.0 * lit * f, 0.42 * lit * f, 0.15 * lit * f); L.r = 2.6;
        lights.push(L);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    aLit.needsUpdate = true;
    halo.g.instanceCount = n;
    halo.aH.needsUpdate = true;
  }

  return { api, update, lights, mesh, list, st };
}
