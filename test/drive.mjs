// PORT=7801 [URL=… W=… H=… DPR=… TOUCH=1 OUT=dir] node test/drive.mjs
// Interactive play driver: a browser held open; POST /do {steps:[...], shot} runs real input and returns state.
import { chromium } from 'playwright-core';
import { CHROME } from './browser.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';

const W = +(process.env.W || 1920), H = +(process.env.H || 1000), DPR = +(process.env.DPR || 1);
const OUT = process.env.OUT || `${os.tmpdir()}/denghe-check`;
const URL = process.env.URL || 'http://127.0.0.1:5196/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...CHROME,
  headless: true,
  args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
browser.on('disconnected', () => process.exit()); // (stopped with `kill`: the browser goes first, and the port with it)
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH });
const page = await ctx.newPage();
await page.addInitScript(() => {
  const WS = window.WebSocket; window.WebSocket = function (url, p) { return /vite-hmr|token=/.test(url) || p === 'vite-hmr' ? Object.assign(new EventTarget(), { readyState: 0, send() {}, close() {} }) : new WS(url, p); };
  window.__long = []; let last = performance.now();
  const tick = (t) => { const d = t - last; last = t; if (d > 40) window.__long.push([Math.round(t), Math.round(d)]); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
let errs = []; const every = new Set(); // (since the last answer, and since the start: the step {errors: true})
const wrong = (e) => { errs.push(e); every.add(e); };
page.on('pageerror', (e) => wrong('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') wrong(m.type() + ': ' + m.text().slice(0, 300)); });
let n = 0, mouse = [W / 2, H / 2];

async function run(s) {
  if (s.goto) { await page.goto(s.goto === true ? URL : s.goto, { waitUntil: 'load' }); return 'loaded'; }
  if (s.clear) { await page.evaluate(() => localStorage.clear()); return 'cleared'; }
  if (s.move) { await page.mouse.move(s.move[0], s.move[1], { steps: s.steps ?? 8 }); mouse = s.move; return; }
  if (s.errors) return JSON.stringify([...every]);
  if (s.click) {
    await page.mouse.move(s.click[0], s.click[1], { steps: 6 }); mouse = s.click;
    const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.tagName + '.' + (e.className?.baseVal ?? e.className) + (e.textContent ? ' «' + e.textContent.trim().slice(0, 30) + '»' : '')) : null; }, s.click);
    await page.mouse.click(s.click[0], s.click[1], { button: s.button || 'left', clickCount: s.count || 1, delay: 60 });
    return 'hit ' + hit;
  }
  if (s.drag) {
    const [[x0, y0], [x1, y1]] = s.drag; const b = s.button || 'left';
    await page.mouse.move(x0, y0); await page.mouse.down({ button: b });
    const k = s.steps ?? 20; for (let i = 1; i <= k; i++) { await page.mouse.move(x0 + (x1 - x0) * i / k, y0 + (y1 - y0) * i / k); await page.waitForTimeout(s.dt ?? 16); }
    await page.mouse.up({ button: b }); mouse = [x1, y1]; return;
  }
  if (s.wheel) { await page.mouse.move(s.wheel[0], s.wheel[1]); for (let i = 0; i < (s.times || 1); i++) { await page.mouse.wheel(0, s.wheel[2]); await page.waitForTimeout(30); } return; }
  if (s.key) { await page.keyboard.press(s.key); return; }
  if (s.hold) { await page.keyboard.down(s.hold[0]); await page.waitForTimeout(s.hold[1]); await page.keyboard.up(s.hold[0]); return; }
  if (s.down) { await page.keyboard.down(s.down); return; }
  if (s.up) { await page.keyboard.up(s.up); return; }
  if (s.touch) {
    // a real finger: down at the first point, along the others over s.ms, then held s.held ms before it lifts
    const cdp = (globalThis.__cdp ??= await ctx.newCDPSession(page)); const P = s.touch, N = Math.max(4, Math.round((s.ms ?? 800) / 16));
    const at = (u) => { const q = u * (P.length - 1), i = Math.min(P.length - 2, Math.floor(q)), f = q - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: P[0][0], y: P[0][1] }] });
    for (let i = 1; i <= N; i++) { const [x, y] = at(i / N); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await page.waitForTimeout(16); }
    const shots = []; const t0 = Date.now();
    while (Date.now() - t0 < (s.held ?? 0)) { if (s.name) { const f = `${OUT}/${s.name}-${String(shots.length).padStart(3, '0')}.jpg`; await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); shots.push(f); } await page.waitForTimeout(s.dt ?? 400); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return `${shots.length} frames`;
  }
  if (s.tap) { await page.touchscreen.tap(s.tap[0], s.tap[1]); return; }
  if (s.wait) { await page.waitForTimeout(s.wait); return; }
  if (s.until) { await page.waitForFunction(s.until, null, { timeout: s.timeout || 60000 }); return 'ok'; }
  if (s.script) { await page.addScriptTag({ path: s.script }); return; }
  if (s.film) { const [name, n, dt] = s.film; const fs2 = []; for (let i = 0; i < n; i++) { const f = `${OUT}/${name}-${String(i).padStart(3, '0')}.jpg`; await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); fs2.push(f); await page.waitForTimeout(dt); } return `${n} frames ${OUT}/${name}-*.jpg`; }
  if (s.eval) return await page.evaluate(s.eval);
  if (s.shot) { const f = `${OUT}/${String(++n).padStart(3, '0')}-${s.shot}.png`; await page.screenshot({ path: f, clip: s.clip }); return f; }
}

http.createServer(async (req, res) => {
  let body = ''; req.on('data', (c) => body += c); await new Promise((r) => req.on('end', r));
  const out = [];
  try {
    const { steps = [] } = JSON.parse(body || '{}');
    await page.evaluate(() => { window.__long = []; }).catch(() => {});
    for (const s of steps) { const r = await run(s); if (r !== undefined) out.push(r); }
    const long = await page.evaluate(() => window.__long).catch(() => []);
    if (long.length) out.push('long frames: ' + long.slice(0, 12).map(([t, d]) => d).join(','));
  } catch (e) { out.push('ERR ' + e.message.split('\n')[0]); }
  if (errs.length) { out.push(...[...new Set(errs)].slice(0, 10)); errs = []; }
  res.end(JSON.stringify(out, null, 1));
}).listen(+(process.env.PORT || 7801), '127.0.0.1', () => console.log('drive ready', W, H, DPR));
