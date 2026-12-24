// What this machine may be asked to hold. A phone's browser ends a page that asks for too much memory, so a phone gets
// half-size surface maps and a smaller shadow map; so does any machine whose GPU has let go of the page twice (lost.js).
const said = () => { try { return sessionStorage.getItem('denghe.lean') === '1'; } catch { return false; } };
export const LEAN = new URLSearchParams(location.search).has('lite') || matchMedia('(pointer: coarse)').matches || said();
export const SHADOW_N = LEAN ? 2048 : 4096;
