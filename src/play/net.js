// 撒网: the cast net thrown from the stern. Hold to wind up (the body twists back and forth, the bundled net swinging
// from the hand) and let go at the top of the swing: the net flies out spinning and opens into a circle, its lead
// rim lands all round at once and sinks, the line draws the rim together under the water, and the bag comes up
// dripping beside the boat with whatever it closed on. Fish gather in shoals that show themselves by jumping; a
// clean cast over a shoal lands a full bag. The catch becomes 米 through the game's economy (the 'net' event).
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { patch } from '../engine/patch.js';
import { CANALS, LAKE, seeded } from '../land/site.js';
import { setRipple } from '../land/water.js';
import { sampleLine } from './waterway.js';

const NR = 12, NS = 40; // rings and spokes of the net
const SWING_T = 1.7; // one wind-up swing, out and back (s)
const SWEET = [0.8, 0.93];
const T_FLY = 0.95, T_SINK = 1.7, T_HAUL = 2.8, T_SHOW = 2.6;
const RADIUS = { fine: 2.35, good: 1.85, miss: 1.0 };
const RICE_PER_FISH = 2;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function netGeometry() {
  const nNet = (NR + 1) * NS;
  const bead = new THREE.OctahedronGeometry(1, 0);
  const nb = bead.attributes.position.count;
  const LINE_SEG = 10, LINE_SIDES = 3;
  const nLine = (LINE_SEG + 1) * LINE_SIDES;
  const N = nNet + NS * nb + nLine;
  const pos = new Float32Array(N * 3), aNet = new Float32Array(N * 3);
  const idx = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i < NS; i++) { const v = j * NS + i; aNet[v * 3] = j / NR; aNet[v * 3 + 1] = i / NS; aNet[v * 3 + 2] = 0; }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NS; i++) {
    const a = j * NS + i, b = j * NS + ((i + 1) % NS), c = a + NS, d = b + NS;
    idx.push(a, c, b, b, c, d);
  }
  for (let k = 0; k < NS; k++) for (let q = 0; q < nb; q++) { const v = nNet + k * nb + q; aNet[v * 3] = 1; aNet[v * 3 + 1] = k / NS; aNet[v * 3 + 2] = 1; idx.push(v); }
  const l0 = nNet + NS * nb;
  for (let j = 0; j <= LINE_SEG; j++) for (let q = 0; q < LINE_SIDES; q++) { const v = l0 + j * LINE_SIDES + q; aNet[v * 3] = j / LINE_SEG; aNet[v * 3 + 1] = q / LINE_SIDES; aNet[v * 3 + 2] = 2; }
  for (let j = 0; j < LINE_SEG; j++) for (let q = 0; q < LINE_SIDES; q++) {
    const a = l0 + j * LINE_SIDES + q, b = l0 + j * LINE_SIDES + ((q + 1) % LINE_SIDES);
    idx.push(a, a + LINE_SIDES, b, b, a + LINE_SIDES, b + LINE_SIDES);
  }
  const g = new THREE.BufferGeometry();
  const P = new THREE.BufferAttribute(pos, 3); P.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', P);
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aNet', new THREE.BufferAttribute(aNet, 3));
  g.setIndex(idx);
  return { g, nNet, nb, bead: bead.attributes.position.array, l0, LINE_SEG, LINE_SIDES };
}

const NET_U = { uNetWet: { value: 0 }, uNetBundle: { value: 0 } };
function netMaterial() {
  // writes depth: the water is drawn after the opaque pass and would otherwise paint over the net wherever the
  // canal bed lies behind it
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, transparent: true });
  // blended over the opaque scene without touching its alpha, which carries the ambient share the AO reads
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
  patch(mat, {
    key: 'castnet', snow: 0,
    vertexHead: 'attribute vec3 aNet; varying vec3 vNet;',
    fragHead: 'varying vec3 vNet; uniform float uNetWet; uniform float uNetBundle;',
    uniforms: NET_U,
    hooks: {
      vertex: 'vNet = aNet;',
      map: /* glsl */ `
        if (vNet.z < 0.5) {
          // knotted mesh: square-ish cells, finer toward the centre as the spokes close in; thread lines drawn
          // anti-aliased, and beyond what a pixel resolves the mesh reads as a faint veil
          vec2 g = vec2(vNet.x * 26.0, vNet.y * 150.0);
          vec2 f = abs(fract(g) - 0.5);
          vec2 w = fwidth(g);
          vec2 line = 1.0 - smoothstep(vec2(0.0), max(w * 1.2, vec2(0.04)), 0.5 - f);
          float th = max(line.x, line.y);
          float res = clamp(1.0 - max(w.x, w.y) * 1.4, 0.0, 1.0);
          float a = mix(0.26, th * 0.85 + 0.06, res);
          // the edge rope with the leads on it is heavier and darker
          float rope = smoothstep(0.93, 0.985, vNet.x);
          a = max(a, rope * 0.95);
          // bundled over the arm before the throw, the folds overlap into something nearly solid
          a = mix(a, 0.92, uNetBundle);
          diffuseColor.rgb = mix(vec3(0.52, 0.47, 0.37), vec3(0.27, 0.25, 0.2), uNetWet);
          diffuseColor.rgb *= 1.0 - 0.45 * rope - 0.3 * uNetBundle;
          diffuseColor.a = a;
        } else if (vNet.z < 1.5) {
          diffuseColor.rgb = vec3(0.12, 0.12, 0.13);
          diffuseColor.a = 1.0;
        } else {
          diffuseColor.rgb = mix(vec3(0.5, 0.44, 0.33), vec3(0.28, 0.24, 0.18), uNetWet);
          diffuseColor.a = 1.0;
        }`,
    },
  });
  return mat;
}

function fishGeometry() {
  const body = new THREE.SphereGeometry(1, 14, 10);
  body.scale(0.042, 0.072, 0.15);
  const pos = body.attributes.position;
  // a fish's body tapers to the tail and is deepest a little behind the head
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i) / 0.15;
    const k = z < 0 ? 1 - 0.55 * z * z : 1 - 0.15 * z * z;
    pos.setX(i, pos.getX(i) * k); pos.setY(i, pos.getY(i) * k);
  }
  body.computeVertexNormals();
  const fin = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
  const tail = fin([0, 0, -0.13, 0, 0.075, -0.235, 0, 0.0, -0.2, 0, 0, -0.13, 0, 0.0, -0.2, 0, -0.07, -0.235]);
  const dorsal = fin([0, 0.06, 0.03, 0, 0.098, -0.03, 0, 0.055, -0.07]);
  const merged = new THREE.BufferGeometry();
  const parts = [body.toNonIndexed(), tail, dorsal];
  let n = 0; for (const p of parts) n += p.attributes.position.count;
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) { P.set(p.attributes.position.array, o * 3); Nn.set(p.attributes.normal.array, o * 3); o += p.attributes.position.count; }
  merged.setAttribute('position', new THREE.BufferAttribute(P, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  return merged;
}

function fishMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.35, side: THREE.DoubleSide });
  patch(mat, {
    key: 'fish', snow: 0,
    uniforms: { uFlap: { value: 1 } },
    vertexHead: 'uniform float uFlap; varying float vFishY;',
    fragHead: 'varying float vFishY;',
    hooks: {
      vertex: /* glsl */ `
        vFishY = position.y;
        float fid = float(gl_InstanceID);
        float wag = sin(uTime * (14.0 + mod(fid, 3.0) * 3.0) + fid * 1.7) * uFlap;
        transformed.x += wag * 0.55 * pow(max(-transformed.z, 0.0) / 0.2, 1.6) * 0.12;`,
      map: /* glsl */ `
        // dark back, silver-bronze flanks, pale belly (the instance colour tints the flank)
        diffuseColor.rgb = mix(vec3(0.95, 0.93, 0.86), vec3(0.7), smoothstep(-0.05, 0.0, vFishY));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.12), smoothstep(0.02, 0.06, vFishY));`,
    },
  });
  return mat;
}

export function createNet({ boat, way, emit, scene, life }) {
  const gaits = () => !!life?.gaits?.cast;
  const NG = netGeometry();
  const mat = netMaterial();
  const mesh = new THREE.Mesh(NG.g, mat);
  mesh.name = 'castNet';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  // drawn with nothing while the net is stowed, so its program is built behind the loader with the rest
  NG.g.setDrawRange(0, 0);
  scene.add(mesh);
  const FISH_N = 16;
  const fishMat = fishMaterial();
  const fish = new THREE.InstancedMesh(fishGeometry(), fishMat, FISH_N);
  fish.name = 'fish';
  fish.frustumCulled = false;
  fish.count = 0;
  fish.castShadow = false;
  fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = [new THREE.Color(0.55, 0.5, 0.36), new THREE.Color(0.7, 0.68, 0.62), new THREE.Color(0.62, 0.42, 0.2)];
  for (let i = 0; i < FISH_N; i++) fish.setColorAt(i, colors[i % 3]);
  scene.add(fish);
  // water thrown up where the leads hit, and running off the bag as it comes up
  const DROP_N = 80;
  const dropGeo = new THREE.SphereGeometry(1, 6, 4);
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xd8e2e4, roughness: 0.08, metalness: 0 });
  patch(dropMat, { key: 'netdrop', snow: 0 });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, DROP_N);
  drops.name = 'netDrops';
  drops.frustumCulled = false;
  drops.count = 0;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(drops);
  const dl = [];
  function drop(x, y, z, vx, vy, vz, size) {
    if (dl.length >= DROP_N) dl.shift();
    dl.push({ x, y, z, vx, vy, vz, size });
  }

  // shoals: where fish gather, drifting slowly about their spot; fished out, they come back over a few minutes
  const R = seeded(90210);
  const shoals = [];
  const tmp = { x: 0, z: 0, tx: 1, tz: 0 };
  for (const c of CANALS) {
    const n = c.id === 'main' ? 5 : 2;
    for (let k = 0; k < n; k++) {
      const s = 30 + R() * (c.length - 60);
      const p = sampleLine(c, s, (R() - 0.5) * c.hw * 0.8, tmp);
      if (Math.abs(p.x) > 170 || Math.abs(p.z) > 170 || way.free(p.x, p.z) < 2) continue;
      shoals.push({ x0: p.x, z0: p.z, x: p.x, z: p.z, k: 1, ph: R() * 10, jump: 2 + R() * 6, r: 2.6 });
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = R() * Math.PI * 2, rr = 0.25 + R() * 0.45;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * rr, z = LAKE.z + Math.sin(a) * LAKE.rz * rr;
    if (way.free(x, z) > 3) shoals.push({ x0: x, z0: z, x, z, k: 1, ph: R() * 10, jump: 2 + R() * 6, r: 3.2 });
  }
  const jumpers = [];

  const st = { state: 'idle', phase: 0, t: 0, quality: null, fish: 0, side: 1, R: 0, cx: 0, cz: 0, hx: 0, hy: 0, hz: 0 };
  const api = {
    get state() { return st.state; },
    get phase() { return st.phase; },
    sweet: SWEET,
    ready: false,
    shoals,
    cast() {
      if (st.state !== 'idle' || !api.ready) return false;
      st.state = 'windup'; st.t = 0; st.phase = 0; st.auto = false;
      emit('net', { state: 'windup' });
      return true;
    },
    land() {
      if (st.state !== 'windup' || st.auto) return false;
      // a tap, not a hold: he swings it once and lets go near the top himself, a fair cast (timing the release
      // yourself is what fills the net)
      if (st.t < 0.3 && st.phase < SWEET[0]) { st.auto = true; return true; }
      const p = st.phase;
      const d = p < SWEET[0] ? SWEET[0] - p : p > SWEET[1] ? p - SWEET[1] : 0;
      return release(d === 0 ? 'fine' : d < 0.12 ? 'good' : 'miss');
    },
    abort() { if (st.state !== 'idle') { st.state = 'idle'; NG.g.setDrawRange(0, 0); fish.count = 0; emit('net', { state: 'idle' }); } },
    // water slapped up off the hull where it knocks (k 0..1)
    splash(x, z, k = 1) {
      const n = Math.round(6 + 22 * k);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, out = 0.3 + Math.random() * 0.8;
        drop(x + Math.cos(a) * 0.2, 0.03, z + Math.sin(a) * 0.2, Math.cos(a) * out, (0.8 + Math.random() * 1.6) * (0.5 + 0.5 * k), Math.sin(a) * out, 0.5 + Math.random() * 0.8);
      }
    },
    // a fish startled up out of the water near (x, z), where there is water enough
    leap(x, z) {
      if (jumpers.length > 2) return false;
      const a = Math.random() * Math.PI * 2, X = x + Math.cos(a) * 1.6, Z = z + Math.sin(a) * 1.6, L = 0.5 + Math.random() * 0.4;
      if (way.free(X, Z) < 0.8) return false;
      jumpers.push({ x: X, z: Z, dx: Math.sin(a) * L, dz: Math.cos(a) * L, yaw: a, h: 0.3 + Math.random() * 0.25, t: 0, T: 0.6 + Math.random() * 0.2, size: 0.9 + Math.random() * 0.4 });
      setRipple(X, Z, U.uTime.value, 0.3, 0.6);
      emit('fishjump', { x: X, z: Z });
      return true;
    },
    get busy() { return st.state !== 'idle'; },
    // where the bag is, hauled in and shown
    get bag() { return bagTop; },
  };
  function release(q) {
    st.quality = q;
    crowded = false;
    if (!aim()) { st.state = 'idle'; emit('net', { state: 'idle', why: 'bank' }); emit('prompt', crowded ? { id: 'net-boat', zh: '旁边有船，等它过去再撒', en: 'Another boat is in the way' } : { id: 'net-bank', zh: '这里太窄，撒不开网', en: 'Too narrow here to cast' }); return false; }
    st.state = 'flight'; st.t = 0;
    emit('net', { state: 'flight', quality: st.quality });
    return true;
  }

  // where the net will land: out to the side he faces, forward of him, wherever the water is wide enough for it
  let crowded = false; // water enough, but another hull on it
  function aim() {
    const s = boat.s;
    const fx = Math.sin(s.h), fz = Math.cos(s.h), ex = fz, ez = -fx;
    const mx = s.x - fx * 1.8 + ex * -0.3, mz = s.z - fz * 1.8 + ez * -0.3;
    for (const [side, reach, shrink] of [[1, 4.6, 1], [-1, 4.6, 1], [1, 3.6, 0.8], [-1, 3.6, 0.8], [1, 3.0, 0.62], [-1, 3.0, 0.62]]) {
      const Rq = RADIUS[st.quality] * shrink;
      const cx = mx + ex * side * reach + fx * 1.6, cz = mz + ez * side * reach + fz * 1.6;
      let ok = way.free(cx, cz) > 0.3;
      for (let i = 0; i < 8 && ok; i++) { const a = (i / 8) * Math.PI * 2; if (way.free(cx + Math.cos(a) * Rq, cz + Math.sin(a) * Rq) < 0.15) ok = false; }
      if (!ok) continue;
      if (boat.hullDist(cx, cz) < Rq + 0.3) continue;
      if (boat.othersDist(cx, cz) < Rq + 0.2) { crowded = true; continue; }
      st.side = side; st.R = Rq; st.cx = cx; st.cz = cz;
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- the net's shape
  const P = NG.g.attributes.position.array;
  const _v = new THREE.Vector3();
  const hand = new THREE.Vector3(), centre = new THREE.Vector3(), bagTop = new THREE.Vector3();
  let spin = 0;
  // each ring u at angle a: into _v
  function shape(u, a, out) {
    const s = st.state, t = st.t;
    const ca = Math.cos(a + spin), sa = Math.sin(a + spin);
    if (s === 'windup' || (s === 'flight' && t < 0.18)) {
      // bundled over the forearm, hanging from the hand
      const sw = s === 'windup' ? st.phase : 1;
      const rb = 0.03 + 0.1 * u * u;
      out.set(hand.x + ca * rb - st.ex * 0.5 * sw * u, hand.y - u * 0.8, hand.z + sa * rb - st.ez * 0.5 * sw * u);
      return out;
    }
    if (s === 'flight') {
      const k = smooth(0.18, T_FLY * 0.8, t), r = st.R * (0.15 + 0.85 * k) * u;
      const sag = 0.45 * u * u * (1 - 0.5 * k) + 0.05 * Math.sin(a * 5 + t * 18) * u * (1 - k);
      out.set(centre.x + ca * r, centre.y - sag, centre.z + sa * r);
      return out;
    }
    if (s === 'sink') {
      const k = smooth(0, T_SINK, t), r = st.R * (1 - 0.07 * k) * u;
      // the leads take the rim down first; the crown, held on the line, follows just under the surface
      out.set(centre.x + ca * r, -0.04 - 0.22 * k - Math.pow(u, 1.6) * 0.95 * k - 0.05 * u * Math.sin(a * 7 + t), centre.z + sa * r);
      return out;
    }
    // haul and show: the lead rim drawn together under the water into a bag, the bag up the line to the boat's side
    const c = s === 'haul' ? smooth(0, T_HAUL * 0.45, t) : 1;
    const rOpen = st.R * 0.93 * u, depthOpen = Math.pow(u, 1.6) * 1.05;
    const bagR = 0.26 * Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.6) * 0.92)) + 0.04;
    const bagD = u * 0.85;
    const r = rOpen + (bagR - rOpen) * c, d = depthOpen + (bagD - depthOpen) * c;
    out.set(bagTop.x + ca * r, bagTop.y - d, bagTop.z + sa * r);
    return out;
  }

  const _n = new THREE.Vector3();
  function writeNet() {
    for (let j = 0; j <= NR; j++) {
      const u = j / NR;
      for (let i = 0; i < NS; i++) {
        shape(Math.max(u, 0.02), (i / NS) * Math.PI * 2, _v);
        const o = (j * NS + i) * 3;
        P[o] = _v.x; P[o + 1] = _v.y; P[o + 2] = _v.z;
      }
    }
    // the leads, on the rim
    const rim = NR * NS;
    for (let k = 0; k < NS; k++) {
      const ro = (rim + k) * 3;
      for (let q = 0; q < NG.nb; q++) {
        const o = (NG.nNet + k * NG.nb + q) * 3;
        P[o] = P[ro] + NG.bead[q * 3] * 0.028; P[o + 1] = P[ro + 1] + NG.bead[q * 3 + 1] * 0.02 - 0.015; P[o + 2] = P[ro + 2] + NG.bead[q * 3 + 2] * 0.028;
      }
    }
    // the hand line from his hand to the crown of the net, sagging
    // bundled, the line is coiled in the hand
    const top = st.state === 'haul' || st.state === 'show' ? bagTop : st.state === 'sink' || (st.state === 'flight' && st.t >= 0.18) ? centre : hand;
    for (let j = 0; j <= NG.LINE_SEG; j++) {
      const t = j / NG.LINE_SEG;
      const sag = st.state === 'windup' ? 0 : Math.sin(Math.PI * t) * Math.min(0.6, hand.distanceTo(top) * 0.08);
      const x = hand.x + (top.x - hand.x) * t, y = hand.y + (top.y - hand.y) * t - sag, z = hand.z + (top.z - hand.z) * t;
      for (let q = 0; q < NG.LINE_SIDES; q++) {
        const a = (q / NG.LINE_SIDES) * Math.PI * 2;
        const o = (NG.l0 + j * NG.LINE_SIDES + q) * 3;
        P[o] = x + Math.cos(a) * 0.008; P[o + 1] = y + Math.sin(a) * 0.008; P[o + 2] = z;
      }
    }
    NG.g.attributes.position.needsUpdate = true;
    NG.g.computeVertexNormals();
  }

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
  const caught = [];
  function writeFish(dt) {
    let n = 0;
    if (st.state === 'show' || (st.state === 'haul' && st.t > T_HAUL * 0.55)) {
      for (const f of caught) {
        if (n >= 12) break;
        f.ph += dt * (6 + f.seed * 5);
        _e.set(Math.sin(f.ph) * 0.5, f.yaw + Math.sin(f.ph * 0.7) * 0.6, Math.PI / 2 + Math.sin(f.ph * 1.3) * 0.4);
        _q.setFromEuler(_e);
        _v.set(bagTop.x + f.x * 0.18, bagTop.y - 0.45 - f.y * 0.3, bagTop.z + f.z * 0.18);
        _m.compose(_v, _q, _s.setScalar(f.size));
        fish.setMatrixAt(n++, _m);
      }
    }
    for (const j of jumpers) {
      if (n >= FISH_N) break;
      const t = j.t / j.T;
      _v.set(j.x + j.dx * t, Math.sin(Math.PI * t) * j.h - 0.05, j.z + j.dz * t);
      _e.set(-Math.cos(Math.PI * t) * 1.1, j.yaw, 0);
      _q.setFromEuler(_e);
      _m.compose(_v, _q, _s.setScalar(j.size));
      fish.setMatrixAt(n++, _m);
    }
    fish.count = n;
    fish.instanceMatrix.needsUpdate = true;
  }

  let dripT = 0;
  const _dm = new THREE.Matrix4(), _dq = new THREE.Quaternion(), _ds = new THREE.Vector3(), _dp = new THREE.Vector3();
  function writeDrops(dt) {
    // the bag streams water for the first moments clear of the surface, then drips
    const bottom = bagTop.y - 0.85;
    if ((st.state === 'haul' || st.state === 'show') && bottom > 0.02) {
      const rate = st.state === 'haul' ? 40 : Math.max(0, 30 * (1 - st.t / 1.6));
      dripT += dt * rate;
      while (dripT > 1) {
        dripT -= 1;
        const a = Math.random() * Math.PI * 2, r = Math.random() * 0.2;
        drop(bagTop.x + Math.cos(a) * r, bottom + Math.random() * 0.4, bagTop.z + Math.sin(a) * r, 0, -0.2, 0, 0.5 + Math.random() * 0.6);
      }
    }
    let n = 0;
    for (let i = dl.length - 1; i >= 0; i--) {
      const d = dl[i];
      d.vy -= 9.8 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < -0.02) { dl.splice(i, 1); continue; }
      // a falling drop is drawn out along its fall
      const sp = Math.abs(d.vy);
      _dp.set(d.x, d.y, d.z);
      _ds.set(0.011 * d.size, (0.011 + Math.min(0.05, sp * 0.008)) * d.size, 0.011 * d.size);
      _dm.compose(_dp, _dq, _ds);
      drops.setMatrixAt(n++, _dm);
    }
    drops.count = n;
    drops.instanceMatrix.needsUpdate = true;
  }

  let promptOn = false;
  function update(dt, active) {
    const s = boat.s;
    const fx = Math.sin(s.h), fz = Math.cos(s.h);
    st.ex = fz; st.ez = -fx;
    // under way too: his hands leave the scull for the net and the boat glides on while he casts
    api.ready = active && st.state === 'idle';
    // his hands, out on the side he casts to
    const side = st.state === 'idle' || st.state === 'windup' ? 1 : st.side;
    hand.set(s.x - fx * 1.8 + st.ex * (-0.3 + side * 0.45), 1.55, s.z - fz * 1.8 + st.ez * (-0.3 + side * 0.45));

    // shoals drift, recover, and show themselves near the boat
    for (const sh of shoals) {
      sh.ph += dt * 0.05;
      sh.x = sh.x0 + Math.sin(sh.ph) * 3; sh.z = sh.z0 + Math.cos(sh.ph * 0.8) * 3;
      sh.k = Math.min(1, sh.k + dt * 0.006);
      sh.jump -= dt;
      const near = Math.hypot(sh.x - s.x, sh.z - s.z) < 45;
      if (sh.jump <= 0) {
        sh.jump = (2.5 + Math.random() * 5) / Math.max(0.2, sh.k);
        if (near && sh.k > 0.25 && jumpers.length < 3) {
          const a = Math.random() * Math.PI * 2, rr = Math.random() * sh.r;
          const x = sh.x + Math.cos(a) * rr, z = sh.z + Math.sin(a) * rr;
          if (way.free(x, z) > 0.6) {
            const yaw = Math.random() * Math.PI * 2, L = 0.5 + Math.random() * 0.5;
            jumpers.push({ x, z, dx: Math.sin(yaw) * L, dz: Math.cos(yaw) * L, yaw, h: 0.25 + Math.random() * 0.25, t: 0, T: 0.55 + Math.random() * 0.2, size: 0.8 + Math.random() * 0.4 });
            setRipple(x, z, U.uTime.value, 0.3, 0.6);
            emit('fishjump', { x, z });
          }
        }
      }
    }
    for (let i = jumpers.length - 1; i >= 0; i--) {
      const j = jumpers[i];
      j.t += dt;
      if (j.t >= j.T) { setRipple(j.x + j.dx, j.z + j.dz, U.uTime.value, 0.25, 0.5); jumpers.splice(i, 1); }
    }
    // a shoal ahead: say so, once, while it is in reach
    let nearShoal = null;
    if (active && st.state === 'idle') for (const sh of shoals) if (sh.k > 0.3 && Math.hypot(sh.x - s.x, sh.z - s.z) < 7.5) { nearShoal = sh; break; }
    if (!!nearShoal !== promptOn) {
      promptOn = !!nearShoal;
      emit('prompt', promptOn ? { id: 'shoal', zh: '鱼群在前 · 按住 F 撒网', en: 'Fish ahead · hold F to cast', key: 'F' } : null);
    }

    if (st.state !== 'idle') {
      st.t += dt;
      if (st.state === 'windup') {
        st.phase = 0.5 - 0.5 * Math.cos((st.t / SWING_T) * Math.PI * 2);
        spin = 0;
        if (st.auto && st.phase >= SWEET[0] + 0.04) release('good');
      } else if (st.state === 'flight') {
        const k = Math.min(1, st.t / T_FLY);
        const lift = 4 * k * (1 - k) * 2.0;
        centre.set(hand.x + (st.cx - hand.x) * k, hand.y + (0.05 - hand.y) * k + lift, hand.z + (st.cz - hand.z) * k);
        spin += dt * 3.2 * (1 - k);
        if (st.t >= T_FLY) {
          st.state = 'sink'; st.t = 0;
          centre.set(st.cx, 0.02, st.cz);
          setRipple(st.cx, st.cz, U.uTime.value, st.R, 1);
          for (let i = 0; i < 44; i++) {
            const a = (i / 44) * Math.PI * 2 + Math.random() * 0.1, out = 0.2 + Math.random() * 0.6, up = 0.9 + Math.random() * 1.4;
            drop(st.cx + Math.cos(a) * st.R, 0.02, st.cz + Math.sin(a) * st.R, Math.cos(a) * out, up, Math.sin(a) * out, 0.6 + Math.random() * 0.8);
          }
          emit('net', { state: 'sink' });
        }
      } else if (st.state === 'sink') {
        if (st.t >= T_SINK) {
          st.state = 'haul'; st.t = 0;
          // what it closed on: shoals under the circle, and how cleanly it opened
          let dens = 0;
          for (const sh of shoals) { const d = Math.hypot(sh.x - st.cx, sh.z - st.cz); const w = Math.exp(-Math.pow(d / (st.R + 1.4), 2)); dens += sh.k * w; sh.k = Math.max(0, sh.k - 0.55 * w); }
          const base = st.quality === 'fine' ? 7 : st.quality === 'good' ? 3.5 : 0.8;
          st.fish = Math.max(0, Math.round(base * (0.25 + 1.5 * Math.min(1, dens)) + (Math.random() - 0.5) * 1.5));
          if (st.quality === 'miss') st.fish = Math.min(st.fish, 1);
          caught.length = 0;
          for (let i = 0; i < st.fish; i++) caught.push({ x: (Math.random() - 0.5) * 1.6, y: Math.random(), z: (Math.random() - 0.5) * 1.6, yaw: Math.random() * 6.3, ph: Math.random() * 6, seed: Math.random(), size: 0.75 + Math.random() * 0.5 });
          emit('net', { state: 'haul' });
        }
      } else if (st.state === 'haul') {
        const k = smooth(T_HAUL * 0.3, T_HAUL, st.t);
        // the bag comes up the line to the boat's side, clear of the water
        const sx = s.x - fx * 1.0 + st.ex * st.side * 1.35, sz = s.z - fz * 1.0 + st.ez * st.side * 1.35;
        const wasUnder = bagTop.y < 0.15;
        bagTop.set(st.cx + (sx - st.cx) * k, 0.02 + (1.45 - 0.02) * smooth(T_HAUL * 0.55, T_HAUL, st.t), st.cz + (sz - st.cz) * k);
        if (wasUnder && bagTop.y - 0.85 > -0.05) setRipple(bagTop.x, bagTop.z, U.uTime.value, 0.5, 0.8);
        if (st.t >= T_HAUL) {
          st.state = 'show'; st.t = 0;
          const goods = { rice: st.fish * RICE_PER_FISH };
          api.result = { quality: st.quality, fish: st.fish, goods };
          emit('net', { state: 'result', quality: st.quality, fish: st.fish, goods });
        }
      } else if (st.state === 'show') {
        // into the boat
        const k = smooth(T_SHOW * 0.6, T_SHOW, st.t);
        bagTop.x += (s.x - fx * 0.2 - bagTop.x) * k * dt * 4; bagTop.z += (s.z - fz * 0.2 - bagTop.z) * k * dt * 4;
        if (st.t >= T_SHOW) { st.state = 'idle'; st.t = 0; caught.length = 0; emit('net', { state: 'idle' }); }
      }
      if (st.state === 'sink') centre.set(st.cx, 0.02, st.cz);
      if (st.state === 'haul' && st.t < dt * 1.5) bagTop.copy(centre);
    }
    const out = st.state !== 'idle';
    NG.g.setDrawRange(0, out ? Infinity : 0);
    if (out) {
      NET_U.uNetWet.value = st.state === 'windup' || st.state === 'flight' ? 0 : 1;
      NET_U.uNetBundle.value = st.state === 'windup' ? 1 : st.state === 'flight' ? 1 - smooth(0.1, 0.4, st.t) : 0;
      writeNet();
    }
    writeFish(dt);
    writeDrops(dt);
  }

  // the boatman's pose for the net: [gait, phase, side] (life.js gaits 18 cast and 19 haul, once it has them;
  // standing until then), or null to scull
  function pose() {
    if (!gaits()) return st.state === 'idle' ? null : [0, 0, st.state === 'windup' ? 1 : st.side];
    if (st.state === 'windup') return [18, 0.35 * st.phase, 1];
    if (st.state === 'flight') return [18, 0.35 + 0.65 * Math.min(1, st.t / (T_FLY * 0.9)), st.side];
    if (st.state === 'sink') return [18, 1, st.side];
    if (st.state === 'haul') return [19, st.t * 5.5, st.side];
    if (st.state === 'show') return [19, 0, st.side];
    return null;
  }

  return { api, update, pose, mesh, fish, st };
}
