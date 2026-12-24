// The light carried by water. From the lantern at the player's own bow, and from a river lantern set afloat, a thread
// of light goes over to the eave of a dark house it passes; when it gets there the lamp takes it, and the rest of the
// house follows by itself (play/flame.js lightSite). One house at a time, at the pace of something handed over.
import * as THREE from 'three';

const BOW = [0, 1.4, 3.75]; // the bow lantern in the hull's frame (life.js hangs it there)
const BOAT_R = 13; // from mid-canal to the eaves over the far lane

export function createCarry({ boat, life, emit, getGame }) {
  let flame = null;
  const way = []; // threads on their way: { id, n, left }
  const lights = [];
  const bow = new THREE.Vector3();
  const lamp = { pos: bow, col: new THREE.Vector3(), r: 5.5, kind: 'lantern' };
  let rest = 0, glow = 0;

  // the lamp of a site the light will go to (as lightSite picks it: the nearest)
  const lampOf = (S, x, z) => S.nodes.reduce((a, n) => (!a || Math.hypot(n.x - x, n.z - z) < Math.hypot(a.x - x, a.z - z) ? n : a), null);
  // the finale's one lamp is the player's to light: nothing afloat hands its light on until the river burns again
  const still = () => !!getGame()?.finalePhase;
  const taken = (id) => way.some((w) => w.id === id);
  // the nearest dark house to (x, z) that nothing is on its way to; (hx, hz): the way it is going, houses it has left
  // behind only when there is nothing abreast or ahead
  function dark(x, z, r, hx = 0, hz = 0) {
    if (still()) return null;
    let best = null, bd = Infinity;
    for (const S of flame?.around?.(x, z, r) ?? []) {
      if (taken(S.id)) continue;
      const n = lampOf(S, x, z);
      if (!n) continue;
      const d = Math.hypot(n.x - x, n.z - z), back = -((n.x - x) * hx + (n.z - z) * hz);
      const c = d + Math.max(0, back - 1) * 0.8;
      if (c < bd) { bd = c; best = { S, n, d }; }
    }
    return best;
  }
  function send(from, hit, by) {
    const T = 0.55 + hit.d * 0.045;
    life?.fx?.thread?.(from, hit.n, T);
    way.push({ id: hit.S.id, n: hit.n, left: T, by });
    emit('carry', { x: from.x, y: from.y, z: from.z, to: { x: hit.n.x, y: hit.n.y, z: hit.n.z }, t: T, by });
    return T;
  }

  return {
    lights, bow, dark, send,
    setFlame(f) { flame = f; },
    // is the lantern at the bow the player's yet? (with no game to ask, it is)
    get open() { const g = getGame(); return !!flame && (g?.has ? !!g.has('boatlight') : true); },
    get flame() { return flame; },
    update(dt, rowing) {
      if (way.length && still()) way.length = 0;
      for (let i = way.length - 1; i >= 0; i--) {
        const w = way[i];
        if ((w.left -= dt) > 0) continue;
        way.splice(i, 1);
        if (flame?.lightSite?.(w.id, { x: w.n.x, z: w.n.z, by: 'boat' }) && w.by === 'river') emit('drifted', { id: w.id });
      }
      lights.length = 0;
      const open = this.open;
      boat.s.lantern = open ? 1 : 0;
      if (!open) return;
      bow.set(...BOW).applyMatrix4(boat.frame);
      glow += -glow * (1 - Math.exp(-dt * 2.2));
      rest -= dt;
      if (rowing && rest <= 0) {
        const s = boat.s, hit = dark(bow.x, bow.z, BOAT_R, Math.sin(s.h), Math.cos(s.h));
        // one is let get there before the next is sent, and a boat lying still hands them over slowly
        if (hit) { rest = send(bow, hit, 'boat') + (Math.hypot(s.vx, s.vz) > 0.3 ? 0.25 : 1.4); glow = 1; }
        else rest = 0.12;
      }
      const k = (rowing ? 0.9 + 1.1 * glow : 0.5) * (life?.lampAt?.(bow.x, bow.z) ?? 1); // (out with the rest in the finale)
      if (k < 0.02) return;
      lamp.col.set(1.0 * k, 0.5 * k, 0.19 * k);
      lights.push(lamp);
    },
  };
}
