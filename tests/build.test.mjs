// The build: texts in every language for every key the page uses, the service worker's files,
// achievements, no names an ad blocker would hide, the assembled folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { engine, root } from './load.mjs';
import { earned } from '../js/achievements.js';
import { CODEX } from '../js/codex.js';

const E = await engine();
const M = E.M;
const main = readFileSync(`${root}js/main.js`, 'utf8');
const html = readFileSync(`${root}index.html`, 'utf8');

test('every literal text key the page uses exists in Italian and English', () => {
  const keys = new Set();
  for (const m of main.matchAll(/\bT\('([a-z0-9_.-]+)'/gi)) keys.add(m[1]);
  for (const m of html.matchAll(/data-t="([^"]+)"/g)) keys.add(m[1]);
  // Keys made from the game's ids.
  for (const id of Object.keys(M.presets)) keys.add(`preset.${id}.name`).add(`preset.${id}.desc`);
  for (const id of Object.keys(M.toggles)) keys.add(`toggle.${id}.name`).add(`toggle.${id}.desc`);
  for (const id of Object.keys(M.machines)) keys.add(`machine.${id}.name`).add(`machine.${id}.text`);
  for (const id of Object.keys(M.buildings)) keys.add(`building.${id}.name`).add(`building.${id}.text`);
  for (const id of Object.keys(M.roles)) keys.add(`role.${id}.name`).add(`role.${id}.text`);
  for (const id of Object.keys(M.products)) keys.add(`product.${id}.name`).add(`product.${id}.unit`);
  for (const id of Object.keys(M.rocks)) keys.add(`rock.${id}.name`);
  for (const id of Object.keys(M.ores)) keys.add(`ore.${id}.name`);
  for (const k of ['survey', 'dowse', 'lantern', 'pit', 'assay']) if (k !== 'survey' && k !== 'assay') keys.add(`prospect.${k}.name`).add(`prospect.${k}.text`);
  for (const id of ['shaft', 'adit', 'drain', 'drift', 'raise', 'stope', 'air', 'old']) keys.add(`working.${id}.name`).add(`working.${id}.text`).add(`hint.dig_from_${id === 'old' ? 'shaft' : id}`);
  for (const g of M.scenarios.massa.goal) keys.add(`goal.${g.id}`);
  for (const e of CODEX) keys.add(`codex.${e.id}.title`).add(`codex.${e.id}.caption`).add(`codex.${e.id}.text`);
  for (const w of ['time', 'closed', 'ruin', 'shares', 'unworked', 'awakened']) keys.add(`report.end.${w}`).add(`ev.end.${w}`);
  for (const scn of Object.keys(M.scenarios)) keys.add(`scenario.${scn}.name`).add(`scenario.${scn}.dates`).add(`scenario.${scn}.intro`);
  for (const g of M.scenarios.kingdom.goal) keys.add(`goal.${g.id}`);
  for (let m = 0; m < 12; m++) keys.add(`month.${m}`);
  const missing = [];
  for (const lang of ['it', 'en']) for (const k of keys) if (!(k in M.texts[lang])) missing.push(`${lang}: ${k}`);
  assert.deepEqual(missing, []);
});

test('every event the engine logs has words in Italian and English', () => {
  const src = readFileSync(`${root}vendor/openstrata/src/mine.js`, 'utf8');
  const evs = new Set([...src.matchAll(/logE\(st, '([a-z_.]+)'/g)].map((m) => m[1]));
  for (const k of ['survey', 'dowse']) evs.add(`prospect.${k}`);
  for (const k of ['time', 'closed', 'ruin', 'shares', 'unworked', 'awakened']) evs.add(`end.${k}`);
  for (const k of ['tremor', 'stir', 'rise', 'offering']) evs.add(`awake.${k}`);
  for (const lang of ['it', 'en']) for (const k of evs) if (!k.endsWith('.')) assert.ok(`ev.${k}` in M.texts[lang], `${lang}: ev.${k}`);
});

test('the service worker lists files that exist, and every file the game loads', () => {
  const sw = readFileSync(`${root}sw.js`, 'utf8');
  const lists = {};
  for (const [, name, body, prefix] of sw.matchAll(/const (ENGINE|GAME|CODEX|ACHIEVEMENTS) = \[([^\]]*)\]\.map\(\(\w\) => `([^$]*)\$/g)) lists[name] = [...body.matchAll(/'([^']+)'/g)].map((m) => prefix + m[1]);
  const core = [...sw.match(/const CORE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
  const all = [...core, ...Object.values(lists).flat()];
  for (const f of all) assert.ok(existsSync(join(root, f)), `sw.js lists ${f}, which is missing`);
  for (const f of readdirSync(`${root}codex`)) assert.ok(all.includes(`codex/${f}`), `codex/${f} not cached`);
  for (const f of readdirSync(`${root}js`)) if (f !== 'bot.js') assert.ok(all.includes(`js/${f}`), `js/${f} not cached`);
});

test('achievements: each has an icon; what a mine earns', () => {
  const A = JSON.parse(readFileSync(`${root}achievements.json`, 'utf8'));
  for (const a of A.achievements) assert.ok(existsSync(join(root, a.icon)), a.icon);
  const st = E.newMine({ seed: 'ach', preset: 'master' });
  assert.deepEqual(earned(st).unlock, []);
  st.flags['ore:galena'] = true; st.totals.produced.silver = 2;
  assert.ok(earned(st).unlock.includes('FIRST_ORE') && earned(st).unlock.includes('FIRST_SILVER'));
  assert.ok(earned(null, { codex: 10 }).unlock.includes('CODEX'));
});

test('no class, id or file name an ad blocker would hide', () => {
  const bad = /(^|[\s"'#._-])(ad|ads|advert\w*|banner\w*|sponsor\w*)([\s"'._-]|$)/i;
  const css = readFileSync(`${root}style.css`, 'utf8');
  for (const m of html.matchAll(/(?:class|id)="([^"]+)"/g)) assert.ok(!bad.test(` ${m[1]} `), m[1]);
  for (const m of css.matchAll(/[.#]([a-z][\w-]*)/gi)) assert.ok(!bad.test(` ${m[1]} `), m[1]);
  for (const m of main.matchAll(/el\('\w+', '([^']+)'/g)) assert.ok(!bad.test(` ${m[1]} `), m[1]);
  const files = [];
  const walk = (d) => { for (const e of readdirSync(join(root, d), { withFileTypes: true })) { if (['.git', 'node_modules', '_site', '_wavedash'].includes(e.name)) continue; const f = d ? `${d}/${e.name}` : e.name; if (e.isDirectory()) walk(f); else files.push(f); } };
  walk('');
  for (const f of files) assert.ok(!/(^|\/|[-_.])(ad|ads|banner|sponsor)([-_.]|$)/i.test(f), f);
});

test('the assembled build holds the game and no tests or tools', () => {
  const out = mkdtempSync(join(tmpdir(), 'argentiera-'));
  try {
    execFileSync('sh', [`${root}tools/assemble.sh`, out]);
    for (const f of ['index.html', 'js/main.js', 'game/mine.toml', 'vendor/openstrata/src/mining.js', 'codex/book6-windlass.jpg', 'models/crystal/detail-crystal.glb']) assert.ok(existsSync(join(out, f)), f);
    for (const f of ['tests', 'tools', 'store', 'js/bot.js', 'vendor/openstrata/src/node.js']) assert.ok(!existsSync(join(out, f)), f);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
