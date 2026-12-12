// Rock formation: a mountain made, like a site, by running its history forward, oldest first,
// for games about mines rather than excavations (src/formation.js makes an archaeological site;
// this module makes a massif of rock in the same voxels).
//
// A massif's history is a list of events (a scenario's `[[massif.event]]`), each one of:
//
//   bed        a sedimentary or metamorphic bed laid on what is there: rock, thickness (m), dip
//              (degrees, rising to the east when positive), wave (m: how much its base undulates)
//   intrusion  a body of rock forced into what is there (a stock, a dome, a lava): rock, at
//              [x, z] (fractions of the massif's width and height), radius [rx, rz] (m)
//   fault      a normal fault: at (fraction of the width, where it crosses mid-height), dip
//              (degrees; the hanging wall is the side it dips toward), throw (m the hanging wall
//              drops); everything laid before it is offset, everything after it is not
//   vein       a hydrothermal vein: a dipping sheet of ore in a gangue rock; at, dip, width [a, b]
//              (m), grade [a, b] (fraction of the ore's richest), pinch (the share of its length
//              that is barren: where it pinches out), from/to (the heights it spans, fractions);
//              `along = "<fault id>"` puts it on a fault's plane
//   lens       a lens or replacement body of ore (a skarn at a contact): at, radius, grade, rock,
//              and `host` (it replaces only that rock, when given)
//   surface    the mountain's shape (erosion cuts everything above it): peak (fraction), height
//              and base (m), the slopes west and east (exponents of the profile), rough (m), and
//              a cover of soil over it (cover: a rock, cover_depth: m)
//   weather    the oxidised zone: ore within `depth` m of the surface is weathered (each ore's
//              `oxide`, with its grades scaled by the oxide's factors), rock tinted
//   water      the groundwater table: `level` (0 at the valley floor, 1 at the surface), `valley`
//              (the valley floor's height, a fraction), springs where it meets the slope
//   old        old workings (Etruscan pits, an older miners' drift; a fantasy hall; a natural
//              cavern, or an underground sea when flooded): kind "pits", "drift", "hall" or "cavern", count, size, flooded (a chance), creatures (fantasy), rock (the
//              walls of a hall: worked stone)
//
//   ley        a ley line (fantasy): a sheet through the rock; ores near it are richer
//   impact     a star fallen long ago (fantasy): a bowl in the surface, shattered rock, its metal
//   crystals   clusters of glowing crystals (fantasy): an ore of their own
//
// Any event may carry `chance` (drawn), and `fantasy = true` (it happens only in the fantasy
// version of the massif) or `fantasy = false` (only in the historical one).
//
// The result: every voxel's rock (0 is air), the rock a vein or lens replaced (`host`: what the
// rock looked like before, for a view of what is not yet known), its ore and grade, whether it is oxidised, old
// workings (open from the start, flooded or not), the surface's height and the water table's per
// column, faults, veins. Everything random comes from the seed: the same seed and options give
// the same massif, voxel for voxel. Lengths are in metres; the voxel's edge is the massif's.
import { seedFrom, rand, randInt } from './rng.js';

/** The version of the shapes made here: a save records it, and one made by another is refused. */
export const ROCK_GRID = 1;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;

function num(r, v, dflt) {
  if (v === undefined || v === null) return dflt;
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return v.length === 1 ? v[0] : v[0] + rand(r) * (v[1] - v[0]);
  return dflt;
}
const pair = (r, v, d) => (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number') ? v : [num(r, v, d[0]), num(r, v, d[1])]);

/** Smooth value noise in [0, 1) on a lattice of `scale` voxels (1-D or 2-D). */
export function noise2(seed, x, y, scale) {
  const h = (ix, iy) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const fx = x / scale; const fy = y / scale;
  const ix = Math.floor(fx); const iy = Math.floor(fy);
  const tx = fx - ix; const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
  const a = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * sx;
  const b = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * sx;
  return a + (b - a) * sy;
}

/**
 * The massif's size in voxels for a definition and options: { nx, ny, nz, voxel }. `opts.scale`
 * ({ width, height }) stretches it (a bigger massif from the land around it).
 */
export function massifSize(def, opts = {}) {
  const voxel = Number(opts.voxel ?? def.voxel ?? 2);
  const [w, d, h] = def.size;
  const sw = opts.scale?.width ?? 1; const sh = opts.scale?.height ?? 1;
  return { voxel, nx: Math.max(8, Math.round((w * sw) / voxel)), ny: Math.max(2, Math.round(d / voxel)), nz: Math.max(8, Math.round((h * sh) / voxel)) };
}

/**
 * Makes a massif. `rocks` and `ores` are the game's (by id: { id, ... , oxide, ox_grade }), `def`
 * the scenario's massif ({ size: [w, d, h] m, voxel, event: [...] }). `opts`: { fantasy, scale:
 * { width, height } (the size's factors), hard (added to every rock's hardness index, from the
 * land around it), voxel }. Returns the massif (see the top of this file).
 */
export function generateMassif(game, def, seed, opts = {}) {
  const { rocks, ores } = game;
  const { voxel, nx, ny, nz } = massifSize(def, opts);
  const N = nx * ny * nz; const NC = nx * ny;
  if (N > 4e6) throw new Error(`massif too big: ${nx}×${ny}×${nz}`);
  const r = { rng: seedFrom(`${seed}|massif|${opts.fantasy ? 'f' : 'h'}`) };
  const ns = seedFrom(`noise|${seed}`) | 0;
  const rockIds = [null, ...Object.keys(rocks)];
  const oreIds = [null, ...Object.keys(ores)];
  const rockIx = (id) => { const k = rockIds.indexOf(id); if (k < 1) throw new Error(`unknown rock ${id}`); return k; };
  const oreIx = (id) => { const k = oreIds.indexOf(id); if (k < 1) throw new Error(`unknown ore ${id}`); return k; };
  const M = {
    seed: String(seed), grid: ROCK_GRID, nx, ny, nz, voxel, fantasy: !!opts.fantasy,
    rock: new Uint8Array(N), ore: new Uint8Array(N), grade: new Uint8Array(N), ox: new Uint8Array(N),
    tone: new Int8Array(N), host: new Uint8Array(N), old: new Uint8Array(N), ley: new Uint8Array(N), wet: new Uint8Array(N), creature: new Uint8Array(N),
    top: new Int16Array(NC), table: new Float32Array(NC), springs: [],
    rockIds, oreIds, faults: [], veins: [], lenses: [], olds: [], beds: [], events: [],
  };
  const ix = (x, y, z) => x + nx * (y + ny * z);
  const m2v = (m) => m / voxel;
  // The height of the pile laid so far, per column (beds stack on it).
  const pile = new Float32Array(NC);
  const fid = new Map();
  const events = (def.event || []).filter((e) => e.fantasy === undefined || !!e.fantasy === M.fantasy);
  let n = 0;
  for (const e of events) {
    n++;
    if (e.chance !== undefined && rand(r) >= e.chance) continue;
    M.events.push(e.do);
    if (e.do === 'bed') {
      const k = rockIx(e.rock);
      const thick = m2v(num(r, e.thickness, 20));
      const slope = Math.tan(num(r, e.dip, 0) * DEG);
      const wave = m2v(num(r, e.wave, 1));
      const s = ns + n * 101;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const c = x + nx * y;
        const t = Math.max(0.5, thick + slope * (x - nx / 2) * 0.5 + (noise2(s, x, y * 3, 9) - 0.5) * 2 * wave);
        const z0 = Math.round(pile[c]); const z1 = Math.min(nz, Math.round(pile[c] + t));
        for (let z = z0; z < z1; z++) { const i = ix(x, y, z); M.rock[i] = k; M.ore[i] = 0; M.grade[i] = 0; M.host[i] = 0; }
        pile[c] = pile[c] + t;
      }
      M.beds.push({ rock: e.rock });
    } else if (e.do === 'intrusion') {
      const k = rockIx(e.rock);
      const [ax, az] = pair(r, e.at, [0.5, 0.3]);
      const [rx, rz] = pair(r, e.radius, [10, 10]).map(m2v);
      const cx = ax * nx; const cz = az * nz; const s = ns + n * 131;
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const d = ((x + 0.5 - cx) / rx) ** 2 + ((z + 0.5 - cz) / rz) ** 2;
        if (d <= 1 + (noise2(s, x, z, 5) - 0.5) * 0.5) { const i = ix(x, y, z); M.rock[i] = k; M.ore[i] = 0; M.grade[i] = 0; M.host[i] = 0; }
      }
    } else if (e.do === 'fault') {
      const at = num(r, e.at, 0.5) * nx; const dip = num(r, e.dip, 70) * DEG; const thr = Math.round(m2v(num(r, e.throw, 8)));
      const dir = e.toward === 'west' ? -1 : 1;     // which way the plane dips (the hanging wall's side)
      const run = 1 / Math.tan(dip);
      // The plane's x at height z; voxels beyond it (in the dip's direction) are the hanging wall.
      const planeX = (z) => at + dir * (z - nz / 2) * -run;
      const hang = (x, z) => (dir > 0 ? x + 0.5 > planeX(z) : x + 0.5 < planeX(z));
      const f = { id: e.id || `fault${M.faults.length + 1}`, at, dip: num(r, e.dip, 70), dir, throw: thr * voxel, planeX };
      M.faults.push(f); fid.set(f.id, f);
      if (thr) {
        // The hanging wall drops: each of its voxels takes what lay `thr` above it.
        for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
          for (let z = 0; z < nz; z++) {
            if (!hang(x, z)) continue;
            const i = ix(x, y, z); const zs = z + thr;
            if (zs < nz) { const j = ix(x, y, zs); M.rock[i] = M.rock[j]; M.ore[i] = M.ore[j]; M.grade[i] = M.grade[j]; M.host[i] = M.host[j]; } else { M.rock[i] = 0; M.ore[i] = 0; M.grade[i] = 0; M.host[i] = 0; }
          }
          const c = x + nx * y;
          if (hang(x, pile[c])) pile[c] = Math.max(0, pile[c] - thr);
        }
      }
    } else if (e.do === 'vein' || e.do === 'lens') {
      const o = oreIx(e.ore);
      const g = rocks[e.rock] ? rockIx(e.rock) : 0;
      const [g0, g1] = pair(r, e.grade, [0.3, 0.9]);
      const s = ns + n * 173;
      const host = e.host ? rockIx(e.host) : 0;
      if (e.do === 'vein') {
        const along = e.along ? fid.get(e.along) : null;
        const dip = (along ? along.dip : num(r, e.dip, 70)) * DEG; const dir = along ? along.dir : e.toward === 'west' ? -1 : 1;
        const at = along ? along.at + num(r, e.offset, 0) / voxel : num(r, e.at, 0.5) * nx;
        const [w0, w1] = pair(r, e.width, [1, 3]).map(m2v);
        const pinch = num(r, e.pinch, 0.3);
        const zf = num(r, e.from, 0) * nz; const zt = num(r, e.to, 1) * nz;
        const run = 1 / Math.tan(dip);
        const cxAt = (z) => at + dir * (z - nz / 2) * -run;
        const v = { ore: e.ore, at, dip: dip / DEG, dir, from: zf, to: zt, cells: 0 };
        for (let z = Math.max(0, Math.floor(zf)); z < Math.min(nz, Math.ceil(zt)); z++) for (let y = 0; y < ny; y++) {
          // Pinch and swell along the dip and the strike: where the noise is low the vein is barren.
          const sw = noise2(s, z, y * 2, 6);
          if (sw < pinch) continue;
          const w = w0 + (w1 - w0) * clamp((sw - pinch) / Math.max(0.05, 1 - pinch), 0, 1);
          const cx = cxAt(z + 0.5);
          for (let x = Math.max(0, Math.floor(cx - w)); x <= Math.min(nx - 1, Math.ceil(cx + w)); x++) {
            if (Math.abs(x + 0.5 - cx) > w / 2 + 0.5) continue;
            const i = ix(x, y, z);
            if (!M.rock[i] || (host && M.rock[i] !== host)) continue;
            if (g) { if (!M.host[i]) M.host[i] = M.rock[i]; M.rock[i] = g; }
            M.ore[i] = o;
            const q = g0 + (g1 - g0) * noise2(s + 7, x * 3 + z, y * 3 + z, 4);
            M.grade[i] = clamp(Math.round(q * 255), 1, 255);
            v.cells++;
          }
        }
        M.veins.push(v);
      } else {
        const [ax, az] = pair(r, e.at, [0.5, 0.3]);
        const [rx, rz] = pair(r, e.radius, [8, 5]).map(m2v);
        const cx = ax * nx; const cz = az * nz;
        const l = { ore: e.ore, at: [cx, cz], cells: 0 };
        for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
          const d = ((x + 0.5 - cx) / rx) ** 2 + ((z + 0.5 - cz) / rz) ** 2;
          if (d > 1 + (noise2(s, x + y, z, 4) - 0.5) * 0.6) continue;
          const i = ix(x, y, z);
          if (!M.rock[i] || (host && M.rock[i] !== host)) continue;
          if (g) { if (!M.host[i]) M.host[i] = M.rock[i]; M.rock[i] = g; }
          M.ore[i] = o;
          const q = (g0 + (g1 - g0) * noise2(s + 3, x * 2, z * 2 + y, 3)) * (1 - 0.5 * clamp(d, 0, 1));
          M.grade[i] = clamp(Math.round(q * 255), 1, 255);
          l.cells++;
        }
        M.lenses.push(l);
      }
    } else if (e.do === 'surface') {
      const peak = num(r, e.peak, 0.5) * nx;
      const H = m2v(num(r, e.height, 60) * (opts.scale?.height ?? 1)); const B = m2v(num(r, e.base, 10));
      const pw = num(r, e.west, 1.3); const pe = num(r, e.east, 1.3);
      const rough = m2v(num(r, e.rough, 2)); const s = ns + n * 211;
      const cover = e.cover ? rockIx(e.cover) : 0; const coverD = Math.max(1, Math.round(m2v(num(r, e.cover_depth, 1))));
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const u = x + 0.5 < peak ? (peak - x - 0.5) / Math.max(1, peak) : (x + 0.5 - peak) / Math.max(1, nx - peak);
        const shape = 1 - Math.pow(clamp(u, 0, 1), x + 0.5 < peak ? pw : pe);
        const zt = clamp(Math.round(B + (H - B) * shape + (noise2(s, x, y * 2, 7) - 0.5) * 2 * rough), 2, nz - 1);
        const c = x + nx * y;
        M.top[c] = zt;
        for (let z = zt; z < nz; z++) { const i = ix(x, y, z); M.rock[i] = 0; M.ore[i] = 0; M.grade[i] = 0; M.host[i] = 0; }
        // Whatever the beds left short of the surface is filled with the last bed's rock.
        for (let z = 0; z < zt; z++) { const i = ix(x, y, z); if (!M.rock[i]) M.rock[i] = M.rock[ix(x, y, Math.max(0, z - 1))] || 1; }
        // A cover of soil over the rock (`cover`, `cover_depth` m), where nothing richer shows.
        if (cover) for (let z = Math.max(0, zt - coverD); z < zt; z++) { const i = ix(x, y, z); if (!M.ore[i]) M.rock[i] = cover; }
      }
    } else if (e.do === 'weather') {
      const d = m2v(num(r, e.depth, 10));
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const zt = M.top[x + nx * y];
        for (let z = Math.max(0, Math.floor(zt - d)); z < zt; z++) {
          const i = ix(x, y, z);
          if (!M.rock[i]) continue;
          M.ox[i] = 1;
          M.tone[i] = clamp(M.tone[i] - 10, -100, 100);
          const od = M.ore[i] ? ores[oreIds[M.ore[i]]] : null;
          if (od?.oxide && ores[od.oxide]) {
            M.ore[i] = oreIx(od.oxide);
            M.grade[i] = clamp(Math.round(M.grade[i] * (od.ox_factor ?? 1)), 1, 255);
          }
        }
      }
    } else if (e.do === 'water') {
      const lv = num(r, e.level, 0.5); const vz = num(r, e.valley, 0.1) * nz;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const c = x + nx * y; const zt = M.top[c];
        M.table[c] = Math.min(zt - 0.5, vz + (zt - vz) * lv);
      }
      // Smooth along x (water tables are flatter than the hills).
      for (let pass = 0; pass < 3; pass++) for (let y = 0; y < ny; y++) {
        const row = Array.from({ length: nx }, (_, x) => M.table[x + nx * y]);
        for (let x = 1; x < nx - 1; x++) M.table[x + nx * y] = Math.min(M.top[x + nx * y] - 0.5, (row[x - 1] + 2 * row[x] + row[x + 1]) / 4);
      }
      for (let x = 1; x < nx - 1; x++) {
        const c = x + nx * Math.floor(ny / 2);
        if (M.top[c] - M.table[c] < 1.2 && M.top[c] > vz + 1) M.springs.push(x);
      }
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (z < M.table[x + nx * y]) M.wet[ix(x, y, z)] = 1;
    } else if (e.do === 'old') {
      const count = Math.round(num(r, e.count, 2));
      const k = e.rock && rocks[e.rock] ? rockIx(e.rock) : 0;
      for (let q = 0; q < count; q++) {
        const o = { kind: e.kind || 'pits', cells: [], flooded: rand(r) < num(r, e.flooded, 0), creatures: rand(r) < num(r, e.creatures, 0) };
        const ymid = Math.floor(ny / 2);
        if (o.kind === 'pits' || o.kind === 'drift') {
          // Old miners followed the ore where it showed: start above an ore voxel near the surface, if any.
          const cands = [];
          for (let x = 2; x < nx - 2; x++) {
            const zt = M.top[x + nx * ymid];
            for (let z = zt - 1; z >= Math.max(0, zt - 4); z--) if (M.ore[ix(x, ymid, z)]) { cands.push(x); break; }
          }
          const x0 = cands.length ? cands[randInt(r, cands.length)] : 2 + randInt(r, nx - 4);
          const depth = Math.max(2, Math.round(m2v(num(r, e.depth, 8))));
          const zt = M.top[x0 + nx * ymid];
          for (let z = zt - 1; z >= Math.max(1, zt - depth); z--) o.cells.push([x0, z]);
          if (o.kind === 'drift') {
            const zb = Math.max(1, zt - depth); const dirx = rand(r) < 0.5 ? -1 : 1; const len = Math.round(m2v(num(r, e.length, 10)));
            for (let s = 1; s <= len; s++) { const x = x0 + dirx * s; if (x < 1 || x >= nx - 1) break; o.cells.push([x, zb]); }
          }
        } else if (o.kind === 'cavern') {
          // A natural cavern (an underground lake or sea when flooded): a rounded void, no walls.
          const [ax, az] = pair(r, e.at, [0.2 + rand(r) * 0.6, 0.1 + rand(r) * 0.3]);
          const [rw, rh] = pair(r, e.size, [20, 8]).map((v) => Math.max(1.5, m2v(v) / 2));
          const cx = ax * nx; const cz = az * nz; const s2 = ns + n * 307 + q;
          for (let z = Math.max(1, Math.floor(cz - rh - 1)); z <= Math.ceil(cz + rh + 1); z++) for (let x = Math.max(1, Math.floor(cx - rw - 1)); x <= Math.min(nx - 2, Math.ceil(cx + rw + 1)); x++) {
            const d = ((x + 0.5 - cx) / rw) ** 2 + ((z + 0.5 - cz) / rh) ** 2;
            if (d <= 1 + (noise2(s2, x, z, 4) - 0.5) * 0.5 && z < M.top[x + nx * ymid] - 3) o.cells.push([x, z]);
          }
        } else {
          // A hall: a wide chamber deep in the massif, its walls of worked stone.
          const [ax, az] = pair(r, e.at, [0.3 + rand(r) * 0.4, 0.15 + rand(r) * 0.2]);
          const [w, h] = pair(r, e.size, [16, 6]).map((v) => Math.max(2, Math.round(m2v(v))));
          const x0 = clamp(Math.round(ax * nx - w / 2), 1, nx - w - 1); const z0 = clamp(Math.round(az * nz), 1, nz - h - 2);
          for (let z = z0; z < z0 + h; z++) for (let x = x0; x < x0 + w; x++) if (z < M.top[x + nx * ymid] - 2) o.cells.push([x, z]);
          if (k) for (let z = z0 - 1; z <= z0 + h; z++) for (let x = x0 - 1; x <= x0 + w; x++) for (let y = 0; y < ny; y++) {
            if (x < 0 || z < 0 || x >= nx || z >= nz || z >= M.top[x + nx * y]) continue;
            const i = ix(x, y, z); if (M.rock[i] && !M.ore[i]) { M.rock[i] = k; M.tone[i] = ((x + z) % 2) * 12 - 6; }
          }
        }
        o.cells = o.cells.filter(([x, z]) => x >= 0 && z >= 0 && x < nx && z < nz && M.rock[ix(x, ymid, z)]);
        if (!o.cells.length) continue;
        const id = M.olds.length + 1;
        for (const [x, z] of o.cells) for (let y = 0; y < ny; y++) { const i = ix(x, y, z); M.old[i] = id; if (o.creatures) M.creature[i] = 1; }
        M.olds.push({ id, ...o });
      }
    } else if (e.do === 'ley') {
      // A ley line: a sheet through the rock (like a vein's plane) that the ores near it are richer
      // for (`boost` their grade, within `reach` m); its voxels are marked (M.ley) for the game.
      const at = num(r, e.at, 0.5) * nx; const dip = num(r, e.dip, 75) * DEG; const dir = e.toward === 'west' ? -1 : 1;
      const w = m2v(num(r, e.width, 2)); const reach = m2v(num(r, e.reach, 6)); const boost = num(r, e.boost, 1.5);
      const run = 1 / Math.tan(dip);
      const cxAt = (z) => at + dir * (z - nz / 2) * -run;
      const line = { at, dip: dip / DEG, dir, cells: 0 };
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = ix(x, y, z); if (!M.rock[i]) continue;
        const d = Math.abs(x + 0.5 - cxAt(z + 0.5));
        if (d <= w / 2) { M.ley[i] = 1; line.cells++; }
        if (M.ore[i] && d <= reach) M.grade[i] = clamp(Math.round(M.grade[i] * (1 + (boost - 1) * (1 - d / Math.max(1, reach)))), 1, 255);
      }
      (M.leys ||= []).push(line);
    } else if (e.do === 'impact') {
      // A star fallen long ago: a bowl in the surface, shattered rock under it, the star's metal at its heart.
      const cx = num(r, e.at, 0.5) * nx; const R = m2v(num(r, e.radius, 20)); const D = m2v(num(r, e.depth, 10));
      const k = e.rock ? rockIx(e.rock) : 0; const o = e.ore ? oreIx(e.ore) : 0; const [g0, g1] = pair(r, e.grade, [0.5, 1]);
      const s = ns + n * 241;
      for (let y = 0; y < ny; y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(nx - 1, Math.ceil(cx + R)); x++) {
        const c = x + nx * y; const u = (x + 0.5 - cx) / R; if (Math.abs(u) > 1) continue;
        const cut = Math.round(D * (1 - u * u));
        const zt = Math.max(2, M.top[c] - cut);
        for (let z = zt; z < M.top[c]; z++) { const i = ix(x, y, z); M.rock[i] = 0; M.ore[i] = 0; M.grade[i] = 0; M.host[i] = 0; }
        M.top[c] = zt;
        // The shattered rock: a lens under the bowl; the metal at its deepest part.
        const thick = Math.round(D * 0.9 * (1 - u * u)) + 1;
        for (let z = Math.max(0, zt - thick); z < zt; z++) {
          const i = ix(x, y, z); if (!M.rock[i]) continue;
          if (k) { if (!M.host[i]) M.host[i] = M.rock[i]; M.rock[i] = k; }
          if (o && z < zt - thick * 0.45 && noise2(s, x, z + y, 3) > 0.35) { M.ore[i] = o; M.grade[i] = clamp(Math.round((g0 + (g1 - g0) * noise2(s + 1, x * 2, z, 2)) * 255), 1, 255); }
        }
      }
      M.impact = { at: cx, radius: R * voxel, depth: D * voxel };
    } else if (e.do === 'crystals') {
      // Glowing crystals in clusters (a fantasy massif's): an ore of their own in the rock they grow in.
      const o = oreIx(e.ore); const host = e.host ? rockIx(e.host) : 0;
      const count = Math.round(num(r, e.count, 6)); const zf = num(r, e.from, 0) * nz; const zt = num(r, e.to, 0.5) * nz;
      for (let q = 0; q < count; q++) {
        const cx = 1 + randInt(r, nx - 2); const cz = Math.round(zf + rand(r) * (zt - zf)); const rad = 1 + rand(r) * 1.5;
        for (let z = Math.floor(cz - rad); z <= cz + rad; z++) for (let y = 0; y < ny; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
          if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
          if ((x - cx) ** 2 + (z - cz) ** 2 > rad * rad) continue;
          const i = ix(x, y, z); if (!M.rock[i] || (host && M.rock[i] !== host)) continue;
          M.ore[i] = o; M.grade[i] = clamp(Math.round((0.5 + rand(r) * 0.5) * 255), 1, 255);
        }
      }
    } else {
      throw new Error(`massif event ${n}: unknown event ${JSON.stringify(e.do)}`);
    }
  }
  // A rock's tone: a little banding, so beds read as beds.
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = ix(x, y, z);
    if (!M.rock[i]) continue;
    M.tone[i] = clamp(M.tone[i] + Math.round((noise2(ns + 5, x, z * 3 + y, 3) - 0.5) * 16), -100, 100);
  }
  return M;
}

/** Counts of the massif's voxels by ore id (in the rock, not mined): { ore: voxels }. */
export function oreVolume(M) {
  const out = {};
  for (let i = 0; i < M.ore.length; i++) if (M.ore[i] && M.rock[i]) out[M.oreIds[M.ore[i]]] = (out[M.oreIds[M.ore[i]]] || 0) + 1;
  return out;
}
