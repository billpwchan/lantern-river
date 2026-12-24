// Slips of paper that come up by the thing they speak of and go away by themselves: the family whose house was just
// lit, with one thing seen of them that evening; and what is in the way of a lamp the light cannot reach yet. A slip
// hangs over the roof, clear of the eaves where the lamps are, finds a place of its own among the others when a whole
// street lights in one stroke, and rides with its house while the eye moves.
import { el, onScreen, clamp } from './parts.js';

export function createSlips({ root, camera, getLang, keepOut, still = () => [], top = () => 0 }) {
  const live = [];
  const LIFE = 7;
  const cap = () => (root.classList.contains('portrait') ? 1 : root.classList.contains('short') ? 2 : 6);
  const hits = (a, b, m = 7) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

  function hang(html, cls, at, { life = LIFE, below = false } = {}) {
    const p = onScreen(camera, at.x, at.y, at.z);
    if (!p.on && (p.x < -60 || p.x > innerWidth + 60 || p.y > innerHeight + 40)) return null;
    while (live.filter((s) => !s.gone).length >= cap()) drop(live.find((s) => !s.gone));
    const e = el('div', `lr-slip ${cls}`, `<div class="lr-paper">${html}</div>`);
    e.style.visibility = 'hidden';
    root.appendChild(e);
    const s = { e, at, w: e.offsetWidth, h: e.offsetHeight, dx: 0, dy: 0, x: 0, y: 0, t: 0, life, gone: false, below };
    // its place: over the roof, else a row higher, else to one side
    // (on an upright phone the wish hangs at the top and the houses stand right under it: there the slip lies on the
    // water below, where nothing is hidden by it)
    s.low = !below && root.classList.contains('portrait');
    const base = s.low ? { x: (innerWidth - s.w) / 2, y: innerHeight * 0.66 - s.h / 2 } : { x: p.x - s.w / 2, y: below ? p.y + 20 : p.y - s.h - 12 }, avoid = [...live.filter((q) => !q.gone), ...(keepOut?.() ?? [])];
    let best = null;
    for (const [i, j] of [[0, 0], [0, 1], [1, 0], [-1, 0], [1, 1], [-1, 1], [0, 2], [2, 0], [-2, 0], [2, 1], [-2, 1], [0, -1], [1, -1], [-1, -1]]) {
      const q = bound({ x: base.x + i * (s.w + 9), y: base.y - j * (s.h + 9) * (below ? -1 : 1), w: s.w, h: s.h });
      const n = avoid.filter((o) => hits(q, o)).length;
      if (!best || n < best.n) best = { n, q };
      if (!n) break;
    }
    // no room anywhere: the one that hung there gives up its place
    if (best.n) for (const o of live) if (!o.gone && hits(best.q, o)) drop(o);
    s.dx = best.q.x - base.x; s.dy = best.q.y - base.y; s.x = best.q.x; s.y = best.q.y;
    e.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`;
    e.style.visibility = '';
    void e.offsetWidth;
    e.classList.add('on');
    live.push(s);
    return s;
  }
  const inset = () => ({ t: Math.max(14 + (root.classList.contains('portrait') ? 74 : 0), top()), s: 10, b: innerHeight * 0.2 });
  function bound(q) { const m = inset(); q.x = clamp(q.x, m.s, innerWidth - q.w - m.s); q.y = clamp(q.y, m.t, innerHeight - m.b - q.h); return q; }
  // the nearest free place to the left of what is in the way, to its right or under it; the side once taken is kept
  // until another is a good deal nearer
  function clear(q, s) {
    const all = still(), x = q.x, y = q.y;
    if (!all.some((o) => hits(q, o))) { s.side = -1; return; }
    let best = null;
    for (const o of all) for (const [side, nx, ny] of [[0, o.x - q.w - 8, y], [1, o.x + o.w + 8, y], [2, x, o.y + o.h + 8]]) {
      const c = { x: nx, y: ny, w: q.w, h: q.h };
      if (nx < 10 || nx + q.w > innerWidth - 10 || all.some((k) => hits(c, k))) continue;
      const d = Math.abs(nx - x) + Math.abs(ny - y) - (s.side === side ? 50 : 0);
      if (!best || d < best.d) best = { d, side, nx, ny };
    }
    if (best) { q.x = best.nx; q.y = best.ny; s.side = best.side; }
  }
  function drop(s) { if (!s || s.gone) return; s.gone = true; s.e.classList.remove('on'); s.e.classList.add('off'); setTimeout(() => { s.e.remove(); live.splice(live.indexOf(s), 1); }, 520); }

  return {
    // name: the family's, in both languages; line: one thing seen of them
    family(at, name, line) {
      const zh = getLang() === 'zh';
      // a long line is set in two columns of one length, never with a last character by itself
      const n = line ? [...line.zh].length : 0, tall = (Math.ceil(n / (n > 11 ? 2 : 1)) * 1.1 + 0.1).toFixed(2);
      return hang(zh ? `<b>${name.zh}</b>${line ? `<span style="height:${tall}em">${line.zh}</span>` : ''}` : `<b>${name.en}</b>${line ? `<span>${line.en}</span>` : ''}`, 'fam', at);
    },
    hint(at, text) {
      for (const s of live) if (s.e.classList.contains('hint')) drop(s);
      return hang(`<span>${text}</span>`, 'hint', at, { life: 4, below: true });
    },
    // the paper, its writing and its fonts met once behind the curtain: the first family home would pay for them
    warm() {
      for (const [cls, html] of [['fam', '<b>沈家</b><span style="height:7.8em">窗纸上，一只手影在学兔子</span>'], ['hint', '<span>隔着水</span>']]) {
        const e = el('div', `lr-slip ${cls}`, `<div class="lr-paper">${html}</div>`);
        e.style.visibility = 'hidden'; root.appendChild(e); void e.offsetWidth; setTimeout(() => e.remove(), 900);
      }
    },
    clear() { for (const s of [...live]) drop(s); },
    get boxes() { return live.filter((s) => !s.gone); },
    update(dt) {
      for (const s of [...live]) {
        s.t += dt;
        if (s.gone) continue;
        if (s.t > s.life) { drop(s); continue; }
        const p = onScreen(camera, s.at.x, s.at.y, s.at.z);
        if (p.x < -s.w || p.x > innerWidth + s.w || p.y > innerHeight + s.h) { drop(s); continue; }
        if (s.low) continue;
        const q = bound({ x: p.x - s.w / 2 + s.dx, y: (s.below ? p.y + 20 : p.y - s.h - 12) + s.dy, w: s.w, h: s.h });
        // riding with its house it steps round what stands still on the screen
        clear(q, s);
        // two that the view has pushed together: the one that came first has been read, and makes room
        if (live.some((o) => o !== s && !o.gone && o.t < s.t && s.t > 0.8 && hits(q, o, -4))) { drop(s); continue; }
        if (Math.abs(q.x - s.x) + Math.abs(q.y - s.y) > 0.4) { s.x = q.x; s.y = q.y; s.e.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`; }
      }
    },
  };
}
