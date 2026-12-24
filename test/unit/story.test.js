// The quarters, the wishes, the words and the tunes fit each other, and a town saved long ago still reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { QUARTERS, UNLOCKS, GATE, NEED } from '../../src/game/quarters.js';
import { WISHES } from '../../src/game/wishes.js';
import { PIECE } from '../../src/game/catalog.js';
import { fromV1, oldId } from '../../src/game/migrate.js';
import { SAVE_VERSION } from '../../src/game/save.js';
import { TUNES, ORDER, QUARTER_OF, BAR } from '../../src/audio/tunes.js';
import { STR } from '../../src/ui/hud-words.js';

const ids = new Set(QUARTERS.flatMap((q) => q.sites));

test('no building belongs to two quarters', () => assert.equal(ids.size, QUARTERS.flatMap((q) => q.sites).length));

test('what a quarter opens exists, and says how it is opened', () => {
  for (const [q, U] of Object.entries(UNLOCKS)) { assert.ok(NEED[q]?.zh && NEED[q]?.en); for (const p of U.pieces) assert.ok(PIECE[p], p); }
  for (const q of Object.values(GATE)) assert.ok(QUARTERS.some((Q) => Q.id === q));
});

test('every wish is said in both languages, by somebody, about something that is there', () => {
  const seen = new Set();
  for (const w of WISHES) {
    assert.ok(!seen.has(w.id), `two wishes called ${w.id}`); seen.add(w.id);
    for (const k of ['title', 'say', 'thanks']) for (const l of ['zh', 'en']) assert.ok(w[k]?.[l], `${w.id}: ${k}.${l}`);
    if (w.up) assert.ok(w.up.zh && w.up.en, `${w.id}: up`);
    for (const s of w.sites ?? []) assert.ok(ids.has(s), `${w.id}: ${s}`);
    if (w.piece) assert.ok(PIECE[w.piece], `${w.id}: ${w.piece}`);
  }
});

test('the interface has the same words in both languages', () => {
  const keys = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, at + k + '.') : [at + k])).sort();
  assert.deepEqual(keys(STR.en), keys(STR.zh));
});

test('every quarter has its tune, eight bars long however it is played', () => {
  assert.deepEqual([...ORDER].sort(), QUARTERS.map((q) => q.id).sort());
  for (const id of ids) assert.ok(TUNES[QUARTER_OF[id]], id);
  for (const [q, t] of Object.entries(TUNES)) for (const [how, unit] of [['bone', 2], ['mid', 2], ['flower', 1]]) {
    const bars = t[how].split('|');
    assert.equal(bars.length, 8, `${q} ${how}`);
    bars.forEach((b, i) => assert.equal(b.trim().split(/\s+/).reduce((n, k) => n + (+k.split(':')[1] || unit), 0), BAR, `${q} ${how}, bar ${i + 1}`));
  }
});

test('a town from the first version opens with every lamp lit and nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('../old-save.json', import.meta.url), 'utf8')), now = fromV1(old);
  assert.equal(now.v, 2); assert.ok(SAVE_VERSION >= 2);
  assert.equal(now.lit, null, 'null: everything burns');
  assert.deepEqual(now.town, old.town); assert.deepEqual(now.eco, old.eco);
  assert.equal(oldId('s8'), 's8'); assert.equal(oldId('s26'), 's27'); assert.equal(oldId('s27.1'), 's28.1');
});
