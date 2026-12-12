// What the gauges say, from the mine's state, with no page in it (the tests run it in Node), so
// the gauges and the guide's "what needs you" read the same facts.

/**
 * The water (or mana) in the player's workings: { cells } flooded (more than half full) among the
 * player's own workings and the old ones they have joined, { workings }: the plans whose face is
 * stopped by it, and { worst }: the fullest of those cells (0 to 1).
 */
export function floodState(E, st) {
  const nx = st.g.nx; const n = st.open.length;
  // The player's workings, and old ones joined to them.
  const joined = new Uint8Array(n); const todo = [];
  for (let c = 0; c < n; c++) if (st.open[c] && E.KIND_OF[st.kind[c]] !== 'old') { joined[c] = 1; todo.push(c); }
  while (todo.length) {
    const c = todo.pop(); const x = c % nx;
    for (const q of [c - 1, c + 1, c - nx, c + nx]) {
      if (q < 0 || q >= n || joined[q] || !st.open[q]) continue;
      if ((q === c - 1 && x === 0) || (q === c + 1 && x === nx - 1)) continue;
      joined[q] = 1; todo.push(q);
    }
  }
  let cells = 0; let open = 0; let worst = 0;
  for (let c = 0; c < n; c++) { if (!joined[c]) continue; open++; if (st.water[c] > 0.5) cells++; worst = Math.max(worst, st.water[c]); }
  const workings = st.toggles.water === false ? 0 : st.plans.filter((p) => p.state === 'active' && p.why === 'flooded').length;
  return { cells, workings, open, worst };
}
