// The only thing anyone is taught in words: hold, and sweep across the lanterns. A line on paper by the first lantern
// and a stroke of light drawn along the row; both go the moment a hand has done it. They come back only for someone
// who has stood lost for a while with lamps in front of them.
import { el, onScreen, clamp, TOUCH } from './parts.js';
import { W } from './words.js';

const LOST = 8; // seconds

export function createGuide({ root, camera, light, getLang, getFlame, quiet }) {
  const e = el('div', 'lr-guide', '<div class="lr-paper"><span></span></div>');
  e.setAttribute('role', 'status');
  root.appendChild(e);
  const tx = e.querySelector('span');
  let known = 0; // houses this hand has lit
  try { known = Number(localStorage.getItem('denghe.hand') || 0); } catch { /* private window */ }
  let lit = 0, idle = 0, on = false, row = null, px = -1, py = -1, look = 0, shownFor = '';
  const learned = () => lit >= 4;

  // the lanterns to sweep: the lamps of the nearest dark house the light can reach, left to right as they stand on the
  // screen now
  function pickRow() {
    const F = getFlame();
    if (!F) return null;
    let best = null, bs = Infinity;
    for (const S of F.sites.values()) {
      if (!S.ready || S.lit) continue;
      const P = S.nodes.filter((n) => !n.post && !n.lit).map((n) => ({ n, ...onScreen(camera, n.x, n.y, n.z) })).filter((q) => q.on && q.x > innerWidth * 0.06 && q.x < innerWidth * 0.94 && q.y > innerHeight * 0.12 && q.y < innerHeight * 0.84);
      if (!P.length) continue;
      const score = Math.hypot(P[0].x - innerWidth / 2, P[0].y - innerHeight * 0.45) - P.length * 40;
      if (score < bs) { bs = score; best = { S, nodes: P.sort((a, b) => a.x - b.x).map((q) => q.n) }; }
    }
    // one storey's row: the lanterns within a hand's height of the lowest
    if (best && best.nodes.length > 2) { const lo = Math.min(...best.nodes.map((n) => n.y)); const R = best.nodes.filter((n) => n.y < lo + 1.6); if (R.length > 1) best.nodes = R; }
    return best;
  }
  const points = () => {
    if (!row) return null;
    const P = row.nodes.map((n) => { const p = onScreen(camera, n.x, n.y, n.z); return { x: p.x, y: p.y }; });
    const a = P[0], b = P[P.length - 1], d = Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1), ux = (b.x - a.x) / d || 1, uy = (b.y - a.y) / d;
    const lead = P.length > 1 ? 46 : 90;
    return [{ x: a.x - ux * lead, y: a.y - uy * lead + 6 }, ...P, { x: b.x + ux * lead, y: b.y + uy * lead + 6 }];
  };

  const lampsNear = (P) => {
    const F = getFlame(), out = [];
    for (const S of F?.sites.values() ?? []) for (const n of S.nodes) if (n.on && n.sx > P[0].x - 700 && n.sx < P[P.length - 1].x + 700) out.push({ x: n.sx, y: n.sy });
    return out;
  };
  function show(v) {
    if (v === on) return;
    on = v;
    e.classList.toggle('on', v);
    if (v) { px = -1; light.showStroke(points); } else { light.hideStroke(); }
  }
  return {
    get on() { return on; },
    caught(by) { if (by === 'hand') { idle = 0; show(false); } },
    lit() { idle = 0; show(false); lit++; if (lit <= 6) { try { localStorage.setItem('denghe.hand', String(known + lit)); } catch { /* private window */ } } },
    // want: the flame is in the hand, the town is in front of the player and nothing else is speaking
    update(dt, want) {
      const F = getFlame();
      if (!want || !F?.hand?.on || learned() || quiet()) { idle = 0; if (on) show(false); return; }
      if (F.hand.down) { idle = 0; if (on && F.hand.stroke > 0) show(false); return; }
      idle += dt;
      const first = lit === 0 && known === 0;
      if (!on) {
        if (idle < (first ? 1.6 : LOST)) return;
        if ((look -= dt) > 0) return;
        look = 0.4;
        row = pickRow();
        if (!row) return;
        const T = W[getLang()], s = lit ? T.guideKind[row.S.kind] ?? T.guideMore : T.guide;
        if (s !== shownFor) { shownFor = s; tx.textContent = s; }
        show(true);
      }
      // (what it points at has been lit, or the words would no longer be about it)
      if (row.S.lit) { idle = 0; return show(false); }
      const P = points(), w = e.offsetWidth, h = e.offsetHeight;
      const mx = (P[0].x + P[P.length - 1].x) / 2, top = Math.min(...P.map((p) => p.y)), bot = Math.max(...P.map((p) => p.y));
      // under the row for a mouse; over it for a finger, which would cover it
      const x0 = clamp(mx - w / 2, 12, innerWidth - w - 12), y0 = TOUCH ? clamp(top - h - 64, 70, innerHeight - h - 90) : clamp(bot + 62, 70, innerHeight - h - 90);
      // nor over any lamp near them: a row that comes toward the eye runs down the screen, straight through that place
      const L = lampsNear(P), over = (x, y) => L.filter((q) => q.x > x - 34 && q.x < x + w + 34 && q.y > y - 56 && q.y < y + h + 44).length;
      let x = x0, y = y0, n = over(x0, y0);
      for (const [i, j] of !n ? [] : TOUCH ? [[0, -0.6], [0, -1.2], [0, -1.9], [0, -2.7], [0, -3.6]] : [[-0.75, 0], [-1.05, -0.3], [-1.35, 0], [0.75, 0], [0, -4.6], [-1.05, 1.2], [1.05, 0]]) {
        const u = clamp(x0 + i * w, 12, innerWidth - w - 12), v = clamp(y0 + j * h, 70, innerHeight - h - 90), m = over(u, v);
        if (m < n) { n = m; x = u; y = v; if (!m) break; }
      }
      if (Math.abs(x - px) + Math.abs(y - py) > 0.4) { px = x; py = y; e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
    },
  };
}

// why the light cannot reach this lamp yet. With dark houses between it and the light: those first. Otherwise what
// lies in the gap decides: water wants a bridge (or the boat, for the houses only a boat comes near), ground a house
export function whyFar(F, site, quarterOf) {
  const lit = [...F.sites.values()].filter((S) => S.lit);
  if (!lit.length) return 'near';
  const seen = new Set(lit.map((S) => S.id)), Q = [...seen];
  while (Q.length) {
    const id = Q.shift();
    for (const S of F.sites.values()) if (!seen.has(S.id) && S.built && F.passes(id, S.id)) { if (S.id === site.id) return 'near'; seen.add(S.id); Q.push(S.id); }
  }
  let best = null, bd = Infinity;
  for (const id of seen) { const S = F.sites.get(id), d = Math.hypot(S.x - site.x, S.z - site.z); if (d < bd) { bd = d; best = S; } }
  const q = quarterOf?.(site.id);
  if (q === 'pagoda' || bd > 42) return 'boat';
  return best && F.crosses(best.x, best.z, site.x, site.z) ? 'water' : 'gap';
}
