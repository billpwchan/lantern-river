// The eye in the boat: low behind and above the stern, swinging round after the bow with a little lag, pulled in
// along its arm to stay over the water, and dipping under a bridge's arch as it passes beneath. A drag looks round,
// and springs back behind the boat once let go; the wheel draws it in or out.
import * as THREE from 'three';
import { heightAt } from '../land/site.js';

const BASE_DIST = 10.2, BASE_H = 3.2, LOOK_AHEAD = 3.4, LOOK_Y = 0.95;
// over the starboard quarter: the scull trails off the port quarter, so it stays out of the middle of the frame
const SHOULDER = 0.8;
// headings tried, off the one behind the bow, when the eye there would hang over the bank (rad)
const SWING = [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.56, -0.56, 0.75, -0.75, 0.95, -0.95];
export const BOAT_FOV = 44;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createBoatCam({ way, boat }) {
  const st = { camH: 0, lookYaw: 0, lookPitch: 0, zoom: 1, idle: 9, swing: 0, swingGoal: 0, aimK: 0, aimOn: false, aimX: 0, aimZ: 0, aimSide: 1, close: 0, closeK: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), primed: false };
  const nrm = { x: 0, z: 0 };
  const head = { y: Infinity, lat: Infinity };

  // the eye for this frame, before smoothing: into pos and look
  function ideal(pos, look) {
    const s = boat.s;
    const speed = Math.hypot(s.vx, s.vz);
    const sk = Math.min(1, speed / 1.9);
    const ak = st.aimK * st.aimK * (3 - 2 * st.aimK);
    // the bag coming up and the catch in it: in close
    const ck = st.closeK * st.closeK * (3 - 2 * st.closeK);
    const dist = (BASE_DIST + 1.2 * sk + 1.6 * ak - 5.6 * ck) * st.zoom;
    const y = BASE_H + 0.2 * sk + 0.7 * ak - 1.4 * ck + st.lookPitch * dist + (st.zoom - 1) * 1.6;
    // where the eye behind the bow would hang over the bank, swing it round toward the canal's own line (the side
    // it last swung to first, so it does not flick across), and only then draw it in along its arm
    // casting: round to the other quarter, so the eye looks across the boat to where the net falls
    const base = st.camH + st.lookYaw + st.aimSide * 0.5 * ak;
    let best = null, bestCost = Infinity;
    for (const o of SWING) {
      const yw = base + o, px = s.x - Math.sin(yw) * dist, pz = s.z - Math.cos(yw) * dist;
      if (way.free(px, pz) < 0.7) continue;
      const cost = Math.abs(o) + 0.6 * Math.abs(o - st.swing);
      if (cost < bestCost) { bestCost = cost; best = o; }
    }
    let t = 1;
    if (best === null) {
      best = st.swing;
      for (let i = 0; i < 12; i++) {
        const yw = base + best, px = s.x - Math.sin(yw) * dist * t, pz = s.z - Math.cos(yw) * dist * t;
        if (way.free(px, pz) >= 0.7 || t <= 0.45) break;
        t -= 0.05;
      }
    }
    st.swingGoal = best;
    const yaw = base + st.swing;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // starboard is -(cos h, -sin h) of the hull; the shoulder fades as the eye swings off the stern
    const sh = SHOULDER * Math.max(0, 1 - Math.abs(st.swing + st.lookYaw) * 1.5);
    const sx = -Math.cos(st.camH) * sh, sz = Math.sin(st.camH) * sh;
    look.set(s.x + Math.sin(s.h) * LOOK_AHEAD + sx * 0.3, LOOK_Y, s.z + Math.cos(s.h) * LOOK_AHEAD + sz * 0.3);
    if (ak > 0) look.lerp(_aim.set(s.x + (st.aimX - s.x) * (0.5 + 0.4 * ck), 0.7 + 0.45 * ck, s.z + (st.aimZ - s.z) * (0.5 + 0.4 * ck)), ak * (0.8 + 0.2 * ck));
    pos.set(s.x - fx * dist * t + sx, y * (0.8 + 0.2 * t), s.z - fz * dist * t + sz);
    // hugging a wall, the eye stands off toward open water for a three-quarter view of the boat and the bank
    const f = way.free(pos.x, pos.z);
    if (f < 2.6) {
      way.normal(pos.x, pos.z, nrm);
      const k = Math.min(1.6, 2.6 - f);
      pos.x += nrm.x * k; pos.z += nrm.z * k;
    }
    return pos;
  }

  // the highest the eye may be here and where the boat carries it in the next moment
  function ceiling(x, z) {
    const s = boat.s;
    let top = Infinity;
    for (const k of [0, 0.5, 1.0]) {
      way.headroom(x + s.vx * k, z + s.vz * k, head);
      top = Math.min(top, head.y - 0.75);
    }
    return top;
  }

  const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _aim = new THREE.Vector3();
  function update(dt, camera, held) {
    const s = boat.s;
    if (!st.primed) { st.camH = s.h; st.primed = true; }
    // the eye follows the bow round, a beat behind
    st.camH += wrap(s.h - st.camH) * (1 - Math.exp(-dt * 1.7));
    st.idle = held ? 0 : st.idle + dt;
    if (st.idle > 1.4) {
      const k = 1 - Math.exp(-dt * 1.3);
      st.lookYaw += -st.lookYaw * k; st.lookPitch += -st.lookPitch * k;
    }
    st.aimK += ((st.aimOn ? 1 : 0) - st.aimK) * (1 - Math.exp(-dt * 1.8));
    st.closeK += ((st.aimOn ? st.close : 0) - st.closeK) * (1 - Math.exp(-dt * 1.6));
    ideal(_p, _l);
    st.swing += (st.swingGoal - st.swing) * (1 - Math.exp(-dt * 2.2));
    const top = ceiling(_p.x, _p.z);
    _p.y = Math.min(_p.y, top);
    _p.y = Math.max(_p.y, Math.max(heightAt(_p.x, _p.z), 0) + 0.9);
    if (!st.pos.lengthSq()) { st.pos.copy(_p); st.look.copy(_l); }
    const k = 1 - Math.exp(-dt * 5.5);
    st.pos.lerp(_p, k);
    st.look.lerp(_l, 1 - Math.exp(-dt * 8));
    // the arch is hard: never above what the bridge leaves, wherever the smoothing has the eye
    const top2 = ceiling(st.pos.x, st.pos.z);
    if (st.pos.y > top2) st.pos.y = Math.max(top2, 0.9);
    if (way.free(st.pos.x, st.pos.z) < 0.25 || top2 < 1.3) {
      // the eye is over the wall, or out where the arch comes down to the water: ease it back toward the boat
      st.pos.x += (s.x - st.pos.x) * Math.min(1, dt * 6);
      st.pos.z += (s.z - st.pos.z) * Math.min(1, dt * 6);
    }
    if (camera) { camera.position.copy(st.pos); camera.lookAt(st.look); }
  }

  // frame a spot on the water beside the boat (side +1 to port), or let go with null; close (0..1) draws the eye in
  function aim(x, z, side, close = 0) {
    st.aimOn = x != null;
    if (st.aimOn) { st.aimX = x; st.aimZ = z; st.aimSide = side; st.close = close; }
  }
  function reset() { st.primed = false; st.pos.set(0, 0, 0); st.lookYaw = 0; st.lookPitch = 0; st.idle = 9; st.swing = st.swingGoal = 0; st.aimK = 0; st.aimOn = false; st.close = st.closeK = 0; }
  function look(dx, dy) {
    st.lookYaw = THREE.MathUtils.clamp(st.lookYaw - dx * 0.005, -2.6, 2.6);
    st.lookPitch = THREE.MathUtils.clamp(st.lookPitch + dy * 0.003, -0.12, 0.45);
    st.idle = 0;
  }
  function zoom(f) { st.zoom = THREE.MathUtils.clamp(st.zoom * f, 0.72, 1.9); }

  return { st, update, ideal, reset, look, zoom, aim };
}
