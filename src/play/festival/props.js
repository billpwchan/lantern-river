// What the festivals bring out: strings of lanterns, sky lanterns, pennants, the altar of the moon, firecrackers,
// fireworks, and the cloth and bamboo of the dragon.
import * as THREE from 'three';
import { U } from '../../engine/uniforms.js';
import { patch } from '../../engine/patch.js';
import { UNIFORMS_GLSL, ATMOS, NOISE } from '../../engine/glsl.js';
import { LAYER_FX, LAYER_FXREFL } from '../../engine/layers.js';
import { merged, M4, fin, seg, dragonHead } from '../festival-kit.js';

export const TAU = Math.PI * 2;
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ease = (t) => { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const FU = { uFestT: { value: -1e4 } };

export const FESTIVAL_DUR = { yuanxiao: 60, duanwu: 60, zhongqiu: 60, chuxi: 60 };

// ---------------------------------------------------------------- 灯笼: a red paper lantern hanging from its cord
export function hangingGeometry() {
  const pts = [];
  // the body's profile, top to bottom, round with a slight waist at the caps
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, y = -0.08 - t * 0.38;
    pts.push(new THREE.Vector2(0.075 + 0.135 * Math.pow(Math.sin(Math.PI * t), 0.8), y));
  }
  const body = new THREE.LatheGeometry(pts, 16);
  const cap = (y0, y1) => { const g = new THREE.CylinderGeometry(0.078, 0.078, y1 - y0, 12); g.translate(0, (y0 + y1) / 2, 0); return g; };
  const cord = new THREE.CylinderGeometry(0.006, 0.006, 0.06, 4); cord.translate(0, -0.03, 0);
  const tassel = new THREE.ConeGeometry(0.035, 0.24, 6, 1, true); tassel.rotateX(Math.PI); tassel.translate(0, -0.6, 0);
  const parts = [[body, 0], [cap(-0.095, -0.06), 1], [cap(-0.485, -0.45), 1], [cord, 1], [tassel, 2]];
  const P = [], N = [], A = [], I = [];
  for (const [g0, part] of parts) {
    const g = g0;
    const base = P.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); A.push(part); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) I.push(base + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(A, 1));
  geo.setIndex(I);
  return geo;
}
export function hangingMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'festlantern', snow: 0.3,
    uniforms: FU,
    vertexHead: 'attribute float aPart; attribute vec2 aFest; uniform float uFestT; varying float vPart; varying float vLit; varying vec3 vLoc; varying float vGold;',
    fragHead: 'varying float vPart; varying float vLit; varying vec3 vLoc; varying float vGold;',
    hooks: {
      vertex: /* glsl */ `
        vPart = aPart; vLoc = position;
        float fid = float(gl_InstanceID);
        // aFest.x: when it lights (festival seconds); aFest.y: 0 red, 1 gold, +2 if it pops in on a string
        float on = aFest.x, kind = mod(aFest.y, 2.0);
        vGold = kind;
        vLit = smoothstep(on, on + 0.7, uFestT);
        float pop = aFest.y > 1.5 ? smoothstep(on - 0.5, on + 0.15, uFestT) : 1.0;
        transformed *= max(pop, 0.0001);
        // the evening air moves them a little on their cords
        float ax = sin(uTime * 1.3 + fid * 1.71) * 0.045 + sin(uTime * 0.53 + fid * 0.37) * 0.03;
        float az = cos(uTime * 1.1 + fid * 2.13) * 0.04;
        transformed.yz = mat2(cos(ax), -sin(ax), sin(ax), cos(ax)) * transformed.yz;
        transformed.xy = mat2(cos(az), -sin(az), sin(az), cos(az)) * transformed.xy;`,
      map: /* glsl */ `
        float rib = smoothstep(0.86, 1.0, abs(cos(atan(vLoc.z, vLoc.x) * 8.0)));
        vec3 paper = mix(vec3(0.6, 0.055, 0.035), vec3(0.85, 0.48, 0.1), vGold);
        if (vPart < 0.5) diffuseColor.rgb = paper * (1.0 - 0.35 * rib);
        else if (vPart < 1.5) diffuseColor.rgb = vec3(0.09, 0.06, 0.035);
        else diffuseColor.rgb = mix(vec3(0.7, 0.08, 0.05), vec3(0.85, 0.6, 0.15), vGold);`,
      // its own light a hand away would wash the paper out; the paper is lit from within
      light: 'reflectedLight.directDiffuse -= BRDF_Lambert(material.diffuseColor) * lrLamps(vLrWP, lrNW, 0.0) * 0.85;',
      post: /* glsl */ `
        if (vPart < 0.5) {
          // the candle seen through the paper: hot where the eye looks straight at it, deep red out to the edge and up
          // under the cap, the split-bamboo ribs dark across it
          float rib = smoothstep(0.8, 1.0, abs(cos(atan(vLoc.z, vLoc.x) * 8.0)));
          float face = abs(dot(lrNW, normalize(cameraPosition - vLrWP)));
          float hc = (vLoc.y + 0.3) / 0.115;
          float core = pow(face, 3.0) * exp(-hc * hc);
          float body = 0.2 + 0.5 * face * face * (1.0 - smoothstep(-0.2, -0.08, vLoc.y) * 0.6);
          vec3 deep = mix(vec3(1.0, 0.1, 0.03), vec3(1.15, 0.42, 0.06), vGold), hot = mix(vec3(2.5, 0.95, 0.24), vec3(2.6, 1.6, 0.55), vGold);
          gl_FragColor.rgb += (deep * body + hot * core) * vLit * (1.0 - 0.45 * rib * (1.0 - 0.5 * core));
        }`,
    },
  });
  return mat;
}

// ---------------------------------------------------------------- 天灯: a paper sky lantern with its burning cake
// 孔明灯: a tall paper bag, narrow at its open mouth and full at the shoulder, on a bamboo hoop with the fuel cake on
// cross wires in the mouth (parts: 0 paper, 1 flame, 2 hoop and wires)
export function skyGeometry() {
  const prof = [[0.2, 0], [0.235, 0.12], [0.275, 0.4], [0.31, 0.7], [0.32, 0.84], [0.295, 0.95], [0.21, 1.03], [0.09, 1.075], [0, 1.085]];
  const paper = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const flame = new THREE.SphereGeometry(1, 8, 6);
  return merged([
    [paper, 0],
    [new THREE.TorusGeometry(0.2, 0.008, 4, 20), 2, M4(0, 0, 0, 1, 1, 1, 0, Math.PI / 2)],
    [new THREE.CylinderGeometry(0.004, 0.004, 0.4, 3), 2, M4(0, 0, 0, 1, 1, 1, Math.PI / 2)],
    [new THREE.CylinderGeometry(0.004, 0.004, 0.4, 3), 2, M4(0, 0, 0, 1, 1, 1, Math.PI / 2, Math.PI / 2)],
    [flame, 1, M4(0, 0.06, 0, 0.045, 0.09, 0.045)],
  ]);
}
export function skyMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'tiandeng', snow: 0,
    vertexHead: 'attribute float aPart; varying float vPart; varying vec3 vLoc; varying float vFl;',
    fragHead: 'varying float vPart; varying vec3 vLoc; varying float vFl;',
    hooks: {
      vertex: /* glsl */ `
        vPart = aPart; vLoc = position;
        float fid = float(gl_InstanceID);
        vFl = 0.88 + 0.08 * sin(uTime * 6.1 + fid * 1.9) + 0.04 * sin(uTime * 15.3 + fid * 4.7);`,
      map: /* glsl */ `
        diffuseColor.rgb = vPart > 1.5 ? vec3(0.12, 0.09, 0.06) : vPart > 0.5 ? vec3(1.0, 0.8, 0.4) : vec3(0.14, 0.09, 0.05);`,
      light: 'reflectedLight.directDiffuse -= BRDF_Lambert(material.diffuseColor) * lrLamps(vLrWP, lrNW, 0.0) * 0.9;',
      post: /* glsl */ `
        // the flame in the mouth lights the paper from inside: warm amber low down, falling off toward the crown, darker
        // along the eight glued seams and at the hoop. The paper stays under the bloom's knee so it keeps its edge;
        // only the flame blooms. High in the sky the cake burns down and it dims
        float up = 1.0 - smoothstep(110.0, 190.0, vLrWP.y);
        float ang = atan(vLoc.z, vLoc.x);
        float seam = 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.07, abs(sin(ang * 4.0))));
        float h = clamp(vLoc.y / 1.08, 0.0, 1.0);
        vec3 paper = mix(vec3(0.78, 0.34, 0.07), vec3(0.13, 0.035, 0.007), pow(h, 0.75)) * seam;
        paper *= 1.0 + 0.25 * (1.0 - smoothstep(0.0, 0.1, h));
        vec3 glow = vPart > 1.5 ? vec3(0.0) : vPart > 0.5 ? vec3(7.0, 3.4, 1.0) : paper;
        gl_FragColor.rgb += glow * vFl * up;`,
    },
  });
  return mat;
}

// 彩旗: small triangular pennants on the strings, each its own colour, fluttering
export function pennantGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.22, 0, 0, 0.22, 0, 0, 0, -0.5, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2]);
  return g;
}
export function pennantMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'festpennant', snow: 0.3,
    vertexHead: 'attribute float aHue; varying float vHue;',
    fragHead: 'varying float vHue;',
    hooks: {
      vertex: /* glsl */ `
        vHue = aHue;
        float fid = float(gl_InstanceID);
        float k = -position.y / 0.5;
        transformed.z += sin(uTime * 7.0 + fid * 1.7 + k * 2.0) * 0.09 * k;
        transformed.x += sin(uTime * 5.0 + fid) * 0.03 * k;`,
      map: /* glsl */ `
        vec3 c = vHue < 0.2 ? vec3(0.8, 0.08, 0.04) : vHue < 0.4 ? vec3(0.95, 0.7, 0.12) : vHue < 0.6 ? vec3(0.1, 0.45, 0.2) : vHue < 0.8 ? vec3(0.12, 0.25, 0.6) : vec3(0.92, 0.9, 0.85);
        diffuseColor.rgb = c;`,
    },
  });
  return mat;
}

// the finish banner: red silk with gilt hems and the four characters in gold, a gold fringe under it (uv.y < 0);
// uv.x runs 0–1 across the characters' block, the right way round from either side
export function bannerMaterial(tex) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  patch(mat, {
    key: 'festbanner', snow: 0.2,
    uniforms: { uBanTex: { value: tex } },
    fragHead: 'uniform sampler2D uBanTex;',
    hooks: {
      map: /* glsl */ `
        vec2 bu = vUv;
        vec3 bc = vec3(0.58, 0.04, 0.03);
        float hem = step(bu.y, 0.1) + step(0.9, bu.y);
        bc = mix(bc, vec3(0.85, 0.6, 0.18), hem);
        bc = mix(bc, vec3(0.85, 0.6, 0.18), smoothstep(0.012, 0.004, abs(bu.y - 0.15)) + smoothstep(0.012, 0.004, abs(bu.y - 0.85)));
        if (bu.x > 0.0 && bu.x < 1.0 && bu.y > 0.16 && bu.y < 0.84) {
          float k = texture2D(uBanTex, vec2(bu.x, (bu.y - 0.16) / 0.68)).r;
          bc = mix(bc, vec3(0.95, 0.72, 0.26), k);
        }
        if (bu.y < 0.0) bc = vec3(0.8, 0.56, 0.16) * (0.8 + 0.3 * fract(bu.x * 37.0));
        diffuseColor.rgb = bc;`,
    },
  });
  mat.defines = { USE_UV: '' };
  return mat;
}

export function ropeMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true });
  patch(mat, { key: 'festrope', snow: 0.4 });
  return mat;
}

// 鱼灯 hung from a cord (parts 10–12) and 兔子灯 on its little wheels (parts 20–23), one geometry; each instance
// shows one of the two
export function shapedGeometry() {
  const sph = (w, h) => new THREE.SphereGeometry(1, w, h);
  return merged([
    [new THREE.CylinderGeometry(0.005, 0.005, 0.2, 3), 12, M4(0, -0.1, 0)],
    [sph(14, 8), 10, M4(0, -0.4, 0, 0.36, 0.15, 0.09)],
    [fin([-0.3, -0.4, 0, -0.62, -0.2, 0, -0.55, -0.4, 0, -0.3, -0.4, 0, -0.55, -0.4, 0, -0.62, -0.6, 0]), 11],
    [fin([0.05, -0.27, 0, -0.18, -0.16, 0, -0.2, -0.28, 0]), 11],
    // the rabbit: paper body and head, long upright ears lined pink, red eyes, on a wheeled board with a pull stick
    [sph(14, 10), 20, M4(0, 0.33, 0, 0.25, 0.17, 0.15)],
    [sph(12, 10), 20, M4(0.24, 0.47, 0, 0.13, 0.12, 0.11)],
    [sph(8, 6), 20, M4(-0.25, 0.37, 0, 0.05, 0.05, 0.05)],
    [sph(8, 8), 20, M4(0.17, 0.74, 0.07, 0.03, 0.21, 0.055, 0.3, -0.25)],
    [sph(8, 8), 20, M4(0.27, 0.75, -0.07, 0.03, 0.21, 0.055, -0.12, 0.25)],
    [sph(8, 8), 21, M4(0.183, 0.74, 0.072, 0.013, 0.17, 0.037, 0.3, -0.25)],
    [sph(8, 8), 21, M4(0.283, 0.75, -0.072, 0.013, 0.17, 0.037, -0.12, 0.25)],
    [sph(6, 6), 24, M4(0.34, 0.5, 0.06, 0.025, 0.028, 0.025)],
    [sph(6, 6), 24, M4(0.34, 0.5, -0.06, 0.025, 0.028, 0.025)],
    [new THREE.BoxGeometry(0.48, 0.03, 0.22), 23, M4(0, 0.13, 0)],
    ...[[0.16, 0.12], [0.16, -0.12], [-0.16, 0.12], [-0.16, -0.12]].map(([x, z]) => [new THREE.CylinderGeometry(0.065, 0.065, 0.025, 12), 22, M4(x, 0.065, z, 1, 1, 1, 0, Math.PI / 2)]),
    [seg(0.24, 0.13, 0, 0.82, 0.64, 0, 0.008), 25],
  ]);
}
export function shapedMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'festshape', snow: 0.2,
    uniforms: FU,
    vertexHead: 'attribute float aPart; attribute vec2 aShape; uniform float uFestT; varying float vPart; varying float vLit; varying vec3 vLoc;',
    fragHead: 'varying float vPart; varying float vLit; varying vec3 vLoc;',
    hooks: {
      vertex: /* glsl */ `
        vPart = aPart; vLoc = position;
        // aShape.x: 0 a fish, 1 a rabbit; aShape.y: when it lights
        bool fish = aShape.x < 0.5;
        if (fish != (aPart < 15.0)) transformed = vec3(0.0);
        vLit = smoothstep(aShape.y, aShape.y + 0.7, uFestT);
        float fid = float(gl_InstanceID);
        if (fish) {
          // the fish swims on its cord: a turn and a flick of the tail
          float a = sin(uTime * 0.9 + fid * 1.3) * 0.35;
          transformed.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * transformed.xz;
          transformed.z += sin(uTime * 3.0 + fid) * 0.06 * smoothstep(-0.2, -0.6, position.x);
        }`,
      map: /* glsl */ `
        if (vPart < 10.5) {
          float scale = smoothstep(0.75, 0.95, abs(sin(vLoc.x * 40.0 + abs(vLoc.z) * 30.0)) * abs(sin((vLoc.y + 0.4) * 45.0)));
          diffuseColor.rgb = mix(vec3(0.95, 0.66, 0.15), vec3(0.75, 0.1, 0.05), smoothstep(-0.42, -0.32, vLoc.y));
          diffuseColor.rgb *= 1.0 - 0.3 * scale;
          if (length(vec2(vLoc.x - 0.27, vLoc.y + 0.37)) < 0.025) diffuseColor.rgb = vec3(0.02);
        } else if (vPart < 11.5) diffuseColor.rgb = vec3(0.85, 0.2, 0.06);
        else if (vPart < 12.5) diffuseColor.rgb = vec3(0.1, 0.07, 0.05);
        else if (vPart < 20.5) {
          diffuseColor.rgb = vec3(0.46, 0.36, 0.25);
          if (length(vec2(vLoc.x - 0.33, vLoc.y - 0.45)) < 0.02) diffuseColor.rgb = vec3(0.8, 0.05, 0.05);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.3, 0.35), smoothstep(0.4, 0.46, vLoc.y) * step(vLoc.x, 0.15) * 0.0);
        } else if (vPart < 21.5) diffuseColor.rgb = vec3(0.95, 0.6, 0.58);
        else if (vPart < 22.5) diffuseColor.rgb = vec3(0.28, 0.12, 0.06);
        else if (vPart < 23.5) diffuseColor.rgb = vec3(0.42, 0.22, 0.09);
        else if (vPart < 24.5) diffuseColor.rgb = vec3(0.8, 0.04, 0.03);
        else diffuseColor.rgb = vec3(0.55, 0.45, 0.25);`,
      light: 'reflectedLight.directDiffuse -= BRDF_Lambert(material.diffuseColor) * lrLamps(vLrWP, lrNW, 0.0) * 0.85;',
      post: /* glsl */ `
        vec3 glow = vPart < 10.5 ? vec3(0.8, 0.34, 0.08) : vPart < 11.5 ? vec3(0.6, 0.15, 0.05) : vPart < 12.5 ? vec3(0.0) : vPart < 20.5 ? vec3(0.4, 0.23, 0.09) : vPart < 21.5 ? vec3(0.42, 0.16, 0.12) : vPart > 23.5 && vPart < 24.5 ? vec3(0.35, 0.02, 0.01) : vec3(0.0);
        gl_FragColor.rgb += glow * vLit;`,
    },
  });
  return mat;
}

// 拜月: a household's altar set out on the quay facing the moon, local +z toward it, its worshipper behind at −z.
// Parts: 0 the table, 1 its red front cloth, 2 plates, 3 mooncakes, 4 a pomelo, 5 persimmons, 6 pomegranates,
// 7 pewter candlesticks, 8 red candles, 9 their flames, 10 bronze (the burner, the 斗香's stand), 11 embers, 12 incense
// sticks, 13 the 斗香's tiers, 14 its paper pennants
export function altarGeometry() {
  const cyl = (rt, rb, h, n = 12) => new THREE.CylinderGeometry(rt, rb, h, n);
  const sph = (w = 12, h = 8) => new THREE.SphereGeometry(1, w, h);
  const L = [
    [new THREE.BoxGeometry(1.1, 0.05, 0.62), 0, M4(0, 0.84, 0)],
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [new THREE.BoxGeometry(0.06, 0.82, 0.06), 0, M4(sx * 0.5, 0.41, sz * 0.26)]),
    [new THREE.BoxGeometry(1.12, 0.72, 0.012), 1, M4(0, 0.47, -0.32)],
    ...[[0, 0.1, 0.14], [-0.34, 0.05, 0.12], [0.34, 0.05, 0.12]].map(([x, z, r]) => [cyl(r, r * 0.75, 0.025, 18), 2, M4(x, 0.877, z)]),
  ];
  // mooncakes stacked on the middle plate, four and one, three, one
  const cake = (x, y, z) => L.push([cyl(0.048, 0.048, 0.03, 16), 3, M4(x, y, z)]);
  for (let k = 0; k < 4; k++) cake(Math.cos(k * 1.571) * 0.06, 0.905, 0.1 + Math.sin(k * 1.571) * 0.06);
  cake(0, 0.905, 0.1);
  for (let k = 0; k < 3; k++) cake(Math.cos(k * 2.09 + 0.5) * 0.035, 0.936, 0.1 + Math.sin(k * 2.09 + 0.5) * 0.035);
  cake(0, 0.967, 0.1);
  L.push([sph(), 4, M4(-0.34, 0.965, 0.05, 0.085, 0.077, 0.085)]);
  for (const [dx, dz, y] of [[-0.04, -0.03, 0.92], [0.04, -0.03, 0.92], [0.0, 0.045, 0.92], [0.0, 0.0, 0.975]]) L.push([sph(10, 7), 5, M4(0.34 + dx, y, 0.05 + dz, 0.043, 0.034, 0.043)]);
  for (const sx of [-1, 1]) {
    L.push([cyl(0.035, 0.05, 0.02), 7, M4(sx * 0.45, 0.875, -0.16)]);
    L.push([seg(sx * 0.45, 0.88, -0.16, sx * 0.45, 0.98, -0.16, 0.016, 0.01), 7]);
    L.push([cyl(0.03, 0.022, 0.012), 7, M4(sx * 0.45, 0.985, -0.16)]);
    L.push([cyl(0.017, 0.019, 0.16, 8), 8, M4(sx * 0.45, 1.07, -0.16)]);
    L.push([sph(8, 6), 9, M4(sx * 0.45, 1.172, -0.16, 0.012, 0.028, 0.012)]);
    L.push([sph(8, 6), 6, M4(sx * 0.2, 0.9, -0.05 + sx * 0.02, 0.035, 0.032, 0.035)]);
  }
  // the burner with three sticks of incense, their tips glowing
  L.push([cyl(0.07, 0.055, 0.07, 14), 10, M4(0, 0.9, -0.17)]);
  for (const dx of [-0.025, 0, 0.025]) {
    L.push([seg(dx, 0.93, -0.17, dx * 2, 1.13, -0.17, 0.003), 12]);
    L.push([sph(6, 4), 11, M4(dx * 2, 1.132, -0.17, 0.006, 0.006, 0.006)]);
  }
  // the 斗香: a tower of incense on its stand beside the table, smouldering at the top under its paper pennants
  const tx = 0.95, tz = 0.05;
  L.push([cyl(0.2, 0.23, 0.12, 8), 10, M4(tx, 0.06, tz)]);
  let y = 0.12;
  for (const [r, h] of [[0.18, 0.28], [0.14, 0.24], [0.1, 0.2], [0.065, 0.16]]) { L.push([cyl(r * 0.9, r, h, 8), 13, M4(tx, y + h / 2, tz)]); y += h; }
  L.push([sph(8, 6), 11, M4(tx, y + 0.01, tz, 0.05, 0.025, 0.05)]);
  L.push([seg(tx, y, tz, tx, y + 0.42, tz, 0.006), 12]);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.571, cx = Math.cos(a), cz = Math.sin(a), yy = y + 0.2 + k * 0.05;
    L.push([fin([tx, yy + 0.12, tz, tx + cx * 0.16, yy + 0.06, tz + cz * 0.16, tx, yy, tz]), 14]);
  }
  return merged(L);
}
export function altarMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'festaltar', snow: 0.2,
    uniforms: FU,
    vertexHead: 'attribute float aPart; attribute float aOn; uniform float uFestT; varying float vPart; varying float vLit; varying vec3 vLoc;',
    fragHead: 'varying float vPart; varying float vLit; varying vec3 vLoc; float alR = 0.6;',
    hooks: {
      vertex: 'vPart = aPart; vLoc = position; vLit = smoothstep(aOn, aOn + 1.5, uFestT);',
      map: /* glsl */ `
        vec3 c = vec3(0.3, 0.08, 0.05);
        if (vPart < 0.5) { c = vec3(0.28, 0.07, 0.04); alR = 0.35; }
        else if (vPart < 1.5) {
          // the front cloth: red, a gold border and a gold roundel in the middle
          float bx = 0.56 - abs(vLoc.x), by = min(vLoc.y - 0.11, 0.83 - vLoc.y);
          c = vec3(0.55, 0.05, 0.03);
          if (min(bx, by) < 0.05) c = vec3(0.8, 0.55, 0.15);
          float rr = length(vec2(vLoc.x, vLoc.y - 0.47));
          if (abs(rr - 0.13) < 0.018 || rr < 0.05) c = vec3(0.8, 0.55, 0.15);
          alR = 0.7;
        }
        else if (vPart < 2.5) { c = vec3(0.85, 0.86, 0.84); alR = 0.2; }
        else if (vPart < 3.5) {
          // a mooncake: a golden crust, browner on its top
          c = mix(vec3(0.66, 0.4, 0.14), vec3(0.48, 0.25, 0.07), smoothstep(0.012, 0.015, fract((vLoc.y - 0.89) / 0.031)));
          alR = 0.55;
        }
        else if (vPart < 4.5) { c = vec3(0.62, 0.62, 0.2); alR = 0.5; }
        else if (vPart < 5.5) { c = vec3(0.85, 0.32, 0.04); alR = 0.35; }
        else if (vPart < 6.5) { c = vec3(0.55, 0.06, 0.05); alR = 0.4; }
        else if (vPart < 7.5) { c = vec3(0.55, 0.55, 0.52); alR = 0.3; }
        else if (vPart < 8.5) { c = vec3(0.7, 0.04, 0.03); alR = 0.45; }
        else if (vPart < 9.5) c = vec3(1.0, 0.8, 0.4);
        else if (vPart < 10.5) { c = vec3(0.32, 0.22, 0.1); alR = 0.4; }
        else if (vPart < 11.5) c = vec3(0.3, 0.08, 0.02);
        else if (vPart < 12.5) c = vec3(0.3, 0.18, 0.08);
        else if (vPart < 13.5) {
          // the 斗香's tiers: dark incense coiled round under a red and gold paper band
          c = mix(vec3(0.16, 0.09, 0.05), vec3(0.2, 0.12, 0.07), step(0.5, fract(vLoc.y * 60.0)));
          if (fract(vLoc.y * 4.0 + 0.1) < 0.18) c = vec3(0.7, 0.08, 0.04);
          if (abs(fract(vLoc.y * 4.0 + 0.1) - 0.09) < 0.02) c = vec3(0.8, 0.58, 0.15);
          alR = 0.8;
        }
        else c = mix(vec3(0.75, 0.1, 0.06), vec3(0.85, 0.65, 0.15), step(0.5, fract(vLoc.y * 9.0)));
        diffuseColor.rgb = c;`,
      normal: 'roughnessFactor = alR;',
      post: /* glsl */ `
        // the flames and embers glow once the household has lit them
        float fl = 0.85 + 0.15 * sin(uTime * 13.0 + vLoc.x * 40.0) * sin(uTime * 7.3 + vLoc.z * 30.0);
        vec3 glow = vPart > 8.5 && vPart < 9.5 ? vec3(3.2, 1.7, 0.55) * fl : vPart > 10.5 && vPart < 11.5 ? vec3(1.4, 0.35, 0.06) * fl : vec3(0.0);
        gl_FragColor.rgb += glow * vLit;`,
    },
  });
  return mat;
}

// 烟花: every star of every firework (and every spark off a firecracker) is one streak, its flight worked out in the
// shader from where and when it started, o + v (1 − e^(−kτ)) / k + ½ g τ², and drawn from where it was a moment
// ago to where it is now, so the CPU writes a firework once, at launch. aO: origin, start time (on uFestT); aV:
// velocity, life; aC: colour (brightness in it), kind; aD: width, seed, trail (s), drag k. Kinds: 0 a star that
// burns steady and goes out, 1 a willow's gold that hangs and glitters as it dies, 2 a rocket going up, 3 a spark,
// 4 the flash of the burst itself (a soft ball)
export function fireworkMesh(max) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = {};
  for (const k of ['aO', 'aV', 'aC', 'aD']) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); at[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at[k]); }
  for (let i = 0; i < max; i++) at.aO.array[i * 4 + 3] = -1e4;
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...FU }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      uniform float uFestT;
      attribute vec4 aO, aV, aC, aD;
      varying vec2 vUv; varying vec3 vCol; varying vec3 vWP; varying float vBall;
      vec3 fwAt(float tau, float k, float gy){ return aO.xyz + aV.xyz * (1.0 - exp(-k * tau)) / k + vec3(0.0, 0.5 * gy * tau * tau, 0.0); }
      void main(){
        float tau = uFestT - aO.w, life = aV.w, kind = aC.w, k = aD.w;
        vBall = step(3.5, kind);
        if (tau < 0.0 || tau > life) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
        float gy = kind < 0.5 ? -4.5 : kind < 1.5 ? -2.4 : kind < 2.5 ? -3.0 : kind < 3.5 ? -7.0 : 0.0;
        vec3 p1 = fwAt(tau, k, gy), p0 = fwAt(max(tau - aD.z, 0.0), k, gy);
        float u = tau / life;
        // (a star burns down: dimmer and redder, guttering at the last, never a bar of one brightness that is cut off)
        float gut = 0.45 + 0.55 * step(0.42, fract(aD.y * 17.3 + uFestT * (9.0 + 5.0 * aD.y)));
        float b = kind < 0.5 ? smoothstep(1.0, 0.7, u) * (0.45 + 0.55 * pow(1.0 - u, 0.7)) * mix(1.0, gut, smoothstep(0.55, 0.8, u))
                : kind < 1.5 ? pow(1.0 - u, 0.8)
                : kind < 2.5 ? (0.75 + 0.25 * sin(uFestT * 60.0 + aD.y * 40.0)) * smoothstep(1.0, 0.85, u)
                : kind < 3.5 ? 1.0 - u
                : exp(-u * 4.0);
        // each star flares as it catches
        b *= 1.0 + 2.0 * exp(-tau * 25.0) * (1.0 - vBall);
        // the willow's gold glitters as it dies
        if (kind > 0.5 && kind < 1.5 && u > 0.5) b *= step(0.5, fract(aD.y * 13.7 + uFestT * 11.0)) * 1.8;
        vCol = aC.rgb * b;
        if (kind < 0.5) vCol = mix(vCol, dot(vCol, vec3(0.4, 0.45, 0.15)) * vec3(1.3, 0.55, 0.2), 0.55 * smoothstep(0.5, 1.0, u));
        vec3 ax = p1 - p0, vd = normalize(p1 - cameraPosition);
        float al = length(ax);
        vec3 dir = al > 1e-4 ? ax / al : vec3(0.0, 1.0, 0.0);
        vec3 side = cross(dir, vd);
        side = length(side) > 1e-4 ? normalize(side) : vec3(1.0, 0.0, 0.0);
        if (vBall > 0.5) { dir = normalize(cross(vd, side)); }
        // never thinner than about a pixel far off
        float dc = distance(p1, cameraPosition), pxw = 0.0026 * dc / projectionMatrix[1][1];
        float w = vBall > 0.5 ? aD.x * (1.0 + 0.004 * dc) * (0.6 + 0.4 * u) : max(aD.x * (kind < 0.5 ? 0.62 : 0.8) * (1.0 - 0.35 * u), pxw);
        vec3 c = mix(p0, p1, position.x + 0.5) + dir * position.x * w + side * position.y * w;
        vUv = position.xy * 2.0; vWP = p1;
        gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      ${NOISE}
      ${ATMOS}
      varying vec2 vUv; varying vec3 vCol; varying vec3 vWP; varying float vBall;
      void main(){
        vec3 v = vWP - cameraPosition; float d = length(v);
        float tr = exp(-lrOptical(cameraPosition, v / max(d, 1e-4), d));
        float f = vBall > 0.5 ? exp(-dot(vUv, vUv) * 3.5) : exp(-vUv.y * vUv.y * mix(9.0, 3.5, vUv.x * 0.5 + 0.5)) * smoothstep(1.0, 0.8, vUv.x) * pow(clamp(vUv.x * 0.5 + 0.5, 0.0, 1.0), 1.4) * 1.5;
        // the burning head is near white, its colour in the glow round it and in the tail
        vec3 c = vBall > 0.5 ? vCol : mix(vCol, vec3(dot(vCol, vec3(0.34))) * 1.25, 0.5 * smoothstep(0.5, 0.0, abs(vUv.y)) * smoothstep(0.1, 0.8, vUv.x));
        gl_FragColor = vec4(c * f * tr, 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.layers.set(LAYER_FX);
  m.layers.enable(LAYER_FXREFL);
  m.renderOrder = 11;
  m.name = 'festFireworks';
  return { m, g, at };
}

// 鞭炮: a string of firecrackers on a bamboo pole leant out from the quay, lit at its foot and burning up it; what has
// gone off is gone. Local: the pole's foot at the origin leaning out along +z; aOn when it was lit, aRate how fast
// it burns (m/s). Parts: 0 the pole, 1 the cord, 2 the crackers
export const CRACK_L = 1.25, CRACK_TIP = [0, 2.75, 1.15];
export function crackerGeometry() {
  const tip = CRACK_TIP;
  const L = [[seg(0, 0, 0, ...tip, 0.028, 0.018), 0], [seg(tip[0], tip[1], tip[2], tip[0], tip[1] - CRACK_L, tip[2], 0.005), 1]];
  for (let k = 0; k < 40; k++) {
    const y = tip[1] - 0.06 - (k / 40) * (CRACK_L - 0.1), a = k * 2.4;
    L.push([new THREE.CylinderGeometry(0.014, 0.014, 0.08, 6), 2, M4(tip[0] + Math.cos(a) * 0.026, y, tip[2] + Math.sin(a) * 0.026, 1, 1, 1, Math.cos(a) * 1.0, Math.sin(a) * 1.0)]);
  }
  return merged(L);
}
export function crackerMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0 });
  patch(mat, {
    key: 'festcracker', snow: 0.3,
    uniforms: FU,
    vertexHead: 'attribute float aPart; attribute vec2 aBurn; uniform float uFestT; varying float vPart; varying vec3 vLoc;',
    fragHead: 'varying float vPart; varying vec3 vLoc;',
    hooks: {
      vertex: /* glsl */ `
        vPart = aPart; vLoc = position;
        // up from the foot of the string, what has burned is gone
        float burnt = max(uFestT - aBurn.x, 0.0) * aBurn.y;
        if (aPart > 0.5 && position.y < ${(CRACK_TIP[1] - CRACK_L).toFixed(2)} + burnt) transformed = vec3(${CRACK_TIP.map((v) => v.toFixed(2)).join(', ')});`,
      map: /* glsl */ `
        diffuseColor.rgb = vPart < 0.5 ? vec3(0.42, 0.34, 0.2) : vPart < 1.5 ? vec3(0.25, 0.18, 0.1) : (fract(vLoc.y * 18.0 + 0.3) < 0.18 ? vec3(0.8, 0.58, 0.15) : vec3(0.6, 0.04, 0.03));`,
    },
  });
  return mat;
}

// 龙灯: lit drums of silk on bamboo hoops, each on its own pole, local x along the body. Parts: 0 drum, 1 dorsal fin,
// 2 pole, 3 head, 4 mouth, 5 eye, 6 pupil, 7 horn, 8 whisker, 9 mane and brows, 10 tail fin, 11 pearl, 12 teeth.
// An instance's kind picks its parts: 0 a drum, 1 the head, 2 the tail, 3 the 龙珠 it chases
const DRUM_L = 0.85;
export function dragonGeometry() {
  const sph = (w = 14, h = 10) => new THREE.SphereGeometry(1, w, h);
  const drum = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const y = (i / 8 - 0.5) * DRUM_L; return new THREE.Vector2(0.27 + 0.06 * Math.cos((Math.PI * y) / DRUM_L), y); }), 16);
  const L = [
    [drum, 0, M4(0, 0, 0, 1, 1, 1, -Math.PI / 2)],
    [fin([-0.36, 0.3, 0, -0.12, 0.31, 0, -0.33, 0.52, 0, -0.1, 0.32, 0, 0.14, 0.32, 0, -0.07, 0.55, 0, 0.16, 0.31, 0, 0.38, 0.3, 0, 0.19, 0.5, 0]), 1],
    [seg(0, -0.25, 0, 0, -1.95, 0, 0.022), 2],
    ...dragonHead(),
    // the tail's fan
    [fin([-0.4, 0.14, 0, -0.4, -0.12, 0, -1.15, 0.55, 0, -0.4, 0.08, 0, -0.4, -0.2, 0, -1.05, -0.38, 0, -0.4, 0.1, 0, -0.4, -0.1, 0, -1.25, 0.08, 0]), 10],
    [sph(18, 14), 11, M4(0, 0, 0, 0.26, 0.26, 0.26)],
  ];
  return merged(L);
}
export function dragonMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
  patch(mat, {
    key: 'festdragon', snow: 0,
    uniforms: FU,
    vertexHead: 'attribute float aPart; attribute float aKind; varying float vPart; varying vec3 vLoc;',
    fragHead: 'varying float vPart; varying vec3 vLoc; float vInner; float vRib;',
    hooks: {
      vertex: /* glsl */ `
        vPart = aPart; vLoc = position;
        bool show = aPart > 1.5 && aPart < 2.5;
        if (aKind < 0.5) show = show || aPart < 1.5;
        else if (aKind < 1.5) show = show || (aPart > 2.5 && aPart < 9.5) || aPart > 11.5;
        else if (aKind < 2.5) show = show || aPart < 1.5 || (aPart > 9.5 && aPart < 10.5);
        else show = show || (aPart > 10.5 && aPart < 11.5);
        if (!show) transformed = vec3(0.0);`,
      map: /* glsl */ `
        // painted silk: gold scales edged red, a band of green scales down each flank, cream belly plates; bamboo hoops
        // show through as dark rings, and the candle inside lights the middle of each drum most
        vec3 col = vec3(0.3, 0.2, 0.1);
        vInner = 0.0; vRib = 0.0;
        float ang = atan(vLoc.z, vLoc.y);
        if (vPart < 0.5 || (vPart > 2.5 && vPart < 3.5)) {
          vec2 g = vec2(vLoc.x * 16.0, ang * 2.3);
          g.x += floor(g.y) * 0.5;
          vec2 f = fract(g) - 0.5;
          float edge = smoothstep(0.28, 0.46, length(f * vec2(1.0, 1.2)));
          col = mix(vec3(0.95, 0.68, 0.14), vec3(0.78, 0.1, 0.04), edge * 0.9);
          col = mix(col, mix(vec3(0.16, 0.5, 0.2), vec3(0.06, 0.25, 0.1), edge), 0.8 * smoothstep(0.3, 0.05, abs(abs(ang) - 1.6)));
          col = mix(col, vec3(0.95, 0.84, 0.5) * (0.85 + 0.15 * step(0.5, fract(vLoc.x * 9.0))), smoothstep(2.3, 2.5, abs(ang)));
          if (vPart < 0.5) {
            float rx = abs(fract((vLoc.x / ${DRUM_L.toFixed(2)} + 0.5) * 4.0 + 0.5) - 0.5) * ${(DRUM_L / 4).toFixed(4)};
            vRib = 1.0 - smoothstep(0.006, 0.016, rx);
            col = mix(col, vec3(0.22, 0.1, 0.04), vRib * 0.75);
            float u = 2.0 * vLoc.x / ${DRUM_L.toFixed(2)};
            vInner = (0.35 + 0.65 * (1.0 - u * u)) * (1.0 - vRib * 0.8) * (1.0 - edge * 0.3);
          } else vInner = 0.75 * (1.0 - edge * 0.3);
        }
        else if (vPart < 1.5) { col = mix(vec3(0.85, 0.12, 0.05), vec3(0.98, 0.72, 0.2), smoothstep(0.42, 0.52, vLoc.y)); vInner = 0.7; }
        else if (vPart < 2.5) col = vec3(0.3, 0.2, 0.1);
        else if (vPart < 4.5) { col = vec3(0.7, 0.05, 0.04); vInner = 0.5; }
        else if (vPart < 5.5) { col = vec3(0.95, 0.94, 0.88); vInner = 0.6; }
        else if (vPart < 6.5) col = vec3(0.02);
        else if (vPart < 7.5) { col = vec3(0.82, 0.56, 0.2); vInner = 0.4; }
        else if (vPart < 8.5) { col = vec3(0.65, 0.1, 0.04); vInner = 0.3; }
        else if (vPart < 10.5) { col = mix(vec3(0.85, 0.12, 0.05), vec3(0.98, 0.7, 0.2), smoothstep(0.0, 0.9, length(vLoc.xy - vec2(-0.2, 0.0)))); vInner = 0.7; }
        else if (vPart < 11.5) {
          float sw = sin(atan(vLoc.z, vLoc.x) * 3.0 + vLoc.y * 18.0);
          col = mix(vec3(0.9, 0.2, 0.05), vec3(1.0, 0.75, 0.22), smoothstep(0.2, 0.6, sw)); vInner = 1.3;
        }
        else { col = vec3(0.95, 0.94, 0.88); vInner = 0.4; }
        diffuseColor.rgb = col;`,
      light: 'reflectedLight.directDiffuse -= BRDF_Lambert(material.diffuseColor) * lrLamps(vLrWP, lrNW, 0.0) * 0.8;',
      post: 'gl_FragColor.rgb += diffuseColor.rgb * vec3(0.62, 0.5, 0.36) * vInner;',
    },
  });
  return mat;
}

// the dragon's body: one tube through the poles' heads, rebuilt each frame (uv: x along from the head, y around from
// the spine)
export const DB_S = 72, DB_R = 10;
export function dragonBodyGeometry() {
  const geo = new THREE.BufferGeometry();
  const n = (DB_S + 1) * (DB_R + 1), P = new Float32Array(n * 3), UV = new Float32Array(n * 2), I = [];
  for (let j = 0; j <= DB_S; j++) for (let k = 0; k <= DB_R; k++) { UV[(j * (DB_R + 1) + k) * 2] = j / DB_S; UV[(j * (DB_R + 1) + k) * 2 + 1] = k / DB_R; }
  for (let j = 0; j < DB_S; j++) for (let k = 0; k < DB_R; k++) {
    const a = j * (DB_R + 1) + k, b = a + DB_R + 1;
    I.push(a, b, a + 1, b, b + 1, a + 1);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  geo.setIndex(I);
  return geo;
}
export function dragonBodyMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
  patch(mat, {
    key: 'festdragonbody', snow: 0,
    vertexHead: 'varying vec2 vDb;',
    fragHead: 'varying vec2 vDb;',
    hooks: {
      vertex: 'vDb = uv;',
      map: /* glsl */ `
        // the cloth skin between the drums: red silk printed with small gold scales, a green belly, faintly lit
        float a = vDb.y * 6.2832;
        vec2 g = vec2(vDb.x * 150.0, vDb.y * 12.0);
        g.y += floor(g.x) * 0.5;
        vec2 f = fract(g) - 0.5;
        float edge = smoothstep(0.3, 0.46, length(f * vec2(1.0, 1.3)));
        vec3 col = mix(vec3(0.8, 0.5, 0.12), vec3(0.5, 0.06, 0.03), 0.4 + 0.6 * edge);
        col = mix(col, vec3(0.08, 0.22, 0.1), smoothstep(-0.35, -0.7, cos(a)));
        diffuseColor.rgb = col;`,
      light: 'reflectedLight.directDiffuse -= BRDF_Lambert(material.diffuseColor) * lrLamps(vLrWP, lrNW, 0.0) * 0.8;',
      post: 'gl_FragColor.rgb += diffuseColor.rgb * vec3(0.2, 0.15, 0.1);',
    },
  });
  return mat;
}

// a straight piece of tube from a to b, three-sided, into the arrays
export function tube(P, C, I, ax, ay, az, bx, by, bz, r, col) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / L, uy = dy / L, uz = dz / L;
  let px = -uz, py = 0, pz = ux;
  if (Math.abs(uy) > 0.9) { px = 1; py = 0; pz = 0; }
  const pl = Math.hypot(px, py, pz); px /= pl; py /= pl; pz /= pl;
  const qx = uy * pz - uz * py, qy = uz * px - ux * pz, qz = ux * py - uy * px;
  const base = P.length / 3;
  for (const [x, y, z] of [[ax, ay, az], [bx, by, bz]])
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r;
      P.push(x + px * c + qx * s, y + py * c + qy * s, z + pz * c + qz * s);
      C.push(col[0], col[1], col[2]);
    }
  for (let k = 0; k < 3; k++) { const k1 = (k + 1) % 3; I.push(base + k, base + 3 + k, base + k1, base + k1, base + 3 + k, base + 3 + k1); }
}
