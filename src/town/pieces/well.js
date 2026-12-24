// 井亭: the lane's well under a tiled roof of its own. The smallest building in town, and the one to copy when you add
// yours: CONTRIBUTING.md goes through it line by line.
import { PartList } from '../house/part-list.js';
import { hand, gableRoof, lantern } from '../carpentry.js';
import { MODE } from '../kit/state.js';
import { seeded } from '../../land/site.js';

export default {
  id: 'well',
  zh: '井亭', en: 'Well house',
  tipZh: '巷口的井，早晚都有人来打水', tipEn: 'The well at the end of the lane',
  cost: { brick: 8, wood: 6, silver: 6 },
  after: 'gallery', // the quarter that has to be lit first; leave it out and the piece is there from the first morning
  open: true, // no walls: the light goes through

  // everything that may differ from one to the next comes from the seed, so a save needs to keep nothing else
  spec(seed) {
    const r = seeded(seed * 911 + 3);
    return { seed, w: 2.7 + r() * 0.5, h: 2.5 + r() * 0.25, tone: 0.35 + r() * 0.35, age: 0.3 + r() * 0.5 };
  },
  // half its width and depth on the ground, in metres
  footprint: (spec) => ({ hx: spec.w / 2 + 0.6, hz: spec.w / 2 + 0.6 }),

  // the list. x to the right, y up, z to the front, the ground at 0
  parts(spec, speed = 1) {
    const L = new PartList(), H = hand(spec, speed);
    const p = spec.w / 2, base = 0.18, top = spec.h;
    // a stone floor, one step up
    for (const s of [-1, 0, 1]) L.box('granite', s * (p + 0.45) * 0.667 - (p + 0.45) * 0.325, s * (p + 0.45) * 0.667 + (p + 0.45) * 0.325, -0.2, base, -p - 0.45, p + 0.45, H.at(0.1 + (s + 1) * 0.12, 0.35, MODE.DROP, 0.4), H.granV(0.5));
    // the ring of the well: eight stones, and the dark inside
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      L.add('granite', [Math.sin(a) * 0.5, base + 0.27, Math.cos(a) * 0.5], [0, a, 0], [0.43, 0.54, 0.17], H.at(0.6 + i * 0.07, 0.3, MODE.DROP, 0.5), H.granV(0.7));
    }
    L.add('drum', [0, base + 0.2, 0], [0, 0, 0], [0.86, 0.4, 0.86], H.at(0.6, 0.2), [0, 1, 0, 0]);
    // four posts on their stones, tied along the top
    for (const x of [-p, p]) for (const z of [-p, p]) {
      L.add('drum', [x, base + 0.08, z], [0, 0, 0], [0.34, 0.16, 0.34], H.at(1.2, 0.3, MODE.DROP, 0.4), H.granV(0.5));
      L.add('post', [x, (base + top) / 2, z], [0, 0, 0], [0.17, top - base, 0.17], H.at(1.35, 0.5, MODE.RISE), H.postV());
      L.sketchBox(x - 0.1, x + 0.1, 0, top, z - 0.1, z + 0.1);
    }
    for (const s of [-1, 1]) {
      L.box('wood', -p - 0.3, p + 0.3, top - 0.2, top, s * p - 0.07, s * p + 0.07, H.at(1.9, 0.35, MODE.DROP, 0.7), H.woodV(0));
      L.box('wood', s * p - 0.07, s * p + 0.07, top - 0.02, top + 0.14, -p - 0.3, p + 0.3, H.at(2.0, 0.35, MODE.DROP, 0.7), H.woodV(2));
    }
    // the windlass over the ring, and the bucket on its rope
    L.add('post', [0, 1.6, 0], [0, 0, Math.PI / 2], [0.15, spec.w, 0.15], H.at(2.2, 0.35, MODE.DROP, 0.5), H.postV(0.6));
    L.add('post', [0, 1.33, 0], [0, 0, 0], [0.03, 0.5, 0.03], H.at(2.5, 0.3), H.postV(0.9));
    L.add('post', [0, 0.97, 0], [0, 0.4, 0], [0.3, 0.28, 0.3], H.at(2.6, 0.3), H.postV(0.75));
    // the roof, and a lantern front and back
    gableRoof(L, H, -p - 0.55, p + 0.55, p + 0.6, -p - 0.6, top + 0.12, 0.52, 2.3, { speed, scale: 0.85, curl: 0.9 });
    for (const s of [-1, 1]) lantern(L, H, 0, top - 0.2, s * p, 0.36, 0.42, 3.4, [9, 1, 2, H.r()]);
    return L;
  },
};
