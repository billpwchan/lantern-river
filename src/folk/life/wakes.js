// Wakes behind hulls and birds, rings where something touches the water.
import * as THREE from 'three';
import { U } from '../../engine/uniforms.js';
import { UNIFORMS_GLSL, NOISE, ATMOS } from '../../engine/glsl.js';
import { LAYER_FX } from '../../engine/layers.js';

// ------------------------------------------------------------------ wakes and ripple rings on the water
export function wakeMesh(cap) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); // x, z, heading, kind (0 V wake, 1 rings)
  const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); // size (m), strength, seed, speed
  a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aW', a); g.setAttribute('aW2', b);
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${UNIFORMS_GLSL}
      attribute vec4 aW; attribute vec4 aW2;
      varying vec2 vQ; varying vec4 vW; varying vec4 vW2; varying vec3 vWP;
      void main(){
        float s = aW2.x;
        float c = cos(aW.z), sn = sin(aW.z);
        // local: x across, z ahead (the V opens behind, toward -z)
        vec2 l = position.xz * s;
        if (aW.w < 0.5) l.y = l.y - s * 0.8;
        vec3 wp = vec3(aW.x + l.x * c + l.y * sn, 0.015, aW.y - l.x * sn + l.y * c);
        vQ = l; vW = aW; vW2 = aW2; vWP = wp;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      ${UNIFORMS_GLSL}
      ${NOISE}
      ${ATMOS}
      varying vec2 vQ; varying vec4 vW; varying vec4 vW2; varying vec3 vWP;
      void main(){
        float s = vW2.x, k = vW2.y, seed = vW2.z;
        float lite = 0.0, dark = 0.0;
        if (vW.w < 0.5) {
          // a faint V behind the bird, a few body lengths long: each arm a row of short wavelets set slantwise
          // (the Kelvin angle), broken, not a line, and gone within a metre or two
          float back = -vQ.y;
          if (back < 0.0) discard;
          float lat = abs(vQ.x);
          float edge = back * 0.36;
          float t = uTime * 2.2 + seed * 10.0;
          float crest = 0.0;
          for (int i = 0; i < 2; i++) {
            float o = float(i) * 0.05 * s;
            crest += exp(-pow((lat - edge + o) / (0.01 * s + back * 0.03), 2.0)) * (1.0 - float(i) * 0.45);
          }
          crest *= smoothstep(0.2, 0.9, 0.5 + 0.5 * sin((back * 0.94 + lat * 0.34) * 70.0 / s - t * 1.3 + lrNoise(vQ * 9.0 / s + seed * 7.0) * 4.0));
          float trans = (0.5 + 0.5 * sin(back * 38.0 / s - t * 1.5)) * exp(-lat / (0.04 * s + back * 0.05)) * smoothstep(0.0, 0.08 * s, back);
          float fade = exp(-back / (0.32 * s)) * smoothstep(1.3 * s, 0.4 * s, back) * smoothstep(0.0, 0.06 * s, back) * smoothstep(edge + 0.08 * s, edge - 0.02, lat - 0.02);
          lite = (crest * 0.6 + trans * 0.15) * fade;
          dark = crest * fade * 0.2;
        } else {
          // rings spreading from where hands, beaks or a hull disturb the water
          float r = length(vQ) / s;
          float acc = 0.0;
          for (int i = 0; i < 3; i++) {
            float age = fract(uTime * 0.35 * vW2.w + seed + float(i) / 3.0);
            float rr = age;
            acc += exp(-pow((r - rr) / (0.02 + 0.05 * age), 2.0)) * (1.0 - age) * (1.0 - age);
          }
          lite = acc * 0.8;
          dark = acc * 0.25;
          if (r > 1.0) discard;
        }
        float a = clamp(lite * 0.55 * k, 0.0, vW.w < 0.5 ? 0.22 : 0.6);
        vec3 col = mix(uSkyHor, uSkyZen, 0.3) * 1.25 + uSunCol * 0.05;
        col = lrAtmos(col, vWP);
        if (a < 0.003) discard;
        gl_FragColor = vec4(col, a);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.layers.set(LAYER_FX);
  mesh.renderOrder = 5;
  mesh.name = 'wakes';
  return { mesh, a, b, cap };
}
