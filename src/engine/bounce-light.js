// Light that has bounced. The town's solids are kept as columns of bits (0.5 m squares, 0.4 m high, one 32-bit word a
// square), read from the kit's own pools, so whatever stands in the pools blocks and returns light, and a house going
// up changes the light as its walls rise. Three fields over the site are filled from them on the GPU, by rays walked
// through the columns:
//   V  how much of the sky each point sees, and from which side (baked behind the loader, redone round a new building)
//   E  what the lit ground, water and walls throw back, and the lamps' light past their near reach: redone a tile a
//      frame, nearest the eye first, so it follows the sun through the day and swells when a street is lit
//   S  which cells the sun reaches, for E's rays and the lit air (post.js)
// Every surface reads V and E in place of a flat ambient (lrGi in glsl.js). Both are smooth in space and in time:
// nothing in them depends on the view, so nothing crawls or flickers as it moves.
import * as THREE from 'three';
import { U, GI_BOX } from './uniforms.js';
import { UNIFORMS_GLSL, NOISE, LAMPS_GLSL, GI_GLSL, GI_VOL } from './glsl.js';
import { breathe, due } from './breathe.js';
import { nearestCanal, lakeDist, LANE_W, LAKE } from '../land/site.js';

const { SPAN, Y0, HIGH } = GI_BOX;
const VC = 0.5, VY = 0.4, VN = SPAN / VC, HALF = SPAN / 2;
const SLOTS = 8; // tiles worked out in one pass
const FS_VERT = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';

// what each pool is to the light: how much of it is needed for it to count (its second longest side, m) and the
// colour its upright faces throw back
const SOLID = {
  granite: { min: 0.35, col: [0.3, 0.295, 0.28] },
  plaster: { min: 0.35, col: [0.62, 0.6, 0.55] },
  gable: { min: 0.35, col: [0.62, 0.6, 0.55], prism: true },
  wood: { min: 0.4, col: [0.15, 0.09, 0.055] },
  ridge: { min: 0.4, col: [0.05, 0.052, 0.055] },
  lattice: { min: 0.4, col: [0.26, 0.2, 0.14] },
  furn: { min: 0.9, col: [0.16, 0.1, 0.06] },
};

const TRACE = /* glsl */ `
uniform highp usampler2D tOcc;
const int VN = ${VN};
const float VC = ${VC.toFixed(2)}, VY = ${VY.toFixed(2)}, GY0 = ${Y0.toFixed(2)}, HS = ${HALF.toFixed(1)};
uint gCol(ivec2 c){ return any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(VN))) ? 15u : texelFetch(tOcc, c, 0).r; }
uint gSpan(int a, int b){ a = clamp(a, 0, 31); b = clamp(b, 0, 31); int lo = min(a, b), hi = max(a, b); return (0xFFFFFFFFu >> uint(31 - (hi - lo))) << uint(lo); }
int gHigh(uint m){ m &= ~(m >> 1u); return int(floatBitsToUint(float(m)) >> 23u) - 127; }
int gLow(uint m){ return gHigh(m & (~m + 1u)); }
bool gSolid(vec3 p){ int j = int(floor((p.y - GY0) / VY)); return j < 32 && ((gCol(ivec2(floor((p.xz + HS) / VC))) >> uint(max(j, 0))) & 1u) != 0u; }
// a ray through the columns: one fetch a column crossed, all the heights it passes there tested at once
bool gTrace(vec3 o, vec3 d, float tmax, int steps, out vec3 hp, out vec3 hn, out ivec2 hc){
  vec2 g = (o.xz + HS) / VC, dg = d.xz / VC;
  ivec2 c = ivec2(floor(g)), st = ivec2(dg.x < 0.0 ? -1 : 1, dg.y < 0.0 ? -1 : 1);
  vec2 inv = 1.0 / max(abs(dg), vec2(1e-5)), f = g - floor(g);
  vec2 tn = vec2(dg.x < 0.0 ? f.x : 1.0 - f.x, dg.y < 0.0 ? f.y : 1.0 - f.y) * inv;
  float t = 0.0, yv = (o.y - GY0) / VY, dy = d.y / VY;
  int side = 0;
  hp = o; hn = vec3(0.0, 1.0, 0.0); hc = c;
  for (int i = 0; i < steps; i++) {
    float t1 = min(min(tn.x, tn.y), tmax);
    float ya = yv + dy * t, yb = yv + dy * t1;
    if (ya >= 32.0 && dy >= 0.0) return false;
    if (min(ya, yb) < 32.0) {
      uint m = gCol(c) & gSpan(int(floor(ya)), int(floor(yb)));
      if (m != 0u) {
        int ja = int(floor(ya));
        hc = c;
        if (i > 0 && ja < 32 && ((m >> uint(max(ja, 0))) & 1u) != 0u) {
          hn = side == 1 ? vec3(-float(st.x), 0.0, 0.0) : vec3(0.0, 0.0, -float(st.y));
          hp = o + d * t;
        } else {
          float yh = dy < 0.0 ? float(gHigh(m) + 1) : float(gLow(m));
          hn = vec3(0.0, dy < 0.0 ? 1.0 : -1.0, 0.0);
          hp = o + d * clamp((yh - yv) / (abs(dy) < 1e-5 ? 1e-5 : dy), t, t1);
        }
        return true;
      }
    }
    if (t1 >= tmax) return false;
    t = t1;
    if (tn.x < tn.y) { c.x += st.x; tn.x += inv.x; side = 1; } else { c.y += st.y; tn.y += inv.y; side = 2; }
  }
  return false;
}
// a point inside a wall or a roof moves to the free place beside it that is most open above (the street, not the room
// behind), so no dark sample sits in the wall to stain what is read near it
bool gFree(inout vec3 p){
  if (!gSolid(p)) return true;
  float best = -1.0; vec3 q = p;
  for (int r = 1; r <= 3; r++) {
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7854;
      vec3 s = p + vec3(cos(a), 0.0, sin(a)) * 0.5 * float(r);
      if (gSolid(s)) continue;
      uint up = gCol(ivec2(floor((s.xz + HS) / VC))) >> uint(clamp(int(floor((s.y - GY0) / VY)), 0, 31));
      float open = up == 0u ? 40.0 : float(gLow(up));
      if (open > best) { best = open; q = s; }
    }
    if (best >= 0.0) break;
  }
  if (best < 0.0) for (int k = 1; k <= 3; k++) { vec3 s = p + vec3(0.0, 0.4 * float(k), 0.0); if (!gSolid(s)) { q = s; best = 1.0; break; } }
  p = q;
  return best >= 0.0;
}
// n directions spread evenly over the sphere (or its upper half)
vec3 gDir(int i, int n, float turn, float half_){
  float y = half_ > 0.5 ? (float(i) + 0.5) / float(n) : 1.0 - (float(i) + 0.5) * 2.0 / float(n);
  float r = sqrt(max(1.0 - y * y, 0.0)), a = (float(i) + turn) * 2.3999632;
  return vec3(cos(a) * r, y, sin(a) * r);
}
`;

const V_FRAG = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out highp vec4 oV;
uniform vec3 uCell; // cell (m across, m up), layer
uniform vec2 uOrg; // where this height lies in the sheet
uniform sampler2D tWall;
${TRACE}
void main(){
  vec2 gc = gl_FragCoord.xy - uOrg;
  vec3 p = vec3(gc.x * uCell.x - HS, GY0 + (uCell.z + 0.5) * uCell.y, gc.y * uCell.x - HS);
  // open country: the whole sky
  if (texelFetch(tWall, ivec2((p.xz + HS) / VC), 0).a < 0.5) { oV = vec4(0.5, 1.0, 0.5, 1.0); return; }
  if (!gFree(p)) { oV = vec4(0.5, 0.5, 0.5, 0.0); return; }
  vec3 s = vec3(0.0); float a = 0.0;
  vec3 hp, hn; ivec2 hc;
  for (int i = 0; i < RAYS; i++) {
    vec3 d = gDir(i, RAYS, 0.0, 1.0);
    if (!gTrace(p, d, 36.0, 72, hp, hn, hc)) { a += 1.0; s += d; }
  }
  a *= 0.5 / float(RAYS); s /= float(RAYS);
  oV = vec4(s + 0.5, a * 2.0);
}`;

// the sun through the columns: every height of a cell at once, by shifting the occupied bits down as the ray climbs
const S_FRAG = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out highp vec4 oS;
uniform vec3 uDir;
uniform sampler2D tWall;
${TRACE}
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy);
  uint dark = 0u;
  if (texelFetch(tWall, c, 0).a > 0.5) {
    float hl = max(length(uDir.xz), 1e-3), slope = max(uDir.y, 0.02) / hl / VY;
    vec2 h = uDir.xz / hl;
    float ds = clamp(1.2 / slope, 0.16, 0.45), s = 0.3;
    for (int i = 0; i < 150; i++) {
      float r = s * slope;
      if (r >= 32.0 || dark == 0xFFFFFFFFu) break;
      uint o = gCol(ivec2(floor(gl_FragCoord.xy + h * s / VC)));
      dark |= (o >> uint(r)) | (o >> uint(min(r + ds * slope, 31.0)));
      s += ds;
      ds = min(ds * 1.02, max(0.9, 1.2 / slope));
    }
  }
  uint l = ~dark;
  oS = vec4(float(l & 255u), float((l >> 8u) & 255u), float((l >> 16u) & 255u), float(l >> 24u)) / 255.0;
}`;

const E_FRAG = /* glsl */ `
precision highp float;
precision highp int;
uniform vec3 cameraPosition;
layout(location = 0) out highp vec4 oA;
layout(location = 1) out highp vec4 oB;
uniform vec4 uTile; // first cell x, z; cells a side; the slot's first row
uniform vec3 uCell;
uniform float uTurn;
uniform vec3 uGrass, uKey; // the open ground's colour this season; the sun (or moon) as a white surface's radiance
uniform sampler2D tWall, tGround, tSun;
${UNIFORMS_GLSL}
${NOISE}
${LAMPS_GLSL}
${GI_GLSL}
${TRACE}
float lit(vec3 p){
  int j = int(floor((p.y - GY0) / VY));
  if (j > 31) return 1.0;
  j = max(j, 0);
  ivec2 c = ivec2(floor((p.xz + HS) / VC));
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(VN)))) return 1.0;
  uvec4 b = uvec4(texelFetch(tSun, c, 0) * 255.0 + 0.5);
  uint w = j < 8 ? b.r : j < 16 ? b.g : j < 24 ? b.b : b.a;
  return float((w >> uint(j & 7)) & 1u);
}
vec3 ground(vec4 g){
  // alpha: 1 paving, 0.5 open ground, 0 water
  vec3 c = g.a > 0.75 ? g.rgb : uGrass;
  c *= 1.0 - 0.3 * uWet;
  return mix(c, vec3(0.8, 0.83, 0.88), uSnow * 0.9);
}
// the light leaving a surface toward the ray: the sun, the sky, what already bounced, and the lamps, off its colour
vec3 leaving(vec3 hp, vec3 hn, ivec2 hc, vec3 d){
  vec3 at = hp + hn * 0.25;
  ivec2 cc = clamp(hc, ivec2(0), ivec2(VN - 1));
  vec4 g = texelFetch(tGround, cc, 0), w = texelFetch(tWall, cc, 0);
  float gy = g.a < 0.25 ? 0.0 : 1.2;
  lrGiRead(at, hn);
  vec3 sky = lrGiSky, sent = lrGiBounce;
  float k = lit(at) * max(dot(hn, uSunDir), 0.0);
  if (hn.y > 0.5 && hp.y < 0.2 && g.a < 0.25) {
    // water: a dark body, and the sky lying on it at a grazing look
    float F = 0.02 + 0.98 * pow(1.0 - min(-d.y, 1.0), 5.0);
    vec3 r = vec3(d.x, -d.y, d.z);
    vec3 up = mix(uSkyHor, uSkyZen, pow(max(r.y, 0.0), 0.42));
    return vec3(0.03, 0.045, 0.036) * (uKey * k + sky) + up * F * clamp(2.0 * (lrGiV.w + dot(lrGiV.xyz, r)), 0.0, 1.0);
  }
  vec3 alb;
  if (hn.y > 0.5) alb = hp.y < gy + 0.3 ? ground(g) : mix(vec3(0.055, 0.058, 0.062), vec3(0.8, 0.83, 0.88), uSnow * 0.9);
  else if (hn.y < -0.5) alb = vec3(0.14, 0.09, 0.06);
  else alb = hp.y < gy ? vec3(0.22, 0.22, 0.2) : (dot(w.rgb, vec3(1.0)) > 0.01 ? w.rgb : vec3(0.3));
  vec3 e = uKey * k + sky + sent;
  if (uLampOn > 0.01) e += lrLamps(at, hn, 0.0) * 0.31831;
  return alb * e;
}
void main(){
  ivec2 f = ivec2(gl_FragCoord.xy);
  int n = int(uTile.z), layer = f.x / n;
  vec2 cell = uTile.xy + vec2(f.x - layer * n, f.y - int(uTile.w)) + 0.5;
  vec3 p = vec3(cell.x * uCell.x - HS, GY0 + (float(layer) + 0.5) * uCell.y, cell.y * uCell.x - HS);
  ivec2 vc = ivec2((p.xz + HS) / VC);
  float sy = max(uSunDir.y, 0.0);
  if (texelFetch(tWall, vc, 0).a < 0.5) {
    vec3 L = ground(texelFetch(tGround, vc, 0)) * (uKey * sy + uAmbUp);
    oA = vec4(L * 0.5, 0.0);
    oB = vec4(0.0, -0.5 * dot(L, vec3(0.2126, 0.7152, 0.0722)), 0.0, 0.0);
    return;
  }
  if (!gFree(p)) { oA = oB = vec4(0.0); return; }
  vec3 a = vec3(0.0), b = vec3(0.0), hp, hn; ivec2 hc;
  for (int i = 0; i < RAYS; i++) {
    vec3 d = gDir(i, RAYS, uTurn, 0.0), L;
    if (gTrace(p, d, 22.0, 46, hp, hn, hc)) L = leaving(hp, hn, hc, d);
    else if (d.y < 0.0) L = uGrass * (uKey * sy + uAmbUp);
    else continue;
    a += L; b += d * dot(L, vec3(0.2126, 0.7152, 0.0722));
  }
  a /= float(RAYS); b *= 2.0 / float(RAYS);
  // the sun off the water below: does the mirrored ray from here come down on open water that the sun reaches?
  float wk = 0.0;
  if (uSunDir.y > 0.03 && uNight < 0.5) {
    for (int i = 0; i < 4; i++) {
      vec3 d = normalize(vec3(uSunDir.x, -uSunDir.y, uSunDir.z) + (gDir(i, 4, uTurn, 0.0)) * 0.09);
      if (gTrace(p, d, 26.0, 56, hp, hn, hc) && hn.y > 0.5 && hp.y < 0.2 && texelFetch(tGround, clamp(hc, ivec2(0), ivec2(VN - 1)), 0).a < 0.25) wk += lit(hp + vec3(0.0, 0.25, 0.0)) * 0.25;
    }
  }
  // each pass reads the last: one bad number would spread through the town and stay
  if (!(dot(a, a) + dot(b, b) < 1e6)) a = b = vec3(0.0);
  oA = vec4(a, wk);
  oB = vec4(b, 0.0);
}`;

// a finished tile into its layers, eased in over the last few visits; the lamps' far light joins here
const COPY_FRAG = /* glsl */ `
precision highp float;
layout(location = 0) out highp vec4 oC;
uniform sampler2D tA, tB, tFar;
uniform vec4 uTile; // the tile's first texel in the sheet, cells a side, the slot's first row
uniform vec2 uOrg;
uniform float uLayer, uSecond, uOn, uN, uLayers;
${GI_VOL}
void main(){
  vec2 q = gl_FragCoord.xy - uTile.xy;
  ivec2 at = ivec2(q.x + uLayer * uTile.z, q.y + uTile.w);
  oC = uSecond > 0.5 ? texelFetch(tB, at, 0) : texelFetch(tA, at, 0);
  if (uOn > 0.001) oC += lrGiVol(tFar, (gl_FragCoord.xy - uOrg) / uN, (uLayer + 0.5) / uLayers, 8.0 * uSecond, 8.0) * uOn;
}`;

// one lamp's light beyond the reach the light grid gives it (lrLampOne's window), stopped by walls
const FAR_R = 30;
const FAR_VERT = /* glsl */ `
in vec3 position;
in vec4 iPos, iCol; in vec4 iNor;
flat out vec4 vP, vC, vN;
void main(){
  vP = iPos; vC = iCol; vN = iNor;
  vec2 xz = iPos.xz + position.xy * ${FAR_R.toFixed(1)};
  gl_Position = vec4(xz / ${HALF.toFixed(1)}, 0.0, 1.0);
}`;
const FAR_FRAG = /* glsl */ `
precision highp float;
precision highp int;
layout(location = 0) out highp vec4 oF;
flat in vec4 vP, vC, vN;
uniform vec3 uCell; uniform vec2 uOrg; uniform float uSecond;
${TRACE}
void main(){
  vec2 gc = gl_FragCoord.xy - uOrg;
  vec3 p = vec3(gc.x * uCell.x - HS, GY0 + (uCell.z + 0.5) * uCell.y, gc.y * uCell.x - HS);
  if (!gFree(p)) { oF = vec4(0.0); return; }
  vec3 L = vP.xyz - p;
  float d2 = dot(L, L), id = inversesqrt(max(d2, 1e-4)), R2 = vP.w * vP.w;
  float x = d2 / R2, w = d2 < R2 ? (1.0 - x * x) * (1.0 - x * x) : 0.0;
  float f = d2 / ${(FAR_R * FAR_R).toFixed(1)};
  if (f >= 1.0) { oF = vec4(0.0); return; }
  float k = (1.0 - w) * (1.0 - f) * (1.0 - f) / (d2 + vN.w);
  // a window's light leaves only out of its facade
  if (vC.w > 3.5) k *= max(-dot(vN.xyz, L) * id, 0.0);
  if (k * dot(vC.rgb, vec3(1.0)) < 1e-6) { oF = vec4(0.0); return; }
  vec3 hp, hn; ivec2 hc;
  float len = d2 * id;
  if (gTrace(p, L * id, max(len - 0.9, 0.01), 84, hp, hn, hc)) { oF = vec4(0.0); return; }
  vec3 e = vC.rgb * k * 0.31831;
  oF = uSecond > 0.5 ? vec4(L * id * 0.5 * dot(e, vec3(0.2126, 0.7152, 0.0722)), 0.0) : vec4(e * 0.25, 0.0);
}`;

export class Bounce {
  constructor(renderer, lite) {
    this.r = renderer;
    // a phone keeps the fields at half the density: the same light, a little softer at a doorway
    const cv = lite ? 2 : 1, ce = lite ? 2 : 1;
    this.V = { n: SPAN / cv, c: cv, ny: 16, h: HIGH / 16 };
    this.E = { n: SPAN / ce, c: ce, ny: 8, h: HIGH / 8 };
    this.F = { n: SPAN / 2, c: 2, ny: 8, h: HIGH / 8 };
    this.tiles = lite ? 8 : 16;
    this.perFrame = lite ? 2 : 6;
    const vol = (d, type) => { const t = new THREE.WebGLRenderTarget(d.n * 4, d.n * 4, { type, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); t.scissorTest = true; return t; };
    this.rtV = vol(this.V, THREE.UnsignedByteType);
    this.rtE = vol(this.E, THREE.HalfFloatType);
    this.rtF = vol(this.F, THREE.HalfFloatType);
    this.rtF2 = vol(this.F, THREE.HalfFloatType); // where it is worked out anew when a lamp goes out or a wall goes up
    const near = { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.rtS = new THREE.WebGLRenderTarget(VN, VN, near);
    this.rtS.scissorTest = true;
    this.tn = this.E.n / this.tiles;
    this.rtT = new THREE.WebGLRenderTarget(this.tn * this.E.ny, this.tn * SLOTS, { ...near, type: THREE.HalfFloatType, count: 2 });

    this.rtT.scissorTest = true;

    this.occ = new Uint32Array(VN * VN);
    this.base = new Uint8Array(VN * VN);
    this.ground = new Uint8Array(VN * VN * 4);
    this.wall = new Uint8Array(VN * VN * 4);
    const tex = (data, format, type, internal) => { const t = new THREE.DataTexture(data, VN, VN, format, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; if (internal) t.internalFormat = internal; t.needsUpdate = true; return t; };
    this.tOcc = tex(this.occ, THREE.RedIntegerFormat, THREE.UnsignedIntType, 'R32UI');
    this.tGround = tex(this.ground, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.tWall = tex(this.wall, THREE.RGBAFormat, THREE.UnsignedByteType);

    const mk = (frag, uniforms, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: `in vec3 position;\n${FS_VERT}`, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
    const ease = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor };
    const own = { tOcc: { value: this.tOcc }, tWall: { value: this.tWall } };
    this.mV = mk(V_FRAG, { ...own, uCell: { value: new THREE.Vector3(this.V.c, this.V.h, 0) }, uOrg: { value: new THREE.Vector2() } }, { ...ease, defines: { RAYS: lite ? 48 : 72 } });
    this.mS = mk(S_FRAG, { ...own, uDir: U.uSunDir });
    this.mE = mk(E_FRAG, {
      ...U, ...own, tGround: { value: this.tGround }, tSun: { value: this.rtS.texture },
      uTile: { value: new THREE.Vector4() }, uCell: { value: new THREE.Vector3(this.E.c, this.E.h, 0) }, uTurn: { value: 0 },
      uGrass: { value: new THREE.Vector3(0.1, 0.12, 0.05) }, uKey: { value: new THREE.Vector3() },
    }, { defines: { RAYS: lite ? 24 : 32 } });
    this.mC = mk(COPY_FRAG, {
      tA: { value: this.rtT.textures[0] }, tB: { value: this.rtT.textures[1] }, tFar: { value: this.rtF.texture }, uTile: { value: new THREE.Vector4() },
      uOrg: { value: new THREE.Vector2() }, uLayer: { value: 0 }, uSecond: { value: 0 }, uOn: { value: 0 }, uN: { value: this.E.n }, uLayers: { value: this.E.ny },
    }, ease);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(geo, this.mV);
    this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // the lamps' far light: instanced squares, sixteen lamps a draw, added (and taken away again) as lamps change
    this.BATCH = 16;
    const lg = new THREE.InstancedBufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    lg.setIndex([0, 1, 2, 0, 2, 3]);
    this.iF = ['iPos', 'iCol', 'iNor'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.BATCH * 4), 4).setUsage(THREE.DynamicDrawUsage); lg.setAttribute(k, a); return a; });
    this.mF = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: `precision highp float;\n${FAR_VERT}`, fragmentShader: FAR_FRAG, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      uniforms: { tOcc: { value: this.tOcc }, uCell: { value: new THREE.Vector3(this.F.c, this.F.h, 0) }, uOrg: { value: new THREE.Vector2() }, uSecond: { value: 0 } },
    });
    this.farQuad = new THREE.Mesh(lg, this.mF);
    this.farQuad.frustumCulled = false;
    this.lamps = new Map(); // key -> what is in the field now
    this.lampQ = [];
    this.lampSeen = -1;

    this.pools = null;
    this.ver = -1;
    this.seen = new Map();
    this.when = 0; // the build clock at which the next rising part should be read
    this.jobs = []; // V regions waiting: { x0, z0, x1, z1 (cells), y, k }
    this.state = Array.from({ length: this.tiles * this.tiles }, (_, i) => ({ i, at: -1e9, sun: new THREE.Vector3(0, -2, 0), lamp: -1, hot: 0, turn: 0 }));
    this.sunAt = new THREE.Vector3(0, -2, 0);
    this.sunRow = -1;
    this.frame = 0;
    this.ready = false;
    U.tGiV.value = this.rtV.texture;
    U.tGiE.value = this.rtE.texture;
    U.tGiS.value = this.rtS.texture;
  }

  // the land before anything is built: water, paved lanes, open ground
  async site() {
    const hit = { d: 0 }, G = this.ground, B = this.base;
    for (let j = 0; j < VN; j++) {
      if (due()) await breathe();
      for (let i = 0; i < VN; i++) {
      const x = (i + 0.5) * VC - HALF, z = (j + 0.5) * VC - HALF, o = (j * VN + i) * 4;
      const c = nearestCanal(x, z, hit, null, 12), e = c.canal ? c.d - c.canal.hw : 99;
      let kind = e < 0 ? 0 : e < LANE_W ? 2 : 1;
      if (kind === 1 && Math.abs(x - LAKE.x) < LAKE.rx * 1.3 && Math.abs(z - LAKE.z) < LAKE.rz * 1.35 && lakeDist(x, z) < -3) kind = 0;
      B[j * VN + i] = kind;
      G[o] = 74; G[o + 1] = 72; G[o + 2] = 68; G[o + 3] = kind === 0 ? 0 : kind === 1 ? 128 : 255;
      this.occ[j * VN + i] = kind === 0 ? 1 : 15;
      }
    }
    this.stood = new Uint8Array((VN / 8) * (VN / 8)); // 4 m squares with anything standing in them
    this.nearBase = new Uint8Array((VN / 8) * (VN / 8)); // 4 m squares within reach of the canals' walls
    const n = VN / 8;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * 4 - HALF, z = (j + 0.5) * 4 - HALF, c = nearestCanal(x, z, hit, null, 14);
      if (c.canal && c.d - c.canal.hw < 5) this.nearBase[j * n + i] = 1;
    }
  }

  // the kit's pools, found by name in the scene
  attach(scene) {
    const g = scene.getObjectByName('town');
    if (!g) return false;
    this.pools = [];
    for (const m of g.children) {
      const S = SOLID[m.name.replace('pool:', '')];
      if (S && m.isInstancedMesh) this.pools.push({ mesh: m, S, prev: new Float32Array(0), n: 0 });
    }
    return this.pools.length > 0;
  }

  // read what has changed in the pools since last time; returns the changed ground as [x0, z0, x1, z1] in metres
  scan(now) {
    let ver = 0;
    for (const p of this.pools) ver += p.mesh.instanceMatrix.version + p.mesh.geometry.attributes.aBuild.version + p.mesh.count * 7;
    if (ver === this.ver && now < this.when) return null;
    this.ver = ver;
    let next = Infinity, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of this.pools) {
      const M = p.mesh.instanceMatrix.array, A = p.mesh.geometry.attributes.aBuild.array, n = p.mesh.count;
      if (p.prev.length < n * 5) { const a = new Float32Array(Math.max(n, p.mesh.instanceMatrix.count) * 5); a.set(p.prev); p.prev = a; }
      const P = p.prev;
      for (let i = 0; i < Math.max(n, p.n); i++) {
        const o = i * 16, q = i * 5;
        // standing once it is half way into its place; leaving parts (mode 5) are gone at once
        const at = A[i * 4] + A[i * 4 + 1] * 0.5, gone = i >= n || A[i * 4 + 3] === 5;
        if (!gone && at > now) next = Math.min(next, at);
        const on = !gone && at <= now;
        const x = M[o + 12], y = M[o + 13], z = M[o + 14], s = Math.fround(M[o] + M[o + 5] * 3 + M[o + 10] * 7 + M[o + 2] * 11);
        if (P[q + 4] > 0 === on && (!on || (P[q] === x && P[q + 1] === y && P[q + 2] === z && P[q + 3] === s))) continue;
        // where it stood and where it stands; a freed slot's matrix is empty, so its reach is what it was
        const r = on ? 0.5 * (Math.hypot(M[o], M[o + 2]) + Math.hypot(M[o + 4], M[o + 6]) + Math.hypot(M[o + 8], M[o + 10])) + 0.5 : 0, rw = P[q + 4];
        if (rw > 0) { x0 = Math.min(x0, P[q] - rw); x1 = Math.max(x1, P[q] + rw); z0 = Math.min(z0, P[q + 2] - rw); z1 = Math.max(z1, P[q + 2] + rw); }
        if (r > 0) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); }
        P[q] = x; P[q + 1] = y; P[q + 2] = z; P[q + 3] = s; P[q + 4] = r;
      }
      p.n = n;
    }
    // while a house goes up its light is read again a few times a second, not once a part
    this.when = next === Infinity ? Infinity : Math.max(next, now + 0.35);
    return x0 < x1 ? [x0, z0, x1, z1] : null;
  }

  // the columns inside a stretch of ground, filled again from the parts that stand there
  fill(box) {
    const c = (v) => Math.min(VN - 1, Math.max(0, Math.floor((v + HALF) / VC)));
    const i0 = c(box[0]), j0 = c(box[1]), i1 = c(box[2]), j1 = c(box[3]);
    const occ = this.occ, W = this.wall, B = this.base;
    const w = i1 - i0 + 1, h = j1 - j0 + 1, sum = new Float32Array(w * h * 4);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[j * VN + i] = B[j * VN + i] === 0 ? 1 : 15;
    for (const { mesh, S, prev, n } of this.pools) {
      const M = mesh.instanceMatrix.array, [cr, cg, cb] = S.col;
      for (let q = 0; q < n; q++) {
        if (!prev[q * 5 + 4]) continue;
        const o = q * 16, px = M[o + 12], pz = M[o + 14];
        const lx = Math.hypot(M[o], M[o + 1], M[o + 2]), ly = Math.hypot(M[o + 4], M[o + 5], M[o + 6]), lz = mesh.name === 'pool:lattice' ? 0.02 : Math.hypot(M[o + 8], M[o + 9], M[o + 10]);
        const r = (lx + ly + lz) * 0.5;
        if (px + r < box[0] || px - r > box[2] || pz + r < box[1] || pz - r > box[3]) continue;
        const mid = lx + ly + lz - Math.max(lx, ly, lz) - Math.min(lx, ly, lz);
        if (mid < S.min) continue;
        const nx = Math.ceil(lx / 0.3), ny = Math.ceil(ly / 0.28), nz = Math.ceil(lz / 0.3);
        // an upright part lends its colour to its cells
        const upright = Math.abs(M[o + 5]) > 0.5 * ly && ly > 0.5 ? 1 : 0;
        for (let a = 0; a < nx; a++) for (let e = 0; e < nz; e++) {
          const u = (a + 0.5) / nx - 0.5, t = (e + 0.5) / nz - 0.5;
          for (let b = 0; b < ny; b++) {
            const v = (b + 0.5) / ny - 0.5;
            if (S.prism && Math.abs(t) > 0.25 - v * 0.5) continue;
            const x = M[o] * u + M[o + 4] * v + M[o + 8] * t + px, y = M[o + 1] * u + M[o + 5] * v + M[o + 9] * t + M[o + 13], z = M[o + 2] * u + M[o + 6] * v + M[o + 10] * t + pz;
            const ci = Math.floor((x + HALF) / VC), cj = Math.floor((z + HALF) / VC), k = Math.floor((y - Y0) / VY);
            if (ci < i0 || ci > i1 || cj < j0 || cj > j1 || k > 31) continue;
            occ[cj * VN + ci] |= 1 << Math.max(k, 0);
            if (upright) { const s = ((cj - j0) * w + ci - i0) * 4; sum[s] += cr; sum[s + 1] += cg; sum[s + 2] += cb; sum[s + 3]++; }
          }
        }
      }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const s = ((j - j0) * w + i - i0) * 4, o = (j * VN + i) * 4, k = sum[s + 3] > 0 ? 255 / sum[s + 3] : 0;
      W[o] = sum[s] * k; W[o + 1] = sum[s + 1] * k; W[o + 2] = sum[s + 2] * k;
    }
    this.near(i0, j0, i1, j1);
    this.send(this.tOcc, i0, j0, i1, j1);
  }
  // only the rows that changed go to the GPU (three counts four numbers a pixel whatever the format)
  send(tex, i0, j0, i1, j1) {
    if (i1 - i0 < VN - 1) for (let j = j0; j <= j1; j++) tex.addUpdateRange((j * VN + i0) * 4, (i1 - i0 + 1) * 4);
    else tex.clearUpdateRanges();
    tex.needsUpdate = true;
  }

  // where rays are worth sending: within 12 m of anything standing, or of a canal wall (the wall texture's alpha)
  near(i0, j0, i1, j1) {
    const n = VN / 8, on = this.stood, occ = this.occ, W = this.wall;
    const a0 = i0 >> 3, b0 = j0 >> 3, a1 = i1 >> 3, b1 = j1 >> 3;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      let k = 0;
      for (let j = b * 8; j < b * 8 + 8 && !k; j++) for (let i = a * 8; i < a * 8 + 8; i++) if (occ[j * VN + i] > (this.base[j * VN + i] === 0 ? 1 : 15)) { k = 1; break; }
      on[b * n + a] = k;
    }
    const A0 = Math.max(0, a0 - 3), B0 = Math.max(0, b0 - 3), A1 = Math.min(n - 1, a1 + 3), B1 = Math.min(n - 1, b1 + 3);
    for (let b = B0; b <= B1; b++) for (let a = A0; a <= A1; a++) {
      let k = this.nearBase[b * n + a];
      for (let q = Math.max(0, b - 3); q <= Math.min(n - 1, b + 3) && !k; q++) for (let p = Math.max(0, a - 3); p <= Math.min(n - 1, a + 3); p++) if (on[q * n + p]) { k = 1; break; }
      const v = k ? 255 : 0;
      for (let j = b * 8; j < b * 8 + 8; j++) for (let i = a * 8; i < a * 8 + 8; i++) W[(j * VN + i) * 4 + 3] = v;
    }
    this.send(this.tWall, A0 * 8, B0 * 8, A1 * 8 + 7, B1 * 8 + 7);
  }

  // a rectangle of a target; vx, vy, vw, vh: where the unit square lands (the lamps' squares are placed by it)
  draw(mat, rt, x, y, w, h, mesh = this.quad, vx = 0, vy = 0, vw = rt.width, vh = rt.height) {
    const r = this.r;
    mesh.material = mat;
    rt.viewport.set(vx, vy, vw, vh);
    rt.scissor.set(x, y, w, h);
    r.setRenderTarget(rt);
    r.render(mesh, this.cam);
  }

  // the sky's share of a region, one height at a time
  bakeV(job) {
    const { c, n } = this.V, x = Math.max(0, Math.floor((job.x0 + HALF) / c)), y = Math.max(0, Math.floor((job.z0 + HALF) / c));
    const w = Math.min(n, Math.ceil((job.x1 + HALF) / c)) - x, h = Math.min(n, Math.ceil((job.z1 + HALF) / c)) - y;
    const ox = (job.y % 4) * n, oy = (job.y >> 2) * n;
    this.mV.uniforms.uCell.value.z = job.y;
    this.mV.uniforms.uOrg.value.set(ox, oy);
    this.mV.blendAlpha = job.k;
    this.draw(this.mV, this.rtV, ox + x, oy + y, w, h);
  }

  sunStrip(j, n) { const h = Math.ceil(VN / n); this.draw(this.mS, this.rtS, 0, j * h, VN, h); }

  // tiles of the bounce: rays for all of them in one pass, then their heights into the sheet in another
  trace(list) {
    const T = this.tiles, tn = this.tn, ny = this.E.ny, n = this.E.n, u = this.mE.uniforms, c = this.mC.uniforms;
    list.forEach((t, k) => {
      u.uTile.value.set((t.i % T) * tn, Math.floor(t.i / T) * tn, tn, k * tn);
      u.uTurn.value = (t.turn++ % 4) * 0.25;
      this.draw(this.mE, this.rtT, 0, k * tn, tn * ny, tn);
    });
    c.uOn.value = U.uLampOn.value * 0.58; // as near by (LAMPS_GLSL)
    list.forEach((t, k) => {
      const tx = (t.i % T) * tn, tz = Math.floor(t.i / T) * tn;
      this.mC.blendAlpha = t.k1 ? 1 : 0.35;
      for (let y = 0; y < ny * 2; y++) {
        const ox = (y % 4) * n, oy = (y >> 2) * n;
        c.uOrg.value.set(ox, oy);
        c.uTile.value.set(ox + tx, oy + tz, tn, k * tn);
        c.uSecond.value = y >= ny ? 1 : 0;
        c.uLayer.value = y % ny;
        this.draw(this.mC, this.rtE, ox + tx, oy + tz, tn, tn);
      }
    });
  }

  // the lamps now in the light grid: new ones add their far light where they stand; when one has gone or dimmed the
  // whole field is worked out again beside the old one, and swapped in when it is done
  lampsChanged(field) {
    if (!field || field.rebuilds === this.lampSeen) return;
    this.lampSeen = field.rebuilds;
    const L = field.L, was = this.lamps, now = new Map();
    for (let i = 0; i < field.n; i++) {
      const o = i * 13;
      if (L[o + 1] > Y0 + HIGH + 6) continue;
      const key = L[o].toFixed(1) + ',' + L[o + 1].toFixed(1) + ',' + L[o + 2].toFixed(1) + (L[o + 7] > 3.5 ? 'w' : 'l');
      const w = was.get(key), e = { p: [L[o], L[o + 1], L[o + 2], L[o + 3]], c: [L[o + 4], L[o + 5], L[o + 6], L[o + 7]], n: [L[o + 8], L[o + 9], L[o + 10], L[o + 11]] };
      now.set(key, e);
      if (!w) this.lampQ.push(e);
      else { was.delete(key); if (Math.abs(w.c[0] - e.c[0]) > 1e-4) this.farOld = true; }
    }
    if (was.size) this.farOld = true;
    this.lamps = now;
  }
  splat() {
    if (this.lampQ.length) {
      this.add(this.lampQ, this.rtF, this.lampQ.length > 200 ? 4 : 1);
      if (this.farQ) { this.farQ = null; this.farOld = true; }
      return;
    }
    if (this.farOld && !this.farQ) {
      this.farOld = false;
      this.farQ = [...this.lamps.values()];
      this.wipe(this.rtF2);
    }
    if (!this.farQ) return;
    this.add(this.farQ, this.rtF2, 2);
    if (this.farQ.length) return;
    this.farQ = null;
    [this.rtF, this.rtF2] = [this.rtF2, this.rtF];
    this.mC.uniforms.tFar.value = this.rtF.texture;
    for (const t of this.state) t.hot = Math.max(t.hot, 4);
  }
  wipe(rt) {
    const r = this.r;
    rt.scissor.set(0, 0, rt.width, rt.height);
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.setClearColor(0x000000, 1);
  }
  add(list, rt, batches) {
    const { n, ny } = this.F, u = this.mF.uniforms;
    while (batches-- > 0 && list.length) {
      const L = list.splice(0, this.BATCH);
      L.forEach((e, i) => { this.iF[0].array.set(e.p, i * 4); this.iF[1].array.set(e.c, i * 4); this.iF[2].array.set(e.n, i * 4); this.heat(e.p[0], e.p[2], 14, 5); });
      for (const a of this.iF) a.needsUpdate = true;
      this.farQuad.geometry.instanceCount = L.length;
      for (let y = 0; y < ny * 2; y++) {
        const ox = (y % 4) * n, oy = (y >> 2) * n;
        u.uSecond.value = y >= ny ? 1 : 0;
        u.uCell.value.z = y % ny;
        u.uOrg.value.set(ox, oy);
        this.draw(this.mF, rt, ox, oy, n, n, this.farQuad, ox, oy, n, n);
      }
    }
  }
  // tiles round a place go to the front of the queue for their next few visits
  heat(x, z, r, n) {
    const s = SPAN / this.tiles;
    for (const t of this.state) {
      const cx = (t.i % this.tiles + 0.5) * s - HALF, cz = (Math.floor(t.i / this.tiles) + 0.5) * s - HALF;
      if (Math.abs(cx - x) < s / 2 + r && Math.abs(cz - z) < s / 2 + r) t.hot = Math.max(t.hot, n);
    }
  }

  season() {
    const s = U.uSeason.value, g = this.mE.uniforms.uGrass.value;
    g.set(0.1 * s.x + 0.085 * s.y + 0.15 * s.z + 0.13 * s.w, 0.125 * s.x + 0.12 * s.y + 0.12 * s.z + 0.115 * s.w, 0.045 * s.x + 0.04 * s.y + 0.055 * s.z + 0.075 * s.w);
    this.mE.uniforms.uKey.value.copy(U.uSunCol.value).multiplyScalar(1 / Math.PI);
  }

  // its programs, compiled beside the town's
  compile() {
    const r = this.r, was = r.getRenderTarget(), sc = new THREE.Scene();
    for (const m of [this.mV, this.mS, this.mE, this.mC]) sc.add(new THREE.Mesh(this.quad.geometry, m));
    sc.add(new THREE.Mesh(this.farQuad.geometry, this.mF));
    r.setRenderTarget(this.rtE);
    const p = r.compileAsync(sc, this.cam);
    r.setRenderTarget(was);
    return p;
  }

  // everything at once, behind the loading paper (a few heights a frame, so the loader keeps moving)
  async bake(scene, field) {
    if (!this.pools && !this.attach(scene)) return;
    const box = this.scan(U.uWakeP.value.w);
    if (box) this.fill([-HALF, -HALF, HALF - 0.01, HALF - 0.01]);
    const r = this.r, was = r.getRenderTarget(), clear = r.autoClear;
    const guard = (f) => { const c = r.autoClear; r.autoClear = false; f(); r.setRenderTarget(was); r.autoClear = c; };
    guard(() => { this.wipe(this.rtF); this.wipe(this.rtE); });
    for (let y = 0; y < this.V.ny; y++) {
      guard(() => this.bakeV({ x0: -HALF, z0: -HALF, x1: HALF, z1: HALF, y, k: 1 }));
      await new Promise((res) => setTimeout(res, 4));
    }
    this.lampsChanged(field);
    this.ready = true;
    r.autoClear = clear;
    this.settle();
  }
  // the bounce worked out whole for the light as it stands (a load, a jump of the clock)
  settle() {
    this.jump = 2;
    if (!this.rtF) return;
    // (a town with no lamp lit has never drawn the lamps' pass: a black lamp now, so the first real one does not wait
    // on the driver)
    const r = this.r, was = r.getRenderTarget(), clear = r.autoClear;
    r.autoClear = false;
    this.add([{ p: [0, 2, 0, 1], c: [0, 0, 0, 0], n: [0, 1, 0, 0] }], this.rtF, 1);
    r.setRenderTarget(was); r.autoClear = clear;
  }

  // once a frame, before the first pass
  update(scene, camera, field) {
    if (!this.pools && !this.attach(scene)) return;
    this.frame++;
    const r = this.r, was = r.getRenderTarget(), clear = r.autoClear;
    r.autoClear = false;
    this.season();
    const box = this.scan(U.uWakeP.value.w);
    if (box) {
      this.onChange?.(box);
      this.fill(box);
      if (this.ready) {
        const m = 14;
        // what an earlier change left undone joins this one
        const l = this.last, R = { x0: box[0] - m, z0: box[1] - m, x1: box[2] + m, z1: box[3] + m };
        this.last = l ? { x0: Math.min(l.x0, R.x0), z0: Math.min(l.z0, R.z0), x1: Math.max(l.x1, R.x1), z1: Math.max(l.z1, R.z1) } : R;
        if (!this.jobs.length) for (let y = 0; y < this.V.ny; y++) this.jobs.push({ ...this.last, y, k: 0.6 });
        this.heat((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, m + (box[2] - box[0]) / 2, 6);
        this.sunRow = 0;
      }
    } else if (this.last && !this.jobs.length) {
      // the last word on the region, unblended
      for (let y = 0; y < this.V.ny; y++) this.jobs.push({ ...this.last, y, k: 1 });
      this.last = null;
      if (this.lamps.size) this.farOld = true;
    }
    if (!this.ready) { r.autoClear = clear; return; }
    for (let i = 0; i < 4 && this.jobs.length; i++) this.bakeV(this.jobs.shift());

    this.lampsChanged(field);
    this.splat();

    const sun = U.uSunDir.value, turned = sun.angleTo(this.sunAt);
    const jump = turned > 0.12 || this.jump > 0;
    if (this.jump > 0) this.jump--;
    // the sun's mask in strips, all of it at once after a jump
    if (jump) { this.sunAt.copy(sun); this.sunStrip(0, 1); this.sunRow = -1; for (const t of this.state) t.k1 = true; }
    else {
      if (this.sunRow < 0 && turned > 0.004) { this.sunAt.copy(sun); this.sunRow = 0; }
      if (this.sunRow >= 0) { this.sunStrip(this.sunRow, 8); this.sunRow = this.sunRow >= 7 ? -1 : this.sunRow + 1; }
    }
    // the tiles that matter most: near what the eye looks at, stale longest
    const s = SPAN / this.tiles, f = U.uNearFade.value, c = camera.position;
    const lit = U.uLampOn.value, key = U.uSunCol.value.x + U.uAmbUp.value.x * 3;
    const score = (t) => {
      const cx = (t.i % this.tiles + 0.5) * s - HALF, cz = (Math.floor(t.i / this.tiles) + 0.5) * s - HALF;
      const d = Math.min(Math.hypot(cx - f.x, cz - f.z), Math.hypot(cx - c.x, cz - c.z) + 20);
      if (t.sun.angleTo(sun) > 0.02 || Math.abs((t.lit ?? -1) - lit) > 0.02) t.hot = Math.max(t.hot, 2);
      const idle = t.hot === 0 && !t.k1 && t.sun.angleTo(sun) < 0.004 && Math.abs((t.lit ?? -1) - lit) < 0.01 && Math.abs((t.key ?? -1) - key) < 0.01 * key;
      return idle ? 0 : ((this.frame - t.at) * (1 + 3 * t.hot) + (t.k1 ? 400 : 0)) / (1 + (d / 45) ** 2);
    };
    const many = jump || this.fast > 0 ? this.state.length / 5 : this.perFrame;
    if (jump) this.fast = 6; else if (this.fast > 0) this.fast--;
    for (const t of this.state) t.s = score(t);
    const order = this.state.filter((t) => t.s > 0).sort((a, b) => b.s - a.s).slice(0, many);
    for (let i = 0; i < order.length; i += SLOTS) this.trace(order.slice(i, i + SLOTS));
    for (const t of order) {
      t.at = this.frame; t.sun.copy(sun); t.lit = lit; t.key = key; t.k1 = false;
      if (t.hot > 0) t.hot--;
    }
    r.setRenderTarget(was);
    r.autoClear = clear;
  }
}
