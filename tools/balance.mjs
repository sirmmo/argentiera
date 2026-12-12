// Plays many ventures with the bot manager (js/bot.js) at each preset and reports profit, longevity,
// the ends (time, ruin, a pit lost), deaths and silver: node tools/balance.mjs [games a preset] [engine]
import { playOut } from '../js/bot.js';
const n = Number(process.argv[2] || 20);
const eng = process.argv[3] || '../vendor/openstrata/src/node.js';
const { mineEngineFromDir } = await import(new URL(eng, import.meta.url));
const E = await mineEngineFromDir(new URL('../game/', import.meta.url).pathname);
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
const rows = [];
for (const preset of Object.keys(E.M.presets)) {
  const res = [];
  for (let k = 0; k < n; k++) {
    const st = E.newMine({ scenario: E.M.presets[preset].scenario || 'massa', seed: `bal-${k}`, preset });
    playOut(E, st);
    const sc = E.score(st);
    res.push({ awake: st.awakeMax, main: st.totals.produced[st.fantasy ? 'moonsilver' : 'silver'] || 0, end: st.ended?.why, years: st.month / 12, worked: sc.years, profit: sc.profit, silver: sc.silver, deaths: sc.deaths, injuries: sc.injuries, goals: sc.goalsMet, total: sc.total, treasury: st.treasury });
  }
  const ends = {}; for (const r of res) ends[r.end] = (ends[r.end] || 0) + 1;
  const row = { preset, games: n, ends: JSON.stringify(ends), years: med(res.map((r) => r.years)).toFixed(1), profit: Math.round(med(res.map((r) => r.profit))), profitMean: Math.round(res.reduce((s, r) => s + r.profit, 0) / n), silver: Math.round(med(res.map((r) => r.main))), awakeMax: Math.round(med(res.map((r) => r.awake))), deaths: (res.reduce((s, r) => s + r.deaths, 0) / n).toFixed(2), injuries: (res.reduce((s, r) => s + r.injuries, 0) / n).toFixed(2), goals: (res.reduce((s, r) => s + r.goals, 0) / n).toFixed(2), score: Math.round(med(res.map((r) => r.total))) };
  rows.push(row);
  console.log(JSON.stringify(row));
}
