// The full-screen passes between the drawn scene and the lens: ambient occlusion, its blur, the resolve.
import { UNIFORMS_GLSL, NOISE, ATMOS } from './glsl.js';

export const FS_VERT = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Ground-truth AO (Jimenez et al. 2016, after XeGTAO) at half resolution from the resolved depth: two slices of four
// steps per side, rotated and jittered by a fixed 4x4 pattern that the 4x4 blur exactly averages out, so a pan does
// not shimmer. Writes (visibility, view distance, haze transmittance) for the bilateral blur and upsample.
export const GTAO_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDepth;
uniform vec2 uFull, uHalfFov, uNF;
uniform float uRadius, uProjScale, uFar, uPower;
uniform mat3 uCamRot;
${UNIFORMS_GLSL}
${NOISE}
#define cameraPosition uViewPos
${ATMOS}
varying vec2 vUv;
const float HPI = 1.5707963;
const float B4[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
float vz(float d){ return uNF.x * uNF.y / ((uNF.y - uNF.x) * d - uNF.y); }
vec3 vpos(vec2 uv){ float z = vz(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0) * uHalfFov * -z, z); }
float facos(float x){ float r = (-0.156583 * abs(x) + HPI) * sqrt(1.0 - abs(x)); return x >= 0.0 ? r : 3.1415927 - r; }
void main(){
  ivec2 hp = ivec2(gl_FragCoord.xy);
  vec2 uv = (vec2(hp) * 2.0 + 0.5) / uFull;
  float d = texture2D(tDepth, uv).x;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0, 6e4, 0.0, 1.0); return; }
  float z = vz(d);
  vec3 P = vec3((uv * 2.0 - 1.0) * uHalfFov * -z, z);
  float dist = -z;
  vec3 wd = uCamRot * P;
  float wl = length(wd);
  float T = exp(-lrOptical(uViewPos, wd / wl, wl));
  float rpx = uRadius * uProjScale / dist;
  float fade = smoothstep(1.5, 3.5, rpx) * (1.0 - smoothstep(uFar * 0.6, uFar, dist));
  if (fade <= 0.0) { gl_FragColor = vec4(1.0, dist, T, 1.0); return; }
  rpx = min(rpx, 90.0);
  vec2 tx = 2.0 / uFull;
  // normal from the flatter side of each axis, so silhouettes do not bend it
  vec3 pr = vpos(uv + vec2(tx.x, 0.0)), pl = vpos(uv - vec2(tx.x, 0.0));
  vec3 pu = vpos(uv + vec2(0.0, tx.y)), pd = vpos(uv - vec2(0.0, tx.y));
  vec3 ddx = abs(pr.z - z) < abs(z - pl.z) ? pr - P : P - pl;
  vec3 ddy = abs(pu.z - z) < abs(z - pd.z) ? pu - P : P - pd;
  vec3 N = normalize(cross(ddx, ddy));
  vec3 V = normalize(-P);
  float n1 = B4[(hp.x & 3) + (hp.y & 3) * 4] / 16.0 + 1.0 / 32.0;
  float n2 = B4[((hp.y + 1) & 3) + ((hp.x + 2) & 3) * 4] / 16.0 + 1.0 / 32.0;
  float fr = 0.615 * uRadius;
  float fMul = -1.0 / fr, fAdd = (uRadius - fr) / fr + 1.0;
  float vis = 0.0;
  for (int s = 0; s < 2; s++){
    float phi = (float(s) + n1) * HPI;
    vec2 dir = vec2(cos(phi), sin(phi));
    vec3 d3 = vec3(dir, 0.0);
    vec3 ortho = d3 - dot(d3, V) * V;
    vec3 axis = normalize(cross(ortho, V));
    vec3 pN = N - axis * dot(N, axis);
    float pNL = length(pN);
    float cN = clamp(dot(pN, V) / max(pNL, 1e-4), 0.0, 1.0);
    float nA = sign(dot(ortho, pN)) * facos(cN);
    float lo0 = cos(nA + HPI), lo1 = cos(nA - HPI);
    float hc0 = lo0, hc1 = lo1;
    for (int k = 0; k < 4; k++){
      float t = (float(k) + n2) * 0.25;
      t = t * t + 1.5 / rpx;
      vec2 off = dir * (t * rpx) * tx;
      vec3 s0 = vpos(uv + off) - P, s1 = vpos(uv - off) - P;
      float l0 = length(s0), l1 = length(s1);
      hc0 = max(hc0, mix(lo0, dot(s0, V) / l0, clamp(l0 * fMul + fAdd, 0.0, 1.0)));
      hc1 = max(hc1, mix(lo1, dot(s1, V) / l1, clamp(l1 * fMul + fAdd, 0.0, 1.0)));
    }
    float h0 = nA + clamp(-facos(hc1) - nA, -HPI, HPI);
    float h1 = nA + clamp(facos(hc0) - nA, -HPI, HPI);
    float sn = sin(nA);
    vis += pNL * ((cN + 2.0 * h0 * sn - cos(2.0 * h0 - nA)) + (cN + 2.0 * h1 * sn - cos(2.0 * h1 - nA))) * 0.25;
  }
  vis = pow(clamp(vis * 0.5, 0.0, 1.0), uPower);
  gl_FragColor = vec4(mix(1.0, vis, fade), dist, T, 1.0);
}`;

// 4x4 depth-aware box: exactly one period of the sample pattern
export const AOBLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tAO;
varying vec2 vUv;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 hi = textureSize(tAO, 0) - 1;
  vec4 c = texelFetch(tAO, p, 0);
  float tol = 1.0 / (c.y * 0.035 + 0.03);
  float sum = 0.0, ws = 0.0;
  for (int j = -2; j < 2; j++) for (int i = -2; i < 2; i++){
    vec2 s = texelFetch(tAO, clamp(p + ivec2(i, j), ivec2(0), hi), 0).xy;
    float w = max(0.0, 1.0 - abs(s.y - c.y) * tol);
    sum += s.x * w; ws += w;
  }
  gl_FragColor = vec4(sum / max(ws, 1e-4), c.yzw);
}`;

// colour and depth into the single-sample target; AO joins at full resolution through a depth-aware upsample.
// The opaque pass leaves in alpha the share of each pixel's light that is ambient, so occlusion darkens the sky-lit
// part and leaves sunlight to the shadow map; it is applied under the haze, never to the air in front of a surface.
export const RESOLVE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tColor, tDepth, tAO;
uniform vec2 uNF, uHalfFov, uAOTexel;
uniform float uAOOn, uAODirect, uAODebug;
uniform mat3 uCamRot;
${UNIFORMS_GLSL}
${NOISE}
${ATMOS}
varying vec2 vUv;
void main(){
  vec4 c = texture2D(tColor, vUv);
  float d = texture2D(tDepth, vUv).x;
  gl_FragDepth = d;
  if (uAOOn > 0.5 && d < 0.99999) {
    float z = uNF.x * uNF.y / ((uNF.y - uNF.x) * d - uNF.y);
    vec2 hp = vUv / uAOTexel - 0.5;
    vec2 f = fract(hp);
    vec2 b = (floor(hp) + 0.5) * uAOTexel;
    vec4 a0 = texture2D(tAO, b), a1 = texture2D(tAO, b + vec2(uAOTexel.x, 0.0));
    vec4 a2 = texture2D(tAO, b + vec2(0.0, uAOTexel.y)), a3 = texture2D(tAO, b + uAOTexel);
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    vec4 dz = abs(vec4(a0.y, a1.y, a2.y, a3.y) + z) / (-z * 0.03 + 0.02);
    w *= 1.0 / (1.0 + dz * dz * dz);
    w += 1e-5;
    vec2 at = (a0.xz * w.x + a1.xz * w.y + a2.xz * w.z + a3.xz * w.w) / (w.x + w.y + w.z + w.w);
    vec3 rd = normalize(uCamRot * vec3((vUv * 2.0 - 1.0) * uHalfFov * -z, z));
    vec3 F = lrFogColor(rd) * (1.0 - at.y);
    float m = mix(mix(1.0, at.x, uAODirect), at.x, clamp(c.a, 0.0, 1.0));
    c.rgb -= max(c.rgb - F, 0.0) * (1.0 - m);
    if (uAODebug > 0.5) c.rgb = uAODebug > 1.5 ? vec3(c.a) : vec3(at.x);
  }
  gl_FragColor = vec4(c.rgb, 1.0);
}`;
