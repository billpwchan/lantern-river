// Ground cover that follows the camera: a fixed set of clumps on a world grid recentred on what the camera looks at.
// Every clump's place, size, kind and colour come from a hash of its world cell, so nothing shifts as the view moves;
// the site texture and the town's ground mask decide where nothing grows (walls, lanes, water, under buildings) and
// what grows where: reeds on the lake shore, taller weeds along lane edges and wall feet, clover in drifts, and in the
// fields the crop of each plot, each blade rooted on its plot's rows or planting grid.
import * as THREE from 'three';
import { patch } from '../engine/patch.js';
import { WIND_GLSL, NOISE, UNIFORMS_GLSL } from '../engine/glsl.js';
import { U } from '../engine/uniforms.js';
import { LAYER_NOREFL } from '../engine/layers.js';
import { SITE, heightAt } from './site.js';
import { FIELD_GLSL, fieldUniforms, syncWork, plotPoint, farmState, hash12, vnoise } from './fields.js';

function rngf(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// one clump: curved tapering blades from a tight crown. aBlade = (t along blade, blade random, side, isHead),
// aMid = the blade's centre line at this vertex (to widen it into a leaf), aBase = where the blade roots
function clumpGeo(blades, segs, seed, heads = 0, wScale = 1) {
  const R = rngf(seed);
  const pos = [], nrm = [], bl = [], idx = [], idxH = [], hd = [], mid = [], base2 = [];
  let nHead = 0;
  const blade = (bx, bz, h, w, lean, ang, head) => {
    const base = pos.length / 3;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    const br = R();
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const ww = w * (1 - t * 0.9);
      const bend = lean * t * t;
      const cx = bx + dx * bend, cz = bz + dz * bend, cy = h * t * (1 - lean * t * 0.35);
      pos.push(cx - dz * ww, cy, cz + dx * ww, cx + dz * ww, cy, cz - dx * ww);
      nrm.push(dx * 0.6, 0.8, dz * 0.6, dx * 0.6, 0.8, dz * 0.6);
      // w: 0 a plain blade, -0.5 a blade that carries a head (1, 2 mark the head's own quads)
      bl.push(t, br, -1, head ? -0.5 : 0, t, br, 1, head ? -0.5 : 0);
      hd.push(0, 0, 0, -1, 0, 0, 0, -1);
      mid.push(cx, cy, cz, cx, cy, cz);
      base2.push(bx, bz, bx, bz);
    }
    for (let s = 0; s < segs; s++) {
      const a = base + s * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    if (head) {
      // a flower or seed head: a star of three quads at the tip
      const hx = bx + dx * lean, hz = bz + dz * lean, hy = h * (1 - lean * 0.35);
      for (let q = 0; q < 3; q++) {
        const a = (q * Math.PI) / 3 + R();
        const ex = Math.cos(a) * head, ez = Math.sin(a) * head;
        const b0 = pos.length / 3;
        pos.push(hx - ex, hy - head * 0.4, hz - ez, hx + ex, hy - head * 0.4, hz + ez, hx + ex, hy + head * 0.9, hz + ez, hx - ex, hy + head * 0.9, hz - ez);
        for (let k = 0; k < 4; k++) nrm.push(0, 1, 0);
        bl.push(1, br, -1, 1, 1, br, 1, 1, 1, br, 1, 2, 1, br, -1, 2);
        for (let k = 0; k < 4; k++) { hd.push(hx, hy + head * 0.25, hz, nHead); mid.push(hx, hy + head * 0.25, hz); base2.push(bx, bz); }
        idxH.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
      }
      nHead++;
    }
  };
  for (let i = 0; i < blades; i++) {
    const a = R() * 6.283, r = Math.pow(R(), 0.8) * 0.3;
    const tall = i < heads || R() < 0.25;
    blade(Math.cos(a) * r, Math.sin(a) * r, tall ? 0.38 + R() * 0.25 : 0.1 + R() * 0.2, (0.009 + R() * 0.008) * wScale, (0.08 + R() * 0.25) * (tall ? 1.4 : 1), a + (R() - 0.5) * 1.4, i < heads ? 0.035 + R() * 0.02 : 0);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(bl, 4));
  g.setAttribute('aHead', new THREE.Float32BufferAttribute(hd, 4));
  g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
  g.setAttribute('aBase', new THREE.Float32BufferAttribute(base2, 2));
  // blades first, heads after: the two are drawn as separate meshes over the same buffers (see createGrass)
  g.setIndex([...idx, ...idxH]);
  g.userData.split = idx.length;
  return g;
}

const VERT_HEAD = /* glsl */ `
uniform float uBroad; // a phone draws half the leaves, each broader by this
attribute vec4 aBlade;
attribute vec4 aHead;
attribute vec3 aMid;
attribute vec2 aBase;
attribute vec2 aCell;
uniform vec2 uCenter;
uniform float uCellSize, uHalf, uSiteR, uLayer, uHole, uPxK;
uniform sampler2D tSite, tClump;
varying vec4 vGr; // tip, random, kind, head
varying vec3 vGCol;
varying vec2 vHuv;
${WIND_GLSL}
`;

// kinds: 0 meadow, 1 reed, 2 rapeseed, 3 wildflower, 4 rice, 5 vegetables, 6 clover, 7 wheat, 8 tall weeds,
// 9 paddy seedlings, 10 milk vetch, 11 stubble.
// What grows in each clump, how tall, and where it sits in its plot are worked out once per clump per frame in a small
// pass that writes one texel per clump (two halves: kind, height, plot angle, plot hash | plot-local x, y, metres to
// the plot edge, lushness), so the vertices only fetch them instead of each running the field function.
const CLUMP_FRAG = /* glsl */ `
uniform vec2 uCenter;
uniform float uCellSize, uHalf, uSiteR, uLayer, uHole;
uniform sampler2D tSite, tMask;
${FIELD_GLSL}
void main() {
  ivec2 tc = ivec2(gl_FragCoord.xy);
  int N = int(uHalf) * 2;
  bool second = tc.x >= N;
  vec2 aCell = vec2(float(second ? tc.x - N : tc.x), float(tc.y)) - uHalf;
  vec2 gCell = floor(uCenter / uCellSize) + aCell;
  vec2 gH = vec2(lrHash12(gCell + 0.37 * uLayer), lrHash12(gCell + 17.1 + uLayer));
  vec2 gRoot = (gCell + gH) * uCellSize;
  vec2 gSuv = (gRoot + uSiteR) / (2.0 * uSiteR);
  vec4 gSite = texture2D(tSite, gSuv);
  vec4 gMk = texture2D(tMask, gSuv);
  float gRnd = lrHash12(gCell * 1.37 + 5.0 + uLayer);
  vec2 gRel = (gRoot - uCenter) / (uHalf * uCellSize);
  float gEdge = 1.0 - smoothstep(uLayer > 1.5 ? 0.45 : 0.7, 1.0, max(abs(gRel.x), abs(gRel.y)) + (lrHash12(gCell + 8.1) - 0.5) * 0.15);
  float gIn = step(max(abs(gRoot.x), abs(gRoot.y)), uSiteR - 2.0);
  float gHole = max(abs(gRoot.x - uCenter.x), abs(gRoot.y - uCenter.y));
  gEdge *= uHole > 0.0 ? smoothstep(uHole * 0.8, uHole, gHole + lrHash12(gCell + 3.3) * uHole * 0.25) : 1.0;
  float gShore = gSite.b;
  float gField = mix(1.0, gSite.a, gIn) * (1.0 - smoothstep(250.0, 320.0, length(gRoot)));
  gField *= 1.0 - smoothstep(0.2, 0.6, gMk.g);
  // the margins: right where the lane's slabs stop, and round the feet of walls
  float gMargin = smoothstep(0.03, 0.25, gSite.g) * (1.0 - step(0.6, gSite.g)) + smoothstep(0.03, 0.2, gMk.g) * (1.0 - smoothstep(0.35, 0.6, gMk.g));
  float gClover = smoothstep(0.58, 0.7, lrNoise(gRoot * 0.33 + 4.1) * 0.7 + lrNoise(gRoot * 1.4) * 0.3);
  // wildflowers are few, and keep together in a patch here and there
  float gFlw = smoothstep(0.62, 0.8, lrNoise(gRoot * 0.09 + 50.0));
  float gKind = gShore > 0.35 && gRnd < gShore * 1.3 ? 1.0 : (gMargin > 0.3 && gRnd < 0.7 ? 8.0 : (gRnd > 0.978 - 0.07 * gFlw ? 3.0 : (gClover > 0.5 && gRnd < 0.65 ? 6.0 : 0.0)));
  float gRot = -1.0;
  float gSp = uSeason.x, gSu = uSeason.y, gAu = uSeason.z, gWi = uSeason.w;
  float plotAng = 0.0, h2 = 0.0, edge = 99.0;
  vec2 loc = vec2(0.0);
  float gGw = gIn * (1.0 - smoothstep(0.05, 0.3, gSite.a)) * (1.0 - smoothstep(0.01, 0.08, gSite.g)) * (1.0 - smoothstep(0.05, 0.2, gMk.g))
    * (1.0 - smoothstep(0.2, 0.5, gMk.r)) * (1.0 - smoothstep(0.1, 0.3, gShore));
  if (gGw > 0.3 && gField <= 0.3) {
    vec4 G = lrGarden(gRoot, gGw);
    if (G.x > 0.5) {
      gKind = G.w > 0.5 || G.z > 0.5 ? -1.0 : 5.0;
      gRot = 2.0;
      // the blades read the crop as fract(h2 * 7.3), the ground as G.y
      h2 = G.y / 7.3;
      plotAng = lrAng;
      loc = lrL;
      float sw = 2.8 + 2.6 * fract(lrPlotH2 * 3.7);
      edge = min(lrEdge, min(lrGL.y, sw - lrGL.y));
    }
  }
  if (gField > 0.3) {
    vec4 F = lrField(gRoot, gField);
    if (F.z > 0.5) {
      gRot = F.x;
      h2 = lrPlotH2;
      plotAng = lrAng;
      loc = lrL;
      edge = lrEdge;
      if (gRot == 0.0) gKind = gSp + gWi > 0.5 ? 2.0 : 4.0;
      else if (gRot == 1.0) {
        if (gSp > 0.5) gKind = h2 < 0.42 ? 9.0 : (h2 < 0.62 ? -1.0 : 10.0);
        else gKind = gWi > 0.5 ? (h2 < 0.72 ? 11.0 : -1.0) : 4.0;
      } else if (gRot == 2.0) gKind = step(0.86, h2) > 0.5 ? -1.0 : 5.0;
      else if (gRot == 3.0) gKind = gSp + gWi > 0.5 ? 7.0 : 4.0;
      else if (gRot == 4.0) gKind = 0.0;
      // harvested rice leaves stubble only
      if (gKind == 4.0 && gAu > 0.5 && h2 >= 0.62) gKind = 11.0;
      // a paddy the town farms: seedlings set out behind the planters, open water ahead; stubble behind the reapers
      if (gRot == 0.0 || gRot == 1.0 || gRot == 3.0) {
        float tp = lrTend(gRoot, F.w);
        if (tp >= 0.0) {
          float done = step(0.5, lrWorkDone(tp, F.w));
          if (gSp > 0.5 && gRot == 1.0) {
            gKind = done > 0.5 ? 9.0 : -1.0;
            // ahead of the planters, bundles of seedlings stand where they were thrown (h2 below 0 marks them: all the
            // blades of a 1.5 m square gather on one spot)
            if (done < 0.5 && lrHash12(floor(loc / vec2(1.5, 1.8)) + 5.0) < 0.42 && gRnd < 0.3) { gKind = 9.0; h2 = -1.0; }
          }
          else if (gAu > 0.5) gKind = done > 0.5 ? 11.0 : 4.0;
        }
      }
    } else if (F.y > 0.5) gKind = gRnd < 0.3 ? 8.0 : 0.0;
  }
  // how tall this clump stands: trodden ground keeps it short, buildings and lanes take it away
  float gHk = (1.0 - gSite.g) * (1.0 - smoothstep(0.3, 0.7, gMk.g)) * mix(1.0, 0.35, smoothstep(0.2, 0.9, gMk.r));
  gHk = max(gHk, gKind == 8.0 ? 0.6 : 0.0) * (1.0 - step(0.6, gSite.g));
  gHk *= gEdge * gIn * step(0.1, gSite.r) * step(0.0, gKind);
  // on paving only a blade here and there keeps to the cracks
  gHk *= 1.0 - smoothstep(0.3, 0.8, gMk.r) * step(0.2, lrHash12(gCell * 0.73 + 31.0 + uLayer));
  float gLush = lrNoise(gRoot * 0.06) * 0.7 + lrNoise(gRoot * 0.23) * 0.3;
  // a vegetable bed is no stamped rectangle: weeds and gaps fray its margin
  if (gKind == 5.0 && edge + (lrNoise(gRoot * 1.7) - 0.5) * 0.7 < 0.4) { gKind = gRnd < 0.5 ? 0.0 : -1.0; gHk *= step(0.0, gKind); }
  // a crop stands evenly; the meadow rises and falls in drifts
  float gCrop = (gKind == 2.0 || gKind == 4.0 || gKind == 5.0 || gKind == 7.0 || gKind == 9.0 || gKind == 10.0 || gKind == 11.0) ? 1.0 : 0.0;
  bool gMead = gKind == 0.0 || gKind == 3.0 || gKind == 6.0 || gKind == 8.0;
  if (gMead) {
    // The meadow (terrain.js works out the same fields for the ground between the tufts): its hue drifts from
    // blue-green to olive over patches 5-20 m across; it stands rank in the damp drifts and short where it is grazed;
    // dry patches have gone to seed; in thin patches moss or bare earth shows; round every building it is worn short,
    // with tracks trodden out through it
    float nB = lrNoise(gRoot * 0.21 + 3.0);
    float gHue = lrNoise(gRoot * 0.05) * 0.6 + nB * 0.4;
    float gDry = smoothstep(0.6, 0.74, lrNoise(gRoot * 0.045 + 3.0) * 0.7 + nB * 0.3);
    float gThin = smoothstep(0.6, 0.78, lrNoise(gRoot * 0.13 + 21.0) * 0.8 + nB * 0.2);
    float gWorn = gMk.a * gMk.a;
    float gTrack = smoothstep(0.3, 0.6, gMk.b + (nB - 0.5) * 0.3);
    gHk *= mix(0.3, 1.3, smoothstep(0.25, 0.75, gLush)) * (0.65 + 0.6 * gH.x) * (1.0 + 0.45 * gDry) * mix(1.0, 0.35, gThin) * mix(1.0, 0.4, gWorn);
    if (lrHash12(gCell * 2.3 + 11.0 + uLayer) < gThin * 0.6 + gWorn * 0.3 + gTrack) gHk = 0.0;
    plotAng = gHue;
    h2 = gDry;
  } else {
    gHk *= gCrop > 0.5 ? 0.88 + 0.24 * lrNoise(gRoot * 0.4) + 0.08 * gH.x : mix(0.5, 1.15, gLush) * (0.7 + 0.5 * gH.x);
  }
  // seedlings in fresh tilth are small, and well apart
  if (gKind == 5.0 && fract(h2 * 7.3) >= 0.88) gHk *= 0.45 * step(0.45, lrHash12(gCell * 3.1 + uLayer));
  if (gKind == 1.0) gHk *= 2.6 * smoothstep(0.35, 0.7, gShore);
  if (gKind == 2.0) gHk *= 2.3 * gSp + 0.5 * gWi;
  if (gKind == 4.0) gHk *= 0.9 * gSp + 2.0 * gSu + 2.1 * gAu + 0.35 * gWi;
  if (gKind == 5.0) gHk *= 1.0 - gWi * 0.35;
  if (gKind == 6.0) gHk *= 0.45;
  if (gKind == 10.0) gHk *= 0.95;
  if (gKind == 7.0) gHk *= 1.9 * gSp + 0.5 * gWi;
  if (gKind == 8.0) gHk *= 1.7;
  if (gKind == 9.0) gHk *= h2 < -0.5 ? 0.45 + 0.35 * lrHash12(floor(loc / vec2(1.5, 1.8)) + 31.0) : 0.55;
  if (gKind == 11.0) gHk *= 0.32;
  gHk *= mix(1.0, 0.6, gWi * step(gKind, 0.5));
  // under lying snow the meadow and the beds are buried: a short tuft shows here and there; reeds and stubble stand
  // out of it
  float gBury = uSnow * gWi * (gKind == 1.0 || gKind == 11.0 ? 0.0 : 1.0);
  if (gBury > 0.01) {
    gHk *= mix(1.0, 0.45, gBury);
    if (lrHash12(gCell * 1.9 + 7.7 + uLayer) < gBury * 0.72) gHk = 0.0;
  }
  gl_FragColor = second ? vec4(loc, edge, gLush) : vec4(max(gKind, 0.0), gHk, plotAng, h2);
}
`;

// the rows and grids a crop's blades root on (metres, plot-local); 0 = free
const PLACE = /* glsl */ `
vec2 gCell = floor(uCenter / uCellSize) + aCell;
vec2 gH = vec2(lrHash12(gCell + 0.37 * uLayer), lrHash12(gCell + 17.1 + uLayer));
vec2 gRoot = (gCell + gH) * uCellSize;
ivec2 gTc = ivec2(aCell + uHalf);
vec4 gA = texelFetch(tClump, gTc, 0);
// most of the ring is lanes, roofs and water, or out of view: those clumps leave before any other work
{
  vec4 gCp = projectionMatrix * (viewMatrix * vec4(gRoot.x, 1.0, gRoot.y, 1.0));
  float gR = 2.0 + uCellSize;
  bool gOut = gCp.w < -gR || abs(gCp.x) > gCp.w + gR * length(vec2(projectionMatrix[0][0], 1.0))
    || abs(gCp.y) > gCp.w + gR * length(vec2(projectionMatrix[1][1], 1.0));
  if (gA.y < 0.04 || gOut) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
}
vec4 gB = texelFetch(tClump, gTc + ivec2(int(uHalf) * 2, 0), 0);
float gKind = gA.x, gHk = gA.y, gPlotAng = gA.z, lrPlotH2 = gA.w;
vec2 gLoc = gB.xy;
float gPlotE = gB.z, gLush = gB.w;
float gY = texture2D(tSite, (gRoot + uSiteR) / (2.0 * uSiteR)).r;
float gRnd = lrHash12(gCell * 1.37 + 5.0 + uLayer);
float gSp = uSeason.x, gSu = uSeason.y, gAu = uSeason.z, gWi = uSeason.w;
bool gBun = gKind == 9.0 && lrPlotH2 < -0.5;
vec2 gPitch = gBun ? vec2(1.5, 1.8) : gKind == 2.0 ? vec2(0.45, 0.0) : gKind == 4.0 ? vec2(0.3, 0.0) : gKind == 5.0 ? vec2(0.45, 0.34)
  : gKind == 7.0 ? vec2(0.22, 0.0) : gKind == 9.0 ? vec2(0.25, 0.2) : gKind == 11.0 ? vec2(0.3, 0.2) : vec2(0.0);
// past ~80 m the terrain carries the look; blades there would only add shimmer
float gDist = distance(cameraPosition.xz, gRoot) + (lrHash12(gCell + 41.3) - 0.5) * 18.0;
gHk *= 1.0 - smoothstep(70.0, 115.0, gDist);
// metres one pixel spans at this clump
float gPx = distance(cameraPosition, vec3(gRoot.x, gY, gRoot.y)) * uPxK;
// nothing stands here (water, a lane, under a roof, past the fade): the vertex is dropped before any of the work below
if (gHk < 0.04) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
float gAng = lrHash12(gCell + 91.7) * 6.283;
// crops keep their leaves square to the rows
if (gPitch.x > 0.0) gAng = gPlotAng + (gH.y - 0.5) * 0.9;
float gCa = cos(gAng), gSa = sin(gAng);
mat2 gRotM = mat2(gCa, -gSa, gSa, gCa);
// coarser rings spread each clump wider so the ground stays covered
float gSpread = mix(1.0, uCellSize / 0.36, 0.55);
// heads: a radial normal, so each flower cluster is lit on one side and shaded on the other
if (aHead.w >= 0.0) objectNormal = normalize(position - aHead.xyz + vec3(0.0, 0.015, 0.0));
objectNormal.xz = gRotM * objectNormal.xz;
// vegetables: every blade is a leaf of the plant it stands nearest to, set round its heart in a rosette. The inner
// leaves stand, the outer ones lie open; a cabbage's inner leaves close over into a head
vec3 gVeg = vec3(0.0);
if (gKind == 5.0 && aHead.w < 0.0) {
  float t = aBlade.x, br = aBlade.y, kv = fract(lrPlotH2 * 7.3), lay = fract(br * 5.71), an = 6.2832 * fract(br * 17.3 + gRnd * 3.7);
  float pc = cos(gPlotAng), ps = sin(gPlotAng);
  float big = lrHash12(floor((gLoc + mat2(pc, -ps, ps, pc) * (gRotM * aBase * gSpread * gHk)) / gPitch) + 3.0);
  bool head_ = kv >= 0.35 && kv < 0.6;
  float e0 = kv < 0.35 ? mix(1.45, 1.0, lay) : head_ ? mix(1.1, 0.3, lay) : mix(1.35, 0.65, lay);
  float e1 = kv < 0.35 ? mix(1.1, 0.05, lay) : head_ ? mix(2.7, 0.55, lay) : mix(0.8, -0.3, lay);
  float L = (kv < 0.35 ? 0.23 : head_ ? 0.2 : 0.19) * (0.8 + 0.3 * lay) * (0.78 + 0.44 * big) * (kv >= 0.88 ? 0.95 : 1.0) * mix(1.0, uBroad, 0.3);
  float W = L * (kv < 0.35 ? 0.27 : head_ ? 0.46 : 0.36) * (t < 0.1 ? 0.28 : t < 0.4 ? 0.62 : t < 0.8 ? 1.0 : 0.34);
  float de = abs(e1 - e0) < 0.05 ? 0.05 : e1 - e0, e = e0 + de * t;
  vec2 dir = vec2(cos(an), sin(an));
  float r = 0.012 + L * (sin(e) - sin(e0)) / de, y = L * (cos(e0) - cos(e)) / de;
  gVeg = vec3(dir.x * r - dir.y * W * aBlade.z, y, dir.y * r + dir.x * W * aBlade.z);
  objectNormal = normalize(vec3(-dir.x * sin(e), cos(e) + 0.15, -dir.y * sin(e)));
}
// milk vetch: a close mat of feathered leaves, each arching over from where it roots (its leaflets are painted)
if (gKind == 10.0 && aHead.w < 0.0) {
  float t = aBlade.x, br = aBlade.y, an = 6.2832 * fract(br * 17.3 + gRnd * 3.7);
  float L = (0.13 + 0.1 * fract(br * 5.71)) * uBroad, W = L * 0.21 * (t < 0.1 ? 0.3 : t < 0.8 ? 1.0 : 0.75), e0 = 0.15 + 0.5 * fract(br * 9.3), de = 1.1, e = e0 + de * t;
  vec2 dir = vec2(cos(an), sin(an));
  float r = L * (cos(e0) - cos(e)) / de, y = L * (sin(e) - sin(e0)) / de; // e: the angle from upright
  gVeg = vec3(dir.x * r - dir.y * W * aBlade.z, y, dir.y * r + dir.x * W * aBlade.z);
  objectNormal = normalize(vec3(dir.x * -cos(e), sin(e) + 0.25, dir.y * -cos(e)));
}
`;

const VERT = /* glsl */ `
{
  float kind = gKind;
  vec3 p = position;
  float t = aBlade.x, br = aBlade.y;
  // leaves: blades widened along their centre line into a leaf outline (pointed tip, narrow at the base)
  float leaf = 0.0, flat_ = 0.0, hMul = 1.0, wMul = 1.0;
  if (kind == 2.0) { if (br < 0.35 && aBlade.w > -0.25) { leaf = 4.5; hMul = 0.35; flat_ = 0.4; } else { wMul = 0.55; } }
  if (kind == 4.0) { wMul = 1.25; }
  if (kind == 5.0) { leaf = 3.0 + 1.0 * br; hMul = 0.5; flat_ = 0.2; }
  if (kind == 6.0 || kind == 10.0) { leaf = 2.6; hMul = 0.5; flat_ = 0.3; }
  if (kind == 7.0) { wMul = 0.8; }
  if (kind == 9.0) { wMul = 0.9; hMul = 0.8; }
  if (kind == 11.0) { wMul = 1.4; }
  // far off, rapeseed shows only its flowers: the stems between them read as dark scratches from above
  if (kind == 2.0 && aBlade.w > -0.25 && !(br < 0.35)) wMul *= (1.0 - smoothstep(30.0, 55.0, gDist)) * step(br, 0.75);
  // a blade narrower than a pixel flickers as it slides across pixel centres: there, fewer blades are drawn, each
  // widened to a pixel, so the cover stays and nothing lands between samples
  // Further off the blades drawn are widened to two pixels and over, so fewer carry the same cover; a blade not drawn
  // is dropped here, before the rest of its work
  float keepW = 1.0;
  if (aHead.w < 0.0) {
    float wRoot = 2.0 * length(position.xz - aMid.xz) / max(1.0 - 0.9 * t, 0.1);
    float wPx = wRoot * (leaf > 0.0 ? leaf * 0.7 : wMul) * (1.0 + flat_ * 1.6) * gSpread * gHk / gPx;
    keepW = clamp(wPx / mix(1.0, 2.2, smoothstep(6.0, 24.0, gDist)), 0.0, 1.0);
    if (fract(br * 31.7 + gRnd * 7.3) >= keepW) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  }
  if (aHead.w < 0.0) {
    float prof = (leaf > 0.0 ? leaf * sin(3.1416 * pow(t, 0.75)) / max(1.0 - 0.9 * t, 0.1) : wMul) / max(keepW, 0.04);
    p.xz = aMid.xz + (p.xz - aMid.xz) * prof;
    // spread and lowered: a rosette or a clover mat lies near the ground
    p.xz = aBase + (p.xz - aBase) * (1.0 + flat_ * 1.6);
    p.y *= hMul * (1.0 - flat_ * 0.5);
  } else {
    p.y *= hMul;
  }
  // heads: how many show and how big, by kind
  if (aHead.w >= 0.0) {
    float show = kind == 2.0 ? (uLayer < 0.5 ? 5.0 : 3.0) : (kind == 1.0 ? (gAu + gWi > 0.5 ? 2.0 : gRnd < 0.3 * gSu ? 1.0 : 0.0) : (kind == 3.0 ? 3.0 : (kind == 7.0 ? 6.0 : (kind == 8.0 ? 4.0 : (kind == 10.0 ? (lrPlotH2 >= 0.76 ? 6.0 : 2.0) : kind == 6.0 ? (gRnd < 0.5 ? 2.0 : 0.0) : (kind == 0.0 && gRnd < 0.08 + 0.6 * lrPlotH2 ? 1.0 + 2.0 * step(0.5, lrPlotH2) : 0.0))))));
    float sc = kind == 2.0 ? 1.55 * (gSp + gSu * 0.6) * (0.75 + 0.5 * fract(aHead.w * 0.37 + gRnd)) : (kind == 3.0 ? 1.4 : (kind == 7.0 ? 0.8 : (kind == 6.0 || kind == 10.0 ? 0.6 : 1.0)));
    if (kind == 5.0 || kind == 9.0 || kind == 11.0) show = 0.0;
    // ripe rice: the panicles hang
    if (kind == 4.0) { show = gAu > 0.5 ? 3.0 : 0.0; sc = 1.1 + 0.3 * fract(aHead.w * 0.37 + gRnd); }
    vec3 hc = aHead.xyz * vec3(1.0, hMul, 1.0);
    // rapeseed racemes sit at different heights, so the canopy is a layer, not a lid
    if (kind == 2.0) hc.y *= 0.82 + 0.3 * fract(aHead.w * 0.61 + gRnd * 3.0);
    // wheat ears are slim upright spikes
    vec3 hs = kind == 7.0 ? vec3(0.55, 1.5, 0.55) : kind == 1.0 ? vec3(0.62, 2.9, 0.62) * (0.7 + 0.5 * fract(aHead.w * 0.37 + gRnd * 5.0)) : kind == 4.0 ? vec3(0.4, -3.0, 0.4) : vec3(1.0);
    vec3 hOff = position - aHead.xyz;
    if (kind == 2.0) {
      // a raceme is a rounded cluster, never a flat card: its quads turn about the stem toward the eye, fanned a
      // little apart so the florets of one overlap the next
      vec2 tc = normalize(cameraPosition.xz - gRoot + 1e-4);
      vec2 rgt = vec2(-tc.y, tc.x) * gRotM;
      float fan = (fract(atan(hOff.z, hOff.x) / 3.14159) - 0.5) * 1.3;
      float cf = cos(fan), sf = sin(fan);
      rgt = mat2(cf, -sf, sf, cf) * rgt;
      hOff.xz = rgt * (aBlade.z * length(hOff.xz));
    }
    p = hc + hOff * hs * (aHead.w < show ? sc : 0.0);
    // a reed's plume leans over with the wind it has stood in, the more toward its tip
    if (kind == 1.0 && aHead.w < show) { float ba = gRnd * 3.4 + aHead.w * 1.1, bk = clamp(aBlade.w - 1.0, 0.0, 1.0); p.xz += vec2(cos(ba), sin(ba)) * (0.03 + 0.08 * fract(gRnd * 9.1)) * bk * bk; p.y -= 0.03 * bk * bk; }
    // the panicle bows: it leaves the stem going up and out, and its loaded end hangs clear of it
    if (kind == 4.0 && aHead.w < show) {
      vec2 od = normalize(hc.xz - aBase + 1e-4);
      p.xz += od * (0.015 + 0.075 * sqrt(clamp(aBlade.w - 1.0, 0.0, 1.0)));
      p.y -= 0.02;
    }
  }
  p.xz = gRotM * p.xz;
  vec2 baseW = gRotM * aBase;
  p.xz *= gSpread;
  baseW *= gSpread;
  p *= gHk;
  baseW *= gHk;
  vec2 root = gRoot;
  // each blade of a crop roots on its plot's rows (or planting grid): the blade moves as a whole to the nearest row
  if (kind == 10.0 && aHead.w < 0.0) p = vec3(baseW.x, 0.0, baseW.y) * 1.25 + gVeg * (0.35 + 0.65 * min(gHk, 1.2));
  if (kind == 5.0 && aHead.w < 0.0) p = vec3(baseW.x, 0.0, baseW.y) + gVeg * (0.35 + 0.65 * min(gHk, 1.2));
  if (gPitch.x > 0.0) {
    float pc = cos(gPlotAng), ps = sin(gPlotAng);
    vec2 l = gLoc + mat2(pc, -ps, ps, pc) * baseW;
    vec2 s = l;
    s.x = (floor(l.x / gPitch.x) + 0.5) * gPitch.x;
    if (gPitch.y > 0.0) s.y = (floor(l.y / gPitch.y) + 0.5) * gPitch.y;
    if (gBun) { vec2 bc = floor(l / gPitch); s += (vec2(lrHash12(bc + 11.0), lrHash12(bc + 23.0)) - 0.5) * vec2(0.9, 1.1); }
    root += mat2(pc, ps, -ps, pc) * (s - l);
    // nothing roots on a bund
    if (gPlotE - length(baseW) < 0.3) gHk = 0.0;
    // rapeseed and wheat leave the drainage furrow between their beds bare (the beds the ground draws)
    if (kind == 2.0 || kind == 7.0) {
      float bedW = 1.7 + 0.9 * fract(lrPlotH2 * 3.1);
      if (abs(fract(s.x / bedW + 0.5) - 0.5) * bedW < 0.17) gHk = 0.0;
    }
  }
  vec3 off = lrWindOffset(vec3(root.x, gY, root.y), p.y * (kind == 1.0 ? 1.4 : 2.2), kind == 1.0 ? 0.55 : (kind == 2.0 ? 0.7 : 1.0));
  p += off * t;
  transformed = vec3(root.x, gY - 0.03, root.y) + p;
  if (gHk < 0.04) transformed = vec3(0.0, -50.0, 0.0);
  vGr = vec4(t, br, kind, aBlade.w);
  vHuv = vec2(aBlade.z * 0.5 + 0.5, aBlade.w - 1.0);
  // colour: per clump and per blade, by season and kind
  float lush = gLush;
  // the meadow's hue and its dry patches come from the clump pass (meadow kinds only); the greens are a Yangtze-delta
  // sward under sun (about 4a6b2a-5d7a35 on screen), never a lime
  bool mead = kind == 0.0 || kind == 3.0 || kind == 6.0 || kind == 8.0;
  float hue = mead ? gPlotAng : 0.5, dryK = mead ? lrPlotH2 : 0.0;
  vec3 green = mix(mix(vec3(0.027, 0.095, 0.012), vec3(0.052, 0.145, 0.018), br), mix(vec3(0.054, 0.102, 0.016), vec3(0.082, 0.138, 0.028), br), hue) * mix(0.85, 1.12, lush);
  vec3 dry = mix(vec3(0.3, 0.25, 0.12), vec3(0.44, 0.37, 0.2), br);
  vec3 c = green * vec3(1.0, 1.05, 0.95) * gSp + green * vec3(0.92, 0.94, 0.8) * gSu
         + mix(green, dry, 0.55 + 0.3 * br) * gAu + mix(dry, dry * vec3(0.9, 0.9, 1.0), 0.5) * gWi;
  // gone to seed: the blades dry to straw toward their tips
  // (duller while the rest is green: straw in full sun beside it glared like lemon)
  c = mix(c, dry * mix(vec3(0.62, 0.6, 0.5), vec3(1.0), gAu), dryK * smoothstep(0.2, 1.0, t) * (0.3 + 0.4 * br) * (1.0 - gWi) * mix(0.55, 1.0, gAu));
  if (kind == 1.0) c = mix(c, mix(mix(vec3(0.075, 0.125, 0.034), vec3(0.135, 0.19, 0.06), br), vec3(0.6, 0.52, 0.3), gAu + gWi), 0.7);
  // rapeseed under its flowers: deep, warm yellow-green stems and leaves in the shade of the racemes, not a pale mint
  if (kind == 2.0) c = br < 0.35 && aBlade.w > -0.25 ? mix(vec3(0.07, 0.13, 0.025), vec3(0.12, 0.19, 0.035), fract(br * 7.0)) : mix(vec3(0.11, 0.17, 0.03), vec3(0.18, 0.24, 0.05), br);
  if (kind == 4.0) c = mix(vec3(0.042, 0.1, 0.022), vec3(0.078, 0.142, 0.03), br) * (0.86 + 0.28 * fract(lrPlotH2 * 13.7)) * mix(0.84, 1.12, gLush) * (gSp + gSu) + mix(mix(vec3(0.47, 0.37, 0.1), vec3(0.6, 0.48, 0.16), br), vec3(0.2, 0.24, 0.045), 0.7 * step(0.68, fract(br * 9.1 + gRnd))) * gAu + vec3(0.42, 0.36, 0.22) * gWi;
  if (kind == 5.0) {
    float kv = fract(lrPlotH2 * 7.3);
    // greens (青菜), glaucous cabbage, lettuce and onions, seedlings
    vec3 vc = kv < 0.35 ? vec3(0.04, 0.1, 0.025) : kv < 0.6 ? vec3(0.085, 0.13, 0.07) : kv < 0.88 ? vec3(0.08, 0.15, 0.038) : vec3(0.07, 0.13, 0.035);
    // (the heart of the plant lies in the shade of its own leaves, whose edges take the light; no two plants alike)
    c = vc * mix(0.62, 1.15, br) * (0.72 + 0.42 * fract(gRnd * 7.7)) * mix(0.42, 1.08, smoothstep(0.0, 0.75, t)) * mix(vec3(1.0), vec3(1.12, 1.02, 0.72), 0.7 * fract(gRnd * 3.1));
  }
  if (kind == 6.0) c = mix(vec3(0.045, 0.105, 0.032), vec3(0.072, 0.14, 0.045), br) * (gSp + gSu + 0.8 * gAu + 0.6 * gWi);
  if (kind == 10.0) c = mix(vec3(0.05, 0.115, 0.034), vec3(0.085, 0.16, 0.045), br) * (gSp + gSu + 0.8 * gAu + 0.6 * gWi);
  if (kind == 7.0) c = mix(vec3(0.075, 0.155, 0.026), vec3(0.135, 0.215, 0.042), br) * gSp + mix(vec3(0.07, 0.14, 0.03), vec3(0.12, 0.19, 0.045), br) * gWi + (gSu + gAu) * vec3(0.5, 0.42, 0.2);
  if (kind == 8.0) c = mix(c, c * vec3(1.05, 1.0, 0.85), 0.5);
  if (kind == 9.0) c = gBun ? mix(vec3(0.07, 0.16, 0.022), vec3(0.15, 0.26, 0.04), br) : mix(vec3(0.2, 0.36, 0.07), vec3(0.3, 0.46, 0.1), br);
  if (kind == 11.0) c = mix(vec3(0.36, 0.3, 0.17), vec3(0.5, 0.42, 0.24), br) * (1.0 - 0.25 * gWi);
  // the base of every blade sits in its own shade (less so for low, open leaves)
  c *= mix(mix(mix(0.35, 0.7, flat_), 0.8, min(uLayer, 1.0)) * (kind == 5.0 ? 1.4 : 1.0), 1.0, smoothstep(0.0, 0.6, t));
  // the light falls off down into the stand: a short blade stands wholly in the shade of the tall ones, and what shows
  // between the tips is dark. (Every blade bright to its foot made a rice field one flat sheet of lime)
  if (kind == 4.0 || kind == 7.0 || kind == 9.0 || kind == 0.0 || kind == 8.0) {
    float deep = smoothstep(0.06, 0.46, position.y);
    c *= mix(1.0, mix(0.4, 1.12, deep), (kind == 4.0 || kind == 7.0 ? 1.0 : 0.6) * (1.0 - 0.6 * min(uLayer, 1.0)));
  }
  // snow caught on what pokes through it
  c = mix(c, vec3(0.78, 0.81, 0.86), uSnow * gWi * smoothstep(0.25, 0.9, t) * 0.6);
  vGCol = c;
}
`;

const FRAG_HEAD = /* glsl */ `
varying vec4 vGr;
varying vec3 vGCol;
varying vec2 vHuv;
vec2 gFl = vec2(0.0); float gFlK = 0.0;
`;

const _v2 = new THREE.Vector2();

function clumpTarget(N, type) {
  return new THREE.WebGLRenderTarget(N * 2, N, {
    type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: false, generateMipmaps: false,
  });
}

// a sheaf (稻把) stood on its butt to dry on the stubble: a bundle of straws splayed at the cut foot, bound tight at the
// waist, the ears above the band fanned out and nodding over it. Built of straw ribbons round a thin core, so the
// outline is fibrous at any distance the camera reaches. aSt = (along the straw 0..1, across it -1..1, straw random,
// part: 0 core, 1 straw)
function sheafGeometry() {
  const pos = [], st = [], idx = [];
  const R = rngf(77);
  const N = 14, SEG = 9;
  const P = new THREE.Vector3(), T = new THREE.Vector3(), W = new THREE.Vector3();
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2 + (R() - 0.5) * 0.35, ca = Math.cos(a), sa = Math.sin(a);
    const rb = 0.16 + 0.07 * R(), tip = 0.15 + 0.05 * R(), ty = 0.55 + 0.08 * R(), hy = 0.73 + 0.05 * R();
    // up from the band, then the heavy ears bend over and hang
    const ring = [[rb, 0], [0.1, 0.24], [0.045, 0.49], [0.055, 0.58], [0.085, hy], [0.13, hy - 0.04], [tip, ty]];
    const curve = new THREE.CatmullRomCurve3(ring.map(([r, y]) => new THREE.Vector3(r * ca, y, r * sa)), false, 'centripetal');
    const sr = R();
    W.set(-sa, 0, ca);
    const base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      curve.getPoint(t, P);
      const w = t < 0.38 ? THREE.MathUtils.lerp(0.055, 0.03, t / 0.38) : t < 0.62 ? THREE.MathUtils.lerp(0.03, 0.045, (t - 0.38) / 0.24) : THREE.MathUtils.lerp(0.045, 0.012, (t - 0.62) / 0.38);
      for (const side of [-1, 1]) {
        pos.push(P.x + W.x * w * side, P.y, P.z + W.z * w * side);
        st.push(t, side, sr, 1);
      }
    }
    for (let i = 0; i < SEG; i++) {
      const v = base + i * 2;
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }
  // the core the straws are bundled round, so the sheaf has body and shades itself
  const core = new THREE.LatheGeometry([[0, 0.01], [0.15, 0.01], [0.08, 0.24], [0.04, 0.49], [0.05, 0.57], [0.08, 0.68], [0, 0.74]].map(([r, y]) => new THREE.Vector2(r, y)), 9);
  const cp = core.attributes.position, base = pos.length / 3;
  for (let i = 0; i < cp.count; i++) { pos.push(cp.getX(i), cp.getY(i), cp.getZ(i)); st.push(cp.getY(i) / 0.74, 0, 0.5, 0); }
  const ci = core.index.array;
  for (let i = 0; i < ci.length; i++) idx.push(base + ci[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSt', new THREE.Float32BufferAttribute(st, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  // a straw is lit like the bundle it belongs to: its normal leans out from the sheaf's axis
  const n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < n.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), L = Math.hypot(x, z) || 1;
    const ox = x / L, oz = z / L, oy = y > 0.55 ? 0.6 : 0.15;
    const m = Math.hypot(ox, oy, oz);
    n.setXYZ(i, ox / m, oy / m, oz / m);
  }
  return g;
}
function sheafMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  patch(mat, {
    key: 'farm-sheaf',
    snow: 0.6,
    wet: 0.5,
    vertexHead: /* glsl */ `attribute vec4 aSt; varying vec4 vSt; varying vec3 vPL;`,
    fragHead: /* glsl */ `varying vec4 vSt; varying vec3 vPL;`,
    hooks: {
      vertex: /* glsl */ `vSt = aSt; vPL = position;`,
      map: /* glsl */ `
      {
        float t = vSt.x, sr = vSt.z, y = vPL.y;
        // straw: each a little different, a fine grain along it
        float grain = lrNoise(vec2(vSt.y * 3.0 + sr * 40.0, t * 30.0)) * 0.6 + lrNoise(vec2(vSt.y * 9.0 + sr * 17.0, t * 120.0)) * 0.4;
        vec3 c = mix(vec3(0.5, 0.39, 0.15), vec3(0.68, 0.55, 0.24), sr * 0.6 + grain * 0.4);
        // the ears, ripe and heavy, deeper gold with brown in it, beaded with grain
        float ear = smoothstep(0.5, 0.6, t) * vSt.w + smoothstep(0.6, 0.68, y) * (1.0 - vSt.w);
        float bead = lrNoise(vec2(vSt.y * 7.0 + sr * 13.0, t * 90.0));
        c = mix(c, mix(vec3(0.4, 0.27, 0.07), vec3(0.62, 0.45, 0.12), bead * 0.7 + sr * 0.3), ear);
        // the band: a twist of straw round the waist
        float band = 1.0 - smoothstep(0.018, 0.032, abs(y - 0.5));
        c = mix(c, vec3(0.3, 0.22, 0.08) * (0.8 + 0.4 * lrNoise(vec2(atan(vPL.z, vPL.x) * 6.0, y * 40.0))), band);
        // the cut foot: pale stalk ends, dark where the mud took them; the core and the inner faces in shade
        float foot = 1.0 - smoothstep(0.0, 0.05, y);
        c = mix(c, mix(vec3(0.62, 0.55, 0.36), vec3(0.2, 0.17, 0.1), step(0.6, lrNoise(vPL.xz * 90.0))), foot * vSt.w);
        c *= mix(0.55, 1.0, vSt.w) * mix(0.55, 1.0, smoothstep(0.0, 0.18, y));
        diffuseColor.rgb = c;
      }`,
      // a straw seen from behind is lit as the bundle is (its normal leans out of the sheaf), not as a flipped card
      normal: /* glsl */ `normal = normalize(vNormal);`,
    },
  });
  return mat;
}

export function createGrass(siteTex, maskTex, lite = false) {
  const group = new THREE.Group();
  group.name = 'grass';
  const layers = [
    // three rings: fine and dense at the feet, coarser further out, each leaving the middle to the one inside it
    { cell: 0.36, half: 76, blades: 22, segs: 3, heads: 6, seed: 11, hole: 0, w: 1, tiles: 4 }, // ±27 m
    { cell: 0.85, half: 72, blades: 14, segs: 2, heads: 6, seed: 23, hole: 23, w: 1.6, tiles: 4 }, // ±61 m
    { cell: 1.7, half: 72, blades: 9, segs: 2, heads: 6, seed: 37, hole: 52, w: 2.4, tiles: 3 }, // ±122 m
  ];
  const mats = [];
  let renderer = null;
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  layers.forEach((L, li) => {
    // phones: half the blades per clump, each a little wider, so the cover holds at a third of the triangles
    const g = lite ? clumpGeo(Math.ceil(L.blades * 0.45), 2, L.seed, L.heads, L.w * 1.5) : clumpGeo(L.blades, L.segs, L.seed, L.heads, L.w);
    const uniforms = {
      uCenter: { value: new THREE.Vector2() },
      uCellSize: { value: L.cell },
      uHalf: { value: L.half },
      uSiteR: { value: SITE },
      uLayer: { value: li },
      uHole: { value: L.hole },
      uPxK: { value: 0.001 },
      uBroad: { value: lite ? 1.5 : 1 },
      tSite: { value: siteTex },
      tMask: { value: maskTex },
      tClump: { value: null },
    };
    const N = L.half * 2;
    // float texels: the plot-local coordinates need centimetres across a 60 m plot
    const rt = clumpTarget(N, THREE.FloatType);
    uniforms.tClump.value = rt.texture;
    const clumpMat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...uniforms, ...fieldUniforms() },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: NOISE + UNIFORMS_GLSL + CLUMP_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const clumpScene = new THREE.Scene();
    const quad = new THREE.Mesh(quadGeo, clumpMat);
    quad.frustumCulled = false;
    clumpScene.add(quad);
    const makeMat = (heads) => {
      const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
      patch(mat, {
        key: (heads ? 'grassH' : 'grass') + li,
        snow: 0.7,
        wet: 0.4,
        wrap: 0.5,
        uniforms,
        vertexHead: VERT_HEAD,
        fragHead: FRAG_HEAD,
        // lanterns are all dark by day: skip their loop then (uLampOn is uniform, so the branch costs nothing)
        onShader: (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace(/lrLamps\(vLrWP, lrNW, ([0-9.]+)\)/, '(uLampOn > 0.01 ? lrLamps(vLrWP, lrNW, $1) : vec3(0.0))');
        },
        hooks: {
          beginNormal: PLACE + 'objectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), aHead.w >= 0.0 ? 0.25 : 0.45));',
          vertex: VERT,
          map: heads ? /* glsl */ `
          {
            vec3 c = vGCol;
            float kind = vGr.z;
            {
              // heads: rapeseed racemes, wheat ears, clover heads, wildflowers in a few colours, reed and weed plumes
              float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
              vec3 fl = kind == 2.0 ? mix(vec3(0.33, 0.27, 0.026), vec3(0.6, 0.5, 0.066), fract(vGr.y * 5.3)) * sp + vec3(0.3, 0.34, 0.1) * su + vec3(0.45, 0.38, 0.2) * au + vec3(0.14, 0.26, 0.06) * wi
                      : (kind == 1.0 ? mix(vec3(0.17, 0.125, 0.085), mix(vec3(0.36, 0.295, 0.215), vec3(0.6, 0.53, 0.44), vGr.y), au + wi)
                      : kind == 7.0 ? mix(vec3(0.17, 0.245, 0.065), vec3(0.6, 0.5, 0.22), su + au)
                      : kind == 4.0 ? mix(vec3(0.4, 0.27, 0.075), vec3(0.58, 0.42, 0.14), fract(vGr.y * 5.3))
                      : kind == 6.0 ? vec3(0.85, 0.84, 0.8)
                      : kind == 10.0 ? mix(vec3(0.55, 0.16, 0.42), vec3(0.72, 0.36, 0.6), vGr.y)
                      : kind == 3.0 ? mix(mix(vec3(0.85, 0.82, 0.9), vec3(0.62, 0.4, 0.78), step(0.5, fract(vGr.y * 7.0))), vec3(0.95, 0.75, 0.2), step(0.75, fract(vGr.y * 13.0))) * (sp + su) + vec3(0.6, 0.55, 0.4) * (au + wi)
                      : mix(vec3(0.26, 0.24, 0.14), vec3(0.46, 0.39, 0.24), au + wi + su * 0.5) * (0.8 + 0.4 * vGr.y));
              c = fl;
              vec2 q = vHuv - vec2(0.5, 0.45);
              float cov;
              if (kind == 2.0) {
                // a raceme: four-petalled florets open round its lower part, closed green buds at the tip, each floret
                // its own shade and lit as the small rounded thing it is (its normal leans out from its centre)
                // (an open dome on a bare stalk, ragged at its edge, with gaps the field's green shows through: closed up and
                // cut to a cone, a field of them was a field of yellow candles)
                float hy = vHuv.y, whole = smoothstep(0.35, 0.8, fwidth(hy) * 6.0);
                vec2 g = vHuv * vec2(5.0, 6.0) + vec2(0.5 * mod(floor(hy * 6.0), 2.0), 0.0);
                vec2 gf = fract(g) - 0.5;
                float h = fract(sin(dot(floor(g), vec2(12.9898, 78.233)) + vGr.y * 31.0) * 43758.55);
                vec2 d = gf + (vec2(h, fract(h * 7.3)) - 0.5) * 0.36;
                float r = length(d), a = atan(d.y, d.x) + h * 6.283;
                float open = smoothstep(0.95, 0.84, hy);
                float petal = smoothstep(0.04, -0.03, r - 0.47 * (0.68 + 0.32 * cos(4.0 * a)));
                float bud = smoothstep(0.18, 0.1, r);
                float wide = 0.47 * smoothstep(-0.02, 0.6, hy) * sqrt(smoothstep(1.03, 0.7, hy)) * (0.72 + 0.4 * fract(sin(floor(g.y) * 41.3 + step(0.0, q.x) * 17.0 + vGr.y * 53.0) * 43758.55));
                float cone = smoothstep(0.03, -0.03, abs(q.x) - wide);
                float thin = step(0.1 + 0.42 * smoothstep(0.75, 0.1, hy), h);
                // (farther off, tufts of florets with gaps between them, never a flat disc)
                float tuft = lrNoise(vHuv * vec2(4.6, 5.2) + vGr.y * 23.0);
                cov = mix(mix(bud, petal, open) * cone * thin, cone * smoothstep(0.22, 0.5, tuft * 0.75 + 0.3 * hy), whole);
                c *= mix(0.6 + 0.62 * h, 0.62 + 0.5 * tuft, whole);
                c = mix(c * vec3(0.86, 0.66, 0.2), c, max(whole, smoothstep(0.05, 0.13, r) * open + (1.0 - open)));
                // the tight buds above are yellow-green, not leaf green
                c = mix(c, c * vec3(0.62, 0.78, 0.22), (1.0 - open) * sp);
                // the florets low on the cluster sit in the shade of those above, in the green of the stalks
                float low = 1.0 - smoothstep(0.05, 0.62, hy);
                c = mix(c, vec3(0.2, 0.235, 0.045) * (0.7 + 0.5 * h), low * 0.75);
                // (a field opens unevenly: drifts still green in bud beside drifts full out)
                float drift = lrNoise(vLrWP.xz * 0.42) * 0.6 + lrNoise(vLrWP.xz * 1.7 + 5.0) * 0.4;
                c = mix(c * vec3(0.72, 0.82, 0.8), c * 1.06, smoothstep(0.25, 0.65, drift));
                float stalk = smoothstep(0.035, 0.02, abs(q.x)) * step(hy, 0.7) * (1.0 - whole);
                if (stalk > cov) { c = vec3(0.13, 0.19, 0.04); cov = stalk; }
                gFl = d / 0.44;
                gFlK = 1.0;
              } else if (kind == 1.0) {
                // a plume: a stalk with fine strands swept up and out of it, thinning to a point; from afar, their mean
                float x = q.x * 2.0, y = vHuv.y, w = 0.5 * smoothstep(-0.05, 0.3, y) * smoothstep(1.04, 0.35, y);
                float st = lrNoise(vec2((abs(x) - y * 0.55) * 22.0 + 7.0 * step(0.0, x), y * 4.6) + vGr.y * 19.0), whole = smoothstep(0.05, 0.16, fwidth(vHuv.x));
                float edge = abs(x) / max(w, 0.02);
                cov = max(smoothstep(0.3, 0.6, mix(st, 0.62, whole * 0.75) + 0.42 * (0.75 - edge)), smoothstep(0.07, 0.04, abs(x)) * step(y, 0.96));
                c *= mix(0.6, 1.1, y) * (0.62 + 0.75 * mix(st, 0.5, whole)) * (1.0 - 0.25 * smoothstep(0.3, 0.0, edge));
              } else if (kind == 8.0 || kind == 0.0) {
                float n = lrNoise(vHuv * vec2(9.0, 4.0) + vGr.y * 9.0);
                cov = smoothstep(0.5, 0.2, length(q * vec2(2.2, 1.0))) * smoothstep(0.3, 0.6, n + 0.2);
              } else if (kind == 4.0) {
                // a panicle: grains strung close on a stalk, wider where it hangs heaviest
                vec2 g = vHuv * vec2(4.0, 15.0) + vec2(0.5 * floor(mod(vHuv.y * 15.0, 2.0)), 0.0), f = fract(g) - 0.5;
                float w = 0.42 * smoothstep(1.0, 0.72, vHuv.y) * smoothstep(-0.12, 0.3, vHuv.y);
                // a grain smaller than a pixel or so is not drawn as one: the panicle closes up into a spike of its mean tone
                float whole = smoothstep(0.16, 0.4, fwidth(vHuv.y) * 15.0);
                float gc = smoothstep(0.5, 0.38, length(f * vec2(1.25, 0.95))) * step(0.12, fract(sin(dot(floor(g), vec2(39.3, 11.1)) + vGr.y * 17.0) * 43758.55));
                cov = smoothstep(w + 0.03, w - 0.03, abs(q.x)) * mix(gc, 1.0, whole);
                c *= mix((0.7 + 0.5 * fract(sin(dot(floor(g), vec2(12.9898, 78.233)) + vGr.y * 31.0) * 43758.55)) * (0.75 + 0.5 * smoothstep(0.3, -0.3, f.x)), 0.82, whole);
              } else if (kind == 7.0) {
                // an ear: a slim spike of spikelets
                float n = fract(vHuv.y * 7.0);
                cov = smoothstep(0.02, -0.02, abs(q.x) - 0.16 * (1.0 - abs(q.y) * 1.2) * (0.7 + 0.3 * n));
              } else {
                float a = atan(q.y, q.x), r = length(q);
                cov = smoothstep(0.02, -0.02, r - (kind == 6.0 || kind == 10.0 ? 0.32 : 0.3 + 0.14 * cos(5.0 * a)));
                if (kind != 6.0 && kind != 10.0) c = mix(c, vec3(0.9, 0.75, 0.2), smoothstep(0.1, 0.05, r));
                // milk vetch: a crown of narrow florets, near white at the heart and purple at the tips
                if (kind == 10.0) {
                  float whole = smoothstep(0.06, 0.16, fwidth(vHuv.y)), fr = mix(cos(9.0 * a), 0.0, whole);
                  cov *= smoothstep(-0.25, 0.1, fr + 1.4 - r * 4.2);
                  c = mix(mix(vec3(0.82, 0.68, 0.76), c, smoothstep(0.07, 0.24, r)), c * 1.1, whole) * (0.8 + 0.25 * fr);
                }
              }
              if (cov < 0.4) discard;
            }
            diffuseColor.rgb = c;
          }` : /* glsl */ `
          diffuseColor.rgb = vGCol;
          // a vegetable's leaf: the pale rib running up from a paler stalk, the blade lifting in quilts between its veins
          if (abs(vGr.z - 5.0) < 0.5) {
            float sx = abs(vHuv.x - 0.5) * 2.0, t = vGr.x;
            float rib = smoothstep(0.2 - 0.12 * t, 0.06 - 0.04 * t, sx) * (1.0 - 0.55 * t), stalk = smoothstep(0.42, 0.16, t);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.4, 0.2), max(rib * 0.55, stalk * 0.7));
            float vein = abs(fract(t * 5.0 + sx * 0.9) - 0.5);
            diffuseColor.rgb *= 0.86 + 0.3 * smoothstep(0.02, 0.3, vein) * (1.0 - stalk);
          } else if (abs(vGr.z - 10.0) < 0.5) {
            // milk vetch: pairs of round leaflets along the stalk, the shade of the mat between them
            vec2 lq = vec2(abs(vHuv.x - 0.5) * 2.0 - 0.52, (fract(vGr.x * 5.0) - 0.5) * 0.9);
            float lf = smoothstep(0.56, 0.4, length(lq)), fine = 1.0 - smoothstep(14.0, 34.0, distance(cameraPosition, vLrWP));
            diffuseColor.rgb *= mix(1.0, mix(0.28, 1.0 + 0.22 * lq.y, lf), fine) * mix(vec3(0.8, 0.84, 0.86), vec3(1.15, 1.1, 1.0), fract(vGr.y * 23.9));
          } else {
            // a blade is folded along its midrib: one half faces the light and the other turns from it. No two blades
            // in a stand are the same green, and the tips have weathered a little
            float near = 1.0 - smoothstep(10.0, 30.0, distance(cameraPosition, vLrWP));
            float fold = smoothstep(0.5 - 0.12, 0.5 + 0.12, vHuv.x) - 0.5, b = fract(vGr.y * 13.7);
            diffuseColor.rgb *= 1.0 + near * ((b < 0.5 ? fold : -fold) * 0.42 - 0.05);
            diffuseColor.rgb *= mix(vec3(0.72, 0.78, 0.8), vec3(1.2, 1.12, 1.0), fract(vGr.y * 23.9));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.26, 0.1), 0.4 * near * smoothstep(0.86, 1.0, vGr.x) * step(0.6, b) * (1.0 - uSeason.w));
          }`,
          normal: heads ? /* glsl */ `
          if (gFlK > 0.0) {
            vec3 vu = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
            normal = normalize(vec3(gFl * 0.85, 1.0 - 0.45 * min(dot(gFl, gFl), 1.0)) + vu * 0.3);
          }` : /* glsl */ `
          // a blade seen from behind is lit as the ground under it, not as a card turned away from the light
          normal = normalize(normal + normalize(vNormal) * 0.8 + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * 0.6);`,
          light: /* glsl */ `
          {
            // a blade is thin: the light on the ground it stands in reaches it through and round, so backlit, in fog
            // or against snow it never falls darker than that ground
            // (the sky's brightness, not its blue, or a sunny day tints every blade mint)
            reflectedLight.indirectDiffuse += diffuseColor.rgb * dot(uAmbUp, vec3(0.3, 0.59, 0.11)) * 0.3;
            reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * max(uSunDir.y, 0.0) * 0.08 * lrShadow;
            // light through the blades when the sun is behind them
            vec3 V = normalize(cameraPosition - vLrWP);
            float back = pow(max(dot(-V, uSunDir), 0.0), 3.0);
            reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * back * 0.35 * lrShadow * vGr.x;
            ${heads ? '// petals are thin: a flower in its neighbour\'s shade still glows with the sky through it\n          reflectedLight.indirectDiffuse += diffuseColor.rgb * (uAmbUp * 0.6 + uSunCol * 0.08);' : ''}
          }`,
        },
      });
      return mat;
    };
    // blades and heads draw apart: only the heads need discard, and a shader that can discard keeps the GPU from
    // skipping the fragments hidden behind it, so the blades (most of the coverage) stay free of it
    const split = g.userData.split;
    // metres per pixel at unit distance, for the target being drawn into (the pipeline renders at a varying scale)
    // every tile of the layer calls this as it is drawn: the work is done once per frame and target
    let pxFrame = -1, pxRt;
    const pxK = (r, scene, camera) => {
      const rt = r.getRenderTarget();
      if (r.info.render.frame === pxFrame && rt === pxRt) return;
      pxFrame = r.info.render.frame; pxRt = rt;
      const h = rt ? rt.height : r.getDrawingBufferSize(_v2).y;
      uniforms.uPxK.value = 2 / (camera.projectionMatrix.elements[5] * h);
    };
    // the clump pass needs the renderer, which only reaches objects as they are drawn
    const first = (r, scene, camera) => {
      pxK(r, scene, camera);
      if (renderer) return;
      renderer = r;
      // without float colour buffers, half floats: rows then wander a few centimetres, which nobody sees
      if (!r.extensions.has('EXT_color_buffer_float')) {
        for (const m of mats) {
          m.rt.dispose();
          m.rt = clumpTarget(m.L.half * 2, THREE.HalfFloatType);
          m.uniforms.tClump.value = m.rt.texture;
        }
      }
    };
    // the ring is drawn in tiles, so the ones out of view (behind the eye, off to the sides) are culled; each tile's
    // bounds follow the ring as it moves
    const T = L.tiles, tw = N / T;
    const blades = makeMat(false), heads = makeMat(true);
    const tiles = [];
    for (let tj = 0; tj < T; tj++)
      for (let ti = 0; ti < T; ti++) {
        const sphere = new THREE.Sphere(new THREE.Vector3(), Math.SQRT2 * tw * L.cell * 0.5 + 4);
        const geos = [];
        for (const head of [false, true]) {
          const tg = new THREE.InstancedBufferGeometry();
          for (const k in g.attributes) tg.setAttribute(k, g.attributes[k]);
          // the cells this tile draws (listRing)
          const live = new THREE.InstancedBufferAttribute(new Float32Array(tw * tw * 2), 2);
          live.setUsage(THREE.DynamicDrawUsage);
          tg.setAttribute('aCell', live);
          tg.setIndex(g.index);
          if (head) tg.setDrawRange(split, g.index.count - split);
          else tg.setDrawRange(0, split);
          tg.instanceCount = 0;
          tg.boundingSphere = sphere;
          const m = new THREE.Mesh(tg, head ? heads : blades);
          m.receiveShadow = true;
          m.castShadow = false;
          m.layers.set(LAYER_NOREFL);
          m.name = (head ? 'grassHeads' : 'grass') + li;
          // drawn after the town and trees, so the blades they hide are dropped by the depth test before shading;
          // the heads, which discard, after the blades
          m.renderOrder = head ? 801 : 800;
          m.onBeforeRender = first;
          group.add(m);
          geos.push({ tg, live });
        }
        tiles.push({ ti, tj, geos, sphere, mid: new THREE.Vector2(ti * tw + tw / 2 - L.half, tj * tw + tw / 2 - L.half) });
      }
    mats.push({ uniforms, L, rt, clumpScene, tiles, N, tw, li, at: [NaN, NaN], ver: -1, todo: 1, who: new Int32Array(N * N), what: new Uint8Array(N * N) });
  });
  // sheaves on the reaped part of the paddies the town farms, set out row by row as the reapers go up the strip
  const SHEAF_MAX = 1600;
  const sheaves = new THREE.InstancedMesh(sheafGeometry(), sheafMaterial(), SHEAF_MAX);
  sheaves.name = 'sheaves';
  sheaves.count = 0;
  sheaves.castShadow = true;
  sheaves.receiveShadow = true;
  sheaves.frustumCulled = false;
  sheaves.layers.set(LAYER_NOREFL);
  group.add(sheaves);
  const worked = [];
  let sheafSig = '', nLaid = 0;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _pt = { x: 0, z: 0 };
  const hsh = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
  const layoutSheaves = () => {
    let n = 0;
    for (const e of worked) {
      if (e.season !== 2 || e.done <= 0) continue;
      const P = e.P, front = e.done * (P.l + 1.2) - 0.6 - 1.4;
      const seed = P.hs * 1000 + P.w;
      for (let r = 0, v = 1.1; v < Math.min(front, P.l - 0.8) && n < SHEAF_MAX; r++, v += 2.4)
        for (let c = 0, u = 0.9; u < P.w - 0.9 && n < SHEAF_MAX; c++, u += 1.7) {
          const h1 = hsh(seed + r, c), h2 = hsh(c + seed, r + 7.1);
          // now and then one has fallen or was carried off already
          if (h1 < 0.08) continue;
          plotPoint(P, u + (h1 - 0.5) * 0.5, v + (h2 - 0.5) * 0.6, _pt);
          _p.set(_pt.x, heightAt(_pt.x, _pt.z) - 0.03, _pt.z);
          _e.set((h2 - 0.5) * 0.16, h1 * 6.283, (h1 - 0.5) * 0.16);
          _q.setFromEuler(_e);
          const k = 0.88 + 0.24 * h2;
          _s.set(k, k * (0.92 + 0.16 * h1), k);
          sheaves.setMatrixAt(n++, _m.compose(_p, _q, _s));
        }
    }
    nLaid = n;
    sheaves.instanceMatrix.needsUpdate = true;
  };
  // Most cells of a ring in town are lanes, roofs and water, and their blades would each run the vertex shader only to be
  // dropped. Where nothing can stand is known here too, from the same site and ground maps the clump pass reads: such
  // cells are left out of what is drawn. In doubt a cell stays in; the clump pass has the last word. (Reading that pass
  // back instead held the GPU up for five frames each time.) A cell is judged once as the ring comes over it, a few
  // hundred a frame, and stays in until it has been.
  const SD = siteTex.image.data, SN = siteTex.image.width, MD = maskTex.image.data, MN = maskTex.image.width;
  const tap = (D, n, x, z, c) => {
    const u = Math.min(n - 1.001, Math.max(0, ((x + SITE) / (2 * SITE)) * n - 0.5)), v = Math.min(n - 1.001, Math.max(0, ((z + SITE) / (2 * SITE)) * n - 0.5));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, o = (j * n + i) * 4 + c, q = o + n * 4;
    return (D[o] * (1 - a) + D[o + 4] * a) * (1 - b) + (D[q] * (1 - a) + D[q + 4] * a) * b;
  };
  const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // bit 1: blades may stand here, bit 2: with a head
  const judge = (gx, gz, cell, L) => {
    const x = (gx + hash12(gx + 0.37 * L, gz + 0.37 * L)) * cell, z = (gz + hash12(gx + 17.1 + L, gz + 17.1 + L)) * cell;
    if (Math.max(Math.abs(x), Math.abs(z)) > SITE - 1.99) return 0;
    const sg = tap(SD, SN, x, z, 1);
    if (sg > 0.605 || tap(SD, SN, x, z, 0) < 0.095) return 0;
    const mg = tap(MD, MN, x, z, 1) / 255, mr = tap(MD, MN, x, z, 0) / 255;
    if (mg > 0.71 && sg < 0.03) return 0;
    if (mr > 0.81 && hash12(gx * 0.73 + 31 + L, gz * 0.73 + 31 + L) > 0.205) return 0;
    const field = tap(SD, SN, x, z, 3) * (1 - sst(0.2, 0.6, mg)), shore = tap(SD, SN, x, z, 2);
    if (field > 0.27 || shore > 0.34) return 3;
    // the meadow, as the clump pass thins it and lets it go to seed
    const nB = vnoise(x * 0.21 + 3, z * 0.21 + 3), rnd = hash12(gx * 1.37 + 5 + L, gz * 1.37 + 5 + L);
    const garden = field < 0.33 && sg < 0.08 && mg < 0.2 && mr < 0.5 && shore < 0.3;
    if (!garden) {
      const thin = sst(0.6, 0.78, vnoise(x * 0.13 + 21, z * 0.13 + 21) * 0.8 + nB * 0.2), worn = (tap(MD, MN, x, z, 3) / 255) ** 2, track = sst(0.3, 0.6, tap(MD, MN, x, z, 2) / 255 + (nB - 0.5) * 0.3);
      if (hash12(gx * 2.3 + 11 + L, gz * 2.3 + 11 + L) < thin * 0.6 + worn * 0.3 + track - 0.02) return 0;
    }
    const margin = sst(0.03, 0.25, sg) + sst(0.03, 0.2, mg);
    if (margin > 0.28 || rnd > 0.9) return 3;
    const clover = sst(0.58, 0.7, vnoise(x * 0.33 + 4.1, z * 0.33 + 4.1) * 0.7 + vnoise(x * 1.4, z * 1.4) * 0.3);
    if (clover > 0.48 && rnd < 0.51) return 3;
    const dry = sst(0.6, 0.74, vnoise(x * 0.045 + 3, z * 0.045 + 3) * 0.7 + nB * 0.3);
    return rnd < 0.1 + 0.6 * dry ? 3 : 1;
  };
  // ring by ring: what each cell came to, kept by its place in the town so that a step of the ring judges one row
  const BUDGET = 1500;
  const listRing = (m, bx, bz) => {
    const { N, tw, li, L } = m, half = N / 2, ver = maskTex.version;
    const moved = m.at[0] !== bx || m.at[1] !== bz;
    if (ver !== m.ver) { m.ver = ver; m.who.fill(-1); m.todo = 1; }
    if (!moved && !m.todo) return;
    m.at[0] = bx; m.at[1] = bz;
    let left = BUDGET, todo = 0;
    const hole = L.hole ? (L.hole * 0.55) / L.cell - 2 : 0;
    for (const t of m.tiles) {
      const A = t.geos[0].live.array, H = t.geos[1].live.array;
      let a = 0, h = 0;
      for (let j = 0; j < tw; j++) {
        const cy = t.tj * tw + j - half, gz = cy + bz, row = (((gz % N) + N) % N) * N;
        for (let i = 0; i < tw; i++) {
          const cx = t.ti * tw + i - half;
          if (cx > -hole && cx < hole && cy > -hole && cy < hole) continue; // the ring inside this one covers it
          const gx = cx + bx, k = row + (((gx % N) + N) % N), id = (gz + 4096) * 8192 + gx + 4096;
          let w = 3;
          if (m.who[k] === id) w = m.what[k];
          else if (left > 0) { left--; m.who[k] = id; w = m.what[k] = judge(gx, gz, L.cell, li); } else todo = 1;
          if (w & 1) { A[a++] = cx; A[a++] = cy; }
          if (w & 2) { H[h++] = cx; H[h++] = cy; }
        }
      }
      for (let e = 0; e < 2; e++) { const g = t.geos[e], c = e ? h : a; g.tg.instanceCount = c / 2; g.live.clearUpdateRanges(); g.live.addUpdateRange(0, Math.max(c, 2)); g.live.needsUpdate = true; }
    }
    m.todo = todo;
  };
  group.userData.live = mats;
  group.userData.update = (center) => {
    syncWork(center.x, center.z, worked);
    {
      let sig = '' + farmState.version;
      for (const e of worked) if (e.season === 2) sig += '|' + e.P.id + ':' + Math.floor(e.done * 60);
      if (sig !== sheafSig) { sheafSig = sig; layoutSheaves(); }
      // hidden by count, never by visibility, so the prewarm compiles it
      sheaves.count = U.uSeason.value.z > 0.5 ? nLaid : 0;
    }
    for (const m of mats) {
      m.uniforms.uCenter.value.set(center.x, center.z);
      const c = m.L.cell, bx = Math.floor(center.x / c), bz = Math.floor(center.z / c);
      // the ground the grass grows on lies between the canal beds and the hills' foot
      for (const t of m.tiles) t.sphere.center.set((bx + t.mid.x) * c, 1.5, (bz + t.mid.y) * c);
      listRing(m, bx, bz);
    }
    if (!renderer || !group.visible) return;
    const prev = renderer.getRenderTarget();
    const autoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;
    for (const m of mats) {
      renderer.setRenderTarget(m.rt);
      renderer.render(m.clumpScene, quadCam);
    }
    renderer.setRenderTarget(prev);
    renderer.info.autoReset = autoReset;
  };
  return group;
}
