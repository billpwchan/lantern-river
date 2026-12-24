// Every building the player can raise, at every tier: a list of pieces that all exist, all stand somewhere, and all
// come on time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG, tierSpec, tierOf, maxTier } from '../../src/game/catalog.js';
import { TYPES } from '../../src/town/town.js';
import { houseSpec } from '../../src/town/house/plan.js';

// the names of the shared lists, read from the kit (which itself needs a graphics card's textures)
const POOLS = new Set([...readFileSync(new URL('../../src/town/kit.js', import.meta.url), 'utf8').matchAll(/new Pool\('(\w+)'/g)].map((m) => m[1]));

function sound(L, name) {
  assert.ok(L.parts.length > 5, `${name}: only ${L.parts.length} pieces`);
  for (const p of L.parts) {
    assert.ok(POOLS.has(p.pool), `${name}: no list called ${p.pool} in town/kit.js`);
    assert.ok(p.m.elements.every(Number.isFinite), `${name}: a ${p.pool} stands nowhere`);
    assert.ok(p.t >= 0 && p.dur >= 0 && Number.isFinite(p.t + p.dur), `${name}: a ${p.pool} is never put in place`);
  }
  assert.ok(L.duration > 0 && L.duration < 40, `${name}: takes ${L.duration} s to build`);
}

test('there are lists for the pieces', () => assert.ok(POOLS.size > 15));

for (const P of CATALOG.filter((c) => !c.plant)) {
  test(`${P.en}: builds, whatever the seed`, () => {
    for (const seed of [1, 7, 42, 1001]) sound(P.parts(P.spec(seed), 1), `${P.id} ${seed}`);
  });
  test(`${P.en}: has a footprint, a name and a word of advice in both languages`, () => {
    const f = TYPES[P.type].footprint(P.spec(7));
    assert.ok(f.hx > 0 && f.hz > 0);
    for (const k of ['zh', 'en', 'tipZh', 'tipEn']) assert.ok(P[k], `${P.id}.${k}`);
  });
}

test('houses and bridges can be raised to their last tier', () => {
  for (const id of ['house', 'shop', 'bridge']) {
    const P = CATALOG.find((c) => c.id === id);
    let rec = { type: P.type, spec: P.spec(42) };
    for (let t = tierOf(rec) + 1; t <= maxTier(rec); t++) {
      rec = { type: P.type, spec: tierSpec(rec, t) };
      assert.equal(tierOf(rec), t);
      sound(P.parts(rec.spec, 1), `${id} at tier ${t}`);
    }
  }
});

test('one seed is always the same house: the old town is made of seeds, and saves rely on it', () => {
  const all = (s) => TYPES.house.parts(houseSpec(s), 1).parts.map((p) => p.pool + p.t.toFixed(3) + p.m.elements.map((x) => x.toFixed(3)).join()).join('|');
  for (const s of [3, 11, 58]) assert.equal(all(s), all(s));
  assert.notEqual(all(3), all(11));
});
