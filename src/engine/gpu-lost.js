// The GPU can let go of a page: a phone back from another app, a driver restarting, memory running out. What stands on
// it was partly made there and cannot simply be sent again, so the page starts over on its own, on the same town, at
// the same place and hour. Twice in ten minutes and it comes back asking for less (device.js); after the fourth it
// waits to be told.
const T = {
  zh: { lost: '灯灭了一下，正在点回来', often: '画面停了几次，镇子存好了', again: '再点亮', none: '这个浏览器画不出这条河', how: '它需要 WebGL 2。\n请换新版的 Chrome、Edge 或 Safari，\n或在浏览器设置里打开硬件加速。' },
  en: { lost: 'The lamps went out for a moment. Lighting them again', often: 'The picture has stopped a few times. Your town is saved', again: 'Light it again', none: 'This browser cannot draw the river', how: 'It needs WebGL 2.\nTry a current Chrome, Edge or Safari,\nor turn on hardware acceleration in the browser settings.' },
};
const words = () => T[document.documentElement.lang === 'en' ? 'en' : 'zh'];
const VIEW = 'denghe.view', LOST = 'denghe.lost';

function cover(line, more, button, onPress) {
  const d = document.createElement('div');
  d.setAttribute('role', 'alert');
  d.style.cssText = "position:fixed;inset:0;z-index:60;display:grid;place-content:center;justify-items:center;gap:18px;padding:0 28px;text-align:center;background:radial-gradient(70% 60% at 50% 42%,#3a3a44 0%,#1f2532 46%,#121722 100%);color:#f3e8d2;font:400 19px/1.8 'Noto Serif SC Variable','Songti SC',STSong,serif;letter-spacing:.06em;opacity:0;transition:opacity .5s";
  const p = document.createElement('p'); p.style.margin = '0'; p.textContent = line; d.append(p);
  if (more) { const m = document.createElement('p'); m.style.cssText = 'margin:0;max-width:30em;font-size:15px;color:rgba(243,232,210,.72);white-space:pre-line'; m.textContent = more; d.append(m); }
  if (button) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = button;
    b.style.cssText = 'min-height:48px;padding:0 30px;border:0;border-radius:3px;background:#efe2c4;color:#2a2018;font:inherit;font-size:17px;letter-spacing:.1em;cursor:pointer';
    b.addEventListener('click', onPress); d.append(b);
  }
  document.body.append(d);
  requestAnimationFrame(() => { d.style.opacity = '1'; });
}

// getGame: the game once it is up; getView: where the eye stands
export function watchLoss(canvas, getGame, getView) {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    let times = [];
    try {
      times = JSON.parse(sessionStorage.getItem(LOST) || '[]').filter((t) => Date.now() - t < 6e5);
      times.push(Date.now());
      sessionStorage.setItem(LOST, JSON.stringify(times));
      if (times.length >= 2) sessionStorage.setItem('denghe.lean', '1');
      const v = getView();
      if (v) sessionStorage.setItem(VIEW, JSON.stringify(v));
    } catch { /* no storage: it still starts again */ }
    const g = getGame();
    g?.save?.();
    const again = () => { if (g?.reopen) g.reopen(); else location.reload(); };
    const t = words();
    if (times.length > 4) { cover(t.often, '', t.again, again); return; }
    cover(t.lost);
    // a hidden page is given no GPU: it waits until it is looked at
    const go = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', go); setTimeout(again, 700); };
    document.addEventListener('visibilitychange', go);
    go();
  });
}

// the view the page before this one was lost at, once
export function takeView() {
  try { const v = JSON.parse(sessionStorage.getItem(VIEW)); sessionStorage.removeItem(VIEW); return Array.isArray(v) && v.length === 6 && v.every(Number.isFinite) ? v : null; } catch { return null; }
}

// the river cannot be drawn here at all
export function cannotDraw() { const t = words(); cover(t.none, t.how); }
