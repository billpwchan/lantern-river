// The builder's eye: a target on the ground, a heading, a tilt and a distance. Dragging holds the ground under the
// pointer and lets it glide on when released; right-drag or two fingers turn; wheel or pinch zooms toward the point
// under the pointer; WASD/arrows pan, Q/E turn. Tilt follows the zoom: close in you look across the lanes, pulled
// back you look down on the roofs. The eye never sits inside a building, and rises over any roof or bridge that would
// stand between it and what it looks at.
import * as THREE from 'three';
import { heightAt, nearestCanal, SITE } from '../land/site.js';

const _eye = new THREE.Vector3();
const _seg = { t0: 0, t1: 0 };

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(-6, 1.2, -6);
    this.goal = this.target.clone();
    this.yaw = 0.62; // heading of the camera from the target (0 = camera south of target looking north)
    this.yawGoal = this.yaw;
    this.dist = 62;
    this.distGoal = this.dist;
    this.minDist = 14;
    this.maxDist = 190;
    this.keys = new Set();
    this.drag = null;
    this.moved = 0;
    this._v = new THREE.Vector3();
    this.enabled = true;
    this.ease = 1; // below 1 for slow cinematic moves
    this.pitchBias = 0;
    this.pitchBiasGoal = 0;
    this.vel = new THREE.Vector2(); // glide after a pan, world m/s
    this.yawVel = 0;
    this.obstacles = null; // [{ x, z, yaw, fp: { hx, hz }, top, type }]
    this.lift = 0;
    this.over = 0;
    this.photo = false;
    this.staged = false; // a laid-down take (the finale): it was planned with the houses in mind
    this.went = false; // the player has moved or zoomed the view since it was last looked over (goRound)
    this.idle = 0; this.round = null;
    this.attach();
  }

  get lo() { return this.photo ? 5 : this.minDist; }

  pitchFor(d) {
    // radians below the horizon: shallower close in, steeper far out
    const t = THREE.MathUtils.smoothstep(d, this.minDist, this.maxDist);
    return THREE.MathUtils.lerp(0.16, 0.62, Math.pow(t, 1.6));
  }

  // metres of ground per pixel at the target, across and along the view
  groundScale() {
    const k = (this.dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 2) / this.dom.clientHeight;
    return [k, k / Math.sin(Math.max(0.12, this.pitchFor(this.dist) + this.pitchBias))];
  }

  pan(dx, dy, direct) {
    const [k, kf] = this.groundScale();
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    // the ground follows the pointer: right is (c, -s), forward is (-s, -c)
    const wx = -c * dx * k - s * dy * kf, wz = s * dx * k - c * dy * kf;
    this.goal.x += wx; this.goal.z += wz; this.went = true; this.idle = 0; this.round = null;
    this.clampGoal();
    if (direct) { this.target.x = this.goal.x; this.target.z = this.goal.z; }
    return [wx, wz];
  }

  attach() {
    const el = this.dom;
    const pointers = new Map();
    let two = null;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      el.setPointerCapture(e.pointerId);
      // a tool may take a press for itself (the flame's stroke); a second finger still belongs to the view
      this.moved = 0;
      if (!pointers.size && this.claim?.(e)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.moved = 0;
      this.vel.set(0, 0);
      this.yawVel = 0; this.round = null; this.idle = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        two = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        this.drag = null;
      } else {
        this.drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, rotate: e.button === 2 || e.shiftKey, vx: 0, vz: 0, vy: 0 };
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId) || !this.enabled) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (two && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        this.distGoal = THREE.MathUtils.clamp(this.distGoal * (two.d / Math.max(d, 1)), this.lo, this.maxDist);
        let da = ang - two.ang;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.yawGoal -= da; if (Math.abs(da) > 0.01) this.went = false;
        this.pan(mx - two.mx, my - two.my, true);
        two = { d, ang, mx, my };
        this.moved += 10;
        return;
      }
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      const dt = Math.max(1, e.timeStamp - this.drag.t) / 1000;
      this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.t = e.timeStamp;
      this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.moved < 6) return;
      const f = 1 - Math.exp(-dt * 18); // a short running average of the hand's speed, for the glide
      if (this.drag.rotate) {
        this.went = false; // the way it faces now is the player's
        this.yawGoal -= dx * 0.005;
        this.drag.vy += (-dx * 0.005 / dt - this.drag.vy) * f;
        const lo = this.photo ? -0.34 : -0.12;
        this.pitchBiasGoal = THREE.MathUtils.clamp(this.pitchBiasGoal + dy * 0.0025, lo, 0.42);
      } else {
        const [wx, wz] = this.pan(dx, dy, true);
        this.drag.vx += (wx / dt - this.drag.vx) * f;
        this.drag.vz += (wz / dt - this.drag.vz) * f;
      }
    });
    const up = (e) => {
      if (this.drag && pointers.size === 1 && this.moved >= 6) {
        // a hand still moving when it lets go carries the ground on; a hand that stopped first does not
        const still = e.timeStamp - this.drag.t > 70;
        if (!still) {
          if (this.drag.rotate) this.yawVel = THREE.MathUtils.clamp(this.drag.vy, -4, 4);
          else this.vel.set(this.drag.vx, this.drag.vz).clampLength(0, this.dist * 3);
        }
      }
      pointers.delete(e.pointerId);
      if (pointers.size < 2) two = null;
      if (pointers.size === 1) {
        const [p] = [...pointers.values()];
        this.drag = { x: p.x, y: p.y, t: e.timeStamp, rotate: false, vx: 0, vz: 0, vy: 0 };
      }
      if (pointers.size === 0) this.drag = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      const k = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012));
      const d0 = this.distGoal; this.went = true; this.idle = 0; this.round = null;
      this.distGoal = THREE.MathUtils.clamp(this.distGoal * k, this.lo, this.maxDist);
      this.vel.set(0, 0);
      // the point under the cursor stays under it: the target slides toward it by the share the distance changed
      const r = el.getBoundingClientRect();
      const hit = this.groundUnder((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (hit) {
        const f = 1 - this.distGoal / d0;
        this.goal.x += (hit.x - this.goal.x) * f;
        this.goal.z += (hit.z - this.goal.z) * f;
        this.clampGoal();
      }
    }, { passive: false });
    addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !(e.target instanceof HTMLInputElement)) this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  groundUnder(nx, ny) {
    const cam = this.camera;
    this._v.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
    const y0 = this.target.y;
    if (this._v.y > -0.02) return null;
    const t = (y0 - cam.position.y) / this._v.y;
    if (t > this.dist * 6) return null;
    return { x: cam.position.x + this._v.x * t, z: cam.position.z + this._v.z * t };
  }

  clampGoal() {
    const lim = SITE - 20;
    this.goal.x = THREE.MathUtils.clamp(this.goal.x, -lim, lim);
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, -lim, lim);
  }

  // portrait screens see less across at the same vertical angle: widen it so the town still fits
  fit(aspect) {
    const cam = this.camera;
    cam.aspect = aspect;
    cam.fov = aspect >= 1 ? 38 : Math.min(60, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) / Math.pow(aspect, 0.62))));
    cam.updateProjectionMatrix();
  }

  // how far the eye must rise to clear what stands between it and the target, and to stay out of any building
  obstacleLift(cp) {
    const list = this.obstacles;
    if (!list || !list.length) return 0;
    const T = this.target;
    const sx = cp.x - T.x, sz = cp.z - T.z;
    const segL = Math.hypot(sx, sz);
    let need = 0;
    for (const b of list) {
      const dx = cp.x - b.x, dz = cp.z - b.z;
      const tx = T.x - b.x, tz = T.z - b.z;
      const R = Math.max(b.fp.hx, b.fp.hz) + 4;
      // near the eye or near the line of sight only
      if (dx * dx + dz * dz > (segL + R) * (segL + R) && tx * tx + tz * tz > (segL + R) * (segL + R)) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const top = (b.top ?? b.y + 6) + (b.type === 'bridge' ? 0.5 : 1.2);
      // inside the footprint (with a soft margin so the eye eases up and over instead of jumping)
      const ex = Math.abs(dx * c - dz * s) - b.fp.hx, ez = Math.abs(dx * s + dz * c) - b.fp.hz;
      const inside = 1 - THREE.MathUtils.smoothstep(Math.max(ex, ez), 0.5, 3.0);
      if (inside > 0) need = Math.max(need, (top + 0.4 - cp.y) * inside);
      // the line of sight is sight()'s: past its 60 degree limit a house may hide the target rather than the eye
      // climbing on to look straight down; in photo mode (free eye) the old rise over it still applies
      if (!this.photo || segL < 0.5) continue;
      const ax = tx * c - tz * s, az = tx * s + tz * c;
      const bx = dx * c - dz * s, bz = dx * s + dz * c;
      if (!this.slab(ax, az, bx - ax, bz - az, b.fp.hx + 0.3, b.fp.hz + 0.3)) continue;
      // the target itself stands at this building: looking at it from its own lane is fine
      if (_seg.t0 < 0.12) continue;
      const y = T.y + _seg.t0 * (cp.y - T.y);
      if (y < top) need = Math.max(need, T.y + (top - T.y) / _seg.t0 - cp.y);
    }
    return Math.min(need, this.dist * 0.75);
  }

  // what to do when a building stands between the eye and the target, as [pitch, distance, how far up the whole view
  // goes]. When the nearest house in the way stands well clear of the target, the eye comes forward along its own line
  // into the open lane or canal in front of it (as a third-person camera's arm does), so close in you still look
  // across the lanes. When it stands at the target, the view goes up and over it as it is: eye and what it looks at
  // rise together until the roof is under them, and it looks across the roofs at the tilt the player had. (It used to
  // turn up about the target to see over: a step along the lane then threw the view from the street to straight down
  // on a field.) From builder heights it tilts a little too, to keep the ground in sight between the roofs
  // The arm pulls in only close in: from builder heights (past ~32 m) pulling the eye in dropped it on to the nearest
  // roof
  sight(base) {
    const d = this.dist, list = this.obstacles;
    const w = 1 - THREE.MathUtils.smoothstep(d, 22, 32);
    if (!list || !list.length) return [base, d, 0];
    const T = this.target;
    const h0 = Math.cos(base) * d;
    const ex = T.x + Math.sin(this.yaw) * h0, ez = T.z + Math.cos(this.yaw) * h0;
    const ways = []; let minX = Infinity;
    for (const b of list) {
      // a bridge is low but for its crown and is looked across, not around
      if (b.type === 'bridge') continue;
      const R = Math.max(b.fp.hx, b.fp.hz) + 2;
      const tx = T.x - b.x, tz = T.z - b.z, dx = ex - b.x, dz = ez - b.z;
      if (tx * tx + tz * tz > (h0 + R) * (h0 + R)) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const ax = tx * c - tz * s, az = tx * s + tz * c;
      const bx = dx * c - dz * s, bz = dx * s + dz * c;
      if (!this.slab(ax, az, bx - ax, bz - az, b.fp.hx + 0.3, b.fp.hz + 0.3)) continue;
      // the target's own building: looking at it from its own lane is fine, but not through it from behind
      const x = _seg.t0 * h0, k = Math.max(THREE.MathUtils.smoothstep(_seg.t1 * h0, 7, 11.5), THREE.MathUtils.smoothstep(x, 1.2, 3.2));
      if (k <= 0) continue;
      if (k > 0.5) minX = Math.min(minX, x);
      ways.push([x, (b.top ?? b.y + 6) + 1.2, k]);
    }
    if (!ways.length) return [base, d, 0];
    if (minX >= 8 && minX < Infinity && w > 0.5) return [base, d + ((minX - 1.2) / Math.cos(base) - d) * w, 0];
    const cap = Math.max(base, base + 0.1 + (0.62 - base - 0.1) * (1 - w));
    let up = base, over = 0;
    for (const [x, top, k] of ways) up = Math.max(up, Math.min(cap, base + (Math.atan2(top + 0.3 - T.y, Math.max(x, 0.1)) - base) * k));
    for (const [x, top, k] of ways) over = Math.max(over, (top + 0.3 - T.y - x * Math.tan(up)) * k);
    return [up, d, Math.min(over, 14)];
  }

  // where an eye sent to look at (x, z) from there would really come to stand, once the houses in the way have raised
  // it or pulled it in; strain: how far that is from what was asked (0: it stands there)
  stand(x, z, yaw, d, tilt = 0) {
    const T = this.target, was = [T.x, T.y, T.z, this.yaw, this.dist], base = this.pitchFor(d) + tilt;
    T.set(x, Math.max(heightAt(x, z), 0) + 0.8, z); this.yaw = yaw; this.dist = d;
    const [p, D0, over] = this.sight(base), pitch = Math.max(base, p), D = Math.min(d, D0), h = Math.cos(pitch) * D;
    _eye.set(T.x + Math.sin(yaw) * h, T.y + Math.sin(pitch) * D + over, T.z + Math.cos(yaw) * h);
    const lift = Math.max(0, this.obstacleLift(_eye));
    _eye.y += lift;
    T.set(was[0], was[1], was[2]); this.yaw = was[3]; this.dist = was[4];
    _eye.strain = (pitch - base) * 3 + over * 0.4 + (d - D) * 0.1 + lift * 0.3;
    return _eye;
  }

  // the player has come to rest where a house stands in the way: rather than look over its roof, the eye goes round to
  // the side the street can be seen from, if one lies within a third of a turn, slowly, and once. A heading the player
  // chose by turning is never changed
  goRound(dt) {
    if (this.round != null) {
      this.yawGoal = this.glide('y', this.yawGoal, this.round, 1.1, dt);
      const w = this.walk, f = 1 - Math.exp(-dt * 2.2), far = w ? Math.hypot(w.x - this.goal.x, w.z - this.goal.z) : 0;
      if (w) { this.goal.x += (w.x - this.goal.x) * f; this.goal.z += (w.z - this.goal.z) * f; }
      if (Math.abs(this.yawGoal - this.round) < 0.004 && far < 0.05) { this.round = this.walk = null; this.vels.y = 0; }
      return;
    }
    if (!this.went || this.photo || this.staged || this.drag) return;
    if ((this.idle += dt) < 0.3 || this.vel.lengthSq() > 1) return;
    this.went = false;
    const g = this.goal, d = this.distGoal; if (d > 44) return;
    const at = (y) => this.stand(g.x, g.z, y, d).strain, now = at(this.yawGoal);
    if (now < 1.2) return;
    let best = now - 0.8, to = null;
    for (const o of [0.26, 0.52, 0.79, 1.05, 1.31]) for (const s of [1, -1]) { const v = at(this.yawGoal + o * s) + o * 1.1; if (v < best) { best = v; to = this.yawGoal + o * s; } }
    // shut in behind the houses, with nothing to see whichever way it turns: down to the water in front of them
    this.walk = null;
    if (now - best < 1.4 && now > 2 && d < 32) {
      const c = nearestCanal(g.x, g.z, { d: 0 }, null, 36);
      if (c.canal) {
        const nx = g.x - c.px, nz = g.z - c.pz, l = Math.hypot(nx, nz) || 1, x = c.px + (nx / l) * (c.canal.hw - 2), z = c.pz + (nz / l) * (c.canal.hw - 2);
        for (const o of [0, 0.4, 0.8, 1.2, 1.6, 2.1, 2.6, 3.1]) for (const s of [1, -1]) { const v = this.stand(x, z, this.yawGoal + o * s, d).strain + o * 0.5; if (v < best) { best = v; to = this.yawGoal + o * s; this.walk = { x, z }; } }
      }
    }
    if (to != null) { this.round = to; if (this.vels) this.vels.y = 0; }
  }

  // where the segment p + t d (t in 0..1) crosses the box |x| < hx, |z| < hz
  slab(px, pz, dx, dz, hx, hz) {
    let t0 = 0, t1 = 1;
    for (const [p, d, h] of [[px, dx, hx], [pz, dz, hz]]) {
      if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) return false; continue; }
      let a = (-h - p) / d, b = (h - p) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) return false;
    }
    _seg.t0 = t0; _seg.t1 = t1;
    return true;
  }

  // a critically damped approach: the time it takes, no jerk at either end
  glide(k, x, to, time, dt) {
    const v = (this.vels ??= {}), w = 2 / time, q = w * dt, e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q), c = x - to, t = ((v[k] ?? 0) + w * c) * dt;
    v[k] = ((v[k] ?? 0) - w * t) * e;
    return to + (c + t) * e;
  }

  update(dt) {
    const K = this.keys;
    if (this.enabled) {
      const sp = this.dist * 0.9 * dt;
      const ix = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
      const iz = (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) - (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0);
      if (ix || iz) {
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        this.goal.x += (ix * c + iz * s) * sp;
        this.goal.z += (-ix * s + iz * c) * sp;
        this.clampGoal();
        this.vel.set(0, 0); this.went = true; this.idle = 0; this.round = null;
      }
      const turn = (K.has('KeyE') ? 1 : 0) - (K.has('KeyQ') ? 1 : 0);
      this.yawGoal += turn * dt * 1.2; if (turn) { this.went = false; this.round = null; }
      this.goRound(dt);
      // the glide after a released drag
      if (!this.drag && this.vel.lengthSq() > 0.01) {
        this.goal.x += this.vel.x * dt; this.goal.z += this.vel.y * dt;
        this.clampGoal();
        this.vel.multiplyScalar(Math.exp(-dt * 3.2));
      }
      if (!this.drag && Math.abs(this.yawVel) > 0.005) {
        this.yawGoal += this.yawVel * dt;
        this.yawVel *= Math.exp(-dt * 3.6);
      }
    }
    if (this.distGoal < this.lo) this.distGoal = this.lo;
    // target and distance ease at one rate, so a zoom toward the pointer keeps that point still all the way
    const k = 1 - Math.exp(-dt * 7 * this.ease);
    this.target.x += (this.goal.x - this.target.x) * k;
    this.target.z += (this.goal.z - this.target.z) * k;
    this.target.y = THREE.MathUtils.lerp(this.target.y, Math.max(heightAt(this.target.x, this.target.z), 0) + 0.8, k);
    this.yaw += (this.yawGoal - this.yaw) * k;
    this.dist += (this.distGoal - this.dist) * k;
    this.pitchBias += (this.pitchBiasGoal - this.pitchBias) * (1 - Math.exp(-dt * 6 * this.ease));
    const base = this.pitchFor(this.dist) + this.pitchBias;
    // up quickly when something comes between, back slowly, and never with a jerk: each of the three starts and stops
    // as a crane does
    const [needP, needD, needO] = this.photo || this.staged ? [base, this.dist, 0] : this.sight(base);
    if (this.sightP == null) { this.sightP = needP; this.armD = needD; this.over = needO; }
    this.sightP = this.glide('p', this.sightP, needP, needP > this.sightP ? 0.35 : 0.8, dt);
    this.over = this.glide('o', this.over, needO, needO > this.over ? 0.34 : 0.9, dt);
    // up first, and only then back: drawn back while still low, the eye went through the roof behind it
    const back = needD > this.armD && this.over < needO - 1 ? this.armD : needD;
    this.armD = this.glide('d', this.armD, back, back < this.armD ? 0.3 : 0.9, dt);
    const pitch = Math.max(base, this.sightP), D = Math.min(this.dist, this.armD);
    const cam = this.camera;
    const h = Math.cos(pitch) * D;
    cam.position.set(this.target.x + Math.sin(this.yaw) * h, this.target.y + Math.sin(pitch) * D + this.over, this.target.z + Math.cos(this.yaw) * h);
    // never under the ground, and never lower than a person standing in a boat over the water
    const gy = Math.max(heightAt(cam.position.x, cam.position.z), 0.4);
    if (cam.position.y < gy + 2) cam.position.y = gy + 2;
    // rise over what would block the view; rise quickly, settle back slowly so it never bobs
    // (close in, what it looks at goes up with it for the most part, so the view climbs and does not tip over)
    const need = Math.max(0, this.obstacleLift(cam.position));
    this.lift = Math.max(0, this.glide('l', this.lift, need, need > this.lift ? 0.24 : 0.8, dt));
    cam.position.y += this.lift;
    const up = this.photo ? 0 : this.lift * 0.7 * (1 - THREE.MathUtils.smoothstep(this.dist, 30, 60));
    cam.lookAt(this.target.x, this.target.y + this.over + up, this.target.z);
  }
}
