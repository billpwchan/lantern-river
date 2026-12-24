// The town taken apart (?apart): seven looks at how the picture is made, in the picture itself. Some pages have a line to
// drag across the view, one layer missing to the left of it; others a slider that is a clock. The frame is drawn twice
// on the pages with a line, once without the layer and once whole, so the exposure and the reflections agree; nothing
// here is known to the shaders. The guide in docs/guide goes with it, a chapter to a page.
import './apart.css';
import * as THREE from 'three';
import { DARK } from '../engine/lit-map.js';
import { U, WAKE_N, WAKE_SPAN } from '../engine/uniforms.js';
import { houseTier } from '../town/house/plan.js';
import { PIECE } from '../game/catalog.js';
import { el, btn, still, clamp, cnBig } from './parts.js';

const T = {
  zh: { title: '拆开看', out: '回到灯河', next: '下一页', prev: '上一页', how: '细讲这一页', whole: '完整', lang: 'EN', langAria: 'English' },
  en: { title: 'Taken apart', out: 'Play', next: 'Next', prev: 'Previous', how: 'How it works', whole: 'whole', lang: '中', langAria: '中文' },
};
const nn = (n) => Math.round(n).toLocaleString('en');

// off(w): takes the layer away and returns what puts it back. slide(w, k): k 0..1
const PAGES = [
  {
    id: 'house', guide: '01-a-house-is-a-list', hours: 16.6, dist: 29, yaw: 0.42,
    zh: ['一座宅子，@件构件', '这里没有模型文件。宅子是一张清单：一根柱、一扇窗、一行瓦，每件只记着自己几时落位。往回拖，时间就倒着走。'],
    en: ['One house, @ pieces', 'There is no model file. A house is a list: a post, a window, a row of tiles, each with the second it is put in place. Drag back and time runs backwards.'],
    enter(w) {
      const { town, clock } = w;
      if (!w.apart.house) {
        // ?apart=house&piece=well&h=20.5: any other building on the same bench, at any hour, for whoever is making one
        // (CONTRIBUTING.md)
        const P = PIECE[new URLSearchParams(location.search).get('piece')], own = P?.type ? P : null;
        const spec = own ? own.spec(77) : houseTier(77, 4), s = openPlot(w, spec, own?.id), t0 = clock.b + 1;
        const rec = town.place(own?.type ?? 'house', s.f, spec, t0);
        town.name(rec, 'p'); rec.piece = own?.id ?? 'house'; rec.tier = own ? 1 : 4;
        w.flame.load(null); // its lamps burn like the rest
        w.apart.house = { rec, t0, dur: rec.dur, n: rec.inst.length / 2, own };
      }
      const { rec, n, own } = w.apart.house;
      return { at: rec, n, own, hours: own && w.apart.hours, dist: own ? clamp(Math.max(rec.fp.hx, rec.fp.hz, (rec.top - rec.y) * 0.55) * 4.4, 9, 60) : 0 };
    },
    slide(w, k) { const h = w.apart.house; return h.t0 + k * (h.dur + 0.4); }, secs: 7, start: 1,
  },
  {
    id: 'pools', guide: '02-one-list-to-a-kind', hours: 11, at: [-14, 1.2, -14], yaw: 0.7, dist: 62, missing: { zh: '一种颜色是一种料', en: 'one colour, one surface' },
    zh: ['全镇@件，#张清单', '形状和用料都一样的构件排在同一张清单里，显卡一口气画完。再盖十座房子，清单还是这几张。左边一种颜色就是一种料。'],
    en: ['@ pieces, # lists', 'Pieces of the same shape and surface stand in one list, and the graphics card draws a list in one go. Ten more houses add no lists. On the left, one colour is one surface.'],
    enter(w) { const P = Object.values(w.kit.pools); return { n: P.reduce((a, p) => a + p.mesh.count - p.freed.length, 0) - (w.apart.house?.n ?? 0), m: P.filter((p) => p.mesh.count > p.freed.length).length }; },
    off(w) {
      const L = Object.values(w.kit.materials), was = L.map((m) => [m.emissive.getHex(), m.emissiveIntensity]), sun = U.uSunCol.value.clone(), a = U.uAmbUp.value.clone(), b = U.uAmbDown.value.clone();
      L.forEach((m, i) => { m.emissive.setHSL((i * 0.381966) % 1, 0.78, 0.42); m.emissiveIntensity = 1.15; });
      w.sun.intensity *= 0.35; U.uSunCol.value.multiplyScalar(0.35); U.uAmbUp.value.multiplyScalar(0.35); U.uAmbDown.value.multiplyScalar(0.35);
      return () => { L.forEach((m, i) => { m.emissive.setHex(was[i][0]); m.emissiveIntensity = was[i][1]; }); w.sun.intensity /= 0.35; U.uSunCol.value.copy(sun); U.uAmbUp.value.copy(a); U.uAmbDown.value.copy(b); };
    },
  },
  {
    id: 'when', guide: '03-the-town-remembers-when', hours: 20.4, at: [-22, 1.2, 2], yaw: 1.15, dist: 96, map: true,
    zh: ['镇子记得每一处是几时亮的', '一张图记着每一小块地被点亮的那一秒，窗、灯、墙和水面都照着它算自己有多亮。拖回去，灯就沿着河一路退回来。'],
    en: ['The town remembers when', 'One picture holds, for every patch of ground, the second it was lit. Windows, lamps, walls and water all read their brightness from it. Drag back and the light runs home along the river.'],
    enter(w) { const t = (w.apart.lit ??= Math.max(clockOf(w), 30) + 40); w.flame.runFrom(6, -6, 9, t); return {}; },
    leave(w) { w.flame.load(null); },
    slide(w, k) { return w.apart.lit - 0.5 + k * 19; }, secs: 11, start: 1,
  },
  {
    id: 'shadows', guide: '04-every-lamp-casts-a-shadow', hours: 20.6, at: [-44.6, 1.3, -16.9], yaw: 0.6, dist: 14, missing: { zh: '光穿墙而过', en: 'light goes through walls' },
    zh: ['每盏灯都有自己的影子', '左边的灯光穿过屋檐，把隔壁的白墙也照成了橙色。右边近处每盏灯都存着一小幅四周的画，挡在灯前的东西，后面就是暗的。'],
    en: ['Every lamp casts a shadow', 'On the left the light passes through the eaves and turns the white wall next door orange. On the right each lamp near you keeps a small picture of what stands around it, and what stands in its way is dark behind.'],
    off() { const w = U.uShade.value.w; U.uShade.value.w = 0; return () => { U.uShade.value.w = w; }; },
  },
  {
    id: 'bounce', guide: '05-how-much-sky', hours: 15.6, at: [9.1, 1.3, -9.3], yaw: 0.34, dist: 14, missing: { zh: '天光处处一样', en: 'the same sky everywhere' },
    zh: ['檐下看得见多少天', '左边哪里都罩着一样多的天光，廊棚底下发蓝、发平。右边每个地方只收自己看得见的那片天，再加上晒着太阳的石板送回来的一点暖光。'],
    en: ['How much sky an eave can see', 'On the left every place gets the same share of the sky, and the gallery looks blue and flat. On the right each spot gets only the sky it can see, and the warm light that sunlit paving sends back up.'],
    off(w) { w.pipe.giOff = true; const ao = w.pipe.ao; w.pipe.ao = false; return () => { w.pipe.giOff = false; w.pipe.ao = ao; }; },
  },
  {
    id: 'mirror', guide: '06-the-town-in-the-water', hours: 19.6, at: [-20, 1.2, 0], yaw: 1.42, dist: 44, missing: { zh: '没有倒影的水', en: 'water without its mirror' },
    zh: ['水里还有一座镇子', '从水面下往上，把镇子用粗一些的构件再画一遍，再让波纹把它揉碎。右边一半的画面都是它。'],
    en: ['A second town in the water', 'The town is drawn once more from below the surface, in coarser pieces, and the ripples break it up. It is half of the picture on the right.'],
    off(w, o) {
      const u = o.water.uniforms, t = u.tReflect.value; u.tReflect.value = (w.apart.black ??= blank());
      return () => { u.tReflect.value = t; };
    },
  },
  {
    id: 'air', guide: '07-air-and-film', hours: 21, at: [-34, 1.2, -2], yaw: 1.3, dist: 70, weather: 'mist', missing: { zh: '没有空气', en: 'no air' },
    zh: ['灯与灯之间，是空气', '左边干净得像玻璃柜里的模型。右边有河上的薄雾、灯周围的光晕、远处慢慢淡去的屋顶，还有一条像胶片的明暗曲线。'],
    en: ['Between the lamps there is air', 'The left is as clean as a model in a glass case. The right has the mist off the river, the glow around each lamp, and roofs that fade with distance.'],
    off(w) {
      const f = U.uFogParams.value, x = f.x, y = f.y, post = w.pipe.post, cu = post.composite.uniforms, bloom = cu.uBloom.value, lit = post.lit, ao = w.pipe.ao;
      f.x = f.y = 0; cu.uBloom.value = 0; w.pipe.ao = false; post.lit = () => { cu.uAir.value = 0; };
      const g = w.pipe.lamps?.glow?.mesh, seen = g?.visible; if (g) g.visible = false;
      return () => { f.x = x; f.y = y; cu.uBloom.value = bloom; w.pipe.ao = ao; delete post.lit; if (post.lit !== lit) post.lit = lit; if (g) g.visible = seen; };
    },
  },
];
// a plot on the water that can be looked at from across it with nothing in between
function openPlot({ game, town }, spec, id = 'house') {
  const L = game.suggestSpot(id, { spec, near: { x: 0, z: 20 }, count: 60 });
  const room = (s) => { let r = 60; for (const d of innerWidth < innerHeight ? [14, 22, 30, 38] : [12, 18, 24, 29]) for (const b of town.buildings) if (b.type !== 'bridge') r = Math.min(r, Math.hypot(b.x - s.x - Math.sin(s.yaw + 0.45) * d, b.z - s.z - Math.cos(s.yaw + 0.45) * d) - Math.max(b.fp.hx, b.fp.hz)); return r; };
  return L.filter((s) => s.f.canal).sort((a, b) => room(b) - room(a))[0] ?? L[0];
}
const clockOf = (w) => w.clock.b;
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };

export function openApart(w, first) {
  w.apart = { hours: +new URLSearchParams(location.search).get('h') || 0 };
  const { pipe, rig, env, game, clock, hud, renderer } = w;
  let lang = hud.lang === 'en' ? 'en' : 'zh', page = null, i = -1, cut = 0.5, k = 1, auto = null, held = false;
  hud.show(false); w.setTool(null); w.flame.load(null); game.hold(true);
  rig.enabled = true;

  // ---- the clock: on a page with a slider the town's build clock is the slider
  let real = clock.b, at = null;
  Object.defineProperty(clock, 'b', { get: () => at ?? real, set: (v) => { if (at == null) real = v; } });

  // ---- the frame, twice where a line stands in it
  const draw = pipe.render, V = new THREE.Vector2();
  let bare = false; // the layer away from the whole picture (test/passes.mjs)
  pipe.render = function (scene, camera, opts) {
    if (page?.off && bare) { const back = page.off(w, opts); draw.call(this, scene, camera, opts); return back(); }
    if (!page?.off || cut <= 0) return draw.call(this, scene, camera, opts);
    const see = this.post.see, was = this._lastT;
    this.mirrorEvery = 1;
    // (the eye does not follow the picture that lacks something, or the two halves would drift apart)
    this.post.see = (rt) => see.call(this.post, rt, 0);
    const back = page.off(w, opts);
    draw.call(this, scene, camera, opts);
    back(); this.post.see = see; this._lastT = was;
    renderer.getSize(V);
    renderer.setScissorTest(true); renderer.setScissor(Math.round(V.x * cut), 0, V.x, V.y);
    draw.call(this, scene, camera, opts);
    renderer.setScissorTest(false);
  };

  // ---- the page itself
  const root = el('div', 'lr-apart');
  const line = el('div', 'lr-ap-line', '<i role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100"></i><b class="l"></b><b class="r"></b>');
  const card = el('section', 'lr-ap-card');
  const map = el('canvas', 'lr-ap-map'); map.width = map.height = 148;
  root.append(line, map, card);
  document.body.append(root);

  const S = () => T[lang];
  function write() {
    const P = PAGES[i], f = page.facts, [, p] = P[lang], h = f.own ? (lang === 'zh' ? `${f.own.zh}，@件构件` : `${f.own.en}, @ pieces`) : P[lang][0];
    card.innerHTML = '';
    const top = el('div', 'lr-ap-top', `<span>${S().title}</span>`), nums = el('nav', 'lr-ap-nums');
    PAGES.forEach((q, j) => { const b = btn(j === i ? 'on' : '', lang === 'zh' ? cnBig(j + 1) : String(j + 1), q[lang][0].replace(/[@#]/g, '')); if (j === i) b.setAttribute('aria-current', 'page'); b.addEventListener('click', () => go(j)); nums.append(b); });
    top.append(nums);
    const head = el('h2', '', h.replace('@', ` ${nn(f.n ?? 0)} `).replace('#', ` ${nn(f.m ?? 0)} `).trim()), text = el('p', '', p);
    card.append(top, head, text);
    if (P.slide) {
      const s = el('input', 'lr-ap-slide'); s.type = 'range'; s.min = 0; s.max = 1; s.step = 0.001; s.value = k; s.setAttribute('aria-label', head.textContent);
      s.addEventListener('input', () => { auto = null; k = +s.value; });
      card.append(s); page.slider = s;
    }
    const foot = el('div', 'lr-ap-foot');
    if (typeof SOURCE === 'string' && SOURCE) { const a = el('a', 'lr-ap-how', S().how); a.href = `${SOURCE}/blob/main/docs/guide/${lang === 'zh' ? 'zh/' : ''}${P.guide}.md`; a.target = '_blank'; a.rel = 'noopener'; foot.append(a); }
    const lg = btn('lr-ap-k', S().lang, S().langAria), x = el('a', 'lr-ap-k', S().out); x.href = location.pathname;
    lg.addEventListener('click', () => { lang = lang === 'zh' ? 'en' : 'zh'; hud.setLang(lang); document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en'; write(); });
    const nx = btn('lr-ap-next', S().next); nx.addEventListener('click', () => go((i + 1) % PAGES.length));
    foot.append(lg, x, nx); card.append(foot);
    line.querySelector('.l').textContent = P.missing?.[lang] ?? ''; line.querySelector('.r').textContent = S().whole;
    line.querySelector('i').setAttribute('aria-label', head.textContent);
  }

  function go(j, quick = false) {
    if (page) PAGES[i].leave?.(w);
    i = j; at = null;
    const P = PAGES[i];
    env.setSeason(0); env.setWeather(P.weather ?? 'clear'); env.setHours(P.hours, true);
    page = { off: P.off, slider: null, facts: {} };
    const f = page.facts = P.enter?.(w) ?? {}, c = f.at ? [f.at.x, 1.6, f.at.z] : P.at, tall = innerWidth < innerHeight;
    if (f.hours) env.setHours(f.hours, true);
    rig.goal.set(...c);
    // (what is looked at stands clear of the sheet of paper)
    rig.yawGoal = f.at ? f.at.yaw + P.yaw : P.yaw; rig.distGoal = (f.dist || P.dist) * (tall ? 1.45 : 1); rig.pitchBias = rig.pitchBiasGoal = 0; rig.ease = 1;
    { const y = rig.yawGoal, o = rig.distGoal * 0.2; if (tall) { rig.goal.x += Math.sin(y) * o; rig.goal.z += Math.cos(y) * o; } else if (f.at) { rig.goal.x -= Math.cos(y) * o; rig.goal.z += Math.sin(y) * o; } if (f.at) rig.goal.y = tall ? 1.5 : 3; }
    rig.target.copy(rig.goal); rig.yaw = rig.yawGoal; rig.dist = rig.distGoal;
    k = P.start ?? 1; cut = P.off ? (still() || quick ? 0.5 : 0.98) : 0;
    auto = quick || still() ? null : { t: 0 };
    root.classList.toggle('cut', !!P.off); map.classList.toggle('on', !!P.map);
    write();
    history.replaceState(null, '', `${location.pathname}?apart=${P.id}${f.own ? `&piece=${f.own.id}${f.hours ? `&h=${f.hours}` : ''}` : ''}`);
  }

  // ---- the line
  const drag = (e) => { cut = clamp(e.clientX / innerWidth, 0.02, 0.98); };
  // anywhere along the line takes hold of it, and near it while it is still coming in: a hand that goes for a moving thing
  // closes where it was. Asked before the canvas is, so the view does not turn as well
  addEventListener('pointerdown', (e) => {
    if (!PAGES[i].off || e.button || held !== false || card.contains(e.target) || Math.abs(e.clientX - cut * innerWidth) > (auto ? 110 : e.pointerType === 'touch' ? 26 : 14) && e.target !== line.querySelector('i')) return;
    held = e.pointerId; auto = null; drag(e); e.preventDefault(); e.stopPropagation();
  }, true);
  addEventListener('pointermove', (e) => { if (held === e.pointerId) { drag(e); e.stopPropagation(); } }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (held === e.pointerId) held = false; }, true);
  line.querySelector('i').addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key];
    if (d) { auto = null; cut = clamp(cut + d, 0.02, 0.98); e.preventDefault(); e.stopPropagation(); }
  });
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('input')) return;
    if (e.key === 'PageDown' || e.key === ']') go((i + 1) % PAGES.length);
    if (e.key === 'PageUp' || e.key === '[') go((i + PAGES.length - 1) % PAGES.length);
    if (e.key === 'Escape') location.href = location.pathname;
  });

  // ---- the map of when: warm where it burns by now, the edge of the light brightest
  const g2 = map.getContext('2d'), im = g2.createImageData(148, 148);
  let drawn = 0;
  function drawMap(now) {
    if (now - drawn < 60) return; drawn = now;
    const d = w.flame.field.data, reach = 236, t = at ?? real;
    for (let y = 0; y < 148; y++) for (let x = 0; x < 148; x++) {
      const px = ((x / 148 - 0.5) * reach - 14 + WAKE_SPAN / 2) * (WAKE_N / WAKE_SPAN) | 0, pz = ((y / 148 - 0.5) * reach + WAKE_SPAN / 2) * (WAKE_N / WAKE_SPAN) | 0;
      const s = d[(pz * WAKE_N + px) * 2], o = (y * 148 + x) * 4, a = t - s;
      const c = s >= DARK ? [20, 24, 34, 150] : a < 0 ? [70, 74, 92, 235] : [255, 150 + 90 * Math.exp(-a * 0.8), 60 + 150 * Math.exp(-a * 0.8), 255];
      im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = c[3];
    }
    g2.putImageData(im, 0, 0);
  }

  // ---- by itself until it is touched: the line comes in from the right; a slider runs back and up again once
  let last = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000), P = PAGES[i]; last = now;
    if (auto) {
      auto.t += dt;
      if (P.off) { const u = Math.min(1, auto.t / 1.6), e = 1 - Math.pow(1 - u, 3); cut = 0.98 - 0.48 * e; if (u >= 1) auto = null; }
      else { const u = auto.t - 0.8, d = 1.4; k = u < 0 ? 1 : u < d ? 1 - (u / d) ** 2 * (3 - 2 * u / d) : Math.min(1, (u - d - 0.5) / P.secs); k = Math.max(0, k); if (u - d - 0.5 > P.secs) auto = null; }
    }
    at = P.slide ? P.slide(w, k) : null;
    if (page.slider && document.activeElement !== page.slider) page.slider.value = k; else if (page.slider && auto) page.slider.value = k;
    if (P.off) { line.style.transform = `translateX(${(cut * innerWidth).toFixed(1)}px)`; line.firstChild.setAttribute('aria-valuenow', Math.round(cut * 100)); }
    if (P.map) drawMap(now);
  };
  w.apart.go = (id, q) => go(Math.max(0, PAGES.findIndex((p) => p.id === id)), q); w.apart.set = (v) => { auto = null; if (PAGES[i].off) cut = v; else k = v; }; w.apart.pages = PAGES.map((p) => p.id); w.apart.bare = (on) => { bare = on; };
  w.apart.go(first, false);
  requestAnimationFrame(tick);
  requestAnimationFrame(() => root.classList.add('on'));
}
