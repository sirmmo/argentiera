// OpenStrata for mines: an engine for games about working a mine, on the same voxels, seeds and
// configuration as the excavations (src/index.js). The massif is made by running its history
// (src/rock.js); the mine is worked month by month (src/mine.js), with water (src/fluids.js), air
// (src/air.js) and ground support (src/support.js) in its workings (src/workings.js).
//
//   import { mineEngineFromUrl } from './vendor/openstrata/src/browser.js';   // or mineEngineFromDir, src/node.js
//   const E = await mineEngineFromUrl(new URL('game/', location.href));
//   const st = E.newMine({ scenario: 'massa', seed: 'fenice-1', preset: 'master' });
//   E.act(st, { t: 'plan', kind: 'shaft', from: [30, 40], to: [30, 30] });
//   E.act(st, { t: 'month' });
//   E.score(st);  E.fingerprint(st);  E.load(E.save(st));
import * as MI from './mine.js';
import { generateMassif, massifSize, oreVolume, ROCK_GRID } from './rock.js';
import { makeTexts } from './i18n.js';

export const MINING_VERSION = '0.1.0';

export function createMineEngine(M) {
  return {
    M,
    version: MINING_VERSION,
    grid: ROCK_GRID,
    texts: (lang) => makeTexts(M, lang),
    toggles: (preset, over) => MI.resolveMineToggles(M, preset, over),
    newMine: (opts) => MI.createMine(M, opts),
    act: (st, c) => MI.mineAct(M, st, c),
    plan: (st, kind, from, to) => MI.planPath(M, st, kind, from, to),
    estimate: (st, cells, crew, kind) => MI.planEstimate(M, st, cells, crew, kind),
    cell: (st, x, z) => MI.cellRock(M, st, x, z),
    cellOf: MI.cellOf, xzOf: MI.xzOf, topAt: MI.topAt, tableAt: MI.tableAt, isPortal: MI.isPortal, portals: MI.portals,
    claims: (st) => MI.claims(M, st),
    rule: (st, kind) => MI.activeRule(M, st, kind),
    running: (st) => MI.running(M, st),
    placeProblem: (st, type, cell) => MI.placeProblem(M, st, M.machines[type], cell),
    /** Whether a scenario offers a machine, work, trade or product; its liquid and gas; its economy; hands at a work. */
    offered: (st, kind, id) => MI.offered(M, st, kind, id),
    liquid: (st) => MI.liquidOf(M, st), gas: (st) => MI.gasOf(M, st), economy: (st) => MI.ecoOf(M, st),
    staffOf: (st, work) => MI.staffOf(M, st, work), workOf: (id) => MI.workOf(M, id),
    score: (st) => MI.scoreMine(M, st),
    facts: (st) => MI.mineFacts(M, st),
    save: MI.saveMine,
    load: (s) => MI.loadMine(M, s),
    canLoad: (s) => MI.canLoadMine(M, s),
    fingerprint: MI.mineFingerprint,
    massif: { generate: (def, seed, opts) => generateMassif(M, def, seed, opts), size: massifSize, oreVolume },
    KIND_OF: MI.KIND_OF, KINDS: MI.KINDS,
    cellTonnes: () => MI.cellTonnes(M), cellVolume: () => MI.cellVol(M),
  };
}
