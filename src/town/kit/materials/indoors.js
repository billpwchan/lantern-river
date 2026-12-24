// What is seen through an open door: furniture and crockery.
import { IN_FAR } from '../state.js';
import { surface } from './surface.js';

export function makeIndoors(tex) {
  const T = (id) => tex[id];
  // interiors seen through open fronts. vVar.x = kind + share of daylight reaching it (fract: 1 at the opening, 0 at
  // the back), vVar.y = how near the room's lamp it stands (0..1), vVar.z = tone, vVar.w = random. Never in the mirror
  // nor the shadow map. What stands in a room (kinds below 5) shrinks away beyond IN_FAR from the eye; the room's shell
  // and its lamp stay, so an open front never becomes a hole through the house.
  const IN_VERT = /* glsl */ `
  #ifdef USE_INSTANCING
    if (aVar.x < 5.0) transformed *= smoothstep(${IN_FAR.toFixed(1)}, ${(IN_FAR - 5).toFixed(1)}, distance(cameraPosition, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz));
    // aVar.y from 2 up: where the room's lamp hangs from this part's centre, in the part's own turn, seven bits an axis
    // over 8 m, and two bits of how much stands between them
    vInL = vec4(0.0); vInO = 0.0;
    if (aVar.y > 1.5) {
      float q = floor(aVar.y - 1.5);
      vec3 o = vec3(mod(q, 128.0), mod(floor(q / 128.0), 128.0), mod(floor(q / 16384.0), 128.0)) / 16.0 - 4.0;
      vInO = floor(q / 2097152.0) / 3.0;
      mat3 r = mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));
      vInL = vec4((modelMatrix * vec4(instanceMatrix[3].xyz + r * o, 1.0)).xyz, 1.0);
    }
  #endif
  `;
  const IN_HEAD = 'varying vec4 vInL; varying float vInO;';
  // indoors the sky reaches in only through the front: a low, cool ambient, less of it toward the back; the room's
  // lamp comes on with the town's lanterns, warm and from above, brightest on what stands nearest it
  const IN_LIGHT = /* glsl */ `
    float inDay = fract(vVar.x);
    reflectedLight.indirectDiffuse *= mix(vec3(0.4, 0.43, 0.5), vec3(0.75, 0.78, 0.86), inDay);
    reflectedLight.indirectSpecular *= 0.05 + 0.3 * inDay;
    // the street's lanterns shine in at the front only: the wall and the eave keep them off the rest
    reflectedLight.directDiffuse *= vInL.w > 0.5 ? mix(0.08, 0.5, inDay * inDay) : 0.6;
    reflectedLight.directSpecular *= vInL.w > 0.5 ? 0.25 : 1.0;
    // what the sunlit street outside throws back in through the front
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunCol * (0.35 * RECIPROCAL_PI * max(uTrueSun.y, 0.0) * (1.0 - uNight) * (0.12 + 0.4 * inDay));
    float inFl = uLampOn * (0.93 + 0.07 * sin(uTime * 2.7 + vVar.w * 31.0));
    vec3 inN = normalize(lrNW + vec3(0.0, inBend, 0.0));
    if (vInL.w > 0.5) {
      // the room's own lamp, a paper globe: light falls off across the room, faces turned to it are bright and the
      // others lie in what the boards give back, less of it low down and in the corners
      vec3 iL = vInL.xyz - vLrWP;
      float id2 = dot(iL, iL), iE = 1.0 / (id2 + 0.12);
      iL *= inversesqrt(id2);
      float inl = dot(inN, iL), open = 1.0 - 0.85 * vInO;
      vec3 warm = vec3(1.0, 0.67, 0.39) * inFl;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * warm * inAo * (iE * max(inl * 0.88 + 0.12, 0.0) * open * 3.3 + 0.15 + 0.07 * inN.y);
      vec3 iV = normalize(cameraPosition - vLrWP), iH = normalize(iL + iV);
      float ia = inR * inR, ih = max(dot(inN, iH), 0.0), idn = ih * ih * (ia * ia - 1.0) + 1.0;
      reflectedLight.directSpecular += warm * iE * open * max(inl, 0.0) * min(ia * ia / (3.14159 * idn * idn), 30.0) * (0.04 + 0.5 * pow(1.0 - max(dot(iV, iH), 0.0), 5.0)) * 1.1;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * warm * inGlow * 3.0;
    } else {
      float inLamp = inFl * vVar.y;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.6, 0.3) * inLamp * (0.4 + 0.6 * max(lrNW.y, 0.0) + 0.25 * inGlow) * 3.4;
    }
    reflectedLight.indirectDiffuse *= mix(1.0, inAo, 0.6);
  `;
  // furniture and fittings, boxes: 0 dark oiled furniture, 1 a wall of small drawers (百子柜, its fronts on +z),
  // 2 a hanging scroll (+z; tone > 0.5: a red couplet), 3 a bolt of cloth, 4 a stove (its fire mouth on +z),
  // 5 the room's board walls and ceiling, 6 its floor of square bricks
  const furn = surface('furn', { roughness: 0.7 }, {
    map: /* glsl */ `
    {
      float k = floor(vVar.x), t = vVar.z;
      vec3 P = vBoxP, N = vBoxN, S = vScale, n = abs(N);
      int ax = (S.x >= S.y && S.x >= S.z) ? 0 : (S.y >= S.z ? 1 : 2);
      float g = ax == 0 ? P.x : (ax == 1 ? P.y : P.z);
      float c = n.x > 0.5 ? (ax == 1 ? P.z : P.y) : (n.y > 0.5 ? (ax == 0 ? P.z : P.x) : (ax == 0 ? P.y : P.x));
      float lum = dot(texture2D(tWoodC, vec2(c * 0.9, g * 0.16) + vVar.w * vec2(3.7, 1.9)).rgb, vec3(0.333));
      vec3 col = mix(vec3(0.1, 0.05, 0.03), vec3(0.22, 0.11, 0.06), t) * (0.55 + 0.9 * lum);
      float edge = boxEdge(P, S);
      col = mix(col * 1.45, col, smoothstep(0.0, 0.01, edge));
      inR = 0.42 + 0.3 * (1.0 - lum);
      if (n.y < 0.5 && S.y > 0.3) inAo = 0.55 + 0.45 * smoothstep(-0.5, 0.1, P.y / S.y);
      if (k > 0.5 && k < 1.5 && N.z > 0.5) {
        vec2 q = P.xy + 0.5 * S.xy;
        vec2 cs = vec2(S.x / max(floor(S.x / 0.21), 1.0), S.y / max(floor(S.y / 0.17), 1.0));
        vec2 f = mod(q, cs), e = min(f, cs - f);
        float gap = 1.0 - smoothstep(0.005, 0.009, min(e.x, e.y));
        float pull = 1.0 - smoothstep(0.009, 0.014, length(f - cs * vec2(0.5, 0.4)));
        float label = step(abs(f.x - cs.x * 0.5), cs.x * 0.2) * step(abs(f.y - cs.y * 0.72), cs.y * 0.12);
        col = mix(col, vec3(0.5, 0.45, 0.34) * (0.75 + 0.35 * lrHash12(floor(q / cs) + vVar.w * 7.0)), label * 0.9);
        col = mix(col, vec3(0.34, 0.24, 0.08), pull);
        col *= 1.0 - 0.8 * gap;
      } else if (k > 1.5 && k < 2.5 && N.z > 0.5) {
        vec2 q = P.xy / S.xy + 0.5;
        bool red = t > 0.5;
        float frame = max(max(step(q.x, 0.07), step(0.93, q.x)), max(step(q.y, 0.09), step(0.89, q.y)));
        vec3 paper = red ? vec3(0.42, 0.05, 0.035) : vec3(0.62, 0.58, 0.48) * (0.9 + 0.1 * lrNoise(q * 9.0));
        float ink;
        if (red) {
          float row = fract(q.y * 7.0);
          ink = step(abs(q.x - 0.5), 0.26) * step(0.14, row) * step(row, 0.86) * step(0.42, lrNoise(q * vec2(16.0, 52.0) + vVar.w * 5.0));
        } else {
          float h = 0.4 + 0.22 * lrNoise(vec2(q.x * 3.0 + vVar.w * 10.0, 1.0)) + 0.08 * lrNoise(vec2(q.x * 11.0, 4.0));
          float h2 = 0.28 + 0.12 * lrNoise(vec2(q.x * 5.0 + vVar.w * 3.0, 7.0));
          ink = smoothstep(0.015, 0.0, q.y - h) * (0.35 + 0.4 * lrNoise(q * vec2(10.0, 24.0))) * step(0.2, q.y);
          ink = max(ink, smoothstep(0.01, 0.0, q.y - h2) * 0.75 * step(0.15, q.y));
        }
        col = frame > 0.5 ? (red ? vec3(0.08, 0.05, 0.03) : vec3(0.28, 0.25, 0.2)) : mix(paper, vec3(0.06, 0.06, 0.06), ink);
        inR = 0.9;
      } else if (k > 2.5 && k < 3.5) {
        // a bolt, folded back and forth: its folds in soft lines along the front, the ends of the folds at the sides,
        // rounded over the top edge; vegetable dyes, mostly indigo and undyed, some with a small white print, a paper
        // band round a few
        float h = fract(t * 7.31 + vVar.w * 0.37), h2 = fract(h * 17.3 + t * 3.1);
        vec3 dye = h < 0.2 ? vec3(0.022, 0.036, 0.085) : h < 0.36 ? vec3(0.05, 0.085, 0.16) : h < 0.46 ? vec3(0.13, 0.18, 0.23) : h < 0.66 ? vec3(0.3, 0.27, 0.215)
          : h < 0.75 ? vec3(0.17, 0.1, 0.055) : h < 0.82 ? vec3(0.17, 0.035, 0.027) : h < 0.88 ? vec3(0.11, 0.04, 0.065) : h < 0.94 ? vec3(0.1, 0.105, 0.05) : vec3(0.2, 0.135, 0.055);
        vec2 q = P.xy / S.xy;
        float wav = P.y + 0.0035 * (lrNoise(vec2(P.x * 14.0, vVar.w * 31.0)) - 0.5) - 0.012 * q.x * q.x * (h2 - 0.5);
        float fw = fwidth(wav / 0.0105), fold = abs(fract(wav / 0.0105) - 0.5) * 2.0;
        float weave = 0.94 + 0.12 * lrNoise(vec2(P.x * 420.0, (n.y > 0.5 ? P.z : P.y) * 420.0));
        col = dye * weave;
        if (n.y < 0.5) {
          col *= mix(0.72, mix(0.42, 1.0, smoothstep(0.05, 0.5, 1.0 - fold)), smoothstep(1.4, 0.4, fw));
          inBend = 1.5 * smoothstep(0.12, 0.5, q.y) - 0.9 * smoothstep(-0.1, -0.5, q.y);
          inAo = 0.45 + 0.55 * smoothstep(-0.5, -0.2, q.y);
        }
        if (h < 0.36 && h2 > 0.45) {
          vec2 c = vec2(P.x, n.y > 0.5 ? P.z : P.y) / 0.034;
          c.x += mod(floor(c.y), 2.0) * 0.5;
          vec2 f = fract(c) - 0.5;
          col = mix(col, vec3(0.42, 0.42, 0.4), smoothstep(0.27, 0.2, length(f) + 0.09 * sin(atan(f.y, f.x) * 4.0)) * (n.y > 0.5 ? 1.0 : 0.6));
        }
        if (h2 < 0.22) col = mix(col, vec3(0.45, 0.4, 0.3), step(abs(P.x - 0.02), 0.022));
        inR = 0.95;
      } else if (k > 3.5 && k < 4.5) {
        // lime over brick, smoked dark from the fire upward
        vec3 lime = vec3(0.27, 0.25, 0.23) * (0.75 + 0.35 * lrNoise(P.xy * 7.0 + P.z * 3.0));
        col = lime * (1.0 - 0.7 * smoothstep(-0.3, 0.5, P.y / S.y)) * (n.y > 0.5 ? 0.3 : 1.0);
        if (N.z > 0.5 && S.y < 1.2) {
          // the fire mouth: an arch turned in brick, sooted above; through it a bed of embers on the floor, billets lying
          // on them, and tongues of flame a hand's breadth in, each found along the line of sight
          vec2 m = vec2(P.x, P.y + 0.06);
          float arch = m.y > 0.0 ? length(m) - 0.15 : max(abs(m.x) - 0.15, -0.13 - m.y);
          float ringA = m.y > 0.0 ? atan(m.x, m.y) * 0.18 / 0.055 : m.y / 0.055;
          float bj = smoothstep(0.0, 0.1, abs(fract(ringA) - 0.5) - 0.38);
          vec3 brick = mix(vec3(0.13, 0.085, 0.07), vec3(0.075, 0.075, 0.08), lrHash12(vec2(floor(ringA), 4.0))) * (1.0 - 0.6 * bj) * (0.7 + 0.5 * lrNoise(P.xy * 90.0));
          col = mix(col, brick, step(arch, 0.055) * step(-0.19, P.y));
          col *= mix(0.25, 1.0, smoothstep(0.0, 0.3, length(vec2(m.x * 1.5, min(m.y - 0.15, 0.0) + max(m.y - 0.15, 0.0) * 0.55))));
          if (arch < 0.0) {
            vec3 vd = normalize(vLrWP - cameraPosition), zW = normalize(cross(vWT, vWB));
            float dn = max(-dot(vd, zW), 0.12);
            vec2 sl = vec2(dot(vd, vWT), dot(vd, vWB)) / dn;
            vec2 q = P.xy + sl * 0.13;
            float tf = uTime * 1.6 + vVar.w * 20.0;
            float tong = lrNoise(vec2(q.x * 17.0, tf)) * 0.65 + lrNoise(vec2(q.x * 41.0 + 7.0, tf * 1.9)) * 0.35;
            float fh = 0.04 + 0.2 * tong * smoothstep(0.17, 0.05, abs(q.x)), fy = q.y + 0.19;
            float flame = smoothstep(fh, fh * 0.35, fy) * smoothstep(0.17, 0.12, abs(q.x)) * smoothstep(0.0, 0.035, fy) * (0.55 + 0.45 * lrNoise(vec2(q.x * 26.0, q.y * 13.0 - tf * 2.6)));
            float ember = 0.0;
            if (sl.y < -0.01) {
              float d = (P.y + 0.19) / -sl.y;
              vec2 e = vec2(P.x + sl.x * d, d);
              float cr = lrNoise(e * 55.0), lg = smoothstep(0.012, 0.022, abs(fract(e.x / 0.09 + e.y * 1.2) - 0.5) * 0.09);
              ember = step(d, 0.45) * pow(cr, 2.0) * mix(0.15, 1.3, lg) * (0.75 + 0.25 * lrNoise(e * 9.0 + tf * 0.4)) * smoothstep(0.02, 0.09, d);
            }
            col = vec3(0.012, 0.009, 0.008);
            inGlow = max(flame * 1.7, ember * 0.9) + 0.008;
          }
        }
        inR = 0.9;
      } else if (k > 4.5 && k < 5.5) {
        float bd = abs(fract((n.x > 0.5 ? P.z : P.x) / 0.23 + vVar.w) - 0.5);
        col = mix(vec3(0.05, 0.035, 0.024), vec3(0.11, 0.075, 0.05), t) * (0.6 + 0.8 * lum) * (0.7 + 0.3 * smoothstep(0.0, 0.05, bd));
        inR = 0.8;
        // dimmer along the floor, under the ceiling and in the corners
        float up = P.y / S.y + 0.5, side = n.x > 0.5 ? S.z * 0.5 - abs(P.z) : S.x * 0.5 - abs(P.x);
        if (n.y < 0.5) inAo = (0.55 + 0.45 * smoothstep(0.0, 0.16, up)) * (0.7 + 0.3 * smoothstep(1.0, 0.86, up)) * (0.6 + 0.4 * smoothstep(0.0, 0.4, side));
      } else if (k > 5.5) {
        vec2 q = P.xz / 0.42;
        vec2 f = abs(fract(q) - 0.5);
        col = vec3(0.12, 0.12, 0.115) * (0.75 + 0.35 * lrHash12(floor(q) + vVar.w * 3.0)) * (0.55 + 0.45 * (1.0 - smoothstep(0.46, 0.49, max(f.x, f.y))));
        inR = 0.5;
        // dim along the walls; a teahouse's tables (tone from 1 up: how many, evenly along the front) stand in their own shade
        inAo = (0.4 + 0.6 * smoothstep(0.0, 0.55, P.z + S.z * 0.5)) * (0.5 + 0.5 * smoothstep(0.0, 0.4, S.x * 0.5 - abs(P.x)));
        if (t > 0.99) {
          float c = S.x / floor(t + 0.5), tx = abs(mod(P.x + S.x * 0.5, c) - c * 0.5), tz = abs(P.z - S.z * 0.5 + 1.1);
          inAo *= mix(0.22, 1.0, smoothstep(0.28, 0.62, max(tx * 0.72, tz)));
        }
      }
      diffuseColor.rgb = col;
    }`,
    normal: 'roughnessFactor = inR;',
    light: /* glsl */ `
    {
      ${IN_LIGHT}
      reflectedLight.indirectDiffuse += mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.52, 0.16), smoothstep(0.35, 1.2, inGlow)) * inGlow * (0.6 + 1.6 * uLampOn);
    }`,
  }, { uniforms: { tWoodC: { value: T('rough_wood_diff') } }, fragHead: IN_HEAD + 'uniform sampler2D tWoodC; float inR = 0.7, inGlow = 0.0, inAo = 1.0, inBend = 0.0;', vertexHead: IN_HEAD, vertexPre: IN_VERT, snow: 0, wet: 0 });

  // round things (a lathe-turned jar, scaled): 0 a brown-black glazed jar, 1 porcelain (teapots, cups, vases),
  // 2 a bamboo basket (tone > 0.5: heaped with rice), 3 an iron kettle or pot, 4 a big wine or sauce jar sealed with
  // red paper, 5 a paper lamp, lit with the lanterns
  const ware = surface('ware', { roughness: 0.4 }, {
    map: /* glsl */ `
    {
      float k = floor(vVar.x), t = vVar.z, v = vUv.y;
      vec3 col;
      if (k < 0.5) {
        col = mix(vec3(0.045, 0.026, 0.016), vec3(0.17, 0.085, 0.035), t) * (0.85 + 0.3 * smoothstep(0.55, 0.75, v));
        col = mix(col, vec3(0.3, 0.21, 0.14), step(v, 0.1));
        inR = 0.22;
      } else if (k < 1.5) {
        col = vec3(0.74, 0.74, 0.7) * (0.92 + 0.08 * t);
        col = mix(col, vec3(0.1, 0.17, 0.42), step(abs(v - 0.5), 0.07) * step(0.35, t) * (0.6 + 0.4 * lrNoise(vec2(vUv.x * 40.0, v * 9.0))));
        inR = 0.18;
      } else if (k < 2.5) {
        float w = step(0.5, fract(vUv.x * 46.0 + step(0.5, fract(v * 16.0)) * 0.5));
        col = mix(vec3(0.3, 0.22, 0.11), vec3(0.42, 0.32, 0.17), w);
        if (t > 0.5 && v > 0.78) col = vec3(0.6, 0.57, 0.5) * (0.85 + 0.15 * lrNoise(vec2(vUv.x * 60.0, v * 30.0)));
        inR = 0.9;
      } else if (k < 3.5) {
        col = vec3(0.03, 0.028, 0.026) * (0.85 + 0.3 * lrNoise(vec2(vUv.x * 20.0, v * 12.0)));
        inR = 0.55;
      } else if (k < 4.5) {
        col = mix(vec3(0.06, 0.038, 0.025), vec3(0.19, 0.1, 0.045), t);
        col = mix(col, vec3(0.3, 0.22, 0.15), step(v, 0.08));
        col = mix(col, vec3(0.42, 0.05, 0.035), step(0.86, v));
        inR = mix(0.25, 0.85, step(0.86, v));
      } else if (k < 5.5) {
        col = vec3(0.72, 0.62, 0.46);
        inGlow = 1.0;
        inR = 0.85;
      } else {
        // a dye vat: a great glazed jar, sunk to its shoulder in use; in its mouth the dye, indigo with its coppery
        // bloom (靛花) of froth, or madder (tone 0.33-0.66); over 0.66 a court's water vat (太平缸), lotus pads on it
        col = mix(vec3(0.035, 0.022, 0.014), vec3(0.12, 0.065, 0.03), fract(t * 7.0)) * (0.8 + 0.4 * smoothstep(0.45, 0.75, v));
        col = mix(col, vec3(0.28, 0.2, 0.13), step(v, 0.1));
        // dye run down from the lip
        bool pond = t > 0.66, mad = t > 0.33 && !pond;
        if (!pond) col = mix(col, mad ? vec3(0.16, 0.02, 0.015) : vec3(0.02, 0.03, 0.07), smoothstep(0.6, 0.85, v) * smoothstep(0.45, 0.7, lrNoise(vec2(vUv.x * 30.0, v * 4.0))) * step(v, 0.89));
        inR = 0.22;
        if (v > 0.89) {
          float r = (1.0 - v) / 0.111;
          float fr = smoothstep(0.55, 0.75, lrNoise(vBoxP.xz * 9.0 + uTime * 0.03)) * smoothstep(0.15, 0.6, r);
          col = mad ? vec3(0.2, 0.012, 0.01) : mix(vec3(0.008, 0.016, 0.05), vec3(0.17, 0.11, 0.08), fr * 0.8);
          inR = mix(0.06, 0.5, fr);
          if (pond) {
            vec2 pq = vBoxP.xz / max(vScale.xz, vec2(1e-3));
            float pad = 0.0;
            for (int j = 0; j < 4; j++) {
              float a = float(j) * 1.7 + vVar.w * 6.0;
              vec2 c = vec2(cos(a), sin(a)) * (0.06 + 0.05 * float(j % 2));
              float d = length(pq - c), ang = atan(pq.y - c.y, pq.x - c.x);
              pad = max(pad, step(d, 0.075 + 0.02 * float(j % 3)) * step(0.25, abs(fract(ang / 6.2832 + float(j) * 0.3) - 0.5) * 2.0 + 0.2));
            }
            col = mix(vec3(0.012, 0.02, 0.018), vec3(0.1, 0.22, 0.06) * (0.8 + 0.4 * lrNoise(pq * 40.0)), pad);
            inR = mix(0.05, 0.6, pad);
          }
        }
      }
      diffuseColor.rgb = col;
    }`,
    normal: 'roughnessFactor = inR;',
    light: /* glsl */ `
    {
      ${IN_LIGHT}
      reflectedLight.indirectDiffuse += vec3(1.0, 0.62, 0.32) * inGlow * (0.06 + 2.6 * uLampOn);
    }`,
  }, { fragHead: IN_HEAD + 'float inR = 0.4, inGlow = 0.0, inAo = 1.0, inBend = 0.0;', vertexHead: IN_HEAD, vertexPre: IN_VERT, snow: 0, wet: 0 });
  return { furn, ware };
}
