// A quarter burns from end to end: its name is written over the picture with a loaded brush and the seal comes down
// beside it. About three seconds, nothing to press, no box round it.
import { el, still, brushReady } from './parts.js';
import { W } from './words.js';

export function createQuarter({ root, getLang, onStrike }) {
  let timer = 0, box = null;
  return {
    get on() { return !!box; },
    async show(q) {
      if (!q) return;
      await brushReady(q.zh);
      clearTimeout(timer); box?.remove();
      const zh = getLang() === 'zh', calm = still();
      box = el('div', `lr-quarter${calm ? ' calm' : ''}`, `<i class="shade"></i><div class="col"><h2 lang="zh-Hans">${[...q.zh].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h2><i class="seal"></i></div><p>${zh ? '' : `<b>${q.en}</b>`}<span>${W[getLang()].lit(q.zh)}</span></p>`);
      box.setAttribute('role', 'status');
      root.appendChild(box);
      const me = box, n = [...q.zh].length;
      void me.offsetWidth;
      me.classList.add('on');
      setTimeout(() => { if (box === me) { me.classList.add('struck'); onStrike?.(q); } }, calm ? 0 : 420 + n * 260);
      timer = setTimeout(() => { me.classList.add('off'); setTimeout(() => { me.remove(); if (box === me) box = null; }, 900); }, 3600 + n * 160);
    },
    clear() { clearTimeout(timer); box?.remove(); box = null; },
  };
}
