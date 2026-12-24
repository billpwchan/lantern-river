// Cloth, signboards and what grows in pots.
import * as THREE from 'three';
import { signAtlas, stageAtlas } from '../signs.js';
import { surface } from './surface.js';

export function makeCloth() {
  const tAtlas = { value: signAtlas() };
  // cloth: shop flags (招幌) with their character, and washing on the poles. Moves in the wind from its top edge.
  // vVar.x = flag index (-1 plain, -2 indigo print), vVar.y = dye, vVar.z = tone
  // the net's cords on a 7 cm mesh, its holes cut out here and in its shadow; once the mesh is under a few pixels, a
  // screen-door of half the pixels stands for it
  const NET_CUT = /* glsl */ `
  if (vVar.x < -2.5) {
    vec2 g = vUv * vScale.xy / 0.07;
    vec2 fw = fwidth(g);
    vec2 cd = smoothstep(0.42 - fw, vec2(0.42), abs(fract(g) - 0.5));
    float far = smoothstep(0.2, 0.45, max(fw.x, fw.y));
    float dith = step(0.5, fract((floor(gl_FragCoord.x) + floor(gl_FragCoord.y)) * 0.5));
    if (mix(max(cd.x, cd.y), dith, far) < 0.5) discard;
  }`;
  const cloth = surface('cloth', { roughness: 0.9, side: THREE.DoubleSide }, {
    map: /* glsl */ `
    {
      float k = floor(vVar.y * 5.0);
      vec3 dye = k < 0.5 ? vec3(0.045, 0.07, 0.16) : k < 1.5 ? vec3(0.68, 0.66, 0.6) : k < 2.5 ? vec3(0.44, 0.06, 0.04) : k < 3.5 ? vec3(0.5, 0.37, 0.15) : vec3(0.22, 0.27, 0.32);
      dye *= 0.85 + 0.3 * vVar.z;
      vec3 col = dye;
      if (vVar.x > -0.5) {
        // written on both faces: from behind, too, the character reads the right way round
        vec2 auv = vec2((vVar.x + (gl_FrontFacing ? vUv.x : 1.0 - vUv.x)) * 0.125, 0.125 + vUv.y * 0.375);
        float m = texture2D(tAtlas, auv).r;
        vec3 ink = k < 0.5 || k > 1.5 && k < 2.5 ? vec3(0.8, 0.76, 0.66) : vec3(0.03, 0.03, 0.03);
        col = mix(col, ink, m);
        // a dark trim round the flag and a fringe of tongues at the foot
        float e = min(min(vUv.x, 1.0 - vUv.x) * vScale.x, (1.0 - vUv.y) * vScale.y);
        col = mix(col, vec3(0.03, 0.025, 0.02), 1.0 - smoothstep(0.025, 0.03, e));
      } else if (vVar.x < -2.5) {
        // a fishing net, tanned brown: cords on a 7 cm mesh (see clothNet)
        col = vec3(0.16, 0.115, 0.07) * (0.8 + 0.4 * vVar.z);
      } else if (vVar.x < -1.5) {
        vec2 c = fract(vUv * vScale.xy / 0.07) - 0.5;
        float dot1 = smoothstep(0.22, 0.16, length(c));
        col = mix(col, vec3(0.75, 0.74, 0.7), dot1 * 0.8);
      }
      col *= 0.9 + 0.1 * lrNoise(vUv * vScale.xy * 40.0);
      diffuseColor.rgb = col;
    }`,
    alpha: NET_CUT,
  }, {
    key: 'cloth', snow: 0.4, wet: 1, depthFrag: NET_CUT,
    uniforms: { tAtlas },
    fragHead: 'uniform sampler2D tAtlas;',
    // a long cloth (over 2 m: the dye works' lengths) hangs in soft folds down its length, bellies and swings in the
    // wind as a whole and twists about its middle line toward the foot; a short one (flags, washing) just flutters
    beginNormal: /* glsl */ `
    #ifdef USE_INSTANCING
    {
      if (length(instanceMatrix[1].xyz) > 2.0) {
        float d = 0.035 * 12.566 * cos(position.x * 12.566 + aVar.w * 7.0) * (0.4 - 0.6 * position.y);
        objectNormal = normalize(vec3(-d, 0.0, 1.0));
      }
    }
    #endif`,
    vertexPre: `{
      float hgt = -position.y;
      float ph = aVar.w * 40.0 + uTime * (1.6 + aVar.w * 0.8);
      float wv = 0.4 + uWind.z * 1.2;
      float sX = 1.0, sY = 1.0;
      #ifdef USE_INSTANCING
      sX = length(instanceMatrix[0].xyz); sY = length(instanceMatrix[1].xyz);
      #endif
      if (sY > 2.0) {
        float v = hgt, m = v * sY;
        float sw = (0.25 + 0.6 * uWind.z) * (0.6 * sin(uTime * 0.9 + aVar.w * 20.0) + 0.4 * sin(uTime * 1.7 + aVar.w * 9.0 + m * 0.8));
        transformed.z += sw * v * v * 0.6 + 0.14 * sin(3.14159 * v) * (0.5 + uWind.z);
        float tw = (0.3 + 0.5 * uWind.z) * v * sin(uTime * 0.7 + aVar.w * 13.0 + m * 0.5);
        float px = position.x * sX;
        transformed.x = px * cos(tw) / sX;
        transformed.z += px * sin(tw) + 0.035 * sin(position.x * 12.566 + aVar.w * 7.0) * (0.4 + 0.6 * v);
        // drawn in a little at the foot where the weight gathers it
        transformed.x *= 1.0 - 0.12 * v * v;
      } else {
        transformed.z += (sin(ph + hgt * 2.2) * 0.06 + sin(ph * 2.3 + hgt * 4.0) * 0.02) * hgt * wv;
        transformed.x += sin(ph * 0.7 + hgt * 3.0) * 0.015 * hgt * wv;
      }
    }`,
  });

  // shop boards (匾额): lacquered black (or dark wood) with gilt characters from the atlas on the front face.
  // vVar.x = sign index, vVar.y = 1 wooden board
  const sign = surface('sign', { roughness: 0.4, metalness: 0 }, {
    map: /* glsl */ `
    {
      vec2 uv = vBoxP.xy / vScale.xy + 0.5;
      float front = step(0.5, vBoxN.z);
      float m;
      if (vVar.x < 7.5) {
        float c = mod(vVar.x, 2.0), r = floor(vVar.x / 2.0);
        m = texture2D(tAtlas, vec2((c + uv.x) * 0.5, 1.0 - (r + 1.0 - uv.y) * 0.125)).r * front;
      } else {
        // the stage's boards (stageAtlas): its plaque, the two door boards, the couplets; cells as (x, y, w, h)
        float k = vVar.x - 8.0;
        vec4 cell = k < 0.5 ? vec4(0.0, 0.0, 0.5, 0.125) : k < 1.5 ? vec4(0.5, 0.0, 0.25, 0.125) : k < 2.5 ? vec4(0.75, 0.0, 0.25, 0.125)
          : k < 3.5 ? vec4(0.0, 0.125, 0.125, 0.875) : k < 4.5 ? vec4(0.125, 0.125, 0.125, 0.875)
          : vec4(0.5, 0.125 * (k - 4.0), 0.5, 0.125);
        m = texture2D(tStage, vec2(cell.x + uv.x * cell.z, 1.0 - (cell.y + (1.0 - uv.y) * cell.w))).r * front;
      }
      float e = min(min(uv.x, 1.0 - uv.x) * vScale.x, min(uv.y, 1.0 - uv.y) * vScale.y);
      float border = front * (1.0 - smoothstep(0.04, 0.045, e));
      vec3 board = vVar.y > 0.5 ? vec3(0.1, 0.062, 0.036) : vec3(0.02, 0.019, 0.018);
      board *= 0.8 + 0.4 * lrNoise(vBoxP.xy * 9.0);
      vec3 gold = vec3(0.6, 0.44, 0.17) * (0.8 + 0.3 * lrNoise(vBoxP.xy * 30.0));
      vec3 col = mix(board, vec3(0.3, 0.07, 0.04), border);
      col = mix(col, gold, m);
      diffuseColor.rgb = col;
      sgMet = m;
    }`,
    // at dusk the gilt characters and the red border catch the lanterns hung beside every board
    light: /* glsl */ `
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uLampOn * (sgMet * 1.1 + 0.25);`,
    normal: /* glsl */ `
    {
      roughnessFactor = mix(0.42, 0.35, sgMet);
      metalnessFactor = sgMet * 0.85;
    }`,
  }, { key: 'sign', uniforms: { tAtlas, tStage: { value: stageAtlas() } }, fragHead: 'uniform sampler2D tAtlas, tStage; float sgMet = 0.0;', snow: 0.5 });

  // potted plants by the doors and on the sills. vVar.x = pot kind, vVar.y = leaf tone
  const plant = surface('plant', { roughness: 0.75, side: THREE.DoubleSide }, {
    map: /* glsl */ `
    {
      vec3 col;
      if (vPart.x < 0.5) {
        vec3 pot = vVar.x < 0.33 ? vec3(0.3, 0.14, 0.075) : vVar.x < 0.66 ? vec3(0.2, 0.2, 0.19) : vec3(0.5, 0.52, 0.55);
        col = pot * (0.85 + 0.25 * lrNoise(vBoxP.xy * 20.0));
        if (vBoxN.y > 0.9) col = vec3(0.05, 0.035, 0.022);
        col = mix(col, col * 0.55, smoothstep(0.08, 0.0, vBoxP.y + 0.0));
      } else {
        vec3 g0 = mix(vec3(0.03, 0.075, 0.02), vec3(0.08, 0.15, 0.035), vVar.y);
        vec3 g1 = mix(vec3(0.1, 0.18, 0.05), vec3(0.2, 0.26, 0.07), vVar.y);
        col = mix(g0, g1, vPart.y);
        col = mix(col, vec3(0.26, 0.2, 0.06), uSeason.z * 0.5 * vPart.y);
        col *= 0.8 + 0.4 * lrHash12(floor(vBoxP.xz * 40.0));
      }
      diffuseColor.rgb = col;
    }`,
  }, {
    key: 'plant', snow: 0.8,
    vertexHead: 'attribute vec2 aPart; varying vec2 vPart;',
    fragHead: 'varying vec2 vPart;',
    vertexPre: `{
      vPart = aPart;
      if (aPart.x > 0.5) {
        float ph = uTime * 1.7 + aVar.w * 30.0 + position.x * 6.0;
        float wv = (0.3 + uWind.z) * aPart.y;
        transformed.x += sin(ph) * 0.018 * wv;
        transformed.z += cos(ph * 1.3) * 0.018 * wv;
      }
    }`,
  });
  return { cloth, sign, plant };
}
