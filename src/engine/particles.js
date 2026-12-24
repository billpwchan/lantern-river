// What drifts, falls, rises or glows: willow catkins and peach petals in spring, yellow leaves in autumn, snow and
// rain round the camera; kitchen smoke (炊烟) rising from the houses at breakfast and supper; fireflies over the
// canal banks on summer nights. Motion runs in the vertex shaders; the CPU sets a few weights per frame.
import * as THREE from 'three';
import { U } from './uniforms.js';
import { UNIFORMS_GLSL, NOISE, ATMOS } from './glsl.js';
import { LAYER_FX, LAYER_FXREFL } from './layers.js';
import { CANALS, SITE, LANE_W, LAKE, heightAt, lakeDist, seeded } from '../land/site.js';
import { BU } from '../town/kit/state.js';
import { createLampFx } from './kindle.js';

const HEAD = /* glsl */ `
  precision highp float;
  ${UNIFORMS_GLSL}
  ${NOISE}
  ${ATMOS}
  float lrTrans(vec3 wp){ vec3 v = wp - cameraPosition; float d = length(v); return exp(-lrOptical(cameraPosition, v / max(d, 1e-4), d)); }
`;

function quadGeo(count, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size, fn] of attrs) {
    const a = new Float32Array(count * size);
    for (let i = 0; i < count; i++) fn(a, i * size, i);
    g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size));
  }
  g.instanceCount = count;
  return g;
}
function fxMesh(geo, mat, name, refl = false) {
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.layers.set(LAYER_FX);
  if (refl) m.layers.enable(LAYER_FXREFL);
  m.name = name;
  m.renderOrder = 10;
  return m;
}

// ------------------------------------------------------------------ falling things around the camera
function fallers() {
  const N = 11000;
  const R = seeded(5);
  const geo = quadGeo(N, [['aSeed', 4, (a, o) => { a[o] = R(); a[o + 1] = R(); a[o + 2] = R(); a[o + 3] = R(); }]]);
  const uniforms = { ...U, uCam: { value: new THREE.Vector3() }, uPetal: { value: 0 }, uLeaf: { value: 0 }, uSnowFall: { value: 0 }, uRainFall: { value: 0 }, uHalfH: { value: 540 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${HEAD}
      attribute vec4 aSeed;
      uniform vec3 uCam; uniform float uPetal, uLeaf, uSnowFall, uRainFall, uHalfH; // uHalfH: half the drawn height, px
      varying vec2 vUv; varying vec3 vWP; varying float vKind, vAlpha; varying vec3 vN; varying float vSub;
      mat3 rotAxis(vec3 a, float t){ float c = cos(t), s = sin(t), C = 1.0 - c;
        return mat3(c + a.x*a.x*C, a.y*a.x*C + a.z*s, a.z*a.x*C - a.y*s, a.x*a.y*C - a.z*s, c + a.y*a.y*C, a.z*a.y*C + a.x*s, a.x*a.z*C + a.y*s, a.y*a.z*C - a.x*s, c + a.z*a.z*C); }
      void main(){
        float id = float(gl_InstanceID) / 11000.0;
        // budget by kind: spring drift or autumn leaves 0..0.19, snow 0.19..0.395, rain 0.395..1
        float kind = id < 0.19 ? (uPetal >= uLeaf ? 0.0 : 1.0) : id < 0.395 ? 2.0 : uSnowFall > uRainFall ? 2.0 : 3.0;
        bool thick = kind < 2.5 && id >= 0.395; // the rain's slots, idle while it snows: a thicker fall in the air ahead of the lens
        float k = kind < 1.5 ? max(uPetal, uLeaf) : kind < 2.5 ? uSnowFall : uRainFall;
        float slot = kind < 1.5 ? id / 0.19 : kind < 2.5 && !thick ? (id - 0.19) / 0.205 : (id - 0.395) / 0.605;
        vKind = kind; vSub = aSeed.w;
        // spring drift and autumn leaves only near the lens: a smaller share of the slots in a small box ahead of it
        if (kind < 1.5) k *= 0.4;
        if (slot > k) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 box = kind < 1.5 ? vec3(26.0, 14.0, 26.0) : thick ? vec3(40.0, 24.0, 40.0) : kind < 2.5 ? vec3(60.0, 30.0, 60.0) : vec3(30.0, 20.0, 30.0);
        vec3 wind = vec3(uWind.x, 0.0, uWind.y) * (0.4 + uWind.z * 2.4);
        // catkins hang in the air and barely fall; petals and leaves flutter down; rain drives
        bool catkin = kind < 0.5 && aSeed.w < 0.65;
        float fall = kind < 1.5 ? (catkin ? 0.12 + aSeed.w * 0.2 : 0.75 + aSeed.w * 0.5) : kind < 2.5 ? 1.0 + aSeed.w * 0.6 : 10.0 + aSeed.w * 3.5;
        vec3 vel = wind * (kind > 2.5 ? 0.35 : catkin ? 0.45 : 1.0) + vec3(0.0, -fall, 0.0);
        vec3 p = aSeed.xyz * box + vel * uTime;
        // down idles on the air in slow loops; petals and leaves wobble faster as they fall
        float wf = catkin ? 0.3 : 1.0;
        if (kind < 2.5) p += vec3(sin(uTime * 1.3 * wf + aSeed.x * 40.0), sin(uTime * 0.9 * wf + aSeed.y * 30.0) * (catkin ? 1.2 : 0.4), cos(uTime * 1.1 * wf + aSeed.z * 50.0)) * (kind < 1.5 ? 0.9 : 0.35);
        vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        vec3 c0 = kind < 1.5 ? cameraPosition + fwd * 10.0 : kind > 2.5 ? cameraPosition + fwd * 13.0 : thick ? cameraPosition + fwd * 17.0 : uCam + vec3(0.0, box.y * 0.3, 0.0);
        p = mod(p - c0 + box * 0.5, box) - box * 0.5 + c0;
        vec3 rel = (p - c0) / (box * 0.5);
        float edge = 1.0 - smoothstep(0.75, 1.0, max(abs(rel.x), max(abs(rel.y), abs(rel.z))));
        float dc = distance(p, cameraPosition);
        vAlpha = edge * smoothstep(0.6, 1.8, dc);
        if (kind < 1.5) vAlpha *= catkin ? smoothstep(11.0, 4.0, dc) : smoothstep(17.0, 8.0, dc);
        vec3 corner = position;
        vec3 wp;
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        if (catkin) {
          // a tuft of willow down: a soft sprite facing the camera
          float s = 0.03 + aSeed.y * 0.03;
          wp = p + (cr * corner.x + cu * corner.y) * s;
          vN = vec3(0.0, 1.0, 0.0);
        } else if (kind > 0.5 && kind < 1.5) {
          // an autumn leaf of 4 to 8 cm with its stalk: most come down face up, rocking about their length and
          // sliding sideways with each swing; the rest tumble end over end. Seen edge-on a leaf is a sliver, as it is.
          float len = 0.04 + aSeed.y * 0.04;
          float ph = uTime * (2.2 + aSeed.w * 2.5) + aSeed.x * 40.0;
          float yaw = uTime * (0.3 + aSeed.z * 0.6) * (aSeed.x < 0.5 ? 1.0 : -1.0) + aSeed.z * 30.0;
          vec3 hx = vec3(cos(yaw), 0.0, sin(yaw)), hz = vec3(-sin(yaw), 0.0, cos(yaw));
          vec3 ex, ey;
          if (fract(aSeed.z * 7.0) < 0.7) {
            float rock = sin(ph) * (0.5 + aSeed.y * 0.5), pitch = 0.3 * sin(ph * 0.5 + aSeed.y * 9.0);
            ex = hx * cos(rock) + vec3(0.0, sin(rock), 0.0);
            ey = hz * cos(pitch) + vec3(0.0, sin(pitch), 0.0);
            p += hx * cos(ph) * 0.12;
          } else {
            float tum = ph * 1.7;
            ex = hx;
            ey = hz * cos(tum) + vec3(0.0, sin(tum), 0.0);
          }
          wp = p + ex * (corner.x * len * 1.2) + ey * (corner.y * len * 1.3);
          vN = cross(ex, ey);
        } else if (kind < 1.5) {
          // a petal rocks and spins as it falls but is never seen edge-on: an edge-on quad, held to the 3 px floor
          // below, is a long sliver, which reads as a streak
          vec3 toC = normalize(cameraPosition - p);
          vec3 ax = normalize(cross(toC, normalize(aSeed.zxy - 0.5 + 0.001)) + vec3(0.0, 1e-3, 0.0));
          mat3 r = rotAxis(ax, sin(uTime * (1.2 + aSeed.w * 2.0) + aSeed.x * 20.0) * 1.0);
          float s = 0.04;
          float spin = uTime * (0.5 + aSeed.y * 1.5) + aSeed.z * 30.0;
          vec2 c2 = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * vec2(corner.x * s, corner.y * s * 0.8);
          wp = p + r * (cr * c2.x + cu * c2.y);
          vN = r * toC;
        } else if (kind < 2.5) {
          // flakes of every size, most of them small; the few big ones tumble
          float s = 0.024 + pow(aSeed.w, 4.0) * 0.05;
          // the ones by the lens are out of its focus: wider, and thinner by as much
          float blur = 1.0 + 1.3 * smoothstep(7.0, 2.0, dc);
          s *= blur; vAlpha /= blur * sqrt(blur);
          // nor finer than a pixel and a half
          float fz = s * projectionMatrix[1][1] / max(dc, 0.1), fm = 1.6 / min(uHalfH, 540.0);
          if (fz < fm) { s *= fm / fz; vAlpha *= fz / fm; }
          float ang = uTime * (0.6 + aSeed.x) + aSeed.y * 30.0;
          vec2 c2 = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * corner.xy;
          wp = p + (cr * c2.x + cu * c2.y) * s;
          vN = vec3(0.0, 1.0, 0.0);
          vAlpha *= smoothstep(1.2, 4.5, distance(p, cameraPosition));
        } else {
          vec3 v = normalize(vel);
          vec3 side = normalize(cross(v, normalize(p - cameraPosition)));
          // many fine threads, each a drop's fall while the shutter is open; one finer than a pixel is drawn a pixel
          // wide and fainter by as much, so a shower is a grey slant in the air and not a handful of needles
          float w = 0.0065, sz = w * projectionMatrix[1][1] / max(dc, 0.1), mn = 1.8 / min(uHalfH, 540.0);
          if (sz < mn) { vAlpha *= sz / mn; w *= mn / sz; }
          wp = p + v * corner.y * (0.62 + aSeed.w * 0.6) + side * corner.x * w;
          vN = vec3(0.0, 1.0, 0.0);
        }
        vUv = corner.xy + 0.5;
        // never smaller than about 3 px at 1080p (a leaf 1.5 px): a smaller one is drawn at that size and fainter by the area
        if (kind < 1.5) {
          float sz = (catkin ? 0.045 : kind < 0.5 ? 0.04 : (0.04 + aSeed.y * 0.04) * 1.3) * projectionMatrix[1][1] / max(dc, 0.1);
          float mn = (kind < 0.5 ? 3.0 : 1.5) / 540.0;
          // (none right against the lens, where it would be a flat disc across the view)
          vAlpha *= smoothstep(1.0, 3.0, dc);
          if (sz < mn) { wp = p + (wp - p) * (mn / sz); vAlpha *= (sz / mn) * (sz / mn); }
        }
        vWP = wp;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${HEAD}
      varying vec2 vUv; varying vec3 vWP; varying float vKind, vAlpha; varying vec3 vN; varying float vSub;
      void main(){
        vec2 q = vUv * 2.0 - 1.0;
        vec3 col; float a;
        vec3 lit = uAmbUp * 1.1 + uSunCol * 0.22 * (0.45 + 0.55 * abs(dot(normalize(vN), uSunDir)));
        if (vKind < 0.5 && vSub < 0.65) {
          // willow down: a loose tuft of fibres, thin all through, no bright point at the heart
          float r = length(q);
          float fib = smoothstep(0.35, 0.75, lrNoise(q / (r + 0.06) * 2.4 + r * 1.5 + vSub * 40.0));
          a = (exp(-r * r * 5.0) * 0.32 + 0.3 * fib * smoothstep(1.0, 0.2, r)) * 0.8;
          col = vec3(0.93, 0.93, 0.89) * (uAmbUp * 1.15 + uSunCol * 0.28);
          // a soft off-white, never above ~0.8 of the sky's luminance nor near the bloom's knee (0.8 of its 1.6
          // threshold), so a tuft by the lens, enlarged to its 3 px floor, never flares into a white speck
          const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
          col *= min(1.0, min(dot(uSkyHor, LUM) * 0.8, 0.7) / max(dot(col, LUM), 1e-4));
        } else if (vKind < 0.5) {
          // a peach petal: a rounded heart, deeper pink at the base
          float d = length(q * vec2(1.2, 1.0));
          float notch = smoothstep(0.2, 0.0, length(q - vec2(0.0, 0.95)));
          a = smoothstep(1.0, 0.85, d) * (1.0 - notch);
          col = mix(vec3(1.0, 0.72, 0.78), vec3(0.92, 0.42, 0.55), smoothstep(0.2, -0.9, q.y)) * lit;
          // nor a petal by the lens, its brightest channel kept under the knee too
          col *= min(1.0, min(dot(uSkyHor, vec3(0.2126, 0.7152, 0.0722)) * 0.9, 0.75) / max(max(col.r, max(col.g, col.b)), 1e-4));
        } else if (vKind < 1.5) {
          // an autumn leaf on its stalk, in blade lengths (u across, v from the stalk's join to the tip): Chinese
          // tallow's diamond with a drawn-out tip, crimson to orange, a few yellow or wine; ginkgo's notched fan,
          // gold, some still green; now and then an old camphor leaf, red or yellow-green
          float u = q.x * 0.6, v = vUv.y * 1.3 - 0.3, vv = clamp(v, 0.0, 1.0);
          float sh = fract(vSub * 13.7), hc = fract(vSub * 37.1);
          float f; vec3 alb;
          if (sh < 0.55) {
            f = max(abs(u) - 0.86 * pow(vv, 0.9) * pow(1.0 - vv, 1.5), max(-v, v - 1.0));
            alb = hc < 0.3 ? mix(vec3(0.34, 0.03, 0.03), vec3(0.5, 0.04, 0.03), hc / 0.3)
                : hc < 0.6 ? mix(vec3(0.5, 0.04, 0.03), vec3(0.66, 0.12, 0.02), (hc - 0.3) / 0.3)
                : hc < 0.85 ? mix(vec3(0.66, 0.12, 0.02), vec3(0.72, 0.28, 0.03), (hc - 0.6) / 0.25)
                : hc < 0.93 ? vec3(0.72, 0.4, 0.04) : vec3(0.28, 0.03, 0.07);
          } else if (sh < 0.9) {
            float r = length(vec2(u, v)), th = atan(u, max(v, 1e-3));
            f = max(max(r - (0.86 - 0.13 * smoothstep(0.13, 0.0, abs(th)) + 0.015 * sin(th * 19.0)), (abs(th) - 0.8) * r), -v);
            alb = hc < 0.82 ? mix(vec3(0.7, 0.38, 0.03), vec3(0.78, 0.5, 0.06), hc / 0.82) : vec3(0.36, 0.38, 0.05);
          } else {
            f = max(abs(u) - 0.6 * pow(vv, 0.6) * pow(1.0 - vv, 1.1), max(-v, v - 1.0));
            alb = hc < 0.6 ? vec3(0.56, 0.1, 0.03) : vec3(0.34, 0.36, 0.05);
          }
          // the stalk, bent a little
          float stalk = max(abs(u - 0.04 * v * v) - 0.012, max(-0.28 - v, v - 0.06));
          f = min(f, stalk);
          a = clamp(0.5 - f / (fwidth(f) + 1e-4), 0.0, 1.0);
          // a lighter midrib, a darker margin, the stalk browner
          col = alb * (1.0 + 0.22 * smoothstep(0.016, 0.0, abs(u)) * step(0.0, v)) * (0.86 + 0.14 * smoothstep(0.0, -0.06, f));
          col = mix(col, alb * 0.55 + vec3(0.04, 0.03, 0.0), step(stalk, 0.0) * step(v, 0.02));
          // lit on whichever face is toward the sun; with the sun behind it, light comes through
          vec3 n = normalize(vN), V = normalize(cameraPosition - vWP);
          float nl = dot(n, uSunDir), thru = step(nl * dot(n, V), 0.0);
          col = col * (uAmbUp * 0.75 + uAmbDown * 0.45 + uSunCol * 0.3 * abs(nl) * (1.0 - thru)) + col * col * uSunCol * 0.8 * abs(nl) * thru;
          col *= min(1.0, min(dot(uSkyHor, vec3(0.2126, 0.7152, 0.0722)) * 0.9, 0.75) / max(max(col.r, max(col.g, col.b)), 1e-4));
        } else if (vKind < 2.5) {
          // a flake as the eye catches it: a loose clump of crystals, ragged and soft at the edge, never a drawn star
          float d = length(q) + (lrNoise(q * 1.9 + vSub * 41.0) - 0.5) * 0.7;
          a = smoothstep(0.85, 0.05, d) * 0.9;
          col = vec3(0.92, 0.95, 1.0) * (uAmbUp * 1.5 + uSkyHor * 0.25 + uSunCol * 0.12 + 0.03);
        } else {
          a = smoothstep(1.0, 0.0, abs(q.x)) * smoothstep(1.0, 0.15, abs(q.y)) * mix(0.35, 1.0, smoothstep(-1.0, 0.8, -q.y)) * mix(0.2, 0.62, vSub * vSub);
          a *= smoothstep(1.6, 5.0, distance(vWP, cameraPosition));
          // (a drop shows the sky through it, turned over: never brighter than the sky itself, or the threads are needles)
          col = (uAmbUp * 0.62 + uSkyHor * 0.3) * mix(0.62, 1.0, uNight) + uSunCol * 0.02 + uFlash * 1.2 + 0.012;
        }
        a *= vAlpha;
        if (a < 0.012) discard;
        col = lrAtmos(col, vWP);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const mesh = fxMesh(geo, mat, 'fallers');
  // (a thread thinner than the pixels it is drawn in breaks up into dots)
  mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); if (rt) uniforms.uHalfH.value = rt.height / 2; };
  return { mesh, uniforms };
}

// ------------------------------------------------------------------ kitchen smoke
const SMOKE_SRC = 64, PUFFS = 14;
function smoke() {
  const R = seeded(31);
  const N = SMOKE_SRC * PUFFS;
  const geo = quadGeo(N, [
    ['aB', 4, (a, o, i) => { a[o] = (i % PUFFS) / PUFFS; a[o + 1] = R(); a[o + 2] = R(); a[o + 3] = 0; }],
  ]);
  const src = new Float32Array(N * 4); // x, y, z, on (1 a chimney, 2 a stall's steam)
  const aSrc = new THREE.InstancedBufferAttribute(src, 4);
  geo.setAttribute('aSrc', aSrc);
  const uniforms = { ...U, uSmoke: { value: 0 }, uSteam: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      ${HEAD}
      attribute vec4 aB; attribute vec4 aSrc;
      uniform float uSmoke, uSteam;
      varying vec2 vUv; varying vec3 vWP; varying float vA; varying vec2 vSeed; varying float vTop; varying float vSteam; varying float vWarm;
      void main(){
        vSteam = 0.0; vWarm = 0.0;
        if (aSrc.w > 1.5) {
          // steam off a stall's pot: quick small puffs, a metre or two up, gone in a few seconds
          if (uSteam < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float age = fract(uTime * 0.22 + aB.x + aSrc.x * 0.07);
          vec3 wind = vec3(uWind.x, 0.0, uWind.y) * (0.2 + uWind.z * 0.8);
          vec3 p = aSrc.xyz + vec3(0.0, age * 1.7, 0.0) + wind * age * age * 1.2;
          p += vec3(sin(uTime * 1.3 + aB.y * 20.0 + age * 6.0), 0.0, cos(uTime * 1.1 + aB.y * 17.0 + age * 5.0)) * age * 0.18;
          vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float size = 0.14 + age * 0.75;
          float ang = aB.y * 6.28 + age * 1.5;
          vec2 c = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * position.xy;
          vA = uSteam * smoothstep(0.0, 0.1, age) * pow(1.0 - age, 2.0) * 0.32 * (1.0 - uRain * 0.5);
          vUv = position.xy + 0.5; vWP = p; vSeed = aB.yz; vTop = 0.0; vSteam = 1.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + (cr * c.x + cu * c.y) * size, 1.0);
          return;
        }
        // aB.w: the second this stove was lit, 0 for one that always has been, below that nobody home to light it
        float born = aB.w > 0.0 ? uTime - aB.w : 1e4;
        float young = aB.w > 0.0 ? 1.0 - smoothstep(120.0, 220.0, born) : 0.0;
        if (aSrc.w < 0.5 || aB.w < -0.5 || max(uSmoke, young) < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        // each house's fire is lit at its own moment of the window; a family just home lights theirs whatever the hour
        float lit = max(smoothstep(aB.z * 0.7, aB.z * 0.7 + 0.25, uSmoke), young * 1.5);
        float age = fract(uTime * 0.045 + aB.x + aSrc.x * 0.013);
        // (only what has left the chimney since)
        lit *= smoothstep(0.0, 1.5, born - age / 0.045);
        vWarm = young * exp(-age * 5.0);
        vec3 wind = vec3(uWind.x, 0.0, uWind.y) * (0.5 + uWind.z * 2.0);
        vec3 p = aSrc.xyz + vec3(0.0, age * 9.0, 0.0) + wind * age * age * 9.0;
        p += vec3(sin(uTime * 0.4 + aB.y * 20.0 + age * 5.0), 0.0, cos(uTime * 0.33 + aB.y * 17.0 + age * 4.0)) * age * 1.1;
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        // a wisp, never a ball: each puff is drawn long along the way the column runs on screen at its age (up, then
        // bent over by the wind) and narrow across it, so the puffs overlap into one thin rising thread
        vec3 run = vec3(0.0, 9.0, 0.0) + wind * age * 18.0;
        vec2 sd = vec2(dot(run, cr), dot(run, cu));
        float sl = length(sd);
        sd = sl > 1e-3 ? sd / sl : vec2(0.0, 1.0);
        vec3 vd = normalize(p - cameraPosition);
        float top = smoothstep(0.3, 0.62, -vd.y);
        float size = 0.3 + age * 2.1;
        vec2 c = position.xy * size * vec2(0.5 + age * 0.55, 1.9 - age * 0.7 + top * 0.6);
        vec2 q = vec2(sd.y, -sd.x) * c.x + sd * c.y;
        vec3 wp = p + cr * q.x + cu * q.y;
        // thin with height, and gone with distance before haze and depth of field could round it into a disc
        float far = 1.0 - smoothstep(45.0, 120.0, distance(p, cameraPosition));
        vA = lit * smoothstep(0.0, 0.08, age) * pow(1.0 - age, 2.2 + top * 2.0) * 0.3 * (1.0 - top * 0.5) * far * (1.0 - uRain * 0.6);
        vUv = position.xy + 0.5; vWP = p; vSeed = aB.yz; vTop = top;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${HEAD}
      varying vec2 vUv; varying vec3 vWP; varying float vA; varying vec2 vSeed; varying float vTop; varying float vSteam; varying float vWarm;
      void main(){
        vec2 q = vUv * 2.0 - 1.0;
        float r = length(q);
        float n = lrNoise(q * 1.8 + vSeed * 40.0 + uTime * 0.04) * 0.55 + lrNoise(q * 4.2 - vSeed * 30.0 + uTime * 0.07) * 0.3 + lrNoise(q * 9.0 + vSeed * 11.0) * 0.15;
        // from above: torn into strands along the streak, no soft round body
        n = mix(n, n * 0.6 + lrNoise(vec2(q.x * 1.5, q.y * 7.0) + vSeed * 23.0) * 0.4, vTop);
        // torn into strands along the wisp, its edge eaten by the noise so no outline is ever round
        n = mix(n, n * 0.55 + lrNoise(vec2(q.x * 5.0, q.y * 1.2 - uTime * 0.12) + vSeed * 17.0) * 0.45, 1.0 - vSteam);
        float a = pow(smoothstep(1.0, 0.0, r), mix(1.25, 2.2, vTop)) * smoothstep(0.08 + (vTop * 0.22 + 0.2) * (1.0 - vSteam), 0.7, n) * vA;
        if (a < 0.003) discard;
        // wood smoke scatters the sky's light, so it never reads darker than the haze; it glows toward the sun
        vec3 vd = normalize(vWP - cameraPosition);
        float fwd = pow(max(dot(vd, uSunDir), 0.0), 5.0);
        vec3 col = vec3(0.7, 0.73, 0.78) * (uAmbUp * 1.1 + uSkyHor * 0.45 + uSunCol * (0.15 + fwd * 0.7));
        // steam rises through the stall's lamp: warm and bright where it is lit
        col += (vSteam * 0.55 + vWarm * 0.3) * vec3(1.0, 0.62, 0.34) * uLampOn;
        col = lrAtmos(col, vWP);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const mesh = fxMesh(geo, mat, 'smoke');
  let n = 0, fire = null;
  const freed = [], aB = geo.attributes.aB;
  const stove = (i) => { const o = i * PUFFS * 4, v = fire && src[o + 3] === 1 ? fire(src[o], src[o + 2]) : 0; for (let k = 0; k < PUFFS; k++) aB.array[(i * PUFFS + k) * 4 + 3] = v; aB.needsUpdate = true; };
  return {
    mesh, uniforms,
    // fn(x, z): when the stove under the chimney there was lit, on uTime (0 always, -1 nobody home); asked again now
    hearths(fn) { fire = fn; for (let i = 0; i < n; i++) stove(i); },
    // a source (kind 1 chimney, 2 steam); returns its handle for remove, or -1 when every slot is taken
    add(x, y, z, kind = 1) {
      const i = freed.length ? freed.pop() : n < SMOKE_SRC ? n++ : -1;
      if (i < 0) return -1;
      for (let k = 0; k < PUFFS; k++) src.set([x, y, z, kind], (i * PUFFS + k) * 4);
      aSrc.needsUpdate = true;
      stove(i);
      return i;
    },
    remove(i) {
      if (i == null || i < 0 || src[i * PUFFS * 4 + 3] === 0) return;
      for (let k = 0; k < PUFFS; k++) src[(i * PUFFS + k) * 4 + 3] = 0;
      freed.push(i);
      aSrc.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ fireflies over the canal banks
// Few and low: in the reeds and grass of the lake shore and the green banks outside the town, and just over the water
// along the town's walls; each one dark most of the time and flashing for a moment every few seconds
function fireflies() {
  const R = seeded(77);
  const pts = [];
  for (const c of CANALS) {
    for (let s = 0; s < c.length; s += 2.6) {
      const i = Math.min(c.line.length - 1, Math.floor(s / 1.5));
      const [x, z] = [c.line[i].x ?? c.line[i][0], c.line[i].z ?? c.line[i][1]];
      const j = Math.min(c.line.length - 1, i + 1), k = Math.max(0, j - 1);
      const tx = (c.line[j].x ?? c.line[j][0]) - (c.line[k].x ?? c.line[k][0]), tz = (c.line[j].z ?? c.line[j][1]) - (c.line[k].z ?? c.line[k][1]);
      const tl = Math.hypot(tx, tz) || 1, side = R() < 0.5 ? -1 : 1;
      const town = Math.hypot(x, z) < 85;
      // in town only over the water by the wall; outside it on the grassy bank too
      if (town && R() < 0.55) continue;
      const e = town ? -1.4 + R() * 1.0 : (R() < 0.4 ? -1.2 + R() * 1.0 : LANE_W + 0.5 + R() * 6);
      const d = c.hw + e;
      const px = x - (tz / tl) * side * d, pz = z + (tx / tl) * side * d;
      if (Math.abs(px) > SITE || Math.abs(pz) > SITE) continue;
      pts.push([px, e < 0 ? 0.08 : Math.max(heightAt(px, pz), 0), pz]);
    }
  }
  // the lake's reedy shore
  for (let i = 0; i < 260; i++) {
    const a = R() * Math.PI * 2;
    for (let r = 0.75; r < 1.3; r += 0.01) {
      const px = LAKE.x + Math.cos(a) * LAKE.rx * r, pz = LAKE.z + Math.sin(a) * LAKE.rz * r, ld = lakeDist(px, pz);
      if (ld > -2.5 + R() * 9) { pts.push([px, Math.max(heightAt(px, pz), 0.05), pz]); break; }
    }
  }
  const geo = quadGeo(pts.length, [
    ['aA', 4, (a, o, i) => { a[o] = pts[i][0]; a[o + 1] = pts[i][1] + 0.15 + R() * R() * 1.1; a[o + 2] = pts[i][2]; a[o + 3] = R(); }],
    ['aB', 4, (a, o) => { a[o] = R(); a[o + 1] = R(); a[o + 2] = 3.0 + R() * 4.0; a[o + 3] = 0; }],
  ]);
  const uniforms = { ...U, uK: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      ${HEAD}
      attribute vec4 aA; attribute vec4 aB;
      uniform float uK;
      varying vec2 vUv; varying vec3 vWP; varying float vI;
      void main(){
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float t = uTime * (0.12 + aA.w * 0.14);
        vec3 p = aA.xyz + vec3(sin(t + aB.x * 30.0) * 0.6, sin(t * 1.3 + aB.y * 20.0) * 0.18, cos(t * 0.8 + aA.w * 40.0) * 0.6);
        // a flash: up in a moment, a slow fade, then dark for the rest of its few seconds
        float ph = fract(uTime / aB.z + aB.y);
        float flash = smoothstep(0.0, 0.05, ph) * (1.0 - smoothstep(0.09, 0.26, ph));
        float d = distance(p, cameraPosition);
        vI = uK * flash * smoothstep(120.0, 30.0, d) * smoothstep(2.5, 7.0, d) * step(aB.x, uK * 1.2);
        if (vI < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 wp = p + (cr * position.x + cu * position.y) * 0.16;
        vUv = position.xy + 0.5; vWP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${HEAD}
      varying vec2 vUv; varying vec3 vWP; varying float vI;
      void main(){
        vec2 q = vUv * 2.0 - 1.0;
        float r2 = dot(q, q);
        vec3 col = vec3(0.8, 0.95, 0.4) * (exp(-r2 * 30.0) * 1.8 + exp(-r2 * 5.0) * 0.18);
        gl_FragColor = vec4(col * vI * lrTrans(vWP), 1.0);
      }`,
  });
  return { mesh: fxMesh(geo, mat, 'fireflies', true), uniforms };
}

// ------------------------------------------------------------------ dust where heavy stone lands and a scaffold comes down
// Puffs are booked ahead on the build clock (dustPuff can be called before the mesh exists); a ring of slots, each
// puff a few soft quads that spread low over the ground and settle.
const DUST_N = 96, DUST_Q = 4;
const dustA = new Float32Array(DUST_N * DUST_Q * 4).fill(-1e6);
const dustB = new Float32Array(DUST_N * DUST_Q * 4);
let dustI = 0, dustGeo = null, dustEnd = -1e6;
export function dustPuff(x, y, z, t, size = 1) {
  dustEnd = Math.max(dustEnd, t + 1.5 + size * 0.7);
  const i = dustI;
  dustI = (dustI + 1) % DUST_N;
  const seed = Math.random();
  for (let k = 0; k < DUST_Q; k++) {
    const o = (i * DUST_Q + k) * 4;
    dustA[o] = x; dustA[o + 1] = y; dustA[o + 2] = z; dustA[o + 3] = t;
    dustB[o] = size; dustB[o + 1] = seed; dustB[o + 2] = k; dustB[o + 3] = Math.random();
  }
  if (dustGeo) { dustGeo.attributes.aA.needsUpdate = true; dustGeo.attributes.aB.needsUpdate = true; }
}
function dust() {
  const geo = quadGeo(DUST_N * DUST_Q, []);
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(dustA, 4));
  geo.setAttribute('aB', new THREE.InstancedBufferAttribute(dustB, 4));
  dustGeo = geo;
  const uniforms = { ...U, uBuildT: BU.uBuildT };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      ${HEAD}
      attribute vec4 aA; attribute vec4 aB;
      uniform float uBuildT;
      varying vec2 vUv; varying vec3 vWP; varying float vA; varying vec2 vSeed;
      void main(){
        float s = aB.x;
        float age = (uBuildT - aA.w) / (1.5 + s * 0.7);
        if (age < 0.0 || age > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float a = aB.y * 6.283 + aB.z * 1.571 + aB.w * 0.8;
        float spread = 1.0 - pow(1.0 - age, 2.6);
        vec3 wind = vec3(uWind.x, 0.0, uWind.y) * (0.3 + uWind.z);
        vec3 p = aA.xyz + vec3(cos(a), 0.0, sin(a)) * s * (0.15 + 0.75 * spread) + vec3(0.0, s * (0.12 + 0.45 * spread) * (0.6 + aB.w * 0.6), 0.0) + wind * age * 0.8;
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float size = s * (0.45 + 1.1 * spread);
        float ang = aB.w * 6.28;
        vec2 c = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * position.xy;
        vA = smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.7) * 0.3 * (1.0 - uRain * 0.8);
        vUv = position.xy + 0.5; vWP = p; vSeed = aB.yw;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + (cr * c.x + cu * c.y) * size, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${HEAD}
      varying vec2 vUv; varying vec3 vWP; varying float vA; varying vec2 vSeed;
      void main(){
        vec2 q = vUv * 2.0 - 1.0;
        float r = length(q);
        float n = lrNoise(q * 2.0 + vSeed * 40.0) * 0.6 + lrNoise(q * 5.0 - vSeed * 30.0) * 0.4;
        float a = pow(smoothstep(1.0, 0.0, r), 1.4) * smoothstep(0.15, 0.7, n) * vA;
        if (a < 0.003) discard;
        // stone dust, lit like the smoke: the sky's light, a little glow toward the sun
        vec3 vd = normalize(vWP - cameraPosition);
        float fwd = pow(max(dot(vd, uSunDir), 0.0), 5.0);
        vec3 col = vec3(0.8, 0.77, 0.7) * (uAmbUp * 1.1 + uSkyHor * 0.4 + uSunCol * (0.2 + fwd * 0.7));
        col = lrAtmos(col, vWP);
        gl_FragColor = vec4(col, a);
      }`,
  });
  return fxMesh(geo, mat, 'dust');
}

// ------------------------------------------------------------------ the set
export function createFx() {
  const group = new THREE.Group();
  const f = fallers(), s = smoke(), ff = fireflies(), d = dust(), L = createLampFx();
  group.add(f.mesh, s.mesh, ff.mesh, d, L.group);
  const sm = THREE.MathUtils.smoothstep;
  let steamK = 0;
  return {
    group,
    // how hard the stalls' pots are steaming (life.js sets it with the market's hours)
    setSteam: (k) => { steamK = k; },
    addChimney: (x, y, z) => s.add(x, y, z, 1),
    removeChimney: (h) => s.remove(h),
    // steam over a night-market stall's pot, on in the evening (life.js books and frees these)
    addSteam: (x, y, z) => s.add(x, y, z, 2),
    removeSteam: (h) => s.remove(h),
    // which stoves are lit, and since when (life.js: a chimney smokes once its family is home)
    hearths: s.hearths,
    // a lamp has caught (flame's 'catch'); a thread of light over to one about to
    lamp: L.lamp, lampOut: L.out, thread: L.thread, useTown: L.useTown,
    update(env, target) {
      d.visible = BU.uBuildT.value < dustEnd;
      L.update(env, target);
      const se = U.uSeason.value;
      const rain = env.w.rain, snow = env.w.snow;
      f.uniforms.uCam.value.copy(target);
      f.uniforms.uPetal.value = se.x * (1 - rain) * 0.35 * (1 - env.night * 0.6);
      f.uniforms.uLeaf.value = se.z * (1 - rain) * 0.22;
      f.uniforms.uSnowFall.value = snow;
      f.uniforms.uRainFall.value = rain;
      // breakfast and supper fires; in winter a little all day
      const h = env.hours;
      const meal = Math.max(sm(h, 5.6, 6.4) * (1 - sm(h, 8.2, 9.2)), sm(h, 16.2, 17.0) * (1 - sm(h, 19.2, 20.2)));
      s.uniforms.uSmoke.value = Math.max(meal, se.w * 0.6 * (1 - env.night));
      s.uniforms.uSteam.value = steamK;
      ff.uniforms.uK.value = se.y * env.night * (1 - rain);
    },
  };
}
