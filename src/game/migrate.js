// A town saved by version 1, from before the light had to be carried, read as this version keeps one: every lamp lit,
// everything open, everyone at home. The old town of that time had a second bridge, over the south creek, that a new
// town leaves for the player to build; such a town is opened on the layout it was built on (save.js pendingLayout,
// main.js), so its buildings keep their numbers, and with them their families.

export const LAYOUT_1 = 'k0kbm3:34'; // Town.seeded of that old town
const EXTRA = 26; // its south bridge was s26: everything after it is numbered one higher there than in a new town
export const SOUTH_BRIDGE = { type: 'bridge', x: 5, z: 24, seed: 42 };

// a building's id in the layout of a new town, as it is numbered in the old one
export const oldId = (id) => { const m = /^s(\d+)(.*)$/.exec(id); return m && +m[1] >= EXTRA ? 's' + (+m[1] + 1) + m[2] : id; };

// goals of the version 1 chronicle and the wishes that ask the same
const WISH = { timber: 'timber', kiln: 'kiln', wharf: 'wharf', storey: 'storey', catch: 'catch', mansion: 'mansion', covered: 'covered', riverlamps: 'adrift', shophouse: 'teahouse' };

export function fromV1(d) {
  const done = {};
  for (const [g, day] of Object.entries(d.chronicle?.done ?? {})) if (WISH[g]) done[WISH[g]] = day;
  return { ...structuredClone(d), v: 2, chronicle: { done }, lit: null, quarters: null, revealed: null };
}
