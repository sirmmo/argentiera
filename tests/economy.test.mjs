// The money: digging ore, winding it, smelting and refining it, selling it; wages and morale; the
// partnership's calls, forfeits and dividends; machines that need men and horses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';

const E = await engine();
const months = (st, n) => { for (let k = 0; k < n && !st.ended; k++) E.act(st, { t: 'month' }); };
/** A column whose surface cell is known ore (the outcrop). */
function outcrop(st) { for (let x = 2; x < st.g.nx - 2; x++) { const z = E.topAt(st, x) - 1; const c = E.cellOf(st, x, z); if (st.known[c] && E.cell(st, x, z).ore && !st.open[c]) return x; } return null; }

test('ore dug, wound, smelted and refined into silver; the cupel matters', () => {
  const make = (cupel) => {
    const st = E.newMine({ seed: 'eco', preset: 'master', toggles: { water: false, bad_air: false, collapses: false, rules: false, shares: false } });
    st.treasury = 2000;   // no creditors in this test
    const x = outcrop(st); assert.ok(x !== null, 'an outcrop to start on');
    const top = E.topAt(st, x);
    E.act(st, { t: 'plan', kind: 'shaft', from: [x, top - 1], to: [x, top - 8], crew: 6 });
    E.act(st, { t: 'hire', role: 'pumpman', n: 2 }); E.act(st, { t: 'hire', role: 'smelter', n: 5 });
    E.act(st, { t: 'build', id: 'furnace' }); E.act(st, { t: 'build', id: 'sorting' }); if (cupel) E.act(st, { t: 'build', id: 'cupel' });
    months(st, 3);
    assert.ok(E.act(st, { t: 'machine', type: 'windlass', cell: E.cellOf(st, x, top - 1) }).ok);
    E.act(st, { t: 'plan', kind: 'stope', from: [x - 1, top - 2], to: [x + 1, top - 5], crew: 6 });
    months(st, 8);
    return st;
  };
  const with_ = make(true); const without = make(false);
  assert.ok(with_.totals.produced.silver > 0);
  assert.ok(with_.totals.produced.silver > without.totals.produced.silver, 'refining gets all the silver');
  const t0 = with_.treasury; const r = E.act(with_, { t: 'sell', product: 'silver', qty: 'all' });
  assert.ok(r.ok && with_.treasury > t0);
});

test('machines need their men and horses; the whim winds deeper than the windlass', () => {
  const M = E.M;
  assert.ok(M.machines.whim.depth > M.machines.windlass.depth && M.machines.whim.capacity > M.machines.windlass.capacity);
  const st = E.newMine({ seed: 'mach', preset: 'master', toggles: { rules: false, shares: false } });
  const x = 30; const top = E.topAt(st, x);
  E.act(st, { t: 'plan', kind: 'shaft', from: [x, top - 1], to: [x, top - 4], crew: 6 });
  months(st, 3);
  assert.ok(E.act(st, { t: 'machine', type: 'whim', cell: E.cellOf(st, x, top - 1) }).ok);
  assert.equal(E.running(st).length, 0, 'no driver, no horses');
  E.act(st, { t: 'hire', role: 'pumpman', n: 1 }); E.act(st, { t: 'horses', n: 2 });
  assert.equal(E.running(st).length, 1);
  assert.equal(E.act(st, { t: 'machine', type: 'whim', cell: E.cellOf(st, x, top - 2) }).why, 'collar');
  const strict = E.newMine({ seed: 'mach', preset: 'master', toggles: { later_machines: false } });
  assert.equal(E.act(strict, { t: 'machine', type: 'whim', cell: 0 }).why, 'type', 'Agricola\'s machines off');
});

test('wages and morale: low pay and no food lower morale; generous pay raises it', () => {
  const a = E.newMine({ seed: 'm', preset: 'master', toggles: { rules: false, shares: false } }); const b = E.newMine({ seed: 'm', preset: 'master', toggles: { rules: false, shares: false } });
  E.act(a, { t: 'pay', level: 0.8 }); E.act(a, { t: 'food', level: 0 });
  E.act(b, { t: 'pay', level: 1.25 }); E.act(b, { t: 'food', level: 2 });
  months(a, 6); months(b, 6);
  assert.ok(b.morale > a.morale + 0.2);
  assert.ok(b.totals.wages > a.totals.wages);
});

test('the partnership: calls when the chest is low, forfeits to the pit, the player buys them, dividends', () => {
  const st = E.newMine({ seed: 'sh', preset: 'master' });
  assert.equal(st.shares.total, 32); assert.equal(st.shares.mine, 8);
  const x = 30; E.act(st, { t: 'plan', kind: 'shaft', from: [x, E.topAt(st, x) - 1], to: [x, 3], crew: 4 });
  st.treasury = -200;
  const purse = st.purse;
  months(st, 3);
  const call = st.shares.calls.at(-1);
  assert.ok(call && call.per > 0);
  assert.ok(st.purse < purse);
  // Partners who failed lost their trente to the pit, and the player may buy them.
  let forfeits = st.shares.forfeited; let tries = 0;
  while (!forfeits && tries++ < 12) { st.treasury = -300; months(st, 3); forfeits = st.shares.forfeited; }
  assert.ok(forfeits > 0, 'someone failed to pay within 8 days');
  st.purse = 1000;
  const before = st.shares.mine;
  assert.ok(E.act(st, { t: 'buyshare' }).ok);
  assert.equal(st.shares.mine, before + 1);
  // A rich year's end shares out the surplus.
  st.treasury = 5000; const p0 = st.purse;
  while (st.month % 12 !== 11) E.act(st, { t: 'month' });
  E.act(st, { t: 'month' });
  assert.ok(st.purse > p0 && st.totals.dividends > 0);
  // Shares off: the player is the pit.
  const solo = E.newMine({ seed: 'sh', preset: 'master', toggles: { shares: false } });
  assert.equal(solo.shares.total, 1); assert.equal(solo.shares.partners.length, 0);
});
