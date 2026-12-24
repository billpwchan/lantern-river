// The town's own music. It is played, not looped: bar by bar, by the players of the quarters that are lit, from the
// tunes the lamps were lit to. One quarter burning is one player with long rests; as the light spreads the others sit
// down one at a time, take turns to lead, and answer each other. Night keeps to the qin, the xiao and touched
// strings; day brings the dizi, the pipa and the woodblock. While the player plays, the band stops and listens, and
// comes back in at the head of a tune once the phrase has closed.
import { TUNES, PLAN, PLAN_B, CHORD } from './tunes.js';
import { SCORE_BPM } from './bank.js';

const BEAT = 60 / SCORE_BPM, UNIT = BEAT / 4, BARS = BEAT * 2, AHEAD = 0.35;
const SUNG = { gallery: ['dizi', 'gallery'], south: ['xiao', 'south'], fields: ['erhu', 'fields'] };
// strings die away and breath does not: what each kind needs to sit level with the others
const WEIGH = { zheng: 2.0, qin: 1.7, pipa: 1.9, ruan: 1.6, yangqin: 1.8, harm: 1.7, bell: 1.3, sheng: 1.3 };
const rnd = (a, b) => a + Math.random() * (b - a);

export class Score {
  constructor(ctx, band, out) {
    this.ctx = ctx; this.band = band;
    this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(out);
    this.lit = []; this.share = 0; this.night = 1; this.rain = 0;
    this.next = -1; this.cell = null; this.turnNo = 0; this.sung = [];
  }
  get playing() { return this.next > 0 && this.cell?.kind !== 'rest'; }
  // stop and listen; come back at the head of a tune, `after` seconds from now
  hold(now, after = 4.5, quick = 0.35) {
    if (this.next > 0) {
      this.out.gain.cancelScheduledValues(now); this.out.gain.setTargetAtTime(0, now, quick);
      const old = this.sung; this.sung = []; for (const n of old) this.band.damp(n, now + quick * 3, 0.4);
    }
    this.next = -1; this.cell = null; this.from = now + after;
  }
  tick(now) {
    if (now < (this.from ?? 0) || !this.band.has('sheng') || (!this.lit.length && this.share <= 0)) return;
    if (this.next < 0 || this.next < now - 0.5) {
      this.next = now + 0.25; this.cell = null;
      this.out.gain.cancelScheduledValues(now); this.out.gain.setTargetAtTime(1, now, 0.05);
    }
    while (this.next < now + AHEAD) { this.bar(this.next); this.next += BARS; }
  }
  // what comes next: a tune, a rest, the turn to G once there are enough players to carry it
  plan() {
    const P = this.lit.length ? this.lit : ['landing'], k = this.turnNo++, n = this.lit.length;
    // a few houses and no quarter yet: half the theme, touched, between long rests
    if (!n) return k % 2 ? { kind: 'tune', bars: 4, lead: 'landing', way: 2 } : { kind: 'rest', bars: 8 };
    const rest = n < 2 ? 1 : n < 4 ? 2 : 3; // a rest after every so many tunes
    if (k % (rest + 1) === rest) return { kind: 'rest', bars: n < 2 ? 11 : n < 3 ? 7 : 4 };
    if (n >= 3 && k % 7 === 4) return { kind: 'turn', bars: 8 };
    const lead = P[(this.led = ((this.led ?? -1) + 1) % P.length)];
    // whoever moves when the leader holds answers best
    const other = n >= 3 ? P[(this.led + 1 + (k % (P.length - 1))) % P.length] : null;
    // the same tune is not told the same way twice running: its bones, then in quavers, then half of it, touched
    const way = this.lap = ((this.lap ?? -1) + 1) % 3;
    return { kind: 'tune', bars: way === 2 && n < 3 ? 4 : 8, lead, way, other: other === lead ? null : other };
  }
  bar(t) {
    if (!this.cell || this.at >= this.cell.bars) { this.cell = this.plan(); this.at = 0; }
    const c = this.cell, b = this.at++, B = this.band, n = this.lit.length, night = this.night > 0.5, wetDay = this.rain > 0.3;
    const plan = c.kind === 'turn' ? PLAN_B : PLAN, ch = CHORD[plan[b % 8]], root = 50 + ch.root;
    const full = Math.min(1, n / 5), quiet = night || wetDay;
    const play = (kind, m, at, vel, o = {}) => B.play(kind, m, t + at * UNIT + rnd(-0.007, 0.009), vel * rnd(0.93, 1.07), { out: this.out, wet: 0.38, dist: 0.25, ...o, gain: (o.gain ?? 1) * (WEIGH[kind] ?? 1) });
    // the reeds, very low, as soon as there is more than one player
    if (n && (b % 2 === 0 || n > 2) && c.kind !== 'rest') play('sheng', +plan[b % 8], -1, 0.5, { gain: 0.10 + 0.13 * full, attack: 0.5, wet: 0.6, tune: false, len: b % 2 === 0 && n <= 2 ? 3 : BARS + 0.5, rel: 0.9 });
    if (c.kind === 'rest') {
      if (b === 0) play('bell', 62, 0, 0.35, { gain: 0.4, wet: 0.6 });
      if (b === 2) play('harm', 81, 0, 0.35, { gain: 0.5, pan: -0.3, wet: 0.6 });
      if (b === 3 && night) play('harm', 74, 2, 0.3, { gain: 0.5, pan: 0.2, wet: 0.6 });
      return;
    }
    const sing = (kind, line, gain, pan) => { const s = B.play(kind, line, t, 1, { out: this.out, gain, pan, wet: 0.38, dist: 0.2, tune: false, keep: true, dull: 12000 }); if (s) this.sung = [...this.sung.slice(-5), s]; };
    // the ground: a low string on the bar, its fifth in answer
    play(quiet ? 'qin' : 'zheng', root, 0, 0.42, { gain: 0.62, pan: -0.1 });
    if (n > 1) play('qin', root + (root > 50 ? 7 : 12), 4, 0.34, { gain: 0.5, pan: -0.1 });
    const tune = (q, vel, gain, pan, level = 'bone', shift = 0, as = null) => {
      const T = TUNES[q];
      for (const k of T.lines[level]) if (k.at >> 3 === b) play(as ?? T.voice, k.midi + shift, k.at - b * 8, vel + (k.at % 8 ? -0.04 : 0.07), { gain: gain * (T.voice === 'bell' ? 0.55 : 1), pan, len: T.voice === 'bell' ? 2.6 : null, rel: 0.8, shake: k.len >= 6 ? 14 : 0 });
    };
    if (c.kind === 'turn') {
      if (b === 0) { sing(quiet ? 'xiao' : 'dizi', 'turn', quiet ? 0.46 : 0.3, 0.35); if (n > 3) sing('erhu', 'turn', 0.24, -0.25); }
      this.figure(play, ch, quiet, full);
      return;
    }
    if (SUNG[c.lead] && c.way !== 1) {
      if (b === 0) { const [k, l] = quiet && c.lead === 'gallery' ? ['xiao', 'landing'] : SUNG[c.lead]; sing(k, l, k === 'xiao' ? 0.5 : k === 'dizi' ? 0.32 : 0.36, k === 'dizi' ? 0.4 : k === 'xiao' ? -0.4 : 0.1); }
    } else if (c.way === 2 && n < 3) tune(c.lead, 0.4, 0.9, -0.2, 'bone', c.lead === 'landing' ? 0 : 12, 'harm');
    else tune(c.lead, quiet ? 0.52 : 0.6, 0.86, -0.25, c.way === 1 && (!quiet || b > 3) ? 'mid' : 'bone', c.lead === 'landing' && quiet && c.way === 0 ? -12 : 0);
    // someone answers, in the second half at first, then throughout
    if (c.other && (b > 3 || n > 4)) tune(c.other, 0.4, 0.5, 0.35, 'bone', c.other === 'gallery' ? -12 : 0);
    if (n > 1) this.figure(play, ch, quiet, full);
    if (n > 3) {
      if (b % 4 === 0) play('pengling', 0, 0, 0.6, { gain: 0.22, pan: -0.3, wet: 0.6, tune: false });
      if (!quiet) for (const u of [2, 6]) play('muyu', u === 2 ? 0 : 1, u, 0.5, { gain: 0.24, pan: -0.4, tune: false });
      if (n > 4 && b % 2 === 0) play('drum', 0, 0, 0.5, { gain: 0.3, tune: false });
    }
  }
  // the broken chords underneath: crotchets by night, quavers by day
  figure(play, ch, quiet, full) {
    const pat = quiet ? [[2, 1], [6, 2]] : [[0, 1], [2, 2], [4, 3], [6, 2]];
    for (const [u, i] of pat) if (Math.random() < 0.55 + 0.45 * full) play(quiet ? 'harm' : 'ruan', (quiet ? 62 : 50) + ch.tones[i] + (quiet ? 0 : 12), u, quiet ? 0.32 : 0.36, { gain: quiet ? 0.5 : 0.55, pan: 0.2 });
  }
}
