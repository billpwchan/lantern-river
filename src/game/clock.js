// The game's day: it flows by itself (停, 1×, 3×) and drives the light's hour; 定格 pins the light at an hour while the
// days go on counting. Whoever else sets env's hour (the shot harness, a ?h link) is followed, not fought.
// A new town begins in a dusk that stands still until its first streets are lit (still); the first dawn, and the dusk
// that comes on when the flame is taken up by day, are sweeps: the hours run on quickly to a given one.

// game hours per real second at 1×: a four-minute day
const HOUR_RATE = 0.1;
export const BLUE = 19.1; // the blue hour: sky still holding light, every lamp showing
export const DAWN = 5.3;
// game hours a second while the day is hurried on (env follows at 1.6 at most): it sets off and comes to rest gently,
// so dusk falls on the town like a dusk seen quickly, and never like a lamp turned down
const SWEEP = 1.5, EASY = 1.15;

export function createClock({ env, emit, rate = null, speed = 1 }) {
  // ?rate (game hours per real second) fixes the 1× pace; ?rate=0 is a still clock
  const base = rate != null ? rate : HOUR_RATE;
  const pass = (dh) => {
    c.hour += dh;
    while (c.hour >= 24) { c.hour -= 24; c.day++; emit('day', { day: c.day }); }
  };
  const c = {
    day: 1,
    hour: env.hoursTarget,
    speed: rate === 0 ? 0 : speed,
    held: false,
    still: false,
    // the night goes slower while the flame is in the hand and there is something to light (the game sets it)
    slow: 1,
    glide: 0,
    sweep: null, // { left, free, then }
    base,
    // what this clock last asked env for: any other value there was set by someone else
    asked: env.hoursTarget,
    get frac() { return c.hour / 24; },
    // returns the game days that passed (goods, crops and appetites run on them)
    tick(dt) {
      if (Math.abs(env.hoursTarget - c.asked) > 1e-4) {
        c.hour = env.hoursTarget;
        c.asked = env.hoursTarget;
        c.sweep = null;
      }
      if (c.sweep) {
        const s = c.sweep, k = Math.min(1, (s.all - s.left) / 1.6 + 0.12, s.left / 2.6 + 0.12), dh = Math.min((s.quick ? SWEEP : EASY * k) * dt, s.left);
        s.left -= dh;
        pass(dh);
        env.setHours(c.hour); c.asked = env.hoursTarget;
        if (s.left <= 1e-6) { c.sweep = null; s.then?.(); }
        return s.free ? 0 : dh / 24;
      }
      // the first evening: it stands still but for what the lamps take of it (glide, set by the game)
      if (c.still && c.glide > c.hour && c.hour > 12) { c.hour = Math.min(c.glide, c.hour + 0.05 * dt); env.setHours(c.hour); c.asked = env.hoursTarget; }
      if (c.still) return 0;
      const dh = c.base * c.speed * c.slow * dt;
      if (dh <= 0) return 0;
      pass(dh);
      if (!c.held) { env.setHours(c.hour); c.asked = env.hoursTarget; }
      return dh / 24;
    },
    // run on to hour h. free: nobody works or eats meanwhile
    runTo(h, { free = false, then = null, quick = false } = {}) {
      if (c.held) c.hour = env.hoursTarget;
      const all = (((h - c.hour) % 24) + 24) % 24;
      c.sweep = { left: all, all, free, then, quick };
    },
    get isNight() { return c.hour >= 18.7 || c.hour < 4.6; },
    setSpeed(s) {
      c.speed = s === 3 ? 3 : s === 1 ? 1 : 0;
      emit('speed', { speed: c.speed, held: c.held });
    },
    // pin the light at the hour it shows; on release the day goes on from there
    hold(on) {
      c.held = !!on;
      if (!c.held) { c.hour = env.hoursTarget; c.asked = env.hoursTarget; }
      emit('speed', { speed: c.speed, held: c.held });
    },
    // the player drags the hour: the light snaps there and the day count stays
    setHour(h) {
      c.hour = ((h % 24) + 24) % 24;
      c.sweep = null;
      env.setHours(c.hour, true);
      c.asked = env.hoursTarget;
    },
    serialize() { return { day: c.day, hour: Math.round(c.hour * 1000) / 1000, speed: c.speed, held: c.held, still: c.still }; },
    load(d) {
      if (!d) return;
      c.day = Math.max(d.still ? 0 : 1, d.day | 0);
      if (Number.isFinite(d.hour)) c.setHour(d.hour);
      if (d.speed != null && rate == null) c.speed = d.speed;
      c.held = !!d.held;
      c.still = !!d.still;
    },
  };
  return c;
}
