// People on their way somewhere: a list of ground points, a pace, and what to do at the end of it. Nothing here knows
// what a person looks like: each frame the caller is handed where a body stands, which way it faces, how far its feet
// have gone and what it carries, and draws it. The feet never slide, because the phase of the step is the distance
// walked over the length of the stride and nothing else.
const TAU = Math.PI * 2;

// corners taken as a walker takes them, not on the spot
function round(P, n = 2) {
  for (let k = 0; k < n; k++) {
    const Q = [P[0]];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      if (i > 0) Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25, a[2] * 0.75 + b[2] * 0.25]);
      if (i < P.length - 2) Q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75, a[2] * 0.25 + b[2] * 0.75]);
    }
    Q.push(P[P.length - 1]);
    P = Q;
  }
  return P;
}
export function pathOf(points, smooth = 2) {
  // (two points on one spot leave one: somebody sent to where they already stand)
  const kept = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[2] - points[i - 1][2]) > 0.02 || Math.abs(p[1] - points[i - 1][1]) > 0.05);
  if (kept.length === 1) kept.push(kept[0]);
  const P = round(kept, smooth);
  const cum = new Float32Array(P.length);
  for (let i = 1; i < P.length; i++) cum[i] = cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]);
  return { P, cum, L: cum[P.length - 1] };
}
export function along(path, d, out) {
  const { P, cum } = path;
  let i = out.i ?? 0;
  if (i >= P.length - 1 || cum[i] > d) i = 0;
  while (i < P.length - 2 && cum[i + 1] < d) i++;
  const a = P[i], b = P[i + 1], l = cum[i + 1] - cum[i], u = l > 1e-5 ? Math.max(0, Math.min(1, (d - cum[i]) / l)) : 1;
  out.i = i;
  out.x = a[0] + (b[0] - a[0]) * u; out.y = a[1] + (b[1] - a[1]) * u; out.z = a[2] + (b[2] - a[2]) * u;
  if (l > 1e-4) out.dir = Math.atan2(b[0] - a[0], b[2] - a[2]);
  return out;
}

export function createErrands() {
  const list = [];
  const api = {
    list,
    // o: { who (whatever the caller needs to draw them), path, v m/s, run, stride m, delay s, fadeIn m, fadeOut m, then(a) }
    // then() may give the body another path (api.on) or leave it to be let go
    send(o) {
      const a = { d: 0, vNow: o.v, phase: (o.who.seed * 7.7 % 1) * TAU, yaw: null, x: 0, y: 0, z: 0, hide: 0, wait: 0, face: null, i: 0, dir: 0, ...o };
      a.d0 = a.d;
      along(a.path, a.d, a);
      a.yaw ??= a.dir;
      list.push(a);
      return a;
    },
    // on from where they are along another path
    on(a, path, o = {}) { Object.assign(a, { path, d: 0, d0: 0, i: 0, then: null, fadeIn: 0, fadeOut: 0, wait: 0, face: null, took: false }, o); along(path, 0, a); return a; },
    drop(a) { const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); },
    // draw(a): called for every body on the ground this frame
    update(dt, draw) {
      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i];
        if (a.delay > 0) { a.delay -= dt; continue; }
        const left = a.path.L - a.d;
        const stop = a.wait > 0 || (left <= 0.001 && a.stay);
        if (a.wait > 0) a.wait -= dt;
        // off at an easy pace, shortening the last step
        const want = stop ? 0 : a.v * (a.stay ? Math.max(0.25, Math.min(1, left / 0.7)) : 1);
        a.vNow += (want - a.vNow) * Math.min(1, dt * (stop ? 9 : 4));
        if (a.vNow < 0.02) a.vNow = stop ? 0 : 0.05;
        const ds = Math.min(left, a.vNow * dt);
        a.d += ds;
        if (ds > 0) along(a.path, a.d, a);
        a.phase += (ds / (2 * a.stride)) * TAU;
        a.moving = ds > 0.12 * dt;
        const yaw = a.moving || a.face == null ? a.dir : a.face;
        const dy = Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw));
        a.yaw += dy * Math.min(1, dt * (a.run ? 11 : 7));
        a.hide = Math.max(a.fadeIn > 0 ? 1 - Math.min(1, (a.d - a.d0) / a.fadeIn) : 0, a.fadeOut > 0 ? 1 - Math.min(1, (a.path.L - a.d) / a.fadeOut) : 0);
        a.tick?.(a, dt);
        if (a.gone) { list.splice(i, 1); continue; }
        if (a.path.L - a.d <= 0.001 && a.then) { const f = a.then; a.then = null; f(a); if (a.gone) { list.splice(i, 1); continue; } }
        else if (a.path.L - a.d <= 0.001 && !a.stay && !a.then) { list.splice(i, 1); continue; }
        draw(a);
      }
    },
  };
  return api;
}
