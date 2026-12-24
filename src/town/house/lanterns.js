// Which lanterns a house hangs and which of its rooms are lit.
import { seeded } from '../../land/site.js';

// ---- a household's lanterns, alike on all its fronts: a house's round, gilt-capped, plain or with 福 or its name;
// a shop's lacquer-capped and carrying its trade (the flag's character), the teahouse's 茶 in gold. The character
// indices are the lantern material's (kit.js): 1-8 the flag cells, 9-16 LANTERN_CHARS
const TRADE_CH = [2, 1, 3, 4, 6, 0, 0, 2];
export function lanternStyle(spec, rL) {
  const u = rL(), v = rL(), w = rL(), q = rL();
  const name = 10 + Math.floor(v * 5.99) + (v > 0.83 ? 1 : 0);
  let ch, caps, gold;
  if (spec.shop) {
    ch = TRADE_CH[spec.sign] || (u < 0.5 ? name : 15);
    caps = 1;
    gold = spec.tea || w < 0.45;
  } else {
    ch = u < 0.42 ? 0 : u < 0.72 ? 9 : name;
    caps = w < 0.22 ? 1 : 0;
    gold = q < 0.3;
  }
  // an old house's silk faded toward orange
  const fade = Math.min(0.8, (spec.age ?? 0.5) * 0.5 * rL());
  const sx = spec.shop ? 0.4 : 0.44, sy = spec.shop ? 0.6 : 0.5;
  return { ch, z: caps + (gold ? 2 : 0), fade, size: [sx, sy] };
}

// ---- the lit rooms. Every lattice leaf with a lit share belongs to the room behind it (its face, floor and bay), and
// each room has its own lamp: warmer or paler, brighter or dimmer, one in ten dark. Most are put out between 22:45
// and 02:30, the ground floor first, and a few are lit again before dawn. The leaves carry the room's lamp to the
// lattice shader (kit.js), and each lit room, open shopfront and open hall gives the town one window light (L.lights).
// Drawn from a stream of its own, so the house is otherwise unchanged
const LAMP_C = (warm) => [1.0, 0.74 + (0.44 - 0.74) * warm, 0.46 + (0.15 - 0.46) * warm];
export function litRooms(L, spec, H) {
  const rl = seeded(spec.seed * 7717 + 3);
  const rooms = new Map();
  const bayOf = (x) => { let i = 0; while (i < spec.bays - 1 && x > H.postLines[i + 1]) i++; return i; };
  for (const p of L.parts) {
    if (p.pool !== 'lattice' || !(p.v[1] > 0)) continue;
    const e = p.m.elements, x = e[12], y = e[13], z = e[14];
    const side = Math.abs(x) > H.xi + 0.04 ? (x > 0 ? 'E' : 'W') : z > 0 ? 'F' : 'B';
    const floor = H.two && y > H.yF - 0.05 ? 1 : 0;
    const key = side + floor + (side === 'F' || side === 'B' ? bayOf(x) : 0);
    if (!rooms.has(key)) rooms.set(key, { side, floor, parts: [] });
    rooms.get(key).parts.push(p);
  }
  L.lights = L.lights || [];
  for (const room of rooms.values()) {
    const dark = rl() < 0.1;
    const bI = 1 + Math.floor(rl() * 7);
    const wI = Math.min(7, Math.floor((rl() + rl()) * 4));
    const stay = rl() < 0.15;
    const late = room.floor === 1 ? 1.5 + 3.0 * rl() ** 1.3 : 0.75 + 2.2 * rl() ** 1.5;
    const offQ = stay ? 63 : Math.round(late * 4);
    const onQ = !stay && rl() < 0.22 ? Math.round((2 + 1.25 * rl()) * 4) : 28;
    let lit = 0, t = Infinity, n = 0;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of room.parts) {
      lit = Math.max(lit, Math.min(p.v[1], 1));
      t = Math.min(t, p.t + p.dur);
      p.v = [p.v[0], (dark ? 0 : Math.min(p.v[1], 1) * 0.99) + bI + 8 * wI, p.v[2], (p.v[3] % 1) * 0.999 + offQ + 64 * onQ];
      // the room's shell behind an opening (pattern 9) does not say where the opening is
      if (p.v[0] === 9 && room.parts.some((q) => q.v[0] !== 9)) continue;
      const e = p.m.elements, hw = 0.5 * Math.hypot(e[0], e[1], e[2]);
      const ax = room.side === 'F' || room.side === 'B' ? 0 : 2;
      for (let k = 0; k < 3; k++) {
        const ext = k === ax ? hw : 0;
        lo[k] = Math.min(lo[k], e[12 + k] - ext); hi[k] = Math.max(hi[k], e[12 + k] + ext);
      }
      n++;
    }
    if (dark || !n) continue;
    const sgn = room.side === 'F' || room.side === 'E' ? 1 : -1;
    const across = room.side === 'F' || room.side === 'B';
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    if (across) c[2] = (sgn > 0 ? hi[2] : lo[2]) + sgn * 0.06; else c[0] = (sgn > 0 ? hi[0] : lo[0]) + sgn * 0.06;
    const bright = 0.32 + 0.14 * bI;
    L.lights.push({
      c, n: across ? [0, 0, sgn] : [sgn, 0, 0], kind: 'window', t,
      w: Math.max(0.5, across ? hi[0] - lo[0] : hi[2] - lo[2]),
      power: bright * (0.55 + 0.45 * lit), col: LAMP_C(wI / 7), off: offQ / 4, on: 5 + onQ / 4,
    });
  }
  // an open shopfront throws the most light of all onto the lane; a hall seen through an open door, a little
  for (const b of H.sea.shop) {
    if (!b.open || !b.xo) continue;
    const [x0, x1, y1] = b.xo;
    L.lights.push({ c: [(x0 + x1) / 2, H.hp + (y1 - H.hp) * 0.55, H.zF + 0.05], n: [0, 0, 1], kind: 'window', t: L.duration * 0.6, w: x1 - x0, power: 1.5, col: LAMP_C(0.6) });
    // and the room's own lamp, for whoever is in there (what stands in the room has it by itself: kit.js IN_LIGHT)
    if (b.lamp) L.lights.push({ c: b.lamp, kind: 'lamp', t: L.duration * 0.6, power: 0.4, col: [1, 0.67, 0.39] });
  }
  for (const d of H.sea.doors) {
    if (!d.open) continue;
    L.lights.push({ c: [(d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, d.zf + 0.05], n: [0, 0, 1], kind: 'window', t: L.duration * 0.6, w: d.x1 - d.x0, power: 0.9, col: LAMP_C(0.55) });
  }
}
