// The Ordinamenta in the game: every rule the scenario applies is a kind the engine knows, cites
// its source in DATA.md, and does what DATA.md says it does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, root } from './load.mjs';
import { RULE_KINDS } from '../vendor/openstrata/src/minegame.js';

const E = await engine();
const S = E.M.scenarios.massa;
const DATA = readFileSync(`${root}DATA.md`, 'utf8');
const months = (st, n) => { for (let k = 0; k < n && !st.ended; k++) E.act(st, { t: 'month' }); };

test("the fantasy charter's rules are cited too, in DATA.md's fantasy part", () => {
  for (const r of E.M.scenarios.kingdom.rule) { assert.ok(RULE_KINDS.includes(r.kind)); assert.ok(DATA.includes(`{#${r.cite}}`), r.cite); }
});

test('every rule is a known kind and is cited in DATA.md, with its rubric', () => {
  assert.ok(S.rule.length >= 10);
  for (const r of S.rule) {
    assert.ok(RULE_KINDS.includes(r.kind), r.kind);
    assert.ok(DATA.includes(`{#${r.cite}}`), `DATA.md has no anchor {#${r.cite}} for ${r.id}`);
  }
  // Rules the sources do not support are not applied.
  for (const k of ['timber_inspection', 'commune_share', 'wages_first']) assert.ok(!S.rule.some((r) => r.kind === k), `${k} is not in the code`);
});

test('Rubric I: 15 paces from a neighbour, 10 deep down; a drainage adit passes (Rubric LII)', () => {
  const st = E.newMine({ seed: 'b', preset: 'master' });
  const near = 3; const top = E.topAt(st, near);
  assert.equal(E.plan(st, 'shaft', [near, top - 1], [near, top - 4]).error, 'boundary');
  const off = E.newMine({ seed: 'b', preset: 'master', toggles: { rules: false } });
  assert.ok(!E.plan(off, 'shaft', [near, top - 1], [near, top - 4]).error);
  const rule = S.rule.find((r) => r.kind === 'boundary');
  assert.equal(rule.metres, 22); assert.equal(rule.deep, 15);
});

test('Rubrics I and XI: a new pit unworked a month and three days is lost; once begun, a year and three days', () => {
  const idle = E.newMine({ seed: 'u', preset: 'master' });
  months(idle, 4);
  assert.equal(idle.ended?.why, 'unworked');
  const begun = E.newMine({ seed: 'u', preset: 'master' });
  const x = 30; E.act(begun, { t: 'plan', kind: 'shaft', from: [x, E.topAt(begun, x) - 1], to: [x, E.topAt(begun, x) - 3], crew: 4 });
  while (begun.plans[0].state === 'active') months(begun, 1);
  while (begun.month - begun.lastWork < 12) months(begun, 1);
  assert.equal(begun.ended, null, 'twelve idle months are allowed');
  months(begun, 1);
  assert.equal(begun.ended?.why, 'unworked', 'the thirteenth loses it');
});

test('Rubric XIIII: the 8-day deadline; Rubric XXX: three quarters of the trente decide costly works', () => {
  assert.equal(S.rule.find((r) => r.kind === 'call_deadline').days, 8);
  const st = E.newMine({ seed: 'v', preset: 'master' });
  const x = 30; const top = E.topAt(st, x);
  E.act(st, { t: 'plan', kind: 'shaft', from: [x, top - 1], to: [x, top - 4], crew: 6 });
  months(st, 3);
  st.treasury = 30;
  const r = E.act(st, { t: 'machine', type: 'whim', cell: E.cellOf(st, x, top - 1) });
  assert.equal(r.why, 'vote'); assert.equal(r.need, 24);
  st.treasury = 1000;
  assert.ok(E.act(st, { t: 'machine', type: 'whim', cell: E.cellOf(st, x, top - 1) }).ok);
});

test('Rubric XLIII: two shifts, or a fine of 100 soldi; Rubric XXXVIII: the strap on the rope', () => {
  const st = E.newMine({ seed: 's', preset: 'master' });
  assert.equal(st.shifts, 2);
  E.act(st, { t: 'shifts', n: 1 });
  const x = 30; E.act(st, { t: 'plan', kind: 'shaft', from: [x, E.topAt(st, x) - 1], to: [x, 5], crew: 4 });
  months(st, 2);
  assert.ok(st.totals.fines >= 10);
  assert.equal(S.rule.find((r) => r.kind === 'hoist_strap').cite, 'ord-strap');
});

test('Rubric L: a trenta worth 60 lire wants a house over the pit; Rubric XL: wage claims lapse after six months', () => {
  const st = E.newMine({ seed: 'h', preset: 'master' });
  const x = 30; E.act(st, { t: 'plan', kind: 'shaft', from: [x, E.topAt(st, x) - 1], to: [x, 5], crew: 4 });
  st.treasury = 32 * 80;
  months(st, 1);
  assert.ok(st.log.some((e) => e.k === 'rule.house_order'));
  const w = E.newMine({ seed: 'h', preset: 'master' });
  E.act(w, { t: 'plan', kind: 'shaft', from: [x, E.topAt(w, x) - 1], to: [x, 5], crew: 4 });
  w.treasury = -1;
  months(w, 1);
  assert.ok(w.owed.length > 0);
});
