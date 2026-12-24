// The player's hand on the town's tune. Each lamp that catches is its next note. The notes come when the lamps do, held
// to a pulse only as far as an ear forgives: a note that would come early waits for the pulse, at most HOLD, a late one
// sounds at once and the pulse gives way to it. How fast the hand goes decides how the tune is told (tunes.js): bones,
// quavers or flowers. A long stroke gathers company: the left hand's bass, octaves, a held breath of reeds, small
// bells. When the hand rests on the way the breath is held; when it lifts, the phrase closes. The lamps that catch by
// themselves behind the hand are touched harmonics on the bar's chord, under it.
import { TUNES, QUARTER_OF, PLAN, CHORD, BAR } from './tunes.js';

const HOLD = 0.07, LEAD = 0.004;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// what a note sounds like where it is lit: the kind, its level, how much it is let ring
const VOICE = {
  zheng: { gain: 1.0, oct: -12 }, pipa: { gain: 1.0, oct: 12 }, yangqin: { gain: 0.9, oct: -12 },
  qin: { gain: 1.15, oct: -12 }, bell: { gain: 0.62, oct: 12 }, ruan: { gain: 1.05, oct: 12 },
};
// the notes that close a phrase from where it stopped, home or half way home
const CLOSE = { 1: [], 2: ['1'], 3: ['2', '1'], 5: ['6', '5'], 6: ['5'], 4: ['3', '1'] };
const STEP = { 1: 0, 2: 2, 3: 4, 5: 7, 6: 9 };

export class Hand {
  constructor(band, place, out) {
    Object.assign(this, { band, place, out });
    this.q = 'landing'; this.pos = 0; this.pass = 0; this.level = 'bone';
    this.n = 0; this.P = 0.32; this.c0 = -9; this.s0 = -9; this.open = false; this.chain0 = -9; this.arp = 0; this.tail = []; this.log = null;
    this.end = -9; // when the last thing the hand did has been said
  }
  get chord() { return CHORD[PLAN[(this.bar ?? 0) % 8]]; }
  // is the player playing?
  busy(now) { return this.open || now < this.end; }

  // the song under way (a quarter's tune, played by the band): where it is, so that the hand falls in with it
  follow(at) { this.pos = Math.floor(at) % 64; }

  lamp(e, now, song = null) {
    const id = e.site?.id, q = QUARTER_OF[id] ?? this.q;
    // the tunes share one plan, so the light crosses into the next one in the same bar
    if (q !== this.q) { this.q = q; this.pass = 0; }
    const T = TUNES[this.q], gap = now - this.c0;
    this.c0 = now;
    if (!this.open || gap > 1.7) this.begin(now, gap);
    else if (gap > 0.012) {
      // lamps caught in one frame share the time to the next: a slow machine must not sound like a slow hand
      const g = clamp(gap / this.m, 0.06, 0.7);
      this.P += (g - this.P) * (g < this.P ? 0.42 : 0.34); this.m = 1;
    } else this.m++;
    this.n++;
    if (song != null) this.follow(song);
    // a little hysteresis, so a hand at the border does not flicker between two tellings
    const P = this.P, L = this.level;
    this.level = P < (L === 'flower' ? 0.175 : 0.15) ? 'flower' : P < (L === 'bone' ? 0.27 : 0.32) ? 'mid' : 'bone';
    const line = T.lines[this.level];
    let nt = line.find((k) => k.at >= this.pos);
    if (!nt) { nt = line[0]; this.pass++; }
    this.pos = nt.at + nt.len;
    // two lamps in one breath still speak one after the other, closer together the further the hand has run ahead
    const behind = this.s0 - now, want = this.n > 1 ? this.s0 + P * 0.94 : now;
    const hold = e.by === 'boat' ? 0.16 : gap > 0.012 ? HOLD : 0.24;
    const t = Math.max(now + LEAD, Math.min(want, now + hold), this.s0 + (behind > 0.24 ? 0.042 : Math.min(0.06, P * 0.6)));
    this.s0 = t;
    const bar = nt.at / BAR | 0, strong = nt.at % BAR === 0, beat = nt.at % 4 === 0;
    const at = this.place(e.x, e.z), far = clamp(1 - at.gain, 0, 1), V = VOICE[T.voice];
    const swell = Math.min(0.16, this.n * 0.008);
    const vel = clamp((e.by === 'boat' ? 0.56 : 0.64) + (strong ? 0.13 : beat ? 0.05 : -0.06) + swell + (Math.random() - 0.5) * 0.07, 0.2, 1);
    const slow = P > 0.3 && gap > 0.28, wet = 0.26 + 0.1 * far;
    const gain = V.gain * (0.55 + 0.45 * at.gain), o = { pan: at.pan * 0.8, gain, dist: far * 0.5, wet, out: this.out };
    // a slow hand has time to press the string: up into the note, or a shake as it fades
    this.band.play(T.voice, nt.midi, t, vel, { ...o, len: T.voice === 'bell' ? 1.1 + P * 4 : this.level === 'flower' && !beat ? 0.75 : null, rel: 0.8, slide: slow && T.voice !== 'bell' && T.voice !== 'yangqin' && nt.len >= 3 && this.n > 2 && Math.random() < 0.18 ? 2 : 0, shake: slow && nt.len >= 4 && T.voice !== 'bell' ? 16 : 0, keep: true });
    if (this.log) this.log.push({ now, t, midi: nt.midi, at: nt.at, q: this.q, level: this.level, P });
    // octaves (大撮) once the stroke is under way
    if (this.n > 7 && beat && nt.len > 1 || this.n > 7 && strong) this.band.play(T.voice, nt.midi + V.oct, t + 0.006, vel * 0.66, { ...o, gain: gain * 0.7 });
    if (bar !== this.bar) {
      this.bar = bar;
      const root = 50 + this.chord.root;
      if (this.n > 3) this.band.play(this.band.has('qin') && this.q !== 'landing' ? 'qin' : 'zheng', root, t + 0.003, 0.5 + swell, { pan: at.pan * 0.3, gain: 0.8, wet: 0.2, out: this.out });
      if (this.n > 11) this.breath(t, 0.16 + Math.min(0.2, this.n * 0.006));
      if (this.n > 17) this.band.play('pengling', 0, t, 0.6, { pan: at.pan * 0.5, gain: 0.3, wet: 0.5, tune: false, out: this.out });
      if (this.n > 23) this.band.play('drum', bar % 2, t, 0.6, { gain: 0.5, wet: 0.25, tune: false, out: this.out });
    }
    this.last = { t, nt, T, o, bar };
    this.end = t + 1.2;
    return t;
  }
  begin(now, gap) {
    // a new stroke cuts off the closing notes of the one before
    for (const n of this.tail) this.band.damp(n, now, 0.12);
    this.tail.length = 0;
    this.open = true; this.n = 0; this.m = 1; this.held = false;
    if (gap > 1.7) this.P = 0.34;
    this.s0 = -9; this.bar = null;
  }
  // the reeds' chord of this bar, breathed in under the hand
  breath(t, vel) {
    const c = PLAN[(this.bar ?? 0) % 8];
    if (this.halo) this.band.damp(this.halo, t, 0.7);
    this.halo = this.band.play('sheng', +c, t, 0.55, { attack: 0.35, gain: vel * 1.6, wet: 0.5, tune: false, keep: true, out: this.out });
  }
  // a lamp that caught from its neighbour
  chain(e, now) {
    const t = Math.max(now + LEAD, this.chain0 + 0.1, now - this.c0 < 0.4 ? this.s0 + 0.075 : 0);
    if (t - now > 0.45) return null; // a whole street catching at once: the light says enough
    this.chain0 = t;
    const c = this.chord.tones, m = 62 + 12 + c[[1, 2, 3, 4, 3, 2][this.arp++ % 6]] - (this.q === 'gallery' ? 12 : 0);
    const at = this.place(e.x, e.z), under = now - this.c0 < 0.9 ? 0.75 : 1;
    this.end = Math.max(this.end, t + 0.5);
    return this.band.play('harm', m > 88 ? m - 12 : m, t, 0.42 * under, { pan: at.pan, gain: 0.8 * (0.5 + 0.5 * at.gain), wet: 0.45, dull: 3200, out: this.out });
  }
  // every lamp of a house burns: the bar's own note on bronze, low and round
  house(e, now) {
    const at = this.place(e.x, e.z), t = Math.max(now + 0.05, this.s0 + 0.08);
    this.band.play('bell', 62 + this.chord.root + (this.chord.root < 0 ? 12 : 0), t, 0.42, { pan: at.pan * 0.7, gain: 0.55, wet: 0.5, out: this.out });
    this.end = Math.max(this.end, t + 0.9);
  }
  tick(now) {
    if (!this.open) return;
    // the hand has stopped on its way: the breath is held under the last note
    if (!this.held && this.n > 1 && now - this.s0 > 0.75) { this.held = true; if (this.n < 12) this.breath(now, 0.2); }
    if (this.byBoat && now - this.c0 > 2.4) this.lift(now);
  }
  // the hand lifts: the phrase closes
  lift(now) {
    if (!this.open) return;
    this.open = false;
    const { last } = this;
    if (this.halo) { this.band.damp(this.halo, Math.max(now, this.s0) + 0.5, 2.2); this.halo = null; }
    if (!last || this.n < 3) return;
    const P = clamp(this.P, 0.17, 0.36), { T, o } = last, half = last.nt.at < 32 ? 32 : 64, rest = T.lines.bone.filter((k) => k.at >= this.pos && k.at < half);
    let t = Math.max(now + 0.02, this.s0 + P), notes;
    if (rest.length <= 4 && half - this.pos < 13) {
      // the phrase was all but finished: finish it
      notes = rest.map((k) => [k.midi, clamp(k.len / 2, 1, 2)]);
      this.pos = half % 64;
    } else {
      const m = last.nt.midi, home = m - STEP[last.nt.deg];
      notes = (CLOSE[last.nt.deg] || []).map((d, i, a) => [home + STEP[d], i === a.length - 1 ? 2 : 1]);
      // take the tune up again from the head of a two-bar phrase
      this.pos = (this.pos % 16 > 5 ? Math.ceil(this.pos / 16) : Math.floor(this.pos / 16)) * 16 % 64;
    }
    if (!notes.length) notes = [[last.nt.midi + (T.voice === 'bell' ? 0 : -12), 2]];
    let v = 0.56;
    notes.forEach(([m, l], i) => {
      const end = i === notes.length - 1;
      this.tail.push(this.band.play(T.voice, m, t, v, { ...o, shake: end && T.voice !== 'bell' ? 12 : 0 }));
      if (this.log) this.log.push({ now, t, midi: m, close: true });
      if (end) {
        const deg = ((m - 62) % 12 + 12) % 12, r = deg === 7 || deg === 2 ? 45 : 50;
        this.tail.push(this.band.play('zheng', deg === 0 || deg === 4 ? 50 : deg === 9 ? 47 : r, t + 0.01, 0.46, { gain: 0.8, wet: 0.35, out: this.out }));
        this.tail.push(this.band.play('harm', m < 74 ? m + 12 : m, t + P * 0.9, 0.4, { ...o, wet: 0.6 }));
      }
      this.s0 = t; v -= 0.05; t += P * l * (end ? 1 : 1.12);
    });
    this.end = t + 0.9; this.n = 0;
  }
}
