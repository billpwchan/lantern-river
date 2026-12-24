// the first minute as a stranger gets it: every stall from the click on the link to the first lit houses, phase by
// phase, with what ran in it, and how much came down the wire. Real mouse, headed Chrome, an empty cache.
// node open.mjs URL OUT [W H DPR TOUCH] ; NET=<Mbit/s> slows the line, WARM=1 opens it a second time and times that
import { chromium } from 'playwright-core';
import { CHROME } from './browser.mjs';
import { mkdirSync, writeFileSync } from 'fs';
const [URL0, OUT, W = 1920, H = 1000, DPR = 2, TOUCH = ''] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ ...CHROME, headless: false, args: ['--mute-audio', `--window-size=${+W + 20},${+H + 120}`, '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
const cx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR, hasTouch: !!TOUCH, isMobile: !!TOUCH, locale: process.env.LOCALE || 'zh-CN' });
await cx.addInitScript(() => {
  window.__o = { gaps: [], laf: [], marks: {} };
  let l = performance.now();
  (function f() { const t = performance.now(); if (t - l > 34) __o.gaps.push([Math.round(l), Math.round(t - l)]); l = t; requestAnimationFrame(f); })();
  try { new PerformanceObserver((L) => { for (const e of L.getEntries()) if (e.duration > 60) __o.laf.push([Math.round(e.startTime), Math.round(e.duration), Math.round(e.blockingDuration), Math.round(e.renderStart - e.startTime), e.scripts.map((s) => [s.invoker?.slice(0, 40), Math.round(s.duration), (s.sourceFunctionName || '') + ':' + (s.sourceURL || '').split('/').pop().slice(0, 24) + ':' + s.sourceCharPosition])]); }).observe({ type: 'long-animation-frame', buffered: true }); } catch { /* old browser */ }
  addEventListener('river:ready', () => { __o.marks.ready = Math.round(performance.now()); });
  const w = setInterval(() => { if (window.__river) { __o.marks.town = Math.round(performance.now()); clearInterval(w); } }, 20);
});
const run = async (tag) => {
  const page = await cx.newPage(), errs = []; let bytes = 0, n = 0; const by = {};
  const cdp = await cx.newCDPSession(page); await cdp.send('Network.enable');
  if (process.env.NET) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: process.env.NET * 125000, uploadThroughput: 1e6 });
  const url = new Map(); cdp.on('Network.responseReceived', (e) => url.set(e.requestId, e.response.url));
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; n++; const k = (url.get(e.requestId) || '').replace(/^.*?\/\/[^/]+\//, '').split('?')[0].split('/').slice(0, 3).join('/').replace(/-[\w-]{8}\./, '.'); by[k] = (by[k] || 0) + e.encodedDataLength; });
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const mark = (k) => page.evaluate((k) => { __o.marks[k] = Math.round(performance.now()); }, k);
  const T0 = Date.now();
  await page.goto(URL0 + '?fresh=1', { waitUntil: 'commit' });
  // a hand that plays with the loading picture, as anyone does
  let going = true; (async () => { let a = 0; while (going) { a += 0.11; try { await page.mouse.move(W * (0.6 + 0.25 * Math.cos(a)), H * (0.45 + 0.12 * Math.sin(a * 1.7))); } catch { return; } await new Promise((r) => setTimeout(r, 16)); } })();
  for (const s of [2, 6]) { await new Promise((r) => setTimeout(r, Math.max(0, s * 1000 - (Date.now() - T0)))); await page.screenshot({ path: `${OUT}/${tag}-${s}s.png` }).catch(() => {}); }
  await page.waitForFunction(() => window.__o?.marks.ready, null, { timeout: 180000 }); going = false;
  const loaded = bytes, reqs = n;
  await page.waitForTimeout(3500); await page.screenshot({ path: `${OUT}/${tag}-title.png` });
  await mark('press');
  const go = await page.evaluate(() => { const e = [...document.querySelectorAll('.lr-title-go,.lr-start,.lr-tl button,button,a')].find((e) => /点灯|Light|继续|Continue|Kindle/.test(e.textContent) && e.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  if (go) await page.mouse.click(...go); else await page.mouse.click(W / 2, H * 0.7);
  await page.waitForTimeout(4500); await mark('stroke');
  await page.mouse.move(W * 0.25, H * 0.5); await page.mouse.down();
  for (let i = 0; i < 300; i++) { await page.mouse.move(W * (0.25 + 0.5 * Math.abs(Math.sin(i / 60))), H * (0.42 + 0.08 * Math.sin(i / 23))); await page.waitForTimeout(16); }
  await page.mouse.up(); await mark('rest'); await page.screenshot({ path: `${OUT}/${tag}-stroke.png` }); await page.waitForTimeout(12000);
  const o = await page.evaluate(() => ({ ...__o, scale: __river.pipe.scale, now: Math.round(performance.now()), warm: __river.pipe.warmStats }));
  const M = o.marks, ph = [['load', 0, M.ready], ['title', M.ready, M.press], ['enter', M.press, M.stroke], ['stroke', M.stroke, M.rest], ['after', M.rest, o.now]];
  console.log(`== ${tag}`, JSON.stringify(M), 'scale', o.scale.toFixed(2), JSON.stringify(o.warm), `${(loaded / 1e6).toFixed(1)} MB in ${reqs} requests before ready, ${(bytes / 1e6).toFixed(1)} MB in all`);
  for (const [k, a, z] of ph) { const g = o.gaps.filter((x) => x[0] >= a && x[0] < z); console.log(k.padEnd(7), `${((z - a) / 1000).toFixed(1)} s`, `stalls ${g.length}, ${g.reduce((s, x) => s + x[1], 0)} ms, over 100 ms: ${g.filter((x) => x[1] > 100).map((x) => `${x[1]}@${(x[0] / 1000).toFixed(1)}`).join(' ')}`); }
  console.log('bytes', Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`).join(', '));
  console.log('errors', errs.length, errs.slice(0, 4).join(' | '));
  writeFileSync(`${OUT}/${tag}.json`, JSON.stringify(o)); await page.close();
};
await run('first'); if (process.env.WARM) await run('again');
await b.close();
