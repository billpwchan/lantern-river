// The end. While the lamps go out and the light runs down the river there is nothing on the screen but the river. Then
// the town is mounted as a handscroll: its name written at the head, the whole river as it burns now (panorama.js),
// and at the foot the day, the lamps and every family that lives there. It unrolls from the right, slides under a
// hand, and can be kept as a picture, only if the player asks.
import { el, btn, cnBig, brushReady, still, TOUCH } from './parts.js';
import { W } from './words.js';
import { panorama } from './panorama.js';

const H = 1000; // the painting's height in the scroll, px
const HEAD = 760, SILK = 46;
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const nameKey = 'denghe.name';

// xuan paper with flecks of gold in it, the same sheet every time
function sheet(ctx, x, y, w, h, seed = 7, flecks = 1) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#f1e6cd'); g.addColorStop(0.5, '#eee0c3'); g.addColorStop(1, '#e6d6b4');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let i = 0; i < (w * h) / 900; i++) { ctx.fillStyle = `rgba(${120 + r() * 60},${90 + r() * 40},${50 + r() * 30},${0.02 + r() * 0.05})`; ctx.fillRect(x + r() * w, y + r() * h, 1 + r() * 14, 0.7 + r()); }
  for (let i = 0; i < ((w * h) / 5200) * flecks; i++) {
    const cx = x + r() * w, cy = y + r() * h, z = 1.2 + r() * r() * 8, a = r() * 6.3;
    ctx.fillStyle = `rgba(${188 + r() * 40},${142 + r() * 36},${62 + r() * 30},${0.3 + r() * 0.5})`;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) { const b = a + (k / 5) * 6.283, q = z * (0.55 + r() * 0.6); ctx.lineTo(cx + Math.cos(b) * q, cy + Math.sin(b) * q); }
    ctx.fill();
  }
  ctx.restore();
}
// mounting silk: a small diaper woven tone on tone
function silk(ctx, x, y, w, h, base = '#3f4c55') {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(226,210,176,.13)'; ctx.lineWidth = 1.2;
  const p = 24;
  for (let j = -1; j * p * 0.5 < h + p; j++) for (let i = -1; i * p < w + p; i++) {
    const cx = x + i * p + (j & 1 ? p / 2 : 0), cy = y + j * p * 0.5;
    ctx.beginPath(); ctx.moveTo(cx, cy - p * 0.36); ctx.lineTo(cx + p * 0.36, cy); ctx.lineTo(cx, cy + p * 0.36); ctx.lineTo(cx - p * 0.36, cy); ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}
const gold = (ctx, x, y, w, h, t = 2) => { ctx.strokeStyle = '#b8924a'; ctx.lineWidth = t; ctx.strokeRect(x, y, w, h); };

export function createFinale({ root, getLang, getGame, scene, light, audio, guideRow, onActive }) {
  const veil = el('div', 'lr-fin');
  veil.innerHTML = '<div class="making"><i></i><span></span></div>';
  root.appendChild(veil);
  const hint = el('div', 'lr-guide', '<div class="lr-paper"><span></span></div>');
  root.appendChild(hint);
  const assets = () => Promise.all([loadImg('./assets/brand/seal.png'), document.fonts.load("600 40px 'Cormorant Garamond'")]);
  let phase = null, t = 0, pic = null, facts = null, view = null, url = null, seal = null;

  const w = () => W[getLang()].finale;
  const defName = () => (getLang() === 'zh' ? '灯河' : 'Lantern River');
  const townName = () => { try { return localStorage.getItem(nameKey) || defName(); } catch { return defName(); } };
  const isCn = (s) => /[\u3400-\u9fff]/.test(s);

  // everyone in town, a family a name
  function families() {
    const R = getGame()?.residents?.families;
    if (!R?.values) return [];
    const zh = getLang() === 'zh', out = [], seen = new Set();
    for (const f of R.values()) { const n = zh ? f.surname?.[0] : f.surname?.[1]; if (n) { out.push(n); seen.add(n); } }
    return out;
  }

  // ---------------------------------------------------------------- the leaves of the scroll
  function drawHead(ctx, x, y, wd, h) {
    sheet(ctx, x, y, wd, h, 11, 1.6);
    const name = townName(), cn = isCn(name);
    ctx.fillStyle = '#1d1712'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (cn) {
      const L = [...name].slice(0, 6), per = L.length > 3 ? Math.ceil(L.length / 2) : L.length, cols = Math.ceil(L.length / per);
      const fs = Math.min((h * 0.8) / per, (wd * 0.8) / cols, h * 0.36);
      ctx.font = `${fs}px 'lr-brush', 'lr-brush-more', 'Noto Serif SC Variable', serif`;
      L.forEach((c, i) => { const q = Math.floor(i / per), k = i % per, n = Math.min(per, L.length - q * per); ctx.fillText(c, x + wd / 2 + ((cols - 1) / 2 - q) * fs * 1.04, y + h / 2 + (k - (n - 1) / 2) * fs * 0.98 + fs * 0.02); });
    } else {
      const words = name.split(/\s+/), lines = [];
      for (const q of words) { if (lines.length && (lines[lines.length - 1] + ' ' + q).length < 9) lines[lines.length - 1] += ' ' + q; else lines.push(q); }
      let fs = h * 0.2;
      ctx.font = `600 ${fs}px 'Cormorant Garamond', serif`;
      const m = Math.max(...lines.map((l) => ctx.measureText(l).width));
      fs *= Math.min(1, (wd * 0.8) / m);
      ctx.font = `600 ${fs}px 'Cormorant Garamond', serif`;
      lines.forEach((l, i) => ctx.fillText(l, x + wd / 2, y + h / 2 + (i - (lines.length - 1) / 2) * fs * 1.02));
    }
    const s = h * 0.115;
    ctx.globalAlpha = 0.93; ctx.drawImage(seal, x + wd * 0.1, y + h * 0.82, s, s * (seal.height / seal.width)); ctx.globalAlpha = 1;
  }
  const FOOT = () => { const n = families().length; return Math.min(1500, 620 + Math.max(0, n - 30) * (getLang() === 'zh' ? 11 : 9)); };
  function drawFoot(ctx, x, y, wd, h, { down = false } = {}) {
    sheet(ctx, x, y, wd, h, 23, 0.8);
    const zh = getLang() === 'zh', F = families(), f = facts;
    ctx.fillStyle = '#241c15'; ctx.textBaseline = 'middle';
    if (zh) {
      // written down the page, from the right
      const big = down ? 78 : Math.min(h * 0.062, 62), sm = down ? 40 : Math.min(h * 0.036, 36), pad = Math.min(wd, h) * 0.1;
      const L = [`第${cnBig(f.day)}日`, `灯${cnBig(f.lamps)}盏`, `人家${cnBig(f.families)}户`];
      ctx.textAlign = 'center';
      let cx = x + wd - pad - big / 2;
      ctx.font = `${big}px 'lr-brush', 'lr-brush-more', 'Noto Serif SC Variable', serif`;
      for (const l of L) { [...l].forEach((c, i) => ctx.fillText(c, cx, y + pad + big / 2 + i * big * 1.06)); cx -= big * 1.5; }
      cx -= sm * 0.5;
      ctx.font = `500 ${sm}px 'Noto Serif SC Variable', serif`; ctx.fillStyle = '#4a3b2c';
      const per = Math.floor((h - pad * 2) / (sm * 2.9)), end = x + pad * 0.7 + (down ? 0 : sm);
      for (let i = 0; i < F.length; i++) {
        const c = Math.floor(i / per), px = cx - c * sm * 1.75;
        if (px < end) break;
        [...(F[i] + '家')].forEach((ch, k) => ctx.fillText(ch, px, y + pad + sm / 2 + (i % per) * sm * 2.9 + k * sm * 1.12));
      }
    } else {
      const big = down ? 92 : Math.min(h * 0.062, 60), sm = down ? 46 : Math.min(h * 0.034, 33), pad = down ? 78 : Math.min(wd, h) * 0.1;
      ctx.textAlign = 'left'; ctx.font = `600 ${big}px 'Cormorant Garamond', serif`;
      let py = y + pad + big / 2;
      for (const l of [`Day ${f.day}`, `${f.lamps.toLocaleString('en')} lanterns`, `${f.families} families`]) { ctx.fillText(l, x + pad, py); py += big * 1.14; }
      ctx.font = `500 ${sm}px 'Cormorant Garamond', serif`; ctx.fillStyle = '#4a3b2c';
      py += sm * 0.6;
      let line = '';
      const flush = () => { ctx.fillText(line, x + pad, py); py += sm * 1.3; line = ''; };
      for (let i = 0; i < F.length; i++) { const q = (line ? line + ', ' : '') + F[i]; if (ctx.measureText(q).width > wd - pad * 2) { line += ','; flush(); line = F[i]; } else line = q; if (py > y + h - pad) { line = ''; break; } }
      if (line) flush();
    }
  }
  function drawPicture(ctx, src, sx, sw, x, y, wd, h) {
    ctx.save();
    ctx.filter = 'brightness(1.16) contrast(1.05) saturate(1.1)';
    ctx.drawImage(src, sx, 0, sw, src.height, x, y, wd, h);
    ctx.restore();
    // the far fields go into the night's mist, as they would on silk
    const g = ctx.createLinearGradient(0, y, 0, y + h * 0.34);
    g.addColorStop(0, 'rgba(38,48,72,.8)'); g.addColorStop(0.5, 'rgba(38,48,72,.3)'); g.addColorStop(1, 'rgba(38,48,72,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, wd, h * 0.34);
  }

  // the handscroll, right to left: head, picture, foot
  function mount() {
    const pw = Math.round((pic.width / pic.height) * H), foot = FOOT(), gap = 34;
    const c = canvasOf(foot + pw + HEAD + gap * 2 + SILK * 2, H + SILK * 2), ctx = c.getContext('2d');
    silk(ctx, 0, 0, c.width, c.height);
    let x = SILK;
    drawFoot(ctx, x, SILK, foot, H); gold(ctx, x, SILK, foot, H); x += foot + gap;
    drawPicture(ctx, pic, 0, pic.width, x, SILK, pw, H); gold(ctx, x, SILK, pw, H, 3); x += pw + gap;
    drawHead(ctx, x, SILK, HEAD, H); gold(ctx, x, SILK, HEAD, H);
    return c;
  }
  // for a phone held upright a scroll six times as wide as it is high is a thread: the picture comes down the page in
  // three lengths instead, read from the top
  // (read at a third of its size on the phone, so its last leaf is lettered larger, and is as long as the names need)
  function footDown(iw) {
    if (getLang() === 'zh') return 760;
    const q = canvasOf(4, 4).getContext('2d');
    q.font = "500 46px 'Cormorant Garamond', serif";
    const lines = Math.ceil((q.measureText(families().join(', ')).width * 1.06) / (iw - 156));
    return Math.min(1500, Math.round(156 + 3 * 92 * 1.14 + 46 * 0.6 + lines * 46 * 1.3));
  }
  function page() {
    const wd = 1242, m = 54, iw = wd - m * 2, n = 3, ih = Math.round((iw * n) / (pic.width / pic.height)), hh = 640, gap = 26, fh = footDown(iw);
    const c = canvasOf(wd, m * 2 + hh + gap + (ih + gap) * n + fh), ctx = c.getContext('2d');
    silk(ctx, 0, 0, c.width, c.height);
    let y = m;
    drawHead(ctx, m, y, iw, hh); gold(ctx, m, y, iw, hh); y += hh + gap;
    for (let i = 0; i < n; i++) { const sw = pic.width / n; drawPicture(ctx, pic, pic.width - sw * (i + 1), sw, m, y, iw, ih); gold(ctx, m, y, iw, ih, 3); y += ih + gap; }
    drawFoot(ctx, m, y, iw, fh, { down: true }); gold(ctx, m, y, iw, fh);
    return c;
  }
  const upright = () => TOUCH && innerWidth < innerHeight;
  const blobOf = () => new Promise((res) => (upright() ? page() : mount()).toBlob(res, 'image/jpeg', 0.92));

  // ---------------------------------------------------------------- on the screen
  async function open(town) {
    const s = w(), game = getGame();
    facts = { day: Math.max(1, Math.floor(town?.day ?? game?.day ?? 1)), lamps: Math.floor(town?.lamps ?? game?.lamps ?? 0), people: Math.floor(town?.people ?? game?.people ?? 0), families: Math.floor(town?.families ?? families().length) };
    veil.querySelector('.making span').textContent = s.making;
    veil.classList.add('on');
    await new Promise((r) => setTimeout(r, still() ? 60 : 900));
    if (phase !== 'scroll') return;
    [seal] = await assets();
    pic = await panorama({ ...scene(), height: H });
    await Promise.all([brushReady('〇一二三四五六七八九十百千第日灯盏人家户河'), brushReady(townName()), document.fonts.load("500 36px 'Noto Serif SC Variable'", families().join('') + '家')]);
    if (phase !== 'scroll') return;
    show(mount());
  }
  function show(c) {
    view?.remove();
    const s = w();
    view = el('div', 'lr-hand');
    view.setAttribute('role', 'dialog');
    view.innerHTML = `<div class="lie"><i class="rod l"></i><div class="roll" tabindex="0"></div><i class="rod r"></i></div>
      <div class="foot"><label class="lr-paper"><span>${s.name}</span><input type="text" maxlength="18" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
      <div class="acts"></div></div>`;
    const roll = view.querySelector('.roll'), name = view.querySelector('input'), acts = view.querySelector('.acts');
    roll.appendChild(c);
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `${townName()}, ${facts.day} ${s.day}, ${facts.lamps} ${s.lamps}, ${facts.families} ${s.families}`);
    name.value = townName();
    const rename = async () => {
      const v = name.value.trim();
      try { if (v && v !== defName()) localStorage.setItem(nameKey, v); else localStorage.removeItem(nameKey); } catch { /* private window */ }
      await brushReady(townName());
      const x = roll.scrollLeft, n = mount();
      roll.replaceChildren(n); roll.scrollLeft = x;
    };
    name.addEventListener('change', rename);
    name.addEventListener('focus', () => { roll.scrollTo({ left: roll.scrollWidth, behavior: still() ? 'auto' : 'smooth' }); });
    name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') name.blur(); });
    const save = btn('lr-tag main', s.save), back = btn('lr-tag plain', s.back);
    let busy = false;
    const keep = (f) => async () => { if (busy) return; busy = true; try { await f(await blobOf()); } catch (e) { if (e?.name !== 'AbortError') console.error(e); } busy = false; };
    save.addEventListener('click', keep((b) => { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); const a = el('a'); a.href = url; a.download = `${townName()}.jpg`; document.body.appendChild(a); a.click(); a.remove(); }));
    acts.append(save);
    if (navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] })) {
      const share = btn('lr-tag paper', s.share);
      share.addEventListener('click', keep((b) => navigator.share({ files: [new File([b], `${townName()}.jpg`, { type: 'image/jpeg' })] })));
      acts.append(share);
    }
    back.addEventListener('click', () => close());
    acts.append(back);
    root.appendChild(view);
    // it opens from the head, at the right, and the eye goes slowly down the river until a hand takes over
    roll.scrollLeft = roll.scrollWidth;
    void view.offsetWidth;
    view.classList.add('on'); veil.classList.add('mounted'); veil.classList.remove('busy');
    let own = false, x = roll.scrollLeft, last = 0;
    const take = () => { own = true; };
    for (const k of ['pointerdown', 'wheel', 'touchstart', 'keydown']) roll.addEventListener(k, take, { passive: true });
    let drag = null;
    roll.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { drag = [e.clientX, roll.scrollLeft]; roll.setPointerCapture(e.pointerId); } });
    roll.addEventListener('pointermove', (e) => { if (drag) roll.scrollLeft = drag[1] - (e.clientX - drag[0]); });
    for (const k of ['pointerup', 'pointercancel']) roll.addEventListener(k, () => { drag = null; });
    roll.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { roll.scrollLeft -= e.deltaY; e.preventDefault(); } }, { passive: false });
    const go = (now) => {
      if (own || !view?.isConnected || still()) return;
      const dt = last ? Math.min(50, now - last) : 0; last = now;
      x -= dt * 0.055 * Math.min(1, (now - t0) / 1500);
      if (x <= 0) return;
      roll.scrollLeft = x;
      requestAnimationFrame(go);
    };
    let t0 = 0;
    setTimeout(() => { x = roll.scrollLeft; t0 = performance.now(); requestAnimationFrame(go); }, 2600);
  }
  function close() { const g = getGame(); if (phase && g?.finalePhase) g.finale(false); if (phase) end(); }
  function end() {
    phase = null; hint.classList.remove('on'); light.hideStroke();
    root.classList.remove('fin'); onActive?.(false);
    view?.classList.remove('on'); veil.classList.remove('on', 'mounted');
    const v = view; view = null; pic = null;
    setTimeout(() => v?.remove(), 900);
    if (url) { setTimeout(URL.revokeObjectURL, 30000, url); url = null; }
  }

  return {
    get active() { return phase != null; },
    get phase() { return phase; },
    on(e) {
      t = 0;
      if (e.phase === 'end') return end();
      phase = e.phase;
      root.classList.add('fin'); onActive?.(true);
      if (phase === 'run') { hint.classList.remove('on'); light.hideStroke(); }
      if (phase === 'scroll') open(e.town);
    },
    // the scroll of the town as it stands, without the ceremony (the chronicle opens it again later)
    look() { phase = 'scroll'; root.classList.add('fin'); onActive?.(true); open(null); },
    close,
    escape() { if (phase === 'scroll') { close(); return true; } return phase != null; },
    update(dt) {
      if (!phase) return;
      t += dt;
      // while the town passes the light along, the hand has its flame too
      if (phase === 'run') {
        const on = t > 9 && t < 15;
        if (on !== hint.classList.contains('on')) {
          if (on) { hint.querySelector('span').textContent = w().along; hint.style.transform = `translate(${Math.round((innerWidth - hint.offsetWidth) / 2)}px, ${Math.round(innerHeight * 0.8)}px)`; }
          hint.classList.toggle('on', on);
        }
      }
      // the one lamp is the player's to light: nothing is said unless they stand lost
      if (phase === 'one' && t > 7 && !hint.classList.contains('on')) {
        const P = guideRow();
        if (P) { hint.querySelector('span').textContent = w().hint; hint.classList.add('on'); light.showStroke(() => guideRow()); const m = P[Math.floor(P.length / 2)]; hint.style.transform = `translate(${Math.round(Math.min(innerWidth - hint.offsetWidth - 12, Math.max(12, m.x - hint.offsetWidth / 2)))}px, ${Math.round(Math.min(innerHeight * 0.8, m.y + 60))}px)`; }
      }
    },
  };
}
