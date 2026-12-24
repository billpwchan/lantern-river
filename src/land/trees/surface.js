// How leaves and bark meet the light and the wind: each spray lit for itself, thinned at the lens, gone where a house
// needs to be seen.
import * as THREE from 'three';
import { U } from '../../engine/uniforms.js';
import { patch } from '../../engine/patch.js';
import { WIND_GLSL, UNIFORMS_GLSL, NOISE } from '../../engine/glsl.js';
import { CELL, SPRAY, FLOWER_ID } from '../foliage.js';
import { FARF, LOD_NEAR, LOD_BAND, LOD_XFAR, LOD_XBAND, LOCK_REP, ACROSS_M } from './species.js';

// ------------------------------------------------------------------ materials
export const PX_H = { value: 0 };
// trees that have stepped out of the eye's way (trees.update): where each stands (x, z) and how far it has gone (0..1)
export const ASIDE_N = 6;
export const ASIDE = { value: Array.from({ length: ASIDE_N }, () => new THREE.Vector3(1e6, 1e6, 0)) };
const TREE_VERT_HEAD = /* glsl */ `
attribute vec4 aTree;
attribute vec3 aLeaf;
attribute vec4 aAcross;
attribute vec4 aAlong;
uniform vec3 uAside[${ASIDE_N}];
uniform float uLrPxH; // height of the target being drawn, px
varying float vLrW; // drawn width over true width: a strip widened to a pixel shows its true share of it
varying vec4 vTree;
varying vec2 vTUv;
varying vec3 vLeaf;
varying vec3 vLod; // continuous LOD level at this distance (0 near .. 2 distant), this build's tier, the tree's random
${WIND_GLSL}
`;
const TREE_VERT = /* glsl */ `
{
  vTree = aTree; vTUv = uv; vLeaf = aLeaf;
  mat4 tM = mat4(1.0);
  #ifdef USE_BATCHING
    tM = batchingMatrix;
  #endif
  vec3 root = (modelMatrix * vec4(tM[3].xyz, 1.0)).xyz;
  float tier = floor(aTree.z / ${FARF} + 0.01);
  float kind = aTree.z - ${FARF} * tier;
  float rnd = fract(sin(dot(root.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float eyeD = distance(root, uViewPos);
  float lodL = smoothstep(${(LOD_NEAR - LOD_BAND).toFixed(1)}, ${(LOD_NEAR + LOD_BAND).toFixed(1)}, eyeD) + smoothstep(${(LOD_XFAR - LOD_XBAND).toFixed(1)}, ${(LOD_XFAR + LOD_XBAND).toFixed(1)}, eyeD);
  // the mirror and the shadow map each draw one build per tree, picked on the CPU (trees.update): nothing to dither
  if (cameraPosition.y < 0.0 || projectionMatrix[3][3] > 0.5) lodL = tier;
  // one that stands in the way goes whole, in a moment, and keeps its shadow and its reflection
  else for (int i = 0; i < ${ASIDE_N}; i++)
    if (uAside[i].z > 0.0 && abs(uAside[i].x - tM[3].x) + abs(uAside[i].y - tM[3].z) < 0.02) lodL = tier + min(uAside[i].z, 1.0) * 1.01;
  vLod = vec3(lodL, tier, rnd);

  vec2 wd = normalize(uWind.xy);
  vec3 wdir = vec3(wd.x, 0.0, wd.y);
  float gust = lrGust(root.xz);
  float ws = uWind.z * (0.45 + 0.9 * gust);
  float sc = length(tM[0].xyz);
  float h = max(aLeaf.z > -0.5 ? aLeaf.z : transformed.y, 0.0) * sc;
  // the whole tree leans downwind and rocks, more the higher up
  float rock = sin(uTime * 0.7 + rnd * 6.28) * 0.6 + sin(uTime * 1.31 + rnd * 2.1) * 0.4;
  vec3 w = wdir * (h * h * 0.0018) * (ws * 1.3 + rock * (0.12 + ws * 0.5));
  // ivy and wisteria are held to their wall or parapet: their leaves flutter, nothing more
  if ((kind > 13.5 && kind < 16.5) || (kind > 20.5 && kind < 21.5)) w = vec3(0.0);
  float ph = aTree.y + uTime * (1.0 + 0.2 * rnd);
  if (kind < 1.5) {
    // a hanging strand swings like a pendulum from where it hangs, pushed downwind, tips most
    float k = aTree.x;
    float swing = sin(ph * 0.9) * (0.16 + ws * 0.5) + sin(ph * 2.1 + 1.7) * 0.05;
    w += wdir * k * (ws * 0.8 + swing) + vec3(-wd.y, 0.0, wd.x) * k * sin(ph * 0.63 + 2.0) * (0.08 + ws * 0.3);
    w.y += k * k * 0.08 * abs(swing);
  } else if (kind < 9.5 || (kind > 13.5 && kind < 14.5) || (kind > 15.5 && kind < 20.5)) {
    // sprays flutter
    float fl = (0.2 + ws) * aTree.x;
    w += vec3(sin(ph * 3.1), sin(ph * 2.3) * 0.6, cos(ph * 2.7)) * 0.03 * fl + wdir * sin(ph * 1.3) * 0.05 * fl;
  } else if (kind < 13.5 || kind > 21.5) {
    w += wdir * sin(ph * 1.2) * aTree.x * (0.04 + ws * 0.2);
  }
  transformed += inverse(mat3(tM)) * w;

  // a leaf strip or card narrower on screen than a pixel flickers as the view moves: widen it across its own
  // length to a pixel, facing the eye, and thin its cover by as much (not in the shadow map's square view)
  vLrW = 1.0;
  if (aAcross.w > 0.0 && projectionMatrix[3][3] < 0.5 && uLrPxH > 0.0) {
    mat3 mW = mat3(modelMatrix) * mat3(tM);
    vec3 vd = (modelMatrix * (tM * vec4(transformed, 1.0))).xyz - cameraPosition;
    float dist = length(vd);
    vec3 Wd = cross(vd / dist, mW * aAlong.xyz);
    float wl = length(Wd);
    if (wl > 1e-3) {
      Wd /= wl;
      float e = dot(mW * (aAcross.xyz * aAcross.w * ${ACROSS_M.toFixed(1)}), Wd);
      float halfPx = dist / (projectionMatrix[1][1] * uLrPxH);
      if (abs(e) < halfPx) {
        transformed += inverse(mW) * (Wd * (sign(e + 1e-6) * halfPx - e));
        vLrW = abs(e) / halfPx;
      }
    }
  }
}
`;

// the species added later (kind 16 on): what of a texel stays on the tree this season (x leaf, y flower, z twig), by
// the atlas cell it comes from. Flower ids: FLOWER_ID in foliage.js
const KEEP_NEW = /* glsl */ `
const float LR_FLO = ${FLOWER_ID.lo.toFixed(3)}, LR_FSPAN = ${FLOWER_ID.span.toFixed(3)}, LR_FSPLIT = ${FLOWER_ID.split.toFixed(3)};
float lrCell(vec2 cuv) { return floor(cuv.x) + ${SPRAY.cx.toFixed(1)} * floor(cuv.y); }
vec3 lrKeepNew(float kind, float cellI, float id) {
  float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
  bool flowerCell = abs(cellI - ${CELL.wisteria}.0) < 0.5 || abs(cellI - ${CELL.magnolia}.0) < 0.5 || abs(cellI - ${CELL.crab}.0) < 0.5;
  // wisteria: racemes in spring, a few leaflets unfolding with them; leafy summer, yellowing autumn, bare winter
  if (kind < 16.5) return flowerCell ? vec3((sp + su * 0.5 + au * 0.3) * step(id, 0.5), sp, 1.0) : vec3(sp * step(id, 0.4) + su + au * step(0.25, id), 0.0, 1.0);
  // magnolia: the flowers come on the bare wood before the leaves; its furred buds stand on the twigs all winter
  if (kind < 17.5) return flowerCell ? vec3(0.0, sp, sp + wi) : vec3(sp * step(id, 0.15) + su + au * step(0.2, id), 0.0, 1.0);
  // crabapple: flowers among young leaves
  if (kind < 18.5) return flowerCell ? vec3((sp + su + au * step(0.3, id)) * 0.9, sp, 1.0) : vec3(sp * step(id, 0.5) + su + au * step(0.3, id), 0.0, 1.0);
  // pomegranate: flowers in summer, fruit swelling through it and red in autumn
  if (kind < 19.5) return vec3(sp + su + au * step(0.25, id), id < LR_FSPLIT ? su : au + 0.25 * su, 1.0);
  // maple
  return vec3(1.0 - wi - au * step(id, 0.1), 0.0, 1.0);
}
`;

// shared by the colour and the shadow pass: the texel of the leaf atlas and how much of it is on the tree this season
const FOL_FRAG_HEAD = /* glsl */ `
uniform sampler2D tStrand, tSpray;
varying float vLrW;
varying vec4 vTree;
varying vec2 vTUv;
varying vec3 vLeaf;
varying vec3 vLod;
${KEEP_NEW}
float lrIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// complementary dither between neighbouring builds across each band, so the pair never thins out or doubles up
bool lrLodCut(){ return abs(floor(vLod.x + lrIgn(gl_FragCoord.xy)) - vLod.y) > 0.5; }
float lrFlowShare = 0.0; // share of the texel that is open flower, for the snow
float lrShade = 0.5; // the texel's shade across its leaf, for the snow
// out: rgb albedo, a coverage; lod = atlas mip level; leaf = share of the texel that is leaf; id = which leaf
vec4 lrFoliage(out float lodOut, out float leafOut, out float idOut) {
  float kind = vTree.z - ${FARF} * vLod.y;
  float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
  vec4 tx; vec2 g; vec2 tsz;
  bool blossom = false, plumB = false, osmF = false, seedT = false, magF = false;
  float cellI = -1.0;
  float tipCut = 1.0;
  if (kind < 1.5) {
    float u = vTUv.x, rep = floor(u);
    float col = mod(vLeaf.y + rep * 3.0, 8.0);
    g = vec2(u / 8.0, vTUv.y);
    // a strip of several twigs: each its own length and a little off the even spacing
    float hr = fract(sin((rep + 1.0) * 12.9898 + vTree.y * 78.233) * 43758.5453);
    float fu = clamp(fract(u) + (hr - 0.5) * 0.3 * step(0.5, kind), 0.0, 1.0);
    tipCut = kind > 0.5 ? smoothstep(0.0, 0.04, 0.55 + 0.45 * hr - vLeaf.x) : 1.0;
    tx = textureGrad(tStrand, vec2((col + fu) / 8.0, vTUv.y + rep * 0.37), dFdx(g), dFdy(g));
    tsz = vec2(1024.0);
  } else {
    vec2 cuv = vTUv;
    // a peach in spring wears its blossom sprays, card by card as the season comes on
    if (kind > 3.5 && kind < 4.5 && fract(vTree.y * 7.77) < sp * 1.15) cuv.y += 1.0;
    g = cuv / vec2(${SPRAY.cx.toFixed(1)}, ${SPRAY.cy.toFixed(1)});
    tx = texture2D(tSpray, g);
    tsz = vec2(${SPRAY.cx * SPRAY.cell}.0, ${SPRAY.cy * SPRAY.cell}.0);
    cellI = lrCell(cuv);
    magF = abs(cellI - ${CELL.magnolia}.0) < 0.5;
    blossom = cuv.y > 1.0 && cuv.y < 2.0 && cuv.x > 3.0;
    plumB = cuv.y > 2.0 && cuv.y < 3.0 && cuv.x > 2.0 && cuv.x < 3.0;
    osmF = cuv.y > 2.0 && cuv.y < 3.0 && cuv.x > 3.0;
    seedT = cuv.y > 3.0 && cuv.y < 4.0 && cuv.x > 2.0 && cuv.x < 3.0; // (the magnolia's leaf stands two rows under it)
  }
  vec2 dx = dFdx(g) * tsz, dy = dFdy(g) * tsz;
  lodOut = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8));
  float shade = tx.r, id = tx.g, twig = tx.b, cov = tx.a;
  float flower = smoothstep(0.9, 0.94, id);
  float rnd = vLod.z;
  vec3 leafC, twigC = vec3(0.13, 0.1, 0.07), flowC = vec3(0.0);
  float keepLeaf = 1.0, keepFlow = 0.0, keepTwig = 1.0;
  if (kind < 1.5) {
    // willow: a fresh but greyed yellow-green at Qingming with catkins, a softer mid green in summer, turning gold
    // leaf by leaf, bare in winter
    vec3 young = vec3(0.235, 0.305, 0.105), summer = vec3(0.145, 0.235, 0.075), gold = vec3(0.46, 0.36, 0.06), brown = vec3(0.24, 0.16, 0.06);
    // autumn turns them strand by strand, never all at once
    float turn = smoothstep(-0.06, 0.06, 0.7 * au - id + 0.35 * (fract(vTree.y * 5.31) - 0.5));
    leafC = young * sp + summer * su + mix(mix(summer, vec3(0.3, 0.31, 0.06), 0.8), mix(gold, brown, step(0.8, id)), turn) * au + mix(gold, brown, 0.45) * wi;
    // a few dry leaves hang on into the snow
    keepLeaf = 1.0 - wi * (1.0 - step(0.78, id)) - au * step(id, au * 0.3 - 0.05);
    keepFlow = sp; flowC = vec3(0.35, 0.36, 0.15);
    twigC = mix(vec3(0.16, 0.13, 0.06), vec3(0.3, 0.24, 0.08), wi);
    leafC *= 0.8 + 0.4 * fract(vTree.y * 3.183);
    // some trees a touch yellower, some a touch bluer
    float hue = fract(rnd * 5.7) - 0.5;
    leafC *= vec3(1.0 + 0.14 * hue, 1.0, 1.0 - 0.3 * hue);
  } else if (blossom) {
    // peach in blossom: deep pink at the heart of each flower fading to near white, a few young leaves
    vec3 pink = mix(vec3(0.62, 0.17, 0.24), vec3(0.88, 0.62, 0.66), smoothstep(0.25, 0.7, shade));
    pink = mix(pink, vec3(0.95, 0.82, 0.84), smoothstep(0.75, 1.0, id) * 0.5);
    leafC = id > 0.45 ? (id < 0.52 ? vec3(0.8, 0.55, 0.25) : pink) : vec3(0.2, 0.32, 0.06);
    shade = id > 0.45 ? 0.5 : shade;
    twigC = vec3(0.12, 0.07, 0.05);
  } else if (kind > 15.5) {
    vec3 kp = lrKeepNew(kind, cellI, id);
    keepLeaf = kp.x; keepFlow = kp.y; keepTwig = kp.z;
    float t = clamp((id - LR_FLO) / LR_FSPAN, 0.0, 1.0);
    if (kind < 16.5) {
      // wisteria: lilac racemes, palest where they open at the top, deep violet buds at the tip; fresh yellow-green
      // leaflets in spring, a mid green, then butter yellow; some vines bluer, some pinker
      vec3 green = mix(vec3(0.085, 0.19, 0.04), vec3(0.19, 0.29, 0.07), id * 1.1);
      leafC = mix(green, vec3(0.26, 0.33, 0.07), sp * 0.7);
      leafC = mix(leafC, mix(vec3(0.62, 0.5, 0.1), vec3(0.42, 0.33, 0.08), step(0.6, id)), au * smoothstep(0.05, 0.5, id + 0.25));
      flowC = mix(mix(vec3(0.52, 0.4, 0.8), vec3(0.3, 0.18, 0.62), smoothstep(0.15, 0.7, t)), vec3(0.16, 0.07, 0.42), smoothstep(0.78, 1.0, t));
      float hv = fract(rnd * 3.7) - 0.5;
      flowC *= vec3(1.0 + 0.14 * hv, 1.0, 1.0 - 0.12 * hv);
      twigC = vec3(0.15, 0.13, 0.11);
    } else if (kind < 17.5) {
      // magnolia: white tepals, creamy green at the base on most trees (白玉兰), flushed purple-pink on some (二乔)
      bool blush = fract(rnd * 7.3) > 0.6;
      vec3 tipC = blush ? vec3(0.88, 0.68, 0.76) : vec3(0.9, 0.89, 0.82);
      vec3 baseC = blush ? vec3(0.4, 0.07, 0.25) : vec3(0.6, 0.62, 0.42);
      flowC = mix(baseC, tipC, smoothstep(0.0, blush ? 0.85 : 0.4, t));
      vec3 green = mix(vec3(0.07, 0.15, 0.035), vec3(0.17, 0.26, 0.06), id * 1.1);
      leafC = mix(green, mix(vec3(0.42, 0.3, 0.08), vec3(0.24, 0.15, 0.06), step(0.55, id)), au * smoothstep(0.1, 0.6, id + 0.2));
      twigC = vec3(0.17, 0.16, 0.14);
    } else if (kind < 18.5) {
      // crabapple: rose flowers paling to the heart, carmine buds; young leaves bronze-green, yellow-orange in autumn
      flowC = id < LR_FSPLIT ? mix(vec3(0.8, 0.28, 0.4), vec3(0.95, 0.8, 0.8), smoothstep(0.55, 0.95, shade)) : vec3(0.55, 0.03, 0.1);
      vec3 green = mix(vec3(0.08, 0.17, 0.04), vec3(0.18, 0.27, 0.06), id * 1.1);
      leafC = mix(green, vec3(0.25, 0.2, 0.06), sp * 0.5);
      leafC = mix(leafC, mix(vec3(0.6, 0.32, 0.05), vec3(0.5, 0.12, 0.04), step(0.6, id)), au * smoothstep(0.0, 0.5, id + 0.2));
      twigC = vec3(0.14, 0.08, 0.06);
    } else if (kind < 19.5) {
      // pomegranate: glossy leaves, bronze-red as they come; scarlet flowers in summer, the fruit green, then red
      vec3 green = mix(vec3(0.05, 0.12, 0.025), vec3(0.14, 0.23, 0.05), id * 1.1);
      leafC = mix(green, mix(vec3(0.32, 0.1, 0.04), vec3(0.2, 0.22, 0.05), step(0.5, id)), sp * 0.8);
      leafC = mix(leafC, vec3(0.55, 0.42, 0.07), au * smoothstep(0.2, 0.7, id));
      flowC = id < LR_FSPLIT ? vec3(0.84, 0.07, 0.02) : mix(vec3(0.3, 0.32, 0.08), vec3(0.58, 0.09, 0.05), au);
      twigC = vec3(0.12, 0.1, 0.08);
    } else {
      // Japanese maple: green on most trees, red-purple on some (红枫); in autumn scarlet, crimson and orange by tree
      // and by part of the crown, the shaded heart last
      bool redT = fract(rnd * 4.1) > 0.68;
      vec3 green = mix(vec3(0.09, 0.2, 0.04), vec3(0.2, 0.32, 0.06), id * 1.1);
      green = mix(green, vec3(0.26, 0.34, 0.06), sp * 0.6);
      vec3 purple = mix(vec3(0.2, 0.025, 0.035), vec3(0.36, 0.05, 0.05), id) * mix(1.0, 1.35, sp);
      leafC = redT ? purple : green;
      float hueT = clamp(0.5 + 0.7 * (fract(rnd * 5.3) - 0.5) + 0.9 * (lrNoise(vLrWP.xz * 0.6 + vLrWP.y * 0.5) - 0.5) + 0.3 * (fract(id * 7.31) - 0.5), 0.0, 1.0);
      vec3 auC = mix(mix(vec3(0.5, 0.015, 0.03), vec3(0.76, 0.04, 0.02), smoothstep(0.0, 0.4, hueT)), vec3(0.84, 0.27, 0.02), smoothstep(0.65, 1.0, hueT));
      float turned = smoothstep(0.0, 0.2, 0.95 + 0.1 * fract(rnd * 2.9) - fract(id * 3.9) + (vTree.w - 0.6) * 0.5);
      leafC = mix(leafC, mix(mix(green, vec3(0.5, 0.42, 0.07), 0.5), auC, turned), au);
      twigC = vec3(0.12, 0.1, 0.09);
    }
  } else if (kind < 2.5) {
    // camphor: dark glossy green; in spring a flush of pale new leaves and the odd old one turned red
    vec3 dark = vec3(0.045, 0.095, 0.026), lite = vec3(0.15, 0.24, 0.055);
    leafC = mix(dark, lite, id * 1.1);
    leafC = mix(leafC, vec3(0.26, 0.32, 0.06), sp * smoothstep(0.62, 0.7, id));
    leafC = mix(leafC, vec3(0.32, 0.09, 0.03), sp * step(id, 0.06));
    leafC *= 1.0 - wi * 0.15;
  } else if (kind < 3.5) {
    // osmanthus: the darkest crown in town; in autumn flowers crowd the axils, gold on most trees (金桂), orange on
    // some (丹桂)
    leafC = mix(vec3(0.03, 0.068, 0.02), vec3(0.09, 0.16, 0.04), id * 1.1);
    keepFlow = au; flowC = fract(rnd * 3.31) < 0.62 ? vec3(0.88, 0.58, 0.08) : vec3(0.88, 0.36, 0.05);
  } else if (kind < 4.5) {
    // peach leaves: light green, yellowing and thinning in autumn, gone in winter
    leafC = mix(vec3(0.09, 0.18, 0.04), vec3(0.2, 0.28, 0.06), id * 1.1);
    leafC = mix(leafC, mix(vec3(0.48, 0.3, 0.05), vec3(0.3, 0.15, 0.05), step(0.6, id)), au * smoothstep(0.0, 0.6, au + id * 0.4 - 0.3));
    keepLeaf = 1.0 - wi - au * step(id, 0.35);
    twigC = vec3(0.12, 0.07, 0.05);
  } else if (kind < 5.5) {
    // bamboo: fresh green, a few leaves yellow at any time
    leafC = mix(vec3(0.08, 0.17, 0.04), vec3(0.19, 0.3, 0.06), id * 1.1);
    leafC = mix(leafC, vec3(0.42, 0.36, 0.08), step(0.8, id) * (0.35 + 0.4 * sp));
    twigC = vec3(0.18, 0.2, 0.07);
  } else if (kind < 7.5) {
    // plum: young leaves at Qingming, a mid green in summer, yellowing and thinning in autumn, none in winter; then
    // the blossom on the bare wood, red on most trees, pink on some, white on a few
    leafC = mix(vec3(0.1, 0.2, 0.045), vec3(0.2, 0.29, 0.07), id * 1.1);
    leafC = mix(leafC, vec3(0.2, 0.3, 0.06), sp * 0.5);
    leafC = mix(leafC, mix(vec3(0.42, 0.33, 0.07), vec3(0.3, 0.17, 0.06), step(0.75, id)), au * smoothstep(0.15, 0.6, id));
    keepLeaf = sp + su + au * step(0.5, id);
    twigC = vec3(0.045, 0.034, 0.03);
    if (plumB) {
      flowC = kind < 6.5 ? vec3(0.8, 0.05, 0.1) : fract(rnd * 13.7) < 0.6 ? vec3(0.86, 0.4, 0.5) : vec3(0.84, 0.86, 0.8);
      flowC = mix(flowC, vec3(0.7, 0.55, 0.2), smoothstep(0.9, 0.96, shade));
      keepFlow = wi; keepTwig = wi;
    }
  } else if (kind < 8.5) {
    // Chinese tallow (乌桕): new leaves bronze-red, greening by summer; in autumn leaf by leaf scarlet, crimson and
    // orange, a few yellow or purple, each tree further on or behind; bare in winter but for its white seed
    vec3 green = mix(vec3(0.085, 0.185, 0.045), vec3(0.17, 0.27, 0.06), id * 1.1);
    leafC = mix(green, mix(vec3(0.3, 0.12, 0.05), vec3(0.2, 0.3, 0.07), step(0.3, id)), sp * 0.8);
    // the hue runs crimson, scarlet, orange-red to amber: by tree, by part of the crown, a little by leaf
    float hueT = clamp(0.52 + 0.7 * (fract(rnd * 5.3) - 0.5) + 0.9 * (lrNoise(vLrWP.xz * 0.55 + vLrWP.y * 0.4) - 0.5) + 0.3 * (fract(id * 7.31) - 0.5), 0.0, 1.0);
    vec3 auC = mix(mix(vec3(0.42, 0.02, 0.05), vec3(0.66, 0.05, 0.03), smoothstep(0.0, 0.35, hueT)), mix(vec3(0.76, 0.2, 0.03), vec3(0.74, 0.44, 0.05), smoothstep(0.75, 1.0, hueT)), smoothstep(0.35, 0.7, hueT));
    auC = mix(auC, vec3(0.34, 0.04, 0.1), step(0.93, fract(id * 11.7)));
    // the shaded heart of the crown turns last
    float turned = smoothstep(0.0, 0.2, 0.92 + 0.15 * fract(rnd * 2.9) - fract(id * 3.9) + (vTree.w - 0.6) * 0.5);
    leafC = mix(leafC, mix(mix(green, vec3(0.45, 0.4, 0.07), 0.6), auC, turned), au);
    keepLeaf = 1.0 - wi - au * step(id, 0.12);
    twigC = vec3(0.1, 0.085, 0.07);
    if (seedT) { flowC = vec3(0.86, 0.85, 0.8); keepFlow = wi + 0.35 * au; keepTwig = keepFlow; }
  } else if (kind < 9.5) {
    // ginkgo: fresh yellow-green in spring, a cool mid green in summer, then a clear butter yellow; bare in winter
    vec3 green = mix(vec3(0.1, 0.2, 0.05), vec3(0.19, 0.3, 0.07), id * 1.1);
    leafC = mix(green, vec3(0.28, 0.38, 0.08), sp * 0.7);
    vec3 gold = mix(vec3(0.84, 0.64, 0.11), vec3(0.92, 0.77, 0.2), fract(id * 5.7));
    gold = mix(gold, vec3(0.6, 0.56, 0.12), step(0.95, fract(id * 3.3 + rnd)) * 0.6);
    leafC = mix(leafC, gold, au);
    keepLeaf = 1.0 - wi - au * step(id, 0.15);
    twigC = vec3(0.13, 0.11, 0.08);
  } else {
    // Boston ivy (爬山虎): small bronze and fresh green leaves unfolding in spring, a deep glossy green in summer,
    // flame red, crimson and orange in autumn, then the bare stems
    vec3 green = mix(vec3(0.04, 0.1, 0.025), vec3(0.11, 0.2, 0.045), id * 1.1);
    leafC = mix(green, mix(vec3(0.26, 0.14, 0.05), vec3(0.17, 0.27, 0.06), step(0.35, id)), sp);
    // in patches: flame red high and in the sun, crimson, orange, a little green left low down
    float hueT = clamp(0.45 + 0.9 * (lrNoise(vLrWP.xz * 0.7 + vLrWP.y * 0.5) - 0.5) + 0.25 * (fract(id * 5.13) - 0.5) - 0.15 * (1.0 - smoothstep(1.5, 3.5, vLrWP.y)), 0.0, 1.0);
    vec3 auC = mix(mix(vec3(0.5, 0.025, 0.04), vec3(0.8, 0.06, 0.03), smoothstep(0.0, 0.4, hueT)), vec3(0.88, 0.32, 0.03), smoothstep(0.6, 0.95, hueT));
    auC = mix(auC, vec3(0.3, 0.3, 0.06), step(0.94, fract(id * 9.1)));
    leafC = mix(leafC, auC, au);
    keepLeaf = sp * step(id, 0.55) + su + au * step(0.08, id);
    twigC = vec3(0.12, 0.1, 0.085);
  }
  // each tree its own shade of the species
  leafC *= vec3(0.92 + 0.16 * rnd, 0.94 + 0.12 * fract(rnd * 7.13), 0.9 + 0.2 * fract(rnd * 3.7));
  // far off a willow's twigs overlap many deep; the few drawn stand in for them all
  float leafCov = cov * (1.0 - twig) * (1.0 - flower), twigCov = cov * twig, flCov = cov * flower;
  // a card of blossom, or of flowers alone: all of it that is not twig is flower, at every mip
  if (plumB || osmF || seedT || magF) { leafCov = 0.0; flCov = cov * (1.0 - twig); }
  if (kind < 1.5) {
    float far = smoothstep(0.5, 4.0, lodOut);
    float boost = (1.0 - pow(1.0 - min(cov, 0.999), mix(1.0, 5.0, far))) / max(cov, 1e-3);
    // a strip seen from afar thins out toward its sides, so it never shows as a hard-edged ribbon
    if (kind > 0.5) { float f = vTUv.x * ${(1 / LOCK_REP).toFixed(4)}; boost *= mix(1.0, smoothstep(0.0, 0.3, f) * smoothstep(1.0, 0.7, f), far); }
    leafCov *= boost * tipCut; flCov *= boost * tipCut;
    // bare in winter, the twigs alone carry the crown: a strip stands for a dozen of them
    twigCov = (1.0 - pow(1.0 - min(twigCov, 0.999), mix(1.0, mix(2.0, 14.0, wi), far))) * tipCut;
  }
  twigCov *= keepTwig;
  float c = leafCov * keepLeaf + twigCov + flCov * keepFlow;
  vec3 alb = (leafC * (0.35 + 1.3 * shade) * leafCov * keepLeaf + twigC * twigCov + flowC * (0.5 + shade) * flCov * keepFlow) / max(c, 1e-4);
  leafOut = leafCov * keepLeaf / max(c, 1e-4);
  lrFlowShare = flCov * keepFlow / max(c, 1e-4);
  lrShade = shade;
  idOut = id;
  return vec4(alb, c * vLrW);
}
`;

// where the crowns part: the point looked at (x, z), how wide (y: 1 for a street, less for a boat), and how far they
// have (0..1)
export const PART = { value: new THREE.Vector4() };
const PART_GLSL = /* glsl */ `
uniform vec4 uPart;
// 1 for what has given way: it stands between the eye and the point looked at, within a few metres of that line
float lrParted(){
  if (uPart.w < 0.01 || cameraPosition.y < 0.0) return 0.0;
  vec3 pt = uPart.xyz - cameraPosition, pe = vLrWP - cameraPosition;
  float pl = max(length(pt.xz), 1e-3), pq = dot(pe.xz, pt.xz) / pl, pw = abs(pe.x * pt.z - pe.z * pt.x) / pl;
  float open = (1.0 - smoothstep(4.5 * uPart.y, 9.0 * uPart.y, pw)) * (1.0 - smoothstep(pl - 3.5, pl - 1.0, pq));
  // and whatever hangs right before the lens
  open = max(open, 1.0 - smoothstep(6.0 * uPart.y, 9.0 * uPart.y, length(pe)));
  open *= uPart.w;
  // it goes a whole tuft at a time (about a metre), so what is left has an edge like a crown's and is not a haze of leaves
  float tuft = clamp(lrNoise(vLrWP.xz * 0.85 + vLrWP.y * 0.6) * 0.8 + 0.1, 0.05, 0.95);
  return smoothstep(tuft - 0.05, tuft + 0.05, open * 1.12 - 0.06);
}
`;

const FOL_MAP = /* glsl */ `
{
  float lod, leaf, id;
  vec4 f = lrFoliage(lod, leaf, id);
  float cov = f.a;
  // sharp leaf edges where the atlas is magnified, its mean cover where minified (alpha to coverage dithers it)
  float sharp = clamp((cov - 0.5) / max(fwidth(cov), 1e-3) + 0.5, 0.0, 1.0);
  cov = mix(sharp, cov, smoothstep(-0.5, 1.0, lod));
  // while the flame is carried, a crown between the eye and the lamps gives way, so a willow on the bank never hides
  // the street being lit
  cov *= 1.0 - lrParted();
  // the mirror target has no samples to spread coverage over: dither it instead
  if (cameraPosition.y < 0.0) cov = step(lrIgn(gl_FragCoord.xy), cov);
  if (cov < 0.02 || lrLodCut()) discard;
  diffuseColor = vec4(f.rgb, min(cov, 1.0));
  flLeaf = leaf; flId = id; flLod = lod;
}
`;

export function foliageMaterial(T) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true });
  patch(mat, {
    // snow: 0, the crowns lay their own (preLight)
    key: 'foliage2', snow: 0, wet: 0.5, wrap: 0.6,
    uniforms: { tStrand: { value: T.strand }, tSpray: { value: T.spray }, uLrPxH: PX_H, uPart: PART, uAside: ASIDE },
    vertexHead: TREE_VERT_HEAD,
    fragHead: FOL_FRAG_HEAD + PART_GLSL + 'float flLeaf = 1.0; float flId = 0.5; float flLod = 0.0;',
    hooks: {
      vertex: TREE_VERT,
      map: FOL_MAP,
      normal: /* glsl */ `
      {
        // lit as part of the crown's volume whichever face is seen; each leaf tilted its own way on top of that
        normal = normalize(vNormal);
        // where the leaves are smaller than a pixel their tilts average out, and per-pixel tilts would sparkle
        normal = normalize(normal + vec3(flId - 0.5, fract(flId * 7.31) - 0.5, 0.0) * 1.15 * flLeaf * (1.0 - smoothstep(1.4, 3.2, flLod)));
        float kind = vTree.z - ${FARF} * vLod.y;
        roughnessFactor = kind > 1.5 && kind < 3.5 ? 0.55 : 0.68;
      }`,
      // snow on a crown lies in pads: on the tops of its clumps and on the leaves turned up to the sky (the face of
      // the card seen, from its screen-space slope), broken into drifts and leaf by leaf, so no card is ever white
      // all over; the undersides and the flanks stay dark leaf. Never on hanging willow twigs, nor in open flowers.
      preLight: /* glsl */ `
        vec3 lrN = lrNW;
        float lrKind = vTree.z - ${FARF} * vLod.y;
        if (lrKind > 1.5 && uSnow > 0.001) {
          vec3 fg = cross(dFdx(vLrWP), dFdy(vLrWP));
          float fgl = length(fg);
          fg = fgl > 1e-10 ? fg / fgl : vec3(0.0, 1.0, 0.0);
          if (dot(fg, cameraPosition - vLrWP) < 0.0) fg = -fg;
          float fine = 1.0 - smoothstep(0.5, 3.0, flLod);
          float drift = lrNoise(vLrWP.xz * 1.3 + vLrWP.y * 0.9) * 0.6 + lrNoise(vLrWP.xz * 3.7 - vLrWP.y * 2.3) * 0.4;
          // on each leaf, the lit half under the snow and the other half and its margin showing
          float s = lrN.y * 1.05 + fg.y * 0.35 * fine + (drift - 0.5) * 0.85 + ((fract(flId * 13.7) - 0.5) * 0.3 + (lrShade - 0.5) * 0.7) * fine * flLeaf
            + smoothstep(0.45, 0.85, vTree.w) * 0.3 - 0.15 + (uSnow - 1.0) * 0.7 - 1.6 * lrFlowShare - 0.3 * step(13.5, lrKind);
          float lrSnowA = smoothstep(0.5, 0.7, s) * smoothstep(-0.05, 0.25, vLrWP.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96) * (0.9 + 0.1 * lrShade), lrSnowA * 0.95);
          roughnessFactor = mix(roughnessFactor, 0.55, lrSnowA);
          flLeaf *= 1.0 - lrSnowA;
        }
      `,
      light: /* glsl */ `
      {
        vec3 N = lrN, L = uSunDir;
        float ndl = dot(N, L);
        vec3 toEye = normalize(cameraPosition - vLrWP);
        vec3 alb = material.diffuseColor;
        vec3 sunL = uSunCol * lrShadow;
        // soft wrap: a crown is never black on its shadow side
        float wrapT = max((ndl + 0.6) / 1.6, 0.0) - max(ndl, 0.0);
        // light through the leaves, strongest looking toward the sun, coloured by the leaf twice over
        float back = pow(max(dot(-toEye, L), 0.0), 4.0);
        float through = (back * 1.3 + max(-ndl, 0.0) * 0.3) * flLeaf;
        // (the moon's light: too weak for the eye to see green by, and it does not come through a leaf)
        vec3 albN = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(0.8, 0.95, 1.05), 0.6 * uNight);
        reflectedLight.directDiffuse += sunL * BRDF_Lambert(albN) * (wrapT * 0.75 * (1.0 - 0.7 * uNight) + through * (1.0 - 0.8 * uNight) * min(alb * 2.4, vec3(0.7)));
        // a lantern's light through the leaves and petals over or behind it: warm, coloured by the leaf, so a willow
        // over the lit corridor glows from below and a crown beside a lamp shows its leaves against the light (ivy has its
        // wall at its back, and the street's lamps on the far side of the house don't shine through that)
        // (a crown with a lantern hung in it: its nearest leaves are lit well past what a leaf can look, and burn yellow)
        reflectedLight.directDiffuse -= BRDF_Lambert(alb) * lrLampE * (1.0 - 1.0 / (1.0 + 0.55 * dot(lrLampE, vec3(0.333))));
        if (lrKind < 13.5 || lrKind > 14.5) reflectedLight.directDiffuse += lrLampB / (1.0 + 0.5 * dot(lrLampB, vec3(0.333))) * BRDF_Lambert(mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))), 0.35)) * min(alb * 2.0 + 0.1, vec3(0.7)) * (0.35 + 0.5 * flLeaf + 1.0 * lrFlowShare);
        float ao = vTree.w;
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectSpecular *= ao;
        reflectedLight.directDiffuse *= mix(1.0, ao, 0.35);
        reflectedLight.directSpecular *= ao * 0.3;
        // by night the crown's skin catches the moon and the sky at grazing angles: a cool rim, strongest toward the
        // moon and over the top, so tree silhouettes read against the night sky instead of as black holes in it
        if (uNight > 0.01) {
          vec3 Nc = normalize(lrNW);
          float graze = 1.0 - abs(dot(Nc, toEye));
          float rim = graze * graze * graze * (0.3 + 0.7 * max(dot(Nc, uMoonDir), 0.0)) * smoothstep(-0.4, 0.5, Nc.y);
          reflectedLight.directSpecular += uNight * rim * (uSkyHor * 0.55 + uSunCol * 1.4) * (0.35 + 0.65 * smoothstep(0.3, 0.8, ao)) * (alb * 1.5 + 0.06);
        }
      }`,
    },
  });
  return mat;
}

export function barkMaterial(tex) {
  const nor = tex.bark_willow_nor.clone();
  nor.repeat.set(1, 0.42);
  tex.also.push(nor);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, normalMap: nor, normalScale: new THREE.Vector2(1.3, 1.3) });
  patch(mat, {
    key: 'bark2', snow: 0.8, wet: 0.9,
    uniforms: { tBark: { value: tex.bark_willow_diff }, uPart: PART, uAside: ASIDE },
    vertexHead: TREE_VERT_HEAD,
    fragHead: PART_GLSL + /* glsl */ `uniform sampler2D tBark; varying vec4 vTree; varying vec2 vTUv; varying vec3 vLeaf; varying vec3 vLod;
      float lrIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      bool lrLodCut(){ return abs(floor(vLod.x + lrIgn(gl_FragCoord.xy)) - vLod.y) > 0.5; }`,
    hooks: {
      vertex: TREE_VERT,
      map: /* glsl */ `
      {
        float kind = vTree.z - ${FARF} * vLod.y;
        vec3 c;
        if (kind > 10.5 && kind < 11.5) {
          // bamboo culm: green with dark node rings and a pale bloom below each node, older culms yellower
          float rc = fract(vTree.y * 3.7);
          float f = fract(vTUv.y / 0.38 + rc);
          c = mix(vec3(0.13, 0.22, 0.05), vec3(0.3, 0.3, 0.09), rc * rc);
          c *= 0.9 + 0.2 * lrNoise(vec2(vTUv.x * 9.0, vTUv.y * 0.7));
          c = mix(c, vec3(0.45, 0.47, 0.38), smoothstep(0.08, 0.02, f) * 0.45);
          c = mix(c, c * 0.45, smoothstep(0.035, 0.01, abs(f - 0.985)) + smoothstep(0.015, 0.0, f));
        } else {
          vec2 q = vec2(vTUv.x, vTUv.y * 0.42);
          c = texture2D(tBark, q).rgb;
          c = mix(c, vec3(dot(c, vec3(0.33))), 0.35) * vec3(0.62, 0.58, 0.54);
          if (kind > 11.5 && kind < 12.5) c = c * vec3(0.8, 0.62, 0.55) * 0.8;
          // plum: near black, with pale grey-green lichen in patches
          if (kind > 12.5 && kind < 13.5) c = mix(c * vec3(0.5, 0.42, 0.4) * 0.5, vec3(0.28, 0.3, 0.25), 0.55 * smoothstep(0.62, 0.8, lrNoise(vec2(vTUv.x * 4.0, vTUv.y * 1.3) + vTree.y)));
          // moss and lichen: low on the trunk and on the upper faces of limbs
          float m = lrNoise(vLrWP.xz * 3.0 + vLrWP.y * 1.7) * 0.6 + lrNoise(vec2(vTUv.x * 6.0, vTUv.y * 2.0)) * 0.4;
          float moss = smoothstep(0.45, 0.75, m) * (smoothstep(1.6, 0.0, vLrWP.y - 1.0) * 0.8 + 0.25 * smoothstep(0.2, 0.8, inverseTransformDirection(normalize(vNormal), viewMatrix).y));
          c = mix(c, vec3(0.1, 0.13, 0.04), moss * 0.6);
          // ivy: thin grey-brown stems
          if (kind > 14.5 && kind < 15.5) c = vec3(0.13, 0.11, 0.09) * (0.8 + 0.4 * lrNoise(vec2(vTUv.y * 3.0, vTree.y)));
          // wisteria: an old twisted grey-brown rope of a stem, pale-flecked
          if (kind > 20.5 && kind < 21.5) c = mix(c, vec3(0.2, 0.18, 0.16), 0.55) * (0.85 + 0.3 * lrNoise(vec2(vTUv.x * 7.0, vTUv.y * 9.0)));
          // magnolia and maple: smooth grey bark
          if (kind > 21.5) c = mix(vec3(dot(c, vec3(0.33))), vec3(0.24, 0.24, 0.22), 0.55) * (0.9 + 0.2 * lrNoise(vec2(vTUv.x * 3.0, vTUv.y * 0.8)));
        }
        c *= mix(0.5, 1.0, vTree.w);
        diffuseColor.rgb = c;
        if (lrLodCut() || lrParted() > 0.5) discard; // the boughs go with the leaves
      }`,
      normal: /* glsl */ `
      {
        float kind = vTree.z - ${FARF} * vLod.y;
        if (kind > 10.5 && kind < 11.5) { normal = normalize(vNormal); roughnessFactor = 0.5; }
      }`,
    },
  });
  return mat;
}

// the shadow pass: the same sway and LOD, the same leaf shapes, the leaves' cover dithered into the shadow map
// what the shadow map needs of lrFoliage: the cover alone, from one atlas sample, by the same season rules
const SHADOW_FRAG_HEAD = /* glsl */ `
uniform sampler2D tStrand, tSpray;
varying vec4 vTree;
varying vec2 vTUv;
varying vec3 vLeaf;
varying vec3 vLod;
float lrIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
${KEEP_NEW}
float lrShadowCov() {
  float kind = vTree.z - ${FARF} * vLod.y;
  float sp = uSeason.x, au = uSeason.z, wi = uSeason.w;
  vec4 tx;
  float tipCut = 1.0, far = 0.0;
  bool blossom = false, plumB = false, osmF = false, seedT = false;
  if (kind < 1.5) {
    float u = vTUv.x, rep = floor(u);
    float col = mod(vLeaf.y + rep * 3.0, 8.0);
    vec2 g = vec2(u / 8.0, vTUv.y);
    float hr = fract(sin((rep + 1.0) * 12.9898 + vTree.y * 78.233) * 43758.5453);
    float fu = clamp(fract(u) + (hr - 0.5) * 0.3 * step(0.5, kind), 0.0, 1.0);
    tipCut = kind > 0.5 ? smoothstep(0.0, 0.04, 0.55 + 0.45 * hr - vLeaf.x) : 1.0;
    vec2 gx = dFdx(g), gy = dFdy(g);
    tx = textureGrad(tStrand, vec2((col + fu) / 8.0, vTUv.y + rep * 0.37), gx, gy);
    gx *= 1024.0; gy *= 1024.0;
    far = smoothstep(0.5, 4.0, 0.5 * log2(max(max(dot(gx, gx), dot(gy, gy)), 1e-8)));
  } else {
    vec2 cuv = vTUv;
    if (kind > 3.5 && kind < 4.5 && fract(vTree.y * 7.77) < sp * 1.15) cuv.y += 1.0;
    tx = texture2D(tSpray, cuv / vec2(${SPRAY.cx.toFixed(1)}, ${SPRAY.cy.toFixed(1)}));
    if (kind > 15.5) {
      float cI = lrCell(cuv);
      vec3 kp = lrKeepNew(kind, cI, tx.g);
      if (abs(cI - ${CELL.magnolia}.0) < 0.5) return tx.a * ((1.0 - tx.b) * kp.y + tx.b * kp.z);
      float fl = smoothstep(0.9, 0.94, tx.g);
      return tx.a * ((1.0 - tx.b) * ((1.0 - fl) * kp.x + fl * kp.y) + tx.b * kp.z);
    }
    blossom = cuv.y > 1.0 && cuv.y < 2.0 && cuv.x > 3.0;
    plumB = cuv.y > 2.0 && cuv.y < 3.0 && cuv.x > 2.0 && cuv.x < 3.0;
    osmF = cuv.y > 2.0 && cuv.y < 3.0 && cuv.x > 3.0;
    seedT = cuv.y > 3.0 && cuv.y < 4.0 && cuv.x > 2.0 && cuv.x < 3.0; // (the magnolia's leaf stands two rows under it)
  }
  float id = tx.g, twig = tx.b, cov = tx.a;
  if (plumB) return cov * wi;
  if (osmF) return cov * au;
  if (seedT) return cov * (wi + 0.35 * au);
  float keepLeaf = 1.0, keepFlow = 0.0;
  if (kind < 1.5) { keepLeaf = 1.0 - wi * (1.0 - step(0.78, id)) - au * step(id, au * 0.3 - 0.05); keepFlow = sp; }
  else if (blossom) {}
  else if (kind > 2.5 && kind < 3.5) keepFlow = au;
  else if (kind > 3.5 && kind < 4.5) keepLeaf = 1.0 - wi - au * step(id, 0.35);
  else if (kind > 5.5 && kind < 7.5) keepLeaf = uSeason.x + uSeason.y + au * step(0.5, id);
  else if (kind > 7.5 && kind < 8.5) keepLeaf = 1.0 - wi - au * step(id, 0.12);
  else if (kind > 8.5 && kind < 9.5) keepLeaf = 1.0 - wi - au * step(id, 0.15);
  else if (kind > 13.5) keepLeaf = sp * step(id, 0.55) + uSeason.y + au * step(0.08, id);
  float flower = smoothstep(0.9, 0.94, id);
  float leafCov = cov * (1.0 - twig) * (1.0 - flower), twigCov = cov * twig, flCov = cov * flower;
  if (kind < 1.5) {
    float boost = (1.0 - pow(1.0 - min(cov, 0.999), mix(1.0, 5.0, far))) / max(cov, 1e-3);
    leafCov *= boost * tipCut; flCov *= boost * tipCut;
    twigCov = (1.0 - pow(1.0 - min(twigCov, 0.999), mix(1.0, mix(2.0, 14.0, wi), far))) * tipCut;
  }
  return leafCov * keepLeaf + twigCov + flCov * keepFlow;
}
`;

export function depthMaterial(foliage, T) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, foliage ? { tStrand: { value: T.strand }, tSpray: { value: T.spray } } : {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${NOISE}\n${TREE_VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TREE_VERT}`);
    // only the shadow map uses these, and it draws one build per tree (setPass), so there is no LOD dither to cut
    const head = foliage ? SHADOW_FRAG_HEAD : '';
    const body = foliage ? `{ if (lrShadowCov() < lrIgn(gl_FragCoord.xy + 17.0) * 0.9 + 0.05) discard; }` : '';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${NOISE}\n${head}`)
      .replace('#include <alphatest_fragment>', `${body}\n#include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => 'lrTreeDepth2:' + (foliage ? 1 : 0);
  return m;
}

// where a tree cannot be planted (trees.ghost): its wood in red ink, the crown a breath of red wash
export const GHOST_VERT = /* glsl */ `
attribute vec4 aTree; attribute vec3 aLeaf;
uniform float uBase;
varying vec2 vUv; varying vec4 vT; varying vec3 vL; varying float vH;
void main(){
  vUv = uv; vT = aTree; vL = aLeaf;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vH = wp.y - uBase;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
export const GHOST_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tStrand, tSpray;
uniform vec3 uInk; uniform float uReveal, uLeaf;
varying vec2 vUv; varying vec4 vT; varying vec3 vL; varying float vH;
void main(){
  vec3 col = uInk; float a = 0.85;
  if (uLeaf > 0.5) {
    float kind = mod(vT.z, ${FARF});
    float cov;
    if (kind < 1.5) {
      float u = vUv.x, rep = floor(u), c = mod(vL.y + rep * 3.0, 8.0);
      cov = texture2D(tStrand, vec2((c + fract(u)) / 8.0, vUv.y + rep * 0.37)).a;
    } else cov = texture2D(tSpray, vUv / vec2(${SPRAY.cx.toFixed(1)}, ${SPRAY.cy.toFixed(1)})).a;
    if (cov < 0.35) discard;
    a = 0.09;
  }
  float rev = smoothstep(vH - 0.6, vH, uReveal * 10.0);
  gl_FragColor = vec4(col, a * rev);
}`;
