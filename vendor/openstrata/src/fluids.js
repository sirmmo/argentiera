// Water in the workings, a level per connected region of open cells (src/workings.js).
//
// Each step: every open cell below the groundwater table lets water in from the rock around it,
// in proportion to the rock's permeability and to the head (how far below the table it lies: the
// deeper the workings, the more the mountain pushes in); a region's water then settles, filling
// its lowest cells first, to one level. Water above a region's lowest outlet (a cell open to the
// air outside, or a drain: a drainage adit's mouth) runs away; pumps lift what they can: each
// pump's rate, scaled by how much of the lift to the outlet the region's pumps cover together (a
// pump lifts only so high: pumps are set in stages, one above another, as in Agricola's shafts).
//
// The state is a Float32Array `w`, each open cell's fill (0 dry .. 1 full), kept between steps;
// regions may join (a drift breaks into flooded old workings) or part (a collapse) and the water
// follows the cells it is in. Volumes are in cells (a cell's volume is the game's to say).
import { regions, cellXYZ } from './workings.js';

/** How a region's water settles: the cells' fill for `volume` (in cells) spread from the bottom up. */
export function settle(g, cells, volume, w) {
  for (const i of cells) w[i] = 0;
  if (volume <= 0) return { level: -Infinity };
  const byZ = new Map();
  for (const i of cells) { const z = Math.floor(i / (g.nx * g.ny)); if (!byZ.has(z)) byZ.set(z, []); byZ.get(z).push(i); }
  const zs = [...byZ.keys()].sort((a, b) => a - b);
  let left = volume; let level = zs[0];
  for (const z of zs) {
    const row = byZ.get(z);
    const f = Math.min(1, left / row.length);
    for (const i of row) w[i] = f;
    left -= f * row.length;
    level = z + f;
    if (left <= 1e-9) break;
  }
  return { level, spill: Math.max(0, left) };
}

/** The volume (in cells) below a height `zTop` (cells strictly beneath it, and part of the one it is in). */
function volumeBelow(g, cells, zTop) {
  let v = 0;
  for (const i of cells) { const z = Math.floor(i / (g.nx * g.ny)); v += Math.max(0, Math.min(1, zTop - z)); }
  return v;
}

/**
 * One step of water. `g` { nx, ny, nz }, `open`, `w` (the fill, changed in place), and `o`:
 *   table(x, y)      the groundwater table's height over column (x, y), in cells
 *   perm             a Float32Array: each open cell's inflow factor (its walls' permeability)
 *   k                cells of water a step per unit of permeability and cell of head
 *   outlets          cell indices where water leaves the workings (open to the air, or drains)
 *   pumps            [{ cell, rate (cells a step), lift (cells) }]: pumps whose cell is wet work
 *   cellMetres       (only for the report: lifts in metres)
 * Returns { inflow, drained, pumped, regions: [{ id, cells, level, volume, outlet, pumps }] , label }.
 */
export function waterStep(g, open, w, o) {
  const R = regions(g, open);
  const out = { inflow: 0, drained: 0, pumped: 0, regions: [], label: R.label };
  const outlets = new Set(o.outlets || []);
  const pumpsBy = new Map();
  for (const p of o.pumps || []) { const id = R.label[p.cell]; if (!id) continue; if (!pumpsBy.has(id)) pumpsBy.set(id, []); pumpsBy.get(id).push(p); }
  for (const reg of R.list) {
    let vol = 0; let inflow = 0;
    for (const i of reg.cells) {
      vol += w[i] || 0;
      const [x, y, z] = cellXYZ(g, i);
      const head = o.table(x, y) - (z + 0.5);
      if (head > 0) inflow += (o.perm ? o.perm[i] : 1) * head * (o.k ?? 0.01);
    }
    vol += inflow; out.inflow += inflow;
    // The lowest outlet: water above its floor runs away.
    let outZ = Infinity;
    for (const i of reg.cells) if (outlets.has(i)) outZ = Math.min(outZ, Math.floor(i / (g.nx * g.ny)));
    let drained = 0;
    if (outZ < Infinity) {
      const cap = volumeBelow(g, reg.cells, outZ + 0.05);
      if (vol > cap) { drained = vol - cap; vol = cap; }
    }
    out.drained += drained;
    // Pumps: those standing in water lift it toward the outlet (or the top of the region).
    const pumps = pumpsBy.get(reg.id) || [];
    let pumped = 0;
    if (pumps.length && vol > 0) {
      const lvl = settle(g, reg.cells, vol, w).level;
      const wet = pumps.filter((p) => Math.floor(p.cell / (g.nx * g.ny)) <= lvl);
      if (wet.length) {
        const intake = Math.min(...wet.map((p) => Math.floor(p.cell / (g.nx * g.ny))));
        const target = outZ < Infinity ? outZ : reg.zmax + 1;
        const need = Math.max(1, target - intake);
        const have = pumps.reduce((s, p) => s + (p.lift || 0), 0);
        const eff = Math.min(1, have / need);
        pumped = Math.min(vol, wet.reduce((s, p) => s + (p.rate || 0), 0) * eff);
        vol -= pumped;
      }
    }
    out.pumped += pumped;
    const s = settle(g, reg.cells, vol, w);
    out.regions.push({ id: reg.id, cells: reg.cells.length, zmin: reg.zmin, zmax: reg.zmax, level: s.level, volume: vol, inflow, drained, pumped, outlet: outZ, pumps: pumps.length });
  }
  // Closed cells hold no water.
  for (let i = 0; i < w.length; i++) if (!open[i]) w[i] = 0;
  return out;
}

/** The water's level in each region without a step (after cells opened or closed): re-settles `w` in place. */
export function resettle(g, open, w) {
  const R = regions(g, open);
  for (let i = 0; i < w.length; i++) if (!open[i]) w[i] = 0;
  for (const reg of R.list) { let v = 0; for (const i of reg.cells) v += w[i]; settle(g, reg.cells, v, w); }
  return R;
}
