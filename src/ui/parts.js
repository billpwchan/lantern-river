// What every piece of the interface is made with.
import * as THREE from 'three';

export const IC = (n) => `./assets/ui/${n}.png`;
export const SEAL = './assets/brand/seal.png';
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const btn = (cls, html, aria) => { const b = el('button', cls, html); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; };
export const TOUCH = matchMedia('(pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// someone who asked their system for less motion: things appear and leave, and do not travel, sway or pulse
export const still = () => calm.matches;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const _v = new THREE.Vector3();
// a point of the town on the screen: { x, y, on } (on: in front of the eye and inside the window)
export function onScreen(camera, x, y, z, out = {}) {
  _v.set(x, y, z).project(camera);
  out.x = (_v.x * 0.5 + 0.5) * innerWidth;
  out.y = (-_v.y * 0.5 + 0.5) * innerHeight;
  out.behind = _v.z > 1;
  out.on = _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1;
  return out;
}

const CN = '〇一二三四五六七八九';
// a number as it is written on paper: 四百七十一
export function cnBig(n) {
  n = Math.floor(n);
  if (n < 10) return CN[n];
  const U = ['', '十', '百', '千', '万'], s = String(n);
  if (s.length > 5) return s;
  let out = '', zero = false;
  for (let i = 0; i < s.length; i++) {
    const d = +s[i], u = U[s.length - 1 - i];
    if (d === 0) { zero = true; continue; }
    if (zero && out) out += '零';
    zero = false;
    out += (d === 1 && u === '十' && !out ? '' : CN[d]) + u;
  }
  return out;
}

// the brush, for the few words written large: the names of the quarters, of the families, of the town
export const brushReady = (text, px = 80) => Promise.all([document.fonts.load(`${px}px 'lr-brush'`, text), document.fonts.load(`500 ${px}px 'Noto Serif SC Variable'`, text)]).catch(() => {});
