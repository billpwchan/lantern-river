// River and lake surface: planar reflection distorted by flow-advected ripples, refraction through the opaque
// scene (colour + depth), absorption by optical path, sun glitter, lamp glitter from the mirror image, rain rings,
// the boat's Kelvin wake and bow wave, shoreline foam and petals resting on the surface.
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { UNIFORMS_GLSL, NOISE, ATMOS, LAMPS_GLSL, GI_GLSL } from '../engine/glsl.js';
import { nearestCanal, lakeDist, SITE } from './site.js';

export const LAYER_WATER = 1;

// the player's boat in the water's wake: heading in radians with forward (sin h, cos h), speed in m/s; slot 0 or 1.
// Off the water (or docked) pass speed 0 and it leaves only the collar of ripples round the hull; clearPlayerBoat
// takes it out
const WATER_U = { boats: null };
export function setPlayerBoat(x, z, heading, speed, slot = 0) { WATER_U.boats?.[8 + slot].set(x, z, heading, speed); }
export function clearPlayerBoat(slot = 0) { WATER_U.boats?.[8 + slot].set(0, -99999, 0, 0); }
// a splash: rings spreading out (and in) from a circle of radius r (m) dropped at once, t0 on the shared clock
// (U.uTime); four at a time, the oldest replaced
const RIPS = { p: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99999, -1e3, 1)), k: new THREE.Vector4(), next: 0 };
export function setRipple(x, z, t0 = U.uTime.value, radius = 2.2, strength = 1) {
  const i = RIPS.next; RIPS.next = (i + 1) % 4;
  RIPS.p[i].set(x, z, t0, Math.max(0.05, radius));
  RIPS.k.setComponent(i, strength);
}

// flow over the site: RG the current (m/s) along the nearest canal, B lake weight (0 canal, 1 lake), A distance from
// the nearest wall (m, /8), for the slack water along the banks
const FLOW_N = 512;
function flowTexture() {
  const n = FLOW_N;
  const data = new Float32Array(n * n * 4);
  const hit = { d: 0 };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 * SITE - SITE, z = (j / (n - 1)) * 2 * SITE - SITE;
      const o = (j * n + i) * 4;
      const c = nearestCanal(x, z, hit, null, 14);
      const ld = lakeDist(x, z);
      const lake = THREE.MathUtils.smoothstep(-ld, -2, 14);
      if (c.canal) {
        const across = Math.min(1, c.d / c.canal.hw);
        const sp = 0.22 * (1 - across * across);
        data[o] = c.tx * sp * (1 - lake); data[o + 1] = c.tz * sp * (1 - lake);
        data[o + 3] = Math.max(0, c.canal.hw - c.d) / 8;
      } else data[o + 3] = 1;
      data[o + 2] = lake;
    }
  FLOW_DATA = data;
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

let FLOW_DATA = null;
// the surface's drift at a point, as the petals and leaves on it are carried (m/s): { x, z, lake (0 canal, 1 lake) }
export function flowAt(x, z, out = { x: 0, z: 0, lake: 0 }) {
  out.x = out.z = out.lake = 0;
  if (!FLOW_DATA) return out;
  const n = FLOW_N, fx = THREE.MathUtils.clamp(((x + SITE) / (2 * SITE)) * (n - 1), 0, n - 1.001), fz = THREE.MathUtils.clamp(((z + SITE) / (2 * SITE)) * (n - 1), 0, n - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  for (const [di, dj, w] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
    const o = ((j + dj) * n + i + di) * 4;
    out.x += FLOW_DATA[o] * w; out.z += FLOW_DATA[o + 1] * w; out.lake += FLOW_DATA[o + 2] * w;
  }
  out.x *= 3.6; out.z *= 3.6;
  return out;
}

// tileable ripple normals: integer wave vectors on the torus, so the texture repeats seamlessly
function rippleTexture(size = 256, seed = 7) {
  const h = new Float32Array(size * size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const waves = [];
  for (let i = 0; i < 56; i++) {
    const k = 1 + Math.floor(Math.pow(rnd(), 1.6) * 22);
    const a = rnd() * Math.PI * 2;
    const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k);
    if (kx === 0 && ky === 0) continue;
    const kl = Math.hypot(kx, ky);
    waves.push([kx, ky, rnd() * Math.PI * 2, Math.pow(kl, -1.25)]);
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      const u = (x / size) * Math.PI * 2, w = (y / size) * Math.PI * 2;
      for (const [kx, ky, ph, am] of waves) {
        const p = Math.sin(kx * u + ky * w + ph);
        v += am * (p - 0.35 * p * p * p); // a little sharper crests
      }
      h[y * size + x] = v;
    }
  const data = new Uint8Array(size * size * 4);
  const sc = 1.6;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
      const d = h[((y - 1 + size) % size) * size + x], u = h[((y + 1) % size) * size + x];
      let nx = (l - r) * sc, ny = (d - u) * sc, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * 0.5 + 0.5) * 255;
      data[i + 2] = nz * 255;
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// the mirror image, lent to the lane's puddles: a point's reflection is looked up where the mirror camera sees it.
// Held empty while the mirror itself is drawn, since the puddles are drawn into it
export const PUDDLE_REFL = { tex: { value: null }, mat: { value: new THREE.Matrix4() }, streak: { value: null } };

// cheaper geometry for a mesh in the mirror pass only, [mesh, geometry]: kept here until the mirror exists
let mirror = null;
const standIns = [];
export function addMirrorStandIn(mesh, geometry) { (mirror ? mirror.lod : standIns).push([mesh, geometry]); }

// What glows in the mirror image (lanterns, lit windows, boat lamps, fireworks), apart from the rest: at night the water
// draws it as glitter, each ripple facet that faces a lamp flashing its colour, so a lamp becomes a long broken column.
// GLOW holds the bright part at half the mirror's resolution; STREAK is it smeared up and down the mirror image as far
// as the ripples' slopes reach, for water too far off for single facets to resolve
const GLOW_THR = /* glsl */ `float glowW(vec3 c, float thr){ return smoothstep(thr, thr * 2.6, dot(c, vec3(0.2126, 0.7152, 0.0722))); }`;
const GLOW = { tGlow: { value: null }, tStreak: { value: null }, uGlowThr: { value: 0.4 }, uGlowOn: { value: 0 } };
const FS_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Reflection {
  constructor() {
    // mipmapped and anisotropic: the water blurs its reflection by choosing the footprint of a single fetch
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8 });
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.glow = new THREE.WebGLRenderTarget(4, 4, { ...half, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    this.streak = new THREE.WebGLRenderTarget(4, 4, half);
    this.glow.texture.wrapS = this.glow.texture.wrapT = this.streak.texture.wrapS = this.streak.texture.wrapT = THREE.ClampToEdgeWrapping;
    GLOW.tGlow.value = this.glow.texture;
    GLOW.tStreak.value = this.streak.texture;
    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._extract = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: this.rt.texture }, uThr: GLOW.uGlowThr, uCap: { value: 6 } },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc; uniform float uThr, uCap; varying vec2 vUv;
        ${GLOW_THR}
        // one pixel gone wild (a highlight at a grazing edge, a number that is none) is not a lamp: drawn out along the
        // water it stood there as a white pillar. Each of the four goes in no brighter than the brightest lamp there is
        vec3 tame(vec3 c){
          float m = max(c.r, max(c.g, c.b));
          return m >= 0.0 && m < 60000.0 ? c * min(1.0, uCap / max(m, 1e-3)) : vec3(0.0);
        }
        void main(){
          vec2 px = 0.5 / vec2(textureSize(tSrc, 0));
          vec3 c = 0.25 * (tame(textureLod(tSrc, vUv + px * vec2(-1.0, -1.0), 0.0).rgb) + tame(textureLod(tSrc, vUv + px * vec2(1.0, -1.0), 0.0).rgb)
            + tame(textureLod(tSrc, vUv + px * vec2(-1.0, 1.0), 0.0).rgb) + tame(textureLod(tSrc, vUv + px * vec2(1.0, 1.0), 0.0).rgb));
          gl_FragColor = vec4(c * glowW(c, uThr), 1.0);
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    // the column's envelope: a Gaussian along the mirror image's vertical, sigma in uv (ripple slopes of about 0.06
    // swing the reflected ray some 7 degrees either way), a little spread across it
    this._blur = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: this.glow.texture }, uSig: { value: 0.05 }, uPx: { value: new THREE.Vector2() } },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc; uniform float uSig; uniform vec2 uPx; varying vec2 vUv;
        void main(){
          vec3 acc = vec3(0.0); float wsum = 0.0;
          for (int i = -14; i <= 14; i++) {
            float t = float(i) / 14.0 * 2.6;
            float w = exp(-0.5 * t * t);
            float y = vUv.y + t * uSig;
            vec3 c = textureLod(tSrc, vec2(vUv.x - uPx.x, y), 1.0).rgb + textureLod(tSrc, vec2(vUv.x + uPx.x, y), 1.0).rgb;
            acc += c * w * step(0.0, y) * step(y, 1.0);
            wsum += w * 2.0;
          }
          gl_FragColor = vec4(acc / wsum, 1.0);
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this._fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this._extract);
    this._fs.frustumCulled = false;
    this._glowRuns = 0;
    this.cam = new THREE.PerspectiveCamera();
    this.cam.matrixAutoUpdate = true;
    this.textureMatrix = new THREE.Matrix4();
    this._v = new THREE.Vector3(); this._t = new THREE.Vector3(); this._r = new THREE.Matrix4(); this._la = new THREE.Vector3();
    this._plane = new THREE.Plane(); this._clip = new THREE.Vector4(); this._q = new THREE.Vector4();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.planeY = 0;
    this._view = new THREE.Vector3(); this._target = new THREE.Vector3(); this._pp = new THREE.Vector3();
    // [mesh, geometry] pairs: cheaper stand-ins swapped in for the mirror pass only
    this.lod = [];
  }
  setSize(w, h) {
    w = Math.max(1, w); h = Math.max(1, h);
    this.rt.setSize(w, h);
    this.glow.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.streak.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this._blur.uniforms.uPx.value.set(0.6 / Math.max(1, w >> 2), 0);
  }
  // after the mirror is drawn: its bright part, and that smeared into columns. Drawn on the first frames whatever the
  // hour, so the programs compile behind the loader, then only while the lamps are lit
  renderGlow(renderer) {
    let on = U.uLampOn.value;
    for (const b of U.uFwL.value) on = Math.max(on, b.w);
    GLOW.uGlowOn.value = Math.min(1, on);
    // (a burst of fireworks is far over any lamp)
    this._extract.uniforms.uCap.value = 6 + 58 * Math.min(1, Math.max(...U.uFwL.value.map((b) => b.w)) * 8);
    if (on <= 0.001 && this._glowRuns > 3) return;
    // what counts as glowing is judged against the sky's light, so a lit wall at night is not a lamp
    const a = U.uAmbUp.value;
    GLOW.uGlowThr.value = Math.max(0.3, 6 * (a.x * 0.2126 + a.y * 0.7152 + a.z * 0.0722));
    this._glowRuns++;
    const fs = this._fs;
    fs.material = this._extract;
    renderer.setRenderTarget(this.glow);
    renderer.render(fs, this._fsCam);
    fs.material = this._blur;
    renderer.setRenderTarget(this.streak);
    renderer.render(fs, this._fsCam);
  }
  render(renderer, scene, camera, layersMask) {
    const cam = this.cam, n = this.normal;
    const camPos = this._v.setFromMatrixPosition(camera.matrixWorld);
    const origin = this._t.set(0, this.planeY, 0);
    // camera position mirrored in the plane
    const view = this._view.subVectors(origin, camPos).reflect(n).negate().add(origin);
    this._r.extractRotation(camera.matrixWorld);
    const look = this._la.set(0, 0, -1).applyMatrix4(this._r).add(camPos);
    const target = this._target.subVectors(origin, look).reflect(n).negate().add(origin);
    cam.position.copy(view);
    cam.up.set(0, 1, 0).applyMatrix4(this._r).reflect(n);
    cam.lookAt(target);
    cam.far = camera.far; cam.near = camera.near;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.textureMatrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane at the water so nothing below the surface is reflected
    this._plane.setFromNormalAndCoplanarPoint(n, this._pp.set(0, this.planeY - 0.06, 0));
    this._plane.applyMatrix4(cam.matrixWorldInverse);
    const clip = this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = cam.projectionMatrix.elements;
    const q = this._q;
    q.x = (Math.sign(clip.x) + pm[8]) / pm[0];
    q.y = (Math.sign(clip.y) + pm[9]) / pm[5];
    q.z = -1.0;
    q.w = (1.0 + pm[10]) / pm[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1.0; pm[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.layers.mask = layersMask;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    // the shadow map is drawn inside the first render of the frame; once it exists, keep it out of this one so it never
    // sees the stand-ins (the mirror then reads last frame's map). The very first frame has to create it here.
    const sm = renderer.shadowMap, shadowDue = sm.needsUpdate;
    if (this.primed) sm.needsUpdate = false;
    this.primed = true;
    const lod = this.lod;
    for (let i = 0; i < lod.length; i++) { const e = lod[i]; e[2] = e[0].geometry; e[0].geometry = e[1]; }
    const lent = PUDDLE_REFL.tex.value, lentS = PUDDLE_REFL.streak.value;
    PUDDLE_REFL.tex.value = PUDDLE_REFL.streak.value = null;
    renderer.render(scene, cam);
    PUDDLE_REFL.tex.value = lent; PUDDLE_REFL.streak.value = lentS;
    for (let i = 0; i < lod.length; i++) { const e = lod[i]; e[0].geometry = e[2]; }
    this.renderGlow(renderer);
    sm.needsUpdate = shadowDue;
  }
}

export function createWater(reflection) {
  mirror = reflection;
  reflection.lod.push(...standIns.splice(0));
  PUDDLE_REFL.tex.value = reflection.rt.texture;
  PUDDLE_REFL.mat.value = reflection.textureMatrix;
  PUDDLE_REFL.streak.value = reflection.streak.texture;
  const uniforms = {
    ...U,
    tReflect: { value: reflection.rt.texture },
    tScene: { value: null },
    tDepth: { value: null },
    tRipple: { value: rippleTexture() },
    tFlow: { value: flowTexture() },
    uSite: { value: SITE },
    uReflMat: { value: reflection.textureMatrix },
    uRes: { value: new THREE.Vector2(1, 1) },
    uNearFar: { value: new THREE.Vector2(0.1, 5000) },
    // boats: xz, heading, speed. life.js fills 0-7; 8 and 9 are the player's (setPlayerBoat)
    uBoats: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, -99999, 0, 0)) },
    ...GLOW,
    // lamp glitter: the share of the drawn ripple slope a facet really has, and the strength of the far columns
    uRips: { value: RIPS.p }, uRipK: { value: RIPS.k },
    uGlitK: { value: 0.15 }, uEnvK: { value: 2.0 }, uGlitGain: { value: 4.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform mat4 uReflMat;
      varying vec3 vWP; varying vec4 vRefl; varying float vViewZ;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        // the mirror may be a frame old: looked up along the reflected ray, some way beyond the water, it stays in place
        // while the view moves (with a mirror drawn this frame every point of the ray gives the same answer)
        vRefl = uReflMat * vec4(wp.xyz + (wp.xyz - cameraPosition) * vec3(0.6, -0.6, 0.6), 1.0);
        vec4 mv = viewMatrix * wp;
        vViewZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vWP; varying vec4 vRefl; varying float vViewZ;
      ${UNIFORMS_GLSL}
      ${NOISE}
      ${ATMOS}
      ${LAMPS_GLSL}
      ${GI_GLSL}
      uniform sampler2D tReflect, tScene, tDepth, tRipple, tFlow;
      uniform vec2 uRes, uNearFar;
      uniform float uSite;
      uniform vec4 uBoats[10];
      uniform mat4 uReflMat;
      uniform vec4 uFwL[3];
      uniform vec4 uFwC[3];
      uniform sampler2D tGlow, tStreak;
      uniform vec4 uRips[4]; uniform vec4 uRipK;
      uniform float uGlowThr, uGlowOn, uGlitK, uEnvK, uGlitGain;
      ${GLOW_THR}

      // where the ray leaving the surface along N lands in the mirror camera's image, taking what it reflects to lie
      // t metres away; for a flat surface this is the plain projective lookup
      vec2 reflUv(vec3 p, vec3 V, vec3 N, float t){
        vec3 r = reflect(-V, N);
        // a ray tipped below the horizon would look under the water; the floor stays below the flat reflection
        r.y = max(r.y, 0.25 * V.y);
        vec4 c = uReflMat * vec4(p + r * t, 1.0);
        return c.xy / c.w;
      }

      float linDepth(float d){
        float n = uNearFar.x, f = uNearFar.y;
        float z = d * 2.0 - 1.0;
        return 2.0 * n * f / (f + n - z * (f - n));
      }
      vec2 rip(vec2 uv){ return texture2D(tRipple, uv).xy * 2.0 - 1.0; }

      // raindrop rings: one drop per cell per layer, each ring expanding and fading on its own clock
      vec2 rainRings(vec2 p, float t){
        vec2 acc = vec2(0.0);
        for (int L = 0; L < 2; L++){
          vec2 q = p * (L == 0 ? 2.2 : 3.1) + float(L) * 17.0;
          vec2 id = floor(q), f = fract(q) - 0.5;
          float h = lrHash12(id + float(L) * 9.1);
          float ph = fract(t * (0.9 + h * 0.5) + h);
          vec2 c = vec2(lrHash12(id + 3.7), lrHash12(id + 8.3)) - 0.5;
          vec2 d = f - c * 0.6;
          float r = length(d);
          float ring = sin((r - ph * 0.45) * 60.0) * smoothstep(0.08, 0.0, abs(r - ph * 0.45)) * (1.0 - ph);
          acc += d / max(r, 1e-3) * ring;
        }
        return acc;
      }

      // cellular lace: bright along the borders between cells, the way foam breaks into a net
      float lace(vec2 p, float t){
        vec2 i = floor(p), f = fract(p);
        float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
          vec2 g = vec2(float(x), float(y));
          vec2 o = vec2(lrHash12(i + g), lrHash12(i + g + 19.7));
          o = 0.5 + 0.42 * sin(t + 6.2831 * o);
          float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return d2 - d1;
      }
      // Kelvin ship waves by stationary phase: x metres behind the bow and y off its track, the transverse and the
      // divergent system arrive from the two directions tan = (-x +- sqrt(x^2 - 8y^2)) / 4y inside the 19.47 degree
      // wedge and die away past it. Returns the gradient (d/dx, d/dy) of the surface; px is metres per pixel, so waves
      // too short to show are left out rather than aliased
      vec2 kelvin(float x, float y, float k0, float px){
        float ay = max(abs(y), 1e-3), sy = y < 0.0 ? -1.0 : 1.0;
        float sq = sqrt(max(x * x - 8.0 * ay * ay, 0.0));
        float past = max(ay - 0.35355 * x, 0.0) / (0.35 + 0.25 * pow(x, 0.333));
        float rc = min(ay / (0.35355 * x), 1.0);
        float xs = max(x, 3.0) / 6.0;
        vec2 g = vec2(0.0);
        for (int j = 0; j < 2; j++) {
          float T = (-x + (j == 0 ? sq : -sq)) / (4.0 * ay);
          float r2 = 1.0 + T * T, r = sqrt(r2);
          float ph = k0 * r * (x + ay * T);
          float lam = 6.2832 / (k0 * r2);
          // slope: transverse ~x^-1/2 and weak behind a slender hull, divergent ~x^-1/3 and gathered on the cusp line
          float a = j == 0 ? 0.05 * inversesqrt(xs) : 0.12 * pow(xs, -0.333) * (1.0 + 1.4 * rc * rc * rc);
          a *= smoothstep(0.18, 0.45, lam) * smoothstep(2.5, 5.0, lam / px);
          g -= a * sin(ph) * vec2(1.0, T * sy) / r;
        }
        return g * exp(-past * past) * smoothstep(0.5, 3.0, x);
      }

      // loose round bubbles, at most one to a cell and not in every cell
      float bubbles(vec2 p){
        vec2 i = floor(p), f = fract(p);
        float h = lrHash12(i);
        vec2 o = vec2(h, lrHash12(i + 7.1)) * 0.56 + 0.22;
        float r = 0.09 + 0.11 * lrHash12(i + 3.7);
        return smoothstep(r, r * 0.45, length(f - o)) * step(0.3, h);
      }

      void main(){
        vec3 wp = vWP;
        float petPx = length(fwidth(wp.xz));
        // the pixel's footprint on the surface, across the view and along it (taken before anything discards)
        float footS = length(dFdx(wp.xz)), footF = length(dFdy(wp.xz));
        vec2 suv = gl_FragCoord.xy / uRes;
        float sceneZ = linDepth(texture2D(tDepth, suv).x);
        float thick = sceneZ - vViewZ;
        if (thick < 0.0) discard;

        // the current along the canals, slack along the walls, still on the lake
        vec4 fl = texture2D(tFlow, (wp.xz + uSite) / (2.0 * uSite));
        float lake = max(fl.z, smoothstep(uSite * 0.92, uSite * 1.05, max(abs(wp.x), abs(wp.z))));
        vec2 flow = fl.xy;
        float speed = length(flow) * 4.0;
        float across = 1.0 - clamp(fl.w * 8.0 / 6.0, 0.0, 1.0);
        vec2 flowDir = speed > 1e-4 ? flow / length(flow) : vec2(0.0, 1.0);

        // What floats goes with the stream: at one pace across the middle, slackening over the last couple of metres to
        // the wall. A drift that only ever added up would shear whatever floats into longer and thinner threads the
        // longer the page is open, so it is carried in two relays of ten seconds, half a turn apart (dW: the first's share)
        vec2 drift = speed > 1e-4 ? flowDir * 6.8 * smoothstep(0.0, 2.4, fl.w * 8.0) * (1.0 - lake) : vec2(0.0);
        float dT = uTime * 0.1, dA = fract(dT), dB = fract(dT + 0.5), dW = 1.0 - abs(dA * 2.0 - 1.0);
        vec2 drA = wp.xz - drift * (dA - 0.5) + vec2(7.31, 3.17) * mod(floor(dT), 89.0);
        vec2 drB = wp.xz - drift * (dB - 0.5) + vec2(3.77, 8.53) * mod(floor(dT + 0.5), 89.0) + 51.0;

        // two-phase flow advection: bounded shear, no visible reset
        float T = uTime * 0.22;
        float p0 = fract(T), p1 = fract(T + 0.5);
        float bw = abs(p0 - 0.5) * 2.0;
        vec2 uvA = (wp.xz - flow * 4.0 * p0 * 4.5) / 7.5;
        vec2 uvB = (wp.xz - flow * 4.0 * p1 * 4.5) / 7.5 + 0.43;
        const mat2 ROT = mat2(0.8, -0.6, 0.6, 0.8);
        vec2 nA = rip(uvA) + rip(ROT * uvA * 2.3 + 0.21) * ROT * 0.6;
        vec2 nB = rip(uvB) + rip(ROT * uvB * 2.3 + 0.71) * ROT * 0.6;
        // gusts drift downwind as patches of darker, rougher water; the canals lie calmer than the open lake, and
        // calmest against their walls
        vec2 wdir = normalize(uWind.xy);
        vec2 gq = wp.xz / mix(26.0, 52.0, lake) - wdir * uTime * mix(0.05, 0.03, lake);
        float gust = lrNoise(gq) * 0.65 + lrNoise(gq * 2.3 + 5.1) * 0.35;
        float gustK = mix(mix(0.3, 0.12, lake), mix(1.0, 1.6, lake), smoothstep(0.32, 0.72, gust));
        float currentK = mix(mix(0.35, 0.75, smoothstep(1.0, 0.3, across)), 1.0, lake);
        vec2 n = mix(nA, nB, bw) * currentK * mix(1.0, gustK, 0.3 + 0.6 * lake);
        vec2 wuv = wp.xz / 2.6 + wdir * uTime * 0.35;
        n += (rip(wuv) * (0.2 + 0.6 * uWind.z) + rip(wuv * 2.7 - wdir * uTime * 0.2) * 0.35 * uWind.z) * gustK * mix(0.55, 1.0, lake);
        n += rip(wp.xz / 31.0 + wdir * uTime * 0.012 + 0.37) * 0.16;
        // slicks: glassy water in a ragged band along the walls, and long wind lanes on the open water
        float slickN = lrNoise(wp.xz * 0.45 + 1.7) * 0.6 + lrNoise(wp.xz * 1.3) * 0.4;
        float slick = smoothstep(0.6, 0.84, across + (slickN - 0.5) * 0.4) * (1.0 - lake);
        vec2 wq = vec2(dot(wp.xz, wdir), dot(wp.xz, vec2(-wdir.y, wdir.x)));
        float windLane = smoothstep(0.6, 0.78, lrNoise(vec2(wq.x * 0.014, wq.y * 0.11) + 4.0 - vec2(uTime * 0.004, 0.0)));
        slick = max(slick, windLane * mix(0.45, 0.7, lake));
        n *= mix(1.0, 0.18, slick);
        // rain
        n += rainRings(wp.xz, uTime) * uRain * 1.4;
        // splashes: a train of a few crests running out from the circle and in toward its centre, fading as it spreads
        for (int i = 0; i < 4; i++) {
          vec4 rp = uRips[i];
          float age = uTime - rp.z;
          if (age < 0.0 || age > 6.0) continue;
          vec2 d = wp.xz - rp.xy;
          float dl = length(d);
          float front = 0.42 * age;
          if (dl > rp.w + front + 1.0) continue;
          float k = uRipK[i] * exp(-age * 0.75) / (1.0 + front * 0.8);
          float tr = 0.18 + 0.12 * age;
          // the inward train passes through the centre and runs out again behind the outward one
          float o = dl - rp.w - front, ii = dl - abs(rp.w - front);
          float ring = sin(o * 26.0) * exp(-o * o / (tr * tr)) + sin(ii * 26.0) * exp(-ii * ii / (tr * tr)) * 0.7;
          n += d / max(dl, 1e-3) * ring * k * 1.6;
        }
        // in a freeze the water lies still
        float stillW = smoothstep(0.3, 0.85, uSnow);
        n *= 1.0 - 0.75 * stillW;

        // boats: a fan of small waves behind each, and a collar of ripples around the hull
        float foam = 0.0;
        vec2 wakeS = vec2(0.0);
        // the still water close round a boat lying at its mooring, where drifting leaves fetch up against the hull
        float boatLee = 0.0;
        for (int i = 0; i < 10; i++) {
          vec4 b = uBoats[i];
          vec2 d = wp.xz - b.xy;
          float dl = length(d);
          if (dl > 30.0) continue;
          vec2 fw = vec2(sin(b.z), cos(b.z));
          vec2 sd = vec2(fw.y, -fw.x);
          float x = -dot(d, fw), y = dot(d, sd);
          if (x > 0.5 && b.w > 0.05) {
            vec2 g = kelvin(x, y, 9.81 / (1.0 + 1.6 * b.w * b.w), petPx) * exp(-x / 18.0) * min(b.w * 1.2, 1.0);
            wakeS -= g.x * fw + g.y * sd;
          }
          float hullD = length(vec2(y / 0.75, (-x - 0.2) / 3.4));
          float hr = hullD - 1.05;
          float ring = exp(-hr * hr * 14.0);
          n += d / max(dl, 1e-3) * ring * sin(hullD * 24.0 - uTime * 3.0) * 0.25;
          foam += ring * smoothstep(0.4, 1.0, (-x + 3.4) / 6.8) * 0.25 * min(b.w, 1.0);
          boatLee = max(boatLee, exp(-max(hr, 0.0) * max(hr, 0.0) * 6.0) * step(0.0, hr) * (1.0 - smoothstep(0.05, 0.4, b.w)));
        }

        // What a pixel resolves of the ripples, and what it cannot. Ripples finer than a few pixels are averaged away
        // by the texture's mips, but the surface is just as rough: their slopes become roughness that blurs the
        // reflection, instead of leaving a mirror. Seen low, a pixel's footprint is long toward the viewer (dFdy) and
        // narrow across (dFdx), so tilts toward the viewer go unresolved first, and those stretch reflections upright
        float dist = length(wp - cameraPosition);
        vec3 V = normalize(cameraPosition - wp);
        vec2 f2 = normalize(wp.xz - cameraPosition.xz + 1e-4);
        vec2 s2 = vec2(-f2.y, f2.x);
        float resF = smoothstep(0.6, 0.04, footF);
        float resS = smoothstep(0.6, 0.04, footS);
        float calm = mix(1.0, 0.55, lake * (1.0 - uWind.z * 0.5));
        float amp = 0.42 * calm;
        vec2 sl = f2 * (dot(n, f2) * amp * mix(0.35, 1.0, resF)) + s2 * (dot(n, s2) * amp * mix(0.35, 1.0, resS)) + wakeS;
        vec3 N = normalize(vec3(sl.x, 1.0, sl.y));
        float rough = calm * gustK * mix(currentK, 1.0, 0.4);
        float shoreK = smoothstep(0.0, 1.0, thick);
        float sigF = (0.003 + 0.011 * (1.0 - resF)) * rough * shoreK;
        float sigS = (0.003 + 0.011 * (1.0 - resS)) * rough * shoreK;
        float NdV = max(dot(N, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);

        // reflection: the ray off the rippled surface followed into the mirror camera's image, so the offset is
        // upright and long where the view is low, as on real water; then spread over the unresolved slopes (the
        // same mapping turns that spread into upright streaks). Near the shore the surface is pinned flat so the
        // lookup never reaches across the bank
        // (the ripple normals are drawn steeper than real ripples, for the glitter; the reflection takes a real slope)
        vec3 Nd = normalize(vec3(sl.x * 0.12 * shoreK, 1.0, sl.y * 0.12 * shoreK));
        float tHit = 10.0 + dist * 0.45;
        vec2 ruv = reflUv(wp, V, Nd, tHit);
        // the forward difference tips the surface toward the viewer: tipped away, a grazing ray would hit the floor
        mat2 J = mat2((reflUv(wp, V, normalize(Nd - vec3(f2.x, 0.0, f2.y) * 0.04), tHit) - ruv) / -0.04,
                      (reflUv(wp, V, normalize(Nd + vec3(s2.x, 0.0, s2.y) * 0.04), tHit) - ruv) / 0.04);
        // the spread is the fetch's own footprint: anisotropic filtering over the mip chain averages the ellipse J
        // maps the slope spread to, in one fetch and without noise (a box ~3.5 sigma wide has the kernel's width)
        vec2 rtex = 1.0 / vec2(textureSize(tReflect, 0));
        vec2 gF = J[0] * sigF * 3.5 + vec2(0.0, rtex.y * 0.7), gS = J[1] * sigS * 3.5 + vec2(rtex.x * 0.7, 0.0);
        // a degenerate lookup (written so a NaN fails the test) falls back to the flat mirror, and the footprint is
        // capped: a NaN or runaway footprint would fetch black
        if (!(abs(ruv.x) < 4.0 && abs(ruv.y) < 4.0)) ruv = vRefl.xy / vRefl.w;
        float gm = max(length(gF), length(gS));
        if (!(gm < 1e4)) { gF = vec2(0.0, rtex.y); gS = vec2(rtex.x, 0.0); }
        else if (gm > 0.08) { gF *= 0.08 / gm; gS *= 0.08 / gm; }
        vec3 refl = min(textureGrad(tReflect, clamp(ruv, 0.001, 0.999), gS, gF).rgb, vec3(64.0));
        // at night what glows in the mirror leaves the blurred image and comes back as glitter: each facet's own ray,
        // at the ripples' true slope, flashes a lamp's colour where it lands on the lamp's image, so every lantern,
        // window and boat lamp lies on the water as a long column broken into flecks that ride the ripples and the
        // wake. Where single facets are finer than a pixel the column's mean is drawn instead, in drifting dashes
        vec3 glit = vec3(0.0);
        if (uGlowOn > 0.001) {
          refl *= 1.0 - glowW(refl, uGlowThr) * uGlowOn;
          // tilts toward the viewer swing the ray up and down the image and draw the column out; tilts across it only
          // widen it, and are taken a little weaker so the column stays narrow
          // looked down on, the same slopes draw a far shorter column, so there the facets are taken a little steeper:
          // a lantern still lies on the water as a run of flecks, not a single blob at its foot
          vec2 sG = (f2 * dot(sl, f2) * 1.6 + s2 * dot(sl, s2) * 0.6) * uGlitK * shoreK * (1.0 + 1.2 * smoothstep(0.45, 0.85, V.y));
          vec3 Ng = normalize(vec3(sG.x, 1.0, sG.y));
          vec2 guv = reflUv(wp, V, Ng, tHit);
          float gIn = (abs(guv.x - 0.5) < 0.499 && abs(guv.y - 0.5) < 0.499) ? 1.0 : 0.0;
          vec3 g = textureLod(tGlow, clamp(guv, 0.001, 0.999), 0.0).rgb * gIn;
          // looked down on, a lamp's image in the water is short and Fresnel-dim; a lantern is so much brighter than
          // the night that the eye still finds its flecks, so the steep views keep a floor (grazing views are above it)
          float Fg = max(0.02 + 0.98 * pow(1.0 - max(dot(Ng, V), 0.0), 5.0), 0.08);
          // looked up through the gentle ripple, so the column's edges waver
          vec3 e = texture2D(tStreak, clamp(ruv, 0.001, 0.999)).rgb;
          // the dashes are the ripples' own faces turned to the lamp: the slope toward the eye of a finer pair of ripples.
          // They lie in the world and the low view alone flattens them (a noise laid out along each pixel's own line of
          // sight was sheared by its distance from the origin into parallel slanting scratches)
          vec2 fc = rip(wp.xz / 2.3 + wdir * uTime * 0.17) * 0.8 + rip(ROT * wp.xz / 1.05 - wdir * uTime * 0.23 + 0.13) * 0.7 * resF;
          float dash = 0.12 + 3.1 * smoothstep(0.0, 0.3, dot(fc, f2));
          float resG = smoothstep(0.3, 0.06, footF);
          // a lamp is far brighter against the night than the image can hold, and its flecks keep that
          // the flecks over a fainter haze of the same column: the mean of the ripples too fine to resolve
          // (fireworks fill the whole mirror: smeared, they lie over all the water, and dashes cut out of that are blotches.
          // While they burn the haze is even and faint, and the stars' own flecks do the glittering)
          float fwK = smoothstep(0.0, 0.12, max(uFwL[0].w, max(uFwL[1].w, uFwL[2].w)));
          e *= 1.0 - 0.6 * fwK;
          glit = (g * Fg * resG + e * max(F, 0.06) * mix(dash, 1.0, max(0.5 * resG, 0.9 * fwK)) * uEnvK * mix(1.0, 0.45, resG)) * uGlowOn * uGlitGain;
        }

        // refraction through the scene copy; never pull colour from in front of the surface
        vec2 off = N.xz * 0.045 * clamp(thick / 2.0, 0.0, 1.0);
        vec2 suv2 = suv + off;
        float z2 = linDepth(texture2D(tDepth, suv2).x);
        if (z2 < vViewZ) suv2 = suv;
        // the air between the eye and this spot, once for all: what is under the surface comes with it already laid on
        vec3 airV = wp - cameraPosition; float airD = length(airV); vec3 airR = airV / max(airD, 1e-4);
        vec2 airO = lrOptical2(cameraPosition, airR, airD); float airT = exp(-(airO.x + airO.y));
        vec3 airF = lrFogColor(airR); airF = mix(airF, lrMistColor(airF), airO.y / max(airO.x + airO.y, 1e-5)) * (1.0 - airT);
        vec3 under = max(texture2D(tScene, suv2).rgb - airF, 0.0) / max(airT, 0.12);
        float thick2 = max(linDepth(texture2D(tDepth, suv2).x) - vViewZ, 0.0);
        // optical path: vertical depth stretched by the view angle
        float vDepth = thick2 * max(V.y, 0.05);
        float path = (thick2 * 1.6 + vDepth * 2.0) * mix(2.2, 1.5, lake);
        vec3 absorb = exp(-path * vec3(1.15, 0.5, 0.78));
        // in-scatter colour of the water body: canal water a deep jade, the lake a little clearer and bluer. Lit by the
        // brightness of the sky rather than its hue, so a blue sky does not turn the jade grey
        // the sky and the walls' light that reach this stretch of it (engine/bounce-light.js)
        lrGiRead(wp, vec3(0.0, 1.0, 0.0));
        vec3 amb = lrGiSky + lrGiBounce;
        float ambL = dot(amb, vec3(0.3, 0.59, 0.11));
        float sunL = dot(uSunCol, vec3(0.3, 0.59, 0.11)) * max(uSunDir.y, 0.0);
        // Canal water is a dark olive (西塘 or 乌镇 seen from a bridge at mid-morning): silt and algae, so a metre of it
        // hides the bed and the reflections read on it. The lake is a little clearer and greener
        vec3 jade = mix(vec3(0.02, 0.0275, 0.0115), vec3(0.012, 0.025, 0.018), lake);
        // silt stirred up in the slack water along the walls warms it toward brown
        jade = mix(jade, vec3(0.02, 0.021, 0.008), (1.0 - lake) * smoothstep(0.55, 0.95, across) * 0.6);
        // what shows of the depth: drifting clouds of silt, and dark weed along the foot of the walls
        float siltN = mix(lrNoise(drB * 0.16 + 3.0), lrNoise(drA * 0.16 + 3.0), dW);
        float weed = smoothstep(0.55, 0.8, lrNoise(wp.xz * 0.7 + 9.0) * 0.7 + lrNoise(wp.xz * 2.1) * 0.3) * smoothstep(0.6, 0.95, across) * (1.0 - lake);
        jade *= (0.8 + 0.4 * siltN) * mix(1.0, 0.55, weed);
        vec3 body = jade * (ambL * 1.3 + sunL * 0.07) * 1.7, sheen = vec3(0.0);
        // the lamps light the silt near them: a warm glow on the water round each lantern, under its reflection
        if (uLampOn > 0.01) {
          vec3 lampW = lrLamps(wp, vec3(0.0, 1.0, 0.0), 0.0);
          body += jade * lampW * 0.5;
          // from high up a mirror this steep gives back almost nothing, and a lit town would stand round a black river:
          // what the ripples scatter of the lamps lies on it instead, broken along the current
          if (uAloft > 0.01) {
            // (on the faces of the ripples, as the glitter is: a drawn-out noise lay round every lamp like white feathers)
            vec2 fs = rip(wp.xz / 2.3 + wdir * uTime * 0.17) * 0.8 + rip(ROT * wp.xz / 1.05 - wdir * uTime * 0.23 + 0.13) * 0.7;
            float br = smoothstep(0.02, 0.42, dot(fs, f2));
            // (a street's lamps, not a burst overhead, which would light the whole river and show the break as blotches)
            sheen = lampW * vec3(1.15, 0.8, 0.5) / (1.0 + 0.35 * dot(lampW, vec3(0.3, 0.59, 0.11))) * uAloft * br * 0.15 * (1.0 - 0.92 * smoothstep(0.0, 0.12, max(uFwL[0].w, max(uFwL[1].w, uFwL[2].w))));
          }
        }
        // and while the town is dark the river is what the moon finds first: from high up it lies silver between black banks,
        // brightest along the middle where the wind reaches it (the moon steps back as the lamps come on, and this with it)
        if (uAloft > 0.01 && uRain < 0.4) {
          // (drawn from slow noise laid along the current: the ripples' own texture shows its tiles from up here)
          vec2 cu = normalize(wdir + 1e-4), al = vec2(dot(wp.xz, cu), dot(wp.xz, vec2(-cu.y, cu.x)));
          float br = lrNoise(vec2(al.x * 0.07 - uTime * 0.05, al.y * 0.5)) * 0.6 + lrNoise(vec2(al.x * 0.21 - uTime * 0.09, al.y * 1.3) + 7.0) * 0.4;
          float reach = 0.3 + 0.7 * smoothstep(0.98, 0.5, across);
          sheen += uSunCol * (0.055 + 0.05 * smoothstep(0.25, 0.8, br)) * reach * uAloft * max(uSunDir.y, 0.0) * (1.0 - 2.5 * uRain);
        }
        body = mix(body, body * vec3(0.85, 1.0, 1.12), uSeason.w);
        body *= 1.0 - 0.4 * stillW;
        // under rain the canal goes pewter: a grey sky on a pitted surface, and less light down in the silt
        body = mix(body, vec3(dot(body, vec3(0.3, 0.59, 0.11))) * vec3(0.94, 1.0, 1.02), 0.55 * uRain) * (1.0 - 0.5 * uRain);
        vec3 water = under * absorb + body * (1.0 - exp(-path * 0.6));

        // From a builder's height (45-60 degrees down) water reflects 3-4 %: against a body this dark the white walls
        // and dark timber already read, so by day the floor only lifts the steepest views a little. At night the body
        // is black and the eye has adapted to the lit town, so the lamplit walls and windows lie on the water as they do
        // in a night photograph of a canal: the floor rises with the lamps
        vec3 col = mix(water, refl, max(F, mix(0.035, mix(0.1, 0.2, uAloft), uLampOn * (0.35 + 0.65 * uNight)))) + glit + sheen;

        // sun glitter (the key light, moon at night)
        vec3 L = uSunDir;
        vec3 H = normalize(L + V);
        // Close by, the glints are drawn by the small ripples themselves: a finer pair of them tilts the facets, and
        // only where one leans just so does it flash, so the flecks are thin crescents lying along the crests
        // (cut out of a noise instead, they were torn paper). Mips flatten the pair as it falls under a pixel
        vec2 fine = rip(wp.xz / 1.1 + wdir * uTime * 0.17) * 0.5 + rip(ROT * wp.xz / 0.47 - wdir * uTime * 0.26 + 0.33) * 0.42;
        fine *= amp * resF * (0.45 + 0.55 * gustK) * mix(1.0, mix(0.25, 0.7, uNight), slick);
        // by moonlight the path is wide and thinly sown: steeper facets, fewer of them facing the moon at once
        fine = mix(fine, fine * 2.0 + rip(wp.zx / 0.23 + wdir.yx * uTime * 0.31) * amp * resF * 0.55, uNight);
        vec3 Ng2 = normalize(vec3(sl.x + fine.x, 1.0, sl.y + fine.y));
        float nh = max(dot(Ng2, H), 0.0);
        float sig2 = sigF * sigF;
        // a Beckmann lobe on the rippled normal, a little wider where the pixel averages the ripples but kept far
        // narrower than the averaged slopes would make it: that width is what turns a glitter path into a white sheet
        float aG = mix(0.075, mix(0.034, 0.022, uNight), resF);
        float c2 = max(nh * nh, 1e-4);
        float Dg = exp(-(1.0 - c2) / (c2 * aG * aG)) / (3.14159 * aG * aG * c2 * c2);
        float Fh = 0.02 + 0.98 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0);
        float spec = Dg * Fh / (4.0 * max(dot(N, V), 0.08));
        // near, the crests break into points that come and go; far, into streaks along the wave fronts
        float tw = lrNoise(wp.xz * 7.0 + vec2(uTime * 1.7, -uTime * 1.1)) * 0.6 + lrNoise(wp.xz * 15.0 - vec2(uTime * 2.3, uTime * 0.7)) * 0.4;
        // from mid distance the twinkle noise is finer than a pixel and would only alias into a white sheet: its points
        // settle toward their mean, each pixel's share is capped lower, and the glitter keeps to the path's core
        float twK = smoothstep(0.03, 0.12, max(footS, footF));
        // right under the eye a facet is as wide as a hand: there it is broken up once more, or it lies on the water as
        // a white patch
        tw = mix(tw * 0.62 + lrNoise(wp.xz * 41.0 + vec2(uTime * 2.9, -uTime * 2.1)) * 0.38, tw, smoothstep(0.004, 0.016, max(footS, footF)));
        float pts = mix(0.35 + 1.1 * smoothstep(0.35, 0.7, tw), 0.45, twK * 0.8);
        float hy2 = max(H.y * H.y, 1e-4);
        float core = mix(1.0, exp(-(1.0 - hy2) / (hy2 * 0.03)), twK);
        float streak = 0.05 + 1.1 * smoothstep(0.5, 0.85, lrNoise(wp.xz * 0.95 + wdir * uTime * 0.3) * 0.7 + lrNoise(wp.xz * 0.6 - uTime * 0.05) * 0.3);
        // what one pixel may carry: points may flare; where a pixel averages the glitter its share stays well below
        // white, so the path shows broken streaks over the reflections instead of a sheet
        float specNear = spec * pts * core / (1.0 + spec * pts * (mix(0.45, 2.3, uLampOn) + 1.6 * twK)); // (the moon glints, it does not blind)
        // (and each fleck has a bright heart and a soft edge: cut off at one level they were scraps of white paper)
        float fleck = clamp(specNear * (mix(0.45, 2.3, uLampOn) + 1.6 * twK), 0.0, 1.0);
        specNear *= mix(1.0, fleck * (0.3 + 0.7 * smoothstep(0.35, 0.75, tw)), uNight);
        float specFar = min(spec, 0.16) * streak;
        spec = mix(specFar, specNear, resF);
        // (none under a raining sky: there is no sun or moon to glint)
        col += uSunCol * spec * smoothstep(-0.02, 0.05, L.y) * (1.0 - smoothstep(0.08, 0.4, uRain));

        // fireworks: every star glints in the ripples facing it, so a burst lays a broken column of its colour on the
        // water as wide as the burst itself. Taken as a glowing sphere: the lobe is aimed at the point of the sphere
        // nearest the reflected ray (a representative point), with its energy spread over the sphere's size
        // (a burst is a cloud of small stars, not a lit ball: the broad swells only sway its column, or they cut it into
        // dark and light patches. The stars' own images are in the reflection already)
        vec3 Nb = normalize(vec3(N.x * 0.3, 1.0, N.z * 0.3));
        float twB = mix(0.3 + smoothstep(0.45, 0.75, tw) * 1.4, 0.72, clamp(twK * 1.4 + 0.25, 0.0, 1.0));
        vec3 Rr = reflect(-V, Nb);
        for (int i = 0; i < 3; i++){
          vec4 bl = uFwL[i];
          if (bl.w < 0.01) continue;
          vec3 Lc = bl.xyz - wp;
          vec3 toRay = dot(Lc, Rr) * Rr - Lc;
          vec3 Lp = Lc + toRay * clamp(uFwC[i].w / max(length(toRay), 1e-3), 0.0, 1.0);
          vec3 Hb = normalize(normalize(Lp) + V);
          float eB = clamp(1.0 / (sig2 + 0.003), 40.0, 330.0);
          float aB = inversesqrt(eB), aW = aB + uFwC[i].w / (2.0 * length(Lc));
          float fb = 0.02 + 0.98 * pow(1.0 - clamp(dot(V, Hb), 0.0, 1.0), 5.0);
          // the stars thin out toward the burst's rim, so the column's edges are soft
          float rim = 1.0 - 0.75 * smoothstep(0.35, 1.0, length(toRay) / max(uFwC[i].w, 1.0));
          col += uFwC[i].rgb * bl.w * pow(max(dot(Nb, Hb), 0.0), eB) * eB * 0.006 * fb * (aB * aB / (aW * aW)) * 3.4 * rim * twB;
        }

        // foam: hull, wake and a thin line at the shore
        float shore = smoothstep(0.45, 0.0, thick2 * max(V.y, 0.2)) * (0.4 + 0.6 * lrNoise(wp.xz * 1.7 + vec2(0.11, -0.08) * uTime));
        // a still canal leaves no surf against its walls, only a faint scum line; the lake laps at its shore
        foam += shore * mix(0.08, 0.18, lake);
        foam = clamp(foam, 0.0, 1.0) * smoothstep(0.2, 0.7, lrNoise(wp.xz * 3.1 + vec2(-0.12, 0.1) * uTime) + foam * 0.5);
        vec3 foamCol = (amb * 0.85 + uSunCol * max(uSunDir.y, 0.0) * 0.1) * 1.05;
        col = mix(col, foamCol, foam * 0.78);

        // spring: blossom petals drift on the canals. The current carries them to the walls, where they lodge in
        // drifts and slow eddies; out in the channel only a stray one passes
        float petK = uSeason.x * (1.0 - lake * 0.5);
        if (petK > 0.01) {
          float band = smoothstep(0.72, 0.97, across + (lrNoise(drA * 0.3) * dW + lrNoise(drB * 0.3) * (1.0 - dW) - 0.5) * 0.3);
          float eddy = smoothstep(0.45, 0.75, lrNoise(wp.xz * 0.11 + 21.0));
          // a petal is 2-3 cm: once the footprint's long axis (grazing views stretch it) nears that, draw the mean
          // cover, never a squashed one-pixel streak
          float petPxM = max(footS, footF) * 2.5;
          float petD = 0.004 + band * (0.05 + 0.3 * eddy);
          float pet = lrPetals(drA, petD * dW, petPxM) + lrPetals(drB, petD * (1.0 - dW), petPxM);
          vec3 pcol = vec3(0.75, 0.63, 0.64) * (amb * 0.95 + uSunCol * max(uSunDir.y, 0.0) * 0.1);
          col = mix(col, pcol, clamp(pet, 0.0, 1.0) * petK);
        }
        // what floats: duckweed rafts in the slack water along the walls, ragged at their edges where single fronds
        // stray, and fallen leaves drifting with the current and gathering where it slackens. Each is drawn as itself
        // close up and as its mean cover once it falls under a pixel
        float sunLit = max(uSunDir.y, 0.0);
        vec3 leafLight = amb * 1.15 + uSunCol * sunLit * 0.16;
        {
          float dwSeason = 0.45 * uSeason.x + 1.0 * uSeason.y + 0.6 * uSeason.z + 0.08 * uSeason.w;
          float raftN = lrNoise(wp.xz * 0.32 + 3.0) * 0.55 + lrNoise(wp.xz * 1.1 - 2.0) * 0.3 + lrNoise(wp.xz * 4.3) * 0.15;
          // rafts lodge against the walls in places, not everywhere: a slow noise along the bank decides where
          float lodge = smoothstep(0.42, 0.7, lrNoise(wp.xz * 0.09 + 11.0));
          float dwD = smoothstep(0.84, 0.99, across + (raftN - 0.5) * 0.35) * (1.0 - lake) * dwSeason * lodge;
          dwD *= smoothstep(0.3, 0.6, lrNoise(wp.xz * 2.4 + 7.0) * 0.6 + lrNoise(wp.xz * 7.0) * 0.4 + dwD * 0.25);
          // a few rafts drift loose in the stream
          vec2 raftQ = wp.xz;
          for (int k = 0; k < 2; k++) {
            vec2 dq = k == 0 ? drA : drB;
            float loose = smoothstep(0.8, 0.9, lrNoise(dq * 0.45 + 9.0));
            if (loose <= 0.0) continue;
            loose *= smoothstep(0.35, 0.7, lrNoise(dq * 3.1 + 2.0) * 0.7 + lrNoise(dq * 9.0) * 0.3);
            loose *= 0.55 * dwSeason * (1.0 - lake) * smoothstep(0.0, 0.6, k == 0 ? dW : 1.0 - dW);
            if (loose > dwD) { dwD = loose; raftQ = dq; } // (and its fronds go with it)
          }
          if (dwD > 0.01) {
            vec2 q = raftQ / 0.028;
            vec2 ci = floor(q), fi = fract(q) - 0.5;
            float hh = lrHash12(ci);
            vec2 o = (vec2(hh, fract(hh * 7.31)) - 0.5) * 0.35;
            float frond = smoothstep(0.48, 0.34, length((fi - o) * vec2(1.0, 1.25))) * step(hh, dwD * 1.15);
            float pxF = petPx / 0.028;
            float cov = mix(frond, min(dwD * 1.15, 1.0) * 0.6, smoothstep(0.25, 0.9, pxF));
            vec3 fc = mix(vec3(0.06, 0.1, 0.022), vec3(0.135, 0.19, 0.045), fract(hh * 13.7));
            fc = mix(fc, vec3(0.32, 0.3, 0.08), uSeason.z * 0.5 * fract(hh * 5.1));
            col = mix(col, fc * leafLight, clamp(cov, 0.0, 0.96));
          }
        }
        float lfCov = 0.0;
        vec3 lc = vec3(0.0);
        {
          float lfSeason = 0.25 * uSeason.x + 0.3 * uSeason.y + 1.0 * uSeason.z + 0.35 * uSeason.w;
          float dens = (0.03 + 0.22 * smoothstep(0.5, 0.95, across) + 0.3 * boatLee) * lfSeason * (1.0 - lake * 0.6);
          float pxL = petPx / 0.55, hh = 0.0, broad = 0.0;
          for (int k = 0; k < 2; k++) {
            vec2 lq = (k == 0 ? drA : drB) / 0.55;
            vec2 ci = floor(lq), fi = fract(lq) - 0.5;
            float h1 = lrHash12(ci + 41.3);
            // each comes and goes at a moment of its own while its relay takes over
            float here = smoothstep(0.0, 0.12, (k == 0 ? dW : 1.0 - dW) * dens - fract(h1 * 73.1));
            here = clamp(here * 3.0, 0.0, 1.0);
            if (here <= 0.0) continue;
            float b1 = step(0.72, fract(h1 * 3.1));
            float len = 0.08 + 0.07 * fract(h1 * 5.3);
            float wid = len * mix(0.17, 0.5, b1);
            vec2 o = (vec2(h1, fract(h1 * 19.7)) - 0.5) * 0.55;
            float a = h1 * 31.0 + uTime * 0.02 * (fract(h1 * 11.0) - 0.5);
            vec2 d = mat2(cos(a), -sin(a), sin(a), cos(a)) * (fi - o);
            // a lens: pointed at both ends, a slight curl
            d.y += d.x * d.x * 2.5 * (fract(h1 * 2.3) - 0.5);
            float e = length(d / vec2(len, wid * (1.0 - 0.6 * pow(min(abs(d.x) / len, 1.0), 2.0))));
            float c1 = smoothstep(1.0, 0.75, e) * here;
            if (c1 > lfCov) { lfCov = c1; hh = h1; broad = b1; }
          }
          lfCov = mix(lfCov, dens * 2.6 * 0.12 * 0.3, smoothstep(0.014, 0.05, pxL));
          vec3 g = mix(vec3(0.17, 0.23, 0.05), vec3(0.29, 0.28, 0.07), fract(hh * 9.7));
          vec3 au = mix(vec3(0.62, 0.42, 0.08), vec3(0.42, 0.2, 0.06), fract(hh * 9.7));
          lc = g * (uSeason.x + uSeason.y) + mix(au, g, 0.25 * (1.0 - broad)) * uSeason.z + vec3(0.25, 0.17, 0.08) * uSeason.w;
          col = mix(col, lc * leafLight, clamp(lfCov, 0.0, 0.95));
        }

        // ice: a thin sheet along the canal walls and round the shallows, its edge ragged, dark where it is new and
        // thin and the water shows through, white further in where frozen bubbles and blown snow lie on it, cracked.
        // It is flat, so the sky lies in it unrippled
        float iceK = smoothstep(0.35, 0.85, uSnow);
        if (iceK > 0.0) {
          float iceN = lrNoise(wp.xz * 0.35 + 2.0) * 0.6 + lrNoise(wp.xz * 1.3) * 0.4;
          float dWall = (1.0 - across) * 6.0;
          float wallIn = (0.08 + 0.6 * iceN) * iceK - dWall;
          float shoreIn = ((0.18 + 0.4 * iceN) * iceK - vDepth) * 3.0;
          float inI = max(fl.w < 0.99 && lake < 0.5 ? wallIn : -1.0, shoreIn);
          float aw = max(footS, footF) * 1.5 + 0.01;
          float ice = smoothstep(-aw, aw, inI);
          if (ice > 0.001) {
            float inner = smoothstep(0.05, 0.9, inI);
            vec3 lightI = amb * 1.1 + uSunCol * max(uSunDir.y, 0.0) * 0.3;
            vec3 iceBody = mix(vec3(0.025, 0.035, 0.04), vec3(0.3, 0.34, 0.38), inner * 0.6) * lightI;
            float dust = smoothstep(0.62, 0.92, lrNoise(wp.xz * 2.1 + 5.0) * 0.5 + lrNoise(wp.xz * 0.6 - 2.0) * 0.25 + inner * 0.4) * inner;
            iceBody = mix(iceBody, vec3(0.86, 0.9, 0.96) * lightI, dust * 0.65);
            float crK = 1.0 - smoothstep(0.02, 0.08, petPx);
            float crack = crK > 0.0 ? (1.0 - smoothstep(0.0, 0.05, lace(wp.xz * 1.7 + 3.0, 0.0))) * crK : 0.0;
            iceBody = mix(iceBody, iceBody * 0.55 + vec3(0.04, 0.05, 0.06) * lightI, crack * (1.0 - dust) * 0.7);
            vec3 reflI = min(texture2D(tReflect, vRefl.xy / vRefl.w).rgb, vec3(64.0));
            float FI = 0.03 + 0.97 * pow(1.0 - max(V.y, 0.0), 5.0);
            vec3 iceC = mix(iceBody, reflI, FI * (1.0 - dust) * 0.85);
            // the sheet's edge catches the light
            iceC += lightI * 0.08 * (1.0 - smoothstep(0.0, 0.06 + aw, inI)) * ice;
            // the leaves that were drifting when it froze stay caught in the thin new ice at its edge
            iceC = mix(iceC, lc * lightI * 0.85, clamp(lfCov, 0.0, 0.95) * (1.0 - smoothstep(0.05, 0.4, inI)) * (1.0 - dust));
            col = mix(col, iceC, ice);
          }
        }

        // soft edge into the shore
        col = mix(under, col, smoothstep(0.0, 0.12, thick));

        col = col * airT + airF;
        gl_FragColor = vec4(col, 0.0); // (the alpha says: water. The composite smooths its outline by it)
      }`,
  });
  const geo = new THREE.PlaneGeometry(SITE * 2 + 200, SITE * 2 + 200, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.layers.set(LAYER_WATER);
  mesh.frustumCulled = false;
  mesh.name = 'water';
  WATER_U.boats = uniforms.uBoats.value;
  return { mesh, material: mat, uniforms };
}
