// Records the fingerprints of seeded ventures played by the bot (tests/fingerprints.json), which
// tests/play.test.mjs checks: node tools/fingerprints.mjs. Run it when a change to the rules or
// the data is meant to change how a mine plays, and say so in the commit.
import { writeFileSync } from 'node:fs';
import { makeBot } from '../js/bot.js';
const { mineEngineFromDir } = await import(new URL('../vendor/openstrata/src/node.js', import.meta.url));
const E = await mineEngineFromDir(new URL('../game/', import.meta.url).pathname);
const out = {};
for (const [seed, preset, months] of [['fp-a', 'master', 36], ['fp-b', 'apprentice', 48], ['fp-c', 'agricola', 36], ['fp-d', 'delver', 36], ['fp-e', 'wanderer', 24]]) {
  const st = E.newMine({ scenario: E.M.presets[preset].scenario, seed, preset });
  const bot = makeBot(E, st);
  for (let k = 0; k < months && !st.ended; k++) { bot.turn(); E.act(st, { t: 'month' }); }
  out[`${seed}|${preset}|${months}`] = E.fingerprint(st);
}
writeFileSync(new URL('../tests/fingerprints.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
console.log(out);
