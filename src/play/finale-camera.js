// 灯河 as it is seen: one long take. The light runs west down the main canal (event 'finale', phase 'run', timed to the
// music); the eye goes down the water behind it, low along the first street, up over the bridge as it catches, higher
// as both banks light, round to the pagoda for the last lamp, and home to the view of the whole river burning. The
// first lamp is always the same house, so the take is laid down here. A hand on the view takes it back.
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
// [seconds after the lamp, looked at x, z, heading of the eye from there, distance, looking down more than usual]
const TAKE = [
  // (out over the middle of the water: the lanterns pass close by, the people under them do not)
  [0, 13, -3, 1.28, 24, 0],
  [7.75, 9, -2.6, 1.31, 25, 0],
  [20.2, -7, -2.8, 1.41, 28, 0],
  [31.4, -24, -5, 1.5, 34, 0.01],
  [42.4, -48, -8, 1.42, 46, 0.05],
  [52.9, -70, -15, 1.24, 60, 0.1],
  [61.5, -88, -28, 1.06, 68, 0.1],
  [66, -88, -28, 1.04, 72, 0.1],
];

export function createFinaleEye({ rig, home, setTool, flame }) {
  let run = null;
  const P = [0, 0, 0, 0, 0];
  // the take at t, through every mark with an even speed on both sides of it
  const at = (t) => {
    const n = TAKE.length - 1;
    let i = 0;
    while (i < n - 1 && t > TAKE[i + 1][0]) i++;
    const a = TAKE[i], b = TAKE[i + 1], L = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / L));
    const o = TAKE[i - 1] ?? a, d = TAKE[i + 2] ?? b;
    for (let k = 1; k < 6; k++) {
      const m0 = o === a ? 0 : ((b[k] - o[k]) / (b[0] - o[0])) * L, m1 = d === b ? 0 : ((d[k] - a[k]) / (d[0] - a[0])) * L;
      const u2 = u * u, u3 = u2 * u;
      P[k - 1] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1;
    }
    return P;
  };
  const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b)); // a, as the turn of it nearest b
  const wide = () => (innerWidth < innerHeight ? 1.3 : 1);
  const set = (x, z, yaw, dist) => { rig.goal.x = x; rig.goal.z = z; rig.yawGoal = yaw; rig.distGoal = Math.min(rig.maxDist, dist); };
  // (the press that lights the first lamp is still going through the page's listeners as the take begins, and it is not a
  // hand on the view: it ended the take two milliseconds in)
  const took = () => { if (run && performance.now() - run.t0 > 1500) release(); };
  const release = () => { flame.still = false; if (run) { rig.ease = 1; rig.staged = false; rig.pitchBiasGoal = 0; run = null; } };
  return {
    get on() { return !!run; },
    took,
    event(e) {
      if (e.phase === 'one') {
        setTool('flame');
        const S = flame.sites.get(e.id);
        // close, and low: one lantern with an ember in it, and the dark town round it
        if (S) flame.aim(S, S.nodes.find((n) => !n.post) ?? S.nodes[0], null, true, 0.62);
      } else if (e.phase === 'run') {
        flame.still = true; // the hand goes on lighting; the view is the take's
        // from wherever the hand left the view
        const [x, z, yaw, dist] = at(0);
        run = { t: 0, t0: performance.now(), off: [rig.goal.x - x, rig.goal.z - z, near(rig.yawGoal, yaw) - yaw, rig.distGoal - dist * wide()] };
        rig.ease = 1;
        rig.staged = true;
      } else if (e.phase === 'river') setTool(null);
      else if (e.phase === 'end') release();
    },
    update() {
      if (!run) return;
      // by the clock on the wall, as the light and the music go: slow frames do not leave the eye behind
      run.t = (performance.now() - run.t0) / 1000;
      const [x, z, yaw, dist, down] = at(run.t), k = 1 - smooth(0, 8.5, run.t), h = smooth(66, 79, run.t);
      const y0 = near(home.yaw, yaw), mix = (a, b) => a + (b - a) * h;
      set(mix(x + run.off[0] * k, home.x), mix(z + run.off[1] * k, home.z), mix(yaw + run.off[2] * k, y0), mix(dist * wide() + run.off[3] * k, home.dist * 1.2 * wide()));
      rig.pitchBiasGoal = down * (1 - h);
      if (run.t > 80) release();
    },
  };
}
