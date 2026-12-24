// Granite: the bridges, the steps, the plinths and the paving.
import { LAND_Y } from '../../../land/site.js';
import { GRANITE, CHISEL } from '../../../engine/glsl.js';
import { surface } from './surface.js';

export function makeGranite(tex) {
  const T = (id) => tex[id];
  // granite: blocks, steps, plinths, paving; the same stone as the canal's, drawn the same way. Each block
  // its own bed (blue-grey, grey, buff), damp and algae below the lane, lichen on the dry faces. Within ~25 m the
  // dressing shows: the crystals, mica that a raking sun catches, the chisel work (fine axed lines on treads, plinths
  // and the deck, short diagonal pick-marks on walling below the lane), arrises worn round in some runs and nearly
  // sharp in others, chipped here and there and spalled at the odd corner, joints dark and mossy where damp or
  // north-facing, treads polished where feet go. Past that, one even bevel
  const granite = surface('granite', { roughness: 0.82 }, {
    map: /* glsl */ `
    {
      // each block its own stone: tone and bed from a hash of where it lies, so callers need set nothing
      float h = vGrH.x, h2 = vGrH.y;
      vec2 off = vec2(h * 7.13 + vVar.w * 3.1, h2 * 3.71);
      grNear = LR_MIRROR ? 0.0 : 1.0 - smoothstep(16.0, 25.0, distance(cameraPosition, vLrWP));
      grDx = dFdx(vBoxP); grDy = dFdy(vBoxP);
      vec3 grain = boxTex1(tGranC, vBoxP, vBoxN, 1.3, off).rgb;
      vec3 grainF = boxTex1(tGranC, vBoxP, vBoxN, 0.37, off * 2.3).rgb;
      grain = mix(grain, grain * (0.7 + 0.6 * dot(grainF, vec3(0.33))), 0.6);
      vec3 macro = boxTex1(tMacro, vBoxP, vBoxN, 2.7, off * 0.6).rgb;
      float lg = dot(grain, vec3(0.33)), lm = dot(macro, vec3(0.33));
      vec3 stone = vec3(0.37, 0.385, 0.395) * mix(0.76, 1.1, 0.5 * vVar.x + 0.5 * h);
      stone *= h2 < 0.34 ? vec3(0.9, 0.97, 1.07) : (h2 > 0.74 ? vec3(1.1, 1.0, 0.82) : vec3(1.0));
      // the crystals' footprint: the mean of the pixel's two sides, so a tread seen aslant keeps its grain. The
      // texture's own grain gives way to them only as far as they show
      vec3 fw3 = abs(grDx) + abs(grDy);
      float pxm = max(fw3.x, max(fw3.y, fw3.z));
      float pxg = mix(pxm, sqrt(length(grDx) * length(grDy)), 0.6);
      float kVis = grNear * (1.0 - smoothstep(0.35, 0.85, pxg * 160.0));
      vec3 col = stone * (0.55 + 0.9 * mix(lg, 0.5 + (lg - 0.5) * 0.3, kVis)) * (0.78 + 0.45 * lm);
      // the face's own frame: in-plane axes (those of the normal map), position, size, distance to each arris (m)
      vec3 an = abs(vBoxN);
      vec3 lT = an.x > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec3 lB = an.y > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec2 fp = vec2(dot(vBoxP, lT), dot(vBoxP, lB));
      vec2 fs = vec2(dot(vScale, lT), dot(vScale, lB));
      vec2 fe = max(0.5 * fs - abs(fp), 0.0);
      float edge = min(fe.x, fe.y);
      vec3 nG = normalize(inverseTransformDirection(vNormal, viewMatrix));
      float topW = smoothstep(0.72, 0.9, nG.y);
      float upright = 1.0 - smoothstep(0.35, 0.7, abs(nG.y));
      // where feet go: down the middle of a slab that spans the way, all over a short one, and along its nosing
      bool longX = fs.x >= fs.y;
      float lenL = max(fs.x, fs.y), lenS = min(fs.x, fs.y);
      float alongL = longX ? fp.x : fp.y;
      float band = lenL > 1.6 ? 1.0 - smoothstep(0.2, 0.62, abs(alongL) / (0.5 * lenL)) : 0.55;
      float nose = 1.0 - smoothstep(0.0, 0.08, longX ? fe.y : fe.x);
      grPolish = topW * (lenS < 1.3 ? 1.0 : 0.4) * clamp(band * (0.55 + 0.45 * lrNoise(fp * 2.7 + h * 9.0)) + 0.4 * nose * band, 0.0, 1.0);
      vec3 worn = texture2D(tWornC, vBoxP.xz / 2.2 + off).rgb;
      vec3 wornC = vec3(0.43, 0.44, 0.44) * (0.75 + 0.5 * dot(worn, vec3(0.33))) * mix(0.7, 1.08, 0.5 * vVar.x + 0.5 * h) * stone / vec3(0.37, 0.385, 0.395);
      col = mix(col, wornC, topW * (0.35 + 0.4 * grPolish));
      // the ends of a long tread, where few feet go, keep their grime
      col *= 1.0 - 0.12 * topW * (lenL > 1.6 ? smoothstep(0.7, 0.95, abs(alongL) / (0.5 * lenL)) : 0.0);
      grR = mix(0.8, 0.95, h2);
      // the far look: an even bevel, the joint a dark line
      vec2 tiltF = sign(fp) * (1.0 - smoothstep(0.0, 0.035 + 0.02 * h, fe)) * 1.6;
      float darkF = mix(0.55, 1.0, smoothstep(0.0, 0.012 + 0.012 * lrNoise(vLrWP.xz * 9.0 + vLrWP.y * 7.0), edge));
      vec3 colN = col;
      vec2 tiltN = vec2(0.0);
      float jm = 0.0;
      if (grNear > 0.0) {
        float fsd = fract(h * 13.7 + dot(vBoxN, vec3(1.0, 2.0, 3.0)) * 0.173);
        // the crystals, which polish brings out
        colN *= 1.0 + (stGranite(fp + off, pxg, h * 7.0) - 1.0) * (1.0 + 0.35 * grPolish);
        // mica: a flake in a few cells of the finest grain, each tilted its own way, for a raking sun to catch
        {
          vec2 mq = (fp + off) * 260.0;
          float mh = lrHash12(floor(mq) + h * 19.0);
          float mk = 1.0 - smoothstep(1.0, 2.5, pxm * 260.0);
          if (mh < 0.09 && mk > 0.0) {
            float md = length(fract(mq) - 0.5 - (vec2(fract(mh * 53.0), fract(mh * 91.0)) - 0.5) * 0.3);
            grGlint = smoothstep(0.32, 0.18, md) * mk * grNear * (1.0 - 0.7 * grPolish);
            grGlT = (vec2(fract(mh * 37.0), fract(mh * 71.0)) - 0.5) * 1.3;
          }
        }
        // chisel work, rubbed away where feet go and stopping short of the arrises: walling below the lane is pointed
        // in short diagonal strokes that turn across the stone (錾); treads, plinths and the deck are axed in fine
        // parallel lines (斩凿)
        float topY = vLrWP.y - vBoxP.y + 0.5 * vScale.y;
        float walling = upright * step(topY, ${(LAND_Y + 0.05).toFixed(2)});
        float sk = (1.0 - grPolish) * smoothstep(0.015, 0.035, edge) * grNear;
        if (sk > 0.0) {
          vec2 sl;
          float g;
          if (walling > 0.5) {
            float turn = fp.x < (fract(h * 4.3) - 0.5) * fs.x * 0.6 ? 1.0 : -1.0;
            float ang = (0.55 + 0.5 * fract(h * 9.1)) * turn;
            g = stStrokes(fp + off * 0.5, vec2(cos(ang), sin(ang)), 55.0 + 25.0 * fract(h * 2.9), 60.0, pxm, h * 13.0 + fsd, sl);
          } else {
            g = stStrokes(fp + off * 0.5, longX ? vec2(0.0, 1.0) : vec2(1.0, 0.0), 170.0, 3.0, pxm, h * 13.0 + fsd, sl);
          }
          tiltN += sl * 0.45 * sk;
          colN *= 1.0 - 0.04 * g * sk;
        }
        // all of what follows lies within ten centimetres of an arris; the open face of the block skips it
        if (edge < 0.1) {
          // the arrises: worn round over some runs and nearly sharp over others, chipped out here and there. Keyed by
          // the arris itself (its axis and the signs either side), so the two faces meeting there agree
          vec3 sg = sign(vBoxP + 1e-6);
          float kx = dot(sg * (1.0 - lB), vec3(1.0, 3.0, 9.0)) + dot(lB, vec3(27.0, 54.0, 81.0));
          float ky = dot(sg * (1.0 - lT), vec3(1.0, 3.0, 9.0)) + dot(lT, vec3(27.0, 54.0, 81.0));
          float minDim = min(vScale.x, min(vScale.y, vScale.z));
          vec2 cN = vec2(lrNoise(vec2(fp.y * 9.0 + kx * 1.3, h * 17.0)), lrNoise(vec2(fp.x * 9.0 + ky * 1.3, h * 17.0)));
          // a chip runs out to nothing at its ends, and many arrises have none. The arrises round a narrow top (a tread,
          // a cap) are worn round by feet rather than knocked out; both faces at an arris agree on which those are
          vec2 cS = smoothstep(0.7, 0.8, cN + 0.04 * vVar.y) * step(fract(vec2(kx, ky) * 0.37 + h * 5.1), vec2(0.6));
          vec2 topA = an.y > 0.5 ? vec2(1.0) : vec2(0.0, step(0.0, fp.y));
          cS *= 1.0 - 0.85 * step(min(vScale.x, vScale.z), 1.3) * topA;
          vec2 cD = (0.012 + 0.028 * vec2(lrNoise(vec2(fp.y * 23.0 + kx, h * 3.0 + 1.7)), lrNoise(vec2(fp.x * 23.0 + ky, h * 3.0 + 1.7)))) * clamp(minDim / 0.4, 0.3, 1.0) * cS;
          vec2 rw = 0.004 + 0.022 * vec2(lrNoise(vec2(fp.y * 7.0 + kx, h * 9.0)), lrNoise(vec2(fp.x * 7.0 + ky, h * 9.0)));
          rw += (longX ? vec2(0.0, 1.0) : vec2(1.0, 0.0)) * 0.02 * grPolish;
          vec2 rnd = 1.0 - smoothstep(vec2(0.0), rw + 0.012, fe);
          vec2 inC = step(0.003, cD) * (1.0 - smoothstep(cD - 0.004, cD, fe));
          vec2 lip = step(0.003, cD) * smoothstep(cD - 0.008, cD - 0.002, fe) * (1.0 - smoothstep(cD, cD + 0.004, fe));
          vec2 fct = vec2(lrNoise(vec2(fp.y * 40.0, kx + h * 3.0)), lrNoise(vec2(fp.x * 40.0, ky + h * 3.0)));
          tiltN += sign(fp) * (rnd * rnd * 1.2 * (1.0 - inC) + inC * (0.35 + 0.4 * step(0.5, fct)));
          tiltN += vec2(inC.y * (fct.y - 0.5), inC.x * (fct.x - 0.5)) * 1.1;
          // spalled corners: a shell-shaped bite at the odd corner, rippled like a conchoidal break
          float kc = dot(sg, vec3(1.0, 3.0, 9.0));
          float sh = lrHash12(vec2(kc * 7.1, h * 91.0 + 3.0));
          float sR = step(sh, 0.1 + 0.1 * vVar.y) * (0.03 + 0.06 * fract(sh * 13.1)) * clamp(minDim / 0.45, 0.35, 1.0);
          float spall = 0.0;
          if (sR > 0.0) {
            float ds = length(fe);
            float rS = sR * (0.8 + 0.35 * lrNoise(vec2(atan(fe.y, fe.x + 1e-4) * 3.0, kc + h * 9.0)));
            spall = 1.0 - smoothstep(rS - 0.003, rS + 0.002, ds);
            tiltN += normalize(sign(fp + 1e-6)) * spall * (0.6 + 0.35 * sin(ds * 260.0 + h * 9.0 + 2.0 * lrNoise(fe * 60.0)));
            lip += vec2(smoothstep(rS - 0.008, rS - 0.001, ds) * (1.0 - smoothstep(rS, rS + 0.004, ds)));
          }
          // a break is fresh stone, a little paler and rougher than the weathered face around it
          float brk = max(max(inC.x, inC.y), spall);
          colN = mix(colN, colN * vec3(1.03, 1.025, 1.02), brk);
          colN *= 1.0 - 0.14 * clamp(lip.x + lip.y, 0.0, 1.0);
          grR = mix(grR, 0.93, brk);
          // the joint: a dark recess a centimetre or so wide on walling faces, a paler worn arris on treads; moss in it
          // where damp, near the water or facing north
          float jw = 0.005 + 0.008 * lrNoise(vec2((fe.x < fe.y ? fp.y : fp.x) * 6.0, h * 31.0));
          // an upright face's top arris is mostly an open arris (a nosing, a cap's edge), not a joint: the joint above a
          // course reads from the underside of the stone on it
          float eJ = min(fe.x, an.y < 0.5 && fp.y > 0.0 ? 1.0 + fe.y : fe.y);
          float jd = max(1.0 - smoothstep(jw * 0.35, jw, eJ), 0.3 * (1.0 - smoothstep(jw * 0.35, jw, edge))) * (1.0 - 0.7 * brk);
          colN *= 1.0 - jd * mix(0.25, 0.62, upright);
          grAO = mix(1.0, 0.45, jd * upright * grNear);
          float north = smoothstep(0.1, -0.6, nG.z) * upright;
          float mn = lrNoise(vLrWP.xz * 4.0 + vLrWP.y * 5.0) * 0.6 + lrNoise(vec2(dot(fp, vec2(1.0)) * 13.0, h * 9.0)) * 0.4;
          float wantM = clamp(0.25 * vVar.y + 0.4 * north + 0.7 * smoothstep(${(LAND_Y - 0.1).toFixed(2)}, ${(LAND_Y - 1.2).toFixed(2)}, vLrWP.y), 0.0, 1.0);
          jm = (1.0 - smoothstep(0.0, jw + 0.004 + 0.018 * mn * wantM, edge)) * smoothstep(0.55, 0.8, mn * 0.55 + wantM * 0.6) * (1.0 - grPolish) * upright;
        }
      }
      col = mix(col * darkF, colN, grNear);
      if (vUv.x > 3.5) {
        // carved work: the chisel leaves no even face, dirt and damp lie in its hollows, hands and weather pale the proud parts
        float sky = clamp(vUv.y, 0.0, 1.0), nk = lrNoise(vBoxP.zy * 23.0 + vBoxP.x * 31.0 + h * 40.0);
        col *= mix(0.4, 1.12, smoothstep(0.35, 1.0, sky + (nk - 0.5) * 0.16)) * (0.86 + 0.26 * nk);
        grAO = 0.35 + 0.65 * sky; grPolish *= 0.4;
      }
      // a drum under a post: greyer for the hands, brooms and splashed water of the lane, its foot damp
      if (vVar.z > 0.5) col *= vec3(0.6, 0.6, 0.57) * mix(0.55, 1.0, smoothstep(-0.5, 0.1, vBoxP.y / vScale.y + 0.3 * (lrNoise(vBoxP.xy * 14.0) - 0.5)));
      grTilt = mix(tiltF, tiltN, grNear);
      // run-off under each block's top edge on upright faces: dark streaks hanging from the overhang above
      float side = 1.0 - bxW.y;
      float down = 0.5 * vScale.y - vBoxP.y;
      float sa = dot(vLrWP, vWT);
      float col1 = smoothstep(0.45, 0.8, lrNoise(vec2(sa * 3.1, h * 40.0)) * 0.7 + lrNoise(vec2(sa * 11.0, h * 13.0)) * 0.3);
      float streak = col1 * smoothstep(0.25 + 0.6 * h, 0.0, down) * side * smoothstep(0.6, 0.85, vWB.y);
      col *= 1.0 - 0.4 * streak;
      // damp: the courses below the lane darken toward the water, a green-black band of algae at the waterline
      float wl = vLrWP.y;
      float damp = smoothstep(${LAND_Y.toFixed(2)}, 0.15, wl + (lrNoise(vLrWP.xz * 0.9 + wl * 0.5) - 0.5) * 0.3);
      col *= mix(1.0, 0.62, damp);
      float alg = smoothstep(0.55, 0.0, wl + (lrNoise(vLrWP.xz * 1.3 + wl) - 0.5) * 0.25) * step(-0.6, wl);
      col = mix(col, col * vec3(0.42, 0.48, 0.38), alg * 0.85);
      // moss in the joints and on the tops of old stones, kept off the walked line
      float moss = smoothstep(0.62, 0.8, lrNoise(vLrWP.xz * 0.7 + vLrWP.y * 0.4) * 0.6 + lrNoise(vLrWP.xz * 3.1) * 0.4) * vVar.y;
      moss *= smoothstep(0.06, 0.0, edge) + 0.5 * topW * (1.0 - grPolish) + 0.4 * damp;
      moss = clamp(max(moss, jm * grNear), 0.0, 1.0);
      vec3 mossC = mix(vec3(0.055, 0.085, 0.022), vec3(0.15, 0.19, 0.05), lrNoise(vLrWP.xz * 11.0 + vLrWP.y * 9.0));
      col = mix(col, mossC, moss * 0.8);
      // crustose lichen: pale grey-green rosettes, and a few rust-orange ones, on the drier faces
      vec2 lq = vec2(sa, dot(vLrWP, vWB)) * (1.0 - bxW.y) + vLrWP.xz * bxW.y;
      float l1 = lrNoise(lq * 16.0 + h * 17.0), l2 = lrNoise(lq * 45.0 + 3.0);
      float lich = smoothstep(0.72, 0.8, l1 * 0.7 + l2 * 0.3) * smoothstep(0.45, 0.7, lrNoise(lq * 1.3 + h * 5.0));
      lich *= (1.0 - damp) * (0.35 + 0.65 * vVar.y) * (1.0 - grPolish);
      col = mix(col, mix(vec3(0.45, 0.47, 0.43), vec3(0.4, 0.3, 0.17), step(0.9, h2)), lich * 0.32);
      diffuseColor.rgb = col;
      grR = mix(grR, 0.55, max(alg, damp * 0.5));
      grR = mix(grR, 0.56 - 0.1 * grPolish, topW * (0.3 + 0.7 * grPolish));
      grR = mix(grR, 0.95, moss * 0.6);
    }`,
    normal: /* glsl */ `
    if (!LR_MIRROR) {
      vec3 nb = boxTex1(tGranN, vBoxP, vBoxN, 1.3, vec2(vGrH.x * 7.13 + vVar.w * 3.1, vGrH.y * 3.71)).xyz * 2.0 - 1.0;
      nb.xy = nb.xy * (0.6 - 0.3 * grPolish) + grTilt;
      normal = boxNormal(normal, nb, 1.0);
    }
    roughnessFactor = grR;`,
    light: /* glsl */ `
    {
      // deep in a joint neither sky nor sun reaches (the shadow map is too coarse to know)
      reflectedLight.indirectDiffuse *= grAO;
      reflectedLight.directDiffuse *= mix(1.0, grAO, 0.8);
      reflectedLight.directSpecular *= grAO;
      // mica: a flake flashes when it lies square to the half-way between sun and eye; only a raking sun makes that
      // likely for flakes lying near the face
      if (grGlint > 0.0 && uSunDir.y > 0.02) {
        float ndl = dot(lrNW, uSunDir);
        float graze = smoothstep(0.0, 0.08, ndl) * (1.0 - smoothstep(0.25, 0.6, ndl));
        vec3 nf = normalize(lrNW + vWT * grGlT.x + vWB * grGlT.y);
        float gs = pow(max(dot(nf, normalize(uSunDir + normalize(cameraPosition - vLrWP))), 0.0), 500.0);
        reflectedLight.directSpecular += uSunCol * (lrShadow * grGlint * graze * gs * 9.0);
      }
    }`,
  }, {
    uniforms: { tGranC: { value: T('granular_concrete_diff') }, tGranN: { value: T('granular_concrete_nor') }, tWornC: { value: T('concrete_floor_worn_001_diff') }, tMacro: { value: T('rock_boulder_dry_diff') } },
    fragHead: `uniform sampler2D tGranC, tGranN, tWornC, tMacro; varying vec2 vGrH;
    float grR = 0.85, grNear = 0.0, grPolish = 0.0, grGlint = 0.0, grAO = 1.0; vec2 grTilt = vec2(0.0), grGlT = vec2(0.0);
    vec3 grDx, grDy;
    // boxTex for a box: every face lies square to one axis, so one fetch on that face's plane is the whole blend. The
    // gradients come from the box position, which runs on unbroken over an arris, so no seam of blur at the edges
    vec4 boxTex1(sampler2D t, vec3 p, vec3 n, float s, vec2 off) {
      vec3 a = abs(n);
      bool X = a.x > max(a.y, a.z), Y = !X && a.y > a.z;
      bxW = X ? vec3(1.0, 0.0, 0.0) : (Y ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
      vec2 uv = X ? p.zy : (Y ? p.xz : p.xy), gx = X ? grDx.zy : (Y ? grDx.xz : grDx.xy), gy = X ? grDy.zy : (Y ? grDy.xz : grDy.xy);
      return textureGrad(t, uv / s + off * (X ? 1.0 : (Y ? 1.3 : 0.7)), gx / s, gy / s);
    }
    ${GRANITE}${CHISEL}`,
    vertexHead: 'varying vec2 vGrH;',
    // a turned stone (uv.x over 2, drumGeometry): its side unrolled into a flat face as long as its girth
    // a carved stone (uv.x over 3, carved.js): no block's face, so none of its arrises; uv.y the sky its carving leaves it
    vertexAfter: `
    if (uv.x > 3.5) vScale = vec3(40.0);
    else if (uv.x > 1.5) {
      vec3 up = normalize(mat3(modelMatrix) * instanceMatrix[1].xyz);
      vScale.x = 40.0;
      vBoxP = vec3((uv.x - 2.0) * 3.1416 * vScale.z, position.y * vScale.y, 0.5 * vScale.z);
      vBoxN = vec3(0.0, 0.0, 1.0);
      vWT = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(position.z, 0.0, -position.x));
      vWB = up;
      vVar.z = 1.0;
    }`,
    vertexPre: `
    #ifdef USE_INSTANCING
      vGrH = vec2(lrHash12(instanceMatrix[3].xz * 1.37 + instanceMatrix[3].y * 2.11), lrHash12(instanceMatrix[3].zx * 0.73 + instanceMatrix[3].y * 5.3 + 11.0));
      // slabs laid over one another at a corner share a top plane, and each now has its own bed colour: lift each
      // top by its own couple of millimetres so they never fight for the pixel
      if (position.y > 0.0) transformed.y += (vGrH.x - 0.5) * 0.006 / max(length(instanceMatrix[1].xyz), 0.01);
    #else
      vGrH = vec2(0.5);
    #endif
    `,
    snow: 1,
  });
  return { granite };
}
