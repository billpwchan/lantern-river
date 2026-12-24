// What lives and trickles on the walls: tufts in the joints, moss, rings on the water, drains.
import * as THREE from 'three';
import { patch } from '../../engine/patch.js';
import { WIND_GLSL, UNIFORMS_GLSL, NOISE, ATMOS } from '../../engine/glsl.js';
import { U } from '../../engine/uniforms.js';
import { LAYER_FX } from '../../engine/layers.js';
import { seeded } from '../site.js';
import { PUD } from './stone.js';

// a tuft of grass, or a fern frond fan, rooted in a joint; the fern's leaflets are cut in the fragment shader
export function tuftGeometry() {
  const R = seeded(77);
  const pos = [], bl = [], idx = [];
  const blades = 9, segs = 3;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + R() * 0.6;
    const lean = 0.25 + R() * 0.45;
    const h = 0.6 + R() * 0.4;
    const base = pos.length / 3;
    const dx = Math.cos(a), dz = Math.sin(a);
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const out = lean * t * (0.6 + 0.4 * t);
      const cx = dx * out, cz = dz * out, cy = h * t * (1 - lean * t * 0.45);
      for (const side of [-1, 1]) {
        pos.push(cx, cy, cz);
        bl.push(t, R(), side, a);
      }
    }
    for (let s = 0; s < segs; s++) {
      const q = base + s * 2;
      idx.push(q, q + 1, q + 3, q, q + 3, q + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(bl, 4));
  g.setIndex(idx);
  return g;
}

export function tuftMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'canal-tuft',
    // lanterns are all dark by day: skip their loop then
    onShader: (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(/lrLamps\(vLrWP, lrNW, ([0-9.]+)\)/, '(uLampOn > 0.01 ? lrLamps(vLrWP, lrNW, $1) : vec3(0.0))');
    },
    snow: 0.6,
    wet: 0.4,
    wrap: 0.5,
    vertexHead: /* glsl */ `
      attribute vec4 aBlade; attribute vec4 aTuft;
      varying vec4 vTb; varying vec4 vTf;
      ${WIND_GLSL}`,
    fragHead: /* glsl */ `varying vec4 vTb; varying vec4 vTf;`,
    hooks: {
      beginNormal: 'objectNormal = vec3(0.0, 1.0, 0.0);',
      vertex: /* glsl */ `
      {
        // aTuft: size, kind (0 grass, 1 fern, 2 water weed), seed, droop
        float kind = aTuft.y;
        vec3 p = position;
        // across the blade: grass blades are thin, fern fronds broad (their leaflets are cut out later)
        float w = kind == 1.0 ? 0.16 * sin(3.1416 * pow(aBlade.x, 0.7)) + 0.01 : 0.025 * (1.0 - aBlade.x * 0.85);
        vec2 dir = vec2(cos(aBlade.w), sin(aBlade.w));
        p.xz += vec2(-dir.y, dir.x) * aBlade.z * w;
        if (kind == 1.0) { p.y *= 0.55; p.xz *= 1.35; p.y -= aBlade.x * aBlade.x * aTuft.w * 0.5; }
        p *= aTuft.x;
        vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 wob = lrWindOffset(root.xyz, p.y + 0.2, kind == 2.0 ? 0.6 : 1.2) * aBlade.x;
        transformed = p + (inverse(mat3(instanceMatrix)) * wob);
        vTb = aBlade; vTf = aTuft;
      }`,
      map: /* glsl */ `
      {
        float kind = vTf.y;
        if (kind == 1.0) {
          // pinnate frond: leaflets either side of the rib, shorter toward the tip
          float t = vTb.x, u = abs(vTb.z);
          float lobe = 0.45 + 0.55 * abs(sin(t * 3.1416 * 7.0));
          if (u > lobe * (1.0 - t * 0.6) && u > 0.08) discard;
        }
        float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
        float r = fract(vTf.z * 7.3 + vTb.y * 0.3);
        vec3 g = mix(vec3(0.1, 0.2, 0.04), vec3(0.24, 0.34, 0.08), r);
        if (kind == 1.0) g = mix(vec3(0.07, 0.17, 0.04), vec3(0.16, 0.28, 0.06), r);
        if (kind == 2.0) g = mix(vec3(0.08, 0.15, 0.05), vec3(0.18, 0.26, 0.08), r);
        vec3 dry = mix(vec3(0.4, 0.32, 0.15), vec3(0.52, 0.44, 0.24), r);
        // a fern's winter fronds are brown and limp, not straw
        vec3 c = g * vec3(1.0, 1.06, 0.88) * sp + g * vec3(0.85, 0.95, 0.75) * su + mix(g, dry, 0.5 + 0.3 * r) * au + mix(dry, g, 0.2) * (kind == 1.0 ? vec3(0.5, 0.42, 0.36) : vec3(0.8)) * wi;
        c *= mix(0.35, 1.0, smoothstep(0.0, 0.5, vTb.x));
        diffuseColor.rgb = c;
      }`,
      light: /* glsl */ `
      {
        vec3 V = normalize(cameraPosition - vLrWP);
        float back = pow(max(dot(-V, uSunDir), 0.0), 3.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * back * 0.3 * lrShadow * vTb.x;
      }`,
    },
  });
  return mat;
}

// snow lying on a coping or a tread: a pillow with a flat top and rounded edges that overhang the stone a little;
// the grid is laid out in the vertex shader at the stone's size, and only while snow lies
export function pillowGeometry() {
  const NX = 10, NZ = 14, pos = [], idx = [];
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) pos.push(i / NX - 0.5, 0, j / NZ - 0.5);
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const a = i * (NZ + 1) + j, b = a + NZ + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

export function pillowMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0 });
  patch(mat, {
    key: 'canal-snow',
    onShader: (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(/lrLamps\(vLrWP, lrNW, ([0-9.]+)\)/, '(uLampOn > 0.01 ? lrLamps(vLrWP, lrNW, $1) : vec3(0.0))');
    },
    snow: 0,
    wet: 0,
    vertexHead: /* glsl */ `
      attribute vec4 aPil;
      float pilH(vec2 q){
        float a = min(abs(q.y) * 2.0, 1.0), b = min(abs(q.x) * 2.0, 1.0);
        return sqrt(max(1.0 - pow(a, 4.0), 0.0)) * pow(max(1.0 - pow(b, 12.0), 0.0), 0.4);
      }`,
    hooks: {
      beginNormal: /* glsl */ `
        float pilK = smoothstep(0.12, 0.85, uSnow);
        if (pilK < 0.01) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
        vec2 pq = position.xz;
        vec3 pc = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float pH = pilK * (0.04 + 0.05 * aPil.z) * (0.75 + 0.5 * lrNoise(pc.xz * 0.7 + aPil.z));
        vec2 ext = aPil.xy + vec2(0.05, 0.045);
        float e = 0.03;
        float hx = (pilH(pq + vec2(e, 0.0)) - pilH(pq - vec2(e, 0.0))) / (2.0 * e) * pH / ext.x;
        float hz = (pilH(pq + vec2(0.0, e)) - pilH(pq - vec2(0.0, e))) / (2.0 * e) * pH / ext.y;
        objectNormal = normalize(vec3(-hx, 1.0, -hz));
        float edgeA = min(abs(pq.y) * 2.0, 1.0);
        vec3 pilP = vec3(pq.x * ext.x, pH * pilH(pq) - 0.022 * smoothstep(0.9, 1.0, edgeA), pq.y * ext.y);`,
      vertex: /* glsl */ `
        transformed = pilP;`,
      map: /* glsl */ `
        diffuseColor.rgb = vec3(0.86, 0.9, 0.96) * (0.94 + 0.06 * lrNoise(vLrWP.xz * 3.0));`,
    },
  });
  return mat;
}

export function ringMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.35 });
  patch(mat, {
    key: 'canal-ring',
    onShader: (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(/lrLamps\(vLrWP, lrNW, ([0-9.]+)\)/, '(uLampOn > 0.01 ? lrLamps(vLrWP, lrNW, $1) : vec3(0.0))');
    },
    snow: 0.5,
    wet: 1,
    hooks: {
      map: /* glsl */ `
        diffuseColor.rgb = mix(vec3(0.07, 0.05, 0.04), vec3(0.3, 0.13, 0.05), smoothstep(0.35, 0.75, lrNoise(vLrWP.xz * 60.0 + vLrWP.y * 45.0)));`,
    },
  });
  return mat;
}

// in the rain each drain outlet pours a thin stream into the canal, and a ring of ripples and froth spreads where it
// lands; drains keep running a little while after the rain stops
export function drainMesh(data) {
  const n = data.length / 8;
  const NS = 12, pos = [], idx = [];
  for (let i = 0; i <= NS; i++) for (const sd of [-1, 1]) pos.push(i / NS, sd, 0);
  for (let i = 0; i < NS; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const b = pos.length / 3;
  pos.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1);
  idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new Float32Array(n * 4), nn = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { m[i * 4 + k] = data[i * 8 + k]; nn[i * 4 + k] = data[i * 8 + 4 + k]; }
  g.setAttribute('aM', new THREE.InstancedBufferAttribute(m, 4));
  g.setAttribute('aN', new THREE.InstancedBufferAttribute(nn, 4));
  g.instanceCount = n;
  const HEAD = `precision highp float;\n${UNIFORMS_GLSL}\n${NOISE}\n${ATMOS}`;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uPud: PUD }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${HEAD}
      attribute vec4 aM; attribute vec4 aN;
      uniform float uPud;
      varying vec3 vWP; varying vec2 vQ; varying float vPart, vFlow, vSeed;
      void main(){
        float flow = max(clamp(uRain * 1.6, 0.0, 1.0), 0.3 * smoothstep(0.55, 0.95, uPud)) * (0.6 + 0.4 * aM.w);
        if (flow < 0.02) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
        vec3 n = vec3(aN.x, 0.0, aN.y);
        float v0 = 0.22 + 0.5 * flow;
        float tf = sqrt(2.0 * aM.y / 9.8);
        vec3 p;
        if (position.z < 0.5) {
          float tau = position.x * tf;
          p = aM.xyz + n * (v0 * tau) + vec3(0.0, -4.9 * tau * tau, 0.0);
          vec3 tang = normalize(n * v0 + vec3(0.0, -9.8 * tau, 0.0));
          vec3 sv = normalize(cross(tang, normalize(cameraPosition - p)));
          p += sv * position.y * (0.01 + 0.022 * flow) * (1.0 + position.x * 0.9);
          vQ = vec2(position.y, position.x);
        } else {
          vec3 hit = aM.xyz + n * (v0 * tf);
          p = vec3(hit.x, 0.012, hit.z) + vec3(position.x, 0.0, position.y) * (0.22 + 0.3 * flow);
          vQ = position.xy;
        }
        vPart = position.z; vFlow = flow; vWP = p; vSeed = aM.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${HEAD}
      varying vec3 vWP; varying vec2 vQ; varying float vPart, vFlow, vSeed;
      void main(){
        vec3 lightC = uAmbUp * 1.2 + uSunCol * max(uSunDir.y, 0.0) * 0.3;
        vec3 col; float a;
        if (vPart < 0.5) {
          // clear water: the wall shows through its middle, its edges catch the sky, and lower down the rope breaks
          // into drops
          float acr = abs(vQ.x);
          float body = 1.0 - smoothstep(0.55, 1.0, acr);
          float rim = smoothstep(0.3, 0.8, acr) * body;
          float streak = lrNoise(vec2(vQ.x * 3.0 + vSeed * 10.0, vQ.y * 14.0 - uTime * 9.0));
          float beads = smoothstep(0.35, 0.6, lrNoise(vec2(vSeed * 7.0 + vQ.x * 0.5, vQ.y * 22.0 - uTime * 14.0)));
          a = body * mix(1.0, beads, smoothstep(0.35, 0.95, vQ.y)) * (0.1 + 0.4 * rim + 0.25 * streak) * vFlow;
          col = mix(uSkyHor * 0.85, vec3(0.9, 0.93, 0.95) * lightC, 0.2 + 0.6 * rim * streak);
        } else {
          float r = length(vQ);
          if (r > 1.0) discard;
          float ring = 0.0;
          for (int k = 0; k < 3; k++) {
            float ph = fract(uTime * 1.3 + float(k) / 3.0 + vSeed);
            ring += smoothstep(0.06, 0.0, abs(r - 0.15 - ph * 0.85)) * (1.0 - ph);
          }
          float foam = smoothstep(0.32, 0.0, r) * (0.45 + 0.55 * lrNoise(vQ * 7.0 + vec2(uTime * 2.3, -uTime * 1.7)));
          a = (ring * 0.3 + foam * 0.75) * vFlow;
          col = vec3(0.8, 0.84, 0.86) * lightC;
        }
        if (a < 0.004) discard;
        gl_FragColor = vec4(lrAtmos(col, vWP), a);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.layers.set(LAYER_FX);
  mesh.renderOrder = 10;
  mesh.name = 'canalDrains';
  return mesh;
}
