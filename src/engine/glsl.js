// The shader text every material shares: noise, air, bounce light, lamplight, sky, caustics, wind, shadow.
import * as THREE from 'three';
import { LAMP_TEX, GI_BOX, SHADE, WALK, WAKE_N } from './uniforms.js';

export const NOISE = /* glsl */ `
float lrHash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float lrHash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float lrNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(lrHash12(i), lrHash12(i+vec2(1,0)), u.x), mix(lrHash12(i+vec2(0,1)), lrHash12(i+vec2(1,1)), u.x), u.y); }
float lrFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * lrNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
float lrFbm3(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ s += a * lrNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
// fallen petals: rotated ovals in jittered cells over two scales; dens 0..1 keeps that share of cells.
// px = fwidth of p in metres per pixel (from the caller, so this stays legal in vertex shaders); once a petal
// falls under a pixel it is replaced by its mean coverage instead of shimmering
float lrPetals(vec2 p, float dens, float px){
  float acc = 0.0;
  for (int l = 0; l < 2; l++) {
    float fl = float(l);
    vec2 q = p * (7.0 + fl * 4.3) + fl * 17.3;
    vec2 c = floor(q), f = fract(q) - 0.5;
    float h = lrHash12(c + fl * 31.0);
    if (fract(h * 91.7) < dens) {
      vec2 d = f - (vec2(h, fract(h * 37.1)) - 0.5) * 0.45;
      float a = h * 6.283;
      d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
      // (where the density moves, a petal comes and goes softly)
      acc = max(acc, smoothstep(0.17, 0.1, length(d * vec2(1.0, 1.7))) * min((dens - fract(h * 91.7)) * 25.0, 1.0));
    }
  }
  return mix(acc, dens * 0.09, smoothstep(0.012, 0.04, px));
}
`;

export const UNIFORMS_GLSL = /* glsl */ `
uniform float uTime, uMist, uSnow, uWet, uRain, uNight, uFlash, uSpirit, uLampOn;
uniform float uPxM;
uniform vec3 uSunDir, uTrueSun, uMoonDir, uSunCol, uFogSun, uFogAway, uFlashDir, uSkyZen, uSkyHor, uAmbUp, uAmbDown, uViewPos, uFwCol, uFwDir;
uniform vec4 uFogParams, uWind, uSeason, uBoat, uSel, uSelR;
`;

// Aerial perspective: uniform haze + exponential height fog + a thin drifting mist layer over the water,
// in-scattering warm toward the sun and cool away from it. Used by every surface, the sky and the water.
export const ATMOS = /* glsl */ `
float lrExpLayer(float k, float b, float y0, float dy, float dist){
  float h0 = k * exp(-b * y0);
  return abs(dy) > 0.01 ? h0 * (1.0 - exp(-b * dy)) / (b * dy / dist) : h0 * dist;
}
// optical depth split into the haze (x) and the low mist over water and fields (y)
vec2 lrOptical2(vec3 ro, vec3 rd, float dist){
  float dy = rd.y * dist;
  // the haze eases in over the first hundred metres or so: the town stays crisp while ridges a kilometre off layer
  // into the air
  float od = (uFogParams.x * dist + lrExpLayer(uFogParams.y, uFogParams.z, ro.y, dy, dist)) * dist / (dist + 120.0);
  // mist hugging the water, broken into slow drifting banks
  float near = min(dist, 220.0);
  vec3 mp = ro + rd * near * 0.55;
  float bank = lrNoise(mp.xz * 0.018 + uTime * vec2(0.011, -0.017)) * 0.75 + lrNoise(mp.xz * 0.05 - uTime * 0.02) * 0.5;
  float mist = lrExpLayer(0.009 * uMist, 0.38, max(ro.y, 0.0), clamp(dy, -12.0, 400.0), dist);
  return vec2(od, mist * (0.2 + 1.1 * bank * bank));
}
float lrOptical(vec3 ro, vec3 rd, float dist){ vec2 o = lrOptical2(ro, rd, dist); return o.x + o.y; }
vec3 lrFogColor(vec3 rd){
  float s = max(dot(rd, uTrueSun), 0.0);
  float glow = pow(s, 5.0) * 0.75 + pow(s, 40.0) * 0.6;
  vec3 c = mix(uFogAway, uFogSun, glow);
  // lightning lights the haze from inside
  c += uFlash * vec3(0.55, 0.6, 0.8) * (0.4 + 0.6 * max(dot(rd, uFlashDir), 0.0));
  // and a firework's burst lights the haze and its own smoke, most of all around it
  c += uFwCol * (0.035 + 0.25 * pow(max(dot(rd, uFwDir), 0.0), 8.0));
  return c;
}
// mist droplets scatter whiter than the bluish haze
vec3 lrMistColor(vec3 fc){ return mix(fc, vec3(dot(fc, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.03, 1.02, 1.0), 0.6) * 1.08; }
vec3 lrAtmos(vec3 col, vec3 wp){
  vec3 v = wp - cameraPosition; float dist = length(v); vec3 rd = v / max(dist, 1e-4);
  vec2 o = lrOptical2(cameraPosition, rd, dist);
  float T = exp(-(o.x + o.y));
  vec3 fc = lrFogColor(rd);
  return col * T + mix(fc, lrMistColor(fc), o.y / max(o.x + o.y, 1e-5)) * (1.0 - T);
}
`;

// The haze that lies in the hollows of the hills: thick on the valley floors, gone some way up each slope, so a ridge
// stands dark along its crest and pale at its foot, against the next one paler still. The hills' trees and the ground
// under them (land/hills.js, terrain.js) wear it over the rest of the air. Needs UNIFORMS_GLSL, NOISE and ATMOS first.
// rgb: its own light, a: how much comes through it
export const HOLLOW = /* glsl */ `
vec4 lrHollowAir(vec3 wp){
  vec3 v = wp - cameraPosition; float dist = length(v), r = length(wp.xz);
  // the floor of the land rises towards the far ranges
  float flr = 13.0 * pow(smoothstep(270.0, 720.0, r), 1.6) + 42.0 * smoothstep(900.0, 1900.0, r) + 70.0 * smoothstep(2700.0, 4600.0, r);
  float up = max(wp.y - flr, 0.0), H = mix(15.0, 60.0, smoothstep(700.0, 3000.0, r));
  float bank = 0.55 + 0.9 * lrNoise(wp.xz * 0.0042 + vec2(uTime * 0.0016, -uTime * 0.001));
  float od = exp(-up / H) * bank * smoothstep(280.0, 1100.0, dist) * min(uFogParams.x * 620.0 + uFogParams.y * 150.0, 1.0) * (1.0 + 0.7 * smoothstep(800.0, 2000.0, dist));
  float T = exp(-od);
  // by night the crests stand a little darker than the sky behind them, and the moon's light lies in the mist below
  return vec4(lrMistColor(lrFogColor(v / dist)) * (1.0 - T) * (1.0 + 0.12 * uNight), T * (1.0 - 0.33 * uNight * smoothstep(0.2, 2.6, up / H) * (1.0 - 0.8 * smoothstep(1900.0, 3200.0, r))));
}
vec3 lrHollow(vec3 col, vec3 wp){ vec4 a = lrHollowAir(wp); return col * a.a + a.rgb; }
`;

// The light of the place: how much sky a point sees and from which side, and what the lit ground, water, walls and
// lamps around it throw back (engine/bounce-light.js). Read a step off the surface, so a wall never reads the room behind it.
// Everything is a white surface's radiance (irradiance over pi), as uAmbUp is. Needs UNIFORMS_GLSL first
// The fields are volumes laid out as sixteen heights in a 4 x 4 sheet: one pass can then write any part of them, where
// a pass a slice of a true 3D texture costs more than everything drawn in it
export const GI_VOL = /* glsl */ `
vec4 lrGiVol(highp sampler2D t, vec2 uv, float y, float first, float n){
  float e = 2.0 / float(textureSize(t, 0).x), z = clamp(y * n - 0.5, 0.0, n - 1.001), l = floor(z);
  uv = clamp(uv, e, 1.0 - e);
  float a = first + l + 0.01, b = a + 1.0;
  return mix(textureLod(t, (uv + vec2(floor(mod(a, 4.0)), floor(a * 0.25))) * 0.25, 0.0), textureLod(t, (uv + vec2(floor(mod(b, 4.0)), floor(b * 0.25))) * 0.25, 0.0), z - l);
}
`;
export const GI_GLSL = /* glsl */ `
${GI_VOL}
uniform highp sampler2D tGiV, tGiE;
uniform float uGiOn;
vec4 lrGiV = vec4(0.0, 0.5, 0.0, 0.5); // the sky seen: its direction times its share, its mean share
vec3 lrGiSky = vec3(0.0), lrGiBounce = vec3(0.0);
float lrGiGlint = 0.0; // the share of the sun's mirrored light that comes up to here off the water
const vec3 LR_LUM = vec3(0.2126, 0.7152, 0.0722);
void lrGiRead(vec3 wp, vec3 n){
  lrGiV = vec4(0.0, 0.5, 0.0, 0.5);
  vec4 a = vec4(uAmbDown * 0.5, 0.0);
  vec3 b = vec3(0.0, -0.5 * dot(uAmbDown, LR_LUM), 0.0);
  if (uGiOn > 0.5) {
    vec3 q = wp + n * 0.75;
    vec2 uv = q.xz / ${GI_BOX.SPAN.toFixed(1)} + 0.5;
    float k = smoothstep(0.5, 0.47, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
    float h = (q.y - ${GI_BOX.Y0.toFixed(2)}) / ${GI_BOX.HIGH.toFixed(1)};
    k *= 1.0 - smoothstep(0.98, 1.2, h);
    if (k > 0.0) {
      vec4 v = lrGiVol(tGiV, uv, h, 0.0, 16.0);
      lrGiV = mix(lrGiV, vec4(v.xyz - 0.5, v.w * 0.5), k);
      a = mix(a, lrGiVol(tGiE, uv, h, 0.0, 8.0), k);
      b = mix(b, lrGiVol(tGiE, uv, h, 8.0, 8.0).xyz, k);
    }
  }
  // a gap low down shows the sky's bright horizon, the open ground mostly its deep top
  float m = clamp(0.5 * lrGiV.y / max(lrGiV.w, 0.03), 0.02, 1.0);
  vec3 tint = clamp(mix(uSkyHor, uSkyZen, pow(m, 0.42)) / max(mix(uSkyHor, uSkyZen, 0.747), vec3(1e-4)), vec3(0.6), vec3(2.2));
  lrGiSky = uAmbUp * tint * max(lrGiV.w + dot(lrGiV.xyz, n), 0.0);
  // the side of the sky the low sun is in
  float low = smoothstep(0.5, 0.0, uTrueSun.y) * smoothstep(-0.26, -0.02, uTrueSun.y);
  if (low > 0.001) {
    vec3 g = normalize(vec3(uTrueSun.x, 0.22, uTrueSun.z));
    lrGiSky += uFogSun * (0.34 * low * max(dot(n, g) * 0.8 + 0.2, 0.0) * clamp(2.0 * (lrGiV.w + dot(lrGiV.xyz, g)), 0.0, 1.0));
  }
  // from two bands to a surface's light without the straight formula's black far side (Geomerics, 2015): a floor under a
  // roof, turned from the bright ground outside, still gets what the ceiling sends down
  float al = max(dot(a.rgb, LR_LUM), 1e-5), bl = length(b), r = min(0.5 * bl / al, 0.95);
  float q = clamp(0.5 + 0.5 * dot(b, n) / max(bl, 1e-6), 1e-4, 1.0), flat_ = (1.0 - r) / (1.0 + r);
  lrGiBounce = a.rgb * (flat_ + (1.0 - flat_) * (2.0 + 2.0 * r) * pow(q, 1.0 + 2.0 * r));
  lrGiGlint = a.a;
}
// the share of a mirrored look (direction r) that finds the sky rather than a wall or a ceiling
float lrGiOpen(vec3 r){ return clamp(2.0 * (lrGiV.w + dot(lrGiV.xyz, r)), 0.0, 1.0); }
`;

// the same, read once a vertex and carried across the face: for the ground, whose material has no texture unit left
export const GI_VERT = /* glsl */ `
varying vec3 vGiS, vGiB; varying vec4 vGiV;
${GI_GLSL}`;
export const GI_FRAG_CARRIED = /* glsl */ `
varying vec3 vGiS, vGiB; varying vec4 vGiV;
vec4 lrGiV; vec3 lrGiSky, lrGiBounce; float lrGiGlint = 0.0;
void lrGiRead(vec3 wp, vec3 n){ lrGiV = vGiV; lrGiSky = vGiS; lrGiBounce = vGiB; }
float lrGiOpen(vec3 r){ return clamp(2.0 * (lrGiV.w + dot(lrGiV.xyz, r)), 0.0, 1.0); }
`;

// Every lamp in town, from the light grid (static) and the moving list (dynamic). Constant loop bounds, so adding
// lamps never recompiles a program. Needs UNIFORMS_GLSL first; works in vertex and fragment shaders. Leaves its sums in
// globals for the caller's hooks: lrLampE (wrapped N.L irradiance, also returned), lrLampB (irradiance at the back
// face, for translucency), lrLampS (GGX specular radiance, when lrLampRough < 0.8 is set before the call).
export const LAMPS_GLSL = /* glsl */ `
uniform highp sampler2D tLamps;
uniform vec4 uLampGrid;
uniform float uLampFull;
uniform float uFlick[16];
uniform float uDynAll;
uniform vec4 uDynPos[${LAMP_TEX.DYN}];
uniform vec4 uDynCol[${LAMP_TEX.DYN}];
uniform highp sampler2D tWake;
uniform vec4 uWakeP;
uniform vec4 uGhost, uGhostR;
uniform vec3 uCall;
uniform float uAloft;
#define NEAR_L ${SHADE.NEAR.toFixed(3)}
#define FAR_L ${SHADE.FAR.toFixed(3)}
vec3 lrLampE = vec3(0.0), lrLampB = vec3(0.0), lrLampS = vec3(0.0);
float lrLampRough = 1.0;
// how lit this spot is: 0 dark, a breathing ember where the light could be carried next, then the wick catches,
// flares and settles at 1
bool lrInGhost(vec3 wp){
  vec2 d = wp.xz - uGhost.xy;
  return wp.y < uGhostR.z && all(lessThan(abs(vec2(d.x * uGhostR.x - d.y * uGhostR.y, d.x * uGhostR.y + d.y * uGhostR.x)), uGhost.zw));
}
float lrWake(vec3 wp){
  if (uGhostR.w > 0.5 && lrInGhost(wp)) return 1.0;
  ivec2 i = clamp(ivec2((wp.xz - uWakeP.xy) * uWakeP.z), ivec2(0), ivec2(${WAKE_N - 1}));
  vec2 w = texelFetch(tWake, i, 0).rg;
  if (w.x > 2.5e9) return 0.2 + 0.07 * sin(uTime * 9.0 + (wp.x - wp.z) * 1.7) + 0.03 * sin(uTime * 23.0 + wp.x);
  if (w.x > 1.5e9) return 0.05 + 0.045 * sin(uTime * 2.1 - (wp.x + wp.z) * 0.22) + uCall.z * exp(-dot(wp.xz - uCall.xy, wp.xz - uCall.xy) * 0.012);
  float a = uWakeP.w - w.x - w.y * max(wp.y - 3.0, 0.0);
  return a <= 0.0 ? 0.0 : (1.0 - exp(-a * 9.0)) * (1.0 + 1.5 * a * 6.0 * exp(-a * 5.0));
}
// I: intensity (irradiance at 1 m), R2: reach squared, s2: the source's size squared (keeps the near field finite)
void lrLampOne(vec3 L, float d2, vec3 I, float R2, float s2, vec3 nW, float wrap, vec3 V){
  float x = d2 / R2;
  float win = 1.0 - x * x;
  vec3 E = I * (win * win / (d2 + s2));
  float id = inversesqrt(d2);
  vec3 l = L * id;
  float ndl = dot(nW, l);
  lrLampE += E * max((ndl + wrap) / (1.0 + wrap), 0.0);
  lrLampB += E * max(-ndl, 0.0);
  if (lrLampRough < 0.8 && ndl > 0.0) {
    // GGX, widened for a source of finite size so a lantern on wet stone is a soft oval, not a sub-pixel spark
    float a = lrLampRough * lrLampRough;
    float ae = min(a + 0.5 * sqrt(s2) * id, 1.0);
    vec3 H = normalize(l + V);
    float nh = max(dot(nW, H), 0.0), lh = max(dot(l, H), 0.1);
    float dn = nh * nh * (ae * ae - 1.0) + 1.0;
    float F = 0.04 + 0.96 * pow(1.0 - lh, 5.0);
    lrLampS += E * (ndl * a * a / (3.14159 * dn * dn) * F * 0.25 / (lh * lh) * (1.0 - smoothstep(0.6, 0.8, lrLampRough)));
  }
}
float lrFlicker(float ph){ return uFlick[int(ph * 16.0) & 15]; }
#ifdef LAMP_SHADE
uniform highp sampler2DShadow tLampSh;
uniform vec4 uShade; // a face's share of the sheet, lamps a row, how far from the eye shadows go
uniform highp sampler2D tWalk;
uniform vec4 uWalk; // the corner of the squares people are sorted into, squares a metre, 0 when there is nobody
uniform vec2 uShadeF; // a texel's share of a face, how much wider than square a face looks
// how much of a lamp this point sees: d from the lamp to it, by the lamp's own picture of what stands round it
float lrLampSeen(vec3 d, int tile){
  vec3 a = abs(d); vec2 st; float m; int f;
  if (a.x >= a.y && a.x >= a.z) { m = a.x; st = vec2(d.x > 0.0 ? d.z : -d.z, d.y); f = d.x > 0.0 ? 0 : 1; }
  else if (a.z >= a.y) { m = a.z; st = vec2(d.z > 0.0 ? -d.x : d.x, d.y); f = d.z > 0.0 ? 2 : 3; }
  else { m = a.y; st = vec2(d.y > 0.0 ? d.x : -d.x, d.z); f = d.y > 0.0 ? 5 : 4; }
  if (m < NEAR_L + 0.02) return 1.0;
  int cols = int(uShade.z);
  vec2 at = vec2(float((tile % cols) * 3 + f % 3), float((tile / cols) * 2 + f / 3));
  vec2 uv = st / (m * uShadeF.y) * 0.5 + 0.5;
  float z = FAR_L / (FAR_L - NEAR_L) - FAR_L * NEAR_L / ((FAR_L - NEAR_L) * (m - 0.03 - 0.012 * m));
  // the paper of a lantern is a wide light: the further behind its caster, the softer. Four looks, each four texels
  vec2 k = uShade.xy * (1.3 * uShadeF.x), c = (at + uv) * uShade.xy;
  return 0.25 * (textureLod(tLampSh, vec3(c + k * vec2(-0.4, -1.0), z), 0.0) + textureLod(tLampSh, vec3(c + k * vec2(1.0, -0.4), z), 0.0)
    + textureLod(tLampSh, vec3(c + k * vec2(0.4, 1.0), z), 0.0) + textureLod(tLampSh, vec3(c + k * vec2(-1.0, 0.4), z), 0.0));
}
// what the people near by take of it: L from the point to the lamp. Each is an upright body, narrow at the ankles and
// the head, looked at where the way to the lamp passes nearest to it; softer the further it stands from what it falls on
float lrWalkers(vec3 wp, vec3 L){
  vec2 g = (wp.xz - uWalk.xy) * uWalk.z;
  if (uWalk.w < 0.5 || g.x < 0.0 || g.y < 0.0 || g.x >= ${WALK.N}.0 || g.y >= ${WALK.N}.0) return 1.0;
  ivec2 c = ivec2(g) * 2; float s = 1.0;
  for (int i = 0; i < 4; i++) {
    vec4 b = texelFetch(tWalk, c + ivec2(i & 1, i >> 1), 0);
    if (b.w <= 0.0) break;
    vec2 to = b.xz + uWalk.xy - wp.xz;
    float t = clamp(dot(to, L.xz) / max(dot(L.xz, L.xz), 1e-3), 0.0, 0.96);
    float y = (wp.y + L.y * t - b.y) / b.w, d = length(to - L.xz * t);
    float r = mix(0.12, 0.23, smoothstep(0.1, 0.5, y)) * (1.0 - 0.5 * smoothstep(0.82, 0.9, y));
    float soft = 0.05 + 0.16 * t / (1.0 - t);
    s *= 1.0 - (1.0 - smoothstep(r - min(soft, r), r + soft, d)) * smoothstep(1.02 + soft, 0.98 - soft * 0.5, y) * smoothstep(-0.12, 0.0, y) * min(r / soft * 1.3, 1.0);
  }
  return s;
}
#endif
#ifdef LAMP_ROOF
vec3 lrRoof = vec3(0.0); // the slope this tile lies in, its upward normal
#endif
vec3 lrLamps(vec3 wp, vec3 nW, float wrap){
  lrLampE = vec3(0.0); lrLampB = vec3(0.0); lrLampS = vec3(0.0);
  if (uLampOn <= 0.01) return lrLampE;
  vec3 V = normalize(cameraPosition - wp);
  vec2 g = (wp.xz - uLampGrid.xy) * uLampGrid.z;
  int dyn = 0;
  if (g.x >= 0.0 && g.y >= 0.0 && g.x < uLampGrid.w && g.y < uLampGrid.w) {
    ivec2 ci = ivec2(g);
    int h = ci.y * ${LAMP_TEX.NC} + ci.x;
    vec4 hd = texelFetch(tLamps, ivec2(h % ${LAMP_TEX.W}, h / ${LAMP_TEX.W}), 0);
    int hx = int(hd.x + 0.5);
    int cnt = hx & 15;
    dyn = int(hd.w + 0.5);
    // a face turned up above every lamp of its cell (a roof) gets none of their light
    if (cnt > 0 && (nW.y < 0.35 || wp.y < hd.z)) {
      int e0 = (hx >> 4) * 1024 + int(hd.y + 0.5);
      // entries hold their position relative to the cell's centre, so half floats keep them to the millimetre
      vec2 cc = (vec2(ci) + 0.5) / uLampGrid.z + uLampGrid.xy;
      vec3 rel = wp - vec3(cc.x, 0.0, cc.y);
      // each cell's list runs strongest first: four, then two more only where they are there and the surface near
      // enough for them to show; fixed counts with the fetches outside the test, so the compiler can unroll them
      int n2 = (cnt > 4 && uLampFull > 0.5 && length(cameraPosition - wp) < 110.0) ? ${LAMP_TEX.CAP} : 4;
      #ifdef LAMP_SHADE
        float lrShadeK = uShade.w > 0.0 ? 1.0 - smoothstep(uShade.w * 0.7, uShade.w, length(cameraPosition - wp)) : 0.0;
      #endif
      for (int k = 0; k < ${LAMP_TEX.CAP}; k++) {
        if (k >= n2) break;
        int e = e0 + k;
        ivec2 tc = ivec2((e & 1023) * 2, ${LAMP_TEX.HR} + (e >> 10));
        vec4 A = texelFetch(tLamps, tc, 0);
        vec4 B = texelFetch(tLamps, tc + ivec2(1, 0), 0);
        vec3 L = A.xyz - rel;
        float d2 = dot(L, L), R2 = A.w * A.w;
        if (k < cnt && d2 < R2) {
          vec3 I = B.rgb;
          float s2 = 0.28; // (wider than the lantern is: on the wall it hangs by, its true heart is past white, a flat blot)
          if (B.w > 3.5 && B.w < 5.5) {
            // a window: a cosine lobe out of its facade (its azimuth in the code), nothing behind it
            float az = (B.w - 4.0) * 6.2831853;
            I *= max(-(sin(az) * L.x + cos(az) * L.z) * inversesqrt(d2), 0.0);
            s2 = 0.4;
          } else if (B.w < 1.0) I *= lrFlicker(B.w);
          else if (B.w > 7.5) {
            // a lamp with a picture of its own shadows: its place in the sheet, and a thousand more if it burns steadily
            int id = int(B.w) - 8; bool still = id >= 1000; if (still) id -= 1000; else I *= lrFlicker((float(id & 15) + 0.5) / 16.0);
            #ifdef LAMP_SHADE
              if (lrShadeK > 0.0 && dot(nW, L) > -wrap * sqrt(d2)) {
                I *= mix(1.0, lrLampSeen(-L - nW * 0.05, id), lrShadeK);
                #ifndef NO_WALKERS
                  if (k < 3) I *= mix(1.0, lrWalkers(wp, L), lrShadeK);
                #endif
              }
            #endif
          }
          #ifdef LAMP_ROOF
            // a lamp under the eave is under the whole roof: the round flank of a tile must not catch it through the seams
            I *= smoothstep(-0.02, 0.05, dot(lrRoof, L) * inversesqrt(d2));
          #endif
          lrLampOne(L, d2, I, R2, s2, nW, wrap, V);
        }
      }
    }
  }
  // the moving lamps whose reach covers this cell, and the wide ones (a firework's burst) wherever they are
  dyn |= int(uDynAll + 0.5);
  if (dyn > 0) for (int i = 0; i < ${LAMP_TEX.DYN}; i++) {
    if (((dyn >> i) & 1) == 0) continue;
    vec4 p = uDynPos[i];
    vec3 L = p.xyz - wp;
    float d2 = dot(L, L), R2 = p.w * p.w;
    if (d2 >= R2) continue;
    vec4 c = uDynCol[i];
    vec3 I = c.rgb * (c.w < 1.0 ? lrFlicker(c.w) : 1.0);
    #ifdef LAMP_ROOF
      I *= smoothstep(-0.02, 0.05, dot(lrRoof, L) * inversesqrt(d2));
    #endif
    lrLampOne(L, d2, I, R2, 0.09, nW, wrap, V);
  }
  // the lamp is the bright thing in the frame: what it falls on sits a stop under its paper
  float up = uLampOn * mix(0.62, 2.0, uAloft);
  lrLampE *= up; lrLampB *= up; lrLampS *= uLampOn * (1.0 + 1.5 * uAloft);
  // (a shine is never brighter than what shines: at a grazing look the lobe ran to thousands on one pixel, and the river
  // drew that pixel out into a white column)
  lrLampS *= min(1.0, 3.0 / max(max(lrLampS.r, max(lrLampS.g, lrLampS.b)), 1e-4));
  return lrLampE;
}
`;

// the sky as seen in a glossy surface: the same gradient the dome draws, the ground and haze below the horizon, and
// the whole hemisphere's average as roughness spreads the lobe
// the stone of the town: the canal's banks and everything built of granite read as one
export const GRANITE = /* glsl */ `// granite at arm's length: chalky feldspar, grey quartz and black biotite a few millimetres across, as a tone about
// 1. uv: metres on the face; px: metres a pixel spans. Each mineral fades to its mean share as its grains fall under
// a pixel, so the stone keeps its tone at any distance
float stGranite(vec2 uv, float px, float seed) {
  vec2 q = uv + seed * 3.7;
  float t = 1.0;
  float kF = 1.0 - smoothstep(0.35, 0.85, px * 160.0);
  if (kF > 0.0) {
    float n = lrNoise(q * 160.0) * 0.7 + lrNoise(q * 370.0 + 7.0) * 0.3;
    t += (smoothstep(0.54, 0.64, n) - 0.33) * 0.24 * kF;
  }
  float kB = 1.0 - smoothstep(0.35, 0.85, px * 420.0);
  if (kB > 0.0) {
    float n = lrNoise(mat2(0.8, 0.6, -0.6, 0.8) * q * 420.0 + 13.0);
    t -= (smoothstep(0.73, 0.79, n) - 0.06) * 0.5 * kB;
  }
  return t;
}
`;
export const CHISEL = /* glsl */ `// chisel work: parallel strokes freq to the metre, running along dir, each stroke its own length (segF: breaks per
// metre along it). Returns how deep in a groove this point is; slope gets the groove walls' tilt in uv
float stStrokes(vec2 uv, vec2 dir, float freq, float segF, float px, float seed, out vec2 slope) {
  slope = vec2(0.0);
  // a stroke a pixel wide reads as drawn hatching, not as a groove: they go before that
  float k = 1.0 - smoothstep(0.15, 0.4, px * freq);
  if (k <= 0.0) return 0.0;
  vec2 pd = vec2(-dir.y, dir.x);
  float s = dot(uv, pd) * freq + (lrNoise(uv * 9.0 + seed) - 0.5) * 0.9;
  float row = floor(s), q = fract(s) - 0.5;
  float on = smoothstep(0.38, 0.52, lrNoise(vec2(dot(uv, dir) * segF + row * 1.7, row * 3.1 + seed)));
  float g = smoothstep(0.4, 0.06, abs(q)) * on * k;
  slope = pd * sign(q) * g;
  return g;
}
`;
const SKYSPEC = /* glsl */ `
vec3 lrSkyRadiance(vec3 R, float rough){
  float up = R.y;
  vec3 sky = mix(uSkyHor, uSkyZen, pow(max(up, 0.0), 0.42));
  vec3 below = mix(uSkyHor * 0.5, uAmbDown, smoothstep(0.0, -0.35, up));
  vec3 c = mix(below, sky, smoothstep(-0.05, 0.05, up));
  return mix(c, uAmbUp * 0.8 + uAmbDown * 0.2, rough * rough);
}
`;

// sunlight thrown up off the water: bright wandering lines, softer the further they have come (h: metres above it).
// Its mean is about 1
const CAUSTIC = /* glsl */ `
float lrCaustic(vec2 p, float h){
  vec2 w = vec2(lrNoise(p * 0.7 + uTime * 0.21), lrNoise(p * 0.7 + 9.7 - uTime * 0.17)) * 1.5;
  float a = 1.0 - abs(lrNoise(p * 1.15 + w + uTime * vec2(0.13, -0.1)) * 2.0 - 1.0);
  float b = 1.0 - abs(lrNoise(p * 2.1 - w * 1.2 - uTime * vec2(0.16, 0.11) + 4.3) * 2.0 - 1.0);
  float s = 1.0 / (1.0 + 0.16 * h);
  return mix(1.0, pow(a, 7.0) * 2.6 + pow(b, 6.0) * 1.7 + 0.22, s);
}
`;

export const VERT_HEAD = /* glsl */ `
varying vec3 vLrWP;
${UNIFORMS_GLSL}
${NOISE}
`;

// wind for plants: bend grows with height above the instance origin (h in metres) times stiffness
export const WIND_GLSL = /* glsl */ `
// gust fronts: bands of stronger wind, long across the wind and short along it, rolling downwind
float lrGust(vec2 xz){
  vec2 wd = normalize(uWind.xy);
  vec2 q = vec2(dot(xz, wd), dot(xz, vec2(-wd.y, wd.x)));
  vec2 g = vec2((q.x - uTime * (3.0 + uWind.z * 5.0)) * 0.045, q.y * 0.014);
  return smoothstep(0.35, 0.8, lrNoise(g) * 0.65 + lrNoise(g * 2.3 + 7.1) * 0.35);
}
vec3 lrWindOffset(vec3 wpRoot, float h, float stiff){
  vec2 wd = normalize(uWind.xy);
  float gust = 0.15 + 0.85 * lrGust(wpRoot.xz);
  float s = uWind.z * (0.6 + gust) * stiff;
  float bend = h * h * 0.02;
  float flutter = sin(uTime * 2.7 + wpRoot.x * 0.7 + wpRoot.z * 0.9) * 0.25 + sin(uTime * 4.9 + wpRoot.z * 1.3) * 0.12;
  return vec3(wd.x, 0.0, wd.y) * bend * s * (1.0 + flutter) + vec3(0.0, -bend * s * 0.15, 0.0);
}
`;

// the sun's shadow, looked up once: three's light loop takes the value the hooks also use (grass, leaves and canal
// weeds light their back faces with it), instead of a second five-tap PCF
const SHADOW_CALL = 'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
export const LIGHTS_BEGIN = /* glsl */ `
float lrShadow = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  lrShadow = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias * lrSelf, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
#endif
lrGiRead(vLrWP, lrNW);
${THREE.ShaderChunk.lights_fragment_begin.replace(SHADOW_CALL, `( UNROLLED_LOOP_INDEX == 0 ? lrShadow : ${SHADOW_CALL} )`)
  // the ambient of the place, not one hemisphere for the whole town
  .replace('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', 'if ( UNROLLED_LOOP_INDEX == 0 ) irradiance += (lrGiSky + lrGiBounce) * PI;')}`;

export const FRAG_HEAD = /* glsl */ `
/*SHADE*/
float lrSheen = 1.0; // how much of the sun's own gloss this surface shows
float lrSelf = 1.0; // a surface whose own relief is finer than a pixel looks up its shadow from this many biases off itself
varying vec3 vLrWP;
uniform float uAoW, uSkySpec;
uniform vec4 uNearFade;
float lrBayer4(vec2 p) {
  ivec2 q = ivec2(p) & 3;
  const float M[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (M[q.x + q.y * 4] + 0.5) / 16.0;
}
${UNIFORMS_GLSL}
${NOISE}
${ATMOS}
${LAMPS_GLSL}
${GI_GLSL}
${SKYSPEC}
${CAUSTIC}
`;

// faded out within 2.3..3.1 m of the eye (a narrow band: a wide one lay across the picture as a haze of dots); in close views (w - 1 > 0), what stands within 8 m of the eye in front of
// the target, near the line of sight and well above the target's ground, holds at half (paving and quays stay
// whole). Discarded first, before any shading is paid for
export const NEAR_FADE = /* glsl */ `
  if (uAoW > 0.5 && uNearFade.w > 0.5) {
    vec3 nfE = vLrWP - cameraPosition;
    float nfD = length(nfE);
    float nfOcc = clamp(uNearFade.w - 1.0, 0.0, 1.0);
    if (nfD < 3.5 || (nfOcc > 0.0 && nfD < 8.0)) {
      float nfKeep = smoothstep(2.3, 3.1, nfD);
      vec3 nfT = uNearFade.xyz - cameraPosition;
      float nfDT = length(nfT);
      if (nfOcc > 0.0 && nfD < nfDT - 1.0) {
        float nfCos = dot(nfE, nfT) / max(nfD * nfDT, 1e-4);
        nfOcc *= smoothstep(0.92, 0.97, nfCos) * (1.0 - smoothstep(6.0, 8.0, nfD)) * smoothstep(nfDT - 1.0, nfDT - 3.0, nfD) * smoothstep(1.0, 2.0, vLrWP.y - uNearFade.y);
        nfKeep = min(nfKeep, 1.0 - 0.5 * nfOcc);
      }
      if (nfKeep < lrBayer4(gl_FragCoord.xy)) discard;
    }
  }
`;

export const WP_VERT = /* glsl */ `
  {
    vec4 lrWP4 = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      lrWP4 = batchingMatrix * lrWP4;
    #endif
    #ifdef USE_INSTANCING
      lrWP4 = instanceMatrix * lrWP4;
    #endif
    vLrWP = (modelMatrix * lrWP4).xyz;
  }
`;
