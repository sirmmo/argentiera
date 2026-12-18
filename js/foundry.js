// The mine as a Foundry VTT scene description (js/ofm-scene.js). Argentiera plays a vertical
// section of the hill, so the scene is that section seen from the side, as the game shows it:
// one grid square is one cell, 2 m by 2 m; across is east, up is up. Walls run wherever a working
// (or the open air) meets solid rock; light comes from the machines' lanterns, the torches at the
// adit mouths and shaft collars, and the crews' lamps at the faces being worked. Timbering,
// ladders and machines are props; the rock is coloured by its kind, as in the game.
// Pure: no DOM, no three.js. `E` is the mine engine (mineEngine… in the vendored OpenStrata).

import { SCENE_FORMAT, mergeWalls, r3 } from './ofm-scene.js';

// The menu's "Export to Foundry" (false hides it; so does ?foundry=off).
export const FOUNDRY_EXPORT = true;
export const SKY_ROWS = 3; // open air shown over the highest ground
export const DEPTH_MARGIN = 3; // rock shown under the deepest working

export const LIGHTS = {
  lamp: { bright_m: 3, dim_m: 6, color: '#ffc070', kind: 'lantern' },
  lantern: { bright_m: 4, dim_m: 8, color: '#ffd08a', kind: 'lantern' },
  torch: { bright_m: 6, dim_m: 12, color: '#ff9b40', kind: 'torch' },
  crystal: { bright_m: 2, dim_m: 5, color: '#8fd0ff', kind: 'crystal' },
};

const hex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join('');
const dim = (rgb, k) => rgb.map((v) => v * k);

/**
 * The scene description of a mine.
 * @param E     the mine engine
 * @param st    a mine (E.load(save) or the live one)
 * @param opts  { title, link, label(kind, id) → words for notes (machines: kind 'machine') }
 */
export function toFoundryScene(E, st, { title = null, link = null, label = null } = {}) {
  const { nx, nz } = st.g;
  const voxel = E.M.game.voxel || 2;
  const top = (x) => E.topAt(st, x);
  const c = (x, z) => x + nx * z;
  let high = 0;
  for (let x = 0; x < nx; x++) high = Math.max(high, top(x));
  let low = nz;
  for (let i = 0; i < st.open.length; i++) if (st.open[i]) low = Math.min(low, Math.floor(i / nx));
  if (low === nz) low = Math.max(0, high - 12); // nothing dug yet: the hill's upper part
  const zMin = Math.max(0, low - DEPTH_MARGIN);
  const zMax = Math.min(nz + SKY_ROWS, high + SKY_ROWS); // exclusive
  const rows = zMax - zMin;
  // cell (x, z) → the scene's square (x, y), y counted down from the top
  const Y = (z) => zMax - 1 - z;

  // What a cell is: 'sky', 'open' (a working), 'rubble' (fallen in) or 'rock'.
  const what = (x, z) => {
    if (x < 0 || x >= nx || z < 0) return 'rock';
    if (z >= top(x)) return 'sky';
    if (z >= nz) return 'sky';
    const i = c(x, z);
    if (st.open[i]) return st.rubble[i] ? 'rubble' : 'open';
    return 'rock';
  };
  const passable = (w) => w === 'sky' || w === 'open';

  const walls = [];
  for (let z = zMin; z < zMax; z++) {
    for (let x = 0; x < nx; x++) {
      const a = passable(what(x, z));
      // east side
      if (x + 1 < nx && a !== passable(what(x + 1, z))) walls.push({ c: [x + 1, Y(z), x + 1, Y(z) + 1], kind: 'wall' });
      // the side above
      if (z + 1 < zMax && a !== passable(what(x, z + 1))) walls.push({ c: [x, Y(z), x + 1, Y(z)], kind: 'wall' });
    }
  }

  // Floors: rock by its kind (darker where nobody has looked yet), the workings, water, ore seen.
  const cellColour = (x, z) => {
    const w = what(x, z);
    if (w === 'sky') return null;
    const i = c(x, z);
    if (w === 'open') return st.water[i] >= 0.5 ? 'water' : 'open';
    if (w === 'rubble') return hex([0.42, 0.39, 0.35]);
    const r = E.cell(st, x, z);
    const def = E.M.rocks[r.rock];
    const rgb = def?.rgb || [0.5, 0.48, 0.45];
    if (st.known[i] && r.ore && E.M.ores?.[r.ore]?.rgb) return hex(E.M.ores[r.ore].rgb);
    return hex(st.known[i] ? dim(rgb, 0.8) : dim(rgb, 0.55));
  };
  const floors = [];
  for (let z = zMin; z < zMax; z++) {
    let x0 = 0;
    let cur = cellColour(0, z);
    for (let x = 1; x <= nx; x++) {
      const v = x < nx ? cellColour(x, z) : Symbol('end');
      if (v === cur) continue;
      if (cur) {
        const poly = [[x0, Y(z)], [x, Y(z)], [x, Y(z) + 1], [x0, Y(z) + 1]];
        if (cur === 'open') floors.push({ role: 'earth', poly });
        else if (cur === 'water') floors.push({ role: 'water', poly });
        else floors.push({ role: 'rock', color: cur, poly });
      }
      x0 = x;
      cur = v;
    }
  }

  const lights = [];
  const props = [];
  const notes = [];
  const name = (kind, id) => (label ? label(kind, id) : null) || id;
  const centre = (i) => { const x = i % nx; const z = Math.floor(i / nx); return [x + 0.5, Y(z) + 0.5]; };
  // Machines: a lantern by each.
  for (const m of st.machines || []) {
    const [x, y] = centre(m.cell);
    if (y < 0 || y > rows) continue;
    props.push({ x, y, w: 0.9, h: 0.9, rot: 0, kind: 'machine' });
    lights.push({ x, y: r3(y - 0.3), ...LIGHTS.lantern });
    notes.push({ x, y, text: name('machine', m.type) });
  }
  // Adit mouths and shaft collars: torches.
  for (let i = 0; i < st.open.length; i++) {
    if (!st.open[i] || !E.isPortal(st, i)) continue;
    const [x, y] = centre(i);
    lights.push({ x, y, ...LIGHTS.torch });
    const k = E.KIND_OF[st.kind[i]];
    notes.push({ x, y: r3(y - 0.6), text: name('portal', k === 'shaft' ? 'shaft' : 'adit') });
  }
  // The faces being worked: the crew's lamps.
  for (const p of st.plans || []) {
    if (p.state === 'done' || !p.cells?.length) continue;
    const i = p.cells[Math.min(p.i ?? 0, p.cells.length - 1)];
    const [x, y] = centre(i);
    lights.push({ x, y, ...LIGHTS.lamp });
  }
  // Timbering, ladders in the shafts, crystals that glow (in a fantasy mine).
  for (let i = 0; i < st.open.length; i++) {
    const [x, y] = centre(i);
    if (y < 0 || y > rows) continue;
    if (st.open[i] && st.timber[i] > 0) props.push({ x, y: r3(y - 0.42), w: 1, h: 0.16, rot: 0, kind: 'timber' });
    if (st.open[i] && (E.KIND_OF[st.kind[i]] === 'shaft' || E.KIND_OF[st.kind[i]] === 'raise')) props.push({ x, y, w: 0.3, h: 1, rot: 0, kind: 'ladder' });
    if (!st.open[i] && st.known[i]) {
      const zx = E.xzOf(st, i);
      if (E.cell(st, zx[0], zx[1]).ore === 'crystal') lights.push({ x, y, ...LIGHTS.crystal });
    }
  }

  return {
    format: SCENE_FORMAT,
    source: 'argentiera',
    title: title || `Argentiera ${st.seed ?? ''}`.trim(),
    ref: st.seed != null ? String(st.seed) : null,
    link,
    grid: { type: 'square', distance: voxel, units: 'm' },
    size: [nx, rows],
    view: 'section', // seen from the side: up is up
    frame: { zMax, zMin }, // the section's rows shown (cells), for the game's own picture
    ground: 'sky',
    floors,
    lines: [],
    walls: mergeWalls(walls),
    lights,
    props,
    notes,
  };
}
