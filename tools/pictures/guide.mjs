// node tools/pictures/guide.mjs URL [OUT] [W H DPR TOUCH]: the pictures of docs/guide, taken from the pages of ?apart as anyone can see
// them there. PAGES=house,air for some of them; CARD=1 keeps the sheet of paper in the picture; LANG_=zh.
// PIECE=well: a building on the bench of the first page instead, going up
import { mkdirSync } from 'node:fs';
import { launch } from '../../test/browser.mjs';

const [URL_ = 'http://127.0.0.1:5196/', OUT = 'docs/guide/pictures', W = 1440, H = 810, D = 1, TOUCH] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const { page, close, errors } = await launch({ width: +W, height: +H, dpr: +D, touch: !!TOUCH });
await page.addInitScript((l) => localStorage.setItem('denghe.lang', l), process.env.LANG_ ?? 'en');
const piece = process.env.PIECE;
await page.goto(new URL(piece ? `?apart=house&piece=${piece}` : '?apart', URL_).href);
await page.waitForFunction(() => window.__river?.apart?.pages && !document.getElementById('lr-load'), null, { timeout: 120000 });
if (!process.env.CARD) await page.addStyleTag({ content: '.lr-ap-card, .lr-ap-line i, .lr-ap-line b, .lr-ap-map { visibility: hidden }' });
const want = piece ? ['house'] : process.env.PAGES?.split(','), at = { house: piece ? [0.2, 0.45, 0.7, 1] : [0.12, 0.62], when: [0.3, 0.86] };
for (const id of await page.evaluate(() => __river.apart.pages)) {
  if (want && !want.includes(id)) continue;
  await page.evaluate((id) => __river.apart.go(id, true), id);
  await page.waitForTimeout(2600);
  for (const k of at[id] ?? [0.5]) {
    await page.evaluate((k) => __river.apart.set(k), k); await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${piece ?? id}${at[id] ? '-' + at[id].indexOf(k) : ''}.jpg`, type: 'jpeg', quality: 84 });
  }
}
console.log('console:', errors.length ? errors.slice(0, 6) : 'clean');
await close();
