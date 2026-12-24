// 龙舟: the dragon boats for 端午, a long narrow hull painted in scales with a carved head on its neck at the bow and a
// curled tail at the stern, crewed by life's crewRig, and the spray their blades throw at each catch.
// Boat space as life's crew expects: origin on the waterline at the hull's middle, +z the bow, floor at 0.05.
import * as THREE from 'three';
import { patch } from '../engine/patch.js';
import { merged } from './festival-kit.js';
import { FLAG_GLYPH } from '../folk/life/surface.js';

export const DB_LEN = 11.5;
const DB_BEAM = 1.1;

// characters for cloth, white on black, one square cell each in a row: drawn in the page's serif (as the town's signs
// are) and again once its glyphs have loaded
export function glyphTexture(text, cell = 128) {
  const ch = [...text], cv = document.createElement('canvas');
  cv.width = cell * ch.length; cv.height = cell;
  const ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  const fam = '"Noto Serif SC Variable", "Songti SC", "STSong", serif';
  const draw = () => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(cell * 0.8)}px ${fam}`;
    ch.forEach((c, i) => ctx.fillText(c, cell * (i + 0.5), cell * 0.54));
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.load(`900 ${Math.round(cell * 0.8)}px ${fam}`, text).then(draw).catch(() => {});
  return tex;
}
const DROP_N = 520;

// the shell lofted along the boat: a full U section, fine at the ends, the sheer rising toward bow and stern
const NS = 48;
const hullAt = (z) => {
  const e = Math.min(1, Math.abs((2 * z) / DB_LEN));
  return {
    w: Math.max(0.05, (DB_BEAM / 2) * Math.sqrt(Math.max(0, 1 - Math.pow(e, 3)))),
    d: 0.22 * Math.sqrt(Math.max(0, 1 - Math.pow(e, 4))) + 0.02,
    g: 0.3 + 0.14 * Math.pow(e, 4),
  };
};
function hullGeometry() {
  const NC = 14, L = DB_LEN;
  const P = [], I = [];
  for (let k = 0; k <= NS; k++) {
    const z = (k / NS - 0.5) * L, { w, d, g } = hullAt(z);
    for (let i = 0; i <= NC; i++) {
      const f = (Math.PI * i) / NC;
      P.push(w * Math.cos(f), g - (g + d) * Math.pow(Math.sin(f), 0.5), z);
    }
  }
  for (let k = 0; k < NS; k++) for (let i = 0; i < NC; i++) {
    const a = k * (NC + 1) + i, b = a + NC + 1;
    I.push(a, b, a + 1, b, b + 1, a + 1);
  }
  // stem and stern closed, each by a face of its own
  for (const k of [0, NS]) {
    const o = P.length / 3, z = (k / NS - 0.5) * L;
    P.push(0, hullAt(z).g, z);
    for (let i = 0; i <= NC; i++) P.push(...P.slice((k * (NC + 1) + i) * 3, (k * (NC + 1) + i) * 3 + 3));
    for (let i = 0; i < NC; i++) k ? I.push(o, o + 2 + i, o + 1 + i) : I.push(o, o + 1 + i, o + 2 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// a board laid level across the boat from z0 to z1, its top at y, cut to the inside of the shell all along
function board(y, z0, z1, th = 0.03) {
  const n = Math.max(1, Math.ceil((z1 - z0) / 0.12)), P = [], I = [];
  const half = (z) => {
    // by the shell's own flat facets, which cut inside its curve where the ends draw in
    const u = (z / DB_LEN + 0.5) * NS, k = Math.min(NS - 1, Math.floor(u)), at = (i) => {
      const { w, d, g } = hullAt((i / NS - 0.5) * DB_LEN), s = Math.min(1, Math.pow(Math.max(0, (g - (y - th)) / (g + d)), 2));
      return w * Math.sqrt(1 - s * s);
    };
    return Math.max(0.02, (at(k) + (at(k + 1) - at(k)) * (u - k)) * 0.96 - 0.012);
  };
  const quad = (...q) => { const o = P.length / 3; for (const v of q) P.push(...v); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let k = 0; k < n; k++) {
    const a = z0 + ((z1 - z0) * k) / n, b = z0 + ((z1 - z0) * (k + 1)) / n, wa = half(a), wb = half(b), l = y - th;
    quad([-wa, y, a], [-wb, y, b], [wb, y, b], [wa, y, a]);
    quad([-wa, l, a], [wa, l, a], [wb, l, b], [-wb, l, b]);
    for (const s of [1, -1]) {
      if (s > 0) quad([wa, l, a], [wa, y, a], [wb, y, b], [wb, l, b]); else quad([-wa, l, a], [-wb, l, b], [-wb, y, b], [-wa, y, a]);
    }
    if (k === 0) quad([-wa, l, a], [-wa, y, a], [wa, y, a], [wa, l, a]);
    if (k === n - 1) quad([-wb, l, b], [wb, l, b], [wb, y, b], [-wb, y, b]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// a tube along a smooth path through pts, its radius running r0 to r1 (or rf(t)), flattened across its bend by flat
function sweep(pts, r0, r1, flat = 1, n = 16, sides = 7, rf = null) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const g = new THREE.TubeGeometry(curve, n, 1, sides, false);
  const fr = curve.computeFrenetFrames(n, false), p = g.attributes.position, c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = rf ? rf(t) : r0 + (r1 - r0) * t;
    curve.getPointAt(t, c);
    for (let k = 0; k <= sides; k++) {
      const v = i * (sides + 1) + k;
      d.set(p.getX(v), p.getY(v), p.getZ(v)).sub(c);
      const dn = d.dot(fr.normals[i]), db = d.dot(fr.binormals[i]);
      d.copy(fr.normals[i]).multiplyScalar(dn * flat * r).addScaledVector(fr.binormals[i], db * r).add(c);
      p.setXYZ(v, d.x, d.y, d.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

// a carved flat piece (mane tuft, brow, fin): the shape extruded with a rounded bevel, its faces and its edges apart so
// the edges can take the gilt
function carved(shape, depth, partFace, partEdge, m) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.6, bevelSize: depth * 0.5, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  const out = [];
  for (const gr of g.groups) {
    const sub = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) sub.setAttribute(k, new THREE.Float32BufferAttribute(g.attributes[k].array.slice(gr.start * 3, (gr.start + gr.count) * 3), 3));
    out.push([sub, gr.materialIndex === 0 ? partFace : partEdge, m]);
  }
  return out;
}
// a flame: from a base w wide at the origin out along +x to a tip len away, bowed by bend and its tip curled up
function flame(len, w, bend = 0.2, curl = 0.25) {
  const s = new THREE.Shape();
  s.moveTo(0, -w / 2);
  s.bezierCurveTo(len * 0.35, -w * 0.55 + bend * len * 0.3, len * 0.7, bend * len * 0.5, len, bend * len + curl * len * 0.5);
  s.bezierCurveTo(len * 0.8, bend * len * 0.6 + w * 0.2, len * 0.4, w * 0.5 + bend * len * 0.25, 0, w / 2);
  s.closePath();
  return s;
}
const ME = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// a lofted solid along x through stations [x, half width, top, bottom], each section a rounded box (superellipse);
// the upper half one part and the lower half another (the mouth's red inside the jaws)
function loft(st, partTop, partBottom, m, ex = 2.6, sides = 20) {
  const half = (top) => {
    const P = [], I = [];
    for (const [x, hw, yt, yb] of st) {
      const yc = (yt + yb) / 2, hh = (yt - yb) / 2;
      for (let k = 0; k <= sides / 2; k++) {
        const a = (Math.PI * 2 * k) / sides + (top ? 0 : Math.PI);
        const ca = Math.cos(a), sa = Math.sin(a);
        P.push(x, yc + hh * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / ex), hw * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / ex));
      }
    }
    const w = sides / 2 + 1;
    for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < w - 1; k++) {
      const a = i * w + k, b = a + w;
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return [g, top ? partTop : partBottom, m];
  };
  return [half(true), half(false)];
}

// the carved head of a dragon boat, local x forward from the back of the skull, y up: 3 lacquered head, 4 mouth,
// 5 eye, 6 pupil and nostrils, 7 antler, 8 whisker, 9 mane, brows and beard, 12 teeth, 13 tongue, 14 gilt, 15 fins
function boatHead() {
  const L = [];
  // the upper head: the skull broad under its brows, the long snout, the nose swelling up at the front
  L.push(...loft([[-0.32, 0.15, 0.17, -0.14], [-0.18, 0.2, 0.25, -0.12], [0.02, 0.21, 0.28, -0.08], [0.18, 0.18, 0.24, -0.04], [0.34, 0.14, 0.15, -0.01],
    [0.5, 0.12, 0.12, 0.0], [0.62, 0.135, 0.17, 0.01], [0.72, 0.13, 0.21, 0.03], [0.79, 0.1, 0.19, 0.06], [0.83, 0.03, 0.14, 0.09]], 3, 4));
  // the lower jaw hinged under the eyes and thrown open, its chin turned up
  const jaw = ME(0.02, -0.07, 0, 0, 0, -0.5);
  L.push(...loft([[0.0, 0.16, 0.0, -0.1], [0.2, 0.14, 0.01, -0.08], [0.42, 0.11, 0.02, -0.06], [0.58, 0.1, 0.05, -0.05], [0.66, 0.08, 0.09, -0.03], [0.7, 0.03, 0.08, 0.0]], 4, 3, jaw));
  // the tongue lolling out over the jaw and curling up at its tip
  L.push([sweep([[0.12, -0.12, 0], [0.35, -0.22, 0], [0.62, -0.38, 0], [0.82, -0.36, 0], [0.9, -0.24, 0], [0.86, -0.16, 0]], 0.05, 0.022, 0.4, 20, 8), 13]);
  // teeth along both jaws, fangs at the front
  const toothU = (x, z, l, r) => [new THREE.ConeGeometry(r, l, 5), 12, ME(x, -0.015 - l / 2, z, 0, 0, Math.PI)];
  for (const sg of [1, -1]) {
    for (let k = 0; k < 6; k++) L.push(toothU(0.24 + k * 0.08, sg * (0.13 - k * 0.006), 0.05, 0.016));
    L.push(toothU(0.7, sg * 0.1, 0.11, 0.024));
    for (let k = 0; k < 5; k++) L.push([new THREE.ConeGeometry(0.015, 0.045, 5), 12, jaw.clone().multiply(ME(0.2 + k * 0.08, 0.03, sg * (0.12 - k * 0.008)))]);
    L.push([new THREE.ConeGeometry(0.022, 0.1, 5), 12, jaw.clone().multiply(ME(0.62, 0.1, sg * 0.075))]);
  }
  for (const sg of [1, -1]) {
    // the nose: flared wings with dark nostrils, a gilt ridge running back up between the eyes
    L.push([new THREE.SphereGeometry(1, 12, 8), 14, ME(0.77, 0.15, sg * 0.065, 0, 0, 0.5, 0.06, 0.045, 0.05)]);
    L.push([new THREE.SphereGeometry(1, 8, 6), 6, ME(0.825, 0.125, sg * 0.05, 0, 0, 0.5, 0.012, 0.02, 0.016)]);
    // the eye deep under its brow: a gold-rimmed ball, the pupil black and wet, a heavy lid over its top
    L.push([new THREE.SphereGeometry(1, 14, 10), 5, ME(0.22, 0.2, sg * 0.15, 0, 0, 0, 0.07, 0.07, 0.07)]);
    L.push([new THREE.SphereGeometry(1, 10, 8), 6, ME(0.24, 0.2, sg * 0.19, 0, 0, 0, 0.042, 0.042, 0.042)]);
    L.push([new THREE.TorusGeometry(0.068, 0.013, 6, 18), 14, ME(0.232, 0.2, sg * 0.174, 0, sg > 0 ? 0.46 : Math.PI - 0.46, 0)]);
    L.push([sweep([[0.08, 0.26, sg * 0.17], [0.2, 0.3, sg * 0.21], [0.33, 0.25, sg * 0.18]], 0.035, 0.022, 0.6, 8, 6), 3]);
    // the brow: a flame of carved hair over each eye, scowling down to the nose and flaring back
    L.push(...carved(flame(0.42, 0.09, 0.12, 0.4), 0.025, 9, 14, ME(0.36, 0.29, sg * 0.17, 0, Math.PI + sg * 0.25, 0.3)));
    // antlers swept back, each with two tines
    L.push([sweep([[-0.1, 0.24, sg * 0.1], [-0.25, 0.42, sg * 0.15], [-0.42, 0.62, sg * 0.2], [-0.62, 0.74, sg * 0.24]], 0.04, 0.012, 1, 12, 6), 7]);
    L.push([sweep([[-0.28, 0.46, sg * 0.16], [-0.24, 0.6, sg * 0.19], [-0.16, 0.7, sg * 0.2]], 0.022, 0.008, 1, 6, 5), 7]);
    L.push([sweep([[-0.46, 0.65, sg * 0.21], [-0.44, 0.8, sg * 0.24], [-0.36, 0.9, sg * 0.25]], 0.018, 0.006, 1, 6, 5), 7]);
    // whiskers from the upper lip, out, back and curling
    L.push([sweep([[0.72, 0.1, sg * 0.11], [0.66, 0.0, sg * 0.22], [0.54, -0.08, sg * 0.3], [0.4, -0.04, sg * 0.36], [0.34, 0.06, sg * 0.36], [0.38, 0.13, sg * 0.32], [0.45, 0.1, sg * 0.3]], 0.013, 0.005, 1, 24, 5), 8]);
    // the mane: flames of carved hair streaming back from the cheeks and the jaw
    for (let k = 0; k < 5; k++) {
      const y = 0.2 - k * 0.075, len = 0.5 + 0.1 * Math.sin(k * 1.7), ang = 0.35 - k * 0.22;
      L.push(...carved(flame(len, 0.11, 0.15, 0.35), 0.03, 9, 14, ME(-0.05 + k * 0.01, y, sg * (0.19 - k * 0.012), 0, Math.PI + sg * 0.3, ang)));
    }
    // the fins behind the eyes, a fan in the second colour
    L.push(...carved(flame(0.32, 0.16, 0.35, 0.3), 0.022, 15, 14, ME(0.0, 0.24, sg * 0.18, 0, Math.PI + sg * 0.6, 0.55)));
  }
  // the crest down the back of the head and the beard under the chin
  for (let k = 0; k < 4; k++) L.push(...carved(flame(0.36 - k * 0.04, 0.1, 0.25, 0.4), 0.03, 9, 14, ME(-0.1 - k * 0.12, 0.26 - k * 0.04, 0, 0, Math.PI, 0.5 + k * 0.08)));
  for (let k = 0; k < 3; k++) L.push(...carved(flame(0.34, 0.09, -0.2, -0.3), 0.025, 9, 14, jaw.clone().multiply(ME(0.45 - k * 0.12, -0.08, (k - 1) * 0.05, 0, Math.PI, -0.9 - k * 0.1))));
  return L;
}

// parts: 0 hull, 2 wood (floor, thwarts, decks), 3 the neck and tail in the head's lacquer, the head's parts, 10 the
// tail's fins
function boatGeometry() {
  const L = DB_LEN;
  const head = ME(0, 1.0, L / 2 + 0.2, 0, -Math.PI / 2, 0.06);
  const tail = (t) => [0, 0.3 + 1.45 * Math.pow(t, 1.3), -L / 2 + 0.25 - 0.55 * Math.sin(t * 2.2) + 0.2 * t];
  const list = [
    [hullGeometry(), 0],
    [board(0.06, -L / 2 + 1.1, L / 2 - 1.1, 0.02), 2],
    ...Array.from({ length: 9 }, (_, k) => [board(0.4, L / 2 - 2.71 - k * 0.89, L / 2 - 2.49 - k * 0.89), 2]),
    [board(0.165, L / 2 - 0.8, L / 2 - 0.12), 2],
    [board(0.275, -L / 2 + 0.2, -L / 2 + 1.2), 2],
    // the neck rising from the bow, scaled like the head
    [sweep([[0, 0.28, L / 2 - 0.2], [0, 0.6, L / 2 + 0.02], [0, 0.88, L / 2 + 0.14], [0, 1.02, L / 2 + 0.18]], 0.16, 0.13, 1, 10, 10), 3],
    ...boatHead().map(([g, part, m]) => [g, part, m ? head.clone().multiply(m) : head]),
    // the tail curling up over the stern, fins down its back and a fan at its tip
    [sweep(Array.from({ length: 7 }, (_, k) => tail(k / 6)), 0.13, 0.03, 1, 16, 8), 3],
    ...[0.3, 0.45, 0.6, 0.75].flatMap((t, k) => carved(flame(0.42 - k * 0.05, 0.12, 0.3, 0.3), 0.03, 10, 14, ME(...tail(t), 0, Math.PI / 2, 0.3 + t * 0.6))),
    ...carved(flame(0.7, 0.3, 0.5, 0.4), 0.035, 10, 14, ME(...tail(1), 0, Math.PI / 2, 1.2)),
    ...carved(flame(0.55, 0.22, -0.3, -0.3), 0.035, 10, 14, ME(...tail(0.97), 0, Math.PI / 2, 2.1)),
  ];
  return merged(list);
}

function boatMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.02, side: THREE.DoubleSide });
  patch(mat, {
    key: 'dragonboat2', snow: 0.3, wet: 0.4,
    vertexHead: 'attribute float aPart; attribute float aTeam; varying float vPart; varying float vTeam; varying vec3 vLoc;',
    fragHead: 'varying float vPart; varying float vTeam; varying vec3 vLoc; float dbR = 0.6, dbH = 0.0;',
    hooks: {
      vertex: 'vPart = aPart; vTeam = aTeam; vLoc = position;',
      map: /* glsl */ `
        // lacquer in the team's colours: red, gilt and green, or gold, red and green; black for the brows' depth
        bool gold = vTeam > 0.5;
        vec3 base = gold ? vec3(0.86, 0.6, 0.1) : vec3(0.6, 0.045, 0.025);
        vec3 gilt = gold ? vec3(0.62, 0.06, 0.03) : vec3(0.88, 0.62, 0.2);
        vec3 green = vec3(0.04, 0.28, 0.12);
        vec3 col = vec3(0.42, 0.27, 0.14);
        dbR = 0.35;
        if (vPart < 0.5) {
          if (gl_FrontFacing) {
            // the sheer strake: a black rail with a gilt line, then a band of big painted scales outlined in gilt over
            // a gilt wave; plain lacquer below it, dark where it meets the water
            float top = vLoc.y - (0.3 + 0.14 * pow(abs(vLoc.z / ${(DB_LEN / 2).toFixed(2)}), 4.0));
            col = base;
            if (top > -0.21) {
              vec2 g = vec2(vLoc.z * 5.5, (top + 0.21) * 12.5);
              g.x += floor(g.y) * 0.5;
              vec2 f = fract(g) - vec2(0.5, 0.0);
              float d = length(f * vec2(1.0, 0.85));
              float line = smoothstep(0.4, 0.45, d) * (1.0 - smoothstep(0.5, 0.55, d));
              col = mix(base * (0.75 + 0.4 * f.y), gold ? green : gilt, line);
              dbH = (1.0 - smoothstep(0.3, 0.5, d)) * smoothstep(0.0, 0.2, f.y) * 0.002; // (level at the row's foot: a step there turned the normal round)
            }
            float wv = top + 0.215 + 0.012 * sin(vLoc.z * 9.0);
            col = mix(col, gilt, smoothstep(0.009, 0.004, abs(wv)));
            col = mix(col, vec3(0.04, 0.035, 0.03), smoothstep(-0.07, -0.06, top));
            col = mix(col, gilt, smoothstep(-0.04, -0.033, top) * (1.0 - smoothstep(-0.022, -0.015, top)));
            col = mix(col, vec3(0.08, 0.06, 0.05), smoothstep(0.03, -0.03, vLoc.y));
          } else { col = vec3(0.4, 0.25, 0.12) * (0.85 + 0.15 * step(0.5, fract(vLoc.z * 2.5))); dbR = 0.7; }
        }
        else if (vPart < 2.5) { col = vec3(0.45, 0.3, 0.15) * (0.9 + 0.1 * step(0.5, fract(vLoc.x * 6.0))); dbR = 0.75; }
        else if (vPart < 3.5) {
          // carved scales over the head, neck and tail, each a raised crown with a gilt rim
          vec2 g = vec2((vLoc.z + vLoc.x) * 20.0, vLoc.y * 24.0);
          g.x += floor(g.y) * 0.5;
          vec2 f = fract(g) - vec2(0.5, 0.0);
          float d = length(f * vec2(1.0, 0.9));
          float line = smoothstep(0.42, 0.47, d) * (1.0 - smoothstep(0.5, 0.55, d));
          col = mix(base * (0.7 + 0.45 * f.y), gilt, line * 0.7);
          dbH = (1.0 - smoothstep(0.25, 0.5, d)) * f.y * 0.004;
          dbR = 0.28;
        }
        else if (vPart < 4.5) { col = vec3(0.42, 0.02, 0.02); dbR = 0.45; }
        else if (vPart < 5.5) { col = vec3(0.92, 0.72, 0.22); dbR = 0.2; }
        else if (vPart < 6.5) { col = vec3(0.015); dbR = 0.12; }
        else if (vPart < 7.5) { col = vec3(0.86, 0.6, 0.2); dbR = 0.3; }
        else if (vPart < 8.5) col = vec3(0.03, 0.025, 0.02);
        else if (vPart < 9.5) { col = green * (0.8 + 0.4 * fract(vLoc.y * 9.0)); dbR = 0.3; }
        else if (vPart < 10.5) { col = green; dbR = 0.3; }
        else if (vPart < 12.5) { col = vec3(0.93, 0.9, 0.8); dbR = 0.35; }
        else if (vPart < 13.5) { col = vec3(0.86, 0.3, 0.3); dbR = 0.35; }
        else if (vPart < 14.5) { col = gilt; dbR = 0.3; }
        else { col = gold ? vec3(0.62, 0.06, 0.03) : vec3(0.9, 0.62, 0.18); dbR = 0.3; }
        diffuseColor.rgb = col;`,
      normal: /* glsl */ `
        roughnessFactor = dbR;
        {
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          vec2 dh = vec2(dFdx(dbH), dFdy(dbH));
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        }`,
    },
  });
  return mat;
}

export function createDragonBoats({ scene }) {
  // the crews' 牙旗 carry the boats' names: 赤 on the red, 金 on the gold (life draws the flag)
  FLAG_GLYPH.value = glyphTexture('赤金');
  const geo = boatGeometry();
  const team = new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1);
  geo.setAttribute('aTeam', team);
  const mesh = new THREE.InstancedMesh(geo, boatMaterial(), 2);
  mesh.name = 'dragonBoats'; mesh.count = 0; mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  // the spray at each catch: drops thrown up and back off the blades, drawn out along their flight
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), (() => {
    const m = new THREE.MeshStandardMaterial({ color: 0xb8c4c8, roughness: 0.06, metalness: 0 });
    patch(m, { key: 'boatdrop', snow: 0 });
    return m;
  })(), DROP_N);
  drops.name = 'dragonBoatSpray'; drops.count = 0; drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(drops);
  const D = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

  return {
    mesh,
    set(i, m) { mesh.setMatrixAt(i, m); mesh.count = Math.max(mesh.count, i + 1); mesh.instanceMatrix.needsUpdate = true; },
    hide() { mesh.count = 0; drops.count = 0; D.length = 0; },
    // a blade going in at p, the boat heading h: drops up, outboard and back, more and higher with effort
    splash(p, h, side, effort) {
      const n = 5 + Math.round(effort * 5);
      const fx = Math.sin(h), fz = Math.cos(h), ox = Math.cos(h) * side, oz = -Math.sin(h) * side;
      for (let k = 0; k < n && D.length < DROP_N; k++) {
        const out = 0.3 + rnd() * 0.8, back = 0.4 + rnd() * 0.9, up = (1.0 + rnd() * 1.4) * (0.6 + 0.6 * effort);
        D.push({ x: p.x + (rnd() - 0.5) * 0.2, y: 0.03, z: p.z + (rnd() - 0.5) * 0.2, vx: ox * out - fx * back, vy: up, vz: oz * out - fz * back, r: 0.006 + rnd() * 0.01 * (0.7 + effort) });
      }
    },
    update(dt) {
      let n = 0;
      for (let i = D.length - 1; i >= 0; i--) {
        const d = D[i];
        d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < -0.05) { D.splice(i, 1); continue; }
      }
      for (const d of D) {
        _v.set(d.vx, d.vy, d.vz);
        const sp = _v.length();
        _q.setFromUnitVectors(Y, _v.multiplyScalar(1 / Math.max(sp, 1e-4)));
        _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(d.r, d.r * (1 + sp * 0.8), d.r));
        drops.setMatrixAt(n++, _m);
      }
      drops.count = n;
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
