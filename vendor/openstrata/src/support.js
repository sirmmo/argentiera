// Ground support in the workings: how likely each open cell is to fall in, and timber.
//
// A cell's roof and walls stand as well as the rock around it (`strength`, 0 loose to 1 sound),
// less well the wider the opening around it (`span`: its open neighbours in the plane and the
// one above: a stope is wider than a drift), when wet (water weakens the walls, and timber rots
// faster in it), and deeper down. Timber holds it as well as its condition (100 new, 0 rotten).
// A roll per cell per step decides which fall; a fallen cell is closed (rubble) and must be dug
// again. Pure: the random draws are the caller's (src/rng.js), in the cells' order.
import { neighbours } from './workings.js';

/**
 * The chance a step that each open cell falls: a Float32Array (0 for closed cells). `o`:
 * { strength: Float32Array (per cell: its walls' rock), timber: Uint8Array (condition), wet:
 * Float32Array or Uint8Array (water in the cell, or the rock around it wet), base (the chance for
 * loose untimbered rock), span (extra a neighbour open), wetK (multiplier when wet), depth (extra a
 * cell of depth below `surface(x, y)`), hold (how much new timber removes: 0.95), scale }.
 */
export function fallChance(g, open, o) {
  const p = new Float32Array(open.length);
  const nb = []; const nxy = g.nx * g.ny;
  for (let i = 0; i < open.length; i++) {
    if (!open[i]) continue;
    let span = 0;
    for (const j of neighbours(g, i, nb)) if (open[j]) span++;
    const weak = 1 - Math.max(0, Math.min(1, o.strength ? o.strength[i] : 0.5));
    let c = (o.base ?? 0.02) * weak * weak * (1 + (o.span ?? 0.5) * Math.max(0, span - 2));
    if (o.wet && o.wet[i]) c *= o.wetK ?? 1.5;
    if (o.depth && o.surface) { const x = i % g.nx; const y = Math.floor(i / g.nx) % g.ny; c *= 1 + o.depth * Math.max(0, o.surface(x, y) - Math.floor(i / nxy)); }
    const t = o.timber ? o.timber[i] / 100 : 0;
    c *= 1 - (o.hold ?? 0.95) * t;
    p[i] = Math.min(0.9, c * (o.scale ?? 1));
  }
  return p;
}

/** Timber ageing a step: each timbered open cell loses `rate` (and `wetK` times as much when wet). Returns the cells whose timber rotted away. */
export function ageTimber(timber, open, wet, rate = 1, wetK = 2) {
  const gone = [];
  for (let i = 0; i < timber.length; i++) {
    if (!timber[i]) continue;
    if (!open[i]) { timber[i] = 0; continue; }
    const t = Math.max(0, timber[i] - rate * (wet && wet[i] ? wetK : 1));
    timber[i] = Math.round(t);
    if (!timber[i]) gone.push(i);
  }
  return gone;
}
