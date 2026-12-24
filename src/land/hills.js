// The wooded hills round the plain. Past the fields everything is seen from two hundred metres or more, so a tree is a
// picture of itself on a card that faces the eye: two triangles, a ragged edge, and room for six times the trees a
// modelled crown leaves room for. The pictures are drawn here once, as the town is made: small heaps of leaf clumps
// with their normals and the shade between them, so the cards take the sun, the moon and the snow like everything else.
// What stands where is the hills' own: Masson pine and fir along the ridges, bamboo down in the folds and round the
// feet, broadleaf between, each in stands with a height and a green of its own; tea terraces, clearings and footpaths
// left open (terrain.js draws the same ones on the ground), and past the last wood three ranges that are only air.
import { breathe, due } from '../engine/breathe.js';
import * as THREE from 'three';
import { patch } from '../engine/patch.js';
import { HOLLOW } from '../engine/glsl.js';

const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
function rngf(seed) { let s = (seed * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ------------------------------------------------------------------ the pictures
const PX = 128;
const KIND = { ever: 0, decid: 1, pine: 2, bamboo: 3, scrub: 4, range: 5 };
// each picture: how it is drawn, the metres it is wide and tall
const CARDS = [
  { draw: 'broad', w: 17, h: 13, n: 6 }, { draw: 'broad', w: 17, h: 13, n: 7, firs: 1 }, { draw: 'broad', w: 17, h: 13, n: 4 }, // 0-2
  { draw: 'broad', w: 34, h: 15, n: 17, firs: 2 }, { draw: 'broad', w: 34, h: 15, n: 13, firs: 1 }, // 3, 4
  { draw: 'pine', w: 17, h: 17, n: 3 }, { draw: 'pine', w: 17, h: 17, n: 4 }, // 5, 6
  { draw: 'fir', w: 17, h: 18, n: 6 }, { draw: 'fir', w: 34, h: 18, n: 13 }, // 7, 8
  { draw: 'bamboo', w: 17, h: 14, n: 22 }, { draw: 'bamboo', w: 34, h: 15, n: 44 }, // 9, 10
  { draw: 'scrub', w: 17, h: 6, n: 9 }, // 11
  { draw: 'pine', w: 34, h: 18, n: 8 }, // 12
  { draw: 'old', w: 17, h: 15, n: 1 }, // 13
];

function noise2(seed) {
  const T = new Float32Array(4096), R = rngf(seed);
  for (let i = 0; i < 4096; i++) T[i] = R();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (a, b) => T[((a * 57 + b * 131) & 4095 + 4096) & 4095];
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
  };
}

// a heap of leaf clumps: x, y, z (towards the eye), radius, how flat, the crown it belongs to (its middle, for the light)
function clumps(card, R) {
  const L = [];
  const put = (x, y, z, r, flat, cx, cy, cz, shade) => L.push([x, y, z, r, flat, cx, cy, cz, shade]);
  const { w, h, n } = card;
  // where the trees stand in the picture: across it, the tall ones to the back
  const spots = [];
  for (let i = 0; i < n; i++) spots.push({ x: ((i + 0.5 + (R() - 0.5) * 0.7) / n - 0.5) * w * 0.86, z: (R() - 0.5) * 8 });
  if (card.draw === 'broad' || card.draw === 'old') {
    for (const s of spots) {
      const old = card.draw === 'old';
      const rad = old ? 5.6 : Math.min(1.3 + 3.6 * R() ** 1.7, w / n * 1.7), wide = 0.82 + 0.5 * R(), tint = 0.68 + 0.5 * R(), top = old ? h * 0.97 : h * (0.5 + 0.47 * R()) - (s.z > 0 ? 1.2 : 0);
      const cy = top - rad * (1.35 - 0.4 * wide);
      s.x = clamp(s.x, -w / 2 + rad + 0.6, w / 2 - rad - 0.6);
      // boughs first, each a swell of its own, then the leaves over them
      const boughs = old ? 30 : 8 + Math.floor(R() * 5);
      for (let b = 0; b < boughs; b++) {
        const a = R() * 6.28, e = -0.5 + 1.5 * R(), q = 0.45 + 0.6 * R(), br = rad * (old ? 0.2 + 0.16 * R() : 0.26 + 0.24 * R());
        const bx = s.x + Math.cos(a) * Math.cos(e) * rad * q * wide, by = cy + Math.sin(e) * rad * q * (1.9 - 0.9 * wide), bz = s.z + Math.sin(a) * Math.cos(e) * rad * q;
        const k = Math.round(26 * (br / 1.2) ** 2 + 10);
        for (let i = 0; i < k; i++) {
          const u = R() * 2 - 1, t = R() * 6.28, c = Math.sqrt(1 - u * u), rr = br * (0.72 + 0.4 * R());
          put(bx + Math.cos(t) * c * rr, by + u * rr * 0.86, bz + Math.sin(t) * c * rr, 0.3 + 0.42 * R(), 0.8, bx * 0.8 + s.x * 0.2, by * 0.8 + cy * 0.2 - 0.5, bz * 0.8 + s.z * 0.2, tint * (0.55 + 0.45 * smooth(u + (by - cy) / rad, -0.9, 0.9)));
        }
      }
      // what the crown hides is dark
      for (let i = 0; i < 34; i++) { const t = R(); put(s.x + (R() - 0.5) * rad * 0.9 * t * t, cy - rad * 0.3 - (1 - t) * (cy + 1.5), s.z - 2.5, 0.2 + 0.6 * t * R(), 1, s.x, cy, s.z, 0.3); }
      // young growth and bushes at its foot, up into the lowest boughs
      for (let b = 0; b < (old ? 3 : 4); b++) {
        const bx = clamp(s.x + (R() - 0.5) * rad * 2.6, -w / 2 + 1.6, w / 2 - 1.6), bt = 1.4 + (cy - rad * 0.5) * (0.3 + 0.75 * R()), br = 0.8 + 0.7 * R(), bz = s.z + 1 + 2 * R();
        for (let i = 0; i < 46; i++) { const u = R(), t = R() * 6.28, q = Math.sqrt(1 - (u * 0.94) ** 2) * br; put(bx + Math.cos(t) * q, u * bt - 0.5, bz + Math.sin(t) * q, 0.24 + 0.3 * R(), 0.85, bx, bt * 0.35, bz - 0.3, 0.3 + 0.45 * u); }
      }
    }
    // here and there a fir has come up between them
    for (let k = 0; k < (card.firs || 0); k++) {
      const fx = (R() - 0.5) * w * 0.8, top = h * (0.78 + 0.2 * R()), fz = 1.5 - 5 * R();
      for (let y = top; y > top * 0.3; y -= 0.4) { const q = Math.min(1.5, 0.1 + 0.27 * (top - y)) * (0.7 + 0.5 * R()); for (let i = 0; i < 4 + q * 8; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * q; put(fx + Math.cos(a) * d, y - d * 0.35, fz + Math.sin(a) * d, 0.16 + 0.18 * R(), 0.8, fx, y - 0.5, fz, 0.5); } }
    }
  } else if (card.draw === 'pine') {
    // Masson pine: a leaning stem, the foliage in flat pads with the sky between them, broad at the top
    for (const s of spots) {
      const top = h * (0.72 + 0.25 * R()), lean = (R() - 0.5) * 2.2, W = 1.7 + 1.1 * R();
      s.x = clamp(s.x, -w / 2 + W + 1.2, w / 2 - W - 1.2);
      for (let y = -1; y < top * 0.94; y += 0.28) put(s.x + lean * (y / top) ** 2, y, s.z, 0.15, 1, s.x, y, s.z - 1, 0.4);
      const pads = 7 + Math.floor(R() * 4);
      for (let p = 0; p < pads; p++) {
        const t = 0.42 + 0.58 * (p + R() * 0.6) / pads, y = top * t, a = R() * 6.28, out = W * (1.15 - 0.75 * Math.abs(t - 0.62) / 0.4) * (0.35 + 0.65 * R());
        const px = s.x + lean * t * t + Math.cos(a) * out, pz = s.z + Math.sin(a) * out, pr = (0.7 + 0.7 * R()) * (1.2 - 0.45 * t);
        for (let i = 0; i < 30; i++) {
          const q = Math.sqrt(R()) * pr * 1.25, b = R() * 6.28;
          put(px + Math.cos(b) * q, y + (R() - 0.35) * 0.55 * (1.2 - q / (pr * 1.3)), pz + Math.sin(b) * q, 0.2 + 0.24 * R(), 0.62, px, y - 0.9, pz, 0.6 + 0.4 * R());
        }
      }
    }
    for (let i = 0; i < 60; i++) put((R() - 0.5) * w * 0.9, -1 + R() * h * 0.26, -3 + R() * 2, 0.5 + 0.6 * R(), 0.8, 0, -3, -6, 0.24 + 0.2 * R());
  } else if (card.draw === 'fir') {
    // fir (杉木): narrow spires, their boughs in drooping tiers
    for (const s of spots) {
      const top = h * (0.55 + 0.42 * R()), W = 1.15 + 0.6 * R();
      s.x = clamp(s.x, -w / 2 + W + 0.7, w / 2 - W - 0.7);
      for (let y = top; y > -1; y -= 0.34 + 0.12 * R()) {
        const t = 1 - y / top, r = W * Math.min(1, 0.1 + 1.35 * t) * (0.75 + 0.4 * R());
        const k = Math.round(4 + r * 7);
        for (let i = 0; i < k; i++) {
          const a = R() * 6.28, q = Math.sqrt(0.15 + 0.85 * R()) * r;
          put(s.x + Math.cos(a) * q, y - q * 0.38, s.z + Math.sin(a) * q, 0.14 + 0.2 * R() * Math.min(1, 0.3 + t * 2), 0.8, s.x, y - 0.5, s.z, (0.5 + 0.5 * (q / r)) * (1 - 0.45 * t));
        }
      }
    }
  } else if (card.draw === 'bamboo') {
    // a grove of moso bamboo (毛竹): hundreds of plumes, each bowed over at the tip, soft as smoke from far off
    for (const s of spots) {
      const top = h * (0.62 + 0.33 * R()), bow = (R() < 0.5 ? -1 : 1) * (0.5 + 2.2 * R()), W = 0.55 + 0.4 * R();
      s.x = clamp(s.x, -w / 2 + 3.1, w / 2 - 3.1);
      for (let i = 0; i < 62; i++) {
        const t = 0.3 + 0.7 * R() ** 0.7, y = top * (t - 0.16 * Math.max(t - 0.7, 0) ** 1.2 * 3), cx = s.x + bow * t ** 3.2, r = W * Math.min(1, (1.04 - t) * 2.6);
        const q = Math.sqrt(R()) * r, a = R() * 6.28;
        put(cx + Math.cos(a) * q, y - q * 0.4, s.z + Math.sin(a) * q, 0.14 + 0.2 * R(), 0.95, cx, y - 0.8, s.z, 0.2 + 0.72 * t ** 1.4);
      }
    }
    for (let i = 0; i < 70; i++) put((R() - 0.5) * w * 0.86, -1 + R() * h * 0.42, -4 + R() * 9, 0.3 + 0.45 * R(), 0.9, 0, -3, -8, 0.2 + 0.26 * R());
  } else {
    for (const s of spots) {
      const rad = 0.8 + 1.2 * R(), top = rad * (0.9 + 1.2 * R());
      s.x = clamp(s.x, -w / 2 + rad + 0.5, w / 2 - rad - 0.5);
      for (let i = 0; i < 60; i++) {
        const u = R(), t = R() * 6.28, c = Math.sqrt(1 - u * u);
        put(s.x + Math.cos(t) * c * rad, u * top - 0.3, s.z * 0.4 + Math.sin(t) * c * rad, 0.2 + 0.25 * R(), 0.85, s.x, 0, s.z * 0.4, 0.5 + 0.5 * u);
      }
    }
  }
  // the foot of the picture is no straight line: it stands on a slope, and at its two ends the growth thins out
  const e = noise2(card.n + card.w * 3);
  return L.filter(([x, y, z]) => y > 0.9 * e(x * 0.9, 3) + 1.5 * e(x * 0.31, 7) - 1.6 - 0.16 * z + 3.4 * Math.abs(x / (w / 2)) ** 3);
}

async function hillPictures() {
  const N = CARDS.length, data = new Uint8Array(PX * PX * 4 * N);
  const Z = new Float32Array(PX * PX), P = new Float32Array(PX * PX * 4), G = new Float32Array(PX * PX), g2 = new Float32Array(PX * PX), wt = new Float32Array(PX * PX), w2 = new Float32Array(PX * PX);
  const nz = noise2(91);
  for (let c = 0; c < N; c++) {
    if (due()) await breathe();
    const card = CARDS[c], R = rngf(700 + c * 13), sx = PX / card.w, sy = PX / (card.h + 1.6);
    Z.fill(-1e9); P.fill(0);
    for (const [x, y, z, r, flat, cx, cy, cz, shade] of clumps(card, R)) {
      const X = (x / card.w + 0.5) * PX, Y = (y + 1) * sy, rx = r * sx, ry = r * flat * sy;
      const i0 = Math.max(1, Math.floor(X - rx * 1.3)), i1 = Math.min(PX - 2, Math.ceil(X + rx * 1.3)), j0 = Math.max(0, Math.floor(Y - ry * 1.3)), j1 = Math.min(PX - 3, Math.ceil(Y + ry * 1.3));
      const cl = Math.hypot(x - cx, y - cy, z - cz) || 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5 - X) / rx, dy = (j + 0.5 - Y) / ry, d2 = dx * dx + dy * dy;
        // a clump's edge is leaves
        const e = 0.55 + 0.9 * nz(i * 0.61 + x * 9.1, j * 0.61 + z * 7.3);
        if (d2 > e) continue;
        const dz = Math.sqrt(Math.max(0, 1 - d2)), zz = z + dz * r, k = j * PX + i;
        if (zz <= Z[k]) continue;
        Z[k] = zz;
        // half its own swell, half the crown's
        let nx = dx * 0.85 + (x - cx) / cl, ny = dy * 0.85 + (y - cy) / cl + 0.12, nn = dz * 0.85 + (z - cz) / cl;
        const l = Math.hypot(nx, ny, nn) || 1;
        nx /= l; ny /= l; nn /= l;
        P[k * 4] = nx; P[k * 4 + 1] = ny; P[k * 4 + 2] = shade * (0.58 + 0.84 * nz(i * 0.83 + 40, j * 0.83 + z)); P[k * 4 + 3] = 1;
      }
    }
    // the gaps between crowns and boughs lie in shade: what stands behind its neighbours is dark
    const box = (src, dst, r) => {
      for (let pass = 0; pass < 2; pass++) {
        const a = pass ? dst : src, b = pass ? g2 : dst, st = pass ? PX : 1, li = pass ? 1 : PX;
        for (let q = 0; q < PX; q++) {
          let s = 0;
          for (let t = -r; t < PX; t++) {
            if (t + r < PX) s += a[q * li + (t + r) * st];
            if (t - r - 1 >= 0) s -= a[q * li + (t - r - 1) * st];
            if (t >= 0) b[q * li + t * st] = s;
          }
        }
      }
      dst.set(g2);
    };
    for (let k = 0; k < PX * PX; k++) { wt[k] = P[k * 4 + 3]; G[k] = wt[k] ? Z[k] : 0; }
    const near = new Float32Array(PX * PX);
    for (const [r, amt] of [[3, 0.42], [9, 0.22]]) {
      const zs = new Float32Array(PX * PX);
      box(G, zs, r); box(wt, w2, r);
      for (let k = 0; k < PX * PX; k++) if (wt[k]) near[k] += amt * clamp((zs[k] / w2[k] - Z[k]) / 1.3, -0.35, 1);
    }
    for (let k = 0; k < PX * PX; k++) if (wt[k]) P[k * 4 + 2] = clamp(P[k * 4 + 2] * (1 - near[k]), 0.08, 1);
    // under the edges the picture goes on, or the small sizes of it would be rimmed with nothing
    for (let pass = 0; pass < 12; pass++) {
      const from = P.slice();
      for (let j = 1; j < PX - 1; j++) for (let i = 1; i < PX - 1; i++) {
        const k = j * PX + i;
        if (from[k * 4 + 3] > 0) continue;
        let n = 0, a = 0, b = 0, s = 0;
        for (const q of [k - 1, k + 1, k - PX, k + PX]) if (from[q * 4 + 3] > 0) { n++; a += from[q * 4]; b += from[q * 4 + 1]; s += from[q * 4 + 2]; }
        if (n) { P[k * 4] = a / n; P[k * 4 + 1] = b / n; P[k * 4 + 2] = s / n; P[k * 4 + 3] = 1e-3; }
      }
    }
    const o = c * PX * PX * 4;
    for (let k = 0; k < PX * PX; k++) {
      data[o + k * 4] = Math.round((P[k * 4] * 0.5 + 0.5) * 255); data[o + k * 4 + 1] = Math.round((P[k * 4 + 1] * 0.5 + 0.5) * 255);
      data[o + k * 4 + 2] = Math.round((P[k * 4 + 3] > 0 ? P[k * 4 + 2] : 0.4) * 255); data[o + k * 4 + 3] = wt[k] * 255;
    }
  }
  const t = new THREE.DataArrayTexture(data, PX, PX, N);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ the light on them
function hillMaterial(pictures) {
  // matte: a glossy model rims every crown with sky light
  const mat = new THREE.MeshLambertMaterial({ alphaToCoverage: true, side: THREE.DoubleSide });
  patch(mat, {
    key: 'hillwood', snow: 0, wet: 0.5,
    uniforms: { tHill: { value: pictures } },
    // aHill: picture, kind, the card's own number, the stand's tone; aCard: across, up, width / 0.25 m, height / 0.125 m
    vertexHead: 'attribute vec4 aHill, aCard; varying vec4 vHill; varying vec2 vHillUv; varying vec3 vHillN; varying vec2 vHillF;',
    fragHead: `${HOLLOW}
      varying vec4 vHill; varying vec2 vHillUv; varying vec3 vHillN; varying vec2 vHillF; uniform highp sampler2DArray tHill;`,
    hooks: {
      vertex: /* glsl */ `
      vHill = floor(aHill * 255.0 + 0.5); vHillN = normal; vHillUv = aCard.xy;
      vHillF = normalize(cameraPosition.xz - position.xz + 1e-3);
      if (vHill.y < 4.5) {
        vec2 hs = aCard.zw * 255.0 * vec2(0.25, 0.125);
        transformed += vec3(vHillF.y, 0.0, -vHillF.x) * ((aCard.x - 0.5) * hs.x) + vec3(0.0, (aCard.y - 0.06) * hs.y, 0.0);
      }`,
      map: /* glsl */ `
      float kind = vHill.y, hShade = 1.0;
      vec3 hN = vHillN;
      {
        float rnd = vHill.z / 255.0, tone = vHill.w / 255.0;
        float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
        vec3 c;
        float cov = 1.0;
        if (kind > 4.5) c = vec3(0.05, 0.075, 0.06);
        else {
          vec2 huv = vec2(fract(rnd * 7.0) < 0.5 ? vHillUv.x : 1.0 - vHillUv.x, vHillUv.y);
          vec4 t = texture(tHill, vec3(huv, vHill.x));
          float lod = log2(max(length(fwidth(vHillUv)) * ${PX.toFixed(1)}, 0.5));
          cov = t.a;
          // sharp leaf edges where the picture is magnified, its cover where it is small, held up as the small sizes thin it
          cov = mix(clamp((cov - 0.5) / max(fwidth(cov), 1e-3) + 0.5, 0.0, 1.0), min(cov * (1.0 + 0.28 * max(lod, 0.0)), 1.0), smoothstep(-0.4, 0.8, lod));
          // bare in winter: twigs, and the hill showing through them
          if (kind > 0.5 && kind < 1.5) cov *= 1.0 - wi * (0.35 + 0.45 * lrNoise(vHillUv * vec2(70.0, 38.0) + rnd * 40.0));
          if (cov < 0.04) discard;
          vec3 pn = vec3((t.rg * 2.0 - 1.0) * vec2(huv.x == vHillUv.x ? 1.0 : -1.0, 1.0), 0.0);
          pn.z = sqrt(max(1.0 - dot(pn.xy, pn.xy), 0.0));
          // each crown round in itself, and the wood as a whole lit by the lie of its hill
          hN = normalize(vec3(vHillF.y * pn.x + vHillF.x * pn.z, pn.y, -vHillF.x * pn.x + vHillF.y * pn.z) + vHillN * 0.45);
          hShade = t.b;
          if (kind < 0.5) {
            // evergreen broadleaf, near black in the old stands and yellow-green in the young; in spring a camphor or an oak
            // wood flushes bronze and pale yellow-green over the old leaves
            c = mix(vec3(0.034, 0.064, 0.029), vec3(0.098, 0.142, 0.042), tone * 0.75 + rnd * 0.25);
            vec3 flush = fract(rnd * 3.7) > 0.72 ? vec3(0.19, 0.13, 0.06) : vec3(0.18, 0.21, 0.07);
            c = mix(c, flush, sp * smoothstep(0.55, 0.85, fract(rnd * 7.31) * 0.7 + tone * 0.4) * 0.75);
            c = mix(c, vec3(0.15, 0.11, 0.045), au * smoothstep(0.62, 0.9, fract(rnd * 5.17)) * 0.6);
          } else if (kind < 1.5) {
            float f = fract(rnd * 5.3) * 0.5 + tone * 0.5;
            vec3 fall = f < 0.36 ? vec3(0.25, 0.07, 0.03) : f < 0.6 ? vec3(0.3, 0.14, 0.04) : vec3(0.3, 0.22, 0.055);
            // not every tree in a grove turns at once
            fall = mix(fall, vec3(0.11, 0.13, 0.045), 0.55 * fract(rnd * 2.9));
            c = mix(vec3(0.15, 0.2, 0.065), vec3(0.2, 0.235, 0.08), rnd) * sp + mix(vec3(0.06, 0.105, 0.036), vec3(0.1, 0.145, 0.046), rnd) * su + fall * au + vec3(0.12, 0.105, 0.09) * wi;
          } else if (kind < 2.5) {
            c = mix(vec3(0.028, 0.052, 0.034), vec3(0.058, 0.09, 0.046), tone * 0.6 + rnd * 0.4);
          } else if (kind < 3.5) {
            c = mix(vec3(0.075, 0.122, 0.042), vec3(0.125, 0.165, 0.058), tone * 0.6 + rnd * 0.4) * (1.0 - 0.14 * wi);
          } else {
            c = mix(vec3(0.06, 0.09, 0.034), vec3(0.11, 0.14, 0.048), rnd) * (sp + su) + mix(vec3(0.12, 0.09, 0.04), vec3(0.15, 0.13, 0.05), rnd) * au + vec3(0.085, 0.08, 0.05) * wi;
          }
          c *= 0.17 + 1.14 * hShade;
        }
        diffuseColor = vec4(c, cov);
      }`,
      normal: 'normal = normalize((viewMatrix * vec4(hN, 0.0)).xyz);',
      // snow lies on the tops of the crowns and leaves the shade between them dark; bamboo bows out from under it
      preLight: /* glsl */ `
      if (uSnow > 0.001) {
        float s = lrNW.y * 0.8 + (hShade - 0.5) * 1.3 + (lrNoise(vHillUv * vec2(43.0, 29.0) + vHill.z) - 0.5) * 0.45 + (vHill.w / 255.0 - 0.5) * 0.35 + (uSnow - 1.0) * 0.8 - (kind > 2.5 && kind < 3.5 ? 0.12 : 0.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), smoothstep(0.1, 1.0, s) * (kind > 4.5 ? 0.5 : 0.66));
      }`,
      // a crown is never black on its shadow side, and glows a little against the sun
      light: /* glsl */ `
      {
        float ndl = dot(lrNW, uSunDir);
        float wrapT = max((ndl + 0.45) / 1.45, 0.0) - max(ndl, 0.0);
        float back = pow(max(dot(normalize(vLrWP - cameraPosition), uSunDir), 0.0), 4.0);
        vec3 alb = material.diffuseColor;
        reflectedLight.directDiffuse += uSunCol * BRDF_Lambert(alb) * (wrapT * 0.4 + back * hShade * min(alb * 2.4, vec3(0.7)));
        reflectedLight.directDiffuse *= 0.35 + 0.65 * hShade;
        reflectedLight.indirectDiffuse *= 0.25 + 0.75 * hShade;
      }`,
      post: 'gl_FragColor.rgb = lrHollow(gl_FragColor.rgb, vLrWP);',
    },
  });
  return mat;
}

// ------------------------------------------------------------------ what stands where
// how far out, how far apart, and the pictures each takes
const BANDS = [
  { r1: 760, cell: 6.2, wide: false },
  { r1: 1250, cell: 9.5, wide: false },
  { r1: 1850, cell: 15, wide: true },
  { r1: 2520, cell: 21, wide: true },
];
const SECTORS = 16;

// a footpath up through the wood, where one slow noise crosses its middle: metres from it (terrain.js draws the same line)
const hillPath = (site, x, z) => {
  const n = (a, b) => site.vnoise(a * 0.0072 + 17.3, b * 0.0072 - 9.1) - 0.5, v = n(x, z);
  return Math.abs(v) > 0.05 ? 99 : Math.abs(v) / Math.max(Math.hypot(n(x + 4, z) - v, n(x, z + 4) - v) / 4, 0.0025);
};
// tea on the easy lower slopes, in gardens a few hundred metres across
const hillTea = (site, x, z) => site.fbm(x * 0.0052 - 14.2, z * 0.0052 + 6.7);

export async function hillForest(site, groundY) {
  const { fbm, vnoise } = site;
  const R = rngf(4242);
  const bins = [];
  const bin = (b, x, z) => {
    const s = Math.min(SECTORS - 1, Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * SECTORS));
    const k = b * SECTORS + s;
    return bins[k] ?? (bins[k] = []);
  };
  const counts = { ever: 0, decid: 0, pine: 0, bamboo: 0, scrub: 0 };
  const pick = (a) => a[Math.floor(R() * a.length)];
  let r0 = 330;
  for (const [bi, band] of BANDS.entries()) {
    const { cell, r1, wide } = band;
    const n = Math.ceil(r1 / cell);
    // how far apart to judge ridge from valley
    const D = 40 + cell * 2;
    for (let j = -n; j < n; j++) {
      if (due()) await breathe();
      for (let i = -n; i < n; i++) {
        const x = (i + R()) * cell, z = (j + R()) * cell, r2 = R(), r3 = R(), r4 = R();
        // the bands meet in a ragged seam, never a ring
        const far = Math.hypot(x, z), r = far + (r2 - 0.5) * cell * 3;
        if (r < r0 || r >= r1) continue;
        // the wood begins along a wandering line past the fields, with clearings and open slopes
        const edge = smooth(far + (fbm(x * 0.004, z * 0.004) - 0.5) * 220, 340, 470);
        const open = smooth(fbm(x * 0.0045 + 7.1, z * 0.0045 - 3.3), 0.3, 0.42);
        const h = groundY(x, z), e = 9 + cell * 0.7;
        const gx = (groundY(x + e, z) - groundY(x - e, z)) / (2 * e), gz = (groundY(x, z + e) - groundY(x, z - e)) / (2 * e), slope = Math.hypot(gx, gz);
        const conv = (h - 0.25 * (groundY(x + D, z) + groundY(x - D, z) + groundY(x, z + D) + groundY(x, z - D))) / D;
        const ridge = smooth(conv, 0.02, 0.11), valley = smooth(-conv, 0.01, 0.08);
        if (far < 1250) {
          if (hillPath(site, x, z) < (far > 760 ? 5 : 3.4)) continue;
          if (hillTea(site, x, z) > 0.6 && slope < 0.5 && far < 1100) continue;
        }
        const p = edge * open * (1 - 0.75 * smooth(slope, 0.6, 1.1)) * (0.85 + 0.15 * valley);
        const thin = p + (fbm(x * 0.03 - 4.4, z * 0.03 + 9.2) - 0.5) * 0.9 + (r3 - 0.5) * 0.22;
        // a closed canopy that comes down to scrub at its edges and round its bare places
        // (and on the open slopes a bush here and there, a few together, now and then a tree of its own)
        const lone = thin < 0.3;
        if (lone && (wide || far < 355 || r3 > 0.5 * smooth(vnoise(x * 0.05 + 21.7, z * 0.05 + 3.1), 0.52, 0.86))) continue;
        const low = thin < 0.44 && !(lone && r2 < 0.16);
        // stands, not salt and pepper: each kind follows the ground, each stand has its age
        const g = fbm(x * 0.009 + 11.3, z * 0.009 - 5.7), age = vnoise(x * 0.017 - 8.8, z * 0.017 + 2.6), age2 = vnoise(x * 0.043 + 1.9, z * 0.043 - 6.4);
        let kind = 'ever', card = wide ? pick([3, 4]) : r4 < 0.08 ? 13 : pick([0, 1, 2]);
        if (g + 0.26 * ridge > 0.63) { kind = 'pine'; card = age > 0.52 ? (wide ? 8 : 7) : (wide ? 12 : pick([5, 6])); }
        else if (g - 0.22 * valley - 0.1 * (1 - edge) < 0.36 && h < 70) { kind = 'bamboo'; card = wide ? 10 : 9; }
        else if (vnoise(x * 0.021 + 3.3, z * 0.021 - 1.1) > 0.69) kind = 'decid';
        if (low && !(kind === 'bamboo' && r4 < 0.3)) { kind = 'scrub'; card = 11; }
        counts[kind]++;
        const C = CARDS[card];
        const size = (low ? 0.75 : 1) * (0.72 + 0.5 * age) * (0.86 + 0.28 * age2) * (0.88 + 0.24 * R());
        const w = C.w * (wide || low ? 1 : 0.86) * lerp(1, size, 0.5) * (wide ? cell / 17 : 1), ht = (C.h + 1.6) * size * (wide ? 1.12 : 1);
        const l = Math.hypot(gx, 1, gz);
        bin(bi, x, z).push({ x, y: h - 0.3 - slope * 0.8, z, w, h: ht, card, kind: KIND[kind], rnd: Math.floor(R() * 256), tone: Math.floor(clamp(0.5 + (age - 0.5) * 0.9 + (age2 - 0.5) * 0.55, 0, 1) * 255), n: [-gx / l, 1 / l, -gz / l], far });
      }
    }
    r0 = r1;
  }

  const geos = [];
  let nv = 0, ni = 0, cards = 0;
  const add = (pos, nrm, hill, card, idx) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
    g.setAttribute('aHill', new THREE.BufferAttribute(hill, 4, true));
    g.setAttribute('aCard', new THREE.BufferAttribute(card, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    // the cards are opened out as they are drawn: room for the tallest
    g.computeBoundingSphere(); g.boundingSphere.radius += 26;
    geos.push(g); nv += pos.length / 3; ni += idx.length;
  };
  for (const B of bins) {
    if (!B || !B.length) continue;
    if (due()) await breathe();
    // near ones first: they hide the rest
    B.sort((a, b) => a.far - b.far);
    const n = B.length, pos = new Float32Array(n * 12), nrm = new Int8Array(n * 16), hill = new Uint8Array(n * 16), card = new Uint8Array(n * 16), idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const t = B[i];
      for (let v = 0; v < 4; v++) {
        pos.set([t.x, t.y, t.z], (i * 4 + v) * 3);
        nrm.set([Math.round(t.n[0] * 127), Math.round(t.n[1] * 127), Math.round(t.n[2] * 127), 0], (i * 4 + v) * 4);
        hill.set([t.card, t.kind, t.rnd, t.tone], (i * 4 + v) * 4);
        card.set([v & 1 ? 255 : 0, v & 2 ? 255 : 0, Math.min(255, Math.round(t.w * 4)), Math.min(255, Math.round(t.h * 8))], (i * 4 + v) * 4);
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    cards += n;
    add(pos, nrm, hill, card, idx);
  }
  // the ranges past the last wood, nothing but outlines in the air, each taller and paler than the one before it
  for (const [r, lo, hi, f, seed] of RANGES) {
    const n = 1200;
    for (let s = 0; s < 6; s++) {
      const m = n / 6, pos = new Float32Array((m + 1) * 6), nrm = new Int8Array((m + 1) * 8), hill = new Uint8Array((m + 1) * 8), card = new Uint8Array((m + 1) * 8), idx = new Uint32Array(m * 6);
      for (let i = 0; i <= m; i++) {
        const a = ((s * m + i) / n) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a), q = r / 1000 * f;
        const big = fbm(cx * q + seed, cz * q - seed), peak = 1 - Math.abs(fbm(cx * q * 2.7 - seed, cz * q * 2.7 + seed) * 2 - 1);
        const y = lo + (hi - lo) * smooth(big, 0.28, 0.78) * (0.5 + 0.5 * peak) + (hi - lo) * 0.09 * (fbm(cx * q * 9, cz * q * 9) - 0.5) + 7 * vnoise(cx * q * 60, cz * q * 60);
        pos.set([cx * r, y, cz * r, cx * r, -40, cz * r], i * 6);
        nrm.set([Math.round(-cx * 90), 90, Math.round(-cz * 90), 0, Math.round(-cx * 90), 90, Math.round(-cz * 90), 0], i * 8);
        hill.set([0, KIND.range, 128, 128, 0, KIND.range, 128, 128], i * 8);
        if (i < m) idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
      }
      add(pos, nrm, hill, card, idx);
    }
  }
  const mesh = new THREE.BatchedMesh(geos.length, nv, ni, hillMaterial(await hillPictures()));
  mesh.name = 'hillwood';
  mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.frustumCulled = false; mesh.perObjectFrustumCulled = true; mesh.sortObjects = true;
  const ids = geos.map((g) => { const id = mesh.addInstance(mesh.addGeometry(g)); g.dispose(); return id; });
  // never in the mirror: the reflected hills are a blur of haze
  let mirrored = false;
  mesh.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    const m = camera.matrixWorld.elements[13] < 0;
    if (m !== mirrored) { mirrored = m; for (const id of ids) this.setVisibleAt(id, !m); }
    THREE.BatchedMesh.prototype.onBeforeRender.call(this, renderer, scene, camera, geometry, material, group);
  };
  mesh.userData.stats = { trees: counts, cards, tris: ni / 3, verts: nv, bins: geos.length };
  return mesh;
}

// distance, lowest and highest top, how many swells, seed
const RANGES = [
  [3000, 70, 235, 1.3, 3.7],
  [3800, 100, 350, 1.0, 9.2],
  [4600, 120, 500, 0.8, 15.8],
];
