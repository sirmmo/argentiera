// Whole ventures with the bot manager at every preset: they end, they replay to the same
// fingerprint, and the seeded ones match the fingerprints recorded in tests/fingerprints.json
// (tools/fingerprints.mjs writes them: a change to the rules shows here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, root } from './load.mjs';
import { playOut, makeBot } from '../js/bot.js';

const E = await engine();
const recorded = JSON.parse(readFileSync(`${root}tests/fingerprints.json`, 'utf8'));

test('every preset plays to an end, and replays to the same fingerprint', () => {
  for (const preset of Object.keys(E.M.presets)) {
    const st = playOut(E, E.newMine({ scenario: E.M.presets[preset].scenario, seed: `t-${preset}`, preset }));
    assert.ok(st.ended, `${preset} ended`);
    assert.ok(['time', 'closed', 'ruin', 'shares', 'unworked', 'awakened'].includes(st.ended.why));
    const again = E.load(JSON.parse(JSON.stringify(E.save(st))));
    assert.equal(E.fingerprint(again), E.fingerprint(st), preset);
    const sc = E.score(st);
    assert.ok(Number.isFinite(sc.total) && Number.isFinite(sc.profit));
  }
});

test('seeded ventures match their recorded fingerprints', () => {
  for (const [key, fp] of Object.entries(recorded)) {
    const [seed, preset, months] = key.split('|');
    const st = E.newMine({ scenario: E.M.presets[preset].scenario, seed, preset });
    const bot = makeBot(E, st);
    for (let k = 0; k < Number(months) && !st.ended; k++) { bot.turn(); E.act(st, { t: 'month' }); }
    assert.equal(E.fingerprint(st), fp, key);
  }
});

test('the bot makes silver on the master preset in at least half its ventures', () => {
  let made = 0;
  for (let k = 0; k < 6; k++) { const st = playOut(E, E.newMine({ scenario: 'massa', seed: `silver-${k}`, preset: 'master' })); if (st.totals.produced.silver > 20) made++; }
  assert.ok(made >= 3, `${made} of 6`);
});
