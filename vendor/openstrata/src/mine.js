// A mine, worked month by month: OpenStrata's engine for games about mining (src/engine.js is the
// one for excavations). The mountain comes from its history (src/rock.js); the player works one
// section of it, a vertical slice through the massif, cell by cell (a cell is a voxel's square
// in the slice; it stands for `strike` metres of the vein behind it). Everything here is pure and
// seeded: a mine is its scenario, seed, options and commands, and replays to the same fingerprint.
//
// What a month does, in order (monthStep): the air in the workings (src/air.js); the miners at
// each heading dig as far as their numbers, the rock, the air, their morale and the shifts allow,
// opening cells, taking ore, revealing the rock beside them, breaking into old workings; ore is
// carried and wound to the surface; dressed and smelted into metals; the water comes in and the
// pumps and adits take it away (src/fluids.js); timber ages and untimbered ground falls
// (src/support.js); wages, food, fodder and upkeep are paid; prices drift; the partners are
// called for their contributions or paid their dividends; the mining code's rules are applied;
// the venture ends at the scenario's last year, or sooner.
//
// The mining code's rules are kinds the engine knows (RULE_KINDS in src/minegame.js), each
// switched on by a scenario's `[[scenario.rule]]` with its numbers and where its source is.
import { seedFrom, rand, randInt } from './rng.js';
import { generateMassif, ROCK_GRID } from './rock.js';
import { regions, distances, neighbours } from './workings.js';
import { waterStep, resettle } from './fluids.js';
import { airField } from './air.js';
import { fallChance, ageTimber } from './support.js';
import { heatField } from './heat.js';
import { fingerprint as fnv } from './fingerprint.js';
import { WORKINGS } from './minegame.js';

export const MINE_SAVE_VERSION = 1;
const K = { none: 0 };
WORKINGS.forEach((w, i) => { K[w] = i + 1; });
K.old = WORKINGS.length + 1;
export const KIND_OF = ['none', ...WORKINGS, 'old'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = (x) => Math.round(x * 100) / 100;

/** The economy a mine runs on: the game's, with its scenario's `economy` over it (tables merged a level deep). */
const ECO = new WeakMap();
export function ecoOf(M, st) {
  const S = M.scenarios[st.scenario];
  let e = ECO.get(S);
  if (!e) {
    e = { ...M.economy };
    for (const [k, v] of Object.entries(S.economy || {})) e[k] = v && typeof v === 'object' && !Array.isArray(v) && e[k] && typeof e[k] === 'object' ? { ...e[k], ...v } : v;
    ECO.set(S, e);
  }
  return e;
}

/** The toggles and scales of a preset with overrides: { toggles, scales }. */
export function resolveMineToggles(M, preset, over = {}) {
  const p = M.presets[preset] || null;
  const toggles = {};
  for (const [id, t] of Object.entries(M.toggles)) toggles[id] = !!t.default;
  if (p) Object.assign(toggles, p.toggles);
  for (const [k, v] of Object.entries(over || {})) if (k in toggles) toggles[k] = !!v;
  const scales = { water: 1, air: 1, collapse: 1, price: 1, volatility: 1, wages: 1, ...(p?.scales || {}) };
  return { toggles, scales };
}

/** The scenario's massif options from a mine's options (a link's mountains and peaks, a deeper shift). */
export function massifOptions(st) {
  const o = st.opts || {};
  const mountains = clamp(Number(o.mountains) || 0, 0, 6); const peaks = clamp(Number(o.peaks) || 0, 0, 6); const depth = clamp(Number(o.depth) || 0, 0, 30);
  return { fantasy: !!st.toggles.fantasy || !!st.fantasy, scale: { width: 1 + mountains * 0.04, height: 1 + mountains * 0.05 + peaks * 0.1 + depth * 0.02 }, hard: peaks * 0.12 + mountains * 0.03 };
}

/**
 * A new mine. `opts`: { scenario, seed, preset, toggles (overrides), opts: { mountains, peaks, depth }
 * (from a link), meta (where it came from: kept in the save, not used by the rules) }.
 */
export function createMine(M, opts = {}) {
  const scenario = opts.scenario || Object.keys(M.scenarios)[0];
  if (!M.scenarios[scenario]) throw new Error(`no scenario ${scenario}`);
  const { toggles, scales } = resolveMineToggles(M, opts.preset, opts.toggles);
  const st = { v: MINE_SAVE_VERSION, grid: ROCK_GRID, scenario, seed: String(opts.seed ?? 'argentiera'), preset: opts.preset || null, toggles, scales, opts: { ...(opts.opts || {}) }, meta: opts.meta || null, cmds: [] };
  init(M, st);
  return st;
}

function init(M, st) {
  const S = M.scenarios[st.scenario];
  // A fantasy scenario is the fantasy massif whatever the toggles say.
  if (S.fantasy) st.fantasy = true;
  const mo = massifOptions(st);
  const MS = generateMassif(M, S.massif, st.seed, mo);
  const g = { nx: MS.nx, ny: 1, nz: MS.nz };
  const nc = g.nx * g.nz;
  const Y = clamp(M.game.section, 0, MS.ny - 1);
  Object.defineProperty(st, 'massif', { value: MS, enumerable: false, writable: true, configurable: true });
  Object.defineProperty(st, 'g', { value: g, enumerable: false, writable: true, configurable: true });
  st.Y = Y;
  st.rng = seedFrom(`${st.seed}|mine|${st.scenario}`);
  st.month = 0; st.ended = null;
  st.open = new Uint8Array(nc); st.kind = new Uint8Array(nc); st.rubble = new Uint8Array(nc); st.timber = new Uint8Array(nc);
  st.water = new Float32Array(nc); st.known = new Uint8Array(nc); st.mined = new Uint8Array(nc); st.taken = new Float32Array(nc); st.air = new Float32Array(nc).fill(1);
  st.warded = new Uint8Array(nc); st.heat = new Float32Array(nc); st.awake = 0; st.awakeMax = 0; st.cursed = 0; st.monthCells = 0;
  st.plans = []; st.machines = []; st.buildings = {}; st.nextId = 1;
  const eco = ecoOf(M, st);
  st.staff = {}; for (const r of Object.keys(M.roles)) st.staff[r] = 0;
  st.horses = 0; st.roster = []; st.memorial = []; st.injured = 0;
  st.pay = 1; st.food = 1; st.shifts = activeRule(M, st, 'two_shifts') ? 2 : 1; st.morale = 0.7; st.grief = 0; st.owed = []; st.started = 0;
  st.treasury = eco.treasury ?? 200; st.purse = eco.purse ?? 100;
  st.stock = { under: blankLoad(), surface: blankLoad(), products: {} };
  for (const p of Object.keys(M.products)) st.stock.products[p] = 0;
  st.prices = {}; for (const [p, d] of Object.entries(M.products)) st.prices[p] = r2(d.price * (st.scales.price || 1));
  st.priceLog = [];
  st.totals = { produced: {}, sold: {}, revenue: 0, costs: 0, wages: 0, dividends: 0, calls: 0, bought: 0, fines: 0, commune: 0, monthsWorked: 0, deaths: 0, injuries: 0, collapses: 0, floods: 0, cellsDug: 0, drainCells: 0, deepest: 0, prospects: 0 };
  for (const p of Object.keys(M.products)) { st.totals.produced[p] = 0; st.totals.sold[p] = 0; }
  st.log = []; st.lastWork = 0; st.unpaid = 0; st.flags = {};
  // Shares: the pit's partnership (when the toggle is on).
  const sh = S.shares || {};
  st.shares = { total: st.toggles.shares ? sh.total ?? 1 : 1, mine: st.toggles.shares ? sh.mine ?? 1 : 1, partners: [], forfeited: 0, calls: [], price: sh.price ?? 10 };
  if (st.toggles.shares) {
    let left = st.shares.total - st.shares.mine; let k = 0;
    const names = sh.partners || [];
    // As many partners as there are names at most: each holds enough that the names go round.
    while (left > 0) { const n = Math.min(left, Math.max(Math.ceil(left / Math.max(1, names.length - k)), 1 + randInt(st, Math.max(1, sh.most ?? 4)))); st.shares.partners.push({ name: names[k % Math.max(1, names.length)] || `socius ${k + 1}`, shares: n, reliability: r2(0.75 + rand(st) * 0.22), owed: 0 }); left -= n; k++; }
  }
  // The surface is known; so are outcrops (ore at the surface) and the old workings' mouths.
  for (let x = 0; x < g.nx; x++) {
    const zt = topAt(st, x);
    for (let z = Math.max(0, zt - 1); z < zt; z++) st.known[x + g.nx * z] = 1;
  }
  for (const o of MS.olds) { const [x, z] = o.cells[0]; if (z >= topAt(st, x) - 2) st.known[x + g.nx * z] = 1; }
  st.goals = (S.goal || []).map((gl) => ({ id: gl.id, kind: gl.kind, target: gl.target, ...(gl.product ? { product: gl.product } : {}), met: false }));
  st.events = [];
  // Old workings are open from the start, but unknown: they open to the player when broken into.
  st.oldOpen = new Uint8Array(nc);
  for (const o of MS.olds) for (const [x, z] of o.cells) { const c = x + g.nx * z; st.oldOpen[c] = o.id; if (o.flooded && st.toggles.water !== false) st.water[c] = 1; }
  // Old pits that open at the surface are there to see from the first day (their mouths, and
  // the water standing in them): the old miners sank them on the outcrop.
  for (const o of MS.olds) {
    const [x0, z0] = o.cells[0];
    if (o.kind !== 'pits' || z0 < topAt(st, x0) - 1) continue;
    for (const [x, z] of o.cells) { const c = x + g.nx * z; st.open[c] = 1; st.kind[c] = K.old; st.known[c] = 2; }
    o.seen = true;
  }
  // Hiring the scenario's first crew.
  for (const [role, n] of Object.entries(S.start?.staff || {})) hireN(M, st, role, n);
  st.horses = S.start?.horses ?? 0;
  st.startPurse = st.purse; st.startTreasury = st.treasury;
  return st;
}

const blankLoad = () => ({ t: 0, metals: {} });
function addLoad(a, b, f = 1) { a.t += b.t * f; for (const [k, v] of Object.entries(b.metals)) a.metals[k] = (a.metals[k] || 0) + v * f; }
function takeLoad(a, t) {
  if (a.t <= 0 || t <= 0) return blankLoad();
  const f = Math.min(1, t / a.t); const out = { t: a.t * f, metals: {} };
  for (const [k, v] of Object.entries(a.metals)) { out.metals[k] = v * f; a.metals[k] = v * (1 - f); }
  a.t -= out.t; return out;
}

// ---------------------------------------------------------------------------------------------
// The section's cells.

export const cellOf = (st, x, z) => x + st.g.nx * z;
export const xzOf = (st, c) => [c % st.g.nx, Math.floor(c / st.g.nx)];
const mIndex = (st, x, z) => x + st.massif.nx * (st.Y + st.massif.ny * z);
/** The surface's height over column x of the section (the first cell of air). */
export const topAt = (st, x) => st.massif.top[x + st.massif.nx * st.Y];
/** The water table's height over column x (in cells). */
export const tableAt = (st, x) => st.massif.table[x + st.massif.nx * st.Y];
export const inRock = (st, x, z) => x >= 0 && z >= 0 && x < st.g.nx && z < topAt(st, x);
/** A cell's rock id, ore id and grade (0 to 1), oxidised: what the massif holds there. */
export function cellRock(M, st, x, z) {
  const i = mIndex(st, x, z); const MS = st.massif;
  return { rock: MS.rockIds[MS.rock[i]] || null, ore: MS.ore[i] ? MS.oreIds[MS.ore[i]] : null, grade: MS.grade[i] / 255, ox: !!MS.ox[i], wet: !!MS.wet[i] };
}
const rockDef = (M, st, c) => { const [x, z] = xzOf(st, c); return M.rocks[st.massif.rockIds[st.massif.rock[mIndex(st, x, z)]]] || null; };
/** Whether a cell is open to the air outside: a shaft's collar, an adit's mouth. */
export function isPortal(st, c) {
  if (!st.open[c]) return false;
  const [x, z] = xzOf(st, c);
  if (z + 1 >= topAt(st, x)) return true;
  if (x > 0 && z >= topAt(st, x - 1)) return true;
  if (x < st.g.nx - 1 && z >= topAt(st, x + 1)) return true;
  return false;
}
const cellM = (M) => M.game.voxel;
const cellVol = (M) => M.game.voxel * M.game.voxel * M.game.strike;
const cellTonnes = (M) => cellVol(M) * M.game.density;

/** A cell's ore as a load: tonnes and metals (product units' kilograms, gems as counts). */
function cellLoad(M, st, c) {
  const [x, z] = xzOf(st, c); const cr = cellRock(M, st, x, z); const t = cellTonnes(M);
  const L = { t, metals: {} };
  if (!cr.ore) return L;
  const od = M.ores[cr.ore];
  for (const [p, perT] of Object.entries(od.yield || {})) L.metals[p] = (perT * cr.grade * t) / 1000;   // kg (yield in g per tonne at the richest grade)
  return L;
}

// ---------------------------------------------------------------------------------------------
// Plans: a working laid out from one cell to another.

/** The cells of a working of kind `kind` from [x0, z0] toward [x1, z1], or { error }. */
export function planPath(M, st, kind, from, to) {
  const { nx } = st.g;
  const [x0, z0] = from; const [x1, z1] = to || from;
  const cells = [];
  const ok = (x, z) => inRock(st, x, z);
  const nearOpen = (x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => x + dx >= 0 && x + dx < nx && z + dz >= 0 && st.open[cellOf(st, x + dx, z + dz)]);
  if (kind === 'shaft' || kind === 'air') {
    const zt = topAt(st, x0) - 1;
    const zb = Math.max(1, Math.min(z1, zt));
    for (let z = zt; z >= zb; z--) cells.push(cellOf(st, x0, z));
  } else if (kind === 'adit' || kind === 'drain') {
    if (!ok(x0, z0)) return { error: 'not-rock' };
    const mouth = z0 >= topAt(st, x0 - 1 < 0 ? x0 : x0 - 1) || z0 >= topAt(st, x0 + 1 >= nx ? x0 : x0 + 1) || z0 + 1 >= topAt(st, x0);
    if (!mouth) return { error: 'adit-mouth' };
    const d = x1 >= x0 ? 1 : -1;
    for (let x = x0; d > 0 ? x <= x1 : x >= x1; x += d) { if (!ok(x, z0)) { if (cells.length) break; continue; } cells.push(cellOf(st, x, z0)); }
  } else if (kind === 'drift') {
    const c0 = cellOf(st, x0, z0);
    if (!st.open[c0] && !nearOpen(x0, z0)) return { error: 'not-connected' };
    const d = x1 >= x0 ? 1 : -1;
    for (let x = x0; d > 0 ? x <= x1 : x >= x1; x += d) { if (!ok(x, z0)) break; cells.push(cellOf(st, x, z0)); }
  } else if (kind === 'raise') {
    const c0 = cellOf(st, x0, z0);
    if (!st.open[c0] && !nearOpen(x0, z0)) return { error: 'not-connected' };
    const d = z1 >= z0 ? 1 : -1;
    for (let z = z0; d > 0 ? z <= z1 : z >= z1; z += d) { if (!ok(x0, z) || z < 1) break; cells.push(cellOf(st, x0, z)); }
  } else if (kind === 'stope') {
    const xa = Math.min(x0, x1); const xb = Math.max(x0, x1); const za = Math.min(z0, z1); const zb = Math.max(z0, z1);
    if ((xb - xa + 1) * (zb - za + 1) > 80) return { error: 'too-big' };
    const box = [];
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) { const q = cellOf(st, x, z); if (ok(x, z) && z >= 1 && !st.oldOpen[q] && st.taken[q] < 0.99) box.push(q); }
    if (!box.some((c) => { const [x, z] = xzOf(st, c); return st.open[c] || nearOpen(x, z); })) return { error: 'not-connected' };
    // Dug outward from the workings: nearest first.
    const open2 = st.open.slice(); for (const c of box) open2[c] = 1;
    const src = []; for (const c of box) { const [x, z] = xzOf(st, c); if (st.open[c] || nearOpen(x, z)) src.push(c); }
    const d = distances(st.g, open2, src);
    box.sort((a, b) => d[a] - d[b] || a - b);
    cells.push(...box.filter((c) => d[c] !== Infinity));
  } else return { error: 'kind' };
  const todo = cells.filter((c) => !cellDone(st, kind, c));
  if (!todo.length) return { error: 'nothing' };
  if (cells.length > (M.game.max_plan ?? 64)) return { error: 'too-long' };
  const bnd = kind === 'drain' && activeRule(M, st, 'drain_share') ? null : boundaryHit(M, st, cells);
  if (bnd) return { error: 'boundary', neighbour: bnd };
  return { cells };
}

function boundaryHit(M, st, cells) {
  const rule = activeRule(M, st, 'boundary');
  if (!rule) return null;
  const S = M.scenarios[st.scenario];
  // The distance kept from a neighbour's pit (in cells), and a smaller one deeper down (rule.deep below rule.below metres).
  const margin = (c) => { const [x, z] = xzOf(st, c); const deep = rule.deep !== undefined && (topAt(st, x) - z) * cellM(M) > (rule.below ?? Infinity); return Math.round((deep ? rule.deep : rule.metres ?? 0) / cellM(M)); };
  for (const nb of S.neighbours || []) {
    const xa = Math.floor(nb.from * st.g.nx); const xb = Math.ceil(nb.to * st.g.nx);
    if (cells.some((c) => { const x = c % st.g.nx; const m = margin(c); return x >= xa - m && x <= xb + m; })) return nb.name;
  }
  return null;
}
/** The neighbouring pits' claims in cells: [{ name, from, to }] (x columns, the boundary's margin not included). */
export function claims(M, st) {
  const S = M.scenarios[st.scenario];
  return (S.neighbours || []).map((nb) => ({ name: nb.name, from: Math.floor(nb.from * st.g.nx), to: Math.ceil(nb.to * st.g.nx) }));
}
// ---------------------------------------------------------------------------------------------
// Trades: what each role does (`work`), how many there are of each kind, and their traits.
const WORK_OF = { miner: 'dig', carrier: 'carry', pumpman: 'machines', smelter: 'smelt' };
export const workOf = (M, id) => M.roles[id]?.work || WORK_OF[id] || 'dig';
/** Hands at a kind of work (each role's `skill` counts: a gnome at the machines is worth more than one). */
export function staffOf(M, st, work, skill = false) { let n = 0; for (const [id, d] of Object.entries(M.roles)) if (workOf(M, id) === work) n += (st.staff[id] || 0) * (skill ? d.skill ?? 1 : 1); return n; }
/** The role a kind of work's accident falls on (the most numerous), or null. */
function roleFor(M, st, work) { let best = null; for (const id of Object.keys(M.roles)) if (workOf(M, id) === work && (st.staff[id] || 0) > 0 && (!best || st.staff[id] > st.staff[best])) best = id; return best; }
/** The share-weighted average of a trait among the hands at a kind of work. */
function traitOf(M, st, work, key, dflt) { let n = 0; let v = 0; for (const [id, d] of Object.entries(M.roles)) if (workOf(M, id) === work) { const k = st.staff[id] || 0; n += k; v += k * Number(d[key] ?? dflt); } return n ? v / n : dflt; }
/** Whether a scenario offers a machine, work, trade or product (all, when it names none). */
export const offered = (M, st, kind, id) => { const L = M.scenarios[st.scenario][kind]; return !Array.isArray(L) || L.includes(id); };

export const activeRule = (M, st, kind) => (st.toggles.rules === false ? null : (M.scenarios[st.scenario].rule || []).find((r) => r.kind === kind) || null);

/** An estimate of a plan: { cells, months (at its crew), cost of timber }. */
export function planEstimate(M, st, cells, crew = 2, kind = 'drift') {
  let work = 0; let n = 0;
  for (const c of cells) if (!cellDone(st, kind, c)) { work += cellCost(M, st, kind, c, 0); n++; }
  const perMonth = Math.max(0.01, crew * digRate(M, st));
  return { cells: n, months: Math.ceil((work / perMonth) * 10) / 10, timber: n * (ecoOf(M, st).timber_cost ?? 1) };
}
/** How much of a cell a working of this kind takes (a stope takes all of it; a heading is narrower than the cell). */
export const volumeOf = (M, kind) => (M.game.volume?.[kind] ?? (kind === 'stope' ? 1 : 0.3));
/** Whether a plan's cell is done: open (a heading), or all taken (a stope). */
export const cellDone = (st, kind, c) => (kind === 'stope' ? st.taken[c] >= 0.99 : !!st.open[c]);
/** The work in a cell for a plan, in miner-months at a rate of one: its rock's hardness, the part of it the working takes, the hoisting of a shaft's spoil. */
function cellCost(M, st, kind, c, fire) {
  if (st.rubble[c]) return 0.4 * volumeOf(M, kind);
  const rd = rockDef(M, st, c);
  const hard = (rd?.hardness ?? 1) + massifOptions(st).hard;
  const part = kind === 'stope' ? Math.max(0.05, 1 - st.taken[c]) : volumeOf(M, kind);
  let cost = hard * part * (kind === 'shaft' || kind === 'air' ? M.game.hoist ?? 1.3 : 1);
  if (fire && (rd?.hardness ?? 1) >= 1.2) cost *= fire;
  return cost;
}
/** Cells a miner digs in a month in rock of hardness 1, before air, morale and shifts. */
const digRate = (M, st) => (ecoOf(M, st).dig ?? 2) / cellM(M) * (ecoOf(M, st).workdays ?? 1);

// ---------------------------------------------------------------------------------------------
// People.

function nameOf(M, st) {
  const N = M.scenarios[st.scenario].names || {};
  const given = N.given || ['Bindo']; const fathers = N.fathers || given;
  const fmt = N.format || '{given} di {father}';
  return fmt.replace('{given}', given[randInt(st, given.length)]).replace('{father}', fathers[randInt(st, fathers.length)]);
}
function hireN(M, st, role, n) {
  for (let k = 0; k < n; k++) { st.roster.push({ n: st.nextId++, name: nameOf(M, st), role, since: st.month }); st.staff[role] = (st.staff[role] || 0) + 1; }
}
function leave(st, role, n, why, cell = null, M = null) {
  const out = [];
  if (!role) return out;
  for (let k = 0; k < n; k++) {
    const idx = st.roster.map((p, i) => [p, i]).filter(([p]) => p.role === role);
    if (!idx.length) break;
    const [p, i] = idx[why === 'fired' || why === 'quit' ? idx.length - 1 : randInt(st, idx.length)];
    st.roster.splice(i, 1); st.staff[role]--; out.push(p);
    if (why === 'death') st.memorial.push({ name: p.name, role: p.role, month: st.month, cause: cell?.cause || 'accident', where: cell?.where || null });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Commands.

function logE(st, k, a = {}, level = 'info', pause = false) { const e = { m: st.month, k, a, level }; if (pause) e.pause = true; st.log.push(e); st.events.push(e); if (st.log.length > 400) st.log.splice(0, st.log.length - 400); return e; }
function spend(M, st, lire, what) { st.treasury = r2(st.treasury - lire); st.totals.costs = r2(st.totals.costs + lire); if (what) st.totals[what] = r2((st.totals[what] || 0) + lire); }

/**
 * Applies a command to a mine; returns { ok, ... } or { ok: false, why }. A command that is
 * refused changes nothing and is not recorded; one that is applied is, for the replay.
 */
export function mineAct(M, st, c) {
  if (st.ended && c.t !== 'noop') return { ok: false, why: 'ended' };
  st.events = [];
  const r = apply(M, st, c);
  if (r.ok) st.cmds.push(c);
  return r;
}

function apply(M, st, c) {
  const S = M.scenarios[st.scenario];
  switch (c.t) {
    case 'month': return { ok: true, ...monthStep(M, st) };
    case 'plan': {
      if (!WORKINGS.includes(c.kind)) return { ok: false, why: 'kind' };
      const p = planPath(M, st, c.kind, c.from, c.to);
      if (p.error) return { ok: false, why: p.error, neighbour: p.neighbour };
      const plan = { id: st.nextId++, kind: c.kind, cells: p.cells, i: 0, prog: 0, crew: clamp(Math.round(c.crew ?? 2), 0, 40), timber: !!c.timber, fire: !!c.fire, state: 'active', why: null };
      // Old workings on its way are cleaned out and become part of it (an old pit's mouth, a shaft's collar).
      for (const q of p.cells) if (st.open[q] && st.kind[q] === K.old) st.kind[q] = K[c.kind];
      st.plans.push(plan);
      return { ok: true, plan: plan.id };
    }
    case 'cancel': { const p = st.plans.find((q) => q.id === c.plan && q.state !== 'done'); if (!p) return { ok: false, why: 'no-plan' }; p.state = 'done'; p.why = 'cancelled'; p.cancelled = true; return { ok: true }; }
    case 'crew': { const p = st.plans.find((q) => q.id === c.plan && q.state !== 'done'); if (!p) return { ok: false, why: 'no-plan' }; p.crew = clamp(Math.round(c.n), 0, 40); return { ok: true }; }
    case 'autotimber': { const p = st.plans.find((q) => q.id === c.plan); if (!p) return { ok: false, why: 'no-plan' }; p.timber = !!c.on; return { ok: true }; }
    case 'fire': { const p = st.plans.find((q) => q.id === c.plan); if (!p) return { ok: false, why: 'no-plan' }; p.fire = !!c.on; return { ok: true }; }
    case 'timber': {
      const cells = (c.cells || []).filter((q) => Number.isInteger(q) && st.open[q] && st.timber[q] < 60 && !st.oldOpen[q]);
      if (!cells.length) return { ok: false, why: 'nothing' };
      const cost = cells.length * (ecoOf(M, st).timber_cost ?? 1);
      spend(M, st, cost, 'timberCost');
      for (const q of cells) st.timber[q] = 100;
      return { ok: true, cells: cells.length, cost };
    }
    case 'machine': {
      const d = M.machines[c.type];
      if (!d) return { ok: false, why: 'type' };
      if (d.fantasy === true && !st.toggles.fantasy) return { ok: false, why: 'type' };
      if (d.toggle && st.toggles[d.toggle] === false) return { ok: false, why: 'type' };
      if (!offered(M, st, 'machines', c.type)) return { ok: false, why: 'type' };
      const q = c.cell;
      if (!Number.isInteger(q) || !st.open[q]) return { ok: false, why: 'not-open' };
      const why = placeProblem(M, st, d, q);
      if (why) return { ok: false, why };
      if (st.machines.some((m) => m.cell === q && M.machines[m.type].kind === d.kind)) return { ok: false, why: 'taken' };
      const vote = majority(M, st, d.cost);
      if (vote) return { ok: false, why: 'vote', ...vote };
      const strap = d.kind === 'winder' && activeRule(M, st, 'hoist_strap') ? activeRule(M, st, 'hoist_strap').cost ?? 0 : 0;
      spend(M, st, d.cost + strap, 'machineCost');
      st.machines.push({ n: st.nextId++, type: c.type, cell: q });
      return { ok: true };
    }
    case 'unmachine': { const k = st.machines.findIndex((m) => m.n === c.n); if (k < 0) return { ok: false, why: 'no-machine' }; st.machines.splice(k, 1); return { ok: true }; }
    case 'hire': {
      if (!M.roles[c.role] || !offered(M, st, 'roles', c.role)) return { ok: false, why: 'role' };
      const n = clamp(Math.round(c.n ?? 1), 1, 50);
      if (st.roster.length + n > (ecoOf(M, st).max_staff ?? 120)) return { ok: false, why: 'too-many' };
      hireN(M, st, c.role, n); return { ok: true };
    }
    case 'fire': { if (!M.roles[c.role]) return { ok: false, why: 'role' }; const n = clamp(Math.round(c.n ?? 1), 1, 50); if (!st.staff[c.role]) return { ok: false, why: 'nobody' }; leave(st, c.role, n, 'fired'); return { ok: true }; }
    case 'horses': {
      const n = clamp(Math.round(c.n), 0, 40);
      if (n > st.horses) spend(M, st, (n - st.horses) * (ecoOf(M, st).horse ?? 10), 'horseCost');
      st.horses = n; return { ok: true };
    }
    case 'pay': { const lv = Number(c.level); if (![0.8, 1, 1.25].includes(lv)) return { ok: false, why: 'level' }; st.pay = lv; return { ok: true }; }
    case 'food': { const lv = Number(c.level); if (![0, 1, 2].includes(lv)) return { ok: false, why: 'level' }; st.food = lv; return { ok: true }; }
    case 'shifts': { const n = Number(c.n); if (n !== 1 && n !== 2) return { ok: false, why: 'level' }; st.shifts = n; return { ok: true }; }
    case 'build': {
      const d = M.buildings[c.id]; if (!d || !offered(M, st, 'buildings', c.id)) return { ok: false, why: 'building' };
      if (st.buildings[c.id]) return { ok: false, why: 'built' };
      if (d.needs && !st.buildings[d.needs]) return { ok: false, why: 'needs', needs: d.needs };
      if (d.fantasy === true && !st.toggles.fantasy) return { ok: false, why: 'building' };
      const vote = majority(M, st, d.cost);
      if (vote) return { ok: false, why: 'vote', ...vote };
      spend(M, st, d.cost, 'buildCost'); st.buildings[c.id] = { since: st.month }; return { ok: true };
    }
    case 'sell': return sell(M, st, c.product, c.qty);
    case 'prospect': return prospect(M, st, c);
    case 'buyshare': {
      if (!st.toggles.shares || st.shares.forfeited < 1) return { ok: false, why: 'no-share' };
      const price = st.shares.price;
      if (st.purse < price) return { ok: false, why: 'purse' };
      st.purse = r2(st.purse - price); st.treasury = r2(st.treasury + price); st.shares.forfeited--; st.shares.mine++; st.totals.bought = r2(st.totals.bought + price);
      logE(st, 'share.bought', { price }); return { ok: true };
    }
    case 'ward': {
      if (!st.toggles.fantasy && !st.fantasy) return { ok: false, why: 'fantasy' };
      const q = c.cell; if (!Number.isInteger(q) || !st.open[q] || !st.massif.creature[mIndex(st, ...xzOf(st, q))]) return { ok: false, why: 'no-creatures' };
      const reg = regions(st.g, st.open).label; const id = reg[q]; let n = 0;
      for (let i = 0; i < st.open.length; i++) if (reg[i] === id && st.massif.creature[mIndex(st, ...xzOf(st, i))]) { st.warded[i] = 1; n++; }
      spend(M, st, ecoOf(M, st).ward ?? 5, 'wardCost'); logE(st, 'fantasy.warded', { n }); return { ok: true };
    }
    case 'close': { endMine(M, st, 'closed'); return { ok: true }; }
    case 'autosell': { st.flags.autosell = !!c.on; return { ok: true }; }
    case 'offering': {
      // Gifts to the deep (a fantasy's): the awakening falls back.
      const A = M.scenarios[st.scenario].awakening;
      if (!A || st.toggles.awakening === false) return { ok: false, why: 'no-awakening' };
      const cost = A.offering_cost ?? 10;
      if (st.treasury < cost) return { ok: false, why: 'purse' };
      spend(M, st, cost, 'offerings'); st.awake = Math.max(0, r2(st.awake - (A.offering ?? 10)));
      logE(st, 'awake.offering', { n: Math.round(st.awake) }, 'info'); return { ok: true };
    }
    case 'noop': return { ok: true };
    default: return { ok: false, why: 'command' };
  }
}

/**
 * The partners' vote on a costly work (the majority rule): null when it passes, else { have, need }
 * (shares). The player's shares vote yes; a partner votes yes when the chest can bear the cost
 * without a call, or when it trusts the pit (its reliability). Deterministic: no draw.
 */
export function majority(M, st, cost) {
  const r = activeRule(M, st, 'majority');
  if (!r || !st.toggles.shares || cost < (r.cost ?? 0)) return null;
  const need = Math.ceil(st.shares.total * (r.share ?? 0.75));
  let have = st.shares.mine;
  const reserve = M.scenarios[st.scenario].shares?.reserve ?? 100;
  for (const p of st.shares.partners) if (p.shares > 0 && (st.treasury - cost >= reserve * 0.5 || p.reliability >= 0.9)) have += p.shares;
  return have >= need ? null : { have, need };
}

/** Why a machine cannot stand in a cell (null when it can). */
export function placeProblem(M, st, d, q) {
  const k = KIND_OF[st.kind[q]];
  const [x, z] = xzOf(st, q);
  if (d.at === 'collar' && !((k === 'shaft' || k === 'air') && z + 1 >= topAt(st, x))) return 'collar';
  if (d.at === 'shaft' && !['shaft', 'air', 'raise'].includes(k)) return 'shaft';
  if (d.at === 'portal' && !isPortal(st, q)) return 'portal';
  if (d.needs === 'stream' && !M.scenarios[st.scenario].stream) return 'stream';
  return null;
}

function sell(M, st, product, qty) {
  if (product === 'ore') {
    const S = st.stock.surface; if (S.t <= 0.01) return { ok: false, why: 'nothing' };
    let v = 0; for (const [p, kg] of Object.entries(S.metals)) v += (kg / M.products[p].unit_kg) * st.prices[p];
    v = r2(v * (ecoOf(M, st).raw_ore ?? 0.3));
    if (activeRule(M, st, 'ore_sale')) v = r2(v * (activeRule(M, st, 'ore_sale').factor ?? 1));
    st.stock.surface = blankLoad(); st.treasury = r2(st.treasury + v); st.totals.revenue = r2(st.totals.revenue + v);
    logE(st, 'sold.ore', { lire: v }); return { ok: true, lire: v };
  }
  if (!M.products[product]) return { ok: false, why: 'product' };
  const have = st.stock.products[product];
  const n = qty === 'all' || qty === undefined ? have : Math.min(have, Number(qty));
  if (!(n > 0.001)) return { ok: false, why: 'nothing' };
  const v = r2(n * st.prices[product]);
  st.stock.products[product] = r2(have - n); st.treasury = r2(st.treasury + v); st.totals.revenue = r2(st.totals.revenue + v); st.totals.sold[product] = r2(st.totals.sold[product] + n);
  logE(st, 'sold.product', { product, n: r2(n), lire: v });
  return { ok: true, lire: v };
}

/** Prospecting: a walk over the hillside for signs, the dowsing rod, a trial pit, an assay. */
function prospect(M, st, c) {
  const P = ecoOf(M, st).prospect || {};
  const { nx } = st.g;
  st.totals.prospects++;
  if (c.kind === 'survey' || c.kind === 'dowse') {
    if (st.flags[c.kind]) return { ok: false, why: 'done' };
    spend(M, st, P[c.kind] ?? 2, 'prospectCost'); st.flags[c.kind] = true;
    const signs = [];
    for (let x = 1; x < nx - 1; x++) {
      const zt = topAt(st, x);
      let ore = 0; for (let z = Math.max(0, zt - Math.round(10 / cellM(M))); z < zt; z++) if (st.massif.ore[mIndex(st, x, z)]) ore++;
      // The survey reads the ground (stained rock, springs, what grows): what is there shows, often.
      // The rod (Agricola thought it worthless, Book II) twitches where it will.
      const hit = c.kind === 'survey' ? ore > 0 && rand(st) < 0.65 : rand(st) < 0.12;
      if (hit) { signs.push(x); st.known[x + nx * (zt - 1)] = Math.max(st.known[x + nx * (zt - 1)], 1); }
    }
    st.flags[`${c.kind}Signs`] = signs;
    logE(st, `prospect.${c.kind}`, { n: signs.length });
    return { ok: true, signs };
  }
  if (c.kind === 'pit') {
    const x = clamp(Math.round(c.x), 0, nx - 1); const zt = topAt(st, x);
    spend(M, st, P.pit ?? 4, 'prospectCost');
    const depth = Math.round((P.pit_depth ?? 6) / cellM(M));
    let found = 0;
    for (let z = zt - 1; z >= Math.max(0, zt - depth); z--) for (let dx = -1; dx <= 1; dx++) { if (x + dx < 0 || x + dx >= nx) continue; const q = cellOf(st, x + dx, z); if (!st.known[q]) st.known[q] = 1; if (st.massif.ore[mIndex(st, x + dx, z)]) found++; }
    logE(st, 'prospect.pit', { x, found });
    return { ok: true, found };
  }
  if (c.kind === 'lantern') {
    // A delver's lantern (a fantasy's): ore within its reach of the workings shows.
    spend(M, st, P.lantern ?? 5, 'prospectCost');
    const R = Math.round((P.lantern_reach ?? 10) / cellM(M)); let found = 0;
    const srcs = []; for (let q = 0; q < st.open.length; q++) if (st.open[q]) srcs.push(q);
    const d = distances(st.g, new Uint8Array(st.open.length).fill(1), srcs, R);
    for (let q = 0; q < d.length; q++) { if (d[q] === Infinity || st.known[q]) continue; const [x, z] = xzOf(st, q); if (!inRock(st, x, z)) continue; st.known[q] = 1; if (st.massif.ore[mIndex(st, x, z)]) found++; }
    logE(st, 'prospect.lantern', { found }); return { ok: true, found };
  }
  if (c.kind === 'assay') {
    const q = cellOf(st, clamp(Math.round(c.x), 0, nx - 1), clamp(Math.round(c.z), 0, st.g.nz - 1));
    if (!st.known[q]) return { ok: false, why: 'unknown' };
    spend(M, st, P.assay ?? 1, 'prospectCost');
    st.known[q] = 2; st.flags.assayed = (st.flags.assayed || 0) + 1;
    const [x, z] = xzOf(st, q); const cr = cellRock(M, st, x, z);
    const L = cellLoad(M, st, q);
    const perT = {}; for (const [p, kg] of Object.entries(L.metals)) perT[p] = r2((kg * 1000) / L.t);   // g a tonne
    logE(st, 'prospect.assay', { ore: cr.ore, grade: r2(cr.grade), perT });
    return { ok: true, ore: cr.ore, grade: cr.grade, perT };
  }
  return { ok: false, why: 'kind' };
}

// ---------------------------------------------------------------------------------------------
// A month.

/** The cells open to the outside (fresh air, and where water leaves). */
export function portals(st) { const out = []; for (let c = 0; c < st.open.length; c++) if (st.open[c] && isPortal(st, c)) out.push(c); return out; }

/** Machines that run this month (their staff and horses found, in the order they were built), with their kind's numbers. */
export function running(M, st) {
  let men = staffOf(M, st, 'machines', true); let horses = st.horses;
  const out = [];
  for (const m of st.machines) {
    const d = M.machines[m.type];
    if (!st.open[m.cell]) continue;
    if (men >= d.staff && horses >= d.horses) { men -= d.staff; horses -= d.horses; out.push({ ...m, d }); }
  }
  return out;
}

function airNow(M, st) {
  const A = ecoOf(M, st).air || {};
  if (st.toggles.bad_air === false) { st.air.fill(1); return; }
  const fans = running(M, st).filter((m) => m.d.kind === 'fan').map((m) => ({ cell: m.cell, reach: m.d.reach / cellM(M) }));
  const f = airField(st.g, st.open, { fresh: portals(st), fans, reach: (A.reach ?? 24) / cellM(M), decay: (A.decay ?? 16) / cellM(M), draught: { dz: Math.round((A.draught_dz ?? 10) / cellM(M)), k: A.draught ?? 1.8 }, depth: A.depth ?? 0.01, scale: st.scales.air ?? 1 });
  st.air = f.q;
}

const moraleK = (st) => 0.6 + 0.6 * st.morale;

function monthStep(M, st) {
  const S = M.scenarios[st.scenario];
  const eco = ecoOf(M, st);
  st.month++;
  const moy = (st.month - 1) % 12;
  const wetSeason = (S.rain || [])[moy] ?? 1;
  airNow(M, st);
  // Holidays and feasts: fewer working days.
  const hol = activeRule(M, st, 'holidays');
  const days = hol ? 1 - (hol.share ?? 0) : 1;
  const shiftK = st.shifts === 2 ? eco.double_shift ?? 1.6 : 1;
  // Miners at the headings: the crews asked for, as far as there are miners.
  const active = st.plans.filter((p) => p.state === 'active');
  const want = active.reduce((s, p) => s + p.crew, 0);
  const share = want > 0 ? Math.min(1, staffOf(M, st, 'dig') / want) : 0;
  const hardK = traitOf(M, st, 'dig', 'hard', 1); const digK = traitOf(M, st, 'dig', 'dig', 1);
  heatNow(M, st);
  const HOT = ecoOf(M, st).heat?.stop ?? 0.55;
  st.monthCells = 0;
  let worked = false;
  const opened = [];
  const AIR_STOP = eco.air?.stop ?? 0.25;
  for (const p of active) {
    const crew = p.crew * share;
    p.why = null;
    while (p.i < p.cells.length && cellDone(st, p.kind, p.cells[p.i])) p.i++;
    if (p.i >= p.cells.length) { p.state = 'done'; continue; }
    if (crew <= 0.01) { p.why = 'no-crew'; continue; }
    const next = p.cells[p.i];
    // Where the miners stand: the last open cell before the face (or the face, for a shaft's first cell).
    const at = p.i > 0 ? p.cells[p.i - 1] : next;
    if (st.open[at] && st.water[at] > 0.5 && st.toggles.water !== false) { p.why = 'flooded'; continue; }
    if (st.open[at] && st.air[at] < AIR_STOP) { p.why = 'bad-air'; continue; }
    if (creaturesNear(st, next) && traitOf(M, st, 'dig', 'fearless', 0) < 0.5) { p.why = 'creatures'; continue; }
    if (st.toggles.heat !== false && st.open[at] && st.heat[at] >= HOT) { p.why = 'hot'; continue; }
    // Fire-setting: a fire against the face softens hard rock (Agricola, Book V); under the code it is
    // lit on Saturday afternoon and the fumes clear by Monday, otherwise the fumes foul the face.
    const fr = activeRule(M, st, 'fire_setting');
    if (p.fire) { spend(M, st, ecoOf(M, st).fire ?? 1, 'fireCost'); if (!fr && st.open[at]) st.air[at] = Math.max(0, st.air[at] - (ecoOf(M, st).fumes ?? 0.3)); }
    const airK = st.open[at] ? clamp(st.air[at] * 1.6, 0.3, 1) : 1;
    let budget = crew * digRate(M, st) * days * moraleK(st) * shiftK * airK * digK * (st.toggles.bad_air !== false && gasOf(M, st).effect === 'sleep' && st.open[at] && st.air[at] < 0.6 ? 0.5 : 1);
    worked = true;
    while (budget > 0 && p.i < p.cells.length) {
      const c = p.cells[p.i];
      if (cellDone(st, p.kind, c)) { p.i++; continue; }
      // Into hot rock, or beside it, only with a cooler near (the month's heat was reckoned at its start).
      if (st.toggles.heat !== false && hotAt(M, st, c) >= HOT && !coolerNear(M, st, c)) { p.why = 'hot'; break; }
      let cost = cellCost(M, st, p.kind, c, p.fire ? (fr ? fr.factor ?? 0.75 : ecoOf(M, st).fire_factor ?? 0.6) : 0);
      if ((rockDef(M, st, c)?.hardness ?? 1) >= 1.3) cost /= hardK;
      const need = (1 - p.prog) * cost;
      if (budget >= need) { budget -= need; p.prog = 0; openCell(M, st, c, p); opened.push(c); p.i++; } else { p.prog += budget / cost; budget = 0; }
      if (st.water[c] > 0.5) break;
    }
    if (p.i >= p.cells.length) { p.state = 'done'; logE(st, 'plan.done', { kind: p.kind, id: p.id }); }
  }
  if (worked) { st.lastWork = st.month; st.totals.monthsWorked++; if (!st.started) st.started = st.month; }
  // The code: every pit worked in two shifts.
  const ts = activeRule(M, st, 'two_shifts');
  if (ts && worked && st.shifts < 2) { spend(M, st, ts.fine ?? 5, 'fines'); logE(st, 'rule.two_shifts', { lire: ts.fine ?? 5 }, 'warn'); }
  if (opened.length) resettle(st.g, st.open, st.water);
  // Haulage and winding.
  haul(M, st);
  // Dressing and smelting.
  smelt(M, st);
  // Water.
  if (st.toggles.water !== false) {
    const W = eco.water || {};
    const perm = new Float32Array(st.open.length); const nb = [];
    for (let c = 0; c < st.open.length; c++) {
      if (!st.open[c]) continue;
      let s = 0; let n = 0;
      for (const j of neighbours(st.g, c, nb)) if (!st.open[j]) { const rd = rockDef(M, st, j); s += rd ? rd.permeability : 0; n++; }
      perm[c] = n ? s / n : 0;
    }
    const cm = cellM(M); const cv = cellVol(M);
    const pumps = running(M, st).filter((m) => m.d.kind === 'pump').map((m) => ({ cell: m.cell, rate: (m.d.rate * (m.d.power === 'water' ? wetSeason : 1)) / cv, lift: m.d.lift / cm }));
    const k = ((W.inflow ?? 10) * cm / cv) * (st.scales.water ?? 1) * wetSeason;
    const before = flooded(st);
    const res = waterStep(st.g, st.open, st.water, { table: (x) => tableAt(st, x), perm, k, outlets: portals(st), pumps });
    st.waterLast = { inflow: r2(res.inflow * cv), pumped: r2(res.pumped * cv), drained: r2(res.drained * cv), regions: res.regions.map((q) => ({ level: r2(q.level), volume: r2(q.volume * cv), outlet: q.outlet, pumps: q.pumps })) };
    const after = flooded(st);
    if (after > before + 2) { st.totals.floods++; logE(st, 'water.rising', { cells: after }, 'warn', after > before + 6); }
  }
  // Ground.
  if (st.toggles.collapses !== false) collapses(M, st, opened);
  ageTimber(st.timber, st.open, st.water, eco.timber_age ?? 1.5, 2);
  regrow(M, st);
  awaken(M, st);
  // Bad air and its victims.
  if (st.toggles.bad_air !== false && st.toggles.deaths !== false) {
    for (const p of st.plans) {
      if (p.state !== 'active' || p.why) continue;
      const at = p.i > 0 ? p.cells[p.i - 1] : null;
      if (at === null || !st.open[at]) continue;
      const q = st.air[at];
      const gas = gasOf(M, st);
      if (gas.effect === 'madness') { if (q < (eco.air?.danger ?? 0.4)) { st.morale = r2(Math.max(0.05, st.morale - 0.04)); if (!st.flags.madness) { st.flags.madness = true; logE(st, 'gas.madness', { where: at }, 'warn', true); } } continue; }
      if (gas.effect === 'sleep') { if (q < (eco.air?.danger ?? 0.4) && !st.flags.sleep) { st.flags.sleep = true; logE(st, 'gas.sleep', { where: at }, 'warn', true); } continue; }
      if (q < (eco.air?.danger ?? 0.4) && rand(st) < (eco.air?.death ?? 0.05) * (1 - q / (eco.air?.danger ?? 0.4)) * (st.scales.air ?? 1)) {
        const dead = leave(st, roleFor(M, st, 'dig'), 1, 'death', { cause: 'air', where: at });
        if (dead.length) { st.totals.deaths++; st.grief += 1; logE(st, 'death.air', { name: dead[0].name, where: at }, 'grave', true); }
      }
    }
  }
  // Riding the rope: without the code's strap, a man may fall from it.
  if (!activeRule(M, st, 'hoist_strap') && st.toggles.deaths !== false && st.toggles.collapses !== false) {
    for (const m of running(M, st).filter((q) => q.d.kind === 'winder')) {
      if (rand(st) < (ecoOf(M, st).rope ?? 0.004)) { const d = leave(st, roleFor(M, st, 'carry') || roleFor(M, st, 'dig'), 1, 'death', { cause: 'rope', where: m.cell }); if (d.length) { st.totals.deaths++; st.grief += 1; logE(st, 'death.rope', { name: d[0].name, where: m.cell }, 'grave', true); } }
    }
  }
  // Wages, food, fodder, upkeep.
  costs(M, st);
  // Morale, and those who leave.
  morale(M, st);
  // Prices.
  if (st.toggles.prices !== false) drift(M, st);
  st.priceLog.push(Object.fromEntries(Object.entries(st.prices).map(([k, v]) => [k, v])));
  if (st.priceLog.length > 480) st.priceLog.shift();
  // Partners, and the mining code.
  rules(M, st, moy);
  goals(M, st);
  // Deep in debt with metal in store: the creditors sell it before they give up on the pit.
  if (st.treasury < -(eco.debt ?? 300) && Object.values(st.stock.products).some((n) => n > 0.01)) {
    for (const p of Object.keys(st.stock.products)) if (st.stock.products[p] > 0.01) sell(M, st, p, 'all');
    logE(st, 'debt.seized', { lire: r2(st.treasury) }, 'warn', true);
  }
  // The end.
  const years = (S.end ?? S.start_year + 20) - S.start_year;
  if (!st.ended && st.month >= years * 12) endMine(M, st, 'time');
  if (!st.ended && st.treasury < -(eco.debt ?? 300) && (!st.toggles.shares || st.shares.mine < 1)) endMine(M, st, 'ruin');
  if (!st.ended && st.toggles.shares && st.shares.mine < 1) endMine(M, st, 'shares');
  if (!st.ended && st.treasury < -(eco.debt ?? 300) * 2) endMine(M, st, 'ruin');
  if (!st.ended && st.awake >= 100) endMine(M, st, 'awakened');
  return { month: st.month, events: st.events };
}

/** The liquid that floods the workings, and the gas that fouls them: a scenario's (water and choking air by default). */
export const liquidOf = (M, st) => ({ id: 'water', rgb: [0.24, 0.52, 0.78], ...(M.scenarios[st.scenario].liquid || {}) });
export const gasOf = (M, st) => ({ id: 'bad_air', effect: 'choke', ...(M.scenarios[st.scenario].gas || {}) });

/** The heat of each open cell (src/heat.js), from hot rock and depth, less the coolers'. */
function heatNow(M, st) {
  const Hh = ecoOf(M, st).heat || {};
  if (st.toggles.heat === false) { st.heat.fill(0); return; }
  const hot = Object.values(M.rocks).some((r) => r.heat) || Hh.depth;
  if (!hot) return;
  const coolers = running(M, st).filter((m) => m.d.kind === 'cooler').map((m) => ({ cell: m.cell, reach: m.d.reach / cellM(M), power: m.d.power ?? 1 }));
  st.heat = heatField(st.g, st.open, { rockHeat: (j) => rockDef(M, st, j)?.heat ?? 0, depth: Hh.depth ?? 0, below: (i) => { const [x, z] = xzOf(st, i); return topAt(st, x) - z; }, coolers });
  // Burns, now and then, where it is hot but not yet past bearing.
  for (const p of st.plans) {
    if (p.state !== 'active' || p.i < 1) continue;
    const at = p.cells[p.i - 1]; const h = st.heat[at];
    if (h > (Hh.harm ?? 0.35) && h < (Hh.stop ?? 0.55) && rand(st) < (Hh.burn ?? 0.05)) { st.injured++; st.totals.injuries++; logE(st, 'heat.burn', { where: at }, 'warn'); }
  }
}

/** The heat of a cell's own rock and its closed neighbours' (before any cooler). */
function hotAt(M, st, c) {
  let h = st.open[c] ? 0 : rockDef(M, st, c)?.heat ?? 0; const nb = [];
  for (const j of neighbours(st.g, c, nb)) if (!st.open[j] && j !== c) h = Math.max(h, rockDef(M, st, j)?.heat ?? 0);
  return h;
}
/** Whether a running cooler reaches a cell (in cells, as the crow flies). */
function coolerNear(M, st, c) {
  const [x, z] = xzOf(st, c);
  return running(M, st).some((m) => { if (m.d.kind !== 'cooler') return false; const [mx, mz] = xzOf(st, m.cell); return Math.abs(mx - x) + Math.abs(mz - z) <= m.d.reach / cellM(M); });
}

/** Living rock grows back into the workings that are not held by props or runes. */
function regrow(M, st) {
  if (st.toggles.regrowth === false) return;
  const nb = []; let n = 0;
  for (let c = 0; c < st.open.length; c++) {
    if (!st.open[c] || st.timber[c] > 0 || st.kind[c] === K.old || isPortal(st, c)) continue;
    let g = 0;
    for (const j of neighbours(st.g, c, nb)) if (!st.open[j]) g = Math.max(g, rockDef(M, st, j)?.regrow ?? 0);
    if (g > 0 && rand(st) < g) { st.open[c] = 0; st.kind[c] = 0; st.water[c] = 0; n++; for (const p of st.plans) { const k = p.cells.indexOf(c); if (k >= 0 && !p.cancelled && p.kind !== 'stope') { p.state = 'active'; p.i = Math.min(p.i, k); } } }
  }
  if (n) { st.totals.regrown = (st.totals.regrown || 0) + n; logE(st, 'rock.regrow', { n }, 'warn', !st.flags.regrowSeen); st.flags.regrowSeen = true; resettle(st.g, st.open, st.water); }
}

/**
 * The awakening of the deep (a fantasy scenario's `awakening`): it rises with the depth of the
 * workings, the ore taken and cursed veins, and falls back a little each month and with
 * offerings; past its thresholds the deep stirs (tremors, creatures where the workings reach
 * deepest), and at 100 the venture ends.
 */
function awaken(M, st) {
  const A = M.scenarios[st.scenario].awakening;
  if (!A || st.toggles.awakening === false) return;
  const deep = st.totals.deepest;
  const rise = ((A.depth ?? 0.2) * Math.max(0, deep - (A.from ?? 30)) / 10 + (A.ore ?? 0.3) * st.monthCells) * (st.scales.awakening ?? 1);
  st.awake = r2(Math.max(0, st.awake + rise - (A.decay ?? 0.3)));
  st.awakeMax = Math.max(st.awakeMax, st.awake);
  for (const th of A.thresholds || []) {
    if (st.awake >= th.at && !st.flags[`awake:${th.at}`]) {
      st.flags[`awake:${th.at}`] = true;
      logE(st, `awake.${th.event}`, { n: th.at }, 'grave', true);
      if (th.event === 'stir' || th.event === 'rise') {
        // Creatures come up where the workings reach deepest.
        let low = -1; for (let c = 0; c < st.open.length; c++) if (st.open[c] && (low < 0 || xzOf(st, c)[1] < xzOf(st, low)[1])) low = c;
        if (low >= 0 && st.toggles.creatures !== false) { const [x, z] = xzOf(st, low); for (let y = 0; y < st.massif.ny; y++) st.massif.creature[x + st.massif.nx * (y + st.massif.ny * z)] = 1; st.warded[low] = 0; }
      }
      if (th.event === 'tremor' && st.toggles.collapses !== false) st.flags.tremor = st.month;
    }
    if (st.awake < th.at - 15) st.flags[`awake:${th.at}`] = false;
  }
}

function flooded(st) { let n = 0; for (let c = 0; c < st.open.length; c++) if (st.open[c] && st.water[c] > 0.5) n++; return n; }

function creaturesNear(st, c) {
  if ((!st.toggles.fantasy && !st.fantasy) || st.toggles.creatures === false) return false;
  const [x, z] = xzOf(st, c);
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const X = x + dx; const Z = z + dz; if (X < 0 || Z < 0 || X >= st.g.nx || Z >= st.g.nz) continue;
    const q = cellOf(st, X, Z);
    if (st.open[q] && st.massif.creature[mIndex(st, X, Z)] && !st.warded[q]) return true;
  }
  return false;
}

/** Opens a cell: its ore taken, its neighbours seen, old workings broken into. */
function openCell(M, st, c, p) {
  const wasOpen = st.open[c];
  // A cell keeps the kind of the working that opened it (a shaft stoped around is still a shaft).
  st.open[c] = 1; if (!wasOpen) { st.kind[c] = K[p.kind]; st.totals.cellsDug++; }
  const [x, z] = xzOf(st, c);
  if (p.kind === 'drain') st.totals.drainCells++;
  const depthM = (topAt(st, x) - z) * cellM(M);
  st.totals.deepest = Math.max(st.totals.deepest, r2(depthM));
  const part = st.rubble[c] ? 0 : Math.min(1 - st.taken[c], p.kind === 'stope' ? 1 : volumeOf(M, p.kind));
  if (part > 0) {
    const L = cellLoad(M, st, c); L.t *= part; for (const k of Object.keys(L.metals)) L.metals[k] *= part;
    st.taken[c] = Math.min(1, st.taken[c] + part);
    if (Object.keys(L.metals).length) {
      addLoad(st.stock.under, L);
      const cr = cellRock(M, st, x, z);
      st.monthCells += part;
      // A cursed vein wakes the deep; a hungry one takes a digger now and then (a fantasy's ores).
      const od = M.ores[cr.ore];
      if (od.curse && st.toggles.curses !== false) {
        st.awake = r2(st.awake + od.curse * part); st.cursed++;
        if (!st.flags[`curse:${cr.ore}`]) { st.flags[`curse:${cr.ore}`] = true; logE(st, 'ore.cursed', { ore: cr.ore }, 'warn', true); }
        if (od.hungry && rand(st) < od.hungry * part) {
          const role = roleFor(M, st, 'dig');
          const v = st.toggles.deaths !== false ? leave(st, role, 1, 'death', { cause: 'hungry', where: c }) : leave(st, role, 1, 'quit');
          if (v.length) { if (st.toggles.deaths !== false) { st.totals.deaths++; st.grief += 1; } logE(st, st.toggles.deaths !== false ? 'death.hungry' : 'ore.hungry_fled', { name: v[0].name, where: c }, 'grave', true); }
        }
      }
      if (!st.flags[`ore:${cr.ore}`]) { st.flags[`ore:${cr.ore}`] = true; logE(st, 'ore.first', { ore: cr.ore }, 'good', true); }
      // A vein that pinches out: ore behind, barren rock ahead along the plan.
      p.lastOre = st.month;
    } else if (p.lastOre && p.lastOre >= st.month - 1 && ['drift', 'stope', 'raise', 'shaft'].includes(p.kind) && !st.flags[`pinch:${p.id}`]) {
      st.flags[`pinch:${p.id}`] = true; logE(st, 'ore.pinch', { id: p.id, kind: p.kind }, 'warn');
    }
    st.mined[c] = 1;
  }
  st.rubble[c] = 0;
  st.known[c] = 2;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const X = x + dx; const Z = z + dz; if (X < 0 || Z < 0 || X >= st.g.nx || Z >= st.g.nz) continue;
    const q = cellOf(st, X, Z); if (!st.known[q]) st.known[q] = 1;
  }
  if (p.timber) {
    const cost = ecoOf(M, st).timber_cost ?? 1;
    spend(M, st, cost, 'timberCost'); st.timber[c] = 100;
  }
  // Breaking into old workings.
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const X = x + dx; const Z = z + dz; if (X < 0 || Z < 0 || X >= st.g.nx || Z >= st.g.nz) continue;
    const q = cellOf(st, X, Z); const id = st.oldOpen[q];
    if (!id || st.open[q]) continue;
    const o = st.massif.olds[id - 1];
    let wet = 0;
    for (const [ox, oz] of o.cells) { const oc = cellOf(st, ox, oz); if (st.open[oc]) continue; st.open[oc] = 1; st.kind[oc] = K.old; st.known[oc] = 2; wet += st.water[oc]; }
    logE(st, o.kind === 'hall' ? 'old.hall' : o.kind === 'cavern' ? (o.flooded ? 'old.sea' : 'old.cavern') : 'old.found', { cells: o.cells.length, flooded: o.flooded, creatures: o.creatures && st.toggles.fantasy }, o.flooded ? 'grave' : 'good', true);
    if (o.flooded && wet > 0 && st.toggles.water !== false) {
      st.totals.floods++;
      // The water rushes in: those at the face may not get out (more likely the more water there is).
      if (st.toggles.deaths !== false && wet >= 3 && rand(st) < (ecoOf(M, st).inrush_death ?? 0.35) * Math.min(1, wet / 12) * (st.scales.water ?? 1)) {
        const dead = leave(st, roleFor(M, st, 'dig'), 1, 'death', { cause: 'water', where: c });
        if (dead.length) { st.totals.deaths++; st.grief += 1; logE(st, 'death.water', { name: dead[0].name, where: c }, 'grave', true); }
      } else { st.injured++; st.totals.injuries++; }
    }
  }
}

function haul(M, st) {
  const U = st.stock.under;
  if (U.t <= 0.01) { st.haulLast = { carried: 0, wound: 0, limit: null }; return; }
  const H = ecoOf(M, st).haul || {};
  // The workings' reach: how far ore travels (the open cells' mean distance from a portal).
  const P = portals(st);
  const d = distances(st.g, st.open, P);
  let sum = 0; let n = 0; for (let c = 0; c < d.length; c++) if (st.open[c] && d[c] !== Infinity) { sum += d[c]; n++; }
  const far = n ? (sum / n) * cellM(M) : 0;
  const carry = staffOf(M, st, 'carry', true) * (H.carrier ?? 20) * moraleK(st) / (1 + far / (H.distance ?? 60)) * (st.shifts === 2 ? 1.5 : 1);
  // Ore from below the lowest adit must be wound up a shaft.
  const aditZ = Math.min(...P.filter((c) => !['shaft', 'air'].includes(KIND_OF[st.kind[c]])).map((c) => xzOf(st, c)[1]), Infinity);
  let lowest = Infinity; for (let c = 0; c < st.open.length; c++) if (st.open[c] && st.kind[c] !== K.old) lowest = Math.min(lowest, xzOf(st, c)[1]);
  const needWind = !(aditZ <= lowest);
  let wind = Infinity; let limit = 'carriers';
  if (needWind) {
    wind = 0;
    for (const m of running(M, st).filter((q) => q.d.kind === 'winder')) {
      const [x, z] = xzOf(st, m.cell);
      let zb = z; while (zb > 0 && st.open[cellOf(st, x, zb - 1)]) zb--;
      const depth = (z - zb + 1) * cellM(M);
      wind += m.d.capacity * Math.min(1, m.d.depth / Math.max(1, depth)) * moraleK(st);
    }
    if (wind < carry) limit = 'winding';
  }
  const moved = Math.min(U.t, carry, wind);
  const L = takeLoad(U, moved);
  // The commune's share of the ore, taken at the pit's mouth.
  const cs = activeRule(M, st, 'commune_share');
  if (cs && L.t > 0) { const f = cs.share ?? 0; const tax = takeLoad(L, L.t * f); st.totals.commune = r2(st.totals.commune + tax.t); }
  addLoad(st.stock.surface, L);
  st.haulLast = { carried: r2(moved), wound: needWind ? r2(Math.min(wind, 1e9)) : null, limit: U.t > 0.01 ? limit : null, far: r2(far) };
}

function smelt(M, st) {
  const Sf = st.stock.surface;
  const out = { smelted: 0, metals: {}, charcoal: 0 };
  if (Sf.t <= 0.01) { st.smeltLast = out; return; }
  const B = M.buildings;
  let rec = ecoOf(M, st).recovery ?? 0.5; let charK = 1;
  let staff = staffOf(M, st, 'smelt', true);
  for (const [id, b] of Object.entries(st.buildings)) { const d = B[id]; if (d.stage === 'dress' && staff >= d.staff) { staff -= d.staff; rec += d.recovery; charK *= d.charcoal_k ?? 0.8; } }
  const furnace = Object.keys(st.buildings).map((id) => B[id]).find((d) => d.stage === 'smelt');
  if (!furnace || staff < furnace.staff) { st.smeltLast = out; return; }
  staff -= furnace.staff;
  const cupel = Object.keys(st.buildings).map((id) => B[id]).find((d) => d.stage === 'refine' && staff >= d.staff);
  const t = Math.min(Sf.t, furnace.capacity * moraleK(st));
  const L = takeLoad(Sf, t);
  rec = Math.min(0.95, rec);
  for (const [p, kg] of Object.entries(L.metals)) {
    const pd = M.products[p];
    let units = (kg * rec * (pd.recovery ?? 1)) / pd.unit_kg;
    if (pd.needs === 'refine' && !cupel) units *= pd.unrefined ?? 0;
    if (units <= 0) continue;
    // The mountain's tithe (a fantasy charter's): its part of what is smelted, taken at once.
    const ti = activeRule(M, st, 'tithe');
    if (ti) { const t = units * (ti.share ?? 0.1); units -= t; st.totals.tithe = r2((st.totals.tithe || 0) + t); }
    st.stock.products[p] = r2(st.stock.products[p] + units);
    st.totals.produced[p] = r2(st.totals.produced[p] + units);
    out.metals[p] = r2(units);
  }
  const ch = r2(t * (furnace.charcoal ?? 0) * charK);
  spend(M, st, ch, 'charcoal');
  out.smelted = r2(t); out.charcoal = ch;
  st.smeltLast = out;
  // Sold as it comes, at the scenario's market, when the player asked for it.
  if (st.flags.autosell) for (const p of Object.keys(out.metals)) sell(M, st, p, 'all');
}

function collapses(M, st, opened) {
  const eco = ecoOf(M, st); const C = eco.collapse || {};
  const strength = new Float32Array(st.open.length); const nb = [];
  for (let c = 0; c < st.open.length; c++) {
    if (!st.open[c]) continue;
    if (st.kind[c] === K.old && st.massif.olds.find((o) => o.kind === 'hall' && o.cells.some(([x, z]) => cellOf(st, x, z) === c))) { strength[c] = 1; continue; }
    let s = 0; let n = 0;
    for (const j of neighbours(st.g, c, nb)) if (!st.open[j]) { const rd = rockDef(M, st, j); if (rd) { s += rd.strength; n++; } }
    strength[c] = n ? s / n : 1;
  }
  const tremor = st.flags.tremor && st.month - st.flags.tremor < 3 ? 3 : 1;
  const P = fallChance(st.g, st.open, { strength, timber: st.timber, wet: st.water, base: C.base ?? 0.03, span: C.span ?? 0.5, wetK: C.wet ?? 1.5, hold: C.hold ?? 0.95, scale: (st.scales.collapse ?? 1) * tremor });
  // Where people are: the headings' faces, and the pumps' men.
  const busy = new Map();
  for (const p of st.plans) if (p.state === 'active' && !p.why && p.i > 0) busy.set(p.cells[p.i - 1], roleFor(M, st, 'dig'));
  for (const m of running(M, st)) if (M.machines[m.type].staff) busy.set(m.cell, roleFor(M, st, 'machines'));
  for (let c = 0; c < P.length; c++) {
    if (!P[c] || isPortal(st, c) && st.kind[c] === K.shaft && st.timber[c] > 50) continue;
    if (rand(st) >= P[c]) continue;
    // Knockers in a fantasy mine knock before the ground goes: no one is caught.
    const warned = (st.toggles.fantasy || st.fantasy) && st.warded[c];
    st.open[c] = 0; st.rubble[c] = 1; st.timber[c] = 0; st.kind[c] = 0; st.totals.collapses++;
    const who = busy.get(c) || null;
    let dead = null;
    if (who && !warned) {
      if (st.toggles.deaths !== false && rand(st) < (C.death ?? 0.4)) {
        const d = leave(st, who, 1, 'death', { cause: 'collapse', where: c });
        if (d.length) { dead = d[0].name; st.totals.deaths++; st.grief += 1; }
      } else { st.injured++; st.totals.injuries++; }
    }
    logE(st, dead ? 'death.collapse' : 'ground.fall', { where: c, name: dead, timbered: false }, dead ? 'grave' : 'warn', !!dead);
    // A plan whose cell fell must dig it again.
    for (const p of st.plans) { const k = p.cells.indexOf(c); if (k >= 0 && !p.cancelled) { p.state = 'active'; p.i = Math.min(p.i, k); } }
  }
  resettle(st.g, st.open, st.water);
}

function costs(M, st) {
  const eco = ecoOf(M, st);
  let wages = 0;
  for (const [role, d] of Object.entries(M.roles)) wages += (st.staff[role] || 0) * d.wage;
  wages = r2(wages * st.pay * (st.shifts === 2 ? eco.night_pay ?? 1.3 : 1) * (st.scales.wages ?? 1));
  const people = st.roster.length;
  const food = r2(people * ((eco.food || [0, 0.5, 1])[st.food] ?? 0));
  const fodder = r2(st.horses * (eco.fodder ?? 0.8));
  let upkeep = 0; for (const m of st.machines) upkeep += M.machines[m.type].upkeep; for (const id of Object.keys(st.buildings)) upkeep += M.buildings[id].upkeep;
  const off = activeRule(M, st, 'officials');
  const fees = off ? off.fee ?? 0 : 0;
  // Under the code a worker's unpaid wage is a claim on the pit, to be brought within six months.
  const wc = activeRule(M, st, 'wage_claims');
  if (wc && st.treasury - wages < 0) {
    const pay = Math.max(0, st.treasury);
    if (pay > 0) spend(M, st, r2(pay), 'wages');
    st.owed.push({ m: st.month, lire: r2(wages - pay) });
    logE(st, 'rule.wage_owed', { lire: r2(wages - pay) }, 'warn', !st.owed.length || !st.flags.owedSeen);
    st.flags.owedSeen = true;
  } else spend(M, st, wages, 'wages');
  if (wc && st.owed.length) {
    // Old claims first, as the chest allows; claims older than the code's term lapse.
    st.owed = st.owed.filter((o) => { if (st.month - o.m > (wc.months ?? 6)) { logE(st, 'rule.wage_lapsed', { lire: o.lire }, 'warn'); return false; } return true; });
    for (const o of st.owed) { const p = Math.min(o.lire, Math.max(0, st.treasury - 0)); if (p > 0 && o.m < st.month) { spend(M, st, r2(p), 'wages'); o.lire = r2(o.lire - p); } }
    st.owed = st.owed.filter((o) => o.lire > 0.01);
  }
  st.unpaid = st.owed.length ? 1 : 0;
  spend(M, st, food, 'food'); spend(M, st, fodder, 'fodder'); spend(M, st, r2(upkeep), 'upkeep'); if (fees) spend(M, st, fees, 'fees');
  // Debt costs interest.
  if (st.treasury < 0) spend(M, st, r2(-st.treasury * (eco.interest ?? 0.015)), 'interest');
  st.costLast = { wages, food, fodder, upkeep: r2(upkeep), fees };
  // The miners are paid before anyone else: when the chest is empty, the stock is sold for their wages.
  const wf = activeRule(M, st, 'wages_first');
  if (wf && st.treasury < 0) {
    for (const p of Object.keys(st.stock.products)) if (st.treasury < 0 && st.stock.products[p] > 0) sell(M, st, p, 'all');
    if (st.treasury < 0 && st.stock.surface.t > 0) sell(M, st, 'ore');
    if (st.treasury < 0) { st.unpaid++; logE(st, 'rule.wages_first', { lire: r2(-st.treasury) }, 'warn', true); }
  }
  if (st.treasury >= 0 && !st.owed.length) st.unpaid = 0;
  // Drainage: the pits that benefit pay for it.
  const ds = activeRule(M, st, 'drain_share');
  if (ds && st.totals.drainCells * cellM(M) >= (ds.metres ?? 20)) {
    const n = (M.scenarios[st.scenario].neighbours || []).length;
    const lire = r2((ds.lire ?? 1) * n);
    if (lire > 0) { st.treasury = r2(st.treasury + lire); st.totals.revenue = r2(st.totals.revenue + lire); st.totals.drainage = r2((st.totals.drainage || 0) + lire); if (!st.flags.drainPaid) { st.flags.drainPaid = true; logE(st, 'rule.drain_share', { lire }, 'good', true); } }
  }
}

function morale(M, st) {
  const eco = ecoOf(M, st);
  let target = 0.65 + (st.pay - 1) * 1.1 + ([-0.2, 0, 0.1][st.food] ?? 0) - (st.shifts === 2 ? 0.15 : 0) - Math.min(0.4, st.grief * 0.12) - (st.unpaid ? 0.25 : 0);
  // Trades that want more than bread (a dwarf his ale): unhappy when the food is short of it.
  let thirsty = 0; let all = 0; for (const [id, d] of Object.entries(M.roles)) { all += st.staff[id] || 0; if ((d.thirst ?? 0) > st.food) thirsty += st.staff[id] || 0; }
  if (all) target -= 0.25 * (thirsty / all);
  let bad = 0; let n = 0; for (const p of st.plans) if (p.state === 'active' && p.i > 0) { n++; if (st.air[p.cells[p.i - 1]] < 0.6) bad++; }
  if (n) target -= 0.15 * (bad / n);
  target = clamp(target, 0.05, 1);
  st.morale = r2(st.morale + (target - st.morale) * 0.35);
  st.grief = Math.max(0, st.grief * 0.85 - 0.02);
  if (st.morale < (eco.quit ?? 0.3)) {
    for (const role of Object.keys(M.roles)) {
      const n2 = st.staff[role] || 0;
      const q = Math.floor(n2 * (0.3 - st.morale) * rand(st));
      if (q > 0) { leave(st, role, q, 'quit'); logE(st, 'people.quit', { role, n: q }, 'warn'); }
    }
  }
}

function drift(M, st) {
  for (const [p, d] of Object.entries(M.products)) {
    const base = d.price * (st.scales.price || 1);
    const v = d.drift * (st.scales.volatility ?? 1);
    let x = Math.log(st.prices[p] / base);
    x += (rand(st) * 2 - 1) * v * 1.7 - x * (d.revert ?? 0.1);
    for (const sh of M.scenarios[st.scenario].shock || []) if (sh.product === p && sh.month === st.month) x += Math.log(sh.factor);
    st.prices[p] = r2(clamp(base * Math.exp(x), d.min ?? 0, d.max ?? Infinity));
  }
}

function rules(M, st, moy) {
  const S = M.scenarios[st.scenario];
  // The partnership's accounts, every `period` months.
  const sh = S.shares || {};
  if (st.toggles.shares && st.month % (sh.period ?? 3) === 0) {
    const reserve = sh.reserve ?? 100;
    if (st.treasury < reserve) {
      // Spread over the shares someone holds (forfeited ones stay with the pit, and pay nothing).
      const live = Math.max(1, st.shares.mine + st.shares.partners.reduce((q, p) => q + p.shares, 0));
      const per = Math.ceil((reserve - st.treasury) / live);
      const call = { m: st.month, per, paid: [], failed: [] };
      // The player pays from the purse; what it cannot pay is forfeited, a share at a time.
      let mine = st.shares.mine;
      while (mine > 0 && st.purse < per * mine) { mine--; st.shares.forfeited++; }
      if (mine < st.shares.mine) { logE(st, 'share.lost', { n: st.shares.mine - mine }, 'grave', true); st.shares.mine = mine; }
      st.purse = r2(st.purse - per * mine); st.treasury = r2(st.treasury + per * mine); st.totals.calls = r2(st.totals.calls + per * mine);
      // The partners: each pays, or loses the shares (the deadline rule), which the company offers.
      const dl = activeRule(M, st, 'call_deadline');
      const trend = st.treasury < 0 ? 0.85 : 1;
      for (const pa of st.shares.partners) {
        if (pa.shares <= 0) continue;
        if (rand(st) < pa.reliability * trend) { st.treasury = r2(st.treasury + per * pa.shares); call.paid.push(pa.name); } else if (dl) {
          st.shares.forfeited += pa.shares; call.failed.push({ name: pa.name, shares: pa.shares }); logE(st, 'share.forfeit', { name: pa.name, n: pa.shares, days: dl.days }, 'warn', true); pa.shares = 0;
        } else { pa.owed += per * pa.shares; }
      }
      st.shares.price = Math.max(sh.price ?? 10, per);
      st.shares.calls.push(call);
      logE(st, 'share.call', { per, mine: st.shares.mine }, 'info');
    } else if (st.treasury > reserve + (sh.margin ?? 50) && st.month % 12 === 0) {
      const per = Math.floor(((st.treasury - reserve) * (sh.payout ?? 0.6)) / st.shares.total);
      if (per > 0) {
        const live = st.shares.mine + st.shares.partners.reduce((s, p) => s + p.shares, 0);
        st.treasury = r2(st.treasury - per * live); st.purse = r2(st.purse + per * st.shares.mine); st.totals.dividends = r2(st.totals.dividends + per * st.shares.mine);
        logE(st, 'share.dividend', { per, mine: r2(per * st.shares.mine) }, 'good');
      }
    }
  } else if (!st.toggles.shares && st.month % 12 === 0 && st.treasury > (sh.reserve ?? 100) + (sh.margin ?? 50)) {
    // A sole owner takes what is over the reserve once a year.
    const take = r2((st.treasury - (sh.reserve ?? 100)) * (sh.payout ?? 0.6));
    st.treasury = r2(st.treasury - take); st.purse = r2(st.purse + take); st.totals.dividends = r2(st.totals.dividends + take);
    logE(st, 'share.drawing', { lire: take }, 'good');
  }
  // A pit not worked for so long is lost (warned a month before).
  // An oath not to dig below a depth (a fantasy charter's): broken once, the deep wakes.
  const oa = activeRule(M, st, 'oath_depth');
  if (oa && !st.flags.oathBroken && st.totals.deepest > (oa.metres ?? 60)) { st.flags.oathBroken = st.month; if (st.toggles.awakening !== false) st.awake = r2(st.awake + (oa.awake ?? 20)); logE(st, 'rule.oath_broken', { metres: oa.metres }, 'grave', true); }
  // A yearly feast for the council (a fantasy charter's): held if the chest can bear it.
  const fe = activeRule(M, st, 'feast');
  if (fe && st.month % (fe.every ?? 12) === 0) {
    if (st.treasury >= (fe.cost ?? 20)) { spend(M, st, fe.cost ?? 20, 'feasts'); st.morale = r2(Math.min(1, st.morale + (fe.morale ?? 0.1))); logE(st, 'rule.feast', { lire: fe.cost }, 'good'); }
    else { st.morale = r2(Math.max(0.05, st.morale - (fe.morale ?? 0.1) * 2)); if (st.toggles.awakening !== false && M.scenarios[st.scenario].awakening) st.awake = r2(st.awake + (fe.awake ?? 5)); logE(st, 'rule.feast_missed', {}, 'warn', true); }
  }
  // Before work begins, a new pit must be worked within `start` months; once begun, one left
  // unworked for `months` is lost (`house` months when a house stands over it).
  const fu = activeRule(M, st, 'forfeit_unworked');
  if (fu) {
    const house = fu.house && Object.keys(st.buildings).some((id) => M.buildings[id].stage === 'house');
    const limit = !st.started ? fu.start ?? 2 : house ? fu.house : fu.months ?? 13;
    const idle = st.started ? st.month - st.lastWork : st.month;
    if (idle < limit - 1) st.flags.unworkedWarned = false;
    else if (idle < limit) { if (!st.flags.unworkedWarned) { st.flags.unworkedWarned = true; logE(st, st.started ? 'rule.unworked_warn' : 'rule.unstarted_warn', { months: limit }, 'warn', true); } }
    else { logE(st, 'rule.unworked', { months: limit }, 'grave', true); endMine(M, st, 'unworked'); }
  }
  // A pit whose share is worth so much must have a house of stone and timber over its mouth.
  const ph = activeRule(M, st, 'pit_house');
  if (ph && st.toggles.shares) {
    const worth = shareWorth(M, st);
    const built = Object.keys(st.buildings).some((id) => M.buildings[id].stage === 'house');
    if (worth >= (ph.worth ?? 60) && !built) {
      if (!st.flags.houseOrdered) { st.flags.houseOrdered = st.month; logE(st, 'rule.house_order', { worth: Math.round(worth) }, 'warn', true); } else if (st.month - st.flags.houseOrdered >= (ph.months ?? 3) && st.month % 3 === 0) { spend(M, st, ph.fine ?? 5, 'fines'); logE(st, 'rule.house_fine', { lire: ph.fine ?? 5 }, 'warn'); }
    }
  }
  // The officials inspect the timbering of loose ground.
  const ti = activeRule(M, st, 'timber_inspection');
  if (ti && st.month % (ti.every ?? 6) === 0) {
    let bad = 0;
    for (let c = 0; c < st.open.length; c++) {
      if (!st.open[c] || st.kind[c] === K.old || st.timber[c] > 30) continue;
      const rd = rockDef(M, st, c); const [x, z] = xzOf(st, c);
      const weakish = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => { const X = x + dx; const Z = z + dz; if (X < 0 || Z < 0 || X >= st.g.nx || Z >= st.g.nz) return false; const q = cellOf(st, X, Z); if (st.open[q]) return false; const r = rockDef(M, st, q); return r && r.strength < (ti.strength ?? 0.4); });
      if ((rd && rd.strength < (ti.strength ?? 0.4)) || weakish) bad++;
    }
    if (bad > (ti.allow ?? 0)) {
      const fine = r2((bad - (ti.allow ?? 0)) * (ti.fine ?? 1));
      spend(M, st, fine, 'fines'); logE(st, 'rule.timber_fine', { cells: bad, lire: fine }, 'warn', true);
    } else if (st.open.some((x) => x)) logE(st, 'rule.timber_ok', {}, 'info');
  }
}

/** What a share of the pit is worth: its price, or the chest and the stock divided among the shares. */
export function shareWorth(M, st) {
  let v = Math.max(0, st.treasury);
  for (const [p, n] of Object.entries(st.stock.products)) v += n * (st.prices[p] || 0);
  return Math.max(st.shares.price, v / Math.max(1, st.shares.total));
}

function goals(M, st) {
  const sc = scoreMine(M, st);
  for (const gl of st.goals) {
    if (gl.met) continue;
    let met = false;
    if (gl.kind === 'silver') met = (st.totals.produced.silver || 0) >= gl.target;
    else if (gl.kind === 'metal') met = Object.values(st.totals.produced).reduce((a, b) => a + b, 0) >= gl.target;
    else if (gl.kind === 'profit') met = sc.profit >= gl.target;
    else if (gl.kind === 'drain_adit') met = st.totals.drainCells * cellM(M) >= gl.target;
    else if (gl.kind === 'depth') met = st.totals.deepest >= gl.target;
    else if (gl.kind === 'shares') met = st.toggles.shares && st.shares.mine / st.shares.total >= gl.target;
    else if (gl.kind === 'product') met = (st.totals.produced[gl.product] || 0) >= gl.target;
    else if (gl.kind === 'halls') met = st.massif.olds.filter((o) => o.kind === 'hall' && o.cells.some(([x, z]) => st.open[cellOf(st, x, z)])).length >= gl.target;
    else if (gl.kind === 'years' || gl.kind === 'no_deaths' || gl.kind === 'calm') met = false;   // judged at the end
    if (met) { gl.met = true; gl.when = st.month; logE(st, 'goal.met', { id: gl.id }, 'good', true); }
  }
}

function endMine(M, st, why) {
  if (st.ended) return;
  for (const gl of st.goals) {
    if (gl.kind === 'years' && st.totals.monthsWorked / 12 >= gl.target) { gl.met = true; gl.when = st.month; }
    if (gl.kind === 'no_deaths' && st.totals.deaths === 0 && st.month / 12 >= gl.target) { gl.met = true; gl.when = st.month; }
    if (gl.kind === 'calm' && st.awakeMax <= gl.target && st.totals.monthsWorked >= 12) { gl.met = true; gl.when = st.month; }
  }
  st.ended = { why, month: st.month };
  logE(st, `end.${why}`, {}, why === 'time' || why === 'closed' ? 'info' : 'grave', true);
}

// ---------------------------------------------------------------------------------------------
// The score, the save, the fingerprint.

/** What the venture made: { silver, products, profit, years, deaths, injuries, goals, total, parts }. */
export function scoreMine(M, st) {
  const W = M.score;
  // The scenario's main metal (`main`, silver by default) is what the score counts first.
  const silver = st.totals.produced[M.scenarios[st.scenario].main || 'silver'] || 0;
  // The player's profit: what came to the purse, and the shares' worth at the end (their price).
  const sharesWorth = st.toggles.shares ? st.shares.mine * st.shares.price : Math.max(0, st.treasury);
  const profit = r2(st.purse - st.startPurse + (st.toggles.shares ? sharesWorth - (M.scenarios[st.scenario].shares?.mine ?? 1) * (M.scenarios[st.scenario].shares?.price ?? 10) : Math.max(0, st.treasury) - st.startTreasury));
  const years = r2(st.totals.monthsWorked / 12);
  const goalsMet = st.goals.filter((g) => g.met).length;
  const parts = { silver: r2(silver * W.silver), profit: r2(profit * W.profit), years: r2(years * W.years), deaths: -st.totals.deaths * W.death, injuries: -st.totals.injuries * W.injury, goals: goalsMet * W.goal };
  const total = Math.round(Object.values(parts).reduce((a, b) => a + b, 0));
  return { silver: r2(silver), products: { ...st.totals.produced }, profit, years, deaths: st.totals.deaths, injuries: st.totals.injuries, goals: st.goals.map((g) => ({ ...g })), goalsMet, total, parts };
}

/** The save: what replays the mine (the scenario, seed, options and commands). */
export function saveMine(st) {
  return { v: MINE_SAVE_VERSION, grid: st.grid, scenario: st.scenario, seed: st.seed, preset: st.preset, toggles: { ...st.toggles }, scales: { ...st.scales }, opts: { ...st.opts }, meta: st.meta, cmds: st.cmds.slice() };
}
export class MineSaveError extends Error {}
/** Null when a save replays here, else why not. */
export function canLoadMine(M, s) {
  if (!s || typeof s !== 'object') return 'not-a-save';
  if (s.v !== MINE_SAVE_VERSION) return 'old-version';
  if (s.grid !== ROCK_GRID) return 'old-grid';
  if (!M.scenarios[s.scenario]) return 'no-scenario';
  if (!Array.isArray(s.cmds)) return 'not-a-save';
  return null;
}
/** A mine from its save, replayed command by command. */
export function loadMine(M, s) {
  const why = canLoadMine(M, s);
  if (why) throw new MineSaveError(why);
  const st = { v: s.v, grid: s.grid, scenario: s.scenario, seed: String(s.seed), preset: s.preset ?? null, toggles: { ...s.toggles }, scales: { ...(s.scales || resolveMineToggles(M, s.preset).scales) }, opts: { ...(s.opts || {}) }, meta: s.meta ?? null, cmds: [] };
  init(M, st);
  for (const c of s.cmds) { const r = mineAct(M, st, c); if (!r.ok) throw new MineSaveError(`command ${st.cmds.length} refused: ${r.why}`); }
  return st;
}
/** The mine's fingerprint (16 hex digits): two replays of the same save agree. */
export function mineFingerprint(st) {
  const bits = (a) => { let h = 0x811c9dc5; for (let i = 0; i < a.length; i++) { h ^= Math.round(a[i] * 64); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
  return fnv({ month: st.month, open: bits(st.open), water: bits(st.water), timber: bits(st.timber), known: bits(st.known), treasury: st.treasury, purse: st.purse, stock: st.stock, prices: st.prices, totals: st.totals, staff: st.staff, shares: st.shares, memorial: st.memorial, morale: st.morale, rng: st.rng, ended: st.ended, awake: st.awake });
}

/** What the player has done so far, for a step-by-step guide: true or false a step. */
export function mineFacts(M, st) {
  const opened = st.totals.cellsDug > 0;
  const winders = st.machines.filter((m) => M.machines[m.type].kind === 'winder').length;
  const pumps = st.machines.filter((m) => M.machines[m.type].kind === 'pump').length;
  const fans = st.machines.filter((m) => M.machines[m.type].kind === 'fan').length;
  const assayed = !!st.flags.assayed;
  const furnace = Object.keys(st.buildings).some((id) => M.buildings[id].stage === 'smelt');
  return {
    prospected: st.totals.prospects > 0, assayed, planned: st.plans.length > 0, opened,
    ore: Object.values(st.stock.under.metals).some((v) => v > 0) || Object.keys(st.flags).some((k) => k.startsWith('ore:')),
    winder: winders > 0, pump: pumps > 0, fan: fans > 0, timber: st.timber.some((t) => t > 0), furnace,
    produced: Object.values(st.totals.produced).some((v) => v > 0), sold: Object.values(st.totals.sold).some((v) => v > 0),
    water: st.open.some((o, c) => o && st.water[c] > 0.2), awake: st.awake, hot: st.heat.some((h) => h > 0.3), badAir: st.open.some((o, c) => o && st.air[c] < 0.6), month: st.month,
  };
}

export { K as KINDS, cellLoad, cellTonnes, cellVol };
