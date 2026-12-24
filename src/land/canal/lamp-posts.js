// The lamp posts along the lanes. They stand where the houses leave the bank dark and make way when one is built.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patch } from '../../engine/patch.js';
import { WIND_GLSL, GRANITE } from '../../engine/glsl.js';
import { U, markLampsDirty } from '../../engine/uniforms.js';
import { groundAssets } from '../terrain.js';
import { chamferBoxGeometry } from '../../town/kit/shapes.js';

// ---------------------------------------------------------------- lantern posts (灯杆)
// The quay lamps of a Jiangnan town: a lacquered timber post on a granite plinth, an arm out over the water on a curved
// brace with its tip turned up, and a paper lantern (冬瓜灯: cream paper on bamboo hoops, red rims, a red tassel) hung
// from an iron hook at its end. They stand on the coping at the head of every flight of water steps and along open
// quays where boats tie up, about a lamp's reach apart; only where houses stand near, never under a corridor or a
// building, and clear of a bridge's feet, where the bridge has lamps of its own
// (tall enough for the lantern to hang clear of a pleasure boat's eaves when one lies alongside)
const POST_H = 2.9, PLINTH_H = 0.26, HOOK_Z = 0.72;
const ARM_Y = PLINTH_H + POST_H - 0.17;
export const LANTERN_Y = ARM_Y - 0.045 - 0.13 - 0.31;
// uv: metres along the timber's grain; 0 where it stands upright, 1 where it lies out along the arm
export function postGeometry() {
  const parts = [];
  const add = (g, part, along) => {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    if (along) for (let i = 0; i < p.count; i++) {
      uv[i * 2] = p.getX(i) * along[0] + p.getY(i) * along[1] + p.getZ(i) * along[2] + parts.length * 0.37;
      uv[i * 2 + 1] = along[1] > along[2] ? 0 : 1;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(p.count).fill(part), 1));
    parts.push(g);
  };
  // a squared timber or stone, its arrises taken off by c
  const box = (sx, sy, sz, x, y, z, part = 0, taper = 1, c = 0.012, along = [0, 1, 0]) => {
    const g = chamferBoxGeometry(), p = g.attributes.position, n = g.attributes.normal, S = [sx, sy, sz];
    for (let i = 0; i < p.count; i++) {
      const q = [p.getX(i), p.getY(i), p.getZ(i)], m = [n.getX(i), n.getY(i), n.getZ(i)];
      for (let a = 0; a < 3; a++) q[a] = q[a] * S[a] - Math.sign(q[a]) * (1 - Math.abs(m[a])) * c;
      const k = taper === 1 ? 1 : 1 + (taper - 1) * (q[1] / sy + 0.5);
      p.setXYZ(i, q[0] * k + x, q[1] + y, q[2] * k + z);
    }
    add(g, part, along);
  };
  const lathe = (pts, n, y, part) => { const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n); g.translate(0, y, 0); add(g, part); };
  // a piece sawn to a curve, its outline in the plane of the arm (z out over the water, y up), w thick
  const sawn = (draw, w, along) => {
    const S = new THREE.Shape(); draw(S);
    const g = new THREE.ExtrudeGeometry(S, { depth: w - 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 10 });
    g.translate(0, 0, -(w - 0.012) / 2); g.rotateY(-Math.PI / 2);
    add(g, 0, along);
  };
  // the plinth: a dressed block with a turned drum on it that the post is mortised into
  box(0.34, PLINTH_H - 0.05, 0.34, 0, (PLINTH_H - 0.05) / 2, 0, 2, 0.95, 0.014);
  lathe([[0.112, -0.005], [0.136, 0.0], [0.148, 0.014], [0.148, 0.03], [0.136, 0.044], [0.11, 0.05], [0, 0.05]], 26, PLINTH_H - 0.05, 2);
  // the post, a little slimmer at the top, with an iron band where it enters the drum
  box(0.12, POST_H, 0.12, 0, PLINTH_H + POST_H / 2, 0, 0, 0.86, 0.013);
  box(0.129, 0.035, 0.129, 0, PLINTH_H + 0.07, 0, 1, 1, 0.014);
  // its cap: a square board, a small hipped roof with a hollow slope, and a turned knob
  box(0.17, 0.022, 0.17, 0, PLINTH_H + POST_H + 0.008, 0, 0, 1, 0.005, [1, 0, 0]);
  {
    const R = [[0.082, 0.019], [0.052, 0.045], [0.03, 0.085], [0.02, 0.12]], pos = [], idx = [];
    for (let e = 0; e < 4; e++) for (const [r, y] of R) for (const k of [-1, 1]) { const a = (e * Math.PI) / 2, x = r * k, z = r; pos.push(x * Math.cos(a) + z * Math.sin(a), PLINTH_H + POST_H + y, -x * Math.sin(a) + z * Math.cos(a)); }
    for (let e = 0; e < 4; e++) for (let j = 0; j < R.length - 1; j++) { const o = e * R.length * 2 + j * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(g, 0, [1, 0, 1]);
  }
  lathe([[0.02, 0], [0.024, 0.006], [0.016, 0.013], [0.026, 0.024], [0.031, 0.038], [0.026, 0.054], [0.012, 0.066], [0, 0.07]], 16, PLINTH_H + POST_H + 0.115, 0);
  // the arm, wedged through the post, its nose turned up in a curl
  sawn((S) => {
    S.moveTo(-0.13, ARM_Y - 0.042); S.lineTo(0.62, ARM_Y - 0.038); S.bezierCurveTo(0.76, ARM_Y - 0.036, 0.85, ARM_Y - 0.01, 0.875, ARM_Y + 0.075);
    S.bezierCurveTo(0.885, ARM_Y + 0.13, 0.82, ARM_Y + 0.14, 0.82, ARM_Y + 0.095); S.bezierCurveTo(0.82, ARM_Y + 0.055, 0.77, ARM_Y + 0.04, 0.7, ARM_Y + 0.04); S.lineTo(-0.13, ARM_Y + 0.042); S.closePath();
  }, 0.064, [0, 0, 1]);
  for (const x of [-1, 1]) box(0.02, 0.022, 0.05, x * 0.018, ARM_Y + 0.056, 0.064, 0, 1, 0.004, [0, 0, 1]);
  // the brace under it, bowed, tenoned into both
  sawn((S) => {
    const y0 = ARM_Y - 0.64, y1 = ARM_Y - 0.036;
    S.moveTo(0.045, y0); S.lineTo(0.052, y0 + 0.1); S.bezierCurveTo(0.09, y0 + 0.34, 0.22, y1 - 0.12, 0.42, y1); S.lineTo(0.52, y1); S.bezierCurveTo(0.3, y1 - 0.15, 0.14, y0 + 0.28, 0.1, y0 + 0.06); S.closePath();
  }, 0.046, [0, 0.8, 0.6]);
  // the iron the lantern hangs from: an eye round the arm, a hook
  {
    const P = (l, r, seg) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map((q) => new THREE.Vector3(...q))), seg, r, 6); add(g, 1); };
    P([[-0.037, ARM_Y + 0.05, HOOK_Z], [-0.041, ARM_Y, HOOK_Z], [-0.03, ARM_Y - 0.052, HOOK_Z], [0, ARM_Y - 0.066, HOOK_Z], [0.03, ARM_Y - 0.052, HOOK_Z], [0.041, ARM_Y, HOOK_Z], [0.037, ARM_Y + 0.05, HOOK_Z]], 0.0055, 22);
    P([[0, ARM_Y - 0.06, HOOK_Z], [0.012, ARM_Y - 0.075, HOOK_Z], [0, ARM_Y - 0.1, HOOK_Z], [0, ARM_Y - 0.13, HOOK_Z], [0.014, ARM_Y - 0.16, HOOK_Z], [0.0, ARM_Y - 0.178, HOOK_Z], [-0.014, ARM_Y - 0.162, HOOK_Z]], 0.0045, 22);
  }
  return mergeGeometries(parts);
}
// local origin at the lantern's centre
export function lanternGeometry() {
  const parts = [];
  const add = (g, part) => {
    g.deleteAttribute('uv');
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  // the paper drawn in between its hoops, eleven to the barrel
  const prof = [], H = 22;
  for (let i = 0; i <= H; i++) {
    const y = -0.25 + (i / H) * 0.5, t = y / 0.27;
    prof.push(new THREE.Vector2(0.15 * Math.sqrt(Math.max(1 - Math.pow(Math.abs(t), 2.6) * 0.85, 0.05)) - (i % 2 ? 0.0024 : 0), y));
  }
  add(new THREE.LatheGeometry(prof, 30), 0);
  for (const s of [-1, 1]) { const g = new THREE.LatheGeometry([[0, 0.022], [0.05, 0.022], [0.056, 0.014], [0.082, 0.012], [0.09, 0.004], [0.09, -0.012], [0.084, -0.02], [0, -0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 22); if (s < 0) g.rotateX(Math.PI); g.translate(0, s * 0.265, 0); add(g, 1); }
  { const g = new THREE.TorusGeometry(0.016, 0.003, 6, 14); g.translate(0, 0.3, 0); add(g, 1); }
  // the tassel: a knot, a bound head, two rounds of silk
  { const g = new THREE.LatheGeometry([[0, 0.02], [0.011, 0.012], [0.013, 0], [0.006, -0.01], [0.012, -0.016], [0.016, -0.028], [0.012, -0.045], [0, -0.046]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 10); g.translate(0, -0.3, 0); add(g, 2); }
  for (let k = 0; k < 22; k++) {
    const a = k * 2.39996, r = 0.0135 * Math.sqrt((k + 0.5) / 22), len = 0.15 + 0.014 * Math.sin(k * 5.3);
    const g = new THREE.CylinderGeometry(0.0024, 0.003, len, 4, 1, true); g.translate(0, -len / 2, 0); g.rotateZ(Math.cos(a) * r * 7); g.rotateX(-Math.sin(a) * r * 7); g.translate(Math.cos(a) * r, -0.34, Math.sin(a) * r);
    add(g, 2);
  }
  return mergeGeometries(parts);
}

export function postMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
  patch(mat, {
    key: 'canal-post',
    snow: 0.7,
    wet: 0.8,
    uniforms: { tPoC: { value: groundAssets.tex.rough_wood_diff }, tPoN: { value: groundAssets.tex.rough_wood_nor } },
    vertexHead: /* glsl */ `attribute float aPart; varying float vPart; varying vec3 vPL; varying vec2 vPU; varying float vPH;`,
    fragHead: /* glsl */ `varying float vPart; varying vec3 vPL; varying vec2 vPU; varying float vPH; uniform sampler2D tPoC, tPoN; float poR = 0.6; vec2 poN = vec2(0.0), poU = vec2(0.0);
${GRANITE}`,
    hooks: {
      vertex: /* glsl */ `vPart = aPart; vPL = position; vPU = uv; vPH = fract(dot(instanceMatrix[3].xz, vec2(0.37, 0.73)));`,
      map: /* glsl */ `
      {
        vec3 c;
        float poK = cameraPosition.y < 0.0 ? 0.0 : 1.0 - smoothstep(16.0, 26.0, distance(cameraPosition, vLrWP));
        if (vPart < 0.5) {
          // old lacquer over fir, gone from the arrises, from where hands go and from the foot, the wood under it grey
          // across the grain by the way each face looks, so nothing is drawn out over the arrises
          vec3 fN = abs(cross(dFdx(vPL), dFdy(vPL)));
          poU = vec2(vPU.x, fN.x > max(fN.y, fN.z) ? (vPU.y < 0.5 ? vPL.z : vPL.y) + 0.31 : vPL.x);
          vec2 uvW = vec2(poU.y / 0.8 + vPH * 7.0, poU.x / 1.36 + vPH * 3.0);
          vec3 wd = texture2D(tPoC, uvW).rgb;
          float lum = dot(wd, vec3(0.3, 0.45, 0.25)) / 0.125;
          if (poK > 0.0) poN = (texture2D(tPoN, uvW).yx * 2.0 - 1.0) * 0.9 * poK;
          float onPost = step(vPL.y, ${(PLINTH_H + POST_H).toFixed(2)}) * step(abs(vPL.z), 0.07);
          float hwP = 0.06 * mix(1.0, 0.86, clamp((vPL.y - ${PLINTH_H.toFixed(2)}) / ${POST_H.toFixed(2)}, 0.0, 1.0));
          float edge = (1.0 - smoothstep(0.004, 0.02, min(abs(abs(vPL.x) - hwP), abs(abs(vPL.z) - hwP)))) * onPost;
          float hand = smoothstep(0.8, 1.2, vPL.y) * (1.0 - smoothstep(1.4, 1.8, vPL.y)) * onPost, foot = smoothstep(0.75, 0.25, vPL.y);
          float n = lrNoise(vec2(poU.x * 2.3 + vPH * 40.0, poU.y * 19.0)) * 0.6 + lrNoise(vec2(poU.x * 13.0, poU.y * 90.0 + vPH * 9.0)) * 0.4;
          float gone = smoothstep(0.5, 0.66, n + (lum - 1.0) * 0.12 + 0.16 * edge + 0.1 * hand + 0.14 * foot);
          vec3 lac = mix(vec3(0.062, 0.026, 0.017), vec3(0.1, 0.05, 0.032), clamp(lum - 0.5, 0.0, 1.0));
          c = mix(lac, wd * vec3(0.92, 0.8, 0.68), gone * 0.85);
          c *= mix(1.0, 0.55 + 0.3 * n, foot * 0.8);
          poR = mix(0.38, 0.78, gone) - 0.14 * hand * (1.0 - gone) + 0.08 * n;
        } else if (vPart < 1.5) {
          c = vec3(0.035, 0.03, 0.028) + vec3(0.09, 0.04, 0.01) * smoothstep(0.55, 0.8, lrNoise(vLrWP.xz * 40.0 + vLrWP.y * 30.0));
          poR = 0.65;
        } else {
          // granite like the coping, its faces axed in fine lines, mossy round its foot
          vec3 gp = abs(normalize(cross(dFdx(vPL), dFdy(vPL))).y) > 0.7 ? vPL.xzy : (abs(vPL.x) > abs(vPL.z) ? vPL.zyx : vPL.xyz);
          float px = max(length(dFdx(gp.xy)), length(dFdy(gp.xy)));
          float g = lrNoise(vLrWP.xz * 23.0 + vLrWP.y * 19.0) * 0.5 + lrNoise(vLrWP.xz * 71.0 - vLrWP.y * 53.0) * 0.5;
          c = vec3(0.33, 0.34, 0.35) * (0.72 + 0.35 * g) * mix(1.0, stGranite(gp.xy + vPH * 3.0, px, vPH * 7.0), poK);
          c *= 1.0 - 0.1 * poK * (1.0 - smoothstep(0.001, 0.003, px)) * smoothstep(0.55, 0.9, abs(fract(gp.x * 130.0 + 0.6 * lrNoise(gp.xy * 30.0)) - 0.5) * 2.0);
          float e = 0.17 - max(abs(vPL.x), abs(vPL.z)), damp = smoothstep(0.2, 0.0, vPL.y + (g - 0.5) * 0.08);
          c *= mix(1.0, 0.62, damp);
          float moss = smoothstep(0.1, 0.0, vPL.y + 0.05 * (g - 0.5)) * smoothstep(0.35, 0.65, lrNoise(vLrWP.xz * 9.0));
          moss = max(moss, smoothstep(0.03, 0.0, abs(vPL.y - 0.212)) * smoothstep(0.5, 0.7, lrNoise(vLrWP.xz * 14.0)) * 0.8);
          c = mix(c, mix(vec3(0.03, 0.045, 0.014), vec3(0.09, 0.12, 0.035), lrNoise(vLrWP.xz * 90.0)), moss * 0.85);
          poR = 0.82;
        }
        diffuseColor.rgb = c;
      }`,
      normal: /* glsl */ `roughnessFactor = poR;
      if (dot(poN, poN) > 1e-6) {
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a1 = cross(q1, normal), a0 = cross(normal, q0);
        vec2 dX = dFdx(poU), dY = dFdy(poU);
        vec3 Tg = a1 * dX.x + a0 * dY.x, Bg = a1 * dX.y + a0 * dY.y;
        float m = max(dot(Tg, Tg), dot(Bg, Bg));
        if (m > 0.0) { m = inversesqrt(m); normal = normalize(Tg * (poN.x * m) + Bg * (poN.y * m) + normal); }
      }`,
    },
  });
  return mat;
}

export function lanternPaperMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0 });
  patch(mat, {
    key: 'canal-postlantern',
    snow: 0,
    wet: 0.3,
    vertexHead: /* glsl */ `attribute float aPart; attribute vec2 aLan; varying float vPart; varying vec3 vPL; varying float vGlow;
${WIND_GLSL}`,
    fragHead: /* glsl */ `varying float vPart; varying vec3 vPL; varying float vGlow; float lnRim = 0.0, lnRib = 0.0;`,
    hooks: {
      vertex: /* glsl */ `
      {
        vPart = aPart; vPL = position; vGlow = aLan.y;
        // it swings a little from its hook in the breeze
        vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec2 wd = normalize(uWind.xy);
        float sw = (0.25 + uWind.z) * (0.05 * sin(uTime * 1.7 + aLan.x * 6.28) + 0.09 * uWind.z * lrGust(root.xz));
        float lag = 0.31 - position.y;
        vec3 off = vec3(wd.x, 0.0, wd.y) * sw * lag + vec3(-wd.y, 0.0, wd.x) * 0.03 * sin(uTime * 1.1 + aLan.x * 9.0) * lag;
        transformed += inverse(mat3(instanceMatrix)) * off;
      }`,
      map: /* glsl */ `
      {
        vec3 c;
        if (vPart < 0.5) {
          lnRib = 1.0 - smoothstep(0.05, 0.3, abs(fract((vPL.y + 0.25) / 0.04545 - 0.5) - 0.5) * 2.0);
          lnRim = smoothstep(0.19, 0.2, abs(vPL.y));
          c = mix(vec3(0.8, 0.7, 0.52), vec3(0.6, 0.06, 0.035), lnRim);
          c *= 1.0 - 0.25 * lnRib;
          // a few years of smoke and rain on the paper, heavier toward the top
          c *= 0.85 + 0.15 * lrNoise(vPL.xz * 30.0 + vPL.y * 12.0) - 0.12 * smoothstep(0.0, 0.2, vPL.y);
        } else if (vPart < 1.5) c = vec3(0.05, 0.035, 0.025);
        else c = vec3(0.55, 0.05, 0.03);
        diffuseColor.rgb = c;
      }`,
      light: /* glsl */ `
      if (uLampOn > 0.001) {
        // the lamp inside shows through the paper, hottest at the middle of the barrel, the hoops in shadow
        float on = uLampOn * vGlow * lrWake(vLrWP);
        if (vPart < 0.5) {
          // a candle-warm amber, deeper toward the rims, never the white of a street lamp
          float core = 1.0 - smoothstep(0.0, 0.24, abs(vPL.y));
          float fc = saturate(dot(normal, geometryViewDir));
          vec3 g = mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.58, 0.25), core * fc) * (0.45 + 0.75 * core * (0.4 + 0.6 * fc) + 1.1 * core * pow(fc, 7.0)) * (1.0 - 0.4 * lnRib);
          // the paper is not even: thicker fibres show against the flame
          g *= 0.88 + 0.2 * lrNoise(vec2(atan(vPL.x, vPL.z) * 9.0, vPL.y * 60.0));
          g = mix(g, vec3(1.0, 0.13, 0.04) * 0.9, lnRim);
          reflectedLight.indirectDiffuse += g * on * 1.25;
        } else if (vPart > 1.5) reflectedLight.indirectDiffuse += vec3(0.5, 0.05, 0.02) * on * 0.4;
      }`,
    },
  });
  return mat;
}

export const postState = { posts: [], town: null, sig: '', mPost: null, mLan: null, last: -1, rising: false };
// the posts follow the town: call once with it, after it exists
export function postsFollow(town) { postState.town = town; postState.sig = ''; }

export function bankPoint(c, sArc, side, out) {
  let p = null;
  for (const sg of c.seg) if (sArc <= sg.s0 + sg.L) { const t = Math.max(0, (sArc - sg.s0) / sg.L); p = [sg.ax + sg.dx * t, sg.az + sg.dz * t, sg.dx / sg.L, sg.dz / sg.L]; break; }
  if (!p) { const sg = c.seg[c.seg.length - 1]; p = [sg.ax + sg.dx, sg.az + sg.dz, sg.dx / sg.L, sg.dz / sg.L]; }
  const nx = -p[3] * side, nz = p[2] * side;
  return { x: p[0] + nx * (c.hw + out), z: p[1] + nz * (c.hw + out), yaw: Math.atan2(-nx, -nz) };
}

function syncPosts() {
  const S = postState, town = S.town;
  if (!town || !S.mPost) return;
  let sig = town.buildings.length + ':' + (town.corridors?.length || 0);
  for (const b of town.buildings) sig += ':' + b.x.toFixed(1) + ',' + b.z.toFixed(1) + ',' + b.yaw.toFixed(2);
  for (const r of town.corridors || []) sig += '|' + r.s0.toFixed(1) + ',' + r.s1.toFixed(1);
  if (sig === S.sig) return;
  const first = S.sig === '';
  S.sig = sig;
  // a bridge stands its own lamps at its feet (bridge.js): a quay post keeps a few metres clear of them
  const inside = (x, z, pad) => town.buildings.some((b) => {
    if (!b.fp) return false;
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), sn = Math.sin(b.yaw), pb = b.type === 'bridge' ? pad + 3.2 : pad;
    return Math.abs(dx * c - dz * sn) < b.fp.hx + pb && Math.abs(dx * sn + dz * c) < b.fp.hz + pb;
  });
  const covered = (p) => (town.corridors || []).some((r) => r.canal === p.canal && r.sgn === p.side && p.s > r.s0 - 1.2 && p.s < r.s1 + 1.2);
  const near = (p) => town.buildings.some((b) => b.type !== 'bridge' && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < 26 * 26);
  const now = U.uTime.value;
  for (const p of S.posts) {
    const on = !inside(p.x, p.z, 0.45) && !covered(p) && near(p);
    if (on && !p.on) p.t0 = first ? -1e6 : now;
    p.on = on;
  }
  layoutPosts(true);
}

const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pp = new THREE.Vector3(), _ps = new THREE.Vector3(), _py = new THREE.Vector3(0, 1, 0);
function layoutPosts(lampsChanged) {
  const S = postState;
  let k = 0, rising = false;
  const now = U.uTime.value;
  const aL = S.mLan.geometry.attributes.aLan;
  for (const p of S.posts) {
    const e = p.lamp;
    if (!p.on) { if (!e.hide) { e.hide = true; lampsChanged = true; } continue; }
    // a new post rises from its plinth over a second, and its lamp is lit as it tops out
    const a = Math.min(1, Math.max(0, (now - p.t0) / 1.1));
    if (a < 1) rising = true;
    const ease = 1 - Math.pow(1 - a, 3);
    _pq.setFromAxisAngle(_py, p.yaw);
    _pm.compose(_pp.set(p.x, p.y, p.z), _pq, _ps.set(1, Math.max(ease, 0.02), 1));
    S.mPost.setMatrixAt(k, _pm);
    const ly = p.y + LANTERN_Y * ease;
    _pm.compose(_pp.set(p.x + Math.sin(p.yaw) * HOOK_Z, ly, p.z + Math.cos(p.yaw) * HOOK_Z), _pq, _ps.set(ease, ease, ease));
    S.mLan.setMatrixAt(k, _pm);
    aL.setXY(k, p.seed, a >= 1 ? 1 : 0);
    const lit = a >= 1;
    e.pos.set(p.x + Math.sin(p.yaw) * HOOK_Z, p.y + LANTERN_Y, p.z + Math.cos(p.yaw) * HOOK_Z);
    if (e.hide === lit) { e.hide = !lit; lampsChanged = true; }
    k++;
  }
  S.mPost.count = S.mLan.count = k;
  S.mPost.instanceMatrix.needsUpdate = S.mLan.instanceMatrix.needsUpdate = true;
  aL.needsUpdate = true;
  S.rising = rising;
  if (lampsChanged) markLampsDirty();
}

export function postTick() {
  const S = postState;
  const t = U.uTime.value;
  if (t === S.last) return;
  S.last = t;
  syncPosts();
  if (S.rising) layoutPosts(false);
}
