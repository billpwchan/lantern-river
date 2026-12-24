// The granite of the banks: blocks in wavering courses under a worn coping, wet to the tide line, mossed above it.
import * as THREE from 'three';
import { patch } from '../../engine/patch.js';
import { GRANITE, CHISEL } from '../../engine/glsl.js';
import { LAND_Y } from '../site.js';
import { PUDDLE_REFL } from '../water.js';

export const K = { WALL: 0, COPE: 1, SLAB: 2, STEP: 3, MOOR: 4 };
// how full the lane's hollows stand with water: fills in the rain, dries back over about a minute after it
export const PUD = { value: 0 };

// a unit box whose vertices know their corner and which axes the chamfer insets them on; the shader builds the
// stone at its real size in metres, so chamfers stay round on long and short stones alike. Face normals lean out
// toward the edges, and each face has a centre vertex that bulges, so a face catches light like dressed stone.
export function stoneGeometry() {
  const corner = [], inset = [], nrm = [], bulge = [], idx = [];
  const lean = 0.2;
  const vert = (s, m, axis) => {
    const n = [0, 0, 0];
    n[axis] = s[axis];
    for (let k = 0; k < 3; k++) if (k !== axis) n[k] = s[k] * lean;
    const l = Math.hypot(n[0], n[1], n[2]);
    corner.push(s[0], s[1], s[2]); inset.push(m[0], m[1], m[2]); nrm.push(n[0] / l, n[1] / l, n[2] / l); bulge.push(0);
    return corner.length / 3 - 1;
  };
  const nominal = (i) => new THREE.Vector3(
    corner[i * 3] * 0.5 - corner[i * 3] * inset[i * 3] * 0.1,
    corner[i * 3 + 1] * 0.5 - corner[i * 3 + 1] * inset[i * 3 + 1] * 0.1,
    corner[i * 3 + 2] * 0.5 - corner[i * 3 + 2] * inset[i * 3 + 2] * 0.1);
  const tri = (a, b, c, out) => {
    const A = nominal(a), B = nominal(b), C = nominal(c);
    const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
    if (n.dot(out) < 0) idx.push(a, c, b); else idx.push(a, b, c);
  };
  for (let a = 0; a < 3; a++)
    for (const sa of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      const out = new THREE.Vector3(); out.setComponent(a, sa);
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sb, sc]) => {
        const s = [0, 0, 0], m = [1, 1, 1];
        s[a] = sa; s[b] = sb; s[c] = sc; m[a] = 0;
        return vert(s, m, a);
      });
      const cs = [0, 0, 0]; cs[a] = sa;
      const ci = corner.length / 3;
      corner.push(...cs); inset.push(0, 0, 0);
      const n = [0, 0, 0]; n[a] = sa; nrm.push(...n); bulge.push(1);
      for (let k = 0; k < 4; k++) tri(ci, ring[k], ring[(k + 1) % 4], out);
    }
  // edge chamfers: between faces a and b, along c
  for (let a = 0; a < 3; a++)
    for (let b = a + 1; b < 3; b++) {
      const c = 3 - a - b;
      for (const sa of [-1, 1])
        for (const sb of [-1, 1]) {
          const out = new THREE.Vector3(); out.setComponent(a, sa); out.setComponent(b, sb);
          const v = (sc, onA) => {
            const s = [0, 0, 0], m = [1, 1, 1];
            s[a] = sa; s[b] = sb; s[c] = sc;
            if (onA) m[a] = 0; else m[b] = 0;
            return vert(s, m, onA ? a : b);
          };
          const v1 = v(-1, true), v2 = v(1, true), v3 = v(1, false), v4 = v(-1, false);
          tri(v1, v2, v3, out); tri(v1, v3, v4, out);
        }
    }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const s = [sx, sy, sz];
    const out = new THREE.Vector3(sx, sy, sz);
    tri(vert(s, [0, 1, 1], 0), vert(s, [1, 0, 1], 1), vert(s, [1, 1, 0], 2), out);
  }
  const g = new THREE.BufferGeometry();
  const pos = corner.map((v) => v * 0.5);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute('aInset', new THREE.Float32BufferAttribute(inset, 3));
  g.setAttribute('aBulge', new THREE.Float32BufferAttribute(bulge, 1));
  g.setIndex(idx);
  return g;
}

// the same stone as a plain box (no chamfers, no pillowed faces), for distance and for the mirror; the mirror's copy
// carries aProxy so the shader can drop the lane's slabs there
export function stoneBoxGeometry(mirror) {
  const corner = [], inset = [], nrm = [], bulge = [], idx = [];
  for (let a = 0; a < 3; a++)
    for (const sa of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      const base = corner.length / 3;
      for (const [sb, sc] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const s = [0, 0, 0]; s[a] = sa; s[b] = sb; s[c] = sc;
        const nn = [0, 0, 0]; nn[a] = sa;
        corner.push(...s); inset.push(0, 0, 0); nrm.push(...nn); bulge.push(0);
      }
      // wind each face outward
      const A = new THREE.Vector3(...corner.slice(base * 3, base * 3 + 3));
      const B = new THREE.Vector3(...corner.slice(base * 3 + 3, base * 3 + 6));
      const C = new THREE.Vector3(...corner.slice(base * 3 + 6, base * 3 + 9));
      const out = new THREE.Vector3().setComponent(a, sa);
      const fwd = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A)).dot(out) > 0;
      if (fwd) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corner.map((v) => v * 0.5), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute('aInset', new THREE.Float32BufferAttribute(inset, 3));
  g.setAttribute('aBulge', new THREE.Float32BufferAttribute(bulge, 1));
  g.setAttribute('aProxy', new THREE.Float32BufferAttribute(new Array(corner.length / 3).fill(mirror ? 1 : 0), 1));
  g.setIndex(idx);
  return g;
}

// the corner a stone has had knocked off its exposed face: signs on its axes and how deep the break goes (0: none)
const STONE_BREAK = /* glsl */ `
vec4 stBreak(vec4 v, vec3 sz) {
  float kind = v.w;
  if (kind == 2.0 || kind == 4.0 || fract(v.z * 61.7) > (kind == 0.0 ? 0.16 : 0.1)) return vec4(0.0);
  float sy = kind == 0.0 && fract(v.z * 29.3) < 0.4 ? -1.0 : 1.0;
  return vec4(fract(v.z * 13.1) < 0.5 ? -1.0 : 1.0, sy, -1.0, min(mix(0.035, 0.09, fract(v.z * 7.7)), 0.35 * min(sz.x, min(sz.y, sz.z))));
}
`;
const STONE_VERT_HEAD = /* glsl */ `
${STONE_BREAK}
attribute vec3 aCorner; attribute vec3 aInset; attribute float aBulge;
attribute vec3 aSize; attribute vec4 aVar; attribute vec4 aExt; attribute float aProxy;
varying vec3 vLP; varying vec3 vLN; varying vec3 vSz; varying vec4 vVar; varying vec4 vExt;
varying vec3 vWT; varying vec3 vWB; varying vec4 vCausSC;
vec3 stoneShape(vec3 n) {
  float kind = aVar.w;
  float cham = mix(0.012, 0.034, fract(aVar.z * 7.31)) * (kind == 1.0 ? 1.25 : (kind == 2.0 ? 0.42 : (kind == 3.0 ? 1.2 : 0.8)));
  float lim = min(aSize.x, min(aSize.y, aSize.z));
  // each corner is rounded off its own amount, so an arris widens and narrows along its length
  cham = min(cham * mix(0.45, 1.75, lrHash13(aCorner * 5.3 + aVar.z * 23.0)), 0.4 * lim);
  vec4 bk = stBreak(aVar, aSize);
  if (bk.w > 0.0 && dot(aCorner, bk.xyz) > 2.5) cham = bk.w;
  // the ends of a course's stones are cut to meet close: their arrises are finer than those of the open face
  vec3 p = aCorner * 0.5 * aSize - aCorner * aInset * cham * vec3(kind == 1.0 ? 0.4 : (kind == 0.0 ? 0.6 : 1.0), 1.0, 1.0);
  float full = step(2.5, dot(abs(aCorner), vec3(1.0)));
  vec3 cj = vec3(lrHash13(aCorner * 1.7 + aVar.z * 31.0), lrHash13(aCorner * 2.3 + aVar.z * 17.0 + 3.0), lrHash13(aCorner * 3.1 + aVar.z * 11.0 + 7.0)) - 0.5;
  // what is walked on stays nearly level; faces and ends wander more
  p += cj * vec3(kind == 1.0 ? 0.012 : 0.028, (kind == 1.0 || kind == 2.0 || kind == 3.0) ? 0.008 : 0.022, 0.024) * full * (kind == 2.0 ? 0.35 : 1.0);
  p += n * aBulge * (0.003 + 0.01 * fract(aVar.z * 13.7)) * ((kind == 1.0 || kind == 2.0 || kind == 3.0) ? 0.4 : 1.0);
  return p;
}
`;
const STONE_VERT = /* glsl */ `
  if (aProxy > 0.5 && aVar.w == 2.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  {
    vec3 an = abs(objectNormal);
    vec3 axisN = an.x > max(an.y, an.z) ? vec3(sign(objectNormal.x), 0.0, 0.0) : (an.y > an.z ? vec3(0.0, sign(objectNormal.y), 0.0) : vec3(0.0, 0.0, sign(objectNormal.z)));
    float dressed = (aVar.w == 1.0 || aVar.w == 2.0 || aVar.w == 3.0) ? 0.75 : 0.35;
    objectNormal = normalize(mix(objectNormal, axisN, dressed));
  }
  transformed = stoneShape(objectNormal);
  vLP = transformed; vLN = objectNormal; vSz = aSize; vVar = aVar; vExt = aExt;
  {
    vec3 an = abs(objectNormal);
    vec3 lT = an.x > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 lB = an.y > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    mat3 imx = mat3(modelMatrix) * mat3(instanceMatrix);
    vWT = normalize(imx * lT); vWB = normalize(imx * lB);
  }
`;
// where the sunlight reaching a wall off the water struck the water: a linear map of the point, so exact per vertex
const STONE_VERT_POST = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  {
    vec3 pw = vLrWP + vec3(uSunDir.x, -uSunDir.y, uSunDir.z) * (vLrWP.y / max(uSunDir.y, 0.05));
    vCausSC = directionalShadowMatrix[0] * vec4(pw.x, 0.03, pw.z, 1.0);
  }
#endif
`;
const STONE_FRAG_HEAD = /* glsl */ `
varying vec3 vLP; varying vec3 vLN; varying vec3 vSz; varying vec4 vVar; varying vec4 vExt;
varying vec3 vWT; varying vec3 vWB; varying vec4 vCausSC;
uniform sampler2D tGrain, tGrainN, tMacro, tMacroN, tLich, tWorn;
uniform float uPud;
uniform sampler2D tPudRefl, tPudStreak; uniform mat4 uPudReflMat;
float stWalk = 0.0;
float stR = 0.85; float stBump = 0.8; float stPuddle = 0.0; float stHole = 0.0; float stSill = 0.0; float stFlat = 0.0; vec2 stTilt = vec2(0.0); vec2 stTiltP = vec2(0.0);
float stSnowMul = 1.0; float stLap = 0.03;
float stNear = 0.0; float stAO = 1.0; float stGlint = 0.0; vec2 stGlT = vec2(0.0); float stBrk = 0.0; vec3 stNG = vec3(0.0, 1.0, 0.0);
vec3 bxw;
${STONE_BREAK}
${GRANITE}${CHISEL}// sunlight thrown off rippling water: bright filaments drifting over a dark ground (mean 0.056, peaks near 0.7)
float stCaustic(vec2 p, float t){
  vec2 i = p;
  float c = 1.0;
  for (int n = 0; n < 3; n++) {
    float tt = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
  }
  c = 1.17 - pow(c / 3.0, 1.4);
  return pow(abs(c), 8.0);
}
// raindrops landing in standing water: each ring's slope, two layers of cells
vec2 stRings(vec2 p, float t){
  vec2 acc = vec2(0.0);
  for (int L = 0; L < 2; L++){
    vec2 q = p * (L == 0 ? 3.3 : 4.7) + float(L) * 17.0;
    vec2 id = floor(q), f = fract(q) - 0.5;
    float h = lrHash12(id + float(L) * 9.1);
    float ph = fract(t * (1.1 + h * 0.6) + h);
    vec2 d = f - (vec2(lrHash12(id + 3.7), lrHash12(id + 8.3)) - 0.5) * 0.6;
    float r = length(d);
    float ring = sin((r - ph * 0.42) * 52.0) * smoothstep(0.07, 0.0, abs(r - ph * 0.42)) * (1.0 - ph);
    acc += d / max(r, 1e-3) * ring;
  }
  return acc;
}
// box faces are flat, so one projection per face is enough: the axis the face looks along
vec4 bx(sampler2D t, float s, vec2 o){
  vec2 uv = bxw.x > max(bxw.y, bxw.z) ? vLP.zy / s + o : (bxw.y > bxw.z ? vLP.xz / s + o * 1.3 : vLP.xy / s + o * 0.7);
  return texture2D(t, uv);
}
`;

const STONE_MAP = /* glsl */ `
{
  float kind = vVar.w;
  vec3 wq = vLrWP;
  float y = wq.y;
  bxw = pow(abs(vLN), vec3(4.0)); bxw /= dot(bxw, vec3(1.0));
  vec2 off = vec2(vVar.z * 17.3, vVar.z * 9.1);
  vec3 grain = bx(tGrain, 1.3, off).rgb;
  vec3 grainF = bx(tGrain, 0.37, off * 2.3).rgb;
  grain = mix(grain, grain * (0.7 + 0.6 * dot(grainF, vec3(0.33))), 0.6);
  vec3 macro = bx(tMacro, 2.7, off * 0.6).rgb;
  float lg = dot(grain, vec3(0.33)), lm = dot(macro, vec3(0.33));
  float top = smoothstep(0.55, 0.85, vLN.y);
  float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
  // within some 25 m the stone is drawn crystal by crystal; past that, its mean
  stNear = 1.0 - smoothstep(16.0, 25.0, distance(cameraPosition, wq));
  // the face as drawn (a broken corner is its own facet, which the interpolated normal does not know)
  stNG = normalize(cross(dFdx(wq), dFdy(wq)));
  stNG *= sign(dot(stNG, cameraPosition - wq));
  vec3 nFl = cross(dFdx(vLP), dFdy(vLP));
  vec3 fw3 = fwidth(vLP);
  // granite: the town's blue-grey stone (the same quarry as the house plinths), each stone its own shade; up close
  // its own crystals take over from the borrowed grain texture
  vec3 col = vec3(0.37, 0.385, 0.395) * (0.55 + 0.9 * mix(lg, 0.5 + (lg - 0.5) * 0.3, stNear)) * (0.78 + 0.45 * lm);
  col *= mix(0.74, 1.12, vVar.x);
  // stones from different beds of the quarry: blue-grey, plain grey, buff where the iron in them has weathered out,
  // and rust blooming from a few
  float bedH = fract(vVar.z * 5.7);
  col *= bedH < 0.34 ? vec3(0.95, 0.985, 1.03) : (bedH > 0.74 ? vec3(1.06, 1.0, 0.9) : vec3(1.0));
  float ironK = step(0.8, fract(vVar.z * 3.9)) * smoothstep(0.55, 0.8, lrNoise(wq.xz * 1.3 + wq.y * 2.1 + vVar.z * 7.0));
  col = mix(col, col * vec3(1.12, 0.88, 0.66), ironK * 0.55);
  // walked tops: worn smooth and paler, the hammered grain gone
  vec3 worn = texture2D(tWorn, wq.xz / 2.2 + off).rgb;
  float lw = dot(worn, vec3(0.33));
  vec3 wornC = vec3(0.36, 0.37, 0.37) * (0.75 + 0.5 * lw) * mix(0.62, 1.12, vVar.x);
  // granite from different beds: some slabs bluish, some warm and yellowed
  float hueS = fract(vVar.z * 7.9);
  wornC *= hueS < 0.3 ? vec3(0.965, 0.985, 1.02) : (hueS > 0.78 ? vec3(1.04, 1.0, 0.92) : vec3(1.0));
  // the lane's own stone is a denser, bluer bed that feet bring up dark
  if (kind == 2.0) wornC *= vec3(0.74, 0.79, 0.82);
  float walk = top * (kind == 2.0 ? 1.0 : (kind == 3.0 || kind == 1.0 ? 0.75 : 0.2));
  // the lane's middle, where everyone walks, is polished further
  float across = vExt.x + vLP.z;
  float path = kind == 2.0 ? 1.0 - smoothstep(0.5, 1.2, abs(across - 1.85)) : 0.0;
  wornC *= 0.68 + 0.64 * lg;
  // edges: dirt keeps to the arrises and joints, chips show paler
  vec3 e3 = 0.5 * vSz - abs(vLP);
  float lo = min(e3.x, min(e3.y, e3.z)), hi = max(e3.x, max(e3.y, e3.z));
  float edge = max(e3.x + e3.y + e3.z - lo - hi, 0.0);
  // a dressed top is worked flat inside its rounded arrises: the mesh's doming would gather a wet sheen into a blob
  // on every slab
  stFlat = (kind == 1.0 || kind == 2.0 || kind == 3.0) ? top * smoothstep(0.015, 0.05, edge) : 0.0;
  float chipN = lrNoise(wq.xz * 9.0 + wq.y * 7.0);
  float spx = length(fwidth(vLP.xz));
  if (walk > 0.01) {
    float stain = smoothstep(0.5, 0.8, lrNoise(wq.xz * 1.7 + vVar.z * 13.0) * 0.7 + lrNoise(wq.xz * 6.0) * 0.3);
    // grime in drifts across the lane, heavier where fewer feet pass
    float grime = smoothstep(0.35, 0.75, lrNoise(wq.xz * 0.35 + 4.0) * 0.7 + lrNoise(wq.xz * 1.1) * 0.3);
    wornC *= (1.0 - 0.3 * stain) * (1.0 - 0.25 * grime * (1.0 - 0.6 * path));
    // the dressed face worn back to pits a few millimetres across, in two sizes; each pit's walls slope to its floor.
    // Once a pixel spans several pits they are only a slightly darker, rougher tone
    float pitK = 1.0 - smoothstep(0.004, 0.012, spx);
    float pits = 0.0;
    if (pitK > 0.0) {
      for (int l = 0; l < 2; l++) {
        float sc = l == 0 ? 55.0 : 21.0;
        vec2 pq = vLP.xz * sc + vVar.z * 37.0 + float(l) * 11.3;
        vec2 pf = fract(pq) - 0.5;
        float ph = lrHash12(floor(pq) + vVar.z * 13.0);
        vec2 pd = pf - (vec2(ph, fract(ph * 7.7)) - 0.5) * 0.45;
        float pr = l == 0 ? 0.1 + 0.16 * fract(ph * 3.3) : 0.12 + 0.2 * fract(ph * 3.3);
        float pt = smoothstep(pr, pr * 0.35, length(pd)) * step(ph, l == 0 ? 0.34 : 0.2);
        pits = max(pits, pt);
        stTilt -= pd / pr * pt * (1.0 - pt) * 2.2 * pitK;
      }
    }
    pits = mix(0.07, pits, pitK);
    wornC *= 1.0 - 0.42 * pits;
    // rows of fine chisel strokes from the dressing, rubbed out where the feet go
    float toolK = (1.0 - smoothstep(0.003, 0.009, spx)) * (1.0 - 0.8 * path);
    if (toolK > 0.0) {
      float tl = abs(fract(vLP.x * 95.0 + lrNoise(vLP.xz * 7.0 + vVar.z) * 1.6) - 0.5);
      float stroke = smoothstep(0.14, 0.02, tl) * smoothstep(0.35, 0.65, lrNoise(vLP.xz * vec2(5.0, 26.0) + vVar.z * 5.0));
      wornC *= 1.0 - 0.16 * stroke * toolK;
    }
  }
  col = mix(col, wornC * (1.0 + 0.08 * path), walk * (0.5 + 0.3 * path));
  stWalk = walk;
  // laid slabs never match: each its own shade from the quarry and its own years of grime, and across each the
  // blotches of old spills, lichen and damp that read from a distance as the paving's age
  if (top > 0.5) {
    float slabT = mix(0.8, 1.14, fract(vVar.z * 13.7));
    float blot = lrNoise(wq.xz * 2.3 + vVar.z * 5.0) * 0.6 + lrNoise(wq.xz * 0.7 - vVar.z * 3.0) * 0.4;
    col *= mix(1.0, slabT * (0.84 + 0.3 * blot), top);
  }
  stR = mix(mix(0.8, 0.95, fract(vVar.z * 3.1)), 0.66 - 0.1 * path, walk);
  if (kind == 2.0 && top > 0.5) {
    // three hundred years of soles: each slab is dished, deepest a little off its middle where the way runs over it, the
    // dish polished dark and close to a gloss, its rim and corners left rough and dusty
    vec2 dq = vLP.xz / (0.5 * vSz.xz) - (vec2(fract(vVar.z * 19.3), fract(vVar.z * 41.9)) - 0.5) * 0.5;
    float dish = clamp(1.0 - dot(dq, dq) * 0.75, 0.0, 1.0);
    float wearK = mix(0.35, 1.0, path) * mix(0.5, 1.0, fract(vVar.z * 5.3));
    float rubbed = smoothstep(0.05, 0.75, dish + (lrNoise(wq.xz * 4.0 + vVar.z) - 0.5) * 0.7) * wearK;
    stTilt -= dq * step(0.001, dish) * 0.05 * wearK;
    stTilt += (vec2(fract(vVar.z * 23.7), fract(vVar.z * 57.1)) - 0.5) * 0.035;
    col *= mix(1.12, 0.8, rubbed);
    col = mix(col, vec3(0.2, 0.18, 0.15), (1.0 - rubbed) * 0.28 * smoothstep(0.35, 0.7, lrNoise(wq.xz * 3.0 + 2.0)));
    stR = mix(stR + 0.12, 0.4, rubbed) + (lrNoise(vLP.xz * 31.0 + vVar.z * 9.0) - 0.5) * 0.1;
  }
  stBump = mix(0.9, 0.5, walk);
  float wornB = 0.0, jf = 0.0, jd = 1e3;
  if (stNear > 0.0) {
    float pxm = max(fw3.x, max(fw3.y, fw3.z));
    vec3 aN = abs(vLN);
    vec2 fuv = aN.x > max(aN.y, aN.z) ? vLP.zy : (aN.y > aN.z ? vLP.xz : vLP.xy);
    float front = smoothstep(0.55, 0.85, -vLN.z);
    // where hands and feet rub: the water-side arris of a coping, the nosing of a tread
    float rubN = lrNoise(vec2(dot(vLP, vec3(1.0)) * 3.0, vVar.z * 5.0));
    if (kind == 1.0) wornB = 1.0 - smoothstep(0.05, 0.16 + 0.1 * rubN, (vLP.z + 0.5 * vSz.z) + (0.5 * vSz.y - vLP.y));
    if (kind == 3.0) wornB = max(1.0 - smoothstep(0.04, 0.16 + 0.08 * rubN, (0.5 * vSz.x - vLP.x * vExt.w) + (0.5 * vSz.y - vLP.y)), 0.3 * top);
    wornB *= stNear;
    // the crystals, which polish brings out
    float gt = stGranite(fuv + off, pxm, vVar.z);
    col *= 1.0 + (gt - 1.0) * stNear * (1.0 + 0.35 * wornB);
    // mica: a flake in a few cells of the finest grain, each tilted its own way, for a raking sun to catch
    {
      vec2 mq = (fuv + off) * 260.0;
      float mh = lrHash12(floor(mq) + vVar.z * 19.0);
      float mk = 1.0 - smoothstep(1.0, 2.5, pxm * 260.0);
      if (mh < 0.09 && mk > 0.0) {
        float md = length(fract(mq) - 0.5 - (vec2(fract(mh * 53.0), fract(mh * 91.0)) - 0.5) * 0.3);
        stGlint = smoothstep(0.32, 0.18, md) * mk * stNear * (1.0 - 0.7 * wornB);
        stGlT = (vec2(fract(mh * 37.0), fract(mh * 71.0)) - 0.5) * 1.3;
      }
    }
    // chisel work, rubbed away where hands and feet go: a wall face is pointed in short diagonal strokes that turn
    // across the stone (錾), copings and treads are axed in fine parallel lines (斩凿); the lane's slabs have theirs
    float exposed = kind == 0.0 || kind == 4.0 ? front : (kind == 1.0 ? max(front, top) : 1.0);
    if (kind != 2.0 && exposed > 0.01) {
      float turn = vLP.x < (fract(vVar.z * 4.3) - 0.5) * vSz.x * 0.6 ? 1.0 : -1.0;
      float ang = kind == 0.0 || kind == 4.0 ? (0.55 + 0.5 * fract(vVar.z * 9.1)) * turn : 1.5708;
      vec2 sl;
      float g = kind == 0.0 || kind == 4.0
        ? stStrokes(fuv + off * 0.5, vec2(cos(ang), sin(ang)), 55.0 + 25.0 * fract(vVar.z * 2.9), 60.0, pxm, vVar.z * 13.0, sl)
        : stStrokes(fuv + off * 0.5, vec2(0.0, 1.0), 170.0, 3.0, pxm, vVar.z * 13.0, sl);
      float gk = exposed * (1.0 - wornB) * stNear;
      stTilt += sl * 0.45 * gk;
      col *= 1.0 - 0.04 * g * gk;
    }
    // arrises knocked round unevenly and chipped here and there, no two alike
    {
      vec3 isLo = vec3(equal(e3, vec3(lo))), isHi = vec3(equal(e3, vec3(hi)));
      vec3 isMid = clamp(1.0 - isLo - isHi, 0.0, 1.0);
      float along = dot(vLP, isHi);
      vec3 outL = isMid * sign(vLP);
      vec3 Tl = aN.x > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec3 Bl = aN.y > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec2 outUV = vec2(dot(outL, Tl), dot(outL, Bl));
      float eid = dot(isLo, vec3(3.1, 5.3, 7.7)) + dot(isMid * (sign(vLP) + 2.0), vec3(11.0, 13.0, 17.0));
      float rw = 0.004 + 0.022 * lrNoise(vec2(along * 7.0 + eid, vVar.z * 9.0)) + 0.01 * wornB;
      float rnd = 1.0 - smoothstep(0.0, rw + 0.012, edge);
      float chipD = 0.015 + 0.035 * lrNoise(vec2(along * 23.0 + eid, vVar.z * 3.0 + 1.7));
      float chipS = smoothstep(0.64, 0.7, lrNoise(vec2(along * 9.0 + eid * 1.3, vVar.z * 17.0)));
      float chip = chipS * (1.0 - smoothstep(chipD - 0.004, chipD, edge));
      float lip = chipS * smoothstep(chipD - 0.012, chipD - 0.002, edge) * (1.0 - smoothstep(chipD, chipD + 0.006, edge));
      stTilt += outUV * (rnd * rnd * 1.2 + chip * 0.8) * stNear;
      col = mix(col, col * vec3(1.08, 1.07, 1.05), chip * stNear);
      col = mix(col, col * 1.12, rnd * wornB);
      col *= 1.0 - 0.22 * lip * stNear;
      stR = mix(stR, 0.93, chip * stNear);
    }
    // a spall out of the face at an arris: a shallow dish of fresh stone with a steep rim
    if ((kind == 0.0 || kind == 1.0) && fract(vVar.z * 47.3) < 0.12 && front > 0.5) {
      vec2 sc = vec2((fract(vVar.z * 3.3) - 0.5) * vSz.x * 0.6, (fract(vVar.z * 5.9) < 0.5 ? -0.5 : 0.5) * vSz.y);
      float sr = mix(0.05, 0.11, fract(vVar.z * 8.9));
      vec2 sdv = (vLP.xy - sc) / vec2(sr * 1.5, sr);
      float sl = length(sdv) + (lrNoise(vLP.xy * 30.0 + vVar.z) - 0.5) * 0.35;
      float inS = (1.0 - smoothstep(0.92, 1.0, sl)) * stNear;
      float rimS = smoothstep(0.6, 0.98, sl) * inS;
      stTilt += -normalize(sdv + 1e-4) * rimS * 1.4 + (vec2(lrNoise(vLP.xy * 60.0), lrNoise(vLP.yx * 60.0 + 3.0)) - 0.5) * 0.8 * inS;
      col = mix(col, col * vec3(1.18, 1.16, 1.12), inS * 0.8);
      stR = mix(stR, 0.93, inS);
    }
    // a corner knocked off: the break is a facet of fresh, rough stone
    vec4 bk = stBreak(vVar, vSz);
    if (bk.w > 0.0) {
      vec3 ub = 0.5 * vSz - vLP * bk.xyz;
      stBrk = step(0.88, abs(dot(normalize(nFl), bk.xyz)) * 0.57735) * step(max(ub.x, max(ub.y, ub.z)), bk.w + 0.02) * stNear;
      col = mix(col, col * vec3(1.22, 1.2, 1.16) * (0.9 + 0.2 * lrNoise(vLP.xy * 80.0 + vLP.z * 50.0)), stBrk);
      stR = mix(stR, 0.92, stBrk);
    }
    // the open joints between stones: dark a finger's depth in, and lime mortar set back further in most of them
    if (kind == 0.0 || kind == 1.0) jd = min(jd, vLP.z + 0.5 * vSz.z);
    if (kind == 1.0 || kind == 2.0) jd = min(jd, 0.5 * vSz.y - vLP.y);
    jf = kind == 2.0 ? 1.0 - top : (kind == 1.0 ? (1.0 - top) * (1.0 - front) : (kind == 0.0 ? 1.0 - front : 0.0));
    if (jf > 0.01) {
      float gK = smoothstep(0.003, 0.03, jd) * jf * stNear;
      float rec = 0.018 + 0.03 * fract(vVar.z * 8.3);
      float mortK = (kind == 2.0 ? 1.0 : step(0.25, fract(vVar.z * 6.1))) * smoothstep(rec, rec + 0.004, jd) * jf * stNear;
      vec3 mortC = kind == 2.0 ? vec3(0.1, 0.085, 0.06) : vec3(0.46, 0.45, 0.41) * (0.8 + 0.35 * lrNoise(vLP.xy * 90.0 + vLP.z * 70.0));
      col = mix(col, mortC, mortK);
      col *= mix(1.0, 0.4, gK);
      stAO = mix(1.0, 0.3, gK);
      stR = mix(stR, 0.95, gK);
    }
  }
  col *= mix(0.68, 1.0, smoothstep(0.0, 0.03 + 0.05 * chipN, edge));
  // at play distance the open joints fall under a pixel and the slabs would merge into one pale sheet: each top keeps a
  // dark line round it, the joint's width or a pixel's, whichever is more, faded in with the pixel so it does not crawl.
  // Copings meet end to end only; their long sides are the arris and the lane's edge
  if (top > 0.5 && (kind == 1.0 || kind == 2.0 || kind == 3.0)) {
    float je = kind == 1.0 ? e3.x : min(e3.x, e3.z);
    float jw = max(kind == 2.0 ? 0.006 : 0.01, spx * 0.9);
    float jl = (1.0 - smoothstep(jw * 0.45, jw, je)) * smoothstep(0.003, 0.01, spx) * (0.75 + 0.25 * chipN);
    col *= 1.0 - 0.62 * jl;
    stAO = min(stAO, 1.0 - 0.45 * jl);
  }
  col = mix(col, col * 1.25, smoothstep(0.82, 0.9, chipN) * (1.0 - smoothstep(0.0, 0.04, edge)) * 0.6);
  // the waterline: black-green algae with a ragged top, wet stone beneath, a damp greening band above, and drips
  float side = 1.0 - top;
  float algTop = 0.32, alg = 0.0, wn = 0.5;
  if (side > 0.01 && y < 1.4) {
    wn = lrNoise(wq.xz * 1.4 + 3.0) * 0.6 + lrNoise(wq.xz * 5.0) * 0.4;
    algTop = 0.22 + 0.2 * wn;
    alg = smoothstep(algTop, algTop - 0.07, y) * side;
    float damp = smoothstep(algTop + 0.35 + 0.35 * wn, algTop, y) * (1.0 - alg) * side;
    float drip = smoothstep(0.62, 0.85, lrNoise(vec2((vLP.x + vLP.z) * 5.0 + vVar.z * 41.0, y * 0.6))) * smoothstep(algTop + 0.9, algTop, y) * side;
    vec3 algC = mix(vec3(0.028, 0.04, 0.022), vec3(0.06, 0.08, 0.03), lrNoise(wq.xz * 6.0 + y * 4.0));
    col = mix(col, col * vec3(0.66, 0.78, 0.6), clamp(damp * 0.8 + drip * 0.5, 0.0, 1.0));
    col = mix(col, algC, alg * 0.93);
  }
  col *= mix(1.0, 0.55, smoothstep(0.02, -0.25, y));
  stR = mix(stR, 0.32, max(alg, smoothstep(0.1, -0.1, y)));
  // the water's edge: a film as high as the ripples lap, rising and falling with them, and soaked stone just above;
  // in a freeze the water lies still and the line with it
  float stillW = smoothstep(0.3, 0.85, uSnow);
  float uAl = dot(wq.xz, normalize(vWT.xz + 1e-5));
  stLap = 0.006 + (0.03 + 0.016 * sin(uTime * 1.25 + uAl * 0.8) + 0.009 * sin(uTime * 2.7 - uAl * 2.3 + vVar.z * 6.0)) * (1.0 - 0.8 * stillW);
  if (y < stLap + 0.3) {
    float film = smoothstep(stLap + 0.008, stLap - 0.004, y);
    float soak = smoothstep(stLap + 0.05 + 0.12 * wn, stLap, y) * (1.0 - film);
    col *= (1.0 - 0.45 * film) * (1.0 - 0.25 * soak);
    stR = mix(stR, 0.1, film);
    stR = mix(stR, min(stR, 0.38), soak);
  }
  // what runs out of the joints: white lime bloom under the coping, dark water stains lower down, each streak
  // starting at the joint above its stone and thinning out down the face
  if (side > 0.5 && (kind == 0.0 || kind == 4.0) && y > 0.0) {
    float fpx = length(fwidth(wq));
    float fine = 1.0 - smoothstep(0.012, 0.04, fpx);
    float lx = vLP.x + vLP.z + vVar.z * 11.0;
    float dTop = 0.5 * vSz.y - vLP.y;
    float b1 = lrNoise(vec2(lx * 2.7, 0.5));
    float f1 = mix(0.5, smoothstep(0.3, 0.7, lrNoise(vec2(lx * 19.0, dTop * 1.5))), fine);
    float bloomS = smoothstep(0.6, 0.8, b1) * f1 * exp(-dTop / (0.06 + 0.3 * b1)) * smoothstep(LANE_Y - 1.0, LANE_Y - 0.35, y);
    col = mix(col, vec3(0.66, 0.66, 0.61), bloomS * 0.6);
    float b2 = lrNoise(vec2(lx * 3.3 + 5.0, 1.7));
    float f2 = mix(0.5, smoothstep(0.25, 0.75, lrNoise(vec2(lx * 13.0 + 3.0, dTop * 0.9))), fine);
    float runS = smoothstep(0.55, 0.78, b2) * f2 * exp(-dTop / (0.12 + 0.45 * b2)) * (1.0 - bloomS);
    col = mix(col, col * vec3(0.58, 0.56, 0.5), runS * 0.75);
  }
  // drain outlets in the wall face, the wet trail each leaves down the stones below it, and rust under the iron
  // mooring rings (vExt.y: 1 square outlet, 2 round, 3 trail, 4 rust; vExt.z: its centre along the stone)
  if (vExt.y > 0.5 && kind == 0.0 && vLN.z < -0.5) {
    float dx = vLP.x - vExt.z;
    float ty = vExt.y;
    float wob = (lrNoise(vec2(y * 5.0, vExt.z * 7.0 + vVar.z * 3.0)) - 0.5) * 0.05;
    if (ty < 3.5) {
      float dm = ty < 2.5 ? -0.055 - vLP.y : 0.765 - y;
      float trail = (1.0 - smoothstep(0.05 + 0.05 * dm, 0.08 + 0.08 * dm, abs(dx + wob * dm))) * smoothstep(-0.02, 0.03, dm);
      float core = 1.0 - smoothstep(0.0, 0.03 + 0.03 * dm, abs(dx + wob * dm));
      col = mix(col, col * vec3(0.42, 0.46, 0.38), trail * 0.85);
      col = mix(col, vec3(0.03, 0.05, 0.025), core * trail * 0.5 * smoothstep(0.2, 0.5, dm));
      stR = mix(stR, 0.16, trail * max(uWet, 0.45));
      if (ty < 2.5) {
        vec2 q = vec2(dx, vLP.y - 0.02);
        float d = ty < 1.5 ? max(abs(q.x) - 0.1, abs(q.y) - 0.075) : length(q) - 0.082;
        float hole = 1.0 - smoothstep(-0.003, 0.002, d);
        float rim = smoothstep(-0.028, 0.0, d) * (1.0 - smoothstep(0.0, 0.022, d));
        // two stone bars stand in the square ones; of the bore only its wet floor catches any light
        float bars = ty < 1.5 ? 1.0 - smoothstep(0.009, 0.013, abs(abs(q.x) - 0.036)) : 0.0;
        stSill = max(smoothstep(-0.02, -0.07, q.y) * 0.3, bars * 0.55);
        vec3 inC = vec3(0.004, 0.005, 0.004) + col * stSill;
        col *= 1.0 - 0.3 * rim;
        col = mix(col, inC, hole);
        stHole = hole;
        stTilt += normalize(q + 1e-4) * rim * 1.3;
        stR = mix(stR, 0.9, hole);
      }
    } else {
      float dm = 0.72 - y;
      float rust = (1.0 - smoothstep(0.02 + 0.03 * dm, 0.04 + 0.05 * dm, abs(dx + wob * dm))) * smoothstep(-0.02, 0.02, dm) * exp(-max(dm, 0.0) / 0.22);
      col = mix(col, col * vec3(0.95, 0.55, 0.3), rust * 0.75);
    }
  }
  // moss in the joints and on the low corners of the tops; lichen rosettes on the old faces
  float mossN = lrNoise(wq.xz * 1.1 + wq.y * 0.7) * 0.6 + lrNoise(wq.xz * 4.2 + wq.y * 3.0) * 0.4;
  float mossB = 0.12 * smoothstep(1.0, 0.3, y) + 0.12 * smoothstep(0.2, -0.6, stNG.z) - 0.06 * smoothstep(0.2, 0.7, stNG.z);
  // in tufts along a joint, not a ruled green line down every one
  float jm = (1.0 - smoothstep(0.0, 0.014 + 0.045 * mossN, edge)) * smoothstep(0.42 - mossB, 0.7 - mossB, mossN + vVar.y * 0.35);
  jm = max(jm, jf * (1.0 - smoothstep(0.004, 0.03, jd)) * smoothstep(0.42 - mossB, 0.66 - mossB, mossN) * stNear);
  float tm = top * smoothstep(0.6, 0.78, mossN) * vVar.y * (kind == 2.0 ? (1.0 - path) : 1.0);
  float moss = clamp(jm + tm, 0.0, 1.0) * smoothstep(algTop, algTop + 0.25, y) * (1.0 - alg) * (1.0 - wornB) * (1.0 - stBrk);
  vec3 mossC = mix(vec3(0.045, 0.07, 0.02), vec3(0.12, 0.155, 0.045), lrNoise(wq.xz * 11.0 + wq.y * 9.0));
  mossC *= sp * vec3(1.05, 1.08, 0.95) + su + au * vec3(1.15, 1.0, 0.75) + wi * vec3(0.8, 0.82, 0.75);
  col = mix(col, mossC, moss * 0.88);
  float lk = smoothstep(0.6, 0.76, lrNoise(wq.xz * 0.55 + wq.y * 0.9 + vVar.z * 9.0)) * (0.25 + 0.75 * vVar.y) * smoothstep(algTop + 0.3, algTop + 0.6, y);
  vec3 lich = bx(tLich, 1.7, off * 1.4).rgb;
  col = mix(col, mix(col, lich * vec3(0.95, 1.0, 0.92), 0.8), lk * 0.6 * (1.0 - walk * 0.7) * (1.0 - wornB) * (1.0 - stBrk));
  if (kind == 2.0 && vExt.w > 0.5) {
    // the bed between the slabs: grit and trodden dirt, moss where the damp stays, darker after rain
    float g = lrNoise(wq.xz * 140.0), mg = smoothstep(0.42, 0.62, lrNoise(wq.xz * 1.4 + 5.0) * 0.6 + lrNoise(wq.xz * 9.0) * 0.4);
    col = mix(vec3(0.085, 0.075, 0.06), vec3(0.17, 0.155, 0.125), g);
    col = mix(col, mix(vec3(0.035, 0.055, 0.014), vec3(0.1, 0.135, 0.035), g), mg * (1.0 - 0.75 * path));
    stR = 0.95; stTilt = vec2(g - 0.5, lrNoise(wq.zx * 140.0) - 0.5) * 0.8; stWalk = 0.0; stGlint = 0.0; stAO = 0.7;
  } else if (kind == 2.0) {
    // lane slabs: soil and leaf litter where the lane meets the houses, damp and puddled toward the water, a crack
    // across the odd slab
    float landK = smoothstep(2.3, 3.0, across) * top;
    col = mix(col, col * vec3(0.72, 0.66, 0.58), landK * smoothstep(0.35, 0.7, lrNoise(wq.xz * 2.0)));
    float nearW = 1.0 - smoothstep(0.7, 1.6, across);
    col *= 1.0 - 0.22 * nearW * smoothstep(0.3, 0.7, lrNoise(wq.xz * 0.8 + 2.0));
    float pn = lrNoise(wq.xz * 0.9 + 7.0) * 0.7 + lrNoise(wq.xz * 3.1) * 0.3;
    float inner = smoothstep(0.03, 0.08, edge) * top;
    float hollow = smoothstep(0.68, 0.72, pn) * inner * (0.35 + 0.65 * nearW);
    col *= 1.0 - 0.28 * hollow;
    stR = mix(stR, 0.45, hollow);
    // standing water: the hollows fill as the rain goes on; after it the water draws back from their rims, leaving a
    // damp margin, and the deepest hold it longest
    float lvl = clamp((uPud - 0.3) / 0.7, 0.0, 1.0);
    if (uPud > 0.01) {
      float thr = 0.76 - 0.14 * lvl - 0.04 * nearW;
      float aw = fwidth(pn) * 0.7 + 0.002;
      float pud = smoothstep(thr - aw, thr + aw, pn) * inner * smoothstep(0.0, 0.06, lvl);
      float rimW = smoothstep(thr - 0.08, thr, pn) * (1.0 - pud) * inner * clamp(uPud * 1.4, 0.0, 1.0);
      col *= 1.0 - 0.3 * rimW;
      stR = mix(stR, 0.4, rimW);
      stPuddle = pud;
      // drops landing in them, rings spreading; past a pixel the size of a ring they only roughen the mirror
      float rk = 1.0 - smoothstep(0.004, 0.012, spx);
      if (uRain > 0.01 && rk > 0.0 && pud > 0.01) stTiltP = stRings(wq.xz, uTime) * uRain * 1.1 * rk * pud;
      stR = mix(stR, 0.03 + 0.1 * uRain * (1.0 - rk), pud);
    }
    // in the rain the joints run with water, glinting as it moves down toward the canal
    float jt = (1.0 - smoothstep(0.004, 0.03, edge)) * top * uWet;
    if (jt > 0.01) {
      col *= 1.0 - 0.3 * jt;
      float run = smoothstep(0.5, 0.78, lrNoise(vec2(across * 6.0 + uTime * 2.4, vLP.x * 4.0 + vVar.z * 9.0)));
      stR = mix(stR, mix(0.12, 0.03, run * uRain), jt);
    }
    // snow: a track trodden down the middle of the lane, where people walk (life.js keeps them about 1.7 m from the
    // wall), packed grey and patched through to the stone, its edges pocked with footprints
    if (uSnow > 0.01) {
      vec2 la = normalize(vWT.xz + 1e-5);
      float ua = dot(wq.xz, la);
      float dc = across - 1.75 - (lrNoise(vec2(ua * 0.09, 3.0)) - 0.5) * 0.7;
      float trk = 1.0 - smoothstep(0.26, 0.6, abs(dc) + (lrNoise(wq.xz * 2.5) - 0.5) * 0.28);
      float fp = 0.0;
      float fk = 1.0 - smoothstep(0.012, 0.035, spx);
      if (fk > 0.0) {
        for (int i = 0; i < 2; i++) {
          float sd = float(i) * 2.0 - 1.0;
          float cell = floor(ua / 0.36 + float(i) * 0.5);
          float h = lrHash12(vec2(cell, float(i) + 3.0));
          float uc = (cell + 0.5 + (h - 0.5) * 0.3 - float(i) * 0.5) * 0.36;
          float lr = mod(cell, 2.0) * 2.0 - 1.0;
          vec2 d = vec2((ua - uc) * sd, dc - sd * 0.4 - lr * 0.09 - (fract(h * 7.0) - 0.5) * 0.14);
          // a boot sole: the ball and the heel, narrower between
          float e = min(length((d - vec2(0.045, 0.0)) / vec2(0.085, 0.046)), length((d + vec2(0.085, 0.0)) / vec2(0.048, 0.04)));
          fp = max(fp, (1.0 - smoothstep(0.75, 1.0, e)) * step(0.3, fract(h * 13.0)));
        }
      }
      fp = mix(0.12 * smoothstep(0.7, 0.2, abs(abs(dc) - 0.4)), fp, fk);
      float trod = clamp(trk + fp * 0.8, 0.0, 1.0) * (kind == 2.0 && vExt.w < 0.5 ? 1.0 - vExt.z : 1.0);
      // the snow cover (engine/patch.js) is near full from a third of the fall on, and keeps a dusting at none: the track takes the
      // fall down below nothing
      stSnowMul = mix(1.0, -0.6, smoothstep(0.12, 0.5, trod));
      // the track: packed grey snow worn through in places to wet stone; a print is pressed snow, a little darker
      // packed snow goes grey with grit and meltwater; it wears through to the wet stone in patches
      float packN = smoothstep(0.25, 0.62, lrNoise(wq.xz * 1.8 + 4.0) * 0.6 + lrNoise(wq.xz * 6.0) * 0.4);
      vec3 packedC = vec3(0.34, 0.355, 0.375) * (0.84 + 0.32 * lrNoise(wq.xz * 4.0));
      vec3 trackC = mix(col * 0.55, packedC, mix(packN, 0.9, fp * (1.0 - trk)));
      col = mix(col, trackC, trod * smoothstep(0.1, 0.5, uSnow));
      // packed snow is matte; only the stone it wears through to is wet enough to shine
      stR = mix(stR, mix(0.42, 0.72, packN), trod * uSnow);
    }
    float crack = step(fract(vVar.z * 3.7), 0.1) * (1.0 - smoothstep(0.002, 0.005, abs(vLP.x - (fract(vVar.z * 11.0) - 0.5) * vSz.x * 0.6 + (lrNoise(vec2(vLP.z * 3.0, vVar.z * 9.0)) - 0.5) * 0.12)));
    col *= 1.0 - 0.55 * crack * top * (1.0 - smoothstep(6.0, 18.0, distance(cameraPosition, wq)));
  }
  if (kind == 3.0) {
    // steps: worn hollow in the middle of each tread, wet toward the water
    col *= mix(1.0, 0.75, smoothstep(0.7, 0.0, y));
  }
  if (kind == 4.0 && vLN.z < -0.5) {
    // the mooring stone's carved face: a sunken panel with rounded corners, and in it the rope hole bridged by a
    // stone bar, so the hole shows as two dark crescents
    vec2 q = vLP.xy;
    vec2 pd = abs(q) - vec2(0.12, 0.095);
    float panel = length(max(pd + 0.03, 0.0)) + min(max(pd.x, pd.y) + 0.03, 0.0) - 0.03;
    float inside = 1.0 - smoothstep(-0.006, 0.0, panel);
    float rimT = smoothstep(-0.018, 0.0, panel) * (1.0 - smoothstep(0.0, 0.012, panel));
    vec2 hq = (q - vec2(0.0, 0.005)) / vec2(0.07, 0.055);
    float hole = 1.0 - smoothstep(0.85, 1.0, length(hq));
    float bar = 1.0 - smoothstep(0.24, 0.34, abs(hq.y));
    col *= mix(1.0, 0.72, inside);
    col = mix(col, vec3(0.012, 0.012, 0.01), hole * (1.0 - bar));
    col *= 1.0 - 0.35 * bar * hole * smoothstep(0.0, 0.3, -hq.y);
    stTilt = normalize(q + 1e-4) * rimT * 1.4 + vec2(0.0, -hq.y) * bar * hole * 0.9;
    // an iron ring hangs from the bar: rust has run from it down the carving
    if (vExt.y > 0.5) {
      float dm = -0.05 - q.y;
      float rust = (1.0 - smoothstep(0.015 + 0.04 * dm, 0.03 + 0.06 * dm, abs(q.x + (lrNoise(vec2(q.y * 9.0, vVar.z * 5.0)) - 0.5) * 0.03))) * smoothstep(-0.01, 0.02, dm) * (1.0 - hole);
      col = mix(col, col * vec3(0.95, 0.55, 0.3), rust * 0.7);
    }
  }
  // after dusk the granite takes the damp of the evening air: what is walked on and the steps down to the water keep a
  // faint sheen, uneven slab to slab, for the lamp pools to catch. Far off, at grazing angles, it would only mirror the
  // sky, so it keeps near
  float dew = uNight * top * (1.0 - stPuddle) * (1.0 - 0.75 * smoothstep(25.0, 90.0, distance(cameraPosition, wq)));
  if (dew > 0.01) {
    float dn = lrNoise(wq.xz * 0.55 + 3.0) * 0.6 + lrNoise(wq.xz * 2.1 - 1.0) * 0.4;
    float dk = dew * (0.45 + 0.55 * smoothstep(0.3, 0.72, dn)) * (kind == 3.0 ? 1.0 : (kind == 2.0 || kind == 1.0 ? 0.85 : 0.4));
    stR = mix(stR, min(stR, mix(0.3, 0.46, 1.0 - dn) + 0.06 * (1.0 - walk)), dk);
    col *= 1.0 - 0.07 * dk;
  }
  // the rubbed band is polished smooth
  stR = mix(stR, 0.45, wornB * 0.85);
  // the rain's film on walked stone fills its grain; the patch's wetness gives the gloss
  float filmW = uWet * walk * (1.0 - stPuddle) * (1.0 - 0.6 * smoothstep(30.0, 120.0, distance(cameraPosition, wq)));
  stBump *= 1.0 - 0.5 * filmW;
  col *= 1.0 - 0.12 * filmW;
  // puddles: the stone under the water is wet-dark; the mirror is laid over it in the light hook
  col = mix(col, col * 0.62, stPuddle);
  stBump *= 1.0 - stPuddle;
  // a drain's mouth is a hole into the dark: nothing laid over the face above reaches into it
  col = mix(col, vec3(0.005, 0.006, 0.005) + col * stSill, stHole);
  stBump *= 1.0 - stHole;
  diffuseColor.rgb = col;
}
`;
const STONE_NORMAL = /* glsl */ `
{
  vec2 off = vec2(vVar.z * 17.3, vVar.z * 9.1);
  vec3 nb = (bx(tGrainN, 1.3, off).xyz * 2.0 - 1.0) * 0.55 + (bx(tMacroN, 2.7, off * 0.6).xyz * 2.0 - 1.0) * 0.45;
  vec2 tb = (nb.xy + stTilt) * stBump + stTiltP;
  vec3 nW = inverseTransformDirection(normal, viewMatrix);
  if (stFlat > 0.0) nW = normalize(mix(nW, vec3(0.0, 1.0, 0.0), stFlat));
  if (stBrk > 0.0) nW = normalize(mix(nW, stNG, stBrk));
  vec3 pN = normalize(vWT * tb.x + vWB * tb.y + nW * max(nb.z, 0.3));
  // standing water lies level whatever the stone under it does; only its ripples tilt it
  if (stPuddle > 0.0) pN = normalize(mix(pN, normalize(vec3(0.0, 1.0, 0.0) + vWT * stTiltP.x + vWB * stTiltP.y), stPuddle));
  normal = normalize((viewMatrix * vec4(pN, 0.0)).xyz);
  roughnessFactor = stR;
}
`;
const STONE_LIGHT = /* glsl */ `
{
  // deep in a joint neither sky nor sun reaches (the shadow map is too coarse to know)
  reflectedLight.indirectDiffuse *= stAO;
  reflectedLight.indirectSpecular *= stAO;
  reflectedLight.directDiffuse *= mix(1.0, stAO, 0.8);
  reflectedLight.directSpecular *= stAO;
  // mica: a flake flashes when it lies square to the half-way between sun and eye; only a raking sun makes that
  // likely for flakes lying near the face
  if (stGlint > 0.0 && uSunDir.y > 0.02) {
    float ndl = dot(lrNW, uSunDir);
    float graze = smoothstep(0.0, 0.08, ndl) * (1.0 - smoothstep(0.25, 0.6, ndl));
    vec3 nf = normalize(lrNW + vWT * stGlT.x + vWB * stGlT.y);
    float gs = pow(max(dot(nf, normalize(uSunDir + normalize(cameraPosition - vLrWP))), 0.0), 500.0);
    reflectedLight.directSpecular += uSunCol * (lrShadow * stGlint * graze * gs * 9.0);
  }
  // under rain cloud the sun is no disc, so it leaves no highlight on the wet stone
  reflectedLight.directSpecular *= 1.0 - 0.95 * smoothstep(0.0, 0.5, uRain);
  // the sky does not see into a drain
  reflectedLight.indirectDiffuse *= 1.0 - 0.95 * stHole * (1.0 - stSill);
  reflectedLight.indirectSpecular *= 1.0 - stHole;
  reflectedLight.directSpecular *= 1.0 - stHole;
  // puddles mirror what stands over them: the ray off the water is looked up in the canal's mirror image, taking what
  // it meets to lie some metres off (the sky is far enough for any guess)
  if (stPuddle > 0.01) {
    vec3 V = normalize(cameraPosition - vLrWP);
    vec3 Nw = inverseTransformDirection(normal, viewMatrix);
    vec3 R = reflect(-V, Nw);
    R.y = max(R.y, 0.03);
    vec4 c = uPudReflMat * vec4(vLrWP + R * (8.0 + length(cameraPosition - vLrWP) * 0.45), 1.0);
    vec2 ruv = c.xy / c.w;
    vec3 refl = min(texture2D(tPudRefl, clamp(ruv, 0.002, 0.998)).rgb, vec3(32.0));
    float inside = smoothstep(0.0, 0.03, min(min(ruv.x, ruv.y), min(1.0 - ruv.x, 1.0 - ruv.y)));
    refl = mix(lrSkyRadiance(R, 0.0), refl, inside);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(Nw, V), 0.0), 5.0);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, refl * F, stPuddle);
    // (the lamps lie in it whole; the sun half, and the moon next to not at all: from afar it broke up into white squares)
    reflectedLight.directSpecular = mix(reflectedLight.directSpecular, lrLampS + max(reflectedLight.directSpecular - lrLampS, vec3(0.0)) * mix(0.5, 0.06, uNight), stPuddle);
    reflectedLight.directDiffuse *= 1.0 - F * stPuddle;
    reflectedLight.indirectDiffuse *= 1.0 - F * stPuddle;
  }
  // wet stone at night: what glows (lanterns, lit windows, boat lamps) lies on it in the long smears wet paving gives,
  // the rain's film a rough mirror for the lights alone; the dew of a clear night leaves a faint trace of the same
  float wetM = (uWet + 0.18 * uNight) * stWalk * (1.0 - stPuddle) * (1.0 - stHole) * uLampOn;
  if (wetM > 0.01) {
    vec3 V = normalize(cameraPosition - vLrWP);
    vec3 Nw = inverseTransformDirection(normal, viewMatrix);
    vec3 R = reflect(-V, Nw);
    R.y = max(R.y, 0.03);
    vec4 c = uPudReflMat * vec4(vLrWP + R * (8.0 + length(cameraPosition - vLrWP) * 0.45), 1.0);
    vec2 ruv = c.xy / c.w;
    float inside = smoothstep(0.0, 0.03, min(min(ruv.x, ruv.y), min(1.0 - ruv.x, 1.0 - ruv.y)));
    vec3 st = min(texture2D(tPudStreak, clamp(ruv, 0.002, 0.998)).rgb, vec3(8.0)) * inside;
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(Nw, V), 0.0), 5.0);
    // (the film of rain lies over the grain and throws the lamps back from much steeper than dry stone does)
    reflectedLight.indirectSpecular += st * mix(F * 5.0, 0.16 + F * 6.0, uWet) * wetM * stAO;
  }
  // sunlight thrown up off the water: a shimmer on the walls facing the sun, just above the water, plainest where the
  // wall itself is in shade (under a bridge) and only where the water in front of it is in sun. Its mean is the
  // water's reflectance at the sun's angle times the sun the wall would get, raised threefold: the eye takes in the
  // bright lines, not their mean
  // (the sun's: the moon is far too faint to draw on a wall)
  if (uSunDir.y > 0.03 && uNight < 0.95 && vLrWP.y > -0.02 && vLrWP.y < 1.35 && abs(lrNW.y) < 0.5) {
    float facing = dot(lrNW.xz, uSunDir.xz);
    if (facing > 0.0) {
      float lit = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
        vec3 sc = vCausSC.xyz / vCausSC.w;
        if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0)
          lit = texture(directionalShadowMap[0], vec3(sc.xy, sc.z + directionalLightShadows[0].shadowBias));
      #endif
      float hK = smoothstep(stLap, stLap + 0.05, vLrWP.y) * (1.0 - smoothstep(0.2, 1.1, vLrWP.y));
      float calmK = (1.0 - uNight) * (1.0 - 0.85 * uRain) * (1.0 - 0.75 * smoothstep(0.3, 0.85, uSnow));
      float k = lit * hK * calmK;
      if (k > 0.01) {
        float uA = dot(vLrWP.xz, normalize(vWT.xz + 1e-5));
        float pat = min(stCaustic(vec2(uA, vLrWP.y * 1.5) * 5.2 - 250.0, uTime * 0.55 + 23.0) / 0.056, 7.0);
        pat = mix(pat, 1.0, smoothstep(0.012, 0.045, length(fwidth(vLrWP))));
        float Fw = 3.0 * (0.06 + 0.98 * pow(1.0 - uSunDir.y, 5.0));
        reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * uSunCol * (facing * Fw * k * pat);
      }
    }
  }
}
`;

export function stoneMaterial(tex) {
  const T = (id) => tex[id];
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  patch(mat, {
    key: 'canal-stone',
    // lanterns are all dark by day: skip their loop then
    onShader: (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace(/lrLamps\(vLrWP, lrNW, ([0-9.]+)\)/, '(uLampOn > 0.01 ? lrLamps(vLrWP, lrNW, $1) : vec3(0.0))')
        // trodden snow on the lane: the map hook says how much may settle
        .replace('float lrSnowK = 1.000 * uSnow;', 'float lrSnowK = 1.000 * uSnow * stSnowMul;');
    },
    snow: 1,
    wet: 0.85,
    uniforms: {
      tGrain: { value: T('granular_concrete_diff') }, tGrainN: { value: T('granular_concrete_nor') },
      tMacro: { value: T('rock_boulder_dry_diff') }, tMacroN: { value: T('rock_boulder_dry_nor') },
      tLich: { value: T('mossy_rock_diff') }, tWorn: { value: T('concrete_floor_worn_001_diff') },
      uPud: PUD, tPudRefl: PUDDLE_REFL.tex, uPudReflMat: PUDDLE_REFL.mat, tPudStreak: PUDDLE_REFL.streak,
    },
    vertexHead: STONE_VERT_HEAD,
    fragHead: STONE_FRAG_HEAD.replace('uniform sampler2D', `#define LANE_Y ${LAND_Y.toFixed(2)}\nuniform sampler2D`),
    hooks: { vertex: STONE_VERT, vertexPost: STONE_VERT_POST, map: STONE_MAP, normal: STONE_NORMAL, light: STONE_LIGHT },
  });
  return mat;
}

export function stoneDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nfloat lrHash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }\n${STONE_VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nif (aVar.w == 2.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }\ntransformed = stoneShape(normal);`);
  };
  m.customProgramCacheKey = () => 'canal-stone-depth';
  return m;
}
