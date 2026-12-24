// What a household hangs out for the season.
import { signAtlas } from '../signs.js';
import { surface } from './surface.js';

export function makeSeasons() {
  // ---- what a household hangs out for the season (season 4: all year). aVar.x = season x 16 + kind + the share of the season's blend at
  // which it comes out (fract), aVar.y = tone, aVar.z = a kind's own parameter, aVar.w = random. Each part grows from
  // its anchor (the top of what hangs, the foot of what stands) as its season comes in and shrinks away as it goes,
  // and anything a pixel or two across is dropped.
  // dry: what is taken in when it rains or snows (the harvest spread on its trays)
  const SEASON_VERT = (hang, roll = 'false', dry = 'false') => /* glsl */ `
  float sSea = floor(aVar.x / 16.0), sKind = floor(mod(aVar.x, 16.0)), sTh = fract(aVar.x);
  float sW = sSea < 0.5 ? uSeason.x : sSea < 1.5 ? uSeason.y : sSea < 2.5 ? uSeason.z : sSea < 3.5 ? uSeason.w : 1.0;
  float sVis = smoothstep(sTh - 0.12, sTh + 0.12, sW);
  vec3 sSc = vec3(1.0);
  #ifdef USE_INSTANCING
    sSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    float sMed = sSc.x + sSc.y + sSc.z - max(sSc.x, max(sSc.y, sSc.z)) - min(sSc.x, min(sSc.y, sSc.z));
    sVis *= smoothstep(0.0008, 0.0013, sMed / distance(uViewPos, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz));
  #endif
  if (${dry}) sVis *= 1.0 - smoothstep(0.1, 0.35, max(uRain, uSnow));
  float sAnc = (${hang}) ? 0.5 : -0.5;
  if (${roll}) {
    transformed.y = mix(0.5, transformed.y, sVis);
    transformed.xz *= smoothstep(0.0, 0.12, sVis);
  } else transformed = mix(vec3(0.0, sAnc, 0.0), transformed, sVis);
  `;
  const SEASON_LIGHT = /* glsl */ `
    reflectedLight.indirectDiffuse += vec3(1.0, 0.3, 0.08) * seGlow * (0.05 + 2.8 * uLampOn);
  `;

  // boxes: 0 bamboo (poles, trestles, stools, a recliner's frame), 1 a willow sprig, 2 washed indigo print (蓝印花布),
  // 3 a bamboo blind (竹帘), 4 sunshade canvas, 5 a red couplet (its marks run along its length; aVar.z = 1 gold ink),
  // 6 a 福 square (stood on a corner; aVar.z = 1 hung upside down), 7 a strip of cured pork, 8 dark wood, 9 embroidered
  // silk (aVar.z = 1 hung free, stirring in the wind)
  const sbox = surface('sbox', { roughness: 0.75 }, {
    map: /* glsl */ `
    {
      float k = floor(mod(vVar.x, 16.0)), t = vVar.y;
      vec3 P = vBoxP, S = vScale, N = vBoxN, n = abs(N);
      int ax = (S.x >= S.y && S.x >= S.z) ? 0 : (S.y >= S.z ? 1 : 2);
      float g = ax == 0 ? P.x : (ax == 1 ? P.y : P.z);
      vec2 q = P.xy / S.xy + 0.5;
      vec3 col;
      if (k < 0.5 || k > 7.5 && k < 8.5) {
        if (k < 0.5) {
          // bamboo: straw-yellow going grey-green, a node every span or so
          col = mix(vec3(0.42, 0.35, 0.16), vec3(0.3, 0.31, 0.15), t) * (0.88 + 0.2 * lrNoise(vec2(g * 3.0, vVar.w * 9.0)));
          float nd = abs(fract(g / 0.31 + vVar.w) - 0.5);
          col *= 1.0 - 0.35 * smoothstep(0.47, 0.5, nd);
          seR = 0.5;
        } else {
          col = vec3(0.09, 0.05, 0.03) * (0.8 + 0.4 * t);
          seR = 0.6;
        }
      } else if (k < 1.5) {
        // a willow sprig: narrow leaves in pairs along a fine stem
        // (cut out of the flat of the box: each leaf 5 cm, leaning along the stem from either side of it)
        float w = ax == 0 ? P.y : P.x, wd = 0.5 * (ax == 0 ? S.y : S.x), sd = sign(w), pt = 0.036;
        float u = abs(w) / max(wd, 1e-3), gl = (g - abs(w) * 1.1) / pt + (sd > 0.0 ? 0.5 : 0.0) + vVar.w * 7.0;
        float lh = lrHash12(vec2(floor(gl), sd + vVar.w * 9.0));
        float hw = 0.3 * sin(3.1416 * clamp(u / (0.7 + 0.3 * lh), 0.0, 1.0));
        if (n.z > 0.5 && abs(fract(gl) - 0.5) > hw && abs(w) > 0.0035) discard;
        if (n.z < 0.5) discard;
        col = mix(vec3(0.045, 0.075, 0.022), vec3(0.11, 0.155, 0.05), lh) * (0.75 + 0.4 * t) * (0.8 + 0.4 * smoothstep(0.0, 0.2, abs(fract(gl) - 0.5)));
        seR = 0.7;
      } else if (k < 2.5) {
        // 蓝印花布: paste-resist through a paper stencil, so all of it dots and short dashes: small plum blossoms in a
        // half drop, a row of round medallions, or fish scales; a border along the edges; white on indigo, on a few
        // indigo on white. No two lengths dyed or washed alike, and each hangs in soft folds from its pole
        float pk = fract(vVar.w * 7.3), wh = 0.0;
        float bd = min(min(q.x, 1.0 - q.x) * S.x, min(q.y, 1.0 - q.y) * S.y), aa = clamp(fwidth(P.x) * 1.2, 0.0006, 0.02);
        if (pk < 0.42) {
          vec2 c = P.xy / 0.105; c.x += mod(floor(c.y), 2.0) * 0.5;
          vec2 f = (fract(c) - 0.5) * 0.105, g2 = (fract(c + vec2(0.5, 0.0)) - 0.5) * 0.105;
          float a = atan(f.y, f.x) + lrHash12(floor(c)) * 6.0, r = length(f);
          float pet = 0.021 + 0.0065 * cos(a * 5.0);
          wh = smoothstep(aa, -aa, r - pet) * smoothstep(-aa, aa, abs(r - 0.0095) - 0.0014) ;
          wh = max(wh, smoothstep(aa, -aa, length(g2) - 0.0052));
        } else if (pk < 0.75) {
          float w = max(S.x * 0.5, 0.2); vec2 c = vec2(q.x - 0.5, P.y / w); vec2 f = vec2(c.x * S.x, (fract(c.y) - 0.5) * w);
          float a = atan(f.y, f.x), r = length(f), R0 = w * 0.36;
          wh = smoothstep(aa, -aa, r - R0 * (0.52 + 0.2 * cos(a * 8.0))) * smoothstep(-aa, aa, abs(r - R0 * 0.24) - 0.003) * smoothstep(-aa, aa, abs(fract(a * 1.2732 + 0.5) - 0.5) * r * 0.78 - 0.0016);
          wh = max(wh, smoothstep(aa, -aa, abs(r - R0) - 0.0055) * step(0.3, fract(a * 3.8197)));
          vec2 e = vec2(S.x * 0.5 - abs(c.x * S.x) - 0.045, (0.5 - abs(fract(c.y) - 0.5)) * w);
          wh = max(wh, smoothstep(aa, -aa, abs(length(e) - 0.018) - 0.0035));
        } else {
          vec2 c = P.xy / vec2(0.075, 0.0375); c.x += mod(floor(c.y), 2.0) * 0.5;
          vec2 f = vec2(fract(c.x) - 0.5, fract(c.y)) * 0.075 * vec2(1.0, 0.5);
          float r = length(f);
          wh = smoothstep(aa, -aa, abs(r - 0.033) - 0.0024);
          wh = max(wh, smoothstep(aa, -aa, abs(r - 0.021) - 0.002) * step(0.35, fract(atan(f.x, f.y) * 3.2 + 0.2)));
          wh = max(wh, smoothstep(aa, -aa, length(f - vec2(0.0, 0.004)) - 0.005));
        }
        wh *= smoothstep(0.034, 0.036, bd);
        wh = max(wh, smoothstep(aa, -aa, abs(bd - 0.027) - 0.0016));
        wh = max(wh, smoothstep(aa, -aa, abs(bd - 0.014) - 0.004) * step(0.4, fract((q.x * S.x + q.y * S.y) / 0.026)));
        float wash = fract(vVar.w * 23.7), fold = sin(P.x * 34.0 + 1.3 * sin(P.x * 13.0 + vVar.w * 40.0) + vVar.w * 20.0 + P.y * 0.8);
        vec3 ind = mix(vec3(0.02, 0.036, 0.105), vec3(0.075, 0.12, 0.215), wash * wash) * (0.82 + 0.3 * lrNoise(P.xy * vec2(9.0, 2.5) + vVar.w * 9.0)), wht = vec3(0.5, 0.49, 0.45);
        wh = clamp(wh, 0.0, 1.0) * mix(1.0, 0.88, lrNoise(P.xy * 160.0));
        col = t > 0.75 ? mix(wht, ind, wh) : mix(ind, wht, wh);
        col *= (0.8 + 0.2 * fold * smoothstep(0.02, 0.2, 0.5 * S.y - P.y)) * (0.95 + 0.05 * sin(P.x * 1900.0) * smoothstep(0.0012, 0.0004, fwidth(P.x)));
        seR = 0.95;
      } else if (k < 3.5) {
        // a bamboo blind: fine slats, bound in dark cloth at the edges, two cords down the face
        float sl = fract(P.y / 0.011);
        float w = fwidth(P.y / 0.011);
        col = vec3(0.46, 0.37, 0.19) * (0.85 + 0.25 * lrHash12(vec2(floor(P.y / 0.011), vVar.w * 7.0)));
        col *= mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.25 + w, sl), smoothstep(1.0, 0.3, w));
        float e = min(min(q.x, 1.0 - q.x) * S.x, (1.0 - q.y) * S.y);
        col = mix(col, vec3(0.06, 0.05, 0.06), 1.0 - smoothstep(0.025, 0.03, e));
        float cord = 1.0 - smoothstep(0.006, 0.01, min(abs(q.x - 0.2), abs(q.x - 0.8)) * S.x);
        col = mix(col, vec3(0.62, 0.57, 0.45), cord * step(0.5, n.z));
        seR = 0.65;
      } else if (k < 4.5) {
        // canvas: unbleached, or faded blue; a hem at the edges
        col = t > 0.5 ? vec3(0.62, 0.6, 0.53) : vec3(0.2, 0.28, 0.4);
        col *= 0.88 + 0.2 * lrNoise(P.xy * 2.5 + vVar.w * 4.0);
        float e = min(min(q.x, 1.0 - q.x) * S.x, min(q.y, 1.0 - q.y) * S.y);
        col *= 1.0 - 0.25 * (1.0 - smoothstep(0.03, 0.04, e));
        seR = 0.95;
      } else if (k < 5.5) {
        // a couplet: red paper, a column of brush-written characters (strokes, not words)
        col = vec3(0.5, 0.045, 0.035) * (0.85 + 0.25 * lrNoise(P.xy * 6.0 + vVar.w * 3.0));
        if (n.z > 0.5) {
          bool vert = S.y > S.x;
          float Lh = vert ? S.y : S.x, Wd = vert ? S.x : S.y;
          float l = vert ? 1.0 - q.y : q.x, c = vert ? q.x : 1.0 - q.y;
          float nc = max(1.0, floor(Lh / (Wd * 1.05)));
          float cl = l * nc, ci = floor(cl);
          float across = (c - 0.5) * Wd / (Lh / nc) + 0.5;
          vec2 p = vert ? vec2(across, fract(cl)) : vec2(fract(cl), across);
          p = (p - 0.5) / 0.74 + 0.5;
          float ink = 0.0;
          for (int s = 0; s < 5; s++) {
            vec2 hh = vec2(lrHash12(vec2(ci, float(s) + vVar.w * 17.0)), lrHash12(vec2(ci + 31.0, float(s) * 1.7 + vVar.w * 5.0)));
            float kd = floor(hh.x * 4.0);
            vec2 a = vec2(0.15 + 0.7 * fract(hh.y * 3.1), 0.12 + 0.76 * fract(hh.x * 7.3));
            vec2 dir = kd < 0.5 ? vec2(0.62, 0.05) : kd < 1.5 ? vec2(0.03, 0.6) : kd < 2.5 ? vec2(-0.38, 0.42) : vec2(0.36, 0.34);
            vec2 b = a + dir * (0.5 + 0.6 * fract(hh.y * 11.0));
            vec2 pa = p - a, ba = b - a;
            float hseg = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
            float d = length(pa - ba * hseg);
            float wdt = 0.055 * (0.65 + 0.7 * sin(hseg * 3.14159)) + 0.02 * (1.0 - hseg);
            ink = max(ink, smoothstep(wdt, wdt * 0.55, d));
          }
          ink *= step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);
          col = mix(col, vVar.z > 0.5 ? vec3(0.55, 0.4, 0.1) : vec3(0.025, 0.02, 0.02), ink * 0.92);
          seR = mix(0.85, vVar.z > 0.5 ? 0.35 : 0.5, ink);
        } else seR = 0.85;
      } else if (k < 6.5) {
        // 福 on a red square stood on its corner, the character upright (or upside down: 福到了)
        col = vec3(0.52, 0.05, 0.035) * (0.85 + 0.25 * lrNoise(P.xy * 6.0));
        if (n.z > 0.5) {
          vec2 pr = q - 0.5;
          pr = vec2(pr.x - pr.y, pr.x + pr.y) * 0.70711;
          vec2 cu = pr * 1.3 + 0.5;
          if (vVar.z > 0.5) cu.y = 1.0 - cu.y;
          float inside = step(0.0, cu.x) * step(cu.x, 1.0) * step(0.0, cu.y) * step(cu.y, 1.0);
          float m = texture2D(tAtlas, vec2(cu.x * 0.125, cu.y * 0.125)).r * inside;
          col = mix(col, t > 0.6 ? vec3(0.55, 0.4, 0.1) : vec3(0.025, 0.02, 0.02), m);
          float e = min(min(q.x, 1.0 - q.x) * S.x, min(q.y, 1.0 - q.y) * S.y);
          col = mix(col, vec3(0.5, 0.36, 0.08), (1.0 - smoothstep(0.012, 0.016, e)) * 0.8);
        }
        seR = 0.8;
      } else if (k > 8.5) {
        // embroidered silk (绣品): a bright ground (cream, scarlet, peach, sky, jade or gold by tone), a border band,
        // and on the face sprays of peony in satin stitch: petals shaded from the heart out, leaves in two greens
        float gi = floor(t * 6.0);
        vec3 grd = gi < 0.5 ? vec3(0.8, 0.74, 0.6) : gi < 1.5 ? vec3(0.62, 0.05, 0.05) : gi < 2.5 ? vec3(0.86, 0.5, 0.48) : gi < 3.5 ? vec3(0.42, 0.6, 0.76) : gi < 4.5 ? vec3(0.32, 0.56, 0.42) : vec3(0.82, 0.6, 0.18);
        col = grd * (0.92 + 0.08 * sin(P.x * 900.0));
        seR = 0.45;
        if (n.z > 0.5) {
          vec2 m = (q - 0.5) * S.xy;
          float e = min(min(q.x, 1.0 - q.x) * S.x, min(q.y, 1.0 - q.y) * S.y);
          vec3 trim = gi < 0.5 || gi > 4.5 ? vec3(0.45, 0.04, 0.05) : vec3(0.85, 0.72, 0.36);
          col = mix(col, trim, smoothstep(0.035, 0.03, e) * step(0.012, e));
          float sc = min(S.x, S.y);
          for (int f = 0; f < 3; f++) {
            vec2 h = vec2(lrHash12(vec2(float(f), vVar.w * 13.0)), lrHash12(vec2(float(f) + 7.0, vVar.w * 29.0)));
            vec2 c = (h - 0.5) * S.xy * 0.5;
            float rf = sc * (0.13 + 0.08 * h.x);
            vec2 d = m - c;
            float a = atan(d.y, d.x), r = length(d) / rf;
            // the leaves first, two pointed ovals off the bloom
            for (int l = 0; l < 2; l++) {
              float la = h.y * 6.28 + float(l) * 2.6;
              vec2 ld = d - vec2(cos(la), sin(la)) * rf * 1.25;
              vec2 lr = mat2(cos(la), -sin(la), sin(la), cos(la)) * ld / rf;
              float leaf = step(length(lr * vec2(0.85, 2.1)), 0.62);
              col = mix(col, mix(vec3(0.12, 0.3, 0.1), vec3(0.3, 0.5, 0.16), step(0.0, lr.y)), leaf);
            }
            float petal = 0.72 + 0.28 * abs(sin(a * 2.5 + h.x * 3.0));
            float bloom = step(r, petal);
            vec3 pc = fract(h.x * 5.3) < 0.33 ? vec3(0.85, 0.22, 0.38) : fract(h.x * 5.3) < 0.66 ? vec3(0.95, 0.75, 0.78) : vec3(0.92, 0.62, 0.15);
            if (gi > 0.5 && gi < 2.5 && fract(h.x * 5.3) < 0.33) pc = vec3(0.98, 0.9, 0.7);
            col = mix(col, mix(pc * 0.55, pc, smoothstep(0.1, 0.9, r / petal)), bloom);
            col = mix(col, vec3(0.95, 0.8, 0.25), step(r, 0.16));
          }
          seR = 0.38;
        }
      } else {
        // cured pork: dark lacquer-brown, the fat in pale layers along its length
        float layer = smoothstep(0.4, 0.7, lrNoise(vec2(P.x / S.x * 4.0 + vVar.w * 7.0, P.y * 1.5)));
        float rind = smoothstep(0.35, 0.5, abs(P.x / S.x));
        col = mix(vec3(0.09, 0.026, 0.015), vec3(0.24, 0.14, 0.065), max(layer * 0.6, rind * 0.4)) * (0.85 + 0.3 * t);
        seR = 0.85;
      }
      diffuseColor.rgb = col;
    }`,
    normal: 'roughnessFactor = seR;',
  }, {
    uniforms: { tAtlas: { value: signAtlas() } },
    fragHead: 'uniform sampler2D tAtlas; float seR = 0.7, seGlow = 0.0;',
    // the washing and the canvas stir in the wind, from their top edge
    vertexPre: SEASON_VERT('sKind > 0.5 && sKind < 7.5', 'sKind > 2.5 && sKind < 3.5 || sKind > 4.5 && sKind < 5.5', 'sSea > 1.5 && sSea < 2.5 && sKind > 7.5 && sKind < 8.5 && sSc.y > 0.3') + /* glsl */ `
    if ((sKind > 1.5 && sKind < 2.5) || (sKind > 3.5 && sKind < 4.5) || (sKind > 8.5 && aVar.z > 0.5)) {
      float hk = 0.5 - position.y;
      transformed.z += sin(uTime * (1.3 + aVar.w) + aVar.w * 40.0 + position.x * 2.0) * (0.03 + 0.05 * uWind.z) * hk / max(sSc.z, 1e-3) * sVis;
    }`,
    snow: 0, wet: 0.6,
  });

  // round things (the jar, fewer sides): 0 a clay pot, 1 an azalea in flower (its own geometry, bloomGeometry), 2 a string of red chillies, 3 a bundle
  // of dried corn, 4 a string of persimmons, 5 a sauce duck (酱鸭), 6 a new red lantern, 7 a flat bamboo tray
  // (晒匾) of chillies, maize or beans (by tone), 8 a straw fan
  const sround = surface('sround', { roughness: 0.6 }, {
    map: /* glsl */ `
    {
      float k = floor(mod(vVar.x, 16.0)), t = vVar.y, v = vUv.y, u = vUv.x;
      float ly = vBoxP.y / max(vScale.y, 1e-4);
      vec3 col;
      if (k < 0.5) {
        col = t > 0.5 ? vec3(0.36, 0.16, 0.08) : vec3(0.12, 0.08, 0.05);
        col = mix(col, col * 1.35, step(0.88, v));
        seR = t > 0.5 ? 0.85 : 0.3;
      } else if (k < 1.5) {
        float deep = mix(0.45, 1.0, smoothstep(-0.4, 0.25, ly));
        if (u > 3.5) { col = vec3(0.012, 0.02, 0.008); seR = 0.95; }
        else if (u > 1.5) {
          // a petal: deepest in the throat, freckled there, paler at its lip and along its edge
          float o = u - 2.0;
          vec3 p = t > 0.5 ? vec3(0.62, 0.07, 0.24) : vec3(0.74, 0.3, 0.42);
          col = p * mix(0.5, 1.12, smoothstep(0.0, 0.7, o)) * (0.8 + 0.35 * v);
          col = mix(col, p * p * 0.7, step(0.62, lrHash12(floor(vBoxP.xy * 900.0) + floor(vBoxP.z * 900.0))) * smoothstep(0.6, 0.3, o) * 0.5);
          col *= mix(0.65, 1.0, deep);
          seR = 0.6;
        } else {
          col = mix(vec3(0.03, 0.075, 0.018), vec3(0.085, 0.14, 0.03), lrHash12(floor(vBoxP.xz * 30.0) + 3.0) * 0.6 + 0.4 * v) * deep;
          col = mix(col, col * 1.7, smoothstep(0.1, 0.0, abs(u - 0.5)) * 0.6);
          seR = 0.45;
        }
      } else if (k < 2.5) {
        float b = fract((ly + 0.5) * max(floor(vScale.y / 0.055), 2.0));
        col = mix(vec3(0.42, 0.025, 0.015), vec3(0.6, 0.08, 0.02), lrHash12(vec2(floor((ly + 0.5) * vScale.y / 0.055), vVar.w * 9.0)));
        col *= 0.55 + 0.45 * smoothstep(0.0, 0.25, b) * smoothstep(1.0, 0.75, b);
        seR = 0.35;
      } else if (k < 3.5) {
        vec2 kq = vec2(u * 40.0, (ly + 0.5) * vScale.y / 0.012);
        float kern = smoothstep(0.5, 0.2, length(fract(kq) - 0.5));
        col = mix(vec3(0.32, 0.17, 0.02), vec3(0.66, 0.42, 0.06), kern);
        col = mix(col, vec3(0.55, 0.48, 0.32) * (0.8 + 0.3 * lrNoise(vec2(u * 20.0, ly * 6.0))), smoothstep(0.25, 0.35, ly));
        seR = 0.7;
      } else if (k < 4.5) {
        float b = fract((ly + 0.5) * max(floor(vScale.y / 0.075), 2.0));
        col = vec3(0.72, 0.24, 0.025) * (0.85 + 0.25 * lrNoise(vec2(u * 6.0, ly * 20.0)));
        col *= 0.45 + 0.55 * smoothstep(0.0, 0.2, b) * smoothstep(1.0, 0.8, b);
        seR = 0.45;
      } else if (k < 5.5) {
        col = vec3(0.085, 0.026, 0.011) * (0.75 + 0.45 * lrNoise(vec2(u * 8.0, v * 5.0)));
        // matte: under the eaves the sky's reflection is not seen
        seR = 0.85;
      } else if (k < 6.5) {
        // red paper on bamboo ribs, black bands top and foot; lit within at dusk
        float rib = smoothstep(0.42, 0.5, abs(fract(u * 14.0) - 0.5));
        col = vec3(0.56, 0.045, 0.03) * (1.0 - 0.3 * rib);
        float band = 1.0 - step(0.24, v) * step(v, 0.76);
        col = mix(col, vec3(0.05, 0.03, 0.02), band);
        seGlow = (1.0 - band) * (0.8 - 0.3 * rib);
        seR = 0.6;
      } else if (k < 7.5) {
        // a drying tray (晒匾): a round of woven bamboo strips under a rim of bound cane, the harvest spread over it in
        // drifts with the bamboo showing between: chillies (tone < 0.4), maize kernels (< 0.7) or beans. Drawn in the
        // tray's own metres; each pattern gives way to its mean colour once its pieces fall under a pixel
        vec2 p = vSeP.xz;
        float R = 0.5 * vScale.x, r = length(p);
        // the floor is mostly seen aslant: the pattern fades by the pixel's mean footprint, not its long side
        float fpx = sqrt(length(dFdx(p)) * length(dFdy(p)));
        float floorK = smoothstep(0.655, 0.675, v);
        vec2 wq = p / 0.017;
        vec2 wc = floor(wq), wf = fract(wq);
        float over = mod(wc.x + wc.y, 2.0);
        float strip = over > 0.5 ? smoothstep(0.0, 0.18, wf.y) * smoothstep(1.0, 0.82, wf.y) : smoothstep(0.0, 0.18, wf.x) * smoothstep(1.0, 0.82, wf.x);
        float wk = 1.0 - smoothstep(0.006, 0.014, fpx);
        vec3 bam = vec3(0.46, 0.36, 0.18) * mix(0.9, (0.72 + 0.32 * strip) * (over > 0.5 ? 1.0 : 0.86), wk);
        bam *= 0.88 + 0.2 * lrNoise(p * 9.0 + vVar.w * 7.0);
        // the rim: cane bound round with split bamboo, darker with handling
        float ang = u * 6.2832;
        float lash = smoothstep(0.3, 0.5, abs(fract(u * 96.0) - 0.5)) * (1.0 - smoothstep(0.004, 0.01, fpx));
        vec3 rimC = vec3(0.34, 0.25, 0.12) * (0.85 + 0.25 * lash) * (0.85 + 0.2 * lrNoise(vec2(ang * 9.0, vVar.w * 5.0)));
        // its foot dark where it meets what it stands on
        rimC *= mix(0.55, 1.0, smoothstep(0.11, 0.3, v));
        // the harvest, in drifts that thin toward the rim
        float drift = smoothstep(0.24, 0.52, lrNoise(p * 4.5 + vVar.w * 11.0) * 0.75 + lrNoise(p * 13.0) * 0.25) * smoothstep(R * 0.97, R * 0.75, r);
        // what still reads past the single pieces: the harvest lies lumpy, a few centimetres to a clump
        float lump = 0.78 + 0.4 * lrNoise(p * 38.0 + vVar.w * 3.0);
        vec3 crop = bam;
        float pk;
        // the harvest is spread thick, so from the lane a tray reads as its crop with the bamboo only at its edge
        float dc = min(drift * 1.8, 1.0);
        if (t < 0.4) {
          // chillies: long, thin and tapering, lying every which way, a dark stalk at the broad end
          float chil = 0.0, shade = 1.0, stalk = 0.0;
          for (int L = 0; L < 2; L++) {
            vec2 q = p / 0.06 + float(L) * vec2(0.37, 0.71);
            vec2 f = fract(q) - 0.5;
            float hh = lrHash12(floor(q) + float(L) * 13.0 + vVar.w * 7.0);
            float a = hh * 6.2832;
            vec2 d = vec2(cos(a), sin(a));
            vec2 o = f - (vec2(fract(hh * 7.1), fract(hh * 3.3)) - 0.5) * 0.25;
            float al = dot(o, d), ac = dot(o, vec2(-d.y, d.x));
            float len = 0.36 + 0.1 * fract(hh * 5.7);
            float w = 0.13 * (1.0 - 0.75 * smoothstep(-len, len, al));
            float m = step(abs(al), len) * smoothstep(w, w * 0.55, abs(ac)) * step(fract(hh * 11.3), dc * 1.3);
            if (m > chil) { chil = m; shade = 0.7 + 0.5 * (1.0 - abs(ac) / max(w, 1e-3)); stalk = smoothstep(-len + 0.06, -len, al); }
          }
          pk = 1.0 - smoothstep(0.012, 0.03, fpx);
          vec3 red = vec3(0.47, 0.045, 0.02) * shade;
          red = mix(red, vec3(0.1, 0.12, 0.04), stalk);
          crop = mix(bam, red, chil);
          crop = mix(mix(bam, vec3(0.3, 0.03, 0.017) * lump, dc * 0.92), crop, pk);
        } else if (t < 0.7) {
          // maize kernels, rounded and close, gold to orange
          vec2 q = p / 0.011;
          vec2 f = fract(q) - 0.5;
          float hh = lrHash12(floor(q) + vVar.w * 5.0);
          float kern = smoothstep(0.48, 0.3, length(f)) * step(hh, dc * 1.1);
          pk = 1.0 - smoothstep(0.005, 0.012, fpx);
          vec3 gold = mix(vec3(0.7, 0.45, 0.05), vec3(0.75, 0.32, 0.04), fract(hh * 7.0)) * (0.75 + 0.4 * smoothstep(0.48, 0.0, length(f - vec2(-0.1, 0.12))));
          crop = mix(bam * 0.8, gold, kern);
          crop = mix(mix(bam, vec3(0.66, 0.4, 0.06) * lump, dc * 0.9), crop, pk);
        } else {
          // beans, small and many: red, black or soy
          vec2 q = p / 0.008 + vec2(0.5 * step(0.5, fract(floor(p.y / 0.008) * 0.5)), 0.0);
          vec2 f = fract(q) - 0.5;
          float hh = lrHash12(floor(q) + vVar.w * 3.0);
          float bean = smoothstep(0.5, 0.32, length(f * vec2(1.0, 1.3))) * step(hh, dc * 1.15);
          pk = 1.0 - smoothstep(0.004, 0.01, fpx);
          float bt = fract(t * 7.3);
          vec3 bc = bt < 0.45 ? vec3(0.2, 0.035, 0.03) : (bt < 0.7 ? vec3(0.045, 0.04, 0.045) : vec3(0.6, 0.42, 0.11));
          crop = mix(bam * 0.62, bc * (0.6 + 0.6 * smoothstep(0.5, 0.0, length(f - vec2(-0.12, 0.12)))), bean);
          crop = mix(mix(bam, bc * 0.9 * lump, dc * 0.9), crop, pk);
        }
        col = mix(rimC, crop, floorK);
        // the inside of the rim is in its own shade
        col *= mix(1.0, 0.7, smoothstep(0.5, 0.62, v) * (1.0 - floorK));
        seR = 0.85;
      } else {
        float rb = smoothstep(0.35, 0.5, abs(fract(u * 36.0) - 0.5));
        col = vec3(0.5, 0.42, 0.22) * (0.85 + 0.15 * rb);
        col = mix(col, vec3(0.2, 0.13, 0.07), smoothstep(0.2, 0.26, v) * smoothstep(0.46, 0.4, v));
        seR = 0.85;
      }
      diffuseColor.rgb = col;
    }`,
    normal: 'roughnessFactor = seR;',
    light: SEASON_LIGHT,
  }, {
    fragHead: 'float seR = 0.6, seGlow = 0.0; varying vec3 vSeP;',
    // chillies and persimmons strung one above another; the azalea a ragged bush
    vertexHead: /* glsl */ `
    varying vec3 vSeP;
    // the jar's ten profile rings laid out again: a lantern, or a shallow round tray with a rim
    vec2 seProf(float k, float i) {
      // a sauce duck, hung by its long neck
      if (k < 5.5) return i < 0.5 ? vec2(0.0, -0.5) : i < 1.5 ? vec2(0.3, -0.47) : i < 2.5 ? vec2(0.45, -0.35) : i < 3.5 ? vec2(0.5, -0.15)
        : i < 4.5 ? vec2(0.46, 0.05) : i < 5.5 ? vec2(0.32, 0.18) : i < 6.5 ? vec2(0.13, 0.27) : i < 7.5 ? vec2(0.08, 0.4) : i < 8.5 ? vec2(0.1, 0.5) : vec2(0.0, 0.5);
      if (k < 6.5) return i < 0.5 ? vec2(0.0, -0.5) : i < 1.5 ? vec2(0.27, -0.5) : i < 2.5 ? vec2(0.3, -0.45) : i < 3.5 ? vec2(0.44, -0.3)
        : i < 4.5 ? vec2(0.5, -0.1) : i < 5.5 ? vec2(0.5, 0.1) : i < 6.5 ? vec2(0.44, 0.3) : i < 7.5 ? vec2(0.3, 0.45) : i < 8.5 ? vec2(0.27, 0.5) : vec2(0.0, 0.5);
      return i < 0.5 ? vec2(0.0, -0.5) : i < 1.5 ? vec2(0.46, -0.5) : i < 2.5 ? vec2(0.5, -0.38) : i < 3.5 ? vec2(0.5, 0.3)
        : i < 4.5 ? vec2(0.5, 0.5) : i < 5.5 ? vec2(0.46, 0.5) : i < 6.5 ? vec2(0.45, 0.05) : i < 7.5 ? vec2(0.3, 0.0) : i < 8.5 ? vec2(0.12, 0.0) : vec2(0.0, 0.0);
    }`,
    beginNormal: /* glsl */ `
    float seK = floor(mod(aVar.x, 16.0));
    if (seK > 4.5) {
      float ti = floor(uv.y * 9.0 + 0.5);
      vec2 tp = seProf(seK, ti);
      float rl = length(position.xz);
      vec2 dxz = rl > 1e-4 ? position.xz / rl : vec2(0.0);
      if (seK < 6.5) objectNormal = normalize(vec3(dxz.x, tp.y * 1.6 + (rl > 1e-4 ? 0.0 : sign(tp.y)), dxz.y));
      else objectNormal = ti > 4.5 || ti < 0.5 ? vec3(0.0, ti < 0.5 ? -1.0 : 1.0, 0.0) : vec3(dxz.x, 0.0, dxz.y);
    }`,
    vertexPre: /* glsl */ `
    if (floor(mod(aVar.x, 16.0)) > 4.5) {
      vec2 tp = seProf(floor(mod(aVar.x, 16.0)), floor(uv.y * 9.0 + 0.5));
      float rl = length(position.xz);
      transformed = vec3(rl > 1e-4 ? position.xz / rl * tp.x : vec2(0.0), tp.y).xzy;
    }
    vSeP = transformed;
    #ifdef USE_INSTANCING
      vSeP *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    #endif` + SEASON_VERT('sKind > 1.5 && sKind < 6.5', 'false', 'sKind > 6.5 && sKind < 7.5') + /* glsl */ `
    if ((sKind > 1.5 && sKind < 2.5) || (sKind > 3.5 && sKind < 4.5) || (sKind > 8.5 && aVar.z > 0.5)) {
      float nb = max(floor(sSc.y / (sKind < 3.0 ? 0.055 : 0.075)), 2.0);
      transformed.xz *= mix(0.3, 1.0, pow(abs(sin((position.y + 0.5) * nb * 3.14159)), 0.6));
    } else if (sKind > 0.5 && sKind < 1.5) {
      transformed.xz *= 0.8 + 0.4 * lrNoise(position.xz * 5.0 + position.y * 4.0 + aVar.w * 9.0);
      transformed.y *= 0.85 + 0.3 * lrNoise(position.xz * 4.0 + aVar.w * 3.0);
    }`,
    snow: 0, wet: 0.6,
  });
  return { sbox, sround };
}
