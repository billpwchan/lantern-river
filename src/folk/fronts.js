// What a house front does when its people are home, and what it does when they are not. A dark house keeps its shop
// boards (排门板) up and its door shut; a lit one takes them down, opens its door to whoever comes along the lane, and
// shows the shadow of somebody behind the paper of a window. The houses themselves are built by src/town/house.js;
// this reads where their doors, open bays and paper are from the parts it lays out, and adds only what moves.
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { patch } from '../engine/patch.js';
import { UNIFORMS_GLSL, NOISE, ATMOS } from '../engine/glsl.js';
import { LAYER_FX, LAYER_FXREFL } from '../engine/layers.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ where things are on a front (the house's own frame)
const cache = new WeakMap();
// { hp floor over the plinth, zF the wall's face, zP the plinth's edge, door { x, w, y0, h, z }, bays [{ x0, x1, y0, y1 }]
//   the open shop bays, paper [{ x, y, w, h, z }] the casements with a lit room behind them, best first }
export function frontOf(rec) {
  let F = cache.get(rec.parts);
  if (F) return F;
  const S = rec.parts?.shopOpen, P = rec.parts?.parts;
  if (!S || !P || rec.type !== 'house') return null;
  const hp = S.hp, zF = S.zF;
  F = { hp, zF, zP: zF + 0.2, door: null, bays: [], paper: [], top: 2.2 };
  const leaves = [], dado = [];
  for (const p of P) {
    const e = p.m.elements;
    if (p.pool === 'granite') {
      const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
      if (e[13] + sy / 2 > hp - 0.12 && e[13] + sy / 2 < hp + 0.08 && e[14] > 0) F.zP = Math.max(F.zP, e[14] + sz / 2);
      // the lintel of a stone door
      if (Math.abs(sy - 0.26) < 0.01 && e[14] > 0 && Math.abs(e[14] - zF) < 0.12 && e[13] > hp + 2 && sx > 1.4 && sx < 2.1) {
        F.door = { x: e[12], w: sx - 0.48 - 0.06, y0: hp + 0.14, h: e[13] - 0.13 - hp - 0.14, z: zF - 0.2 };
      }
    } else if (p.pool === 'lattice' && e[8] * 1 + e[10] > 0.95 && e[14] > zF - 0.4) {
      leaves.push({ x: e[12], y: e[13], z: e[14], w: Math.hypot(e[0], e[1], e[2]), h: Math.hypot(e[4], e[5], e[6]), lit: p.v[1] % 1 });
    } else if (p.pool === 'wood') {
      const sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
      if (Math.abs(sy - 0.82) < 0.02 && Math.abs(sz - 0.05) < 0.01 && Math.abs(e[14] - (zF - 0.065)) < 0.02) dado.push(e[12]);
    }
  }
  for (const [x0, x1, y1] of S.bays) F.bays.push({ x0, x1, y0: hp + 0.13, y1 });
  // paper: casement leaves side by side, taken together; only behind them is there a room with a lamp
  leaves.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const l of leaves) {
    if (l.h < 0.75 || l.lit < 0.05) continue;
    const g = F.paper.find((q) => Math.abs(q.y - l.y) < 0.05 && Math.abs(q.h - l.h) < 0.05 && l.x - l.w / 2 - q.x1 < 0.08 && l.x > q.x0 && Math.abs(q.z - l.z) < 0.1);
    if (g) g.x1 = l.x + l.w / 2;
    else F.paper.push({ x0: l.x - l.w / 2, x1: l.x + l.w / 2, y: l.y, h: l.h, z: l.z });
  }
  for (const g of F.paper) { g.x = (g.x0 + g.x1) / 2; g.w = g.x1 - g.x0; }
  F.paper = F.paper.filter((g) => g.w > 0.7);
  if (!F.door) {
    const sp = rec.spec, xs = [];
    for (let i = 0; i < sp.bays; i++) xs.push((i + 0.5 - sp.bays / 2) * sp.bayW);
    if (sp.shop) {
      // people go in beside the counter, at the end of an open bay where the boards stand
      const b = F.bays[0], bays = xs.map((x) => [x - sp.bayW / 2 + 0.2, x + sp.bayW / 2 - 0.2]);
      const y = b ?? { x0: xs[0] - 1, x1: xs[0] + 1, y1: hp + 2.4, y0: hp + 0.13 }, mid = (y.x0 + y.x1) / 2;
      const own = bays.reduce((a, c) => (Math.abs((c[0] + c[1]) / 2 - mid) < Math.abs((a[0] + a[1]) / 2 - mid) ? c : a), bays[0]);
      const left = y.x0 - own[0] > own[1] - y.x1, w = Math.max(0.78, left ? y.x0 - own[0] : own[1] - y.x1);
      F.door = { x: left ? Math.max(own[0], y.x0 - w) + w / 2 : Math.min(own[1], y.x1 + w) - w / 2, w, y0: y.y0, h: y.y1 - y.y0, z: zF };
    } else {
      // the timber bay without a dado is the one with the door leaves
      const x = xs.find((q) => !dado.some((d) => Math.abs(d - q) < 0.4)) ?? xs[Math.floor(sp.bays / 2)];
      const g = F.paper.find((q) => Math.abs(q.x - x) < 0.5 && q.y < hp + 1.6);
      F.door = { x, w: 1.1, y0: hp + 0.13, h: g ? g.h : 2.0, z: zF };
      F.paper = F.paper.filter((q) => q !== g);
    }
  }
  // the best paper to stand behind: near the ground, wide, seen under no eave
  F.paper.sort((a, b) => (a.y + (a.w < 1 ? 1 : 0)) - (b.y + (b.w < 1 ? 1 : 0)));
  cache.set(rec.parts, F);
  return F;
}
export const toWorld = (rec, lx, lz, out = [0, 0]) => { const c = Math.cos(rec.yaw), s = Math.sin(rec.yaw); out[0] = rec.x + lx * c + lz * s; out[1] = rec.z - lx * s + lz * c; return out; };

// ------------------------------------------------------------------ what moves on a front
const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  return g;
};
const FX_HEAD = /* glsl */ `
  precision highp float;
  ${UNIFORMS_GLSL}
  ${NOISE}
  ${ATMOS}
`;
const DOOR_CAP = 32, SHADE_CAP = 48, BOARD_CAP = 900;

// an open doorway: the warm room behind it, seen between two leaves swung in, and whoever has just gone in still a dark
// shape against it. It stands a hand in front of the shut door the house was built with, so a body walking through is
// taken by it from the front edge on
function doorways() {
  const g = quad();
  const aM = new THREE.InstancedBufferAttribute(new Float32Array(DOOR_CAP * 4), 4); // foot x, y, z, yaw
  const aD = new THREE.InstancedBufferAttribute(new Float32Array(DOOR_CAP * 4), 4); // width, height, open, seed
  const aF = new THREE.InstancedBufferAttribute(new Float32Array(DOOR_CAP * 4), 4); // the one gone in: x, how far in (1 none), height, -
  for (const a of [aM, aD, aF]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aM', aM); g.setAttribute('aD', aD); g.setAttribute('aF', aF);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      ${FX_HEAD}
      attribute vec4 aM, aD, aF;
      varying vec2 vP; varying vec4 vD, vF; varying vec3 vWP, vRay;
      void main(){
        float c = cos(aM.w), s = sin(aM.w), x = position.x * aD.x;
        vec3 wp = aM.xyz + vec3(x * c, position.y * aD.y, -x * s), v = wp - cameraPosition;
        vP = vec2(x, position.y * aD.y); vD = aD; vF = aF; vWP = wp;
        vRay = vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${FX_HEAD}
      varying vec2 vP; varying vec4 vD, vF; varying vec3 vWP, vRay;
      float box(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return smoothstep(0.012, -0.012, max(d.x, d.y)); }
      void main(){
        float hw = 0.5 * vD.x * vD.z;
        float e = fwidth(vP.x) + 0.004;
        float a = smoothstep(hw + e, hw - e, abs(vP.x));
        if (a < 0.01) discard;
        // the hall behind (堂屋), found by following the eye's own line in: so it lies deep behind the sill and slides
        // past it as the eye goes by. x along the front from the door's middle, z inward from it
        vec3 o = vec3(vP, 0.0), d = normalize(vRay);
        d.z = min(d.z, -0.05);
        // (never quite straight in, and on its own side: the wrong sign put the wall behind the eye, and its light at infinity)
        if (abs(d.x) < 1e-3) d.x = d.x < 0.0 ? -1e-3 : 1e-3;
        const float DEEP = 3.4, HIGH = 2.95, SIDE = 1.75;
        float tb = -DEEP / d.z, tf = d.y < 0.0 ? -o.y / d.y : 1e3, tc = d.y > 0.0 ? (HIGH - o.y) / d.y : 1e3, ts = (sign(d.x) * SIDE - o.x) / d.x;
        float t = min(min(tb, tf), min(tc, ts));
        vec3 p = o + d * t, n, al;
        vec3 lamp = vec3(vD.w < 0.5 ? 0.55 : -0.5, 1.82, -1.9);
        if (t == tf) { n = vec3(0.0, 1.0, 0.0); vec2 q = p.xz * 2.6; al = vec3(0.3, 0.26, 0.22) * (0.8 + 0.4 * lrNoise(floor(q + vec2(floor(q.y) * 0.5, 0.0)) * 3.7)); }
        else if (t == tc) { n = vec3(0.0, -1.0, 0.0); al = vec3(0.12, 0.075, 0.045); }
        else if (t == ts) { n = vec3(-sign(d.x), 0.0, 0.0); al = mix(vec3(0.17, 0.1, 0.055), vec3(0.62, 0.57, 0.48), smoothstep(1.0, 1.03, p.y)); }
        else {
          // the back wall: a scroll between its couplets over the long table, a pair of jars on it
          n = vec3(0.0, 0.0, 1.0);
          al = vec3(0.6, 0.54, 0.44);
          al = mix(al, vec3(0.86, 0.8, 0.66), box(p.xy, vec2(0.0, 1.78), vec2(0.34, 0.58)));
          al = mix(al, vec3(0.2, 0.2, 0.19), box(p.xy, vec2(0.04, 1.66), vec2(0.2, 0.34)) * smoothstep(0.42, 0.66, lrNoise(p.xy * vec2(6.0, 9.0) + vD.w * 30.0)) * 0.75);
          al = mix(al, vec3(0.6, 0.07, 0.04), box(p.xy, vec2(0.58, 1.78), vec2(0.09, 0.52)) + box(p.xy, vec2(-0.58, 1.78), vec2(0.09, 0.52)));
          al = mix(al, vec3(0.075, 0.035, 0.02), min(1.0, box(p.xy, vec2(0.0, 0.93), vec2(1.15, 0.05)) + box(p.xy, vec2(0.98, 0.45), vec2(0.05, 0.46)) + box(p.xy, vec2(-0.98, 0.45), vec2(0.05, 0.46)) + box(p.xy, vec2(0.0, 0.8), vec2(1.0, 0.045))));
          al = mix(al, vec3(0.16, 0.24, 0.33), smoothstep(0.02, -0.01, length((p.xy - vec2(0.8, 1.13)) * vec2(1.5, 1.0)) - 0.15) + smoothstep(0.02, -0.01, length((p.xy - vec2(-0.8, 1.13)) * vec2(1.5, 1.0)) - 0.15));
        }
        vec3 L = lamp - p; float l2 = dot(L, L);
        vec3 room = al * vec3(1.0, 0.58, 0.26) * (0.16 + 2.6 * max(dot(n, L) * inversesqrt(l2), 0.0) / (0.5 + l2));
        // the lamp itself, on the table's end of the room
        vec3 w = lamp - o; float along = clamp(dot(w, d), 0.0, t), off = length(w - d * along);
        room += (vec3(1.0, 0.62, 0.28) * smoothstep(0.15, 0.11, off) * 1.9 + vec3(1.0, 0.5, 0.2) * exp(-off * off * 14.0) * 0.28) * step(along + 0.01, t);
        // whoever has just gone in, their back to us, the lamp beyond them
        float u = vF.y;
        if (u < 1.0) {
          float z = -0.1 - 2.2 * u, tm = z / d.z, H = vF.z;
          vec2 b = o.xy + d.xy * tm - vec2(mix(vF.x, -lamp.x * 0.7, u), 0.012 * sin(u * 26.0));
          float wd = mix(0.2, 0.145, smoothstep(0.5, 0.75, b.y / H)) + 0.05 * smoothstep(0.62, 0.74, b.y / H) * smoothstep(0.86, 0.78, b.y / H) + 0.02 * smoothstep(0.4, 0.0, b.y / H);
          float body = smoothstep(0.015, -0.015, abs(b.x) - wd) * step(0.0, b.y) * smoothstep(0.86, 0.83, b.y / H);
          float head = smoothstep(0.012, -0.012, length((b - vec2(0.0, H * 0.925)) * vec2(1.12, 0.92)) - 0.098);
          float m = max(body, head) * step(tm, t) * smoothstep(1.0, 0.8, u) * smoothstep(0.0, 0.08, u);
          room = mix(room, vec3(0.05, 0.026, 0.016) + vec3(0.5, 0.25, 0.1) * smoothstep(0.45, 1.0, abs(b.x) / wd) * 0.35 * body, m);
        }
        // the leaves, swung in, show their edges
        room = mix(room, vec3(0.32, 0.15, 0.06), smoothstep(0.045, 0.03, hw - abs(vP.x)) * 0.85);
        vec3 day = al * (uAmbUp * 0.45 + uSkyHor * 0.09) * exp(p.z * 0.5) * (t == tf ? 1.6 : 0.9);
        float fl = 0.95 + 0.05 * sin(uTime * 5.1 + vD.w * 40.0) * sin(uTime * 2.3 + vD.w * 11.0);
        vec3 col = mix(day, room * 1.15 * fl, uLampOn);
        gl_FragColor = vec4(lrAtmos(col, vWP), a);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; m.layers.set(LAYER_FX); m.layers.enable(LAYER_FXREFL); m.renderOrder = 4; m.name = 'doorways';
  return { m, g, aM, aD, aF };
}

// the shadow of someone on the paper of a lit window: it multiplies what is behind it, so the lattice, the paper's own
// glow and its flicker stay the house's own. Soft, as a body a step back from the paper throws it
function shades() {
  const g = quad();
  const aM = new THREE.InstancedBufferAttribute(new Float32Array(SHADE_CAP * 4), 4);
  const aD = new THREE.InstancedBufferAttribute(new Float32Array(SHADE_CAP * 4), 4); // width, height, floor below the sill, how dark
  const aF = new THREE.InstancedBufferAttribute(new Float32Array(SHADE_CAP * 4), 4); // x of the body, its height, turned (-1..1), what they do
  for (const a of [aM, aD, aF]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aM', aM); g.setAttribute('aD', aD); g.setAttribute('aF', aF);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `
      ${FX_HEAD}
      attribute vec4 aM, aD, aF;
      varying vec2 vP; varying vec4 vD, vF;
      void main(){
        float c = cos(aM.w), s = sin(aM.w), x = position.x * aD.x;
        vP = vec2(x, position.y * aD.y + aD.z); vD = aD; vF = aF;
        gl_Position = projectionMatrix * viewMatrix * vec4(aM.xyz + vec3(x * c, position.y * aD.y, -x * s), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${FX_HEAD}
      varying vec2 vP; varying vec4 vD, vF;
      float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
      float sm(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
      void main(){
        float H = vF.y, t = vF.z;
        vec2 p = vec2(vP.x - vF.x, vP.y);
        // head and bun, neck, shoulders narrowing as they turn side on, the body down past the sill, an arm at work
        float sh = 0.17 * mix(1.0, 0.62, abs(t));
        float d = length((p - vec2(0.03 * t, H - 0.12)) * vec2(1.08, 0.94)) - 0.1;
        d = min(d, length(p - vec2(-0.1 * t, H - 0.13)) - 0.045 * step(1.5, vF.w));
        d = sm(d, cap(p, vec2(0.0, H - 0.22), vec2(0.0, H - 0.32), 0.05), 0.04);
        d = sm(d, cap(p, vec2(-sh, H - 0.4), vec2(sh, H - 0.4), 0.075), 0.06);
        d = sm(d, cap(p, vec2(0.0, H - 0.45), vec2(0.0, 0.2), mix(0.17, 0.12, abs(t))), 0.08);
        float w = sin(uTime * (0.9 + 0.3 * vF.w) + vF.w * 7.0);
        vec2 el = vec2(sign(t + 0.01) * (sh + 0.1), H - 0.66), ha = el + vec2(sign(t + 0.01) * 0.2, 0.1 + 0.07 * w);
        d = min(d, sm(cap(p, vec2(sign(t + 0.01) * sh, H - 0.42), el, 0.05), cap(p, el, ha, 0.04), 0.03));
        float k = smoothstep(0.075, -0.05, d);
        // gone before the frame, never cut by it
        k *= smoothstep(0.0, 0.12, 0.5 * vD.x - abs(vP.x));
        k *= vD.w * uLampOn;
        if (k < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(1.0), vec3(0.3, 0.2, 0.16), k), 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; m.layers.set(LAYER_FX); m.layers.enable(LAYER_FXREFL); m.renderOrder = 3; m.name = 'paperShades';
  return { m, g, aM, aD, aF };
}

// 排门板: the boards over a dark shop's open bays, and the leaves over a dark house's open door
function boards() {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  patch(mat, {
    key: 'frontboards', snow: 0.2,
    vertexHead: 'varying vec3 vBd; varying vec4 vBs;',
    hooks: {
      vertex: 'vBd = position; vBs = vec4(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), fract(instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1), fract(instanceMatrix[3].x * 1.7 - instanceMatrix[3].z * 5.9));',
      map: /* glsl */ `
      {
        // old fir, planed long ago: the grain up the board, darker at its foot where the rain splashes, its long edges shut dark
        vec2 q = vec2(vBd.x * vBs.x, (vBd.y + 0.5) * vBs.y);
        float gr = lrNoise(vec2(q.x * 60.0 + vBs.z * 50.0, q.y * 1.6 + vBs.w * 30.0)) * 0.6 + lrNoise(vec2(q.x * 160.0, q.y * 5.0) + vBs.zw * 40.0) * 0.4;
        vec3 c = mix(vec3(0.075, 0.045, 0.028), vec3(0.15, 0.095, 0.06), gr) * (0.75 + 0.5 * vBs.z);
        c *= mix(0.62, 1.0, smoothstep(0.0, 0.5, q.y));
        c *= mix(0.45, 1.0, smoothstep(0.0, 0.014, 0.5 * vBs.x - abs(q.x)));
        diffuseColor.rgb = c;
      }`,
    },
    fragHead: 'varying vec3 vBd; varying vec4 vBs;',
  });
  const m = new THREE.InstancedMesh(g, mat, BOARD_CAP);
  m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.name = 'frontBoards';
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
}

export function createFronts() {
  const group = new THREE.Group();
  group.name = 'fronts';
  const D = doorways(), S = shades(), B = boards();
  group.add(D.m, S.m, B);
  let dirty = true;
  // a front's own state, by house: open 0..1 (its door), boards 1 up .. 0 down, who is seen on its paper
  const st = new Map();
  const of = (rec) => {
    let q = st.get(rec.id);
    if (!q || q.parts !== rec.parts) st.set(rec.id, (q = { rec, parts: rec.parts, F: frontOf(rec), open: 0, hold: 0, up: null, in: 1, inX: 0, inH: 1.6, shade: 0, x: 0, to: 0, t: 0, turn: 0 }));
    return q;
  };
  const _w = [0, 0], doors = [];
  const api = {
    group, of,
    // the doors standing open now, for the light they throw on the lane: { x, y, z, k }
    openDoors: () => doors,
    // someone is at this door: it opens, and stays so while they keep asking
    ask(rec) { const q = of(rec); if (q.F) q.hold = 0.7; return q.open; },
    // someone of height h has gone in
    took(rec, h = 1.6, x = 0) { const q = of(rec); q.in = 0; q.inH = h; q.inX = x; },
    // recs: the town's houses; home(id): are its people in; see(x, z): is that place in the camera's view
    update(dt, recs, home, see, eye, lampOn) {
      let nd = 0, ns = 0;
      doors.length = 0;
      for (const rec of recs) {
        if (rec.type !== 'house') continue;
        const q = of(rec), F = q.F;
        if (!F) continue;
        const d2 = (rec.x - eye.x) ** 2 + (rec.z - eye.z) ** 2, inIt = home(rec.id);
        q.hold -= dt;
        // by day the door of a house with people in it stands open
        if (inIt && lampOn < 0.2) q.hold = Math.max(q.hold, 0.2);
        const o0 = q.open;
        q.open = q.hold > 0 ? Math.min(1, q.open + dt * 2.4) : Math.max(0, q.open - dt * 1.5);
        q.in = Math.min(1, q.in + dt * 0.75);
        if ((q.open > 0.01 || o0 > 0.01) && nd < DOOR_CAP) {
          toWorld(rec, F.door.x, F.zF + 0.03, _w);
          const e = q.open * q.open * (3 - 2 * q.open);
          D.aM.setXYZW(nd, _w[0], rec.y + F.door.y0, _w[1], rec.yaw);
          D.aD.setXYZW(nd, F.door.w, F.door.h, e, (rec.spec.seed % 97) / 97);
          D.aF.setXYZW(nd, q.inX, q.in, q.inH, 0);
          toWorld(rec, F.door.x, F.zF + 0.7, _w);
          doors.push({ x: _w[0], y: rec.y + F.hp + 1.3, z: _w[1], k: e });
          nd++;
        }
        // ---- the boards: up while nobody is home, taken down one after another once they are
        if (F.bays.length || rec.spec.doorOpen) {
          if (q.up == null || (q.up !== (inIt ? 0 : 1) && !see(rec.x, rec.z))) { q.up = inIt ? 0 : 1; dirty = true; }
          else if (inIt && q.up > 0) { q.up = Math.max(0, q.up - dt / 2.6); dirty = true; }
          else if (!inIt && q.up < 1) { q.up = Math.min(1, q.up + dt / 2.6); dirty = true; }
        }
        // ---- the shadow on the paper: about the room, stopping, turning, now and then out of the light altogether
        q.shade += ((inIt && lampOn > 0.2 ? 1 : 0) - q.shade) * Math.min(1, dt * 0.8);
        if (q.shade > 0.02 && F.paper.length && d2 < 80 * 80 && ns < SHADE_CAP) {
          const seed = (rec.spec.seed % 89) / 89, P = F.paper[Math.floor(seed * 7) % Math.min(2, F.paper.length)], span = P.w / 2 + 0.35;
          q.t -= dt;
          if (q.t < 0) { const r = Math.random(); q.t = 3 + Math.random() * 7; q.to = r < 0.2 ? (Math.random() < 0.5 ? -1 : 1) * span : (Math.random() * 2 - 1) * (P.w / 2 - 0.25); }
          const go = q.to - q.x, v = Math.sign(go) * Math.min(Math.abs(go) / Math.max(dt, 1e-3), 0.55);
          q.x += v * dt;
          q.turn += (Math.max(-1, Math.min(1, v * 2.2)) + 0.35 * Math.sin(q.t * 0.7 + seed * 9) * (Math.abs(v) < 0.05 ? 1 : 0) - q.turn) * Math.min(1, dt * 3);
          toWorld(rec, P.x, P.z + 0.1, _w);
          S.aM.setXYZW(ns, _w[0], rec.y + P.y - P.h / 2, _w[1], rec.yaw);
          const floor = P.y - P.h / 2 - (P.y > 3.6 ? P.y - P.h / 2 - 0.55 : F.hp) ;
          S.aD.setXYZW(ns, P.w, P.h, floor, q.shade);
          S.aF.setXYZW(ns, q.x, 1.52 + 0.16 * seed + Math.abs(Math.sin(q.x * 5.0)) * 0.012, q.turn, seed < 0.55 ? 2 : 1);
          ns++;
        }
      }
      D.g.instanceCount = nd; S.g.instanceCount = ns;
      for (const a of [D.aM, D.aD, D.aF, S.aM, S.aD, S.aF]) a.needsUpdate = true;
      if (dirty) {
        dirty = false;
        let n = 0;
        for (const rec of recs) {
          const q = rec.type === 'house' ? st.get(rec.id) : null;
          if (!q?.F || !(q.up > 0)) continue;
          const F = q.F, list = F.bays.length ? F.bays : [{ x0: F.door.x - F.door.w / 2, x1: F.door.x + F.door.w / 2, y0: F.door.y0, y1: F.door.y0 + F.door.h, leaf: true }];
          for (const b of list) {
            const N = b.leaf ? 2 : Math.max(3, Math.round((b.x1 - b.x0) / 0.36)), w = (b.x1 - b.x0) / N;
            // toward the end where the house keeps the ones it has taken down
            const left = Math.abs(F.door.x - b.x0) < Math.abs(F.door.x - b.x1) || b.leaf, x1 = left ? b.x0 + 0.1 : b.x1 - 0.1;
            for (let i = 0; i < N && n < BOARD_CAP; i++) {
              const k = left ? i : N - 1 - i;
              const u = Math.max(0, Math.min(1, ((1 - q.up) * (1 + 0.45 * (N - 1) / N) - 0.45 * (i / N)) / 0.55)), e = u * u * (3 - 2 * u);
              if (u >= 1) continue;
              const x0 = b.x0 + (k + 0.5) * w, x = x0 + (x1 - x0) * e, z = (b.leaf ? F.door.z - 0.02 : F.zF - 0.065) + 0.09 * Math.sin(Math.PI * Math.min(1, u * 1.2)) - 0.14 * e;
              toWorld(rec, x, z, _w);
              _q.setFromAxisAngle(UP, rec.yaw + (left ? 1 : -1) * e * 1.2);
              _m.compose(_p.set(_w[0], rec.y + (b.y0 + b.y1) / 2 - 0.01, _w[1]), _q, _s.set(w - 0.012, b.y1 - b.y0 - 0.02, 0.045));
              B.setMatrixAt(n++, _m);
            }
          }
        }
        B.count = n;
        B.instanceMatrix.needsUpdate = true;
      }
    },
    forget() { st.clear(); dirty = true; },
  };
  return api;
}
