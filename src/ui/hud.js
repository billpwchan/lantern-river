// 灯河's interface. A player who has just come sees the river and one lamp, and nothing else; every piece below comes
// the moment it is first of use (the game says when: has / reveal), says once what it is, and is quiet after that. At
// rest: top centre the count of the lamps; top left the face of whoever is asking for something; top right the hour;
// bottom centre the two things a hand takes up, the flame and the builder's scroll, never both at once; in the corners
// the chronicle and the picture, the boat and the river lanterns. When nobody moves, even those step back. The boat,
// the net, the festivals, the photo and the finale each take the screen over in their turn. Nothing here writes to the
// DOM in a frame unless what it shows has changed.
import '@fontsource-variable/noto-serif-sc';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import './hud.css';
import './moments.css';
import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { createPhoto } from './photo.js';
import { IC, SEAL, TOUCH, el, btn, still, onScreen } from './parts.js';
import { W, detailOf } from './words.js';
import { createWay } from './row-hint.js';
import { createLight } from './motes.js';
import { createCount } from './count.js';
import { createSlips } from './slips.js';
import { createGuide, whyFar } from './guide.js';
import { createQuarter } from './quarter-name.js';
import { createWish } from './wish.js';
import { createPortraits } from './portraits.js';
import { createFinale } from './finale-scroll.js';
import CANDLE from './art/candle.webp';
import { RING, RING_S, TERMS, SEASONS, WEATHER, RES, CATS, CAT_ICON, FEST_ICON, cnNum, clock, STR } from './hud-words.js';

// linear HDR sky colour to an sRGB css colour at this exposure
function cssColor(v, exp) {
  const f = (x) => {
    x *= exp;
    const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    x = Math.min(1, Math.max(0, (x * (a * x + b)) / (x * (c * x + d) + e)));
    return Math.round((x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055) * 255);
  };
  return `rgb(${f(v.x)},${f(v.y)},${f(v.z)})`;
}

export function createHud(o) {
  const { env, audio, camera, rig } = o;
  let game = null, play = null;
  let lang = document.documentElement.lang === 'en' ? 'en' : 'zh'; // settled in index.html
  const S = () => STR[lang];
  // (a gift of several pieces comes as a list of names)
  const zhen = (x) => { const v = x ? (lang === 'zh' ? x.zh : x.en) ?? x.zh ?? '' : ''; return Array.isArray(v) ? v.join(lang === 'zh' ? '、' : ', ') : v; };
  // what the player has met. A game that does not say has met it all
  const has = (id) => (game?.has ? !!game.has(id) : !!game);
  // the running town, for the few things the constructor is not given (main.js sets it once everything is up)
  const Z = () => o.world;

  const root = el('div', 'lr-hud');
  // every control answers with the same soft click, once per press however many handlers ask for it
  let lastSnd = 0;
  const clickSnd = () => { const t = performance.now(); if (t - lastSnd > 60) { lastSnd = t; audio?.click?.(); } };
  root.addEventListener('click', (e) => { const b = e.target.closest?.('button, [role=button]'); if (b && !b.disabled) clickSnd(); });
  root.style.setProperty('--seal', `url(${new URL(SEAL, document.baseURI)})`); // (whole: a built style sheet lies in a folder of its own)
  if (TOUCH) root.classList.add('touch');
  document.body.appendChild(root);
  root.append(el('div', 'lr-mist top'), el('div', 'lr-mist bottom'));
  // one scale for the clusters, from the window: 1 at 1440 × 820, up to 1.2 on a large display, down to 0.78
  // phones get their own arrangement (portrait: stacked; short landscape: one band top and bottom) at a readable scale
  const fitZoom = () => {
    const W = innerWidth, H = innerHeight, portrait = W < 640 && H > W, short = !portrait && H < 520;
    root.classList.toggle('portrait', portrait);
    root.classList.toggle('short', short);
    // small screens keep the scroll rolled to a slim strip until a bookmark is tapped
    root.classList.toggle('compact', short || portrait);
    const z = portrait ? Math.min(0.9, Math.max(0.72, W / 480)) : short ? Math.min(0.62, Math.max(0.5, H / 680)) : Math.min(1.2, Math.max(0.78, Math.min(W / 1440, H / 820)));
    root.style.setProperty('--z', z.toFixed(3));
  };
  fitZoom();
  addEventListener('resize', fitZoom);

  // ------------------------------------------------------------------ the goods: at the head of the open scroll, where the
  // prices are; for a moment on a strip of their own when some come in and the scroll is rolled up
  const ledger = el('div', 'lr-ledger');
  const resRow = el('div', 'lr-res-row');
  const resEl = {};
  for (const k of RES) {
    const r = el('div', 'lr-res');
    r.tabIndex = 0;
    r.innerHTML = `<img alt="" src="${IC(k)}"><b>–</b><div class="lr-label"></div>`;
    resRow.appendChild(r);
    resEl[k] = { r, b: r.querySelector('b'), label: r.querySelector('.lr-label'), v: null };
  }
  ledger.append(resRow);
  let ledgerT = 0;
  const showGoods = (ms = 5200) => { if (!has('goods') || shelfOpen) return; ledger.classList.add('on'); clearTimeout(ledgerT); ledgerT = setTimeout(() => ledger.classList.remove('on'), ms); };

  // ------------------------------------------------------------------ made of light, and slips of paper
  const light = createLight(root);
  const count = createCount({ root, camera, light, onOpen: () => { if (has('chronicle')) openAlbum(); } });
  const slips = createSlips({ root, camera, getLang: () => lang, keepOut: () => {
    const L = [wish.rect, handBox()].filter(Boolean);
    return [...L, countBox(), ...[knobBox()].filter(Boolean)];
  }, still: () => (root.classList.contains('portrait') ? [] : [countBox(), wish.rect, knobBox()].filter(Boolean)),
  // on a phone held upright the wish is as wide as the screen: slips hang under it
  top: () => { const r = root.classList.contains('portrait') ? wish.rect : null; return r ? r.y + r.h + 8 : 0; } });
  // once for the styles, which sends for the letters, and once more when they are here
  slips.warm(); document.fonts.ready.then(() => slips.warm());
  const countBox = () => { const k = Math.max(1, +root.style.getPropertyValue('--z') || 1), w = (root.classList.contains('short') ? 190 : 250) * k; return { x: (innerWidth - w) / 2, y: 0, w, h: (root.classList.contains('short') ? 74 : 104) * k }; };
  // the sound and language buttons (looked up once a second: the slips ask every frame)
  let knobs = null, knobsAt = -1e9;
  const knobBox = () => {
    if (performance.now() - knobsAt > 1000) { const r = small.getBoundingClientRect(); knobsAt = performance.now(); knobs = r.width && r.top < innerHeight / 2 ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; }
    return knobs;
  };
  const handBox = () => { const h = Z().flame?.hand; return h?.on && h.down ? { x: h.x - 70, y: h.y - 70, w: 140, h: 140 } : null; };
  const quarter = createQuarter({ root, getLang: () => lang });
  const guide = createGuide({ root, camera, light, getLang: () => lang, getFlame: () => Z().flame, quiet: () => quarter.on || finale.active || photo.on });
  let paintFace = null;
  // the town's figures have no faces worth a portrait yet: the family's name in brush stands for them (?faces=1 paints them)
  const FACES = new URLSearchParams(location.search).has('faces');
  const portrait = (who) => { if (!FACES || !who || !Z().life) return Promise.resolve(null); paintFace ??= createPortraits({ renderer: Z().renderer, life: Z().life }); return paintFace(who); };
  const wish = createWish({
    root, getLang: () => lang, portrait, takes: (g) => takes(g),
    goTo: (g) => { clickSnd(); if (g.at) lookAt(g.at.x, g.at.z, 26); },
    goWork: (g) => { clickSnd(); goWork(g); },
    // someone speaks while nobody was moving: the interface comes back for them
    onOpen: () => wake(),
    onFinale: () => { clickSnd(); game?.finale?.(true); },
    busy: () => quarter.on || finale.active || (Z().flame?.hand?.down ?? false) || (TOUCH && time.classList.contains('open')),
  });

  // ------------------------------------------------------------------ top right: the bronze dial. At rest it is a small
  // clock with the day beside it; under a pointer or a tap it opens to its full size, with the pace, the season, the
  // weather, and the sound and the language under them
  const time = el('div', 'lr-time');
  const term = el('div', 'lr-term lr-t');
  const dial = el('div', 'lr-dial');
  dial.setAttribute('role', 'slider');
  dial.tabIndex = 0;
  dial.setAttribute('aria-valuemin', '0');
  dial.setAttribute('aria-valuemax', '24');
  // the twelve 时辰 engraved round the bronze, 子 at the bottom (midnight), 午 at the top
  const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
  const marks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 + Math.PI;
    return `<text x="${(Math.sin(a) * 45.6).toFixed(2)}" y="${(-Math.cos(a) * 45.6 + 1.5).toFixed(2)}">${BRANCH[i]}</text>`;
  }).join('');
  dial.innerHTML = `<svg viewBox="-50 -50 100 100" aria-hidden="true">
    <defs>
      <clipPath id="lr-dc"><circle r="38"/></clipPath>
      <linearGradient id="lr-sky" x1="0" y1="-38" x2="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0"/><stop offset="1"/></linearGradient>
      <linearGradient id="lr-wat" x1="0" y1="0" x2="0" y2="38" gradientUnits="userSpaceOnUse"><stop offset="0"/><stop offset="1"/></linearGradient>
      <radialGradient id="lr-glass" cx="0" cy="-14" r="44" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    <g clip-path="url(#lr-dc)"><rect x="-38" y="-38" width="76" height="38" fill="url(#lr-sky)"/><rect x="-38" y="0" width="76" height="38" fill="url(#lr-wat)"/>
      <g class="ripple" opacity=".3"><path d="M-27 8h16M-5 8h24M-22 15h27M9 15h11M-13 23h20M-18 30h8M4 30h13" stroke="#fff" stroke-width=".7"/></g>
      <line class="hzn" x1="-38" y1="0" x2="38" y2="0"/><circle r="38" fill="url(#lr-glass)"/></g>
    <circle class="lip" r="38.6"/>
    <g class="br">${marks}</g>
    <g class="bead"><circle class="glow" r="8" fill="#ffd28a" opacity=".3"/><circle class="sun" r="4.6" fill="#ffe2a8" stroke="#8a5a1f" stroke-width=".8"/>
      <g class="moon"><circle r="4.4" fill="#eef1f6"/><circle r="3.9" cx="2.1" cy="-1.2" fill="#26324a"/></g><circle class="pin" r="1.5" fill="#b3312a"/></g>
  </svg>`;
  const bead = dial.querySelector('.bead'), sunC = dial.querySelector('.sun'), glowC = dial.querySelector('.glow'), moonG = dial.querySelector('.moon');
  const stops = [...dial.querySelectorAll('stop')].slice(0, 4);
  const dialHr = el('div', 'lr-dial-hr lr-t');
  // the pace: four bronze studs under the dial
  const SPEED_IC = [
    '<svg viewBox="0 0 20 20"><path d="M7 5v10M13 5v10"/></svg>',
    '<svg viewBox="0 0 20 20"><path d="M8 5l6 5-6 5"/></svg>',
    '<svg viewBox="0 0 20 20"><path d="M5 5l5 5-5 5M11 5l5 5-5 5"/></svg>',
    '<svg viewBox="0 0 20 20"><path d="M10 3.5a3.5 3.5 0 0 1 3.5 3.5c0 2.6-3.5 6-3.5 6s-3.5-3.4-3.5-6A3.5 3.5 0 0 1 10 3.5zM10 13v4"/></svg>',
  ];
  const studs = el('div', 'lr-studs');
  const speedBtns = [0, 1, 3, 'hold'].map((v, i) => {
    const b = btn('lr-stud', SPEED_IC[i]);
    b.addEventListener('click', () => {
      if (!game) return;
      if (v === 'hold') game.hold(!game.held); else { game.setSpeed(v); if (game.held && v) game.hold(false); }
      clickSnd();
      syncTime(true);
    });
    studs.appendChild(b);
    return b;
  });
  // season and weather: the current one as a painted glyph beside the dial; it opens a fan of the four
  const GLYPH = { season: ['spring', 'summer', 'autumn', 'winter'], weather: ['clear', 'rain', 'fog', 'snowflake'] };
  const fanOf = (kind, n, pick) => {
    const w = el('div', `lr-glyph ${kind}`);
    const cur = btn('lr-gl cur', '<img alt="">');
    const fan = el('div', 'lr-fan');
    const opts = Array.from({ length: n }, (_, i) => {
      const b = btn('lr-gl', `<img alt="" src="${IC(GLYPH[kind][i])}"><span class="lr-t"></span>`);
      b.addEventListener('click', (e) => { e.stopPropagation(); pick(i); clickSnd(); w.classList.remove('open'); syncTime(true); });
      fan.appendChild(b);
      return b;
    });
    cur.addEventListener('click', () => { const o2 = !w.classList.contains('open'); for (const g of time.querySelectorAll('.lr-glyph')) g.classList.remove('open'); w.classList.toggle('open', o2); clickSnd(); });
    w.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') w.classList.remove('open'); });
    w.append(cur, fan);
    return { w, cur, opts };
  };
  const seasonG = fanOf('season', 4, (i) => env.setSeason(i));
  const weatherG = fanOf('weather', 4, (i) => env.setWeather(WEATHER[i][0]));
  const seasonBtns = seasonG.opts, weatherBtns = weatherG.opts;
  const dialBox = el('div', 'lr-dialbox');
  const small = el('div', 'lr-small');
  const soundBtn = btn('lr-knob', '<svg viewBox="0 0 24 24"><path d="M12 4.5c-3 0-4.6 2.3-4.6 5.2v3.6L5.6 16h12.8l-1.8-2.7V9.7c0-2.9-1.6-5.2-4.6-5.2zM10.4 18.2a1.7 1.7 0 0 0 3.2 0"/><path class="x" d="M5 4l14 16"/></svg>');
  const langBtn = btn('lr-knob lang', '<b></b>');
  small.append(soundBtn, langBtn);
  dialBox.append(el('i', 'lr-wash round'), dial, studs, seasonG.w, weatherG.w, dialHr);
  time.append(term, dialBox, small);
  root.appendChild(time);
  let timeT = 0, openAt = 0;
  const openTime = (v, wait = 0) => {
    clearTimeout(timeT);
    if (wait) { timeT = setTimeout(openTime, wait, v); return; }
    if (v && !time.classList.contains('open')) openAt = performance.now();
    time.classList.toggle('open', v);
    if (v && TOUCH) wish.fold(); // (no room for both on a phone)
    if (!v) for (const g of time.querySelectorAll('.lr-glyph')) g.classList.remove('open');
  };
  time.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') openTime(true, 90); });
  time.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !dial.classList.contains('drag')) openTime(false, 420); });
  time.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) openTime(true); });
  time.addEventListener('focusout', (e) => { if (!time.contains(e.relatedTarget)) openTime(false, 200); });
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && time.classList.contains('open') && !time.contains(e.target)) openTime(false); }, true);

  // the hour: drag round the dial (the sun rides the rim; below the horizon it is the moon in the water)
  const getHours = () => env.hours ?? 8;
  const setHour = (h, snap) => {
    h = ((h % 24) + 24) % 24;
    if (game?.setHour) game.setHour(h, snap); else env.setHours(h, snap);
  };
  const angleOf = (e) => {
    const r = dial.getBoundingClientRect();
    return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2)));
  };
  let dragA = null, dragH = 0, dragMoved = false;
  dial.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    // a finger opens the small clock first; it does not move the hour by finding it
    if (!time.classList.contains('open')) { openTime(true); clickSnd(); return; }
    dial.setPointerCapture(e.pointerId);
    dial.classList.add('drag');
    dragA = angleOf(e); dragH = getHours(); dragMoved = false;
  });
  dial.addEventListener('pointermove', (e) => {
    if (dragA == null) return;
    const a = angleOf(e);
    let d = a - dragA;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    if (!dragMoved && Math.abs(d) < 0.05) return;
    dragMoved = true;
    dragA = a;
    dragH += (d / (Math.PI * 2)) * 24;
    setHour(dragH, true);
  });
  const dialUp = (e) => {
    if (dragA == null) return;
    dial.classList.remove('drag');
    // a click on the rim (no drag) sends the hour there the long way round, as a sweep. Not the click that opened it: the
    // dial grows under the pointer, and a click meant for the small clock landed on some hour of the big one
    const r = dial.getBoundingClientRect(), out = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) / (r.width / 2);
    if (!dragMoved && out > 0.7 && performance.now() - openAt > 900) setHour(12 + (angleOf(e) / (Math.PI * 2)) * 24, false);
    dragA = null;
  };
  dial.addEventListener('pointerup', dialUp);
  dial.addEventListener('pointercancel', dialUp);
  dial.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); setHour(getHours() + e.deltaY * 0.004, true); }, { passive: false });
  dial.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowDown') { setHour(getHours() - 0.25, true); e.preventDefault(); e.stopPropagation(); }
    if (e.code === 'ArrowRight' || e.code === 'ArrowUp') { setHour(getHours() + 0.25, true); e.preventDefault(); e.stopPropagation(); }
  });

  // ------------------------------------------------------------------ bottom corners: painted objects, their names on hover
  const cornerL = el('div', 'lr-corner l');
  const albumBtn = btn('lr-obj lr-t', `<img alt="" src="${IC('album')}"><span></span>`);
  const photoBtn = btn('lr-obj lr-t', `<img alt="" src="${IC('scrollopen')}"><span></span>`);
  cornerL.append(albumBtn, photoBtn);
  root.appendChild(cornerL);
  const cornerR = el('div', 'lr-corner r');
  const festBtn = btn('lr-obj lr-t call', `<i class="halo"></i><img alt=""><span></span>`);
  festBtn.style.display = 'none';
  const lanternBtn = btn('lr-obj lr-t', `<img alt="" src="${IC('riverlamp')}"><span></span>`);
  const boatBtn = btn('lr-obj lr-t', `<img alt="" src="${IC('boat')}"><span></span>`);
  cornerR.append(festBtn, lanternBtn, boatBtn);
  root.appendChild(cornerR);

  soundBtn.addEventListener('click', () => { audio?.start?.(); audio?.setOn?.(!audio.on); syncText(); });
  langBtn.addEventListener('click', () => setLang(lang === 'zh' ? 'en' : 'zh'));
  function setLang(l) { if (l === lang) return; lang = l; localStorage.setItem('denghe.lang', lang); syncText(); slips.clear(); wish.relang(); o.onLang?.(lang); }
  albumBtn.addEventListener('click', () => openAlbum());
  photoBtn.addEventListener('click', () => photo.enter());
  boatBtn.addEventListener('click', () => { if (play?.boat) { api.select(null); play.boat.enter(); } });
  lanternBtn.addEventListener('click', () => {
    o.onTool?.(api.tool === 'lantern' ? null : 'lantern');
  });
  festBtn.addEventListener('click', () => { const f = festReady(); if (f) play.festival.start(f.id); });

  // ------------------------------------------------------------------ bottom centre: the flame, and the builder's
  // handscroll beside it. One hand holds one thing: taking up the flame rolls the scroll up, opening the scroll puts
  // the flame down
  const build = el('div', 'lr-build');
  const sayEl = el('div', 'lr-say');
  sayEl.setAttribute('aria-live', 'polite');
  const flameBtn = btn('lr-hold flame lr-t', `<i class="halo"></i><span class="ob"><img alt="" src="${CANDLE}"><i class="fl"><i></i></i></span><em></em>`);
  const rollBtn = btn('lr-hold roll lr-t', `<span class="ob"><img alt="" src="${IC('scroll')}"></span><em></em>`);
  flameBtn.addEventListener('click', () => o.onTool?.(api.tool === 'flame' ? null : 'flame'));
  rollBtn.addEventListener('click', () => openShelf());
  rollBtn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showGoods(2600); });
  const cats = el('div', 'lr-cats');
  const catBtns = {};
  for (const c of CATS) {
    const b = btn('lr-cat', `<img alt="" src="${IC(CAT_ICON[c])}"><span class="lr-t"></span><i class="sl"></i>`);
    b.addEventListener('click', () => {
      clickSnd();
      // the open bookmark rolls the scroll up again
      openCat(cat === c && shelfOpen && (!root.classList.contains('compact') || build.classList.contains('open')) ? null : c);
    });
    cats.appendChild(b);
    catBtns[c] = b;
  }
  const scroll = el('div', 'lr-scroll');
  const shelf = el('div', 'lr-shelf');
  const strip = btn('lr-strip', '<span class="nm"></span><span class="ct"></span>');
  strip.addEventListener('click', () => { clickSnd(); build.classList.add('open'); });
  const paper = el('div', 'lr-sheet'), head = el('div', 'lr-shelfhead');
  paper.append(head, shelf);
  const rollers = [btn('lr-roller l', ''), btn('lr-roller r', '')];
  for (const r of rollers) r.addEventListener('click', () => openCat(null));
  scroll.append(rollers[0], paper, strip, rollers[1]);
  const hist = el('div', 'lr-histbox');
  const undoBtn = btn('lr-hist', '<svg viewBox="0 0 26 26"><path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>');
  const redoBtn = btn('lr-hist', '<svg viewBox="0 0 26 26"><path d="M17 7l4.5 4.5L17 16"/><path d="M21 11.5H10.5a5.5 5.5 0 0 0 0 11H15"/></svg>');
  undoBtn.addEventListener('click', () => o.onUndo?.());
  redoBtn.addEventListener('click', () => o.onRedo?.());
  hist.append(undoBtn, redoBtn);
  const scrollRow = el('div', 'lr-scrollrow');
  scrollRow.append(flameBtn, rollBtn, scroll, hist);
  build.append(sayEl, ledger, cats, scrollRow);
  root.appendChild(build);

  let cat = 'home', shelfOpen = false, thumbs = {};
  const pieceEls = {};
  const catalog = () => (game?.catalog() ?? []).filter((it) => it.ready !== false && !it.hidden);
  function costHtml(cost, missing) {
    if (!cost) return '';
    return Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => `<span class="${missing?.[k] ? 'short' : ''}"><img alt="${S().res[k]}" src="${IC(k)}">${v}</span>`).join('');
  }
  function renderShelf() {
    shelf.innerHTML = '';
    for (const k in pieceEls) delete pieceEls[k];
    const list = catalog().filter((it) => (it.cat ?? 'home') === cat);
    list.forEach((it, i) => {
      const p = el('button', 'lr-piece lr-t');
      p.type = 'button';
      const t = thumbs[it.id]?.day?.art ? thumbs[it.id] : null;
      // plants (and anything the kit has not drawn yet) stand on the river line as their painted object
      const ic = IC(it.plant ? it.id : CAT_ICON[it.cat ?? 'home']);
      p.innerHTML = `<div class="lr-art">${t ? `<img class="d" alt="" src="${t.day.art}"><img class="n" alt="" src="${t.night.art}">` : `<img class="ic" alt="" src="${ic}"><img class="ic refl" alt="" src="${ic}">`}</div>
        <div class="lr-pname"></div><div class="lr-cost"></div>${TOUCH ? '' : `<kbd>${i + 1}</kbd>`}`;
      p.addEventListener('click', () => {
        if (it.locked) { say(zhen({ zh: it.needZh, en: it.needEn }), { warn: true, ms: 2200 }); return; }
        clickSnd();
        // tapping the piece in hand again keeps it (Esc, a right click or the sky put it down)
        o.onTool?.(it.id);
      });
      shelf.appendChild(p);
      pieceEls[it.id] = { p, it, name: p.querySelector('.lr-pname'), cost: p.querySelector('.lr-cost'), key: '' };
    });
    syncShelf(true);
    syncCatOn();
    syncStrip();
  }
  function syncShelf(force) {
    for (const [id, e] of Object.entries(pieceEls)) {
      const it = e.it;
      const miss = it.cost && game?.missing ? game.missing(it.cost) : null;
      const poor = miss && Object.keys(miss).length > 0;
      const key = `${lang}:${poor}:${JSON.stringify(miss)}:${it.locked}:${api.tool === id}`;
      if (!force && key === e.key) continue;
      e.key = key;
      e.p.classList.toggle('on', api.tool === id);
      e.p.classList.toggle('poor', !!poor);
      e.p.classList.toggle('locked', !!it.locked);
      e.name.textContent = zhen(it);
      e.p.setAttribute('aria-label', zhen(it));
      e.p.title = it.locked ? `${zhen(it)} · ${zhen({ zh: it.needZh, en: it.needEn })}` : TOUCH ? zhen(it) : `${zhen(it)} (${Object.keys(pieceEls).indexOf(id) + 1})`;
      e.cost.innerHTML = it.locked ? zhen({ zh: it.needZh, en: it.needEn }) : costHtml(it.cost, miss);
    }
  }
  // the bookmarks always follow the open category, whatever called last
  function syncCatOn() { for (const [k, b] of Object.entries(catBtns)) b.classList.toggle('on', shelfOpen && k === cat); }
  function syncStrip() {
    const it = catalog().find((i) => i.id === api.tool);
    strip.querySelector('.nm').textContent = it ? zhen(it) : S().stripHint;
    strip.querySelector('.ct').innerHTML = it ? costHtml(it.cost, game?.missing?.(it.cost)) : '';
  }
  function openCat(c) {
    const was = shelfOpen;
    if (c) { cat = c; shelfOpen = true; } else shelfOpen = false;
    build.classList.toggle('shelf', shelfOpen);
    root.classList.toggle('building', shelfOpen);
    syncCatOn();
    build.classList.toggle('open', !!c);
    if (c) {
      catBtns[c].classList.remove('new');
      rollBtn.classList.remove('new');
      if (api.tool === 'flame') o.onTool?.(null);
      if (sel) api.select(null);
      head.append(resRow); ledger.classList.remove('on');
      renderShelf();
      wish.fold();
      if (!was) unroll();
    } else {
      ledger.append(resRow);
      if (api.tool && api.tool !== 'lantern' && api.tool !== 'move' && api.tool !== 'flame') o.onTool?.(null);
    }
  }
  const openShelf = () => { const c = catBtns[cat].style.display === 'none' ? CATS.find((k) => catBtns[k].style.display !== 'none') : cat; openCat(c ?? 'home'); };
  // the rolled scroll opens from its middle, the rollers going out with the paper
  function unroll() {
    if (still()) return;
    const w = scroll.offsetWidth / 2 / (Number(root.style.getPropertyValue('--z')) || 1) - 14, k = { duration: 300, easing: 'cubic-bezier(.23,1,.32,1)' };
    paper.animate([{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0 0%)' }], k);
    rollers[0].animate([{ transform: `translateX(${w}px)` }, { transform: 'none' }], k);
    rollers[1].animate([{ transform: `translateX(${-w}px)` }, { transform: 'none' }], k);
    cats.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { ...k, duration: 220 });
  }
  function syncCats() {
    const have = new Set(catalog().map((it) => it.cat ?? 'home'));
    for (const [k, b] of Object.entries(catBtns)) b.style.display = have.has(k) ? '' : 'none';
    syncCatOn();
  }

  // ------------------------------------------------------------------ the line above the shelf: hints and what happened
  let sayT = 0, sayBase = '', boats = 0, undoTill = 0;
  function say(html, { warn = false, ms = 0, undo = false } = {}) {
    // (a way back that is being offered is not talked over: what can wait, waits)
    if (ms && !undo && !warn && performance.now() < undoTill) { setTimeout(() => say(html, { ms }), undoTill - performance.now() + 60); return; }
    undoTill = undo ? performance.now() + ms : 0;
    clearTimeout(sayT); sayT = 0;
    sayEl.classList.toggle('warn', warn);
    sayEl.classList.toggle('live', !!ms);
    sayEl.innerHTML = `<span>${html}</span>` + (undo ? ` <a role="button" tabindex="0">${S().undo}</a>` : '');
    if (undo) sayEl.querySelector('a').addEventListener('click', () => { undoTill = 0; o.onUndo?.(); });
    if (ms) wake();
    if (ms) sayT = setTimeout(() => { sayT = 0; sayEl.classList.remove('warn', 'live'); sayEl.innerHTML = sayBase && `<span>${sayBase}</span>`; }, ms);
  }
  // the standing hint for what is in hand; a passing message keeps the line until it times out
  sayEl.addEventListener('click', (e) => { if (e.target.closest?.('[data-keep]')) { clickSnd(); o.onTool?.(null); } });
  function setBase(html) { sayBase = html; if (!sayT) sayEl.innerHTML = html && `<span>${html}</span>`; }

  // ------------------------------------------------------------------ refusal at the pointer
  const tip = el('div', 'lr-tip lr-t');
  // what the pointer rests on, by name (a house's family, a person, the cargo boat), when nothing is in hand
  const nameTip = el('div', 'lr-tip lr-name lr-t');
  root.append(tip, nameTip);
  let tipKey = '';

  // ------------------------------------------------------------------ the radial over a chosen building
  const radial = el('div', 'lr-radial');
  // the mark on the chosen building; the ring itself may sit inward of it near the edges of the screen
  const mark = el('div', 'lr-mark');
  root.append(mark, radial);
  let sel = null, radialKey = '', anchorX = -1, anchorY = -1, dialRect = null;
  // The ring opens round the point that was pressed, so the pointer rests in its empty middle: centred on the roof, its
  // lowest button (demolish) lay over the shopfront, just where people press, and a second click took the house down
  let press = null, ringAt = null, ringOff = null, ringT = 0;
  // (only a press on the town itself: a wish that asks for a storey opens the ring over the house it means)
  addEventListener('pointerup', (e) => { press = e.target === o.canvas ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; }, true);
  function buildRadial(rec) {
    radial.innerHTML = '';
    ringT = performance.now(); ringOff = null; ringAt = press && ringT - press.t < 400 ? press : null;
    // read once per selection (not per frame): the ring keeps below the sundial when it opens near the top right
    dialRect = time.getBoundingClientRect(); anchorX = -1;
    const info = game?.inspect?.(rec) ?? {};
    const can = info.can ?? { move: true, rotate: true, demolish: true };
    // a full ring, clockwise from the top: what most often comes next first
    const acts = [['upgrade', 'dougong', can.upgrade && !!info.next], ['move', 'pole', can.move], ['rotate', 'compass', can.rotate], ['demolish', 'mallet', can.demolish !== false], ['retrade', 'abacus', can.retrade && info.trades?.length], ['details', 'scrollopen', true]];
    const shown = acts.filter((a) => (a[0] !== 'retrade' || a[2]) && (a[0] !== 'upgrade' || info.next));
    // a phone on its side has under 400 px of height: a smaller ring, names only (a greyed one says why when tapped)
    const small = root.classList.contains('short');
    radial.classList.toggle('small', small);
    const n = shown.length, R = small ? RING_S : RING;
    // a phone held upright: a ring with its names did not fit beside the house, so the actions stand in a band where
    // the scroll was, under the thumb, with the house named over them
    const band = root.classList.contains('portrait');
    radial.classList.toggle('band', band);
    root.classList.toggle('choosing', band);
    const gap = Math.min(68, (innerWidth - 28) / n);
    if (band) {
      radial.insertAdjacentHTML('beforeend', `<div class="lr-rn lr-t">${[lang === 'zh' ? info.nameZh : info.nameEn, zhen(info.family)].filter(Boolean).join(' · ')}</div>`);
      const x = btn('lr-rx', '×', lang === 'zh' ? '收起' : 'Close');
      x.addEventListener('click', (e) => { e.stopPropagation(); api.select(null); });
      radial.appendChild(x);
    }
    shown.forEach(([k, icon, ok], i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      // a greyed action keeps its name and says why under it in a few words: a reason alone ("No room") left the
      // player guessing which action it was about
      const why = ok ? '' : whyNot(k, info), dear = k === 'upgrade' && !!info.next && !info.next.locked && !ok && info.lit !== false && !!Object.keys(game?.missing?.(info.next.cost) ?? {}).length;
      const b = btn('lr-rb ' + k + (ok ? '' : ' off') + (why ? ' why' : '') + (dear ? ' dear' : ''), `<img alt="" src="${IC(icon)}"><span class="lr-t">${S().acts[k]}${why ? `<i>${why}</i>` : ''}</span>`, why ? `${S().acts[k]} · ${why}` : S().acts[k]);
      b.title = why ? `${S().acts[k]} · ${why}` : S().acts[k] + (k === 'rotate' ? ' (R)' : k === 'demolish' ? ' (Del)' : '');
      b.style.setProperty('--x', `${(band ? (i - (n - 1) / 2) * gap : Math.cos(a) * R).toFixed(1)}px`);
      b.style.setProperty('--y', `${(band ? 0 : Math.sin(a) * R).toFixed(1)}px`);
      b.style.transitionDelay = `${i * 18}ms`;
      if (k === 'upgrade' && info.next && !info.next.locked && (ok || dear)) b.insertAdjacentHTML('beforeend', `<em class="lr-t">${costHtml(info.next.cost, game?.missing?.(info.next.cost))}</em>`);
      if (k === 'demolish' && info.refund && ok) b.insertAdjacentHTML('beforeend', `<em class="lr-t">+${costHtml(info.refund)}</em>`);
      b.addEventListener('click', (e) => { e.stopPropagation(); if (performance.now() - ringT < 380) return; if (!ok) { if (why) say(`${S().acts[k]} · ${why}`, { warn: true, ms: 2200 }); return; } act(k, rec); });
      radial.appendChild(b);
    });
    requestAnimationFrame(() => { if (sel?.rec === rec && !cardFor) radial.classList.add('on'); });
  }
  // turning the phone: the ring and the band swap, so a choice in hand is laid out again
  addEventListener('resize', () => {
    const lay = root.classList.contains('portrait') ? 'band' : root.classList.contains('short') ? 'small' : 'ring';
    if (lay === radialLay) return;
    radialLay = lay;
    if (sel?.kind === 'building') { radial.classList.remove('on'); anchorX = anchorY = -1; buildRadial(sel.rec); }
    else root.classList.remove('choosing');
  });
  let radialLay = '';
  function whyNot(k, info) {
    const W = S().why, can = info.can ?? {};
    if (k === 'upgrade' && info.next) {
      if (info.next.locked) {
        const ch = (game?.chronicle?.() ?? []).find((c) => c.unlocks?.tiers?.includes(info.type + info.next.tier));
        return ch ? W.after(zhen(ch.chapter)) : '';
      }
      if (info.lit === false) return W.dark;
      const miss = game?.missing?.(info.next.cost) ?? {};
      const m = Object.entries(miss);
      return m.length ? `${W.short}${lang === 'zh' ? '' : ' '}${m.map(([g, n]) => `${S().res[g]}${lang === 'zh' ? '' : ' '}${Math.ceil(n)}`).join(' ')}` : '';
    }
    if (k === 'move') return W.tied;
    if (k === 'rotate') return info.type === 'bridge' ? W.bridge : can.move === false ? W.tied : info.bank ? W.bank : W.turn;
    if (k === 'demolish') return W.tied;
    return '';
  }
  function act(k, rec) {
    clickSnd();
    if (k === 'details') return openCard({ kind: 'building', rec });
    if (k === 'move') { api.select(null); o.onMove?.(rec); return; }
    if (k === 'retrade') return openCard({ kind: 'building', rec }, 'retrade');
    const r = o.onAction?.(k, rec);
    // the game's 'refused' event already says it
    if (r && !r.ok && !game) refuseSay(r);
    // done: the ring steps aside so the house is seen going up (or coming down); a refusal leaves it open
    if (r?.ok !== false && (k === 'upgrade' || k === 'demolish')) api.select(null);
  }
  function refuseSay(r) {
    const miss = r.missing && Object.keys(r.missing).length ? `${S().short} ${costHtml(r.missing)}` : '';
    say(`${zhen(r.reason) || ''} ${miss}`.trim() || S().blocked, { warn: true, ms: 2600 });
  }

  // ------------------------------------------------------------------ mounted cards
  const card = el('div', 'lr-mount lr-card');
  card.setAttribute('role', 'dialog');
  root.appendChild(card);
  let cardFor = null;
  let cardFrom = null;
  function openCard(hit, focus) {
    if (hit && !cardFor) cardFrom = document.activeElement !== document.body ? document.activeElement : null;
    if (!hit && cardFor && card.contains(document.activeElement) && cardFrom?.isConnected) cardFrom.focus({ preventScroll: true });
    cardFor = hit;
    if (hit?.kind === 'building' && game && !game.inspect?.(hit.rec)) hit = cardFor = null;
    root.classList.toggle('card-open', !!hit);
    if (!hit) { card.classList.remove('on'); return; }
    if (hit.kind === 'building') fillBuilding(hit.rec, focus);
    else if (hit.kind === 'trader') fillTrader();
    else fillPerson(hit.id);
    card.classList.add('on');
  }
  const pendTrade = new WeakMap();
  function fillBuilding(rec, focus) {
    const s = S(), info = game?.inspect?.(rec);
    if (!info) { card.classList.remove('on'); return; }
    if (info.trades?.find((t) => t.current)?.id === pendTrade.get(rec)) pendTrade.delete(rec);
    const pend = pendTrade.get(rec);
    const piece = catalog().find((c) => c.id === info.piece) ?? (game?.catalog?.() ?? []).find((c) => c.id === info.piece);
    const people = (list, role) => (list ?? []).map((p) => `<span class="p"><a role="button" data-p="${p.id}">${zhen(p)}</a>${role && p.role ? `<small>${zhen(p.role)}</small>` : ''}</span>`).join('');
    const makes = info.makes && Object.keys(info.makes).length ? Object.entries(info.makes).map(([k, v]) => `<span><img alt="${s.res[k]}" src="${IC(k)}">+${v}</span>`).join('') : '';
    const gainTxt = (g) => (g ? [g.lamps ? `${s.lamps} +${g.lamps}` : '', g.people ? `${s.res.people} +${g.people}` : ''].filter(Boolean).join(' · ') : '');
    let tiers = '';
    if (info.tiers?.length > 1) {
      // info.tier counts from 1
      tiers = `<div class="lr-tiers">${info.tiers.map((t, i) => {
        const st = i < info.tier ? 'done' : i === info.tier ? 'next' : 'later';
        const right = st === 'done' ? (i + 1 === info.tier ? `<span class="now">${lang === 'zh' ? '现今' : 'Now'}</span>` : '') : t.locked ? `<span class="lk">${lang === 'zh' ? '未解锁' : 'Locked'}</span>` : costHtml(t.cost, game?.missing?.(t.cost));
        const gain = st === 'next' ? gainTxt(info.next?.gain) : '';
        return `<div class="lr-tier ${st}"><i class="mk"></i><div><span class="nm">${zhen(t)}</span>${gain ? `<span class="gain">${gain}</span>` : ''}</div><div class="cost">${right}</div></div>`;
      }).join('')}</div>`;
    }
    const next = info.next;
    const can = info.can ?? {};
    const refund = info.refund && Object.keys(info.refund).length ? costHtml(info.refund) : '';
    card.innerHTML = `<button class="lr-x" type="button" aria-label="×">×</button><h2>${lang === 'zh' ? info.nameZh : info.nameEn}</h2>
      <div class="sub">${[piece ? zhen(piece) : '', zhen(info.trade)].filter(Boolean).join(' · ')}${info.building ? ` · <em>${lang === 'zh' ? '正在起' : 'Going up'}</em>` : ''}</div>
      <dl class="facts">
        ${info.family ? `<dt>${s.family}</dt><dd>${zhen(info.family)}</dd>` : ''}
        ${info.people?.length ? `<dt>${s.lives}</dt><dd>${people(info.people, true)}</dd>` : ''}
        ${info.workers?.length ? `<dt>${s.works}</dt><dd>${people(info.workers)}</dd>` : ''}
        ${makes ? `<dt>${s.makes}</dt><dd>${makes}</dd>` : ''}
        <dt>${s.lamps}</dt><dd><span><img alt="" src="${IC('lamp')}">${info.lamps ?? 0}</span></dd>
      </dl>${tiers}
      ${info.trades?.length ? `<div class="lr-trades"><span>${s.trade}</span>${info.trades.map((t) => `<button class="lr-act${(pend ? pend === t.id : t.current) ? ' on' : ''}" type="button" data-t="${t.id}">${zhen(t)}</button>`).join('')}${info.retradeCost ? `<em>${lang === 'zh' ? '换一行' : 'To change'} ${costHtml(info.retradeCost, game?.missing?.(info.retradeCost))}</em>` : ''}</div>` : ''}
      <div class="lr-acts">
        ${next ? `<button class="lr-act main" type="button" data-a="upgrade"${can.upgrade ? '' : ' disabled'}><img alt="" src="${IC('dougong')}"><span>${s.acts.upgrade} · ${zhen(next)}</span><em>${next.locked ? (lang === 'zh' ? '未解锁' : 'Locked') : costHtml(next.cost, game?.missing?.(next.cost))}</em></button>` : ''}
        <button class="lr-act" type="button" data-a="move"${can.move === false ? ' disabled' : ''}><img alt="" src="${IC('pole')}">${s.acts.move}</button>
        <button class="lr-act" type="button" data-a="rotate"${can.rotate === false ? ' disabled' : ''}><img alt="" src="${IC('compass')}">${s.acts.rotate}</button>
        <button class="lr-act" type="button" data-a="demolish"${can.demolish === false ? ' disabled' : ''}><img alt="" src="${IC('mallet')}">${s.acts.demolish}${refund ? `<em>+${refund}</em>` : ''}</button>
      </div>`;
    if (focus === 'retrade') { const T = card.querySelector('.lr-trades'); T?.classList.add('hl'); if (T && card.scrollHeight - card.clientHeight > 24) card.scrollTop = T.offsetTop - 60; }
    // a greyed action says why on hover, and in the upgrade's case on its face
    for (const b of card.querySelectorAll('.lr-acts [data-a]:disabled')) { const w = whyNot(b.dataset.a, info); if (w) b.title = w; }
    const up = card.querySelector('[data-a="upgrade"]:disabled em');
    if (up && next?.locked) { const w = whyNot('upgrade', info); if (w) up.textContent = w; }
    wireCard(rec);
  }
  // the passing cargo boat: its lots, what each costs in silver, how many are left, and how long it stays
  function fillTrader() {
    const s = S(), t = game?.trader;
    if (!t?.present) { api.select(null); return; }
    const silver = game.stock?.silver ?? 0;
    const rows = (t.offers ?? []).map((o) => {
      const price = o.give?.silver ?? 0, [good, n] = Object.entries(o.get ?? {})[0] ?? ['wood', 0];
      const poor = silver < price, why = o.left <= 0 ? s.traderSold : poor ? `${s.short} ${s.res.silver} ${price - silver}` : '';
      return `<li class="${o.bulk ? 'bulk' : ''}${o.left <= 0 ? ' sold' : ''}"><span class="get"><img alt="" src="${IC(good)}">${s.res[good]}<b>×${n}</b></span><small>${o.bulk ? `<em class="tag">${s.traderBulk}</em>` : ''}${o.left > 0 ? s.traderLeft(o.left) : s.traderSold}</small>
        <span class="give${poor && o.left > 0 ? ' short' : ''}"><img alt="${s.res.silver}" src="${IC('silver')}">${price}</span>
        <button class="lr-act${why ? '' : ' main'}" type="button" data-o="${o.id}"${why ? ` disabled title="${why}"` : ''}>${s.traderBuy}</button></li>`;
    }).join('');
    card.innerHTML = `<button class="lr-x" type="button" aria-label="×">×</button>
      <h2>${s.trader}</h2><div class="sub">${(t.hoursLeft ?? 9) < 1 ? s.traderSoon : s.traderMoored}</div>
      <div class="lr-purse">${s.purse}<img alt="${s.res.silver}" src="${IC('silver')}"><b>${Math.floor(silver)}</b></div>
      <ul class="lr-offers">${rows}</ul>`;
    card.querySelector('.lr-x').addEventListener('click', () => api.select(null));
    card.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { const r = game.buy?.(b.dataset.o); if (r?.ok) fillTrader(); }));
  }
  function fillPerson(id) {
    const s = S(), p = game?.resident?.(id);
    if (!p) { card.classList.remove('on'); return; }
    const following = game?.following === id;
    card.innerHTML = `<button class="lr-x" type="button" aria-label="×">×</button><h2>${zhen(p)}</h2>
      <div class="sub">${[zhen(p.family), zhen(p.trade)].filter(Boolean).join(' · ')}</div>
      ${p.doing ? `<p class="line">${s.doing} ${lang === 'zh' ? zhen(p.doing) : zhen(p.doing).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</p>` : ''}
      ${p.line ? `<p class="quote">${zhen(p.line)}</p>` : ''}
      <div class="lr-acts"><button class="lr-act main" type="button" data-a="follow"><img alt="" src="${IC('sandals')}">${following ? s.acts.unfollow : s.acts.follow}</button></div>`;
    card.querySelector('.lr-x').addEventListener('click', () => api.select(null));
    card.querySelector('[data-a="follow"]').addEventListener('click', () => { game?.follow?.(following ? null : id); fillPerson(id); });
  }
  function wireCard(rec) {
    card.querySelector('.lr-x').addEventListener('click', () => api.select(null));
    card.querySelectorAll('[data-p]').forEach((a) => a.addEventListener('click', () => { const id = a.dataset.p; game?.select?.({ kind: 'person', id }); }));
    card.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => act(b.dataset.a, rec)));
    // the shop takes its new trade when the rebuild lands; the chip moves at once
    card.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { clickSnd(); const r = game?.retrade?.(rec, b.dataset.t); if (r?.ok) { pendTrade.set(rec, b.dataset.t); fillBuilding(rec); } }));
  }

  // ------------------------------------------------------------------ the 镇志 album
  const veil = el('div', 'lr-album-veil');
  const album = el('div', 'lr-mount lr-album');
  album.setAttribute('role', 'dialog');
  root.append(veil, album);
  let albumCh = 0;
  veil.addEventListener('click', () => closeAlbum());
  function openAlbum(ch) {
    const book = game?.chronicle?.() ?? [];
    if (!book.length) { say(lang === 'zh' ? '镇志还空着' : 'The chronicle is still empty', { ms: 1800 }); return; }
    if (ch == null) { ch = book.findIndex((c) => c.goals.some((g) => !g.done)); if (ch < 0) ch = book.length - 1; }
    albumCh = ch;
    const c = book[ch], s = S(), zh = lang === 'zh';
    const now = c.chapter.open ? c.goals.findIndex((g) => !g.done) : -1;
    const cat = game?.catalog?.() ?? [];
    const pieces = (c.unlocks?.pieces ?? []).map((id) => cat.find((x) => x.id === id)).filter(Boolean);
    const festIcon = { yuanxiao: 'skylantern', duanwu: 'dragonboat', zhongqiu: 'mooncake', chuxi: 'firecracker' };
    const gifts = [
      ...pieces.map((p) => `<li>${thumbs[p.id]?.day?.art ? `<img class="art" alt="" src="${thumbs[p.id].day.art}">` : `<img class="ic" alt="" src="${IC(p.plant ? p.id : CAT_ICON[p.cat ?? 'home'])}">`}<span>${zhen(p)}</span></li>`),
      ...(c.unlocks?.festivals ?? []).map((f) => `<li><img class="ic" alt="" src="${IC(festIcon[f.id] ?? 'skylantern')}"><span>${zhen(f)}</span></li>`),
    ].join('');
    const day = (d) => (d == null ? '' : zh ? `第${cnNum(d)}日` : `Day ${d}`);
    const reward = (r) => (r ? Object.entries(r).map(([k, v]) => `<span><img alt="${s.res[k]}" src="${IC(k)}">${v}</span>`).join('') : '');
    album.innerHTML = `<div class="lr-leaf l">
        <nav class="chs">${book.map((b, i) => `<button type="button" data-c="${i}" class="${i === ch ? 'on' : ''}${b.chapter.complete ? ' done' : ''}${b.chapter.open ? '' : ' shut'}">${zhen(b.chapter)}</button>`).join('')}</nav>
        <div class="head"><h3>${zhen(c.chapter)}</h3><p class="intro">${zhen({ zh: c.chapter.subZh, en: c.chapter.subEn })}</p>${c.chapter.complete ? '<i class="stamp"></i>' : ''}</div>
        ${gifts ? `<div class="gifts"><h4>${zh ? (c.chapter.complete ? '此章所得' : '章成可得') : c.chapter.complete ? 'Earned' : 'On completion'}</h4><ul>${gifts}</ul></div>` : '<div></div>'}
        <p class="folk">${[[Math.floor(game.lamps ?? 0), zh ? '盏灯' : 'lanterns'], [game.people ?? 0, zh ? '口人' : 'people'], [game.residents?.families?.size, zh ? '户人家' : 'families']].filter((q) => q[0]).map(([n, u]) => `<span><b>${n.toLocaleString('en')}</b>${zh ? '' : ' '}${u}</span>`).join('')}</p>
      </div>
      <div class="lr-leaf r"><h4>${game?.has ? (zh ? '街坊的话' : 'What people asked for') : zh ? '镇上要办的事' : 'What the town needs'}</h4>${c.goals.length ? '' : `<p class="none">${zh ? '这里还没有人回来。' : 'Nobody has come back here yet.'}</p>`}<ol class="lr-goals">${c.goals.map((g, i) => {
        const st = g.done ? 'done' : i === now ? 'now' : 'todo';
        const pr = !g.done && g.progress ? `<b class="pr"><i style="width:${Math.round((g.progress[0] / g.progress[1]) * 100)}%"></i></b><small>${g.progress[0]} / ${g.progress[1]}</small>` : '';
        return `<li class="${st}"><span class="no">${zh ? cnNum(i + 1) : i + 1}</span><div><span class="g">${zhen(g)}</span><span class="u">${g.done ? day(g.day) : reward(g.reward) ? `${zh ? '谢礼' : 'In thanks'} ${reward(g.reward)}` : ''}</span>${pr}</div><i class="seal"></i></li>`;
      }).join('')}</ol></div>
      <button class="lr-x" type="button" aria-label="×">×</button>`;
    album.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { clickSnd(); openAlbum(+b.dataset.c); }));
    album.querySelector('.lr-x').addEventListener('click', closeAlbum);
    const was = album.classList.contains('on');
    if (!was) albumFrom = document.activeElement !== document.body ? document.activeElement : null;
    veil.classList.add('on');
    album.classList.add('on');
    // opened from the keyboard: the focus goes in with it (and back out on close)
    // visibility stays 'hidden' for the first frames of its transition, so keep trying until focus takes
    if (viaKey && (!was || !album.contains(document.activeElement))) {
      let n = 0;
      const go = () => {
        const t = album.classList.contains('on') && album.querySelector('.chs .on, .lr-x');
        if (!t) return;
        t.focus({ preventScroll: true });
        if (document.activeElement !== t && ++n < 40) requestAnimationFrame(go);
      };
      go();
    }
  }
  let viaKey = false;
  addEventListener('keydown', () => { viaKey = true; }, true);
  addEventListener('pointerdown', () => { viaKey = false; }, true);
  let albumFrom = null;
  // the album is modal: Tab cycles inside it while it is open
  album.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...album.querySelectorAll('button:not(:disabled), [tabindex="0"]')].filter((x) => x.offsetParent);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement), n = e.shiftKey ? i - 1 : i + 1;
    if (n < 0 || n >= f.length) { e.preventDefault(); f[(n + f.length) % f.length].focus({ preventScroll: true }); }
  });
  function closeAlbum() {
    veil.classList.remove('on'); album.classList.remove('on');
    // back to the control that opened it, so the keyboard stays where it was
    if (albumFrom?.isConnected && (album.contains(document.activeElement) || document.activeElement === document.body)) albumFrom.focus({ preventScroll: true });
    albumFrom = null;
  }

  // ------------------------------------------------------------------ the boat
  const boat = el('div', 'lr-boat');
  boat.innerHTML = `<div class="prompt lr-t"></div><div class="keys lr-t"></div>
    <button class="leave lr-obj lr-t" type="button"><img alt="" src="${IC('boat')}"><span></span></button>
    <div class="acts"><button class="lr-obj lr-t" type="button" data-b="lantern"><img alt="" src="${IC('riverlamp')}"><span></span></button><button class="lr-obj lr-t" type="button" data-b="net"><img alt="" src="${IC('net')}"><span></span></button></div>
    <div class="lr-stick"><i></i></div>`;
  root.appendChild(boat);
  const boatPrompt = boat.querySelector('.prompt'), boatKeys = boat.querySelector('.keys');
  // each key hint goes once the player has used that key twice; remembered across visits
  const keyUse = (() => { try { return JSON.parse(localStorage.getItem('denghe.keys') || '{}'); } catch { return {}; } })();
  function renderBoatKeys() {
    if (TOUCH) { boatKeys.innerHTML = ''; return; }
    boatKeys.innerHTML = S().boatKeys.map(([k, key, t]) => `<span data-k="${k}"${(keyUse[k] ?? 0) >= 2 ? ' class="learnt"' : ''}><kbd>${key}</kbd>${t}</span>`).join('');
    boatKeys.classList.toggle('done', S().boatKeys.every(([k]) => (keyUse[k] ?? 0) >= 2));
  }
  function usedKey(k) {
    keyUse[k] = (keyUse[k] ?? 0) + 1;
    try { localStorage.setItem('denghe.keys', JSON.stringify(keyUse)); } catch {}
    if (keyUse[k] === 2) { boatKeys.querySelector(`[data-k="${k}"]`)?.classList.add('learnt'); boatKeys.classList.toggle('done', S().boatKeys.every(([q]) => (keyUse[q] ?? 0) >= 2)); }
  }
  const KEYGROUP = { KeyW: 'row', KeyS: 'row', ArrowUp: 'row', ArrowDown: 'row', KeyA: 'steer', KeyD: 'steer', ArrowLeft: 'steer', ArrowRight: 'steer', KeyF: 'net', Space: 'net', KeyL: 'lantern', Escape: 'ashore' };
  addEventListener('keydown', (e) => { if (!e.repeat && root.classList.contains('mode-boat') && KEYGROUP[e.code]) usedKey(KEYGROUP[e.code]); });
  {
    let down = null;
    o.canvas.addEventListener('pointerdown', (e) => { down = root.classList.contains('mode-boat') ? [e.clientX, e.clientY] : null; });
    o.canvas.addEventListener('pointermove', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 24) { down = null; usedKey('look'); } });
  }
  boat.querySelector('.leave').addEventListener('click', () => play?.boat?.leave());
  {
    // as the key does: a tap casts, a press held winds up and lets go when the hand does
    const b = boat.querySelector('[data-b="net"]');
    let held = false, by = 0;
    b.addEventListener('pointerdown', (e) => { if (!play?.net || e.button) return; by = performance.now(); held = play.net.state === 'windup' || play.net.cast(); try { b.setPointerCapture(e.pointerId); } catch { /* gone already */ } });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { if (held) { held = false; by = performance.now(); play.net.land(); } });
    b.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press is the wind-up
    // from the keyboard a click comes with no pointer before it
    b.addEventListener('click', () => { if (!play?.net || performance.now() - by < 700) return; if (play.net.state === 'windup') play.net.land(); else if (play.net.cast()) play.net.land(); });
  }
  boat.querySelector('[data-b="lantern"]').addEventListener('click', () => { if (play?.lanterns?.enabled) { const r = play.lanterns.place?.(); if (r && !r.ok) say(S().lanternDay, { warn: true, ms: 1800 }); } else { game?.dusk?.(); say(S().lanternDay, { ms: 2600 }); } });
  {
    const stick = boat.querySelector('.lr-stick'), knob = stick.querySelector('i');
    let sid = null;
    const mv = (e) => {
      const r = stick.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      knob.style.transform = `translate(${x * 36}px, ${y * 36}px)`;
      play?.boat?.input?.({ row: -y, steer: x });
    };
    stick.addEventListener('pointerdown', (e) => { sid = e.pointerId; stick.setPointerCapture(sid); mv(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === sid) mv(e); });
    const end = () => { sid = null; knob.style.transform = ''; play?.boat?.input?.({ row: 0, steer: 0 }); };
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);
  }

  // the net gesture: an ink ring that swells and gathers with the wind-up; the gold circle is where to let go
  const net = el('div', 'lr-net');
  net.innerHTML = `<svg viewBox="-110 -110 220 220"><circle class="goalw" r="80"/><circle class="goal" r="80"/><circle class="ring" r="100"/></svg><div class="res lr-t"></div>`;
  root.appendChild(net);
  const netRing = net.querySelector('.ring'), netGoal = net.querySelector('.goal'), netGoalW = net.querySelector('.goalw'), netRes = net.querySelector('.res');
  let netShown = false, netPh = -1, netOut = false;

  // ------------------------------------------------------------------ festivals
  const fest = el('div', 'lr-fest');
  const festCap = el('div', 'lr-fest-cap');
  let festT = 0, festUp = 0;
  const festLeave = btn('lr-fest-leave', '');
  festLeave.addEventListener('click', () => play?.festival?.leave?.());
  root.append(fest, festCap, festLeave);
  // (the one a family is asking for before the season's own: pressed for a Mid-Autumn wish in spring, the lamp held the
  // Lantern Festival and the wish stayed)
  const festReady = () => { const L = play?.festivals ?? [], w = game?.goal?.kind === 'festival' ? game.goal.festival : null; return L.find((f) => f.id === w && f.unlocked && f.ready) ?? L.find((f) => f.unlocked && f.ready && !f.held) ?? L.find((f) => f.unlocked && f.ready && f.season === env.season) ?? L.find((f) => f.unlocked && f.ready); };

  // ------------------------------------------------------------------ photo
  const photo = createPhoto({ root, canvas: o.canvas, env, getLang: () => lang, getGame: () => game, S, rig: o.rig, onMode: (on) => { root.classList.toggle('mode-photo', on); o.onPhoto?.(on); } });

  // ------------------------------------------------------------------ goods flying home
  const _v = new THREE.Vector3();
  let flying = 0;
  const goodsOut = () => shelfOpen || ledger.classList.contains('on');
  function fly(goods, pos) {
    if (!camera || flying > 6 || document.hidden) return;
    _v.copy(pos).project(camera);
    if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) return;
    const x0 = (_v.x * 0.5 + 0.5) * innerWidth, y0 = (-_v.y * 0.5 + 0.5) * innerHeight;
    let i = 0;
    for (const [k, v] of Object.entries(goods)) {
      if (!(v > 0) || !resEl[k]) continue;
      const r = (goodsOut() ? resEl[k].r.querySelector('img') : rollBtn.querySelector('img')).getBoundingClientRect();
      if (!r.width) continue;
      const x1 = r.left + r.width / 2, y1 = r.top + r.height / 2;
      const img = el('img', 'lr-fly');
      img.src = IC(k);
      root.appendChild(img);
      flying++;
      const mx = (x0 + x1) / 2 + (x0 < x1 ? -60 : 60), my = Math.min(y0, y1) - 80;
      const a = img.animate([
        { transform: `translate(${x0}px, ${y0}px) scale(.6)`, opacity: 0 },
        { transform: `translate(${x0}px, ${y0 - 26}px) scale(1)`, opacity: 1, offset: 0.18 },
        { transform: `translate(${mx}px, ${my}px) scale(.9)`, opacity: 1, offset: 0.62 },
        { transform: `translate(${x1}px, ${y1}px) scale(.55)`, opacity: 0.2 },
      ], { duration: 1500 + i * 120, delay: i * 140, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
      a.onfinish = () => { img.remove(); flying--; bump(k); };
      i++;
    }
  }
  function bump(k) {
    if (!goodsOut()) { rollBtn.classList.remove('up'); void rollBtn.offsetWidth; rollBtn.classList.add('up'); return; }
    const e = resEl[k]; if (!e) return; e.r.classList.remove('up'); void e.r.offsetWidth; e.r.classList.add('up'); }

  // ------------------------------------------------------------------ pointing at a control (a goal's "show me")
  const BECKON = { boat: boatBtn, lantern: lanternBtn, festival: festBtn, album: albumBtn, flame: flameBtn, scroll: rollBtn };
  function beckon(name, msg) {
    const b = typeof name === 'string' ? BECKON[name] : name;
    if (!b) { if (msg) say(msg, { ms: 3400 }); return; }
    // the boat, the lanterns and the festival are put away while the hand is full: empty it, or there is nothing to see
    if (api.tool && b !== flameBtn && b !== rollBtn) o.onTool?.(null);
    b.classList.remove('beckon'); void b.offsetWidth; b.classList.add('beckon');
    setTimeout(() => b.classList.remove('beckon'), 3400);
    if (!msg) return;
    // the words stand on the thing they speak of, kept inside the screen
    for (const x of root.querySelectorAll('.lr-arr.tell')) x.remove();
    if (!b.getBoundingClientRect().width) { say(msg, { ms: 3400 }); return; }
    const t = el('div', 'lr-arr tell', `<span>${msg}</span>`);
    b.classList.add('telling'); b.appendChild(t);
    const r = t.getBoundingClientRect(), pad = 12, dx = Math.max(pad - r.left, 0) + Math.min(innerWidth - pad - r.right, 0);
    if (dx) t.style.marginLeft = `${dx / (r.width / t.offsetWidth || 1)}px`;
    setTimeout(() => t.classList.add('off'), 4600);
    setTimeout(() => { t.remove(); if (!b.querySelector('.tell')) b.classList.remove('telling'); }, 5100);
  }

  // ------------------------------------------------------------------ at rest: a hand that has been still for a few
  // seconds is looking at the town. The interface steps back (only the count stays, faint) and is there again at the
  // first movement; a finger has no movement to give before it presses, so on a touch screen it dims and stays live
  let wake = () => {}, strokeT = 0;
  {
    let idleT = 0;
    const quiet = () => (play?.mode ?? 'town') === 'town' && !photo.on && !finale.active && !shelfOpen && (!api.tool || api.tool === 'flame') && !album.classList.contains('on') && !sel && !wish.isOpen
      && !time.classList.contains('open') && !root.classList.contains('away') && !root.contains(document.querySelector('.lr-hud :hover:is(button)')) && !document.activeElement?.matches?.('.lr-hud :focus-visible');
    const sink = () => { if (quiet()) root.classList.add('idle'); else idleT = setTimeout(sink, 1500); };
    wake = () => { if (root.classList.contains('idle')) root.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(sink, TOUCH ? 7000 : 4500); };
    for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(t, () => wake(), { passive: true });
    wake();
  }

  // ------------------------------------------------------------------ what a wish takes, and going to it
  const PIECE_OF = (id) => (game?.catalog() ?? []).find((it) => it.id === id);
  function takes(g) {
    const s = S(), w = W[lang], cost = (c) => `<span class="cost">${costHtml(c, game?.missing?.(c))}</span>`, ic = (n) => `<img alt="" src="${IC(n)}">`;
    if (g.kind === 'finale') return `<button class="lr-tag main" type="button" data-begin>${w.begin}</button>`;
    const n = g.progress && g.progress[1] > 1 ? `<em>${w.of(g.progress[0].toLocaleString('en'), g.progress[1].toLocaleString('en'))}</em>` : '';
    if (g.kind === 'upgrade') { const i = g.home != null && game?.inspect?.(game.town?.byId?.(g.home)); return `${ic('dougong')}<span>${i?.next ? zhen(i.next) : s.acts.upgrade}</span>${i?.next?.cost ? cost(i.next.cost) : ''}`; }
    if (g.way === 'boat' || g.kind === 'boat') return `${ic('boat')}<span>${s.boat}</span>${n}`;
    if (g.kind === 'light' || g.kind === 'lamps') return `${ic('lamp')}${n || `<span>${lang === 'zh' ? '点灯' : 'Light'}</span>`}`;
    if (g.kind === 'net') return `${ic('net')}<span>${s.net}</span>${n}`;
    if (g.kind === 'lantern') return `${ic('riverlamp')}<span>${s.lantern}</span>${n}`;
    if (g.kind === 'people') return `${ic('people')}${n}`;
    if (g.kind === 'festival') return `${ic(FEST_ICON[g.festival] ?? 'skylantern')}<span>${zhen(g)}</span>`;
    const it = PIECE_OF(g.piece ?? g.pieces?.[0] ?? 'house');
    if (it && (g.kind === 'build' || g.piece)) return `${ic(it.plant ? it.id : CAT_ICON[it.cat ?? 'home'])}<span>${zhen(it)}</span>${it.cost ? cost(it.cost) : ''}${n}`;
    return n;
  }
  // the eye goes to a point of the town, no further out than it was
  function lookAt(x, z, d = 34) {
    if (!rig) return;
    rig.goal.x = x; rig.goal.z = z; rig.vel?.set?.(0, 0);
    rig.distGoal = Math.min(rig.distGoal, d * (innerWidth < innerHeight ? 1.3 : 1));
  }
  let boatWord = 0;
  function tellBoat() {
    clearInterval(boatWord);
    const s = S(), O = (game.trader?.offers ?? []).filter((q) => q.left > 0 && q.give?.silver), good = (q) => Object.keys(q.get)[0];
    const g = game.goal, it = g && PIECE_OF(g.piece ?? g.pieces?.[0]), want = Object.keys((it?.cost && game.missing?.(it.cost)) ?? {});
    const pick = O.find((q) => want.includes(good(q))) ?? O.find((q) => q.bulk) ?? [...O].sort((a, b) => (game.stock?.[good(a)] ?? 0) - (game.stock?.[good(b)] ?? 0))[0];
    if (pick && (boats++ < 2 || pick.bulk || want.includes(good(pick)))) {
      say(`${s.cargo(s.res[good(pick)], pick.get[good(pick)], pick.give.silver)}`, { ms: 9000 });
      const a = el('a', '', s.cargoGo); a.setAttribute('role', 'button'); a.tabIndex = 0;
      a.addEventListener('click', () => { const t = game.trader; if (!t?.present) return; clickSnd(); say('', { ms: 1 }); o.onTool?.(null); if (Z().flame?.watch) Z().flame.watch(t.x, t.z, Math.sin(t.yaw), Math.cos(t.yaw), t.bx, t.bz, innerWidth < innerHeight ? 1.3 : 1); else lookAt(t.x, t.z, 26); game.select?.({ kind: 'trader', id: t.visit }); });
      sayEl.append(a);
    }
  }
  let dayAsk = -1e9;
  function goWork(g) {
    if (g.to) { rig.goal.x = g.to.x; rig.goal.z = g.to.z; }
    if (g.way === 'boat' || g.kind === 'boat') { if (!Z().flame?.look(g.sites, g.to) && g.to) lookAt(g.to.x, g.to.z, 40); return beckon('boat'); }
    if (g.kind === 'light' || g.kind === 'lamps') {
      // by day the eye goes to the place and the candle is pointed out: to take it up is to bring the evening on, and
      // that is for the player to choose, not something a look at a wish may do (asked again, the answer is yes)
      if (api.tool !== 'flame' && env.hours > 5 && env.hours < 17 && performance.now() - dayAsk > 9000) {
        dayAsk = performance.now();
        if (Z().flame?.look(g.sites, g.to)) return beckon('flame', W[lang].byDay);
      }
      dayAsk = -1e9;
      if (api.tool !== 'flame') o.onTool?.('flame');
      if (!Z().flame?.show(g.sites, g.to)) { o.onTool?.(null); o.onTool?.('flame'); }
      return;
    }
    if (g.kind === 'finale') { game?.finale?.(true); return; }
    if (o.onGoal) o.onGoal(); else openAlbum();
  }

  // ------------------------------------------------------------------ the end
  const finale = createFinale({
    root, getLang: () => lang, getGame: () => game, light, audio, guideRow: () => guideRow(),
    scene: () => ({ camera, rig, canvas: o.canvas, pipe: Z().pipe, town: Z().town }),
    onActive: (on) => { if (on) { api.select(null); closeAlbum(); slips.clear(); quarter.clear(); if (shelfOpen) openCat(null); } },
  });
  // the one lamp left to light, as a short stroke over it
  const guideRow = () => {
    const F = Z().flame, L = F ? [...F.sites.values()].filter((q) => q.ready && !q.lit) : [];
    const n = L[0]?.nodes.find((q) => !q.post) ?? L[0]?.nodes[0];
    if (!n) return null;
    const p = onScreen(camera, n.x, n.y, n.z);
    return p.on ? [{ x: p.x - 80, y: p.y + 8 }, { x: p.x, y: p.y }, { x: p.x + 80, y: p.y + 8 }] : null;
  };

  // ------------------------------------------------------------------ each thing as it is first of use
  const PARTS = ['counter', 'goal', 'goods', 'shelf', 'clock', 'chronicle', 'lanterns', 'photo', 'boat'];
  // (no count of nothing, whatever the game says of a town where no lamp burns)
  const syncHas = () => { for (const k of PARTS) root.classList.toggle('has-' + k, has(k) && (k !== 'counter' || !game?.has || (game.lamps ?? 1) > 0)); };
  // it comes in with its name on it, and the name goes
  function arrive(node, name, sub = '') {
    if (!node) return;
    wake();
    node.classList.remove('arrive'); void node.offsetWidth; node.classList.add('arrive');
    const t = el('div', 'lr-arr', `<b>${name}</b>${sub ? `<span>${sub}</span>` : ''}`);
    node.appendChild(t);
    // two that come close together would lie over each other in a corner: the one before gives way
    const r = t.getBoundingClientRect();
    for (const o of root.querySelectorAll('.lr-arr')) {
      const q = o.getBoundingClientRect();
      if (o !== t && q.left < r.right + 6 && q.right > r.left - 6 && q.top < r.bottom && q.bottom > r.top) o.classList.add('off');
    }
    setTimeout(() => t.classList.add('off'), 4200);
    setTimeout(() => { t.remove(); node.classList.remove('arrive'); }, 4700);
  }
  const NODE = { shelf: () => rollBtn, clock: () => time, chronicle: () => albumBtn, lanterns: () => lanternBtn, photo: () => photoBtn, boat: () => boatBtn };

  // ------------------------------------------------------------------ text in the current language
  function syncText() {
    const s = S();
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
    for (const k of RES) resEl[k].r.setAttribute('aria-label', s.res[k]);
    count.setLabel(s.lampLabel);
    flameBtn.querySelector('em').textContent = W[lang].flame;
    flameBtn.setAttribute('aria-label', W[lang].flame);
    rollBtn.querySelector('em').textContent = W[lang].scroll;
    rollBtn.setAttribute('aria-label', W[lang].scroll);
    for (const r of rollers) { r.setAttribute('aria-label', W[lang].scrollUp); r.title = W[lang].scrollUp; }
    speedBtns.forEach((b, i) => { b.setAttribute('aria-label', s.speedTip[i]); b.title = s.speedTip[i]; });
    seasonBtns.forEach((b, i) => { const t = SEASONS[i][lang === 'zh' ? 0 : 1]; b.querySelector('span').textContent = t; b.setAttribute('aria-label', t); });
    weatherBtns.forEach((b, i) => { const t = WEATHER[i][lang === 'zh' ? 1 : 2]; b.querySelector('span').textContent = t; b.setAttribute('aria-label', t); });
    // the chosen category is stamped with its character, in either language
    for (const [k, b] of Object.entries(catBtns)) { b.querySelector('span').textContent = s.catNames[k]; b.querySelector('.sl').textContent = STR.zh.cats[k]; b.setAttribute('aria-label', s.catNames[k]); }
    const kb = (t, k) => (TOUCH ? t : `${t} (${k})`);
    albumBtn.title = kb(s.album, 'J'); photoBtn.title = kb(s.photo, 'P'); boatBtn.title = kb(s.boat, 'B'); lanternBtn.title = kb(s.lantern, 'L');
    speedBtns[0].title = kb(s.speedTip[0], 'Space');
    undoBtn.setAttribute('aria-label', s.undo); undoBtn.title = s.undo + ' (⌘Z)';
    redoBtn.setAttribute('aria-label', s.redo); redoBtn.title = s.redo + ' (⇧⌘Z)';
    albumBtn.querySelector('span').textContent = s.album;
    photoBtn.querySelector('span').textContent = s.photo;
    boatBtn.querySelector('span').textContent = s.boat;
    lanternBtn.querySelector('span').textContent = s.lantern;
    soundBtn.title = audio?.on === false ? s.muted : s.sound;
    soundBtn.setAttribute('aria-label', soundBtn.title);
    soundBtn.classList.toggle('off', audio?.on === false);
    langBtn.querySelector('b').textContent = lang === 'zh' ? 'EN' : '中';
    langBtn.title = s.lang;
    langBtn.setAttribute('aria-label', s.lang);
    dial.setAttribute('aria-label', s.hourAria);
    renderBoatKeys();
    boat.querySelector('.leave span').textContent = s.leave;
    boat.querySelector('[data-b="net"] span').textContent = s.net;
    boat.querySelector('[data-b="lantern"] span').textContent = s.lantern;
    festLeave.textContent = s.festLeave;
    photo.syncText();
    syncShelf(true);
    syncTime(true);
    last.res = {};
    last.fest = '';
    if (cardFor) openCard(cardFor);
    hintBase();
  }

  // ------------------------------------------------------------------ per frame: read, compare, write only changes
  const last = { res: {}, lamps: -1, goal: '', speed: '', sw: '', min: -1, ang: -9, sky: -9, night: null, hist: '', fest: '', lanternOn: null };
  function syncTime(force) {
    const s = S();
    const h = getHours();
    const sp = game ? `${game.speed}:${game.held}` : 'none';
    if (force || sp !== last.speed) {
      last.speed = sp;
      studs.style.display = game ? '' : 'none';
      speedBtns.forEach((b, i) => b.classList.toggle('on', game ? (i === 3 ? game.held : !game.held && [0, 1, 3][i] === game.speed) : false));
      dial.classList.toggle('held', !!game?.held);
    }
    const sw = `${env.season}:${env.weather}`;
    if (force || sw !== last.sw) {
      last.sw = sw;
      seasonBtns.forEach((b, i) => b.classList.toggle('on', env.season === i));
      weatherBtns.forEach((b, i) => b.classList.toggle('on', env.weather === WEATHER[i][0]));
      const wi = Math.max(0, WEATHER.findIndex((w) => w[0] === env.weather));
      seasonG.cur.querySelector('img').src = IC(GLYPH.season[env.season ?? 0]);
      weatherG.cur.querySelector('img').src = IC(GLYPH.weather[wi]);
      seasonG.cur.title = SEASONS[env.season ?? 0][lang === 'zh' ? 0 : 1];
      weatherG.cur.title = WEATHER[wi][lang === 'zh' ? 1 : 2];
    }
    const min = Math.floor(h * 60);
    if (force || min !== last.min) {
      last.min = min;
      const tm = TERMS[env.season];
      term.innerHTML = `<b>${lang === 'zh' ? tm[0] : tm[1]}</b>${game ? `<small>${s.day(game.day ?? 1)}</small>` : ''}`;
      dialHr.textContent = clock(h, lang);
      dial.setAttribute('aria-valuenow', h.toFixed(2));
      dial.setAttribute('aria-valuetext', clock(h, lang));
    }
    const ang = ((h - 12) / 24) * Math.PI * 2;
    if (force || Math.abs(ang - last.ang) > 0.004) {
      last.ang = ang;
      const x = Math.sin(ang) * 38.6, y = -Math.cos(ang) * 38.6;
      bead.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      const below = y > 0;
      sunC.style.display = glowC.style.display = below ? 'none' : '';
      moonG.style.display = below ? '' : 'none';
    }
    if (force || Math.abs(h - last.sky) > 0.04) {
      last.sky = h;
      const e = env.exposure ?? 1, zen = U.uSkyZen.value, hor = U.uSkyHor.value;
      stops[0].setAttribute('stop-color', cssColor(zen, e));
      stops[1].setAttribute('stop-color', cssColor(hor, e));
      // the water deeper than the sky, so the hour written on it reads by day
      stops[2].setAttribute('stop-color', cssColor(hor, e * 0.42));
      stops[3].setAttribute('stop-color', cssColor(zen, e * 0.26));
    }
  }

  let afloat = false;
  function hintBase() {
    const s = S();
    if (play && play.mode !== 'town') return setBase('');
    // (a phone has no Esc: the way out is on the line itself)
    sayEl.classList.toggle('need', api.tool === 'move');
    if (api.tool === 'move') return setBase(TOUCH ? `${s.moveTouch}</span><a role="button" tabindex="0" data-keep>${s.moveKeep}</a><span>` : s.moveTip);
    if (api.tool === 'lantern') return setBase(afloat ? '' : s.lanternWater); // said until the first one is on the water
    const it = catalog().find((i) => i.id === api.tool);
    if (it) {
      const tipT = lang === 'zh' ? it.tipZh : it.tipEn;
      return setBase((tipT ?? '') + (it.free && !TOUCH ? ` · ${s.turn}` : ''));
    }
    // nothing in hand: the hint never promises what a click will not do
    setBase('');
  }

  const subs = [];
  let tick = performance.now();
  const KEYS = { chronicle: 'J', photo: 'P', boat: 'B', lanterns: 'L' };
  let factsOf = null;
  const way = createWay({ root, camera });
  // the dark house a wish sends the boat to, the nearest of them
  const wayTo = () => {
    const g = game?.goal, b = play?.boatState;
    if (!b || play.mode !== 'boat' || finale.active || !(g?.way === 'boat')) return null;
    let best = null, bd = Infinity;
    for (const id of g.sites ?? []) { const S = Z().flame?.sites.get(id); if (!S || S.lit) continue; const d = Math.hypot(S.x - b.x, S.z - b.z); if (d < bd) { bd = d; best = S; } }
    return best;
  };
  const over = (rec) => ({ x: rec.x, y: rec.top ?? (rec.y ?? 0) + 7, z: rec.z });
  function familySlip(rec, family, people = [], guest = false) {
    if (!family || finale.active || (play?.mode ?? 'town') === 'festival') return;
    slips.family(over(rec), family, detailOf({ id: rec.id ?? family.zh, people: people ?? [], facts: factsOf?.(rec) }));
  }
  // a bridge, a stage, the pagoda: its own name
  function placeName(rec) {
    if (rec.type === 'house') return null;
    const i = game?.inspect?.(rec);
    if (!i || i.family) return null;
    return i.nameZh || i.nameEn ? { zh: i.nameZh ?? i.nameEn, en: i.nameEn ?? i.nameZh } : null;
  }
  const api = {
    tool: null,
    get lang() { return lang; },
    get selected() { return sel; },
    setLang: (l) => setLang(l),
    setGame(g) {
      game = g;
      if (!g) return;
      const on = (n, f) => { const u = g.on?.(n, f); if (u) subs.push(u); };
      on('produce', (e) => fly(e.goods, new THREE.Vector3(e.rec.x, (e.rec.top ?? e.rec.y + 4), e.rec.z)));
      // a family is home: their name over their roof, and one thing seen of them
      on('homecoming', (e) => { if (e?.rec) familySlip(e.rec, e.family, e.people, e.guest); });
      if (!g.has) on('movein', (e) => { if (e?.rec) familySlip(e.rec, e.family, game.inspect?.(e.rec)?.people); });
      // the wish came true: their thanks, and the seal
      on('goal', (e) => { if (!e?.goal || !has('goal')) return; wish.granted(e.goal); audio?.bell?.(); });
      on('unlock', (e) => {
        for (const id of e.ids ?? []) { const it = catalog().find((i) => i.id === id); if (it && catBtns[it.cat]) { catBtns[it.cat].classList.add('new'); if (!shelfOpen) rollBtn.classList.add('new'); } }
        // (the quarter's own name has the screen first)
        const t = zhen(e);
        if (t) setTimeout(() => say(S().unlock(t), { ms: 3800 }), quarter.on || g.has ? 4600 : 0);
        renderShelf();
      });
      on('gift', (e) => { say(zhen(e), { ms: 4200 }); showGoods(5200); });
      on('finale', (e) => finale.on(e));
      on('loaded', () => { syncHas(); count.sync(Math.floor(game.lamps ?? 0)); });
      on('lamps', (e) => count.sync(Math.floor(e.count ?? e.n ?? game.lamps ?? 0)));
      on('refused', (e) => refuseSay(e));
      on('trader', (d) => {
        // she is worth a word while she is new, when she has what the town is short of, or a whole boatload going cheap;
        // the word says what she has, and leads to her
        // (once she has tied up, not while she is still rowing in, and not over a hand that is lighting lamps)
        clearInterval(boatWord);
        if (d?.phase === 'arrive') boatWord = setInterval(() => { if (!api.tool && !game?.trader?.present) clearInterval(boatWord); else if (!api.tool && Z().life?.traderIn && performance.now() > undoTill) tellBoat(); }, 700);
        if (cardFor?.kind === 'trader') { if (d?.phase === 'leave') api.select(null); else fillTrader(); }
      });
      on('select', (e) => api.select(e.hit));
      on('history', () => { last.hist = ''; });
      on('built', () => { localStorage.setItem('denghe.built', Number(localStorage.getItem('denghe.built') || 0) + 1); hintBase(); });
      on('removed', (e) => { if (sel?.rec && (sel.rec === e?.rec || (e?.id != null && sel.rec.id === e.id))) api.select(null); });
      on('changed', () => {
        // a chosen building that is gone (demolished, undone) takes its menu and card with it
        if (sel?.kind === 'building' && !game.inspect?.(sel.rec)) api.select(null);
        if (cardFor) openCard(cardFor);
        if (sel?.kind === 'building') buildRadial(sel.rec);
        syncShelf(true);
      });
      syncCats();
      renderShelf();
      syncText();
      syncHas();
      count.sync(Math.floor(game.lamps ?? 0));
    },
    setPlay(p) {
      play = p;
      if (!p?.on) return;
      p.on('mode', ({ mode }) => {
        root.classList.toggle('mode-boat', mode === 'boat');
        root.classList.toggle('mode-festival', mode === 'festival');
        if (mode !== 'town') { api.select(null); closeAlbum(); }
        hintBase();
      });
      p.on('prompt', (q) => { boatPrompt.textContent = q ? zhen(q) : ''; });
      p.on('net', (e) => {
        if (e.state === 'result') {
          const s = S(), q = e.quality;
          netRes.innerHTML = q === 'miss' ? s.netMiss : `${q === 'fine' ? s.netFine : s.netGood}${e.goods?.rice ? ` <img alt="" src="${IC('rice')}"> +${e.goods.rice}` : ''}`;
        } else if (e.state !== 'idle') netRes.textContent = '';
      });
      p.on('festival', (e) => {
        if (e.phase === 'start') { fest.innerHTML = `<h2>${zhen(e)}</h2>`; fest.classList.add('on'); festUp = performance.now() + 4900; setTimeout(() => fest.classList.remove('on'), 4200); }
        // the first words wait till the title has gone, and any words for what they speak of (data.after)
        if (e.phase === 'beat') {
          clearTimeout(festT);
          const t = e.zh || e.en ? zhen(e) : '', put = () => { if (t) festCap.textContent = t; festCap.classList.toggle('on', !!t); festT = setTimeout(() => festCap.classList.remove('on'), 6500); }, w = Math.max(festUp - performance.now(), (e.data?.after ?? 0) * 1000);
          if (w > 0) festT = setTimeout(put, w); else put();
        }
        if (e.phase === 'end') { clearTimeout(festT); fest.classList.remove('on'); festCap.classList.remove('on'); }
      });
      p.on('lantern', () => { if (!afloat) { afloat = true; hintBase(); } });
    },
    // the flame's hand is down (the corners step out of its way), or has been up for a moment
    stroke(on) { clearTimeout(strokeT); if (on) root.classList.add('stroking'); else strokeT = setTimeout(() => root.classList.remove('stroking'), 1500); },
    setTool(id) {
      const was = api.tool;
      api.tool = id;
      flameBtn.classList.toggle('held', id === 'flame');
      flameBtn.setAttribute('aria-pressed', String(id === 'flame'));
      flameBtn.querySelector('em').textContent = id === 'flame' ? W[lang].flameDown : W[lang].flame;
      root.classList.toggle('holding', id === 'flame');
      const it = id && id !== 'flame' && id !== 'lantern' && id !== 'move' ? catalog().find((i) => i.id === id) : null;
      if (it) {
        // a piece taken up from anywhere (a key, a wish) has the scroll open at its bookmark; on a small screen the
        // scroll then rolls up to a strip with the piece's name, to give the town back
        if (!shelfOpen || (it.cat ?? 'home') !== cat) openCat(it.cat ?? 'home');
        if (root.classList.contains('compact')) build.classList.remove('open');
      } else if (shelfOpen && (id === 'flame' || id === 'lantern' || (!id && was && root.classList.contains('compact') && !build.classList.contains('open')))) openCat(null);
      if (id) wish.fold();
      syncShelf(true);
      syncStrip();
      lanternBtn.classList.toggle('on', id === 'lantern');
      hintBase();
    },
    // thumbs: { id: { day: { top, refl }, night: { top, refl } } }
    setThumbs(map) { thumbs = { ...thumbs, ...map }; renderShelf(); },
    // (main.js points a newcomer at the shelf; there may not be one yet)
    say(html, opt) { if (has('shelf')) say(html, opt); },
    // rec → what stands by a house that a slip may speak of (words.js seenThere)
    setFacts(f) { factsOf = f; },
    // a word about what just happened to the light (play/habits.js)
    tell(k) { const x = W[lang].tell?.[k]; if (x) say(x, { ms: 5200 }); },
    // the catalog changed under us (a module came online): categories and the open shelf again
    refresh() { syncCats(); renderShelf(); },
    pieceAt(n) { if (!has('shelf')) return null; const id = Object.keys(pieceEls)[n]; return id && !pieceEls[id].it.locked ? id : null; },
    built(it, undoable = true) { say(S().built(zhen(it)), { ms: 4200, undo: undoable }); },
    // ---- the light being carried (main.js passes on the flame's and the game's events)
    lamp(e) { if (finale.active) return; count.lamp(e); if (has('counter')) root.classList.add('has-counter'); guide.caught(e.by); if (e.by === 'hand') { root.classList.add('lit1'); wish.fold(); } },
    site(e) {
      guide.lit();
      const rec = e?.rec ?? e?.site?.rec;
      if (!rec || finale.active) return;
      // the game sends the family home by itself; anything nobody lives in speaks here
      if (game?.has) { const f = placeName(rec); if (f) slips.family(over(rec), f, detailOf({ id: rec.id, kind: e.site?.kind ?? rec.type })); return; }
      const i = game?.inspect?.(rec);
      if (i?.family) familySlip(rec, i.family, i.people);
    },
    quarter(e) { const q = e?.quarter ?? e; if (!q || finale.active) return; slips.clear(); quarter.show(q); },
    far(e) {
      const F = Z().flame;
      if (!F || !e?.site || e.shown || finale.active || quarter.on) return;
      const Q = (game?.quarters ?? []).find?.((q) => q.sites?.includes(e.site.id));
      slips.hint(e, W[lang].far[whyFar(F, e.site, () => Q?.id)]);
    },
    reveal(e) {
      const id = e?.id ?? e, s = W[lang].arrive;
      syncHas();
      if (id === 'goods') showGoods(6000);
      if (id === 'shelf') { syncCats(); renderShelf(); }
      if (NODE[id]) arrive(NODE[id](), s[id], TOUCH ? '' : KEYS[id] ?? '');
    },
    removed(name, undoable = true) { say(S().removed(name), { ms: undoable ? 12000 : 4200, undo: undoable }); },
    flash(msg) { say(msg, { warn: true, ms: 1800 }); },
    // the piece is down and the hand empty: the scroll rolls up off the new house
    rollUp() { if (shelfOpen) { openCat(null); showGoods(3200); } },
    note(key, ms = 2200) { say(S()[key], { ms }); },
    hoverName(x, y, text) {
      // (a finger does not hover: only a mouse has a name under it)
      if (!text || TOUCH) { if (nameTip.classList.contains('on')) nameTip.classList.remove('on'); return; }
      if (nameTip.textContent !== text) nameTip.textContent = text;
      nameTip.style.transform = `translate(${Math.round(x + 18)}px, ${Math.round(y + 16)}px)`;
      nameTip.classList.add('on');
    },
    refuse(x, y, r) {
      if (!r) { if (tip.classList.contains('on')) tip.classList.remove('on'); tipKey = ''; return; }
      const miss = r.missing && Object.keys(r.missing).length ? r.missing : null;
      const key = lang + (miss ? JSON.stringify(miss) : zhen(r.reason) || 'b');
      if (key !== tipKey) {
        tipKey = key;
        tip.innerHTML = miss ? `${S().short} ${costHtml(miss)}` : zhen(r.reason) || S().blocked;
      }
      // whole on the screen, wherever the piece is held
      const tb = tip.getBoundingClientRect(), tw = tb.width || 200, th = tb.height || 40;
      tip.style.transform = `translate(${Math.round(Math.max(8, Math.min(x + 18, innerWidth - tw - 8)))}px, ${Math.round(Math.min(y + 14, innerHeight - th - 8))}px)`;
      tip.classList.add('on');
    },
    select(hit) {
      if (!hit) {
        sel = null; radialKey = '';
        radial.classList.remove('on'); mark.classList.remove('on'); root.classList.remove('choosing');
        openCard(null);
        if (game?.selected) game.select?.(null);
        return;
      }
      sel = hit;
      if (shelfOpen) openCat(null);
      // before there is anything to build with, a house is only somebody's house
      if (hit.kind === 'building' && !has('shelf')) { radialKey = ''; openCard(hit); return; }
      if (hit.kind === 'building') {
        const k = 'b' + (hit.rec.id ?? hit.rec.x + ',' + hit.rec.z);
        if (k !== radialKey) { radialKey = k; radial.classList.remove('on'); anchorX = anchorY = -1; buildRadial(hit.rec); }
        if (cardFor) openCard({ kind: 'building', rec: hit.rec });
      } else {
        radial.classList.remove('on'); mark.classList.remove('on'); radialKey = ''; root.classList.remove('choosing');
        openCard(hit);
      }
    },
    show(v) { root.classList.toggle('away', !v); },
    get albumOpen() { return album.classList.contains('on'); },
    closeAlbum,
    openAlbum,
    photo,
    escape() {
      if (finale.active) return finale.escape();
      if (photo.on) { photo.exit(); return true; }
      if (time.classList.contains('open') && !root.querySelector('.lr-glyph.open')) { openTime(false); if (time.contains(document.activeElement)) document.activeElement.blur(); return true; }
      const fan = root.querySelector('.lr-glyph.open');
      if (fan) { fan.classList.remove('open'); return true; }
      if (album.classList.contains('on')) { closeAlbum(); return true; }
      if (shelfOpen && !api.tool) { openCat(null); return true; }
      // one level at a time: a building's card goes back to its ring, the ring to nothing
      if (cardFor && sel?.kind === 'building') { openCard(null); return true; }
      if (sel || cardFor) { api.select(null); return true; }
      return false;
    },
    get text() { return S(); },
    beckon,
    // the ring is up for a chosen building: one token of it pulses (a goal's "show me")
    beckonRadial(k, msg) {
      if (msg) say(msg, { ms: 3400 });
      setTimeout(() => { const b = radial.querySelector(`.lr-rb.${k}`); if (b) beckon(b); }, 700);
    },
    lantern() { if (has('lanterns')) lanternBtn.click(); },
    // the town mounted as a scroll, at any time (the chronicle, a test)
    scroll() { finale.look(); },
    get wish() { return wish; },
    update() {
      const now = performance.now(), dt = Math.min(0.1, (now - tick) / 1000);
      tick = now;
      light.update(dt); count.update(dt); slips.update(quarter.on ? 0 : dt); finale.update(dt);
      if (quarter.on !== last.naming) { last.naming = quarter.on; root.classList.toggle('naming', quarter.on); }
      if (game?.has && !(game.lamps > 0) && root.classList.contains('has-counter')) { syncHas(); count.sync(0); }
      const night = (env.night ?? 0) > 0.42;
      if (night !== last.night) { last.night = night; root.classList.toggle('night', night); }
      syncTime(false);
      if (game) {
        const s = S();
        for (const k of RES) {
          const v = Math.floor(game.stock?.[k] ?? 0);
          if (v !== last.res[k]) {
            if (last.res[k] != null && v > last.res[k]) bump(k);
            last.res[k] = v;
            resEl[k].b.textContent = v;
            const rate = game.rates?.[k];
            // (the people never eat the last of the rice; the count standing still there has to say why)
            const bare = k === 'rice' && rate < 0 && (game.stock?.rice ?? 99) <= 25;
            resEl[k].label.textContent = `${s.res[k]} · ${bare ? s.bare : `${rate ? `${s.perDay} ${rate > 0 ? '+' : ''}${Math.round(rate)} · ` : ''}${s.from[k]}`}`;
            syncShelf(false);
          }
        }
        const town = (play?.mode ?? 'town') === 'town' && !root.classList.contains('away') && !photo.on && !finale.active;
        way.update(dt, play?.boatState, wayTo());
        guide.update(dt, town && !wish.isOpen);
        wish.update(dt, game.goal ?? null, town && has('goal'));
        const hk = `${game.canUndo}:${game.canRedo}`;
        if (hk !== last.hist) {
          last.hist = hk; undoBtn.disabled = !game.canUndo; redoBtn.disabled = !game.canRedo;
          undoBtn.classList.toggle('none', !game.canUndo); redoBtn.classList.toggle('none', !game.canRedo);
          undoBtn.title = (game.canUndo ? s.undo : s.nothingUndo) + ' (⌘Z)'; redoBtn.title = (game.canRedo ? s.redo : s.nothingRedo) + ' (⇧⌘Z)';
        }
        if (sel?.kind === 'building' || sel?.kind === 'person') {
          const a = game.anchor?.();
          // a person is a few pixels tall from up here: a caret over the head says which one the card is about
          if (a && sel.kind === 'person') {
            mark.classList.add('who'); mark.classList.toggle('on', a.on !== false);
            mark.style.transform = `translate(${Math.round(a.x)}px, ${Math.round(a.y)}px)`;
          } else mark.classList.remove('who');
          if (a && sel.kind === 'building') {
            const x = Math.round(a.x), y = Math.round(a.y);
            if (radial.classList.contains('band')) {
              if (anchorX !== -2) {
                anchorX = -2; radial.style.transform = `translate(${Math.round(innerWidth / 2)}px, ${Math.round(innerHeight - 132)}px)`;
                // a house the band would cover comes up into the open part of the screen
                if (rig && (y > innerHeight - 300 || y < 170)) { rig.goal.x = sel.rec.x; rig.goal.z = sel.rec.z; }
              }
            } else if (x !== anchorX || y !== anchorY) {
              anchorX = x; anchorY = y;
              const small = radial.classList.contains('small'), R = small ? RING_S : RING;
              ringOff ??= ringAt ? [ringAt.x - x, ringAt.y - y] : [0, 0];
              const cx = Math.min(Math.max(x + ringOff[0], R + 64), innerWidth - R - 64);
              let top = small ? R + 92 : R + 175;
              if (dialRect && cx + R + 70 > dialRect.left) top = Math.max(top, dialRect.bottom + R + (small ? 20 : 40));
              const cy = Math.min(Math.max(y + ringOff[1], top), innerHeight - R - (small ? 76 : 130));
              radial.style.transform = `translate(${cx}px, ${cy}px)`;
              mark.style.transform = `translate(${x}px, ${y}px)`;
            }
            // the card, once open, stands in for the ring; the band stays while its house is off screen
            // and the ring asks whether the point it opened round is in view, not the roof: close to a tall house the roof
            // is over the top of the screen, and a click on its door lit the outline and opened nothing
            const rx = x + (ringOff?.[0] ?? 0), ry = y + (ringOff?.[1] ?? 0);
            const seen = a.front !== false && rx > -80 && rx < innerWidth + 80 && ry > (ringAt ? -80 : -420) && ry < innerHeight + 80;
            const vis = (radial.classList.contains('band') || seen) && !cardFor;
            if (vis !== radial.classList.contains('on')) radial.classList.toggle('on', vis);
            mark.classList.toggle('on', a.on !== false && vis);
          }
        }
      }
      if (play) {
        const lo = !!play.lanterns; // by day too: taking one up brings the dusk on
        if (lo !== last.lanternOn) { last.lanternOn = lo; lanternBtn.classList.toggle('off', !lo); }
        const f = festReady();
        // it calls until it has been held; after that it is there to be held again, and says its name when pointed at
        const fk = f ? lang + f.id + !!f.held : '';
        if (fk !== last.fest) {
          last.fest = fk;
          festBtn.style.display = f ? '' : 'none';
          root.classList.toggle('has-fest', !!f); festBtn.classList.toggle('call', !!f && !f.held);
          if (f) { festBtn.querySelector('img').src = IC(FEST_ICON[f.id] ?? 'skylantern'); festBtn.querySelector('span').textContent = zhen(f); festBtn.setAttribute('aria-label', S().festReady(zhen(f))); }
        }
        const n = play.net;
        const show = play.mode === 'boat' && n && n.state && n.state !== 'idle';
        if (show !== netShown) { netShown = show; net.classList.toggle('on', show); }
        // the ring is for the hand's timing: once the net has left it, it is the net one looks at
        if (show && (n.state !== 'windup') !== netOut) { netOut = !netOut; net.classList.toggle('out', netOut); }
        if (show && n.state === 'windup') {
          const ph = n.phase ?? 0;
          if (Math.abs(ph - netPh) > 0.003) {
            netPh = ph;
            netRing.style.transform = `scale(${(0.25 + ph * 0.75).toFixed(3)})`;
            const [a, b] = n.sweet ?? [0.7, 0.85];
            const rm = 100 * (0.25 + ((a + b) / 2) * 0.75), rw = 100 * (b - a) * 0.75;
            netGoal.setAttribute('r', rm.toFixed(1));
            netGoalW.setAttribute('r', rm.toFixed(1));
            netGoalW.setAttribute('stroke-width', Math.max(2, rw * 2).toFixed(1));
          }
        }
      }
    },
  };
  openCat(null);
  syncText();
  return api;
}
