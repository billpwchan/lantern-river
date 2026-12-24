// The shapes a town is laid from, each one unit large and stretched where it stands: block, post, drum, tile strip,
// eave end, curl, plank, prism, plant, lantern.
import * as THREE from 'three';
import { postCapGeometry, drumStoneGeometry } from '../bridge-carving.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ------------------------------------------------------------------ geometry
function stripGeometry(across = 6, along = 14) {
  // one row of tiles: unit width across x (-0.5..0.5), unit length along +z (0..1); the arc is y = 1 - (2x)^2 (0..1),
  // turned up or down per instance. uv.x across, uv.y along.
  const g = new THREE.BufferGeometry();
  const pos = [], uv = [], nrm = [], idx = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const u = i / across, v = j / along;
      const x = u - 0.5;
      pos.push(x, 1 - 4 * x * x, v);
      uv.push(u, v);
      const dydx = -8 * x;
      const l = Math.hypot(dydx, 1);
      nrm.push(-dydx / l, 1 / l, 0);
    }
  for (let j = 0; j < along; j++)
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const tag = (g, a, b = 0) => {
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { arr[i * 2] = a; arr[i * 2 + 1] = b; }
  g.setAttribute('aPart', new THREE.BufferAttribute(arr, 2));
  return g;
};
// a unit box with its twelve arrises taken off: each face keeps its own four corners, drawn in by the chamfer in the
// vertex shader (CHAMFER_VERT), so a slat and a beam are rounded by the same few millimetres whatever their size. The
// normals run round from face to face across the chamfer. As many corners as a plain box, 44 triangles
export function chamferBoxGeometry() {
  const pos = [], nrm = [], idx = [], id = {};
  for (let a = 0; a < 3; a++) for (const sa of [-1, 1]) for (const sb of [-1, 1]) for (const sc of [-1, 1]) {
    const p = [0, 0, 0], n = [0, 0, 0];
    p[a] = sa; p[(a + 1) % 3] = sb; p[(a + 2) % 3] = sc; n[a] = sa;
    id[a + ':' + p.join()] = pos.length / 3;
    pos.push(...p); nrm.push(...n);
  }
  const at = (i) => new THREE.Vector3(pos[i * 3] - 0.2 * pos[i * 3] * (1 - Math.abs(nrm[i * 3])), pos[i * 3 + 1] - 0.2 * pos[i * 3 + 1] * (1 - Math.abs(nrm[i * 3 + 1])), pos[i * 3 + 2] - 0.2 * pos[i * 3 + 2] * (1 - Math.abs(nrm[i * 3 + 2])));
  const tri = (i, j, k) => {
    const A = at(i), B = at(j), C = at(k), c = A.clone().add(B).add(C);
    if (B.sub(A).cross(C.sub(A)).dot(c) < 0) idx.push(i, k, j); else idx.push(i, j, k);
  };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const v = (a, x, y, z) => id[a + ':' + [x, y, z].join()];
  for (let a = 0; a < 3; a++) for (const sa of [-1, 1]) {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sb, sc]) => { const p = [0, 0, 0]; p[a] = sa; p[(a + 1) % 3] = sb; p[(a + 2) % 3] = sc; return v(a, ...p); });
    quad(...q);
  }
  for (let c = 0; c < 3; c++) for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
    const a = (c + 1) % 3, b = (c + 2) % 3;
    const P = (sc) => { const p = [0, 0, 0]; p[a] = sa; p[b] = sb; p[c] = sc; return p; };
    quad(v(a, ...P(-1)), v(a, ...P(1)), v(b, ...P(1)), v(b, ...P(-1)));
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(v(0, x, y, z), v(1, x, y, z), v(2, x, y, z));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((x) => x / 2), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  return g;
}

// a round post: uv.x carries 2 + the turn round it, which tells the timber shader to wrap its grain round the trunk
function postGeometry() {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) uv.setX(i, Math.abs(n.getY(i)) < 0.5 ? 2 + uv.getX(i) : 0);
  return g;
}

// the drum under a post (鼓磴): a turned stone bellied out between two fillets; unit diameter and height
function drumGeometry() {
  const P = [[0.4, -0.5], [0.43, -0.49], [0.43, -0.4], [0.405, -0.385], [0.45, -0.28], [0.485, -0.14], [0.5, 0.02], [0.49, 0.17], [0.46, 0.3], [0.425, 0.385], [0.445, 0.4], [0.445, 0.475], [0.43, 0.5], [0.42, 0.5]];
  const side = plain(new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), 28)), uv = side.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 2 + uv.getX(i));
  const top = plain(new THREE.CircleGeometry(0.425, 28).rotateX(-Math.PI / 2).translate(0, 0.5, 0));
  top.attributes.uv.array.fill(0);
  return mergeGeometries([side, top]);
}

const plain = (g) => {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(k)) out.deleteAttribute(k);
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  return out;
};

// an azalea in flower, in a unit box: a mound of small leaves almost covered by five-petalled flowers.
// uv: leaf (across, along); flower (2 + how far out along the petal, the flower's own number); the dark within (4, 0)
function bloomGeometry() {
  let s = 777;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pos = [], nrm = [], uv = [];
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
  const vert = (a, b, h, U, V, tilt = 0) => {
    q.copy(c).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(Z, h);
    n.copy(Z).addScaledVector(X, -a * tilt).addScaledVector(Y, -b * tilt).normalize();
    pos.push(q.x, q.y, q.z); nrm.push(n.x, n.y, n.z); uv.push(U, V);
  };
  const N = 320;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i + 0.5) / N * 1.35, r = Math.sqrt(Math.max(1 - y * y, 0)), a = i * 2.39996;
    const lump = 0.86 + 0.16 * Math.sin(a * 3 + y * 4) * r, flower = rnd() < 0.5 - 0.35 * Math.max(-y, 0);
    Z.set(Math.cos(a) * r, y, Math.sin(a) * r).add(q.set(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).multiplyScalar(flower ? 0.45 : 0.7)).normalize();
    const R = (flower ? 0.45 : 0.43) * lump;
    c.set(Math.cos(a) * r * R, y * R, Math.sin(a) * r * R);
    X.set(-Z.z, 0, Z.x); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X);
    const roll = rnd() * 6.28, cr = Math.cos(roll), sr = Math.sin(roll);
    q.copy(X).multiplyScalar(cr).addScaledVector(Y, sr); Y.multiplyScalar(cr).addScaledVector(X, -sr); X.copy(q);
    if (flower) {
      const f = 0.062 + rnd() * 0.022, id = rnd(), open = 0.45 + rnd() * 0.5;
      for (let k = 0; k < 5; k++) {
        const at = (da, rr) => [Math.cos((k + da) * 1.2566) * rr * f, Math.sin((k + da) * 1.2566) * rr * f];
        const P = [[0, 0, -0.35, 0], [...at(-0.44, 0.7), 0.02, 0.62], [...at(0, 1), -0.02 + 0.12 * open, 1], [...at(0.44, 0.7), 0.02, 0.62]];
        for (const t of [[0, 1, 2], [0, 2, 3]]) for (const j of t) vert(P[j][0], P[j][1], P[j][2] * f, 2 + P[j][3] * 0.99, id, 9);
      }
    } else {
      const l = 0.1 + rnd() * 0.05, w = l * 0.32;
      const P = [[0, -0.1 * l, 0, 0.5, 0], [w, 0.45 * l, 0.012, 1, 0.5], [0, l, -0.016, 0.5, 1], [-w, 0.45 * l, 0.012, 0, 0.5]];
      for (const t of [[0, 1, 2], [0, 2, 3]]) for (const j of t) vert(P[j][0], P[j][1], P[j][2], P[j][3], P[j][4], 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const core = plain(new THREE.IcosahedronGeometry(0.37, 1)), cu = core.attributes.uv;
  for (let i = 0; i < cu.count; i++) cu.setXY(i, 4, 0);
  return mergeGeometries([g, core]);
}

// the end of a tile row at the eave, in metres in the row's frame (x across, y off the slope, +z up the slope).
// part 0: the drip tile (滴水) hanging its cusped lip under a pan row; part 1: the round cap (瓦当) closing a cover row,
// its crown level with the tile's. uv = (relief, 0 a hollow to 1 a crest; distance out from the middle, 0..1).
// Far off both are flat faces turned outward (-z): seen only from outside the eave, they carry no thickness
const DRIP_LIP = (u) => { const a = Math.abs(u); return a < 0.52 ? -0.088 + 0.052 * Math.pow(a / 0.52, 1.5) : -0.036 - 0.012 * Math.sin((a - 0.52) / 0.48 * Math.PI) + 0.034 * Math.pow((a - 0.52) / 0.48, 1.6); };
const CAP_R = 0.069, CAP_Y = -0.017;
function eaveEndGeometry() {
  const d = new THREE.Shape();
  d.moveTo(-0.106, 0.034);
  d.quadraticCurveTo(0, -0.012, 0.106, 0.034);
  for (const u of [1, 0.76, 0.52, 0.3, 0, -0.3, -0.52, -0.76, -1]) d.lineTo(0.104 * u, DRIP_LIP(u));
  d.closePath();
  const drip = new THREE.ShapeGeometry(d, 2);
  drip.rotateY(Math.PI);
  drip.translate(0, 0, -0.004);
  const cap = new THREE.CircleGeometry(CAP_R, 12);
  cap.rotateY(Math.PI);
  cap.translate(0, CAP_Y, -0.034);
  for (const g of [drip, cap]) for (let i = 0, p = g.attributes.position, uv = g.attributes.uv; i < p.count; i++) uv.setXY(i, 0.62, 0.5);
  return mergeGeometries([tag(plain(drip), 0), tag(plain(cap), 1)]);
}
// the same pieces close to: pressed clay some millimetres thick. The cap has a rolled rim, a ring of beads and an
// eight-petalled lotus about a boss; the drip a raised border along its lip and a spray of the same flower
function eaveEndNearGeometry() {
  const sst = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const lotus = (r, th) => {
    // height (0..1) of the flower at r (0 its heart, 1 its petals' tips)
    if (r < 0.27) return 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - (r / 0.27) ** 2));
    const k = Math.abs(((th / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) * 2; // 0 a petal's middle, 1 between two
    const w = Math.sin(Math.PI * Math.min(1, Math.max(0, (r - 0.3) / 0.78))) ** 0.6;
    return 0.62 * sst(0, 0.34, w * 0.95 - k * 0.8) * (1 - 0.35 * sst(0.12, 0, k));
  };
  const grid = (nu, nv, f) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); pos.push(q[0], q[1], q[2]); uv.push(q[3], q[4]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // the cap: rings from the heart out, over the rim and back along the tile
  const RR = [0.0, 0.14, 0.24, 0.3, 0.42, 0.56, 0.67, 0.73, 0.8, 0.87, 0.95, 1.0, 1.0, 1.07];
  const cap = grid(40, RR.length - 1, (a, b) => {
    const j = Math.round(b * (RR.length - 1)), r = RR[j], th = a * Math.PI * 2;
    const rim = sst(0.79, 0.86, r) * (1 - 0.6 * sst(0.94, 1, r));
    const h = Math.max(r < 0.72 ? lotus(r / 0.7, th) * 0.8 : 0, rim);
    const z = j <= 10 ? -0.032 - 0.0085 * h : j === 11 ? -0.033 : j === 12 ? -0.022 : 0.03; // its collar sheathes the row's last tile
    // the row stands with its crown at the top: x to the left seen from outside
    return [-Math.sin(th) * r * CAP_R, CAP_Y + Math.cos(th) * r * CAP_R, z, j > 10 ? 0.7 : h, r];
  });
  const NV = 7;
  const drip = grid(24, NV + 3, (a, b) => {
    const u = 1 - a * 2, j = Math.round(b * (NV + 3)), v = Math.min(j / NV, 1);
    const yt = 0.034 * u * u - 0.004, yb = DRIP_LIP(u), x = 0.104 * u;
    const y = yt + (yb - yt) * v;
    const dl = (y - yb) * 0.8, ds = (1 - Math.abs(u)) * 0.104;
    const bord = sst(0.0125, 0.006, Math.min(dl, ds)) * (1 - 0.7 * sst(0.003, 0, Math.min(dl, ds)));
    const fx = x / 0.034, fy = (y + 0.034) / 0.034, fr = Math.hypot(fx, fy);
    const h = Math.max(fr < 1 ? lotus(fr, Math.atan2(fx, fy)) * 0.85 : 0, bord);
    // it leans out a little toward its lip, and is cut off square behind
    const z = -0.004 - 0.016 * v - 0.0055 * (j <= NV ? h : 0.2);
    if (j <= NV) return [x, y, z, h, fr * 0.5];
    const back = (j - NV) / 3;
    return [x, yb + 0.004 * (j === NV + 3 ? 1 : 0), z + 0.012 * back, 0.5, 1];
  });
  return mergeGeometries([tag(plain(drip), 0), tag(plain(cap), 1)]);
}

// an upturned end (ridge ends, the 座头 of a stepped gable, the horn of a hip): a body of unit width along x, 0.21 high
// from z -0.35 to 0, then sweeping up toward +z and drawn out fine as it goes. Two courses, as it is laid: brick below,
// and over it, standing out a little past a shadowed joint, the round-backed tiles that cap it. uv.x is the relief the
// clay shader reads (1 the crest, 0 the joint)
function curlGeometry() {
  const lerp = THREE.MathUtils.lerp, N = 9;
  // the line it follows, as the middle of the body
  const line = new THREE.CubicBezierCurve(new THREE.Vector2(-0.04, 0.105), new THREE.Vector2(0.17, 0.108), new THREE.Vector2(0.25, 0.2), new THREE.Vector2(0.385, 0.47));
  const rings = [{ z: -0.35, y: 0.105, a: 0, t: 0 }];
  for (let i = 0; i <= N; i++) {
    const t = i / N, q = line.getPoint(t), d = line.getTangent(t);
    rings.push({ z: q.x, y: q.y, a: Math.atan2(d.y, d.x), t });
  }
  // half the outline, from the middle of the underside to the crest: [x, height, relief], and whether the edge that
  // follows is part of a round
  const half = [[0, -0.5, 0.4], [0.47, -0.5, 0.45], [0.47, 0.05, 0.6, 0], [0.36, 0.09, 0.05, 0], [0.36, 0.17, 0.05, 0], [0.5, 0.2, 0.55, 0], [0.44, 0.35, 0.8, 1], [0.25, 0.46, 0.95, 1], [0, 0.5, 1, 1]];
  const sec = [...half, ...half.slice(1, -1).reverse().map((q) => [-q[0], q[1], q[2], q[3]])];
  const M = sec.length, at = (r, k) => {
    const q = sec[k % M], w = lerp(1, 0.52, r.t ** 1.3), h = lerp(0.21, 0.075, r.t ** 0.9), u = q[1] * h;
    return new THREE.Vector3(q[0] * w, r.y + Math.cos(r.a) * u, r.z - Math.sin(r.a) * u);
  };
  const pos = [], nrm = [], uv = [], ix = [];
  const e = new THREE.Vector3(), l = new THREE.Vector3();
  const face = (i, k) => {
    // the facet's normal at ring i: across it, by along it
    e.subVectors(at(rings[i], k + 1), at(rings[i], k));
    l.subVectors(at(rings[Math.min(i + 1, rings.length - 1)], k), at(rings[Math.max(i - 1, 0)], k));
    return new THREE.Vector3().crossVectors(e, l).normalize();
  };
  const round = (k) => { const q = sec[(k + M) % M]; return q[3] === 1 && Math.abs(q[0]) < 0.499; };
  for (let k = 0; k < M; k++) {
    const b = pos.length / 3;
    for (let i = 0; i < rings.length; i++) {
      for (const s of [0, 1]) {
        const c = k + s, v = at(rings[i], c), n = face(i, k);
        if (round(c % M)) n.add(face(i, s ? (k + 1) % M : (k + M - 1) % M)).normalize();
        pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); uv.push(sec[c % M][2], 0.5);
      }
    }
    for (let i = 0; i < rings.length - 1; i++) { const o = b + i * 2; ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  // the end, closed square to the line
  const r = rings[rings.length - 1], b = pos.length / 3;
  for (let k = 0; k < M; k++) { const v = at(r, k); pos.push(v.x, v.y, v.z); nrm.push(0, Math.sin(r.a), Math.cos(r.a)); uv.push(0.7, 0.5); }
  for (let k = 1; k < M - 1; k++) ix.push(b, b + k, b + k + 1);
  // (the outline runs one way round whatever the sign above: turned to face outward, by its own normals)
  const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (let t = 0; t < ix.length; t += 3) {
    const A = P(ix[t]), f = P(ix[t + 1]).sub(A).cross(P(ix[t + 2]).sub(A));
    if (f.dot(e.set(nrm[ix[t] * 3], nrm[ix[t] * 3 + 1], nrm[ix[t] * 3 + 2])) < 0) [ix[t + 1], ix[t + 2]] = [ix[t + 2], ix[t + 1]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return tag(plain(g), 0);
}

// a triangular prism: base y -0.5 across z -0.5..0.5, apex at y 0.5, z 0; extruded along x. The gable of a plain
// (硬山) house above its eave line
function prismGeometry() {
  const A = [-0.5, -0.5], B = [0.5, -0.5], C = [0, 0.5];
  const P = (x, zy) => new THREE.Vector3(x, zy[1], zy[0]);
  const tris = [
    [P(0.5, A), P(0.5, B), P(0.5, C)], [P(-0.5, A), P(-0.5, B), P(-0.5, C)],
    [P(-0.5, A), P(0.5, A), P(0.5, B)], [P(-0.5, A), P(0.5, B), P(-0.5, B)],
    [P(-0.5, A), P(0.5, A), P(0.5, C)], [P(-0.5, A), P(0.5, C), P(-0.5, C)],
    [P(-0.5, B), P(0.5, B), P(0.5, C)], [P(-0.5, B), P(0.5, C), P(-0.5, C)],
  ];
  const ctr = new THREE.Vector3(0, -1 / 6, 0);
  const pos = [], nrm = [];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let [a, b, c] of tris) {
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    m.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(ctr);
    if (n.dot(m) < 0) { [b, c] = [c, b]; n.negate(); }
    for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

// a potted plant: a clay pot and a clump of long leaves arching out of it (each leaf real geometry, no cards).
// aPart = (0 pot / 1 leaf, height along the leaf)
function plantGeometry() {
  let s = 12345;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pot = tag(plain(new THREE.CylinderGeometry(0.15, 0.105, 0.22, 10, 1).translate(0, 0.11, 0)), 0);
  const pos = [], nrm = [], part = [];
  const N = 22;
  for (let i = 0; i < N; i++) {
    const th = i * 2.39996 + rnd() * 0.4;
    const el = 0.55 + rnd() * 0.8, len = 0.2 + rnd() * 0.24, w = 0.03 + rnd() * 0.03, droop = 0.08 + rnd() * 0.14;
    const dx = Math.cos(th), dz = Math.sin(th);
    const sx = -dz, sz = dx;
    const base = [dx * 0.03, 0.2, dz * 0.03];
    const ring = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const r = len * t * Math.cos(el), y = len * t * Math.sin(el) - droop * t * t;
      const ww = w * Math.sin(Math.PI * Math.min(0.15 + t * 0.95, 1)) * (k === 4 ? 0 : 1);
      const c = [base[0] + dx * r, base[1] + y, base[2] + dz * r];
      ring.push([[c[0] - sx * ww, c[1], c[2] - sz * ww], [c[0] + sx * ww, c[1], c[2] + sz * ww], t]);
    }
    for (let k = 0; k < 4; k++) {
      const [a0, a1, ta] = ring[k], [b0, b1, tb] = ring[k + 1];
      const tri = (p, q, r, tp, tq, tr) => {
        const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const l = Math.hypot(nx, ny, nz) || 1;
        for (const [pt, tt] of [[p, tp], [q, tq], [r, tr]]) { pos.push(...pt); nrm.push(nx / l, ny / l, nz / l); part.push(1, tt); }
      };
      tri(a0, b0, a1, ta, tb, ta);
      tri(a1, b0, b1, ta, tb, tb);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  leaves.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2));
  return mergeGeometries([pot, leaves]);
}

// a silk lantern (灯笼) in a unit frame: the body (y -0.4..0.4, 0.5 round at the waist), its silk glued in gores to
// LRIBS bamboo ribs and lying a little hollow between them; the turned caps top and foot, a knob and the hook it hangs
// from (to y 0.62); under it a gilt knot and a silk tassel to y -1.12. aPart = (0 silk, 1 caps and hook, 2 tassel,
// 3 knot, 5 the fringe round the foot; along the part). near: every gore modelled, the caps' mouldings, the fringe and
// the tassel strand by strand
export const LRIBS = 28;
function lanternGeometry(near = false) {
  const parts = [];
  {
    const per = near ? 4 : 1, NA = LRIBS * per, NR = near ? 16 : 8, pos = [], nrm = [], uv = [], idx = [];
    for (let j = 0; j <= NR; j++) {
      const y = -0.4 + (0.8 * j) / NR;
      const e = 0.5 * Math.sqrt(Math.max(1 - (y / 0.5) ** 2, 0));
      for (let i = 0; i <= NA; i++) {
        const th = (i / NA) * Math.PI * 2, f = (i % per) / per;
        const r = e * (1 - 0.02 * Math.sin(f * Math.PI)) + (near && f === 0 ? 0.003 : 0);
        const x = Math.sin(th) * r, z = Math.cos(th) * r;
        pos.push(x, y, z);
        const ny = (y / 0.25) * e;
        const l = Math.hypot(x, ny, z) || 1;
        nrm.push(x / l, ny / l, z / l);
        uv.push(i / NA, j / NR);
      }
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
      const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    parts.push(tag(plain(g), 0, 0));
  }
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  // the caps: a flared rim over the silk's opening, a waist and a drum; the knob and the hook on the top one. A point
  // given twice makes a sharp arris
  const cap = near
    ? [[0.0, 0.475], [0.1, 0.475], [0.1, 0.475], [0.105, 0.462], [0.215, 0.462], [0.235, 0.455], [0.238, 0.444], [0.238, 0.444], [0.246, 0.44], [0.262, 0.425], [0.292, 0.416], [0.292, 0.416], [0.312, 0.412], [0.322, 0.402], [0.322, 0.392], [0.312, 0.383], [0.3, 0.381], [0.285, 0.374]]
    : [[0.0, 0.47], [0.24, 0.455], [0.3, 0.41], [0.315, 0.385], [0.29, 0.375]];
  const seg = near ? 36 : 12;
  const capTop = lathe(cap, seg), capFoot = lathe(cap.map(([x, y]) => [x, -y]).reverse(), seg);
  const knob = lathe(near ? [[0.05, 0.47], [0.085, 0.482], [0.092, 0.498], [0.085, 0.514], [0.05, 0.526], [0.03, 0.54], [0.0, 0.542]] : [[0.075, 0.47], [0.085, 0.5], [0.05, 0.53], [0.0, 0.535]], near ? 18 : 6);
  const hook = near ? new THREE.TorusGeometry(0.03, 0.007, 6, 16, Math.PI * 1.7).rotateZ(-0.4).translate(0, 0.575, 0) : new THREE.CylinderGeometry(0.014, 0.014, 0.09, 4, 1, true).translate(0, 0.575, 0);
  for (const g of [capTop, capFoot, knob, hook]) parts.push(tag(plain(g), 1, 0));
  if (near) parts.push(tag(plain(new THREE.CylinderGeometry(0.006, 0.006, 0.04, 6, 1, true).translate(0, 0.62, 0)), 1, 0));
  // the knot under the foot, the tassel's head, then its strands flaring a little and ending raggedly
  parts.push(tag(plain(new THREE.SphereGeometry(0.05, near ? 16 : 6, near ? 12 : 4).translate(0, -0.525, 0)), 3, 0));
  parts.push(tag(plain(lathe(near ? [[0.012, -0.565], [0.03, -0.575], [0.041, -0.59], [0.043, -0.61], [0.036, -0.625], [0.04, -0.632], [0.038, -0.645]] : [[0.0, -0.57], [0.04, -0.6], [0.035, -0.64]], near ? 16 : 6)), 3, 0));
  const strands = (g, id, y0, len) => {
    const out = plain(g), p = out.attributes.position;
    out.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2).map((_, k) => (k % 2 === 0 ? id : Math.min(Math.max((y0 - p.getY(k >> 1)) / len, 0), 1))), 2));
    parts.push(out);
  };
  if (!near) strands(new THREE.CylinderGeometry(0.036, 0.075, 0.5, 8, 2, true).translate(0, -0.89, 0), 2, -0.64, 0.5);
  else {
    const rnd = (k) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
    // one twisted cord: three-sided, tapering to its cut end, hanging along a slightly bowed line
    const cord = (path, r) => {
      const pos = [], nrm = [], uv = [], idx = [];
      const u0 = rnd(path[0][0] * 991 + path[0][2] * 577);
      path.forEach(([x, y, z], j) => {
        for (let k = 0; k <= 3; k++) {
          const a = (k / 3) * Math.PI * 2 + u0 * 6, rr = j === path.length - 1 ? r * 0.5 : r;
          pos.push(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr);
          nrm.push(Math.cos(a), 0, Math.sin(a));
          uv.push(u0, j / (path.length - 1));
        }
      });
      for (let j = 0; j < path.length - 1; j++) for (let k = 0; k < 3; k++) { const a = j * 4 + k, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    };
    const T = [], F = [];
    for (let k = 0; k < 46; k++) {
      const a = k * 2.39996, q = Math.sqrt((k + 0.5) / 46), len = 0.5 - 0.035 * rnd(k) - 0.02 * q;
      const x0 = Math.cos(a) * 0.034 * q, z0 = Math.sin(a) * 0.034 * q, s = 1.9 + 0.5 * rnd(k + 50);
      T.push(cord([[x0, -0.635, z0], [x0 * 1.5, -0.68, z0 * 1.5], [x0 * s * 0.95, -0.64 - len * 0.55, z0 * s * 0.95], [x0 * s, -0.64 - len, z0 * s]], 0.0072));
    }
    // the fringe: short gilt cords hung close together round the foot's rim
    for (let k = 0; k < 108; k++) {
      const a = ((k + 0.3 * rnd(k + 9)) / 108) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), len = 0.105 + 0.014 * rnd(k + 200), o = 0.302 + 0.012 * (rnd(k + 300) - 0.5);
      F.push(cord([[x * 0.306, -0.398, z * 0.306], [x * o, -0.4 - len * 0.6, z * o], [x * o, -0.4 - len, z * o]], 0.0078));
    }
    strands(mergeGeometries(T), 2, -0.64, 0.5);
    strands(mergeGeometries(F), 5, -0.4, 0.12);
  }
  return mergeGeometries(parts);
}

export const GEO = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  boxCh: chamferBoxGeometry,
  postRound: postGeometry,
  drum: drumGeometry,
  // the carved stones of a bridge (carved.js), in metres
  postCap: postCapGeometry,
  drumStone: drumStoneGeometry,
  // (a hair smaller than the carved ones: cells that straddle the distance draw both, and one must lie inside the other)
  postCapFar: () => postCapGeometry(true).scale(0.95, 0.985, 0.95),
  drumStoneFar: () => drumStoneGeometry(true).scale(0.95, 0.985, 0.98),
  bloom: bloomGeometry,
  // a jar turned on the wheel, in a unit box: foot, belly, shoulder, neck and lip
  jar: () => new THREE.LatheGeometry([[0, -0.5], [0.34, -0.5], [0.44, -0.38], [0.5, -0.12], [0.48, 0.14], [0.39, 0.32], [0.25, 0.42], [0.22, 0.47], [0.25, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 12),
  // the same jar with fewer sides, for the many small round things a household hangs out
  jarLo: () => new THREE.LatheGeometry([[0, -0.5], [0.34, -0.5], [0.44, -0.38], [0.5, -0.12], [0.48, 0.14], [0.39, 0.32], [0.25, 0.42], [0.22, 0.47], [0.25, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 18),
  cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1),
  strip: () => stripGeometry(6, 8),
  // short rows (wall copings, door hoods, waist eaves): fewer steps along the row
  stripShort: () => stripGeometry(4, 4),
  // the same rows far off, and in the mirror: a row is a few pixels across there, so its arc needs three points (and
  // half the near row's steps along it, so that the two can be laid edge to edge: see tileOpts)
  stripFar: () => stripGeometry(2, 4),
  stripShortFar: () => stripGeometry(2, 2),
  plane: () => new THREE.PlaneGeometry(1, 1), // in xy, facing +z
  eaveEnd: eaveEndGeometry,
  eaveEndNear: eaveEndNearGeometry,
  curl: curlGeometry,
  prism: prismGeometry,
  plant: plantGeometry,
  // cloth hangs from its top edge: y from -1 up to 0
  cloth: () => new THREE.PlaneGeometry(1, 1, 6, 18).translate(0, -0.5, 0),
  lantern: () => lanternGeometry(false),
  lanternNear: () => lanternGeometry(true),
};
