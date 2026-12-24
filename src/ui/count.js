// The count of the lamps. It is born from the first one: its light rises off the eaves and kindles the lantern at the
// head of the screen. While a hand is lighting, every lamp sends its light up and the count takes it in: the lantern
// swings and brightens, the figure climbs with the stroke. When the hand rests, so does the count, small.
import { el, clamp, still, onScreen } from './parts.js';
import LIT from './art/lantern-lit.webp';

export function createCount({ root, camera, light, onOpen }) {
  const box = el('div', 'lr-count');
  box.setAttribute('role', 'button');
  box.tabIndex = 0;
  box.innerHTML = `<span class="body"><span class="lt"><i class="glow"></i><img alt="" src="${LIT}"></span><b></b></span><span class="lab lr-t"></span>`;
  root.appendChild(box);
  const body = box.querySelector('.body'), lt = box.querySelector('.lt'), glow = box.querySelector('.glow'), num = box.querySelector('b');
  box.addEventListener('click', () => onOpen?.());
  box.addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.preventDefault(); onOpen?.(); } });

  let shown = 0, truth = 0, coming = 0, born = false, heat = 0, swing = 0, vel = 0, scale = 0, last = -1e9, t = 0, awake = true, digits = '', warm = 0;
  let cx = 0, cy = 0;
  // (read a frame later, when the page has been laid out anyway: asked for in the frame that lights a lamp it costs 4 ms)
  const placeSoon = () => { if (!cx) { cx = innerWidth / 2; cy = 40; } requestAnimationFrame(place); };
  const place = () => { const r = lt.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height * 0.5; };
  addEventListener('resize', () => { place(); });

  function write(n) {
    shown = n;
    const s = n.toLocaleString('en');
    if (s === digits) return;
    // only the figures that change turn over
    const old = digits; digits = s;
    if (num.childElementCount !== s.length) num.innerHTML = [...s].map((c) => `<i${c === ',' ? ' class="k"' : ''}>${c}</i>`).join('');
    else [...s].forEach((c, i) => { if (old[i] !== c) { const e = num.children[i]; e.textContent = c; if (awake && !still()) e.animate([{ transform: 'translateY(.34em)', opacity: 0.25 }, { transform: 'none', opacity: 1 }], { duration: 130, easing: 'cubic-bezier(.23,1,.32,1)' }); } });
    box.setAttribute('aria-label', `${s} ${label}`);
    warm = Math.min(1, Math.log10(Math.max(n, 1)) / 3.1);
  }
  let label = '';
  const kick = (n) => { heat = Math.min(1, heat + 0.16 + n * 0.02); vel += (Math.random() < 0.5 ? -1 : 1) * (0.9 + heat * 1.3); last = t; awake = true; };

  const api = {
    box,
    get born() { return born; },
    setLabel(a) { label = a; box.querySelector('.lab').textContent = a; box.setAttribute('aria-label', `${digits} ${a}`); },
    // the town as it stands (a load, an undo): no ceremony
    sync(n) { truth = n; if (!n && born && !coming) { born = false; box.classList.remove('in'); } if (!coming && Math.abs(n - shown) > 0 && t - last > 0.7) write(n); if (n > 0 && !born) { born = true; box.classList.add('in'); awake = true; } },
    // one lamp caught: { x, y, z, lamps }
    lamp(e) {
      const p = onScreen(camera, e.x, e.y, e.z), first = !born, n = e.lamps || 1;
      if (first) { born = true; box.classList.add('in', 'birth'); scale = 0.2; setTimeout(() => box.classList.remove('birth'), 1600); }
      last = t; awake = true;
      if (!p.on || light.busy > 16 || still() || document.hidden) { write(shown + n); kick(n); return; }
      coming += n;
      if (!cx || first) placeSoon();
      light.mote(p.x, p.y, () => ({ x: cx, y: cy }), { ms: first ? 1250 : 560, size: first ? 24 : 15, done: () => { coming -= n; write(shown + n); kick(n); } });
    },
    update(dt) {
      t += dt;
      if (!awake) { if (truth !== shown && t - last > 0.7 && !coming) write(truth); return; }
      heat = Math.max(0, heat - dt * (t - last < 1.4 ? 0.12 : 0.7));
      // a lantern on its cord
      vel += (-swing * 46 - vel * 2.6) * dt;
      swing += vel * dt;
      const busy = t - last < 1.7, want = born ? (busy ? 1 + heat * 0.16 : 0.62) : 0;
      scale += (want - scale) * (1 - Math.exp(-dt * (busy ? 11 : 3.4)));
      const s = still() ? 0.62 : scale;
      body.style.transform = `translateX(-50%) scale(${s.toFixed(3)})`;
      lt.style.transform = `rotate(${(clamp(swing, -1.2, 1.2) * 9).toFixed(2)}deg)`;
      glow.style.opacity = (0.16 + warm * 0.24 + heat * 0.6).toFixed(3);
      if (!busy && heat <= 0 && Math.abs(want - scale) < 0.004 && Math.abs(vel) < 0.02 && Math.abs(swing) < 0.004) { awake = false; if (!coming) write(truth); place(); } else if (busy) { if ((api.tick = (api.tick ?? 0) + 1) % 12 === 0) place(); }
      if (t - last > 1.2 && !coming && truth !== shown) write(truth);
    },
  };
  return api;
}
