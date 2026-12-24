// Where to row. A wish that can only be granted from the water names a house that may lie round a bend, and from the
// boat there is no map and no wish on the screen. A small dark lantern hangs over the way there: at the edge of the
// view while it is out of it, over the water while it is in. It goes by water, not as the crow flies: first to the
// mouth of the creek the house stands on. Near the house it is gone, for the boat's own light finds the door.
import { el, clamp, onScreen } from './parts.js';
import { nearestCanal, CANALS } from '../land/site.js';
import DARK from './art/lantern-dark.webp';

const NEAR = 17, hitA = { d: 0 }, hitB = { d: 0 };

export function createWay({ root, camera }) {
  const box = el('div', 'lr-way', `<i></i><img alt="" src="${DARK}">`);
  root.appendChild(box);
  const arrow = box.querySelector('i');
  const main = CANALS.find((c) => c.id === 'main') ?? CANALS[0];
  let on = false, x = null, y = null, seen = 0;
  // the next turn of the way from the boat to the house
  const turn = (b, to) => {
    const A = nearestCanal(b.x, b.z, hitA, null, 1e9).canal, B = nearestCanal(to.x, to.z, hitB, null, 1e9).canal;
    if (A === B || !A || !B) return { x: hitB.px ?? to.x, z: hitB.pz ?? to.z };
    const [mx, mz] = (A === main ? B : A).pts[0];
    // (at the mouth itself the creek is already open ahead)
    return Math.hypot(mx - b.x, mz - b.z) < 12 ? { x: hitB.px ?? to.x, z: hitB.pz ?? to.z } : { x: mx, z: mz };
  };
  return {
    // boat: { x, z } while the player is in it, else null; to: the house, or null
    update(dt, boat, to) {
      const far = boat && to ? Math.hypot(to.x - boat.x, to.z - boat.z) : 0, want = far > NEAR;
      if (want !== on) { on = want; box.classList.toggle('on', on); if (on) x = null; }
      if (!on) return;
      seen += dt;
      const q = turn(boat, to), w = innerWidth, h = innerHeight, m = Math.min(64, w * 0.1), p = onScreen(camera, q.x, 4, q.z);
      let px = p.x, py = p.y;
      // behind the eye: to the side it lies on
      if (p.behind) { const s = p.x < w / 2 ? 1 : -1; px = s > 0 ? w + 1e4 : -1e4; py = h * 0.45; }
      const inX = clamp(px, m, w - m), inY = clamp(py, h * 0.2, h * 0.52), out = Math.abs(px - inX) > 1;
      x = x == null ? inX : x + (inX - x) * (1 - Math.exp(-dt * 7)); y = y == null ? inY : y + (inY - y) * (1 - Math.exp(-dt * 7));
      box.style.transform = `translate(${x.toFixed(1)}px, ${(y + Math.sin(seen * 1.7) * 3).toFixed(1)}px)`;
      box.classList.toggle('out', out);
      if (out) arrow.style.transform = `rotate(${px > inX ? 0 : 180}deg) translateX(26px)`;
    },
  };
}
