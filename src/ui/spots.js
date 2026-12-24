// Where the piece in hand fits: a soft gold pad on each free stretch of bank or ground near the eye, breathing
// slowly, fading with distance. One of them can be the spot a goal points at: it pulses and sends out a ring.
import * as THREE from 'three';
import { LAYER_FX } from '../engine/layers.js';
import { U } from '../engine/uniforms.js';

const MAX = 24;

const VERT = /* glsl */ `
attribute float aK;
varying vec2 vP; varying vec3 vWP; varying float vK; varying float vBad; varying float vPh; varying vec2 vS;
void main(){
  vS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
  vP = position.xz * 2.0;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  // aK: 0 the footprint under the ghost, 1 the spot a goal points at, 2 a footprint that does not fit
  vK = step(0.5, aK) * (1.0 - step(1.5, aK));
  vBad = step(1.5, aK);
  vPh = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform float uTime, uShow, uNight, uFocus;
uniform sampler2D tDepth; uniform vec2 uRes, uNF;
varying vec2 vP; varying vec3 vWP; varying float vK; varying float vBad; varying float vPh; varying vec2 vS;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
void main(){
  // a rounded rectangle in metres, the footprint's own shape: a line round its edge and a faint fill
  vec2 m = abs(vP) * vS * 0.5;
  vec2 half_ = vS * 0.5 - 0.7;
  float edge = length(max(m - half_ + 0.9, 0.0)) - 0.9 + min(max(m.x - half_.x - 0.9, m.y - half_.y - 0.9), 0.0);
  float px = fwidth(edge), aa = px * 1.2, e = abs(edge + 0.2);
  // a line of slaked lime poured on the ground as a mason marks a plot (放线): a hand wide, uneven, thin where the hand
  // moved fast; never finer than a pixel or so, so a plot far off still has an edge
  vec2 along = vWP.xz;
  float powder = n2(along * 9.0) * 0.6 + n2(along * 27.0) * 0.4, pour = n2(along * 1.3 + 7.0);
  float w0 = max(0.045 + 0.035 * pour + 0.02 * vK, px * 0.7) * mix(1.0, 0.65, uNight);
  float line = (1.0 - smoothstep(w0, w0 + max(px, 0.03), e)) * mix(0.55 + 0.45 * smoothstep(0.25, 0.6, powder), 0.85, smoothstep(0.05, 0.12, px));
  // a peg's worth of lime at each corner
  vec2 cq = m - (half_ - 0.05);
  float inner = (1.0 - smoothstep(0.12, 0.12 + max(px, 0.03), length(cq))) * 0.9;
  float fill = 1.0 - smoothstep(-0.6, 0.0, edge);
  float glow = exp(-e * e * 9.0) * 0.3;
  float breathe = 0.8 + 0.2 * sin(uTime * 1.9 + vPh);
  float d = distance(cameraPosition, vWP);
  float fade = 1.0 - smoothstep(55.0, 150.0, d);
  float beat = vK * (0.5 + 0.5 * sin(uTime * 4.2));
  float w = fract(uTime * 0.55);
  float ring = vK * (1.0 - smoothstep(0.0, 0.18 + aa, abs(edge - w * 3.0))) * (1.0 - w);
  // by day an umber line on a warm gold wash (gold alone vanishes on the rape fields); by night a pale gold line
  // that glows without blooming, apart from the orange of the lanterns
  vec3 lineC = mix(vec3(0.34, 0.2, 0.05), vec3(1.0, 0.84, 0.54) * 0.055, uNight);
  vec3 fillC = mix(vec3(1.0, 0.78, 0.3) * 2.4, vec3(1.0, 0.8, 0.46) * 0.2, uNight);
  float aLine = max(line, inner) * mix(1.0, 0.9, uNight);
  float aFill = fill * mix(0.16, 0.08, uNight) + glow * mix(0.32, 0.4, uNight);
  float a = (aLine + aFill) * breathe * (1.0 + beat * 0.45) * fade + ring * 0.4;
  // drawn over whatever stands in front (a tree, a roof), but faintly there, so a pad under a canopy still shows
  float hidden = step(0.6, linZ(gl_FragCoord.z) - linZ(texture2D(tDepth, gl_FragCoord.xy / uRes).x));
  a *= mix(1.0, 0.32 + 0.12 * vK, hidden);
  vec3 col = mix(fillC, lineC, clamp(aLine / max(aLine + aFill, 1e-3), 0.0, 1.0));
  col = mix(col, mix(vec3(0.62, 0.12, 0.06), vec3(1.0, 0.24, 0.13) * 0.42, uNight), vBad);
  col = mix(col, mix(vec3(0.5, 0.3, 0.06), vec3(1.0, 0.9, 0.65) * 0.35, uNight), ring);
  gl_FragColor = vec4(col, clamp(a * uShow, 0.0, 1.0));
}`;

export function createSpots({ heightAt }) {
  const uniforms = { uTime: { value: 0 }, uShow: { value: 0 }, uNight: U.uNight, uFocus: { value: 0 }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.1, 1000) } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, depthTest: false });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const k = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  geo.setAttribute('aK', k);
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  // hidden by count, never by visibility, so the prewarm compiles it
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.layers.set(LAYER_FX);
  mesh.renderOrder = 9;
  mesh.name = 'spots';
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
  let want = 0, key = '';
  return {
    root: mesh,
    // list: [{ x, z, yaw, fp: { hx, hz } }]; kinds: per spot 0 (the ghost's footprint), 1 (a goal's spot) or 2 (a
    // footprint that does not fit)
    set(list, kinds = []) {
      const focus = kinds.indexOf(1);
      const kk = list.map((s, i) => `${s.x.toFixed(2)},${s.z.toFixed(2)},${(s.yaw ?? 0).toFixed(3)},${kinds[i] ?? 0}`).join('|');
      if (kk === key) { want = list.length ? 1 : 0; return; }
      key = kk;
      const n = Math.min(list.length, MAX);
      for (let i = 0; i < n; i++) {
        const s = list[i];
        _p.set(s.x, Math.max(heightAt(s.x, s.z), 0) + 0.35, s.z);
        _q.setFromAxisAngle(_y, s.yaw ?? 0);
        // a building's pad at least 3 m across; a small thing's (a river lantern) a ring about its own size
        const small = (s.fp?.hx ?? 2) < 1;
        _s.set(small ? 2 * s.fp.hx + 0.8 : Math.max(2 * (s.fp?.hx ?? 2) + 1.4, 3), 1, small ? 2 * s.fp.hz + 0.8 : Math.max(2 * (s.fp?.hz ?? 2) + 1.4, 3));
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
        k.array[i] = kinds[i] ?? 0;
      }
      uniforms.uFocus.value = focus >= 0 && focus < n ? 1 : 0;
      mesh.instanceMatrix.needsUpdate = true;
      k.needsUpdate = true;
      if (n) mesh.count = n;
      want = n ? 1 : 0;
    },
    clear() { want = 0; key = ''; },
    // pipe: the scene's opaque depth, to know what stands in front of a pad
    update(dt, pipe, camera) {
      uniforms.uTime.value += dt;
      if (pipe?.rtOpaque) { uniforms.tDepth.value = pipe.rtOpaque.depthTexture; uniforms.uRes.value.set(pipe.W, pipe.H); uniforms.uNF.value.set(camera.near, camera.far); }
      const s = uniforms.uShow.value;
      uniforms.uShow.value = s + (want - s) * (1 - Math.exp(-dt * (want ? 6 : 10)));
      if (!want && uniforms.uShow.value < 0.01) mesh.count = 0;
    },
  };
}
