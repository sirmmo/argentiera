// The mountain fights back, in Massa's hill: water below the table, bad air far from the
// openings, falls of untimbered weak ground, veins that pinch out, prices that drift; and every
// hazard can be switched off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';

const E = await engine();
const shaftAt = (st, x, depth, crew = 6) => { const top = E.topAt(st, x); return E.act(st, { t: 'plan', kind: 'shaft', from: [x, top - 1], to: [x, top - depth], crew, timber: true }); };
const months = (st, n) => { for (let k = 0; k < n && !st.ended; k++) E.act(st, { t: 'month' }); };

test('water rises in a shaft sunk below the table, and is drained by an adit below it', () => {
  const st = E.newMine({ seed: 'water', preset: 'master', toggles: { collapses: false, bad_air: false, rules: false, shares: false } });
  E.act(st, { t: 'hire', role: 'miner', n: 6 });
  const x = Math.floor(st.g.nx * 0.46); const top = E.topAt(st, x); const table = E.tableAt(st, x);
  shaftAt(st, x, Math.ceil(top - table) + 8, 8);
  months(st, 36);
  const p = st.plans[0];
  assert.equal(p.why, 'flooded', 'stopped by the water');
  assert.ok(st.waterLast.inflow > 0);
  const off = E.newMine({ seed: 'water', preset: 'master', toggles: { water: false, collapses: false, bad_air: false, rules: false, shares: false } });
  E.act(off, { t: 'hire', role: 'miner', n: 6 });
  shaftAt(off, x, Math.ceil(top - table) + 8, 8);
  months(off, 36);
  assert.ok(off.plans[0].i > p.i, 'with water off it goes on');
});

test('bad air stops a long adit, unless switched off', () => {
  const run = (toggles) => {
    const st = E.newMine({ seed: 'air', preset: 'master', toggles: { water: false, collapses: false, rules: false, shares: false, ...toggles } });
    E.act(st, { t: 'hire', role: 'miner', n: 10 });
    let z = 12; let x0 = 0; while (E.topAt(st, x0) <= z) x0++;
    const r = E.act(st, { t: 'plan', kind: 'adit', from: [x0, z], to: [x0 + 40, z], crew: 8 });
    assert.ok(r.ok, r.why);
    months(st, 120);
    return st.plans[0];
  };
  const foul = run({});
  assert.equal(foul.why, 'bad-air');
  const clean = run({ bad_air: false });
  assert.ok(clean.i > foul.i);
});

test('untimbered flysch falls; timbered stands better; collapses off, none fall', () => {
  const falls = (timber, toggles = {}) => {
    let n = 0;
    for (const seed of ['f1', 'f2', 'f3', 'f4']) {
      const st = E.newMine({ seed, preset: 'master', toggles: { water: false, bad_air: false, rules: false, shares: false, deaths: false, ...toggles } });
      const x = Math.floor(st.g.nx * 0.3); const top = E.topAt(st, x);
      E.act(st, { t: 'plan', kind: 'shaft', from: [x, top - 1], to: [x, top - 12], crew: 6, timber });
      months(st, 48);
      n += st.totals.collapses;
    }
    return n;
  };
  const bare = falls(false); const held = falls(true); const none = falls(false, { collapses: false });
  assert.ok(bare > held, `${bare} > ${held}`);
  assert.equal(none, 0);
});

test('prices drift month by month, or stay put with prices off', () => {
  const a = E.newMine({ seed: 'p', preset: 'master' }); const b = E.newMine({ seed: 'p', preset: 'master', toggles: { prices: false } });
  const p0 = a.prices.silver;
  for (const st of [a, b]) { E.act(st, { t: 'plan', kind: 'shaft', from: [30, E.topAt(st, 30) - 1], to: [30, 20], crew: 4 }); months(st, 12); }
  assert.notEqual(a.prices.silver, p0); assert.equal(b.prices.silver, p0);
});

test('deaths off: accidents only injure', () => {
  let deaths = 0;
  for (let k = 0; k < 4; k++) {
    const st = E.newMine({ seed: `d${k}`, preset: 'agricola', toggles: { deaths: false } });
    const x = Math.floor(st.g.nx * 0.3);
    E.act(st, { t: 'hire', role: 'miner', n: 10 });
    for (let j = 0; j < 4; j++) E.act(st, { t: 'plan', kind: 'shaft', from: [x + j * 6, E.topAt(st, x + j * 6) - 1], to: [x + j * 6, 2], crew: 3 });
    months(st, 60);
    deaths += st.totals.deaths;
    assert.equal(st.memorial.length, 0);
  }
  assert.equal(deaths, 0);
});
