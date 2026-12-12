// Argentiera's achievements: what a player's own mine earns. achievements.json (at the root) lists
// them; the openachievements library (vendor/openachievements) keeps the progress and reports it (to
// Wavedash, when the game runs there). This module only decides what to report, from the mine's
// state; replays and the tests earn nothing, and it never changes the mine. (After ArchaeoDig's.)

/** What a mine has earned so far: { unlock: [ids], add: {}, set: {} }. ctx: { ended, score, codex }. */
export function earned(st, ctx = {}) {
  const out = { unlock: [], add: {}, set: {} };
  if (!st) { if (ctx.codex >= 10) out.unlock.push('CODEX'); return out; }
  const t = st.totals; const voxel = 2;
  if (Object.keys(st.flags).some((k) => k.startsWith('ore:'))) out.unlock.push('FIRST_ORE');
  if ((t.produced.silver || 0) >= 1) out.unlock.push('FIRST_SILVER');
  if (t.drainCells * voxel >= 40) out.unlock.push('DRAIN');
  if (t.deepest >= 100) out.unlock.push('DEEP');
  if (t.deaths === 0 && t.monthsWorked >= 120 && st.toggles.deaths !== false) out.unlock.push('SAFE');
  if (st.toggles.shares && st.shares.mine * 2 >= st.shares.total) out.unlock.push('PARTNER');
  if (st.warded?.some((w) => w)) out.unlock.push('KNOCKERS');
  if (st.flags.dowse) out.unlock.push('DOWSER');
  if (ctx.codex >= 10) out.unlock.push('CODEX');
  if (ctx.ended && ctx.score) {
    out.add.ventures = 1;
    out.add.silver = Math.floor(ctx.score.silver);
    out.set.best_score = ctx.score.total;
    if (st.ended?.why === 'time') out.unlock.push('TO_1335');
    if (st.preset === 'agricola' && ctx.score.profit > 0) out.unlock.push('AGRICOLA');
  }
  return out;
}

export function trackAchievements(sink) {
  const done = new Set();
  const report = (fn) => { const oa = sink(); if (!oa) return; try { fn(oa); } catch (e) { console.warn('achievements:', e); } };
  return {
    check(st, ctx = {}) {
      const e = earned(st, ctx);
      for (const id of e.unlock) if (!done.has(id)) { done.add(id); report((oa) => oa.unlock(id)); }
      if (ctx.ended && !done.has(`end:${st?.seed}:${st?.month}`)) {
        done.add(`end:${st?.seed}:${st?.month}`);
        for (const [k, v] of Object.entries(e.add)) if (v) report((oa) => oa.add(k, v));
        for (const [k, v] of Object.entries(e.set)) report((oa) => oa.set(k, v));
      }
      return e.unlock;
    },
    unlockOnce(id) { if (!done.has(id)) { done.add(id); report((oa) => oa.unlock(id)); } },
    reset() { done.clear(); },
  };
}
