// node test/same.mjs OLD_URL NEW_URL [OUT]
// Do two builds draw the same town? For a change that should change nothing (moving, renaming, splitting code).
// Both pages run on a clock and a chance of their own: time moves only when this script says so and Math.random is
// seeded, so frame n of one is frame n of the other. Every scene is compared pixel by pixel, and what stands in the
// town (geometry, instances, shader sources) by digest. A second pair of pages does things: builds, raises, plants,
// takes down, undoes, rows, lights, holds the festivals and the finale, and compares the town's own account as well.
// Pictures that differ are written to OUT. ONLY=look or ONLY=act runs one half; SAY=1 prints what the acts returned.
import fs from 'node:fs';
import { launch } from './browser.mjs';
import { stage } from './stage.mjs';

const [OLD, NEW, OUT = 'shots/same'] = process.argv.slice(2);
if (!NEW) { console.error('node test/same.mjs OLD_URL NEW_URL [OUT]'); process.exit(2); }
const SCENES = [
  { name: 'dusk, dark town', hours: 18.6, at: [-14, 1.2, -4], yaw: 1.3, dist: 48 },
  { name: 'landing, night, lit', light: true, hours: 21, at: [-5, 1.2, -12], yaw: 0.95, dist: 40 },
  { name: 'street by day', hours: 10, at: [-12, 1.2, -16], yaw: 0.35, dist: 18 },
  { name: 'from above, night', hours: 22, at: [-10, 1.2, 10], yaw: 1.3, dist: 150 },
  { name: 'stage, summer rain', hours: 15, season: 1, weather: 'rain', at: [-60, 1.2, -12], yaw: 2.4, dist: 30 },
  { name: 'fields, autumn', hours: 16.5, season: 2, weather: 'clear', at: [30, 1.2, 60], yaw: 0.2, dist: 45 },
  { name: 'pagoda, snow', hours: 9, season: 3, weather: 'snow', at: [-100, 1.2, -40], yaw: 1.9, dist: 60 },
  { name: 'south creek, spring', hours: 7.5, season: 0, weather: 'clear', at: [4, 1.2, 40], yaw: 2.8, dist: 26 },
];
// what is done, and the frames that go by before the picture (z: the page's __river; it returns what it wants compared)
const ACTS = [
  { name: 'every piece built', frames: 500, f: (z) => { const out = []; z.flame.load(null); z.env.setHours(20.5, true); for (const it of z.game.catalog()) { if (it.plant || !it.spec) continue; z.game.eco.give({ wood: 900, brick: 900, rice: 900, silver: 900 }, 'test'); const spec = it.spec(4321), s = z.game.suggestSpot(it.id, { spec, near: { x: 5, z: 5 } })[0], r = s && z.game.build(it.id, s.f, spec); out.push([it.id, !!s, r?.ok, r?.reason?.code]); } return out; } },
  { name: 'every piece raised twice', frames: 700, f: (z) => { const out = []; const seen = new Set(); for (const b of [...z.town.buildings]) { const k = `${b.piece ?? b.type}:${b.tier ?? b.spec.tier}:${b.spec.shop}`; if (seen.has(k)) continue; seen.add(k); for (let i = 0; i < 2; i++) { z.game.eco.give({ wood: 900, brick: 900, rice: 900, silver: 900 }, 'test'); const r = z.game.upgrade(b); out.push([b.id, k, r?.ok, r?.reason?.code]); } } return out; } },
  { name: 'trees planted, one house down, undone twice, one redone', frames: 300, f: (z) => { const out = []; for (const it of z.game.catalog()) { if (!it.plant && it.cat !== 'plant') continue; const s = z.game.suggestSpot(it.id, { near: { x: -10, z: 5 } })[0]; if (s) out.push([it.id, z.game.plant(it.id, s.x, s.z)?.ok]); } const b = z.town.buildings.filter((q) => q.piece).pop(); out.push(z.game.demolish(b)?.ok); z.game.undo(); z.game.undo(); z.game.redo(); return out; } },
  { name: 'in the boat', frames: 240, f: (z) => { z.setTool(null); return [z.play.boat.enter(), z.play.mode]; } },
  { name: 'ashore', frames: 200, f: (z) => { return [z.play.boat.leave(), z.play.mode]; } },
  ...['yuanxiao', 'duanwu', 'zhongqiu', 'chuxi'].map((id) => ({ name: 'festival ' + id, frames: 1000, id, f: (z, id) => { return z.play.festival.start(id, { force: true }); }, after: (z) => { z.play.festival.leave(); __stage.step(420); return z.play.mode; } })),
];

async function open(url) {
  const { page, close, errors } = await launch({ width: 1280, height: 720 });
  await page.addInitScript(stage);
  const u = new URL(url); u.searchParams.set('fresh', '1'); u.searchParams.set('title', '0'); u.searchParams.set('rate', '0');
  await page.goto(u.href);
  await page.waitForFunction(() => window.__stage.z() && document.querySelector('[id$="-load"].done, body:not(:has([id$="-load"]))'), null, { timeout: 90000 });
  // the sharper pictures and the rest of the sounds come in behind the player's back: let them all in first
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
  return { page, close, errors, stand: await page.evaluate(() => { __stage.curtain(); __stage.step(2); return __stage.stand(); }) };
}
async function look(url) {
  const { page, close, errors, stand } = await open(url), pictures = [];
  for (const s of SCENES) pictures.push(await page.evaluate((s) => {
    const z = __stage.z(), r = z.rig;
    if (s.light) z.flame.load(null);
    if (s.season != null) z.env.setSeason(s.season);
    if (s.weather) z.env.setWeather(s.weather);
    z.env.setHours(s.hours, true);
    r.goal.set(...s.at); r.target.set(...s.at); r.yaw = r.yawGoal = s.yaw; r.dist = r.distGoal = s.dist; r.pitchBias = r.pitchBiasGoal = 0;
    __stage.settle(); __stage.step(45); return __stage.picture();
  }, s));
  await close(); return { stand, pictures, errors };
}
async function act(url) {
  const { page, close, errors } = await open(url), pictures = [];
  for (const s of ACTS) pictures.push(await page.evaluate(([f, after, id, frames]) => {
    const z = __stage.z(), said = [(0, eval)(f)(z, id)];
    __stage.step(frames); const p = __stage.picture();
    if (after) said.push((0, eval)(after)(z));
    said.push(z.town.buildings.map((b) => [b.id, z.town.describe(b)]), z.game.lamps, z.game.eco.serialize?.() ?? null);
    return { ...p, said: JSON.stringify(said) };
  }, [String(s.f), s.after && String(s.after), s.id, s.frames]));
  await close(); return { pictures, errors };
}

const none = { stand: { geometry: [], shaders: [] }, pictures: [], errors: [] }, half = (n, f, u) => ((process.env.ONLY ?? n) === n ? f(u) : none);
const [a, b, c, d] = await Promise.all([half('look', look, OLD), half('look', look, NEW), half('act', act, OLD), half('act', act, NEW)]);
let bad = 0;
for (const k of ['geometry', 'shaders']) {
  const only = (p, q) => { const m = new Map(); q.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)); return p.filter((x) => { const n = m.get(x) ?? 0; if (n) m.set(x, n - 1); return !n; }); };
  const gone = only(a.stand[k], b.stand[k]), come = only(b.stand[k], a.stand[k]);
  bad += gone.length + come.length;
  console.log(`${k}: ${a.stand[k].length} and ${b.stand[k].length}, ${gone.length + come.length ? `${gone.length} only in the old, ${come.length} only in the new` : 'the same'}`);
  if (k === 'shaders' && gone.length) told(gone, come);
  for (const x of [...gone.slice(0, 4).map((x) => '  - ' + x), ...come.slice(0, 4).map((x) => '  + ' + x)]) console.log(x.slice(0, 200));
}
for (const [L, A, B] of [[SCENES, a, b], [ACTS, c, d]]) for (let i = 0; i < A.pictures.length; i++) {
  const p = A.pictures[i], q = B.pictures[i], n = L[i].name;
  if (process.env.SAY && p.said) console.log('  ' + JSON.stringify(JSON.parse(p.said)[0]).slice(0, 700));
  if (p.said !== q.said) { bad++; let k = 0; while (p.said[k] === q.said[k]) k++; console.log(`${n}: what happened differs\n  old: …${p.said.slice(Math.max(0, k - 60), k + 100)}\n  new: …${q.said.slice(Math.max(0, k - 60), k + 100)}`); }
  if (p.hash === q.hash) { console.log(`${n}: the same`); if (process.env.KEEP) save(n, 'new', Buffer.from(q.px, 'base64'), q); continue; }
  const x = Buffer.from(p.px, 'base64'), y = Buffer.from(q.px, 'base64'); let far = 0, top = 0;
  for (let j = 0; j < x.length; j++) { const d = Math.abs(x[j] - y[j]); if (d > top) top = d; if (d > 8) far++; }
  if (far) bad++;
  console.log(`${n}: ${(100 * far / (p.w * p.h)).toFixed(3)}% of the picture differs by more than 8, at most ${top}`);
  if (far) { save(n, 'old', x, p); save(n, 'new', y, p); }
}
// the lines in which the first shader of the old differs from the nearest of the new
function told(gone, come) {
  const L = a.stand.text[gone[0]].split('\n'); let best = null, n = 1e9;
  for (const c of come) { const M = b.stand.text[c].split('\n'), d = L.filter((l, i) => l !== M[i]).length; if (M.length === L.length && d < n) { n = d; best = M; } }
  if (best) L.forEach((l, i) => { if (l !== best[i] && n-- > 0) console.log(`  old: ${l.trim().slice(0, 150)}\n  new: ${best[i].trim().slice(0, 150)}`); });
}
function save(n, t, r, { w, h }) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/${n.replace(/\W+/g, '-')}-${t}.ppm`, Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), flip(r, w, h)])); }
function flip(r, w, h) { const o = Buffer.alloc(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, j = (y * w + x) * 3; o[j] = r[i]; o[j + 1] = r[i + 1]; o[j + 2] = r[i + 2]; } return o; }
for (const [n, r] of [['old', a], ['new', b], ['old, acting', c], ['new, acting', d]]) if (r.errors.length) { bad++; console.log(`${n} page errors:`, r.errors.slice(0, 5)); }
console.log(bad ? 'NOT THE SAME' : 'THE SAME TOWN');
process.exit(bad ? 1 : 0);
