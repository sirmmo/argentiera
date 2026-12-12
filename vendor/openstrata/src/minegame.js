// Loading a mine game's folder (src/mine.js runs it), the way src/game.js loads an excavation's:
//
//   mine.toml        the game: rocks, ores, products, machines, surface works, roles, toggles and
//                    presets, scoring; `include` adds more files of the same kind (scenarios)
//   params.toml      its numbers, used as $name in the TOML files
//   i18n/<lang>.toml the texts, one table per language (src/i18n.js)
//
// A scenario (`[[scenario]]`, usually a file of its own) is a place and a time: its massif (the
// history of its rock: src/rock.js), its market, its partners and shares, the rules of its mining
// code as the engine's rule kinds with their numbers and their sources, its goals, its names.
// `loadMineGame(read, opts)` takes a function that reads a file by name and gives back the game,
// checked: every error names its file and key.
import { parseToml } from './toml.js';
import { readParams, applyParams, substitute } from './params.js';

export class MineGameError extends Error {
  constructor(errors) { super(errors.length === 1 ? errors[0] : `${errors.length} problems:\n  ${errors.join('\n  ')}`); this.errors = errors; }
}

const ID = /^[a-z0-9_][a-z0-9_-]{0,47}$/i;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const list = (x) => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

/** Kinds of machine the engine runs, and where each may stand. */
export const MACHINE_KINDS = ['winder', 'pump', 'fan', 'cooler'];
export const PLACES = ['collar', 'shaft', 'open', 'portal'];
/** Kinds of working: how each is laid out (src/mine.js planPath). */
export const WORKINGS = ['shaft', 'adit', 'drift', 'drain', 'stope', 'raise', 'air'];
/** Kinds of rule the engine knows (src/mine.js), each a mining code's rule with its numbers. */
export const RULE_KINDS = ['shares', 'call_deadline', 'forfeit_unworked', 'boundary', 'majority', 'two_shifts', 'hoist_strap', 'pit_house', 'wage_claims', 'drain_share', 'fire_setting', 'tithe', 'oath_depth', 'feast', 'wages_first', 'timber_inspection', 'commune_share', 'holidays', 'ore_sale', 'officials'];
/** Kinds of a scenario's goals. */
export const GOAL_KINDS = ['silver', 'profit', 'years', 'no_deaths', 'drain_adit', 'depth', 'shares', 'metal', 'product', 'halls', 'calm'];
/** What each trade does: dig, carry, work the machines, smelt (a role's `work`; by id for the old names). */
export const WORKS = ['dig', 'carry', 'machines', 'smelt'];

export const DEFAULTS = {
  game: { voxel: 2, strike: 8, density: 2.7, section: 3, depth: 2, language: 'it', languages: ['it', 'en'], currency: 'lire', months: 12 },
  rock: { hardness: 1, strength: 0.6, permeability: 0.3, material: 'stone', rgb: [0.6, 0.6, 0.6] },
  ore: { rgb: [0.5, 0.5, 0.5], yield: {}, oxide: null, ox_factor: 1, gem: false },
  machine: { staff: 0, horses: 0, cost: 0, upkeep: 0, capacity: 0, depth: 0, rate: 0, lift: 0, reach: 0, needs: null, fantasy: null, toggle: null, era: null },
  building: { cost: 0, upkeep: 0, staff: 0, capacity: 0, recovery: 1, charcoal: 0, stage: 'dress' },
  score: { silver: 1, profit: 0.01, years: 20, death: 150, injury: 20, goal: 100 },
};

/** Reads a mine game's folder. `read(name)` gives a file's text (or a promise of it). */
export async function loadMineGame(read, opts = {}) {
  const errors = [];
  let params = {};
  try { params = readParams(await read('params.toml'), 'params.toml'); } catch (e) { if (!/ENOENT|404/.test(String(e.message))) throw e; }
  params = applyParams(params, opts.params || {});
  const docs = [];
  const readToml = async (file) => {
    const { value, lines } = parseToml(substitute(params, file, await read(file)), file);
    docs.push({ file, value, lines });
    for (const inc of list(value.include)) if (inc) await readToml(inc);
  };
  await readToml(opts.main || 'mine.toml');
  const root = docs[0].value;
  const all = (key) => docs.flatMap((d) => list(d.value[key]).map((x, i) => ({ x, file: d.file, lines: d.lines, key: `${key}.${i}` })));
  const bad = (it, k, msg) => errors.push(`${it.file}${it.lines?.get(`${it.key}${k ? `.${k}` : ''}`) ? `:${it.lines.get(`${it.key}${k ? `.${k}` : ''}`)}` : ''}: ${it.key}${k ? `.${k}` : ''}: ${msg}`);
  const declare = (key, dflt, make = (x) => x) => {
    const out = {};
    for (const it of all(key)) {
      if (!isObj(it.x) || typeof it.x.id !== 'string' || !ID.test(it.x.id)) { bad(it, 'id', 'needs an id (letters, digits, - and _)'); continue; }
      if (out[it.x.id]) { bad(it, 'id', `${it.x.id} is declared twice`); continue; }
      const v = make({ ...(dflt || {}), ...it.x }, it);
      if (v) out[it.x.id] = v;
    }
    return out;
  };
  const rgb = (v, it, k) => { if (!Array.isArray(v) || v.length !== 3 || !v.every((c) => isNum(c) && c >= 0 && c <= 1)) { bad(it, k, 'a colour is [r, g, b], each 0 to 1'); return [0.5, 0.5, 0.5]; } return v; };

  const M = { params, version: 1 };
  M.game = { ...DEFAULTS.game, ...(root.game || {}) };
  M.language = M.game.language; M.languages = list(M.game.languages);
  M.score = { ...DEFAULTS.score, ...(root.score || {}) };
  M.economy = { ...(root.economy || {}) };
  M.rocks = declare('rock', DEFAULTS.rock, (x, it) => ({ ...x, rgb: rgb(x.rgb, it, 'rgb') }));
  M.ores = declare('ore', DEFAULTS.ore, (x, it) => ({ ...x, rgb: rgb(x.rgb, it, 'rgb') }));
  for (const o of Object.values(M.ores)) if (o.oxide && !M.ores[o.oxide]) errors.push(`ore ${o.id}: oxide ${o.oxide} is not an ore`);
  M.products = declare('product', { unit_kg: 1, price: 1, min: 0, max: Infinity, drift: 0.03, revert: 0.1 });
  for (const o of Object.values(M.ores)) for (const p of Object.keys(o.yield || {})) if (!M.products[p]) errors.push(`ore ${o.id}: yields ${p}, which is not a product`);
  M.machines = declare('machine', DEFAULTS.machine, (x, it) => {
    if (!MACHINE_KINDS.includes(x.kind)) bad(it, 'kind', `${JSON.stringify(x.kind)}: one of ${MACHINE_KINDS.join(', ')}`);
    if (!PLACES.includes(x.at)) bad(it, 'at', `${JSON.stringify(x.at)}: one of ${PLACES.join(', ')}`);
    return x;
  });
  M.buildings = declare('building', DEFAULTS.building);
  M.roles = declare('role', { wage: 1 }, (x, it) => { if (x.work && !WORKS.includes(x.work)) bad(it, 'work', `${JSON.stringify(x.work)}: one of ${WORKS.join(', ')}`); return x; });
  M.toggles = declare('toggle', { default: true });
  M.presets = declare('preset', { toggles: {}, scales: {} }, (x, it) => {
    for (const k of Object.keys(x.toggles || {})) if (!M.toggles[k]) bad(it, 'toggles', `unknown toggle ${k}`);
    return x;
  });
  M.scenarios = declare('scenario', {}, (x, it) => {
    if (!isObj(x.massif) || !Array.isArray(x.massif.size) || x.massif.size.length !== 3) { bad(it, 'massif', 'needs massif.size = [width, depth, height] in metres'); return null; }
    for (const e of list(x.massif.event)) {
      if (e.rock && !M.rocks[e.rock]) bad(it, 'massif', `event ${e.do}: unknown rock ${e.rock}`);
      if (e.host && !M.rocks[e.host]) bad(it, 'massif', `event ${e.do}: unknown rock ${e.host}`);
      if (e.ore && !M.ores[e.ore]) bad(it, 'massif', `event ${e.do}: unknown ore ${e.ore}`);
    }
    for (const r of list(x.rule)) {
      if (!RULE_KINDS.includes(r.kind)) bad(it, 'rule', `${JSON.stringify(r.kind)}: one of ${RULE_KINDS.join(', ')}`);
      if (!r.id || !r.cite) bad(it, 'rule', `rule ${r.kind}: needs an id and a cite (where DATA.md gives its source)`);
    }
    for (const g of list(x.goal)) if (!GOAL_KINDS.includes(g.kind)) bad(it, 'goal', `${JSON.stringify(g.kind)}: one of ${GOAL_KINDS.join(', ')}`);
    // A scenario may name the machines, works, trades and products it offers (all, when it does not).
    for (const [k, table] of [['machines', 'machines'], ['buildings', 'buildings'], ['roles', 'roles'], ['products', 'products']]) for (const id of list(x[k])) if (!M[table]?.[id]) bad(it, k, `unknown ${k.slice(0, -1)} ${id}`);
    return { ...x, rule: list(x.rule), goal: list(x.goal), massif: { ...x.massif, event: list(x.massif.event) } };
  });
  if (!Object.keys(M.scenarios).length) errors.push('mine.toml: no [[scenario]]');
  M.texts = {};
  for (const lang of M.languages) {
    try {
      const text = await read(`i18n/${lang}.toml`);
      const flat = {};
      const walk = (o, p) => { for (const [k, v] of Object.entries(o)) { const key = p ? `${p}.${k}` : k; if (isObj(v)) walk(v, key); else flat[key] = v; } };
      walk(parseToml(text, `i18n/${lang}.toml`).value, '');
      M.texts[lang] = flat;
    } catch (e) { if (!/ENOENT|404/.test(String(e.message))) errors.push(String(e.message)); }
  }
  if (errors.length) throw new MineGameError(errors);
  return M;
}
