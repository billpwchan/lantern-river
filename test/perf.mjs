// frame times on the real card: a Chrome window at 2x, several states of one build. node test/perf.mjs URL OUT [W H DPR TOUCH]
// SMOKE=1: short and without a window, to see that it runs
import { chromium } from 'playwright-core';
import { CHROME } from './browser.mjs';
import { writeFileSync, mkdirSync } from 'fs';
const [URL0, OUT, W = 1920, H = 1000, DPR = 2, TOUCH = ''] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ ...CHROME, headless: !!process.env.SMOKE, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--window-position=0,0', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
const cx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: !!TOUCH, isMobile: !!TOUCH });
const page = await cx.newPage(), errs = [], res = {};
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const save = () => writeFileSync(`${OUT}/perf.json`, JSON.stringify({ res, errs }, null, 1));
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
const measure = async (name, sec = 10, during) => {
  if (process.env.SMOKE) sec = Math.min(sec, 5);
  await page.evaluate(() => { window.__d = []; let l = performance.now(); window.__go = true; (function f(t) { if (!window.__go) return; window.__d.push(t - l); l = t; requestAnimationFrame(f); })(l); });
  if (during) await during(sec); else await page.waitForTimeout(sec * 1000);
  const d = (await page.evaluate(() => { window.__go = false; return window.__d.slice(2); })).sort((x, y) => x - y);
  const info = await page.evaluate(() => { const p = window.__river.pipe; return { scale: p.scale ?? p.renderScale, w: p.W, h: p.H, calls: p.renderer?.info?.render?.calls }; });
  res[name] = { n: d.length, p50: +q(d, 0.5).toFixed(1), p95: +q(d, 0.95).toFixed(1), p99: +q(d, 0.99).toFixed(1), max: +d.at(-1).toFixed(0), over20: +(d.filter((x) => x > 20).length / d.length * 100).toFixed(1), ...info };
  console.log(name, JSON.stringify(res[name])); save();
  await page.screenshot({ path: `${OUT}/${name}.png` }); save();
};
const ev = (s) => page.evaluate(s);
await page.goto(`${URL0}?title=0&fresh=1&h=19.3`);
await page.waitForFunction(() => window.__river && !document.getElementById('lr-load'), null, { timeout: 120000 });
res.ready = Math.round(await ev('performance.now()')); await page.waitForTimeout(6000);
// STALLS=1: only the stroke, and what each long frame was busy with: programs linked for the first time, what was sent
// to the card, the scripts that ran
const STALLS = !!process.env.STALLS;
if (STALLS) {
  await ev(() => {
    const r = window.__river.renderer, seen = new Set(r.info.programs.map((p) => p.id)), gl = r.getContext(), sent = {};
    window.__late = []; window.__long = [];
    for (const k of ['texImage2D', 'texSubImage2D', 'compressedTexSubImage2D', 'compressedTexImage2D', 'bufferData']) {
      const f = gl[k].bind(gl);
      gl[k] = (...a) => { const t = performance.now(), o = f(...a); sent[k] = (sent[k] || 0) + 1; sent[k + ' ms'] = (sent[k + ' ms'] || 0) + performance.now() - t; return o; };
    }
    let last = performance.now();
    requestAnimationFrame(function f() {
      const now = performance.now(), d = now - last, fresh = []; last = now;
      for (const p of r.info.programs) if (!seen.has(p.id)) { seen.add(p.id); fresh.push(`${p.name || ''}:${String(p.cacheKey).slice(0, 60)}`); }
      if (d > 60 || fresh.length) window.__late.push({ at: Math.round(now), ms: Math.round(d), fresh: fresh.slice(0, 6), sent: Object.fromEntries(Object.entries(sent).map(([k, v]) => [k, Math.round(v)])) });
      for (const k in sent) delete sent[k];
      requestAnimationFrame(f);
    });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 80) window.__long.push({ at: Math.round(e.startTime), ms: Math.round(e.duration), scripts: e.scripts.map((s) => `${s.invoker} ${Math.round(s.duration)} ${s.sourceFunctionName}`).slice(0, 4) }); }).observe({ type: 'long-animation-frame' });
  });
}
await measure('dark');
await ev("__river.setTool('flame')"); await page.waitForTimeout(2500);
// the light running along the street, house after house, the eye going with it
await measure('stroke', 9, async (sec) => {
  for (const id of ['s8', 's7', 's6', 's25', 's5', 's4', 's3']) { await ev(`__river.flame.lightSite('${id}'); (() => { const S = __river.flame.sites.get('${id}'); __river.rig.goal.x = S.x; __river.rig.goal.z = S.z; })()`); await page.waitForTimeout((sec * 1000) / 7); }
});
if (STALLS) console.log(JSON.stringify(await ev('({ late: __late, long: __long })')));
else {
  await ev("__river.setTool(null); __river.flame.load(null); __river.env.setHours(20.5, true)"); await page.waitForTimeout(3000);
  await measure('lit');
  await ev("__river.rig.goal.set(-21, 1.2, 3); __river.rig.yawGoal = 2.2; __river.rig.distGoal = 16"); await page.waitForTimeout(3000);
  await measure('near');
  await ev("__river.rig.distGoal = 150"); await page.waitForTimeout(3000);
  await measure('far');
  await ev("__river.env.setHours(10, true); __river.rig.distGoal = 62"); await page.waitForTimeout(4000);
  await measure('day');
}
errs.push(...(await ev(`(() => { const r = window.__river.pipe.renderer, gl = r.getContext(); return r.info.programs.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => p.cacheKey.slice(-60)); })()`)).map((k) => 'shader does not compile: ' + k));
console.log('errors', errs.length, errs.slice(0, 5)); save();
await b.close();
