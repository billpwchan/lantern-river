// The moment a lamp takes the light: a lick of flame climbing inside the silk, a few sparks thrown out over the eave
// that fall and die on the water, a breath of warm air; the thread of light that goes over from a boat's lantern or a
// river lantern to the eave it lights; and, once a lamp has burned a while on a warm night, the moths about it.
// All of it is one ring of quads flown in the vertex shader on the build clock: a lamp costs one write when it catches.
import * as THREE from 'three';
import { U } from './uniforms.js';
import { UNIFORMS_GLSL, NOISE, ATMOS } from './glsl.js';
import { LAYER_FX, LAYER_FXREFL } from './layers.js';
import { heightAt, nearestCanal } from '../land/site.js';
import { BU } from '../town/kit/state.js';

const CAP = 1400;
const DRAG = 1.5, FALL = 3.4; // a spark is mostly air: it slows at once and comes down gently
const FLAME = 0, SPARK = 1, GLINT = 2, PUFF = 3, BEAD = 4;

const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const put = (geo, mat, name) => {
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; m.layers.set(LAYER_FX); m.layers.enable(LAYER_FXREFL); m.renderOrder = 11; m.name = name; m.visible = false;
  return m;
};

function burstMesh() {
  const g = quad();
  const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const aA = mk('aA'), aV = mk('aV'), aL = mk('aL');
  for (let i = 0; i < CAP; i++) aA.array[i * 4 + 3] = -1e6;
  g.instanceCount = CAP;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uNow: BU.uBuildT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      uniform float uNow;
      attribute vec4 aA; // where from, and the second it starts
      attribute vec4 aV; // how fast (a bead: where to), and what it is
      attribute vec4 aL; // how long it lives, its size, its seed, a spark's floor or a bead's arch
      varying vec2 vQ; varying float vK; varying float vU; varying float vI; varying float vSeed; varying vec3 vWP;
      vec3 spark(float t){
        float e = (1.0 - exp(-${DRAG.toFixed(1)} * t)) / ${DRAG.toFixed(1)};
        return aA.xyz + vec3(aV.xz * e, (aV.y + ${(FALL / DRAG).toFixed(4)}) * e - ${(FALL / DRAG).toFixed(4)} * t).xzy;
      }
      vec3 bead(float u){ return mix(aA.xyz, aV.xyz, u) + vec3(0.0, aL.w * 4.0 * u * (1.0 - u), 0.0); }
      void main(){
        float t = uNow - aA.w, u = t / aL.x;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vQ = position.xy * 2.0; vK = aV.w; vU = u; vSeed = aL.z; vI = 0.0; vWP = aA.xyz;
        if (t < 0.0 || u >= 1.0) return;
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = aA.xyz, to = normalize(cameraPosition - p), wp;
        float d = distance(cameraPosition, p), px = d * 0.0011; // about a pixel, there
        if (aV.w < 0.5) {
          // (in front of the silk, so the lantern's own paper does not hide it)
          float s = aL.y;
          wp = p + to * 0.34 + cr * position.x * s + vec3(0.0, 1.0, 0.0) * (position.y + 0.12) * s * 1.7;
          vI = smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.45, 1.0, u));
        } else if (aV.w < 1.5) {
          p = spark(t);
          vec3 q = spark(max(t - 0.035, 0.0)), run = p - q;
          vec2 sd = vec2(dot(run, cr), dot(run, cu));
          float l = length(sd); sd = l > 1e-4 ? sd / l : vec2(0.0, 1.0);
          float w = max(aL.y, px * 0.9), h = w + l;
          vec2 c = vec2(sd.y, -sd.x) * position.x * w + sd * position.y * h;
          wp = mix(p, q, 0.5) + cr * c.x + cu * c.y;
          // bright off the wick, guttering red as it cools
          vI = (1.0 - 0.75 * u) * (0.75 + 0.25 * sin(t * 40.0 + aL.z * 30.0)) * (aL.y / w);
        } else if (aV.w < 2.5) {
          // where it touches the water: one small ring of light, gone in a blink
          float s = aL.y * (0.4 + 1.6 * u);
          wp = p + vec3(position.x, 0.0, position.y) * s + vec3(0.0, 0.012, 0.0);
          vI = (1.0 - u) * (1.0 - u);
        } else if (aV.w < 3.5) {
          float s = aL.y * (0.55 + 0.9 * sqrt(u));
          p += vec3(uWind.x, 0.0, uWind.y) * 0.25 * t + vec3(0.0, 0.5 * t, 0.0);
          wp = p + to * 0.4 + (cr * position.x + cu * position.y) * s;
          vI = smoothstep(0.0, 0.12, u) * pow(1.0 - u, 1.6);
        } else {
          // along the way over; each bead a little behind the last, and all of them drawn in at the lamp
          float k = clamp((t - aL.z) / (aL.x - 0.42), 0.0, 1.0);
          k = k * k * (3.0 - 2.0 * k);
          float tail = 1.0 - aL.z / 0.34;
          p = bead(k) + 0.05 * (1.0 - tail) * vec3(sin(aL.z * 90.0 + t * 7.0), cos(aL.z * 70.0 + t * 5.0), sin(aL.z * 50.0 - t * 6.0));
          float w = max(aL.y * (0.35 + 0.65 * tail), px);
          wp = p + to * 0.3 * k + (cr * position.x + cu * position.y) * w * 2.2;
          vI = step(aL.z, t) * (0.12 + 0.88 * tail * tail) * smoothstep(0.0, 0.1, k + 0.02) * (1.0 - smoothstep(0.97, 1.0, k) * (0.3 + 0.7 * u));
        }
        vWP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      ${NOISE}
      ${ATMOS}
      varying vec2 vQ; varying float vK; varying float vU; varying float vI; varying float vSeed; varying vec3 vWP;
      void main(){
        vec3 c;
        float r2 = dot(vQ, vQ);
        if (vK < 0.5) {
          // a wick taking: a blue-white point, a tongue that shoots up, wavers, and sits down to a steady flame
          float grow = smoothstep(0.0, 0.22, vU) * (1.0 - 0.45 * smoothstep(0.35, 0.8, vU));
          float y = (vQ.y * 0.5 + 0.42) / max(0.92 * grow, 0.05);
          float w = (lrNoise(vec2(vQ.x * 1.2 + vSeed * 17.0, vQ.y * 1.5 - vU * 9.0)) - 0.5) * 0.55 * smoothstep(0.1, 1.0, y);
          float r = 0.36 * pow(max(1.0 - y, 0.0), 0.7) * smoothstep(-0.14, 0.2, y);
          float q = abs(vQ.x + w) / max(r, 1e-3);
          float body = y > -0.14 && y < 1.0 ? smoothstep(1.0, 0.25, q) : 0.0;
          c = mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.8, 0.46), smoothstep(0.8, 0.05, q) * smoothstep(1.0, 0.15, y)) * body * 3.4;
          c += vec3(0.7, 0.8, 1.0) * exp(-r2 * 30.0) * 5.0 * (1.0 - smoothstep(0.0, 0.16, vU));
          c += vec3(1.0, 0.45, 0.15) * exp(-r2 * 3.2) * smoothstep(1.0, 0.7, sqrt(r2)) * 0.35;
        } else if (vK < 1.5) {
          c = mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.24, 0.05), smoothstep(0.1, 0.9, vU)) * smoothstep(1.0, 0.1, abs(vQ.x)) * smoothstep(1.0, 0.4, abs(vQ.y)) * 4.0;
        } else if (vK < 2.5) {
          float r = sqrt(r2);
          c = vec3(1.0, 0.5, 0.2) * (smoothstep(0.25, 0.0, abs(r - 0.7)) * 0.7 + exp(-r2 * 14.0) * (1.0 - vU));
        } else if (vK < 3.5) {
          float n = lrNoise(vQ * 1.6 + vSeed * 31.0 - vec2(0.0, uTime * 0.5)) * 0.65 + lrNoise(vQ * 3.7 - vSeed * 13.0) * 0.35;
          c = vec3(1.0, 0.5, 0.2) * pow(smoothstep(1.0, 0.0, sqrt(r2)), 1.5) * smoothstep(0.2, 0.75, n) * 0.16;
        } else {
          c = vec3(1.0, 0.66, 0.3) * (exp(-r2 * 16.0) * 5.0 + exp(-r2 * 4.0) * 0.45 * smoothstep(1.0, 0.6, sqrt(r2)));
        }
        vec3 v = vWP - cameraPosition; float d = length(v);
        gl_FragColor = vec4(c * vI * exp(-lrOptical(cameraPosition, v / max(d, 1e-4), d)), 1.0);
      }`,
  });
  return { mesh: put(g, mat, 'lampBurst'), aA, aV, aL };
}

const MOTH_LAMPS = 10, PER = 5;
function mothMesh() {
  const N = MOTH_LAMPS * PER, g = new THREE.InstancedBufferGeometry();
  // two wings hinged on the body: x out along the wing, y fore and aft
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, 1, 0.75, 0, 0.8, -0.45, 0, 0, -0.35, 0, 0, 0.5, 0, -1, 0.75, 0, -0.8, -0.45, 0, 0, -0.35, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aS = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { aS[i * 2] = (i * 0.618) % 1; aS[i * 2 + 1] = (i * 0.3247 + 0.13) % 1; }
  aP.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aP', aP); g.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 2));
  g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      attribute vec4 aP; attribute vec2 aS;
      varying float vA; varying vec3 vC;
      vec3 way(float t){
        // round and round, in and out: never the same circle twice, with a dart at the light now and then
        float a = t * (2.3 + 1.7 * aS.x) * (aS.y < 0.5 ? 1.0 : -1.0) + aS.x * 40.0;
        float r = 0.34 + 0.3 * aS.y + 0.2 * sin(t * 1.7 + aS.x * 31.0) - 0.24 * smoothstep(0.75, 1.0, sin(t * 0.9 + aS.y * 23.0));
        return vec3(cos(a) * r, 0.16 * sin(t * 2.9 + aS.y * 50.0) + 0.1 * sin(t * 5.3 + aS.x * 9.0), sin(a) * r);
      }
      void main(){
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vC = vec3(0.0);
        if (aP.w < 0.02) return;
        float far = 1.0 + (1.0 - aP.w) * 5.0;
        vec3 o = way(uTime) * vec3(far, 1.0 + (far - 1.0) * 0.4, far), n = way(uTime + 0.03) * vec3(far, 1.0, far);
        vec3 f = normalize(n - o + vec3(1e-5)), s = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, s);
        vec3 c = aP.xyz + o;
        float d = distance(cameraPosition, c), size = max(0.02 + 0.012 * aS.x, d * 0.0011);
        float flap = sin(uTime * 62.0 + aS.x * 90.0) * 1.05 + 0.25, sx = sign(position.x);
        vec3 w = c + (s * position.x * cos(flap) + up * abs(position.x) * sin(flap) + f * position.y) * size;
        vA = aP.w * smoothstep(60.0, 34.0, d) * uLampOn;
        // what it shows is the lamp's light on powdery wings: strong on the side toward it
        float l = 1.0 / (0.35 + dot(o, o) * 3.0);
        vC = mix(vec3(0.85, 0.66, 0.42), vec3(0.95, 0.85, 0.66), aS.y) * l * 1.3;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `precision highp float; varying float vA; varying vec3 vC; void main(){ gl_FragColor = vec4(vC, vA); }`,
  });
  return { mesh: put(g, mat, 'moths'), aP };
}

export function createLampFx() {
  const B = burstMesh(), M = mothMesh();
  const group = new THREE.Group();
  group.add(B.mesh, M.mesh);
  let head = 0, end = 0, lo = CAP, hi = -1;
  const R = Math.random;
  const add = (x, y, z, t0, vx, vy, vz, kind, life, size, seed, w) => {
    const i = head; head = (head + 1) % CAP;
    B.aA.setXYZW(i, x, y, z, t0); B.aV.setXYZW(i, vx, vy, vz, kind); B.aL.setXYZW(i, life, size, seed, w);
    lo = Math.min(lo, i); hi = Math.max(hi, i);
    end = Math.max(end, t0 + life);
  };
  // the second a spark thrown from height y reaches height f
  const lands = (y, vy, f) => {
    let t = 0.8;
    for (let k = 0; k < 7; k++) {
      const e = Math.exp(-DRAG * t), h = y + ((vy + FALL / DRAG) * (1 - e)) / DRAG - (FALL / DRAG) * t - f, v = (vy + FALL / DRAG) * e - FALL / DRAG;
      t = Math.max(0.05, t - h / Math.min(v, -0.3));
    }
    return t;
  };
  const hit = { d: 0 };
  const spark = (x, y, z, t0, vx, vy, vz, size, last = 1) => {
    const at = (t) => { const e = (1 - Math.exp(-DRAG * t)) / DRAG; return [x + vx * e, z + vz * e]; };
    // down on the paving, or past the bank's edge on the water
    let t = lands(y, vy, 1.24), p = at(t);
    const c = nearestCanal(p[0], p[1], hit).canal;
    const wet = c && hit.d < c.hw;
    if (wet) { t = lands(y, vy, 0.02); p = at(t); } else { const g = heightAt(p[0], p[1]); if (g > 1.3) t = lands(y, vy, g + 0.04); }
    // most burn out in the air
    const life = (0.55 + R() * 1.5) * last;
    if (life < t) add(x, y, z, t0, vx, vy, vz, SPARK, life, size, R(), 0);
    else { add(x, y, z, t0, vx, vy, vz, SPARK, t, size, R(), 0); if (wet) add(p[0], 0.02, p[1], t0 + t, 0, 0, 0, GLINT, 0.4, 0.1 + R() * 0.08, R(), 0); }
  };
  // where a site's lamps look: out over their lane, toward the water
  const outOf = (e) => {
    const r = e.site?.rec;
    if (r && r.type !== 'bridge') return [Math.sin(r.yaw), Math.cos(r.yaw)];
    const a = R() * 6.283;
    return [Math.cos(a), Math.sin(a)];
  };
  const api = {
    group,
    // e: flame's 'catch' { x, y, z, lamps, by: 'hand' | 'chain' | 'boat', site, k }
    lamp(e) {
      const t = BU.uBuildT.value, own = e.by === 'hand' ? 1 : e.by === 'boat' ? 0.75 : 0.4;
      const node = e.site?.nodes?.find((n) => n.x === e.x && n.z === e.z && n.y === e.y);
      const L = node?.lamps?.length ? node.lamps : [{ pos: e }];
      const [fx, fz] = outOf(e);
      L.forEach((q, i) => {
        if (i > 3) return;
        const p = q.pos, dt = i * 0.05;
        add(p.x, p.y, p.z, t + dt, 0, 0, 0, FLAME, 0.95 + R() * 0.25, 0.34 + 0.2 * own, R(), 0);
        if (i === 0 || own > 0.5) add(p.x, p.y + 0.1, p.z, t + dt, 0, 0, 0, PUFF, 1.7, 1.1 + 1.0 * own, R(), 0);
      });
      const n = Math.round(3 + 15 * own * own);
      for (let i = 0; i < n; i++) {
        const p = L[i % Math.min(L.length, 4)].pos, a = (R() - 0.5) * 2.2, v = 0.5 + R() * (1.4 + 3.4 * own);
        const c = Math.cos(a), s = Math.sin(a);
        spark(p.x + (R() - 0.5) * 0.2, p.y + 0.12, p.z + (R() - 0.5) * 0.2, t + 0.04 + R() * 0.16, (fx * c - fz * s) * v, 0.5 + R() * 1.9, (fz * c + fx * s) * v, 0.019 + R() * 0.016, 0.8 + 0.7 * own);
      }
    },
    // the wind takes one: the coal torn off the wick, and a last breath of its warmth
    out(e) {
      const t = BU.uBuildT.value;
      for (let i = 0; i < 5; i++) spark(e.x + (R() - 0.5) * 0.2, e.y, e.z + (R() - 0.5) * 0.2, t + R() * 0.1, U.uWind.value.x * (2.5 + R() * 3), 0.2 + R() * 0.8, U.uWind.value.y * (2.5 + R() * 3), 0.015 + R() * 0.012, 0.7);
      add(e.x, e.y + 0.1, e.z, t, 0, 0, 0, PUFF, 1.1, 0.8, R(), 0);
    },
    // a thread of light over from a to b (each { x, y, z }), starting now, there in T seconds
    thread(a, b, T = 0.8) {
      const t = BU.uBuildT.value, d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), arch = 0.35 + d * 0.1;
      for (let i = 0; i < 34; i++) add(a.x, a.y, a.z, t, b.x, b.y, b.z, BEAD, T + 0.42, 0.075, (i / 34) * 0.34, arch);
      // what it sheds on the way
      for (let i = 0; i < 9; i++) {
        const k = 0.12 + 0.8 * R(), u = k * k * (3 - 2 * k), v = 0.35;
        spark(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + arch * 4 * u * (1 - u), a.z + (b.z - a.z) * u, t + k * T, (b.x - a.x) * 0.08 + (R() - 0.5) * v, 0.1 + R() * 0.4, (b.z - a.z) * 0.08 + (R() - 0.5) * v, 0.016 + R() * 0.012);
      }
    },
    useTown(t) { town = t; },
    update(env, target, dist) {
      const t = BU.uBuildT.value;
      B.mesh.visible = t < end;
      if (hi >= 0) {
        for (const a of [B.aA, B.aV, B.aL]) { a.clearUpdateRanges(); a.addUpdateRange(lo * 4, (hi - lo + 1) * 4); a.needsUpdate = true; }
        lo = CAP; hi = -1;
      }
      moths(env, target, t);
    },
  };
  let town = null, pick = 0, lastT = 0;
  const slots = Array.from({ length: MOTH_LAMPS }, () => ({ e: null, k: 0, want: false }));
  // the lamps nearest the eye's point that have burned long enough for word to have got round
  function moths(env, target, t) {
    const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    const on = env.lampOn > 0.5 && U.uSeason.value.w < 0.4 && U.uRain.value < 0.2 && town;
    if ((pick -= dt) < 0) {
      pick = 1.5;
      const near = !on ? [] : town.lamps.filter((e) => e.kind !== 'window' && !e.hide && e.pos.y > 2 && t - (e.wake ?? 0) > 40 && t - (e.wake ?? 0) > 0 && Math.hypot(e.pos.x - target.x, e.pos.z - target.z) < 26)
        .sort((a, b) => Math.hypot(a.pos.x - target.x, a.pos.z - target.z) - Math.hypot(b.pos.x - target.x, b.pos.z - target.z)).filter((_, i) => i % 2 === 0).slice(0, MOTH_LAMPS);
      for (const s of slots) s.want = !!s.e && near.includes(s.e);
      for (const e of near) if (!slots.some((s) => s.e === e)) { const s = slots.find((q) => !q.e); if (s) { s.e = e; s.k = 0; s.want = true; } }
    }
    let any = false;
    slots.forEach((s, i) => {
      if (s.e) { s.k = Math.max(0, Math.min(1, s.k + (s.want && on ? dt / 6 : -dt / 2))); if (s.k === 0 && !s.want) s.e = null; }
      if (s.k > 0) any = true;
      const p = s.e?.pos;
      for (let k = 0; k < PER; k++) M.aP.setXYZW(i * PER + k, p?.x ?? 0, p?.y ?? 0, p?.z ?? 0, k < 2 + (i * 7) % 4 ? s.k : 0);
    });
    M.mesh.visible = any;
    if (any) M.aP.needsUpdate = true;
  }
  return api;
}
