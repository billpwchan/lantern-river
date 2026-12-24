// The town: what has been built where, how a new building fits the site (it turns to face the water, joins the row
// along the bank), and putting its parts into the kit's pools with their arrival times.
import * as THREE from 'three';
import { houseParts } from './house.js';
import { houseSpec, footprint } from './house/plan.js';
import { joinCorridor } from './house/corridors.js';
import { bridgeParts, bridgeSpec, bridgeFootprint } from './bridge.js';
import { pagodaParts, pagodaSpec, pagodaFootprint, pavilionParts, pavilionSpec, pavilionFootprint } from './tower.js';
import { stageParts, stageSpec, stageFootprint } from './stage.js';
import * as TR from './trades.js';
import { PIECES } from './pieces/index.js';
import { canalFlights } from './house/corridors.js';
import { nearestCanal, heightAt, lakeDist, LANE_W, SITE, LAND_Y, CANALS } from '../land/site.js';
import { markLampsDirty } from '../engine/uniforms.js';

const _m = new THREE.Matrix4();
const _w = new THREE.Matrix4();

export const TYPES = {
  house: { parts: houseParts, spec: houseSpec, footprint },
  bridge: { parts: bridgeParts, spec: bridgeSpec, footprint: bridgeFootprint, onWater: true },
  pagoda: { parts: pagodaParts, spec: pagodaSpec, footprint: pagodaFootprint, free: true },
  pavilion: { parts: pavilionParts, spec: pavilionSpec, footprint: pavilionFootprint, free: true, open: true },
  // out over a wide canal from its wall, facing the water
  stage: { parts: stageParts, spec: stageSpec, footprint: stageFootprint, onWater: true },
  // the trades, on the bank like houses (the kiln anywhere), and the memorial arch anywhere
  wharf: { parts: TR.wharfParts, spec: TR.wharfSpec, footprint: TR.wharfFootprint },
  timber: { parts: TR.timberParts, spec: TR.timberSpec, footprint: TR.timberFootprint },
  kiln: { parts: TR.kilnParts, spec: TR.kilnSpec, footprint: TR.kilnFootprint, free: true },
  dye: { parts: TR.dyeParts, spec: TR.dyeSpec, footprint: TR.dyeFootprint },
  embroidery: { parts: TR.embroideryParts, spec: TR.embroiderySpec, footprint: TR.embroideryFootprint },
  arch: { parts: TR.archParts, spec: TR.archSpec, footprint: TR.archFootprint, free: true, open: true },
  // one file each, anywhere on land
  ...Object.fromEntries(PIECES.map((p) => [p.id, { parts: p.parts, spec: p.spec, footprint: p.footprint, free: p.free ?? true, open: !!p.open }])),
};

// separating-axis overlap of two footprints (centre, half sizes, yaw)
function obbOverlap(a, b, pad = 0) {
  const axes = [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2];
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const ang of axes) {
    const ux = Math.cos(ang), uz = -Math.sin(ang);
    const proj = (o) => {
      const cx = Math.cos(o.yaw), cz = -Math.sin(o.yaw);
      // the footprint's own x axis is (cos, -sin), its z axis (sin, cos)
      return o.hx * Math.abs(ux * cx + uz * cz) + o.hz * Math.abs(ux * Math.sin(o.yaw) + uz * Math.cos(o.yaw));
    };
    if (Math.abs(dx * ux + dz * uz) > proj(a) + proj(b) + pad) return false;
  }
  return true;
}

export const WATERSIDE = new Set(['wharf', 'timber', 'dye']);
export class Town {
  constructor(kit, ground) {
    this.kit = kit;
    this.ground = ground;
    this.buildings = [];
    this.behind = []; // the lanes behind the street (fillBehind): stood there from the start, no part of the save
    this.lamps = [];
    this.seed = 1;
    // lifecycle (game): ids for the buildings, slots waiting to be given back to the pools, the undo history's hooks
    this.nextId = 0;
    this.dead = [];
  }

  // what the player's hand may do: as suggest, but nets, logs and dyed cloth need the bank (suggest itself is what the
  // old town and saved ones were laid out with, and stays as it was)
  offer(type, x, z, spec, yawTurn = 0, ignore = null) {
    const f = this.suggest(type, x, z, spec, yawTurn, ignore);
    if (WATERSIDE.has(type) && f.fp && !f.canal) { f.ok = false; f.dry = true; }
    return f;
  }
  // where a building of this kind would go if dropped near (x, z): facing the nearest canal, its front on the lane,
  // closing up to a neighbour in the same row
  // ignore: a building to leave out of the checks (one being moved or rebuilt)
  suggest(type, x, z, spec, yawTurn = 0, ignore = null) {
    if (type === 'bridge') return this.suggestBridge(x, z, spec, ignore);
    if (type === 'stage') return this.suggestStage(x, z, spec, ignore);
    const fp = TYPES[type].footprint(spec);
    const c = nearestCanal(x, z, { d: 0 }, null, 1e9);
    const out = { x, z, yaw: 0, fp, canal: null, side: 0 };
    if (c.canal) {
      const e = c.d - c.canal.hw;
      const nx = (x - c.px) / Math.max(c.d, 1e-3), nz = (z - c.pz) / Math.max(c.d, 1e-3);
      const facing = Math.atan2(-nx, -nz);
      if (!TYPES[type].free && e < LANE_W + fp.hz * 2 + 4) {
        // on the bank: front on the lane, square to the canal
        const off = c.canal.hw + LANE_W + 0.12 + fp.hz;
        out.x = c.px + nx * off; out.z = c.pz + nz * off;
        out.yaw = facing;
        out.canal = c.canal; out.side = c.side;
        // close up to a neighbour in the same row
        const tx = c.tx, tz = c.tz;
        let best = null;
        for (const b of this.buildings) {
          if (b === ignore || b.canal !== c.canal || b.side !== c.side) continue;
          const a = (out.x - b.x) * tx + (out.z - b.z) * tz;
          const want = fp.hx + b.fp.hx + 0.02;
          if (Math.abs(a) < want + 2.5 && (!best || Math.abs(a) < Math.abs(best.a))) best = { a, want };
        }
        if (best) {
          const shift = Math.sign(best.a || 1) * best.want - best.a;
          out.x += tx * shift; out.z += tz * shift;
        }
        // where the bank curves, the front corners come closer to the water than the middle: step back until the
        // whole front clears the lane
        const cs = Math.cos(out.yaw), sn = Math.sin(out.yaw);
        for (let it = 0; it < 3; it++) {
          let minE = 1e9;
          for (let i = -2; i <= 2; i++) {
            const lx = (i / 2) * fp.hx, lz = fp.hz;
            const wx = out.x + lx * cs + lz * sn, wz = out.z - lx * sn + lz * cs;
            const h = nearestCanal(wx, wz, { d: 0 }, null, 14);
            if (h.canal) minE = Math.min(minE, h.d - h.canal.hw);
          }
          const need = LANE_W + 0.12 - minE;
          if (need <= 0.01) break;
          out.x += nx * need; out.z += nz * need;
        }
      } else {
        out.yaw = facing + yawTurn;
      }
    }
    out.ok = this.fits(out, ignore);
    return out;
  }

  // a bridge spans the canal nearest the pointer, square to it, centred on its line
  suggestBridge(x, z, spec, ignore = null) {
    const c = nearestCanal(x, z, { d: 0 }, null, 1e9);
    const out = { x, z, yaw: 0, fp: null, canal: c.canal, side: 0, ok: false, type: 'bridge' };
    if (!c.canal) return out;
    spec.hw = c.canal.hw;
    out.fp = bridgeFootprint(spec);
    out.x = c.px; out.z = c.pz;
    out.yaw = Math.atan2(-c.tz, c.tx);
    out.s = c.s;
    let ok = c.d < c.canal.hw + LANE_W + 6 && lakeDist(c.px, c.pz) > 20 && Math.abs(c.px) < SITE - 10 && Math.abs(c.pz) < SITE - 10;
    // not where another canal joins, nor too close to another bridge on this one
    // every step must land on dry ground: walk the bridge's length along both parapets
    {
      const ax = Math.sin(out.yaw), az = Math.cos(out.yaw);
      const sx = Math.cos(out.yaw), sz = -Math.sin(out.yaw);
      for (let u = -out.fp.hz; u <= out.fp.hz && ok; u += 0.8) {
        for (const w of [-out.fp.hx, out.fp.hx]) {
          const px = out.x + ax * u + sx * w, pz = out.z + az * u + sz * w;
          const o = nearestCanal(px, pz, { d: 0 }, c.canal, 30);
          if (o.canal && o.d < o.canal.hw + 0.6) { ok = false; break; }
        }
      }
    }
    for (const b of this.buildings) if (b !== ignore && b.type === 'bridge' && b.canal === c.canal && Math.abs(b.s - c.s) < 24) ok = false;
    // nor through a house
    if (ok) {
      const me = { x: out.x, z: out.z, yaw: out.yaw, hx: out.fp.hx, hz: out.fp.hz };
      for (const b of this.buildings) if (b !== ignore && b.type !== 'bridge' && obbOverlap(me, { x: b.x, z: b.z, yaw: b.yaw, hx: b.fp.hx, hz: b.fp.hz }, -0.1)) ok = false;
    }
    out.ok = ok;
    return out;
  }

  // a water stage stands out from the wall of the canal nearest the pointer, its back on the coping, square to the
  // canal: only on one wide enough to leave the boats their way past, clear of water steps, corridors, bridges and
  // anything built, and of another stage
  suggestStage(x, z, spec, ignore = null) {
    const fp = stageFootprint(spec);
    const c = nearestCanal(x, z, { d: 0 }, null, 1e9);
    const out = { x, z, yaw: 0, fp, canal: c.canal, side: c.side, ok: false, type: 'stage' };
    if (!c.canal) return out;
    const nx = (x - c.px) / Math.max(c.d, 1e-3), nz = (z - c.pz) / Math.max(c.d, 1e-3);
    const off = c.canal.hw + 0.15 - fp.hz;
    out.x = c.px + nx * off; out.z = c.pz + nz * off;
    out.yaw = Math.atan2(-nx, -nz);
    out.s = c.s;
    let ok = c.canal.hw >= 6.5 && c.d < c.canal.hw + LANE_W + 8 && lakeDist(out.x, out.z) > 12 && Math.abs(out.x) < SITE - 12 && Math.abs(out.z) < SITE - 12;
    // over this canal's water all the way, and no other canal's
    const cs = Math.cos(out.yaw), sn = Math.sin(out.yaw);
    for (let i = -2; i <= 2 && ok; i++)
      for (let j = -1; j <= 2 && ok; j++) {
        const lx = (i / 2) * fp.hx * 0.9, lz = (j / 2) * fp.hz;
        const h = nearestCanal(out.x + lx * cs + lz * sn, out.z - lx * sn + lz * cs, { d: 0 }, null, 1e9);
        if (h.canal !== c.canal || h.d > c.canal.hw - 0.2 + (j === -2 ? 0.5 : 0)) ok = false;
      }
    const near = (s0, s1, pad) => c.s > s0 - fp.hx - pad && c.s < s1 + fp.hx + pad;
    if (ok) for (const fl of canalFlights(this.kit)) if (fl.canal === c.canal.id && fl.sgn === c.side && near(fl.s0, fl.s1, 1.5)) ok = false;
    if (ok) for (const r of this.corridors || []) if ((r.canal === c.canal || r.canal === c.canal.id) && r.sgn === c.side && near(r.s0, r.s1, 0.5)) ok = false;
    if (ok) {
      const me = { x: out.x, z: out.z, yaw: out.yaw, hx: fp.hx, hz: fp.hz };
      for (const b of this.buildings) {
        if (b === ignore) continue;
        if (b.type === 'stage' && Math.hypot(b.x - out.x, b.z - out.z) < 40) ok = false;
        else if (obbOverlap(me, { x: b.x, z: b.z, yaw: b.yaw, hx: b.fp.hx, hz: b.fp.hz }, b.type === 'bridge' ? 3 : -0.05)) ok = false;
      }
    }
    out.ok = ok;
    return out;
  }

  fits(f, ignore = null) {
    if (f.type === 'stage') return f.ok;
    const { hx, hz } = f.fp;
    // the neighbours first: they cost little to ask and turn most plots down
    const me = { x: f.x, z: f.z, yaw: f.yaw, hx, hz }, mr = Math.hypot(hx, hz);
    for (const b of this.buildings) {
      if (b === ignore || Math.hypot(b.x - f.x, b.z - f.z) > mr + Math.hypot(b.fp.hx, b.fp.hz)) continue;
      if (obbOverlap(me, { x: b.x, z: b.z, yaw: b.yaw, hx: b.fp.hx - 0.04, hz: b.fp.hz }, -0.05)) return false;
    }
    const cs = Math.cos(f.yaw), sn = Math.sin(f.yaw);
    // and the corners before what lies between them
    for (const i of [-2, 2, 0, -1, 1])
      for (const j of [-2, 2, 0, -1, 1]) {
        const lx = (i / 2) * hx, lz = (j / 2) * hz;
        const wx = f.x + lx * cs + lz * sn, wz = f.z - lx * sn + lz * cs;
        if (Math.abs(wx) > SITE - 6 || Math.abs(wz) > SITE - 6) return false;
        const c = nearestCanal(wx, wz, { d: 0 }, null, 14);
        if (c.canal && c.d - c.canal.hw < LANE_W + 0.05) return false;
        if (lakeDist(wx, wz) < 3) return false;
        if (heightAt(wx, wz) < 0.6) return false;
      }
    return true;
  }

  groundY(f) {
    if (f.type && TYPES[f.type]?.onWater) return 0;
    const { hx, hz } = f.fp;
    const cs = Math.cos(f.yaw), sn = Math.sin(f.yaw);
    let y = -1e9;
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, 1], [0, -1]]) {
      const lx = i * hx * 0.9, lz = j * hz * 0.9;
      y = Math.max(y, heightAt(f.x + lx * cs + lz * sn, f.z - lx * sn + lz * cs));
    }
    return Math.max(y, LAND_Y - 0.05);
  }

  // build it: parts into the pools from time t0 (seconds of the build clock); instant puts it up already standing
  place(type, f, spec, t0, { speed = 1, instant = false } = {}) {
    const T = TYPES[type];
    const L = T.parts(spec, speed, type === 'timber' ? { ...f, bridges: this.buildings.filter((b) => b.type === 'bridge') } : f);
    const y = T.onWater ? 0 : this.groundY(f);
    _w.makeRotationY(f.yaw).setPosition(f.x, y, f.z);
    const pools = this.kit.pools;
    const inst = [], lamps = [];
    for (const p of L.parts) {
      _m.multiplyMatrices(_w, p.m);
      const t = instant ? -1e6 : t0 + p.t;
      inst.push(p.pool, pools[p.pool].add(_m, [t, p.dur, p.dy, p.mode], p.v));
      // a lantern lights its surroundings, unless its part list gives that light itself (in L.lights)
      if (p.lamp) {
        // a part that is itself a light: p.lamp = { kind, n (local), w, power, col, off, on }
        const l = p.lamp, e = { pos: new THREE.Vector3().setFromMatrixPosition(_m), kind: l.kind ?? 'lantern', t: instant ? -1e6 : t0 + p.t + p.dur };
        if (l.n) e.n = new THREE.Vector3(l.n[0], l.n[1], l.n[2]).transformDirection(_w);
        if (l.w != null) e.w = l.w;
        if (l.power != null) e.power = l.power;
        e.col = l.col ? new THREE.Vector3(l.col[0], l.col[1], l.col[2]) : new THREE.Vector3(1.0, 0.42, 0.16);
        e.r = l.r ?? 3.2;
        if (l.off != null) { e.off = l.off; e.on = l.on; }
        lamps.push(e);
      } else if (p.pool === 'lantern' && !p.ownLamp) {
        const pos = new THREE.Vector3().setFromMatrixPosition(_m);
        lamps.push({ pos, kind: 'lantern', t: instant ? -1e6 : t0 + p.t + p.dur, col: new THREE.Vector3(1.0, 0.42, 0.16), r: 3.2 });
      }
    }
    // the lights a part list gives itself (lamp contract: engine/uniforms.js LAMPS), from its own frame into the world
    for (const l of L.lights || []) {
      const e = { pos: new THREE.Vector3(l.c[0], l.c[1], l.c[2]).applyMatrix4(_w), kind: l.kind, t: instant ? -1e6 : t0 + l.t };
      if (l.n) e.n = new THREE.Vector3(l.n[0], l.n[1], l.n[2]).transformDirection(_w);
      if (l.w != null) e.w = l.w;
      if (l.power != null) e.power = l.power;
      if (l.col) e.col = new THREE.Vector3(l.col[0], l.col[1], l.col[2]);
      if (l.off != null) { e.off = l.off; e.on = l.on; }
      // the old ten-nearest loop reads col and r
      if (!e.col) e.col = new THREE.Vector3(1.0, 0.42, 0.16);
      e.r = l.r ?? 3.2;
      lamps.push(e);
    }
    for (const l of lamps) this.lamps.push(l);
    this.kit.commit();
    let top = 0;
    for (const p of L.parts) top = Math.max(top, p.m.elements[13] + 0.5 * Math.hypot(p.m.elements[4], p.m.elements[5], p.m.elements[6]));
    const rec = { top: y + top, type, x: f.x, y, z: f.z, yaw: f.yaw, fp: f.fp, canal: f.canal, side: f.side, s: f.s, spec, t0, dur: L.duration, parts: L, inst, lamps };
    this.buildings.push(rec);
    if (this.behind.length && !T.onWater) this.giveWay(rec, instant ? null : t0);
    this.onPlace?.(rec);
    if (T.onWater) return rec;
    // the ground: no grass under it, trodden earth around its doors
    this.paintGround(f);
    return rec;
  }

  paintGround(f) {
    const g = this.ground;
    g.paintBox(f.x, f.z, f.fp.hx - 0.2, f.fp.hz - 0.2, f.yaw, 1, 1, 0.6);
    g.paintBox(f.x, f.z, f.fp.hx + 0.6, f.fp.hz + 0.6, f.yaw, 0, 0.6, 2.2);
    const fx = f.x + Math.sin(f.yaw) * (f.fp.hz + 1.2), fz = f.z + Math.cos(f.yaw) * (f.fp.hz + 1.2);
    g.paintBox(fx, fz, f.fp.hx * 0.6, 1.2, f.yaw, 0, 1, 2.0);
  }

  // everything that stands on the ground, the lanes behind the street with it (the eye keeps out of all of it)
  get solid() { return this.behind.length ? [...this.buildings, ...this.behind] : this.buildings; }

  // The lanes behind the street: a second and here and there a third row of plain low houses at the backs of the old
  // town's, so that behind the roofs along the water there are more roofs, and not at once the fields. They are no part
  // of `buildings`: nothing is asked of them, no save knows them, and one gives way when the player builds on its plot
  // or a house in front reaches back over it. Each takes the light from the house before it (`host`, play/flame.js).
  fillBehind(done) {
    const houses = this.buildings.filter((b) => b.type === 'house' && b.id?.[0] === 's');
    const rnd = (k) => { const x = Math.sin(k * 91.7 + 4.1) * 43758.5453; return x - Math.floor(x); };
    const put = (host, front, k, row) => {
      const spec = houseSpec(9000 + k * 17, { shop: false, tea: false, storeys: row === 1 && rnd(k + 0.3) < 0.4 ? 2 : 1, bays: rnd(k + 0.5) < 0.6 ? 2 : 3, lantern: false, corridor: null });
      const fp = footprint(spec), gap = 2.6 + 2.4 * rnd(k + 0.7), s = Math.sin(front.yaw), c = Math.cos(front.yaw);
      for (const turn of rnd(k + 0.9) < 0.5 ? [0, Math.PI] : [Math.PI, 0]) for (const side of [(rnd(k + 0.2) - 0.5) * 3.6, 0, 2.4, -2.4]) for (const more of [0, 1.6]) {
        const back = front.fp.hz + gap + more + fp.hz;
        const f = { type: 'house', x: front.x - s * back + c * side, z: front.z - c * back - s * side, yaw: front.yaw + turn + (rnd(k + 0.4) - 0.5) * 0.1, fp, canal: null, side: 0 };
        const me = { x: f.x, z: f.z, yaw: f.yaw, hx: fp.hx + 0.5, hz: fp.hz + 0.5 };
        if (!this.fits(f) || this.behind.some((b) => obbOverlap(me, { x: b.x, z: b.z, yaw: b.yaw, hx: b.fp.hx, hz: b.fp.hz }))) continue;
        const keep = this.onPlace; this.onPlace = null;
        const rec = this.place('house', f, spec, 0, { instant: true });
        this.onPlace = keep;
        this.buildings.pop();
        rec.behind = row; rec.host = host.id; rec.id = 'b' + k;
        for (const e of rec.lamps) e.behind = true; // (they burn, and are not in the count of what the player lit)
        this.behind.push(rec);
        done?.(rec);
        return rec;
      }
      return null;
    };
    houses.forEach((h, i) => {
      if (rnd(i + 0.1) > 0.82) return; // (a gap: a yard, a path out to the fields)
      const a = put(h, h, i, 1);
      if (a && rnd(i + 0.6) < 0.4) put(h, { ...a, yaw: h.yaw }, i + 100, 2);
    });
    markLampsDirty();
  }
  // what stands behind makes room for rec: at once (t null, a load), or going down as it goes up
  giveWay(rec, t) {
    const me = { x: rec.x, z: rec.z, yaw: rec.yaw, hx: rec.fp.hx, hz: rec.fp.hz }, P = this.kit.pools;
    for (const b of this.behind.filter((b) => obbOverlap(me, { x: b.x, z: b.z, yaw: b.yaw, hx: b.fp.hx, hz: b.fp.hz }, -0.1))) {
      for (let i = 0; i < b.inst.length; i += 2) { if (t == null) P[b.inst[i]].free(b.inst[i + 1]); else P[b.inst[i]].vanish(b.inst[i + 1], t, 0.35); }
      if (t != null) this.dead.push({ at: t + 0.5, inst: b.inst });
      this.dropLamps(b.lamps);
      this.behind.splice(this.behind.indexOf(b), 1);
      this.repaintGround();
    }
  }

  // the building whose footprint holds the ground point (x, z), the newest first; bridges by their span
  pickAt(x, z) {
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      if (!b.fp) continue;
      const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      if (Math.abs(dx * c - dz * s) <= b.fp.hx && Math.abs(dx * s + dz * c) <= b.fp.hz) return b;
    }
    return null;
  }

  // a house that a later house's corridor has joined cannot go alone: that corridor's tiles run on into it
  canRemove(rec) {
    return this.buildings.includes(rec) && !this.buildings.some((b) => b.join && (b.join.A === rec || b.join.B === rec));
  }

  // take a building down from build-clock time t: its parts leave from the top down over about `dur` seconds, its
  // lights go out, and the ground it stood on is free again. A corridor it joined gets back its open ends
  remove(rec, t, dur = 0.8) {
    if (!this.canRemove(rec)) return false;
    const P = this.kit.pools, L = rec.parts, inst = rec.inst || [];
    let lo = Infinity, hi = -Infinity;
    for (const p of L.parts) { lo = Math.min(lo, p.m.elements[13]); hi = Math.max(hi, p.m.elements[13]); }
    const span = Math.max(hi - lo, 1e-3), go = Math.min(0.35, dur * 0.45);
    for (let i = 0, j = 0; i < inst.length; i += 2, j++) P[inst[i]].vanish(inst[i + 1], t + (dur - go) * (1 - (L.parts[j].m.elements[13] - lo) / span), go);
    if (rec.join) {
      for (const [pool, k] of rec.join.verges) P[pool].restore(k, t + dur * 0.5, 0.35);
      for (const [a, end, C, side] of rec.join.ends) { a[end + 'Open'] = true; C[side].open = true; }
      const sp = rec.join.span, out = [];
      for (const r of this.corridors) {
        if (r.canal !== sp.canal || r.sgn !== sp.sgn || r.s1 < sp.s0 - 0.5 || r.s0 > sp.s1 + 0.5) { out.push(r); continue; }
        if (sp.s0 - r.s0 > 0.5) out.push({ ...r, s1: sp.s0 });
        if (r.s1 - sp.s1 > 0.5) out.push({ ...r, s0: sp.s1 });
      }
      this.corridors.length = 0;
      this.corridors.push(...out);
    }
    this.kit.commit();
    this.dead.push({ at: t + dur + 0.1, inst });
    this.dropLamps(rec.lamps);
    this.buildings.splice(this.buildings.indexOf(rec), 1);
    this.repaintGround();
    this.onRemove?.(rec);
    return true;
  }

  // ------------------------------------------------------------------ lifecycle (game agent)
  // Every record carries a stable id: 's<n>' for the seeded old town in the order it is laid out (the same on every
  // load), 'p<n>' for what the player builds. rev counts the rebuilds (upgrade, move, turn) a record has had.
  name(rec, prefix) {
    rec.id = prefix + this.nextId++;
    rec.rev = 0;
    rec.yawTurn = rec.yawTurn ?? 0;
    rec.snap = snapSpec(rec.spec);
    return rec;
  }
  byId(id) { for (const b of this.buildings) if (b.id === id) return b; return null; }

  // give the pools back the slots of parts that have finished vanishing (build-clock time now)
  reap(now) {
    if (!this.dead.length) return;
    const P = this.kit.pools;
    for (let j = this.dead.length - 1; j >= 0; j--) {
      const d = this.dead[j];
      if (d.at > now) continue;
      for (let i = 0; i < d.inst.length; i += 2) P[d.inst[i]].free(d.inst[i + 1]);
      this.dead.splice(j, 1);
    }
    this.kit.commit();
  }

  dropLamps(list) {
    if (!list?.length) return;
    const gone = new Set(list);
    for (let i = this.lamps.length - 1; i >= 0; i--) if (gone.has(this.lamps[i])) this.lamps.splice(i, 1);
    markLampsDirty();
  }

  // the ground mask holds only what the standing buildings paint, so after a removal or a move it is drawn again
  repaintGround() {
    this.ground.data.fill(0);
    for (const b of [...this.buildings, ...this.behind]) if (!TYPES[b.type].onWater && b.fp) this.paintGround(b);
    this.ground.tex.needsUpdate = true;
  }

  // a house sharing a covered corridor with a neighbour, or joined by a later one, cannot leave its place: the
  // corridor's tiles run on into the next house
  tied(rec) {
    const a = rec.spec?.corridor?.arc;
    if (a && (!a.loOpen || !a.hiOpen)) return true;
    if (rec.join) return true;
    return this.buildings.some((b) => b.join && (b.join.A === rec || b.join.B === rec));
  }
  canMove(rec) { return this.buildings.includes(rec) && !this.tied(rec); }
  canRotate(rec) {
    if (!this.canMove(rec) || rec.type === 'bridge') return false;
    const f = this.suggest(rec.type, rec.x, rec.z, rec.spec, rec.yawTurn + Math.PI / 2, rec);
    return f.ok && Math.abs(Math.sin((f.yaw - rec.yaw) / 2)) > 0.05 && Math.hypot(f.x - rec.x, f.z - rec.z) < 0.5;
  }
  // an upgrade keeps the house's front where it is; a deeper house (院落大宅) grows back from it
  canRebuild(rec, spec) {
    if (!this.buildings.includes(rec)) return null;
    const f = this.frameFor(rec, spec);
    if (!f) return null;
    if (rec.spec?.corridor && Math.abs(f.fp.hz - rec.fp.hz) > 0.01) return null;
    return this.fits(f, rec) || TYPES[rec.type].onWater ? f : null;
  }
  frameFor(rec, spec) {
    const T = TYPES[rec.type];
    if (rec.type === 'bridge') { spec.hw = rec.spec.hw; }
    const fp = T.footprint(spec);
    // a bank building keeps its front on the lane and grows back; a bridge or a free-standing piece keeps its centre
    const back = rec.type === 'bridge' || T.free ? 0 : fp.hz - rec.fp.hz;
    return { x: rec.x - Math.sin(rec.yaw) * back, z: rec.z - Math.cos(rec.yaw) * back, yaw: rec.yaw, fp, canal: rec.canal, side: rec.side, s: rec.s };
  }

  // put a building up again in place of itself, at f with spec: the old parts sink away while the new ones go up
  // from build-clock t + gap. The record keeps its id, its family and its corridor ties. instant: no show (a load)
  rebuild(rec, f, spec, t, { speed = 0.55, gap = 0.55, instant = false } = {}) {
    const out = instant ? -1e6 : t;
    const P = this.kit.pools, inst = rec.inst;
    if (instant) for (let i = 0; i < inst.length; i += 2) P[inst[i]].free(inst[i + 1]);
    else {
      for (let i = 0; i < inst.length; i += 2) P[inst[i]].vanish(inst[i + 1], out + 0.25 * Math.random(), 0.4);
      this.dead.push({ at: out + 0.8, inst });
    }
    const burning = instant ? 0 : rec.lamps.filter((l) => !l.hide && !l.behind && l.kind !== 'string' && !(l.t > t) && !(l.wake > t)).length;
    this.dropLamps(rec.lamps);
    const hook = this.onPlace;
    this.onPlace = null;
    const fresh = this.place(rec.type, f, spec, instant ? -1e6 : t + gap, { speed, instant });
    this.onPlace = hook;
    this.buildings.splice(this.buildings.indexOf(fresh), 1);
    for (const k of ['top', 'x', 'y', 'z', 'yaw', 'fp', 'canal', 'side', 's', 'spec', 't0', 'dur', 'parts', 'inst', 'lamps']) rec[k] = fresh[k];
    // a raise never takes from the count of the town's lamps, not even while the work is on: it stands until the new
    // ones pass it (`held` in game.js countLamps)
    rec.held = burning && rec.lamps.filter((l) => !l.hide && !l.behind && l.kind !== 'string').length >= burning ? { n: burning, until: rec.t0 + rec.dur + 4 } : null;
    rec.rev++;
    rec.snap = snapSpec(spec);
    if (rec.type === 'house') rec.walls = null;
    this.repaintGround();
    this.onRebuild?.(rec);
    return rec;
  }
  upgrade(rec, spec, t, opts) {
    const f = this.canRebuild(rec, spec);
    return f ? this.rebuild(rec, f, spec, t, opts) : null;
  }
  move(rec, f, t, opts) {
    if (!this.canMove(rec) || !f?.ok) return null;
    rec.yawTurn = f.yawTurn ?? rec.yawTurn;
    return this.rebuild(rec, f, f.spec ?? rec.spec, t, opts);
  }
  rotate(rec, t, opts) {
    if (!this.canRotate(rec)) return null;
    const turn = rec.yawTurn + Math.PI / 2;
    const f = this.suggest(rec.type, rec.x, rec.z, rec.spec, turn, rec);
    rec.yawTurn = turn % (Math.PI * 2);
    return this.rebuild(rec, f, rec.spec, t, opts);
  }

  // what it takes to put a building back exactly as it stands (undo of a removal, and the save)
  describe(rec) {
    const j = rec.join;
    return {
      id: rec.id, type: rec.type, x: rec.x, z: rec.z, yaw: rec.yaw, yawTurn: rec.yawTurn, fp: { hx: rec.fp.hx, hz: rec.fp.hz },
      canal: rec.canal?.id ?? null, side: rec.side ?? 0, s: rec.s ?? null, spec: JSON.parse(rec.snap), tier: rec.tier ?? null, piece: rec.piece ?? null, rev: rec.rev,
      join: j ? { A: j.A?.id ?? null, B: j.B?.id ?? null, span: { canal: j.span.canal.id, sgn: j.span.sgn, s0: j.span.s0, s1: j.span.s1 } } : null,
    };
  }
  frameOf(d) {
    const canal = d.canal ? CANALS.find((c) => c.id === d.canal) : null;
    return { x: d.x, z: d.z, yaw: d.yaw, yawTurn: d.yawTurn, fp: { ...d.fp }, canal, side: d.side, s: d.s ?? undefined, ok: true };
  }
  // put a described building up (again): its corridor joins its neighbours as it did when first built
  restore(d, t, { instant = false, speed = 0.6 } = {}) {
    const spec = structuredClone(d.spec);
    const rec = this.place(d.type, this.frameOf(d), spec, instant ? -1e6 : t, { speed, instant });
    rec.id = d.id; rec.rev = d.rev ?? 0; rec.yawTurn = d.yawTurn ?? 0; rec.tier = d.tier ?? rec.tier; rec.snap = snapSpec(d.spec);
    if (d.piece) rec.piece = d.piece;
    if (d.join && spec.corridor) {
      const A = d.join.A ? this.byId(d.join.A) : null, B = d.join.B ? this.byId(d.join.B) : null;
      const span = { ...d.join.span, canal: CANALS.find((c) => c.id === d.join.span.canal) };
      joinCorridor(this, { plan: spec.corridor, A, B, span }, rec);
    }
    return rec;
  }

  // the town as it differs from the seeded old town: which of the old buildings are gone, and every building that
  // is new or has been rebuilt, in the order they stand in the town (a corridor's joins follow their neighbours)
  serialize() {
    const ids = new Set(this.buildings.map((b) => b.id));
    return {
      seeded: this.seeded,
      removed: (this.seedIds || []).filter((id) => !ids.has(id)),
      builds: this.buildings.filter((b) => b.id[0] === 'p' || b.rev > 0).map((b) => this.describe(b)),
      nextId: this.nextId,
      seed: this.seed,
    };
  }
  // after the seeded town is up: take away, rebuild and add to match the save, with no show
  load(data) {
    if (!data || data.seeded !== this.seeded) return false;
    for (const id of data.removed) { const b = this.byId(id); if (b) this.dropInstant(b); }
    for (const d of data.builds) {
      const old = this.byId(d.id);
      if (old) {
        const at = this.buildings.indexOf(old);
        this.dropInstant(old);
        const rec = this.restore(d, 0, { instant: true });
        // a rebuilt old house keeps its place in the order
        this.buildings.splice(this.buildings.indexOf(rec), 1);
        this.buildings.splice(at, 0, rec);
      } else this.restore(d, 0, { instant: true });
    }
    this.nextId = Math.max(this.nextId, data.nextId ?? 0);
    this.seed = Math.max(this.seed, data.seed ?? 1);
    this.kit.commit();
    this.repaintGround();
    markLampsDirty();
    return true;
  }
  // gone at once, slots freed (a load)
  dropInstant(rec) {
    const P = this.kit.pools;
    if (rec.join) {
      for (const [pool, k] of rec.join.verges) P[pool].restore(k, -1e6, 0.01);
      for (const [a, end, C, side] of rec.join.ends) { a[end + 'Open'] = true; C[side].open = true; }
    }
    for (let i = 0; i < rec.inst.length; i += 2) P[rec.inst[i]].free(rec.inst[i + 1]);
    this.dropLamps(rec.lamps);
    this.buildings.splice(this.buildings.indexOf(rec), 1);
    this.onRemove?.(rec);
  }

  // the seeded old town is complete: number it, and remember its ids and a fingerprint of its layout, so a save made
  // against another layout is not applied to this one
  sealSeeded() {
    for (const b of this.buildings) if (b.id == null) this.name(b, 's');
    this.seedIds = this.buildings.map((b) => b.id);
    let h = 0;
    for (const b of this.buildings) h = (Math.imul(h, 31) + Math.round(b.x * 100) * 7 + Math.round(b.z * 100) * 13 + (b.spec.seed ?? 0)) | 0;
    this.seeded = (h >>> 0).toString(36) + ':' + this.buildings.length;
    this.nextId = 0;
  }
}

// a spec as it stood when built, for the save and for undo (a corridor's open ends change later as neighbours join)
function snapSpec(spec) {
  return JSON.stringify(spec, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? null : v));
}
