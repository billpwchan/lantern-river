// Timber: posts, beams, doors and shutters.
import { LAND_Y } from '../../../land/site.js';
import { CHAMFER_VERT, surface } from './surface.js';

export function makeTimber(tex) {
  const T = (id) => tex[id];
  // timber: posts, beams, boards, from two scans at their true size: a weathered post (rough_wood) on everything
  // narrow, old painted boards with their joints (weathered_brown_planks, thirteen to its width) on everything wide.
  // Over it lies what is left of the oil paint (荸荠漆): whole under the eaves, worn off along the arrises, off the feet
  // of the posts and where rain reaches, flaking along the scan's own cracks. vVar.x = tone, vVar.y = grain axis
  // (0 y, 1 x, 2 z; 3 a log), vVar.z = 1 a rail polished by hands, 2 a freshly cut board; a round post wraps its
  // grain (uv.x over 2)
  const wood = surface('wood', { roughness: 0.62 }, {
    map: /* glsl */ `
    {
      vec3 P = vBoxP;
      vec3 n = abs(vBoxN);
      int nx = n.x > max(n.y, n.z) ? 0 : (n.y > n.z ? 1 : 2);
      bool cyl = vUv.x > 1.5;
      int ax = cyl ? 1 : (vVar.y > 1.5 ? 2 : (vVar.y > 0.5 ? 0 : 1));
      vec3 dPx = dFdx(P), dPy = dFdy(P);
      vec3 S = vScale;
      float dist = distance(cameraPosition, vLrWP);
      wdNear = LR_MIRROR ? 0.0 : 1.0 - smoothstep(26.0, 36.0, dist);
      // g runs along the grain, c across it on this face; W is the face's width across the grain
      float g, c, W, Lg = ax == 0 ? S.x : (ax == 1 ? S.y : S.z);
      vec2 dx, dy;
      if (cyl) {
        float rr = max(length(P.xz), 1e-3);
        c = atan(P.x, P.z) * rr; g = P.y; W = 0.2;
        dx = vec2((dPx.x * P.z - dPx.z * P.x) / rr, dPx.y); dy = vec2((dPy.x * P.z - dPy.z * P.x) / rr, dPy.y);
        wdMode = 2;
      } else {
        int cx = 3 - ax - nx;
        bool end = nx == ax;
        if (end) { cx = ax == 0 ? 2 : 0; }
        g = end ? (ax == 1 ? P.z : P.y) : (ax == 0 ? P.x : (ax == 1 ? P.y : P.z));
        c = cx == 0 ? P.x : (cx == 1 ? P.y : P.z);
        W = cx == 0 ? S.x : (cx == 1 ? S.y : S.z);
        dx = vec2(cx == 0 ? dPx.x : (cx == 1 ? dPx.y : dPx.z), end ? (ax == 1 ? dPx.z : dPx.y) : (ax == 0 ? dPx.x : (ax == 1 ? dPx.y : dPx.z)));
        dy = vec2(cx == 0 ? dPy.x : (cx == 1 ? dPy.y : dPy.z), end ? (ax == 1 ? dPy.z : dPy.y) : (ax == 0 ? dPy.x : (ax == 1 ? dPy.y : dPy.z)));
        // which of the face's two axes (vWT, vWB) the grain runs along
        bool gT = nx == 0 ? ax == 2 : ax == 0;
        wdMode = end ? 3 : (gT ? 1 : 0);
      }
      float sd = vVar.w;
      // wide faces are boards laid side by side
      bool planks = W > 0.23 && wdMode < 2;
      vec2 off = vec2(sd * 3.7, sd * 1.9);
      vec3 tc; float L;
      if (planks) {
        const float PT = 2.05;
        // the joints fall where the scan has them, from the board's own edge
        wdUV = vec2(g / PT + off.x, (c + 0.5 * W) / PT + floor(sd * 13.0) / 13.0);
        wdGx = dx.yx / PT; wdGy = dy.yx / PT;
        tc = textureGrad(tPlankC, wdUV, wdGx, wdGy).rgb;
        L = dot(tc, vec3(0.3, 0.45, 0.25)) / 0.115;
      } else {
        const float PT = 0.8;
        // drawn out a little along the grain, so the scan's own ends come round less often
        const vec2 PS = vec2(PT, PT * 1.7);
        wdUV = vec2(c, g) / PS + off;
        wdGx = dx / PS; wdGy = dy / PS;
        tc = textureGrad(tWoodC, wdUV, wdGx, wdGy).rgb;
        L = dot(tc, vec3(0.3, 0.45, 0.25)) / 0.125;
      }
      wdPl = planks ? 1.0 : 0.0;
      float y = vLrWP.y, up = nx == 1 && vBoxN.y > 0.0 ? 1.0 : 0.0;
      vec3 e3 = 0.5 * S - abs(P);
      float edge = cyl ? 1.0 : boxEdge(P, S);
      float minS = min(S.x, min(S.y, S.z));
      // the paint: chestnut brown to near black, thin enough for the grain to read through
      vec3 lac = mix(vec3(0.05, 0.026, 0.018), vec3(0.155, 0.078, 0.046), clamp(vVar.x, 0.0, 1.0)) * mix(0.62, 1.2, smoothstep(0.35, 1.5, L));
      // bare wood, silvered by the weather, the scan's own colour
      vec3 bare = tc * mix(vec3(1.0, 0.95, 0.9), vec3(0.8, 0.8, 0.8), fract(sd * 5.3)) * (planks ? 1.15 : 0.95);
      // how much of the paint has gone: in patches some metres to a hand wide, along the arrises, up from the lane where
      // rain splashes, on upward faces, from some pieces more than their neighbours
      vec2 wn = vec2(dot(vLrWP.xz, vec2(0.8, 0.6)), y);
      float patchN = lrNoise(wn * vec2(1.3, 0.8) + sd * 3.0) * 0.55 + lrNoise(vec2(c * 14.0, g * 2.2) + sd * 40.0) * 0.45;
      float low = smoothstep(${(LAND_Y + 1.1).toFixed(2)}, ${(LAND_Y + 0.05).toFixed(2)}, y);
      float gone = 0.2 + 0.5 * (patchN - 0.5) + 0.34 * low + 0.2 * up + 0.24 * (fract(sd * 7.7) - 0.4) + (L - 1.0) * 0.12;
      float arr = (1.0 - smoothstep(0.0, clamp(0.12 * minS, 0.004, 0.016) * (0.4 + 1.2 * lrNoise(vec2(g * 9.0, sd * 31.0))), edge)) * wdNear;
      gone += 0.32 * arr;
      float bk = smoothstep(0.42, 0.52, gone);
      vec3 col = mix(lac, bare, bk);
      // the paint's broken edge: a dark line with a pale one inside it
      float rimP = (1.0 - smoothstep(0.0, 0.05, abs(gone - 0.44))) * wdNear;
      col *= 1.0 - 0.22 * rimP;
      wdR = mix(0.5 + 0.22 * (1.0 - clamp(L, 0.0, 1.3)), 0.88, bk);
      if (vVar.z > 0.5 && vVar.z < 1.5) {
        // a rail: hands and sleeves have rubbed its top through the paint and polished the wood under it
        float rub = smoothstep(0.1, 0.75, cyl ? wdUp : up) * (0.55 + 0.45 * lrNoise(vec2(g * 1.7, sd * 9.0)));
        vec3 pol = vec3(0.135, 0.072, 0.04) * mix(0.55, 1.2, smoothstep(0.4, 1.5, L));
        rub *= smoothstep(0.0, 0.035, edge) * 0.7 + 0.3;
        col = mix(col, pol, rub * 0.8);
        wdR = mix(wdR, 0.36, rub);
        wdPolish = rub;
      }
      // rain and dust: stains run down wide boards from their top edge; the grime of the lane at their feet, greened
      // where it stays damp; dust lying on ledges; soot and shade under the roof
      if (ax == 1 && planks && S.y > 0.3) {
        float dn = 0.5 * S.y - P.y;
        float st = smoothstep(0.5, 0.8, lrNoise(vec2(c * 16.0, sd * 11.0)) * 0.7 + lrNoise(vec2(c * 51.0, sd * 3.0)) * 0.3) * smoothstep(0.55 * S.y + 0.2, 0.0, dn);
        col *= 1.0 - 0.32 * st;
      }
      float foot = smoothstep(${(LAND_Y + 0.42).toFixed(2)}, ${(LAND_Y + 0.02).toFixed(2)}, y + (lrNoise(wn * 7.0) - 0.5) * 0.22) * step(${(LAND_Y - 0.3).toFixed(2)}, y);
      col = mix(col, col * vec3(0.52, 0.55, 0.44), foot * 0.85);
      col = mix(col, vec3(0.16, 0.15, 0.13), up * (1.0 - wdPolish) * (vVar.z < 0.5 ? 0.35 : 0.0) * smoothstep(0.35, 0.75, lrNoise(vLrWP.xz * 5.0)));
      if (wdMode == 3) {
        // sawn ends: rings about a heart off to one side, darker, checked from the heart out
        vec2 q = vec2(c, g) - (vec2(fract(sd * 3.3), fract(sd * 8.7)) - 0.5) * 0.08;
        float rr = length(q);
        float ring = fract(rr * 130.0 + lrNoise(q * 30.0) * 1.3);
        float chk = smoothstep(0.03, 0.0, abs(fract(atan(q.y, q.x) / 6.2832 * 3.0 + sd) - 0.5)) * step(0.004, rr);
        col = vec3(0.12, 0.085, 0.055) * (0.75 + 0.35 * smoothstep(0.0, 0.5, ring) * smoothstep(1.0, 0.7, ring)) * (1.0 - 0.5 * chk) * mix(0.6, 1.1, vVar.x);
        wdR = 0.9;
      }
      if (vVar.y > 2.5) {
        // a log (a post laid down, vVar.y = 3): bark split in long ridges, and sawn ends pale with rings, the heart
        // darker, a dark rim of bark and a check or two running out from the pith
        vec2 xz = vBoxP.xz / max(vScale.xz, vec2(1e-3));
        float rr = length(xz) * 2.0, th = atan(xz.y, xz.x);
        if (n.y > 0.5) {
          float wob = lrNoise(xz * 7.0 + vVar.w * 11.0) * 0.08;
          float ring = fract((rr + wob) * (9.0 + 5.0 * fract(vVar.w * 3.1)));
          vec3 sap = mix(vec3(0.62, 0.47, 0.3), vec3(0.5, 0.35, 0.2), vVar.x);
          col = mix(sap, sap * vec3(0.72, 0.6, 0.5), smoothstep(0.55, 0.0, rr) * 0.6);
          col *= 0.86 + 0.14 * smoothstep(0.0, 0.3, ring) * smoothstep(1.0, 0.7, ring);
          float chk = smoothstep(0.035, 0.0, abs(fract(th / 6.2832 + vVar.w) - 0.5) * rr * 6.2832) * smoothstep(0.85, 0.2, rr);
          col *= 1.0 - 0.6 * chk;
          col = mix(col, vec3(0.1, 0.075, 0.05), smoothstep(0.86, 0.93, rr));
          col *= mix(0.8, 1.0, lrNoise(vLrWP.xz * 3.0 + vLrWP.y));
        } else {
          float rid = lrNoise(vec2(th * 5.0 + vVar.w * 17.0, vBoxP.y * 0.9));
          float fis = smoothstep(0.62, 0.78, lrNoise(vec2(th * 9.0 + vVar.w * 5.0, vBoxP.y * 1.6)));
          col = mix(vec3(0.15, 0.115, 0.085), vec3(0.24, 0.2, 0.15), rid) * (1.0 - 0.55 * fis) * (0.6 + 0.4 * L);
          col = mix(col, vec3(0.13, 0.14, 0.1), smoothstep(0.6, 0.85, lrNoise(vLrWP.xz * 1.7 + vLrWP.y * 2.0)) * 0.5);
        }
        wdR = 0.92;
      }
      diffuseColor.rgb = col;
    }`,
    normal: /* glsl */ `
    {
      if (wdNear > 0.0 && wdMode < 3) {
        vec3 nb = (wdPl > 0.5 ? textureGrad(tPlankN, wdUV, wdGx, wdGy) : textureGrad(tWoodN, wdUV, wdGx, wdGy)).xyz * 2.0 - 1.0;
        nb.xy *= (wdPl > 0.5 ? 1.5 : 1.0) * wdNear * (1.0 - 0.6 * wdPolish);
        vec3 nW = inverseTransformDirection(normal, viewMatrix);
        // the scan's own axes on this face: across and along the grain (the plank scan's grain lies along its u)
        vec3 aB = wdMode == 1 ? vWT : vWB, aT = wdMode == 2 ? normalize(cross(vWB, nW)) : (wdMode == 1 ? vWB : vWT);
        vec2 t = wdPl > 0.5 ? nb.yx : nb.xy;
        nW = normalize(aT * t.x + aB * t.y + nW * max(nb.z, 0.3));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      }
      roughnessFactor = wdR;
    }`,
  }, {
    boxPos: 'chP',
    uniforms: { tWoodC: { value: T('rough_wood_diff') }, tWoodN: { value: T('rough_wood_nor') }, tPlankC: { value: T('weathered_brown_planks_diff') }, tPlankN: { value: T('weathered_brown_planks_nor') } },
    fragHead: `uniform sampler2D tWoodC, tWoodN, tPlankC, tPlankN; varying float vWdUp;
    float wdR = 0.6, wdNear = 0.0, wdPl = 0.0, wdPolish = 0.0; int wdMode = 0; vec2 wdUV = vec2(0.0), wdGx = vec2(0.0), wdGy = vec2(0.0);
    #define wdUp vWdUp`,
    vertexHead: 'varying float vWdUp;',
    vertexPre: CHAMFER_VERT('0.004 + 0.05 * chM + 0.006 * fract(aVar.w * 17.0)') + /* glsl */ `
    #ifdef USE_INSTANCING
      vWdUp = normalize(mat3(instanceMatrix) * (normal / max(vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)), vec3(1e-6)))).y;
    #else
      vWdUp = normal.y;
    #endif
    `,
    snow: 0.6,
  });
  return { wood };
}
