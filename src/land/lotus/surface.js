// How they stand in wind and water and take the light through the season.
import * as THREE from 'three';
import { U } from '../../engine/uniforms.js';
import { patch } from '../../engine/patch.js';
import { WIND_GLSL, UNIFORMS_GLSL, NOISE } from '../../engine/glsl.js';
import { LOD_D, LOD_B } from './shapes.js';

// ------------------------------------------------------------------ shader
const HEAD = /* glsl */ `
attribute vec4 aPart;
uniform float uLpPxH; // height of the target being drawn, px
uniform float uLpFar; // 1 on the far build
varying vec4 vLa; // part, its own coordinates (r, angle / u, side), the plant's random
varying vec4 vLb; // age (0 fresh .. 1 dry), tear, pink or white, continuous LOD level
varying vec3 vLc; // colour
varying float vLcov; // drawn width over true width for strips kept a pixel wide
vec3 lpPos, lpNrm;
${WIND_GLSL}
float lpH(vec2 p, float k) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + k * 7.137) * 43758.5453); }
vec3 lpRot(vec3 v, vec3 ax, float a) { float c = cos(a), s = sin(a); return v * c + cross(ax, v) * s + ax * dot(ax, v) * (1.0 - c); }
// along a stalk, kinked at kf by beta about kAx; u is the build's parameter, half of it below the kink
float lpT(float u, float kf) { return u < 0.5 ? u * 2.0 * kf : kf + (u - 0.5) * 2.0 * (1.0 - kf); }
void lpStalk(float t, float L, vec3 d0, float kf, float beta, vec3 kAx, vec3 sway, out vec3 p, out vec3 T) {
  vec3 d1 = lpRot(d0, kAx, beta);
  p = d0 * (min(t, kf) * L) + d1 * (max(t - kf, 0.0) * L) + sway * t * t;
  T = normalize((t > kf ? d1 : d0) * L + sway * 2.0 * t);
}
// a point on a leaf in its own frame: across it in x, y; out of its top in z. Cupped, its rim waved and curled,
// folded along a line through the middle
vec3 lpPad(float r, float th, float R, float cup, float wave, float curl, float fold, float crum, float fAz, float ph) {
  vec2 q = vec2(cos(th), sin(th)) * r * R;
  float r2 = r * r;
  float z = R * (cup * r2 + wave * r2 * r * (sin(th * 5.0 + ph) + 0.5 * sin(th * 9.0 + ph * 2.3)) - curl * r2 * r2);
  vec2 fd = vec2(cos(fAz), sin(fAz)), fn = vec2(-fd.y, fd.x);
  float v = dot(q, fn);
  z += abs(v) * sin(fold) + crum * R * 0.14 * sin(th * 4.0 + r * 6.0 + ph);
  return vec3(fd * dot(q, fd) + fn * (v * cos(fold)), z);
}
// a strip from p, half width hw along side direction S (unit), kept at least a pixel wide
vec3 lpStrip(vec3 p, vec3 T, vec3 S, float hw, float side, mat3 mW, vec3 root, out float cov) {
  cov = 1.0;
  // nothing is drawn below the water: a few centimetres of stem seen through it, unshaded by it, stood there as a pale foot
  { float y = root.y + (mW * p).y; if (y < -0.004) p.y += (-0.004 - y) / length(mW[1]); }
  if (projectionMatrix[3][3] < 0.5 && uLpPxH > 0.0) {
    vec3 wp = root + mW * p;
    vec3 vd = wp - cameraPosition;
    float dist = length(vd);
    vec3 W = cross(vd / dist, mW * T);
    float wl = length(W);
    float sc = length(mW[0]);
    float halfPx = dist / (projectionMatrix[1][1] * uLpPxH) / sc;
    if (wl > 1e-3) {
      W = normalize(transpose(mW) * (W / wl));
      float e = dot(S * hw, W);
      if (abs(e) < halfPx) { cov = max(abs(e), 0.15 * halfPx) / halfPx; return p + side * (S * hw + W * (sign(e + 1e-6) * halfPx - e)); }
    }
  }
  return p + side * S * hw;
}

void lotusShape(mat4 tM) {
  vec3 root = (modelMatrix * vec4(tM[3].xyz, 1.0)).xyz;
  float part = floor(aPart.x + 0.5);
  float eyeD = distance(root, uViewPos);
  float lodL = smoothstep(${(LOD_D - LOD_B).toFixed(1)}, ${(LOD_D + LOD_B).toFixed(1)}, eyeD);
  bool mirror = cameraPosition.y < 0.0;
  vLa = vec4(part, position.xy, 0.0);
  vLb = vec4(0.0, 0.0, 0.0, mirror ? 1.0 : lodL);
  vLcov = 1.0;
  vec3 up = vec3(0.0, 1.0, 0.0);
  lpPos = vec3(0.0); lpNrm = up;
  vLc = vec3(0.1, 0.2, 0.08);
  // each build draws only where it is the one wanted (the near one is never in the mirror, the far one casts no
  // shadow: beyond the near range a plant's shadow is not worth its shadow-map triangles)
  if (!mirror && (uLpFar > 0.5 ? lodL <= 0.0 && projectionMatrix[3][3] < 0.5 : lodL >= 1.0)) return;
  // the plant is turned about y and scaled evenly
  mat3 mW = mat3(modelMatrix) * mat3(tM);
  float sc = length(mW[0]);
  mat3 toL = transpose(mW) / (sc * sc);
  float h1 = lpH(root.xz, 1.0), h2 = lpH(root.xz, 2.0), h3 = lpH(root.xz, 3.0), h4 = lpH(root.xz, 4.0), h5 = lpH(root.xz, 5.0), h6 = lpH(root.xz, 6.0);
  vec4 S = uSeason;
  float sp = S.x, su = S.y, au = S.z, wi = S.w;
  vec2 wd = normalize(uWind.xy);
  float gust = lrGust(root.xz);
  float ws = uWind.z * (0.4 + 0.9 * gust);
  vec3 wL = normalize(toL * vec3(wd.x, 0.0, wd.y));
  vLa.w = h1;
  vLb.z = step(0.62, lpH(floor(root.xz / 23.0), 9.0));

  if (part == 10.0) {
    // what fell from a tree, on the ground or the water, in autumn (ginkgo's carpet lasting into the first snow);
    // never in the shadow map or the mirror
    float ty = aPart.y;
    float k = ty > 0.5 && ty < 1.5 ? au + 0.6 * wi : au;
    if (mirror || projectionMatrix[3][3] > 0.5 || k < 0.02) return;
    lpPos = vec3(position.x, 0.0, position.y);
    vLa.yz = position.xy;
    vLb.x = k;
    vLb.y = ty;
    vLc = ty < 0.5 ? vec3(0.7, 0.36, 0.055) : ty < 1.5 ? vec3(0.8, 0.6, 0.1) : vec3(0.62, 0.08, 0.04);
    return;
  }
  if (part < 1.5) {
    // ---- a lotus leaf on its stalk, or floating
    float h7 = lpH(root.xz, 7.0);
    // how many stand: most of spring's pads still to come, autumn's thinning, winter's rotted away to a few stalks
    float pres = dot(S, vec4(step(h7, 0.72), 1.0, step(h7, 0.9), step(h7, 0.4)));
    // spring's first leaves lie on the water, but some stand furled, 小荷才露尖尖角
    float horn = sp * step(h3, 0.2);
    float flo = dot(S, vec4(1.0, step(h3, 0.1), step(h3, 0.24), 0.0)) - horn;
    float Hs = dot(S, vec4(0.2 + 0.18 * h4, 0.18 + 0.82 * h4, 0.16 + 0.8 * h4, 0.4 + 0.85 * h4)) * (1.0 - flo);
    float kf = 0.42 + 0.4 * h3;
    float beta = dot(S, vec4(0.0, 0.0, 0.3 * h1 * h1, mix(0.1, 2.7, h2)));
    vec3 kAx = vec3(cos(h5 * 6.2832), 0.0, sin(h5 * 6.2832));
    vec3 d0 = normalize(up + vec3(cos(h6 * 6.2832 + 1.3), 0.0, sin(h6 * 6.2832 + 1.3)) * (0.05 + 0.1 * h1));
    float stiff = 1.0 - 0.7 * wi;
    vec3 sway = wL * Hs * stiff * (ws * (0.12 + 0.06 * sin(uTime * (1.1 + 0.4 * h1) + h2 * 6.28)) + 0.025 * sin(uTime * 1.7 + h3 * 6.28));
    float L = Hs + 0.05;
    vec3 base = vec3(0.0, -0.05, 0.0);
    float age = dot(S, vec4(0.0, 0.0, 0.12 + 0.78 * h1 * h1, 0.95 + 0.05 * h4));
    vLb.x = age;
    vLb.y = dot(S, vec4(0.0, 0.03, 0.06 + 0.4 * h4 * h1, 0.55));
    if (part > 0.5) {
      // the stalk: green, yellowing, then dark and dry
      float t = lpT(position.x, kf);
      vec3 p, T;
      lpStalk(t, L, d0, kf, beta, kAx, sway, p, T);
      p += base;
      vec3 eye = toL * (cameraPosition - root) - p;
      vec3 Sd = normalize(cross(T, eye));
      float cov;
      lpPos = lpStrip(p, T, Sd, 0.0047 * (1.0 - flo) * pres * (1.0 + 0.3 * wi), position.y, mW, root, cov);
      vLcov = cov;
      lpNrm = normalize(Sd * position.y * 0.8 + normalize(eye) * 0.6);
      vLc = mix(mix(vec3(0.13, 0.19, 0.065), vec3(0.24, 0.19, 0.08), smoothstep(0.3, 0.7, age)), vec3(0.045, 0.034, 0.026), smoothstep(0.8, 1.0, age));
      return;
    }
    // the leaf
    float R = dot(S, vec4(0.13 + 0.1 * h5, 0.24 + 0.15 * h5, 0.23 + 0.14 * h5, (0.13 + 0.1 * h5) * step(h2, 0.4))) * pres;
    float cup = dot(S, vec4(0.0, 0.3, 0.16, 0.05)) * (1.0 - flo) + 0.02 * flo;
    float wave = dot(S, vec4(0.012, 0.05, 0.08, 0.1));
    float curl = dot(S, vec4(0.0, 0.0, 0.1 + 0.4 * h4 * h1, 0.55)) * (1.0 - 0.6 * flo);
    float fold = dot(S, vec4(1.35 * horn, 0.0, 0.3 * h2 * h2 * h1, 1.0 + 0.5 * h6)) * (1.0 - 0.8 * flo);
    float tilt = dot(S, vec4(1.5 * horn, 0.15 + 0.75 * h6 * h6, 0.3 + 0.7 * h6 * h1, 1.2 + 1.6 * h6)) * (1.0 - flo) + sin(uTime * (1.4 + 0.5 * h2) + h1 * 6.28) * 0.07 * ws * (1.0 - flo);
    vec3 tip, N;
    if (flo > 0.5) {
      // afloat, nodding on the ripples
      tip = vec3(0.0, 0.012 / sc, 0.0) + vec3(sin(uTime * 0.31 + h2 * 6.28), 0.0, cos(uTime * 0.27 + h3 * 6.28)) * 0.02;
      N = normalize(up + vec3(sin(uTime * 0.9 + h4 * 6.28), 0.0, cos(uTime * 0.8 + h5 * 6.28)) * 0.02);
    } else {
      vec3 T;
      lpStalk(1.0, L, d0, kf, beta, kAx, sway, tip, T);
      tip += base;
      vec3 tAx = vec3(cos(h6 * 6.2832 + 2.1), 0.0, sin(h6 * 6.2832 + 2.1));
      N = lpRot(T, tAx, tilt);
    }
    vec3 Ux = normalize(kAx - N * dot(kAx, N));
    mat3 F = mat3(Ux, cross(N, Ux), N);
    float r = position.x, th = position.y, ph = h3 * 6.28, fAz = mix(h4 * 6.28, 1.5708 + 0.2 * h4, horn);
    // a furled young leaf is smooth; an old one crumples as it folds
    float crum = fold * (1.0 - 0.85 * horn);
    vec3 q = lpPad(r, th, R, cup, wave, curl, fold, crum, fAz, ph);
    vec3 dr = lpPad(min(r + 0.05, 1.0), th, R, cup, wave, curl, fold, crum, fAz, ph) - lpPad(max(r - 0.05, 0.0), th, R, cup, wave, curl, fold, crum, fAz, ph);
    float rt = max(r, 0.15);
    vec3 dt = lpPad(rt, th + 0.08, R, cup, wave, curl, fold, crum, fAz, ph) - lpPad(rt, th - 0.08, R, cup, wave, curl, fold, crum, fAz, ph);
    vec3 n = cross(dr, dt);
    n = dot(n, n) > 1e-12 ? normalize(n) : vec3(0.0, 0.0, 1.0);
    if (n.z < 0.0 && r < 0.2) n = vec3(0.0, 0.0, 1.0);
    lpPos = tip + F * q;
    lpNrm = F * n;
    vLa.yz = vec2(cos(th), sin(th)) * r; // flat on the leaf, so the edge, the veins and the beads are exact between vertices
    // a young leaf bronze; summer's blue-green; age yellows and browns it in the fragment
    vec3 young = mix(vec3(0.09, 0.17, 0.062), vec3(0.15, 0.19, 0.066), h2 * h2);
    vec3 green = mix(vec3(0.058, 0.155, 0.062), vec3(0.1, 0.205, 0.068), h2);
    vLc = mix(green, young, sp);
    return;
  }

  if (part == 2.0 || part == 3.0 || part == 7.0) {
    // ---- a flower, its seed head, and later the bare pod
    float pres = dot(S, vec4(0.0, 1.0, 1.0, step(h2, 0.6)));
    float stage = h1;
    float pod = dot(S, vec4(0.0, smoothstep(0.8, 0.92, stage), 1.0, 1.0));
    float Hf = (1.02 + 0.42 * h4) * dot(S, vec4(0.0, 1.0, 0.95, 0.8)) * pres;
    float kf = 0.5 + 0.35 * h3;
    float beta = dot(S, vec4(0.0, 0.3 * smoothstep(0.85, 1.0, stage), 0.3 + 0.7 * h3, mix(0.5, 2.6, h3)));
    vec3 kAx = vec3(cos(h5 * 6.2832), 0.0, sin(h5 * 6.2832));
    vec3 d0 = normalize(up + vec3(cos(h6 * 6.2832), 0.0, sin(h6 * 6.2832)) * (0.04 + 0.08 * h1));
    vec3 sway = wL * Hf * (1.0 - 0.7 * wi) * (ws * (0.09 + 0.05 * sin(uTime * (1.3 + 0.4 * h1) + h2 * 6.28)) + 0.02 * sin(uTime * 1.9 + h3 * 6.28));
    float L = Hf + 0.05;
    vec3 base = vec3(0.0, -0.05, 0.0);
    float age = dot(S, vec4(0.0, 0.15 * pod, 0.6 + 0.3 * h4, 1.0));
    vLb.x = age;
    if (part == 7.0) {
      float t = lpT(position.x, kf);
      vec3 p, T;
      lpStalk(t, L, d0, kf, beta, kAx, sway, p, T);
      p += base;
      vec3 eye = toL * (cameraPosition - root) - p;
      vec3 Sd = normalize(cross(T, eye));
      float cov;
      lpPos = lpStrip(p, T, Sd, 0.005 * pres, position.y, mW, root, cov);
      vLcov = cov;
      lpNrm = normalize(Sd * position.y * 0.8 + normalize(eye) * 0.6);
      vLc = mix(mix(vec3(0.14, 0.2, 0.07), vec3(0.24, 0.19, 0.08), smoothstep(0.3, 0.7, age)), vec3(0.07, 0.05, 0.037), smoothstep(0.8, 1.0, age));
      return;
    }
    vec3 tip, T;
    lpStalk(1.0, L, d0, kf, beta, kAx, sway, tip, T);
    tip += base;
    vec3 N = T;
    vec3 Ux = normalize(kAx - N * dot(kAx, N));
    vec3 Vx = cross(N, Ux);
    if (part == 2.0) {
      float Lw = aPart.y, az = aPart.z, hp = fract(aPart.w + h2);
      // bud, opening, open, then the petals dropping one by one; none after summer
      float o = smoothstep(0.2, 0.36, stage) * 0.45 + smoothstep(0.38, 0.5, stage) * 0.55 + smoothstep(0.82, 0.95, stage) * 0.3;
      float keep = su * step(smoothstep(0.86, 1.0, stage) * 0.85, hp) * pres;
      float alpha = mix(0.12 - 0.035 * Lw, 1.2 - 0.34 * Lw, o) + 0.12 * (hp - 0.5) * o;
      float Lp = (0.165 - 0.018 * Lw) * mix(0.78, 1.0, min(o, 1.0)) * keep;
      float Wp = (0.1 - 0.013 * Lw) * mix(0.7, 1.0, min(o, 1.0)) * keep;
      vec3 rad = cos(az) * Ux + sin(az) * Vx;
      vec3 d = rad * sin(alpha) + N * cos(alpha);
      vec3 a = -sin(az) * Ux + cos(az) * Vx;
      vec3 nin = normalize(cross(d, a));
      float u = position.x, v = position.y;
      // a spoon of a petal: narrow where it is held, broadest past the middle, drawn in to a small point
      float w = Wp * 0.54 * mix(0.42, 1.0, smoothstep(0.0, 0.55, v)) * sqrt(max(1.0 - pow(max(v - 0.4, 0.0) / 0.6, 1.8), 0.0));
      float bow = w / max(Wp * 0.54, 1e-4);
      float cup = 0.34 * Wp * u * u * bow * bow + 0.2 * Lp * v * v * (1.0 - 0.6 * min(o, 1.0));
      lpPos = tip + rad * mix(0.012, 0.024 - 0.005 * Lw, min(o, 1.0)) + d * (v * Lp) + a * (u * w) + nin * cup;
      lpNrm = normalize(nin - a * u * 0.9 * bow);
      // white at the heart of the flower, the pink gathering toward the tips; white flowers keep a blush at the tip
      vec3 pinkTip = vec3(0.88, 0.3, 0.42), pinkMid = vec3(0.94, 0.62, 0.65), pale = vec3(0.95, 0.89, 0.78);
      vec3 whiteTip = vec3(0.95, 0.86, 0.85);
      float vv = pow(v, 1.4);
      vec3 pink = mix(mix(pale, pinkMid, smoothstep(0.0, 0.5, vv)), pinkTip, smoothstep(0.45, 1.0, vv));
      vec3 white = mix(vec3(0.93, 0.95, 0.85), whiteTip, smoothstep(0.75, 1.0, vv));
      vLc = mix(pink, white, vLb.z) * (0.92 + 0.08 * hp);
      vLb.y = v;
      return;
    }
    // the head: yellow in the flower, a green seed pod after, brown in autumn, near black in winter
    float rr = mix(0.019, 0.05 + 0.012 * h5, pod) * pres, hh = mix(0.032, 0.055, pod) * pres;
    float r = position.x, th = position.y, k = position.z;
    vec3 rad = cos(th) * Ux + sin(th) * Vx;
    if (k < 0.5) { lpPos = tip + N * (hh + 0.004 * (1.0 - r * r)) + rad * rr * r; lpNrm = normalize(N + rad * 0.2 * r); vLa.yz = vec2(cos(th), sin(th)) * r; }
    else if (k < 1.5) { lpPos = tip + N * (hh * r) + rad * rr * mix(0.14, 1.0, pow(r, 0.62)); lpNrm = normalize(rad - N * 0.5); }
    else {
      float st = (1.0 - pod) * su * smoothstep(0.3, 0.5, stage) * pres;
      // (none left on a pod)
      lpPos = st > 0.0 ? tip + N * (hh * mix(0.6, 1.05, r)) + rad * (rr * 0.85 + r * 0.026 * st) : tip;
      lpNrm = normalize(N + rad * 0.5);
    }
    vLc = k > 1.5 ? vec3(0.85, 0.62, 0.12) : mix(mix(vec3(0.62, 0.6, 0.15), vec3(0.2, 0.28, 0.09), pod), mix(vec3(0.24, 0.17, 0.08), vec3(0.07, 0.055, 0.045), wi / max(au + wi, 1e-3)), smoothstep(0.3, 0.7, age));
    vLb.y = k;
    return;
  }

  // ---- sweet flag and reed
  float t;
  vec3 p, T, Sd;
  float hw;
  bool isFlat = true;
  if (part == 4.0) {
    // sweet flag: sword leaves fanning from a tight clump, arching out; in winter dry, many snapped over
    float az = aPart.y, lenF = aPart.z, lean = aPart.w;
    float hb = lpH(root.xz + az, 11.0);
    vec3 outw = vec3(cos(az), 0.0, sin(az));
    vec3 d0 = normalize(up * cos(lean) + outw * sin(lean));
    float L = 0.85 * lenF * dot(S, vec4(0.55, 1.0, 0.95, 0.75));
    float kf = 0.35 + 0.45 * hb, beta = wi * step(hb, 0.55) * (1.4 + 1.0 * hb) + au * 0.15 * hb;
    t = lpT(position.x, kf);
    vec3 kAx = normalize(cross(up, outw));
    vec3 sway = wL * L * ((ws * 0.2 + 0.05) * (0.7 + 0.3 * sin(uTime * 2.1 + az * 3.0 + h1 * 6.28)));
    vec3 d1 = lpRot(d0, kAx, beta);
    float arch = 0.12 + 0.3 * hb;
    p = d0 * (min(t, kf) * L) + d1 * (max(t - kf, 0.0) * L) + outw * arch * t * t * L + sway * t * t + outw * 0.04;
    T = normalize((t > kf ? d1 : d0) + outw * 2.0 * arch * t + sway * 2.0 * t / max(L, 0.01));
    Sd = normalize(cross(T, outw));
    hw = 0.008 * (1.0 - 0.85 * t * t) * (1.0 - 0.3 * wi);
    float ag = dot(S, vec4(0.0, 0.0, 0.25 + 0.4 * hb, 1.0));
    vLb.x = ag;
    vLc = mix(mix(vec3(0.17, 0.27, 0.07), vec3(0.2, 0.3, 0.08), h2) * mix(1.0, 1.15, sp), vec3(0.36, 0.3, 0.12), smoothstep(0.2, 0.6, ag + t * 0.3 * au));
    vLc = mix(vLc, vec3(0.3, 0.22, 0.12), smoothstep(0.75, 1.0, ag) * (0.6 + 0.4 * hb));
  } else {
    // reed: culms with a plume, strap leaves standing off them and drooping; pale straw in winter
    float az = aPart.y, hF = aPart.z;
    float pack = position.z, lean = aPart.w;
    vec3 outw = vec3(cos(az), 0.0, sin(az));
    vec3 d0 = normalize(up + outw * lean);
    float hb = lpH(root.xz + az, 12.0);
    // each culm rises a little way out along the rhizome
    vec3 rb = outw * (0.06 + 0.34 * lpH(root.xz + az, 14.0)) - up * 0.1;
    float L = 2.1 * hF * dot(S, vec4(0.42, 1.0, 1.0, 0.95));
    float kf = 0.45 + 0.4 * hb, beta = wi * step(hb, 0.35) * (0.6 + 1.2 * hb);
    // at Qingming last year's culms still stand among the new green shoots, weathered pale, many snapped
    float old = sp * step(lpH(root.xz + az, 15.0), 0.35);
    L = mix(L, 2.1 * hF * 0.85, old);
    beta = mix(beta, step(hb, 0.6) * (0.7 + 1.5 * hb), old);
    vec3 kAx = normalize(cross(up, outw));
    vec3 sway = wL * L * (ws * 0.16 + 0.03) * (0.75 + 0.25 * sin(uTime * 1.6 + az * 2.0 + h1 * 6.28));
    float ag = mix(dot(S, vec4(0.0, 0.0, 0.45 + 0.2 * hb, 1.0)), 1.0, old);
    vLb.x = ag;
    vec3 green = mix(vec3(0.16, 0.25, 0.07), vec3(0.2, 0.28, 0.08), h2) * (1.0 + 0.12 * sp), straw = vec3(0.5, 0.42, 0.25);
    vec3 weathered = vec3(0.44, 0.41, 0.34) * (0.85 + 0.3 * hb);
    if (part == 5.0) {
      t = lpT(position.x, kf);
      lpStalk(t, L, d0, kf, beta, kAx, sway, p, T);
      p += rb;
      vec3 eye = toL * (cameraPosition - root) - p;
      Sd = normalize(cross(T, eye));
      hw = 0.0045;
      isFlat = false;
      vLc = mix(green, mix(vec3(0.42, 0.36, 0.17), straw, wi / max(au + wi, 1e-3)), smoothstep(0.3, 0.6, ag));
      vLc = mix(vLc, weathered, old);
    } else if (part == 6.0) {
      // the plume: a small purplish head in summer, full silver buff in autumn, pale and ragged in winter
      vec3 c0, Tc;
      lpStalk(1.0, L, d0, kf, beta, kAx, sway, c0, Tc);
      c0 += rb;
      float size = mix(dot(S, vec4(0.0, 0.55, 1.0, 0.9)), 0.6 * step(0.5, hb), old);
      vec3 hang = normalize(lpRot(Tc, kAx, 0.5 + 0.5 * hb) + wL * 0.3);
      t = position.x;
      float Lq = 0.26 * size;
      p = c0 + hang * (t * Lq) - up * (0.08 * t * t * size);
      T = hang;
      vec3 eye = toL * (cameraPosition - root) - p;
      Sd = normalize(cross(T, eye));
      hw = (0.012 + 0.022 * au + 0.012 * wi) * sin(3.1416 * clamp(t * 0.9 + 0.1, 0.0, 1.0)) * size;
      isFlat = false;
      vLc = (vec3(0.26, 0.17, 0.15) * su + vec3(0.5, 0.43, 0.35) * au + vec3(0.56, 0.5, 0.42) * wi) / max(su + au + wi, 1e-3);
      vLc = mix(vLc, vec3(0.5, 0.47, 0.42), old);
      vLb.x = 0.0;
    } else {
      // a leaf off the culm
      float ta = floor(pack) / 64.0;
      float laz = fract(pack) * 6.2832;
      vec3 c0, Tc;
      lpStalk(ta, L, d0, kf, beta, kAx, sway, c0, Tc);
      c0 += rb;
      vec3 lout = vec3(cos(laz), 0.0, sin(laz));
      float keep = mix(1.0 - wi * step(lpH(root.xz + laz, 13.0), 0.4), step(lpH(root.xz + laz, 16.0), 0.25), old);
      vec3 ld = normalize(up * 0.8 + lout * 0.65);
      float Ll = 0.34 * hF * dot(S, vec4(0.6, 1.0, 1.0, 0.9)) * keep;
      t = position.x;
      float droop = 0.55 + 0.4 * hb + 0.4 * (au + wi + old);
      p = c0 + (ld * t - up * droop * t * t * 0.7 + lout * droop * t * t * 0.3) * Ll + wL * Ll * t * t * (ws * 0.25 + 0.05) * sin(uTime * 2.3 + laz + h1 * 6.28);
      T = normalize(ld - up * droop * t * 1.4 + lout * droop * t * 0.6);
      Sd = normalize(cross(T, lout));
      hw = 0.011 * (1.0 - 0.9 * t * t) * keep;
      vLc = mix(green * 1.05, mix(vec3(0.45, 0.38, 0.15), straw * 0.95, wi / max(au + wi, 1e-3)), smoothstep(0.3, 0.6, ag + 0.2 * t * au));
      vLc = mix(vLc, weathered * 0.95, old);
    }
  }
  float cov;
  lpPos = lpStrip(p, T, Sd, hw, position.y, mW, root, cov);
  vLcov = cov;
  vec3 eye = toL * (cameraPosition - root) - p;
  lpNrm = isFlat ? normalize(cross(T, Sd) + up * 0.5) : normalize(Sd * position.y * 0.8 + normalize(eye) * 0.6);
  vLa.y = t;
}
`;

const FRAG_HEAD = /* glsl */ `
varying vec4 vLa;
varying vec4 vLb;
varying vec3 vLc;
varying float vLcov;
float lpIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float lpH1(float x){ return fract(sin(x * 91.3458) * 47453.5453); }
float lpBump = 0.0, lpBead = 0.0; // of the leaf: its relief here in metres, and how much of a drop of water lies here
// out: colour, and how much of this pixel the plant covers
vec4 lpSurface() {
  float part = floor(vLa.x + 0.5);
  vec3 c = vLc;
  float cov = vLcov;
  if (part == 0.0) {
    vec2 pq = vLa.yz;
    float r = length(pq), th = atan(pq.y, pq.x), rnd = vLa.w, age = vLb.x, tear = vLb.y;
    float fw = max(length(fwidth(pq)) * 0.7, 1e-4);
    // the edge: near round, drawn in a little here and there
    float edge = 0.985 - 0.022 * (0.5 + 0.5 * sin(th * 3.0 + rnd * 40.0)) - 0.014 * (0.5 + 0.5 * sin(th * 7.0 + rnd * 17.0));
    cov *= clamp((edge - r) / fw + 0.5, 0.0, 1.0);
    // some twenty veins out from the navel, each forking on its way to the rim, the blade quilted up between them
    const float VN = 21.0;
    float va = (fract(th * VN / 6.2831853 + rnd * 7.0) - 0.5) * 6.2831853 / VN;
    float vd = abs(abs(va) - 3.14159 / VN * 0.5 * smoothstep(0.42, 1.0, r)) * r;
    float vw = mix(0.011, 0.005, smoothstep(0.1, 0.9, r));
    float vein = (1.0 - smoothstep(vw - 0.5 * fw, vw + fw, vd)) * min(1.0, 1.6 * vw / fw) * smoothstep(0.03, 0.1, r);
    float fine = 1.0 - smoothstep(0.012, 0.05, fw);
    lpBump = fine * 0.0032 * smoothstep(0.0, 0.055, vd) * smoothstep(0.02, 0.25, r) * (gl_FrontFacing ? 1.0 : -1.0);
    float mott = lrNoise(pq * 5.0 + rnd * 31.0);
    c *= 0.86 + 0.24 * mott;
    c = mix(c, c * vec3(1.28, 1.16, 0.95), smoothstep(0.55, 1.0, r) * 0.5);
    if (fine > 0.0) c *= 1.0 + fine * 0.13 * (lrNoise(pq * 46.0 + rnd * 9.0) - 0.5);
    if (gl_FrontFacing) {
      c = mix(c, c * vec3(1.55, 1.42, 1.3) + 0.012, vein * 0.55);
      c = mix(c, vec3(0.24, 0.27, 0.12), 0.75 * (1.0 - smoothstep(0.035, 0.05, r)));
    } else c *= vec3(1.3, 1.22, 1.0) * (1.0 + 0.5 * vein);
    c = mix(c, vec3(0.2, 0.19, 0.075), 0.5 * smoothstep(edge - 0.03, edge - 0.008, r));
    // water stands on a lotus leaf in beads: one at the bottom of the cup on some, a scatter of them after rain
    if (gl_FrontFacing && age < 0.6 && fw < 0.05) {
      float wetB = max(uWet, 0.0);
      vec2 bc = 0.09 * vec2(cos(rnd * 61.0), sin(rnd * 61.0)) + 0.006 * vec2(sin(uTime * 1.3 + rnd * 20.0), cos(uTime * 1.1 + rnd * 33.0));
      float br = mix(0.05, 0.12, lpH1(rnd * 3.7)) * step(lpH1(rnd * 11.3), 0.3 + 0.6 * wetB);
      vec2 bq = pq - bc;
      float bd = br > 0.0 ? length(bq * vec2(1.0, 1.12)) / br : 2.0, bs = br;
      vec2 g = pq * 6.5 + rnd * 13.0, cl = floor(g);
      float hc = lpH1(cl.x * 7.13 + cl.y * 13.71 + rnd * 97.0);
      if (hc < 0.07 + 0.5 * wetB && r < edge - 0.08) {
        float cr = mix(0.1, 0.3, lpH1(hc * 41.0));
        vec2 co = (vec2(lpH1(hc * 31.7), lpH1(hc * 57.3)) - 0.5) * (1.0 - 2.0 * cr);
        float d2 = length(fract(g) - 0.5 - co) / cr;
        if (d2 < bd) { bd = d2; bs = cr / 6.5; }
      }
      float seen = 1.0 - smoothstep(0.35, 1.1, fw / max(bs, 1e-4));
      lpBead = seen * (1.0 - smoothstep(1.0 - 1.5 * fw / max(bs, 1e-4), 1.0, bd));
      if (lpBead > 0.0) {
        lpBump += lpBead * 0.17 * bs * (1.0 - bd * bd);
        // clear water: the leaf through it a little darker, a dark line where it meets the leaf
        c *= mix(1.0, mix(0.72, 0.95, bd), lpBead);
      }
      c *= 1.0 - 0.35 * seen * smoothstep(1.22, 1.0, bd) * step(1.0, bd);
    }
    // age: yellow, then brown from the rim in and in blotches, then dry
    float n = lrNoise(pq * 2.4 + rnd * 9.0) * 0.7 + 0.3 * lrNoise(pq * 7.0 + rnd * 4.0);
    vec3 yel = vec3(0.3, 0.26, 0.075), brn = vec3(0.15, 0.09, 0.045), dry = vec3(0.075, 0.056, 0.04);
    c = mix(c, yel, smoothstep(0.1, 0.55, age + (n - 0.5) * 0.35) * 0.85);
    c = mix(c, brn, clamp(smoothstep(1.1 - age, 1.25 - age, r + (n - 0.5) * 0.5) + smoothstep(0.55, 0.85, age + (n - 0.5) * 0.4), 0.0, 1.0));
    c = mix(c, dry * (0.8 + 0.5 * n), smoothstep(0.85, 1.0, age));
    // torn along the veins from the rim, and bitten out of the edge
    float k = th * 1.5115 + 0.5, ki = floor(k), fk = fract(k) - 0.5;
    float depth = tear * (0.35 + 0.6 * lpH1(ki + rnd * 37.0));
    if (lpH1(ki * 1.7 + rnd * 53.0) < tear * 1.3 && r > 1.0 - depth && abs(fk) < 0.02 + 0.22 * (r - 1.0 + depth) / max(depth, 0.01)) discard;
    float bite = lrNoise(pq / max(r, 0.05) * 1.9 + rnd * 17.0);
    if (r > 1.0 - tear * 0.6 * smoothstep(0.45, 0.8, bite)) discard;
  } else if (part == 3.0) {
    // the seed pod's face: a hole for each seed, one in the middle, rings of six and eleven round it
    if (vLb.y < 0.5) {
      vec2 q = vLa.yz;
      float r = length(q), th = atan(q.y, q.x);
      float a1 = floor(th / 1.0472 + 0.5) * 1.0472, a2 = floor(th / 0.5712 + 0.5) * 0.5712;
      float d = min(length(q), min(length(q - vec2(cos(a1), sin(a1)) * 0.45), length(q - vec2(cos(a2), sin(a2)) * 0.8)));
      // a dark socket with its seed sitting in it
      c *= mix(1.0, 0.35, smoothstep(0.135, 0.115, d) * smoothstep(0.05, 0.075, d)) * (1.0 + 0.25 * smoothstep(0.07, 0.03, d));
    }
  } else if (part == 10.0 && vLb.y > 0.5) {
    // fallen leaves: ginkgo's fans lie thick enough to hide the ground, two layers over each other; tallow's diamonds
    // lie scattered, red, crimson and orange
    float gk = step(vLb.y, 1.5);
    // a ragged edge, never a disc
    float rr = length(vLa.yz) + (lrNoise(vLa.yz * 2.3 + vLa.w * 17.0) - 0.5) * 0.6;
    float dens = vLb.x * mix(0.55, 0.95, gk) * (1.0 - smoothstep(mix(0.3, 0.45, gk), 1.0, rr));
    float one = 0.0, fwm = 0.0, hit = 0.0;
    for (int l = 0; l < 2; l++) {
      float fl = float(l);
      vec2 g = vLa.yz * mix(8.0, 9.0, gk) * (1.0 + fl * 0.37) + fl * 7.7, cl = floor(g);
      float h = lpH1(cl.x * 7.13 + cl.y * 13.71 + vLa.w * 97.0 + fl * 3.1);
      vec2 o = vec2(lpH1(h * 31.7), lpH1(h * 57.3)) - 0.5;
      vec2 q = fract(g) - 0.5 - o * 0.3;
      float a = h * 6.283;
      q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
      float fw = fwidth(g.x) + fwidth(g.y);
      fwm = max(fwm, fw);
      // ginkgo: a fan, the point at its stalk; tallow: a diamond
      float d = gk > 0.5 ? max(length(q + vec2(0.0, 0.2)) - 0.36, -(q.y + 0.2) * 0.9 - abs(q.x) * 0.2) : abs(q.x) * 1.5 + abs(q.y) - 0.34;
      float m = step(h, dens) * (1.0 - smoothstep(-0.5 * fw, 0.5 * fw, d));
      if (m > one) { one = m; hit = h; }
    }
    cov = mix(one, dens * mix(0.3, 0.42, gk), smoothstep(0.4, 0.9, fwm));
    float hv = lpH1(hit * 3.3);
    c = gk > 0.5 ? mix(vec3(0.8, 0.6, 0.1), vec3(0.62, 0.42, 0.08), step(0.7, hv)) * (0.85 + 0.3 * hv)
                 : (hv < 0.4 ? vec3(0.62, 0.06, 0.035) : hv < 0.65 ? vec3(0.42, 0.03, 0.05) : hv < 0.88 ? vec3(0.72, 0.27, 0.035) : vec3(0.55, 0.38, 0.06)) * (0.85 + 0.3 * lpH1(hit * 7.7));
  } else if (part == 10.0) {
    // scattered florets, thickest under the middle of the crown and blown into drifts, their edge never a line; where
    // they are under a pixel, their mean cover
    float rr = length(vLa.yz) + (lrNoise(vLa.yz * 1.7 + vLa.w * 17.0) - 0.5) * 0.7;
    float drift = lrNoise(vLa.yz * 3.1 + vLa.w * 41.0) * 0.6 + lrNoise(vLa.yz * 8.3 + vLa.w * 23.0) * 0.4;
    float dens = vLb.x * 0.8 * (1.0 - smoothstep(0.05, 0.95, rr)) * (0.25 + 1.5 * smoothstep(0.3, 0.75, drift));
    float one = 0.0, fwm = 0.0, hit = 0.0;
    for (int l = 0; l < 2; l++) {
      float fl = float(l);
      vec2 g = vLa.yz * 30.0 * (1.0 + fl * 0.31) + fl * 5.3, cl = floor(g);
      float h = lpH1(cl.x * 7.13 + cl.y * 13.71 + vLa.w * 97.0 + fl * 3.1);
      vec2 q = fract(g) - 0.5 - (vec2(lpH1(h * 31.7), lpH1(h * 57.3)) - 0.5) * 0.45;
      float fw = fwidth(g.x) + fwidth(g.y), m = step(h, dens) * (1.0 - smoothstep(0.26 - 0.5 * fw, 0.26 + 0.5 * fw, length(q)));
      fwm = max(fwm, fw); if (m > one) { one = m; hit = h; }
    }
    cov = mix(one, dens * 0.4, smoothstep(0.4, 0.9, fwm));
    c *= (0.75 + 0.45 * lpH1(hit * 3.3)) * mix(vec3(1.0), vec3(1.0, 0.72, 0.62), step(0.6, lpH1(hit * 5.1)));
  } else if (part == 6.0) {
    // a reed's plume is a haze of florets, soft at its edges
    cov *= (1.0 - 0.8 * smoothstep(0.15, 1.0, abs(vLa.z))) * (0.6 + 0.4 * lrNoise(vec2(vLa.y * 40.0, vLa.z * 3.0 + vLa.w * 50.0)));
  } else if (part == 2.0) {
    // fine veins along each petal
    c *= 0.93 + 0.07 * smoothstep(0.1, 0.9, abs(sin(vLa.y * 13.0)));
  }
  return vec4(c, cov);
}
`;

const MAP = /* glsl */ `
{
  vec4 f = lpSurface();
  float cov = f.a;
  // the mirror target has no samples to spread cover over: dither it
  if (cameraPosition.y < 0.0) cov = step(lpIgn(gl_FragCoord.xy), cov);
  // across the LOD band the two builds dither into each other
  if (cameraPosition.y >= 0.0 && abs(floor(vLb.w + lpIgn(gl_FragCoord.xy + 31.0)) - uLpFar) > 0.5) discard;
  if (cov < 0.02) discard;
  diffuseColor = vec4(f.rgb, cov);
}
`;

export const PX_H = { value: 0 };

export function plantMaterial(far) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true });
  patch(mat, {
    key: 'lotus1', snow: 0.45, wet: 0.3, wrap: 0.5,
    uniforms: { uLpPxH: PX_H, uLpFar: { value: far ? 1 : 0 } },
    vertexHead: HEAD,
    fragHead: FRAG_HEAD + 'uniform float uLpFar;',
    hooks: {
      beginNormal: '#ifdef USE_BATCHING\n lotusShape(batchingMatrix);\n#else\n lotusShape(mat4(1.0));\n#endif\n objectNormal = lpNrm;',
      vertex: 'transformed = lpPos;',
      map: MAP,
      normal: /* glsl */ `
      {
        float part = floor(vLa.x + 0.5);
        // the leaf's waxy bloom: a soft sheen; petals and blades duller
        roughnessFactor = part == 0.0 ? mix(mix(0.62, 0.9, vLb.x), 0.09, lpBead) : part == 2.0 ? 0.55 : 0.7;
        if (part == 0.0) {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(lpBump) * r1 + dFdy(lpBump) * r2));
        }
      }`,
      light: /* glsl */ `
      {
        // thin leaves and petals glow with the light behind them; the rest wraps softly
        float part = floor(vLa.x + 0.5);
        vec3 L = uSunDir;
        float ndl = dot(lrNW, L);
        vec3 toEye = normalize(cameraPosition - vLrWP);
        vec3 alb = material.diffuseColor;
        // the leaf's wax gives a soft silver sheen, not a mirror
        if (part == 0.0) reflectedLight.indirectSpecular *= mix(0.3, 1.0, lpBead);
        // light through the blade when the sun is on its far side, strongest looking into the sun
        float thin = part == 0.0 ? 0.65 * (1.0 - vLb.x * 0.6) : part == 2.0 ? 0.55 : part == 6.0 ? 0.8 : part == 4.0 || part == 9.0 ? 0.5 : 0.1;
        float tr = max(-ndl, 0.0) * (0.5 + 1.2 * pow(max(dot(-toEye, L), 0.0), 6.0));
        float wrapT = max((ndl + 0.5) / 1.5, 0.0) - max(ndl, 0.0);
        reflectedLight.directDiffuse += uSunCol * lrShadow * (BRDF_Lambert(alb) * wrapT * 0.6 + alb * vec3(1.0, 1.15, 0.7) * thin * tr * RECIPROCAL_PI);
        // a lantern on the bank behind a leaf or a petal shows through it, warm
        reflectedLight.directDiffuse += lrLampB * alb * vec3(1.0, 1.1, 0.75) * (0.25 + 1.6 * thin) * RECIPROCAL_PI;
        // by night leaf rims and petal edges catch the moon and the sky, so the colony reads over the dark water
        if (part == 10.0) reflectedLight.indirectDiffuse *= 0.6;      // it lies in the shade of its tree
        else if (uNight > 0.01) {
          float graze = 1.0 - abs(dot(lrNW, toEye));
          float rim = graze * graze * (0.35 + 0.65 * max(dot(lrNW, uMoonDir), 0.0));
          reflectedLight.directSpecular += uNight * rim * (uSkyHor * 0.5 + uSunCol * 1.2) * (alb * 1.5 + 0.05) * (part == 2.0 ? 2.0 : 1.0);
        }
      }`,
    },
  });
  return mat;
}

export function depthMaterial() {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uLpPxH: { value: 0 }, uLpFar: { value: 0 } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${NOISE}\n${HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_BATCHING\n lotusShape(batchingMatrix);\n#endif\n transformed = lpPos;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${NOISE}\n${FRAG_HEAD}`)
      .replace('#include <alphatest_fragment>', '{ vec4 f = lpSurface(); if (f.a < lpIgn(gl_FragCoord.xy + 17.0) * 0.9 + 0.05) discard; }\n#include <alphatest_fragment>');
  };
  m.customProgramCacheKey = () => 'lrLotusDepth';
  return m;
}
