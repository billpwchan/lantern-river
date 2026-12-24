// node tools/pictures/card.mjs URL: the picture a link to the game unfolds into (public/og.jpg) and the one GitHub shows for
// the repository (docs/card.jpg, set by hand under Settings, Social preview). The view of the title, every lamp burning.
import { launch } from '../../test/browser.mjs';

const URL_ = process.argv[2] ?? 'http://127.0.0.1:5196/';
for (const [out, W, H] of [['public/og.jpg', 1200, 630], ['docs/card.jpg', 1280, 640]]) {
  const { page, errors, close } = await launch({ width: W, height: H, dpr: 1 });
  await page.goto(new URL('?fresh&title=0&h=19.05&w=clear&rate=0', URL_).href);
  await page.waitForFunction(() => window.__river?.pipe.warmed && !document.getElementById('lr-load'), null, { timeout: 120000 });
  await page.evaluate(() => {
    const r = window.__river, g = r.rig;
    r.hud.show(false); r.flame.load(null);
    g.goal.set(-15, 1.2, -3); g.target.copy(g.goal); g.yaw = g.yawGoal = 1.4; g.dist = g.distGoal = 48; g.pitchBias = g.pitchBiasGoal = -0.05;
    const card = document.createElement('div');
    card.style.cssText = 'position:fixed;inset:0;z-index:99;color:#f3e8d2;background:linear-gradient(90deg,rgba(12,16,26,.42),rgba(12,16,26,0) 42%)';
    card.innerHTML = `<div class="lr-wm" style="left:7.2vw;top:47%;height:64vh"><div class="lr-wm-ink" style="background:currentColor"></div><div class="lr-wm-seal"></div></div>
      <div style="position:absolute;left:7.2vw;bottom:6.4vh;font:500 34px/1 'Cormorant Garamond',serif;letter-spacing:.04em">Lantern River</div>`;
    document.body.append(card);
  });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: out, type: 'jpeg', quality: 88 });
  console.log(out, errors.length ? errors.slice(0, 3) : 'clean');
  await close();
}
