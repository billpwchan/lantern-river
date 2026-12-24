// One wish at a time, on a slip of gold-flecked paper: who is asking, painted, and what they said, in their words;
// under it, quietly, what it takes. Touching the portrait goes to where they stand, touching the words to where the
// wish wants doing. Once read it folds down to the face, with how far along it is; when the wish comes true the seal
// comes down on it with their thanks, and it goes.
import { el, still } from './parts.js';
import { W } from './words.js';

const READ = 10, THANKS = 4.6; // seconds a new wish stays open; and its thanks

export function createWish({ root, getLang, portrait, takes, goTo, goWork, onFinale, onOpen, busy }) {
  const box = el('section', 'lr-wish');
  box.innerHTML = `<div class="lr-paper fleck"><button class="face" type="button"><img alt="" class="none"><i class="pr"><b></b></i></button>
    <div class="tx"><h3></h3><button class="say" type="button"></button><div class="need"></div></div><i class="seal"></i></div>`;
  root.appendChild(box);
  const paper = box.firstElementChild, face = box.querySelector('.face'), img = face.querySelector('img'), pr = box.querySelector('.pr'), prB = pr.querySelector('b');
  const name = box.querySelector('h3'), say = box.querySelector('.say'), need = box.querySelector('.need');
  let g = null, open = false, t = 0, mode = 'none', key = '', needKey = null, next = null, owed = null, hover = false, hoverT = 0;
  const zhen = (x) => (x ? (getLang() === 'zh' ? x.zh : x.en) ?? x.zh ?? '' : '');

  const setOpen = (v) => { if (v === open) return; open = v; if (v) onOpen?.(); box.classList.toggle('open', v); box.classList.toggle('fold', !v); };
  const who = () => g?.by && { pid: g.by.pid, zh: g.by.zh, sex: g.by.sex, stage: g.by.stage };

  function draw() {
    const zh = getLang() === 'zh';
    name.textContent = g.by ? zhen(g.by) : '';
    say.textContent = mode === 'thanks' ? zhen(g.thanks) || zhen(g) : zhen(g.say) || zhen(g);
    say.setAttribute('aria-label', mode === 'thanks' ? say.textContent : `${say.textContent} ${W[getLang()].wishGo}`);
    face.setAttribute('aria-label', g.by ? W[getLang()].wishAt(zhen(g.by)) : zhen(g));
    needKey = null;
    drawNeed();
    // the face: painted from the town's own person; the family's name in brush until it is there
    const id = g.by?.pid ?? g.id;
    if (img.dataset.for !== String(id)) {
      img.dataset.for = String(id); img.className = 'none'; img.removeAttribute('src');
      face.dataset.name = zh || !g.by ? (g.by?.family?.zh ?? g.zh ?? '灯')[0] : (g.by?.family?.zh ?? '灯')[0];
      portrait(who()).then((u) => { if (img.dataset.for !== String(id)) return; if (u) { img.src = u; img.className = ''; } });
    }
  }
  function drawNeed() {
    const h = mode === 'thanks' ? '' : takes(g), p = g.progress && g.progress[1] > 1 ? g.progress : null, k = h + (p ? p.join('/') : '');
    if (k === needKey) return;
    needKey = k;
    need.innerHTML = h;
    need.querySelector('[data-begin]')?.addEventListener('click', (e) => { e.stopPropagation(); onFinale?.(); });
    pr.style.display = p ? '' : 'none';
    if (p) { prB.textContent = `${p[0]}/${p[1]}`; box.style.setProperty('--pr', (p[0] / p[1]).toFixed(3)); }
  }
  function speak(goal) {
    g = goal; mode = 'ask'; t = 0; key = goal.id;
    box.classList.remove('granted', 'leave');
    draw();
    box.classList.add('in'); setOpen(true);
    if (!still()) paper.animate([{ transform: 'translateY(-18px) rotate(-1.2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.23,1,.32,1)' });
  }
  function leave() { mode = 'none'; g = null; key = ''; box.classList.remove('in', 'granted'); setOpen(false); }

  // a hand on the thanks has read it: it goes, and the next wish comes at once
  box.addEventListener('click', () => { if (mode === 'thanks' && t > 0.25) { leave(); t = 0.4; } });
  face.addEventListener('click', () => { if (!g || mode === 'thanks') return; if (!open) { setOpen(true); t = 0; return; } if (mode === 'ask') goTo(g); });
  // (the words, and what it takes under them: one thing to a hand)
  box.querySelector('.tx').addEventListener('click', (e) => { if (g && mode === 'ask' && !e.target.closest('[data-begin]')) goWork(g); });
  box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = true; hoverT = 0; } });
  box.addEventListener('pointerleave', () => { hover = false; });
  box.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { setOpen(true); t = 0; } });

  return {
    box,
    get goal() { return g; },
    get isOpen() { return open; },
    // folded, it is still the portrait in its corner
    get rect() { if (!g) return null; const r = (open ? paper : face).getBoundingClientRect(); if (!r.width) return null; const m = mode === 'thanks' ? 22 : 0; return { x: r.left, y: r.top, w: r.width + m, h: r.height + m }; }, // (the seal hangs over its corner)
    // the game has granted this one
    granted(goal) {
      if (!goal) return;
      // while a quarter is being named, or the hand is still going, the thanks waits its turn
      if (busy()) { owed = goal; return; }
      g = { ...goal, progress: null }; mode = 'thanks'; t = 0; key = goal.id;
      box.classList.add('in'); draw(); setOpen(true);
      box.classList.remove('granted'); void box.offsetWidth; box.classList.add('granted');
    },
    fold() { if (mode === 'ask' && t > 1.2) { setOpen(false); t = READ; } },
    unfold() { if (g) { setOpen(true); t = 0; } },
    relang() { if (g) { img.dataset.for = ''; draw(); } },
    // goal: the game's current wish, or null between two
    update(dt, goal, allowed) {
      next = allowed ? goal : null;
      t += dt;
      if (owed && !busy()) { const o = owed; owed = null; this.granted(o); return; }
      if (mode === 'thanks') { if (t > THANKS) leave(); return; }
      if (next?.id !== (g?.id ?? undefined)) {
        if (g && !owed) leave();
        else if (next && !owed && !busy() && t > 0.5) speak(next);
        return;
      }
      if (!g) return;
      if (goal !== g) { const was = g.say; g = goal; if (was?.zh !== g.say?.zh) { draw(); setOpen(true); t = 0; } else drawNeed(); }
      if (hover) { hoverT += dt; if (!open && hoverT > 0.12) setOpen(true); t = Math.min(t, READ - 1.2); } else if (open && t > READ && g.kind !== 'finale') setOpen(false);
    },
  };
}
