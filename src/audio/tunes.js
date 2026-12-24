// The music of the town, written out. Six tunes, one per quarter, over one plan of harmony, so that any of them can
// sound together: every strong beat of every tune is a note of its bar's chord. D 宫 (1 = D), 2/4, eight bars.
//
// Each tune is written three times, the way Jiangnan players know a tune: its bones (骨干音), the tune in quavers, and
// in semiquavers with the passing notes filled in (加花). A slow hand plays the bones, a quick one the flowers, and a
// stroke of thirty lamps still comes out as the same tune, two bars of it, rather than as a scale.
//
// Notation: 1 2 3 5 6 are the notes of the scale (4 and 7 only where the tune turns to G), a comma an octave down, an
// apostrophe an octave up, ":n" a length in semiquavers, "-" a rest, "|" a bar line of eight semiquavers.
import { QUARTERS } from '../game/quarters.js';

export const BAR = 8;
export const PLAN = ['1', '6', '2', '5', '1', '6', '5', '1'];
// where the tunes turn away before coming home: to G and back (欺调, the fourth borrowed for the third)
export const PLAN_B = ['4', '4', '1', '1', '2', '6', '2', '5'];

// roots and the notes that ring with them, as semitones from D
export const CHORD = {
  1: { root: 0, tones: [0, 7, 12, 16, 19] },
  6: { root: -3, tones: [-3, 4, 9, 12, 16] },
  2: { root: 2, tones: [2, 9, 14, 21, 26] },
  5: { root: -5, tones: [-5, 2, 7, 14, 19] },
  4: { root: 5, tones: [5, 12, 17, 21, 24] },
};

// which building belongs to which tune; a house the player adds takes the tune the light came with
export const QUARTER_OF = Object.fromEntries(QUARTERS.flatMap((q) => q.sites.map((id) => [id, q.id])));

// base: the midi note of "1"; voice: what the player's lamps sound like there; band: who carries the tune in the band
export const TUNES = {
  // 渡口: the theme. A rise, a fall to the water, and a cadence that closes like a door
  landing: {
    base: 74, voice: 'zheng', band: 'zheng',
    bone: "5,:4 1:3 2:1 | 3:4 2:2 1:2 | 6,:3 1:1 2:4 | 5,:8 | 3:3 5:1 3:2 2:2 | 1:4 6,:2 1:2 | 2:3 3:1 5,:2 6,:2 | 1:8",
    mid: "5, 6, 1 2 | 3 5 2 1 | 6, 1 2 3 | 5, 6, 5, 3, | 3 5 3 2 | 1 2 6, 1 | 2 3 5, 6, | 1 5, 1 2",
    flower: "5, 3, 5, 6, 1 6, 1 2 | 3 5 3 2 3 5 2 1 | 6, 5, 6, 1 2 1 2 3 | 5 3 2 3 5, 6, 5, 3, | 3 5 6 5 3 5 3 2 | 1 2 3 2 1 6, 5, 6, | 2 1 2 3 5, 3, 5, 6, | 1 2 1 6, 5, 6, 1 -",
  },
  // 戏台里: off the beat, a clown's entrance
  stage: {
    base: 62, voice: 'pipa', band: 'pipa',
    bone: "5:1 6:1 5:2 3:4 | 6,:2 1:4 6,:2 | 2:1 3:1 2:2 6,:4 | 5,:2 6,:2 5,:4 | 1:2 3:4 5:2 | 6:1 5:1 6:2 3:4 | 2:2 5:2 2:2 3:2 | 1:2 5,:2 1:4",
    mid: "5 6 5 3 | 6, 1 1 6, | 2 3 6, 1 | 5, 6, 5, 2 | 1 3 3 5 | 6 5 3 5 | 2 5 2 3 | 1 5, 1 2",
    flower: "5 5 6 5 3 3 5 3 | 6, 6, 1 6, 1 1 2 1 | 2 2 3 2 6, 6, 1 6, | 5, 5, 6, 1 5, 5, 3, 5, | 1 1 2 3 3 2 3 5 | 6 6 5 6 3 3 2 3 | 2 3 5 3 2 2 3 2 | 1 1 5, 6, 1 1 1 -",
  },
  // 东廊: long notes over the eaves, moving where the others rest
  gallery: {
    base: 74, voice: 'yangqin', band: 'dizi',
    bone: "3:6 5:2 | 6:4 1':2 6:2 | 2':3 1':1 6:4 | 5:2 3:1 2:1 5:4 | 5:6 3:2 | 6:3 5:1 6:2 1':2 | 5:3 6:1 2:2 3:2 | 1:8",
    mid: "3 5 3 5 | 6 5 1' 6 | 2' 1' 6 1' | 5 3 5 6 | 5 6 5 3 | 6 5 6 1' | 5 6 2 3 | 1 2 1 5,",
    flower: "3 2 3 5 3 5 6 5 | 6 5 6 1' 1' 2' 1' 6 | 2' 3' 2' 1' 6 1' 6 5 | 5 6 5 3 2 3 5 6 | 5 6 1' 6 5 6 5 3 | 6 5 3 5 6 1' 2' 1' | 5 6 5 3 2 3 2 1 | 1 2 3 2 1 6, 1 -",
  },
  // 南浜: the creek after dark, sighing downwards
  south: {
    base: 62, voice: 'qin', band: 'xiao',
    bone: "5:6 6:2 | 3:8 | 2:2 3:2 6:4 | 5:8 | 1':6 6:2 | 3:3 5:1 6:4 | 5:2 3:2 2:4 | 1:8",
    mid: "5 3 5 6 | 3 5 3 2 | 2 3 6 1' | 5 6 5 3 | 1' 2' 1' 6 | 3 5 6 1' | 5 3 2 3 | 1 6, 1 2",
    flower: "5 6 5 3 5 6 1' 6 | 3 5 6 5 3 2 1 2 | 2 1 2 3 6 5 6 1' | 5 6 5 3 2 3 5 3 | 1' 2' 1' 6 1' 6 5 6 | 3 2 3 5 6 5 6 1' | 5 6 3 5 2 3 1 2 | 1 2 1 6, 1 2 1 -",
  },
  // 塔下: bronze, a peal
  pagoda: {
    base: 62, voice: 'bell', band: 'bell',
    bone: "1':4 5:4 | 6:4 3:4 | 2':4 6:4 | 5:8 | 3:4 5:4 | 6:4 1':4 | 2':4 5:4 | 1':8",
    mid: "1' 5 3 5 | 6 3 1 3 | 2' 6 2 6 | 5 2 5 6 | 3 5 1' 5 | 6 1' 3 6 | 2' 5 2 5 | 1' 5 1' 5",
    flower: "1' 5 3 5 1' 5 6 5 | 6 3 1 3 6 3 5 3 | 2' 6 2 6 2' 6 1' 6 | 5 2 5 6 5 2 5 6 | 3 5 1' 5 3 5 6 5 | 6 1' 3' 1' 6 1' 3 6 | 2' 5 2 5 2' 5 3 5 | 1' 5 3 5 1' 5 1' -",
  },
  // 田家: a field song, repeated notes, a grin
  fields: {
    base: 74, hand: 62, voice: 'ruan', band: 'erhu',
    bone: "1:2 1:1 2:1 3:2 5:2 | 6:2 5:2 3:4 | 2:2 3:2 2:1 1:1 6,:2 | 2:8 | 5:2 5:1 6:1 5:2 3:2 | 1:2 2:2 3:4 | 5:3 3:1 2:2 6,:2 | 1:8",
    mid: "1 2 3 5 | 6 5 3 5 | 2 3 2 6, | 2 1 2 3 | 5 6 5 3 | 1 2 3 5 | 5 3 2 6, | 1 6, 1 2",
    flower: "1 1 2 1 3 2 3 5 | 6 5 6 5 3 5 3 2 | 2 3 5 3 2 1 6, 1 | 2 1 2 3 2 3 5 3 | 5 5 6 5 5 3 2 3 | 1 2 1 2 3 2 3 5 | 5 3 5 3 2 3 2 6, | 1 1 2 1 1 6, 1 -",
  },
};
// the turn: a high line and a low one
const TURN = {
  high: { base: 74, bone: "1':6 6:2 | 4:4 5:2 6:2 | 5:8 | 5:4 1':2 2':2 | 2':6 1':2 | 6:4 1':4 | 2':2 1':2 6:4 | 5:8" },
  low: { base: 62, bone: "4:8 | 6:8 | 1':6 6:2 | 5:8 | 4:4 6:4 | 6:4 3:4 | 2:4 4:4 | 5:4 2:4" },
};
export const ORDER = ['landing', 'stage', 'gallery', 'south', 'pagoda', 'fields'];

const SEMI = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };
// a written line → [{ at, len, midi, deg }], at and len in semiquavers
function read(text, base, unit) {
  const out = [];
  let at = 0;
  for (const tok of text.replace(/\|/g, ' ').trim().split(/\s+/)) {
    const m = /^([1-7-])([,']*)(?::(\d+))?$/.exec(tok);
    if (!m) throw new Error('tune: ' + tok);
    const len = m[3] ? +m[3] : unit;
    if (m[1] !== '-') out.push({ at, len, deg: m[1], midi: base + SEMI[m[1]] + 12 * ((m[2].match(/'/g) || []).length - (m[2].match(/,/g) || []).length) });
    at += len;
  }
  return out;
}
for (const t of Object.values(TUNES)) {
  const h = t.hand ?? t.base;
  t.lines = { bone: read(t.bone, h, 2), mid: read(t.mid, h, 2), flower: read(t.flower, h, 1) };
  t.score = { bone: read(t.bone, t.base, 2), mid: read(t.mid, t.base, 2), flower: read(t.flower, t.base, 1) };
}
for (const t of Object.values(TURN)) t.score = { bone: read(t.bone, t.base, 2) };
