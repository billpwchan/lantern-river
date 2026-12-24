// Skin, hair and cotton.
import { BROW } from './pose.js';

export const HEAD = `#define left_arm(s) ((s) > 0.0)\n`;

// ------------------------------------------------------------------ the surface
export const FRAG = BROW + /* glsl */ `
varying vec2 vPU; varying vec4 vPK; varying vec4 vLife; varying vec3 vLocal; varying vec3 vFold; varying float vHide;
uniform sampler2D uPeA, uPeB; uniform mediump sampler2DArray uHeA, uHeB; uniform vec3 uPeF[12]; uniform vec4 uPeSt[3];
float peRough = 0.85, peAO = 1.0, peSkin = 0.0, peSheen = 0.0; vec3 peN = vec3(0.0, 0.0, 1.0), peTr = vec3(0.0); bool peLit = false;
bool seatSkirt() { return vPK.x > 104.5 && vPK.x < 105.5 && vLife.y > 15.5 && vLife.y < 17.5; }
float peH(float x){ return fract(sin(x * 91.17) * 43758.5453); }
// plant dyes on homespun: indigo from the tenth dip to the first, undyed, tea, moss, plum, iron ink; madder red on a few
vec3 peTeam(float role, float s) { return (role < 18.1 ? vec3(0.42, 0.025, 0.016) : vec3(0.6, 0.33, 0.04)) * (0.85 + 0.3 * fract(s * 7.9)); }
vec3 peTop(float s, bool wmn){
  float h = fract(s * 13.7), k = fract(s * 5.91);
  vec3 deep = mix(vec3(0.028, 0.05, 0.12), vec3(0.06, 0.1, 0.19), k), pale = mix(vec3(0.13, 0.185, 0.25), vec3(0.27, 0.335, 0.385), k), raw = mix(vec3(0.47, 0.43, 0.355), vec3(0.33, 0.29, 0.225), k),
    tea = mix(vec3(0.2, 0.118, 0.062), vec3(0.115, 0.068, 0.04), k), moss = mix(vec3(0.1, 0.094, 0.056), vec3(0.145, 0.139, 0.102), k), plum = mix(vec3(0.115, 0.05, 0.072), vec3(0.2, 0.115, 0.135), k), ink = mix(vec3(0.05, 0.052, 0.06), vec3(0.135, 0.14, 0.145), k);
  vec3 c = wmn ? (h < 0.19 ? raw : h < 0.36 ? pale : h < 0.5 ? plum : h < 0.63 ? moss : h < 0.76 ? tea : h < 0.86 ? ink : h < 0.96 ? deep : vec3(0.31, 0.06, 0.045))
               : (h < 0.19 ? raw : h < 0.37 ? tea : h < 0.53 ? ink : h < 0.7 ? pale : h < 0.82 ? moss : h < 0.96 ? deep : plum);
  return c * (1.0 + (vec3(fract(s * 29.3), fract(s * 41.7), k) - 0.5) * 0.12);
}
// what goes under it, x for the skirt with the resist print on it; never the jacket's own colour over again
vec3 peLow(float s, vec3 top, bool skirt, out float print){
  float h = fract(s * 8.3), k = fract(s * 53.1); print = 0.0; vec3 c;
  if (skirt) { c = h < 0.2 ? vec3(0.03, 0.055, 0.15) : h < 0.42 ? vec3(0.04, 0.042, 0.052) : h < 0.57 ? vec3(0.105, 0.062, 0.038) : h < 0.7 ? vec3(0.075, 0.035, 0.05) : h < 0.82 ? vec3(0.13, 0.17, 0.215) : h < 0.92 ? vec3(0.075, 0.082, 0.05) : vec3(0.27, 0.245, 0.2); print = step(h, 0.2); }
  else c = h < 0.34 ? vec3(0.032, 0.037, 0.055) : h < 0.52 ? vec3(0.085, 0.08, 0.072) : h < 0.68 ? vec3(0.075, 0.095, 0.14) : h < 0.84 ? vec3(0.09, 0.056, 0.036) : vec3(0.22, 0.2, 0.165);
  float a = dot(top, vec3(0.3, 0.6, 0.1)), b = dot(c, vec3(0.3, 0.6, 0.1)); if (print < 0.5) c *= mix(1.0, a > 0.1 ? 0.6 : 1.9, smoothstep(0.35, 0.1, abs(log(a / b))));
  return c * (0.85 + 0.35 * k);
}
// ---- the players' silks. A blossom of five petals at q (m), r across: x how much of it is there, y toward its heart
vec2 peBloom(vec2 q, float r, float t, float f) { float a = atan(q.y, q.x) + t, l = length(q), e = r * (0.62 + 0.38 * abs(cos(a * 2.5))); return vec2(smoothstep(f, -f, l - e), smoothstep(r * 0.75, 0.0, l)); }
// sprigs embroidered here and there, a cell this big (m): x thread, y how light, z leaf or stem
vec3 peSprig(vec2 q, float cell, float s, float f) {
  vec2 i = floor(q / cell), u = q - (i + 0.5) * cell; float h = peH(i.x * 1.7 + i.y * 3.1 + s * 5.0), a = h * 6.2831853; u += (vec2(peH(h * 7.0), peH(h * 13.0)) - 0.5) * cell * 0.35; if (h < 0.3) return vec3(0.0);
  u = vec2(u.x * cos(a) - u.y * sin(a), u.x * sin(a) + u.y * cos(a)) / cell; f /= cell; vec2 b = peBloom(u - vec2(0.13, 0.08), 0.12, h * 9.0, f), b2 = peBloom(u - vec2(-0.12, 0.13), 0.075, h * 4.0, f);
  float st = smoothstep(0.012 + f, 0.012 - f, abs(u.y - 0.16 * sin(u.x * 5.0 + 0.6))) * step(abs(u.x), 0.24), lf = 0.0; for (int k = 0; k < 3; k++) { vec2 v = u - vec2(-0.16 + 0.14 * float(k), k == 1 ? -0.06 : -0.14); v = vec2(v.x * 0.8 + v.y * 0.6, v.y * 0.8 - v.x * 0.6); lf = max(lf, smoothstep(f * 2.0, -f * 2.0, length(v * vec2(1.0, 2.8)) - 0.07)); }
  float bl = max(b.x, b2.x); return vec3(max(bl, max(st, lf)), max(b.x * b.y, b2.x * b2.y), max(st, lf) * (1.0 - bl));
}
vec3 peStage(float pt, float s, bool dan, vec4 A, vec4 B) {
  float h = fract(s * 7.31); vec3 c, dye, line, bloom, leaf, trim; vec2 q = vPU; peAO = vPK.y; peRough = 0.6; peSheen = 0.12;
  // she in moon white over rose, or pale jade over plum; he in the blue of deep water, or a dusky violet
  if (dan) { dye = h < 0.5 ? vec3(0.25, 0.32, 0.38) : vec3(0.2, 0.31, 0.26); line = h < 0.5 ? vec3(0.42, 0.085, 0.12) : vec3(0.24, 0.06, 0.15); bloom = h < 0.5 ? vec3(0.5, 0.11, 0.15) : vec3(0.42, 0.1, 0.22); leaf = vec3(0.09, 0.17, 0.12); trim = line; }
  else { dye = h < 0.5 ? vec3(0.035, 0.085, 0.16) : vec3(0.085, 0.055, 0.15); line = vec3(0.42, 0.44, 0.43); bloom = vec3(0.42, 0.45, 0.46); leaf = vec3(0.16, 0.25, 0.24); trim = dye * 0.45; }
  if (pt == 106.0) { c = mix(line * 0.5, vec3(0.5, 0.48, 0.44), 1.0 - smoothstep(0.012, 0.016, vLocal.y)); return c; }
  if (pt == 107.0) { peAO = B.z; return vec3(0.52, 0.51, 0.48) * mix(0.75, 1.0, smoothstep(0.1, 0.6, A.r)); }      // the white of the under-collar
  if (pt < 122.5) {
    bool top = pt == 103.0, inner = pt == 119.0 && vPU.x > 9.0; if (inner) q.x -= 20.0;
    if (top) { q = vPU * vec2(4.0, 2.0); peAO = B.z; peN.xy += (B.xy * 2.0 - 1.0) * 1.0; }
    if (pt == 120.0) q.y *= 0.32;
    float f = max(fwidth(q.x), fwidth(q.y)) * 0.75 + 1e-5;
    if (pt == 121.0) { c = vec3(0.6, 0.6, 0.585) * (0.94 + 0.06 * lrNoise(q * vec2(90.0, 14.0))); peTr = c * 0.35; peRough = 0.55; peN.x += (lrNoise(vec2(q.x * 60.0, q.y * 5.0)) - 0.5) * 0.35; return c; }
    if (inner) { dye = line; bloom = vec3(0.5, 0.36, 0.3); leaf = dye * 0.6; }
    // the ground: figured in the weave, seen only as the light catches it
    float fg = smoothstep(0.35, 0.65, lrNoise(q * 38.0 + 7.0) * 0.6 + 0.2 * sin(q.x * 160.0 + 3.0 * sin(q.y * 60.0)) + 0.2) * (1.0 - smoothstep(0.004, 0.016, f)); c = dye * (0.96 + 0.08 * fg); peRough = 0.62 - 0.12 * fg;
    float y = pt == 119.0 ? q.y - (inner ? 0.02 : dan ? 0.5 : 0.06) : pt == 120.0 ? 0.5 - vPU.x : pt == 122.0 ? (1.0 - vPU.y) * 0.17 : 1.0;
    vec3 e = pt == 122.0 ? vec3(0.0) : peSprig(q + s, inner ? 0.21 : 0.17, s, f * 1.3); if (inner) e *= smoothstep(0.5, 0.25, q.y);
    c = mix(c, mix(bloom * mix(0.75, 1.25, e.y), leaf, e.z), e.x * (top ? 0.75 : 0.9)); peRough = mix(peRough, 0.45, e.x);
    // the border: a dark band between two gilt lines, a vine running in it
    float w = pt == 122.0 ? 0.045 : inner ? 0.05 : 0.055, on = smoothstep(f, -f, y - w);
    if (pt == 122.0) { c = mix(trim, dye, 0.25); vec2 b = peBloom(vec2(mod(q.x, 0.7854) - 0.3927, (vPU.y - 0.62) * 1.1) * 0.13, 0.026, 0.3, f * 0.13); c = mix(c, vec3(0.55, 0.4, 0.36), b.x); c = mix(c, vec3(0.5, 0.33, 0.1), b.y * b.x * 0.8); }
    if (on > 0.0 && !top) {
      vec3 bd = trim * (inner ? 0.55 : 0.8), gd = vec3(0.42, 0.29, 0.1); float x = pt == 120.0 ? vPU.y * 0.6 : pt == 122.0 ? q.x * 0.2 : q.x, sn = sin(x * 60.0), vn = smoothstep(0.0025 + f, 0.0025 - f, abs(y - w * 0.5 - 0.009 * sn)); vec2 b = peBloom(vec2((fract(x / 0.1047 + 0.25) - 0.5) * 0.1047, y - w * 0.5 + 0.004), 0.013, x * 0.0, f);
      bd = mix(bd, dan ? vec3(0.5, 0.42, 0.34) : line, max(vn, b.x) * 0.9); bd = mix(bd, gd, smoothstep(0.0022 + f, 0.0022 - f, min(abs(y - 0.005), abs(y - w + 0.003)))); c = mix(c, bd, on);
    }
    if (pt == 119.0 && !inner && !dan) { float x = abs(vLocal.x + 0.09 + 0.05 * (1.0 - vLocal.y)), g = smoothstep(0.022 + f, 0.022 - f, x) * step(0.0, vLocal.z); c = mix(c, mix(trim * 0.8, line, smoothstep(0.003 + f, 0.003 - f, abs(x - 0.015)) * 0.7), g); }
    if (!gl_FrontFacing) c = mix(c, trim, 0.6) * 0.6;
  } else if (pt < 123.5) {
    // the sash, a band and its hanging ends; and the collar's crossed bands
    float f = fwidth(q.y) + fwidth(q.x) + 1e-5; bool bd = vPU.x > 9.0; c = bd ? (dan ? trim : vec3(0.46, 0.46, 0.44)) : dan ? line * 0.85 : vec3(0.2, 0.05, 0.06); float v = fract(q.y), ln = smoothstep(0.03 + f * 6.0, 0.03 - f, min(abs(v - 0.14), abs(v - 0.86)));
    c = mix(c, vec3(0.45, 0.31, 0.11), ln * (bd ? 0.35 : 0.9)); if (!bd) { vec2 b = peBloom(vec2((fract(q.x / 0.07) - 0.5) * 0.07, (v - 0.5) * 0.07), 0.016, 0.0, f * 0.07); c = mix(c, vec3(0.5, 0.42, 0.3), b.x); } peRough = 0.55; if (!gl_FrontFacing) c *= 0.6;
  } else if (pt < 124.5) {
    // gilt filigree and kingfisher blue, with pearls: vPU.x 0..1 gilt wire, 2 feather, 4 pearl, 6 jade
    float k = floor(vPU.x * 0.5 + 0.01); vec2 u = vec2(vPU.x - k * 2.0, vPU.y); float n0 = sin(u.x * 75.0) * sin(u.y * 60.0);
    c = k < 0.5 ? vec3(0.62, 0.4, 0.12) * (0.7 + 0.45 * smoothstep(-0.2, 0.5, n0)) : k < 1.5 ? mix(vec3(0.02, 0.2, 0.36), vec3(0.03, 0.33, 0.4), 0.5 + 0.5 * sin(u.y * 90.0)) : k < 2.5 ? vec3(0.66, 0.63, 0.58) : vec3(0.18, 0.4, 0.27); peRough = k < 0.5 ? 0.34 : k < 1.5 ? 0.4 : 0.22; peSheen = 0.25; if (k > 0.5 && k < 1.5 && abs(u.x - 0.5) > 0.38) { c = vec3(0.62, 0.4, 0.12); peRough = 0.34; }
  } else if (pt < 125.5) {
    // silk flowers, and the threads of a tassel
    float rd = vPU.y; vec3 a = vPU.x < 1.0 ? vec3(0.56, 0.12, 0.16) : vPU.x < 2.0 ? vec3(0.62, 0.45, 0.42) : dan ? vec3(0.5, 0.1, 0.1) : vec3(0.3, 0.33, 0.33); c = a * mix(1.15, 0.65, smoothstep(0.9, 0.1, rd)); if (rd < 0.16 && vPU.x < 2.0) c = vec3(0.55, 0.38, 0.1); if (vPU.x > 2.0) c *= 0.7 + 0.5 * sin(vPU.y * 9.0 + vPU.x * 260.0); peTr = c * 0.3; peRough = 0.75;
  } else if (pt < 126.5) {
    // hair dressed with gum: long strands lying close, a hard light along them
    float st = lrNoise(vec2(vPU.x * 90.0, vPU.y * 4.0)) * 0.6 + lrNoise(vec2(vPU.x * 260.0, vPU.y * 9.0)) * 0.4; c = vec3(0.012, 0.0108, 0.0105) * (0.5 + 1.2 * st); peRough = 0.34 + 0.2 * st; peN.x += (st - 0.5) * 0.7;
  } else {
    // his cap: the robe's silk, stiffened, an edge of silver thread
    float f = fwidth(vPU.y) + 1e-5; c = dye * 0.8; float y = vPU.y, ln = smoothstep(0.02 + f, 0.02 - f, min(abs(y - 0.12), min(abs(y - 0.3), abs(y - 0.97)))); vec2 b = peBloom(vec2((fract(vPU.x / 0.12) - 0.5) * 0.12, (y - 0.21) * 0.14), 0.011, 0.0, f * 0.14); c = mix(c, line, max(ln, b.x) * 0.85); if (!gl_FrontFacing) c *= 0.5;
  }
  return c;
}
`;
// people brush the snow off themselves: flecks caught in the weave on shoulders and forearms, more on a hat, hardly any on hair
export const SNOW = /* glsl */ `
  if (uSnow > 0.001) {
    float sp = floor(vPK.x + 0.5), sk = uSnow * (sp < 102.5 || sp == 108.0 || sp == 113.0 || (sp > 114.5 && sp < 117.5) || (sp > 118.5 && sp < 127.5) ? 0.08 : sp > 127.5 ? 0.6 : sp > 113.5 ? 0.9 : sp > 111.5 ? 0.75 : sp > 110.5 ? 0.45 : sp < 103.5 || sp == 107.0 ? 0.6 : 0.2);
    float sn = lrNoise(vLocal.xz * 26.0 + vLife.z * 91.0), sf = lrNoise(vLocal.xz * 190.0 + vLocal.y * 60.0);
    float sc = smoothstep(0.5, 0.95, lrNW.y + (sn - 0.5) * 0.5) * smoothstep(0.7 - 0.6 * sk, 1.25 - 0.5 * sk, sf + 0.35 * lrNW.y * sn) * min(sk * 1.5, 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96), sc); roughnessFactor = mix(roughnessFactor, 0.6, sc);
  }`;
export const MAP = /* glsl */ `
{
  if (vHide > 0.0 && lrBayer4(gl_FragCoord.xy) < vHide) discard;
  float pt = floor(vPK.x + 0.5), s = vLife.z, role = vLife.w;
  bool play = role > 18.5 && role < 20.5, wmn = play || role == 2.0 || role == 3.0 || role == 6.0 || role == 17.0, kid = role == 16.0, old = role == 17.0 || role == 4.0 || role == 15.0, hawk = role > 12.5 && role < 15.5, crew = role > 17.5 && role < 18.5, hand = crew || role == 5.0 || role == 7.0 || (hawk && role < 14.5);
  peLit = play;
  float vd = length(vViewPosition), nearK = 1.0 - smoothstep(5.0, 11.0, vd);
  vec4 A = texture2D(uPeA, vPU), B = texture2D(uPeB, vPU);
  float face = floor(mod(vPK.z, 8.0) + 0.5), layer = floor(floor(vPK.z + 0.5) / 8.0), tone = floor(layer / 128.0); layer = mod(layer, 32.0);
  if (face > 0.5 && pt < 100.5) {
    vec2 hx = dFdx(vPU) * 2.0, hy = dFdy(vPU) * 2.0;
    if (vPU.x < 0.5 && vPU.y < 0.5) { A = textureGrad(uHeA, vec3(vPU * 2.0, layer), hx, hy); B = textureGrad(uHeB, vec3(vPU * 2.0, layer), hx, hy); }
    else A.rgb = pow(pow(A.rgb, vec3(2.2)) * uPeF[int(layer)], vec3(0.4545));
  }
  vec3 c;
  if (pt < 101.5) {
    float lash = 1.0;
    if (pt > 100.5 && vPK.w > 1.5) {
      // on the coarser heads the lid comes down as paint over the ball: the skin just above it, and the lashes at its edge
      float y = (vPU.y * 1024.0 - 58.0) * 0.24, e = mix(-6.5, 4.8, vPK.w - 2.0) - y, w = fwidth(y) + 0.05; const vec2 q = vec2(0.4126, 0.1865);
      if (vPK.w > 2.01 && (e > 0.0 || vPK.w > 2.9)) { A = face > 0.5 ? textureLod(uHeA, vec3(q * 2.0, layer), 1.0) : textureLod(uPeA, q, 1.0); if (face > 0.5) A.rgb = pow(pow(A.rgb, vec3(2.2)) * uPeF[int(layer)], vec3(0.4545)); B = vec4(0.5, 0.5, 0.7, 1.0); pt = 100.0; lash = mix(0.28, 0.78, smoothstep(0.2, 0.7 + 0.7 * w, e)); }
    }
    c = pow(A.rgb, vec3(2.2)) * lash;
    if (!gl_FrontFacing && pt < 100.5) discard;     // never the inside of the head
    peAO = B.z; peN = vec3(B.xy * 2.0 - 1.0, 0.0);
    if (pt > 100.5) {
      // the eye; shut, what the lids leave of it is the lashes' line
      float k = smoothstep(0.72, 0.96, vPK.w) * step(vPK.w, 1.5); peRough = mix(0.16, 0.7, k); peAO = 1.0; peN = vec3(0.0); c = mix(c * 0.92, vec3(0.05, 0.03, 0.022), k);
    }
    else {
      // some brown from the fields, some pale from the shop; hair black to rust brown at the ends, dull with dust
      float t = play ? 0.0 : fract(s * 23.9) - 0.5, hr = A.a;
      // the sheets' own face and hands, brought to the same skin as the further faces (see SKIN; feet were right)
      if (!play && (vPU.x > 0.5 || (face < 0.5 && vPU.y < 0.5))) c *= mix(vPU.x > 0.5 ? vec3(1.32, 1.44, 1.5) : wmn ? vec3(1.0, 1.06, 1.06) : vec3(1.17, 1.39, 1.52), vec3(1.0), hr);
      c *= mix(vec3(1.0) + t * vec3(-0.16, -0.24, -0.28), vec3(1.0 + 0.3 * fract(s * 7.7)), hr);
      if (!play) c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.12 * (1.0 - hr));     // the painter's light was warm, and so is ours
      if (hand && !crew) c *= mix(vPU.x > 0.5 ? vec3(0.74, 0.735, 0.74) : vec3(0.9, 0.865, 0.84), vec3(1.0), hr);       // out in every weather
      bool lng = wmn || (kid && face < 1.5);
      // the old have pepper-and-salt hair, cool against the skin: white, by lamplight it was as bright as the scalp and
      // they looked shaven
      if (old || (!kid && face > 5.5)) c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(0.9, 1.0, 1.12) * (wmn ? 0.58 : 0.38) * (0.7 + 0.6 * lrNoise(vLocal.xz * 260.0 + s * 40.0)), smoothstep(0.2, 0.8, hr));
      peSkin = 1.0 - hr; peRough = mix(kid ? 0.6 : 0.56, lng ? 0.5 : 0.78, hr);
      if (crew) {
        // the band tied round the brow
        float y = peBrow(vLocal), w = max(fwidth(y), 0.0006), k = smoothstep(0.0165 + w, 0.0165 - w, abs(y)); float fd = sin(y * 620.0 + 3.0 * sin(vLocal.x * 31.0 + s * 40.0) + vLocal.z * 40.0);
        c *= 1.0 - 0.45 * smoothstep(0.026, 0.0165, abs(y)) * (1.0 - k); c = mix(c, peTeam(role, s) * (0.86 + 0.14 * fd) * (0.85 + 0.3 * lrNoise(vLocal.xy * 900.0)), k); hr *= 1.0 - k; peSkin *= 1.0 - k; peRough = mix(peRough, 0.92, k); peN.xy *= 1.0 - k; peAO = mix(peAO, 0.95, k);
      }
      if (!play && !crew && vLocal.y < 0.52 && uSeason.w > 0.5) {
        // winter: the bare shins are bound in strips of cloth from the ankle up (绑腿), the feet in padded black shoes
        float y = vLocal.y, a = atan(vLocal.x - sign(vLocal.x) * 0.09, vLocal.z), v = (y + a * 0.0065) / 0.041, f = fract(v), w = fwidth(y) / 0.041;
        vec3 tie = fract(s * 5.3) < 0.55 ? vec3(0.3, 0.285, 0.245) : vec3(0.045, 0.06, 0.1); tie *= 0.82 + 0.3 * lrNoise(vec2(a * 9.0, y * 160.0) + s * 7.0);
        tie *= mix(0.55 + 0.45 * smoothstep(0.0, 0.16, f), 0.93, smoothstep(0.15, 0.6, w));
        float shoe = 1.0 - smoothstep(0.076, 0.079, y - 0.03 * smoothstep(0.03, -0.05, vLocal.z)), sole = 1.0 - smoothstep(0.011, 0.014, y);
        c = mix(tie, mix(vec3(0.024, 0.023, 0.025), vec3(0.3, 0.27, 0.21), sole), shoe); peSkin = 0.0; peRough = 0.93; peN = vec3(0.0); peAO = max(peAO, 0.6); hr = 0.0;
      }
      if (!lng && hr > 0.02) {
        // cropped hair: no hard edge to it, against the light it thins out, and each hair is its own length
        float nz = lrNoise(vLocal.xy * 700.0 + vLocal.z * 430.0), g = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        if (hr > 0.5 && g < 0.34 && nz * 0.34 > g * 1.15 - 0.02) discard;
        if (!old && face < 5.5) c *= mix(1.0, 0.58, hr); // black, the painted sheets' own light had it sandy
        c *= mix(1.0, 0.55 + 0.9 * lrNoise(vLocal.zy * vec2(420.0, 900.0) + vLocal.x * 300.0), hr * nearK); peN.xy *= mix(1.0, 0.45, hr);
      }
    }
  } else if (pt < 102.5) {
    // the bun: strands following the coil
    float st = lrNoise(vec2(vPU.x * 3.0, vPU.y * 60.0 + vPU.x * 9.0)) * 0.6 + lrNoise(vec2(vPU.x * 7.0, vPU.y * 150.0)) * 0.4;
    float gry = old ? 1.0 : wmn && face > 5.5 ? 0.55 : wmn && face > 4.5 ? 0.15 : 0.0;
    c = mix(vec3(0.012, 0.0105, 0.01), mix(vec3(0.05, 0.047, 0.044), vec3(0.3, 0.29, 0.275), smoothstep(0.35, 0.65, st)), gry) * (0.55 + 1.1 * st); peRough = 0.44 + 0.2 * st; peAO = vPK.y;
  } else if (play && (pt > 118.5 || pt == 103.0 || pt == 107.0 || pt == 106.0)) {
    c = peStage(pt, s, role < 19.5, A, B);
  } else if (pt < 105.5 || (pt > 106.5 && pt < 107.5)) {
    vec3 top = peTop(s, wmn), base, trim = wmn ? mix(vec3(0.02, 0.022, 0.035), vec3(0.4, 0.42, 0.42), step(0.72, fract(s * 3.3))) : top * 0.8;
    float d3 = fract(s * 37.3), prt = 0.0;
    // the boatmen and fishermen in the deepest indigo, gone grey where it is rubbed; the old in dark plain cloth; the
    // children in what was cut down for them, a few girls in red
    if (hand) { top = mix(vec3(0.02, 0.032, 0.07), vec3(0.045, 0.07, 0.125), d3); trim = top * 0.8; }
    else if (old) { top = d3 < 0.4 ? vec3(0.028, 0.038, 0.065) : d3 < 0.65 ? vec3(0.09, 0.088, 0.085) : d3 < 0.85 ? vec3(0.075, 0.05, 0.036) : vec3(0.085, 0.045, 0.055); trim = top * 0.55; }
    else if (kid) {
      float h = fract(s * 13.7); top = face < 1.5 ? (h < 0.2 ? vec3(0.31, 0.06, 0.045) : h < 0.42 ? vec3(0.27, 0.14, 0.135) : h < 0.62 ? vec3(0.17, 0.225, 0.285) : h < 0.8 ? vec3(0.4, 0.36, 0.29) : vec3(0.19, 0.12, 0.075))
        : (h < 0.35 ? vec3(0.07, 0.115, 0.19) : h < 0.55 ? vec3(0.17, 0.225, 0.285) : h < 0.72 ? vec3(0.125, 0.128, 0.09) : h < 0.88 ? vec3(0.15, 0.092, 0.056) : vec3(0.36, 0.32, 0.25)); trim = face < 1.5 ? vec3(0.03, 0.03, 0.05) : top * 0.6;
    }
    // the pedlars are known down the lane by the colour of their coats: persimmon brown, undyed, plum
    if (hawk) { top = role < 13.5 ? vec3(0.13, 0.066, 0.034) : role < 14.5 ? vec3(0.27, 0.255, 0.215) : vec3(0.1, 0.045, 0.06); trim = top * 0.6; }
    // the dragon boats' crews: madder red or turmeric, some of it many summers old; dark trousers under it
    if (crew) { top = mix(role < 18.1 ? vec3(0.3, 0.018, 0.012) : vec3(0.46, 0.235, 0.022), role < 18.1 ? vec3(0.31, 0.045, 0.03) : vec3(0.47, 0.3, 0.085), d3 * d3) * (0.85 + 0.3 * fract(s * 17.1)); trim = top * 0.6; }
    if (pt < 103.5) base = top;
    else if (pt < 105.5) { base = peLow(s, top, pt > 104.5, prt); if (old && pt > 104.5) { base = vec3(0.03, 0.034, 0.048); prt = 0.0; } }
    else { base = trim; }
    // (the waistbands' trim stops at the band: the paint carried out past the cut's edges takes it further)
    if (pt < 105.5 && pt > 103.5 && vPU.y * 1024.0 > (pt < 104.5 ? 546.0 : 717.0) && (pt < 104.5 || vPU.y * 1024.0 < 985.0)) A.a = 0.0;
    bool knot = pt > 106.5 && vPU.y < 0.05 && vPU.x < 0.05;
    if (knot) { A = vec4(0.45, 0.0, 0.1, 1.0); B = vec4(0.5, 0.5, vPK.y, 1.0); }
    float lum = dot(base, vec3(0.3, 0.6, 0.1));
    // worn: paler and greyer on the ridges, elbows and knees; the dye still deep in the folds
    c = base * mix(0.52, 1.0, smoothstep(0.1, 0.5, A.r)); c = mix(c, mix(base, vec3(lum), 0.35) * 1.75 + 0.02, smoothstep(0.48, 0.85, A.r) * (pt > 104.5 && pt < 105.5 ? (old ? 0.15 : 0.45) : 0.8));
    if (pt > 104.5 && pt < 105.5) c = mix(c, vec3(0.56, 0.59, 0.6) * (0.8 + 0.3 * A.r), A.g * prt * 0.85);
    c = mix(c, trim * mix(0.7, 1.2, A.r), A.a);
    c = mix(c, vec3(0.13, 0.105, 0.08), smoothstep(0.3, 1.0, A.b) * (pt > 104.5 && pt < 105.5 ? 0.2 : 0.45));
    // the weave, close to: warp and weft with their slubs, along the cloth's own thread
    vec2 w = vPU * vec2(2048.0, 1024.0) / 512.0;
    if (nearK > 0.0 && !knot) {
      float f = max(fwidth(w.x), fwidth(w.y)), k = nearK * (1.0 - smoothstep(0.0004, 0.0011, f));
      float sl = lrNoise(w * vec2(60.0, 900.0)) * 0.5 + lrNoise(w * vec2(900.0, 60.0)) * 0.5;
      c *= 1.0 + (sl - 0.5) * 0.34 * nearK * (1.0 - smoothstep(0.0006, 0.004, f));
      vec2 th = sin(w * 6.2831853 / 0.0013); c *= 1.0 + 0.16 * th.x * th.y * k; peN.xy += vec2(th.x, th.y) * 0.08 * k;
    }
    // where a sleeve or a knee is bent the cloth breaks across it
    float bend = max(vFold.x * exp(-pow((vLocal.y - 1.075) / 0.06, 2.0)), vFold.y * 0.8 * exp(-pow((vLocal.y - 0.46) / 0.08, 2.0)) * step(pt, 104.5) * step(103.5, pt));
    float cr = sin(vLocal.y * 190.0 + sin(vLocal.x * 40.0 + vLocal.z * 31.0) * 1.6 + s * 60.0) * clamp(bend, 0.0, 1.3);
    peN.xy += (B.xy * 2.0 - 1.0) * 1.15 + vec2(0.0, cr * 0.22); peAO = B.z * (1.0 - 0.18 * clamp(bend, 0.0, 1.0) * (0.5 - 0.5 * cr));
    peAO = max(peAO, gl_FrontFacing ? 0.16 : 0.34);      // the inside of a wide cuff
    if (seatSkirt()) peAO = mix(peAO, 1.0, 0.7);        // drawn over the lap the pleats lie open
    peRough = 0.92 - 0.06 * A.a; peSheen = 0.05;
  } else if (pt < 106.5) {
    // black cloth shoes on a pale stitched sole, dusty at the edge
    float sole = 1.0 - smoothstep(0.009, 0.0125, vLocal.y);
    c = mix(mix(vec3(0.022, 0.021, 0.022), vec3(0.09, 0.08, 0.065), smoothstep(0.035, 0.01, vLocal.y) * 0.7), vec3(0.36, 0.32, 0.25), sole); peRough = 0.88; peAO = vPK.y;
  } else if (pt < 108.5) { c = fract(s * 9.1) < 0.7 ? vec3(0.5, 0.49, 0.46) : vec3(0.2, 0.36, 0.26); peRough = 0.32; peAO = vPK.y; }
/*YOKE PAINT*/
  else if (pt > 127.5) {
    peAO = vPK.y; float k = floor(vPU.x), f = fwidth(vPU.x) + fwidth(vPU.y); vec2 u = vPU;
    if (pt < 128.5) {
      // old bamboo, brown with handling, darkest and smoothest where the shoulder and the hand have been
      float g = lrNoise(vec2(u.x * 40.0, u.y * 7.0) + s * 7.0), wr = exp(-u.y * u.y * 9.0), j = abs(fract(u.y * 3.1 + 0.2) - 0.5);
      c = vec3(0.34, 0.215, 0.1) * (0.65 + 0.55 * g) * mix(1.0, 0.55, wr); c *= 1.0 - 0.4 * smoothstep(0.02, 0.006, j); peRough = mix(0.62, 0.38, wr); peSheen = 0.1;
    } else if (pt < 129.5) {
      // hemp cord, its lay seen close to
      float tw = sin((u.y * 130.0 + u.x) * 6.2831853); c = vec3(0.33, 0.255, 0.15) * (0.8 + 0.3 * lrNoise(vec2(u.y * 60.0, u.x * 6.0) + s)) * (1.0 + 0.3 * tw * (1.0 - smoothstep(0.002, 0.006, fwidth(u.y)))); peRough = 0.95;
    } else if (pt < 131.5) {
      // split bamboo: flat strips over and under the stakes; bound round at the rim
      bool rim = pt > 130.5, in_ = u.x > 1.5; if (in_) u.x -= 2.0; vec2 q = rim ? vec2(u.x * 44.0 + u.y, u.y) : vec2(u.x * 34.0, u.y * 15.0); float row = floor(q.y), ov = mod(floor(q.x) + row, 2.0), fw = max(fwidth(q.x), fwidth(q.y)), nz = lrNoise(vec2(u.x * 90.0, row * 3.7) + s * 11.0), on = 1.0 - smoothstep(0.25, 0.8, fw);
      vec2 r = fract(q) - 0.5; float rnd = rim ? 1.0 - 2.0 * abs(r.x) : ov < 0.5 ? 1.0 - 4.0 * r.y * r.y : 0.62 - 1.6 * r.x * r.x, edge = rim ? smoothstep(0.5, 0.36, abs(r.x)) : ov < 0.5 ? smoothstep(0.5, 0.4, abs(r.y)) : smoothstep(0.42, 0.3, abs(r.x)) * 0.75;
      c = mix(vec3(0.34, 0.245, 0.115), vec3(0.235, 0.185, 0.085), nz) * mix(0.72, mix(0.2, 1.0, edge) * mix(0.8, 1.12, rnd), on); c *= mix(0.62, 1.0, smoothstep(0.0, 0.35, u.y)); c = mix(c, vec3(0.16, 0.13, 0.095), 0.5 * smoothstep(0.28, 0.0, u.y) * step(pt, 130.5));
      peN.xy = rim ? vec2(r.x * 1.4, 0.0) * on : (ov < 0.5 ? vec2(0.0, r.y * 1.3) : vec2(r.x * 1.3, 0.0)) * on; peRough = 0.6; peSheen = 0.06; if (in_) c *= 0.55;
    } else if (pt < 132.5) {
      if (k > 7.5) { float y = u.y + 0.06 * lrNoise(vec2(u.x * 9.0, 3.0)); c = mix(vec3(0.5, 0.52, 0.44), vec3(0.2, 0.33, 0.1), smoothstep(0.2, 0.02, y)); c *= 0.86 + 0.2 * lrNoise(vec2(u.x * 14.0, u.y * 60.0)); c = mix(c, vec3(0.2, 0.15, 0.1), 0.35 * smoothstep(0.55, 0.8, lrNoise(vec2(u.x * 8.0, u.y * 11.0) + 5.0))); peRough = 0.42; peTr = c * 0.12; }
      else {
        // pale ribbed stalks into a dark blade, the veins pale in it
        bool top = u.x > 3.5; u.x = fract(u.x); float t = mod(u.y, 2.0), x = abs(u.x - 0.5) * 2.2, bl = smoothstep(top ? 0.1 : 0.36, top ? 0.24 : 0.56, t + 0.12 * x), n0 = lrNoise(vec2(u.x * 7.0, t * 9.0) + s * 3.0);
        float vein = max(smoothstep(0.13 * (1.15 - t), 0.02, x), 0.6 * smoothstep(0.12, 0.02, abs(fract((t - x * 0.35) * 8.0) - 0.5)) * smoothstep(0.95, 0.3, x)) * (1.0 - smoothstep(0.03, 0.12, f));
        c = mix(vec3(0.42, 0.47, 0.32) * (0.8 + 0.25 * sin(u.x * 60.0) * (1.0 - smoothstep(0.01, 0.05, f))), mix(top ? vec3(0.07, 0.15, 0.028) : vec3(0.03, 0.095, 0.022), vec3(0.075, 0.17, 0.04), n0), bl); c = mix(c, vec3(0.2, 0.3, 0.12), vein * bl * 0.65); peRough = 0.46; peTr = c * vec3(0.55, 0.7, 0.3) * bl; peN.xy = vec2((n0 - 0.5) * 0.5, vein * 0.25);
      }
    } else if (pt < 133.5) {
      // wood: planed boards, the tub's staves with its two hoops, the fronts of the drawers with their brass
      bool tub = k > 19.0 && k < 30.0, dr = k > 38.5; float g, t = u.y; vec2 q = u; if (tub) q = vec2((u.x - 20.0) * 0.31, u.y * 0.2);
      if (dr) q.x -= 40.142; g = lrNoise(vec2(q.x * (tub ? 160.0 : 14.0), q.y * (tub ? 9.0 : 130.0)) + s * 5.0) * 0.6 + lrNoise(vec2(q.x * (tub ? 50.0 : 5.0), q.y * (tub ? 4.0 : 45.0)) + 3.0) * 0.4;
      c = (dr || role > 14.5 ? vec3(0.17, 0.062, 0.032) : vec3(0.3, 0.2, 0.105)) * (0.62 + 0.7 * g); peRough = role > 14.5 ? 0.42 : 0.7;
      if (tub) { float st = abs(fract((u.x - 20.0) * 4.0) - 0.5); c *= 1.0 - 0.55 * smoothstep(0.46, 0.49, st); float hp = smoothstep(0.05, 0.04, min(abs(t - 0.2), abs(t - 0.74))); c = mix(c, vec3(0.3, 0.23, 0.11) * (0.7 + 0.4 * sin(u.x * 160.0)), hp); peN.y = hp > 0.0 ? (min(abs(t - 0.2), 1.0) < 0.06 ? t - 0.2 : t - 0.74) * 12.0 : 0.0; }
      if (dr) { vec2 a = vec2(abs(q.x), mod(q.y, 0.122) - 0.061); float ln = smoothstep(0.004, 0.0022, abs(max(abs(a.x) - 0.128, abs(a.y) - 0.053))); c *= 1.0 - 0.75 * ln; float rg = length(a - vec2(0.0, 0.0)); float br = max(smoothstep(0.012, 0.0105, rg), smoothstep(0.0032, 0.002, abs(length(a + vec2(0.0, 0.012)) - 0.014))); c = mix(c, vec3(0.5, 0.33, 0.11), br); peRough = mix(peRough, 0.3, br); }
    } else if (pt < 134.5) {
      if (k < 9.5) { vec2 q = vec2(fract(u.x), fract(u.y * 0.5) * 2.0); c = vec3(0.47, 0.45, 0.385) * (0.92 + 0.1 * lrNoise(u * 22.0)); c *= mix(0.8, 1.0, smoothstep(0.0, 0.12, min(min(fract(u.x), 1.0 - fract(u.x)), 1.0))); peRough = 0.36; peTr = c * 0.18; peSheen = 0.15; }
      else if (k < 19.5) { float wv = sin(u.x * 900.0) * sin(u.y * 900.0) * (1.0 - smoothstep(0.0006, 0.002, f)); c = vec3(0.47, 0.465, 0.43) * (0.94 + 0.08 * lrNoise(u * 30.0) + 0.1 * wv); c = mix(c, vec3(0.05, 0.085, 0.17), smoothstep(0.004, 0.0, abs(u.y - 0.93) - 0.012) * 0.8); peRough = 0.85; peTr = c * 0.25; }
      else if (k < 29.5) { float v = floor((k - 20.0) * 0.5 + 0.1); c = v < 0.5 ? vec3(0.4, 0.17, 0.03) : v < 1.5 ? vec3(0.17, 0.055, 0.018) : vec3(0.56, 0.44, 0.2); c *= 0.85 + 0.3 * lrNoise(u * 14.0); peRough = 0.24; peTr = c * 0.35; peSheen = 0.2; }
      else if (k < 39.5) { float a = (u.x - 30.0) * 60.0, st = lrNoise(vec2(a, u.y * 5.0)) * 0.6 + lrNoise(vec2(a * 3.0, u.y * 9.0)) * 0.4; c = vec3(0.42, 0.315, 0.13) * (0.45 + 0.85 * st); float bd = min(abs(u.y - 0.2), abs(u.y - 0.8)); c = mix(c, vec3(0.3, 0.05, 0.035), smoothstep(0.05, 0.04, bd)); peN.x = (st - 0.5) * 1.3 * (1.0 - smoothstep(0.02, 0.08, f)); peRough = 0.85; }
      else { c = vec3(0.4, 0.022, 0.014) * (0.8 + 0.3 * lrNoise(vec2(u.x * 11.0, u.y * 4.0))); peRough = 0.13; peSheen = 0.3; peTr = vec3(0.2, 0.012, 0.004); }
    } else if (pt > 137.5) {
      // a crewman's sash and the knot of his headband: one length of cotton, wound and tied, creased along itself
      float cr = u.y * 21.0 + 2.2 * lrNoise(vec2(u.x * 2.6 + s * 9.0, u.y * 2.0)) * 3.0, w = sin(cr) * 0.35 + 0.65; vec3 b0 = k < 9.5 ? (role < 18.1 ? vec3(0.5, 0.47, 0.4) : vec3(0.36, 0.028, 0.02)) : peTeam(role, s);
      c = b0 * (0.72 + 0.3 * w) * (0.82 + 0.3 * lrNoise(u * vec2(19.0, 60.0))); peN.y = cos(cr) * 0.22; peRough = 0.93; peTr = c * 0.12; peSheen = 0.04;
    } else if (pt > 136.5) {
      // a builder's bag, twill once blue or never dyed, patched; a wooden handle or two
      float wv = sin((u.x * 1.6 + u.y) * 900.0) * (1.0 - smoothstep(0.0008, 0.0025, f)), nz = lrNoise(vec2(u.x * 13.0, u.y * 9.0) + s * 5.0);
      c = (fract(s * 7.7) < 0.5 ? vec3(0.27, 0.225, 0.145) : vec3(0.075, 0.09, 0.125)) * (0.78 + 0.35 * nz + 0.09 * wv); if (k > 19.5) { float e = abs(fract(u.x) - 0.5); c *= mix(1.05, 0.7, smoothstep(0.36, 0.42, e)); } c = mix(c, c * 0.55 + 0.02, smoothstep(0.55, 1.0, u.y) * step(k, 0.5) * nz);
      peRough = 0.94; if (k > 9.5 && k < 19.5) { c = vec3(0.24, 0.14, 0.065) * (0.7 + 0.5 * lrNoise(vec2(u.x * 30.0, u.y * 4.0))); peRough = 0.5; }
    } else if (pt > 135.5) {
      // a tea bowl: thin white ware, two blue lines and a sprig, tea in it
      bool tea = u.y > 1.5; c = vec3(0.56, 0.575, 0.565); float an = fract(u.x * 3.0) - 0.5, bl = max(smoothstep(0.03, 0.015, abs(u.y - 0.88)), 0.8 * smoothstep(0.02, 0.01, abs(u.y - 0.12))); bl = max(bl, smoothstep(0.16, 0.1, length(vec2(an, (u.y - 0.5) * 0.9)) + 0.05 * sin(atan(u.y - 0.5, an) * 5.0)));
      c = mix(c, vec3(0.04, 0.075, 0.2), bl * 0.85); if (tea) c = vec3(0.21, 0.13, 0.03); peRough = tea ? 0.06 : 0.17; peSheen = 0.1;
    } else {
      // grain, heaped: white rice, soya or red beans, by whose it is
      float h = fract(s * 5.71), gr = lrNoise(u * 420.0) * 0.6 + lrNoise(u * 700.0 + 9.0) * 0.4, nr = 1.0 - smoothstep(0.0012, 0.004, f); c = (h < 0.45 ? vec3(0.52, 0.49, 0.42) : h < 0.75 ? vec3(0.42, 0.31, 0.13) : vec3(0.2, 0.05, 0.035)) * mix(0.86, 0.55 + 0.65 * gr, nr); peN.xy = (vec2(gr, lrNoise(u * 430.0 + 31.0)) - 0.5) * 1.2 * nr; peRough = 0.75;
    }
  }
/*YOKE PAINT*/  else if (pt > 117.5) {
    // palm bark combed into fibres, laid in thatched courses: each dark where the one above covers it, bleached and ragged
    // at its lower edge
    float t = vPU.y, u = vPU.x, f = fwidth(u), fine = 1.0 - smoothstep(0.0012, 0.005, f), row = floor(vPK.y * 8.0 + 0.5);
    float a = lrNoise(vec2(u * 420.0 + sin(t * 5.0 + u * 30.0) * 0.8, t * 5.0 + row * 7.0)), b = lrNoise(vec2(u * 85.0, t * 2.2 + row * 13.0 + s * 9.0));
    if (t > 0.6 && mix(0.5, a, fine) * 0.55 + b * 0.45 < (t - 0.6) * 1.75) discard;
    c = mix(vec3(0.03, 0.019, 0.011), vec3(0.17, 0.108, 0.054), mix(0.45, a, 0.35 + 0.65 * fine) * 0.6 + b * 0.4) * mix(0.35, 1.15, smoothstep(0.0, 0.55, t)); peN.xy = vec2((a - 0.5) * 1.1 * fine + (b - 0.5) * 0.7, 0.0); peRough = 0.82; peAO = mix(0.5, 1.0, smoothstep(0.0, 0.5, t)); if (!gl_FrontFacing) c *= 0.5;
  } else if (pt > 113.5) {
    if (pt < 114.5) {
      // oiled paper: tung oil and nothing else, or a colour under it, each its own; the fibres in it, a ring or two brushed
      // on, the ribs' edges ridged through, a black cap tied down over the crown, a thread bound round the rim
      float th = vPU.x, ro = vPU.y, h = fract(s * 11.3 + 0.17); vec2 q = vec2(cos(th), sin(th)) * ro; bool under = !gl_FrontFacing;
      vec3 dye = h < 0.42 ? vec3(0.36, 0.215, 0.085) : h < 0.64 ? vec3(0.24, 0.036, 0.023) : h < 0.83 ? vec3(0.04, 0.072, 0.15) : vec3(0.045, 0.095, 0.06);
      float rib = abs(fract(th * 24.0 / 6.2831853 + 0.5) - 0.5) / 24.0 * 6.2831853 * ro * 0.545, f = fwidth(ro) * 0.545 + 1e-4;
      float fib = lrNoise(q * 17.0 + s * 50.0) * 0.5 + lrNoise(vec2(q.x * 60.0 + q.y * 25.0, q.y * 210.0) + s * 9.0) * 0.3 + lrNoise(vec2(q.x * 230.0, q.y * 50.0)) * 0.2;
      c = dye * (0.66 + 0.68 * fib); peRough = 0.42 + 0.16 * fib;
      float ring = smoothstep(f, 0.0, abs(ro - 0.8) * 0.545 - 0.004) + smoothstep(f, 0.0, abs(ro - 0.87) * 0.545 - 0.013); c = mix(c, h < 0.42 ? vec3(0.12, 0.05, 0.025) : dye * 0.42, 0.75 * min(ring, 1.0));
      c *= 1.0 - 0.3 * smoothstep(0.004 + f, 0.0, rib) * (under ? 0.0 : 1.0);
      float cap = smoothstep(0.115 + 0.01 * sin(th * 7.0), 0.105, ro); c = mix(c, vec3(0.02, 0.017, 0.015), max(cap, smoothstep(0.984, 0.992, ro) * 0.8));
      peTr = pow(max(c, vec3(0.0)), vec3(0.72)) * 0.62 * (1.0 - cap) * (1.0 - 0.55 * smoothstep(0.0055 + f, 0.002, rib)); if (under) c *= 0.8;
    } else {
      // split bamboo: the ribs and stretchers pale, the shaft a whole cane, browner, with its joints and a cord round the grip
      float g = lrNoise(vec2(vPU.x * 40.0, vPU.y * 6.0) + s * 7.0); c = vec3(0.35, 0.245, 0.12) * (0.7 + 0.5 * g); peRough = 0.6; if (pt < 116.5) peTr = c * 0.35;
      if (pt > 116.5) { c *= vec3(0.62, 0.55, 0.5); float j = abs(fract(vLocal.z * 5.2 + 0.3) - 0.5); c *= 1.0 - 0.45 * smoothstep(0.03, 0.01, j); if (vLocal.z < 0.05 && vLocal.z > -0.085) c = vec3(0.1, 0.055, 0.03) * (0.6 + 0.8 * abs(sin(vLocal.z * 900.0))); }
    }
  } else if (pt > 112.5) {
    // a girl's knots, bound with red cord
    float st = lrNoise(vec2(vPU.x * 3.0, vPU.y * 60.0 + vPU.x * 9.0)); bool cord = vPU.y < -0.5;
    c = cord ? vec3(0.42, 0.025, 0.02) : vec3(0.013, 0.011, 0.0105) * (0.55 + 1.1 * st); peRough = cord ? 0.8 : 0.46; peAO = vPK.y;
  } else if (pt > 111.5) {
    // split bamboo woven over leaves: three ways of strips, the leaf dark between, the frame's rings and the bound rim;
    // from below, the lattice and the leaf's inside
    float ro = mod(vPU.y, 1.0); bool under = vPU.y > 0.9; float n0 = lrNoise(vec2(vPU.x * 9.0, ro * 60.0)); vec2 q = vec2(cos(vPU.x), sin(vPU.x)) * ro;
    float fw = max(fwidth(q.x), fwidth(q.y)), cell = 0.0125, w3 = 0.0;
    for (int i = 0; i < 3; i++) { float a = float(i) * 1.0472, u = dot(q, vec2(cos(a), sin(a))) / cell; float e = fw / cell + 0.06; w3 = max(w3, smoothstep(0.3 + e, 0.3, abs(fract(u) - 0.5))* (0.8 + 0.2 * sin(dot(q, vec2(-sin(a), cos(a))) / cell * 6.2831853 + float(i) * 2.0))); }
    w3 = mix(w3, 0.72, smoothstep(0.25, 0.7, fw / cell));
    c = mix(vec3(0.10, 0.075, 0.038), mix(vec3(0.36, 0.26, 0.13), vec3(0.26, 0.2, 0.115), n0), w3); if (under) c *= vec3(0.62, 0.58, 0.52);
    c = mix(c, vec3(0.2, 0.135, 0.065), smoothstep(0.226, 0.23, ro)); c *= mix(0.72, 1.0, smoothstep(0.0, 0.05, ro)) * (0.85 + 0.3 * lrNoise(q * 23.0 + s * 9.0)); peRough = 0.66; peAO = under ? 0.75 : 1.0;
    if (vPU.x > 8.5) { c = fract(s * 6.7) < 0.5 ? vec3(0.05, 0.055, 0.075) : vec3(0.2, 0.15, 0.09); peRough = 0.92; peAO = 0.9; }      // its cord
  } else if (pt > 110.5) {
    // the head cloth: homespun, once white or once blue, washed to neither
    vec3 b0 = fract(s * 19.7) < 0.55 ? vec3(0.215, 0.22, 0.21) : vec3(0.1, 0.145, 0.205); float f = fwidth(vPU.x) + fwidth(vPU.y), sl = lrNoise(vPU * vec2(260.0, 3400.0)) * 0.5 + lrNoise(vPU * vec2(3400.0, 260.0)) * 0.5;
    if (wmn) {
      // hers: indigo with a pale hem, undyed with a blue one, or black; vPU.y runs from the hem up to the crown
      float h = fract(s * 19.7); b0 = h < 0.4 ? vec3(0.035, 0.062, 0.15) : h < 0.75 ? vec3(0.36, 0.35, 0.315) : vec3(0.045, 0.045, 0.052); vec3 hem = h < 0.4 ? vec3(0.36, 0.38, 0.38) : h < 0.75 ? vec3(0.06, 0.1, 0.2) : vec3(0.12, 0.17, 0.25);
      b0 = mix(b0, hem, smoothstep(0.018, 0.024, vPU.y) * smoothstep(0.062, 0.056, vPU.y)); if (!gl_FrontFacing) b0 *= 0.6;
    }
    c = b0 * (0.8 + 0.3 * lrNoise(vPU * 40.0)) * (1.0 + (sl - 0.5) * 0.5 * nearK * (1.0 - smoothstep(0.0006, 0.004, f))); c = mix(c, vec3(0.16, 0.13, 0.1), 0.3 * lrNoise(vPU * 17.0 + 3.0)); peRough = 0.95; peAO = vPK.y; peSheen = 0.05;
  } else if (pt > 109.5) { c = vec3(0.36, 0.28, 0.15) * (0.6 + 0.7 * lrNoise(vPU * vec2(30.0, 90.0))); peRough = 0.9; peAO = vPK.y; }
  else {
    // the sock, and the shoe's mouth cut on it: round the heel, along under the ankle, up over the instep
    float mouth = 0.054 + 0.012 * smoothstep(0.0, -0.05, vLocal.z) + 0.075 * smoothstep(0.022, 0.075, vLocal.z), k = smoothstep(-0.0008, 0.0008, vLocal.y - mouth), rim = 1.0 - smoothstep(0.001, 0.0022, abs(vLocal.y - mouth + 0.0025));
    c = mix(mix(vec3(0.022, 0.021, 0.022), vec3(0.07, 0.068, 0.066), rim), vec3(0.42, 0.39, 0.33) * (0.7 + 0.3 * smoothstep(0.0, 0.02, vLocal.y - mouth)), k); peRough = 0.92; peAO = vPK.y;
  }
  diffuseColor.rgb = c;
}`;
export const NORMAL = /* glsl */ `
roughnessFactor = peRough;
if (seatSkirt() && !gl_FrontFacing) normal = -normal;      // a pleat turned over: lit as the cloth round it
if (abs(peN.x) + abs(peN.y) > 0.002) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 t0 = dFdx(vPU), t1 = dFdy(vPU);
  vec3 a = cross(q1, normal), b = cross(normal, q0), Tg = a * t0.x + b * t1.x, Bg = a * t0.y + b * t1.y;
  float m = max(dot(Tg, Tg), dot(Bg, Bg));
  if (m > 0.0) { float k = inversesqrt(m); vec2 e = peN.xy; normal = normalize(Tg * k * e.x + Bg * k * e.y + normal * sqrt(max(1.0 - dot(e, e), 0.08))); }
}`;
export const LIGHT = /* glsl */ `
{
  // folds, collar and chin keep some of the light out; of a lamp or the sun, less
  reflectedLight.indirectDiffuse *= peAO; reflectedLight.indirectSpecular *= peAO * peAO; reflectedLight.directDiffuse *= mix(1.0, peAO, 0.4);
  if (peLit) {
    // The stage has a light of its own (uPeSt, set out by life.js from its lanterns): one before it to the left, one
    // lower to the right, one behind. The town's lamps are kept by squares of 2 m, the strongest six to a square, and
    // here where there are more the edge between two squares would be seen going over a sleeve; so theirs is taken off
    reflectedLight.directDiffuse -= BRDF_Lambert(diffuseColor.rgb) * lrLampE * mix(1.0, peAO, 0.4); reflectedLight.directSpecular = max(reflectedLight.directSpecular - lrLampS, 0.0);
    lrLampE = lrLampB = vec3(0.0); vec3 V = normalize(cameraPosition - vLrWP);
    for (int i = 0; i < 3; i++) {
      vec3 l = uPeSt[i].xyz - vLrWP; float d2 = dot(l, l), nl; l *= inversesqrt(d2); nl = dot(lrNW, l);
      vec3 I = (i == 0 ? vec3(1.0, 0.62, 0.33) : i == 1 ? vec3(1.0, 0.44, 0.18) : vec3(1.0, 0.5, 0.24)) * uPeSt[i].w / (1.0 + 0.16 * d2);
      lrLampE += I * max((nl + 0.18) / 1.18, 0.0); lrLampB += I * max(-nl, 0.0);
      reflectedLight.directSpecular += I * pow(max(dot(lrNW, normalize(l + V)), 0.0), 20.0) * step(0.0, nl) * (1.0 - peRough) * (vPK.x > 125.5 && vPK.x < 126.5 ? 0.025 : 0.09) * peAO;      // the shine of silk
    }
    reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * lrLampE * mix(0.3, 1.0, peAO);
  }
  if (peSkin > 0.0) {
    // skin: light carried on round the terminator and reddened there
    float ndl = dot(lrNW, uSunDir), wx = max((ndl + 0.5) / 1.5, 0.0) - max(ndl, 0.0);
    reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * uSunCol * wx * lrShadow * vec3(0.66, 0.44, 0.35) * peSkin;
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.04, 0.99, 0.96), peSkin);
  }
  if (peTr.x > 0.0) {
    // oiled paper lets through what falls on the other side of it, coloured on the way: the sky by day, by night a lantern.
    // (the sun, unless something half a metre off or more stands before it: its own shadow is not to count)
    float sn = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    sn = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias * 16.0, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
#endif
    reflectedLight.directDiffuse += BRDF_Lambert(peTr) * (lrLampB + uSunCol * max(-dot(lrNW, uSunDir), 0.0) * 0.6 * sn);
    reflectedLight.indirectDiffuse += BRDF_Lambert(peTr) * mix(uAmbDown, uAmbUp, 0.5 - 0.5 * lrNW.y) * 1.6;
  }
  if (peSheen > 0.0) { float nv = saturate(dot(normal, geometryViewDir)); reflectedLight.indirectSpecular += peSheen * pow(1.0 - nv, 3.0) * uAmbUp * peAO; }
}`;
