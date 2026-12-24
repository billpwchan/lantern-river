// 画卷: the chrome steps aside and the frame is the player's. The shutter is the seal: pressing it takes the frame
// as rendered and inscribes it the way a painter signs a scroll, the name in brush down the calmer upper corner, the
// year, solar term and double-hour beside it, the town's lantern count, and the seal under the inscription.
import { TERMS, cnNum, shichen } from './hud-words.js';

const STEMS = '甲乙丙丁戊己庚辛壬癸', BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const ganzhi = (y) => STEMS[(y - 4) % 10] + BRANCHES[(y - 4) % 12];
function cnBig(n) {
  n = Math.floor(n);
  if (n < 100) return cnNum(n);
  const D = '〇一二三四五六七八九', U = ['', '十', '百', '千', '万'];
  const s = String(n);
  if (s.length > 5) return s;
  let out = '', zero = false;
  for (let i = 0; i < s.length; i++) {
    const d = +s[i], u = U[s.length - 1 - i];
    if (d === 0) { zero = true; continue; }
    if (zero && out) out += '零';
    zero = false;
    out += D[d] + u;
  }
  return out;
}
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

export function createPhoto({ root, canvas, env, getLang, getGame, S, rig, onMode }) {
  const ui = document.createElement('div');
  ui.className = 'lr-photo';
  ui.innerHTML = `<div class="flash"></div><div class="keys lr-t"></div>
    <div class="bar"><button type="button" data-k="back" class="lr-t"></button><button type="button" class="shut"></button><button type="button" data-k="clean" class="lr-t"></button></div>`;
  root.appendChild(ui);
  const shotCard = document.createElement('div');
  shotCard.className = 'lr-mount lr-shot';
  root.appendChild(shotCard);
  const flashEl = ui.querySelector('.flash'), keysEl = ui.querySelector('.keys');
  const shut = ui.querySelector('.shut'), backB = ui.querySelector('[data-k="back"]'), cleanB = ui.querySelector('[data-k="clean"]');
  const assets = Promise.all([loadImg('./assets/brand/wordmark.png'), loadImg('./assets/brand/seal.png')]);
  let on = false, busy = false, lastUrl = null, cardT = 0;

  const key = (e) => {
    if (!on) return;
    if (e.code === 'Space') { e.preventDefault(); shoot(); }
    if (e.code === 'KeyH') ui.classList.toggle('clean');
  };
  addEventListener('keydown', key);
  shut.addEventListener('click', () => shoot());
  backB.addEventListener('click', () => api.exit());
  cleanB.addEventListener('click', () => ui.classList.toggle('clean'));

  function syncText() {
    const s = S();
    keysEl.textContent = matchMedia('(pointer: coarse)').matches ? '' : s.photoKeys;
    backB.textContent = s.back;
    cleanB.textContent = s.clean;
    shut.setAttribute('aria-label', s.shoot);
    shut.title = s.shoot;
  }

  async function shoot() {
    if (busy) return;
    busy = true;
    flashEl.classList.add('on');
    requestAnimationFrame(() => flashEl.classList.remove('on'));
    // a callback queued now runs right after the town's next frame has drawn, while the canvas still holds it
    const frame = await new Promise((res) => requestAnimationFrame(() => {
      const c = document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      c.getContext('2d').drawImage(canvas, 0, 0);
      res(c);
    }));
    try {
      const blob = await inscribe(frame);
      deliver(blob);
    } catch (e) { console.error(e); }
    busy = false;
  }

  async function inscribe(c) {
    const [wm, seal] = await assets;
    await document.fonts.load('500 40px "Noto Serif SC Variable"');
    const W = c.width, H = c.height, ctx = c.getContext('2d');
    const lang = getLang(), game = getGame();
    // the calmer of the two upper corners takes the inscription, and its tone decides ink or lamplight
    const probe = document.createElement('canvas');
    probe.width = 64; probe.height = 36;
    const pc = probe.getContext('2d', { willReadFrequently: true });
    pc.drawImage(c, 0, 0, 64, 36);
    const stat = (x0) => {
      const d = pc.getImageData(x0, 1, 14, 18).data;
      let s = 0, s2 = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; s += l; s2 += l * l; n++; }
      const m = s / n;
      return { m, v: s2 / n - m * m };
    };
    const L = stat(2), R = stat(48);
    const right = R.v <= L.v * 1.15;
    const tone = right ? R.m : L.m;
    const ink = tone > 0.56 ? '#1c1814' : '#f6ecd6';
    const shade = tone > 0.56 ? 'rgba(246,240,228,0.55)' : 'rgba(8,10,16,0.5)';
    const portrait = H > W;
    const u = Math.min(W, H);
    const m = u * 0.05;
    const wmH = portrait ? H * 0.17 : H * 0.29, wmW = wmH * (wm.width / wm.height);
    const tinted = document.createElement('canvas');
    tinted.width = Math.ceil(wmW); tinted.height = Math.ceil(wmH);
    const tc = tinted.getContext('2d');
    tc.drawImage(wm, 0, 0, tinted.width, tinted.height);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = ink;
    tc.fillRect(0, 0, tinted.width, tinted.height);
    const wx = right ? W - m - wmW : m, wy = m;
    ctx.save();
    ctx.shadowColor = shade;
    ctx.shadowBlur = u * 0.02;
    ctx.drawImage(tinted, wx, wy);
    ctx.restore();

    const h = env.hours ?? 12, term = TERMS[env.season];
    const lamps = Math.floor(game?.lamps ?? 0);
    const fs = Math.round(u * 0.022);
    const sealS = u * 0.062;
    ctx.fillStyle = ink;
    ctx.shadowColor = shade;
    ctx.shadowBlur = fs * 0.6;
    let sealX, sealY;
    if (lang === 'zh') {
      // two lines down the page, read right to left: year and term, then the hour and the lanterns
      const lines = [`${ganzhi(new Date().getFullYear())}年${term[0]}`, `${shichen(h)}时${lamps ? `　灯${cnBig(lamps)}盏` : ''}`];
      ctx.font = `500 ${fs}px "Noto Serif SC Variable", "Songti SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const colGap = fs * 1.55, lead = fs * 1.22;
      const x0 = right ? wx - fs * 1.2 : wx + wmW + fs * 1.2;
      let maxY = 0;
      lines.forEach((t, i) => {
        const x = right ? x0 - i * colGap : x0 + (lines.length - 1 - i) * colGap;
        let y = wy + wmH * 0.12;
        for (const ch of t) { if (ch !== '　') ctx.fillText(ch, x, y); y += lead; }
        maxY = Math.max(maxY, y);
      });
      const lastX = right ? x0 - (lines.length - 1) * colGap : x0;
      sealX = lastX - sealS / 2; sealY = maxY + fs * 0.4;
    } else {
      const t = `${term[1]} · ${((Math.floor(h) + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}${lamps ? ` · ${lamps.toLocaleString('en')} lanterns` : ''}`;
      ctx.font = `500 ${fs}px "Noto Serif SC Variable", serif`;
      ctx.textBaseline = 'top';
      ctx.textAlign = right ? 'right' : 'left';
      const ty = wy + wmH + fs * 0.9;
      ctx.fillText('Lantern River', right ? W - m : m, ty);
      ctx.globalAlpha = 0.8;
      ctx.font = `400 ${Math.round(fs * 0.8)}px "Noto Serif SC Variable", serif`;
      ctx.fillText(t, right ? W - m : m, ty + fs * 1.5);
      ctx.globalAlpha = 1;
      sealX = right ? wx - sealS * 1.25 : wx + wmW + sealS * 0.25; sealY = wy + wmH - sealS;
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.92;
    ctx.drawImage(seal, sealX, sealY, sealS, sealS * (seal.height / seal.width));
    ctx.globalAlpha = 1;
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.93));
  }

  function fileName() {
    const lang = getLang(), term = TERMS[env.season], h = env.hours ?? 12;
    return lang === 'zh' ? `灯河 ${term[0]} ${shichen(h)}时.jpg` : `Lantern River - ${term[1]} - ${Math.floor(h)}h.jpg`;
  }
  function deliver(blob) {
    const s = S();
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(blob);
    const name = fileName();
    const file = new File([blob], name, { type: 'image/jpeg' });
    const canShare = navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches;
    if (!canShare) {
      const a = document.createElement('a');
      a.href = lastUrl; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
    }
    shotCard.innerHTML = `<img alt="" src="${lastUrl}"><div class="row"><span>${canShare ? '' : s.saved + ' · '}${name}</span>${canShare ? `<button type="button">${s.share}</button>` : ''}</div>`;
    shotCard.querySelector('button')?.addEventListener('click', () => navigator.share({ files: [file] }).catch(() => {}));
    shotCard.classList.add('on');
    clearTimeout(cardT);
    cardT = setTimeout(() => shotCard.classList.remove('on'), 6000);
  }

  const api = {
    get on() { return on; },
    enter() {
      if (on) return;
      on = true;
      ui.classList.remove('clean');
      if (rig) rig.photo = true;
      onMode(true);
    },
    exit() {
      if (!on) return;
      on = false;
      if (rig) rig.photo = false;
      shotCard.classList.remove('on');
      onMode(false);
    },
    shoot,
    syncText,
  };
  syncText();
  return api;
}
