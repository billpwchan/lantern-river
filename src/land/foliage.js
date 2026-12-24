// Leaf atlases, drawn once at startup. Each texel: R shade (0.5 = the leaf's mean), G which leaf (a random id per
// leaf; above 0.9 a flower or catkin), B twig, A coverage. The mips are built here, coverage-weighted with exact mean
// coverage, so a strand or spray far away keeps the cover it has near instead of thinning out or growing a halo.
import { breathe, due } from '../engine/breathe.js';
import * as THREE from 'three';

function rng(seed) { let s = (seed * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const q8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
const fill = (shade, id, twig = 0) => `rgb(${q8(shade)},${q8(id)},${twig ? 255 : 0})`;

// one leaf from its base along a gently curving axis. shape(t) is the half-width profile (0..1).
// ctx.occ, when set, is a second canvas that collects the shadows leaves drawn later throw on those beneath them.
function leaf(ctx, x, y, ang, L, W, bend, b, id, shape, veins = 0, gloss = 0) {
  const n = 14;
  const ax = [], ay = [], ag = [];
  let px = x, py = y, a = ang;
  for (let i = 0; i <= n; i++) {
    ax.push(px); ay.push(py); ag.push(a);
    px += Math.cos(a) * (L / n); py += Math.sin(a) * (L / n); a += bend / n;
  }
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i < n; i++) {
    const w = W * shape(i / n);
    ctx.lineTo(ax[i] - Math.sin(ag[i]) * w, ay[i] + Math.cos(ag[i]) * w);
  }
  ctx.lineTo(ax[n], ay[n]);
  for (let i = n - 1; i >= 1; i--) {
    const w = W * shape(i / n);
    ctx.lineTo(ax[i] + Math.sin(ag[i]) * w, ay[i] - Math.cos(ag[i]) * w);
  }
  ctx.closePath();
  // across the blade: a lit half and a shaded half either side of a pale midrib, darker at the margins
  const m = n >> 1, nx = -Math.sin(ag[m]) * W, ny = Math.cos(ag[m]) * W;
  const g = ctx.createLinearGradient(ax[m] + nx, ay[m] + ny, ax[m] - nx, ay[m] - ny);
  if (gloss) {
    // a waxy blade: nearly flat in tone, a soft sheen down one side of the midrib
    g.addColorStop(0, fill(b * 0.84, id));
    g.addColorStop(0.24, fill(b * 1.0, id));
    g.addColorStop(0.34, fill(b * 1.24, id));
    g.addColorStop(0.44, fill(b * 1.04, id));
    g.addColorStop(0.5, fill(b * 1.1, id));
    g.addColorStop(0.55, fill(b * 0.94, id));
    g.addColorStop(1, fill(b * 0.82, id));
  } else {
    g.addColorStop(0, fill(b * 0.74, id));
    g.addColorStop(0.36, fill(b * 1.0, id));
    g.addColorStop(0.49, fill(b * 1.16, id));
    g.addColorStop(0.53, fill(b * 0.86, id));
    g.addColorStop(1, fill(b * 0.6, id));
  }
  ctx.fillStyle = g;
  ctx.fill();
  if (veins) {
    // side veins: faint pale lines leaving the midrib toward the margin
    ctx.lineWidth = 0.9;
    for (let i = 2; i < n - 2; i += 2) {
      for (const s of [-1, 1]) {
        const w = W * shape(i / n) * 0.85;
        const j = Math.min(n, i + 2);
        ctx.strokeStyle = fill(b * (s > 0 ? 1.08 : 0.92), id);
        ctx.beginPath();
        ctx.moveTo(ax[i], ay[i]);
        ctx.lineTo(ax[j] - s * Math.sin(ag[j]) * w, ay[j] + s * Math.cos(ag[j]) * w);
        ctx.stroke();
      }
    }
  }
  const o = ctx.occ;
  if (o) {
    o.save();
    o.shadowColor = 'rgba(0,0,0,0.55)'; o.shadowBlur = Math.max(3, W * 0.5); o.shadowOffsetX = 1.5; o.shadowOffsetY = 2.5;
    o.fillStyle = '#fff';
    o.fill(new Path2D(pathOf(ax, ay, ag, W, shape, n, x, y)));
    o.restore();
  }
}

function pathOf(ax, ay, ag, W, shape, n, x, y) {
  let d = `M${x} ${y}`;
  for (let i = 1; i < n; i++) { const w = W * shape(i / n); d += `L${ax[i] - Math.sin(ag[i]) * w} ${ay[i] + Math.cos(ag[i]) * w}`; }
  d += `L${ax[n]} ${ay[n]}`;
  for (let i = n - 1; i >= 1; i--) { const w = W * shape(i / n); d += `L${ax[i] + Math.sin(ag[i]) * w} ${ay[i] - Math.cos(ag[i]) * w}`; }
  return d + 'Z';
}

// a twig as a tapering polyline
function twig(ctx, pts, w0, w1, shade = 0.42) {
  for (const c of ctx.occ ? [ctx, ctx.occ] : [ctx]) {
    c.save();
    c.strokeStyle = c === ctx ? fill(shade, 0.5, 1) : '#fff';
    if (c !== ctx) { c.shadowColor = 'rgba(0,0,0,0.4)'; c.shadowBlur = 3; c.shadowOffsetX = 1; c.shadowOffsetY = 2; }
    c.lineCap = 'round';
    for (let i = 0; i < pts.length - 1; i++) {
      c.lineWidth = w0 + (w1 - w0) * (i / (pts.length - 1));
      c.beginPath();
      c.moveTo(pts[i][0], pts[i][1]);
      c.lineTo(pts[i + 1][0], pts[i + 1][1]);
      c.stroke();
    }
    c.restore();
  }
}

// a path that starts at (x, y) heading `a`, turning by `bend` over its length with a little wander
function path(R, x, y, a, L, bend, wander, n = 10) {
  const pts = [[x, y]];
  for (let i = 0; i < n; i++) {
    a += bend / n + (R() - 0.5) * wander;
    x += Math.cos(a) * (L / n); y += Math.sin(a) * (L / n);
    pts.push([x, y]);
  }
  return pts;
}
const along = (pts, t) => {
  const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i;
  const a = pts[i], b = pts[i + 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])];
};

const lanceolate = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.9);
const elliptic = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.92)), 0.75);
const acuminate = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.42)), 1.1);
// camphor: ovate-elliptic with an entire margin, rounded to a short blunt point
const camphorLeaf = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.74)), 0.78);
// Chinese tallow: rhombic, widest below the middle, drawn out to a fine tail
const rhombic = (t) => (t < 0.4 ? Math.pow(t / 0.4, 0.8) : t < 0.84 ? 0.08 + 0.92 * Math.pow((0.84 - t) / 0.44, 1.15) : 0.08 * (1 - t) / 0.16);
// a lobe of Boston ivy's three-lobed leaf: broad, coming to a point
const lobe = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.6)), 0.85);

// a leaf stalk, part of the leaf (it falls with it), so drawn in the leaf's own id
function petiole(ctx, x0, y0, x1, y1, w, b, id) {
  ctx.save();
  ctx.strokeStyle = fill(b * 0.8, id);
  ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.restore();
}

// a ginkgo leaf: a fan from the end of its stalk, cleft in the middle, fine veins running out to the rim
function fan(ctx, x, y, ang, r, half, b, id, cleft) {
  const n = 22, P = new Path2D();
  P.moveTo(x, y);
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = ang - half + 2 * half * t;
    const k = (1 - cleft * Math.max(0, 1 - Math.abs(t - 0.5) / 0.07)) * (0.9 + 0.1 * Math.sin(Math.PI * t)) * (1 + 0.035 * Math.sin(t * 29 + id * 50));
    P.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
  }
  P.closePath();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, fill(b * 0.72, id)); g.addColorStop(0.55, fill(b * 1.0, id)); g.addColorStop(1, fill(b * 1.1, id));
  ctx.fillStyle = g;
  ctx.fill(P);
  ctx.save();
  ctx.clip(P);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = fill(b * 1.14, id);
  for (let k = 1; k < 12; k++) {
    const a = ang - half + (2 * half * k) / 12;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke();
  }
  ctx.restore();
  const o = ctx.occ;
  if (o) {
    o.save();
    o.shadowColor = 'rgba(0,0,0,0.55)'; o.shadowBlur = Math.max(3, r * 0.25); o.shadowOffsetX = 1.5; o.shadowOffsetY = 2.5;
    o.fillStyle = '#fff';
    o.fill(P);
    o.restore();
  }
}

// ------------------------------------------------------------------ willow strands
// 8 columns of 128 px = 0.12 m across; the column tiles vertically every 1024 px = 0.96 m, v running toward the tip
export const STRAND = { cols: 8, w: 1024, h: 1024, metres: 0.96, width: 0.12 };

function drawStrands(ctx) {
  const { cols, h } = STRAND;
  const cw = STRAND.w / cols;
  for (let c = 0; c < cols; c++) {
    const R = rng(101 + c * 17);
    const x0 = c * cw + cw / 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(c * cw + 2, -10, cw - 4, h + 20); ctx.clip();
    // the twig wanders a little, periodic over the tile
    const k1 = 1 + Math.floor(R() * 2), k2 = 2 + Math.floor(R() * 3), a1 = (R() - 0.5) * 7, a2 = (R() - 0.5) * 3, p1 = R() * 6.28, p2 = R() * 6.28;
    const tx = (y) => x0 + a1 * Math.sin(6.2832 * k1 * y / h + p1) + a2 * Math.sin(6.2832 * k2 * y / h + p2);
    const dens = 0.8 + R() * 0.45;
    const items = [];
    let y = R() * 30, side = R() < 0.5 ? -1 : 1;
    while (y < h) {
      const L = 50 + R() * 50;
      const edgeOn = R() < 0.3;
      const W = (5.4 + R() * 2.8) * (edgeOn ? 0.3 + R() * 0.35 : 1);
      const th = Math.min((12 + R() * 28) * Math.PI / 180, Math.asin(Math.min(0.95, (cw / 2 - 5 - W) / L)));
      items.push({ y, side, th, L, W, bend: side * (0.05 + R() * 0.3), b: 0.36 + R() * 0.3, id: R() * 0.86 });
      y += (12 + R() * 13) / dens;
      if (R() < 0.8) side = -side;
    }
    // spring catkins at a few nodes
    const cat = [];
    for (let i = 0; i < 2 + Math.floor(R() * 4); i++) cat.push({ y: R() * h, side: R() < 0.5 ? -1 : 1, th: (4 + R() * 18) * Math.PI / 180, L: 18 + R() * 16 });
    for (const off of [-h, 0, h]) {
      for (const k of cat) {
        const yy = k.y + off, bx = tx(yy);
        leaf(ctx, bx, yy, Math.atan2(Math.cos(k.th), k.side * Math.sin(k.th)), k.L, 4.2, 0, 0.5, 0.97, elliptic);
      }
      for (const l of items) {
        const yy = l.y + off, bx = tx(yy);
        const a = Math.atan2(Math.cos(l.th), l.side * Math.sin(l.th));
        // petiole, then the blade
        const px = bx + Math.cos(a) * 3, py = yy + Math.sin(a) * 3;
        leaf(ctx, px, py, a, l.L, l.W, l.bend, l.b, l.id, lanceolate);
      }
    }
    const tp = [];
    for (let yy = -8; yy <= h + 8; yy += 8) tp.push([tx(yy), yy]);
    twig(ctx, tp, 2.1, 2.1, 0.45);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ sprays for the broadleaf crowns
// 4 x 6 cells of 512 px. The spray grows from the top middle of its cell (v = 0) outward (v = 1).
export const SPRAY = { cx: 4, cy: 6, cell: 512 };
export const CELL = {
  camphorA: 0, camphorB: 1, camphorC: 2, peach: 3, osmA: 4, osmB: 5, bamboo: 6, blossom: 7, bambooB: 8, camphorD: 9, plumBlossom: 10, osmFlower: 11, tallow: 12, ginkgo: 13, tallowSeed: 14, ivy: 15,
  wisteria: 16, wisteriaLeaf: 17, magnolia: 18, crab: 19, pomegranate: 20, maple: 21, magnoliaLeaf: 22,
};
// id bands inside flower cells, read back by the shader: wisteria and magnolia run 0.905 (raceme top, tepal base) to
// 0.995 (raceme tip, tepal tip); crabapple and pomegranate keep flowers below 0.95 and buds or fruit above
export const FLOWER_ID = { lo: 0.905, span: 0.09, split: 0.95 };

// a branching spray: a main twig, side twigs, leaves alternate along each with a terminal cluster
function spray(ctx, R, ox, oy, o) {
  const S = SPRAY.cell;
  const twigs = [];
  const main = path(R, ox + S / 2 + (R() - 0.5) * 30, oy + 18, Math.PI / 2 + (R() - 0.5) * 0.3, o.mainL, (R() - 0.5) * 0.6, 0.12);
  twigs.push({ pts: main, w: o.twigW });
  for (let i = 0; i < o.sides; i++) {
    const t = 0.18 + (i / o.sides) * 0.65 + R() * 0.08;
    const [x, y, a] = along(main, t);
    const s = i % 2 ? 1 : -1;
    const pa = a + s * (0.5 + R() * 0.55);
    twigs.push({ pts: path(R, x, y, pa, o.sideL * (1.1 - t * 0.5) * (0.8 + R() * 0.4), -s * 0.4 * R(), 0.15, 8), w: o.twigW * 0.7 });
  }
  const leaves = [];
  for (const tw of twigs) {
    const n = Math.round(o.perTwig * (tw === twigs[0] ? 1.3 : 1));
    let side = R() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const t = 0.12 + (i / n) * 0.84 + (R() - 0.5) * 0.05;
      const [x, y, a] = along(tw.pts, Math.min(0.98, t));
      const ang = a + side * (o.angle[0] + R() * (o.angle[1] - o.angle[0]));
      const edgeOn = R() < 0.25;
      leaves.push({ x, y, ang, L: o.L[0] + R() * (o.L[1] - o.L[0]), W: (o.W[0] + R() * (o.W[1] - o.W[0])) * (edgeOn ? 0.35 + R() * 0.3 : 1), bend: side * (R() - 0.3) * o.bend, b: o.b[0] + R() * (o.b[1] - o.b[0]), id: R() * 0.86 });
      if (R() < 0.85) side = -side;
    }
    // the terminal cluster
    const [x, y, a] = along(tw.pts, 1);
    for (let k = 0; k < o.tip; k++) {
      const ang = a + (k - (o.tip - 1) / 2) * 0.55 + (R() - 0.5) * 0.3;
      leaves.push({ x, y, ang, L: o.L[1] * (0.8 + R() * 0.25), W: o.W[1] * (0.8 + R() * 0.2), bend: (R() - 0.5) * o.bend, b: o.b[0] + R() * (o.b[1] - o.b[0]) + 0.06, id: R() * 0.86 });
    }
  }
  // back to front: lower leaves first so the spray's top layer sits over them
  leaves.sort((p, q) => p.b - q.b);
  for (const tw of twigs) twig(ctx, tw.pts, tw.w, tw.w * 0.45);
  for (const l of leaves) leaf(ctx, l.x, l.y, l.ang, l.L, l.W, l.bend, l.b, l.id, o.shape, 0, o.gloss ?? 0);
  return twigs;
}

async function drawSprays(ctx) {
  const S = SPRAY.cell;
  const at = (i) => [(i % SPRAY.cx) * S, Math.floor(i / SPRAY.cx) * S];
  // each spray is drawn loose on a scratch sheet, then scaled into its cell with a clear margin, so no card ever
  // shows a cut edge
  const sheet = canvas2d(1024, 1024);
  const clip = async (i, fn) => {
    if (due()) await breathe();
    const [ox, oy] = at(i);
    const c = sheet, o = c.occ;
    c.clearRect(0, 0, 1024, 1024);
    o.fillStyle = '#fff'; o.fillRect(0, 0, 1024, 1024);
    fn(c, 256, 40);
    const d = c.getImageData(0, 0, 1024, 1024).data;
    let x0 = 1024, x1 = 0, y0 = 1024, y1 = 0;
    for (let y = 0; y < 1024; y++)
      for (let x = 0; x < 1024; x++)
        if (d[(y * 1024 + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const m = 10, bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const k = Math.min(1, (S - 2 * m) / bw, (S - 2 * m) / bh);
    const dx = ox + (S - bw * k) / 2, dy = oy + m;
    ctx.drawImage(c.canvas, x0, y0, bw, bh, dx, dy, bw * k, bh * k);
    ctx.occ.drawImage(o.canvas, x0, y0, bw, bh, dx, dy, bw * k, bh * k);
  };
  // camphor: glossy oval leaves with smooth edges, held out flat on short side twigs in a layered spray
  const camphor = { mainL: 380, sides: 6, sideL: 170, twigW: 5, perTwig: 8, tip: 3, angle: [0.8, 1.35], L: [58, 82], W: [15, 20], bend: 0.22, b: [0.34, 0.6], shape: camphorLeaf, gloss: 1 };
  await clip(CELL.camphorA, (ctx, ox, oy) => spray(ctx, rng(11), ox, oy, camphor));
  await clip(CELL.camphorB, (ctx, ox, oy) => spray(ctx, rng(12), ox, oy, { ...camphor, sides: 7, perTwig: 7, mainL: 360 }));
  await clip(CELL.camphorC, (ctx, ox, oy) => spray(ctx, rng(13), ox, oy, { ...camphor, sides: 5, perTwig: 8, sideL: 200 }));
  await clip(CELL.camphorD, (ctx, ox, oy) => { spray(ctx, rng(14), ox, oy, { ...camphor, sides: 7, perTwig: 9, mainL: 420, sideL: 180 }); });
  // osmanthus: narrow elliptic dark leaves, held out with light between them. Its flowers lie over them on cards of
  // their own (CELL.osmFlower): painted in here, they were holes in the leaves for the rest of the year
  const osm = { mainL: 410, sides: 6, sideL: 200, twigW: 4.5, perTwig: 8, tip: 3, angle: [0.6, 1.2], L: [60, 84], W: [10.5, 14], bend: 0.3, b: [0.24, 0.6], shape: elliptic };
  await clip(CELL.osmA, (ctx, ox, oy) => spray(ctx, rng(21), ox, oy, osm));
  await clip(CELL.osmB, (ctx, ox, oy) => spray(ctx, rng(22), ox, oy, { ...osm, sides: 5, perTwig: 9 }));
  // peach: long narrow folded leaves on a zigzag twig
  await clip(CELL.peach, (ctx, ox, oy) => spray(ctx, rng(31), ox, oy, { mainL: 420, sides: 3, sideL: 230, twigW: 4.5, perTwig: 9, tip: 4, angle: [0.4, 0.95], L: [96, 140], W: [10, 14], bend: 0.6, b: [0.32, 0.6], shape: lanceolate }));
  // peach blossom: five-petalled flowers crowding a bare twig, a few young leaves
  await clip(CELL.blossom, (ctx, ox, oy) => {
    const R = rng(41);
    const main = path(R, ox + S / 2, oy + 18, Math.PI / 2 + (R() - 0.5) * 0.3, 430, (R() - 0.5) * 0.5, 0.35, 12);
    const twigs = [main];
    for (let i = 0; i < 3; i++) { const [x, y, a] = along(main, 0.2 + i * 0.25 + R() * 0.1); twigs.push(path(R, x, y, a + (i % 2 ? 0.7 : -0.7), 180 + R() * 70, 0, 0.35, 8)); }
    for (const tw of twigs) twig(ctx, tw, tw === main ? 6 : 4, 2, 0.3);
    for (const tw of twigs)
      for (let k = 0; k < 5; k++) {
        const [x, y, a] = along(tw, 0.15 + R() * 0.8);
        leaf(ctx, x, y, a + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.5), 38 + R() * 22, 7, 0.2, 0.42 + R() * 0.2, 0.05 + R() * 0.25, lanceolate);
      }
    for (const tw of twigs)
      for (let k = 0; k < (tw === main ? 13 : 8); k++) {
        const [x, y] = along(tw, 0.08 + R() * 0.9);
        const r = 15 + R() * 8, fx = x + (R() - 0.5) * 22, fy = y + (R() - 0.5) * 22, id = 0.55 + R() * 0.43, rot = R() * 6.28;
        for (let p = 0; p < 5; p++) {
          const pa = rot + p * 1.2566;
          const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, r * 1.05);
          g.addColorStop(0, fill(0.24, id)); g.addColorStop(0.3, fill(0.42, id)); g.addColorStop(1, fill(0.66 + R() * 0.1, id));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(fx + Math.cos(pa) * r * 0.5, fy + Math.sin(pa) * r * 0.5, r * 0.52, r * 0.42, pa, 0, 6.283);
          ctx.fill();
        }
        // stamens
        ctx.fillStyle = fill(0.85, 0.5);
        for (let s = 0; s < 7; s++) { const sa = R() * 6.28, sr = R() * r * 0.3; ctx.beginPath(); ctx.arc(fx + Math.cos(sa) * sr, fy + Math.sin(sa) * sr, 1.3, 0, 6.283); ctx.fill(); }
      }
  });
  // plum blossom: one long shoot with a slight elbow and a couple of short spurs off it, the flowers sitting right on
  // the wood in ones and twos at the nodes, a few still in bud. No leaves: only twig and flower
  await clip(CELL.plumBlossom, (ctx, ox, oy) => {
    const R = rng(61);
    const runs = (x, y, a, L, n, turn) => {
      const pts = [[x, y]];
      for (let i = 0; i < n; i++) {
        if (i) a += (R() < 0.5 ? -1 : 1) * turn * (0.5 + R() * 0.6);
        const l = (L / n) * (0.8 + R() * 0.4);
        x += Math.cos(a) * l; y += Math.sin(a) * l;
        pts.push([x, y]);
      }
      return pts;
    };
    const main = runs(ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.1, 450, 2, 0.22);
    const twigs = [{ pts: main, w: 4.5 }];
    for (let i = 0; i < 2; i++) {
      const [x, y, a] = along(main, 0.3 + i * 0.32 + R() * 0.08);
      twigs.push({ pts: runs(x, y, a + (i % 2 ? 1 : -1) * (0.55 + R() * 0.3), 60 + R() * 45, 1, 0), w: 2.5 });
    }
    for (const tw of twigs) twig(ctx, tw.pts, tw.w, tw.w * 0.55, 0.3);
    for (const tw of twigs) {
      let len = 0;
      for (let i = 1; i < tw.pts.length; i++) len += Math.hypot(tw.pts[i][0] - tw.pts[i - 1][0], tw.pts[i][1] - tw.pts[i - 1][1]);
      const n = Math.max(2, Math.round(len / 19));
      for (let k = 0; k < n; k++) {
        const [x, y, a] = along(tw.pts, 0.05 + (k / n) * 0.93 + (R() - 0.5) * 0.03);
        const pair = R() < 0.55 ? 2 : 1;
        for (let j = 0; j < pair; j++) {
          const side = (j ? -1 : 1) * (R() < 0.5 ? 1 : -1), off = 4 + R() * 7;
          const fx = x + Math.cos(a + side * 1.57) * off, fy = y + Math.sin(a + side * 1.57) * off, id = 0.92 + R() * 0.07;
          if (R() < 0.2) {
            const g = ctx.createRadialGradient(fx - 2, fy - 2, 0, fx, fy, 7);
            g.addColorStop(0, fill(0.5, id)); g.addColorStop(1, fill(0.24, id));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 5.5 + R() * 2, 0, 6.283); ctx.fill();
            continue;
          }
          const r = 13 + R() * 5, rot = R() * 6.28;
          for (let p = 0; p < 5; p++) {
            const pa = rot + p * 1.2566;
            const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, r);
            g.addColorStop(0, fill(0.2, id)); g.addColorStop(0.35, fill(0.45, id)); g.addColorStop(1, fill(0.72 + R() * 0.08, id));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(fx + Math.cos(pa) * r * 0.48, fy + Math.sin(pa) * r * 0.48, r * 0.52, 0, 6.283);
            ctx.fill();
          }
          // stamens: a ring of fine filaments tipped pale gold (shade near 1)
          ctx.fillStyle = fill(0.97, id);
          for (let q = 0; q < 9; q++) { const sa = R() * 6.28, sr = r * (0.2 + R() * 0.2); ctx.beginPath(); ctx.arc(fx + Math.cos(sa) * sr, fy + Math.sin(sa) * sr, 1.4, 0, 6.283); ctx.fill(); }
        }
      }
    }
  });
  // osmanthus in flower, the flowers alone: dense fascicles of tiny four-petalled florets where the leaves would join
  // a twig, laid over the crown's leaves in autumn
  await clip(CELL.osmFlower, (ctx, ox, oy) => {
    const R = rng(71);
    // clusters scattered over an oval, none touching, so far off they read as a speckle and close by as fascicles
    const placed = [];
    for (let k = 0; k < 400 && placed.length < 34; k++) {
      const a = R() * 6.283, d = Math.sqrt(R());
      const x = ox + S / 2 + Math.cos(a) * d * 200, y = oy + 230 + Math.sin(a) * d * 215, cr = 9 + R() * 10;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < p[2] + cr + 6)) continue;
      placed.push([x, y, cr]);
      const nf = Math.round(cr * 0.9 + R() * 5);
      for (let f = 0; f < nf; f++) {
        const fa = R() * 6.28, fd = Math.sqrt(R()) * cr;
        const fx = x + Math.cos(fa) * fd, fy = y + Math.sin(fa) * fd, r = 3.4 + R() * 1.6;
        ctx.fillStyle = fill(0.4 + R() * 0.35, 0.93 + R() * 0.06);
        for (let p = 0; p < 4; p++) { const pa = p * 1.571 + R(); ctx.beginPath(); ctx.arc(fx + Math.cos(pa) * r * 0.55, fy + Math.sin(pa) * r * 0.55, r * 0.6, 0, 6.283); ctx.fill(); }
      }
    }
  });
  // Chinese tallow (乌桕): rhombic leaves held out on long slender stalks along a slender twig, so they flutter
  await clip(CELL.tallow, (ctx, ox, oy) => {
    const R = rng(81);
    const main = path(R, ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.3, 400, (R() - 0.5) * 0.5, 0.14, 10);
    const twigs = [main];
    for (let i = 0; i < 3; i++) { const [x, y, a] = along(main, 0.2 + i * 0.24 + R() * 0.06); twigs.push(path(R, x, y, a + (i % 2 ? 0.75 : -0.75), 150 + R() * 60, i % 2 ? -0.3 : 0.3, 0.15, 6)); }
    for (const tw of twigs) twig(ctx, tw, tw === main ? 4 : 2.8, 1.4, 0.4);
    const ls = [];
    for (const tw of twigs) {
      const n = tw === main ? 7 : 4;
      let side = R() < 0.5 ? -1 : 1;
      for (let k = 0; k < n; k++) {
        const [x, y, a] = along(tw, 0.14 + (k / n) * 0.86 + (R() - 0.5) * 0.04);
        const pa = a + side * (0.55 + R() * 0.7), pl = 24 + R() * 22;
        const edgeOn = R() < 0.22;
        ls.push({ x0: x, y0: y, x: x + Math.cos(pa) * pl, y: y + Math.sin(pa) * pl, ang: pa + (R() - 0.5) * 0.6, L: 60 + R() * 30, W: (27 + R() * 10) * (edgeOn ? 0.35 + R() * 0.3 : 1), bend: (R() - 0.5) * 0.35, b: 0.34 + R() * 0.3, id: R() * 0.86 });
        side = -side;
      }
    }
    ls.sort((p, q) => p.b - q.b);
    for (const l of ls) { petiole(ctx, l.x0, l.y0, l.x, l.y, 1.6, l.b, l.id); leaf(ctx, l.x, l.y, l.ang, l.L, l.W, l.bend, l.b, l.id, rhombic, 1); }
  });
  // tallow in winter: the bare twig tips carry the split capsules' white waxy seeds, three to a capsule
  await clip(CELL.tallowSeed, (ctx, ox, oy) => {
    const R = rng(83);
    const main = path(R, ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.2, 380, (R() - 0.5) * 0.4, 0.2, 9);
    const twigs = [main];
    for (let i = 0; i < 5; i++) { const [x, y, a] = along(main, 0.15 + i * 0.16 + R() * 0.05); twigs.push(path(R, x, y, a + (i % 2 ? 1 : -1) * (0.45 + R() * 0.4), 90 + R() * 90, 0, 0.3, 5)); }
    for (const tw of twigs) twig(ctx, tw, tw === main ? 4.5 : 2.6, 1.3, 0.3);
    for (const tw of twigs) {
      const [x, y, a] = along(tw, 1);
      const nc = 2 + Math.floor(R() * 4);
      for (let c = 0; c < nc; c++) {
        const ca = a + (R() - 0.5) * 1.6, cd = 6 + R() * 26, cx = x + Math.cos(ca) * cd, cy = y + Math.sin(ca) * cd, id = 0.93 + R() * 0.06;
        for (let k = 0; k < 3; k++) {
          const sa = c * 2.1 + k * 2.094 + R() * 0.4, sx = cx + Math.cos(sa) * 5.5, sy = cy + Math.sin(sa) * 5.5, r = 5 + R() * 1.6;
          const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, 0, sx, sy, r);
          g.addColorStop(0, fill(0.95, id)); g.addColorStop(0.7, fill(0.72, id)); g.addColorStop(1, fill(0.45, id));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.fill();
        }
      }
    }
  });
  // ginkgo (银杏): fans in rosettes of three to five on short spur shoots along the twig, a few single on the long shoot
  await clip(CELL.ginkgo, (ctx, ox, oy) => {
    const R = rng(91);
    const main = path(R, ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.2, 420, (R() - 0.5) * 0.3, 0.08, 10);
    const twigs = [main];
    for (let i = 0; i < 2; i++) { const [x, y, a] = along(main, 0.3 + i * 0.3 + R() * 0.05); twigs.push(path(R, x, y, a + (i % 2 ? 0.7 : -0.7), 170 + R() * 50, 0, 0.1, 6)); }
    for (const tw of twigs) twig(ctx, tw, tw === main ? 4.5 : 3, 2, 0.42);
    const ls = [];
    for (const tw of twigs) {
      const n = tw === main ? 6 : 3;
      for (let k = 0; k < n; k++) {
        const [x, y, a] = along(tw, 0.12 + (k / n) * 0.84);
        // the spur: a knob off the twig
        const sa = a + (k % 2 ? 1 : -1) * (0.9 + R() * 0.5), sx = x + Math.cos(sa) * 9, sy = y + Math.sin(sa) * 9;
        twig(ctx, [[x, y], [sx, sy]], 5, 4, 0.38);
        const m = 3 + Math.floor(R() * 3);
        for (let j = 0; j < m; j++) {
          const pa = sa + (j - (m - 1) / 2) * (0.55 + R() * 0.2) + (R() - 0.5) * 0.3, pl = 26 + R() * 18;
          ls.push({ x0: sx, y0: sy, x: sx + Math.cos(pa) * pl, y: sy + Math.sin(pa) * pl, ang: pa + (R() - 0.5) * 0.3, r: 34 + R() * 14, half: 0.85 + R() * 0.35, b: 0.36 + R() * 0.3, id: R() * 0.86, cleft: R() < 0.6 ? 0.15 + R() * 0.3 : 0.04 });
        }
      }
    }
    ls.sort((p, q) => p.b - q.b);
    for (const l of ls) { petiole(ctx, l.x0, l.y0, l.x, l.y, 1.5, l.b, l.id); fan(ctx, l.x, l.y, l.ang, l.r, l.half, l.b, l.id, l.cleft); }
  });
  // Boston ivy (爬山虎): a stem climbing the wall, its three-lobed leaves held out on long stalks and lapped like tiles
  await clip(CELL.ivy, (ctx, ox, oy) => {
    const R = rng(97);
    const main = path(R, ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.3, 440, (R() - 0.5) * 0.8, 0.3, 12);
    const twigs = [main];
    for (let i = 0; i < 3; i++) { const [x, y, a] = along(main, 0.2 + i * 0.25 + R() * 0.06); twigs.push(path(R, x, y, a + (i % 2 ? 0.8 : -0.8), 130 + R() * 90, i % 2 ? -0.5 : 0.5, 0.35, 7)); }
    for (const tw of twigs) twig(ctx, tw, tw === main ? 3.6 : 2.4, 1.6, 0.36);
    // tendrils ending in the pads that hold it to the wall
    for (const tw of twigs)
      for (let k = 0; k < 5; k++) {
        const [x, y, a] = along(tw, 0.1 + R() * 0.85), ta = a + (R() < 0.5 ? -1 : 1) * (0.8 + R() * 0.6);
        const t2 = path(R, x, y, ta, 18 + R() * 16, (R() - 0.5) * 1.5, 0.4, 4);
        twig(ctx, t2, 1.4, 1.1, 0.36);
        const e = t2[t2.length - 1];
        ctx.fillStyle = fill(0.36, 0.5, 1); ctx.beginPath(); ctx.arc(e[0], e[1], 2.2, 0, 6.283); ctx.fill();
      }
    const ls = [];
    for (const tw of twigs) {
      const n = tw === main ? 8 : 4;
      let side = R() < 0.5 ? -1 : 1;
      for (let k = 0; k < n; k++) {
        const [x, y, a] = along(tw, 0.1 + (k / n) * 0.88);
        const pa = a + side * (0.5 + R() * 0.8), pl = 28 + R() * 26, L = 66 + R() * 40;
        ls.push({ x0: x, y0: y, x: x + Math.cos(pa) * pl, y: y + Math.sin(pa) * pl, ang: pa + (R() - 0.5) * 0.5, L, W: L * (0.4 + R() * 0.08), b: 0.34 + R() * 0.32, id: R() * 0.86 });
        side = -side;
      }
    }
    ls.sort((p, q) => p.b - q.b);
    for (const l of ls) {
      petiole(ctx, l.x0, l.y0, l.x, l.y, 1.8, l.b, l.id);
      for (const [da, k] of [[-0.78, 0.78], [0.78, 0.78], [0, 1]]) leaf(ctx, l.x, l.y, l.ang + da, l.L * k, l.W * (k < 1 ? 0.85 : 1), 0, l.b * (k < 1 ? 0.92 : 1), l.id, lobe, 1, 1);
    }
  });
  // bamboo: a branchlet divides and divides again, and every tip carries two to four slim leaves, a hand's breadth long
  // and as wide as a finger, that lean together and hang. (Painted a foot long and fanned wide, they read as maple.)
  for (const [cell, seed] of [[CELL.bamboo, 51], [CELL.bambooB, 52]])
    await clip(cell, (ctx, ox, oy) => {
      const R = rng(seed);
      const main = path(R, ox + S / 2 + (R() - 0.5) * 40, oy + 12, Math.PI / 2 + (R() - 0.5) * 0.3, 410, (R() - 0.5) * 0.4, 0.12, 10);
      const twigs = [[main, 2.6]], tips = [];
      let side = R() < 0.5 ? -1 : 1;
      for (let i = 0; i < 11; i++) {
        const [x, y, a] = along(main, 0.05 + (i / 11) * 0.91), t = path(R, x, y, a + side * (0.55 + R() * 0.45), (190 - i * 9) * (0.8 + R() * 0.4), -side * (0.2 + R() * 0.3), 0.14, 6);
        twigs.push([t, 1.7]);
        let s2 = side;
        for (let k = 0; k < 3; k++) {
          const [u, v, b] = along(t, 0.22 + k * 0.27 + R() * 0.08), q = path(R, u, v, b + s2 * (0.4 + R() * 0.4), 26 + R() * 26, 0, 0.1, 3);
          twigs.push([q, 1.1]); tips.push(q); s2 = -s2;
        }
        tips.push(t); side = -side;
      }
      tips.push(main);
      for (const [t, w] of twigs) twig(ctx, t, w, w * 0.6, 0.5);
      const ls = [];
      for (const t of tips) {
        // the last leaf runs on from the twig, the others stand off it lower down, alternately, all bowed the one way
        const n = 2 + Math.floor(R() * 3), b = 0.32 + R() * 0.28, bow = (R() - 0.5) * 0.9;
        let sd = R() < 0.5 ? -1 : 1;
        for (let k = 0; k < n; k++) {
          const [x, y, a] = along(t, Math.max(0, 1 - k * 0.3));
          ls.push({ x, y, ang: a + (k ? sd * (0.3 + R() * 0.22) : (R() - 0.5) * 0.2), L: (62 + R() * 34) * (1 - k * 0.08), W: (4.4 + R() * 1.8) * (R() < 0.25 ? 0.55 : 1), bend: bow + (R() - 0.5) * 0.3, b: b + (R() - 0.5) * 0.14, id: R() * 0.86 });
          sd = -sd;
        }
      }
      ls.sort((p, q) => p.b - q.b);
      for (const l of ls) leaf(ctx, l.x, l.y, l.ang, l.L, l.W, l.bend, l.b, l.id, acuminate);
    });

  const { lo: fLo, span: fSpan, split: fSplit } = FLOWER_ID;
  // wisteria (紫藤) in flower: a length of old stem across the top, racemes hanging from it, a young pinnate leaf or two
  // unfolding where they hang. Each raceme opens from the top: pale broad flowers there, smaller and deeper toward the
  // tip, buds at the very end (the id runs down it)
  await clip(CELL.wisteria, (ctx, ox, oy) => {
    const R = rng(111);
    const stem = path(R, ox + 10, oy + 26, 0.06, 500, (R() - 0.5) * 0.25, 0.1, 10);
    for (let k = 0; k < 3; k++) {
      const [x, y, a] = along(stem, 0.12 + k * 0.36 + R() * 0.08);
      pinnate(ctx, R, x, y, a + (k % 2 ? 1 : -1) * (0.5 + R() * 0.4) - 0.5, 120 + R() * 40, 4, 0.3 + R() * 0.15, 0.1 + R() * 0.5, true);
    }
    twig(ctx, stem, 7, 5, 0.34);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const [x, y] = along(stem, 0.05 + (i / (n - 1)) * 0.9 + (R() - 0.5) * 0.04);
      raceme(ctx, R, x, y + 3, 300 + R() * 160, fLo, fSpan);
    }
  });
  // wisteria in leaf: long pinnate leaves of eleven to fifteen leaflets hanging from a slender shoot
  await clip(CELL.wisteriaLeaf, (ctx, ox, oy) => {
    const R = rng(113);
    const main = path(R, ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.3, 400, (R() - 0.5) * 0.6, 0.12, 10);
    twig(ctx, main, 4, 2.4, 0.38);
    const ls = [];
    for (let k = 0; k < 5; k++) {
      const [x, y, a] = along(main, 0.08 + k * 0.2 + R() * 0.05);
      ls.push([x, y, a + (k % 2 ? 1 : -1) * (0.45 + R() * 0.4), 220 + R() * 90, 5 + Math.floor(R() * 3), 0.3 + R() * 0.3, R() * 0.86]);
    }
    for (const [x, y, a, L, np, b, id] of ls) pinnate(ctx, R, x, y, a, L, np, b, id, false);
  });
  // yulan magnolia (玉兰) on the bare wood: a stout shoot and its side shoots, a big upright goblet of tepals at the end
  // of each and on short spurs, some still in their furred bud cases. The id runs up each tepal from its base
  await clip(CELL.magnolia, (ctx, ox, oy) => {
    const R = rng(121);
    const main = path(R, ox + S / 2, oy + 14, Math.PI / 2 + (R() - 0.5) * 0.1, 400, (R() - 0.5) * 0.2, 0.06, 8);
    const shoots = [main];
    for (let i = 0; i < 3; i++) {
      const [x, y, a] = along(main, 0.22 + i * 0.22 + R() * 0.06);
      shoots.push(path(R, x, y, a + (i % 2 ? 1 : -1) * (0.45 + R() * 0.25), 130 + R() * 90, 0, 0.08, 5));
    }
    shoots.forEach((s, i) => twig(ctx, s, i ? 5 : 8, i ? 3.2 : 5, 0.3));
    const fl = [];
    for (const s of shoots) {
      const [x, y, a] = along(s, 1);
      fl.push([x, y, a, s === main ? 1.15 : 0.9 + R() * 0.2]);
      const nsp = s === main ? 2 : 1;
      for (let k = 0; k < nsp; k++) {
        const [sx, sy, sa] = along(s, 0.3 + R() * 0.45), aa = sa + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.4);
        const ex = sx + Math.cos(aa) * 16, ey = sy + Math.sin(aa) * 16;
        twig(ctx, [[sx, sy], [ex, ey]], 4, 3, 0.3);
        fl.push([ex, ey, aa, 0.75 + R() * 0.25, R() < 0.3]);
      }
    }
    for (const [x, y, a, k, bud] of fl) {
      if (bud) { budCase(ctx, x, y, a, 26 * k); continue; }
      goblet(ctx, R, x, y, a, 120 * k, fLo, fSpan);
    }
  });
  // magnolia leaves: big obovate glossy blades crowding the end of a stout shoot
  await clip(CELL.magnoliaLeaf, (ctx, ox, oy) => spray(ctx, rng(123), ox, oy, { mainL: 400, sides: 3, sideL: 200, twigW: 6, perTwig: 4, tip: 3, angle: [0.55, 1.1], L: [140, 190], W: [44, 58], bend: 0.18, b: [0.34, 0.62], shape: obovate, gloss: 1 }));
  // crabapple (垂丝海棠): umbels of rose flowers hanging on long dark stalks from spurs along the twig, each umbel with a
  // tuft of young leaves; open flowers keep their ids under the split, the carmine buds over it
  await clip(CELL.crab, (ctx, ox, oy) => {
    const R = rng(131);
    const main = path(R, ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.3, 420, (R() - 0.5) * 0.5, 0.2, 10);
    const twigs = [main];
    for (let i = 0; i < 2; i++) { const [x, y, a] = along(main, 0.3 + i * 0.3); twigs.push(path(R, x, y, a + (i % 2 ? 0.7 : -0.7), 170 + R() * 60, 0, 0.2, 6)); }
    for (const tw of twigs) twig(ctx, tw, tw === main ? 5 : 3.4, 2, 0.3);
    const spurs = [];
    for (const tw of twigs) for (let k = 0, n = tw === main ? 5 : 3; k < n; k++) spurs.push(along(tw, 0.12 + (k / n) * 0.85 + R() * 0.05));
    for (const [x, y, a] of spurs)
      for (let l = 0; l < 3; l++) leaf(ctx, x, y, a + (l - 1) * 0.9 + (R() - 0.5) * 0.4, 40 + R() * 18, 13, 0.2, 0.36 + R() * 0.2, R() * 0.86, elliptic);
    for (const [x, y, a] of spurs) {
      const nf = 4 + Math.floor(R() * 4);
      for (let f = 0; f < nf; f++) {
        // the stalks fan out and droop under the flower's weight
        const fa = a + (f - (nf - 1) / 2) * 0.42 + (R() - 0.5) * 0.3, L = 40 + R() * 36;
        const st = path(R, x, y, fa, L, (Math.cos(fa) > 0 ? 1 : -1) * 0.5, 0.1, 4);
        const e = st[st.length - 1], bud = R() < 0.35;
        const id = bud ? fSplit + 0.015 + R() * 0.03 : fLo + 0.005 + R() * (fSplit - fLo - 0.015);
        ctx.save(); ctx.strokeStyle = fill(0.3, 0.985); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(st[0][0], st[0][1]);
        for (const p of st) ctx.lineTo(p[0], p[1]);
        ctx.stroke(); ctx.restore();
        if (bud) { budBall(ctx, e[0], e[1], 6 + R() * 2, id); continue; }
        rose5(ctx, R, e[0], e[1], 14 + R() * 5, id, 0.3);
      }
    }
  });
  // pomegranate (石榴): narrow glossy leaves crowded on the shoot; at its tips the waxy scarlet flowers, a calyx tube
  // crowned with crumpled petals (ids under the split), and on others the young fruit (over it)
  await clip(CELL.pomegranate, (ctx, ox, oy) => {
    const R = rng(141);
    const twigs = spray(ctx, R, ox, oy, { mainL: 400, sides: 4, sideL: 180, twigW: 4, perTwig: 9, tip: 4, angle: [0.5, 1.1], L: [52, 74], W: [12, 16], bend: 0.25, b: [0.3, 0.6], shape: elliptic, gloss: 1 });
    twigs.forEach((tw, i) => {
      const [x, y, a] = along(tw.pts, 1);
      if (i % 2 === 0) pomFlower(ctx, R, x, y, a, 1 + R() * 0.25, fLo, fSplit);
      else pomFruit(ctx, x, y, a, 20 + R() * 6, fSplit + 0.01 + R() * 0.03);
      const [mx, my, ma] = along(tw.pts, 0.55 + R() * 0.2);
      if (R() < 0.6) pomFlower(ctx, R, mx, my, ma + (R() < 0.5 ? -1 : 1) * 0.8, 0.8, fLo, fSplit);
    });
  });
  // Japanese maple (鸡爪槭): leaves in opposite pairs on long stalks along a fine twig, each cut nearly to the stalk into
  // seven narrow lobes spread like a hand, the pairs layered flat over each other
  await clip(CELL.maple, (ctx, ox, oy) => {
    const R = rng(151);
    const main = path(R, ox + S / 2, oy + 16, Math.PI / 2 + (R() - 0.5) * 0.3, 420, (R() - 0.5) * 0.5, 0.12, 10);
    const twigs = [main];
    for (let i = 0; i < 3; i++) { const [x, y, a] = along(main, 0.2 + i * 0.24); twigs.push(path(R, x, y, a + (i % 2 ? 0.8 : -0.8), 150 + R() * 60, i % 2 ? -0.3 : 0.3, 0.12, 6)); }
    for (const tw of twigs) twig(ctx, tw, tw === main ? 3.2 : 2.2, 1.2, 0.36);
    const ls = [];
    for (const tw of twigs) {
      const n = tw === main ? 5 : 3;
      for (let k = 0; k < n; k++) {
        const [x, y, a] = along(tw, 0.15 + (k / n) * 0.82);
        for (const s of [-1, 1]) {
          const pa = a + s * (0.7 + R() * 0.5), pl = 26 + R() * 18;
          ls.push({ x0: x, y0: y, x: x + Math.cos(pa) * pl, y: y + Math.sin(pa) * pl, ang: pa + (R() - 0.5) * 0.3, L: 56 + R() * 20, b: 0.34 + R() * 0.3, id: R() * 0.86 });
        }
      }
    }
    ls.sort((p, q) => p.b - q.b);
    for (const l of ls) {
      petiole(ctx, l.x0, l.y0, l.x, l.y, 1.4, l.b, l.id);
      for (const [da, k] of [[-1.45, 0.42], [1.45, 0.42], [-0.98, 0.72], [0.98, 0.72], [-0.5, 0.92], [0.5, 0.92], [0, 1]]) leaf(ctx, l.x, l.y, l.ang + da, l.L * k, l.L * k * 0.17, (R() - 0.5) * 0.2, l.b * (0.92 + 0.08 * k), l.id, acuminate, 0, 0);
    }
  });
}

const obovate = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 1.3)), 0.72);
// a tepal or petal: an obovate blade whose id and shade run from its base to its tip
function tepal(ctx, x, y, ang, L, W, b0, b1, id0, id1, cup = 0) {
  const n = 12, P = new Path2D(), ax = [], ay = [];
  for (let i = 0; i <= n; i++) { const t = i / n; ax.push(x + Math.cos(ang) * L * t); ay.push(y + Math.sin(ang) * L * t); }
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  P.moveTo(x, y);
  for (let i = 1; i <= n; i++) { const w = W * obovate(Math.min(0.999, i / n)) * (1 + cup * (i / n)); P.lineTo(ax[i] + nx * w, ay[i] + ny * w); }
  for (let i = n; i >= 1; i--) { const w = W * obovate(Math.min(0.999, i / n)) * (1 - cup * 0.3 * (i / n)); P.lineTo(ax[i] - nx * w, ay[i] - ny * w); }
  P.closePath();
  const g = ctx.createLinearGradient(x, y, ax[n], ay[n]);
  g.addColorStop(0, fill(b0, id0)); g.addColorStop(0.55, fill((b0 + b1) * 0.5 + 0.04, (id0 + id1) * 0.5)); g.addColorStop(1, fill(b1, id1));
  ctx.fillStyle = g;
  ctx.fill(P);
  const o = ctx.occ;
  if (o) { o.save(); o.shadowColor = 'rgba(0,0,0,0.5)'; o.shadowBlur = Math.max(3, W * 0.4); o.shadowOffsetX = 1.5; o.shadowOffsetY = 2.5; o.fillStyle = '#fff'; o.fill(P); o.restore(); }
}

// a raceme hanging from (x, y): florets in whorls round a drooping axis, broad and open at the top, buds at the tip
function raceme(ctx, R, x, y, L, lo, span) {
  const bow = (R() - 0.5) * 30, wob = R() * 6.28;
  const ax = (t) => x + bow * t * t + Math.sin(t * 5 + wob) * 4, ay = (t) => y + t * L;
  const fl = [];
  for (let t = 0.02; t < 1; t += 0.035 + 0.015 * t) {
    const w = 34 * (1 - 0.72 * t) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 5 + 0.2) * 0.5), 0.5);
    for (let k = 0; k < 3; k++) {
      const side = k === 0 ? -1 : k === 1 ? 1 : (R() - 0.5) * 0.6;
      fl.push({ t, x: ax(t) + side * w * (0.6 + 0.4 * R()), y: ay(t) + (R() - 0.5) * 6, front: k === 2, s: 15 * (1 - 0.62 * t) * (0.85 + 0.3 * R()), id: lo + span * Math.min(0.999, t + (R() - 0.5) * 0.06) });
    }
  }
  // the axis and the stalks first, the far florets, then the near ones over them
  ctx.save(); ctx.strokeStyle = fill(0.3, lo + span * 0.5); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(ax(0), ay(0)); for (let t = 0; t <= 1; t += 0.05) ctx.lineTo(ax(t), ay(t)); ctx.stroke(); ctx.restore();
  fl.sort((a, b) => (a.front - b.front) || (b.t - a.t));
  for (const f of fl) {
    if (f.t > 0.86) { budBall(ctx, f.x, f.y, f.s * 0.42, f.id); continue; }
    // the keel and wings, darker, under the standard: a broad pale petal reflexed upward with a light eye
    ctx.fillStyle = fill(0.36, f.id);
    ctx.beginPath(); ctx.ellipse(f.x, f.y + f.s * 0.28, f.s * 0.42, f.s * 0.32, 0, 0, 6.283); ctx.fill();
    const g = ctx.createRadialGradient(f.x, f.y - f.s * 0.12, 0, f.x, f.y - f.s * 0.05, f.s * 0.62);
    g.addColorStop(0, fill(0.95, f.id)); g.addColorStop(0.3, fill(0.74, f.id)); g.addColorStop(1, fill(0.55, f.id));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(f.x, f.y - f.s * 0.06, f.s * 0.6, f.s * 0.48, 0, 0, 6.283); ctx.fill();
  }
  const o = ctx.occ;
  if (o) { o.save(); o.shadowColor = 'rgba(0,0,0,0.4)'; o.shadowBlur = 6; o.shadowOffsetY = 3; o.fillStyle = '#fff'; for (const f of fl) { o.beginPath(); o.arc(f.x, f.y, f.s * 0.5, 0, 6.283); o.fill(); } o.restore(); }
}

// a pinnate leaf from (x, y): a rachis with np pairs of leaflets and one at its end; young ones smaller and folded
function pinnate(ctx, R, x, y, ang, L, np, b, id, young) {
  const rach = path(R, x, y, ang, L, (R() - 0.5) * 0.5 + 0.3, 0.05, 8);
  const k = young ? 0.7 : 1;
  for (let i = 1; i <= np; i++) {
    const [px, py, a] = along(rach, i / (np + 0.6));
    for (const s of [-1, 1]) {
      const Ll = L * 0.24 * k * (0.75 + 0.25 * Math.sin(Math.PI * i / (np + 1))), aa = a + s * (young ? 0.6 : 1.05 + R() * 0.25);
      leaf(ctx, px, py, aa, Ll, Ll * (young ? 0.18 : 0.26), s * 0.15, b * (0.9 + 0.2 * R()), Math.min(0.86, id + R() * 0.06), elliptic, 0, 0);
    }
  }
  const [ex, ey, ea] = along(rach, 1);
  leaf(ctx, ex, ey, ea, L * 0.26 * k, L * 0.26 * k * 0.27, 0, b, id, elliptic);
  twig(ctx, rach, 1.8, 1.2, 0.4);
}

// a magnolia flower pointing along ang: the back tepals spread a little, the front ones close round them
function goblet(ctx, R, x, y, ang, L, lo, span) {
  // the furred bract cup it opens from
  ctx.save(); ctx.fillStyle = fill(0.42, 0.5, 1); ctx.beginPath(); ctx.ellipse(x, y, L * 0.09, L * 0.07, ang, 0, 6.283); ctx.fill(); ctx.restore();
  const back = [-0.42, 0.42, -0.16, 0.16], front = [-0.26, 0.26, 0];
  for (const da of back) tepal(ctx, x, y, ang + da + (R() - 0.5) * 0.08, L * (0.86 + R() * 0.1), L * 0.2, 0.3, 0.55, lo, lo + span * 0.98);
  for (const da of front) tepal(ctx, x, y, ang + da + (R() - 0.5) * 0.06, L * (0.92 + R() * 0.08), L * 0.22, 0.45, 0.84, lo, lo + span * 0.98, 0.1);
}
function budCase(ctx, x, y, ang, L) {
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x + Math.cos(ang) * L, y + Math.sin(ang) * L);
  g.addColorStop(0, fill(0.35, 0.5, 1)); g.addColorStop(1, fill(0.62, 0.5, 1));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x + Math.cos(ang) * L * 0.5, y + Math.sin(ang) * L * 0.5, L * 0.5, L * 0.22, ang, 0, 6.283); ctx.fill();
  ctx.restore();
}
function budBall(ctx, x, y, r, id) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  g.addColorStop(0, fill(0.7, id)); g.addColorStop(1, fill(0.32, id));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 0.85, r, 0, 0, 6.283); ctx.fill();
}
// a five-petalled flower face on, pale at the heart, with a boss of stamens
function rose5(ctx, R, x, y, r, id, heart) {
  const rot = R() * 6.28;
  for (let p = 0; p < 5; p++) {
    const pa = rot + p * 1.2566;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, fill(0.85, id)); g.addColorStop(heart, fill(0.7, id)); g.addColorStop(1, fill(0.5 + R() * 0.1, id));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x + Math.cos(pa) * r * 0.5, y + Math.sin(pa) * r * 0.5, r * 0.5, r * 0.42, pa, 0, 6.283); ctx.fill();
  }
  ctx.fillStyle = fill(0.97, 0.5);
  for (let s = 0; s < 8; s++) { const sa = R() * 6.28, sr = R() * r * 0.28; ctx.beginPath(); ctx.arc(x + Math.cos(sa) * sr, y + Math.sin(sa) * sr, 1.3, 0, 6.283); ctx.fill(); }
}
// a pomegranate flower pointing along ang: the scarlet calyx tube with its pointed lobes, the crumpled petals out of it
function pomFlower(ctx, R, x, y, ang, k, lo, split) {
  const c = Math.cos(ang), s = Math.sin(ang), nx = -s, ny = c, L = 30 * k;
  const id = lo + 0.01 + R() * (split - lo - 0.03);
  ctx.save();
  const P = new Path2D();
  P.moveTo(x + nx * 4 * k, y + ny * 4 * k); P.lineTo(x + c * L + nx * 9 * k, y + s * L + ny * 9 * k);
  P.lineTo(x + c * L - nx * 9 * k, y + s * L - ny * 9 * k); P.lineTo(x - nx * 4 * k, y - ny * 4 * k); P.closePath();
  const g = ctx.createLinearGradient(x, y, x + c * L, y + s * L);
  g.addColorStop(0, fill(0.32, id)); g.addColorStop(1, fill(0.6, id));
  ctx.fillStyle = g; ctx.fill(P);
  for (let p = 0; p < 7; p++) {
    const pa = ang + (p - 3) * 0.42 + (R() - 0.5) * 0.3, pr = (11 + R() * 5) * k;
    const px = x + c * (L + 5 * k) + Math.cos(pa) * pr * 0.5, py = y + s * (L + 5 * k) + Math.sin(pa) * pr * 0.5;
    const g2 = ctx.createRadialGradient(px, py, 0, px, py, pr);
    g2.addColorStop(0, fill(0.82, id)); g2.addColorStop(1, fill(0.5, id));
    ctx.fillStyle = g2; ctx.beginPath(); ctx.ellipse(px, py, pr * 0.6, pr * 0.42, pa, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}
function pomFruit(ctx, x, y, ang, r, id) {
  const cx = x + Math.cos(ang) * r, cy = y + Math.sin(ang) * r;
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 0, cx, cy, r);
  g.addColorStop(0, fill(0.9, id)); g.addColorStop(0.6, fill(0.6, id)); g.addColorStop(1, fill(0.32, id));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill();
  // the crown of the old calyx on its far end
  ctx.fillStyle = fill(0.4, id);
  const tx = cx + Math.cos(ang) * r, ty = cy + Math.sin(ang) * r;
  for (let k = -2; k <= 2; k++) { const a = ang + k * 0.4; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(a) * r * 0.45 - Math.sin(a) * 3, ty + Math.sin(a) * r * 0.45 + Math.cos(a) * 3); ctx.lineTo(tx + Math.cos(a) * r * 0.45 + Math.sin(a) * 3, ty + Math.sin(a) * r * 0.45 - Math.cos(a) * 3); ctx.fill(); }
}

// ------------------------------------------------------------------ texture with coverage-true mips
async function toTexture(img, w, h, wrapT) {
  const dims = [[w, h]];
  let P = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const a = img[i * 4 + 3] / 255;
    P[i * 4] = (img[i * 4] / 255) * a; P[i * 4 + 1] = (img[i * 4 + 1] / 255) * a; P[i * 4 + 2] = (img[i * 4 + 2] / 255) * a; P[i * 4 + 3] = a;
  }
  const levels = [P];
  let pw = w, ph = h;
  while (pw > 1 || ph > 1) {
    if (due()) await breathe();
    const nw = Math.max(1, pw >> 1), nh = Math.max(1, ph >> 1);
    const Q = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      if (due()) await breathe();
      for (let x = 0; x < nw; x++) {
        const x0 = Math.min(pw - 1, x * 2), x1 = Math.min(pw - 1, x * 2 + 1), y0 = Math.min(ph - 1, y * 2), y1 = Math.min(ph - 1, y * 2 + 1);
        const a = (y0 * pw + x0) * 4, b = (y0 * pw + x1) * 4, c = (y1 * pw + x0) * 4, d = (y1 * pw + x1) * 4, o = (y * nw + x) * 4;
        for (let k = 0; k < 4; k++) Q[o + k] = (P[a + k] + P[b + k] + P[c + k] + P[d + k]) * 0.25;
      }
    }
    levels.push(Q); dims.push([nw, nh]);
    P = Q; pw = nw; ph = nh;
  }
  // straight colour back out; empty texels take their parent's colour so filtering never pulls in black
  const out = new Array(levels.length);
  for (let L = levels.length - 1; L >= 0; L--) {
    const [lw, lh] = dims[L], Q = levels[L], U8 = new Uint8Array(lw * lh * 4);
    const up = out[L + 1], uw = up ? dims[L + 1][0] : 0, uh = up ? dims[L + 1][1] : 0;
    for (let y = 0; y < lh; y++) {
      if (due()) await breathe();
      for (let x = 0; x < lw; x++) {
        const i = (y * lw + x) * 4, a = Q[i + 3];
        if (a > 0.5 / 255) {
          U8[i] = q8(Q[i] / a); U8[i + 1] = q8(Q[i + 1] / a); U8[i + 2] = q8(Q[i + 2] / a);
        } else if (up) {
          const j = (Math.min(uh - 1, y >> 1) * uw + Math.min(uw - 1, x >> 1)) * 4;
          U8[i] = up[j]; U8[i + 1] = up[j + 1]; U8[i + 2] = up[j + 2];
        } else { U8[i] = 128; U8[i + 1] = 128; U8[i + 2] = 0; }
        U8[i + 3] = q8(a);
      }
    }
    out[L] = U8;
  }
  const tex = new THREE.DataTexture(out[0], w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.mipmaps = out.map((data, L) => ({ data, width: dims[L][0], height: dims[L][1] }));
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = wrapT;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function canvas2d(w, h) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
  const ctx = mk();
  ctx.occ = mk();
  ctx.occ.fillStyle = '#fff'; ctx.occ.fillRect(0, 0, w, h);
  return ctx;
}

// draw, then darken each leaf's shade by the shadows of the leaves over it
async function draw(w, h, fn) {
  const ctx = canvas2d(w, h);
  await fn(ctx);
  await breathe();
  const d = ctx.getImageData(0, 0, w, h).data, o = ctx.occ.getImageData(0, 0, w, h).data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i] * (0.25 + 0.75 * o[i] / 255);
  return d;
}

export async function makeFoliageTextures() {
  const strand = await toTexture(await draw(STRAND.w, STRAND.h, drawStrands), STRAND.w, STRAND.h, THREE.RepeatWrapping);
  const W = SPRAY.cx * SPRAY.cell, H = SPRAY.cy * SPRAY.cell;
  const spray = await toTexture(await draw(W, H, drawSprays), W, H, THREE.ClampToEdgeWrapping);
  return { strand, spray };
}
