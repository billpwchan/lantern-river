import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia ??= () => ({ matches: false }); // (the interface asks at once whether it is touched)
const { detailOf } = await import('../../src/ui/words.js');

test('every family that comes home has a line said of it, whatever the house', () => {
  const people = [{ stage: 'elder', sex: 'f' }, { stage: 'child', age: 4 }, { stage: 'grown', sex: 'm' }];
  const all = ['peach', 'magnolia', 'crab', 'willow', 'camphor', 'pomegranate', 'bamboo'];
  for (let i = 0; i < 400; i++) {
    // (each thing at the door is told of once: a few new ones for every house)
    const facts = { trees: all.slice(i % 5), season: i % 4, laundry: i % 2, tea: i % 3 === 0, shop: true };
    const d = detailOf({ id: (i % 2 ? 's' : 'p') + i, people, facts }); // (s: the town's own houses, p: the player's)
    assert.ok(d.zh && d.en, 'house ' + i);
  }
});
