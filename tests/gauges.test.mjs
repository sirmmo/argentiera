// The gauges and the guide read the same facts: when "what needs you" says a working is flooded,
// the water (mana) gauge says so too, in both modes; and the fantasy's gauges use its own words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';
import { makeBot } from '../js/bot.js';
import { floodState } from '../js/gauges.js';

const E = await engine();

test('the water gauge agrees with the flooded workings, month by month, in both modes', () => {
  let checked = 0;
  for (const [scenario, preset] of [['massa', 'master'], ['massa', 'agricola'], ['kingdom', 'delver'], ['kingdom', 'deepking']]) {
    for (const seed of ['g1', 'g2', 'g3']) {
      const st = E.newMine({ scenario, seed, preset });
      const bot = makeBot(E, st);
      for (let k = 0; k < 120 && !st.ended; k++) {
        bot.turn(); E.act(st, { t: 'month' });
        const stopped = st.plans.filter((p) => p.state === 'active' && p.why === 'flooded').length;
        const fl = floodState(E, st);
        assert.equal(fl.workings, stopped, `${scenario} ${seed} month ${st.month}`);
        if (stopped) { checked++; assert.ok(fl.workings > 0, 'the gauge cannot read dry while a working is flooded'); }
      }
    }
  }
  assert.ok(checked > 0, 'some flooded workings were met');
});

test("the fantasy's gauges and panels use its own words (runes, mana, stones, crowns)", () => {
  for (const lang of ['en', 'it']) {
    const t = E.M.texts[lang];
    for (const k of ['g.timber', 'g.timber_help', 'g.water', 'g.water_help', 'g.trente', 'g.treasury', 'unit.lire', 'label.table', 'cell.table', 'cell.below_table', 'act.timber', 'dig.timber', 'plan.timber', 'shares.held', 'book.water', 'book.water_v', 'g.air']) assert.ok(`scn.kingdom.${k}` in t, `${lang}: scn.kingdom.${k}`);
    assert.notEqual(t['scn.kingdom.g.timber'], t['g.timber']);
  }
});
