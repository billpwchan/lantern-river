// What the pointer is on (a building, or one of the people), the point on screen the ui hangs its radial menu from,
// the glow on the selected building (light's uSel uniforms) and the camera following a person.
import * as THREE from 'three';
import { corridorClear } from '../town/house/corridors.js';
import { bridgeLayout, deckAt } from '../town/bridge.js';
import { LAND_Y } from '../land/site.js';

const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _v = new THREE.Vector3();
const _c = new THREE.Vector3();

// the ray's entry into a building's box (its footprint, from its base to its top), or Infinity
function hitBox(b, o, d) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  const ox = o.x - b.x, oz = o.z - b.z;
  const lo = [ox * c - oz * s, o.y - b.y, ox * s + oz * c];
  const ld = [d.x * c - d.z * s, d.y, d.x * s + d.z * c];
  const hi = [b.fp.hx, Math.max(b.top - b.y, 1), b.fp.hz], mn = [-b.fp.hx, -0.3, -b.fp.hz];
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(ld[k]) < 1e-9) { if (lo[k] < mn[k] || lo[k] > hi[k]) return Infinity; continue; }
    let a = (mn[k] - lo[k]) / ld[k], e = (hi[k] - lo[k]) / ld[k];
    if (a > e) [a, e] = [e, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, e);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

// the cargo boat's box for picking: life draws a hull about 9 m long and 2.6 m across, with its goods piled amidships
const BOAT = { hx: 1.6, hz: 5, top: 2.8 };

// a bridge's box is mostly air: the arch, the sky over the ends of the deck. Where does the ray, inside the box from t0
// on, come to its stone (up to the rail)? out.over: it passed close above the rail, where the lanterns and wisteria are
const spans = new Map();
function hitStone(b, o, d, t0, out) {
  let L = spans.get(b.spec);
  if (!L) spans.set(b.spec, (L = bridgeLayout(b.spec)));
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ox = o.x - b.x, oz = o.z - b.z;
  for (let t = t0; t < t0 + 60; t += 0.25) {
    const x = ox + d.x * t, z = oz + d.z * t, lx = x * c - z * s, lz = x * s + z * c, y = o.y + d.y * t;
    if (Math.abs(lx) > b.fp.hx + 0.3 || Math.abs(lz) > b.fp.hz + 0.3 || y < -0.5) return Infinity;
    if (Math.abs(lz) > b.spec.hw && y < LAND_Y - 0.05) return Infinity; // (already in the ground of the bank)
    if (Math.abs(lz) > L.reach) continue;
    const up = y - deckAt(L, lz);
    if (up > 1.1) { if (up < 3.4) out.over = true; continue; }
    if (L.flat ? Math.abs(lz) < L.zt && y < L.crownY - 0.55 : Math.hypot(lz, y - L.cy) < L.R) continue;
    return t;
  }
  return Infinity;
}

export function createSelection({ town, camera, life, rig, U, play, emit, trader, company = null }) {
  let underRoof = null, walkT = 0, walkBad = 0, walkYaw = null;
  const sel = {
    selected: null,
    following: null,
    glow: 0,
    // the building an armed build tool is over (ui): a softer rim than the selection's, so a click there reads as
    // choosing it
    hovered: null,
    hoverGlow: 0,
    hover(rec) { sel.hovered = rec || null; },
    // the nearest building box under the pointer and the ray distance to it ({ rec: null, t: Infinity } if none)
    pickBuilding(clientX, clientY) {
      _ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
      _ray.setFromCamera(_ndc, camera);
      const o = _ray.ray.origin, d = _ray.ray.direction;
      let best = null, bt = Infinity, near = null;
      for (const b of town.buildings) {
        if (!b.fp) continue;
        let t = hitBox(b, o, d);
        if (t < bt && b.type === 'bridge') { const q = { b, t, over: false }; t = hitStone(b, o, d, t, q); if (q.over && !(near?.t < q.t)) near = q; }
        if (t < bt) { bt = t; best = b; }
      }
      // (its lanterns and its wisteria stand above the rail: with nothing else there, they are the bridge)
      if (!best && near) return { rec: near.b, t: near.t };
      return { rec: best, t: bt };
    },
    pick(clientX, clientY) {
      if (play?.mode && play.mode !== 'town') return null;
      const { rec: best, t: bt } = sel.pickBuilding(clientX, clientY);
      const o = _ray.ray.origin;
      const tv = trader?.view;
      if (tv?.present) {
        const tt = hitBox({ x: tv.x, z: tv.z, y: 0, yaw: tv.yaw, top: BOAT.top, fp: BOAT }, o, _ray.ray.direction);
        if (tt < bt) return { kind: 'trader', id: tv.visit };
      }
      // the roof of a 廊棚 is in nobody's box: a tap on it, seen from above, chooses the house it stands in front of, not
      // someone hidden under it nor the bridge beyond
      let roof = Infinity;
      const dy = _ray.ray.direction.y, roofY = LAND_Y + 2.5;
      if (town.corridors?.length && o.y > roofY && dy < -1e-3) {
        const t = (roofY - o.y) / dy;
        _c.copy(_ray.ray.direction).multiplyScalar(t).add(o);
        underRoof ??= corridorClear(town.corridors, 0.35, 0.2); // (the eave's own edge)
        if (underRoof(_c.x, _c.z)) roof = t;
      }
      const who = life?.pick?.(_ray);
      if (who && who.pid) {
        const tp = who.pos ? o.distanceTo(who.pos) : 0;
        // the people are small: one under the pointer wins unless a building stands well in front of them (over a
        // bridge's rail, anyone on its deck)
        if (tp < roof && (!best || tp < bt + (best.type === 'bridge' ? best.fp.hx * 2 + 0.6 : 1.5))) return { kind: 'person', id: who.pid };
      }
      if (roof < bt && (!best || best.type === 'bridge')) {
        let nb = null, nd = 9;
        for (const b of town.buildings) {
          if (!b.fp || b.type === 'bridge') continue;
          const dd = Math.hypot(b.x - _c.x, b.z - _c.z) - Math.min(b.fp.hx, b.fp.hz);
          if (dd < nd) { nd = dd; nb = b; }
        }
        if (nb) return { kind: 'building', rec: nb };
      }
      return best ? { kind: 'building', rec: best } : null;
    },
    select(hit) {
      const same = hit && sel.selected && hit.kind === sel.selected.kind && (hit.rec ?? hit.id) === (sel.selected.rec ?? sel.selected.id);
      sel.selected = hit || null;
      if (!same) sel.glow = 0;
      // following is the card's own act: letting go of the person (or choosing something else) stops it
      if (sel.following && !(hit?.kind === 'person' && hit.id === sel.following)) sel.follow(null);
      emit('select', { hit: sel.selected });
    },
    // the eye comes down to a child's height in the lanes: from builder height a followed figure was a speck behind
    // the trees. Letting go gives back the height it had
    follow(pid) {
      if (pid && !sel.following) { sel.followDist = rig.distGoal; rig.distGoal = Math.min(rig.distGoal, 13); }
      walkT = 0; walkBad = 9; walkYaw = null;
      if (!pid && sel.following && sel.followDist) { rig.distGoal = Math.max(rig.distGoal, sel.followDist); sel.followDist = 0; }
      sel.following = pid || null;
    },
    // where the radial menu hangs, in CSS pixels: above the roof, or above the person's head
    anchor() {
      const h = sel.selected;
      if (!h) return { x: 0, y: 0, on: false };
      if (h.kind === 'building') {
        if (!town.buildings.includes(h.rec)) return { x: 0, y: 0, on: false };
        _v.set(h.rec.x, h.rec.top + 0.8, h.rec.z);
      } else if (h.kind === 'trader') {
        const tv = trader?.view;
        if (!tv?.present) return { x: 0, y: 0, on: false };
        _v.set(tv.x, BOAT.top + 0.4, tv.z);
      } else {
        const p = life?.where?.(h.id);
        if (!p) return { x: 0, y: 0, on: false };
        _v.copy(p).y += 0.45;
      }
      _v.project(camera);
      const on = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
      return { x: ((_v.x + 1) / 2) * innerWidth, y: ((1 - _v.y) / 2) * innerHeight, on, front: _v.z < 1 };
    },
    update(dt) {
      const h = sel.selected;
      if (h?.kind === 'building' && !town.buildings.includes(h.rec)) sel.select(null);
      if (h?.kind === 'trader' && (!trader?.view.present || trader.view.visit !== h.id)) sel.select(null);
      const b = sel.selected?.kind === 'building' ? sel.selected.rec : null;
      sel.glow += ((b ? 1 : 0) - sel.glow) * (1 - Math.exp(-dt * 6));
      const hv = !b && sel.hovered && town.buildings.includes(sel.hovered) ? sel.hovered : null;
      sel.hoverGlow += ((hv ? 0.85 : 0) - sel.hoverGlow) * (1 - Math.exp(-dt * 12));
      if (U.uSel && U.uSelR) {
        if (b) {
          U.uSel.value.set(b.x, b.z, b.fp.hx, b.fp.hz);
          U.uSelR.value.set(Math.cos(b.yaw), Math.sin(b.yaw), b.top, sel.glow);
        } else if (hv) {
          U.uSel.value.set(hv.x, hv.z, hv.fp.hx, hv.fp.hz);
          U.uSelR.value.set(Math.cos(hv.yaw), Math.sin(hv.yaw), hv.top, Math.max(sel.hoverGlow, sel.glow));
        } else {
          const w = Math.max(sel.glow, sel.hoverGlow);
          U.uSelR.value.w = w < 0.01 ? 0 : w;
        }
      }
      if (sel.following) {
        const p = life?.where?.(sel.following);
        if (p) {
          rig.goal.set(p.x, rig.goal.y, p.z);
          // the eye steps round what comes between them; a view the player has turned to is left alone for a while
          if (walkYaw != null && Math.abs(rig.yawGoal - walkYaw) > 0.02) { walkYaw = rig.yawGoal; walkT = -7; walkBad = 0; }
          walkT += dt;
          if (walkT > 0.35) {
            walkT = 0;
            const w = company?.(p);
            if (w) {
              walkBad = w.now > w.cost + 0.7 ? walkBad + 0.35 : 0;
              if (walkBad > 0.9) { walkBad = 0; walkT = -2.4; rig.yawGoal = rig.yaw + Math.atan2(Math.sin(w.yaw - rig.yaw), Math.cos(w.yaw - rig.yaw)); rig.distGoal = Math.min(rig.distGoal, w.dist); }
            }
            walkYaw = rig.yawGoal;
          }
        }
      }
    },
  };
  return sel;
}
