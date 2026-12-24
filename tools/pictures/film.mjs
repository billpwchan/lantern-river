// node tools/pictures/film.mjs URL OUT [W H FPS]: the film at the top of the README. Every frame is the game's own, on a
// clock that waits for it (test/stage.mjs), so none is dropped whatever the machine. SHOTS=stroke,river,house
// OUT/<shot>/0001.jpg …; tools/pictures/film.sh cuts them together.
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from '../../test/browser.mjs';
import { stage } from '../../test/stage.mjs';

const [URL_ = 'http://127.0.0.1:5196/', OUT = 'shots/film', W = 1920, H = 1080, FPS = 30] = process.argv.slice(2);

// begin(z) once, frame(z, i, n) before each frame; both run in the page
const SHOTS = {
  // the hand goes from lamp to lamp along the first street, as a player's would
  stroke: {
    query: 'fresh=1&title=0&h=19.25&rate=0', secs: 6,
    begin(z) {
      // (the eye goes down to the water, the light under the eaves settles)
      z.env.setHours(19.25, true); z.setTool('flame'); z.hud.show(false);
      const c = z.renderer.domElement, V = new z.THREE.Vector3(), W = innerWidth, H = innerHeight;
      const ev = (t, x, y, b) => c.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: t === 'pointermove' ? -1 : 0, buttons: b, bubbles: true }));
      const see = (n) => { V.set(n.x, n.y, n.z).project(z.camera); return V.z < 1 ? { x: (V.x + 1) / 2 * W, y: (1 - V.y) / 2 * H, n } : null; };
      const h = window.__hand = { x: W * 0.36, y: H * 0.62, vx: 0, vy: 0, down: false };
      ev('pointermove', h.x, h.y, 0);
      h.go = (i) => {
        if (i < 20) return ev('pointermove', h.x, h.y, 0);
        if (!h.down) { h.down = true; ev('pointerdown', h.x, h.y, 1); }
        let best = null, bd = 1e9;
        for (const S of z.flame.sites.values()) if (S.ready && !S.lit) for (const n of S.nodes) if (!n.lit) { const p = see(n); if (!p || p.x < W * 0.04 || p.x > W * 0.96 || p.y < H * 0.05 || p.y > H * 0.92) continue; const d = Math.hypot(p.x - h.x, p.y - h.y); if (d < bd) { bd = d; best = p; } }
        const tx = best?.x ?? h.x, ty = best?.y ?? h.y, k = 0.2, most = W * 0.02;
        h.vx += ((tx - h.x) * k - h.vx) * 0.35; h.vy += ((ty - h.y) * k - h.vy) * 0.35;
        const s = Math.min(1, most / (Math.hypot(h.vx, h.vy) || 1)); h.x += h.vx * s; h.y += h.vy * s;
        ev('pointermove', h.x, h.y, 1);
      };
    },
    frame(z, i) { window.__hand.go(i); },
  },
  // the whole river from above, from the landing outwards
  river: {
    query: 'fresh=1&title=0&h=20.4&rate=0', secs: 4.2,
    begin(z) {
      z.hud.show(false); z.setTool(null); z.flame.load(null); const r = z.rig; r.goal.set(-22, 1.2, 2); r.target.copy(r.goal); r.yaw = r.yawGoal = 1.15; r.dist = r.distGoal = 96; r.pitchBias = r.pitchBiasGoal = 0;
      z.env.setHours(20.4, true); z.flame.runFrom(8, -4, 27, 1e5);
    },
    frame(z, i, n) { if (!i) z.flame.runFrom(8, -4, 27, z.clock.b + 0.4); const u = i / n, r = z.rig; r.yaw = r.yawGoal = 1.15 - 0.05 * u; r.dist = r.distGoal = 96 - 6 * u; },
  },
  // one house, put up in four seconds
  house: {
    query: 'apart=house', secs: 3.6,
    begin(z) { z.apart.go('house', true); document.querySelector('.lr-apart').style.visibility = 'hidden'; z.apart.set(0); const r = z.rig, y = r.yawGoal; r.goal.x += Math.cos(y) * 3; r.goal.z -= Math.sin(y) * 3; r.target.copy(r.goal); r.dist = r.distGoal = 26; },
    frame(z, i, n) { const u = i / (n - 8); z.apart.set(Math.min(1, u) * 0.9); },
  },
};

async function take(name) {
  const S = SHOTS[name], dir = `${OUT}/${name}`; mkdirSync(dir, { recursive: true });
  const { page, close, errors } = await launch({ width: +W, height: +H });
  await page.addInitScript(stage);
  await page.goto(new URL('?' + S.query, URL_).href);
  await page.waitForFunction(() => window.__stage.z()?.pipe.warmed && !document.getElementById('lr-load') && (!/apart/.test(location.search) || window.__river.apart?.pages), null, { timeout: 120000 });
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
  await page.evaluate((b) => { __stage.curtain(); const z = __stage.z(); z.pipe.setScale?.(1); __stage.step(20); (0, eval)(`(${b})`)(z); }, String(S.begin).replace(/^begin/, 'function'));
  await page.evaluate(() => __stage.settle());
  // (the eye measures the light a few frames behind the picture: a few at a time, then, until it has settled)
  for (let i = 0; i < 110; i++) { await page.evaluate(() => __stage.step(4)); await page.waitForTimeout(4); }
  const n = Math.round(S.secs * FPS);
  for (let i = 0; i < n; i++) {
    const b = await page.evaluate(([f, i, n, k]) => { const z = __stage.z(); (window.__frame ??= (0, eval)(`(${f})`))(z, i, n); __stage.step(k); return z.renderer.domElement.toDataURL('image/jpeg', 0.95).slice(23); }, [String(S.frame).replace(/^frame/, 'function'), i, n, 60 / FPS]);
    writeFileSync(`${dir}/${String(i + 1).padStart(4, '0')}.jpg`, Buffer.from(b, 'base64'));
  }
  console.log(name, n, 'frames; console', errors.length ? errors.slice(0, 4) : 'clean');
  await close();
}
await Promise.all((process.env.SHOTS?.split(',') ?? Object.keys(SHOTS)).map(take));
