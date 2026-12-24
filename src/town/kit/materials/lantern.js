// The lanterns: silk or paper over ribs, lit from within.
import { LANTERN_NEAR } from '../state.js';
import { LRIBS } from '../shapes.js';
import { lanternAtlas } from '../signs.js';
import { surface } from './surface.js';

export function makeLantern() {
  // silk lanterns: red silk on bamboo ribs between gilt (or black lacquered) caps, a band of gold thread under each
  // cap, a character on two sides of some, a tassel under. A candle stands inside a little under the middle: by its
  // light the silk glows hottest where the eye looks through it at the flame, wherever the eye is, and falls off to deep
  // red toward the caps; the ribs, the ink and the braid stand dark against it. Lighting up, the flame shows first and
  // the silk fills after it.
  // Each sways on its hook in the wind, its tassel a beat behind. vVar.x = character (0 none, 1-8 the flag cells
  // 酒茶米布當藥麵油, 9-16 the cells 福沈周陳王顧吉張), vVar.y = lit share, vVar.z = caps (0 gilt, 1 black lacquer) + 2 x gilt
  // ink + fade of the silk (fract), vVar.w = random
  const lanternHooks = {
    map: /* glsl */ `
    {
      float part = vLPart.x;
      float sty = floor(vVar.z), fade = fract(vVar.z);
      bool black = mod(sty, 2.0) > 0.5, goldInk = sty > 1.5;
      vec3 col;
      lnR = 0.6;
      if (part < 0.5) {
        float th = atan(vLP.x, vLP.z), ay = abs(vLP.y);
        float rf = th * ${LRIBS}.0 / 6.2832, f = fract(rf), dr = min(f, 1.0 - f);
        float gore = floor(rf);
        float fw = fwidth(vLP.y) + 1e-4, px = clamp(fwidth(vLP.x) + fwidth(vLP.z), 1e-4, 0.1) * ${(LRIBS / 6.2832).toFixed(3)} * 2.0;
        // a rib shows through as a dark line; over it the two gores' edges are glued, a hand-width strip of doubled silk
        lnRib = (1.0 - smoothstep(0.022, 0.05 + px, dr)) / (1.0 + px * 5.0);
        lnSeam = (1.0 - smoothstep(0.1, 0.13 + px, dr)) / (1.0 + px * 3.0);
        // the silk: deep madder red, each gore from its own length of cloth, bleached toward orange on its shoulders,
        // dust and rain marks running down from the upper cap
        float gh = lrHash12(vec2(gore, vVar.w * 91.0));
        col = mix(vec3(0.29, 0.013, 0.01), vec3(0.42, 0.07, 0.028), clamp(fade * 0.75 + 0.3 * smoothstep(0.0, 0.38, vLP.y) * fade + 0.08 * (gh - 0.5), 0.0, 1.0));
        col *= 0.9 + 0.2 * gh;
        float run = lrNoise(vec2(th * 6.0 + vVar.w * 31.0, vLP.y * 1.5)) * 0.6 + lrNoise(vec2(th * 19.0, vLP.y * 3.0 + vVar.w * 7.0)) * 0.4;
        col *= 1.0 - 0.3 * smoothstep(0.45, 0.8, run) * smoothstep(-0.25, 0.4, vLP.y);
        // slubs in the weave along and across
        float wv = lrNoise(vec2(th * 55.0, vLP.y * 520.0) + vVar.w * 17.0) * 0.55 + lrNoise(vec2(th * 210.0, vLP.y * 46.0)) * 0.45;
        lnWv = wv;
        col *= 0.88 + 0.24 * wv;
        // the band of gold thread: a key fret between two cords
        float bt = (ay - 0.312) / 0.052;
        if (bt > 0.0 && bt < 1.0) {
          float cords = smoothstep(0.12, 0.08, min(bt, 1.0 - bt));
          vec2 q = vec2(fract(th * 36.0 / 6.2832) * 7.0, clamp((bt - 0.16) / 0.68, 0.0, 0.999) * 5.0);
          vec2 c = floor(q);
          // a square spiral on a 7 x 5 grid, one stroke wide
          float k = (c.y < 0.5 || c.y > 3.5) ? 1.0 : (c.x < 0.5 ? 1.0 : (c.x > 4.5 && c.x < 5.5 && c.y > 0.5 ? 1.0 : (c.y > 1.5 && c.y < 2.5 && c.x > 1.5 && c.x < 5.5 ? 1.0 : 0.0)));
          if (c.x > 5.5) k = c.y < 0.5 ? 1.0 : 0.0;
          float fz = 1.0 - smoothstep(0.1, 0.4, fw / 0.0075);
          lnBr = max(cords, mix(0.6, k, fz));
          col = mix(col, vec3(0.5, 0.33, 0.1) * (0.75 + 0.5 * wv), lnBr);
          lnMet = lnBr * 0.55; lnR = mix(lnR, 0.42, lnBr);
        }
        col = mix(col, col * 0.62, lnRib * (1.0 - lnBr));
        col *= 1.0 - 0.12 * lnSeam * (1.0 - lnRib);
        // where the silk gathers in under the caps
        col *= mix(0.62, 1.0, smoothstep(0.4, 0.365, ay));
        if (vVar.x > 0.5) {
          // the character on the side facing out and on the back, brushed or leafed over the gores
          float ci = vVar.x - 1.0;
          float tf = abs(th) > 1.5708 ? th - sign(th) * 3.14159 : th;
          vec2 cu = vec2(tf / 1.3 + 0.5, vLP.y / 0.56 + 0.5);
          if (cu.x > 0.0 && cu.x < 1.0 && cu.y > 0.0 && cu.y < 1.0) {
            vec2 cell = vec2(mod(ci, 4.0), floor(ci * 0.25 + 0.001));
            vec2 du = vec2(1.0 / 1.3, 1.0 / 0.56);
            vec2 gx = vec2(dFdx(vLP.x) * 2.0 * du.x, dFdx(vLP.y) * du.y) * 0.25, gy = vec2(dFdy(vLP.x) * 2.0 * du.x, dFdy(vLP.y) * du.y) * 0.25;
            float s = textureGrad(tLantern, vec2((cell.x + cu.x) * 0.25, 1.0 - (cell.y + 1.0 - cu.y) * 0.25), gx, gy).r;
            lnInk = smoothstep(0.35, 0.65, s);
            // leaf rubbed through on the ribs and flaked at its edges
            if (goldInk) lnInk *= 1.0 - 0.7 * smoothstep(0.66, 0.8, lrNoise(vec2(th * 60.0, vLP.y * 150.0) + vVar.w * 9.0) * 0.75 + lnRib * 0.35);
            col = mix(col, goldInk ? vec3(0.56, 0.38, 0.12) * (0.8 + 0.4 * wv) : vec3(0.018, 0.014, 0.012), lnInk);
            if (goldInk) { lnMet = max(lnMet, lnInk * 0.6); lnR = mix(lnR, 0.42, lnInk); }
          }
        }
      } else if (part < 1.5 || (part > 2.5 && part < 4.5)) {
        // turned wood: leafed with gold over red bole, or black lacquer with a gilt lip, rubbed on the arrises
        float n1 = lrNoise(vLP.xz * 60.0 + vLP.y * 30.0), n2 = lrNoise(vec2(atan(vLP.x, vLP.z) * 14.0, vLP.y * 160.0) + vVar.w * 13.0);
        vec3 gold = mix(vec3(0.5, 0.34, 0.11), vec3(0.62, 0.45, 0.17), n1);
        float bole = smoothstep(0.62, 0.76, n2 * 0.6 + n1 * 0.4);
        gold = mix(gold, vec3(0.2, 0.035, 0.02), bole * 0.7);
        bool lip = abs(vLP.y) > 0.378 && abs(vLP.y) < 0.413;
        bool lac = black && part < 1.5 && !lip;
        col = lac ? mix(vec3(0.016, 0.012, 0.011), vec3(0.07, 0.03, 0.02), bole * 0.6) : gold;
        lnMet = lac ? 0.0 : 0.8 * (1.0 - bole);
        lnR = lac ? 0.24 + 0.14 * n1 : mix(0.34, 0.6, bole) + 0.08 * n2;
        // dust on what faces up, the turning's grooves darker
        float upF = smoothstep(0.5, 0.95, inverseTransformDirection(vNormal, viewMatrix).y);
        col = mix(col, vec3(0.17, 0.15, 0.12), upF * 0.35); lnR = mix(lnR, 0.9, upF * 0.5); lnMet *= 1.0 - 0.5 * upF;
      } else {
        // silk cords: the tassel red (gilt on a lacquered lantern), the fringe gilt
        float u = vUv.x, y = vLPart.y;
        #ifdef NEAR_SET
          float st = 0.62 + 0.6 * u;
          st *= 0.85 + 0.3 * smoothstep(0.2, 0.8, abs(fract(vLP.y * 85.0 + u * 7.0) - 0.5) * 2.0);
        #else
          float st = 0.8 + 0.35 * lrNoise(vec2(u * 90.0, y * 3.0 + vVar.w * 5.0));
        #endif
        col = ((black || part > 4.5) ? vec3(0.5, 0.33, 0.1) : vec3(0.4, 0.03, 0.02)) * st;
        // deep between the cords it is dark, the head is bound with a darker thread
        col *= mix(0.6, 1.0, smoothstep(0.0, 0.25, y));
        lnR = 0.62;
      }
      diffuseColor.rgb = col;
    }`,
    normal: /* glsl */ `
    roughnessFactor = lnR;
    metalnessFactor = lnMet;
    #ifdef NEAR_SET
    if (vLPart.x < 0.5) {
      // the gores lie hollow between the ribs and turn over them; the weave breaks the sheen
      float th = atan(vLP.x, vLP.z), f = fract(th * ${LRIBS}.0 / 6.2832);
      vec3 nW = inverseTransformDirection(normal, viewMatrix);
      vec3 tW = normalize(cross(vec3(0.0, 1.0, 0.0), nW));
      nW = normalize(nW + tW * (0.3 * cos(f * 3.14159) * (abs(f - 0.5) > 0.47 ? 0.0 : 1.0) + (lnWv - 0.5) * 0.16));
      normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
    }
    #endif`,
    light: /* glsl */ `
    {
      float on = uLampOn * vVar.y;
      float part = vLPart.x;
      if (part < 0.5 && uSunDir.y > 0.02) {
        // by day the sun through the silk: the far side lit from without fills the inside with a red light
        float back = max(dot(normalize(vLrWP - vLF + vec3(0.0, 1e-3, 0.0)), -uSunDir), 0.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * (0.035 * lrShadow + 0.03 * back) * (1.0 - lnInk) * (1.0 - lnRib * 0.6);
      }
      if (on > 0.001) {
        if (part < 0.5) {
          vec3 toF = vLF - vLrWP;
          float R = 0.5 * vScale.x, d2 = dot(toF, toF);
          vec3 eye = normalize(vLrWP - cameraPosition);
          float fl = 1.0 + 0.05 * sin(uTime * 7.3 + vVar.w * 30.0) + 0.04 * sin(uTime * 11.9 + vVar.w * 70.0) * sin(uTime * 2.3 + vVar.w * 9.0);
          // what the flame lays on the silk here, and how near the line of sight passes to the flame
          float irr = R * R / d2 * max(dot(lrNW, -toF), 0.0) / sqrt(d2);
          vec3 off = toF - eye * dot(toF, eye);
          off.y *= 0.8;
          float h = length(off) / R;
          float catching = smoothstep(0.0, 0.35, on), body = on * on;
          float core = exp(-h * h * 9.0), halo = exp(-h * h * 2.6);
          float block = (1.0 - 0.62 * lnRib) * (1.0 - 0.22 * lnSeam) * (1.0 - 0.96 * lnInk) * (1.0 - 0.8 * lnBr);
          block *= smoothstep(0.402, 0.34, abs(vLP.y)) * 0.85 + 0.15;
          vec3 g = vec3(0.42, 0.014, 0.005) * irr * 0.6 * body;
          g += vec3(0.95, 0.125, 0.025) * halo * 0.55 * mix(catching * 0.35, 1.0, body);
          g += vec3(1.0, 0.42, 0.12) * core * 1.5 * catching;
          reflectedLight.indirectDiffuse += g * block * fl * (0.84 + 0.32 * lnWv) * 1.25;
        } else if (part > 1.5 && part < 2.5) {
          // the tassel's head catches the light falling out of the open foot
          reflectedLight.indirectDiffuse += diffuseColor.rgb * on * 0.45 * smoothstep(0.35, 0.0, vLPart.y);
        } else if (part > 4.5) {
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.5, 0.2) * on * 0.9;
        } else if (part < 1.5) {
          // the caps' inner lips, lit from the silk
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.5, 0.25) * on * 0.9 * smoothstep(0.43, 0.38, abs(vLP.y));
        }
      }
    }`,
  };
  const lanternOpts = {
    snow: 0,
    uniforms: { tLantern: { value: lanternAtlas() } },
    fragHead: 'uniform sampler2D tLantern; varying vec2 vLPart; varying vec3 vLP, vLF; float lnR = 0.6, lnMet = 0.0, lnRib = 0.0, lnSeam = 0.0, lnInk = 0.0, lnBr = 0.0, lnWv = 0.5;',
    vertexHead: 'attribute vec2 aPart; varying vec2 vLPart; varying vec3 vLP, vLF;',
    // a pendulum on its hook (y 0.62): swung along the wind and a little across it, leaning downwind in a gust; the
    // tassel swings again about its head, a beat behind. Worked in metres, so a tall lantern swings as one body
    vertexPre: /* glsl */ `
    vLPart = aPart;
    vLP = position;
    #ifdef USE_INSTANCING
    {
      vec3 c0 = instanceMatrix[0].xyz, c1 = instanceMatrix[1].xyz, c2 = instanceMatrix[2].xyz;
      vec3 lS = vec3(length(c0), length(c1), length(c2));
      vec3 wpos = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      vec2 wd2 = normalize(uWind.xy + vec2(1e-4, 0.0));
      vec3 wW = vec3(wd2.x, 0.0, wd2.y);
      vec3 wO = normalize(vec3(dot(c0 / lS.x, wW), 0.0, dot(c2 / lS.z, wW)) + vec3(1e-4, 0.0, 0.0));
      float ph = aVar.w * 6.2832;
      float gust = uWind.z * (0.5 + 0.5 * lrNoise(wpos.xz * 0.05 + uTime * 0.21));
      float a = (0.03 + 0.07 * gust) * sin(uTime * 1.6 + ph) + 0.08 * gust;
      float b = (0.015 + 0.03 * gust) * sin(uTime * 2.1 + ph * 1.7);
      vec3 piv = vec3(0.0, 0.62 * lS.y, 0.0);
      vec3 q = transformed * lS - piv;
      if (aPart.x > 1.5 && aPart.x < 2.5) {
        vec3 tp = vec3(0.0, -0.64 * lS.y, 0.0) - piv;
        vec3 tq = q - tp;
        float a2 = (0.05 + 0.1 * gust) * sin(uTime * 2.4 + ph + 1.3);
        tq += a2 * vec3(wO.x, 0.0, wO.z) * -tq.y;
        q = tp + tq;
      }
      // small turns: the displacement of each point is the angle times its depth below the hook
      q += (a * vec3(wO.x, 0.0, wO.z) + b * vec3(-wO.z, 0.0, wO.x)) * -q.y;
      q.y += 0.5 * (a * a + b * b) * q.y;
      transformed = (q + piv) / lS;
      // where its candle's flame is
      vec3 fq = vec3(0.0, -0.1 * lS.y, 0.0) - piv;
      fq += (a * vec3(wO.x, 0.0, wO.z) + b * vec3(-wO.z, 0.0, wO.x)) * -fq.y;
      vLF = (modelMatrix * instanceMatrix * vec4((fq + piv) / lS, 1.0)).xyz;
    }
    #else
      vLF = (modelMatrix * vec4(0.0, -0.1, 0.0, 1.0)).xyz;
    #endif
    `,
  };
  const lantern = surface('lantern', { roughness: 0.55 }, lanternHooks, { ...lanternOpts, nearR: LANTERN_NEAR });
  const lanternNear = surface('lanternNear', { roughness: 0.55 }, lanternHooks, { ...lanternOpts, nearR: LANTERN_NEAR, nearSet: true });
  return { lantern, lanternNear };
}
