// One venture with the bot, a line a year: node tools/trace.mjs <seed> <preset> [engine]
import { makeBot } from '../js/bot.js';
const eng = process.argv[4] || '../vendor/openstrata/src/node.js';
const { mineEngineFromDir } = await import(new URL(eng, import.meta.url));
const E = await mineEngineFromDir(new URL('../game/', import.meta.url).pathname);
const preset = process.argv[3] || 'master';
const st = E.newMine({ scenario: E.M.presets[preset].scenario || 'massa', seed: process.argv[2] || 'bal-0', preset });
const bot = makeBot(E, st);
const r = (x) => Math.round(x);
for (let k = 0; k < 1000 && !st.ended; k++) {
  bot.turn(); const res = E.act(st, { t: 'month' });
  for (const e of res.events || []) if (e.level !== 'info' || /share/.test(e.k)) console.log(`  m${st.month} ${e.k} ${JSON.stringify(e.a)}`);
  if (st.month % 12 === 0 || st.ended) console.log(`y${st.month / 12} T${r(st.treasury)} P${r(st.purse)} sh${st.shares.mine}/${st.shares.total} f${st.shares.forfeited} rev${r(st.totals.revenue)} cost${r(st.totals.costs)} wages${r(st.totals.wages)} ag${r(st.totals.produced.silver || st.totals.produced.moonsilver || 0)} awake${r(st.awake)} pb${r(st.totals.produced.lead)} cu${r(st.totals.produced.copper)} dug${st.totals.cellsDug} deep${st.totals.deepest} staff${JSON.stringify(st.staff)} hor${st.horses} mach${st.machines.map((m) => m.type).join(',')} plans${st.plans.filter((p) => p.state === 'active').map((p) => p.kind + ':' + (p.why || '')).join(',')} morale${st.morale} haul${JSON.stringify(st.haulLast)} water${JSON.stringify(st.waterLast?.regions?.[0] || {})} prices${JSON.stringify(st.prices)}`);
}
console.log(st.ended, E.score(st));
