// The taken-apart view (?apart) with a real pointer, finger and keyboard: node test/apart.mjs URL [desk|phone|wide] [PICTURES]
import { launch } from './browser.mjs';

const [url = 'http://127.0.0.1:5196/', size = 'desk', out] = process.argv.slice(2);
const [width, height, touch] = { desk: [1440, 810, false], phone: [390, 844, true], wide: [844, 390, true] }[size];
const { page, context, errors, close } = await launch({ width, height, touch });
const bad = [], ok = (what, yes, more = '') => { console.log(`${yes ? 'ok ' : 'NO '} ${what} ${more}`); if (!yes) bad.push(what); };
const sleep = (ms) => page.waitForTimeout(ms);
const pic = (n) => out && page.screenshot({ path: `${out}/${size}-${n}.jpg`, type: 'jpeg', quality: 86 });
const cdp = touch ? await context.newCDPSession(page) : null;
const press = async (loc) => (touch ? loc.tap() : loc.click());
async function drag(x0, y0, x1, y1) {
  if (!touch) { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 12 }); await page.mouse.up(); return; }
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', x0, y0); for (let i = 1; i <= 12; i++) { await send('touchMove', x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12); await sleep(16); } await send('touchEnd');
}

// from the title, the way a visitor comes, by a link that asks for English
await page.goto(`${url}?lang=en`);
await page.waitForSelector('.lr-title.ready', { timeout: 60000 });
ok('?lang=en opens in English', await page.evaluate(() => document.documentElement.lang === 'en' && !location.search));
await sleep(2200); await pic('title');
await press(page.locator('.lr-title-links a').first());
await page.waitForFunction(() => window.__river?.apart?.pages && document.querySelector('.lr-apart.on'), null, { timeout: 60000 });
ok('the title leads here', true);
const title = () => page.locator('.lr-ap-card h2').textContent();
const fits = () => page.evaluate(() => { const c = document.querySelector('.lr-ap-card'), r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && c.scrollHeight <= c.clientHeight + 1 && [...c.querySelectorAll('a,button')].every((b) => { const q = b.getBoundingClientRect(); return q.right <= r.right && q.bottom <= r.bottom; }); });
const seen = new Set();
for (let i = 0; i < 7; i++) {
  await sleep(500); const t = await title(); seen.add(t);
  ok(`page ${i + 1}`, await fits(), t);
  const h = await page.locator('.lr-ap-line i').boundingBox();
  if (h) {
    if (i) await sleep(1500); // (the first is taken hold of while it is still coming in)
    const a = await page.locator('.lr-ap-line i').boundingBox(), y = a.y + a.height / 2, x = a.x + a.width / 2;
    await drag(x, y, width * 0.8, y); await sleep(250);
    const b = await page.locator('.lr-ap-line i').boundingBox();
    ok('  the line follows the hand', Math.abs(b.x + b.width / 2 - width * 0.8) < 4, `${Math.round(x)} to ${Math.round(b.x + b.width / 2)}`);
  } else {
    const s = await page.locator('.lr-ap-slide').boundingBox(), y = s.y + s.height / 2;
    await drag(s.x + s.width * 0.9, y, s.x + s.width * 0.3, y); await sleep(250);
    const v = +(await page.locator('.lr-ap-slide').inputValue());
    ok('  the slider follows the hand', Math.abs(v - 0.3) < 0.06, String(v));
    await sleep(700); ok('  and stays where it was left', Math.abs(+(await page.locator('.lr-ap-slide').inputValue()) - v) < 1e-6);
  }
  await pic(i + 1);
  await press(page.locator('.lr-ap-next'));
}
ok('seven different pages', seen.size === 7);
await sleep(300); const en = await title();
await press(page.locator('.lr-ap-foot .lr-ap-k').first()); await sleep(200);
ok('the other language', (await title()) !== en && (await fits()), await title());
if (!touch) {
  await page.keyboard.press(']'); await sleep(2200); await page.locator('.lr-ap-line i').focus();
  const a = (await page.locator('.lr-ap-line i').boundingBox()).x; await page.keyboard.press('ArrowLeft');
  let x = a; for (let n = 0; n < 20 && x > a - 20; n++) { await sleep(150); x = (await page.locator('.lr-ap-line i').boundingBox()).x; }
  ok('the line by keyboard', x < a - 20);
}
// and out again, to a town that was never touched
await press(page.locator('.lr-ap-foot a.lr-ap-k')); await page.waitForSelector('.lr-title.ready', { timeout: 60000 });
ok('back at the title, nothing saved', await page.evaluate(() => !Object.keys(localStorage).some((k) => /save|town/.test(k)) && document.querySelectorAll('.lr-lan').length === 1), await page.evaluate(() => Object.keys(localStorage).join(' ')));
ok('the console is clean', !errors.length, errors.slice(0, 3).join('\n'));
await close();
process.exit(bad.length ? 1 : 0);
