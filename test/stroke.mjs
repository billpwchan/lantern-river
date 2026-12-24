// stroke.mjs [-s SCALE] URL...: the same lit stroke in each build (turn about, twice), at a fixed scale: frame times, script time, triangles, calls, bytes
import { chromium } from 'playwright-core';
import { CHROME } from './browser.mjs';
let U = process.argv.slice(2), SC = 0.8; if (U[0] === '-s') { SC = +U[1]; U = U.slice(2); }
const b = await chromium.launch({ ...CHROME, headless: false, args: ['--mute-audio', '--window-size=1940,1100'] });
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
for (const u of [...U, ...[...U].reverse()]) {
  const cx = await b.newContext({ viewport: { width: 1920, height: 1000 }, deviceScaleFactor: 2 }), p = await cx.newPage(); await p.bringToFront();
  await p.addInitScript(() => { const R = window.requestAnimationFrame.bind(window), M = window.__M = { on: 0, js: 0, F: [] };
    window.requestAnimationFrame = (f) => R((t) => { const a = performance.now(); f(t); M.js += performance.now() - a; }); });
  await p.goto(u + (u.includes('?') ? '&' : '/?') + 'fresh=1&title=0&h=19.3'); await p.waitForFunction(() => window.__river?.pipe.warmed && !document.getElementById('lr-load'), null, { timeout: 90000 }); await p.waitForTimeout(3500);
  await p.evaluate((s) => { const Z = __river, M = window.__M; Z.pipe.lockScale = true; Z.pipe.setScale(s); Z.setTool('flame'); const g = Z.renderer.info; g.autoReset = g.autoReset; let l = performance.now();
    const R = g.reset.bind(g); M.tri = 0; M.calls = 0; g.reset = () => { M.tri = Math.max(M.tri, g.render.triangles); M.calls = Math.max(M.calls, g.render.calls); R(); };
    (function f() { requestAnimationFrame(f); const t = performance.now(); if (M.on) M.F.push([t - l, M.js, M.tri, M.calls]); M.js = 0; M.tri = 0; M.calls = 0; l = t; })(); }, SC);
  await p.waitForTimeout(2500); await p.evaluate(() => { __M.on = 1; });
  for (const id of ['s8', 's7', 's6', 's25', 's5', 's4', 's3']) { await p.evaluate((id) => { const Z = __river; Z.flame.lightSite(id); const S = Z.flame.sites.get(id); Z.rig.goal.x = S.x; Z.rig.goal.z = S.z; }, id); await p.waitForTimeout(1250); }
  const F = await p.evaluate(() => __M.F), c = (i) => F.map((r) => r[i]);
  console.log(u.replace('http://127.0.0.1:', '').padEnd(24), 'n', F.length, '| frame p50/p90/p99', [0.5, 0.9, 0.99].map((k) => q(c(0), k).toFixed(1)).join('/'), 'late', (c(0).filter((x) => x > 20).length / F.length * 100).toFixed(0) + '%', '| js p50/p90/p99', [0.5, 0.9, 0.99].map((k) => q(c(1), k).toFixed(1)).join('/'), '| Mtri p50/max', (q(c(2), 0.5) / 1e6).toFixed(2), (Math.max(...c(2)) / 1e6).toFixed(2), '| calls', q(c(3), 0.5));
  await cx.close();
}
await b.close();
