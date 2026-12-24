// The opening: the name stands over the river at the end of the afternoon, every lamp dark. What begins the game is a
// lantern hanging there unlit; touching it lights it, and the sun goes down behind it. Someone who has a town finds
// their own lantern burning, and a second one dark beside it for beginning again; the old town is kept, and so is any
// before it.
import './title.css';
import { el, btn, cnBig } from './parts.js';
import LIT from './art/lantern-lit.webp';
import DARK from './art/lantern-dark.webp';

const T = {
  zh: {
    line: '这条河上的灯都灭了，点亮一家，就有一家人回来。', since: '现在可以从一条黑着的河开始，一家一家点亮。', go: '点灯', on: '继续', anew: '从头点起', kept: '现在的镇会留着',
    town: (d, l) => [d > 0 ? `第${cnBig(d)}日` : '头一夜', `${l.toLocaleString('en')} 盏灯`], older: '以前的镇', back: '返回', full: '这里存不下了，没有动你的镇',
    apart: '拆开看', credits: '素材出处', sound: '声音', lang: 'EN', langAria: 'English',
  },
  en: {
    name: 'Lantern River', line: 'The lamps on this river have all gone out. Light a house, and its family comes home.', since: 'You can now start on a dark river and light it house by house.', go: 'Light the lamp', on: 'Continue', anew: 'Begin again', kept: 'This town will be kept',
    town: (d, l) => [d > 0 ? `Day ${d}` : 'The first night', `${l.toLocaleString('en')} lanterns`], older: 'Earlier towns', back: 'Back', full: 'There is no room to keep both towns. Nothing was changed',
    apart: 'How it is made', credits: 'Credits', sound: 'Sound', lang: '中', langAria: '中文',
  },
};

export function showTitle({ world, lang, onEnter }) {
  const root = document.getElementById('lr-title');
  root.classList.add('lr-title');
  root.prepend(el('div', 'lr-title-wash'));
  const col = el('div', 'lr-title-col');
  root.querySelector('.lr-wm').after(col);
  const corner = el('div', 'lr-title-corner');
  // where the sounds and the materials come from (two of the sounds are here on condition of saying so)
  const foot = el('a');
  foot.href = './credits.html'; foot.target = '_blank'; foot.rel = 'noopener';
  // the same town with one layer at a time missing (ui/apart.js)
  const apart = el('a'); apart.href = './?apart';
  const links = el('nav', 'lr-title-links'); links.append(apart, foot);
  root.append(corner, links);
  const town = () => world.game ?? null; // main.js has it up by the time the paper lifts
  const load = document.getElementById('lr-load');
  let ready = false, done = false, go = null;

  // the line is for someone who has not begun; a town from before the river went dark is told what is new
  const line = (t, mine) => { const s = !mine ? t.line : mine.v === 1 ? t.since : ''; return s && `<p class="lr-title-line">${lang === 'zh' ? s.match(/[^，。]+[，。]/g).map((q) => `<span>${q}</span>`).join('') : s}</p>`; };
  const lantern = (cls, label, notes = []) => btn(`lr-lan ${cls}`, `<i class="cord"></i><span class="body"><i class="glow"></i><img class="dark" alt="" src="${DARK}"><img class="lit" alt="" src="${LIT}"></span><span class="nm">${label}</span>${notes.length ? `<span class="nt">${notes.map((n) => `<span>${n}</span>`).join('')}</span>` : ''}`);

  function draw() {
    const t = T[lang] ?? T.zh, g = town(), saves = g?.saves?.() ?? [], mine = g && !g.fresh ? { ...saves.find((s) => s.current), day: g.day, ...(g.lamps > 0 ? { lamps: g.lamps } : {}) } : saves.find((s) => !s.current) ?? null;
    root.classList.toggle('two', !!mine && !!g?.startAnew);
    col.innerHTML = `${t.name ? `<div class="lr-title-name">${t.name}</div>` : ''}${line(t, mine)}<div class="lr-lans"></div>`;
    const row = col.querySelector('.lr-lans');
    if (mine) {
      go = lantern('mine', t.on, t.town(Math.floor(mine.day ?? 1), Math.floor(mine.lamps ?? 0)));
      go.addEventListener('click', () => begin(go, () => g.continue?.()));
      row.append(go);
      if (g.startAnew) {
        const anew = lantern('new', t.anew, [t.kept]);
        anew.addEventListener('click', () => begin(anew, () => g.startAnew()));
        row.append(anew);
      }
      const old = saves.filter((s) => !s.current && s !== mine);
      if (old.length && g.restore) {
        const more = btn('lr-title-older', `${t.older}<b>${old.length}</b>`);
        more.addEventListener('click', () => shelf(old));
        col.append(more);
      }
    } else {
      go = lantern('new only', t.go);
      go.addEventListener('click', () => begin(go));
      row.append(go);
    }
    corner.innerHTML = '';
    const snd = btn('lr-title-k', '<svg viewBox="0 0 24 24"><path d="M12 4.5c-3 0-4.6 2.3-4.6 5.2v3.6L5.6 16h12.8l-1.8-2.7V9.7c0-2.9-1.6-5.2-4.6-5.2zM10.4 18.2a1.7 1.7 0 0 0 3.2 0"/><path class="x" d="M5 4l14 16"/></svg>', t.sound);
    const a = () => world.audio;
    snd.classList.toggle('off', a()?.on === false);
    snd.addEventListener('click', () => { a()?.setOn?.(!a().on); snd.classList.toggle('off', a()?.on === false); });
    const lg = btn('lr-title-k', `<b>${t.lang}</b>`, t.langAria);
    lg.addEventListener('click', () => { lang = lang === 'zh' ? 'en' : 'zh'; if (world.hud?.setLang) world.hud.setLang(lang); else localStorage.setItem('denghe.lang', lang); document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en'; draw(); });
    corner.append(snd, lg);
    foot.textContent = t.credits; apart.textContent = t.apart;
  }

  // towns before this one, on a slip each
  function shelf(old) {
    const t = T[lang], box = el('div', 'lr-title-old');
    for (const s of old.slice(0, 6)) {
      const b = btn('lr-title-town', `<span>${t.town(Math.floor(s.day ?? 1), Math.floor(s.lamps ?? 0)).join(' · ')}</span>${s.at ? `<small>${new Date(s.at).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-GB', { month: 'long', day: 'numeric' })}</small>` : ''}`);
      b.addEventListener('click', () => begin(b, () => town().restore(s.key)));
      box.append(b);
    }
    const x = btn('lr-title-older', t.back);
    x.addEventListener('click', draw);
    col.querySelector('.lr-lans').replaceWith(box);
    col.querySelector('.lr-title-older')?.remove();
    col.append(x);
    box.querySelector('button').focus({ preventScroll: true });
  }

  const t2 = (e, lines) => lines.forEach((x, i) => { const q = e.children[i]; if (q && q.textContent !== x) q.textContent = x; });
  const reveal = () => {
    ready = true;
    // the page was opened by a choice made on the one before it: there is nothing to ask again
    if (town()?.entering) { root.classList.add('through'); enter(); return; }
    draw();
    requestAnimationFrame(() => { root.classList.add('ready'); root.style.pointerEvents = 'auto'; });
    // the town counts its lamps in its first frames: a town saved by an older game has a different number written down
    let n = 0;
    const tell = setInterval(() => {
      const g = town(), e = col.querySelector('.lr-lan.mine .nt');
      if (done || ++n > 12) return clearInterval(tell);
      if (e && g && !g.fresh && g.lamps > 0) t2(e, (T[lang] ?? T.zh).town(Math.floor(g.day ?? 1), Math.floor(g.lamps)));
    }, 250);
  };
  if (!load || load.classList.contains('done')) requestAnimationFrame(reveal); else addEventListener('river:ready', reveal, { once: true });

  // the lamp catches; then, unless the choice opens another page, the title lets go of the river
  function begin(b, ask) {
    if (done || !ready) return;
    done = true;
    b.classList.add('caught');
    root.classList.add('lit');
    const r = ask?.();
    if (r && !r.ok) {
      done = false; b.classList.remove('caught'); root.classList.remove('lit');
      let p = col.querySelector('.lr-title-line'); if (!p) { p = el('p', 'lr-title-line'); col.prepend(p); } p.textContent = r.reason ? r.reason[lang] ?? r.reason.zh ?? T[lang].full : T[lang].full;
      return;
    }
    if (!r?.reload) enter();
  }
  function enter() {
    done = true;
    onEnter();
    const quick = root.classList.contains('through');
    setTimeout(() => root.classList.add('off'), quick ? 0 : 900);
    setTimeout(() => root.remove(), quick ? 1500 : 2500);
    removeEventListener('keydown', key);
  }
  const key = (e) => { if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') && !(root.contains(document.activeElement) && document.activeElement.matches('button'))) { e.preventDefault(); go?.click(); } };
  addEventListener('keydown', key);
  // for someone new there is one thing to do, and the whole river is its button
  root.addEventListener('pointerup', (e) => { if (!e.target.closest('button, a') && col.querySelector('.lr-lan.only') && (e.button === 0 || e.pointerType !== 'mouse')) go?.click(); });
  return { enter: () => go?.click() };
}

// no title (?title=0): the name goes with the paper
export function dropTitle() { document.getElementById('lr-title')?.remove(); }
