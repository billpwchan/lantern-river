// Whitewash: the walls of the town, and what rain, damp and years do to them.
import { surface } from './surface.js';

export function makePlaster(tex) {
  const T = (id) => tex[id];
  // lime-washed walls (粉墙), mapped in world space so that panels set side by side read as one wall. Ink streaks hang
  // from every coping, eave and sill and fade down the wall; damp rises from the ground with a ragged top; on old walls
  // the lime has fallen away in patches to the grey brick. vVar = (age, foot height above the plinth (negative: -1 - foot
  // for a gable prism), z, house seed); age 2 + a = bare grey brick throughout (kilns, brick stacks). z: negative =
  // the painted band under its cap (m); 500 + h = the wall goes on h m
  // above this piece; 1000 + 100 H + (offset + 5) / 10 = a 硬山 triangle H m high stands on it, its apex offset m away
  // along z; 2000 + h = the piece under a window sill, the wall going on h m above the sill; anything else (towers pass
  // their wall height) = no band
  const plaster = surface('plaster', { roughness: 0.92 }, {
    map: /* glsl */ `
    {
      bool bare = vVar.x > 1.5;
      float age = bare ? vVar.x - 2.0 : vVar.x;
      bool tri = vVar.y < -0.5;
      float foot = tri ? -vVar.y - 1.0 : vVar.y;
      float band = clamp(-vVar.z, 0.0, 0.4);
      float sd = fract(vVar.w * 7.31) * 50.0;
      bool level = abs(vBoxN.y) > 0.5;
      float a = dot(vLrWP, vWT);
      float wy = level ? dot(vLrWP, vWB) : vLrWP.y;
      vec2 st = vec2(a, wy);
      plST = st;
      float topY = tri ? vScale.y * (0.5 - 2.0 * abs(vBoxP.z) / max(vScale.z, 1e-3)) : 0.5 * vScale.y;
      float down = max(topY - vBoxP.y, 0.0);
      if (vVar.z > 499.5 && vVar.z < 999.0) down += vVar.z - 500.0;
      bool underSill = vVar.z > 1999.5;
      float dSill = max(topY - vBoxP.y, 0.0);
      if (underSill) down += vVar.z - 2000.0;
      if (vVar.z > 999.0 && !underSill) {
        float gx = vVar.z - 1000.0;
        down += max(floor(gx) / 100.0 - 0.54 * abs(vBoxP.z + fract(gx) * 10.0 - 5.0), 0.0);
      }
      float up = vBoxP.y + 0.5 * vScale.y + foot;
      vec3 tw = texture2D(tPlC, st / 2.4).rgb;
      vec3 tm = texture2D(tMossC, st / 3.1 + 0.37).rgb;
      float lw = dot(tw, vec3(0.333));
      // three kinds of wall: freshly whitewashed (warm, brushed, patched in a different white), weathered, and old
      // walls dark with years of run-off
      float fresh = smoothstep(0.38, 0.18, age), heavy = smoothstep(0.62, 0.88, age);
      vec3 lime = mix(vec3(0.8, 0.805, 0.8), vec3(0.69, 0.68, 0.655), age);
      lime = mix(lime, vec3(0.83, 0.825, 0.8), fresh);
      vec3 col = lime * mix(1.0, 0.82 + 0.28 * lw, 0.55);
      // brush strokes of the last coat, and patches made good in a slightly different white
      float bm = lrNoise(vec2(a * 0.9, wy * 6.0 + 2.0 * lrNoise(vec2(a * 0.25, wy * 0.8 + sd))));
      col *= 1.0 + (bm - 0.5) * 0.09 * (0.3 + fresh);
      vec2 pw = st + (vec2(lrFbm(st * 0.6 + sd), lrFbm(st * 0.6 + sd + 7.0)) - 0.5) * 0.5;
      float ph = lrHash12(floor((pw + vec2(sd, sd * 0.7)) / vec2(1.7, 1.15)));
      col *= ph > 0.86 ? vec3(1.035, 1.035, 1.045) : (ph > 0.74 ? vec3(0.965, 0.955, 0.92) : vec3(1.0));
      // washes laid on at different times: broad soft patches a shade warmer or greyer; water blooms
      float m0 = lrFbm(st * vec2(0.17, 0.28) + sd * 0.7);
      col *= mix(0.86 - 0.06 * age, 1.03, smoothstep(0.25, 0.75, m0));
      float m1 = lrFbm(st * vec2(0.26, 0.4) + sd);
      col = mix(col, tm * 0.9 * vec3(1.0, 0.99, 0.95), smoothstep(0.48, 0.78, m1) * (0.2 + 0.55 * age) * (1.0 - fresh));
      // grey clouds mid-wall on the older walls
      float cloud = smoothstep(0.44, 0.7, lrFbm(st * vec2(0.2, 0.27) + sd + 40.0));
      col *= mix(1.0, 0.66, cloud * (0.15 + 0.85 * heavy) * (1.0 - fresh));
      // the south faces yellowed a little by the sun
      vec3 aN = abs(vBoxN);
      vec3 tT = aN.x > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec3 tB = aN.y > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec3 nW = normalize(cross(vWT, vWB)) * sign(dot(cross(tT, tB), vBoxN));
      col *= mix(vec3(1.0), vec3(1.04, 1.0, 0.85), smoothstep(0.3, 0.9, nW.z) * (0.2 + 0.5 * age));
      // 水墨 curtains: broad soft falls of grime from the copings and eaves, each its own width and length, wavering
      // at the edges and widening as they fall; most of an old wall, a few on a weathered one, short ones on a fresh one
      float aw = a + (lrNoise(vec2(a * 0.6, down * 0.45 + sd)) - 0.5) * 0.9 + (lrNoise(vec2(a * 2.3, down * 1.6 + sd)) - 0.5) * 0.25;
      float curtain = 0.0;
      float cw = 1.8, ci = floor(aw / cw);
      float mid = smoothstep(0.3, 0.6, age);
      float have = 0.3 + 0.4 * mid + 0.25 * heavy;
      for (int k = -2; k <= 2; k++) {
        float id = ci + float(k);
        float h1 = lrHash12(vec2(id, sd)), h2 = lrHash12(vec2(id + 0.5, sd + 3.1)), h3 = lrHash12(vec2(id, sd + 7.7));
        float cx = (id + 0.15 + 0.7 * h2) * cw;
        float L = (0.8 + 2.0 * h3 + (2.5 + 7.0 * h3) * mid + 2.5 * heavy) * (1.0 - 0.6 * fresh);
        float hw = (0.3 + 1.2 * fract(h2 * 7.3)) * (1.0 - 0.45 * smoothstep(0.0, L, down));
        float prof = smoothstep(1.0, 0.2, abs(aw - cx) / hw);
        float along = smoothstep(L, 0.3 * L, down) * (0.7 + 0.3 * smoothstep(0.6 * L, 0.0, down));
        curtain = max(curtain, prof * along * step(h1, have) * (0.6 + 0.4 * h1 / have));
      }
      // the drip line: a ragged grey band right under every coping that the curtains hang from
      float drip = smoothstep(0.35 + 0.9 * lrFbm(vec2(a * 0.8, sd + 30.0)) * (0.3 + age), 0.0, down);
      curtain = max(curtain, drip * (0.35 + 0.4 * age));
      curtain *= 0.75 + 0.25 * lrFbm(vec2(a * 1.1, down * 0.7 + sd));
      float cDark = mix(0.25, 0.85, mid) + 0.12 * heavy - 0.15 * fresh;
      col *= mix(vec3(1.0), vec3(0.24, 0.255, 0.27), curtain * cDark);
      // and sharper ink streaks within them: clustered, each its own width and length, breaking up below
      float c1 = lrNoise(vec2(a * 1.9, sd));
      float c2 = lrNoise(vec2(a * 6.3, sd + 3.0));
      float c3 = lrNoise(vec2(a * 21.0, sd + 5.0));
      float cl = lrNoise(vec2(a * 0.45, sd + 9.0));
      float colm = smoothstep(0.32, 0.62, c1 * 0.5 + c2 * 0.32 + c3 * 0.18 + (cl - 0.5) * 0.5 + curtain * 0.25);
      float ln0 = lrNoise(vec2(a * 2.4, sd + 1.0));
      float len = 0.4 + (0.8 + 5.5 * age) * ln0 * ln0 + 1.2 * age * cl;
      float tail = pow(smoothstep(len, 0.0, down), 1.6) * (0.55 + 0.45 * lrNoise(vec2(a * 11.0, down * 1.7 + sd)));
      float bloomH = 0.25 + 1.1 * age * lrNoise(vec2(a * 0.8, sd + 2.0));
      float bloom = smoothstep(bloomH, 0.0, down) * (0.5 + 0.5 * c1);
      float ink = clamp(colm * tail + bloom * 0.75, 0.0, 1.0) * (0.25 + 0.75 * age) * (1.0 - 0.6 * fresh);
      col = mix(col, col * vec3(0.3, 0.32, 0.33), ink * 0.92);
      // fine rain tracks over the whole face, darker near the top and dying out down the wall, on fresh lime too
      float rt = lrNoise(vec2(a * 13.0, sd + 41.0)) * 0.6 + lrNoise(vec2(a * 47.0, sd + 43.0)) * 0.4;
      float rtLen = 0.6 + 2.6 * lrNoise(vec2(a * 3.1, sd + 45.0)) * (0.5 + age);
      float rain = smoothstep(0.5, 0.72, rt) * smoothstep(rtLen, 0.0, down) * (0.6 + 0.4 * lrNoise(vec2(a * 30.0, down * 3.0 + sd)));
      col *= 1.0 - rain * (0.1 + 0.16 * age);
      // and broad tide marks under the copings, a hand or two wide, that still read from across the canal
      float tb = lrNoise(vec2(a * 1.7, sd + 47.0)) * 0.65 + lrNoise(vec2(a * 5.3, sd + 49.0)) * 0.35;
      float tbLen = 0.9 + 2.8 * lrNoise(vec2(a * 0.9, sd + 51.0)) * (0.6 + age);
      float tide0 = smoothstep(0.46, 0.7, tb) * smoothstep(tbLen, 0.15 * tbLen, down) * (0.75 + 0.25 * lrNoise(vec2(a * 9.0, down * 2.0 + sd)));
      col *= 1.0 - tide0 * (0.13 + 0.12 * age);
      // under a sill: streaks from its ends and here and there along it, the stain right under its lip
      if (underSill) {
        float ex = 0.5 * vScale.x - abs(vBoxP.x);
        float s1 = lrNoise(vec2(a * 8.0, sd + 21.0)) * 0.6 + lrNoise(vec2(a * 29.0, sd + 23.0)) * 0.4;
        float sCol = smoothstep(0.48, 0.7, s1 + 0.3 * smoothstep(0.3, 0.03, ex));
        float sLen = (0.3 + 0.9 * lrNoise(vec2(a * 3.7, sd + 25.0))) * (0.6 + 0.9 * age) + 0.5 * smoothstep(0.3, 0.0, ex);
        float sk = sCol * pow(smoothstep(sLen, 0.0, dSill), 1.3) * (0.65 + 0.35 * lrNoise(vec2(a * 17.0, dSill * 4.0 + sd)));
        sk = max(sk, smoothstep(0.1 + 0.08 * lrNoise(vec2(a * 5.0, sd)), 0.0, dSill) * 0.55);
        col *= 1.0 - sk * (0.22 + 0.45 * age) * (1.0 - 0.35 * fresh);
      }
      // the upper storey takes more weather: a touch greyer, by more on some houses than others
      float upG = smoothstep(2.7, 4.3, up) * (0.45 + 0.55 * fract(sd * 0.137));
      col = mix(col, col * vec3(0.87, 0.885, 0.9), upG);
      // repairs: a rectangle of newer lime here and there, cleaner than the wall round it, a hairline at its edge
      {
        vec2 rq = st / vec2(2.3, 1.6), ri = floor(rq), rf = fract(rq);
        float rh = lrHash12(ri + vec2(sd * 1.3, sd + 2.0));
        if (rh > 0.88 - 0.05 * age) {
          vec2 r0 = vec2(lrHash12(ri + 3.7), lrHash12(ri + 5.1)) * 0.35 + 0.06;
          vec2 r1 = min(r0 + vec2(0.3, 0.28) + vec2(lrHash12(ri + 9.2), lrHash12(ri + 11.3)) * 0.32, vec2(0.95));
          // (a trowel's work, not a sheet of paper: rounded, its edge wandering and feathered out)
          vec2 pf = rf * vec2(2.3, 1.6) + (vec2(lrFbm(st * 1.1 + sd), lrFbm(st * 1.1 + sd + 5.0)) - 0.5) * 0.34 + (vec2(lrNoise(st * 9.0 + sd), lrNoise(st * 9.0 + sd + 5.0)) - 0.5) * 0.05;
          vec2 hs = (r1 - r0) * vec2(1.15, 0.8), de = abs(pf - (r0 + r1) * vec2(1.15, 0.8)) - hs + 0.26;
          float dIn = 0.26 - length(max(de, 0.0)) - min(max(de.x, de.y), 0.0);
          float tint = fract(rh * 17.0);
          vec3 pc = lime * (tint < 0.55 ? vec3(1.0, 1.0, 1.01) : vec3(0.88, 0.865, 0.83)) * (0.94 + 0.1 * lw);
          col = mix(col, mix(col, pc, 0.3), smoothstep(-0.04, 0.05 + 0.24 * lrNoise(st * 2.3 + sd), dIn));
          col *= 1.0 - 0.14 * smoothstep(0.02, 0.0, abs(dIn)) * (0.5 + 0.5 * age) * smoothstep(0.35, 0.7, lrNoise(st * 3.1 + sd));
        }
      }
      // years show in the pattern of the stains, not in how grey the wall is: only the oldest few are let go as dark as
      // they fell, and a white wall stays the brightest big thing in its street
      col = mix(lime * mix(1.0, 0.82 + 0.28 * lw, 0.55), col, mix(0.6, 0.92, heavy));
      // the painted band right under a coping
      if (band > 0.0) col = mix(col, vec3(0.15, 0.155, 0.16), smoothstep(band + 0.012, band - 0.012, down) * 0.85);
      // damp and green from the ground: a ragged top, a faint tide line, darkest at the foot
      float dTop = 0.3 + (0.3 + 0.75 * age) * (0.25 + 1.1 * smoothstep(0.3, 0.7, lrFbm(vec2(a * 0.45, sd + 6.0)))) + (lrFbm(vec2(a * 2.7, sd + 1.0)) - 0.5) * 0.3;
      float damp = smoothstep(dTop + 0.05, dTop - 0.4, up);
      float tide = smoothstep(0.07, 0.0, abs(up - dTop + 0.02));
      vec3 dampC = mix(tm * vec3(0.62, 0.69, 0.56), vec3(0.19, 0.21, 0.17), smoothstep(0.55, 0.0, up) * 0.75);
      col = mix(col, dampC, damp * (0.5 + 0.4 * age));
      col *= 1.0 - tide * 0.08 * (0.4 + age) * smoothstep(0.35, 0.6, lrNoise(vec2(a * 0.7, sd + 12.0)));
      // the lime fallen away to the brick (青砖, stretcher courses) on old walls: at the foot where damp and knocks
      // take it, under the copings, rarely anywhere else; ragged edges, the brick dirtier toward the edge
      float ln = lrFbm(st * vec2(0.7, 0.95) + sd * 2.3);
      float lowZ = smoothstep(1.6, 0.15, up), topZ = smoothstep(0.7, 0.0, down) * step(0.01, band);
      float lt = 0.9 - (0.26 * lowZ + 0.14 * topZ + 0.07 * heavy) * age + (lrNoise(st * 9.0 + sd) - 0.5) * 0.03;
      float lossK = smoothstep(0.45, 0.7, age);
      float loss = bare ? 1.0 : smoothstep(lt, lt + 0.008, ln) * lossK;
      vec2 bq = vec2(a / 0.24, wy / 0.058);
      float row = floor(bq.y);
      bq.x += mod(row, 2.0) * 0.5;
      vec2 bf = fract(bq), bi = floor(bq);
      float bh = lrHash12(bi * vec2(1.0, 3.1) + 7.0);
      vec2 bw = fwidth(bq);
      float mx = smoothstep(0.0, 0.07 + bw.x, bf.x) * smoothstep(1.0, 0.93 - bw.x, bf.x);
      float my = smoothstep(0.0, 0.16 + bw.y, bf.y) * smoothstep(1.0, 0.84 - bw.y, bf.y);
      vec3 bc = mix(vec3(0.5, 0.5, 0.47), vec3(0.34, 0.345, 0.35) * (0.8 + 0.4 * bh), mx * my);
      bc *= mix(0.72, 1.0, smoothstep(lt, lt + 0.05, ln));
      bc = mix(bc, dampC * 0.8, damp * 0.5);
      float rim = smoothstep(lt - 0.03, lt, ln) * (1.0 - loss) * lossK;
      col = mix(col, col * 1.04 + 0.03, rim * 0.6);
      col = mix(col, bc, loss);
      plLoss = loss;
      plBN = vec2((1.0 - smoothstep(0.0, 0.1, bf.x)) - (1.0 - smoothstep(1.0, 0.9, bf.x)), (1.0 - smoothstep(0.0, 0.2, bf.y)) - (1.0 - smoothstep(1.0, 0.8, bf.y))) * 0.7;
      diffuseColor.rgb = col;
      plR = mix(0.93, 0.78, damp);
    }`,
    normal: /* glsl */ `
    if (!LR_MIRROR) {
      vec3 nb = texture2D(tPlN, plST / 2.4).xyz * 2.0 - 1.0;
      nb.xy = mix(nb.xy * 0.7, plBN, plLoss);
      normal = boxNormal(normal, nb, 0.5);
    }
    roughnessFactor = plR;`,
  }, {
    uniforms: { tPlC: { value: T('white_rough_plaster_diff') }, tPlN: { value: T('white_rough_plaster_nor') }, tMossC: { value: T('worn_mossy_plasterwall_diff') } },
    fragHead: 'uniform sampler2D tPlC, tPlN, tMossC; float plR = 0.92, plLoss = 0.0; vec2 plST = vec2(0.0), plBN = vec2(0.0);',
    snow: 1,
  });
  return { plaster };
}
