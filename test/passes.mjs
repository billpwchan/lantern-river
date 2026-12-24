// node test/passes.mjs URL [W H DPR]: what each page of ?apart costs. The whole frame there, with and without its layer:
// milliseconds of the graphics card by pass (the 10th percentile: other work on the card only ever adds), draw calls,
// triangles and pieces drawn.
import { launch } from './browser.mjs';
const [url = 'http://127.0.0.1:5196/', W = 1920, H = 1080, D = 1] = process.argv.slice(2);
const { page, close } = await launch({ width: +W, height: +H, dpr: +D });
await page.goto(new URL('?apart', url).href);
await page.waitForFunction(() => window.__river?.apart?.pages && !document.getElementById('lr-load'), null, { timeout: 120000 });
console.log(await page.evaluate(() => { const g = __river.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(x.UNMASKED_RENDERER_WEBGL); }), `${W}x${H}@${D}`);
for (const id of await page.evaluate(() => __river.apart.pages)) {
  await page.evaluate((id) => { const z = __river; z.pipe.lockScale = true; z.pipe.setScale(1); z.apart.go(id, true); }, id); await page.waitForTimeout(1200);
  const row = {};
  // the line at the far left: the picture is whole; the layer away for good: what is left
  for (const how of ['whole', 'without']) {
    const r = await page.evaluate(async (how) => {
      const z = __river, P = z.pipe, i = z.renderer.info; z.apart.set(document.querySelector(".lr-apart.cut") ? 0 : 1); z.apart.bare?.(how === 'without');
      P.profiling = true; const G = P.gpu; G.hist = {}; let calls = 0, tri = 0; const auto = i.autoReset, reset = i.reset.bind(i);
      i.reset = () => { calls = Math.max(calls, i.render.calls); tri = Math.max(tri, i.render.triangles); reset(); };
      await new Promise((r) => setTimeout(r, 1500)); i.reset = reset; i.autoReset = auto; P.profiling = false;
      const out = {}; for (const [k, v] of Object.entries(G.p10)) out[k] = +v.toFixed(2);
      let n = 0; for (const p of Object.values(z.kit.pools)) n += p.mesh.count; z.apart.bare?.(false);
      return { out, calls, tri, n };
    }, how);
    row[how] = r;
  }
  const { out, calls, tri, n } = row.whole, sum = (o) => Object.entries(o).filter(([k]) => !k.includes(':') && k !== 'gpu').reduce((a, [, v]) => a + v, 0);
  console.log(`\n${id}: ${sum(out).toFixed(2)} ms, ${calls} calls, ${(tri / 1e6).toFixed(2)} M triangles, ${n} pieces standing`);
  console.log('  ' + Object.entries(out).filter(([k]) => !k.includes(':') && k !== 'gpu').map(([k, v]) => { const w = row.without.out[k]; return `${k} ${v}${w != null && Math.abs(w - v) > 0.05 ? ` (without: ${w})` : ''}`; }).join(', '));
  if (row.without.tri) console.log(`  without: ${sum(row.without.out).toFixed(2)} ms, ${row.without.calls} calls, ${(row.without.tri / 1e6).toFixed(2)} M triangles`);
}
await close();
