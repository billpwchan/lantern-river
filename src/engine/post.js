// HDR post chain: the eye (what the exposure settles on, and the frame's broad lights and darks), physically based bloom
// (13-tap down / tent up), the lit air and the sun's shafts at quarter resolution, then one composite pass to the
// canvas: exposure, tone map, split grade, vignette, grain, sharpen upscale.
import * as THREE from 'three';
import { U, GI_BOX } from './uniforms.js';
import { UNIFORMS_GLSL, GI_VOL } from './glsl.js';

const FS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

class FullScreen {
  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(geo, null);
    this.mesh.frustumCulled = false;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  render(renderer, material, target) {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, this.camera);
  }
}

const mk = (frag, uniforms) =>
  new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });

const rtOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.fs = new FullScreen();
    this.mips = [];
    this.levels = 6;
    for (let i = 0; i < this.levels; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, rtOpts));
    this.shaftA = new THREE.WebGLRenderTarget(4, 4, rtOpts);
    this.shaftB = new THREE.WebGLRenderTarget(4, 4, rtOpts);
    this.dofA = new THREE.WebGLRenderTarget(4, 4, rtOpts);
    this.dofB = new THREE.WebGLRenderTarget(4, 4, rtOpts);

    this.down = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst, uThresh, uNightK;
      varying vec2 vUv;
      // one pixel whose light came out as no number at all, or as endless, would spread into a ball of light as wide as
      // a house: such a pixel counts as dark (tested by its bits, which a compiler cannot reason away), and a real
      // glint counts for no more than a lamp's own core
      vec3 s(vec2 o){
        vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
        uvec3 q = floatBitsToUint(c) & 0x7f800000u;
        if (q.x == 0x7f800000u || q.y == 0x7f800000u || q.z == 0x7f800000u) return vec3(0.0);
        return min(c, vec3(48.0));
      }
      float lw(vec3 c){ return 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.25); }
      void main(){
        vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2));
        vec3 d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
        vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
        vec3 j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
        vec3 r;
        if (uFirst > 0.5) {
          // Karis average on the first step keeps single bright pixels (glints, stars) from flickering
          vec3 g0 = (a + b + d + e) * 0.25, g1 = (b + c + e + f) * 0.25, g2 = (d + e + g + h) * 0.25, g3 = (e + f + h + i) * 0.25, g4 = (j + k + l + m) * 0.25;
          float w0 = lw(g0), w1 = lw(g1), w2 = lw(g2), w3 = lw(g3), w4 = lw(g4);
          r = (g0 * w0 * 0.125 + g1 * w1 * 0.125 + g2 * w2 * 0.125 + g3 * w3 * 0.125 + g4 * w4 * 0.5) / (w0 * 0.125 + w1 * 0.125 + w2 * 0.125 + w3 * 0.125 + w4 * 0.5);
          // soft-knee threshold: only light well above a lit white wall feeds the glow
          float br = max(r.r, max(r.g, r.b));
          // at night the walls and boards right by a lamp come near its own brightness: only the lamp itself may glow
          float thr = uThresh * (1.0 + uNightK), knee = thr * 0.5;
          float soft = clamp(br - thr + knee, 0.0, 2.0 * knee);
          soft = soft * soft / (4.0 * knee + 1e-5);
          r *= max(soft, br - thr) / max(br, 1e-5);
        } else {
          r = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
        }
        gl_FragColor = vec4(max(r, 0.0), 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThresh: { value: 1.6 }, uNightK: { value: 0 } }
    );
    this.up = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uRadius, uSpread;
      varying vec2 vUv;
      void main(){
        vec2 o = uTexel * uRadius;
        vec3 r = texture2D(tSrc, vUv).rgb * 4.0;
        r += (texture2D(tSrc, vUv + vec2(-o.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(o.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, -o.y)).rgb + texture2D(tSrc, vUv + vec2(0.0, o.y)).rgb) * 2.0;
        r += texture2D(tSrc, vUv + vec2(-o.x, -o.y)).rgb + texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb + texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb + texture2D(tSrc, vUv + vec2(o.x, o.y)).rgb;
        gl_FragColor = vec4(r / 16.0 * uSpread, 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1 }, uSpread: { value: 1 } }
    );
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;

    // sun shafts: occlusion mask from depth, radially blurred toward the sun in two passes
    this.shaftMask = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tScene; uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect, uThresh;
      uniform float cameraNear, cameraFar;
      varying vec2 vUv;
      void main(){
        float d = texture2D(tDepth, vUv).x;
        float sky = step(0.99999, d);
        vec2 dv = vUv - uSun; dv.x *= uAspect;
        float r = length(dv);
        // occlusion only: open sky gives a smooth glow, so rays appear only where roofs and leaves cut the light,
        // never fanning out of cloud edges across the whole sky
        gl_FragColor = vec4(vec3(sky * exp(-r * 5.0)), 1.0);
      }`,
      { tScene: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uThresh: { value: 1 }, cameraNear: { value: 0.1 }, cameraFar: { value: 1 } }
    );
    this.shaftBlur = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uSun; uniform float uStep;
      varying vec2 vUv;
      void main(){
        vec2 dir = (uSun - vUv) * uStep;
        vec3 acc = vec3(0.0); float w = 1.0, tw = 0.0;
        vec2 uv = vUv;
        float j = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
        uv += dir * j;
        for (int i = 0; i < 12; i++){ acc += texture2D(tSrc, uv).rgb * w; tw += w; w *= 0.93; uv += dir; }
        gl_FragColor = vec4(acc / tw, 1.0);
      }`,
      { tSrc: { value: null }, uSun: { value: new THREE.Vector2() }, uStep: { value: 0.04 } }
    );

    // depth of field, background only, at half resolution: colour and circle of confusion (full-res px) per texel,
    // then a disc gather in which a sample counts only if its own blur reaches this far, so the sharp subject never
    // smears into the soft background behind it
    const DEPTH_GLSL = /* glsl */ `
      uniform sampler2D tDepth; uniform vec2 uNF;
      float viewZ(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }`;
    this.dofDown = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFocus, uAp;
      ${DEPTH_GLSL}
      varying vec2 vUv;
      void main(){
        vec2 o = uTexel * 0.5;
        vec2 a = vUv + vec2(-o.x, -o.y), b = vUv + vec2(o.x, -o.y), c = vUv + vec2(-o.x, o.y), d = vUv + vec2(o.x, o.y);
        vec3 col = (texture2D(tSrc, a).rgb + texture2D(tSrc, b).rgb + texture2D(tSrc, c).rgb + texture2D(tSrc, d).rgb) * 0.25;
        // the nearest of the four: a texel straddling a sharp edge stays sharp rather than lending its colour to the blur
        float z = min(min(viewZ(a), viewZ(b)), min(viewZ(c), viewZ(d)));
        gl_FragColor = vec4(min(col, vec3(64.0)), uAp * max(0.0, 1.0 - uFocus / z));
      }`,
      { tSrc: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2(0.5, 6000) }, uFocus: { value: 50 }, uAp: { value: 0 } }
    );
    this.dofBlur = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uTexel;
      varying vec2 vUv;
      void main(){
        vec4 c0 = texture2D(tSrc, vUv);
        float r = c0.a * 0.5;
        if (r < 0.3) { gl_FragColor = c0; return; }
        vec3 acc = c0.rgb; float ws = 1.0;
        float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
        for (int i = 0; i < 20; i++){
          float fi = float(i) + 0.5;
          float rr = sqrt(fi / 20.0) * r;
          float an = fi * 2.3999632 + rot;
          vec4 s = texture2D(tSrc, vUv + vec2(cos(an), sin(an)) * rr * uTexel);
          float w = clamp(s.a * 0.5 - rr + 0.5, 0.0, 1.0);
          acc += s.rgb * w; ws += w;
        }
        gl_FragColor = vec4(acc / ws, c0.a);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }
    );

    // the lit air: a walk down each look through the low, damp air over the canals, gathering the sun where it comes
    // between the roofs and the light of the lit streets (both fields of engine/bounce-light.js). At a quarter of the size, the
    // steps staggered over every 4 x 4 texels and that same square averaged after, so nothing swims when the view moves
    this.airA = new THREE.WebGLRenderTarget(4, 4, { ...rtOpts, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.airB = this.airA.clone();
    const VN = GI_BOX.SPAN * 2;
    this.air = mk(
      /* glsl */ `
      precision highp float;
      precision highp int;
      ${UNIFORMS_GLSL}
      ${GI_VOL}
      uniform sampler2D tGiF, tGiS;
      uniform vec2 uHalfFov; uniform mat3 uCamRot; uniform vec3 uEyeP; uniform float uSunK, uLampK;
      ${DEPTH_GLSL}
      varying vec2 vUv;
      const float TOP = 13.0;
      float sunAt(vec3 p){
        int j = clamp(int(floor((p.y - ${GI_BOX.Y0.toFixed(1)}) / 0.4)), 0, 31);
        ivec2 c = ivec2(floor((p.xz + ${(GI_BOX.SPAN / 2).toFixed(1)}) * 2.0));
        if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(${VN})))) return 1.0;
        uvec4 b = uvec4(texelFetch(tGiS, c, 0) * 255.0 + 0.5);
        return float(((j < 8 ? b.r : j < 16 ? b.g : j < 24 ? b.b : b.a) >> uint(j & 7)) & 1u);
      }
      void main(){
        float z = viewZ(vUv);
        vec3 rv = vec3((vUv * 2.0 - 1.0) * uHalfFov, -1.0);
        float ln = length(rv);
        vec3 rd = uCamRot * rv / ln;
        float t0 = 0.0, t1 = min(z * ln, 130.0);
        if (rd.y < -1e-4) { t0 = max(t0, (TOP - uEyeP.y) / rd.y); t1 = min(t1, -uEyeP.y / rd.y); }
        else if (uEyeP.y > TOP) t1 = -1.0;
        else if (rd.y > 1e-4) t1 = min(t1, (TOP - uEyeP.y) / rd.y);
        vec3 lamp = vec3(0.0); float sun = 0.0;
        if (t1 > t0) {
          ivec2 q = ivec2(gl_FragCoord.xy) & 3;
          int b = ((q.x ^ q.y) & 1) << 3 | (q.y & 1) << 2 | (((q.x ^ q.y) >> 1) & 1) << 1 | ((q.y >> 1) & 1);
          float dt = (t1 - t0) / float(STEPS), t = t0 + dt * (float(b) + 0.5) / 16.0;
          for (int i = 0; i < STEPS; i++, t += dt) {
            vec3 p = uEyeP + rd * t;
            float dn = 0.35 + exp(-max(p.y, 0.0) * 0.28);
            // (the air within a street's width stays clear: a veil there only greys the shadows)
            if (uSunK > 0.0) sun += dn * smoothstep(12.0, 70.0, t) * sunAt(p);
            if (uLampK > 0.0) lamp += dn * lrGiVol(tGiF, p.xz / ${GI_BOX.SPAN.toFixed(1)} + 0.5, (p.y - ${GI_BOX.Y0.toFixed(1)}) / ${GI_BOX.HIGH.toFixed(1)}, 0.0, 8.0).rgb;
          }
          sun *= dt; lamp *= dt;
        }
        // droplets throw the sun forward, toward an eye that faces it
        float cs = dot(rd, uSunDir), g = 0.7;
        float ph = 0.05 + 0.08 * (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * cs, 1e-3), 1.5);
        gl_FragColor = vec4(uSunCol * (sun * ph * uSunK) + lamp * uLampK, min(z, 6e4));
      }`,
      {
        ...U, tDepth: { value: null }, tGiF: { value: null }, uNF: { value: new THREE.Vector2(0.5, 6000) }, uHalfFov: { value: new THREE.Vector2(1, 1) },
        uCamRot: { value: new THREE.Matrix3() }, uEyeP: { value: new THREE.Vector3() }, uSunK: { value: 0 }, uLampK: { value: 0 },
      }
    );
    this.air.defines = { STEPS: 20 };
    this.airBlur = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc;
      void main(){
        ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(tSrc, 0) - 1;
        float z = texelFetch(tSrc, c, 0).a, ws = 0.0; vec3 s = vec3(0.0);
        for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
          vec4 t = texelFetch(tSrc, clamp(c + ivec2(i, j), ivec2(0), m), 0);
          float w = 1.0 / (1.0 + 12.0 * abs(t.a - z) / z);
          s += t.rgb * w; ws += w;
        }
        gl_FragColor = vec4(s / ws, z);
      }`,
      { tSrc: { value: null } }
    );

    // the eye. A small image of the frame's brightness in stops; from it the average the exposure settles on, and the
    // frame's broad light and dark (an edge-aware mean, the guided filter of He et al.), which the composite evens out
    // a little as an eye does: a shaded street under a bright sky keeps both, and the texture within each untouched
    const EY = 128;
    this.eyeH = EY;
    const eye = () => new THREE.WebGLRenderTarget(4, 4, rtOpts);
    this.eyeA = eye(); this.eyeB = eye(); this.eyeC = eye();
    this.adapt = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...rtOpts, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.adaptI = 0;
    this.adaptJump = true;
    this.eyeDown = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uTexel;
      varying vec2 vUv;
      void main(){
        // sixteen bilinear taps over the texel's square; each clamped, so a glint does not swing its neighbourhood
        float s = 0.0;
        for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
          vec3 c = texture2D(tSrc, vUv + (vec2(float(i), float(j)) - 1.5) * 0.25 * uTexel).rgb;
          s += log2(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 2e-4, 24.0));
        }
        s /= 16.0;
        gl_FragColor = vec4(s, s * s, 0.0, 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }
    );
    this.eyeBlur = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uDir; uniform float uFit;
      varying vec2 vUv;
      void main(){
        vec2 s = vec2(0.0); float w = 0.0;
        for (int i = -5; i <= 5; i++) {
          float k = 1.0 - abs(float(i)) / 6.5;
          s += texture2D(tSrc, vUv + uDir * (float(i) * 1.6)).rg * k; w += k;
        }
        s /= w;
        if (uFit > 0.5) {
          // within half a stop is texture, more than that is an edge between two lights
          float v = max(s.y - s.x * s.x, 0.0), a = v / (v + 0.55);
          s = vec2(a, s.x * (1.0 - a));
        }
        gl_FragColor = vec4(s, 0.0, 1.0);
      }`,
      { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uFit: { value: 0 } }
    );
    this.eyeMeter = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tSrc, tPrev; uniform float uDt;
      varying vec2 vUv;
      void main(){
        // the middle and the ground count; the sky at the top of the frame hardly does
        float s = 0.0, w = 0.0;
        for (int j = 0; j < 8; j++) for (int i = 0; i < 12; i++) {
          vec2 u = (vec2(float(i), float(j)) + 0.5) / vec2(12.0, 8.0);
          vec2 d = (u - vec2(0.5, 0.42)) * vec2(1.3, 1.9);
          float k = exp(-dot(d, d) * 1.6) + 0.06;
          s += texture2D(tSrc, u).r * k; w += k;
        }
        s /= w;
        float p = texture2D(tPrev, vec2(0.5)).r;
        gl_FragColor = vec4(mix(p, s, 1.0 - exp(-uDt * (s > p ? 3.2 : 1.8))), 0.0, 0.0, 1.0);
      }`,
      { tSrc: { value: null }, tPrev: { value: null }, uDt: { value: 1 } }
    );

    this.composite = mk(
      /* glsl */ `
      precision highp float;
      uniform sampler2D tScene, tBloom, tShaft, tDof;
      uniform float uDof, uFocus, uAp;
      ${DEPTH_GLSL}
      uniform vec2 uSrcTexel;
      uniform float uExposure, uBloom, uShaft, uTime, uSharpen, uVignette, uSat, uFade, uChroma, uAloft;
      uniform vec3 uWB, uFadeCol, uShaftCol, uLift;
      uniform vec2 uSunUv; uniform float uSunVeil, uAspect, uNightK;
      uniform sampler2D tEye, tAdapt, tAir; uniform float uAir; uniform float uKey, uEye, uEven, uShade, uClar;
      varying vec2 vUv;

      // the print: a straight middle, a soft toe that still reaches black, a long shoulder that seldom reaches white
      // (after Uchimura, 2017)
      vec3 film(vec3 x){
        const float m = 0.22, a = 1.34, c = 1.52, l = 0.3;
        const float l0 = (1.0 - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a / (1.0 - S1);
        vec3 w0 = 1.0 - smoothstep(0.0, m, x), w2 = step(m + l0, x), w1 = 1.0 - w0 - w2;
        vec3 T = m * pow(max(x, 0.0) / m, vec3(c)), S = 1.0 - (1.0 - S1) * exp(-C2 * (x - S0)), L = m + a * (x - m);
        return T * w0 + L * w1 + S * w2;
      }
      // a curve on each channel burns any bright saturated light to white (a red lantern becomes a white disc).
      // Saturated colours take it on their strongest channel instead, which keeps the ratio between channels;
      // near-neutral light keeps the per-channel shoulder. Only the hottest cores drift toward yellow-white
      vec3 tonemap(vec3 x){
        vec3 pc = film(x);
        float m = max(max(x.r, x.g), x.b);
        vec3 hp = x * (film(vec3(m)).r / max(m, 1e-6));
        float sat = 1.0 - min(min(x.r, x.g), x.b) / max(m, 1e-6);
        float k = 0.35 + 0.65 * smoothstep(0.35, 0.8, sat) * (1.0 - smoothstep(6.0, 40.0, m) * 0.45);
        return mix(pc, hp, k);
      }
      vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

      // Catmull-Rom upscale in five bilinear taps (the four corner taps weigh almost nothing and are dropped).
      // Below full scale this keeps the edges a bilinear stretch would smear; at full scale it returns the texel.
      vec3 catmullRom(vec2 uv){
        vec2 pos = uv / uSrcTexel;
        vec2 c = floor(pos - 0.5) + 0.5;
        vec2 f = pos - c;
        vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
        vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
        vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
        vec2 w3 = f * f * (-0.5 + 0.5 * f);
        vec2 w12 = w1 + w2;
        vec2 t0 = (c - 1.0) * uSrcTexel, t3 = (c + 2.0) * uSrcTexel, t12 = (c + w2 / w12) * uSrcTexel;
        vec3 r = texture2D(tScene, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y)
               + texture2D(tScene, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
               + texture2D(tScene, t12).rgb * (w12.x * w12.y)
               + texture2D(tScene, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y)
               + texture2D(tScene, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
        return r / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
      }

      void main(){
        vec4 q0 = texture2D(tScene, vUv + vec2(0.0, uSrcTexel.y)), q1 = texture2D(tScene, vUv - vec2(0.0, uSrcTexel.y));
        vec4 q2 = texture2D(tScene, vUv + vec2(uSrcTexel.x, 0.0)), q3 = texture2D(tScene, vUv - vec2(uSrcTexel.x, 0.0));
        vec3 n0 = q0.rgb, n1 = q1.rgb, n2 = q2.rgb, n3 = q3.rgb;
        // the cubic's negative lobes ring around HDR highlights (sun glints on the water): keep it inside the neighbours
        vec3 c = clamp(catmullRom(vUv), min(min(n0, n1), min(n2, n3)), max(max(n0, n1), max(n2, n3)));
        // Everything solid is drawn with several samples a pixel, but the water is laid in after those are resolved, so a
        // boat's side, a wall's foot or a branch stood against it in stairs. Where water (alpha 0) meets anything else,
        // the outline's own direction is read from that mask and the colours are averaged along it: nothing else is touched
        float wa = min(min(q0.a, q1.a), min(q2.a, q3.a)), wb = max(max(q0.a, q1.a), max(q2.a, q3.a)), wet = 0.0;
        if (min(wb, 1.0) - wa > 0.15) {
          #define WA(x, y) min(texture2D(tScene, vUv + vec2(x, y) * uSrcTexel).a, 1.0)
          float a0 = WA(-1.5, -1.5), a1 = WA(1.5, -1.5), a2 = WA(-1.5, 1.5), a3 = WA(1.5, 1.5);
          vec2 g = vec2(a1 + a3 - a0 - a2 + 1.4 * (min(q2.a, 1.0) - min(q3.a, 1.0)), a2 + a3 - a0 - a1 + 1.4 * (min(q0.a, 1.0) - min(q1.a, 1.0)));
          float gl = length(g);
          // (a clean edge gives 3 and more; a duck or a lantern's cord, water on both sides, hardly any, and is left alone)
          if (gl > 1.7) {
            vec2 tg = vec2(-g.y, g.x) / gl * uSrcTexel;
            vec3 acc = vec3(0.0); float ws = 0.0;
            for (int i = -2; i <= 2; i++) {
              vec3 k = texture2D(tScene, vUv + tg * (float(i) * 0.95)).rgb;
              float w = (3.0 - abs(float(i))) / (1.0 + uExposure * dot(k, vec3(0.3, 0.59, 0.11)));
              acc += k * w; ws += w;
            }
            wet = smoothstep(1.7, 2.7, gl);
            c = mix(c, acc / ws, wet);
          }
        }
        vec2 cuv = vUv - 0.5;
        if (uChroma > 0.0) {
          // slight chromatic fringe toward the frame edges
          // applied as a difference so it keeps the clamp above: overwriting the channels let one-pixel specks the
          // clamp had removed come back in red and blue only, as green or magenta dots
          vec2 off = cuv * dot(cuv, cuv) * uChroma;
          vec3 raw = texture2D(tScene, vUv).rgb;
          c.r += texture2D(tScene, vUv - off).r - raw.r;
          c.b += texture2D(tScene, vUv + off).b - raw.b;
        }
        if (uDof > 0.0) {
          // the blend follows this pixel's own depth, so silhouettes in focus keep their full-resolution edge
          float coc = uAp * max(0.0, 1.0 - uFocus / viewZ(vUv));
          c = mix(c, texture2D(tDof, vUv).rgb, smoothstep(0.4, 1.6, coc) * uDof);
        }
        // unsharp mask, stronger the further below full scale the frame is drawn, adaptive to local contrast
        vec3 hp = c - (n0 + n1 + n2 + n3) * 0.25;
        float lc = dot(c, vec3(0.3, 0.59, 0.11));
        c += hp * uSharpen * (1.0 - wet) / (1.0 + lc * 2.0);
        c = max(c, 0.0);

        // bloom carries only what passed the threshold, so it adds glow to lanterns and the sun, never a veil
        c += texture2D(tBloom, vUv).rgb * uBloom;
        c += texture2D(tShaft, vUv).rgb * uShaftCol * uShaft;
        if (uAir > 0.0) {
          // the lit air, from whichever of its four nearest texels lie as deep as this pixel
          vec2 ar = vec2(textureSize(tAir, 0)), ap = vUv * ar - 0.5, af = fract(ap);
          ivec2 ai = ivec2(floor(ap)), am = ivec2(ar) - 1;
          float az = viewZ(vUv), aw = 0.0; vec3 as = vec3(0.0);
          for (int i = 0; i < 4; i++) {
            ivec2 o = ivec2(i & 1, i >> 1);
            vec4 s = texelFetch(tAir, clamp(ai + o, ivec2(0), am), 0);
            float w = (o.x == 1 ? af.x : 1.0 - af.x) * (o.y == 1 ? af.y : 1.0 - af.y) / (0.02 + abs(s.a - az) / az) + 1e-4;
            as += s.rgb * w; aw += w;
          }
          c += as / aw * uAir;
        }

        // warm veil round the sun when it is near the frame
        vec2 sv = vUv - uSunUv; sv.x *= uAspect;
        c += uShaftCol * uSunVeil * exp(-length(sv) * 7.0) * 0.07;

        c *= uWB;
        float lum = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
        // a night frame is meant to be darker than a day's: its middle grey sits a stop lower
        float key = uKey * mix(1.0, 0.44, uNightK);
        // the exposure: the hour's own, drawn part of the way to what this frame's light asks for
        float avg = texture2D(tAdapt, vec2(0.5)).r;
        float ev = log2(uExposure) + clamp((log2(key / uExposure) - avg) * uEye * (1.0 + 0.4 * uNightK), -1.2, 2.0);
        // the frame's broad lights and darks brought a little closer together
        vec2 ab = texture2D(tEye, vUv).rg;
        float base = ab.x * log2(lum) + ab.y + ev - log2(key), det = log2(lum) + ev - log2(key) - base;
        ev -= base * uEven * (1.0 - 0.7 * uNightK) * (base > 0.0 ? 0.5 : 1.0) * smoothstep(0.0, 1.5, abs(base)) * (1.0 - smoothstep(4.0, 9.0, abs(base)) * 0.6);
        // open shade by day is lit by the blue of the sky; the eye standing in it sets most of that aside, so stone
        // looks grey there and cloth and skin keep their own colours. Broad dark areas only: the sun's side stays
        float shade = smoothstep(1.0, -0.7, base) * (1.0 - uNightK) * uShade;
        // (timber too, which the sky turns plum; water and leaves are green of themselves and stay so)
        float leafy = smoothstep(0.0, 0.14, (c.g - max(c.r, c.b)) / lum);
        c *= mix(vec3(1.0), vec3(1.16, 1.0, 0.76), shade * smoothstep(mix(-0.45, -0.05, leafy), 0.2, (c.b - c.r) / lum));
        // and in that lifted shade the small contrasts are given back what the even light took from them: the edges of
        // boards, the folds of a coat (what stands off the broad value round it, so no halo at the big edges)
        ev += clamp(det, -1.6, 1.2) * shade * uClar;
        // by night the eye opens for the street, not for the sky: the hills and the sky keep the hour's own exposure, so
        // a frame of dark walls doesn't turn the evening over it back to day
        float cool = 1.0 - clamp((c.r - c.b) / lum * 1.6, 0.0, 1.0);
        ev -= max(ev - log2(uExposure) - 0.05, 0.0) * 0.85 * uNightK * cool * smoothstep(150.0, 1100.0, viewZ(vUv));
        c *= exp2(ev);
        lum *= exp2(ev);

        // night: what the moon and the sky light loses colour and drifts blue; lamplight keeps its warmth however dim,
        // as it does in a photograph of a lit street
        float warm = clamp((c.r - c.b) / lum * 1.6, 0.0, 1.0);
        float scot = uNightK * smoothstep(0.3, 0.0, lum) * (1.0 - warm);
        c = mix(c, lum * vec3(0.72, 0.94, 1.36), scot * 0.5);

        vec3 t = tonemap(c);
        // the print's own colour: shadows a breath cool, highlights a breath warm
        float l = dot(t, vec3(0.2126, 0.7152, 0.0722));
        t *= mix(mix(vec3(0.975, 1.0, 1.03), vec3(0.94, 0.99, 1.09), uNightK), mix(vec3(1.02, 1.0, 0.965), vec3(1.04, 1.0, 0.93), uNightK), smoothstep(0.03, 0.6, l));
        // high over the town at night the fields give up their green: colour is where the lamps are
        t = mix(t, vec3(l) * vec3(0.66, 0.96, 1.42), 0.6 * uAloft * (1.0 - smoothstep(1.12, 1.5, t.r / max(t.g, 1e-4))) * (1.0 - smoothstep(0.35, 0.7, l)));
        // by day the strongest greens lean to olive, as film and the eye have them: straight from the leaf's own colour a
        // sunlit bank of grass came out the green of a signal lamp (measured: hue 88 where photographs have 70 to 80)
        float gr = smoothstep(0.03, 0.2, t.g - max(t.r, t.b)) * (1.0 - uNightK);
        t = mix(t, vec3(mix(t.r, t.g, 0.34), t.g * 0.965, mix(t.b, l, 0.16)), gr);
        t = mix(vec3(l), t, uSat + shade * uClar * 0.4 * (1.0 - leafy));

        // vignette, wide and soft
        float v = 1.0 - smoothstep(0.25, 1.1, length(cuv * vec2(1.0, 0.8)) * 1.35) * uVignette;
        t *= v;

        t = mix(t, uFadeCol, uFade);
        vec3 o = toSRGB(clamp(t, 0.0, 1.0));
        // fine grain, just above a dither by day, a little more in the dark
        float g = fract(sin(dot(vUv * 1000.0 + uTime * 7.13, vec2(12.9898, 78.233))) * 43758.5453);
        float g2 = fract(sin(dot(vUv * 1000.0 - uTime * 3.71, vec2(39.346, 11.135))) * 24634.6345);
        o += (g + g2 - 1.0) * (0.006 + uNightK * 0.01) * (1.2 - dot(o, vec3(0.33)));
        gl_FragColor = vec4(o, 1.0);
      }`,
      {
        tScene: { value: null }, tBloom: { value: null }, tShaft: { value: null }, tDof: { value: null }, tDepth: { value: null },
        uDof: { value: 0 }, uFocus: { value: 50 }, uAp: { value: 0 }, uNF: { value: new THREE.Vector2(0.5, 6000) },
        uSrcTexel: { value: new THREE.Vector2() },
        uAloft: U.uAloft, uExposure: { value: 1 }, uBloom: { value: 0.35 }, uShaft: { value: 0 }, uTime: { value: 0 },
        uSharpen: { value: 0.12 }, uVignette: { value: 0.22 }, uSat: { value: 1.04 }, uFade: { value: 0 }, uChroma: { value: 0.0008 },
        uWB: { value: new THREE.Vector3(1, 1, 1) }, uFadeCol: { value: new THREE.Vector3(0, 0, 0) },
        uShaftCol: { value: new THREE.Vector3(1, 0.7, 0.4) }, uLift: { value: new THREE.Vector3(0.002, 0.003, 0.005) },
        tEye: { value: null }, tAdapt: { value: null }, tAir: { value: null }, uAir: { value: 0 }, uKey: { value: 0.18 }, uEye: { value: 0.6 }, uEven: { value: 0.4 }, uShade: { value: 1 }, uClar: { value: 0.55 },
        uSunUv: { value: new THREE.Vector2(-9, -9) }, uSunVeil: { value: 0 }, uAspect: { value: 1 }, uNightK: { value: 0 },
      }
    );
  }

  setSize(w, h) {
    // bloom chain starts at half the scene resolution
    let mw = Math.max(1, w >> 1), mh = Math.max(1, h >> 1);
    for (let i = 0; i < this.levels; i++) {
      this.mips[i].setSize(mw, mh);
      mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
    }
    this.shaftA.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.shaftB.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.dofA.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.dofB.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.srcW = w; this.srcH = h;
    this.airA.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.airB.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    const eh = Math.min(this.eyeH, h), ew = Math.max(4, Math.round((eh * w) / h));
    for (const t of [this.eyeA, this.eyeB, this.eyeC]) t.setSize(ew, eh);
  }

  // the frame's brightness, its broad lights and darks (eyeC), and the slow average the exposure follows
  see(src, dt) {
    const r = this.renderer, d = this.eyeDown.uniforms, b = this.eyeBlur.uniforms, m = this.eyeMeter.uniforms, { width: w, height: h } = this.eyeA;
    d.tSrc.value = src.texture; d.uTexel.value.set(1 / w, 1 / h);
    this.fs.render(r, this.eyeDown, this.eyeA);
    const blur = (from, to, x, y, fit) => { b.tSrc.value = from.texture; b.uDir.value.set(x / w, y / h); b.uFit.value = fit; this.fs.render(r, this.eyeBlur, to); };
    blur(this.eyeA, this.eyeB, 1, 0, 0);
    blur(this.eyeB, this.eyeC, 0, 1, 1);
    m.tSrc.value = this.eyeA.texture; m.tPrev.value = this.adapt[this.adaptI].texture;
    m.uDt.value = this.adaptJump ? 1e3 : dt;
    this.adaptJump = false;
    this.adaptI ^= 1;
    this.fs.render(r, this.eyeMeter, this.adapt[this.adaptI]);
    blur(this.eyeC, this.eyeB, 1, 0, 0);
    blur(this.eyeB, this.eyeC, 0, 1, 0);
    this.composite.uniforms.tEye.value = this.eyeC.texture;
    this.composite.uniforms.tAdapt.value = this.adapt[this.adaptI].texture;
  }

  bloom(src) {
    const r = this.renderer, night = this.composite.uniforms.uNightK.value;
    let input = src;
    // each wider ring of the glow is fainter than the one inside it. At night the rings of a row of lanterns add up,
    // so they fall off faster: a halo hugs its lamp and the boards beside it keep their grain
    this.down.uniforms.uNightK.value = night;
    this.up.uniforms.uSpread.value = 0.85 - 0.4 * night;
    for (let i = 0; i < this.levels; i++) {
      const t = this.mips[i];
      this.down.uniforms.tSrc.value = input.texture;
      this.down.uniforms.uTexel.value.set(1 / input.width, 1 / input.height);
      this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      this.fs.render(r, this.down, t);
      input = t;
    }
    for (let i = this.levels - 1; i > 0; i--) {
      const s = this.mips[i], t = this.mips[i - 1];
      this.up.uniforms.tSrc.value = s.texture;
      this.up.uniforms.uTexel.value.set(1 / s.width, 1 / s.height);
      this.fs.render(r, this.up, t);
    }
    return this.mips[0].texture;
  }

  shafts(sceneTex, depthTex, sunUv, aspect) {
    const r = this.renderer;
    this.shaftMask.uniforms.tScene.value = sceneTex;
    this.shaftMask.uniforms.tDepth.value = depthTex;
    this.shaftMask.uniforms.uSun.value.copy(sunUv);
    this.shaftMask.uniforms.uAspect.value = aspect;
    this.shaftMask.uniforms.uThresh.value = 1.3 / this.composite.uniforms.uExposure.value;
    this.fs.render(r, this.shaftMask, this.shaftA);
    this.shaftBlur.uniforms.uSun.value.copy(sunUv);
    this.shaftBlur.uniforms.tSrc.value = this.shaftA.texture;
    this.shaftBlur.uniforms.uStep.value = 0.04;
    this.fs.render(r, this.shaftBlur, this.shaftB);
    this.shaftBlur.uniforms.tSrc.value = this.shaftB.texture;
    this.shaftBlur.uniforms.uStep.value = 0.018;
    this.fs.render(r, this.shaftBlur, this.shaftA);
    return this.shaftA.texture;
  }

  // sunK, lampK: how much of the sun's and the lamps' light the air catches in a metre
  lit(depthTex, camera, far, sunK, lampK) {
    const u = this.air.uniforms, cu = this.composite.uniforms, pm = camera.projectionMatrix.elements;
    cu.tDepth.value = depthTex;
    cu.uNF.value.set(camera.near, camera.far);
    cu.uAir.value = sunK + lampK > 0 ? 1 : 0;
    if (!cu.uAir.value) return;
    u.tDepth.value = depthTex; u.tGiF.value = far;
    u.uNF.value.set(camera.near, camera.far);
    u.uHalfFov.value.set(1 / pm[0], 1 / pm[5]);
    u.uCamRot.value.setFromMatrix4(camera.matrixWorld);
    u.uEyeP.value.setFromMatrixPosition(camera.matrixWorld);
    u.uSunK.value = sunK; u.uLampK.value = lampK;
    this.fs.render(this.renderer, this.air, this.airA);
    this.airBlur.uniforms.tSrc.value = this.airA.texture;
    this.fs.render(this.renderer, this.airBlur, this.airB);
    cu.tAir.value = this.airB.texture;
  }

  // focus in metres, aperture as the blur radius (full-res px) of something infinitely far behind the focus
  dof(src, depthTex, near, far, focus, apPx) {
    const r = this.renderer, d = this.dofDown.uniforms, b = this.dofBlur.uniforms, cu = this.composite.uniforms;
    d.tSrc.value = src.texture; d.tDepth.value = depthTex;
    d.uTexel.value.set(1 / src.width, 1 / src.height);
    d.uNF.value.set(near, far); d.uFocus.value = focus; d.uAp.value = apPx;
    this.fs.render(r, this.dofDown, this.dofA);
    b.tSrc.value = this.dofA.texture;
    b.uTexel.value.set(1 / this.dofA.width, 1 / this.dofA.height);
    this.fs.render(r, this.dofBlur, this.dofB);
    cu.tDof.value = this.dofB.texture; cu.tDepth.value = depthTex;
    cu.uNF.value.set(near, far); cu.uFocus.value = focus; cu.uAp.value = apPx;
    cu.uDof.value = 1;
  }

  final(sceneTex, bloomTex, shaftTex) {
    const u = this.composite.uniforms;
    u.tScene.value = sceneTex;
    u.tBloom.value = bloomTex;
    u.tShaft.value = shaftTex;
    u.uSrcTexel.value.set(1 / this.srcW, 1 / this.srcH);
    this.fs.render(this.renderer, this.composite, null);
  }
}
