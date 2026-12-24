// The player's 乌篷船: a hull with momentum, driven by the scull (摇橹). The 橹 bites on each sweep, so the boat
// surges twice a stroke; the bow comes round slowly, the hull slips sideways out of a turn, the current carries it a
// little, and it glances off walls, steps, piers and other boats instead of passing through them. It is drawn by
// life.js as a puppet (the same hull, scull, bow lantern and sculler as the town's own boats).
import * as THREE from 'three';
import { nearestCanal } from '../land/site.js';
import { setPlayerBoat, flowAt, setRipple } from '../land/water.js';
import { U } from '../engine/uniforms.js';
import { sampleLine } from './waterway.js';

const HALF_L = 3.3;
const halfBeam = (z) => { const u = z / HALF_L; return Math.max(0.045, 0.63 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.1 : 2.7)), 0.58)); };
// points along the keel where the hull is tested against the banks, with the half-beam there
const KEEL = [-3.15, -2.2, -1.1, 0.1, 1.3, 2.35, 3.2].map((z) => [z, halfBeam(z)]);
const SKIN = 0.12;
const INERTIA = 3.8; // yaw inertia over mass (m²): a 6.6 m hull
const STEP = 1 / 120;

// the stroke: thrust (m/s² at full effort, mean over a stroke) and drag, so a full scull holds about 3 m/s:
// quicker than a real one, but at 2.2 m/s eight seconds of W left the same quay beside the boat
const KT = 2.25, C1 = 0.09, C2 = 0.215, BACK = 0.25;
const W1 = 1.3, W2 = 1.6; // sideways the keel and the flat bottom resist
const KR = 0.5, DR = 1.3, DRQ = 0.8; // yaw: torque from a biased stroke, and the water's damping
const REST_PH = 0.65; // the scull's handle at rest (the boat's shader rests the oar at 0.2 rad of sweep)
// the scull's shaft and blade off the port quarter, as life.js's boat shader poses it (pin, oar axis, the sweep about
// the pin, then the whole oar turned 0.26 rad outboard): in the hull's frame as [keel offset, to port], at rest and
// at the full outboard end of the sweep. The hull keeps them off the walls, so the oar never passes into the stone.
const OAR = (() => {
  const P = [0.25, 0.66, -3.05], U = [0, -0.494, -0.869], O2 = [P[0], P[1] + 0.296, P[2] + 0.52];
  const rotY = (p, o, a) => { const c = Math.cos(a), s = Math.sin(a), qx = p[0] - o[0], qz = p[2] - o[2]; return [o[0] + qx * c + qz * s, p[1], o[2] - qx * s + qz * c]; };
  return [1.05, 1.5, 2.0, 2.6].map((d) => {
    const p = [P[0] + U[0] * d, P[1] + U[1] * d, P[2] + U[2] * d];
    const rest = rotY(rotY(p, P, 0.2), O2, -0.26), out = rotY(rotY(p, P, -0.33), O2, -0.26);
    return { k0: rest[2], l0: rest[0], k1: out[2], l1: out[0] };
  });
})();
const OAR_SKIN = 0.14;

export function createBoat({ way, life }) {
  const s = {
    x: 0, z: 0, h: 0, vx: 0, vz: 0, r: 0, ph: REST_PH, effort: 0,
    u: 0, accel: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, yawWob: 0,
    seed: 0.37, cargo: 0, lantern: 1, sculling: false, bump: 0, bumpK: 0, bumpN: 0, bumpX: 0, bumpZ: 0,
  };
  const input = { row: 0, steer: 0 };
  const fl = { x: 0, z: 0, lake: 0 }, nrm = { x: 0, z: 0 }, tmp = { x: 0, z: 0, tx: 1, tz: 0 }, tmpO = { x: 0, z: 0, tx: 1, tz: 0 };
  const events = { onBump: null, onStroke: null, onSplash: null };
  let lastBite = 0;

  // moored a little off the bank in front of the landing, along the canal, the wall to starboard so the scull
  // (off the port quarter) swings over open water
  function moor(px = -5, pz = -12) {
    const h = nearestCanal(px, pz, { d: 0 }, null, 1e9);
    const c = h.canal;
    const side = h.side, off = side * (c.hw - 1.75);
    // first a berth with nobody's boat astern, where the eye sits (their roof would fill half the view), nor right
    // ahead; then one with the stern clear; then any that the hull fits in
    for (let n = 0; n < 180; n++) {
      const k = n % 60, want = 2 - Math.floor(n / 60);
      const sk = h.s + 4 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 1.5;
      if (sk < 8 || sk > c.length - 8) continue;
      const p = sampleLine(c, sk, off, tmp);
      const q = sampleLine(c, sk, 0, tmpO);
      let hd = Math.atan2(p.tx, p.tz);
      // the wall is the way the offset goes from the canal's line; turned round if that is to port
      if ((p.x - q.x) * Math.cos(hd) - (p.z - q.z) * Math.sin(hd) > 0) hd += Math.PI;
      s.x = p.x; s.z = p.z; // (the boats round about are looked up from where it lies)
      if (hullClear(p.x, p.z, hd, 0.25) && (want < 1 || roomAlong(p.x, p.z, hd, -9.5)) && (want < 2 || roomAlong(p.x, p.z, hd, 7))) { place(p.x, p.z, hd); return; }
    }
    const p = sampleLine(c, h.s, 0, tmp);
    place(p.x, p.z, Math.atan2(p.tx, p.tz));
  }
  // nobody's hull over the water from the boat's end to `far` m along its keel line (astern if negative)
  // (nor the trader's boat, where it ties up when it comes)
  function roomAlong(x, z, h, far) {
    const fx = Math.sin(h), fz = Math.cos(h), list = obstacles(), d = Math.sign(far), T = life?.traderBerth?.();
    if (T) list.push({ x: T.x, z: T.z, fx: Math.sin(T.yaw), fz: Math.cos(T.yaw), half: 3.6, beam: 1.0 });
    for (let k = 3.5; k <= Math.abs(far); k += 1) for (const o of list) if (segDist(x + fx * k * d, z + fz * k * d, o) < o.beam + 0.9) return false;
    return true;
  }
  const cramped = () => !roomAlong(s.x, s.z, s.h, -9.5);
  function place(x, z, h) { s.x = x; s.z = z; s.h = h; s.vx = s.vz = s.r = 0; }
  function hullClear(x, z, h, margin) {
    const fx = Math.sin(h), fz = Math.cos(h);
    for (const [k, b] of KEEL) if (way.free(x + fx * k, z + fz * k) < b + SKIN + margin) return false;
    for (const o of OAR) if (way.free(x + fx * o.k1 + fz * o.l1, z + fz * o.k1 - fx * o.l1) < OAR_SKIN + margin) return false;
    for (const o of obstacles()) {
      const d = segDist(x, z, o) - o.beam - 0.63;
      if (d < margin + 0.4) return false;
    }
    return true;
  }

  // the other hulls on the water as capsules: { x, z, fx, fz, half (of the straight part), beam (half) }
  const obs = Array.from({ length: 32 }, () => ({ x: 0, z: 0, fx: 0, fz: 1, half: 2.6, beam: 0.55 }));
  const obsList = [];
  function obstacles() {
    obsList.length = 0;
    const D = life?.debug;
    if (!D) return obsList;
    let i = 0;
    const put = (x, z, hd, half, beam) => {
      if (i >= obs.length || Math.abs(x - s.x) > 14 || Math.abs(z - s.z) > 14) return;
      const o = obs[i++]; o.x = x; o.z = z; o.fx = Math.sin(hd); o.fz = Math.cos(hd); o.half = half; o.beam = beam;
      obsList.push(o);
    };
    // the pleasure boat, a trader's boat on its visit, a family on its way home
    const H = D.HF;
    if (H?.c && H.here) put(H.x, H.z, H.yaw, 4.7, 1.45);
    for (const t of D.trips ?? []) if (t.phase !== 'done' && !t.gone) put(t.x, t.z, t.yaw, 3.6, 1.0);
    for (const f of D.ferries ?? []) put(f.x, f.z, f.yaw, 2.6, 0.55);
    for (const b of D.moored) {
      if (b.gone || i >= obs.length) continue;
      const p = sampleLine(b.c, b.s, b.side * b.off, tmpO);
      if (Math.abs(p.x - s.x) > 12 || Math.abs(p.z - s.z) > 12) continue;
      const hd = Math.atan2(p.tx, p.tz) + b.yaw;
      const o = obs[i++]; o.x = p.x; o.z = p.z; o.fx = Math.sin(hd); o.fz = Math.cos(hd); o.half = 2.6; o.beam = 0.55;
      obsList.push(o);
    }
    for (const b of D.boatList) {
      if (b.here === false || i >= obs.length || Math.abs(b.x - s.x) > 12 || Math.abs(b.z - s.z) > 12) continue;
      const p = sampleLine(b.c, b.s, 0, tmpO);
      const o = obs[i++]; o.x = b.x; o.z = b.z; o.fx = p.tx * b.dir; o.fz = p.tz * b.dir; o.half = 2.6; o.beam = 0.55;
      obsList.push(o);
    }
    const sp = D.sampan;
    if (sp && sp.on !== false && i < obs.length) {
      const a = sp.t * 0.012 + sp.seed * 6;
      const x = -62 + Math.cos(a) * 22, z = 146 + Math.sin(a) * 13;
      if (Math.abs(x - s.x) < 12 && Math.abs(z - s.z) < 12) {
        const hd = Math.atan2(-Math.sin(a) * 22, Math.cos(a) * 13);
        const o = obs[i++]; o.x = x; o.z = z; o.fx = Math.sin(hd); o.fz = Math.cos(hd); o.half = 2.1; o.beam = 0.5;
        obsList.push(o);
      }
    }
    return obsList;
  }
  const _q = { x: 0, z: 0 };
  function segDist(px, pz, o, out = _q) {
    const dx = px - o.x, dz = pz - o.z;
    const t = Math.max(-o.half, Math.min(o.half, dx * o.fx + dz * o.fz));
    const cx = o.x + o.fx * t, cz = o.z + o.fz * t;
    out.x = px - cx; out.z = pz - cz;
    return Math.hypot(out.x, out.z);
  }

  // one contact at keel offset k: push the hull out along n by pen, and take out the velocity into it
  // (l: a point off the keel line, to port)
  function contact(k, nx, nz, pen, hard, l = 0) {
    const fx = Math.sin(s.h), fz = Math.cos(s.h);
    const ex = fz, ez = -fx; // where the keel point moves as the heading grows; also the hull's port side
    const arm = k * (ex * nx + ez * nz) - l * (fx * nx + fz * nz);
    const w = 1 + (arm * arm) / INERTIA;
    const lam = pen / w;
    s.x += nx * lam; s.z += nz * lam;
    s.h += (lam * arm) / INERTIA;
    const vpx = s.vx + s.r * (k * ex - l * fx), vpz = s.vz + s.r * (k * ez - l * fz);
    const vn = vpx * nx + vpz * nz;
    if (vn < 0) {
      const j = (-(1 + 0.12) * vn) / w;
      s.vx += nx * j; s.vz += nz * j;
      s.r += (j * arm) / INERTIA;
      // stone drags a little along the hull as it slides past
      const tx = vpx - vn * nx, tz = vpz - vn * nz, tl = Math.hypot(tx, tz);
      if (tl > 1e-4) { const f = Math.min(tl, 0.12 * j) / tl; s.vx -= tx * f; s.vz -= tz * f; }
      if (hard && -vn > s.bump) { s.bump = -vn; s.bumpK = k; s.bumpN = ex * nx + ez * nz; s.bumpX = s.x + fx * k; s.bumpZ = s.z + fz * k; }
    }
  }

  function collide() {
    const obsL = obstacles();
    // the oar's reach out to port: the rest pose, out to the end of its sweep as the boatman works it
    const ow = Math.min(1, s.effort * 3);
    for (let it = 0; it < 3; it++) {
      const fx = Math.sin(s.h), fz = Math.cos(s.h), ex = fz, ez = -fx;
      let any = false;
      // the scull keeps off the stone: the hull is eased away rather than knocked
      for (const o of OAR) {
        const k = o.k0 + (o.k1 - o.k0) * ow, l = o.l0 + (o.l1 - o.l0) * ow;
        const px = s.x + fx * k + ex * l, pz = s.z + fz * k + ez * l;
        const pen = OAR_SKIN - way.free(px, pz);
        if (pen > 0) { way.normal(px, pz, nrm); if (nrm.x || nrm.z) { contact(k, nrm.x, nrm.z, pen, false, l); any = true; } }
      }
      for (const [k, b] of KEEL) {
        const px = s.x + fx * k, pz = s.z + fz * k;
        const pen = b + SKIN - way.free(px, pz);
        if (pen > 0) { way.normal(px, pz, nrm); if (nrm.x || nrm.z) { contact(k, nrm.x, nrm.z, pen, true); any = true; } }
        for (const o of obsL) {
          const d = segDist(px, pz, o);
          const pen2 = b + o.beam * pilot.give + 0.04 - d;
          if (pen2 > 0 && d > 1e-4) { contact(k, _q.x / d, _q.z / d, pen2, true); any = true; }
        }
      }
      if (!any) break;
    }
  }

  // ---- the boatman's own eye. Rowing on with no word about where to, he keeps to the open water: round the bends, through
  // the middle of an arch, past the boats lying along the wall. A hand on the helm overrules him at once
  const pilot = { t: 0, a: 0, s: 0, stuck: 0, fend: 0, n: 0, give: 1 };
  const LOOK = [2, 3.6, 5.2, 7, 9, 11.5], TURNS = [0, 0.12, -0.12, 0.26, -0.26, 0.42, -0.42, 0.62, -0.62, 0.88, -0.88, 1.2, -1.2, 1.6, -1.6];
  const room = (x, z, L) => { let c = way.free(x, z); for (const o of L) c = Math.min(c, segDist(x, z, o) - o.beam); return c; };
  function heed(dt) {
    const onHelm = Math.abs(input.steer) > 0.05;
    // held against something: he sets the pole to it and shoves off astern, then goes on
    if (pilot.fend > 0) { pilot.fend -= dt; if (input.row > 0.2) { input.row = -1; if (!onHelm) input.steer = pilot.s; } return; }
    if (input.row < 0.3) { pilot.stuck = 0; pilot.t = 0; return; }
    if ((pilot.t -= dt) <= 0) {
      pilot.t = 0.1;
      const L = obstacles();
      let best = -1e9;
      for (const a of TURNS) {
        const fx = Math.sin(s.h + a), fz = Math.cos(s.h + a);
        let v = -Math.abs(a) * 1.5 - Math.abs(a - pilot.a) * 0.35, shut = false;
        for (const d of LOOK) { const c = shut ? -1 : room(s.x + fx * d, s.z + fz * d, L); if (c < 0.7) shut = true; v += shut ? -1.4 : Math.min(c - 0.8, 1.7); }
        if (v > best) { best = v; pilot.a = a; }
      }
    }
    // (steer + is to starboard, which is the heading going down; the turn it already has counts)
    pilot.s = Math.max(-1, Math.min(1, -(pilot.a - s.r * 0.9) * 1.7));
    if (!onHelm) input.steer = pilot.s * 0.8;
    const v = Math.hypot(s.vx, s.vz);
    pilot.stuck = v < 0.16 ? pilot.stuck + dt : 0;
    if (v > 1.2 && (pilot.n = Math.max(0, pilot.n - dt)) === 0) pilot.give = 1;
    if (pilot.stuck > (onHelm ? 2.2 : 1.3)) { pilot.stuck = 0; pilot.fend = 1.7; if (++pilot.n >= 2) pilot.give = 0.3; /* (wedged between hulls: they swing aside) */ const k = 0.55; s.vx -= Math.sin(s.h) * k; s.vz -= Math.cos(s.h) * k; }
  }

  function step(h, tied) {
    const fx = Math.sin(s.h), fz = Math.cos(s.h), ex = fz, ez = -fx;
    flowAt(s.x, s.z, fl);
    // a boat left alone is tied up: no current carries it, and its rope takes up what way it has
    const cx = tied ? 0 : fl.x * 0.3, cz = tied ? 0 : fl.z * 0.3;
    if (tied) { const k = Math.exp(-h * 0.8); s.vx *= k; s.vz *= k; s.r *= Math.exp(-h * 2); }
    const rx = s.vx - cx, rz = s.vz - cz;
    const u = rx * fx + rz * fz, w = rx * ex + rz * ez;
    const row = input.row, steer = input.steer;
    const want = Math.min(1, Math.abs(row) + 0.55 * Math.abs(steer) * (1 - Math.abs(row)));
    s.effort += (want - s.effort) * (1 - Math.exp(-h * (want > s.effort ? 2.8 : 2.4)));
    s.sculling = s.effort > 0.03;
    if (s.sculling) s.ph += (1.75 + 1.05 * s.effort) * h;
    else {
      // the handle comes back to its rest and stays there
      const target = REST_PH + Math.round((s.ph - REST_PH) / (2 * Math.PI)) * 2 * Math.PI;
      s.ph += (target - s.ph) * (1 - Math.exp(-h * 1.5));
    }
    const pulse = 0.45 + 0.55 * Math.abs(Math.cos(s.ph)) / 0.637;
    const dirK = row > 0.05 ? 1 : row < -0.05 ? -BACK : 0.12;
    const thrust = KT * s.effort * pulse * dirK;
    const du = thrust - (C1 * u + C2 * u * Math.abs(u));
    const dw = -(W1 * w + W2 * w * Math.abs(w));
    const speedK = Math.min(1, Math.abs(u) / 1.1);
    const dr = -steer * KR * (0.5 + 0.5 * speedK) - DR * s.r - DRQ * s.r * Math.abs(s.r);
    const u2 = u + du * h, w2 = w + dw * h;
    s.r += dr * h;
    s.h += s.r * h;
    const fx2 = Math.sin(s.h), fz2 = Math.cos(s.h);
    s.vx = cx + fx2 * u2 + fz2 * w2;
    s.vz = cz + fz2 * u2 - fx2 * w2;
    s.x += s.vx * h; s.z += s.vz * h;
    s.u = u2;
    s.accel += (du - s.accel) * Math.min(1, h * 4);
    collide();
  }

  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _qq = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const _one = new THREE.Vector3(1, 1, 1), _man = new THREE.Vector3(0.98, 0.98, 0.98);
  const qSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const puppetBoat = { m: new THREE.Matrix4(), a: new THREE.Vector4(), b: new THREE.Vector4() };
  const puppetMan = { m: new THREE.Matrix4(), a: new THREE.Vector4(), b: new THREE.Vector4() };
  // the hull's frame this frame (for the camera, the net, the lantern hand)
  const frame = new THREE.Matrix4();

  function update(dt, active) {
    if (!active) { input.row = 0; input.steer = 0; } else heed(dt);
    s.bump = 0;
    const n = Math.min(24, Math.ceil(dt / STEP));
    for (let i = 0; i < n; i++) step(dt / n, !active);
    // whatever happened, the hull ends on water
    if (way.free(s.x, s.z) < 0.2) {
      const p = way.nearestWater(s.x, s.z, 1.2);
      if (p) { s.x += (p.x - s.x) * Math.min(1, dt * 2); s.z += (p.z - s.z) * Math.min(1, dt * 2); }
    }
    // the scull bites mid-sweep, twice a stroke: the sound of the 橹 and the water off its blade
    const bite = Math.floor(s.ph / Math.PI + 0.5);
    if (bite !== lastBite) { if (s.sculling) events.onStroke?.(s.effort, bite & 1); lastBite = bite; }
    if (s.bump > 0.08) {
      // the hull knocks: the bow kicked off the stone, a lurch in roll and pitch, water slapped up where it hit, and
      // the knock of the timber (play's 'bump')
      s.r += Math.sign(s.bumpN) * Math.sign(s.bumpK || 1) * Math.min(0.22, s.bump * 0.3);
      s.rollV += -Math.sign(s.bumpN) * (0.5 + 0.5 * Math.random()) * s.bump * 0.45;
      s.pitchV -= s.bump * 0.12 * Math.sign(s.bumpK || 1);
      if (s.bump > 0.12) {
        setRipple(s.bumpX, s.bumpZ, U.uTime.value, 0.35 + 0.3 * Math.min(1, s.bump), Math.min(1, s.bump * 1.6));
        events.onSplash?.(s.bumpX, s.bumpZ, Math.min(1, s.bump * 1.4));
      }
      events.onBump?.(s.bump);
    }
    // the hull's attitude: heeling out of a turn, rocking with the stroke, the bow rising as it gathers way
    const T = U.uTime.value;
    const rollT = s.r * s.u * 0.07 + Math.sin(s.ph) * 0.022 * s.effort;
    const pitchT = -s.accel * 0.015;
    s.rollV += ((rollT - s.roll) * 10 - s.rollV * 3.2) * dt;
    s.pitchV += ((pitchT - s.pitch) * 12 - s.pitchV * 3.6) * dt;
    s.roll += s.rollV * dt; s.pitch += s.pitchV * dt;
    const bob = Math.sin(T * 1.3 + 1.7) * 0.018 + Math.sin(T * 2.3) * 0.007;
    _e.set(s.pitch + Math.sin(T * 0.9 + 0.4) * 0.01, s.h + Math.sin(s.ph) * 0.025 * s.effort, s.roll + Math.sin(T * 1.1) * 0.008);
    _qq.setFromEuler(_e);
    frame.compose(_p.set(s.x, bob, s.z), _qq, _one);
    puppetBoat.m.copy(frame);
    puppetBoat.a.set(s.ph, 2, s.seed, 0);
    puppetBoat.b.set(s.cargo, 1, s.lantern, 0);
    // the sculler on the stern deck, side-on to the handle
    _p.set(-0.38, 0.37, -1.8).applyMatrix4(frame);
    _q2.copy(_qq).multiply(qSide);
    puppetMan.m.compose(_p, _q2, _man);
    puppetMan.a.set(s.ph, 14, 0.31 + s.seed * 0.1, 5);
    puppetMan.b.set(0.6, 0, 0, 0);
    setPlayerBoat(s.x, s.z, s.h, Math.hypot(s.vx, s.vz) * (s.u < 0 ? 0.4 : 1));
  }

  // keel points in the world, for whoever wants to know whether a spot is clear of the hull
  function hullDist(x, z) {
    const fx = Math.sin(s.h), fz = Math.cos(s.h);
    const t = Math.max(-HALF_L, Math.min(HALF_L, (x - s.x) * fx + (z - s.z) * fz));
    return Math.hypot(x - s.x - fx * t, z - s.z - fz * t) - halfBeam(t);
  }

  // from (x, z) to the nearest hull that is not the player's, with some way ahead and behind for one under way
  function othersDist(x, z) {
    let d = 1e9;
    for (const o of obstacles()) {
      const t = Math.max(-o.half - 1.2, Math.min(o.half + 1.2, (x - o.x) * o.fx + (z - o.z) * o.fz));
      d = Math.min(d, Math.hypot(x - o.x - o.fx * t, z - o.z - o.fz * t) - o.beam);
    }
    return d;
  }

  return { s, input, events, update, moor, cramped, place, frame, puppetBoat, puppetMan, hullDist, hullClear, obstacles, othersDist };
}

