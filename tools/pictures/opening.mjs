// The two pictures the page opens with (public/opening.js): the river of the title as it stands, and the light
// every lamp would add to it, on black, wide and tall, and where the lamps are in them. Make them again when the title's view or
// the old streets change:   node tools/pictures/opening.mjs [port]      (dev server up; Google Chrome and ImageMagick)
import { chromium } from 'playwright-core';
import { CHROME } from '../../test/browser.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = process.argv[2] ?? 5196, OUT = join(dirname(fileURLToPath(import.meta.url)), '../../public/assets/brand'), TMP = mkdtempSync(join(tmpdir(), 'opening-'));
const b = await chromium.launch({ ...CHROME, headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const lamps = {};
for (const [name, width, height, dpr] of [['wide', 2400, 1080, 1], ['tall', 390, 844, 2]]) {
  const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  await page.goto(`http://127.0.0.1:${PORT}/?fresh=1`);
  await page.waitForFunction(() => window.__river && !document.getElementById('lr-load'), null, { timeout: 90000 });
  await page.addStyleTag({ content: '#lr-title, .lr-hud { display: none !important; }' });
  // the first frame of the title, held still, and none of the lamps asking to be lit yet
  await page.evaluate(() => { const z = window.__river; window.__hold = setInterval(() => { for (const S of z.flame.sites.values()) if (!S.lit) S.ready = false; z.rig.dist = z.rig.distGoal = innerWidth < innerHeight ? 64 : 48; z.rig.yaw = z.rig.yawGoal = 1.4; }, 4); z.pipe.lockScale = true; });
  await page.waitForTimeout(3000);
  const dark = await page.screenshot({ type: 'png' });
  await page.evaluate(() => { const z = window.__river; z.flame.load(null); Object.defineProperty(z.env, 'lampOn', { get: () => 1, set() {} }); });
  await page.waitForTimeout(4000);
  const lit = await page.screenshot({ type: 'png' });
  // lamps that can be seen to light: x from the middle and y from the top, in picture heights
  lamps[name] = await page.evaluate(async ([a, c]) => {
    const z = window.__river, V = z.camera.position.clone(), read = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const q = document.createElement('canvas'); q.width = i.width; q.height = i.height; const g = q.getContext('2d'); g.drawImage(i, 0, 0); return (x, y) => { const d = g.getImageData(Math.max(0, x - 7), Math.max(0, y - 7), 14, 14).data; let s2 = 0; for (let k = 0; k < d.length; k += 4) s2 += d[k]; return (s2 / d.length) * 4; }; };
    const A = await read(a), C = await read(c), k = devicePixelRatio, out = [];
    for (const S of z.flame.sites.values()) for (const n of S.nodes) {
      V.set(n.x, n.y, n.z).project(z.camera);
      if (V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1) continue;
      const x = ((V.x + 1) / 2) * innerWidth, y = ((1 - V.y) / 2) * innerHeight;
      if (C(x * k, y * k) - A(x * k, y * k) > 28) out.push([+((x - innerWidth / 2) / innerHeight).toFixed(3), +(y / innerHeight).toFixed(3)]);
    }
    return out;
  }, [dark.toString('base64'), lit.toString('base64')]);
  // only what is warmer and brighter with the lamps on, a little more than it is: boats and people have moved between
  // the two, and the light on the water goes its own way
  const glow = Buffer.from(await page.evaluate(async ([a, c]) => {
    const px = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const q = document.createElement('canvas'); q.width = i.width; q.height = i.height; const g = q.getContext('2d'); g.drawImage(i, 0, 0); return [q, g, g.getImageData(0, 0, q.width, q.height)]; };
    const [, , A] = await px(a), [q, g, C] = await px(c), d = C.data, e = A.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = Math.max(0, d[i] - e[i]), gr = Math.max(0, d[i + 1] - e[i + 1]), b = Math.max(0, d[i + 2] - e[i + 2]), k = r > 8 ? Math.min(1, Math.max(0, (r - b * 1.05) / r) * 2.2) * 1.5 : 0;
      d[i] = r * k; d[i + 1] = gr * k; d[i + 2] = b * k;
    }
    g.putImageData(C, 0, 0);
    return q.toDataURL('image/png').split(',')[1];
  }, [dark.toString('base64'), lit.toString('base64')]), 'base64');
  for (const [k, png] of [['dark', dark], ['lit', glow]]) {
    writeFileSync(join(TMP, `${name}-${k}.png`), png);
    execFileSync('magick', [join(TMP, `${name}-${k}.png`), '-quality', '72', join(OUT, `open-${name}-${k}.webp`)]);
  }
  await page.close();
}
writeFileSync(join(OUT, 'open.json'), JSON.stringify(lamps));
console.log(Object.fromEntries(Object.entries(lamps).map(([k, v]) => [k, v.length])));
await b.close();
