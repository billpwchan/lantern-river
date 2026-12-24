// Things of the interface that are made of light and not of paper: the motes that carry each lamp up to the count, and
// the stroke that shows a hand how to light a row. One canvas over the scene, there only while something is on it.
import { clamp } from './parts.js';

export function createLight(root) {
  const cv = document.createElement('canvas');
  cv.className = 'lr-light';
  cv.setAttribute('aria-hidden', 'true');
  root.appendChild(cv);
  const c = cv.getContext('2d');
  // light is soft: half the pixels of a phone's screen are enough for it
  let dpr = 1, W = 0, H = 0, live = false;
  const fit = () => { dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };

  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  {
    const g = glow.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,246,214,1)'); r.addColorStop(0.14, 'rgba(255,218,140,.95)'); r.addColorStop(0.34, 'rgba(255,164,72,.42)'); r.addColorStop(0.66, 'rgba(255,120,40,.1)'); r.addColorStop(1, 'rgba(255,110,30,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }
  const dot = (x, y, r, a) => { c.globalAlpha = a; c.drawImage(glow, x - r, y - r, r * 2, r * 2); };

  const motes = [];
  // from a point on the screen to wherever `to()` is by the time it gets there
  function mote(x, y, to, { ms = 620, size = 15, done } = {}) {
    const side = (Math.random() - 0.5) * 120;
    motes.push({ x, y, to, t: 0, ms: ms * (0.9 + Math.random() * 0.25), size, side, done });
    wake();
  }

  // the stroke: pts, screen points along the row; it runs, fades, rests, and runs again until it is taken away
  let stroke = null;
  function showStroke(fn) { stroke = fn ? { fn, t: 0, k: 0, off: false } : null; if (fn) wake(); }
  function hideStroke() { if (stroke) stroke.off = true; }
  const RUN = 1500, REST = 1100, TAIL = 0.42;

  function wake() { if (live) return; live = true; fit(); cv.style.display = 'block'; }
  function update(dt) {
    if (!live) return;
    if (W !== innerWidth || H !== innerHeight) fit();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    const ms = dt * 1000;
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.t += ms;
      const T = m.to(), k = clamp(m.t / m.ms, 0, 1), e = k * k * (3 - 2 * k) * 0.55 + k * k * 0.45;
      const cx = (m.x + T.x) / 2 + m.side, cy = Math.min(m.y, T.y) + Math.abs(m.y - T.y) * 0.45 - 40;
      for (let q = 0; q < 5; q++) {
        const u = clamp(e - q * 0.028, 0, 1), v = 1 - u;
        dot(v * v * m.x + 2 * v * u * cx + u * u * T.x, v * v * m.y + 2 * v * u * cy + u * u * T.y, m.size * (1.15 - 0.45 * u) * (1 - q * 0.15), (0.95 - q * 0.19) * Math.min(1, m.t / 90));
      }
      if (k >= 1) { motes.splice(i, 1); m.done?.(); }
    }
    if (stroke) {
      stroke.k = clamp(stroke.k + (stroke.off ? -ms / 260 : ms / 500), 0, 1);
      stroke.t = (stroke.t + ms) % (RUN + REST);
      const P = stroke.fn();
      if (stroke.off && stroke.k <= 0) stroke = null;
      else if (P?.length > 1) {
        // along the row at the pace of a hand
        const L = [0];
        for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
        const all = L[L.length - 1] || 1;
        const at = (u) => { const d = clamp(u, 0, 1) * all; let i = 1; while (i < L.length - 1 && L[i] < d) i++; const q = (d - L[i - 1]) / Math.max(L[i] - L[i - 1], 1e-3); return [P[i - 1].x + (P[i].x - P[i - 1].x) * q, P[i - 1].y + (P[i].y - P[i - 1].y) * q]; };
        const k = stroke.t / RUN, head = k < 1 ? k * k * (3 - 2 * k) : 1, fade = k < 1 ? 1 : clamp(1 - (stroke.t - RUN) / 520, 0, 1);
        const n = 46;
        for (let i = n; i >= 0; i--) {
          const u = head - (i / n) * TAIL;
          if (u < 0) continue;
          const [x, y] = at(u), a = 1 - i / n;
          dot(x, y, 5 + 11 * a, stroke.k * fade * (0.06 + 0.3 * a * a));
        }
        const [hx, hy] = at(head), press = clamp(stroke.t / 200, 0, 1);
        dot(hx, hy, 30 * (1.25 - 0.25 * press), stroke.k * fade * press * 0.95);
      }
    }
    c.globalAlpha = 1;
    if (!motes.length && !stroke) { live = false; cv.style.display = 'none'; }
  }
  return { mote, showStroke, hideStroke, update, get busy() { return motes.length; }, get stroke() { return !!stroke && !stroke.off; } };
}
