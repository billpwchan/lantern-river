// Ground: one grid, fine over the town and stretching coarse out to the hills. Shading blends grass, worn earth,
// silt under the water and lake mud from world position, a ground mask the town writes as it grows (trodden earth
// around doorways, bare ground under buildings), and the season.
import * as THREE from 'three';
import { breathe, due } from '../engine/breathe.js';
import { patch } from '../engine/patch.js';
import { ATMOS, HOLLOW, LAMPS_GLSL } from '../engine/glsl.js';
import { FIELD_GLSL, fieldUniforms } from './fields.js';
import { heightAt, SITE, seeded } from './site.js';
import { PUDDLE_REFL, addMirrorStandIn } from './water.js';

function axis(fineHalf, fineStep, farHalf) {
  const xs = [];
  for (let x = -fineHalf; x <= fineHalf + 1e-6; x += fineStep) xs.push(x);
  let step = fineStep, x = fineHalf;
  const tail = [];
  while (x < farHalf) {
    step *= 1.12;
    x += step;
    tail.push(Math.min(x, farHalf));
  }
  return [...tail.map((v) => -v).reverse(), ...xs, ...tail];
}

const GROUND_RES = 512;

// The drawn ground: the grid cut into blocks, each drawn at the grid's spacing near the eye and at twice and four
// times it further off (the hills' rings past fineHalf keep every vertex: trees.js sets its crowns on their facets).
// A coarse vertex takes the lowest ground around it where the ground falls away steeply, so a canal's trench or a bank
// never bridges out over the water in front of a wall; skirts hang from every block's edges to close the seams
// between blocks at different spacings
const LOD_D = [0, 110, 210];
function groundBlocks(xs, geo, fineHalf, mat) {
  const nx = xs.length;
  const pos = geo.attributes.position.array, nrm = geo.attributes.normal.array;
  const fine = (i) => Math.abs(xs[i]) <= fineHalf + 1e-6;
  let f0 = 0;
  while (!fine(f0)) f0++;
  let f1 = nx - 1;
  while (!fine(f1)) f1--;
  const cuts = [0];
  for (let i = f0; i < f1; i += 128) cuts.push(i);
  cuts.push(f1, nx - 1);
  const H = (i, j) => pos[(j * nx + i) * 3 + 1];
  const lowAround = (i, j, r) => {
    let m = H(i, j);
    for (let b = -r; b <= r; b++) {
      const jj = j + b;
      if (jj < 0 || jj >= nx || (b && !fine(jj))) continue;
      for (let a = -r; a <= r; a++) {
        const ii = i + a;
        if (ii < 0 || ii >= nx || (a && !fine(ii))) continue;
        m = Math.min(m, H(ii, jj));
      }
    }
    return m;
  };
  const keep = (a0, a1, st) => {
    const out = [];
    for (let i = a0; i <= a1; i++) if (i === a0 || i === a1 || !fine(i) || (i - f0) % st === 0) out.push(i);
    return out;
  };
  const level = (i0, i1, j0, j1, st) => {
    const ki = keep(i0, i1, st), kj = keep(j0, j1, st);
    const W = ki.length, R = kj.length;
    const P = [], N = [], idx = [];
    for (const j of kj)
      for (const i of ki) {
        let h = H(i, j);
        if (st > 1) { const lo = lowAround(i, j, st >> 1); if (h - lo > 0.25) h = lo; }
        P.push(xs[i], h, xs[j]);
        const o = (j * nx + i) * 3;
        N.push(nrm[o], nrm[o + 1], nrm[o + 2]);
      }
    for (let r = 0; r < R - 1; r++)
      for (let c = 0; c < W - 1; c++) {
        const a = r * W + c, b = a + 1, cc = a + W, d = cc + 1;
        idx.push(a, cc, b, b, cc, d);
      }
    const edges = [
      ki.map((_, c) => c), ki.map((_, c) => (R - 1) * W + c),
      kj.map((_, r) => r * W), kj.map((_, r) => r * W + W - 1),
    ];
    for (const e of edges) {
      const base = P.length / 3;
      for (const v of e) {
        const c = v % W, r = (v / W) | 0;
        const h = P[v * 3 + 1];
        const dep = 0.3 + Math.max(0, h - lowAround(ki[c], kj[r], 4));
        P.push(P[v * 3], h - dep, P[v * 3 + 2]);
        N.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
      }
      // both windings: the skirt is seen from whichever side the seam opens
      for (let k = 0; k < e.length - 1; k++) {
        const a = e[k], b = e[k + 1], sa = base + k, sb = base + k + 1;
        idx.push(a, sa, b, b, sa, sb, a, b, sa, b, sb, sa);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  };
  const group = new THREE.Group();
  group.name = 'ground';
  for (let bj = 0; bj < cuts.length - 1; bj++)
    for (let bi = 0; bi < cuts.length - 1; bi++) {
      const i0 = cuts[bi], i1 = cuts[bi + 1], j0 = cuts[bj], j1 = cuts[bj + 1];
      if (i1 <= i0 || j1 <= j0) continue;
      const lod = new THREE.LOD();
      lod.name = 'terrainBlock';
      const geos = [];
      for (let L = 0; L < LOD_D.length; L++) {
        const g = level(i0, i1, j0, j1, 1 << L);
        if (L > 0 && g.attributes.position.count === geos[L - 1].attributes.position.count) { g.dispose(); break; }
        geos.push(g);
      }
      const c = geos[0].boundingSphere.center;
      lod.position.copy(c);
      geos.forEach((g, L) => {
        const m = new THREE.Mesh(g, mat);
        m.position.copy(c).negate();
        m.receiveShadow = true;
        m.castShadow = false;
        m.name = 'terrain' + L;
        // three sorts opaque draws by material age before depth, and this material is made before the town's: drawn
        // last, the ground's costly shading is skipped by the depth test wherever a house, tree or plant already
        // covers it (the sky dome, at 1000, still draws after it)
        m.renderOrder = 900;
        lod.addLevel(m, LOD_D[L]);
        if (L === 0 && geos[1]) addMirrorStandIn(m, geos[1]);
      });
      group.add(lod);
    }
  return group;
}

export function createGroundMask() {
  const data = new Uint8Array(GROUND_RES * GROUND_RES * 4);
  const tex = new THREE.DataTexture(data, GROUND_RES, GROUND_RES, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  // paint a soft disc or box into a channel (0 trodden earth, 1 no grass under buildings, 2 worn tracks, 3 the
  // ground a building wears round itself)
  const paintBox = (cx, cz, hx, hz, yaw, ch, val, feather = 1.5) => {
    const s = GROUND_RES / (SITE * 2);
    const r = Math.hypot(hx, hz) + feather;
    const x0 = Math.max(0, Math.floor((cx - r + SITE) * s)), x1 = Math.min(GROUND_RES - 1, Math.ceil((cx + r + SITE) * s));
    const z0 = Math.max(0, Math.floor((cz - r + SITE) * s)), z1 = Math.min(GROUND_RES - 1, Math.ceil((cz + r + SITE) * s));
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const wx = i / s - SITE - cx, wz = j / s - SITE - cz;
        const lx = wx * c - wz * sn, lz = wx * sn + wz * c;
        const dx = Math.abs(lx) - hx, dz = Math.abs(lz) - hz;
        const d = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
        const k = THREE.MathUtils.clamp(1 - d / feather, 0, 1);
        const o = (j * GROUND_RES + i) * 4 + ch;
        data[o] = Math.max(data[o], Math.round(k * val * 255));
      }
    tex.needsUpdate = true;
    if (ch === 1) wear(cx, cz, hx, hz, yaw);
  };
  // A footprint wears the ground for ten metres round it, and people tread tracks out from its door (local +z, as
  // town.js sets its doorstep) and, now and then, from a back corner. Seeded by the place, so a repaint is the same
  const wear = (cx, cz, hx, hz, yaw) => {
    paintBox(cx, cz, hx, hz, yaw, 3, 1, 10);
    const R = seeded(Math.floor(cx * 7.31 + 1000) * 7919 + Math.floor(cz * 3.17 + 1000));
    R(); R();
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const track = (lx, lz, dx, dz, len, val) => {
      const amp = 0.5 + R() * 0.9, f = 0.18 + R() * 0.2, ph = R() * 6.28, bend = (R() - 0.5) * 0.05;
      for (let t = 0; t <= len; t += 0.35) {
        const off = amp * Math.sin(t * f + ph) - amp * Math.sin(ph) + bend * t * t;
        const px = lx + dx * t - dz * off, pz = lz + dz * t + dx * off;
        const v = val * Math.min(1, (len - t) / (len * 0.3));
        paintBox(cx + px * c + pz * sn, cz - px * sn + pz * c, 0, 0, 0, 2, v, 1.0);
      }
    };
    track((R() - 0.5) * hx * 0.6, hz + 2.0, 0, 1, 9 + R() * 8, 1);
    if (R() < 0.6) {
      const side = R() < 0.5 ? -1 : 1;
      track(side * (hx + 0.8), -hz * (0.2 + R() * 0.6), side, 0, 6 + R() * 7, 0.85);
    }
  };
  return { tex, data, paintBox };
}

// the maps, ground mask and site texture, for the other ground-level builders (canal stones) that main.js hands no maps
export const groundAssets = { tex: null, mask: null, siteTex: null };

// site.js's value noise, bit for bit, so the ground under the hill wood matches where the trees stand
const SITE_NOISE = /* glsl */ `
float siteHash(vec2 c){
  uint h = uint(int(c.x)) * 374761393u + uint(int(c.y)) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float(h ^ (h >> 16u)) / 4294967296.0;
}
float siteVnoise(vec2 q){
  vec2 i = floor(q), f = q - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = siteHash(i), b = siteHash(i + vec2(1.0, 0.0)), c = siteHash(i + vec2(0.0, 1.0)), d = siteHash(i + 1.0);
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}
float siteFbm(vec2 q){
  return siteVnoise(q) * 0.5 + siteVnoise(q * 2.1 + vec2(5.3, -1.7)) * 0.3 + siteVnoise(q * 4.3 + vec2(-2.9, 8.1)) * 0.2;
}
`;

export async function createTerrain(tex, mask, siteTex) {
  Object.assign(groundAssets, { tex, mask, siteTex });
  const xs = axis(SITE + 10, 0.7, 2600);
  const nx = xs.length;
  const pos = new Float32Array(nx * nx * 3);
  let k = 0;
  for (let j = 0; j < nx; j++) {
    if (due()) await breathe();
    for (let i = 0; i < nx; i++) {
      const x = xs[i], z = xs[j];
      pos[k++] = x; pos[k++] = heightAt(x, z); pos[k++] = z;
    }
  }
  await breathe();
  const idx = new Uint32Array((nx - 1) * (nx - 1) * 6);
  k = 0;
  for (let j = 0; j < nx - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b;
      idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  await breathe();

  const S = (id) => tex[id];
  const uniforms = {
    tGrassC: { value: S('grass_ground_diff') }, tGrassN: { value: S('grass_ground_nor') }, tGrassA: { value: S('grass_ground_arm') },
    tSpC: { value: S('sparse_grass_diff') }, tSpN: { value: S('sparse_grass_nor') },
    tDirtC: { value: S('dirt_diff') }, tDirtN: { value: S('dirt_nor') }, tDirtA: { value: S('dirt_arm') },
    tMudC: { value: S('brown_mud_leaves_01_diff') }, tMudN: { value: S('brown_mud_leaves_01_nor') },
    tMask: { value: mask.tex },
    tSite: { value: siteTex },
    uSite: { value: SITE },
    tPudRefl: PUDDLE_REFL.tex, uPudReflMat: PUDDLE_REFL.mat,
    ...fieldUniforms(),
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  patch(mat, {
    key: 'terrain',
    onShader: (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('cover *= smoothstep(-0.05, 0.25, vLrWP.y);', 'cover *= smoothstep(-0.05, 0.25, vLrWP.y) * trSnow;')
        .replace('lrAtmos(gl_FragColor.rgb, vLrWP)', '(gl_FragColor.rgb * vTAtT + vTAtIn)')
        .replace(/lrLamps\(vLrWP, lrNW, [0-9.]+\)/, 'vTLamp')
        .replace('roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.35, lrWetK);', 'roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.35, lrWetK * trWetGloss);');
    },
    snow: 1,
    wet: 0.7,
    uniforms,
    vertexHead: /* glsl */ `varying vec3 vGN; varying float vTAtT; varying vec3 vTAtIn; varying vec3 vTLamp; varying vec3 vFar;
${ATMOS}
${HOLLOW}
${LAMPS_GLSL}
${SITE_NOISE}`,
    fragHead: /* glsl */ `
      // how much of the snow stays on this bit of ground
      float trSnow = 1.0;
      varying vec3 vGN; varying float vTAtT; varying vec3 vTAtIn; varying vec3 vTLamp; varying vec3 vFar;
      uniform sampler2D tGrassC, tGrassN, tGrassA, tSpC, tSpN, tDirtC, tDirtN, tDirtA, tMudC, tMudN, tMask, tSite, tPudRefl; uniform mat4 uPudReflMat;
      uniform float uSite;
      vec3 trN; float trRough; float trFlood = 0.0; float rFurrow = 0.0; float trWetGloss = 0.0;
      ${SITE_NOISE}
      ${FIELD_GLSL}
      vec3 unpackN(vec3 t){ return t * 2.0 - 1.0; }
      // vegetable beds: raised beds between furrows, plants in two rows on each; kindV picks the crop
      // A bed (畦) is raised, its tilth crumbled into clods, with a furrow along each side; the plants stand in rows
      // on it, each its own size and shade, the soil showing between them. kindV picks the crop: greens (青菜),
      // glaucous cabbage, lettuce and onions, or seedlings just set out in fresh tilth
      vec3 vegBeds(vec2 L, vec2 p, float kindV, float bare, float px, vec3 soil, float wi, float hs){
        float bx = fract(L.x / 1.3) * 1.3;
        float bed = smoothstep(0.18, 0.3, bx) * smoothstep(1.3, 1.18, bx);
        float aa = smoothstep(0.03, 0.1, px);
        float clod = mix(lrNoise(p * 9.0 + hs) * 0.6 + lrNoise(p * 23.0) * 0.4, 0.5, aa);
        // the crown of the bed catches the light, its shoulders and the furrow fall into shade; worked soil is darker
        // and browner than a trodden path
        float crown = sin(3.1416 * clamp((bx - 0.18) / 1.0, 0.0, 1.0));
        vec3 tilth = soil * vec3(0.95, 0.92, 0.8) * mix(0.62, 1.0, bed * (0.55 + 0.45 * crown)) * (0.8 + 0.4 * clod);
        vec2 cq = vec2((bx - 0.45) / 0.45, L.y / 0.34);
        vec2 ci = vec2(floor(cq.x), floor(cq.y + 0.5 * floor(cq.x)));
        float ph = lrHash12(ci + hs * 13.0);
        vec2 cd = (vec2(fract(cq.x), fract(cq.y + 0.5 * floor(cq.x))) - 0.5 - (vec2(ph, fract(ph * 7.1)) - 0.5) * 0.35) * vec2(0.45, 0.34);
        float seedl = step(0.88, kindV);
        float r = mix(mix(0.1, 0.17, fract(ph * 3.7)), 0.06, seedl) * step(0.12 + 0.4 * seedl, ph);
        float plant = smoothstep(r, r * 0.6, length(cd)) * bed * step(0.0, cq.x) * step(cq.x, 2.0);
        vec3 vc = kindV < 0.35 ? vec3(0.04, 0.1, 0.025) : kindV < 0.6 ? vec3(0.085, 0.13, 0.07) : kindV < 0.88 ? vec3(0.08, 0.15, 0.038) : vec3(0.07, 0.13, 0.035);
        vc *= mix(0.75, 1.15, fract(ph * 11.3)) * mix(0.8, 1.1, lrNoise(p * 0.9 + hs));
        // the leaves shade their own middle
        vc *= mix(0.7, 1.0, smoothstep(0.0, r, length(cd)));
        plant = mix(plant, mix(0.36, 0.05, seedl) * (1.0 - bare), aa) * (1.0 - bare) * (1.0 - 0.45 * wi);
        // near by the grass draws the plants themselves
        plant *= smoothstep(26.0, 80.0, distance(cameraPosition, vLrWP));
        return mix(tilth, vc, plant);
      }
      // two scales of the same map, turned against each other, to break the repeat; the footprint is given, as it is
      // fetched inside a branch
      vec4 tex2G(sampler2D t, vec2 p, float s, vec2 gx, vec2 gy){
        const mat2 R = mat2(0.8, -0.6, 0.6, 0.8);
        float s2 = s * 2.7;
        return mix(textureGrad(t, p / s, gx / s, gy / s), textureGrad(t, R * p / s2 + 0.31, R * gx / s2, R * gy / s2), 0.38);
      }
    `,
    hooks: {
      // lying snow fills the furrows and drifts over the bunds: it settles by the lie of the land, not of every groove,
      // or each bund and path would draw a dark line across a white field
      preLight: /* glsl */ `
      if (uSnow > 0.001) {
        lrNW = normalize(mix(lrNW, vec3(0.0, 1.0, 0.0), 0.65 * uSnow));
        // and lies in long low drifts
        vec2 dq = vec2(vLrWP.x * 0.8 + vLrWP.z * 0.6, vLrWP.z * 0.8 - vLrWP.x * 0.6) * vec2(0.16, 0.42);
        float dr = lrNoise(dq), ds = 0.22 * uSnow;
        vec3 dn = vec3((dr - lrNoise(dq + vec2(0.25, 0.0))) * ds * 3.0, 0.0, (dr - lrNoise(dq + vec2(0.0, 0.25))) * ds * 3.0);
        lrNW = normalize(lrNW + dn);
        normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.65 * uSnow) + (viewMatrix * vec4(dn, 0.0)).xyz);
      }`,
      // the haze and the lanterns vary over metres, the ground's vertices are 0.7 m apart in the town: both are worked
      // out per vertex
      vertexPost: /* glsl */ `
      vGN = normalize(mat3(modelMatrix) * objectNormal);
      // the wood's edge and its clearings vary over a couple of hundred metres and the far vertices are tens of metres
      // apart, so trees.js's noise is taken here and interpolated
      vFar = vec3(0.5, 0.5, 0.0);
      if (dot(vLrWP.xz, vLrWP.xz) > 240.0 * 240.0) vFar = vec3(siteFbm(vLrWP.xz * 0.004), siteFbm(vec2(vLrWP.x * 0.0045 + 7.1, vLrWP.z * 0.0045 - 3.3)), siteFbm(vec2(vLrWP.x * 0.0052 - 14.2, vLrWP.z * 0.0052 + 6.7)));
      {
        vec3 av = vLrWP - cameraPosition;
        float ad = length(av);
        vec3 rd = av / max(ad, 1e-4);
        vec2 o = lrOptical2(cameraPosition, rd, ad);
        vTAtT = exp(-(o.x + o.y));
        vec3 fc = lrFogColor(rd);
        vTAtIn = mix(fc, lrMistColor(fc), o.y / max(o.x + o.y, 1e-5)) * (1.0 - vTAtT);
        if (dot(vLrWP.xz, vLrWP.xz) > 90000.0) { vec4 hw = lrHollowAir(vLrWP); vTAtT *= hw.a; vTAtIn = vTAtIn * hw.a + hw.rgb; }
        // every lamp in reach (lrLamps returns at once by day)
        vTLamp = lrLamps(vLrWP, vGN, 0.0);
      }`,
      map: /* glsl */ `
      {
        vec3 wp = vLrWP;
        vec2 p = wp.xz;
        float px = max(length(fwidth(p)), 1e-4);
        vec2 suv = (p + uSite) / (2.0 * uSite);
        float inSite = step(max(abs(p.x), abs(p.y)), uSite);
        vec4 m = texture2D(tMask, suv) * inSite;
        vec4 st = texture2D(tSite, suv);
        float nA = lrNoise(p * 0.05), nB = lrNoise(p * 0.21 + 3.0), nC = lrNoise(p * 0.011 - 7.0);
        float sp = uSeason.x, su = uSeason.y, au = uSeason.z, wi = uSeason.w;
        // fine detail fades to its mean once a pixel is too coarse to hold it
        float fineK = 1.0 - smoothstep(0.04, 0.16, px);
        vec2 gx = dFdx(p), gy = dFdy(p);
        // past the fields the hill wood's ground is all there is to draw: the meadow, the town and the fields under it
        // are not worked out
        float rr = length(p);
        float farK = smoothstep(255.0, 330.0, rr);
        vec3 col = vec3(0.0), nT = vec3(0.0, 0.0, 1.0);
        float trod = 0.0, silt = 0.0, laneK = 0.0, wetBand = 0.0, flood = 0.0;
        if (farK < 1.0) {

        // the maps' grain goes sub-pixel with distance: first their relief (a flat normal), then their colour (the
        // mean, from the last mip). Each is fetched only while it still shows, which is most of the far view's cost
        float cFar = smoothstep(0.12, 0.24, px), nFar = smoothstep(0.05, 0.1, px);
        vec3 gC = textureLod(tGrassC, vec2(0.5), 16.0).rgb, sC = textureLod(tSpC, vec2(0.5), 16.0).rgb;
        vec3 gM = gC, sM = sC;
        vec3 dC = textureLod(tDirtC, vec2(0.5), 16.0).rgb, mC = textureLod(tMudC, vec2(0.5), 16.0).rgb;
        if (cFar < 1.0) {
          gC = mix(tex2G(tGrassC, p, 3.2, gx, gy).rgb, gC, cFar);
          sC = mix(tex2G(tSpC, p, 3.6, gx, gy).rgb, sC, cFar);
          dC = mix(tex2G(tDirtC, p, 2.6, gx, gy).rgb, dC, cFar);
          mC = mix(tex2G(tMudC, p, 3.0, gx, gy).rgb, mC, cFar);
        }
        vec3 gNn = vec3(0.0, 0.0, 1.0), sNn = gNn, dNn = gNn, mNn = gNn;
        if (nFar < 1.0) {
          gNn = mix(unpackN(tex2G(tGrassN, p, 3.2, gx, gy).rgb), gNn, nFar);
          sNn = mix(unpackN(tex2G(tSpN, p, 3.6, gx, gy).rgb), sNn, nFar);
          dNn = mix(unpackN(tex2G(tDirtN, p, 2.6, gx, gy).rgb), dNn, nFar);
          mNn = mix(unpackN(tex2G(tMudN, p, 3.0, gx, gy).rgb), mNn, nFar);
        }

        // meadow: lush and sparse grass in drifts, clover in rounder patches, coloured by the season
        float lush = smoothstep(0.35, 0.65, nA * 0.7 + nC * 0.5);
        vec3 meadow = mix(sC, gC, lush);
        vec3 nMead = mix(sNn, gNn, lush);
        float lum = dot(meadow, vec3(0.3, 0.55, 0.15));
        meadow = mix(vec3(lum), meadow, 1.45) * vec3(0.82, 1.08, 0.58);
        // what the eye still reads from a distance: damp hollows deeper green, dry rises paler and yellower, and the
        // sward broken into tussocks a few metres across
        meadow *= mix(vec3(1.1, 1.04, 0.86), vec3(0.8, 0.9, 0.86), nC) * (0.8 + 0.4 * nB);
        float clover = smoothstep(0.58, 0.7, lrNoise(p * 0.33 + 4.1) * 0.7 + lrNoise(p * 1.4) * 0.3);
        meadow = mix(meadow, meadow * vec3(0.78, 0.98, 0.9), clover * 0.6);
        // The growing sward takes its colour from grass.js's blades, not the maps (they only lend it their grain), and
        // the same fields: hue drifting from blue-green to olive, dry patches gone to seed, thin patches where moss
        // (damp) or bare earth (dry) shows, clover bluer and lower
        float hue = nA * 0.6 + nB * 0.4;
        float dryM = smoothstep(0.6, 0.74, lrNoise(p * 0.045 + 3.0) * 0.7 + nB * 0.3);
        float thinM = smoothstep(0.6, 0.78, lrNoise(p * 0.13 + 21.0) * 0.8 + nB * 0.2);
        vec3 mTex = mix(sC, gC, lush), mMean = mix(sM, gM, lush);
        float detL = dot(mTex, vec3(0.3, 0.55, 0.15)) / max(dot(mMean, vec3(0.3, 0.55, 0.15)), 1e-3);
        vec3 sward = mix(vec3(0.033, 0.098, 0.012), vec3(0.077, 0.115, 0.009), hue) * mix(vec3(detL), mTex / max(mMean, vec3(1e-3)), 0.35);
        sward *= 0.8 + 0.4 * nB;
        sward = mix(sward, vec3(0.2, 0.165, 0.085), dryM * 0.45);
        vec3 thinC = mix(mix(vec3(0.03, 0.05, 0.018), vec3(0.06, 0.085, 0.026), nB), dC * vec3(0.62, 0.6, 0.55), smoothstep(0.42, 0.62, hue));
        sward = mix(sward, thinC, thinM * 0.75);
        sward = mix(sward, sward * vec3(0.8, 1.0, 1.02), clover * 0.6);
        // a few tiny flowers in the sward, white clover heads mostly, some yellow and violet
        {
          vec2 fq = p * 9.0;
          vec2 fi = floor(fq), ff = fract(fq) - 0.5;
          float fh = lrHash12(fi + 3.3);
          float fd = 0.01 + 0.05 * clover;
          float fl = smoothstep(0.2, 0.08, length(ff - (vec2(fh, fract(fh * 7.7)) - 0.5) * 0.6)) * step(fh, fd);
          fl = mix(fl, fd * 0.12, 1.0 - fineK);
          vec3 fcol = fract(fh * 31.0) < 0.6 ? vec3(0.8, 0.8, 0.75) : (fract(fh * 17.0) < 0.6 ? vec3(0.8, 0.62, 0.08) : vec3(0.5, 0.35, 0.65));
          sward = mix(sward, fcol, fl * (sp + su * 0.6) * 0.85);
        }
        vec3 spring = sward * vec3(1.0, 1.04, 0.95);
        vec3 summer = sward * vec3(0.92, 0.95, 0.82);
        vec3 autumn = mix(meadow, vec3(lum) * vec3(1.35, 1.12, 0.62), 0.6);
        vec3 winter = mix(meadow, vec3(lum) * vec3(1.12, 1.02, 0.86), 0.75) * 0.9;
        meadow = spring * sp + summer * su + autumn * au + winter * wi;

        // worn earth: trodden ground the town paints, and bare patches in the meadow
        float bare = smoothstep(0.74, 0.86, nB * 0.6 + nA * 0.4) * 0.6;
        // round a building the sward is worn short and broken, and tracks are trodden out from it (town.js paints
        // the footprints; paintBox spreads them into these two channels)
        float worn = m.a * m.a, track = smoothstep(0.3, 0.6, m.b + (nB - 0.5) * 0.3);
        meadow = mix(meadow, mix(sC * vec3(0.7, 0.75, 0.6), dC, 0.5), worn * smoothstep(0.42, 0.62, nB) * 0.5 * (sp + su));
        trod = clamp(m.r + bare * 0.55 + track * 0.9, 0.0, 1.0);
        trod = smoothstep(0.15, 0.75, trod + (nB - 0.5) * 0.35);
        float h = wp.y;
        silt = smoothstep(0.55, 0.05, h + (nB - 0.5) * 0.3);
        col = mix(meadow, dC, trod);
        nT = mix(nMead, dNn, trod);
        // the foot of every wall: damp, moss creeping out over the earth, and what falls from a roof (tile shards,
        // pebbles, leaves) within a stride of it
        if (m.g + m.r > 0.01) {
          float foot = smoothstep(0.02, 0.25, m.g) * (1.0 - smoothstep(0.55, 0.95, m.g));
          float near = smoothstep(0.25, 0.6, m.r) * (1.0 - smoothstep(0.5, 0.9, m.g));
          float mossN = lrNoise(p * 2.3 + 1.0) * 0.6 + lrNoise(p * 7.0) * 0.4;
          vec3 moss = mix(vec3(0.05, 0.08, 0.025), vec3(0.11, 0.15, 0.04), mossN);
          col = mix(col, moss, clamp(foot * 1.2 + near * smoothstep(0.55, 0.75, mossN) * 0.5, 0.0, 1.0) * (1.0 - wi * 0.3));
          col *= 1.0 - 0.25 * foot;
          vec2 dq = p * 6.0;
          vec2 di = floor(dq), df = fract(dq) - 0.5;
          float dh = lrHash12(di + 7.1);
          float da = dh * 6.28;
          vec2 dd = mat2(cos(da), -sin(da), sin(da), cos(da)) * (df - (vec2(dh, fract(dh * 5.3)) - 0.5) * 0.5);
          float shard = step(abs(dd.x), 0.12) * step(abs(dd.y), 0.07) * step(dh, 0.22) * near;
          shard = mix(shard, 0.22 * 0.03 * near, 1.0 - fineK);
          col = mix(col, fract(dh * 9.0) < 0.5 ? vec3(0.07, 0.07, 0.075) : vec3(0.32, 0.28, 0.22), shard);
        }
        col = mix(col, mC * vec3(0.62, 0.64, 0.58), silt);
        nT = mix(nT, mNn, silt);
        // the strip the lanes and canal walls stand on: dark soil and moss, seen in the joints between the slabs
        laneK = inSite * smoothstep(0.5, 0.9, st.g) * smoothstep(0.3, 0.6, h);
        if (laneK > 0.0) {
          float mossN = lrNoise(p * 3.1 + 5.0) * 0.6 + lrNoise(p * 11.0) * 0.4;
          vec3 jointC = mix(dC * vec3(0.32, 0.3, 0.26), mix(vec3(0.05, 0.075, 0.02), vec3(0.12, 0.15, 0.04), mossN), smoothstep(0.4, 0.6, mossN));
          col = mix(col, jointC, laneK);
          nT = mix(nT, dNn, laneK);
        }
        // a darker wet band where the shore meets the water
        wetBand = smoothstep(0.7, 0.05, h) * smoothstep(-0.4, 0.05, h);
        col *= 1.0 - 0.35 * wetBand;
        // kitchen gardens on the town's spare ground, clear of the lanes, the walls and the shore
        float gw = inSite * (1.0 - smoothstep(0.05, 0.3, st.a)) * (1.0 - smoothstep(0.01, 0.08, st.g)) * (1.0 - smoothstep(0.05, 0.2, m.g))
          * (1.0 - smoothstep(0.2, 0.5, m.r)) * (1.0 - smoothstep(0.1, 0.3, st.b)) * (1.0 - silt);
        if (gw > 0.01) {
          vec4 G = lrGarden(p, gw);
          if (G.x > 0.01) {
            vec3 soilG = mix(dC, vec3(dot(dC, vec3(0.33))), 0.5) * vec3(0.48, 0.44, 0.38);
            vec3 gc = vegBeds(lrGL, p, G.y, G.z, px, soilG, wi, G.y * 9.0);
            float sw = 2.8 + 2.6 * fract(lrPlotH2 * 3.7);
            gc = mix(mix(soilG, meadow, 0.6), gc, smoothstep(0.15, 0.55, min(lrEdge, min(lrGL.y, sw - lrGL.y)) + (lrNoise(p * 1.7) - 0.5) * 0.7));
            gc = mix(gc, mix(dC * vec3(0.9, 0.86, 0.78), meadow, 0.25), G.w);
            col = mix(col, gc, G.x);
            nT = mix(nT, dNn, G.x * 0.6);
          }
        }
        // the farmland
        float fw = mix(1.0, st.a, inSite) * (1.0 - smoothstep(250.0, 320.0, length(p)));
        fw *= (1.0 - smoothstep(0.2, 0.6, m.g)) * (1.0 - smoothstep(0.3, 0.8, m.r)) * (1.0 - silt);
        flood = 0.0;
        if (fw > 0.01) {
          vec4 F = lrField(p, fw);
          float rot = F.x, hs = F.w, h2 = lrPlotH2;
          float e = lrEdge;
          float patchN = lrNoise(p * 0.12 + hs * 17.0) * 0.6 + lrNoise(p * 0.45 - hs * 9.0) * 0.4;
          // what still reads from far off: mottling a few metres across, and the planting lines along the strip
          float midN = lrNoise(p * 0.33 + hs * 3.0) * 0.65 + lrNoise(p * 0.9 - hs * 4.0) * 0.35;
          float lines = lrRowsAA(lrL.x + lrNoise(p * 0.2) * 0.4, 1.7 + hs, px * 0.5);
          // Jiangnan paddy soil is a grey-brown clay, not red: half the dirt texture's hue is taken out
          vec3 soil = mix(dC, vec3(dot(dC, vec3(0.33))), 0.5) * vec3(0.48, 0.44, 0.38);
          vec2 wd = normalize(uWind.xy);
          // wind rolling over a standing crop as lighter bands
          float sheen = smoothstep(0.5, 0.85, lrNoise(vec2(dot(p, wd) * 0.07 - uTime * 0.22, dot(p, vec2(-wd.y, wd.x)) * 0.025))) * (0.3 + uWind.z);
          float tall = 0.0;
          vec3 fc = col;
          // crops by rotation and season; each season's look is a function, blended by the season weights
          // uSeason is uniform, so branching on it is free and skips the seasons not on screen
          float grainN = su + au > 0.001 ? mix(lrNoise(p * 2.7 + hs * 5.0), 0.5, 1.0 - fineK) : 0.5;
          vec3 rice = vec3(0.0);
          if (su > 0.001) {
            rice = mix(vec3(0.041, 0.103, 0.017), vec3(0.073, 0.146, 0.025), clamp(h2 * 0.5 + patchN * 0.6, 0.0, 1.0));
            rice *= (0.82 + 0.3 * midN) * (0.88 + 0.16 * lines);
            rice *= mix(0.86, 1.06, grainN) * (1.0 + 0.22 * sheen);
          }
          vec3 stubble = vec3(0.0), autumnRice = vec3(0.0);
          float tallAu = 0.0;
          if (au + wi > 0.001) {
            float rows3 = lrRowsAA(lrL.x, 0.3, px);
            stubble = mix(soil * 1.05, vec3(0.38, 0.31, 0.17), 0.4 + 0.35 * (rows3 - 0.5) * 2.0 * fineK);
            // straw left in windrows, and green regrowth from the cut stools in the damper patches
            stubble *= 0.8 + 0.35 * lines;
            stubble = mix(stubble, vec3(0.11, 0.16, 0.05), 0.4 * smoothstep(0.55, 0.8, midN));
          }
          vec3 gold = vec3(0.0);
          if (au > 0.001) {
            gold = mix(vec3(0.44, 0.31, 0.065), vec3(0.6, 0.45, 0.12), clamp(h2 * 0.5 + patchN * 0.6, 0.0, 1.0));
            gold *= mix(0.86, 1.06, grainN) * (1.0 + 0.18 * sheen);
            // half the ripe plots are already cut: stubble with straw laid in rows
            autumnRice = mix(gold, stubble, step(0.62, h2));
            tallAu = mix(1.0, 0.1, step(0.62, h2));
          }
          // a rice plot the town farms, in autumn: reaped up the strip, stubble behind the reapers, the crop standing ahead
          float tp = rot == 0.0 || rot == 1.0 || rot == 3.0 ? lrTend(p, hs) : -1.0;
          float tDone = tp >= 0.0 ? lrWorkDone(tp, hs) : 0.0;
          if (tp >= 0.0 && au > 0.001) {
            autumnRice = mix(gold, stubble, tDone);
            tallAu = mix(1.0, 0.1, tDone);
          }
          if (rot == 0.0) {
            // rapeseed in flower: a mass of yellow racemes over green, in clumps, a little different plot to plot
            vec3 bloom = vec3(0.0), seedlings = vec3(0.0);
            if (sp > 0.001) {
            float c0 = lrNoise(p * 0.3 + hs * 7.0);
            float c1 = mix(lrNoise(p * 1.9 + hs * 31.0), 0.5, smoothstep(0.08, 0.3, px));
            float c2 = mix(lrNoise(p * 6.1 - hs * 13.0), 0.5, 1.0 - fineK);
            float flower = smoothstep(0.25, 0.62, c1 * 0.55 + c2 * 0.3 + c0 * 0.25);
            vec3 yel = mix(vec3(0.62, 0.45, 0.02), vec3(0.72, 0.57, 0.045), h2) * (0.82 + 0.3 * c0);
            vec3 gap = mix(vec3(0.08, 0.13, 0.02), vec3(0.16, 0.2, 0.035), c0);
            // close to, the eye sees down between the plants into their shade; far off, the mean of the canopy
            // (and there a plot still opens in drifts a few metres wide, where the sowing took or the flower is over)
            float drift = lrNoise(p * vec2(0.42, 0.42) + hs * 3.0) * 0.6 + lrNoise(p * 1.1 - hs * 9.0) * 0.4;
            float openK = mix(0.32 + 0.68 * flower, 0.36 + 0.5 * smoothstep(0.28, 0.66, drift), 1.0 - fineK) * (0.82 + 0.3 * smoothstep(0.2, 0.75, midN));
            bloom = mix(gap, yel, clamp(openK, 0.0, 1.0)) * (1.0 + 0.12 * sheen) * (0.86 + 0.18 * lines);
            }
            if (wi > 0.001) {
              float rowsW = lrRowsAA(lrL.x, 0.45, px);
              seedlings = mix(soil, vec3(0.1, 0.19, 0.04), smoothstep(0.6, 0.25, rowsW) * 0.85);
            }
            fc = bloom * sp + rice * su + autumnRice * au + seedlings * wi;
            tall = 1.1 * sp + 0.9 * su + tallAu * au;
          } else if (rot == 1.0) {
            // spring: most paddies flooded and planted out in a grid of seedling tufts, some still bare water, the rest
            // under milk vetch (紫云英) in flower before it is ploughed in
            vec3 spr = vec3(0.0);
            float sprFlood = 0.0;
            if (sp < 0.001) {
            } else if (h2 < 0.42) {
              vec2 gq = vec2(lrL.x / 0.25, lrL.y / 0.2);
              vec2 gd = (fract(gq) - 0.5) * vec2(0.25, 0.2);
              float tuft = smoothstep(0.05, 0.025, length(gd)) * step(0.12, h2);
              // from afar the tufts run together into a green breath over the water, in the rows they were set out in
              float veil = (0.2 + 0.22 * patchN + 0.1 * (lrRowsAA(lrL.x, 1.5, px) - 0.5)) * step(0.12, h2);
              tuft = mix(tuft, mix(0.08 * step(0.12, h2), veil, smoothstep(0.05, 0.16, px)), smoothstep(0.012, 0.035, px));
              vec3 mud = mix(vec3(0.09, 0.085, 0.055), vec3(0.13, 0.12, 0.075), patchN);
              spr = mix(mud, vec3(0.16, 0.28, 0.05), tuft);
              // a band of wet mud along the bunds where the water is shallow
              float margin = smoothstep(0.2, 0.5, e + (patchN - 0.5) * 0.25);
              sprFlood = (1.0 - tuft * 1.4) * margin;
              spr = mix(soil * 0.7, spr, margin);
            } else if (h2 < 0.62) {
              // ploughed and harrowed, water standing in the furrows
              float fur = lrRowsAA(lrL.x + lrNoise(p * 0.6) * 0.15, 0.55, px);
              float wetF = smoothstep(0.35, 0.15, fur) * fineK + (1.0 - fineK) * 0.3;
              spr = mix(soil * vec3(1.15, 1.05, 0.95) * (0.85 + 0.3 * fur), vec3(0.11, 0.1, 0.075), wetF * 0.6);
              sprFlood = wetF * 0.8 * smoothstep(0.3, 0.6, e);
            } else {
              float fl = mix(smoothstep(0.64, 0.82, lrNoise(p * 7.0 + hs * 3.0) * 0.6 + lrNoise(p * 23.0) * 0.4), 0.22, 1.0 - fineK);
              fl *= smoothstep(0.25, 0.7, midN);
              vec3 green = mix(vec3(0.052, 0.115, 0.03), vec3(0.085, 0.155, 0.042), patchN);
              fl = mix(fl, 0.5 + 0.5 * midN, 1.0 - fineK);
              spr = mix(green, vec3(0.34, 0.15, 0.27), fl * mix(0.14, 0.62, step(0.76, h2)));
            }
            // a paddy the town farms, in spring: flooded whole and planted out row by row behind the line of planters
            if (tp >= 0.0 && sp > 0.001) {
              float done = tDone;
              float margin = smoothstep(0.2, 0.5, e + (patchN - 0.5) * 0.25);
              {
                vec2 gq = vec2(lrL.x / 0.25, lrL.y / 0.2);
                vec2 gd = (fract(gq) - 0.5) * vec2(0.25, 0.2);
                float veil = 0.2 + 0.22 * patchN + 0.1 * (lrRowsAA(lrL.x, 1.5, px) - 0.5);
                float tuft = mix(smoothstep(0.05, 0.025, length(gd)), mix(0.08, veil, smoothstep(0.05, 0.16, px)), smoothstep(0.012, 0.035, px)) * done;
                // the puddled field before planting: thin muddy water, grey-brown, not a black sheet
                vec3 mud = mix(vec3(0.11, 0.1, 0.07), vec3(0.15, 0.135, 0.095), patchN);
                // the harrow's last combing shows faintly through it, and a clod it missed stands out of the water here and there
                float comb = lrRowsAA(lrL.x + lrNoise(p * 0.33) * 0.7, 0.36, px);
                vec2 pr = mat2(0.8, 0.6, -0.6, 0.8) * p;
                float clod = lrNoise(p * 0.45 + hs * 5.0) * 0.32 + lrNoise(pr * 2.7) * 0.26 + lrNoise(p * 7.3) * 0.24 + lrNoise(pr * 17.0) * 0.18;
                float ridge = smoothstep(0.635, 0.72, clod) * (1.0 - done);
                mud *= mix(1.0, 0.95 + 0.1 * comb, 1.0 - done);
                mud = mix(mud, mix(vec3(0.075, 0.066, 0.048), vec3(0.125, 0.11, 0.08), lrNoise(p * 31.0)), ridge * 0.9);
                spr = mix(soil * 0.7, mix(mud, vec3(0.16, 0.28, 0.05), tuft), margin);
                sprFlood = (1.0 - tuft * 1.4) * (1.0 - ridge * 0.9) * margin * mix(0.95, 1.0, done);
              }
            }
            float winFlood = step(0.72, h2);
            vec3 win = mix(stubble * 0.85, vec3(0.07, 0.07, 0.055), winFlood);
            fc = spr * sp + rice * vec3(0.95, 1.0, 1.05) * su + autumnRice * au + win * wi;
            flood = sprFlood * sp + winFlood * wi * smoothstep(0.25, 0.5, e);
            tall = 0.15 * sp + 0.9 * su + tallAu * au;
          } else if (rot == 2.0) {
            fc = vegBeds(lrL, p, fract(h2 * 7.3), step(0.86, h2), px, soil, wi, hs);
            // weeds and gaps fray the plot's margin (grass.js frays its blades by the same noise)
            fc = mix(mix(soil, meadow, 0.6), fc, smoothstep(0.15, 0.55, e + (lrNoise(p * 1.7) - 0.5) * 0.7));
            tall = 0.3;
          } else if (rot == 3.0) {
            // wheat: blue-green fine rows in spring, then rice like its neighbours
            float rw = sp + wi > 0.001 ? lrRowsAA(lrL.x, 0.22, px) : 0.5;
            vec3 wheat = mix(vec3(0.11, 0.2, 0.05), vec3(0.17, 0.27, 0.07), patchN) * (0.86 + 0.24 * midN) * mix(0.82, 1.0, rw * fineK + (1.0 - fineK) * 0.5) * (1.0 + 0.25 * sheen);
            vec3 wseed = mix(soil, vec3(0.1, 0.18, 0.06), smoothstep(0.55, 0.3, rw) * 0.7);
            fc = wheat * sp + rice * su + autumnRice * au + wseed * wi;
            tall = 0.8 * sp + 0.9 * su + tallAu * au;
          } else if (rot == 4.0) {
            // mulberry (the pollards stand on it: mulberry.js): hoed soil and weeds between the rows; far off, where they are
            // no longer drawn, rows of round crowns, each throwing a shadow away from the sun
            float rp = 2.2, bp = 1.25;
            vec2 sh = -uSunDir.xz / max(uSunDir.y, 0.25) * 0.6;
            vec2 bq = vec2(lrL.x / rp, lrL.y / bp);
            vec2 bd = (fract(bq) - 0.5) * vec2(rp, bp);
            vec2 bs = (fract(bq - vec2(sh.x, sh.y) / vec2(rp, bp)) - 0.5) * vec2(rp, bp);
            float leafy = 1.0 - wi * 0.85 - au * 0.25;
            float r0 = mix(0.12, 0.55, leafy) * (0.85 + 0.3 * lrHash12(floor(bq) + hs));
            float bush = smoothstep(r0, r0 - 0.12, length(bd));
            float shadow = smoothstep(r0 + 0.1, r0 - 0.2, length(bs)) * (1.0 - bush);
            float meanB = 3.14 * r0 * r0 / (rp * bp);
            bush = mix(bush, meanB, smoothstep(0.08, 0.3, px));
            shadow = mix(shadow, meanB * 0.6, smoothstep(0.08, 0.3, px));
            vec3 under = mix(meadow * 0.8, soil, 0.4);
            vec3 leaves = mix(vec3(0.05, 0.12, 0.025), vec3(0.1, 0.2, 0.04), lrNoise(p * 3.0)) * (sp * 1.05 + su + au * vec3(1.3, 1.1, 0.6)) + vec3(0.2, 0.15, 0.1) * wi;
            float mbFar = smoothstep(95.0, 135.0, distance(cameraPosition, wp));
            // under the rows: shade, last year's leaves, the earth hoed up to the feet
            float mbRow = 1.0 - smoothstep(0.15, 0.75, abs(bd.x) + (midN - 0.5) * 0.3);
            vec3 mbBed = mix(mix(meadow * 0.85, soil, 0.35 + 0.4 * wi), soil * 0.7, mbRow * 0.75);
            mbBed = mix(mbBed, vec3(0.3, 0.21, 0.05), step(0.62, lrNoise(p * 9.0)) * mbRow * au * 0.6);
            fc = mix(mbBed, mix(under * (1.0 - 0.45 * shadow), leaves, bush), mbFar);
            tall = 0.4;
          } else {
            fc = meadow * vec3(1.05, 1.0, 0.9);
          }
          // no two plots quite the same: sown a week apart, manured differently, greener or yellower
          fc *= (0.86 + 0.28 * fract(h2 * 13.7)) * mix(vec3(1.05, 1.02, 0.86), vec3(0.94, 1.0, 1.06), fract(hs * 7.1));
          // rapeseed and wheat stand on raised beds with a drainage furrow (墒沟) every couple of metres: from afar the
          // plots are pinstriped. Rice keeps fainter lanes where the planters worked along the strip
          {
            float bedW = 1.7 + 0.9 * fract(h2 * 3.1);
            float fd = abs(fract(lrL.x / bedW + 0.5) - 0.5) * bedW;
            float fw2 = 0.13 + 0.5 * px;
            float furrow = mix(1.0 - smoothstep(fw2 - 0.6 * px - 0.02, fw2, fd), 0.26 / bedW, smoothstep(0.3, 0.6, px / bedW));
            float bedK = rot == 0.0 ? sp + wi : (rot == 3.0 ? sp + wi : 0.0);
            fc = mix(fc, mix(soil * 0.55, fc * 0.35, 0.5 * sp), furrow * bedK * mix(0.85, 0.5, smoothstep(0.06, 0.22, px)));
            fc *= 1.0 - 0.07 * furrow * (su + au) * step(rot, 3.5);
            rFurrow = furrow * bedK;
          }
          // a slow patchiness inside every plot, so no plot is one flat colour
          fc *= 0.8 + 0.4 * patchN;
          fc *= 0.9 + 0.2 * smoothstep(0.2, 0.8, midN);
          float thin = (1.0 - smoothstep(0.3, 1.6, e + (midN - 0.5) * 0.8)) * step(rot, 3.5) * step(0.5, tall);
          fc = mix(fc, mix(soil * 1.1, meadow, 0.5), thin * 0.35);
          fc = mix(fc, fc * vec3(1.06, 1.0, 0.86), smoothstep(0.55, 0.85, midN) * 0.5);
          // standing crops round off at their edges: the shoulder turns toward the bund, and the base of the wall of
          // stems sits in its own shade
          float shoulder = (1.0 - smoothstep(0.25, 0.25 + tall * 1.1, e)) * smoothstep(0.15, 0.3, e) * smoothstep(0.2, 0.5, tall);
          fc *= 1.0 - 0.3 * (1.0 - smoothstep(0.25, 0.45, e)) * smoothstep(0.2, 0.6, tall);
          // near by, the crop the grass draws stands over this ground and shades it
          {
            float under = (rot == 0.0 && sp > 0.5 ? 1.0 - smoothstep(14.0, 44.0, distance(cameraPosition, vLrWP)) : 1.0 - smoothstep(30.0, 85.0, distance(cameraPosition, vLrWP))) * (1.0 - wi) * clamp(tall * 1.3, 0.0, 1.0);
            if (rot == 1.0 && h2 >= 0.62 && tp < 0.0) under = max(under, sp * (1.0 - smoothstep(30.0, 85.0, distance(cameraPosition, vLrWP))));
            vec3 floor_ = mix(soil * 0.5, fc * 0.3, 0.45) * (0.6 + 0.8 * lrNoise(p * 19.0));
            fc = mix(fc, floor_, under * 0.88);
          }
          // where it is trodden or cleared nothing grows (grass.js), so no crop is painted there either
          fc = mix(mix(soil * 1.1, meadow, 0.45), fc, (1.0 - smoothstep(0.3, 0.7, m.g)) * (1.0 - smoothstep(0.15, 0.6, m.r)));
          col = mix(col, fc, F.z);
          nT = mix(nT, normalize(vec3(lrEdgeN.x * shoulder * 1.4, lrEdgeN.y * shoulder * 1.4, 1.0)), F.z);
          flood *= F.z;
          // bunds: a raised strip of grass, a trodden line along its crown, both slopes catching the light
          float bundK = clamp(F.y, 0.0, 1.0) * (1.0 - step(1.5, F.y));
          float crown = 1.0 - smoothstep(0.03, 0.1, e);
          vec3 bundC = mix(meadow * vec3(1.05, 1.08, 0.95), dC * 0.85, crown * 0.6);
          // next to a tall crop the bund lies in its shade
          bundC *= 1.0 - 0.3 * smoothstep(0.3, 0.9, tall) * smoothstep(0.05, 0.25, e);
          col = mix(col, bundC, bundK * 0.9);
          float slope = smoothstep(0.05, 0.2, e) * (1.0 - smoothstep(0.24, 0.32, e));
          // a field under snow is not a white sheet: the stubble and the beds stand through it in their rows, thinner on
          // some plots than on others, the wind has the bunds' flanks half bare, and a flooded plot keeps its dark water
          if (uSnow > 0.01) {
            float thin = 0.35 + 0.65 * fract(h2 * 5.7);
            float poke = smoothstep(0.4, 0.95, lines * 0.62 + midN * 0.5) * mix(0.8, 1.0, fineK);
            trSnow = 1.0 - F.z * max(poke * thin * 0.78, smoothstep(0.35, 0.75, flood) * 0.9);
            trSnow *= 1.0 - bundK * (0.5 * slope + 0.3 * crown) * smoothstep(0.3, 0.7, patchN + 0.2);
          }
          nT = mix(nT, normalize(vec3(-lrEdgeN.x * 0.9, -lrEdgeN.y * 0.9, 1.0)), bundK * slope);
          // block edges: a footpath of bare earth between grass verges, or a ditch of still water between grassy banks
          float be = lrBlockE;
          // far off and low, a path or a ditch is narrower than the pixel's footprint: drawn at full strength it would
          // break into dashes, so it is widened to the footprint and given its true share of it
          float lineK = min(1.0, 3.4 / (3.4 + 2.0 * px));
          float edgeK = fw * (1.0 - smoothstep(1.4, 1.7 + px, be)) * lineK;
          if (edgeK > 0.0) {
            vec3 pathC = mix(dC * vec3(0.95, 0.9, 0.82), meadow, smoothstep(0.35, 0.7, be + (nB - 0.5) * 0.3));
            vec3 ditchC = mix(vec3(0.05, 0.06, 0.04), mix(meadow * 0.8, mC * 0.5, smoothstep(0.9, 0.55, be)), smoothstep(0.45, 0.6 + px, be));
            col = mix(col, lrDitch > 0.5 ? ditchC : pathC, edgeK);
            float wat = (1.0 - smoothstep(0.45, 0.6 + px, be)) * min(1.0, 1.2 / (1.2 + 2.0 * px)) / lineK;
            flood = mix(flood, lrDitch * wat, edgeK);
            if (uSnow > 0.01) trSnow *= 1.0 - edgeK * (lrDitch > 0.5 ? 0.85 * wat : 0.5 * smoothstep(0.25, 0.7, 1.0 - be + (nB - 0.5) * 0.5));
          }
        }
        }
        // past the fields: the hill wood (trees.js plants it with the same edge and clearing noise). Under its canopy
        // the ground is in deep shade; its clearings and the strip between the last fields and the wood are rough
        // grass broken by scrub
        if (farK > 0.0) {
          float fEdge = smoothstep(340.0, 470.0, rr + (vFar.x - 0.5) * 220.0);
          float fOpen = smoothstep(0.3, 0.42, vFar.y);
          vec3 gn = normalize(vGN);
          float slope = sqrt(max(1.0 - gn.y * gn.y, 0.0)) / max(gn.y, 0.05);
          float woodK = smoothstep(0.22, 0.5, fEdge * fOpen * (1.0 - 0.8 * smoothstep(0.55, 1.05, slope)));
          float sN = lrNoise(p * 0.045 + 3.0) * 0.55 + lrNoise(p * 0.16 - 1.0) * 0.3 + lrNoise(p * 0.6) * 0.15;
          vec3 rough = vec3(0.1, 0.16, 0.045) * sp + vec3(0.085, 0.14, 0.04) * su + vec3(0.17, 0.15, 0.07) * au + vec3(0.13, 0.12, 0.08) * wi;
          rough *= 0.85 + 0.3 * nB;
          vec3 scrub = vec3(0.04, 0.07, 0.028) * (sp + su) + vec3(0.075, 0.06, 0.03) * au + vec3(0.06, 0.065, 0.04) * wi;
          // scrub thickens toward the wood's edge
          float scrubK = smoothstep(0.5, 0.68, sN + 0.25 * fEdge);
          vec3 farC = mix(rough, scrub, scrubK * 0.85);
          farC = mix(farC, vec3(0.03, 0.05, 0.025), woodK);
          vec3 farN = vec3((sN - 0.5) * 0.8, (nB - 0.5) * 0.8, 1.0);
          // tea gardens on the easy lower slopes (hills.js keeps its trees off them): clipped rows along the contour, each
          // round-backed, the path between two rows in its shade
          float tea = smoothstep(0.585, 0.61, vFar.z) * smoothstep(0.5, 0.4, slope) * smoothstep(0.07, 0.13, slope) * smoothstep(1150.0, 1000.0, rr) * smoothstep(350.0, 380.0, rr);
          if (tea > 0.001) {
            float row = (wp.y + (lrNoise(p * 0.021) - 0.5) * 1.3) / mix(0.55, 1.3, smoothstep(0.08, 0.4, slope));
            float rw = fwidth(row), rk = 1.0 - smoothstep(0.28, 0.75, rw), f = fract(row) - 0.5;
            float back = smoothstep(0.42 + rw * 0.5, 0.3 - rw * 0.5, abs(f)) * smoothstep(0.2, 0.34, lrNoise(p * vec2(0.13, 0.11) + 5.0));
            vec3 bush = (vec3(0.05, 0.1, 0.028) + vec3(0.05, 0.065, 0.012) * sp) * (0.75 + 0.5 * lrNoise(p * 0.9));
            farC = mix(farC, mix(mix(rough, vec3(0.11, 0.1, 0.055), 0.4) * 0.8, bush, mix(0.72, back, rk)), tea);
            farN.xy = mix(farN.xy, gn.xz / max(slope * gn.y, 0.02) * f * 2.6 * back * rk, tea);
          }
          // and a footpath of beaten earth and stone steps over the hill
          vec2 wq = vec2(p.x * 0.0072 + 17.3, p.y * 0.0072 - 9.1);
          float way = siteVnoise(wq) - 0.5, wayK = 0.0;
          if (abs(way) < 0.05 && rr > 345.0 && rr < 1250.0) {
            float wm = abs(way) / max(length(vec2(siteVnoise(wq + vec2(0.0288, 0.0)), siteVnoise(wq + vec2(0.0, 0.0288))) - 0.5 - way) * 0.25, 0.0025), ww = fwidth(wm);
            wayK = smoothstep(1.1 + ww, 1.1 - ww * 0.5, wm) * min(1.0, 2.4 / max(ww, 1e-3)) * smoothstep(345.0, 375.0, rr) * smoothstep(1250.0, 1100.0, rr);
          }
          farC = mix(farC, vec3(0.2, 0.175, 0.125) * (0.8 + 0.4 * sN), wayK * 0.85);
          col = mix(col, farC, farK);
          nT = mix(nT, normalize(farN), farK);
          flood *= 1.0 - farK;
        }
        diffuseColor.rgb = col;
        trFlood = flood;
        trN = nT;
        trRough = mix(mix(mix(0.96, 0.8, silt) - wetBand * 0.25, 0.86, laneK), 0.16, flood);
        // rain glosses bare earth, mud and the lane's joints; wet grass keeps its blades' matte. Far off, at the grazing
        // angles where a gloss turns into a mirror of the sky, the ground is too uneven for it, and stays dull
        trWetGloss = mix(0.25, 1.0, max(max(trod, silt), laneK)) * (1.0 - 0.8 * smoothstep(30.0, 120.0, distance(cameraPosition.xz, wp.xz)));
      }`,
      normal: /* glsl */ `
      {
        vec3 gN = normalize(vGN);
        vec3 T = normalize(vec3(1.0, 0.0, 0.0) - gN * gN.x);
        vec3 B = cross(gN, T);
        vec3 nW = normalize(T * trN.x + B * (-trN.y) + gN * max(trN.z, 0.2));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        if (trFlood > 0.0) normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, trFlood));
        roughnessFactor = trRough;
      }`,
      light: /* glsl */ `
      {
        if (trFlood > 0.0) {
          vec3 V = normalize(cameraPosition - vLrWP);
          float F = 0.02 + 0.98 * pow(1.0 - max(V.y, 0.0), 5.0);
          vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
          vec3 sky = mix(uSkyHor, uSkyZen, smoothstep(0.0, 0.6, R.y));
          // low in the reflection lie the far hills and tree lines, not open sky
          sky = mix(uSkyHor * vec3(0.5, 0.56, 0.54), sky, smoothstep(0.03, 0.16, R.y));
          // shallow field water is never a clean mirror: wind ruffles it in patches and silt dulls it
          float ruffle = 0.2 + 0.42 * smoothstep(0.2, 0.8, lrNoise(vLrWP.xz * vec2(0.05, 0.12) + uTime * 0.03)) + 0.2 * lrNoise(vLrWP.xz * 0.4 - uTime * 0.05);
          // far off by night it mirrors the dark hills more than the sky, and seedlings break it up
          sky *= 1.0 - uNight * mix(0.25, 0.72, smoothstep(40.0, 180.0, distance(cameraPosition, vLrWP)));
          // near by it is the mirror a flooded field is: the houses, the bamboo and the lamps behind it stand in it on their
          // heads, looked up in the canal's mirror image as the lane's puddles do, stirred where a breath of wind crosses
          float nearK = 1.0 - smoothstep(60.0, 150.0, distance(cameraPosition, vLrWP));
          vec3 seen = sky * ruffle;
          if (nearK > 0.0) {
            float breath = smoothstep(0.42, 0.75, lrNoise(vLrWP.xz * vec2(0.07, 0.13) + uTime * 0.05));
            vec2 rp = vLrWP.xz * vec2(3.1, 4.3) + uTime * vec2(0.5, 0.34);
            vec2 rip = vec2(lrNoise(rp) - 0.5, lrNoise(rp.yx * 1.13 + 19.0) - 0.5) + 0.5 * vec2(lrNoise(rp * 2.7) - 0.5, lrNoise(rp.yx * 2.9 + 7.0) - 0.5);
            vec3 Rm = reflect(-V, normalize(vec3(rip.x, 1.0, rip.y) * vec3(0.012 + 0.05 * breath + 0.05 * uRain, 1.0, 0.012 + 0.05 * breath + 0.05 * uRain)));
            Rm.y = max(Rm.y, 0.03);
            vec4 mc = uPudReflMat * vec4(vLrWP + Rm * (8.0 + distance(cameraPosition, vLrWP) * 0.45), 1.0);
            vec2 muv = mc.xy / mc.w;
            float ins = smoothstep(0.0, 0.04, min(min(muv.x, muv.y), min(1.0 - muv.x, 1.0 - muv.y)));
            vec3 mir = min(texture2D(tPudRefl, clamp(muv, 0.002, 0.998)).rgb, vec3(32.0));
            seen = mix(seen, mix(sky, mir, ins) * mix(0.95, 0.8, breath), nearK);
          }
          // the sun on it is broken up by the same ruffles, a drift of glints and never one white sheet
          {
            float gl = lrNoise(vLrWP.xz * vec2(0.9, 2.3) + uTime * vec2(0.4, 0.25)) * 0.6 + lrNoise(vLrWP.xz * vec2(0.21, 0.5) - uTime * 0.06) * 0.4;
            reflectedLight.directSpecular *= mix(1.0, 0.05 + 0.6 * smoothstep(0.42, 0.74, gl), trFlood * (1.0 - uNight));
          }
          reflectedLight.indirectSpecular += seen * F * trFlood;
          reflectedLight.indirectDiffuse *= 1.0 - F * trFlood;
          reflectedLight.directDiffuse *= 1.0 - F * trFlood;
          // by night the mud under the water gives back next to nothing: a dark sheet, paler where it stands shallow
          // over the silt, with the sky's sheen in long soft cat's-paws of wind
          float shoal = lrNoise(vLrWP.xz * 0.11 + 7.0) * 0.6 + lrNoise(vLrWP.xz * 0.43) * 0.4;
          float dim = trFlood * uNight;
          reflectedLight.indirectDiffuse *= 1.0 - dim * mix(0.72, 0.34, smoothstep(0.42, 0.72, shoal));
          reflectedLight.directDiffuse *= 1.0 - dim * 0.5;
          float paw = smoothstep(0.52, 0.8, lrNoise(vLrWP.xz * vec2(0.05, 0.16) + vec2(uTime * 0.03, 0.0)));
          reflectedLight.indirectSpecular += mix(uSkyZen, uSkyHor, 0.6) * paw * dim * 0.05;
        }
      }`,
    },
  });
  const ground = groundBlocks(xs, geo, SITE + 10, mat);
  // the whole grid, never drawn, for trees.js to read by the name 'terrain'
  const whole = new THREE.Mesh(geo, mat);
  whole.visible = false;
  whole.name = 'terrain';
  ground.add(whole);
  return ground;
}
