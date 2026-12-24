// The roofs: grey tile near and far, ridges, eaves and their drip tiles.
import * as THREE from 'three';
import { patch } from '../../../engine/patch.js';
import { TILE_LOD_BAND, EAVE_NEAR } from '../state.js';
import { surface } from './surface.js';

export function makeRoof() {
  // tiles: rows of small grey clay tiles laid 压七露三; the steps between tiles are drawn on the row from its length
  // (vVar.y m). vVar.x = 0 pan (concave), 1 cover (convex), its fraction x2 the row's sag (m, the roof's concave curve);
  // vVar.z = tone, vVar.w = lichen
  const TILE_SAG = /* glsl */ `
  float tSag = fract(aVar.x) * 2.0;
  float tSy = length(instanceMatrix[1].xyz);
  `;
  // the rows' gentle waviness, one smooth field over the whole roof so pans and covers rise together; never below
  // the laid line, so the boarding under the tiles stays under them
  const TILE_WAVE = /* glsl */ `
  float tlWave(vec3 p) { return 0.035 * lrNoise(p.xz * 0.35 + p.y * 0.2) + 0.015 * lrNoise(p.xz * 1.1 + 5.0); }
  float tlSnake(vec3 p) { return 0.05 * (lrNoise(p.xz * 0.32 + p.y * 0.45 + 31.0) - 0.5); }
  // sag, lift and sideways drift of a row at v along it (none at its ends)
  vec3 tlLie(vec3 p, float v) { return vec3(4.0 * v * (1.0 - v), vec2(tlWave(p), tlSnake(p)) * smoothstep(0.0, 0.15, v) * smoothstep(1.0, 0.85, v)); }
  `;
  const tileFrag = {
    map: /* glsl */ `
    {
      float L = max(vVar.y, 0.1);
      float s = vUv.y * L / 0.075;
      float f = fract(s);
      float w = fwidth(s);
      // each tile's lower lip throws a thin shadow onto the one below it; resolved only while the step is a few px
      // (its mean over what the pixel covers: taken at a point, tiles of two or three pixels beat against them in rings)
      float bw = w * 1.7 + 0.1, a0 = s - 0.5 * bw + 0.1, a1 = a0 + bw;
      float lip = 1.0 - (floor(a1) * 0.15 + min(fract(a1), 0.15) - floor(a0) * 0.15 - min(fract(a0), 0.15)) / bw;
      float res = smoothstep(0.7, 0.25, w);
      float th = lrHash12(vec2(floor(s), floor(vVar.z * 997.0)));
      float res2 = smoothstep(0.4, 0.15, w);
      float cover = step(0.5, vVar.x);
      vec3 col = vec3(0.066, 0.068, 0.073) * (0.8 + 0.35 * vVar.z) * mix(1.0, 0.72 + 0.56 * th, res);
      // a few tiles replaced: newer and browner, or green with age
      col = mix(col, vec3(0.11, 0.098, 0.088), step(0.978, th) * res2);
      col = mix(col, vec3(0.058, 0.066, 0.05), step(0.95, th) * step(th, 0.978) * res2 * 0.6);
      col *= mix(0.4, 1.14, lip);
      // covers bleached on their crowns, pans dark down their channels
      float ax = min(abs(vUv.x - 0.5) * 2.0, 1.0);
      // (laid flat, a pan runs from crown to crown: the same rows drawn over it as the two lowest waves of their profile,
      // each let go as it nears two pixels, which is all that rows a few pixels wide can show without beating against them)
      float rw = length(vec2(dFdx(vUv.x), dFdy(vUv.x))), rm1 = smoothstep(0.42, 0.22, rw), rm2 = smoothstep(0.25, 0.1, rw), rp = 6.2831853 * vUv.x;
      col *= mix(cover > 0.5 ? mix(1.32, 0.6, ax * ax) : mix(0.62, 1.0, ax * ax), 0.71 + 0.5 * rm1 * cos(rp) + 0.14 * rm2 * cos(2.0 * rp), vRowF);
      tlRow = sin(rp) * rm1;
      // lichen and soot in patches; moss creeping up the channels from the eave on old roofs
      // (tile by tile, thicker toward the middle of a patch, and grey: a flat pale coat over the rows reads as a stain)
      float lich = smoothstep(0.5, 0.8, lrNoise(vLrWP.xz * 0.8 + vLrWP.y) * 0.6 + lrNoise(vLrWP.xz * 4.0) * 0.4);
      lich *= mix(0.45, smoothstep(1.0 - lich * 0.75, 1.05 - lich * 0.75, lrHash12(vec2(th * 91.0, floor(s) + 3.0))), res2);
      col = mix(col, col * 1.5 + vec3(0.012, 0.013, 0.012), lich * 0.7 * vVar.w);
      float moss = (1.0 - cover) * mix(1.0, 0.3 - 0.3 * rm1 * cos(rp), vRowF) * smoothstep(1.6, 0.1, vUv.y * L) * smoothstep(0.4, 0.75, lrNoise(vLrWP.xz * 1.7)) * vVar.w;
      col = mix(col, vec3(0.055, 0.075, 0.03), moss * 0.75);
      col = mix(col, col * 0.72, smoothstep(0.5, 0.85, lrNoise(vLrWP.xz * 0.35 + 9.0)) * 0.5);
      // what reads from across the canal: drifts of dust and lichen, damp darkening the last metre or two above the
      // eave, a line of moss where the slope meets the ridge or a wall, and here and there a patch of newer tiles
      float al = vUv.y * L, fromTop = L - al;
      float across = dot(vTO.xyz, vWT);
      vec2 rq = vec2(across, al);
      // the dust runs down the slope with the rain, in long uneven tongues; it lightens the rows and keeps their relief
      float dust = smoothstep(0.42, 0.72, lrFbm(rq * vec2(0.62, 0.13) + vTO.y * 0.1 + 17.0)) * (0.7 + 0.3 * lrNoise(rq * vec2(3.1, 0.5)));
      col *= 1.0 + dust * (0.16 + 0.24 * vVar.w) * vec3(1.0, 0.98, 0.94);
      float dampE = smoothstep(1.6, 0.15, al) * (0.5 + 0.5 * lrNoise(vec2(across * 0.6, 3.0)));
      col *= 1.0 - 0.32 * dampE * (0.4 + 0.6 * vVar.w);
      float topM = smoothstep(0.45, 0.05, fromTop) * smoothstep(0.4, 0.65, lrNoise(vec2(across * 1.4, 7.0)));
      // (a wall's coping is all within reach of its ridge: a line of moss there, not a coat)
      col = mix(col, vec3(0.045, 0.062, 0.025), topM * vVar.w * mix(0.35, 0.8, smoothstep(0.6, 1.6, L)));
      float ph = lrHash12(floor(vec2(across / 0.82, floor(s) / 9.0)) + floor(vTO.y * 3.0) * 13.1);
      // (tile by tile at its edges, as they are laid in among the old)
      col = mix(col, vec3(0.088, 0.083, 0.077) * (0.85 + 0.3 * th), step(0.976, ph + 0.012 * (lrHash12(vec2(floor(s), floor(across / 0.205))) - 0.5)) * step(0.3, th) * mix(0.7, 0.4 * res2, vRowF));
      // no two rows quite of an age: where their relief is too fine to draw, each still has its own tone, and bands of a
      // few of them run down the slope (being uneven, they have nothing to beat against the pixels with)
      col *= 1.0 + (vTO.w - 0.5) * 0.6 * vRowF * smoothstep(0.8, 0.4, rw);
      col *= mix(1.0, 0.68 + 0.4 * lrNoise(vec2(across * 2.3, al * 0.16 + vTO.y)) + 0.24 * lrNoise(vec2(across * 0.8 + 5.0, al * 0.3)), vRowF * 0.75);
      diffuseColor.rgb = col;
      // the tilt of a tile from its upper end to its lower, meaned the same way
      float f0 = fract(s - 0.5 * bw), f1 = fract(s + 0.5 * bw);
      tlLip = 0.5 * (f1 - f1 * f1 - f0 + f0 * f0) / bw;
    }`,
    normal: /* glsl */ `
    if (!LR_MIRROR) {
      // tilt each tile toward the eave a little more at its lower end (the sawtooth of overlapping tiles)
      vec3 sl = normalize((viewMatrix * vec4(-vWB, 0.0)).xyz);
      normal = normalize(normal + sl * 0.34 * tlLip);
      #ifdef LAMP_ROOF
        lrRoof = normalize(cross(vWB, vWT)); if (lrRoof.y < 0.0) lrRoof = -lrRoof;
      #endif
      // the waviness shades the rows: tilt by the slope of the field that lifts them, a little exaggerated (far off,
      // where a row is a few pixels across, the slope is taken at the strip's corners instead)
      #ifdef TILE_FAR
        vec3 g = vTlG;
      #else
        float e = 0.3;
        float h0 = tlWave(vLrWP);
        vec3 g = vWT * (tlWave(vLrWP + vWT * e) - h0) / e + vWB * (tlWave(vLrWP + vWB * e) - h0) / e;
      #endif
      // where the rows have been laid flat they are lit as the slope they make up, leaning to either side of each crown
      if (vRowF > 0.0) {
        lrSelf = 1.0 + 3.0 * vRowF;
        vec3 pn = normalize(cross(vWB, vWT));
        normal = normalize(mix(normal, normalize((viewMatrix * vec4((pn.y < 0.0 ? -pn : pn) + vWT * (0.7 * tlRow) - vWB * (0.34 * tlLip) - g * 1.6, 0.0)).xyz), vRowF));
      }
      normal = normalize(normal - (viewMatrix * vec4(g * 2.5, 0.0)).xyz);
      // fired clay has next to no sheen in the sun until rain wets it or snow lies on it: with it, a slope facing a low
      // sun lay as pale and flat as sand
      lrSheen = mix(0.3, 1.0, max(uWet, uSnow));
    }`,
  };
  const tileOpts = {
    key: 'tile', roof: true, fragHead: `float tlLip = 0.0, tlRow = 0.0; varying vec4 vTO; varying float vRowF; ${TILE_WAVE}`, snow: 1.3, wet: 1,
    vertexHead: `uniform float uTileLod; varying vec4 vTO; varying float vRowF; ${TILE_WAVE}`,
    // pan tiles turn the arc over (concave); cover tiles keep it. The whole row sags into the roof's curve, and lifts
    // a little in the roof's waviness (not at its ends, where the drips and the ridge meet it)
    vertexPre: `{
      ${TILE_SAG}
      // near rows and far rows are two draws of the same instances; each keeps its own and folds the others to a point.
      // Where a row changes over is spread across a band, so the change never runs along the town as a line
      #ifdef USE_INSTANCING
        vec3 tO = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        bool tFar = distance(tO, uViewPos) > uTileLod + ${TILE_LOD_BAND.toFixed(1)} * lrHash12(tO.xz * 3.1 + tO.y);
      #else
        bool tFar = false;
      #endif
      #ifdef TILE_FAR
        if (!tFar) transformed *= 0.0;
      #else
        if (tFar) transformed *= 0.0;
      #endif
      if (aVar.x < 0.5) transformed.y = 1.0 - transformed.y;
      // far off, where a pan and its cover share a few pixels, how much of the pan its cover hides changes from pixel to
      // pixel and the whole roof breaks into rings: there the rows lie down into the slope they make up, and are drawn on it
      vRowF = 0.0;
      #ifdef USE_INSTANCING
      {
        // from one row to the next in pixels, square to the rows as the eye sees them: a slope seen aslant closes them up
        // long before it is far (a cover is narrower than a pan; both go by the pan's width, or they would part)
        vec3 tV = uViewPos - tO, tX = mat3(modelMatrix) * instanceMatrix[0].xyz, tZ = normalize(mat3(modelMatrix) * instanceMatrix[2].xyz);
        float tD = max(length(tV), 1.0), tW = length(tX), tB = dot(tV, tZ) / tD;
        float tP = tW * (aVar.x < 0.5 ? 1.0 : 1.4) * abs(dot(tV, cross(tX / tW, tZ))) / (tD * sqrt(max(1.0 - tB * tB, 1e-3))) * uPxM / tD;
        // (the pans alone cover the slope, edge to edge: they rise level and the covers sink beneath them, then go. Sunk
        // rather than drawn in: a cover squeezed to a sliver is lit from outside its own edges, and sparkles)
        float tK = smoothstep(5.5, 8.5, tP);
        vRowF = 1.0 - tK;
        if (aVar.x < 0.5) { transformed.x *= mix(1.02, 1.14, tK); transformed.y = mix(0.8, transformed.y, tK); }
        else if (tK < 0.1) transformed *= 0.0;
        else { transformed.x *= mix(0.7, 1.0, tK); transformed.y = mix(-1.0, transformed.y, tK); }
      }
      #endif
      #ifndef USE_INSTANCING
        transformed.y -= tSag * 4.0 * uv.y * (1.0 - uv.y) / max(tSy, 1e-4);
      #endif
      #ifdef USE_INSTANCING
        vTO = vec4(instanceMatrix[3].xyz, lrHash12(instanceMatrix[3].xz * 7.3 + instanceMatrix[3].y));
        vec3 tWp = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        vec3 tL = tlLie(tWp, uv.y);
        #ifndef TILE_FAR
          // a near row that lies flat bends where the far rows bend: beside one of them its curve left a crack a finger
          // wide, and the sunlit bed under the tiles glittered through
          if (vRowF > 0.0) {
            float tQ = min(floor(uv.y * 4.0), 3.0) * 0.25;
            vec3 tAx = instanceMatrix[2].xyz;
            tL = mix(tL, mix(tlLie(tWp + tAx * (tQ - uv.y), tQ), tlLie(tWp + tAx * (tQ + 0.25 - uv.y), tQ + 0.25), (uv.y - tQ) * 4.0), vRowF);
          }
        #endif
        transformed.y += (tL.y - tSag * tL.x) / max(tSy, 1e-4);
        #ifdef TILE_FAR
          float tH0 = tlWave(tWp);
          vec3 tT = normalize(mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0)), tB = normalize(mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
          vTlG = tT * (tlWave(tWp + tT * 0.3) - tH0) / 0.3 + tB * (tlWave(tWp + tB * 0.3) - tH0) / 0.3;
        #endif
        transformed.x += tL.z / max(length(instanceMatrix[0].xyz), 1e-4);
      #else
        vTO = vec4(0.0);
        #ifdef TILE_FAR
          vTlG = vec3(0.0);
        #endif
      #endif
    }`,
    beginNormal: `{
      ${TILE_SAG}
      if (aVar.x < 0.5) objectNormal.x = -objectNormal.x;
      objectNormal.z += tSag * 4.0 * (1.0 - 2.0 * uv.y) / max(tSy, 1e-4) * objectNormal.y;
    }`,
    // across the rows and up them, the same all over a row: taken by the face's own lie, as for a block, they swung round
    // to the row's length and its height at either edge of its arc, and the slope's plane with them
    vertexAfter: `
    #ifdef USE_INSTANCING
      vWT = normalize(mat3(modelMatrix) * instanceMatrix[0].xyz); vWB = normalize(mat3(modelMatrix) * instanceMatrix[2].xyz);
    #endif`,
  };
  const tileParams = { roughness: 0.68, side: THREE.DoubleSide };
  const tile = surface('tile', tileParams, tileFrag, tileOpts);
  const FAR_HEAD = '#define TILE_FAR\nvarying vec3 vTlG;\n';
  const tileFar = surface('tileFar', tileParams, tileFrag, { ...tileOpts, vertexHead: FAR_HEAD + tileOpts.vertexHead, fragHead: FAR_HEAD + tileOpts.fragHead });

  // ridges and wall caps: tiles stood on edge in a row (vVar.y = 1 ridge pattern, 2 the dark boarding under a roof's
  // tiles); vVar.w = how much moss and lichen
  const ridge = surface('ridge', { roughness: 0.6 }, {
    map: /* glsl */ `
    if (vVar.y > 1.5) {
      diffuseColor.rgb = vec3(0.04, 0.036, 0.032);
    } else {
      vec3 col = vec3(0.058, 0.06, 0.064) * (0.9 + 0.25 * vVar.z);
      bool rX = vScale.x >= vScale.z;
      float along = rX ? vBoxP.x : vBoxP.z, acr = rX ? vBoxP.z : vBoxP.x, rh = 0.5 * min(vScale.x, vScale.z);
      float s = along / 0.05;
      float w = fwidth(s);
      float stand = smoothstep(0.0, 0.2 + w, fract(s)) * smoothstep(1.0, 0.8 - w, fract(s));
      float side = 1.0 - abs(vBoxN.y);
      col *= mix(1.0, mix(0.55, 1.12, stand), side * vVar.y * smoothstep(0.7, 0.3, w));
      float edge = boxEdge(vBoxP, vScale);
      col *= mix(0.7, 1.0, smoothstep(0.0, 0.03, edge));
      if (vBoxN.y > 0.7 && rh > 0.045 && max(vScale.x, vScale.z) > 0.5) {
        // seen from above, as it mostly is: a line of round-backed tiles bedded along the middle, each lapped over the
        // next, with the course they lie on showing either side; on a broad verge short tiles lie across instead
        bool lay = rh > 0.21; float c = lay ? 0.105 : min(rh * 0.8, 0.12), u = lay ? fract(along / 0.21) * 2.0 - 1.0 : acr / c;
        float j = lay ? (rh - abs(acr)) / 0.2 : along / 0.23 + 0.37 * vVar.z, jw = fwidth(j), nearJ = smoothstep(0.55, 0.12, jw), uw = fwidth(lay ? along / 0.105 : u), nearU = smoothstep(1.3, 0.35, uw);
        float on = smoothstep(1.0 + uw, 1.0 - uw, abs(u)), f = fract(j), id = lrHash12(vec2(floor(lay ? along / 0.21 : j), 3.0 + floor(vScale.x * 91.0 + vScale.z * 57.0)));
        rgB = vec2(clamp(u, -1.0, 1.0) * 0.85 * on * nearU, (f - 0.35) * 0.22 * on * nearJ); if (lay) rgB = rgB.yx * vec2(sign(acr), 1.0);
        col *= mix(1.0, 0.78 + 0.5 * id, on * nearJ);
        col *= 1.0 - 0.62 * smoothstep(0.1 + jw, 0.03, f) * on * nearJ;
        col *= mix(1.0, mix(0.5, 1.14 - 0.3 * u * u, on), nearU);
        if (rX) rgB = rgB.yx;
      }
      float lich = smoothstep(0.62, 0.82, lrNoise(vLrWP.xz * 1.1 + vLrWP.y * 2.0));
      col = mix(col, vec3(0.14, 0.14, 0.12), lich * 0.35 * step(0.5, vBoxN.y + 0.4));
      // moss in cushions along the ridge and down its foot, thicker on old roofs
      float rm = smoothstep(0.5, 0.72, lrNoise(vLrWP.xz * 1.7 + vLrWP.y * 3.0) * 0.7 + lrNoise(vLrWP.xz * 6.0) * 0.3);
      rm *= vVar.w * (step(0.5, vBoxN.y) + 0.7 * smoothstep(0.5 * vScale.y, -0.5 * vScale.y, vBoxP.y) * (1.0 - abs(vBoxN.y)));
      col = mix(col, vec3(0.05, 0.068, 0.026), clamp(rm, 0.0, 1.0) * 0.85);
      diffuseColor.rgb = col;
    }`,
    // (rgB: how far the top leans, along x and along z of the piece)
    normal: 'lrSheen = mix(0.3, 1.0, max(uWet, uSnow)); if (dot(rgB, rgB) > 0.0) normal = normalize(normal + mat3(viewMatrix) * (vWT * rgB.x + vWB * rgB.y));',
  }, { snow: 1.3, fragHead: 'vec2 rgB = vec2(0.0);' });

  // fired clay pieces: the eave drips and caps, the upturned ends. Selected per instance from one merged geometry
  // (aPart.x = the piece, aVar.x = which to keep)
  const clayFrag = {
    map: /* glsl */ `
    {
      vec3 col = vec3(0.064, 0.066, 0.071) * (0.82 + 0.35 * vVar.z);
      col *= 0.88 + 0.26 * lrHash12(floor(vLrWP.xz * 7.0 + vLrWP.y * 3.0));
      float lich = smoothstep(0.6, 0.82, lrNoise(vLrWP.xz * 1.3 + vLrWP.y * 2.0));
      col = mix(col, vec3(0.15, 0.15, 0.13), lich * 0.45 * vVar.w);
      // the face of each piece a little lighter where it has weathered
      col *= 1.0 + 0.25 * smoothstep(0.5, 0.9, -vBoxN.z);
      #ifdef NEAR_SET
        // pressed clay close to: soot, damp and moss in the hollows, the crests rubbed pale; grit in the paste
        float rel = vUv.x;
        float g1 = lrNoise(vLrWP.xy * 190.0 + vLrWP.z * 170.0), g2 = lrNoise(vLrWP.xy * 47.0 + vLrWP.z * 41.0);
        col *= mix(0.42, 1.5, smoothstep(0.05, 0.75, rel)) * (0.8 + 0.4 * g2) * (0.86 + 0.28 * g1);
        col = mix(col, vec3(0.19, 0.185, 0.165), smoothstep(0.55, 0.95, rel) * smoothstep(0.35, 0.7, g2) * 0.5);
        col = mix(col, mix(vec3(0.03, 0.045, 0.016), vec3(0.09, 0.12, 0.035), g1), smoothstep(0.45, 0.05, rel) * smoothstep(0.35, 0.7, lrNoise(vLrWP.xz * 5.0)) * (0.3 + 0.6 * vVar.w));
        clR = mix(0.92, 0.6, smoothstep(0.2, 0.9, rel)) + 0.1 * (g1 - 0.5);
      #endif
      diffuseColor.rgb = col;
    }`,
    normal: 'roughnessFactor = clR; lrSheen = mix(0.35, 1.0, max(uWet, uSnow));',
  };
  const clayOpts = { snow: 1, fragHead: 'float clR = 0.62;', vertexHead: 'attribute vec2 aPart;', vertexPre: 'if (abs(aPart.x - aVar.x) > 0.5) transformed *= 0.0;' };
  const clay = surface('clay', { roughness: 0.62 }, clayFrag, clayOpts);
  const eave = surface('eave', { roughness: 0.62 }, clayFrag, { ...clayOpts, nearR: EAVE_NEAR });
  const eaveNear = surface('eaveNear', { roughness: 0.62, side: THREE.DoubleSide }, clayFrag, { ...clayOpts, nearR: EAVE_NEAR, nearSet: true });
  return { tile, tileFar, ridge, clay, eave, eaveNear };
}
