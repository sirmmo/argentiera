// Mine workings on a grid: which cells are open, how they connect, how far each is from a set of
// others. A grid is { nx, ny, nz } (x east, y north, z up), a cell's index x + nx * (y + ny * z),
// `open` a Uint8Array (1: open, a void a miner can stand in). Six-connected: a shaft and a drift
// meet face to face, not at a corner. src/fluids.js, src/air.js and src/support.js work on these;
// a game may use a whole voxel block or one section of it (ny = 1).

export const cellIndex = (g, x, y, z) => x + g.nx * (y + g.ny * z);
export function cellXYZ(g, i) { const x = i % g.nx; const y = Math.floor(i / g.nx) % g.ny; return [x, y, Math.floor(i / (g.nx * g.ny))]; }

/** The open neighbours' indices of cell i (6-connected). */
export function neighbours(g, i, out = []) {
  out.length = 0;
  const { nx, ny, nz } = g; const nxy = nx * ny;
  const x = i % nx; const y = Math.floor(i / nx) % ny; const z = Math.floor(i / nxy);
  if (x > 0) out.push(i - 1); if (x < nx - 1) out.push(i + 1);
  if (y > 0) out.push(i - nx); if (y < ny - 1) out.push(i + nx);
  if (z > 0) out.push(i - nxy); if (z < nz - 1) out.push(i + nxy);
  return out;
}

/** Connected regions of open cells: { label: Int32Array (0 closed, 1.. a region), list: [{ id, cells: [i...], zmin, zmax }] }. */
export function regions(g, open) {
  const n = open.length; const label = new Int32Array(n); const list = [];
  const nb = []; const stack = [];
  for (let s = 0; s < n; s++) {
    if (!open[s] || label[s]) continue;
    const id = list.length + 1; const cells = []; let zmin = Infinity; let zmax = -Infinity;
    label[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop(); cells.push(i);
      const z = Math.floor(i / (g.nx * g.ny)); if (z < zmin) zmin = z; if (z > zmax) zmax = z;
      for (const j of neighbours(g, i, nb)) if (open[j] && !label[j]) { label[j] = id; stack.push(j); }
    }
    cells.sort((a, b) => a - b);
    list.push({ id, cells, zmin, zmax });
  }
  return { label, list };
}

/** Steps through open cells from `sources` (cell indices), up to `limit`: a Float32Array of distances in cells (Infinity where not reached). */
export function distances(g, open, sources, limit = Infinity) {
  const d = new Float32Array(open.length).fill(Infinity);
  let front = [];
  for (const s of sources) if (open[s] && d[s] !== 0) { d[s] = 0; front.push(s); }
  const nb = [];
  for (let k = 1; front.length && k <= limit; k++) {
    const next = [];
    for (const i of front) for (const j of neighbours(g, i, nb)) if (open[j] && d[j] === Infinity) { d[j] = k; next.push(j); }
    front = next;
  }
  return d;
}
