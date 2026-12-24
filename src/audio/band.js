// The players. Every note is a recording of a string, a bell, a drum or a breath made by tools/music/band (see there), and a
// Band sounds them: it picks the string nearest the note, a soft or a hard stroke, duller when it is quiet or far
// away, seats it left or right, and gives the room its share. At most LIMIT notes ring at once; past that the oldest
// is damped, as a hand would.
import { BANK, CLICK } from './bank.js';

const LIMIT = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 36 : 56;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// the first sample of the click that opens every bank: an mp3 decoder may have kept the encoder's padding or not
function clickAt(buffer) {
  const d = buffer.getChannelData(0), n = Math.min(d.length, buffer.sampleRate * 0.1);
  let k = 0;
  for (let i = 1; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i;
  return Math.abs(d[k]) > 0.2 ? k / buffer.sampleRate : CLICK;
}

export class Band {
  constructor(ctx, out, verb) {
    this.ctx = ctx; this.out = out; this.verb = verb;
    this.set = {}; // kind → [{ midi, soft: [buffer, at, length], hard }]
    this.live = [];
  }
  // a decoded bank file: name is 'a' or 'b'
  add(name, buffer) {
    const t0 = clickAt(buffer);
    for (const [key, [at, len]] of Object.entries(BANK[name])) {
      const [kind, m, s] = key.split('.');
      const set = (this.set[kind] ||= []);
      const id = isNaN(+m) ? m : +m;
      let e = set.find((q) => q.midi === id);
      if (!e) set.push((e = { midi: id }));
      e[s === '1' ? 'hard' : 'soft'] = { buffer, at: t0 + at, len };
    }
  }
  has(kind) { return !!this.set[kind]; }
  pick(kind, midi, vel) {
    const set = this.set[kind];
    if (!set) return null;
    let e = set[0];
    if (typeof midi === 'string') e = set.find((q) => q.midi === midi);
    else for (const q of set) if (Math.abs(q.midi - midi) < Math.abs(e.midi - midi)) e = q;
    if (!e) return null;
    return { s: (vel > 0.55 ? e.hard ?? e.soft : e.soft ?? e.hard), midi: e.midi };
  }
  // sound one note at t. pan -1..1; gain on top of the stroke; dist 0 near .. 1 far; wet the room's share; len cuts it
  // short, rel seconds to die then; slide semitones it is pressed up from; shake a late slow vibrato in cents
  play(kind, midi, t, vel = 0.6, { pan = 0, gain = 1, dist = 0, wet = 0.3, len = null, rel = 0.12, attack = 0, slide = 0, shake = 0, dull = null, tune = null, rate: speed = 1, out = this.out, keep = false } = {}) {
    const p = this.pick(kind, midi, vel), ctx = this.ctx;
    if (!p?.s) return null;
    t = Math.max(t, ctx.currentTime);
    const { s } = p, pitched = typeof midi === 'number' && typeof p.midi === 'number' && tune !== false;
    const src = ctx.createBufferSource(); src.buffer = s.buffer;
    const rate = pitched ? 2 ** ((midi - p.midi + (Math.random() - 0.5) * 0.05) / 12) : speed;
    src.playbackRate.setValueAtTime(rate * 2 ** (-slide / 12), t);
    if (slide) { src.playbackRate.setValueAtTime(rate * 2 ** (-slide / 12), t + 0.05); src.playbackRate.exponentialRampToValueAtTime(rate, t + 0.15); }
    if (shake) for (let i = 0; i < 9; i++) src.playbackRate.linearRampToValueAtTime(rate * 2 ** ((i % 2 ? -1 : 1) * shake * (1 - i / 10) / 1200), t + 0.34 + i * 0.095);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3;
    f.frequency.value = Math.min(18000, dull ?? (pitched ? hz(midi) * (3 + 26 * vel * vel) + 900 : 14000) * (1 - 0.6 * dist));
    const g = ctx.createGain(), life = s.len / rate, end = len == null ? life : Math.min(life, len + rel);
    const v = gain * (0.25 + 0.75 * vel) * vel;
    if (attack) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attack); } else g.gain.setValueAtTime(v, t);
    if (end < life) { g.gain.setValueAtTime(v, t + end - rel); g.gain.linearRampToValueAtTime(0, t + end); }
    const pn = ctx.createStereoPanner(); pn.pan.value = pan;
    src.connect(f).connect(g).connect(pn).connect(out);
    let w = null;
    if (wet) { w = ctx.createGain(); w.gain.value = wet * (1 + dist); g.connect(w).connect(this.verb); }
    src.start(t, s.at, life * rate + 0.01);
    src.stop(t + end + 0.02);
    const n = { src, g, v, t, end: t + end, keep };
    src.onended = () => { const i = this.live.indexOf(n); if (i >= 0) this.live.splice(i, 1); pn.disconnect(); w?.disconnect(); };
    this.live.push(n);
    if (this.live.length > LIMIT) { const o = this.live.find((q) => !q.keep && q.t < t - 0.15) ?? this.live[0]; this.damp(o, t, 0.08); }
    return n;
  }
  // lay a finger on it
  damp(n, t = this.ctx.currentTime, rel = 0.15) {
    if (!n || n.off || n.end < t) return;
    n.off = true;
    const i = this.live.indexOf(n); if (i >= 0) this.live.splice(i, 1);
    if (n.g.gain.cancelAndHoldAtTime) n.g.gain.cancelAndHoldAtTime(t); else n.g.gain.cancelScheduledValues(t);
    n.g.gain.setTargetAtTime(0, Math.max(t, n.t), rel / 3);
    try { n.src.stop(Math.max(t, n.t) + rel * 1.7); } catch { /* it has ended */ }
  }
}
