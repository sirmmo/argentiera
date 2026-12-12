// A manager that plays Argentiera by the engine's commands alone, for the tests and the balance
// tool (tools/balance.mjs). It plays as a careful player would after reading the guide: survey,
// assay the outcrop, sink a shaft on it and drive a drainage adit under it, follow the ore it has
// seen, timber weak ground, answer water with pumps, bad air with fans, slow winding with a better
// winder, build the surface works, sell when prices are fair and buy forfeited shares when it can.
// It sees only what the player sees (known cells), never the hidden rock.
//
//   const bot = makeBot(E, st, { careless: false });  for (...) { bot.turn(); E.act(st, { t: 'month' }); }

export function makeBot(E, st, opts = {}) {
  const M = E.M;
  const nx = st.g.nx; const nz = st.g.nz;
  const cellOf = (x, z) => x + nx * z;
  const xz = (c) => [c % nx, Math.floor(c / nx)];
  const act = (c) => E.act(st, c);
  const later = st.toggles.later_machines !== false;
  const fantasy = !!st.fantasy;
  const offered = (kind, id) => E.offered(st, kind, id);
  // The trades by their work (the first the scenario offers): dwarves before kobolds for digging.
  const roleOf = (work) => Object.keys(M.roles).filter((id) => offered('roles', id) && E.workOf(id) === work).sort((a, b) => (M.roles[b].hard ?? 1) - (M.roles[a].hard ?? 1))[0];
  const R = { dig: roleOf('dig'), carry: roleOf('carry'), machines: roleOf('machines'), smelt: roleOf('smelt') };
  const firstOffered = (ids) => ids.find((id) => offered('machines', id) && !(M.machines[id].toggle && st.toggles[M.machines[id].toggle] === false));
  const S = { phase: 0, x0: null, aditZ: null, shaft: null, tries: 0, explore: 0, avoid: new Set() };
  const known = (c) => st.known[c] > 0;
  const oreAt = (c) => { const [x, z] = xz(c); return !!E.cell(st, x, z).ore; };
  const weak = (c) => { const [x, z] = xz(c); const r = M.rocks[E.cell(st, x, z).rock]; return r && r.strength < 0.5; };
  const active = () => st.plans.filter((p) => p.state === 'active');
  const machinesOf = (kind) => st.machines.filter((m) => M.machines[m.type].kind === kind);

  function start() {
    act({ t: 'prospect', kind: 'survey' });
    // The outcrop: known surface cells holding ore; the richest-looking one is assayed.
    const out = [];
    for (let x = 2; x < nx - 2; x++) { const z = E.topAt(st, x) - 1; const c = cellOf(x, z); if (known(c) && oreAt(c)) out.push(x); }
    const signs = st.flags.surveySigns || [];
    const cands = out.length ? out : signs;
    S.x0 = cands.length ? cands[Math.floor(cands.length / 2)] : Math.floor(nx / 2);
    act({ t: 'prospect', kind: 'assay', x: S.x0, z: E.topAt(st, S.x0) - 1 });
    if (!out.length) act({ t: 'prospect', kind: 'pit', x: S.x0 });
    // The shaft on the outcrop, down toward the water table.
    const zt = E.topAt(st, S.x0);
    const target = Math.max(2, Math.floor(E.tableAt(st, S.x0)) - 2);
    S.shaftTarget = target;
    const r = act({ t: 'plan', kind: 'shaft', from: [S.x0, zt - 1], to: [S.x0, target], crew: 3, timber: true });
    S.shaft = r.ok ? r.plan : null;
    // A drainage adit from the lower hillside toward the shaft, if one is short enough.
    let best = null;
    for (let z = target; z < zt - 4; z++) {
      for (const dir of [-1, 1]) {
        let x = S.x0; while (x > 0 && x < nx - 1 && E.topAt(st, x) > z) x += dir;
        const mouth = x - dir; const len = Math.abs(S.x0 - mouth);
        if (len < 40 && E.topAt(st, mouth) > z) { const p = E.plan(st, 'drain', [mouth, z], [S.x0, z]); if (!p.error && (!best || z < best.z)) best = { z, mouth, len }; }
      }
      if (best) break;
    }
    if (best && !opts.noAdit) { const r2 = act({ t: 'plan', kind: 'drain', from: [best.mouth, best.z], to: [S.x0, best.z], crew: 3, timber: true }); if (r2.ok) S.aditZ = best.z; }
    act({ t: 'hire', role: R.dig, n: 4 });
    act({ t: 'hire', role: R.carry, n: fantasy ? 1 : 2 });
  }

  function staff() {
    const want = Math.min(16, Math.max(active().length ? 4 : 2, active().filter((p) => !p.why || p.why === 'no-crew').reduce((s, p) => s + p.crew, 0)));
    const diggers = E.staffOf(st, 'dig');
    if (diggers < want && st.treasury > 40) act({ t: 'hire', role: R.dig, n: Math.min(3, want - diggers) });
    if ((st.staff[R.dig] || 0) > want + 3) act({ t: 'fire', role: R.dig, n: 2 });
    const carriers = Math.ceil(diggers / (2 * (M.roles[R.carry].skill ?? 1)));
    if ((st.staff[R.carry] || 0) < carriers && st.treasury > 30) act({ t: 'hire', role: R.carry, n: 1 });
    let men = 0; let horses = 0;
    for (const m of st.machines) { men += M.machines[m.type].staff; horses += M.machines[m.type].horses; }
    const skill = M.roles[R.machines].skill ?? 1; const needMen = Math.ceil(men / skill);
    if ((st.staff[R.machines] || 0) < needMen) act({ t: 'hire', role: R.machines, n: needMen - (st.staff[R.machines] || 0) });
    if ((st.staff[R.machines] || 0) > needMen + 1) act({ t: 'fire', role: R.machines, n: st.staff[R.machines] - needMen });
    if (st.horses < horses && st.treasury > 40) act({ t: 'horses', n: horses });
    let sm = 0; if (st.stock.surface.t > 5 || st.smeltLast?.smelted) for (const id of Object.keys(st.buildings)) sm += M.buildings[id].staff;
    const smNeed = Math.ceil(sm / (M.roles[R.smelt].skill ?? 1));
    if ((st.staff[R.smelt] || 0) < smNeed) act({ t: 'hire', role: R.smelt, n: smNeed - (st.staff[R.smelt] || 0) });
    if ((st.morale < 0.45 || (fantasy && st.food < 2)) && st.food < 2 && st.treasury > 100) act({ t: 'food', level: st.food + 1 });
    if (st.treasury < -50 && st.food > 1) act({ t: 'food', level: 1 });
  }

  function hazards() {
    for (const p of active()) {
      const at = p.i > 0 ? p.cells[p.i - 1] : null;
      if (p.why === 'flooded' && at !== null) {
        // A pump at the lowest point of the flooded workings: a big one if that is a shaft, buckets otherwise.
        const seen = new Set([at]); const todo = [at]; let low = at;
        while (todo.length) { const c = todo.pop(); if (xz(c)[1] < xz(low)[1]) low = c; const [x, z] = xz(c); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx; const Z = z + dz; if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue; const q = cellOf(X, Z); if (st.open[q] && !seen.has(q)) { seen.add(q); todo.push(q); } } }
        const pumps = st.machines.filter((m) => seen.has(m.cell) && M.machines[m.type].kind === 'pump').length;
        if (pumps < 3 && st.machines.filter((m) => M.machines[m.type].kind === 'pump').length < 6) {
          const shaft = ['shaft', 'air', 'raise'].includes(E.KIND_OF[st.kind[low]]);
          const types = (fantasy ? (shaft ? ['golem', 'undine', 'bailing'] : ['undine', 'bailing']) : later && shaft ? ['horsepump', 'ragchain', 'suction', 'bailing'] : ['bailing']).filter((t) => offered('machines', t));
          for (const t of types) if ((st.treasury >= M.machines[t].cost + 20 || t === 'bailing') && act({ t: 'machine', type: t, cell: low }).ok) break;
          if (pumps >= 1 && st.machines.filter((m) => m.cell === low).length) for (const c of seen) if (!st.machines.some((m) => m.cell === c) && act({ t: 'machine', type: 'bailing', cell: c }).ok) break;
        }
      }
      if (p.why === 'bad-air' && at !== null) {
        const fans = machinesOf('fan');
        const bel = firstOffered(['runebellows', 'bellows']);
        if (bel && fans.length < 3 && !fans.some((m) => m.cell === at)) act({ t: 'machine', type: bel, cell: at });
        const portal = E.portals(st).find((c) => !st.machines.some((m) => m.cell === c && M.machines[m.type].kind === 'fan'));
        if (firstOffered(['fan']) && portal !== undefined && !fans.some((m) => m.type === 'fan')) act({ t: 'machine', type: 'fan', cell: portal });
        // Bellows left at faces that are done: moved on.
        for (const m of fans) if (m.type === bel && !active().some((q) => q.i > 0 && q.cells[q.i - 1] === m.cell)) act({ t: 'unmachine', n: m.n });
        if (!bel) {
          // An air shaft from the surface over the face.
          const [x] = xz(at); if (!st.plans.some((q) => q.kind === 'air' && q.state === 'active')) act({ t: 'plan', kind: 'air', from: [x, E.topAt(st, x) - 1], to: [x, xz(at)[1] + 1], crew: 2, timber: true });
        }
      }
      if (p.why === 'hot' && at !== null && firstOffered(['frostrune'])) act({ t: 'machine', type: 'frostrune', cell: at });
      if (p.why === 'creatures' && at !== null) {
        let warded = false;
        for (let c = 0; c < st.open.length && !warded; c++) if (st.open[c] && st.massif.creature[c % nx + st.massif.nx * (st.Y + st.massif.ny * Math.floor(c / nx))] && !st.warded[c]) warded = act({ t: 'ward', cell: c }).ok;
        if (!warded && offered('roles', 'kobold')) act({ t: 'hire', role: 'kobold', n: 3 });
      }
    }
    if (st.haulLast?.limit === 'winding' || (!machinesOf('winder').length && st.stock.under.t > 5)) {
      const collar = E.portals(st).find((c) => ['shaft', 'air'].includes(E.KIND_OF[st.kind[c]]) && !st.machines.some((m) => m.cell === c && M.machines[m.type].kind === 'winder'));
      const old = machinesOf('winder')[0];
      const big = firstOffered(['dwarvenlift', 'whim']);
      if (collar !== undefined) act({ t: 'machine', type: big && st.treasury > 120 ? big : 'windlass', cell: collar });
      else if (old && big && old.type === 'windlass' && st.treasury > 120) { act({ t: 'unmachine', n: old.n }); act({ t: 'machine', type: big, cell: old.cell }); }
    }
    if (st.haulLast?.limit === 'carriers' && st.treasury > 20) act({ t: 'hire', role: R.carry, n: 1 });
    // The waking deep: offerings when it climbs.
    if (st.awake > 45 && st.treasury > 60) act({ t: 'offering' });
    // Retimber what has rotted in weak ground.
    if (!opts.careless) {
      const cells = [];
      for (let c = 0; c < st.open.length; c++) if (st.open[c] && st.timber[c] < 30 && weak(c) && E.KIND_OF[st.kind[c]] !== 'old') cells.push(c);
      if (cells.length && st.treasury > cells.length * 2) act({ t: 'timber', cells: cells.slice(0, 12) });
    }
  }

  function work() {
    // Work stuck for months (flooded, foul) is given up, and its ore left for later.
    for (const p of active()) {
      if (p.why && p.why !== 'no-crew') { p.botStuck = (p.botStuck || 0) + 1; if (p.botStuck > 4) { act({ t: 'cancel', plan: p.id }); for (const c of p.cells.slice(p.i)) S.avoid.add(c); } } else p.botStuck = 0;
    }
    if (active().length >= 2) return;
    // Ore seen beside the workings: stope toward it.
    let best = null; let bd = Infinity;
    for (let c = 0; c < st.open.length; c++) {
      if (st.taken[c] >= 0.99 || st.oldOpen[c] || S.avoid.has(c) || !known(c) || !oreAt(c)) continue;
      const [x, z] = xz(c); if (z < 1 || z >= E.topAt(st, x)) continue;
      let d = st.open[c] ? 0 : Infinity;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx; const Z = z + dz; if (X >= 0 && X < nx && Z >= 0 && Z < nz && st.open[cellOf(X, Z)]) d = 1; }
      if (d < bd && !st.plans.some((p) => p.state === 'active' && p.cells.includes(c))) { bd = d; best = c; }
    }
    if (best !== null) {
      const [x, z] = xz(best);
      for (const [w, h] of [[2, 2], [1, 2], [2, 1], [1, 1]]) {
        const r = act({ t: 'plan', kind: 'stope', from: [x, z], to: [x + (x > S.x0 ? w - 1 : 1 - w), z + h - 1], crew: 3, timber: !opts.careless && weak(best) });
        if (r.ok) return;
      }
    }
    // None seen: explore. Sink the shaft deeper, then drift each way at its foot.
    if (active().length) return;
    S.explore++;
    if (S.explore > 30) return;
    let foot = null;
    for (let c = 0; c < st.open.length; c++) if (st.open[c] && ['shaft', 'raise'].includes(E.KIND_OF[st.kind[c]]) && (!foot || xz(c)[1] < xz(foot)[1])) foot = c;
    if (foot === null) return;
    const [fx, fz] = xz(foot);
    if (S.explore % 2 === 1) {
      const dir = S.explore % 4 === 1 ? 1 : -1;
      act({ t: 'plan', kind: 'drift', from: [fx + dir, fz], to: [fx + dir * 10, fz], crew: 3, timber: !opts.careless });
    } else if (fz > 3) act({ t: 'plan', kind: 'raise', from: [fx, fz - 1], to: [fx, Math.max(1, fz - 5)], crew: 3, timber: !opts.careless });
  }

  function surface() {
    const sf = st.stock.surface.t;
    if (sf > 1 || st.stock.under.t > 10) {
      for (const id of ['furnace', 'sorting', 'cupel', 'runeforge', 'washing']) if (offered('buildings', id) && !st.buildings[id] && st.treasury > M.buildings[id].cost + 30) { act({ t: 'build', id }); break; }
    }
    if (!st.buildings.furnace && sf > 60 && st.treasury < 50) act({ t: 'sell', product: 'ore' });
    for (const [p, n] of Object.entries(st.stock.products)) {
      if (n <= 0 || !offered('products', p)) continue;
      const base = M.products[p].price * (st.scales.price || 1);
      if (st.prices[p] >= base * 0.95 || st.treasury < 80 || st.month % 12 === 11) act({ t: 'sell', product: p, qty: 'all' });
    }
    if (st.flags.houseOrdered && !st.buildings.house && st.treasury > 60) act({ t: 'build', id: 'house' });
    if (st.toggles.shares && st.shares.forfeited > 0 && st.shares.mine * 2 < st.shares.total && st.purse > st.shares.price * 4 + 100) act({ t: 'buyshare' });
  }

  return {
    S,
    turn() {
      if (st.ended) return;
      if (S.phase === 0) { start(); S.phase = 1; }
      staff(); hazards(); work(); surface();
      // A careful manager closes a pit that has made nothing for two years and is losing money.
      const made = Object.values(st.totals.produced).reduce((a, b) => a + b, 0);
      if (made > (S.lastMade ?? -1)) { S.lastMade = made; S.madeAt = st.month; }
      if (!opts.stubborn && st.month - (S.madeAt ?? 0) >= 24 && st.treasury < (S.treasuryAt ?? Infinity)) act({ t: 'close' });
      if (st.month % 12 === 0) S.treasuryAt = st.treasury;
    },
  };
}

/** Plays a whole venture with the bot: the mine at its end. */
export function playOut(E, st, opts = {}) {
  const bot = makeBot(E, st, opts);
  for (let k = 0; k < (opts.months ?? 1000) && !st.ended; k++) { bot.turn(); E.act(st, { t: 'month' }); }
  return st;
}
