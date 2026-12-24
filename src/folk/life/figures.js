// Bodies of the simplest kind, and what people hold, push and sell from.
import * as THREE from 'three';
import { mergeGeos, M, rod } from '../boats/timber.js';
import { TAU } from './ground.js';
import { ringsY, loft } from './loft.js';

// A townsperson, 1.62 m, in the plain clothes of the water towns: a cotton jacket to the hips over wide trousers,
// cloth shoes; a skirt (作裙) for the women, a long gown for the old men; hats and loads by role. The head is 1/7.5 of
// the height, the shoulders narrow. Joints: hip 0.84, knee 0.45, shoulder 1.33 (x 0.19), elbow 1.06, neck 1.42.
// Parts: 0 jacket and sleeves, 1 skin, 2 hair, 3 straw hat, 4 trousers, 5 pole, 6 basket, 8 shoes,
// 9 skirt, 10 gown, 11 felt hat, 12 headscarf, 13 sash, 14 rope, 15 rod, 18 bun, 30 cane, 31 hairpin, 32 a girl's
// two buns. Bones: 0 body, 1/2 left thigh and shin, 3/4 right, 5/6 left upper arm and forearm, 7/8 right, 9 skirt,
// 10 pole, 11 jacket hem, 15 head, 16 still. The rings are close at the elbows and knees, which bend smoothly (the
// pose blends the joint over them). `detail` 0 is the far figure: the same parts on fewer sides and rings, no nose,
// ears, thumbs or hairpin.
export function personGeo(detail = 1) {
  const L = [];
  const D = detail > 0, V = detail < 0;
  const sg = (a, b) => (D ? a : V ? Math.max(3, Math.round(b * 0.6)) : b);
  // the far figure keeps a ring in two (the farthest one in three), and always the first and last
  const rg = (R) => (D ? R : R.filter((_, i) => i === 0 || i === R.length - 1 || i % (V ? 3 : 2) === 1));
  const vs = (n, m) => (V ? Math.max(m, Math.round(n * 0.6)) : n);
  const cyl = (rt, rb, h, seg = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, vs(seg, 4), 1, open);
  const sph = (r, w = 10, h = 8, t0 = 0, tl = Math.PI) => new THREE.SphereGeometry(r, vs(w, 4), vs(h, 3), 0, TAU, t0, tl);
  // the jacket: collar, narrow sloping shoulders, a little fuller at the chest, loose to the hem, which swings with
  // the legs below the waist
  L.push([ringsY(rg([[1.408, 0.054, 0.054, 0, -0.004], [1.39, 0.092, 0.072], [1.35, 0.138, 0.088], [1.3, 0.152, 0.097, 0, 0.008], [1.24, 0.155, 0.1, 0, 0.012], [1.16, 0.153, 0.099, 0, 0.01], [1.09, 0.148, 0.096, 0, 0.006], [0.96, 0.158, 0.106], [0.86, 0.166, 0.122], [0.8, 0.17, 0.13], [0.74, 0.174, 0.136]]), sg(16, 8)), M(), 0, (x, y) => (y > 0.9 ? 0 : 11)]);
  L.push([ringsY([[0.95, 0.162, 0.11], [0.91, 0.165, 0.114]], sg(16, 8)), M(), 13, 0]);
  for (const sx of [1, -1]) {
    const up = sx > 0 ? 5 : 7, fore = sx > 0 ? 6 : 8, th = sx > 0 ? 1 : 3, sh = sx > 0 ? 2 : 4;
    // a wide sleeve to below the wrist, the hand out of it, palm to the thigh
    L.push([ringsY(rg([[1.335, 0.02, 0.03, sx * 0.12], [1.312, 0.042, 0.046, sx * 0.145], [1.275, 0.05, 0.054, sx * 0.159], [1.23, 0.052, 0.055, sx * 0.167], [1.17, 0.052, 0.055, sx * 0.172], [1.1, 0.051, 0.054, sx * 0.175, 0.002], [1.06, 0.05, 0.053, sx * 0.176, 0.004], [1.02, 0.051, 0.054, sx * 0.177, 0.006], [0.93, 0.053, 0.056, sx * 0.18, 0.01], [0.83, 0.058, 0.062, sx * 0.184, 0.014]]), sg(10, 6)), M(), 0, (x, y) => (y > 1.1 ? up : fore)]);
    // the hand, a mitten with the thumb apart: palm to the thigh, the thumb forward
    L.push([ringsY(D ? [[0.86, 0.017, 0.026, sx * 0.185, 0.014], [0.815, 0.017, 0.042, sx * 0.187, 0.02], [0.77, 0.015, 0.044, sx * 0.187, 0.024], [0.735, 0.012, 0.038, sx * 0.186, 0.026], [0.712, 0.007, 0.022, sx * 0.185, 0.025]] : [[0.85, 0.016, 0.026, sx * 0.185, 0.014], [0.79, 0.016, 0.042, sx * 0.187, 0.02], [0.725, 0.011, 0.034, sx * 0.186, 0.024]], sg(8, 5), true), M(), 1, fore]);
    if (D) L.push([...rod([sx * 0.181, 0.812, 0.05], [sx * 0.177, 0.775, 0.066], 0.009, 0.0075, 5), 1, fore]);
    // an opera player's water sleeve (水袖), white silk falling from the cuff past the hand
    L.push([ringsY(rg([[0.86, 0.062, 0.066, sx * 0.184, 0.012], [0.74, 0.07, 0.07, sx * 0.186, 0.018], [0.6, 0.078, 0.07, sx * 0.188, 0.022], [0.46, 0.084, 0.068, sx * 0.19, 0.024], [0.34, 0.088, 0.064, sx * 0.19, 0.024]]), sg(8, 5)), M(), 37, fore]);
    // a trouser leg, wide and soft, and the cloth shoe
    L.push([ringsY(rg([[0.97, 0.072, 0.08, sx * 0.072], [0.82, 0.08, 0.086, sx * 0.084], [0.62, 0.077, 0.081, sx * 0.09, 0.004], [0.5, 0.07, 0.074, sx * 0.09, 0.002], [0.45, 0.067, 0.071, sx * 0.09], [0.4, 0.066, 0.07, sx * 0.09], [0.26, 0.068, 0.071, sx * 0.089, -0.004], [0.18, 0.07, 0.073, sx * 0.089, -0.004], [0.12, 0.072, 0.075, sx * 0.09], [0.085, 0.074, 0.077, sx * 0.09]]), sg(10, 6)), M(), 4, (x, y) => (y > 0.5 ? th : sh)]);
    L.push([loft(-0.065, 0.17, (u) => 0.042 * Math.min(1, Math.sqrt(u / 0.12)) * (1 - Math.pow(Math.max(0, u - 0.55) / 0.45, 2.2) * 0.62), (u) => 0.036 * (1 - Math.pow(Math.max(0, u - 0.35) / 0.65, 1.6) * 0.55), (u) => 0.036 - u * 0.006, sg(6, 4), sg(6, 4)), M(sx * 0.088, 0, 0.02), 8, sh]);
  }
  // neck, head (jaw narrowed below the eyes), nose, ears; the hair cap with its hairline, a bun for the women
  L.push([ringsY([[1.47, 0.042, 0.046, 0, -0.004], [1.43, 0.047, 0.051, 0, -0.008], [1.34, 0.053, 0.057, 0, -0.01]], sg(10, 6)), M(), 1, 15]);
  // the skull and what sits on it share one shape: narrower than deep, the jaw tapering forward to the chin
  // the face itself (`face`) is modelled a little: the brow standing over the eye sockets, the cheekbones, the chin
  const g2 = (x, y, sx, sy) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
  const skull = (g, tilt = 0, face = false) => {
    if (tilt) g.rotateX(tilt);
    const ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) {
      let x = ps.getX(i) * 0.8, y = ps.getY(i) * 1.06, z = ps.getZ(i) * 0.93;
      if (y < 0) { x *= 1 - 0.3 * (-y / 0.106); z += 0.012 * (-y / 0.106) * Math.max(0, z / 0.093); }
      if (face && z > 0) {
        const f = Math.min(1, z / 0.06), ax = Math.abs(x);
        z += f * (0.005 * g2(x, y - 0.028, 0.05, 0.012) - 0.007 * g2(ax - 0.033, y - 0.004, 0.017, 0.013) + 0.004 * g2(x, y + 0.083, 0.022, 0.014));
        const cb = 0.004 * f * g2(ax - 0.047, y + 0.018, 0.018, 0.016);
        z += cb; x += Math.sign(x) * cb;
      }
      ps.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  };
  L.push([skull(sph(0.1, sg(18, 8), sg(14, 6)), 0, D), M(0, 1.51, 0.006), 1, 15]);
  if (D) {
    L.push([sph(0.013, 6, 4), M(0, 1.498, 0.094, 0.8, 1.5, 1.0, -0.25, 0, 0), 1, 15]);
    for (const sx of [1, -1]) L.push([sph(0.022, 5, 4), M(sx * 0.08, 1.506, -0.002, 0.35, 1.0, 0.65), 1, 15]);
  }
  // the hair: a cap of the same shape a little larger, the hairline across the brow and down to the nape; the
  // women's low bun (髻) at the back of the head with a pin through it; a little girl's two buns
  L.push([skull(sph(0.107, sg(14, 8), sg(8, 5), 0, 1.68), -0.72), M(0, 1.51, 0.006), 2, 15]);
  L.push([sph(0.046, sg(10, 6), sg(7, 4)), M(0, 1.488, -0.108, 1.12, 0.78, 0.66), 18, 15]);
  if (D) L.push([...rod([-0.068, 1.497, -0.116], [0.072, 1.503, -0.11], 0.0032, 0.0028, 4), 31, 15]);
  for (const sx of [1, -1]) L.push([sph(0.03, sg(8, 5), sg(6, 4)), M(sx * 0.058, 1.598, -0.03), 32, 15]);
  // hats: the conical straw hat (斗笠), the black felt hat (乌毡帽) with its rolled brim, the headscarf (包头)
  L.push([new THREE.ConeGeometry(0.3, 0.14, sg(16, 10), 1, true), M(0, 1.69, 0), 3, 15]);
  L.push([cyl(0.035, 0.045, 0.03, 6), M(0, 1.765, 0), 3, 15]);
  L.push([cyl(0.1, 0.106, 0.05, sg(10, 7), true), M(0, 1.622, 0.0), 11, 15]);
  L.push([sph(0.1, sg(10, 7), 3, 0, Math.PI / 2), M(0, 1.646, 0, 1, 0.62, 1.04), 11, 15]);
  L.push([cyl(0.133, 0.108, 0.07, sg(12, 8), true), M(0, 1.59, 0, 1, 1, 1.06, 0.12, 0, 0), 11, 15]);
  // the gowned old man's skullcap (瓜皮帽): six panels fitted to the crown, down to the temples, a knot on top
  L.push([skull(sph(0.111, sg(14, 8), sg(6, 4), 0, 1.53), -0.35), M(0, 1.51, 0.006), 33, 15]);
  L.push([sph(0.013, 6, 4), M(0, 1.631, 0.006, 1, 0.8, 1), 33, 15]);
  L.push([skull(sph(0.113, sg(12, 8), sg(7, 5), 0, 1.75), -0.5), M(0, 1.512, 0.004), 12, 15]);
  L.push([sph(0.04, 6, 4), M(0, 1.47, -0.105, 1.2, 0.8, 1), 12, 15]);
  // the skirt (作裙) over the trousers; the long gown (长衫), wider at the hem than the hips
  L.push([ringsY(rg([[1.0, 0.158, 0.11], [0.92, 0.18, 0.136], [0.84, 0.19, 0.146], [0.76, 0.2, 0.156], [0.63, 0.212, 0.166], [0.5, 0.228, 0.178]]), sg(16, 8)), M(), 9, 9]);
  L.push([ringsY(rg([[1.0, 0.166, 0.112], [0.86, 0.186, 0.14], [0.73, 0.198, 0.15], [0.6, 0.212, 0.16], [0.47, 0.226, 0.17], [0.35, 0.24, 0.18], [0.23, 0.256, 0.19], [0.12, 0.272, 0.203], [0.08, 0.278, 0.207]]), sg(18, 9)), M(), 10, 9]);
  // a shoulder pole (扁担) along the right shoulder, a basket hung fore and aft on three cords
  L.push([...rod([-0.165, 1.372, -0.84], [-0.165, 1.372, 0.84], 0.022, 0.022, 5), 5, 10]);
  for (const z of [-0.74, 0.74]) {
    L.push([cyl(0.2, 0.15, 0.27, sg(10, 6)), M(-0.17, 0.56, z), 6, 10]);
    L.push([cyl(0.205, 0.205, 0.03, sg(10, 6), true), M(-0.17, 0.7, z), 14, 10]);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.4;
      L.push([...rod([-0.165, 1.362, z], [-0.17 + Math.cos(a) * 0.19, 0.7, z + Math.sin(a) * 0.19], 0.006, 0.006, 3), 14, 10]);
    }
  }
  // a basket on the bent left arm, a fishing rod in the right hand
  L.push([cyl(0.12, 0.095, 0.13, sg(10, 6)), M(0.24, 0.98, 0.04), 6, 6]);
  L.push([new THREE.TorusGeometry(0.1, 0.008, 3, 8, Math.PI), M(0.24, 1.04, 0.04, 1, 1.2, 1, 0, Math.PI / 2, 0), 6, 6]);
  L.push([...rod([-0.186, 0.79, 0.04], [-0.186, 3.2, 2.2], 0.016, 0.006, 4), 15, 8]);
  // the craftsmen's things: a cloth tool bag on a strap across the chest, a mallet (木槌) in the right hand, a timber
  // on the shoulder, a stack of tiles held in both hands
  L.push([new THREE.BoxGeometry(0.05, 0.17, 0.15), M(0.2, 0.86, -0.01, 1, 1, 1, 0, 0, -0.08), 19, 0]);
  L.push([...rod([-0.13, 1.365, 0.06], [0.0, 1.17, 0.112], 0.008, 0.008, 3), 19, 0]);
  L.push([...rod([0.0, 1.17, 0.112], [0.19, 0.94, 0.06], 0.008, 0.008, 3), 19, 0]);
  L.push([...rod([-0.161, 0.772, 0.07], [-0.161, 0.772, -0.3], 0.012, 0.0135, sg(7, 4)), 20, 8]);
  L.push([cyl(0.042, 0.044, 0.15, sg(12, 6)), M(-0.161, 0.772, -0.31), 20, 8]);
  L.push([cyl(0.065, 0.07, 2.8, 6), M(-0.14, 1.432, 0.3, 1, 1, 1, Math.PI / 2, 0, 0), 21, 10]);
  // grey roof tiles, each a shallow gutter, nested and none of them quite square to the next
  if (D) for (let k = 0; k < 6; k++) {
    const g = new THREE.BoxGeometry(0.262, 0.011, 0.205, 6, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.035 * (1 - (p.getX(i) / 0.131) ** 2));
    g.computeVertexNormals(); L.push([g, M(0.004 * Math.sin(k * 2.3), 0.692 + k * 0.0135, 0.06 + 0.007 * Math.sin(k * 4.1), 1, 1, 1, 0, 0.03 * Math.sin(k * 3.7), 0), 24, 8]);
  } else L.push([new THREE.BoxGeometry(0.27, 0.1, 0.21), M(0.0, 0.735, 0.06), 24, 8]);
  // the washer's wooden paddle (棒槌), gripped like the mallet: its flat blade comes down on the cloth
  L.push([...rod([-0.186, 0.75, 0.04], [-0.186, 0.75, -0.11], 0.016, 0.014, 5), 25, 8]);
  L.push([new THREE.BoxGeometry(0.075, 0.024, 0.3), M(-0.186, 0.75, -0.26), 25, 8]);
  // a pedlar's wares on the pole: greens heaped in the baskets (26), tofu on trays (27), the sweet-seller's two
  // lidded boxes in place of baskets (28)
  for (const z of [-0.74, 0.74]) {
    L.push([new THREE.SphereGeometry(0.19, sg(8, 6), 3, 0, TAU, 0, Math.PI / 2), M(-0.17, 0.69, z, 1, 0.8, 1), 26, 10]);
    L.push([new THREE.BoxGeometry(0.42, 0.035, 0.42), M(-0.17, 0.718, z), 27, 10]);
    L.push([new THREE.BoxGeometry(0.33, 0.085, 0.33), M(-0.17, 0.778, z), 27, 10]);
    L.push([new THREE.BoxGeometry(0.36, 0.42, 0.32), M(-0.17, 0.62, z), 28, 10]);
    L.push([new THREE.BoxGeometry(0.39, 0.035, 0.35), M(-0.17, 0.845, z), 28, 10]);
  }
  // the old folk's walking stick, in the right hand; the pose plants its foot on the ground
  L.push([...rod([-0.186, 0.8, 0.03], [-0.186, 0.0, 0.03], 0.011, 0.009, sg(6, 4)), 30, 8]);
  if (D) L.push([sph(0.017, 6, 4), M(-0.186, 0.805, 0.03, 1, 0.8, 1.3), 30, 8]);
  // a hand lantern after dark (bone 12, placed from the right hand's chain): a bamboo stick held out in front, a
  // paper lantern (34) hung from its tip on a cord, between dark caps (36)
  L.push([...rod([-0.186, 0.776, -0.06], [-0.186, 0.79, 0.12], 0.0085, 0.0075, sg(6, 3)), 35, 12]);
  L.push([...rod([-0.186, 0.79, 0.12], [-0.186, 0.808, 0.29], 0.0075, 0.005, sg(6, 3)), 35, 12]);
  L.push([...rod([-0.186, 0.806, 0.286], [-0.186, 0.72, 0.29], 0.0022, 0.0022, 3), 35, 12]);
  // the paper, drawn in between ten hoops of split bamboo (seen close to): out at each, hollow from one to the next
  L.push([ringsY(Array.from({ length: D ? 21 : V ? 5 : 7 }, (_, i, k = D ? 20 : V ? 4 : 6) => {
    const v = (i / k) * 2 - 1, r = 0.05 + 0.056 * (1 - Math.abs(v) ** 2.6) ** 0.62 - (D && i % 2 ? 0.0042 : 0); return [0.59 + v * 0.118, r, r, -0.186, 0.29];
  }), sg(16, 8)), M(), 34, 12]);
  // its caps, and a tassel under it
  L.push([cyl(0.05, 0.054, 0.016, sg(14, 6)), M(-0.186, 0.714, 0.29), 36, 12]);
  L.push([cyl(0.054, 0.05, 0.016, sg(14, 6)), M(-0.186, 0.466, 0.29), 36, 12]);
  if (!V) L.push([ringsY([[0.459, 0.0025, 0.0025, -0.186, 0.29], [0.438, 0.003, 0.003, -0.186, 0.29], [0.434, 0.0085, 0.0085, -0.186, 0.29], [0.424, 0.007, 0.007, -0.186, 0.29], [0.355, 0.0135, 0.0135, -0.186, 0.29]], sg(7, 4)), M(), 36, 12]);
  // the dragon boat crews' things. Laid out in a rod space the shader carries between the two fists (origin at the
  // first hand, -y toward the second): the paddle (bone 17: shaft and T grip 38, blade 39), the steering sweep (18:
  // 42, 43), the flag (19: pole 44, cloth 45). The drum stands before the drummer (16, still: body 40, heads 41); his
  // sticks in the fists (47, pointing down and back from the hand, so they come down onto the head as he strikes);
  // the crews' headband (46)
  L.push([...rod([0, 0.06, 0], [0, D ? -0.8 : -0.86, 0], 0.017, 0.015, sg(8, 5)), 38, 17]);
  if (D) {
    L.push([...rod([-0.056, 0.066, 0], [0.056, 0.066, 0], 0.0155, 0.0155, 8), 38, 17]);
    // the blade shaved from one plank with the shaft: sloping shoulders, thick down the middle, thin at the edge
    const w = (y) => (0.015 + 0.077 * THREE.MathUtils.smoothstep(-y, 0.79, 0.93)) * Math.sqrt(Math.max(0.12, 1 - Math.max(0, (-y - 1.19) / 0.064) ** 2)), P = [], ix = [], Ys = [0.785, 0.815, 0.85, 0.89, 0.94, 1.18, 1.22, 1.245];
    for (const f of [1, -1]) { const b = P.length / 3; Ys.forEach((y, j) => { for (let i = 0; i <= 4; i++) { const x = i / 2 - 1; P.push(x * w(-y), -y, f * (0.0025 + [0.0155, 0.0155, 0.0125, 0.009, 0.007, 0.006, 0.005, 0.003][j] * (1 - x * x))); if (j && i) { const q = b + j * 5 + i; ix.push(...(f > 0 ? [q, q - 5, q - 6, q, q - 6, q - 1] : [q, q - 6, q - 5, q, q - 1, q - 6])); } } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); L.push([g, M(0, 0, 0), 39, 17]);
  } else {
    L.push([new THREE.BoxGeometry(0.11, 0.03, 0.035), M(0, 0.065, 0), 38, 17]);
    L.push([new THREE.BoxGeometry(0.18, 0.4, 0.014), M(0, -1.05, 0), 39, 17]);
  }
  L.push([...rod([0, 0.35, 0], [0, -3.2, 0], 0.03, 0.026, 5), 42, 18]);
  L.push([new THREE.BoxGeometry(0.035, 0.75, 0.24), M(0, -3.55, 0), 43, 18]);
  L.push([...rod([0, 0.45, 0], [0, -2.3, 0], 0.02, 0.016, 5), 44, 19]);
  L.push([new THREE.BoxGeometry(0.95, 0.75, 0.01, D ? 12 : 4, D ? 5 : 1, 1), M(0.5, -1.85, 0), 45, 19]);
  // 堂鼓: staves bellied out between two hides, each hide drawn over the rim and nailed down, on a four-legged frame
  L.push([ringsY([0.335, 0.37, 0.42, 0.475, 0.53, 0.58, 0.615].map((y) => { const w = 0.212 + 0.038 * (1 - ((y - 0.475) / 0.14) ** 2); return [y, w, w, 0, 0.78]; }), sg(28, 8)), M(), 40, 16]);
  for (const [y, a, b] of [[0.62, 0.21, 0.217], [0.33, 0.217, 0.21]]) L.push([cyl(a, b, 0.018, sg(28, 8)), M(0, y, 0.78), 41, 16]);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, cx = Math.cos(a), cz = Math.sin(a), b = a + Math.PI / 2;
    L.push([...rod([cx * 0.235, 0.0, 0.78 + cz * 0.235], [cx * 0.2, 0.33, 0.78 + cz * 0.2], 0.017, 0.015, sg(8, 4)), 40, 16]);
    if (D) for (const y of [0.09, 0.27]) L.push([...rod([cx * 0.222, y, 0.78 + cz * 0.222], [Math.cos(b) * 0.222, y, 0.78 + Math.sin(b) * 0.222], 0.011, 0.011, 6), 40, 16]);
  }
  for (const sx of [1, -1]) L.push([...rod([sx * 0.186, 0.775, 0.03], [sx * 0.186, 0.775 - 0.38 * 0.54, 0.03 - 0.38 * 0.84], 0.011, 0.009, 4), 47, sx > 0 ? 6 : 8]);
  L.push([cyl(0.112, 0.112, 0.034, sg(14, 8), true), M(0, 1.548, 0.006, 0.82, 1, 0.95), 46, 15]);
  if (D) for (const sx of [1, -1]) L.push([new THREE.BoxGeometry(0.03, 0.14, 0.008), M(sx * 0.02, 1.49, -0.112, 1, 1, 1, 0.3, 0, sx * 0.25), 46, 15]);
  // what somebody coming home has on their back: a quilt and clothes tied up in a cloth (包袱, 48), its two ends knotted
  // across the chest (49)
  L.push([sph(0.5, sg(12, 7), sg(9, 5)), M(0.0, 1.13, -0.2, 0.42, 0.4, 0.27), 48, 0]);
  L.push([sph(0.5, sg(7, 5), sg(5, 4)), M(0.03, 1.33, -0.2, 0.13, 0.1, 0.1), 48, 0]);
  L.push([...rod([-0.12, 1.35, -0.11], [-0.115, 1.35, 0.075], 0.02, 0.02, sg(5, 3)), 49, 0]);
  L.push([...rod([-0.115, 1.35, 0.075], [0.03, 1.16, 0.118], 0.02, 0.022, sg(5, 3)), 49, 0]);
  L.push([...rod([0.03, 1.16, 0.118], [0.17, 1.02, 0.03], 0.022, 0.02, sg(5, 3)), 49, 0]);
  return mergeGeos(L);
}
// only what a townsperson holds, for the bodies of people.js: which 1, the pole, baskets, rod, stick and what is on
// the back; 2, the hand lantern; 3, the dragon boats' paddles, sweeps, flags, drums and sticks
export function heldGeo(detail, which) {
  const g = personGeo(detail), P = g.attributes.aPart.array, B = g.attributes.aBone.array, I = g.index.array, ix = [];
  const load = which === 3 ? [38, 39, 40, 41, 42, 43, 44, 45, 47] : [5, 6, 14, 15, 20, 21, 24, 25, 26, 27, 28, 30, 48, 49];
  for (let i = 0; i < I.length; i += 3) if (which === 2 ? B[I[i]] === 12 : B[I[i]] !== 12 && load.includes(P[I[i]])) ix.push(I[i], I[i + 1], I[i + 2]);
  // the points nobody uses are left out
  const used = [...new Set(ix)].sort((a, b) => a - b), at = new Map(used.map((v, i) => [v, i])), out = new THREE.BufferGeometry();
  for (const k in g.attributes) {
    const a = g.attributes[k], n = a.itemSize, q = new a.array.constructor(used.length * n);
    used.forEach((v, i) => { for (let c = 0; c < n; c++) q[i * n + c] = a.array[v * n + c]; });
    out.setAttribute(k, new THREE.BufferAttribute(q, n, a.normalized));
  }
  out.setIndex(ix.map((v) => at.get(v)));
  return out;
}


// the crew's props: one unit bamboo pole (y 0..1, radius 1), scaled per instance into poles, rungs, timbers and baskets
export function propGeo() {
  return mergeGeos([[new THREE.CylinderGeometry(1, 1, 1, 7, 1), M(0, 0.5, 0), 22, 16]]);
}

// A night-market stall (夜市摊) in a bay of the covered corridor, against its canal-side posts: a trestle table, a
// bamboo pole with the vendor's lamp and a cloth sign (幌子), and the goods of one of four trades (aPose.x, bones
// 40-43): 0 wonton, a clay stove with its pot, bowls and a tub; 1 steamed buns in bamboo steamers on a stove; 2 fruit
// heaped in round baskets; 3 a lantern seller's rack. Origin on the lane, +z toward the lane, x along it.
// Parts: 50 table wood, 51 the sign, 52 clay, 53 iron, 54 glaze and buns, 55 the stove's fire, 56 bamboo, 57 goods,
// 64 the pole, 73/74 lanterns.
export function stallGeo() {
  const L = [];
  const box = (w, h, d, x, y, z, part, bone = 20, rx = 0, ry = 0, rz = 0) => L.push([new THREE.BoxGeometry(w, h, d), M(x, y, z, 1, 1, 1, rx, ry, rz), part, bone]);
  const cyl = (r0, r1, h, x, y, z, part, bone = 20, seg = 12) => L.push([new THREE.CylinderGeometry(r0, r1, h, seg), M(x, y, z), part, bone]);
  const ball = (r, x, y, z, part, bone, sy = 1) => L.push([new THREE.SphereGeometry(r, 8, 6), M(x, y, z, 1, sy, 1), part, bone]);
  const lantern = (x, y, z, k, bone) => {
    L.push([new THREE.SphereGeometry(0.5, 12, 8), M(x, y, z, 0.56 * k, 0.72 * k, 0.56 * k), 73, bone]);
    cyl(0.15 * k, 0.17 * k, 0.05 * k, x, y + 0.35 * k, z, 74, bone, 8);
    cyl(0.17 * k, 0.15 * k, 0.05 * k, x, y - 0.35 * k, z, 74, bone, 8);
    cyl(0.022 * k, 0.022 * k, 0.36 * k, x, y - 0.55 * k, z, 73, bone, 4);
  };
  const T = 0.825;
  box(1.46, 0.05, 0.64, 0, 0.8, 0, 50);
  box(1.46, 0.16, 0.025, 0, 0.69, 0.31, 50);
  for (const x of [-0.66, 0.66]) for (const z of [-0.27, 0.27]) box(0.05, 0.78, 0.05, x, 0.39, z, 50);
  box(1.36, 0.03, 0.5, 0, 0.22, 0, 50);
  // the pole lashed to the back corner, its crook over the goods, the lamp hung from it; the sign from a second arm
  L.push([...rod([0.7, 0.0, -0.3], [0.7, 2.12, -0.3], 0.022, 0.026, 6), 64, 20]);
  L.push([...rod([0.7, 2.04, -0.3], [0.38, 2.1, -0.12], 0.014, 0.014, 5), 64, 20]);
  L.push([...rod([0.38, 2.1, -0.12], [0.38, 1.9, -0.12], 0.004, 0.004, 3), 74, 20]);
  lantern(0.38, 1.66, -0.12, 0.5, 20);
  L.push([...rod([0.7, 1.82, -0.3], [0.7, 1.82, 0.3], 0.012, 0.012, 5), 64, 20]);
  box(0.016, 0.86, 0.4, 0.7, 1.37, 0.08, 51);
  // 0: wonton
  cyl(0.19, 0.22, 0.3, -0.38, T + 0.15, 0, 52, 40);
  box(0.13, 0.09, 0.02, -0.38, T + 0.09, 0.205, 55, 40);
  cyl(0.24, 0.17, 0.15, -0.38, T + 0.36, 0, 53, 40);
  cyl(0.22, 0.22, 0.01, -0.38, T + 0.42, 0, 54, 40);
  for (let i = 0; i < 5; i++) cyl(0.075, 0.05, 0.05, 0.12, T + 0.025 + i * 0.034, 0.12, 54, 40, 10);
  for (const [x, z] of [[0.42, 0.16], [0.24, -0.1]]) { cyl(0.075, 0.05, 0.05, x, T + 0.025, z, 54, 40, 10); L.push([...rod([x, T + 0.05, z], [x + 0.08, T + 0.09, z + 0.05], 0.007, 0.007, 3), 54, 40]); }
  cyl(0.13, 0.12, 0.15, 0.45, T + 0.075, -0.16, 50, 40);
  L.push([...rod([-0.38, T + 0.4, 0.05], [-0.16, T + 0.62, 0.16], 0.01, 0.01, 4), 50, 40]);
  // 1: steamed buns
  cyl(0.19, 0.22, 0.3, -0.3, T + 0.15, 0, 52, 41);
  box(0.13, 0.09, 0.02, -0.3, T + 0.09, 0.205, 55, 41);
  for (let i = 0; i < 3; i++) cyl(0.235, 0.235, 0.1, -0.3, T + 0.35 + i * 0.105, 0, 56, 41, 14);
  ball(0.235, -0.3, T + 0.61, 0, 56, 41, 0.3);
  box(0.6, 0.03, 0.42, 0.33, T + 0.015, 0.02, 50, 41);
  for (let i = 0; i < 8; i++) ball(0.055, 0.12 + (i % 4) * 0.14, T + 0.055, -0.09 + Math.floor(i / 4) * 0.2, 54, 41, 0.72);
  // 2: fruit
  for (const x of [-0.46, 0.0, 0.46]) {
    cyl(0.21, 0.17, 0.09, x, T + 0.045, 0.02, 56, 42, 14);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i < 6 ? 0.12 : 0.04; ball(0.055, x + Math.cos(a) * r, T + 0.1 + (i < 6 ? 0 : 0.06), 0.02 + Math.sin(a) * r, 57, 42); }
  }
  L.push([...rod([-0.75, 0.0, 0.4], [-0.62, 1.7, 0.18], 0.025, 0.025, 6), 64, 42]);
  // 3: a rack of small lanterns (the toys on the table, and what stands under every table, are in wares.js)
  for (const x of [-0.62, 0.62]) L.push([...rod([x, T, -0.24], [x, T + 0.95, -0.24], 0.015, 0.015, 5), 64, 43]);
  L.push([...rod([-0.66, T + 0.93, -0.24], [0.66, T + 0.93, -0.24], 0.012, 0.012, 5), 64, 43]);
  for (let i = 0; i < 5; i++) { const x = -0.48 + i * 0.24; L.push([...rod([x, T + 0.93, -0.24], [x, T + 0.82, -0.24], 0.003, 0.003, 3), 74, 43]); lantern(x, T + 0.7, -0.24, 0.26, 43); }
  return mergeGeos(L, true);
}
