// The boats' bodies: the covered boat (乌篷船), the pleasure boat (画舫) and the passing cargo boat.
import * as THREE from 'three';
import { U } from '../../engine/uniforms.js';
import { LAYER_NOREFL } from '../../engine/layers.js';
import { hash1, PI, mergeGeos, M, rod, sheet, board, bar, curve, winding, blade, hullParts, decking, flatDeck, bulkhead, flooring, awning, paperLantern, coil, bucket, SEC, thin, scull, greens, sack, woodBundle } from './timber.js';

// The covered boat, 6.6 m: a black tarred hull with a strong sheer, bow and stern raised; three woven bamboo awnings,
// the middle one sliding; the long foot oar on the starboard side and a hand paddle. Origin on the waterline, bow +z.
// Parts: 60 hull, 61 boards, 62 matting, 63 gunwale and fittings, 64 oar, 65 split bamboo, 88 rope, 89 bamboo pole.
// Bones: 20 still, 21 foot oar, 22 paddle, 23 middle awning, 24 fore awning, 25 aft awning.
// lod: 0 in full, for the boats within BOAT_NEAR of the eye; 1 the same boat in a tenth of the triangles; 2 the stand-in
// the rippled reflection draws, the hull in half the sections and nothing inside it
export function boatGeo(lod = 0) {
  const mirror = lod > 0;
  const Lh = 6.6, B = 1.26;
  const half = (u) => Math.max(0.045, (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.1 : 2.7)), 0.58));
  const top = (u) => 0.29 + 0.3 * Math.pow(Math.abs(u), 2.3) + (u > 0 ? 0.16 : 0.07) * Math.pow(Math.abs(u), 5);
  const bot = (u) => -0.2 + 0.34 * Math.pow(Math.abs(u), 2.6);
  const L = hullParts(Lh, mirror ? 20 : 44, mirror ? thin(SEC) : SEC, half, top, bot, { skin: 60, railPart: 63, rail: 1, mirror, frames: [-1.6, -0.9, -0.2, 0.5, 1.2] });
  L.push([mirror ? new THREE.BoxGeometry(0.12, 0.2, 0.05) : board(0.15, 0.22, 0.07, 0.014), M(0, top(1) - 0.05, Lh / 2 - 0.02), 63, 20]);
  // awnings: fore, the sliding middle one a little larger so it rides over, aft
  awning(L, 1.0, 0.6, 0.92, 0.28, 1.05, 24, mirror);
  awning(L, 0.16, 0.64, 0.96, 0.28, 1.05, 23, mirror);
  awning(L, -0.85, 0.6, 1.2, 0.28, 1.05, 25, mirror);
  // the foot oar (脚划): handle at the boatman's feet, over a thole on the starboard wale, blade astern in the water
  const fA = [-0.3, 0.48, -1.75], fB = [-0.95, -0.28, -4.45];
  if (mirror) {
    L.push([...rod(fA, fB, 0.035, 0.03, 6), 64, 21]);
    L.push([new THREE.BoxGeometry(0.2, 0.025, 0.75), M(-0.9, -0.22, -4.15, 1, 1, 1, -0.22, -0.27, 0), 64, 21]);
    L.push([...rod([0.32, 0.86, -2.25], [0.86, -0.24, -2.72], 0.022, 0.02, 5), 64, 22]);
  } else {
    // boards: the floor amidships, decks fore and aft following the sheer and the hull's taper
    flooring(L, half, Lh, -1.65, 1.65, 0.1, 0.86);
    decking(L, Lh, half, 1.62, 3.22, (u) => top(u) - 0.02, 0.2);
    decking(L, Lh, half, -3.22, -1.6, (u) => top(u) - 0.02, 0.2); // (as far in as the sculler stands)
    for (const z of [1.63, -1.6]) bulkhead(L, Lh, half, top, bot, z, top((2 * z) / Lh) - 0.06);
    // a thwart across the stern for the boatman
    L.push([board(2 * half(-0.71) - 0.07, 0.034, 0.17, 0.008), M(0, 0.35, -2.35), 61, 20]);
    L.push([bar([fA, [-0.62, 0.1, -3.1], fB].map((p, i) => (i === 1 ? [(fA[0] + fB[0]) / 2, (fA[1] + fB[1]) / 2 - 0.015, (fA[2] + fB[2]) / 2] : p)), (t) => 0.037 - 0.008 * t, 10, 0.31), M(), 64, 21]);
    L.push([blade(0.21, 0.042, 0.95), M(-0.807, -0.115, -3.86, 1, 1, 1, -0.274, 0.236, 0), 64, 21]);
    for (const [a, b] of [[0.76, 0.785], [0.83, 0.855]]) L.push([winding(fA, fB, a, b, 0.036, 6), M(), 88, 21]);
    L.push([winding(fA, fB, 0.02, 0.07, 0.039, 9, 0.0045), M(), 88, 21]);
    // its thole on the wale, with the rope loop that holds it
    L.push([new THREE.CylinderGeometry(0.018, 0.024, 0.2, 8), M(-0.585, 0.47, -2.42, 1, 1, 1, 0, 0, 0.1), 63, 21]);
    // the hand paddle under his left arm
    L.push([bar([[0.32, 0.86, -2.25], [0.86, -0.24, -2.72]], (t) => 0.021 + 0.003 * t, 8, 0.52), M(), 64, 22]);
    L.push([bar([[0.25, 0.86, -2.25], [0.39, 0.86, -2.25]], 0.017, 6), M(), 64, 22]);
    L.push([board(0.13, 0.02, 0.45, 0.009), M(0.8, -0.14, -2.66, 1, 1, 1, 1.0, 0.85, 0), 64, 22]);
    // on the fore deck: the mooring line coiled by its bitt, a bucket, the bamboo pole along the port side
    L.push([new THREE.CylinderGeometry(0.032, 0.038, 0.24, 10), M(0.0, top(0.88) + 0.07, 2.9), 63, 20]);
    L.push([winding([0, top(0.88) + 0.02, 2.9], [0, top(0.88) + 0.12, 2.9], 0, 1, 0.043, 4, 0.0105, 6), M(), 88, 20]);
    coil(L, -0.17, top(0.66) - 0.01, 2.14, 0.15, 5, 20, [[-0.1, top(0.75), 2.45], [-0.03, top(0.83) + 0.02, 2.74], [-0.03, top(0.88) + 0.03, 2.87]]);
    bucket(L, 0.27, top(0.57) - 0.02, 1.87, 0.115, 0.2, 20);
    L.push([bar([[0.47, 0.47, 2.7], [0.6, 0.42, 1.2], [0.68, 0.4, -0.4], [0.64, 0.47, -2.35]], (t) => 0.021 - 0.006 * t, 8, 0.8), M(), 89, 20]);
    // a mat and a small stool on the boards under the awning, a brazier with its kettle
    L.push([sheet(8, 1, (a, b) => [(a - 0.5) * 0.8, 0.106 + 0.004 * Math.sin(a * 20), -0.95 + (b - 0.5) * 1.0, a * 0.8, b, 0.9]), M(), 87, 25]);
  }
  // cargo amidships, one kind a boat (bone 26): sacks of rice (66), glazed wine jars with mud seals (67), greens
  // with white radishes (68, 72), bundles of firewood (69)
  if (lod === 1) {
    flatDeck(L, Lh, half, -1.65, 1.65, () => 0.1);
    flatDeck(L, Lh, half, 1.62, 3.22, (u) => top(u) - 0.02);
    flatDeck(L, Lh, half, -3.22, -1.6, (u) => top(u) - 0.02);
  }
  if (lod < 2) {
    const n = lod ? 8 : 22;
    [[-0.25, 0.23, 0.1, 1], [0.25, 0.23, 0.12, 1.05], [-0.25, 0.23, 0.86, 0.95], [0.25, 0.23, 0.88, 1], [0.0, 0.46, 0.47, 1], [0.02, 0.45, 1.2, 0.9]].forEach(([x, y, z, k], i) =>
      sack(L, x, y, z, 0.25 * k, 0.145, 0.38 * k, (hash1(i) - 0.5) * 0.25, 66, 26, hash1(i + 3), (hash1(i + 9) - 0.5) * 0.1, lod));
    const jar = new THREE.LatheGeometry([[0, 0], [0.105, 0], [0.12, 0.012], [0.152, 0.07], [0.178, 0.16], [0.183, 0.22], [0.172, 0.285], [0.14, 0.34], [0.098, 0.372], [0.086, 0.383], [0.088, 0.398], [0.1, 0.402], [0.118, 0.412], [0.124, 0.435], [0.11, 0.462], [0.06, 0.482], [0, 0.486]].filter((_, i) => !lod || i % 2 === 0).map(([r, y]) => new THREE.Vector2(r, y)), n);
    [[-0.25, 0.05], [0.25, 0.08], [-0.25, 0.5], [0.25, 0.54], [0.0, 0.29], [0.0, 0.76], [-0.24, 0.98], [0.24, 1.02], [0.0, 1.26]].forEach(([x, z], i) => {
      L.push([jar, M(x, 0.1, z, 1, 1, 1, 0, i * 1.3, 0), 67, 26]);
    });
    // greens in two shallow baskets and loose between them
    let k = 0;
    for (const [x, z, r] of [[-0.21, 0.24, 0.24], [0.22, 0.62, 0.25], [-0.2, 1.06, 0.24]]) {
      L.push([new THREE.LatheGeometry([[0, 0.01], [r * 0.8, 0.01], [r * 0.84, 0], [r, 0.17], [r + 0.012, 0.18], [r - 0.01, 0.185], [r * 0.8, 0.03]].map(([a, b]) => new THREE.Vector2(a, b)), lod ? 10 : 24), M(x, 0.1, z), 68, 26]);
      for (let i = 0; i < 8; i++, k++) { const a = i * 2.39996, q = Math.sqrt((i + 0.3) / 8) * r * 0.78; greens(L, x + Math.cos(a) * q, 0.18 + 0.05 * (1 - q / r), z + Math.sin(a) * q, 0.17 + 0.03 * hash1(k), k * 1.7, lod); }
    }
    const rad = new THREE.LatheGeometry([[0, -0.17], [0.008, -0.14], [0.026, -0.06], [0.038, 0.03], [0.036, 0.09], [0.022, 0.115], [0, 0.12]].map(([r, y]) => new THREE.Vector2(r, y)), lod ? 5 : 10);
    for (let i = 0; i < 9; i++) L.push([rad, M(0.2 + (hash1(i) - 0.5) * 0.22, 0.14 + 0.06 * Math.floor(i / 4), 0.1 + (i % 4) * 0.075, 1, 1, 1, PI / 2 + (hash1(i + 4) - 0.5) * 0.3, 0, PI / 2 + (hash1(i + 8) - 0.5) * 0.5), 72, 26]);
    for (const [x, y] of [[-0.3, 0.26], [0.0, 0.26], [0.3, 0.26], [-0.15, 0.53], [0.15, 0.53]]) woodBundle(L, x, y, 0.62, 0.155, 1.15, 26, lod);
  }
  // the scull for a boat worked standing
  scull(L, [0.25, 0.66, -3.05], [0.25, 1.4, -1.75], [-0.494, -0.869], 1.35, 1.5, 0.2, 0.44, 27, mirror);
  // the bow lantern (bone 28 the bamboo pole stepped in the fore deck, 29 the lantern swinging from its crook):
  // red paper (73) between dark wooden caps (74), lit at dusk
  // (the crook holds it out past the stem, so its light falls on the water ahead rather than on the boards)
  bowLantern(L, 0.5, 2.62, 1.68, 3.0, 3.66, mirror);
  return mergeGeos(L, true);
}
function bowLantern(L, y0, z0, y1, z1, zL, mirror) {
  if (mirror) {
    L.push([...rod([0.0, y0, z0], [0.0, y1, z1], 0.022, 0.016, 5), 89, 28]);
    L.push([...rod([0.0, y1, z1], [0.0, y1 - 0.02, zL], 0.014, 0.011, 4), 89, 28]);
  } else {
    // one bamboo, bent over at its top by the lantern's weight, and stayed where it bends
    L.push([bar(curve([[0, y0, z0], [0.012, y0 + (y1 - y0) * 0.38, z0 + (z1 - z0) * 0.24], [-0.008, y0 + (y1 - y0) * 0.72, z0 + (z1 - z0) * 0.6], [0.004, y1 - 0.05, z1 + 0.02], [0, y1 + 0.05, z1 + 0.24], [0, y1 + 0.045, zL - 0.2], [0, y1 - 0.02, zL]], 26), (t) => 0.021 - 0.013 * t, 9, 0.33), M(), 89, 28]);
    L.push([winding([0, y1 - 0.02, zL - 0.03], [0, y1 - 0.02, zL + 0.02], 0, 1, 0.013, 4, 0.003, 4), M(), 88, 28]);
  }
  L.push([...rod([0.0, y1 - 0.02, zL], [0.0, y1 - 0.13, zL], 0.004, 0.004, mirror ? 3 : 5), 88, 29]);
  paperLantern(L, 0, y1 - 0.3, zL, 0.145, 0.31, 29, mirror);
  if (!mirror) for (let k = 0; k < 14; k++) { const a = k * 2.39996, q = 0.012 * Math.sqrt(k / 14); L.push([bar([[Math.cos(a) * q, y1 - 0.47, zL + Math.sin(a) * q], [Math.cos(a) * q * 1.9, y1 - 0.63 - 0.02 * hash1(k), zL + Math.sin(a) * q * 1.9]], 0.0035, 3), M(), 81, 29]); }
}

// The pleasure boat (画舫), 11 m: an oxblood lacquered hull with a gilt wale, a cabin of red posts under a tiled roof
// whose corners sweep up, carved boards along its eaves on carved brackets, and between the posts sashes of lattice, open
// in their middles onto a room with a table, stools and two palace lanterns; red lanterns hung all along its eaves, a
// scull at the stern. Origin on the waterline, bow +z. Parts: 75 hull, 76 gilt trim, 77 red timber, 78 paper behind the
// lattice (lit at night), 58 the roof's tiles, 79 its ridge, 59 carved and gilded boards, 54 porcelain, 61 deck,
// 73/74/81 lanterns and their tassels, 70/71/63 the scull. Bones: 20 still, 27 the scull (role 2 moves its pivot aft).
export const CABIN = { W: 2.3, z0: -3.0, z1: 2.4, y0: 0.62, ye: 2.78 };
export function huafangGeo(lod = 0) {
  const mirror = lod > 0;
  const Lh = 11, B = 2.8;
  const half = (u) => Math.max(0.08, (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.4 : 3.4)), 0.5));
  const top = (u) => 0.62 + 0.22 * Math.pow(Math.abs(u), 2.2) + (u > 0 ? 0.38 : 0.22) * Math.pow(Math.abs(u), 6);
  const bot = (u) => -0.32 + 0.38 * Math.pow(Math.abs(u), 2.4);
  const L = hullParts(Lh, mirror ? 24 : 56, mirror ? thin(SEC) : SEC, half, top, bot, { skin: 75, railPart: 77, rail: 1.35, mirror, rub: [0.985, 0.72], rubPart: 76 });
  // a carved board laid out for the carver: its broad faces from x0..x1 by y0..y1 of (along, across), its edges gilt
  const carved = (g, along, across, num) => {
    const p = g.attributes.position, n = g.attributes.normal, t = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], m = [n.getX(i), n.getY(i), n.getZ(i)], face = Math.abs(m[along]) < 0.3 && Math.abs(m[across]) < 0.3; t.set([q[along], q[across], face ? num : 0.72], i * 3); }
    g.setAttribute('tx', new THREE.BufferAttribute(t, 3));
    return g;
  };
  const box = (sx, sy, sz, x, y, z, part, rx = 0, ry = 0, rz = 0, c = 0.006) => L.push([mirror ? new THREE.BoxGeometry(sx, sy, sz) : board(sx, sy, sz, c), M(x, y, z, 1, 1, 1, rx, ry, rz), part, 20]);
  // a gilt band carved with scrolls along the topside, under the gunwale
  for (const s of [-1, 1]) L.push([sheet(mirror ? 24 : 56, mirror ? 1 : 3, (a, b) => { const u = (a * 2 - 1) * 0.985; return [s * (half(u) + 0.008 + 0.006 * Math.sin(b * PI)), top(u) - 0.1 - b * 0.13, (u * Lh) / 2, (u * Lh) / 2, b * 0.13, 0.15]; }, s < 0), M(), 59, 20]);
  // the stem's carved head
  box(0.34, 0.3, 0.07, 0, top(1) - 0.09, Lh / 2 + 0.01, 59, 0.12, 0, 0, 0.02);
  const { W, z0, z1, y0, ye } = CABIN;
  if (mirror) L.push([sheet(10, 1, (a, b) => { const u = a * 1.9 - 0.95; return [(b * 2 - 1) * (half(u) - 0.05), Math.max(0.62, top(u) - 0.03), (u * Lh) / 2, 0, 0, 0.5]; }), M(), 61, 20]);
  else {
    decking(L, Lh, half, 2.42, 5.2, (u) => Math.max(top(u) - 0.02, 0.63), 0.24, 0.06);
    decking(L, Lh, half, -5.2, -3.02, (u) => Math.max(top(u) - 0.02, 0.63), 0.24, 0.06);
    flooring(L, half, Lh, z0, z1 + 0.02, y0 + 0.004, 0.965, 0.22);
    // carpet under the table
    L.push([sheet(2, 2, (a, b) => [(a - 0.5) * 1.3, y0 + 0.012, -0.4 + (b - 0.5) * 2.6, (b - 0.5) * 2.6, (a - 0.5) * 1.3, 0.2]), M(), 80, 20]);
  }
  // posts on their little drums, the wall plates and tie beams over them
  const zs = [z0, -1.65, -0.3, 1.05, z1];
  for (const s of [-1, 1]) {
    const x = (s * W) / 2;
    for (const z of zs) {
      L.push([new THREE.CylinderGeometry(0.057, 0.062, ye - y0, mirror ? 6 : 16), M(x, (y0 + ye) / 2, z), 77, 20]);
      if (!mirror) L.push([new THREE.CylinderGeometry(0.075, 0.08, 0.07, 16), M(x, y0 + 0.035, z), 76, 20]);
    }
    box(0.1, 0.15, z1 - z0 + 0.2, x, ye - 0.075, (z0 + z1) / 2, 59);
    box(0.13, 0.05, z1 - z0 + 0.9, x, ye + 0.025, (z0 + z1) / 2, 77);
  }
  for (const z of [z0, z1]) box(W + 0.1, 0.15, 0.1, 0, ye - 0.075, z, 59);
  // a sash of lattice (灯笼锦): a frame, inside it an open middle held from the frame by short bars, paper pasted behind
  // the bars only, so the room shows through the middle. Built in a plane: u along the wall, v up, set at (x, z) by at
  const sash = (at, u0, u1, v0, v1, open) => {
    const F = 0.032, b = 0.013, dep = 0.024;
    const B2 = (ua, ub, va, vb, d, part = 77, off = 0) => at((ua + ub) / 2, (va + vb) / 2, Math.abs(ub - ua), Math.abs(vb - va), d, part, off);
    B2(u0, u0 + F, v0, v1, 0.042); B2(u1 - F, u1, v0, v1, 0.042); B2(u0 + F, u1 - F, v0, v0 + F, 0.042); B2(u0 + F, u1 - F, v1 - F, v1, 0.042);
    const a0 = u0 + F, a1 = u1 - F, c0 = v0 + F, c1 = v1 - F, w = a1 - a0, h = c1 - c0;
    if (!open) {
      // close lattice over paper: bars every hand's breadth, stepping
      const nu = Math.max(2, Math.round(w / 0.085)), nv = Math.max(2, Math.round(h / 0.085));
      if (!mirror) {
        for (let i = 1; i < nu; i++) B2(a0 + (w * i) / nu - b / 2, a0 + (w * i) / nu + b / 2, i % 2 ? c0 : c0 + h / nv, i % 2 ? c1 : c1 - h / nv, dep);
        for (let j = 1; j < nv; j++) B2(a0, a1, c0 + (h * j) / nv - b / 2, c0 + (h * j) / nv + b / 2, dep * 0.9);
      }
      B2(a0, a1, c0, c1, 0.002, 78, -0.011);
      return;
    }
    const g = Math.min(0.12, w * 0.24), i0 = a0 + g, i1 = a1 - g, k0 = c0 + g, k1 = c1 - g;
    B2(a0, i0, c0, c1, 0.002, 78, -0.011); B2(i1, a1, c0, c1, 0.002, 78, -0.011); B2(i0, i1, c0, k0, 0.002, 78, -0.011); B2(i0, i1, k1, c1, 0.002, 78, -0.011);
    if (mirror) return;
    for (const u of [i0, i1]) B2(u - b / 2, u + b / 2, c0, c1, dep);
    for (const v of [k0, k1]) B2(a0, a1, v - b / 2, v + b / 2, dep * 0.9);
    const m = 0.4;
    for (const v of [c0 + g * m, c1 - g * m]) B2(i0, i1, v - b / 2, v + b / 2, dep * 0.8);
    for (const u of [a0 + g * m, a1 - g * m]) B2(u - b / 2, u + b / 2, k0, k1, dep * 0.8);
    for (const f of [0.3, 0.7]) { const u = i0 + (i1 - i0) * f; B2(u - b / 2, u + b / 2, c0, k0, dep); B2(u - b / 2, u + b / 2, k1, c1, dep); }
    for (const f of [0.25, 0.5, 0.75]) { const v = k0 + (k1 - k0) * f; B2(a0, i0, v - b / 2, v + b / 2, dep); B2(i1, a1, v - b / 2, v + b / 2, dep); }
    // round its open middle a fine inner frame with cut corners
    const q = 0.022;
    for (const [u, v] of [[i0, k0], [i1, k0], [i0, k1], [i1, k1]]) B2(u + (u === i0 ? 0 : -q), u + (u === i0 ? q : 0), v + (v === k0 ? 0 : -q), v + (v === k0 ? q : 0), dep, 76);
  };
  for (const s of [-1, 1]) {
    const x = (s * W) / 2, side = (u, v, w, h, d, part, off) => box(d, h, w, x + s * off, v, u, part, 0, 0, 0, 0.003);
    for (let i = 0; i < zs.length - 1; i++) {
      const za = zs[i] + 0.06, zb = zs[i + 1] - 0.06, zm = (za + zb) / 2, lz = zb - za;
      // the low wall: a framed panel, carved
      box(0.03, 0.44, lz, x, y0 + 0.26, zm, 77); box(0.055, 0.05, lz, x, y0 + 0.03, zm, 77); box(0.085, 0.05, lz + 0.06, x, y0 + 0.52, zm, 77);
      if (!mirror) for (const [a, b] of [[za, zm], [zm, zb]]) L.push([carved(board(0.014, 0.34, b - a - 0.06, 0.004), 2, 1, 0.65), M(x + s * 0.02, y0 + 0.268, (a + b) / 2), 59, 20]);
      sash(side, za, zm - 0.004, y0 + 0.55, y0 + 1.56, true);
      sash(side, zm + 0.004, zb, y0 + 0.55, y0 + 1.56, true);
      box(0.07, 0.045, lz, x, y0 + 1.585, zm, 77);
      sash(side, za, zb, y0 + 1.61, ye - 0.155, false);
    }
  }
  {
    // the stern end closed by four leaves of lattice; the bow end open, under a hanging lattice (挂落)
    const end = (z) => (u, v, w, h, d, part, off) => box(w, h, d, u, v, z + (z < 0 ? -1 : 1) * off, part, 0, 0, 0, 0.003);
    box(W - 0.12, 0.5, 0.03, 0, y0 + 0.27, z0, 77);
    for (let k = 0; k < 4; k++) sash(end(z0), -1.09 + k * 0.545, -1.09 + (k + 1) * 0.545 - 0.006, y0 + 0.54, ye - 0.155, k % 3 === 0 ? false : true);
    sash(end(z1), -1.09, 1.09, ye - 0.42, ye - 0.155, false);
    for (const s of [-1, 1]) sash(end(z1), s > 0 ? 0.88 : -1.09, s > 0 ? 1.09 : -0.88, ye - 0.86, ye - 0.42, false);
  }
  if (!mirror) {
    // the room: a waisted table laid for tea, drum stools, a ceiling of boards, two palace lanterns (宫灯)
    box(0.86, 0.045, 1.3, 0, y0 + 0.74, -0.4, 77, 0, 0, 0, 0.012); box(0.74, 0.07, 1.18, 0, y0 + 0.68, -0.4, 59);
    for (const x of [-0.36, 0.36]) for (const z of [-0.98, 0.18]) box(0.055, 0.66, 0.055, x, y0 + 0.33, z, 77, 0, 0, 0, 0.01);
    const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n);
    const stool = lathe([[0, 0], [0.13, 0], [0.135, 0.03], [0.17, 0.14], [0.178, 0.22], [0.17, 0.3], [0.135, 0.41], [0.13, 0.44], [0, 0.445]], 20);
    for (const [x, z] of [[-0.74, -0.8], [-0.74, 0.0], [0.74, -0.8], [0.74, 0.0]]) L.push([stool, M(x, y0 + 0.01, z), 77, 20]);
    const pot = lathe([[0, 0], [0.05, 0], [0.085, 0.04], [0.09, 0.075], [0.07, 0.115], [0.035, 0.13], [0.03, 0.14], [0.012, 0.15], [0.012, 0.165], [0, 0.17]], 18), cup = lathe([[0, 0], [0.02, 0], [0.022, 0.008], [0.036, 0.045], [0.032, 0.045], [0.018, 0.012], [0, 0.012]], 14);
    L.push([pot, M(0.05, y0 + 0.763, -0.4), 54, 20]);
    L.push([bar([[0.13, y0 + 0.81, -0.4], [0.17, y0 + 0.83, -0.4], [0.19, y0 + 0.875, -0.4]], (t) => 0.014 - 0.007 * t, 7), M(), 54, 20]);
    for (const [x, z] of [[-0.28, -0.75], [-0.28, -0.05], [0.28, -0.75], [0.28, -0.05]]) L.push([cup, M(x, y0 + 0.763, z), 54, 20]);
    for (const z of [-1.7, 0.95]) {
      const y = ye - 0.42;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * PI * 2, b = ((k + 1) / 6) * PI * 2, r = 0.17, A = [Math.sin(a) * r, Math.cos(a) * r], C = [Math.sin(b) * r, Math.cos(b) * r];
        L.push([sheet(1, 1, (p, q) => [A[0] + (C[0] - A[0]) * p, (q - 0.5) * 0.3, A[1] + (C[1] - A[1]) * p, a + ((b - a) * p), (q * 2 - 1) * 0.6, 0.9]), M(0, y, z), 73, 20]);
        L.push([...rod([A[0], y - 0.17, z + A[1]], [A[0], y + 0.17, z + A[1]], 0.011, 0.011, 5), 77, 20]);
        for (const v of [-0.16, 0.16]) L.push([...rod([A[0] * 1.05, y + v, z + A[1] * 1.05], [C[0] * 1.05, y + v, z + C[1] * 1.05], 0.012, 0.012, 5), 77, 20]);
      }
      L.push([...rod([0, y + 0.16, z], [0, ye + 0.05, z], 0.006, 0.006, 4), 76, 20]);
    }
  }
  // ---- the roof. Over the ridge the two slopes meet at a height R0, falling in a shallow curve to eaves that run level
  // but for their corners, swept up; rows of round tiles run down it with pans between (part 58: along the slope, along
  // the eave, the row)
  const hx = 1.72, rz0 = z0 - 0.7, rz1 = z1 + 0.7, zc = (rz0 + rz1) / 2, hz = (rz1 - rz0) / 2, R0 = 0.72;
  const roofY = (x, z) => {
    const t = Math.min(1, Math.abs(x) / hx), az = Math.min(1, Math.abs(z - zc) / hz);
    return ye + 0.07 + R0 * (1 - 1.32 * t + 0.32 * t * t) + 0.4 * Math.pow(t, 3) * Math.pow(az, 6) + 0.13 * Math.pow(az, 7);
  };
  const PT = 0.166, rows = Math.round((rz1 - rz0) / PT), pitch = (rz1 - rz0) / rows;
  const colF = mirror ? [0] : [0, 0.12, 0.2, 0.225, 0.3, 0.4, 0.5, 0.6, 0.7, 0.775, 0.8, 0.88];
  // (the light roof lies just under the full one's pans, for which it casts the shadow)
  const wave = (f) => { if (mirror) return -0.03; const c = Math.abs(f - 0.5) / 0.28; return c < 1 ? 0.012 + 0.046 * Math.sqrt(1 - c * c) : 0.0 - 0.014 * Math.cos(((f < 0.5 ? f : f - 1) / 0.225) * PI * 0.5); };
  const nC = rows * colF.length, nT = mirror ? 5 : 9;
  for (const s of [-1, 1]) {
    L.push([sheet(nC, nT, (a, b) => {
      const c = Math.round(a * nC), f = colF[c % colF.length], z = rz0 + (Math.floor(c / colF.length) + f) * pitch, zz = Math.min(z, rz1), x = s * b * hx;
      return [x, roofY(x, zz) + wave(c === nC ? 0 : f), zz, b * hx * 1.08, zz - rz0, 0.0];
    }, s > 0), M(), 58, 20]);
    // the soffit under it, boarded, on rafters whose ends show under the eave
    L.push([sheet(mirror ? 8 : 24, mirror ? 4 : 8, (a, b) => { const z = rz0 + 0.02 + (rz1 - rz0 - 0.04) * a, x = s * b * (hx - 0.03); return [x, roofY(x, z) - 0.06, z, b * hx, z, 0.4]; }, s < 0), M(), 77, 20]);
    const ez = (z) => roofY(hx, z);
    // the eave board: carved and gilded, its lower edge in cusps
    L.push([sheet(mirror ? 14 : 156, mirror ? 1 : 3, (a, b) => { const z = rz0 + (rz1 - rz0) * a, cusp = 0.022 * Math.abs(Math.sin((z - rz0) * PI / 0.33)); return [s * (hx - 0.03), ez(z) - 0.012 - b * (0.1 + cusp), z, z, b * 0.12, 0.15]; }, s < 0), M(), 59, 20]);
    if (mirror) continue;
    for (let k = 0; k < rows; k++) {
      const z = rz0 + (k + 0.5) * pitch, y = ez(z);
      // the row's end tile, and the drip tile of the pan beside it
      const disc = sheet(16, 4, (a, b) => { const th = a * PI * 2, r = b * 0.051; return [s * (0.012 + (b > 0.8 ? 0.004 : 0) + 0.006 * (1 - b)), Math.cos(th) * r, Math.sin(th) * r, Math.sin(th) * b, Math.cos(th) * b, 2.0]; }, s < 0);
      L.push([disc, M(s * hx, y + 0.014, z, 1, 1, 1, 0, 0, s * 0.16), 58, 20]);
      if (k) L.push([sheet(8, 3, (a, b) => { const v = a * 2 - 1, d = 0.02 + 0.055 * (1 - Math.abs(v) ** 1.6); return [s * (0.008 + 0.012 * b), 0.012 * v * v - 0.014 - b * d, v * pitch * 0.42, v * 0.9, b * 2 - 1, 3.0]; }, s > 0), M(s * hx, y, z - pitch / 2, 1, 1, 1, 0, 0, s * 0.1), 58, 20]);
    }
    const nr = Math.round((rz1 - rz0) / 0.3);
    for (let k = 0; k < nr; k++) { const z = rz0 + ((k + 0.5) * (rz1 - rz0)) / nr, xa = s * 1.12, xb = s * (hx - 0.045), ya = roofY(xa, z) - 0.085, yb = roofY(xb, z) - 0.085; L.push([board(Math.hypot(xb - xa, yb - ya), 0.045, 0.045, 0.006), M((xa + xb) / 2, (ya + yb) / 2, z, 1, 1, 1, 0, 0, Math.atan2(yb - ya, xb - xa)), 77, 20]); }
    // brackets (撑拱) from the posts out under the eave, sawn in a scroll
    for (const z of zs) {
      const S = new THREE.Shape();
      S.moveTo(0, -0.52); S.bezierCurveTo(0.03, -0.36, 0.17, -0.34, 0.16, -0.22); S.bezierCurveTo(0.155, -0.15, 0.36, -0.16, 0.42, 0.0); S.lineTo(0, 0.0); S.closePath();
      const g = new THREE.ExtrudeGeometry(S, { depth: 0.05, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -0.025);
      carved(g, 0, 1, 0.75);
      L.push([g, M((s * W) / 2 + s * 0.05, roofY((s * W) / 2 + s * 0.3, z) - 0.1, z, s, 1, 1), 59, 20]);
    }
  }
  // the gable ends: barge boards along the slope, a carved pendant (悬鱼) at the peak, boarding behind
  for (const [z, d] of [[rz0, -1], [rz1, 1]]) {
    L.push([sheet(mirror ? 12 : 40, mirror ? 1 : 2, (a, b) => { const x = (a * 2 - 1) * (hx + 0.01); return [x, roofY(x, z) + 0.055 - b * 0.17, z + d * 0.018, x, b * 0.17, 0.15]; }, d > 0), M(), 59, 20]);
    if (!mirror) {
      L.push([sheet(40, 1, (a, b) => { const x = (a * 2 - 1) * (hx + 0.01); return [x, roofY(x, z) + 0.057, z + d * 0.02 - d * b * 0.06, x, b * 0.06, 0.5]; }, d < 0), M(), 79, 20]);
      const S = new THREE.Shape();
      S.moveTo(-0.05, 0.02); S.lineTo(0.05, 0.02); S.bezierCurveTo(0.05, -0.08, 0.15, -0.08, 0.12, -0.19); S.bezierCurveTo(0.09, -0.25, 0.03, -0.24, 0, -0.34); S.bezierCurveTo(-0.03, -0.24, -0.09, -0.25, -0.12, -0.19); S.bezierCurveTo(-0.15, -0.08, -0.05, -0.08, -0.05, 0.02);
      L.push([new THREE.ExtrudeGeometry(S, { depth: 0.025, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1, curveSegments: 7 }), M(0, roofY(0, z) - 0.08, z + (d > 0 ? 0.02 : -0.045)), 76, 20]);
    }
  }
  for (const z of [z0, z1]) L.push([sheet(12, 1, (a, b) => { const x = (a - 0.5) * W; return [x, ye - 0.01 + b * (roofY(x, z) - ye - 0.07), z, x, b * 0.6, 0.35]; }, z > 0), M(), 77, 20]);
  // the ridge: courses of thin tile laid on edge between two ledges, rising to curled ends
  {
    const rise = (z) => 0.2 * Math.pow(Math.min(1, Math.abs(z - zc) / hz), 5), G = [[0.075, -0.03], [0.075, 0.03], [0.05, 0.035], [0.045, 0.115], [0.066, 0.12], [0.066, 0.145], [0.03, 0.17], [-0.03, 0.17], [-0.066, 0.145], [-0.066, 0.12], [-0.045, 0.115], [-0.05, 0.035], [-0.075, 0.03], [-0.075, -0.03]];
    L.push([sheet(mirror ? 10 : 40, G.length - 1, (a, b) => { const z = rz0 + 0.02 + (rz1 - rz0 - 0.04) * a, k = Math.round(b * (G.length - 1)); return [G[k][0], roofY(0, z) + G[k][1] * (1 + rise(z)) + rise(z), z, z, G[k][1], G[k][0] > 0 ? 0.2 : 0.7]; }, true), M(), 79, 20]);
    for (const [z, d] of [[rz0 + 0.03, -1], [rz1 - 0.03, 1]]) {
      const p = [], y = roofY(0, z) + rise(z) + 0.1;
      for (let i = 0; i <= 16; i++) { const t = i / 16, a = -0.5 + t * 4.6, r = 0.15 * (1 - 0.72 * t); p.push([0, y + 0.08 + Math.sin(a) * r, z + d * (0.05 + Math.cos(a) * r * 0.9)]); }
      p.unshift([0, y - 0.03, z - d * 0.16], [0, y - 0.025, z + d * 0.06]);
      L.push([bar(p, (t) => 0.05 - 0.032 * t, mirror ? 4 : 9, 0.5), M(), 79, 20]);
    }
  }
  // lanterns along both eaves
  for (const x of [-1.5, 1.5]) for (const z of LANTERN_Z) {
    const yh = roofY(x, z) - 0.09;
    L.push([...rod([x, yh, z], [x, yh - 0.12, z], 0.004, 0.004, 3), 74, 20]);
    paperLantern(L, x, yh - 0.31, z, 0.16, 0.34, 20, mirror);
    if (mirror) L.push([new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4), M(x, yh - 0.58, z), 81, 20]);
    else for (let k = 0; k < 12; k++) { const a = k * 2.39996, q = 0.013 * Math.sqrt(k / 12); L.push([bar([[x + Math.cos(a) * q, yh - 0.49, z + Math.sin(a) * q], [x + Math.cos(a) * q * 1.9, yh - 0.68 - 0.02 * hash1(k + z), z + Math.sin(a) * q * 1.9]], 0.0036, 3), M(), 81, 20]); }
  }
  if (lod === 1) { flatDeck(L, Lh, half, z0, z1, () => y0 + 0.004); flatDeck(L, Lh, half, 2.42, 5.2, (u) => Math.max(top(u) - 0.02, 0.63)); flatDeck(L, Lh, half, -5.2, -3.02, (u) => Math.max(top(u) - 0.02, 0.63)); }
  // the bow's low rail with turned newels and a lattice under it
  for (const s of [-1, 1]) {
    const pt = (z, h) => { const u = z / (Lh / 2); return [s * (half(u) - 0.1), top(u) + h, z]; };
    const Z = [2.75, 3.4, 4.05, 4.7];
    for (const z of Z) { const p = pt(z, 0.18); L.push([new THREE.CylinderGeometry(0.026, 0.03, 0.38, mirror ? 5 : 12), M(p[0], p[1], p[2]), 77, 20]); if (!mirror) L.push([new THREE.SphereGeometry(0.036, 12, 8), M(p[0], p[1] + 0.21, p[2], 1, 1.15, 1), 76, 20]); }
    for (let i = 0; i < Z.length - 1; i++) {
      for (const [h, r] of mirror ? [[0.32, 0.02]] : [[0.33, 0.02], [0.22, 0.01], [0.05, 0.013]]) L.push([bar([pt(Z[i], h), pt((Z[i] + Z[i + 1]) / 2, h), pt(Z[i + 1], h)], r, 7), M(), 77, 20]);
      if (!mirror) for (const f of [0.2, 0.4, 0.6, 0.8]) { const z = Z[i] + (Z[i + 1] - Z[i]) * f; L.push([bar([pt(z, 0.05), pt(z, f === 0.4 || f === 0.6 ? 0.22 : 0.33)], 0.009, 5), M(), 77, 20]); }
    }
  }
  // the stern deck the boatman stands on, and the scull over its peg (the boat's own, moved aft and up)
  if (mirror) box(1.5, 0.06, 2.0, 0, 0.74, -4.2, 61);
  else {
    for (let k = 0; k < 9; k++) L.push([board(1.5, 0.03, 0.215, 0.006), M(0, 0.755, -5.09 + k * 0.222), 61, 20]);
    coil(L, -0.42, 0.77, -3.75, 0.17, 5, 20, [[-0.2, 0.775, -3.6]]);
    coil(L, 0.3, top(0.72), 3.9, 0.17, 5, 20, [[0.1, top(0.8), 4.3], [0.0, top(0.88) + 0.02, 4.75]]);
  }
  scull(L, [0.25, 1.03, -5.4], [0.25, 1.77, -4.1], [-0.494, -0.869], 1.35, 1.5, 0.21, 0.78, 20, mirror);
  return mergeGeos(L, true);
}
const LANTERN_Z = [-3.2, -1.6, 0.0, 1.6, 2.95];

// The passing cargo boat (过路货船), 9 m by 2.6: a full, deep hull lying low under its load, a matting cabin aft
// with the boatman's deck and scull behind it, the mast lowered fore and aft on a crutch and the cabin's crown with
// its sail furled round it, straw fenders along the wales. Its goods in the open hold, each kind a pile of six
// units shown as many as are left, bottom first (bones 50-55 timber, 60-65 brick and tile, 70-75 rice); bones 47/48
// a gangplank out to the bank on +x / -x; 46 the matting over the hold, rolled back to the cabin while it trades;
// 28/29 the bow lantern, 27 the scull. Parts as the boats', with 82 bark,
// 83 the logs' sawn ends, 84 blue-grey brick, 85 roof tiles, 86 the furled sail, 87 straw.
export function cargoGeo(lod = 0) {
  const mirror = lod > 0;
  const Lh = 9, B = 2.6;
  const half = (u) => Math.max(0.06, (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.6 : 3.4)), 0.5));
  const top = (u) => 0.62 + 0.3 * Math.pow(Math.abs(u), 2.4) + (u > 0 ? 0.24 : 0.12) * Math.pow(Math.abs(u), 6);
  const bot = (u) => -0.42 + 0.5 * Math.pow(Math.abs(u), 2.8);
  const U = (z) => (2 * z) / Lh;
  const L = hullParts(Lh, mirror ? 20 : 48, mirror ? thin(SEC) : SEC, half, top, bot, { skin: 60, railPart: 63, rail: 1.5, mirror, frames: [-0.2, 0.6, 1.4, 2.2, 3.0] });
  // the cabin: a matting arch on hoops, closed astern by a boarded end with a low door
  awning(L, -1.5, 1.12, 1.84, 0.62, 0.95, 20, mirror);
  L.push([new THREE.CircleGeometry(1.1, mirror ? 10 : 28, 0, PI), M(0, 0.62, -2.4, 1, 0.95, 1, 0, PI, 0), 61, 20]);
  L.push([new THREE.BoxGeometry(0.5, 0.78, 0.02), M(0, 1.01, -2.43), 74, 20]);
  if (!mirror) {
    for (const [x, y, w, h] of [[-0.27, 1.02, 0.04, 0.84], [0.27, 1.02, 0.04, 0.84], [0, 1.43, 0.6, 0.045]]) L.push([board(w, h, 0.045), M(x, y, -2.435), 63, 20]);
    // the hold's floor, the cabin's, the boatman's deck astern, the fore deck; bulkheads where the levels step
    flooring(L, half, Lh, -0.6, 3.3, 0.02, 0.9, 0.24);
    flooring(L, half, Lh, -2.4, -0.6, 0.3, 0.92, 0.24);
    decking(L, Lh, half, -4.4, -2.4, () => 0.66, 0.24, 0.05);
    decking(L, Lh, half, 3.3, 4.4, (u) => top(u) - 0.03, 0.22, 0.05);
    bulkhead(L, Lh, half, top, bot, -0.6, 0.29);
    bulkhead(L, Lh, half, top, bot, 3.3, top(U(3.3)) - 0.06);
  }
  awning(L, 1.35, 1.2, 3.9, 0.6, 0.55, 46, mirror);
  // the mast lowered along the boat, its heel on a crutch at the bow and its head over the cabin's crown, the sail
  // furled round it
  const mA = [0.25, 1.45, 4.15], mB = [0.25, 1.74, -3.2];
  const mAt = (z) => [0.25, mA[1] + ((mB[1] - mA[1]) * (z - mA[2])) / (mB[2] - mA[2]), z];
  L.push([...rod(mA, mB, 0.075, 0.05, mirror ? 5 : 14), 64, 20]);
  if (mirror) L.push([...rod(mAt(3.4), mAt(-0.35), 0.115, 0.1, 6), 86, 20]);
  else {
    const p = [], N = 40; for (let i = 0; i <= N; i++) p.push(mAt(3.4 - (3.75 * i) / N));
    L.push([bar(p, (t) => 0.112 + 0.018 * Math.abs(Math.sin(t * PI * 5.5)) - 0.05 * (t < 0.02 || t > 0.98 ? 1 : 0), 12, 0.4), M(), 86, 20]);
    for (let k = 0; k <= 11; k++) L.push([winding(mAt(3.4), mAt(-0.35), Math.max(0.01, k / 11 - 0.004), Math.min(0.99, k / 11 + 0.004), 0.117, 2, 0.007), M(), 88, 20]);
  }
  const cz = 3.85, cy = top(U(cz)) - 0.05;
  L.push([...rod([0.0, cy, cz], [0.42, mAt(cz)[1] - 0.02, cz], 0.025, 0.022, 8), 64, 20]);
  L.push([...rod([0.5, cy, cz], [0.08, mAt(cz)[1] - 0.02, cz], 0.025, 0.022, 8), 64, 20]);
  if (!mirror) L.push([winding([0.25, mAt(cz)[1] - 0.12, cz], [0.25, mAt(cz)[1] - 0.04, cz], 0, 1, 0.045, 5, 0.007), M(), 88, 20]);
  scull(L, [0.25, 0.98, -4.2], [0.25, 1.86, -2.65], [-0.494, -0.869], 1.95, 1.55, 0.23, 0.68, 27, mirror);
  // the bow lantern, as the boats' a little higher and further forward
  bowLantern(L, top(U(3.52)) - 0.05, 3.52, 2.18, 3.9, 4.56, mirror);
  if (lod === 1) {
    flatDeck(L, Lh, half, -0.6, 3.3, () => 0.02); flatDeck(L, Lh, half, -2.4, -0.6, () => 0.3);
    flatDeck(L, Lh, half, -4.4, -2.4, () => 0.66); flatDeck(L, Lh, half, 3.3, 4.4, (u) => top(u) - 0.03);
  }
  if (lod === 2) return mergeGeos(L, true);
  // straw fenders hung over both wales
  for (const z of [-1.6, 0.4, 2.4]) for (const sx of [-1, 1]) {
    const b = half(U(z)) + 0.08, y = top(U(z)) - 0.27;
    L.push([bar([[sx * b, y - 0.17, z], [sx * b, y - 0.13, z], [sx * b, y, z], [sx * b, y + 0.13, z], [sx * b, y + 0.17, z]], (t) => 0.045 + 0.028 * Math.sin(t * PI), 10, 0.6), M(), 87, 20]);
    L.push([bar([[sx * b, y + 0.15, z], [sx * (b - 0.03), y + 0.29, z], [sx * (b - 0.12), y + 0.31, z]], 0.008, 5), M(), 88, 20]);
  }
  coil(L, -0.45, 0.665, -3.3, 0.2, 5, 20, [[-0.6, 0.68, -3.0]]);
  // the gangplank, out from the stern deck to the top of the bank
  for (const [sx, bn] of [[1, 47], [-1, 48]]) {
    L.push([board(1.47, 0.05, 0.34, 0.008), M(sx * 1.625, 0.985, -2.95, 1, 1, 1, 0, 0, sx * 0.4), 61, bn]);
    for (let k = -2; k <= 2; k++) L.push([board(0.03, 0.018, 0.32), M(sx * 1.625 + k * 0.25 * Math.cos(0.4), 0.985 + 0.032 + sx * k * 0.25 * Math.sin(sx * 0.4), -2.95, 1, 1, 1, 0, 0, sx * 0.4), 61, bn]);
  }
  const jit = (k) => hash1(k * 7.31 + 0.5) - 0.5;
  // timber: 1.6 m logs in the bark, four rows narrowing up, three logs a unit
  const log = (x, y, r, bn, k) => {
    const zl = 2.36 + jit(k) * 0.12, lz = 1.6 + jit(k + 3) * 0.1, p = [];
    for (let i = 0; i <= 6; i++) p.push([x + jit(k + i * 5) * 0.016, y + jit(k + i * 7) * 0.012, zl - lz / 2 + (lz * i) / 6]);
    const g = bar(lod ? [p[0], p[6]] : p, (t) => r * (lod ? 0.94 : 1 + 0.05 * Math.sin(t * 7 + k)), lod ? 7 : 14, hash1(k));
    L.push([g, M(), 82, bn]);
    for (const s of [-1, 1]) L.push([new THREE.CircleGeometry(r * 0.99, lod ? 7 : 14), M(x, y, zl + s * (lz / 2 + 0.004), 1, 1, 1, 0, s > 0 ? 0 : PI, 0), 83, bn]);
  };
  const rows = [[6, 0.15], [5, 0.39], [4, 0.63], [3, 0.87]];
  const unitOf = [[0, 0, 0, 1, 1, 1], [2, 2, 2, 3, 3], [3, 4, 4, 4], [5, 5, 5]];
  rows.forEach(([n, y], ri) => {
    for (let i = 0; i < n; i++) log((i - (n - 1) / 2) * 0.28 + jit(ri * 9 + i) * 0.03, y + jit(ri * 9 + i + 50) * 0.015, 0.125 + jit(ri * 9 + i + 90) * 0.025, 50 + unitOf[ri][i], ri * 9 + i);
  });
  // brick and tile amidships: stacks of grey brick either side, roof tiles down the middle
  const units = [[-0.62, 0], [0.62, 0], [0, 0], [-0.62, 1], [0.62, 1], [0, 1]];
  units.forEach(([x, layer], k) => {
    for (const z of [-0.27, 0.27]) {
      const tile = x === 0;
      if (!lod) {
        // brick by brick, crossed course on course; or curved roof tiles stood on edge, two rows high
        const m = M(x + jit(k * 3 + z) * 0.03, 0.025 + layer * 0.3, z, 1, 1, 1, 0, jit(k * 5 + z) * 0.06, 0);
        let q = k * 100 + (z > 0 ? 50 : 0);
        if (!tile) for (let c = 0; c < 5; c++) for (let a = 0; a < 2; a++) for (let b = 0; b < 4; b++) {
          const j = jit(++q), P = c % 2 ? [(b - 1.5) * 0.128, (a - 0.5) * 0.232] : [(a - 0.5) * 0.256, (b - 1.5) * 0.115];
          L.push([board(c % 2 ? 0.112 : 0.24, 0.053, c % 2 ? 0.222 : 0.106, 0.004), m.clone().multiply(M(P[0] + j * 0.008, 0.03 + c * 0.058, P[1] + jit(q + 40) * 0.008, 1, 1, 1, 0, j * 0.05, 0)), 84, 60 + k]);
        } else for (let c = 0; c < 2; c++) for (let a = 0; a < 3; a++) for (let b = 0; b < 25; b++) {
          const j = jit(++q), g = sheet(9, 1, (u, v) => { const i = Math.round(u * 9) % 9, f = i < 5 ? i / 2 - 1 : 1 - (i - 5) / 1.5, th = i < 5 ? 0.006 : -0.006; return [f * 0.076, (v - 0.5) * 0.14, 0.03 * f * f + th, f * 0.076, (v - 0.5) * 0.14 + th, -1]; });
          L.push([g, m.clone().multiply(M((a - 1) * 0.16 + j * 0.006, 0.075 + c * 0.145, (b - 12) * 0.0178 - 0.01, 1, 1, 1, j * 0.12, jit(q + 9) * 0.06, 0)), 85, 60 + k]);
          for (const s of [-1, 1]) L.push([sheet(4, 1, (u, v) => { const f = u * 2 - 1; return [f * 0.076, s * 0.07, 0.03 * f * f + (v - 0.5) * 0.012, f * 0.076, v * 0.012, -1]; }, s < 0), m.clone().multiply(M((a - 1) * 0.16 + j * 0.006, 0.075 + c * 0.145, (b - 12) * 0.0178 - 0.01, 1, 1, 1, j * 0.12, jit(q + 9) * 0.06, 0)), 85, 60 + k]);
        }
        continue;
      }
      L.push([new THREE.BoxGeometry(tile ? 0.5 : 0.52, 0.29, tile ? 0.48 : 0.46), M(x + jit(k * 3 + z) * 0.03, 0.165 + layer * 0.3, z, 0.96, 0.96, 0.96, 0, jit(k * 5 + z) * 0.06, 0), tile ? 85 : 84, 60 + k]);
    }
  });
  // rice in sacks laid across the hold: six, then four, then two
  const sackAt = [[-0.68, 0.16, 0], [0, 0.17, 1], [0.68, 0.16, 2], [-0.36, 0.42, 3], [0.36, 0.42, 4], [0, 0.66, 5]];
  for (const [x, y, k] of sackAt) for (const z of [0.85, 1.31]) {
    const j = jit(k * 11 + z * 3);
    sack(L, x + j * 0.05, y, z + j * 0.04, 0.25, 0.15 + j * 0.02, 0.36, (x > 0 ? -PI / 2 : PI / 2) + j * 0.25, 66, 70 + k, hash1(k + z), j * 0.08, lod);
  }
  return mergeGeos(L, true);
}

// ------------------------------------------------------------------ near and far
export const BOAT_NEAR = 30;
// the detailed double of a boat mesh ({m, life, pose} as life.js makes them, drawn from its lighter geometry): each
// frame, after life.js has placed the boats and before they are uploaded, those within BOAT_NEAR of the eye are copied
// into it, and the light one folds the same ones away (BOAT_FOLD). The canal's mirror and the shadows keep to the light one
export function nearBoats(src, geo, mat) {
  const life = new THREE.InstancedBufferAttribute(new Float32Array(src.cap * 4), 4), pose = new THREE.InstancedBufferAttribute(new Float32Array(src.cap * 4), 4);
  life.setUsage(THREE.DynamicDrawUsage); pose.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aLife', life); geo.setAttribute('aPose', pose);
  const m = new THREE.InstancedMesh(geo, mat, src.cap);
  m.name = src.m.name + 'Near';
  m.count = 0; m.receiveShadow = true; m.frustumCulled = false;
  m.layers.set(LAYER_NOREFL);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const um = m.updateMatrixWorld;
  m.updateMatrixWorld = function (force) {
    const a = src.m.instanceMatrix.array, b = m.instanceMatrix.array, e = U.uViewPos.value;
    let k = 0;
    for (let i = 0; i < src.m.count; i++) {
      const o = i * 16;
      if ((a[o + 12] - e.x) ** 2 + (a[o + 13] - e.y) ** 2 + (a[o + 14] - e.z) ** 2 >= BOAT_NEAR * BOAT_NEAR) continue;
      for (let j = 0; j < 16; j++) b[k * 16 + j] = a[o + j];
      for (let j = 0; j < 4; j++) { life.array[k * 4 + j] = src.life.array[i * 4 + j]; pose.array[k * 4 + j] = src.pose.array[i * 4 + j]; }
      k++;
    }
    m.count = k;
    if (k) { m.instanceMatrix.needsUpdate = true; life.needsUpdate = true; pose.needsUpdate = true; }
    um.call(this, force);
  };
  return m;
}
