// The mulberry plots (桑园) of a silk town: rows of pollards, each a short trunk with a few arms ending in knuckled fists
// (拳桑) where last year's whips were cut, and from the fists long straight whips, leaved all the way up: small fresh
// leaves in spring, a dark green wall in summer, yellow and thinning in autumn, bare whips over the snow in winter.
// Each plot is one instanced mesh near and one further off; past FAR the ground's own paint carries the rows.
import * as THREE from 'three';
import { patch } from '../engine/patch.js';
import { U } from '../engine/uniforms.js';
import { UNIFORMS_GLSL, NOISE } from '../engine/glsl.js';
import { LAYER_NOREFL } from '../engine/layers.js';
import { mulberryPlots, fieldBlocked } from './fields.js';
import { heightAt, seeded } from './site.js';

const MULB_ROW = 2.2, MULB_STEP = 1.25;
const NEAR = 24, FAR = 135;

// one pollard. aM: x part (0 wood, 1 leaf), y a number of the leaf's own, z height in the plant 0..1, w how open to the sky
// aR: the leaf's joint with its whip, from which it grows
function pollard(seed, near) {
  const R = seeded(seed), rr = (a, b) => a + (b - a) * R();
  const pos = [], nrm = [], aM = [], aR = [], idx = [];
  const H = 2.1;
  const open = (p) => Math.min(1, 0.35 + 0.65 * Math.max((p.y - 0.4) / 1.5, Math.hypot(p.x, p.z) / 0.75));
  const vert = (p, n, part, id, j) => { pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z); aM.push(part, id, Math.min(1, Math.max(0, p.y / H)), open(p)); aR.push(j.x, j.y, j.z); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // a tapering limb through the points given, S sides
  const limb = (pts, rad, S) => {
    const id = R(), b = pos.length / 3, up = V(0, 1, 0);
    const rough = rad[0] > 0.03 ? 0.22 : 0;
    pts.forEach((p, i) => {
      const d = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
      const s = V(0, 0, 1).cross(d).normalize(), t = d.clone().cross(s);
      for (let k = 0; k <= S; k++) {
        const a = (k / S) * Math.PI * 2, n = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a));
        vert(p.clone().addScaledVector(n, rad[i] * (1 + rough * Math.sin(k * 2.4 + i * 1.9 + id * 9) * (k === S ? 0 : 1))), n.addScaledVector(up, 0.1).normalize(), 0, id, p);
      }
    });
    for (let i = 0; i < pts.length - 1; i++)
      for (let k = 0; k < S; k++) { const a = b + i * (S + 1) + k, c = a + S + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  };
  // a heart-shaped leaf on its stalk: folded a little along its rib, its tip drooping
  const leaf = (j, az, L) => {
    const id = R(), out = V(Math.cos(az), rr(-0.15, 0.35), Math.sin(az)).normalize(), side = V(-Math.sin(az), 0, Math.cos(az));
    const at = (a, w, drop) => j.clone().addScaledVector(out, L * a).addScaledVector(side, L * w).add(V(0, -L * drop, 0));
    const b = pos.length / 3;
    // lit as a part of the bush, tilted its own way
    const nb = V(j.x * 0.9, 0.75, j.z * 0.9).normalize().add(V(rr(-0.35, 0.35), rr(0, 0.35), rr(-0.35, 0.35))).normalize();
    const P = near
      ? [at(0.2, 0, 0.02), at(0.1, 0.29, 0.04), at(0.55, 0.42, 0.16), at(1.24, 0, 0.48), at(0.55, -0.42, 0.16), at(0.1, -0.29, 0.04)]
      : [at(0.1, 0, 0), at(0.55, 0.46, 0.16), at(1.22, 0, 0.45), at(0.55, -0.46, 0.16)];
    for (const p of P) vert(p, nb, 1, id, j);
    for (let k = 1; k < P.length - 1; k++) idx.push(b, b + k, b + k + 1);
  };
  const th = rr(0.42, 0.62), tr = rr(0.055, 0.075), S = near ? 6 : 4;
  const top = V(rr(-0.06, 0.06), th, rr(-0.06, 0.06));
  limb(near ? [V(0, -0.1, 0), V(rr(-0.03, 0.03), th * 0.25, rr(-0.03, 0.03)), V(rr(-0.04, 0.04), th * 0.6, rr(-0.04, 0.04)), top] : [V(0, -0.1, 0), top], near ? [tr * 1.45, tr * 1.05, tr * 0.95, tr * 1.15] : [tr * 1.3, tr * 1.05], S);
  const arms = 3 + (R() < 0.5 ? 1 : 0), a0 = R() * 6.28;
  for (let a = 0; a < arms; a++) {
    const az = a0 + (a / arms) * 6.283 + rr(-0.3, 0.3), reach = rr(0.16, 0.28);
    const fist = top.clone().add(V(Math.cos(az) * reach, rr(0.14, 0.28), Math.sin(az) * reach));
    const mid = top.clone().lerp(fist, 0.55).add(V(0, -0.03, 0));
    // the fist: swollen where the whips have been cut back year after year
    limb([top, mid, fist, fist.clone().add(V(Math.cos(az) * 0.03, 0.07, Math.sin(az) * 0.03))], [tr * 0.8, tr * 0.6, tr * 1.05, tr * 0.3], near ? 5 : 3);
    const whips = near ? 4 : 3;
    for (let w = 0; w < whips; w++) {
      const wa = az + (w / whips - 0.4) * 2.4 + rr(-0.25, 0.25), lean = rr(0.12, 0.42), len = rr(0.85, 1.45);
      const d = V(Math.cos(wa) * lean, 1, Math.sin(wa) * lean).normalize(), bow = V(Math.cos(wa), 0, Math.sin(wa)).multiplyScalar(rr(0.02, 0.12));
      const w1 = rr(0, 6.28), w2 = rr(0.006, 0.02);
      const on = (t) => fist.clone().add(V(0, 0.03, 0)).addScaledVector(d, len * t).addScaledVector(bow, t * t).add(V(Math.sin(t * 9 + w1) * w2, 0, Math.cos(t * 7 + w1) * w2));
      limb(near ? [on(0), on(0.45), on(1)] : [on(0), on(1)], near ? [0.013, 0.009, 0.003] : [0.015, 0.005], 3);
      const n = near ? Math.round(len / 0.105) : Math.round(len / 0.17);
      for (let k = 0; k < n; k++) {
        const t = 0.1 + 0.9 * (k + rr(0.1, 0.9)) / n;
        leaf(on(t), wa + k * 2.4 + rr(-0.5, 0.5), (near ? rr(0.12, 0.2) : rr(0.2, 0.28)) * (1.12 - 0.45 * t));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aM', new THREE.Float32BufferAttribute(aM, 4));
  g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 3));
  g.setIndex(idx);
  return g;
}

const HEAD = /* glsl */ `attribute vec4 aM; attribute vec3 aR; varying vec4 vM; varying float vMb;`;
const VERT = /* glsl */ `
{
  float mbId = fract(instanceMatrix[3].x * 0.731 + instanceMatrix[3].z * 0.419);
  vM = aM; vMb = mbId;
  if (aM.x > 0.5) {
    // leaves open from the foot of the whip upward in spring; in autumn they go one by one; none in winter
    float mbLeaf = uSeason.x * mix(1.0, 0.68, aM.z) + uSeason.y + uSeason.z * step(0.22, fract(aM.y * 7.7 + mbId)) * 0.95;
    transformed = aR + (transformed - aR) * mbLeaf;
    transformed.y += sin(uTime * (2.1 + aM.y * 1.7) + aM.y * 40.0 + mbId * 6.28) * 0.012 * uWind.z * mbLeaf;
  }
  // the whips sway, more toward their tips
  float mbB = aM.z * aM.z * (0.5 + 0.5 * sin(uTime * 1.35 + instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.7)) * uWind.z;
  transformed.xz += vec2(0.055, 0.035) * mbB;
  // gone into the ground's paint further off
  transformed *= 1.0 - smoothstep(${(FAR - 35).toFixed(1)}, ${FAR.toFixed(1)}, distance(uViewPos.xz, instanceMatrix[3].xz));
}`;

function material() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'farm-mulberry', snow: 0.75, wet: 0.5, wrap: 0.4,
    vertexHead: HEAD,
    fragHead: 'varying vec4 vM; varying float vMb;',
    hooks: {
      vertex: VERT,
      map: /* glsl */ `
      {
        vec3 c;
        if (vM.x > 0.5) {
          float r = vM.y, r2 = fract(vM.y * 13.7);
          vec3 spr = mix(vec3(0.1, 0.2, 0.024), vec3(0.17, 0.3, 0.045), r), sum = mix(vec3(0.03, 0.085, 0.014), vec3(0.062, 0.145, 0.024), r);
          vec3 aut = mix(vec3(0.42, 0.29, 0.035), vec3(0.17, 0.19, 0.03), smoothstep(0.45, 0.75, r2 + vMb * 0.3 - 0.15));
          c = spr * uSeason.x + sum * uSeason.y + aut * uSeason.z + spr * uSeason.w;
          c *= 0.85 + 0.3 * r2;
        } else {
          float cr = lrNoise(vec2((vLrWP.x + vLrWP.z) * 38.0, vLrWP.y * 7.0)) * 0.6 + lrNoise(vLrWP.xz * 11.0 + vLrWP.y * 13.0) * 0.4;
          vec3 old = mix(vec3(0.05, 0.042, 0.034), vec3(0.17, 0.15, 0.125), smoothstep(0.3, 0.72, cr));
          old = mix(old, vec3(0.075, 0.095, 0.035), smoothstep(0.55, 0.75, lrNoise(vLrWP.xz * 5.0 + 3.0)) * 0.5 * (1.0 - vM.z));
          c = mix(old, vec3(0.15, 0.115, 0.08) * (0.75 + 0.5 * vM.y), smoothstep(0.38, 0.5, vM.z));
        }
        diffuseColor.rgb = c;
      }`,
      normal: /* glsl */ `normal = normalize(vNormal); roughnessFactor = vM.x > 0.5 ? 0.5 : 0.9;`,
      light: /* glsl */ `
      {
        vec3 alb = material.diffuseColor, L = uSunDir;
        float leaf = step(0.5, vM.x), ndl = dot(lrNW, L);
        vec3 toEye = normalize(cameraPosition - vLrWP), sunL = uSunCol * lrShadow;
        float through = (pow(max(dot(-toEye, L), 0.0), 4.0) * 1.2 + max(-ndl, 0.0) * 0.35) * leaf;
        reflectedLight.directDiffuse += sunL * BRDF_Lambert(alb) * ((max((ndl + 0.5) / 1.5, 0.0) - max(ndl, 0.0)) * 0.7 * leaf + through * min(alb * 2.6, vec3(0.8)));
        float ao = mix(1.0, vM.w, mix(0.35, 1.0, 1.0 - uSeason.w));
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * 0.7;
        reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); reflectedLight.directSpecular *= ao * 0.5;
      }`,
    },
  });
  return mat;
}
function depth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${NOISE}\n${HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
  };
  m.customProgramCacheKey = () => 'lrMulberryDepth';
  return m;
}

// -> a group with update(camera, buildings): which plots show, and which of their pollards a building has taken
export function createMulberries(LITE) {
  const root = new THREE.Group();
  root.name = 'mulberries';
  const near = LITE ? NEAR * 0.6 : NEAR;
  const K = 3, gN = [], gF = [];
  for (let k = 0; k < K; k++) { gN.push(pollard(4100 + k * 17, true)); gF.push(pollard(4100 + k * 17, false)); }
  const mat = material(), dep = depth();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  const plots = mulberryPlots(MULB_ROW, MULB_STEP).map((P, n) => {
    const R = seeded(9100 + n * 7);
    P.at = P.pts.map(([x, z]) => {
      const k = 0.82 + 0.36 * R();
      return { x: x + (R() - 0.5) * 0.24, z: z + (R() - 0.5) * 0.24, yaw: R() * 6.28, k, h: k * (0.92 + 0.16 * R()) };
    });
    for (const a of P.at) a.y = heightAt(a.x, a.z) - 0.04;
    const c = new THREE.Vector3(P.x, heightAt(P.x, P.z) + 1, P.z);
    const r = Math.max(...P.at.map((a) => Math.hypot(a.x - P.x, a.z - P.z))) + 2;
    P.sphere = new THREE.Sphere(c, r);
    P.meshes = [gN[n % K], gF[n % K]].map((g, l) => {
      const m = new THREE.InstancedMesh(g, mat, P.at.length);
      m.boundingSphere = P.sphere; m.customDepthMaterial = dep;
      m.castShadow = l === 0 || !LITE; m.receiveShadow = true;
      m.layers.set(LAYER_NOREFL);
      m.matrixAutoUpdate = false; m.visible = false;
      root.add(m);
      return m;
    });
    return P;
  });
  const fill = (P, buildings, trees) => {
    const by = trees.filter((t) => !t.gone && Math.hypot(t.x - P.sphere.center.x, t.z - P.sphere.center.z) < P.sphere.radius + 3);
    const live = P.at.filter((a) => !fieldBlocked(a.x, a.z, buildings) && !by.some((t) => Math.hypot(t.x - a.x, t.z - a.z) < 1.8));
    for (const m of P.meshes) {
      live.forEach((a, i) => m.setMatrixAt(i, m4.compose(p.set(a.x, a.y, a.z), q.setFromAxisAngle(up, a.yaw), s.set(a.k, a.h, a.k))));
      m.count = live.length;
      m.instanceMatrix.needsUpdate = true;
    }
  };
  let sig = null, turn = 0;
  root.userData.update = (eye, buildings, trees) => {
    // a house or a tree set down on a plot, or taken away: its pollards go, or come back
    if (turn++ % 20 === 0) {
      let h = buildings.length;
      for (const t of trees) if (!t.gone) h = (h * 31 + Math.round(t.x * 10) * 7 + Math.round(t.z * 10)) | 0;
      for (const b of buildings) h = (h * 31 + Math.round(b.x * 10) * 7 + Math.round(b.z * 10)) | 0;
      if (h !== sig) { sig = h; for (const P of plots) fill(P, buildings, trees); }
    }
    for (const P of plots) {
      const d = Math.max(0, Math.hypot(eye.x - P.sphere.center.x, eye.z - P.sphere.center.z) - P.sphere.radius);
      P.isNear = d < (P.isNear ? near + 4 : near);
      P.meshes[0].visible = P.isNear;
      P.meshes[1].visible = !P.isNear && d < FAR;
    }
  };
  root.userData.plots = plots;
  return root;
}
