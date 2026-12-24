// Screenshot harness: node tools/pictures/shot.mjs <outDir> [views.json] [--w 1920 --h 1080 --dpr 1 --port 5196]
// Each view: { name, target:[x,y,z], yaw, dist, pitchBias, hours, season (0-3), weather, settle (ms) }.
// Writes <outDir>/<name>.png and prints console errors from the page.
import { chromium } from 'playwright-core';
import { CHROME } from '../../test/browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const outDir = args[0] || './shots';
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const W = +opt('w', 1920), H = +opt('h', 1080), DPR = +opt('dpr', 1), PORT = opt('port', '5196');
const DEFAULT_VIEWS = [
  { name: 'landing', target: [-5, 1.2, -12], yaw: 0.95, dist: 54, hours: 8.4, season: 0, weather: 'clear' },
  { name: 'street', target: [-12, 1.2, -16], yaw: 0.35, dist: 24, hours: 15.5, season: 0, weather: 'clear' },
  { name: 'wide', target: [-5, 1.2, 0], yaw: 1.3, dist: 140, hours: 16.5, season: 1, weather: 'clear' },
];
const viewsArg = args[1] && !args[1].startsWith('--') ? args[1] : null;
const views = viewsArg ? JSON.parse(fs.readFileSync(viewsArg, 'utf8')) : DEFAULT_VIEWS;
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  ...CHROME,
  headless: true,
  args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
// agents save files while this runs; without the HMR socket the page never reloads mid-shoot
await page.addInitScript(() => { const WS = window.WebSocket; window.WebSocket = function (url, p) { return /vite-hmr|token=/.test(url) || p === 'vite-hmr' ? Object.assign(new EventTarget(), { readyState: 0, send() {}, close() {} }) : new WS(url, p); }; });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/?title=0&check`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__river && window.__river.rig, null, { timeout: 60000 });
// the paper loader stays up while every program compiles; shoot only once it has gone
await page.waitForFunction(() => !document.getElementById('lr-load'), null, { timeout: 120000 });
const loadMs = await page.evaluate(() => Math.round(performance.now()));
console.log('loader gone at', loadMs, 'ms');
await page.waitForTimeout(2500);
for (const v of views) {
  await page.evaluate((v) => {
    const z = window.__river;
    if (v.season != null) z.env.setSeason(v.season);
    if (v.weather) z.env.setWeather(v.weather);
    if (v.hours != null) z.env.setHours(v.hours, true);
    const r = z.rig;
    if (v.target) { r.goal.set(...v.target); r.target.set(...v.target); }
    if (v.yaw != null) { r.yaw = r.yawGoal = v.yaw; }
    if (v.dist != null) { r.dist = r.distGoal = v.dist; }
    r.pitchBias = r.pitchBiasGoal = v.pitchBias ?? 0;
    if (v.eval) (0, eval)(v.eval);
  }, v);
  await page.waitForTimeout(v.settle ?? 3500);
  const file = path.join(outDir, v.name + '.png');
  await page.screenshot({ path: file });
  const info = await page.evaluate(() => { const i = window.__river.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, scale: window.__river.pipe.scale ?? null }; });
  console.log('wrote', file, JSON.stringify(info));
}
if (errors.length) console.log('PAGE ERRORS:\n' + [...new Set(errors)].slice(0, 20).join('\n'));
await browser.close();
