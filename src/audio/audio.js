// Sound of the town. The light is an instrument: each lamp that catches plays the next note of its quarter's tune
// (hand.js, tunes.js), a finished quarter has its tune played through by the band, and the lit quarters play the
// town's score (score.js) with the same instruments (band.js; recorded and performed by tools/music/band). Ambience: a dark
// town has water, wind, a far frog and one boat; birdsong, cicadas, frogs and night insects from field recordings,
// chosen by season and hour, and the sounds of people come with the light. The temple bell at dusk once a pagoda
// stands. Building: every block, beam and tile row is heard as it lands, synthesised (stone clack, timber knock, tile
// clink) and placed where it lands.
//
// main.js calls lamp, site, quarter, setLit, far and finale as the light goes (docs/design.md), and hands over the
// flame (audio.flame = flame), whose hand the flame's own breath follows.
import { Band } from './band.js';
import { Hand } from './hand.js';
import { Score } from './score.js';
import { TUNES, QUARTER_OF, ORDER } from './tunes.js';
import { BANK, SONG } from './bank.js';
const BASE = './assets/audio/';
const MUSIC = 0.8; // the score's bus

// what each kit pool sounds like as it lands; cloth, signs, plants and lanterns land silently
const SOUND_OF = {
  granite: 'stone', postCap: 'stone', drumStone: 'stone', tile: 'tile', tileS: 'tile', eave: 'tile', curl: 'tile', ridge: 'tile',
  plaster: 'plaster', gable: 'plaster', wood: 'wood', post: 'wood', lattice: 'wood',
};

export class TownAudio {
  constructor() {
    this.ctx = null;
    this.on = localStorage.getItem('denghe.sound') !== 'off';
    this.buf = {};
    this.share = 0; // of the town's buildings, how many are lit
    this.flame = null;
    this.songs = {};
    this.listener = { x: 0, z: 0, yaw: 0, dist: 60 };
    // The line is the pictures' until the town can be seen (turn). What the first minute sounds like comes next (first);
    // the rest waits until nothing the eye wants is left to fetch (rest). main.js says when
    this.turn = Promise.resolve();
    this.first = new Promise((r) => { this._first = r; });
    this.rest = new Promise((r) => { this.go = r; });
  }

  // opening the context blocks the main thread for ~160 ms, so it happens behind the paper loader; without a gesture
  // it stays suspended, and start() (on the first touch) only resumes it
  prepare() {
    if (!this.prep) { this.prep = this.build(); this.prep.catch(() => this._first()); }
    return this.prep;
  }
  async start() {
    this.prepare();
    this.ctx.resume();
    await this.prep;
    this.ready = true;
  }
  async build() {
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? 1 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = MUSIC; this.musicBus.connect(this.master);
    this.handBus = ctx.createGain(); this.handBus.gain.value = 1.7; this.handBus.connect(this.master);
    this.ambBus = ctx.createGain(); this.ambBus.gain.value = 0.8; this.ambBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.9; this.sfxBus.connect(this.master);
    // the air between the walls, one room for everything
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(2.4);
    const vg = ctx.createGain(); vg.gain.value = 0.18;
    this.sfxBus.connect(this.verb).connect(vg).connect(this.master);
    this.noise = this.noiseBuffer();
    this.band = new Band(ctx, this.handBus, this.verb);
    this.hand = new Hand(this.band, (x, z) => this.place(x, z), this.handBus);
    this.score = new Score(ctx, this.band, this.musicBus);
    this.rain = this.loopNoise(2600, 0.0, 'highpass');
    this.wind = this.loopNoise(380, 0.0);
    const files = ['uguisu_0', 'uguisu_1', 'uguisu_2', 'uguisu_3', 'cicadas', 'insects', 'frogs', 'bonsho_0', 'bamboo'];
    await this.turn;
    await Promise.all(files.map(async (f) => { this.buf[f] = await this.load(BASE + f + '.mp3'); }));
    this.beds = {};
    for (const k of ['cicadas', 'insects', 'bamboo']) this.beds[k] = this.loopBuf(this.buf[k]);
    this.beds.frogs = this.loopBuf(this.chorus(this.buf.frogs, 26, 34), this.ambBus, false);
    // the instruments: what the first stroke needs first
    const bank = (k) => this.load(BASE + 'bank_' + k + '.mp3').then((b) => { if (b) this.band.add(k, b); }).catch(() => {});
    bank('a').then(() => this._first());
    this.load(BASE + 'loops.mp3').then((b) => { if (b) { this.water = this.loopPart(b, 'water', this.ambBus); this.breath = this.loopPart(b, 'flame', this.sfxBus, true); } }).catch(() => {});
    this.rest.then(async () => { await bank('b'); this.festivalsOpen(); });
    this.nextBird = 2; this.nextFrog = 3; this.nextOar = 6; this.nextHome = 8;
    // the stroke ends when the hand lifts
    const lift = () => { if (this.hand.open && !this.hand.byBoat) this.hand.lift(ctx.currentTime); };
    addEventListener('pointerup', lift, true); addEventListener('pointercancel', lift, true);
    this.lifecycle();
  }

  // a hidden tab goes quiet and lets the context sleep; coming back fades in. After the machine sleeps (or another
  // app takes the audio device) the context can come back 'suspended' or 'interrupted' and resume() is refused
  // without a gesture, so the next touch or key wakes it
  lifecycle() {
    const ctx = this.ctx;
    let napT = 0;
    const wake = () => {
      if (document.hidden || !this.ready) return;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (ctx.state === 'running') { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); }
    };
    const armWake = () => { addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true); };
    document.addEventListener('visibilitychange', () => {
      clearTimeout(napT);
      if (document.hidden) {
        this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
        napT = setTimeout(() => { if (document.hidden && ctx.state === 'running') ctx.suspend().catch(() => {}); }, 600);
      } else {
        if (ctx.state !== 'running' && this.ready) ctx.resume().then(() => {}, armWake);
        this.master.gain.setTargetAtTime(this.on ? 1 : 0, ctx.currentTime + 0.05, 0.35);
        if (ctx.state !== 'running') armWake();
      }
    });
    ctx.onstatechange = () => { if (ctx.state !== 'running' && !document.hidden && this.ready) armWake(); };
  }

  async load(url) {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await this.ctx.decodeAudioData(await r.arrayBuffer());
  }
  impulse(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate), sr = ctx.sampleRate;
    // walls close by, then a tail that darkens as it goes: the high end is gone in half a second, the low end in two
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lo = 0, mid = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, w = Math.random() * 2 - 1, k = (rt) => Math.pow(10, (-3 * t) / rt);
        lo += 0.045 * (w - lo); mid += 0.35 * (w - mid);
        d[i] = (1 - Math.exp(-t / 0.025)) * (lo * 4 * k(2.2) + (mid - lo) * 1.1 * k(1.5) + (w - mid) * 0.45 * k(0.7));
      }
      for (let k = 0; k < 8; k++) { const i = Math.floor((0.007 + Math.random() * 0.055) * sr), g = (Math.random() < 0.5 ? -1 : 1) * 1.1 * Math.exp(-i / sr / 0.03); for (let j = 0; j < 30; j++) d[i + j] += g * Math.sin((Math.PI * j) / 30) ** 2; }
    }
    return b;
  }
  noiseBuffer() {
    const ctx = this.ctx, n = ctx.sampleRate * 3;
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let p = 0;
    for (let i = 0; i < n; i++) { p = 0.97 * p + 0.03 * (Math.random() * 2 - 1); d[i] = p * 6 + (Math.random() * 2 - 1) * 0.15; }
    return b;
  }
  loopNoise(freq, gain, type = 'lowpass') {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(this.ambBus);
    src.start();
    return { src, f, g };
  }
  // a part of a bank that was written on a ring, with half a second to spare at either end: any lap of it is seamless
  loopPart(buffer, key, bus, filter = false) {
    const ctx = this.ctx, [at, len] = BANK.loops[key], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer; src.loop = true; src.loopStart = at + 0.5; src.loopEnd = at + len - 0.5;
    g.gain.value = 0;
    const f = filter ? ctx.createBiquadFilter() : null;
    if (f) { f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 0.6; src.connect(f).connect(g); } else src.connect(g);
    g.connect(bus);
    src.start(0, at + 0.5 + Math.random() * (len - 1));
    return { src, g, f };
  }
  // a chorus out of three seconds of frogs: single croaks from it, each its own size and place, scattered over a ring
  chorus(buffer, sec, count) {
    if (!buffer) return null;
    const sr = this.ctx.sampleRate, n = Math.floor(sec * sr), out = this.ctx.createBuffer(2, n, sr), S = buffer.getChannelData(0), L = out.getChannelData(0), R = out.getChannelData(1);
    for (let i = 0; i < count; i++) {
      const rate = 0.82 + Math.random() * 0.3, len = Math.floor((0.35 + Math.random() * 0.8) * sr), from = Math.random() * Math.max(0, S.length - len * rate - 2);
      const a = Math.random() * Math.PI / 2, v = 0.25 + 0.75 * Math.random() ** 2, l = Math.cos(a) * v, r = Math.sin(a) * v, at = Math.floor(Math.random() * n), edge = 0.08 * sr;
      for (let j = 0; j < len; j++) {
        const p = from + j * rate, k = p | 0, x = (S[k] + (S[k + 1] - S[k]) * (p - k)) * Math.min(1, j / edge, (len - j) / edge), q = (at + j) % n;
        L[q] += x * l; R[q] += x * r;
      }
    }
    return out;
  }
  loopBuf(buffer, bus = this.ambBus, seam = true) {
    if (!buffer) return null;
    // a recording has no seam of its own: its last half second is folded over its first
    const n = !seam ? 0 : Math.floor(Math.min(0.5, buffer.duration / 4) * buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c), m = d.length - n;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI / 2; d[i] = d[i] * Math.sin(a) + d[m + i] * Math.cos(a); }
    }
    const src = this.ctx.createBufferSource(); src.buffer = buffer; src.loop = true; src.loopStart = 0; src.loopEnd = buffer.duration - n / buffer.sampleRate;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(g).connect(bus);
    src.start(0, Math.random() * buffer.duration);
    return { src, g };
  }
  setOn(v) {
    this.on = v;
    localStorage.setItem('denghe.sound', v ? 'on' : 'off');
    if (this.master) this.master.gain.setTargetAtTime(v ? 1 : 0, this.ctx.currentTime, 0.2);
  }
  fade(node, v, tc = 1.5) { if (node) node.g.gain.setTargetAtTime(v, this.ctx.currentTime, tc); }

  // where the ears are: the point the camera looks at, how far out it is, which way it faces
  setListener(x, z, yaw, dist) { Object.assign(this.listener, { x, z, yaw, dist }); }

  // how loud and where a sound at (x, z) is heard
  place(x, z) {
    const L = this.listener;
    const dx = x - L.x, dz = z - L.z;
    const d = Math.hypot(dx, dz) + L.dist * 0.6;
    const gain = Math.min(1, 28 / Math.max(d, 1));
    const right = Math.cos(L.yaw) * dx - Math.sin(L.yaw) * dz;
    return { gain, pan: Math.max(-0.9, Math.min(0.9, right / (Math.abs(right) + 12))) };
  }

  // a struck material: a filtered noise transient over a few resonant partials
  hit(kind, x, z, when = 0, vel = 1) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + Math.max(0, when);
    const { gain, pan } = this.place(x, z);
    if (gain < 0.03) return;
    const out = ctx.createGain(); out.gain.value = gain * vel;
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    out.connect(p).connect(this.sfxBus);
    const P = {
      stone: { f: [820, 1390, 2310], d: 0.09, n: 2600, nq: 1.2, nd: 0.05, lv: 0.5 },
      wood: { f: [260, 520, 900], d: 0.16, n: 900, nq: 2, nd: 0.04, lv: 0.6 },
      tile: { f: [2400, 3650, 5100], d: 0.12, n: 5200, nq: 3, nd: 0.03, lv: 0.25 },
      plaster: { f: [180, 330], d: 0.2, n: 500, nq: 0.7, nd: 0.12, lv: 0.4 },
    }[kind];
    const j = 0.92 + Math.random() * 0.16;
    for (const [i, f] of P.f.entries()) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * j;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(P.lv / (i + 1), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t + P.d * (1.2 - i * 0.2));
      o.connect(g).connect(out);
      o.start(t); o.stop(t + P.d * 1.3 + 0.05);
    }
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = P.n * j; f.Q.value = P.nq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + P.nd);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 2); s.stop(t + P.nd + 0.02);
  }

  // a building going up: hear a sample of its parts as they land, never more than a few a moment
  scheduleBuild(list, x, z, t0, now) {
    if (!this.ready) return;
    const ev = [];
    for (const p of list.parts) {
      if (p.mode === 5) continue;
      const land = t0 + p.t + p.dur * (p.mode === 2 ? 0.15 : 0.9) - now;
      if (land < 0 || land > 60) continue;
      const kind = SOUND_OF[p.pool];
      if (kind) ev.push([land, kind]);
    }
    // the ridge is set: a string of firecrackers (上梁), as a town would greet it
    let ridge = -1;
    for (const p of list.parts) if (p.pool === 'ridge') ridge = Math.max(ridge, t0 + p.t + p.dur - now);
    if (ridge > 0 && ridge < 60) this.firecrackers(x, z, ridge + 0.35);
    ev.sort((a, b) => a[0] - b[0]);
    let last = -1;
    for (const [t, kind] of ev) {
      if (t - last < 0.085) continue;
      last = t;
      this.hit(kind, x, z, t, 0.7 + Math.random() * 0.3);
    }
  }
  firecrackers(x, z, when = 0) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx;
    if (!this.white) {
      const n = Math.floor(ctx.sampleRate * 0.12);
      this.white = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = this.white.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    const { gain, pan } = this.place(x, z);
    if (gain < 0.03) return;
    const out = ctx.createGain(); out.gain.value = gain * 0.55;
    const pn = ctx.createStereoPanner(); pn.pan.value = pan;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    hp.connect(out).connect(pn).connect(this.sfxBus);
    if (this.verb) out.connect(this.verb);
    // a string burns from one end: dense in the middle, thinning at both ends, a few louder bangs
    const len = 1.8 + Math.random() * 0.8;
    let t = ctx.currentTime + when;
    const end = t + len;
    while (t < end) {
      const u = 1 - Math.abs(((end - t) / len) * 2 - 1);
      const big = Math.random() < 0.07;
      const s = ctx.createBufferSource(); s.buffer = this.white;
      const bp = ctx.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 1400 + Math.random() * 2600; bp.gain.value = 6;
      const g = ctx.createGain();
      const peak = (big ? 1 : 0.35 + Math.random() * 0.4);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 0.09 : 0.025 + Math.random() * 0.025));
      s.connect(bp).connect(g).connect(hp);
      s.start(t, Math.random() * 0.02); s.stop(t + 0.12);
      t += 0.018 + (1 - u) * 0.09 * Math.random() + Math.random() * 0.035;
    }
  }
  bell(x, z) {
    if (!this.ctx || !this.buf.bonsho_0) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.buf.bonsho_0;
    const g = this.ctx.createGain(); g.gain.value = 0.5;
    s.connect(g).connect(this.ambBus);
    s.start();
  }
  // the night watchman (更夫) passing somewhere in the lanes: a bamboo clapper struck in the figure of the watch,
  // each figure opened by a small gong, three times as he walks. 一更 一慢一快, 二更 one by one, 三更 一慢两快,
  // 四更 一慢三快, 五更 一慢四快
  watchman(geng) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, L = this.listener;
    const a = Math.random() * Math.PI * 2, r = 28 + Math.random() * 26, walk = (Math.random() < 0.5 ? -1 : 1) * 0.35;
    const fig = geng === 2 ? [0] : [0, 1.0, ...Array.from({ length: Math.max(0, geng - 2) }, (_, i) => 1.32 + i * 0.32)];
    const reps = geng === 2 ? 5 : 3, step = geng === 2 ? 1.25 : fig[fig.length - 1] + 2.3;
    let t = ctx.currentTime + 0.1;
    for (let k = 0; k < reps; k++) {
      const x = L.x + Math.cos(a + walk * k) * r, z = L.z + Math.sin(a + walk * k) * r;
      const { gain, pan } = this.place(x, z);
      const out = ctx.createGain(); out.gain.value = gain * 0.7;
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      out.connect(p).connect(this.sfxBus);
      out.connect(this.verb);
      if (k === 0 || geng !== 2) this.gong(t, out);
      for (const o of fig) this.clapper(t + o + 0.05, out);
      t += step;
    }
  }
  clapper(t, out) {
    const ctx = this.ctx, j = 0.97 + Math.random() * 0.06;
    for (const [i, f] of [1150, 2870, 4060].entries()) {
      const o = ctx.createOscillator(); o.frequency.value = f * j;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5 / (i + 1), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.13 - i * 0.03);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.16);
    }
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2300 * j; f.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(1.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + 0.04);
  }
  gong(t, out) {
    const ctx = this.ctx;
    // a hand gong: inharmonic partials that sag in pitch just after the strike
    for (const [i, f] of [212, 309, 431, 577].entries()) {
      const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f * 1.05, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.3);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.32 / (1 + i * 0.8), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.9 - i * 0.3);
      o.connect(g).connect(out); o.start(t); o.stop(t + 2);
    }
  }

  // the player's boat: the 橹 creaks on its pin as the blade bites (stick-slip on wood, a squeak rising in pitch
  // through the stroke) over a swish of water; a hull knock on stone or another boat
  scull(effort = 1, side = 1, to = null) {
    if (!this.ctx || !this.on || !this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.01, j = 0.93 + Math.random() * 0.14;
    const out = ctx.createGain(); out.gain.value = 0.22 + 0.18 * Math.min(effort, 1.5);
    const p = ctx.createStereoPanner(); p.pan.value = 0.25 * side;
    out.connect(p).connect(to ?? this.sfxBus);
    const len = 0.26 + Math.random() * 0.1;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(330 * j, t);
    o.frequency.linearRampToValueAtTime(520 * j, t + len);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300 * j; bp.Q.value = 5;
    const slip = ctx.createGain(); slip.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 38 + Math.random() * 22;
    const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg).connect(slip.gain);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.45, t + 0.05);
    env.gain.setValueAtTime(0.45, t + len * 0.7);
    env.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(bp).connect(slip).connect(env).connect(out);
    o.start(t); o.stop(t + len + 0.02); lfo.start(t); lfo.stop(t + len + 0.02);
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(500, t + 0.05);
    f.frequency.linearRampToValueAtTime(1400, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t + 0.04);
    g.gain.linearRampToValueAtTime(0.5, t + 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 2); s.stop(t + 0.62);
  }
  knock(strength = 1) {
    if (!this.ctx || !this.on || !this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.005, k = Math.min(strength, 2);
    const out = ctx.createGain(); out.gain.value = 0.25 + 0.3 * k;
    out.connect(this.sfxBus); out.connect(this.verb);
    for (const [i, f] of [92, 180, 410].entries()) {
      const o = ctx.createOscillator(); o.frequency.value = f * (0.95 + Math.random() * 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.7 / (i + 1), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.22 - i * 0.05);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.25);
    }
  }

  // a burst of shaped noise: the building block of splashes, whooshes, rope and crowds
  burst(t, out, { f = 1000, q = 1, type = 'bandpass', a = 0.005, d = 0.2, lv = 1, f1 = null }) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = type; bp.Q.value = q;
    bp.frequency.setValueAtTime(f, t);
    if (f1) bp.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lv, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
    s.connect(bp).connect(g).connect(out);
    s.start(t, Math.random() * 2); s.stop(t + a + d + 0.02);
  }
  bus(gain, pan = 0, verb = 0) {
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = gain;
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    out.connect(p).connect(this.sfxBus);
    if (verb) { const v = ctx.createGain(); v.gain.value = verb; out.connect(v).connect(this.verb); }
    return out;
  }

  // the cast net, from the player's boat: thrown, its ring of leads hitting the water, hauled in dripping, and the
  // catch flapping in the hull
  net(e) {
    if (!this.ctx || !this.on || !this.ready) return;
    const t = this.ctx.currentTime + 0.01;
    if (e.state === 'flight') this.burst(t, this.bus(0.5, 0.2), { f: 400, f1: 1800, q: 0.8, a: 0.12, d: 0.45, lv: 0.7 });
    else if (e.state === 'sink') {
      const out = this.bus(0.6, 0.3, 0.3);
      for (let i = 0; i < 9; i++) this.burst(t + i * 0.022 + Math.random() * 0.02, out, { f: 900 + Math.random() * 1600, q: 1.4, a: 0.003, d: 0.12 + Math.random() * 0.1, lv: 0.6 });
      this.burst(t + 0.05, out, { f: 2600, type: 'highpass', q: 0.5, a: 0.02, d: 0.5, lv: 0.25 });
    } else if (e.state === 'haul') {
      const out = this.bus(0.35, 0.1);
      for (let i = 0; i < 6; i++) this.burst(t + i * 0.28, out, { f: 1600, f1: 900, q: 2.5, a: 0.06, d: 0.18, lv: 0.5 });
      for (let i = 0; i < 10; i++) this.plipAt(t + 0.3 + Math.random() * 1.8, out, 0.25);
    } else if (e.state === 'result' && e.fish > 0) {
      const out = this.bus(0.5, 0.15);
      const n = Math.min(4 + e.fish * 2, 14);
      for (let i = 0; i < n; i++) this.burst(t + 0.2 + i * (0.09 + Math.random() * 0.12), out, { f: 380 + Math.random() * 300, q: 1.2, type: 'lowpass', a: 0.004, d: 0.07, lv: 0.9 });
    }
  }
  plipAt(t, out, lv = 0.4) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const f0 = 900 + Math.random() * 700;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 2.2, t + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.08);
  }
  plip(x, z) {
    if (!this.ctx || !this.on || !this.ready) return;
    const { gain, pan } = this.place(x, z);
    if (gain < 0.05) return;
    this.plipAt(this.ctx.currentTime + 0.01, this.bus(gain * 0.5, pan, 0.2));
  }

  // a big festival gong (大锣) and a cymbal crash (钹)
  luo(t, out, lv = 1) {
    const ctx = this.ctx;
    for (const [i, f] of [118, 171, 236, 333, 452].entries()) {
      const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv * 0.4 / (1 + i * 0.6), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 3.2 - i * 0.4);
      o.connect(g).connect(out); o.start(t); o.stop(t + 3.3);
    }
    this.burst(t, out, { f: 1400, q: 0.8, a: 0.004, d: 0.08, lv: lv * 0.6 });
  }
  cymbal(t, out, lv = 1) {
    this.burst(t, out, { f: 5200, type: 'highpass', q: 0.4, a: 0.003, d: 1.8, lv: lv * 0.8 });
    this.burst(t, out, { f: 3200, q: 2, a: 0.003, d: 0.9, lv: lv * 0.4 });
  }
  // the passing cargo boat: the boatman's small gong (小锣, its pitch rising as it rings) as it comes in to moor and
  // once more as it casts off; a sale is strings of copper cash counted out and a bale set down on the boards
  trader(e) {
    if (!this.ctx || !this.on || !this.ready) return;
    const t = this.ctx.currentTime + 0.02, x = e.x ?? e.trader?.x ?? this.listener.x, z = e.z ?? e.trader?.z ?? this.listener.z;
    const { gain, pan } = this.place(x, z);
    const out = this.bus(Math.max(0.25, gain) * 0.8, pan, 0.3);
    if (e.phase === 'arrive') { this.xiaoluo(t, out, 0.7); this.xiaoluo(t + 0.55, out, 0.55); this.xiaoluo(t + 0.85, out, 0.6); }
    else if (e.phase === 'leave') this.xiaoluo(t, out, 0.35);
    else if (e.phase === 'buy') {
      for (let i = 0; i < 7; i++) this.clink(t + i * 0.07 + Math.random() * 0.05, out, 0.5 + Math.random() * 0.4);
      this.hit('wood', x, z, 0.55, 0.8);
    }
  }
  xiaoluo(t, out, lv = 1) {
    const ctx = this.ctx;
    for (const [i, f] of [610, 1010, 1530].entries()) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.09, t + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv * 0.3 / (1 + i), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.1 - i * 0.25);
      o.connect(g).connect(out); o.start(t); o.stop(t + 1.2);
    }
    this.burst(t, out, { f: 2600, q: 1.2, a: 0.002, d: 0.05, lv: lv * 0.5 });
  }
  clink(t, out, lv = 1) {
    const ctx = this.ctx, j = 0.9 + Math.random() * 0.2;
    for (const [i, f] of [3150, 4870, 6620].entries()) {
      const o = ctx.createOscillator(); o.frequency.value = f * j;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv * 0.08 / (i + 1), t + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 0.12 - i * 0.02);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.15);
    }
  }
  pengling(t, out) {
    const ctx = this.ctx;
    for (const [i, f] of [2620, 4170, 6230].entries()) {
      const o = ctx.createOscillator(); o.frequency.value = f * (0.98 + Math.random() * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 / (i + 1), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 1.4 - i * 0.3);
      o.connect(g).connect(out); o.start(t); o.stop(t + 1.5);
    }
  }
  boom(x, y, z, size = 1) {
    if (!this.ctx || !this.on || !this.ready) return;
    const L = this.listener;
    const d = Math.hypot(x - L.x, y, z - L.z) + L.dist * 0.5;
    const t = this.ctx.currentTime + d / 343;
    const { pan } = this.place(x, z);
    const out = this.bus(Math.min(1, 60 / d) * (0.5 + 0.3 * size), pan, 0.5);
    this.burst(t, out, { f: 180, type: 'lowpass', q: 0.7, a: 0.004, d: 0.9, lv: 1 });
    this.burst(t, out, { f: 900, q: 0.6, a: 0.002, d: 0.25, lv: 0.5 });
    for (let i = 0; i < 12; i++) this.burst(t + 0.35 + Math.random() * 1.2, out, { f: 3000 + Math.random() * 3000, q: 3, a: 0.002, d: 0.03, lv: 0.18 });
  }
  // a crowd murmur: a few bands of noise breathing at speech rates
  crowd(level, tc = 1.5) {
    if (!this.ctx || !this.ready) return;
    if (!this.crowdV) {
      const ctx = this.ctx;
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.ambBus);
      for (const f of [320, 520, 780, 1150, 1700]) {
        const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.8;
        const am = ctx.createGain(); am.gain.value = 0.5;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 2.5 + Math.random() * 3;
        const lg = ctx.createGain(); lg.gain.value = 0.4;
        lfo.connect(lg).connect(am.gain);
        s.connect(bp).connect(am).connect(g);
        s.start(0, Math.random() * 2); lfo.start();
      }
      this.crowdV = g;
    }
    this.crowdV.gain.setTargetAtTime(level, this.ctx.currentTime, tc);
  }

  // festival set pieces: the score ducks, the piece plays from the set piece's start, and its beats get their sfx
  festival(e) {
    if (!this.ctx || !this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.02;
    if (e.phase === 'start') {
      this.inFestival = true;
      this.musicBus.gain.setTargetAtTime(0, t, 0.7);
      this.score.hold(t, 1e6);
      // decoded now rather than kept decoded (28 MB each); it comes in where it would have been
      this.festOn = e.id;
      this.open('fest_' + e.id).then((b) => {
        if (!b || this.festOn !== e.id) return;
        const s = ctx.createBufferSource(), g = ctx.createGain(), late = Math.max(0, ctx.currentTime + 0.01 - t);
        s.buffer = b; g.gain.value = 0.55;
        s.connect(g).connect(this.master);
        s.start(t + late, late);
        this.festSrc = { s, g };
      });
      if (e.id === 'duanwu') this.crowd(0.35);
      if (e.id === 'chuxi') this.crowd(0.2);
      return;
    }
    if (e.phase === 'end') {
      this.inFestival = false; this.festOn = null;
      this.musicBus.gain.setTargetAtTime(MUSIC, t + 1, 0.8);
      this.score.from = t + 5;
      if (this.festSrc) { this.festSrc.g.gain.setTargetAtTime(0, t, 0.8); this.festSrc.s.stop(t + 4); this.festSrc = null; }
      this.crowd(0, 2);
      return;
    }
    if (!this.on) return;
    const d = e.data || {}, out = this.bus(0.7, 0, 0.35);
    const k = `${e.id}:${e.name}`;
    if (k === 'yuanxiao:light') { for (let i = 0; i < 5; i++) this.pengling(t + i * 1.9 + Math.random() * 0.4, out); }
    else if (k === 'yuanxiao:crowd') this.crowd(0.25);
    else if (k === 'yuanxiao:tiandeng') {
      // the climax: a cymbal roll swelling into it and the piece lifted
      for (let i = 0; i < 16; i++) this.burst(t + i * 0.16, out, { f: 6000, type: 'highpass', q: 0.4, a: 0.01, d: 0.3, lv: 0.05 + i * 0.03 });
      this.cymbal(t + 2.6, out, 0.8);
      if (this.festSrc) this.festSrc.g.gain.setTargetAtTime(0.78, t + 1.5, 1.2);
    }
    else if (k === 'yuanxiao:riverlamps') { this.crowd(0.08, 3); if (this.festSrc) this.festSrc.g.gain.setTargetAtTime(0.5, t, 2.5); }
    else if (k === 'duanwu:sprint') { this.crowd(0.5, 1); if (this.festSrc) this.festSrc.g.gain.setTargetAtTime(0.72, t, 1); }
    else if (k === 'duanwu:gong') { for (let i = 0; i < 3; i++) this.luo(t + i * 0.7, out, 0.9); }
    else if (k === 'duanwu:bridge') { this.crowd(0.6, 0.3); setTimeout(() => this.crowd(0.35, 1.5), 2500); }
    else if (k === 'duanwu:finish') { this.luo(t, out, 1.2); this.cymbal(t, out, 1); this.cymbal(t + 0.35, out, 0.7); this.crowd(0.7, 0.2); setTimeout(() => this.crowd(0.3, 2), 3500); }
    else if (k === 'zhongqiu:moonrise') { if (this.festSrc) this.festSrc.g.gain.setTargetAtTime(0.66, t, 2.5); }
    else if (k === 'zhongqiu:walk') this.crowd(0.08, 3);
    else if (k === 'zhongqiu:offering') { for (let i = 0; i < 3; i++) this.pengling(t + 0.4 + i * 2.6, out); }
    else if (k === 'zhongqiu:viewing') this.crowd(0.14, 2);
    else if (k === 'zhongqiu:chanjuan') { this.crowd(0.04, 3); if (this.festSrc) this.festSrc.g.gain.setTargetAtTime(0.74, t, 2); }
    else if (k === 'chuxi:shousui') this.crowd(0.14, 2);
    else if (k === 'chuxi:baozhu') this.crowd(0.32, 1);
    else if (k === 'chuxi:crackers' && d.x != null) this.firecrackers(d.x, d.z);
    else if (k === 'chuxi:bell') {
      // the town holds its breath under the midnight bell; the fireworks four seconds on lift everything back
      this.crowd(0.03, 0.6);
      if (this.festSrc) this.festSrc.g.gain.setTargetAtTime(0.25, t, 0.5);
      this.bell();
    }
    else if (k === 'chuxi:fireworks') { this.crowd(0.55, 0.4); if (this.festSrc) this.festSrc.g.gain.setTargetAtTime(0.76, t, 0.8); }
    else if (k === 'chuxi:newyear') { this.cymbal(t, out, 0.9); this.crowd(0.6, 0.3); setTimeout(() => this.crowd(0.3, 2.5), 3000); }
    else if (k === 'chuxi:firework' && d.x != null) this.boom(d.x, d.y ?? 40, d.z, d.size ?? 1);
  }


  // ---------------------------------------------------------------- the light
  // a lamp catches: the wick takes at once, whatever the note does
  lamp(e) {
    if (!this.ready || !this.on || !this.band.has('zheng')) return;
    const now = this.ctx.currentTime;
    // the finale has its own music: the lamps only take
    if (this.fin) { if (now - (this.lastWick ?? 0) > 0.07) { this.lastWick = now; this.wick(e, now, 0.5); } return; }
    if (e.by === 'chain') { this.wick(e, now, 0.35); this.hand.chain(e, now); return; }
    this.lastCatch = now;
    this.score.hold(now, Math.max(4.5, this.song ? this.song.end - now + 1.5 : 0));
    this.hand.byBoat = e.by === 'boat';
    this.hand.lamp(e, now, this.songAt(now));
    this.wick(e, now, 1);
    this.want('tune_' + this.hand.q);
    if (this.song) { this.song.g.gain.cancelScheduledValues(now); this.song.g.gain.setTargetAtTime(0.62, now, 0.08); this.song.g.gain.setTargetAtTime(1, now + 0.7, 0.4); }
  }
  // the hand wakes a lamp somebody else will open: the wick alone
  ember(e) { if (this.ready && this.on && this.band.has('zheng') && !this.fin) this.wick(e, this.ctx.currentTime, 0.45); }
  // a gust up the creek: a low rush that swells as it comes and thins out over the roofs, the shutters knocking after it
  gale(e) {
    if (!this.ready || !this.on || this.fin) return;
    const t = this.ctx.currentTime, { gain, pan } = this.place(e.x, e.z), out = this.bus(0.35 + 0.4 * gain, pan * 0.6, 0.35), w = e.warn ?? 1.5;
    this.burst(t, out, { f: 240, f1: 620, q: 0.5, a: w + 0.6, d: 2.4, lv: 0.55 });
    this.burst(t + w * 0.6, out, { f: 900, f1: 2100, q: 0.9, a: w * 0.7, d: 1.6, lv: 0.12 });
    this.hit('wood', e.x, e.z, w + 0.9, 0.16); this.hit('wood', e.x, e.z, w + 1.25, 0.1);
  }
  // the play is struck up: the big gong three times, quicker each time
  strikeUp(x, z) {
    if (!this.ready || !this.on || this.fin) return;
    const t = this.ctx.currentTime, { gain, pan } = this.place(x, z), out = this.bus(0.35 + 0.4 * gain, pan, 0.4);
    [0.5, 1.5, 2.2].forEach((d, i) => this.luo(t + d, out, 0.55 + i * 0.12)); this.cymbal(t + 2.2, out, 0.35);
  }
  // the touch of it: a wick, a paper drum filling with a breath of flame, a spark or two; at speed only the flick
  wick(e, now, k) {
    const at = this.place(e.x, e.z), quick = k === 1 && this.hand.n > 1 && this.hand.P < 0.2;
    this.band.play('ignite', Math.floor(Math.random() * 5), now, quick ? 0.8 : 0.5, { pan: at.pan, gain: (quick ? 0.10 : 0.20) * k * (0.5 + 0.5 * at.gain), wet: 0.25, tune: false, rate: 0.85 + Math.random() * 0.35 });
  }
  // every lamp of a house burns: bronze, then the house itself, a latch, a bowl set down
  site(e) {
    if (!this.ready || !this.on || this.fin) return;
    const now = this.ctx.currentTime, r = e.rec ?? e.site;
    if (!r || now - (this.lastCatch ?? -99) > 20) return;
    this.hand.house(r, now);
    if ((e.site?.kind ?? r.type) !== 'house') return;
    const t = 1.6 + Math.random() * 1.6;
    this.hit('wood', r.x, r.z, t, 0.22); this.hit('wood', r.x, r.z, t + 0.13, 0.14);
    const { gain, pan } = this.place(r.x, r.z), out = this.bus(gain * 0.22, pan, 0.5);
    for (let i = 0; i < 3; i++) this.clink(now + t + 1.4 + i * (0.25 + Math.random() * 0.3), out, 0.5);
  }
  // a press on a lamp the light cannot reach: the note it would have been, under the palm, and a wick that only smokes
  far(e) {
    if (!this.ready || !this.on || !this.band.has('damp')) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastFar ?? -9) < 0.18) return;
    this.lastFar = now;
    const at = this.place(e.x, e.z), T = TUNES[QUARTER_OF[e.site?.id] ?? this.hand.q], n = T.lines.bone.find((k) => k.at >= this.hand.pos) ?? T.lines.bone[0];
    let m = n.midi; while (m > 70) m -= 12;
    this.band.play('damp', m, now, 0.5, { pan: at.pan, gain: 1.5 * (0.6 + 0.4 * at.gain), wet: 0.2, dull: 5200 });
  }
  setLit(share) {
    this.share = share;
    // whose instruments the town has. Without the flame to ask, as many as the share allows
    const F = this.flame, own = (q) => Object.keys(QUARTER_OF).filter((id) => QUARTER_OF[id] === q);
    this.lit = F ? ORDER.filter((q) => own(q).every((id) => !F.sites.has(id) || F.isLit(id))) : [...new Set([...(this.lit ?? []), ...ORDER.slice(0, Math.floor(share * 6))])];
    if (this.score) { this.score.lit = this.lit; this.score.share = share; }
    if (share > 0.8) this.want('finale');
  }

  // a festival's track is fetched once the town can hold it, not by everyone who opens the page (1.4 MB each)
  async festivalsOpen() { if (this.ready) for (const id of this.festivals?.() ?? []) await this.want('fest_' + id); }

  // the pieces the band plays through, fetched when they come near and decoded when they are played
  want(name) {
    return (this.songs[name] ??= fetch(BASE + name + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => { this.songs[name] = null; return null; }));
  }
  async open(name) {
    const raw = await this.want(name);
    // decoding takes the bytes away; the next time they come from the browser's cache
    this.songs[name] = null;
    return raw && this.ctx.decodeAudioData(raw);
  }
  playSong(name, buffer, t, from = 0, gain = 0.74) {
    const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), out = ctx.createGain();
    s.buffer = buffer; out.gain.value = gain;
    s.connect(g).connect(out).connect(this.master);
    s.start(t, from);
    const song = { name, s, g, out, buffer, t0: t - from, end: t - from + buffer.duration, m: SONG[name] };
    s.onended = () => { if (this.song === song) this.song = null; };
    return (this.song = song);
  }
  // where the tune under way is, in semiquavers of its eight bars, or null
  songAt(now) {
    const S = this.song;
    if (!S?.m?.beat) return null;
    const u = ((now - S.t0 - S.m.start) / S.m.beat) * 4;
    return u >= -1 && u < 58 ? Math.max(0, u) : null;
  }
  stopSong(now, sec = 0.5) {
    const S = this.song;
    if (!S) return;
    this.song = null;
    S.out.gain.setTargetAtTime(0, now, sec / 3); S.s.stop(now + sec * 2);
  }
  // a quarter is lit: once the hand's phrase has closed, its tune, by everyone
  async quarter(e) {
    if (!this.ready || !this.on || this.inFestival || this.fin) return;
    const id = e.quarter?.id ?? e.id, name = 'tune_' + id;
    // a town read back from a save is lit already; nobody struck up
    if (!SONG[name] || this.ctx.currentTime - (this.lastCatch ?? -99) > 12) return;
    this.score.hold(this.ctx.currentTime, 20);
    const asked = this.ctx.currentTime, b = await this.open(name);
    if (!b || this.fin) return;
    const now = this.ctx.currentTime, t = Math.max(now + 0.05, asked + Math.max(0.7, Math.min(1.7, this.hand.end - asked)));
    this.stopSong(now);
    this.playSong(name, b, t);
    this.score.hold(now, t - now + b.duration + 1.5);
  }
  // 灯河. The music leads: FINALE (bank.js) says at which second of it each thing happens, and finaleAt() where it is.
  //   'dark'  every lamp goes out: the town falls quiet, water only
  //   'light' the player lights the one lamp: the piece begins, and runs to its end by itself
  //   'top'   the light has reached the top of the pagoda: if the music is not there yet, or has passed, it goes there
  //   'end'   back to the town
  async finale(phase) {
    const P = { dark: 'dark', out: 'dark', ready: 'dark', start: 'light', light: 'light', lit: 'light', run: 'light', top: 'top', pagoda: 'top', end: 'end', done: 'end', scroll: 'end' }[phase];
    if (!P || !this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (P === 'dark') {
      this.fin = 'dark'; this.stopSong(now, 1.5); this.score.hold(now, 1e6, 0.8);
      this.finBuf = this.open('finale'); // decoded now, so that the lamp is answered at once
      if (this.on) this.band.play('bell', 50, now + 0.6, 0.4, { gain: 0.7, wet: 0.6 });
    } else if (P === 'light' && this.fin !== 'light') {
      this.fin = 'light'; this.score.hold(now, 1e6, 0.2);
      const b = await (this.finBuf ?? this.open('finale'));
      this.finBuf = null;
      if (b && this.fin === 'light') this.playSong('finale', b, ctx.currentTime + 0.02, 0, 0.8);
    } else if (P === 'top' && this.song?.name === 'finale') {
      const S = this.song, at = now - S.t0, top = S.m.top;
      if (Math.abs(at - top) > 0.6) { this.song = null; S.out.gain.setTargetAtTime(0, now, 0.12); S.s.stop(now + 1); this.playSong('finale', S.buffer, now + 0.01, top - 0.015, 0.8); }
    } else if (P === 'end') {
      const left = this.song ? Math.max(0, this.song.end - now) : 0;
      this.fin = null; this.score.hold(now, Math.min(left, 12) + 4);
    }
  }
  finaleAt() { return this.song?.name === 'finale' ? this.ctx.currentTime - this.song.t0 : null; }

  // the flame's own breath while it is carried: close and low when it is still, rushing as the hand sweeps
  flameBreath(dt, now) {
    const H = this.flame?.hand, B = this.breath;
    if (!B) return;
    let k = 0;
    if (H?.on) {
      const v = Math.min(3, Math.hypot(H.x - (this.fx ?? H.x), H.y - (this.fy ?? H.y)) / Math.max(1, innerWidth) / Math.max(dt, 0.004));
      this.fx = H.x; this.fy = H.y;
      this.fv = (this.fv ?? 0) + (v - (this.fv ?? 0)) * (1 - Math.exp(-dt * (v > (this.fv ?? 0) ? 18 : 6)));
      k = (H.down ? 0.10 : 0.035) + Math.min(0.24, this.fv * 0.15);
      B.f.frequency.setTargetAtTime(420 + 1500 * Math.min(1, this.fv * 0.7), now, 0.05);
      B.src.playbackRate.setTargetAtTime(1 + Math.min(0.5, this.fv * 0.3), now, 0.08);
      if (H.down && Math.random() < dt * (1.2 + this.fv * 3)) this.burst(now, this.bus(0.10, Math.max(-0.7, Math.min(0.7, (H.x / innerWidth) * 1.2 - 0.6))), { f: 2200 + Math.random() * 3000, q: 1.5, a: 0.001, d: 0.012, lv: 0.5 + Math.random() });
    }
    B.g.gain.setTargetAtTime(this.on ? k : 0, now, 0.06);
  }

  click() {
    if (!this.ctx || !this.on) return;
    this.hit('wood', this.listener.x, this.listener.z, 0, 0.4);
  }

  // the few sounds of a town nobody is in: a frog across the water, a boat somewhere on its way; and, as the houses
  // fill, the sounds of people in them
  alone(dt, now, night, rain, snow, warm, lit) {
    this.nextFrog -= dt;
    if (this.nextFrog < 0) {
      this.nextFrog = 5 + Math.random() * 10;
      if (night > 0.4 && warm > 0.3 && snow < 0.2 && this.buf.frogs && lit < 0.5) {
        const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), len = 0.5 + Math.random() * 0.8;
        s.buffer = this.buf.frogs; s.playbackRate.value = 0.8 + Math.random() * 0.15;
        f.type = 'lowpass'; f.frequency.value = 1900;
        const at = now + 0.03;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.16, at + 0.06); g.gain.setValueAtTime(0.16, at + len - 0.15); g.gain.linearRampToValueAtTime(0, at + len);
        p.pan.value = -0.7 + Math.random() * 0.3;
        s.connect(f).connect(g).connect(p).connect(this.ambBus); g.connect(this.verb);
        s.start(at, Math.random() * Math.max(0.1, s.buffer.duration - 1.6), len * 1.2);
      }
    }
    this.nextOar -= dt;
    if (this.nextOar < 0) {
      // one boat, a few strokes at a time, going by from one side to the other
      this.oar = ((this.oar ?? Math.floor(Math.random() * 12)) + 1) % 12;
      this.nextOar = this.oar % 6 === 5 ? 9 + Math.random() * 9 : 2.1 + Math.random() * 0.5;
      if (!this.farBus) {
        const ctx = this.ctx, f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = 1100; g.gain.value = 0.26;
        f.connect(g).connect(p).connect(this.ambBus); g.connect(this.verb); this.farBus = f; this.farPan = p;
      }
      this.farPan.pan.setTargetAtTime(-0.8 + (this.oar / 11) * 1.6, now, 0.6);
      if (!this.inBoat && rain < 0.5) this.scull(0.5 + Math.random() * 0.3, 0, this.farBus);
    }
    this.nextHome -= dt;
    if (this.nextHome < 0) {
      this.nextHome = 5 + Math.random() * 12 / (0.3 + lit);
      if (lit > 0.08 && !this.hand.busy(now) && !this.fin && !this.inFestival) {
        const L = this.listener, a = Math.random() * 6.28, r = 12 + Math.random() * 30, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r, { gain, pan } = this.place(x, z), out = this.bus(gain * 0.2, pan, 0.6), t = now + 0.05, k = Math.random();
        if (k < 0.45) for (let i = 0, n = 2 + (Math.random() * 4 | 0); i < n; i++) this.clink(t + i * (0.18 + Math.random() * 0.3), out, 0.6);
        else if (k < 0.75) { this.hit('wood', x, z, 0.05, 0.25); this.hit('wood', x, z, 0.21, 0.17); }
        else for (let i = 0; i < 4; i++) this.burst(t + i * 0.42, out, { f: 1500 + 500 * (i % 2), q: 0.9, a: 0.09, d: 0.2, lv: 0.3 }); // a broom on stone
      }
    }
    // voices behind the paper windows, early in the night
    const quietHour = this.hours > 23 || this.hours < 5;
    if (!this.inFestival && Math.abs(lit - (this.crowdAt ?? 0)) > 0.04) { this.crowdAt = lit; this.crowd(quietHour ? 0.006 * lit : 0.026 * lit, 4); }
  }

  // per frame: the mood decides the music and the beds
  update(dt, env, season) {
    if (!this.ready) return;
    const night = env.night ?? 0, rain = env.w?.rain ?? 0, snow = env.w?.snow ?? 0;
    this.hours = env.hours ?? 12;
    const near = Math.max(0, Math.min(1, (120 - this.listener.dist) / 90));
    const day = 1 - night;
    const sp = season.x, su = season.y, au = season.z, wi = season.w;
    const now = this.ctx.currentTime, lit = Math.min(1, this.share * 1.6); // how far the town has come back to life
    Object.assign(this.score, { night, rain });
    this.hand.tick(now);
    if (this.on && !this.inFestival) this.score.tick(now);
    this.flameBreath(dt, now);
    // the water and the crickets make room for whoever plays
    this.ambBus.gain.setTargetAtTime(0.8 * (this.fin ? 0.3 : this.song ? 0.45 : this.hand.busy(now) ? 0.5 : this.score.playing ? 0.6 : 1), now, this.hand.open ? 0.35 : 0.9);
    // in the boat the water is right under you: louder and closer
    this.fade(this.water, this.inBoat ? 1.1 : 0.26 + near * 0.3, 1);
    this.rain.g.gain.setTargetAtTime(rain * 0.22, this.ctx.currentTime, 1);
    this.wind.g.gain.setTargetAtTime(0.007 + 0.007 * Math.max(0, Math.sin(now * 0.21) + Math.sin(now * 0.34 + 1)) + snow * 0.10 + wi * 0.03, this.ctx.currentTime, 2);
    this.fade(this.beds.cicadas, su * day * (1 - rain) * 0.35 * (0.4 + near * 0.6));
    // a chorus needs company: in a dark town one frog, far off, and insects barely there
    this.fade(this.beds.frogs, (sp + su) * night * (1 - snow) * 0.34 * lit);
    this.fade(this.beds.insects, (su + au) * night * (0.10 + 0.25 * lit));
    if (this.on) this.alone(dt, now, night, rain, snow, sp + su, lit);
    this.fade(this.beds.bamboo, 0.06 * day * (1 - rain) + rain * 0.12);
    // night: the temple bell as night falls (once a pagoda stands) and every few minutes after; the watchman's
    // rounds, in the figure of the watch the hour falls in
    const h = env.hours ?? 12;
    if (night > 0.5 && !this.wasNight) { this.nextWatch = 14; if (this.hasPagoda?.()) this.nextBell = 3; }
    this.wasNight = night > 0.5;
    if (night > 0.7 && rain < 0.6 && this.share > 0.12 && !this.fin && !this.song) {
      this.nextWatch = (this.nextWatch ?? 14) - dt;
      if (this.nextWatch < 0 && !this.score.playing) {
        this.nextWatch = 80 + Math.random() * 40;
        const geng = h >= 19 && h < 21 ? 1 : h >= 21 && h < 23 ? 2 : h >= 23 || h < 1 ? 3 : h < 3 ? 4 : h < 5 ? 5 : 0;
        if (geng) this.watchman(geng);
      }
      this.nextBell = (this.nextBell ?? 240) - dt;
      if (this.nextBell < 0) { this.nextBell = 240 + Math.random() * 120; if (this.hasPagoda?.()) this.bell(); }
    }
    // birds: a call now and then on spring and summer days
    this.nextBird -= dt;
    if (this.nextBird < 0) {
      this.nextBird = 4 + Math.random() * 9;
      if (day > 0.5 && rain < 0.3 && (sp + su * 0.6) > 0.3) {
        const b = this.buf['uguisu_' + Math.floor(Math.random() * 4)];
        if (b) {
          const s = this.ctx.createBufferSource(); s.buffer = b;
          const g = this.ctx.createGain(); g.gain.value = (0.12 + Math.random() * 0.15) * (0.5 + near * 0.5);
          const p = this.ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8;
          s.playbackRate.value = 0.94 + Math.random() * 0.12;
          s.connect(g).connect(p).connect(this.ambBus);
          s.start();
        }
      }
    }
  }
}
