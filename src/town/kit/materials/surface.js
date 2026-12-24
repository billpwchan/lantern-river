// What every surface of the town shares. The vertex part plays the building show (each piece knows when it is laid and
// flies to its place); the fragment part maps a texture onto boxes of any size and keeps the light for lit places.
import * as THREE from 'three';
import { U } from '../../../engine/uniforms.js';
import { patch } from '../../../engine/patch.js';
import { UNIFORMS_GLSL, NOISE } from '../../../engine/glsl.js';
import { BU } from '../state.js';

// ------------------------------------------------------------------ shader pieces
// vertex: arrival animation. aBuild = (start, duration, drop height m, mode); aVar = per-part variation
const BUILD_VERT_HEAD = /* glsl */ `
attribute vec4 aBuild;
attribute vec4 aVar;
uniform float uBuildT;
varying vec4 vVar;
varying float vLay;
varying vec3 vBoxP; varying vec3 vBoxN; varying vec3 vScale;
varying vec3 vWT; varying vec3 vWB;
#ifndef BOX_POS
  #define BOX_POS position
#endif
`;
// the chamfer of chamferBoxGeometry, cham metres wide: goes before BUILD_VERT, with '#define BOX_POS chP' in the head
export const CHAMFER_VERT = (cham) => /* glsl */ `
  vec3 chP = position;
  {
    #ifdef USE_INSTANCING
      vec3 chS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    #else
      vec3 chS = vec3(1.0);
    #endif
    float chM = min(chS.x, min(chS.y, chS.z));
    if (uv.x < 1.5) chP -= sign(position) * (1.0 - abs(normal)) * min(${cham}, 0.3 * chM) / max(chS, vec3(1e-4));
    transformed = chP;
  }
`;
const BUILD_VERT = /* glsl */ `
{
  vVar = aVar;
  {
    // the face's texture axes in world space, for normal maps sampled in the part's frame
    vec3 an = abs(normal);
    vec3 lT = an.x > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 lB = an.y > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    #ifdef USE_INSTANCING
      mat3 imx = mat3(modelMatrix) * mat3(instanceMatrix);
    #else
      mat3 imx = mat3(modelMatrix);
    #endif
    vWT = normalize(imx * lT); vWB = normalize(imx * lB);
  }
  #ifdef USE_INSTANCING
    vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  #else
    vScale = vec3(1.0);
  #endif
  vBoxP = BOX_POS * vScale;
  vBoxN = normal;
  float bt = uBuildT - aBuild.x;
  float bp = clamp(bt / max(aBuild.y, 1e-3), 0.0, 1.0);
  int mode = int(aBuild.w + 0.5);
  vLay = 2.0;
  if (mode == 5) {
    // appears aBuild.z seconds before its start (popping in), stands, then lowers and shrinks out
    float ta = bt + aBuild.z;
    if (ta <= 0.0 || bp >= 1.0) transformed *= 0.0;
    else if (ta < 0.5) transformed *= 1.0 - pow(1.0 - ta / 0.5, 3.0);
    else if (bp > 0.0) {
      transformed *= 1.0 - bp * bp;
      #ifdef USE_INSTANCING
        transformed += inverse(mat3(instanceMatrix)) * vec3(0.0, -bp * 1.5, 0.0);
      #endif
    }
  } else if (bp <= 0.0 && mode != 2) {
    transformed *= 0.0;
  } else if (bp < 1.0) {
    float e = 1.0 - pow(1.0 - bp, 3.0);
    if (mode == 0) {
      transformed.y = mix(-0.5, transformed.y, e);
    } else if (mode == 1) {
      // fall the last stretch and settle with a small bounce, in world metres
      float t = bp;
      float fall = 1.0 - t * t;
      float bounce = t > 0.72 ? sin((t - 0.72) / 0.28 * 3.14159) * 0.06 * (1.0 - t) * 4.0 : 0.0;
      float dy = aBuild.z * (t < 0.72 ? 1.0 - (t / 0.72) * (t / 0.72) : 0.0) + bounce;
      #ifdef USE_INSTANCING
        transformed += inverse(mat3(instanceMatrix)) * vec3(0.0, dy, 0.0);
      #endif
    } else if (mode == 2) {
      // a row of tiles laid from the eave up: the row ends at the advancing front, where the last tiles tip in from
      // above. Shaped here, not by a discard: a discard would cost every finished roof the GPU's hidden-surface removal
      vLay = bp * 1.08 - 0.04;
      float ahead = clamp((uv.y - vLay) * 8.0, 0.0, 1.0);
      if (vLay <= 0.0) transformed *= 0.0;
      transformed.z = min(transformed.z, max(vLay, 0.0));
      transformed.y += ahead * 4.0;
    } else if (mode == 3) {
      transformed *= mix(0.02, 1.0, e) + sin(bp * 3.14159) * 0.12;
    }
  }
}
`;

const BUILD_FRAG_HEAD = /* glsl */ `
varying vec4 vVar;
varying float vLay;
varying vec3 vBoxP; varying vec3 vBoxN; varying vec3 vScale;
varying vec3 vWT; varying vec3 vWB;
`;
const LAY_DISCARD = /* glsl */ `if (vUv.y > vLay) discard;`;
// drawing the canal's mirror (its eye is below the water, which lies at y 0): the ripples hide fine relief, so the
// normal detail is skipped there
const MIRROR_TEST = /* glsl */ `#define LR_MIRROR (cameraPosition.y < 0.0)`;

// box-projected sampling in the part's own frame (metres), so every block, board and wall has its own patch of
// the texture and a stretched box never stretches its grain
const BOXMAP = /* glsl */ `
vec3 bxW;
vec4 boxTex(sampler2D t, vec3 p, vec3 n, float s, vec2 off){
  vec3 w = abs(n); w = pow(w, vec3(4.0)); w /= dot(w, vec3(1.0));
  bxW = w;
  vec4 a = texture2D(t, p.zy / s + off);
  vec4 b = texture2D(t, p.xz / s + off * 1.3);
  vec4 c = texture2D(t, p.xy / s + off * 0.7);
  return a * w.x + b * w.y + c * w.z;
}
// distance from the nearest box edge in metres (on the face this fragment lies on)
float boxEdge(vec3 p, vec3 sc){
  vec3 e = 0.5 * sc - abs(p);
  float lo = min(e.x, min(e.y, e.z));
  float hi = max(e.x, max(e.y, e.z));
  return e.x + e.y + e.z - lo - hi;
}
`;
// a tangent-space normal from a part-frame map, applied to the fragment's normal (view space in and out)
const BOXNORMAL = /* glsl */ `
vec3 boxNormal(vec3 n, vec3 nb, float k){
  vec3 nW = inverseTransformDirection(n, viewMatrix);
  vec3 p = normalize(vWT * nb.x * k + vWB * nb.y * k + nW * max(nb.z, 0.3));
  return normalize((viewMatrix * vec4(p, 0.0)).xyz);
}
`;

// the shadow pass runs the same arrival animation (and any shape change made before it), so shadows build with
// the building
function depthFor(opts) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, BU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vUv;\n${UNIFORMS_GLSL}\n${NOISE}\n${opts.boxPos ? `#define BOX_POS ${opts.boxPos}\n` : ''}${BUILD_VERT_HEAD}\n${opts.vertexHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvUv = uv;\n${opts.vertexPre || ''}\n${BUILD_VERT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vUv;\n${BUILD_FRAG_HEAD}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${opts.lay ? LAY_DISCARD : ''}\n${opts.depthFrag || ''}`);
  };
  m.customProgramCacheKey = () => 'lr-depth:' + (opts.key || '') + ':' + (opts.lay ? 1 : 0);
  return m;
}

// a surface: its three.js parameters, its fragment (map, normal, light …) and how its parts stand
export const surface = (key, params, frag, opts = {}) => {
  // a pool with a detailed double (nearR metres round the eye, Pool.near): the pool folds away what the double draws,
  // and the double what lies past its reach, by the same test, so the two never leave a gap nor overlap. The canal's
  // mirror (the eye under the water) draws the plain pool alone
  if (opts.nearR) opts = { ...opts, vertexPre: `${opts.vertexPre || ''}
    #ifdef USE_INSTANCING
      if (${opts.nearSet ? '' : 'cameraPosition.y >= 0.0 && '}distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, uViewPos) ${opts.nearSet ? '>' : '<='} ${opts.nearR.toFixed(1)}) transformed *= 0.0;
    #endif` };
  if (opts.nearSet) opts = { ...opts, fragHead: '#define NEAR_SET\n' + (opts.fragHead || ''), vertexHead: '#define NEAR_SET\n' + (opts.vertexHead || '') };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...params });
  patch(mat, {
    key: 'arch-' + key,
    snow: opts.snow ?? 1,
    wet: opts.wet ?? 0.8,
    uniforms: { ...BU, ...(opts.uniforms || {}) },
    vertexHead: `varying vec2 vUv;\n${opts.boxPos ? `#define BOX_POS ${opts.boxPos}\n` : ''}${BUILD_VERT_HEAD}\n${opts.vertexHead || ''}`,
    fragHead: `varying vec2 vUv;\n${BUILD_FRAG_HEAD}\n${BOXMAP}\n${BOXNORMAL}\n${MIRROR_TEST}\n${opts.fragHead || ''}`,
    hooks: {
      beginNormal: opts.beginNormal || '',
      vertex: `vUv = uv;\n${opts.vertexPre || ''}\n${BUILD_VERT}\n${opts.vertexAfter || ''}`,
      // a building not yet put up (town/preview.js) stands in paper and bare wood, every part of it there but uncoloured
      map: `${frag.map || ''}
        if (uGhostR.w > 0.5 && lrInGhost(vLrWP)) {
          float gL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.64) * (0.2 + 0.62 * sqrt(gL)), 0.82);
        }`,
      normal: frag.normal || '',
      alpha: opts.lay ? LAY_DISCARD : (frag.alpha || ''),
      // what glows after dusk glows only where the town has been lit
      light: frag.light?.includes('uLampOn') ? `float lrLK = uLampOn > 0.001 ? uLampOn * lrWake(vLrWP) : 0.0;\n${frag.light.replaceAll('uLampOn', 'lrLK')}` : frag.light || '',
    },
  });
  mat.userData.depth = depthFor({ key, boxPos: opts.boxPos, lay: !!opts.lay, vertexHead: opts.vertexHead, vertexPre: opts.vertexPre, depthFrag: opts.depthFrag });
  return mat;
};
