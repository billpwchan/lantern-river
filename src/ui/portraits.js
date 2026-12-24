// Portraits of the townspeople for the slips they speak on: the person's own body from the town (life's mesh, so the
// same clothes, hat and hair as the one walking the lane), sat for once in the shelf's studio light, then painted over
// the way the objects of the interface are: the colours gathered into brush dabs, a fine ink line where the figure
// ends, the shoulders fading into the paper. Each person is painted once and kept.
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';

const N = 440, OUT = 260;
const hashId = (id) => { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 99991) / 99991; };
// life's own choice of figure for someone it has no body for yet (a family still waiting on the landing)
const roleOf = (q, h) => (q.stage === 'child' ? 16 : q.stage === 'elder' ? (q.sex === 'f' ? 17 : 4) : q.sex === 'f' ? 2 : 0);

const toSrgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
const film = (x) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));

// Kuwahara's filter: each pixel takes the mean of the quietest of the four squares that meet in it, which flattens
// shading into dabs and keeps edges
function paint(src, w, h, r) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (src[o + 3] < 0.02) continue;
    let bv = Infinity;
    for (let q = 0; q < 4; q++) {
      const x0 = q & 1 ? x : x - r, y0 = q & 2 ? y : y - r;
      let a = 0, b = 0, c = 0, l2 = 0, l1 = 0, n = 0;
      for (let j = y0; j <= y0 + r; j++) {
        if (j < 0 || j >= h) continue;
        for (let i = x0; i <= x0 + r; i++) {
          if (i < 0 || i >= w) continue;
          const k = (j * w + i) * 4;
          if (src[k + 3] < 0.5) continue;
          const R = src[k], G = src[k + 1], B = src[k + 2], L = R * 0.3 + G * 0.59 + B * 0.11;
          a += R; b += G; c += B; l1 += L; l2 += L * L; n++;
        }
      }
      if (!n) continue;
      const v = l2 / n - (l1 / n) ** 2 + (n < 4 ? 1 : 0);
      if (v < bv) { bv = v; out[o] = a / n; out[o + 1] = b / n; out[o + 2] = c / n; }
    }
    if (bv === Infinity) { out[o] = src[o]; out[o + 1] = src[o + 1]; out[o + 2] = src[o + 2]; }
    out[o + 3] = src[o + 3];
  }
  return out;
}

export function createPortraits({ renderer, life }) {
  const kept = new Map(); // key -> Promise of a data URL
  let studio = null, line = Promise.resolve();

  function build() {
    const body = life?.group?.getObjectByName?.('people');
    if (!body || !renderer) return null;
    // the town's figure with attributes of its own, so the crowd's are not touched
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(body.geometry.attributes)) if (k !== 'aLife' && k !== 'aPose') g.setAttribute(k, a);
    g.setIndex(body.geometry.index);
    const a = new THREE.InstancedBufferAttribute(new Float32Array(4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(4), 4);
    g.setAttribute('aLife', a); g.setAttribute('aPose', b);
    const m = new THREE.InstancedMesh(g, body.material, 1);
    m.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(m);
    const sun = new THREE.DirectionalLight(0xffe9cc, 3.1);
    // far from the town, so none of its lamps reach the sitter
    const at = new THREE.Vector3(4000, 0, 4100);
    sun.position.copy(at).add(new THREE.Vector3(-42, 58, 62));
    sun.target.position.copy(at);
    scene.add(sun, sun.target, new THREE.HemisphereLight(0xdde6ee, 0x8a7864, 1.9));
    const cam = new THREE.PerspectiveCamera(17, 1, 0.1, 60);
    cam.layers.enableAll();
    return { m, a, b, scene, cam, at, rt: new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, samples: 4 }), buf: new Float32Array(N * N * 4) };
  }

  const KEYS = { uNight: 0, uLampOn: 0, uMist: 0, uSnow: 0, uWet: 0, uRain: 0, uFlash: 0 };
  async function sit(who) {
    studio ??= build();
    if (!studio) return null;
    const { m, a, b, scene, cam, at, rt, buf } = studio;
    const w = life.debug?.walkers?.find?.((q) => q.pid === who.pid);
    const seed = w?.seed ?? hashId(String(who.pid ?? who.zh ?? 'x')), role = w ? w.role : roleOf(who, seed);
    const child = role === 16, k = child ? 0.62 : 1;
    m.setMatrixAt(0, new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), seed < 0.5 ? 0.42 : -0.42), new THREE.Vector3(k, k, k)));
    m.instanceMatrix.needsUpdate = true;
    a.setXYZW(0, 0, 0, seed, role); a.needsUpdate = true;
    b.setXYZW(0, 0.6, 0, 0, 0); b.needsUpdate = true;
    const y = at.y + (child ? 1.36 : role === 17 || role === 4 ? 1.4 : 1.47) * k;
    cam.position.set(at.x, y + 0.02, at.z + (child ? 2.5 * k + 0.3 : 2.35));
    cam.lookAt(at.x, y, at.z);
    cam.updateMatrixWorld();
    await renderer.compileAsync(scene, cam);
    // a moment when this one stands at ease: people scratch, fold their arms and look about by the clock (life.js)
    KEYS.uTime = 14 * (1.9 - ((seed * 5.3) % 1));
    // the town's shared uniforms, borrowed for the one draw
    const saved = {};
    for (const n of Object.keys(KEYS)) if (U[n]) { saved[n] = U[n].value; U[n].value = KEYS[n]; }
    const fade = U.uNearFade.value.w, fog = U.uFogParams?.value.clone?.();
    U.uNearFade.value.w = 0;
    fog && U.uFogParams.value.set(0, 0, 0.03, 0);
    const keep = {};
    for (const [n, v] of [['uAmbUp', [0.42, 0.45, 0.48]], ['uAmbDown', [0.3, 0.26, 0.22]], ['uSunCol', [3.1, 2.75, 2.3]], ['uSunDir', [-0.44, 0.61, 0.66]], ['uTrueSun', [-0.44, 0.61, 0.66]]]) if (U[n]?.value?.set) { keep[n] = U[n].value.clone(); U[n].value.set(...v); }
    const target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);
    const read = renderer.readRenderTargetPixelsAsync(rt, 0, 0, N, N, buf);
    renderer.setRenderTarget(target);
    renderer.setClearAlpha(alpha);
    for (const n in saved) U[n].value = saved[n];
    for (const n in keep) U[n].value.copy(keep[n]);
    U.uNearFade.value.w = fade;
    fog && U.uFogParams.value.copy(fog);
    await read;
    return develop(buf);
  }

  // (a tenth of a second of work, a few times in a session, behind a slip that is only just coming in)
  function develop(buf) {
    const src = new Float32Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = ((N - 1 - y) * N + x) * 4, o = (y * N + x) * 4, al = Math.min(1, buf[i + 3]);
      for (let c = 0; c < 3; c++) src[o + c] = toSrgb(film((buf[i + c] / Math.max(al, 1e-3)) * 0.92));
      src[o + 3] = al;
    }
    const p = paint(paint(src, N, N, 5), N, N, 2);
    const img = new ImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      let al = p[o + 3];
      // the ink line: where the figure ends, and where one dab meets a much darker one
      let e = 0;
      if (al > 0.02 && x > 1 && y > 1 && x < N - 2 && y < N - 2) {
        const at = (i, j) => { const q = ((y + j) * N + x + i) * 4; return p[q + 3] < 0.3 ? 1.6 : p[q] * 0.3 + p[q + 1] * 0.59 + p[q + 2] * 0.11; };
        e = Math.min(1, Math.max(0, Math.hypot(at(2, 0) - at(-2, 0), at(0, 2) - at(0, -2)) - 0.16) * 1.5);
      }
      const ink = [0.16, 0.12, 0.1], g = 1 + (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1) * 0.045;
      for (let c = 0; c < 3; c++) d[o + c] = Math.round(255 * Math.min(1, (p[o + c] * (1 - e * 0.72) + ink[c] * e * 0.72) * g));
      d[o + 3] = Math.round(255 * al);
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    cv.getContext('2d').putImageData(img, 0, 0);
    // framed close on the head and shoulders, with room for a hat where there is one
    const row = (y) => { let a = N, b = -1; for (let x = 0; x < N; x++) if (src[(y * N + x) * 4 + 3] > 0.4) { if (x < a) a = x; b = x; } return [a, b]; };
    let top = 0;
    while (top < N && row(top)[1] < 0) top++;
    let l = N, r = 0;
    for (let y = top; y < Math.min(N, top + N * 0.3); y++) { const [a, b] = row(y); if (b >= 0) { l = Math.min(l, a); r = Math.max(r, b); } }
    const side = Math.min(N, Math.max(N * 0.6, (r - l) * 1.12)), x0 = Math.min(N - side * 0.98, Math.max(-side * 0.02, (l + r) / 2 - side / 2)), y0 = Math.max(0, top - side * 0.07);
    const out = document.createElement('canvas'); out.width = out.height = OUT;
    const c2 = out.getContext('2d'); c2.imageSmoothingQuality = 'high'; c2.drawImage(cv, x0, y0, side, side, 0, 0, OUT, OUT);
    // the bust runs out into the paper
    const g = c2.createLinearGradient(0, OUT * 0.78, 0, OUT); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c2.globalCompositeOperation = 'destination-in'; c2.fillStyle = g; c2.fillRect(0, 0, OUT, OUT);
    return out.toDataURL('image/png');
  }

  // who: { pid, zh, sex, stage } -> a data URL, or null when there is nobody to draw (the caller shows a name instead)
  return function portrait(who) {
    if (!who) return Promise.resolve(null);
    const key = String(who.pid ?? who.zh);
    if (!kept.has(key)) {
      const p = (line = line.then(() => sit(who)).catch((e) => { console.error(e); return null; }));
      kept.set(key, p);
    }
    return kept.get(key);
  };
}
