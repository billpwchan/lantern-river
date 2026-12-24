// Portraits of each piece for the builder's shelf: the building itself, from the same kit, seen from the canal at the
// height of a boat, standing on the river with its reflection under it. Two lights: a clear late afternoon, and the
// blue hour with its lanterns and windows lit. The reflection is a second render from under the water, so the arches
// and eaves read as they would in the canal, then darkened, broken into ripples and faded.
// Painted ahead of time by tools/pictures/shelf.mjs; the game itself only shows the files.
import * as THREE from 'three';
import { createKit } from '../town/kit.js';
import { BU } from '../town/kit/state.js';
import { U } from '../engine/uniforms.js';

function aces(x) {
  const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return Math.min(1, Math.max(0, (x * (a * x + b)) / (x * (c * x + d) + e)));
}
const toSrgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

const LIGHTS = {
  day: { key: [0xffe6c4, 3.2], dir: [-0.6, 0.55, 0.75], sky: [0xd6e2ee, 0x6e6658, 1.7], exp: 0.95, water: [0.36, 0.42, 0.44], lampOn: 0, night: 0 },
  night: { key: [0x8fa6d6, 0.9], dir: [0.5, 0.7, 0.4], sky: [0x3a4a72, 0x14141c, 1.0], exp: 1.35, water: [0.05, 0.07, 0.12], lampOn: 1, night: 1 },
};

// One studio for all the portraits: made once, its programs compiled off the main thread, each picture drawn within one
// task (the shared uniforms are the town's again before the next frame) and read back without waiting for the GPU.
export function createThumbStudio(renderer, tex, { w = 240, h = 160, rh = 72 } = {}) {
  const kit = createKit(tex);
  const scene = new THREE.Scene();
  // the close-up doubles follow the town's eye, not this camera
  for (const p of Object.values(kit.pools)) p.near?.removeFromParent();
  scene.add(kit.group);
  // far from the town, so no lamp of the town reaches the portrait
  kit.group.position.set(4000, 0, 4000);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(sun, sun.target);
  sun.target.position.set(4000, 0, 4000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  scene.add(hemi);
  const cam = new THREE.PerspectiveCamera(22, w / h, 0.1, 800);
  cam.layers.enableAll();
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, samples: 4 });
  const buf = new Float32Array(w * h * 4);
  const box = new THREE.Box3(), sph = new THREE.Sphere(), _p = new THREE.Vector3();
  // the shared uniforms the materials read, set for each light and put back after
  const keys = ['uSunCol', 'uTrueSun', 'uSunDir', 'uNight', 'uLampOn', 'uAmbUp', 'uAmbDown', 'uMist', 'uFogParams', 'uSnow', 'uWet', 'uRain', 'uFlash', 'uWakeP'];
  const setU = (k, v) => { if (U[k].value?.copy) U[k].value.copy(v); else U[k].value = v; };

  const develop = (exposure) => {
    const img = new ImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4;
        const a = Math.min(1, buf[i + 3]);
        for (let k = 0; k < 3; k++) img.data[o + k] = Math.round(toSrgb(aces((buf[i + k] / Math.max(a, 1e-4)) * exposure)) * 255);
        img.data[o + 3] = Math.round(a * 255);
      }
    return img;
  };

  let compiled = null;
  async function draw(it) {
    const out = {};
    for (const p of Object.values(kit.pools)) { p.mesh.count = 0; p.count = 0; if (p.far) p.far.count = 0; }
    const L = it.parts;
    box.makeEmpty();
    const e = new THREE.Vector3();
    for (const p of L.parts) {
      if (p.mode === 5) continue; // scaffolding is not part of the finished building
      kit.pools[p.pool].add(p.m, [-1e6, 0.01, 0, 4], p.v);
      // the part's own extent: half of each scaled axis of its unit box
      const m = p.m.elements;
      e.set(Math.abs(m[0]) + Math.abs(m[4]) + Math.abs(m[8]), Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]), Math.abs(m[2]) + Math.abs(m[6]) + Math.abs(m[10])).multiplyScalar(0.5);
      _p.setFromMatrixPosition(p.m);
      box.expandByPoint(_p.clone().sub(e)); box.expandByPoint(_p.clone().add(e));
    }
    kit.commit();
    if (it.base != null) box.min.y = Math.max(box.min.y, it.base);
    box.getBoundingSphere(sph);
    const c = sph.center.clone().add(kit.group.position);
    // from the canal, a little above a boat, three-quarters on
    const dir = new THREE.Vector3(...(it.view ?? [0.8, 0.2, 1])).normalize();
    const dist = sph.radius / Math.sin(THREE.MathUtils.degToRad(11));
    compiled ??= (() => {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      const q = renderer.compileAsync(scene, cam);
      renderer.setRenderTarget(prev);
      return q;
    })();
    await compiled;
    for (const [mode, Lt] of Object.entries(LIGHTS)) {
      const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearAlpha(), prevLod = BU.uTileLod.value;
      const saved = Object.fromEntries(keys.map((k) => [k, U[k].value?.clone ? U[k].value.clone() : U[k].value]));
      BU.uTileLod.value = 1e6;
      sun.color.setHex(Lt.key[0]); sun.intensity = Lt.key[1];
      sun.position.copy(sun.target.position).add(new THREE.Vector3(...Lt.dir).multiplyScalar(100));
      hemi.color.setHex(Lt.sky[0]); hemi.groundColor.setHex(Lt.sky[1]); hemi.intensity = Lt.sky[2];
      const kd = new THREE.Vector3(...Lt.dir).normalize();
      setU('uTrueSun', kd); setU('uSunDir', kd);
      setU('uSunCol', new THREE.Vector3(...new THREE.Color(Lt.key[0]).toArray()).multiplyScalar(Lt.key[1]));
      setU('uNight', Lt.night); setU('uLampOn', Lt.lampOn);
      setU('uAmbUp', new THREE.Vector3(...new THREE.Color(Lt.sky[0]).toArray()).multiplyScalar(Lt.sky[2] * 0.3));
      setU('uAmbDown', new THREE.Vector3(...new THREE.Color(Lt.sky[1]).toArray()).multiplyScalar(Lt.sky[2] * 0.3));
      setU('uMist', 0); setU('uFogParams', new THREE.Vector4(0, 0, 0.03, 0)); setU('uSnow', 0); setU('uWet', 0); setU('uRain', 0); setU('uFlash', 0);
      U.uWakeP.value.w = 1e12; // every lamp of the portrait burns, whatever is still dark in the town
      // frame the box: fit it to the picture, then slide the view so its lowest point sits on the bottom edge, which is
      // the water line the reflection hangs from
      const corners = [];
      for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).add(kit.group.position));
      let d = dist, yLo = 0;
      for (let pass = 0; pass < 3; pass++) {
        cam.clearViewOffset();
        cam.position.copy(c).addScaledVector(dir, d);
        cam.lookAt(c);
        cam.updateMatrixWorld();
        cam.updateProjectionMatrix();
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const q of corners) { const v = q.clone().project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
        const sc = Math.max((y1 - y0) / (2 * 0.9), (x1 - x0) / (2 * 0.92)) * (it.zoom ?? 1);
        yLo = y0;
        if (pass < 2) d *= sc;
      }
      const offTop = -(0.985 * h - ((1 - yLo) / 2) * h);
      cam.setViewOffset(w, h, 0, offTop, w, h);
      cam.updateProjectionMatrix();
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, cam);
      const read = renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h, buf);
      for (const k of keys) setU(k, saved[k]);
      renderer.setRenderTarget(prevTarget);
      renderer.setClearAlpha(prevClear);
      BU.uTileLod.value = prevLod;
      await read;
      // at this size the picture itself, flipped about its base, reads as the reflection
      out[mode] = { art: withReflection(develop(Lt.exp), w, h, rh, Lt, mode) };
    }
    return { [it.id]: out };
  }
  return { draw };
}

function toUrl(img, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d').putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}

// the picture standing in still water: each column mirrored about its own lowest pixel (where that column meets the
// water, so a three-quarter view's V-shaped base reflects as a box would), squashed a little, shifted row by row by
// the ripples, tinted toward the water and fading with depth. Returns one image w × (h + rh).
function withReflection(img, w, h, rh, Lt, mode) {
  const H = h + rh, src = img.data;
  const out = new ImageData(w, H);
  const d = out.data;
  d.set(src);
  const water = Lt.water.map((v) => Math.pow(v, 1 / 2.2) * 255);
  const tint = mode === 'night' ? 0.34 : 0.42;
  const base = new Int32Array(w).fill(-1);
  for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (src[(y * w + x) * 4 + 3] > 128) { base[x] = y; break; }
  // a short gap in the contour (between two buildings, under a bridge arch) takes its neighbours' line
  for (let x = 1; x < w - 1; x++) if (base[x] < 0 && base[x - 1] >= 0 && base[x + 1] >= 0) base[x] = Math.max(base[x - 1], base[x + 1]);
  const lo = Math.max(...base);
  for (let yd = 0; yd < H; yd++) {
    const k0 = yd - lo;
    const amp = 0.3 + Math.max(k0, 0) * 0.07;
    const dx = Math.round(Math.sin(yd * 0.9 + 1.3) * amp + Math.sin(yd * 0.37) * amp * 0.6);
    for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, x + dx));
      const b = base[sx];
      if (b < 0 || yd <= b) continue;
      const k = yd - b;
      const ys = b - Math.floor(k * 0.92);
      if (ys < 0) continue;
      const di = (yd * w + x) * 4;
      if (d[di + 3] > 0) continue;
      const si = (ys * w + sx) * 4;
      const a = src[si + 3];
      if (!a) continue;
      // fades over rh below the lowest point of the base line; the ripples cut thin lines across it
      const fade = Math.max(0, 1 - (yd - lo + (lo - b) * 0.5) / rh);
      const line = (yd - lo) % (3 + Math.floor(Math.max(yd - lo, 0) / 14)) === 0 ? 0.6 : 1;
      const f = fade * fade * 0.85 * line;
      d[di] = src[si] * (1 - tint) + water[0] * tint;
      d[di + 1] = src[si + 1] * (1 - tint) + water[1] * tint;
      d[di + 2] = src[si + 2] * (1 - tint) + water[2] * tint;
      d[di + 3] = a * f;
    }
  }
  return toUrl(out, w, H);
}
