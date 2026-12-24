// The shelf's pictures of each piece, painted from the pieces themselves by the running game and kept as files
// (src/ui/art/shelf/<id>-<day|night>.webp). Run again when a building's looks change:
//   npx vite --port 5208 & node tools/pictures/shelf.mjs http://127.0.0.1:5208/ [well …]     (all of them, or the ones named)
import { chromium } from 'playwright-core';
import { CHROME } from '../../test/browser.mjs';
import { mkdirSync, unlinkSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
const out = fileURLToPath(new URL('../../src/ui/art/shelf/', import.meta.url)); mkdirSync(out, { recursive: true });
try { execFileSync('cwebp', ['-version'], { stdio: 'ignore' }); } catch { console.error('cwebp is missing (brew install webp)'); process.exit(1); }
const b = await chromium.launch({ ...CHROME, headless: false, args: ['--mute-audio'] });
const page = await b.newPage({ viewport: { width: 1200, height: 700 } });
// (all of them first: the dev server loads the page anew the moment a file changes)
const got = []; await page.exposeFunction('keep', (id, mode, url) => { got.push([id, mode, url]); });
await page.goto(process.argv[2] + '?fresh=1&title=0'); await page.waitForFunction(() => window.__river?.pipe.warmed, null, { timeout: 180000 });
await page.evaluate(() => __river.paintShelf(async (o) => { for (const [id, m] of Object.entries(o)) for (const k of ['day', 'night']) await keep(id, k, m[k].art); }));
await b.close();
const only = process.argv.slice(3);
for (const [id, mode, url] of got) {
  if (only.length && !only.includes(id)) continue;
  const f = `${out}${id}-${mode}`; writeFileSync(f + '.png', Buffer.from(url.split(',')[1], 'base64'));
  execFileSync('cwebp', ['-quiet', '-q', '88', '-alpha_q', '95', '-m', '6', f + '.png', '-o', f + '.webp']); unlinkSync(f + '.png');
}
console.log('painted', (only.length ? only : [...new Set(got.map((g) => g[0]))]).join(' '));
