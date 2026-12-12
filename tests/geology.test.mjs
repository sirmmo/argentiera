// The massif of Massa: made by its history, seeded, with its ores, water table and old workings;
// the fantasy massif and the bigger one from OpenDorf's mountains.
import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';

const E = await engine();
const S = E.M.scenarios.massa;

test('the same seed makes the same hill; another seed another', () => {
  const a = E.massif.generate(S.massif, 'x'); const b = E.massif.generate(S.massif, 'x'); const c = E.massif.generate(S.massif, 'y');
  assert.deepEqual(a.rock, b.rock); assert.deepEqual(a.ore, b.ore); assert.notDeepEqual(a.ore, c.ore);
});

test('the hill holds galena, its gossan near the surface, copper in the skarn, faults, old pits', () => {
  for (const seed of ['a', 'b', 'c', 'd']) {
    const M = E.massif.generate(S.massif, seed);
    const vol = E.massif.oreVolume(M);
    assert.ok(vol.galena > 50, `${seed}: galena ${vol.galena}`);
    assert.ok(vol.cerussite > 0, `${seed}: a weathered outcrop`);
    assert.ok((vol.chalcopyrite || 0) + (vol.malachite || 0) > 0, `${seed}: copper`);
    assert.equal(M.faults.length, 1);
    assert.ok(M.olds.length >= 1, `${seed}: old workings`);
    assert.ok(!vol.starsilver && !vol.crystal, 'no fantasy ores in the historical hill');
    // The table lies under the surface, and the weathered zone is near the top.
    for (let x = 0; x < M.nx; x++) assert.ok(M.table[x + M.nx * 3] < M.top[x + M.nx * 3]);
  }
});

test('the fantasy hill: dwarven halls with creatures, crystals, starsilver', () => {
  let halls = 0; let creatures = 0; let star = 0; let cry = 0;
  for (const seed of ['a', 'b', 'c']) {
    const M = E.massif.generate(S.massif, seed, { fantasy: true });
    const vol = E.massif.oreVolume(M);
    star += vol.starsilver || 0; cry += vol.crystal || 0;
    halls += M.olds.filter((o) => o.kind === 'hall').length; creatures += M.olds.filter((o) => o.creatures).length;
  }
  assert.ok(halls >= 3 && creatures >= 1 && star > 0 && cry > 0);
});

test("OpenDorf's mountains and snowy peaks make a bigger, harder massif", () => {
  const plain = E.newMine({ seed: 'dorf', preset: 'master' });
  const high = E.newMine({ seed: 'dorf', preset: 'master', opts: { mountains: 5, peaks: 3 } });
  assert.ok(high.massif.nz > plain.massif.nz && high.massif.nx > plain.massif.nx);
  const est = (st) => { const x = Math.floor(st.g.nx / 2); const top = E.topAt(st, x); return E.estimate(st, E.plan(st, 'shaft', [x, top - 1], [x, top - 6]).cells, 3, 'shaft').months; };
  assert.ok(est(high) > est(plain), 'harder rock digs slower');
  const deep = E.newMine({ seed: 'delve', preset: 'deep', opts: { depth: 12 } });
  assert.equal(deep.toggles.fantasy, true);
  assert.ok(deep.massif.nz > plain.massif.nz);
});
