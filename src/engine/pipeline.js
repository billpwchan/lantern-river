// Frame orchestration: shadow -> reflection -> opaque (MSAA) -> half-res GTAO -> depth/colour resolve with AO ->
// water + effects -> post. Owns the render scale and the frame-time governor.
import { LEAN } from './device.js';
import * as THREE from 'three';
import { Post } from './post.js';
import { U } from './uniforms.js';
import { Reflection, LAYER_WATER } from '../land/water.js';
import { LampShade } from './lamp-shadows.js';
import { Bounce } from './bounce-light.js';
import { FS_VERT, GTAO_FRAG, AOBLUR_FRAG, RESOLVE_FRAG } from './pipeline-shaders.js';
import { GpuTimer } from './gpu-timer.js';
import { LAYER_FX, LAYER_NOREFL, LAYER_FXREFL } from './layers.js';

// every object drawn for one frame, culling off, and a way to put them back. Owners may hide things from their own
// onBeforeRender as a pass runs (the canal's drains outside rain), so it is applied again before each pass
function showAll(scene) {
  const undo = [];
  scene.traverse((o) => { undo.push(o, o.visible, o.frustumCulled); o.visible = true; o.frustumCulled = false; });
  const restore = () => { for (let i = 0; i < undo.length; i += 3) { undo[i].visible = undo[i + 1]; undo[i].frustumCulled = undo[i + 2]; } };
  restore.again = () => { for (let i = 0; i < undo.length; i += 3) undo[i].visible = true; };
  return restore;
}

// what the driver finishes a program for, besides the program: how the vertices are laid out, and how and on to what it draws
const layoutOf = (g, o) => Object.keys(g.attributes).sort().map((k) => { const a = g.attributes[k]; return `${k}${a.itemSize}${(a.array || a.data?.array)?.constructor.name[0]}${(a.array || a.data?.array)?.BYTES_PER_ELEMENT}${a.normalized ? 'n' : ''}${a.data ? `s${a.data.stride}o${a.offset}` : ''}`; }).join() + (o.isInstancedMesh ? '+i' : '') + (o.instanceColor ? 'c' : '') + (g.index ? `x${g.index.array.BYTES_PER_ELEMENT}` : '');
const stateOf = (m, t) => `${m.blending}${m.blendSrc}${m.blendDst}${m.blendEquation}${m.transparent ? 't' : ''}${m.colorWrite ? '' : '-c'}${m.alphaToCoverage ? 'a' : ''}|${t ? `${t.textures?.map((x) => `${x.format}.${x.type}`).join('/')}.${t.samples}.${t.depthBuffer ? 1 : 0}` : 'screen'}`;

export class Pipeline {
  constructor(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true, alpha: false, preserveDrawingBuffer: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.setPixelRatio(1);
    // three reads every program's info logs the first time it is used: about a second at load on ANGLE/Metal. The dev
    // server keeps the diagnostics; a build does without them
    // checking every program's log blocks on its compile: seconds of frozen page at load. Only when asked (?check),
    // as the screenshot harness does
    renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('check');
    // three counts a program's units against the fragment stage's limit alone; the ground reads the lamps and the
    // bounced light a vertex at a time, and those units are the vertex stage's own
    renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    this.renderer = renderer;
    this.canvas = canvas;
    // asked for now, while the card is idle: the first question about each waits for everything it has been given
    for (const e of ['KHR_parallel_shader_compile', 'WEBGL_multi_draw', 'EXT_texture_filter_anisotropic', 'EXT_clip_control', 'OVR_multiview2', 'WEBGL_clip_cull_distance']) renderer.extensions.has(e);
    // gl.finish() returns at once in Chrome; a readback waits for the GPU
    const syncRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), syncPx = new Uint8Array(4);
    this.gpu = new GpuTimer(renderer.getContext(), () => {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(syncRT);
      renderer.clear(true, false, false);
      renderer.readRenderTargetPixels(syncRT, 0, 0, 1, 1, syncPx);
      renderer.setRenderTarget(prev);
    });
    if (/[?&]gpu\b/.test(location.search)) this.profiling = true;
    // three draws the shadow map inside whichever render comes first in the frame; wrapping it is the only way to time it
    const sm = renderer.shadowMap, smRender = sm.render;
    sm.render = (lights, scene, camera) => {
      if (!sm.needsUpdate || !this.gpu.enabled) return smRender.call(sm, lights, scene, camera);
      const pass = this._pass;
      this._pass = 's';
      this.gpu.push('shadow');
      smRender.call(sm, lights, scene, camera);
      this.gpu.pop();
      this._pass = pass;
    };

    const depthA = new THREE.DepthTexture(4, 4);
    depthA.type = THREE.UnsignedIntType;
    this.rtOpaque = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true, depthTexture: depthA, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    const depthB = new THREE.DepthTexture(4, 4);
    depthB.type = THREE.UnsignedIntType;
    this.rtMain = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, depthTexture: depthB, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.reflection = new Reflection();
    this.post = new Post(renderer);
    // the light that has bounced, and how much sky each place sees
    this.gi = new Bounce(renderer, LEAN);
    this.shades = new LampShade(renderer, LEAN);

    const fsMat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.copyMat = fsMat(RESOLVE_FRAG, {
      ...U,
      tColor: { value: null }, tDepth: { value: null }, tAO: { value: null },
      uNF: { value: new THREE.Vector2() }, uHalfFov: { value: new THREE.Vector2() }, uAOTexel: { value: new THREE.Vector2() },
      uAOOn: { value: 1 }, uAODirect: { value: 0.12 }, uAODebug: { value: 0 }, uCamRot: { value: new THREE.Matrix3() },
    }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    const aoOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.aoA = new THREE.WebGLRenderTarget(4, 4, aoOpts);
    this.aoB = new THREE.WebGLRenderTarget(4, 4, aoOpts);
    this.aoMat = fsMat(GTAO_FRAG, {
      ...U,
      tDepth: { value: null },
      uFull: { value: new THREE.Vector2() }, uHalfFov: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() },
      uRadius: { value: 1.1 }, uProjScale: { value: 1 }, uFar: { value: 420 }, uPower: { value: 1.5 }, uCamRot: { value: new THREE.Matrix3() },
    });
    this.aoBlur = fsMat(AOBLUR_FRAG, { tAO: { value: null } });
    this.ao = true;
    this.hold = false; // no drawing while programs compile in parallel (prewarm)
    this.warmed = false;
    this.warm = 0; // frames left to draw with everything shown and every pass on (prewarm)
    // depth of field: focus distance (m) and the far-background blur radius in 1080p pixels, set per frame
    this.focus = 50;
    this.dofPx = 0;
    // the aperture asked for, stopped down: about a 50 mm at f/4. Wider than that, a street reads as a model of one
    this.lens = 0.3;

    this.maxScale = 1;
    this.minScale = 0.5;
    this.reflScale = 0.5;
    this.reflMaxH = 720;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    // fraction of device pixels: what this window held last time, or a first guess for its size. Begun at full, a large
    // window drops every other frame for ten seconds while the governor steps down
    this.scale = Math.min(1, Math.sqrt(5e6 / (innerWidth * innerHeight * this.dpr * this.dpr)));
    try { const [k, v] = (localStorage.getItem('denghe.scale') || '').split(':'); if (k === this.windowKey() && v >= 0.5 && v <= 1) this.scale = +v; } catch { /* no storage */ }
    this.kept = this.scale;
    // on a high-density screen a pixel is too small for 4x and 2x coverage to differ, while the GPU time 4x costs is
    // what keeps the frame from full resolution, and resolution is what reads as sharpness
    this.rtOpaque.samples = this.dpr >= 1.5 ? 2 : 4;
    // the driver finishes a program anew for every number of samples it draws into, some 70 ms each on a machine that has
    // never seen the game: with the mirror's the same, sixty of them are finished once instead of twice
    this.reflection.rt.samples = this.rtOpaque.samples;
    this.frameTimes = new Float32Array(90);
    this.ftIdx = 0;
    this.ftCount = 0;
    this.cooldown = 2;
    this.lockScale = false;
    this.probeWait = 2; // seconds of clean frames before trying a higher scale; grows when a probe fails
    this.clean = 0;
    this.lastProbe = -1e9;
    this.lastEase = -1e9;
    this.preProbe = 1;
    this.probing = false;
    this.step = 1.1; // how far the next probe reaches; halves after each failure
    // the lowest scale that has failed: probes stay under it for `ceilHold` seconds, which doubles each time it fails
    // again, and after that reach only a little past it (a probe at the ceiling itself passes by luck near the edge
    // and sets off a run of full steps). Without it a steady load is probed far past what it holds every
    // half minute, each probe a burst of dropped frames. A probe that holds past it clears it
    this.ceil = Infinity;
    this.ceilAt = -1e9;
    this.ceilHold = 30;
    this.stallRate = 0;
    this.settle = 0;
    this.settleRun = 0;
    this.clock = 0;
    this._sorted = new Float32Array(90);
    // the shadow map is redrawn every `shadowEvery` frames, and at once when the sun turns, the fitted box changes size
    // or its centre has moved more than 2% of its width. Lookups use the matrix the map was drawn with, so a map a
    // frame old stays exactly registered while the view moves; what moves within it lags by one frame
    this.shadowEvery = 2;
    this.shadowFrame = -1e9;
    this.mirrorEvery = 2;
    this.mirrorFrame = -1e9;
    this._mirrorCam = new Float64Array(6);
    this._shadowKey = new Float64Array(10);
    this._keyNow = new Float64Array(10);
    this._k = new THREE.Vector3();
    this.frame = 0;
    this.sunUv = new THREE.Vector2();
    this._v = new THREE.Vector3();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.cssW = w; this.cssH = h;
    this.renderer.setSize(Math.round(w * this.dpr), Math.round(h * this.dpr), false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.applyScale();
  }

  applyScale() {
    const W = Math.max(2, Math.round(this.cssW * this.dpr * this.scale));
    const H = Math.max(2, Math.round(this.cssH * this.dpr * this.scale));
    this.W = W; this.H = H;
    this.rtOpaque.setSize(W, H);
    this.rtMain.setSize(W, H);
    // the water sees the mirror through ripples that spread each lookup over many texels: past a few hundred rows
    // more resolution no longer shows, and the pass costs by the pixel
    const rs = Math.min(this.reflScale, this.reflMaxH / H);
    this.reflection.setSize(Math.round(W * rs), Math.round(H * rs));
    this.aoA.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1));
    this.aoB.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1));
    this.post.setSize(W, H);
    // none at full scale: sharpening there only adds shimmer to strands and grass in motion (measured on pan pairs)
    this.post.composite.uniforms.uSharpen.value = 0.4 * (1 - this.scale);
  }

  // frame-time governor. Under vsync every frame reads as the refresh interval however much headroom the GPU has,
  // so the scale steps down on missed frames and, after a run of clean ones, probes back up; a probe that
  // costs frames doubles the wait before the next one.
  govern(dtMs) {
    if (this.lockScale || this.gpu.enabled || this.hold || this.warm) return;
    this.clock += dtMs / 1000;
    // a lone long frame is a stall (a shader compiling, a texture or a world chunk uploading), not the GPU's steady
    // load: it is left out unless such frames keep coming, which is what an overloaded device looks like
    const long = dtMs > 45;
    this.stallRate += ((long ? 1 : 0) - this.stallRate) * 0.03;
    if (long && this.stallRate < 0.15) return;
    // Apple GPUs take seconds to raise their clocks, and the first frames compile and upload: nothing is judged
    // until the frame has run a while
    if (this.clock < 6) return;
    // reallocating the targets stalls a few frames; those say nothing about the new scale, so they are not counted.
    // Counting starts after a run of clean frames. A probe that cannot produce that run within its settle time has
    // already failed; any other change just starts counting when the time runs out
    if (this.settle > 0) {
      this.settle -= dtMs / 1000;
      this.settleRun = dtMs < 19.5 ? this.settleRun + 1 : 0;
      if (this.settleRun < 15) {
        if (this.settle <= 0 && this.probing) this.probeFailed();
        return;
      }
      this.settle = 0;
    }
    this.frameTimes[this.ftIdx] = dtMs;
    this.ftIdx = (this.ftIdx + 1) % this.frameTimes.length;
    this.ftCount = Math.min(this.ftCount + 1, this.frameTimes.length);
    this.cooldown -= dtMs / 1000;
    // a full 1.5 s window: two late frames in a short one read as overload and cost the whole frame its sharpness
    if (this.ftCount < this.frameTimes.length) return;
    const n = this.ftCount;
    // the unfilled tail sorts to the end, so the first n are the window in order
    const arr = this._sorted;
    for (let i = 0; i < arr.length; i++) arr[i] = i < n ? this.frameTimes[i] : Infinity;
    arr.sort();
    const p90 = arr[Math.floor(n * 0.9)];
    // a steady trickle of dropped frames reads as stutter even when most frames are on time
    let misses = 0;
    for (let i = n - 1; i >= 0 && arr[i] > 21; i--) misses++;
    // the target is 60 fps whatever the display; rAF timestamps jitter by a couple of ms around 16.7
    const over = p90 > 19.5 || misses > n * 0.03;
    this.clean = dtMs > 21 ? 0 : this.clean + dtMs / 1000;
    if (this.clean > 5 && !this.probing && Math.abs(this.kept - this.scale) > 0.02) {
      this.kept = this.scale;
      try { localStorage.setItem('denghe.scale', `${this.windowKey()}:${this.scale.toFixed(3)}`); } catch { /* no storage */ }
    }
    if (this.cooldown > 0) return;
    const capped = this.clock - this.ceilAt < this.ceilHold;
    const target = Math.min(this.scale * this.step, this.ceil * (capped ? 0.97 : 1.04));
    if (this.probing) {
      // the first full window after a probe decides it
      if (over) return this.probeFailed();
      this.probing = false;
      this.step = 1.1;
      // a probe past the old ceiling held: the load has eased
      if (this.scale >= this.ceil) { this.ceil = Infinity; this.ceilHold = 30; }
    } else if (over) {
      this.failedAt(this.scale);
      // a few late frames mean the scale is just past what the GPU holds, and a small step finds it; a full step
      // there drops below it and the next probe climbs straight back into the misses
      this.setScale(this.scale * (p90 > 19.5 ? 0.88 : 0.95));
    } else if (this.scale < this.maxScale && this.clean > this.probeWait && this.step > 1.015 && target > this.scale * 1.015) {
      this.preProbe = this.scale;
      if (this.setScale(target)) {
        this.probing = true;
        this.lastProbe = this.clock;
      }
    } else if (this.clock - this.lastProbe > 30 && this.clock - this.lastEase > 15) {
      // long enough at this scale that conditions may have changed: ease the wait, then allow full-size probes again
      this.lastEase = this.clock;
      this.probeWait = Math.max(2, this.probeWait * 0.7);
      if (this.step < 1.1 && this.clock - this.lastProbe > 60) { this.step = 1.1; this.lastProbe = this.clock; }
    }
  }

  failedAt(s) {
    // failing again near the ceiling soon after the last time: that is the load's limit, so it is held longer
    if (s <= this.ceil * 1.05 && this.clock - this.ceilAt < this.ceilHold * 3) this.ceilHold = Math.min(120, this.ceilHold * 2);
    this.ceil = Math.min(this.ceil, s);
    this.ceilAt = this.clock;
  }

  // back to where the probe came from; the next try waits twice as long and reaches half as far
  probeFailed() {
    this.failedAt(this.scale);
    this.probing = false;
    this.probeWait = Math.min(60, this.probeWait * 2);
    this.step = 1 + (this.step - 1) * 0.5;
    this.setScale(this.preProbe);
  }

  windowKey() { return `${innerWidth}x${innerHeight}@${this.dpr}`; }

  setScale(s) {
    const next = Math.min(this.maxScale, Math.max(this.minScale, s));
    if (Math.abs(next - this.scale) <= 0.005) return false;
    const down = next < this.scale;
    this.scale = next;
    this.applyScale();
    this.ftCount = 0;
    this.ftIdx = 0;
    this.clean = 0;
    this.settleRun = 0;
    this.settle = down ? 2.5 : 1.0;
    this.cooldown = down ? 1.0 : 1.5;
    return true;
  }

  set profiling(on) {
    this.gpu.enabled = !!on && !!this.gpu.ext;
    this.gpu.reset();
  }
  get profiling() { return this.gpu.enabled; }
  // rolling GPU ms per pass while profiling (median over the last 90 frames in which the pass ran; gpu: frame total)
  get timings() { return this.gpu.median; }
  get timingsP10() { return this.gpu.p10; }

  // Every program, buffer, texture and target the town can need, made behind the loading paper, so nothing stalls
  // the first time it is used: a tool's outline, the dust of a build, drains running in the rain, sun shafts, the
  // lens, far tiers coming into view. Whole frames are drawn with every object shown and every optional pass on, a few
  // new things in each (slowly). Programs do not depend on the season, weather or hour: those only change uniforms and
  // visibility. Resolves with the milliseconds it took.
  async prewarm({ scene }) {
    const r = this.renderer, t0 = performance.now();
    this.hold = true;
    await this.gi.compile(); await this._early;
    this.lap('compiled');
    await this.gi.bake(scene, this.lamps);
    await this.drained();
    this.lap('bounce');
    this.hold = false;
    const drawn = await this.slowly(async () => {
      this.warm = 1;
      while (this.warm > 0) await new Promise((res) => requestAnimationFrame(res));
    }, () => this.inPass, (n) => this.progress(0.44 + 0.5 * Math.min(1, n / (r.info.programs.length * 1.15))));
    this.warmStats = { programs: r.info.programs.length, pipelines: drawn };
    this.lap('drawn');
    this.gi.settle();
    this.warm = 1;
    while (this.warm > 0) await new Promise((res) => requestAnimationFrame(res));
    this.progress(0.97);
    this.warmed = true;
    if (this.afterWarm) await this.afterWarm();
    this.lap('after');
    this.progress(1);
    // the governor judges from here, not from the frames spent compiling
    this.clock = 0;
    return performance.now() - t0;
  }

  // What stands already, drawn once while the rest of the town is still being made: the card has nothing else to do
  // then, and its programs are half the wait on a machine that has never seen the game. Into the real targets, so the
  // driver has nothing to finish again. It goes on taking in whatever joins the scene; prewarm() waits for it
  early(scene, camera) {
    return (this._early = (async () => {
      const r = this.renderer, mask = camera.layers.mask;
      let mine = false;
      const into = (rt, m) => { camera.layers.mask = m; r.setRenderTarget(rt); r.render(scene, camera); };
      await this.slowly(async () => {
        await new Promise((res) => (document.hidden ? setTimeout(res) : requestAnimationFrame(res)));
        const back = showAll(scene), due = r.shadowMap.needsUpdate, was = r.getRenderTarget();
        mine = true;
        try {
          r.shadowMap.needsUpdate = true;
          into(this.rtOpaque, (1 << 0) | (1 << LAYER_NOREFL));
          back.again();
          into(this.rtMain, (1 << LAYER_WATER) | (1 << LAYER_FX)); // (no lights on these layers: programs of their own)
        } finally { mine = false; back(); camera.layers.mask = mask; r.shadowMap.needsUpdate = due; r.setRenderTarget(was); }
      }, () => mine);
      this.lap('early');
    })().catch((e) => console.warn('[early]', e)));
  }

  // resolves when the GPU has done everything asked of it so far, without the page standing still meanwhile
  async drained(limit = 60000) {
    const gl = this.renderer.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now();
    if (!f) return;
    gl.flush();
    while (performance.now() - t0 < limit && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((res) => setTimeout(res, 16));
    gl.deleteSync(f);
  }

  // Draws a picture over and over, a few new things further each time, until all of it has been drawn. For each draw in
  // it: its program is asked for (in its true state, a few milliseconds of asking to a picture, so that they compile
  // side by side); once that has linked, its textures are sent, a few at a time; then it is drawn. The driver finishes a
  // program at its first draw, some 70 ms each on a new machine, and nothing on the screen moves meanwhile: so one at a
  // time there, up to eight where it has them ready, the next always in line behind the one it is busy with.
  // mine: is this draw part of the picture (the town's own frames may go on in between)
  async slowly(picture, mine, step) {
    const pipe = this, r = this.renderer, gl = r.getContext(), STOP = new Error('not linked yet'), DONE = 0x91b1; // COMPLETION_STATUS_KHR
    const draw = r.renderBufferDirect, had = new Set(), asked = new Map(), drawn = new Set(), sent = (this._sent ||= new WeakSet());
    let left = 0, load = 0, most = 1, t0 = -1, sentMs = 0, asking = false;
    // (one material over two layouts of vertices is two pipelines to the driver: the gables share the walls' plaster)
    const lay = new WeakMap(), layout = (g, o) => { let e = lay.get(g); if (!e) lay.set(g, (e = {})); const c = `${o.isInstancedMesh ? 1 : 0}${o.instanceColor ? 1 : 0}`; return (e[c] ??= layoutOf(g, o)); };
    // three asks a program for its uniforms before its first draw, and that question is what blocks: while asking it is
    // answered with an exception, caught round the single draw it belongs to, so the next draw goes on to ask for its own
    const ask = gl.getProgramParameter, log = gl.getProgramInfoLog, use = gl.useProgram;
    gl.getProgramParameter = function (p, what) { if (!asking || what === DONE) return ask.call(this, p, what); throw STOP; };
    gl.getProgramInfoLog = function (p) { if (!asking) return log.call(this, p); throw STOP; };
    gl.useProgram = function (p) { if (p && asking) throw STOP; use.call(this, p); };
    const pictures = (m) => {
      const out = [], add = (v) => { if (v?.isTexture && !v.isRenderTargetTexture && v.image && !sent.has(v)) out.push(v); };
      const u = r.properties.get(m).uniforms || m.uniforms; // (what onBeforeCompile put in, the shared world among them)
      for (const v of Object.values(m)) add(v);
      if (u) for (const x of Object.values(u)) if (Array.isArray(x?.value)) x.value.forEach(add); else add(x?.value);
      return out;
    };
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (!mine()) return draw.call(this, camera, scene, geometry, material, object, group);
      const at = this.getRenderTarget(), k = `${material.id}|${at?.texture.id ?? 0}|${layout(geometry, object)}|${camera.layers.mask}|${material.side}`;
      if (had.has(k)) return;
      const go = () => draw.call(this, camera, scene, geometry, material, object, group);
      let p = asked.get(k);
      if (!p) {
        left++;
        if (t0 < 0) t0 = performance.now(); else if (performance.now() - t0 > 14) return;
        asking = true;
        try { go(); } catch (e) { if (e !== STOP) throw e; } finally { asking = false; }
        if ((p = r.properties.get(material).currentProgram)) asked.set(k, p);
        return;
      }
      if (!p.isReady()) { left++; return; }
      const key = `${p.id}|${layout(geometry, object)}|${stateOf(material, at)}`, cost = drawn.has(key) ? 0 : material.isMeshStandardMaterial || material.isMeshLambertMaterial ? 1 : 0.3;
      if (cost && load && load + cost > most) { left++; return; }
      for (const t of pictures(material)) {
        if (sentMs > 8) { left++; return; }
        const s = performance.now(); r.initTexture(t); sent.add(t); sentMs += performance.now() - s + 1;
      }
      had.add(k);
      // (what nobody has yet, a load, a cat, a night stall, is asked for one all the same: a draw of none is skipped, and
      // its program was then finished in the middle of the first lighting, a third of a second at a time)
      const none = object.isInstancedMesh && object.count === 0, bare = geometry.isInstancedBufferGeometry && geometry.instanceCount === 0;
      if (none) object.count = 1;
      if (bare) geometry.instanceCount = 1;
      go();
      if (none) object.count = 0;
      if (bare) geometry.instanceCount = 0;
      drawn.add(key); load += cost;
      (pipe.warmDrawn ||= Object.assign(new Set(), { layoutOf, stateOf })).add(`${r.properties.get(material).currentProgram?.id}|${layoutOf(geometry, object)}|${stateOf(material, at)}`);
    };
    const line = [];
    let free = 0; // when the card was last seen done with a step
    const wait = async (n) => {
      while (line.length > n) {
        const [f, at, w] = line[0];
        while (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - at < 20000) await new Promise((res) => setTimeout(res, 4));
        gl.deleteSync(f); line.shift();
        const now = performance.now();
        most = Math.max(1, Math.min(8, 45 / Math.max((now - Math.max(at, free)) / w, 1)));
        free = now;
      }
    };
    try {
      for (let n = 0; n < 4000; n++) {
        left = load = sentMs = 0; t0 = -1;
        await picture();
        if (load) { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (f) line.push([f, performance.now(), load]); }
        step?.(drawn.size);
        if (!left) break;
        await wait(1);
      }
      await wait(0);
    } finally {
      r.renderBufferDirect = draw;
      delete gl.getProgramParameter; delete gl.getProgramInfoLog; delete gl.useProgram;
      r.resetState();
    }
    return drawn.size;
  }
  // when each part of the opening was done, ms from the click (test/open.mjs reads it)
  lap(k) { (this.laps ||= {})[k] = Math.round(performance.now()); }
  // 0 to 1, for whoever shows how far the town has come (index.html)
  progress(k) { if (k > (this._k01 ?? 0)) { this._k01 = k; window.__riverLoad?.(k); } }

  // GPU cost of each object group, on demand: frames alternate between the group shown and hidden, so both states see
  // the same contention from other processes, and the difference of their p10s is what the shadow, mirror and opaque
  // passes spend on it (medDiff: the median of neighbouring-frame differences; spread: half their interquartile range).
  // Unlike profileObjects this is the group's true marginal cost, hidden-surface removal included, but it needs many
  // pairs when the GPU is shared. Groups default to the scene's named children and, with depth 2, theirs too.
  async profileGroups({ groups = null, pairs = 30, depth = 2 } = {}) {
    const scene = this._scene;
    if (!scene || !this.gpu.ext) return null;
    if (!groups) {
      groups = {};
      for (const o of scene.children) {
        if (o.isLight || !o.name || !o.visible) continue;
        groups[o.name] = o;
        if (depth > 1) for (const c of o.children) if (c.name && c.visible) groups[o.name + '/' + c.name] = c;
      }
    }
    const was = this.profiling, every = this.shadowEvery;
    this.profiling = true;
    this.shadowEvery = 1; this.mirrorEvery = 1;
    const keys = ['shadow', 'reflection', 'opaque', 'gpu'];
    const med = (a) => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    const out = {};
    for (const [name, g] of Object.entries(groups)) {
      const list = Array.isArray(g) ? g : [g];
      const vis = list.map((o) => o.visible);
      const A = [], B = [];
      this.beforeFrame = (f) => {
        const hide = (f & 1) === 1;
        list.forEach((o, i) => { o.visible = hide ? false : vis[i]; });
        this.gpu.tag = hide ? 'B' : 'A';
      };
      this.gpu.onFrame = (tag, s) => { if (tag === 'A') A.push(s); else if (tag === 'B') B.push(s); };
      const t0 = performance.now();
      while ((A.length < pairs || B.length < pairs) && performance.now() - t0 < 30000) await new Promise((res) => setTimeout(res, 50));
      this.beforeFrame = null;
      this.gpu.onFrame = null;
      this.gpu.tag = null;
      list.forEach((o, i) => { o.visible = vis[i]; });
      const n = Math.min(A.length, B.length);
      const p10 = (X, k) => { const a = X.map((x) => x[k] || 0).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) * 0.1)] : 0; };
      const d = {};
      // spikes from other processes only ever add time, so the low tail of each state is its own cost
      for (const k of keys) d[k] = +(p10(A, k) - p10(B, k)).toFixed(2);
      d.medDiff = +med(Array.from({ length: n }, (_, i) => A[i].gpu - B[i].gpu)).toFixed(2);
      const dg = Array.from({ length: n }, (_, i) => A[i].gpu - B[i].gpu).sort((x, y) => x - y);
      d.spread = n > 3 ? +((dg[Math.floor(n * 0.75)] - dg[Math.floor(n * 0.25)]) / 2).toFixed(2) : null;
      d.n = n;
      out[name] = d;
    }
    this.profiling = was;
    this.shadowEvery = every; this.mirrorEvery = 2;
    return Object.fromEntries(Object.entries(out).sort((a, b) => b[1].gpu - a[1].gpu));
  }

  // GPU cost of every drawable object in each pass, on demand: each draw call becomes its own timed segment (s: shadow,
  // r: mirror, o: opaque, w: water and effects). Short segments mostly run between other processes' work, so their p10
  // holds up under contention where whole-pass times do not. Splitting a pass makes each segment also pay a store and
  // reload of its target; a draw of one degenerate triangle ('_split') measures that, and `net` subtracts it.
  async profileObjects({ frames = 24 } = {}) {
    const scene = this._scene;
    if (!scene || !this.gpu.ext) return null;
    const T = this.gpu;
    const dummy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial());
    dummy.name = '_split';
    dummy.frustumCulled = false;
    dummy.castShadow = true;
    dummy.renderOrder = -1e9;
    scene.add(dummy);
    const names = new Map(), used = new Set();
    const nameOf = (o) => {
      const parts = [];
      for (let q = o; q && q !== scene; q = q.parent) parts.unshift(q.name || q.type);
      let n = parts.slice(0, 2).join('/'), k = n, j = 2;
      while (used.has(k)) k = n + '#' + j++;
      used.add(k);
      return k;
    };
    const wrapped = [];
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine)) return;
      const nm = nameOf(o);
      names.set(o, nm);
      const own = {};
      for (const h of ['onBeforeRender', 'onAfterRender', 'onBeforeShadow', 'onAfterShadow']) own[h] = Object.prototype.hasOwnProperty.call(o, h) ? o[h] : undefined;
      const ob = o.onBeforeRender, oa = o.onAfterRender, sb = o.onBeforeShadow, sa = o.onAfterShadow;
      const begin = () => { if (!o.__prof) { o.__prof = true; T.push(this._pass + ':' + nm); } };
      const end = () => { if (o.__prof) { o.__prof = false; T.pop(); } };
      o.onBeforeRender = function (...a) { ob.apply(this, a); begin(); };
      o.onAfterRender = function (...a) { end(); oa.apply(this, a); };
      o.onBeforeShadow = function (...a) { sb.apply(this, a); begin(); };
      o.onAfterShadow = function (...a) { end(); sa.apply(this, a); };
      wrapped.push([o, own]);
    });
    const was = this.profiling, every = this.shadowEvery;
    this.profiling = true;
    this.shadowEvery = 1; this.mirrorEvery = 1;
    const rows = [];
    T.onFrame = (tag, s) => rows.push(s);
    const t0 = performance.now();
    while (rows.length < frames && performance.now() - t0 < 60000) await new Promise((res) => setTimeout(res, 50));
    T.onFrame = null;
    for (const [o, own] of wrapped) {
      for (const h in own) { if (own[h] === undefined) delete o[h]; else o[h] = own[h]; }
      delete o.__prof;
    }
    scene.remove(dummy);
    dummy.geometry.dispose();
    dummy.material.dispose();
    this.profiling = was;
    this.shadowEvery = every; this.mirrorEvery = 2;
    const keys = new Set();
    for (const r of rows) for (const k in r) keys.add(k);
    const p10 = {};
    for (const k of keys) {
      const a = rows.map((r) => r[k] || 0).sort((x, y) => x - y);
      p10[k] = a[Math.floor((a.length - 1) * 0.1)];
    }
    const split = { s: p10['s:_split'] || 0, r: p10['r:_split'] || 0, o: p10['o:_split'] || 0, w: 0 };
    const objects = {};
    for (const k of keys) {
      const i = k.indexOf(':');
      if (i < 0 || k.endsWith(':_split')) continue;
      const pass = k.slice(0, i), name = k.slice(i + 1);
      const e = (objects[name] ||= { s: 0, r: 0, o: 0, w: 0, net: 0 });
      e[pass] = +p10[k].toFixed(2);
      e.net = +(e.net + Math.max(0, p10[k] - split[pass])).toFixed(2);
    }
    return {
      frames: rows.length,
      split,
      passes: Object.fromEntries([...keys].filter((k) => !k.includes(':')).map((k) => [k, +p10[k].toFixed(2)])),
      objects: Object.fromEntries(Object.entries(objects).sort((a, b) => b[1].net - a[1].net)),
    };
  }

  render(scene, camera, opts) {
    const r = this.renderer;
    const T = this.gpu;
    this._scene = scene;
    r.info.reset();
    this.frame++;
    if (this.beforeFrame) this.beforeFrame(this.frame);
    if (this.hold) return;
    T.push('bounce');
    this.gi.update(scene, camera, this.lamps);
    T.pop();
    U.uGiOn.value = this.giOff ? 0 : 1;
    const shown = this.warm > 0 ? showAll(scene) : null;
    this.inPass = true;
    let shadowDue = this.frame - this.shadowFrame >= this.shadowEvery || !!shown;
    let light = null;
    for (const o of scene.children) if (o.isDirectionalLight && o.castShadow) { light = o; break; }
    if (light) {
      const p = light.position, c = light.shadow.camera, key = this._shadowKey;
      const k = this._k.subVectors(p, light.target.position).normalize();
      const d = p.dot(k);
      const now = this._keyNow;
      now[0] = k.x; now[1] = k.y; now[2] = k.z; now[3] = p.x - k.x * d; now[4] = p.y - k.y * d; now[5] = p.z - k.z * d;
      now[6] = c.left; now[7] = c.right; now[8] = c.top; now[9] = c.bottom;
      const shift = 0.02 * (c.right - c.left);
      for (let i = 0; i < 10; i++) if (Math.abs(now[i] - key[i]) > (i >= 3 && i < 6 ? shift : 1e-6)) shadowDue = true;
      if (shadowDue) key.set(now);
    }
    if (shadowDue) { r.shadowMap.needsUpdate = true; this.shadowFrame = this.frame; }
    // mirror pass
    if (opts.reflect !== false) {
      const camY = camera.position.y;
      // when the shadow map has to be drawn again the mirror gives way and keeps its last picture, for a frame at most;
      // at once after a cut
      const e = camera.matrixWorld.elements, was = this._mirrorCam;
      const cut = Math.hypot(e[12] - was[0], e[13] - was[1], e[14] - was[2]) > 1.5 || e[8] * was[3] + e[9] * was[4] + e[10] * was[5] < 0.998;
      if (camY > 0.05 && (cut || shown || !shadowDue || this.frame - this.mirrorFrame >= this.mirrorEvery)) {
        was[0] = e[12]; was[1] = e[13]; was[2] = e[14]; was[3] = e[8]; was[4] = e[9]; was[5] = e[10];
        this.mirrorFrame = this.frame;
        T.push('reflection');
        this._pass = 'r';
        U.uLampFull.value = 0;
        this.reflection.render(r, scene, camera, (1 << 0) | (1 << LAYER_FXREFL));
        U.uLampFull.value = 1;
        T.pop();
      }
    }

    // opaque world, multisampled; patched materials leave their ambient share in alpha for the AO
    if (shown) shown.again();
    camera.layers.mask = (1 << 0) | (1 << LAYER_NOREFL);
    T.push('opaque');
    r.setRenderTarget(this.rtOpaque);
    r.setClearColor(0x000000, 1);
    // cleared by three after the shadow map it draws first: a clear ahead of that would split this pass and store and
    // reload the multisampled colour and depth
    r.autoClear = true;
    U.uAoW.value = 1;
    this._pass = 'o';
    r.render(scene, camera);
    U.uAoW.value = 0;
    r.autoClear = false;
    T.pop();

    const pm = camera.projectionMatrix.elements;
    const cr = this.copyMat.uniforms;
    cr.uNF.value.set(camera.near, camera.far);
    cr.uHalfFov.value.set(1 / pm[0], 1 / pm[5]);
    cr.uCamRot.value.setFromMatrix4(camera.matrixWorld);
    cr.uAOOn.value = this.ao ? 1 : 0;
    if (this.ao) {
      const au = this.aoMat.uniforms;
      au.tDepth.value = this.rtOpaque.depthTexture;
      au.uFull.value.set(this.W, this.H);
      au.uHalfFov.value.copy(cr.uHalfFov.value);
      au.uNF.value.copy(cr.uNF.value);
      au.uProjScale.value = this.aoA.height * 0.5 * pm[5];
      au.uCamRot.value.copy(cr.uCamRot.value);
      T.push('ao');
      this.post.fs.render(r, this.aoMat, this.aoA);
      this.aoBlur.uniforms.tAO.value = this.aoA.texture;
      this.post.fs.render(r, this.aoBlur, this.aoB);
      T.pop();
      cr.tAO.value = this.aoB.texture;
      cr.uAOTexel.value.set(1 / this.aoB.width, 1 / this.aoB.height);
    }

    // resolve into the single-sample target with its depth, then water and effects on top
    cr.tColor.value = this.rtOpaque.texture;
    cr.tDepth.value = this.rtOpaque.depthTexture;
    T.push('resolve');
    r.setRenderTarget(this.rtMain);
    r.clear(true, true, false);
    this.post.fs.render(r, this.copyMat, this.rtMain);
    T.pop();

    if (opts.water) {
      const u = opts.water.uniforms;
      u.tScene.value = this.rtOpaque.texture;
      u.tDepth.value = this.rtOpaque.depthTexture;
      u.uRes.value.set(this.W, this.H);
      u.uNearFar.value.set(camera.near, camera.far);
    }
    const glow = this.lamps?.glow;
    if (glow) {
      const g = glow.material.uniforms;
      g.tDepth.value = this.rtOpaque.depthTexture;
      g.uRes.value.set(this.W, this.H);
      g.uNF.value.set(camera.near, camera.far);
    }
    // effects draw without the sun's layer, so their programs (no lights) differ from what compileAsync built
    if (shown) shown.again();
    camera.layers.mask = (1 << LAYER_WATER) | (1 << LAYER_FX);
    T.push('waterfx');
    this._pass = 'w';
    r.setRenderTarget(this.rtMain);
    r.render(scene, camera);
    T.pop();
    camera.layers.mask = 1;
    U.uGiOn.value = 0;

    // post
    const post = this.post;
    const nowT = performance.now(), dt = Math.min((nowT - (this._lastT ?? nowT - 16)) / 1000, 0.1);
    this._lastT = nowT;
    T.push('eye');
    post.see(this.rtMain, dt);
    T.pop();
    T.push('bloom');
    const bloom = post.bloom(this.rtMain);
    T.pop();
    // the air: the sun's share while it is low, the lamps' as they come on, more of both in mist and rain
    T.push('air');
    const sunY = opts.sunDir.y, damp = 0.4 + 0.6 * Math.min(U.uMist.value, 2) + 0.5 * U.uRain.value;
    const low = Math.max(0, Math.min(1, (0.72 - sunY) / 0.4)) * Math.max(0, Math.min(1, (sunY + 0.02) / 0.06));
    post.lit(this.rtMain.depthTexture, camera, this.gi.rtF.texture, shown || low > 0 ? 0.001 * low * damp * (opts.shaftK || 0) / 0.4 + 1e-6 : 0, shown || U.uLampOn.value > 0.01 ? 0.0013 * damp * U.uLampOn.value + 1e-6 : 0);
    T.pop();
    // sun position on screen for shafts and veil
    const sp = this._v.copy(opts.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const sunUv = this.sunUv.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
    const facing = sp.z < 1 && opts.sunDir.dot(camera.getWorldDirection(this._v)) > 0;
    let shaftTex = post.mips[this.post.levels - 1].texture;
    const cu = post.composite.uniforms;
    if ((facing && opts.shaftK > 0.01) || shown) {
      T.push('shafts');
      shaftTex = post.shafts(this.rtMain.texture, this.rtMain.depthTexture, sunUv, this.W / this.H);
      T.pop();
      cu.uShaft.value = opts.shaftK * 0.6;
    } else cu.uShaft.value = 0;
    if (facing) cu.uSunUv.value.copy(sunUv); else cu.uSunUv.value.set(-9, -9);
    cu.uAspect.value = this.W / this.H;
    const lens = this.dofPx * this.lens;
    if (lens > 0.3 || shown) {
      T.push('dof');
      post.dof(this.rtMain, this.rtMain.depthTexture, camera.near, camera.far, this.focus, Math.max(lens, 0.5) * this.H / 1080);
      T.pop();
    } else cu.uDof.value = 0;
    T.push('composite');
    post.final(this.rtMain.texture, bloom, shaftTex);
    this.inPass = false;
    if (shown) { shown(); this.warm--; }
    T.endFrame();
  }
}
