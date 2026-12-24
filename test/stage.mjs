// A clock and a chance of the page's own: run in it before anything of the game (page.addInitScript(stage)). The town
// comes up as always and is then held; from __stage.curtain() on, time moves only by __stage.step(frames), a sixtieth of
// a second each, and Math.random is seeded, so frame n of one page is frame n of another. same.mjs compares two builds
// with it, tools/pictures/film.mjs takes films that never drop a frame.
export const stage = () => {
  let a = 1;
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const real = { now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), st: window.setTimeout.bind(window), si: window.setInterval.bind(window) };
  const T = window.__stage = { frozen: null, queue: [], timers: [], held: [] };
  const day0 = Date.UTC(2026, 0, 1);
  performance.now = () => T.frozen ?? real.now();
  Date.now = () => day0 + (T.frozen ?? 0);
  window.requestAnimationFrame = (f) => { if (T.live) { T.queue.push(f); return T.queue.length; } return real.raf(() => (T.live ? T.queue.push(f) : f(performance.now()))); };
  window.setTimeout = (f, ms = 0, ...r) => { if (!T.live || typeof f !== 'function') return real.st(f, ms, ...r); T.timers.push([T.frozen + ms, () => f(...r)]); return -T.timers.length; };
  window.setInterval = (f, ms, ...r) => (T.live ? -1 : real.si(f, ms, ...r));
  // the town is up: hold everything that moves until the curtain
  let z;
  const hold = (v) => {
    z = v; T.frozen = 1000;
    for (const k of ['life', 'game', 'env', 'play', 'flame', 'fx', 'hud', 'audio']) { const o = v[k]; if (o && typeof o.update === 'function') { const own = Object.hasOwn(o, 'update'), f = o.update; o.update = () => {}; T.held.push(() => { if (own) o.update = f; else delete o.update; }); } }
    v.pipe.govern = () => {};
  };
  for (const k of ['__zs', '__river']) Object.defineProperty(window, k, { configurable: true, get: () => (T.key === k ? z : undefined), set: (v) => { T.key = k; hold(v); } });
  T.z = () => z;
  T.curtain = () => { T.held.forEach((f) => f()); T.live = true; a = 7; };
  // the town was lit while its day was held: work the light out again for the hour it is now
  T.settle = () => { T.step(2); z.pipe.gi?.settle?.(); T.step(2); };
  T.step = (n) => {
    for (let i = 0; i < n; i++) {
      T.frozen += 1000 / 60;
      const due = T.timers.filter((t) => t[0] <= T.frozen); T.timers = T.timers.filter((t) => t[0] > T.frozen); due.sort((p, q) => p[0] - q[0]).forEach((t) => t[1]());
      const q = T.queue; T.queue = []; for (const f of q) f(T.frozen);
    }
  };
  const fnv = (u8) => { let h = 2166136261; for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 16777619); return (h >>> 0).toString(16); };
  const bare = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' '); // a comment is not a change
  T.picture = () => {
    const gl = z.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let s = ''; for (let i = 0; i < px.length; i += 0x8000) s += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000));
    return { w, h, hash: fnv(px), px: btoa(s) };
  };
  T.stand = () => {
    const out = { geometry: [], shaders: [], text: {}, objects: 0 };
    const seen = new Set();
    z.scene.traverse((o) => {
      out.objects++;
      const g = o.geometry; if (!g || seen.has(g)) return; seen.add(g);
      const parts = Object.keys(g.attributes).sort().map((k) => { const b = g.attributes[k].array ?? g.attributes[k].data?.array; return b ? `${k}:${b.length}:${fnv(new Uint8Array(b.buffer, b.byteOffset, b.byteLength))}` : k; });
      out.geometry.push(`${o.name || o.type} ${o.count ?? ''} ${parts.join(' ')}`);
    });
    const gl = z.renderer.getContext();
    for (const p of z.renderer.info.programs) {
      const t = gl.getAttachedShaders(p.program).map((s) => gl.getShaderSource(s)).join('\n'), h = `${p.name} ${fnv(new TextEncoder().encode(bare(t)))}`;
      out.shaders.push(h); out.text[h] = t;
    }
    out.geometry.sort(); out.shaders.sort();
    return out;
  };
};
