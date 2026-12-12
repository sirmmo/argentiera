// The air in the workings: how good it is in each open cell (src/workings.js).
//
// Fresh air comes in where the workings open to the outside (a shaft's collar, an adit's mouth,
// an air shaft) and carries so far along them (`reach`, in cells), then fades over `decay` cells;
// ventilating machines (bellows, fans) are sources of their own with their own reach. Two openings
// at different heights make a draught (warm air rises out of one, fresh air falls in at the
// other), which carries it further (`draught`); air settles bad in the low places of the workings,
// below the highest opening (`depth`: quality lost a cell of depth below the openings). The quality
// is 1 (good) to 0 (a lamp goes out, and a miner cannot breathe).
import { regions, distances } from './workings.js';

/**
 * `o`: { fresh: [cells open to the outside], fans: [{ cell, reach }], reach (cells), decay (cells),
 * draught: { dz (cells of height between two openings), k (reach multiplied) }, depth (quality a
 * cell below the lowest opening), scale (multiplies the losses) }.
 * Returns { q: Float32Array (1 for closed cells), draughtRegions: Set }.
 */
export function airField(g, open, o) {
  const q = new Float32Array(open.length).fill(1);
  const R = regions(g, open);
  const nxy = g.nx * g.ny;
  const zOf = (i) => Math.floor(i / nxy);
  const fresh = (o.fresh || []).filter((i) => open[i]);
  const draughty = new Set();
  const byReg = new Map();
  for (const f of fresh) { const id = R.label[f]; if (!byReg.has(id)) byReg.set(id, []); byReg.get(id).push(f); }
  for (const [id, fs] of byReg) { const zs = fs.map(zOf); if (Math.max(...zs) - Math.min(...zs) >= (o.draught?.dz ?? 5)) draughty.add(id); }
  const reach = o.reach ?? 10; const decay = Math.max(1, o.decay ?? 10); const scale = o.scale ?? 1;
  // The best "reach left" at each cell, from any source.
  const left = new Float32Array(open.length).fill(-Infinity);
  const sources = [...fresh.map((c) => ({ cell: c, reach: reach * (draughty.has(R.label[c]) ? o.draught?.k ?? 1.6 : 1) })), ...(o.fans || []).filter((f) => open[f.cell]).map((f) => ({ cell: f.cell, reach: f.reach }))];
  for (const s of sources) {
    const d = distances(g, open, [s.cell], Math.ceil(s.reach + decay * 2 / Math.max(0.2, scale)));
    for (let i = 0; i < d.length; i++) if (d[i] !== Infinity) left[i] = Math.max(left[i], s.reach - d[i]);
  }
  // The highest opening of each region: air settles bad below it.
  const lowest = new Map();
  for (const f of fresh) { const id = R.label[f]; lowest.set(id, Math.min(lowest.get(id) ?? Infinity, zOf(f))); }
  for (const reg of R.list) {
    const top = lowest.get(reg.id);
    for (const i of reg.cells) {
      let v = left[i] === -Infinity ? 0 : Math.min(1, 1 + left[i] / (decay / scale));
      if (top !== undefined && o.depth) v -= Math.max(0, top - zOf(i)) * o.depth * scale * (left[i] > 0 ? 0.5 : 1);
      q[i] = Math.max(0, Math.min(1, v));
    }
  }
  return { q, draughtRegions: draughty };
}
