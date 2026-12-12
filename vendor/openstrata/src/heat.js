// Heat in the workings (src/workings.js): each open cell is as hot as the hottest rock around it
// (a rock's `heat`, 0 cool to 1 burning: a fantasy's fire layer, a hot spring's rock), and hotter
// the deeper it lies (`depth`: heat a cell below the surface); coolers (frost runes, a cold draught
// led down) take heat away for a reach along the workings, less the farther they are.
import { neighbours, distances } from './workings.js';

/**
 * `o`: { rockHeat(i): the heat of a closed cell's rock, depth (heat a cell of depth), below(i): a
 * cell's depth in cells, coolers: [{ cell, reach (cells), power }] }. Returns a Float32Array (0 for
 * closed cells).
 */
export function heatField(g, open, o) {
  const h = new Float32Array(open.length); const nb = [];
  for (let i = 0; i < open.length; i++) {
    if (!open[i]) continue;
    let v = 0;
    for (const j of neighbours(g, i, nb)) if (!open[j]) v = Math.max(v, o.rockHeat(j));
    if (o.depth && o.below) v += o.depth * o.below(i);
    h[i] = v;
  }
  for (const c of o.coolers || []) {
    if (!open[c.cell]) continue;
    const d = distances(g, open, [c.cell], Math.ceil(c.reach));
    for (let i = 0; i < h.length; i++) if (d[i] !== Infinity) h[i] = Math.max(0, h[i] - (c.power ?? 1) * (1 - d[i] / Math.max(1, c.reach)));
  }
  return h;
}
