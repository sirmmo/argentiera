// The fantasy mode, the Hollow Mountain: its own earth (ley lines, a fallen star, caverns and a sea
// of mana, a fire layer, living rock), its hazards (heat, regrowth, curses, the waking deep, dream-
// damp), its means (runes, golems, frost runes, the lantern), its guild and its charter. Same engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';

const E = await engine();
const K = E.M.scenarios.kingdom;
const months = (st, n) => { for (let k = 0; k < n && !st.ended; k++) E.act(st, { t: 'month' }); };
const mine = (toggles = {}, seed = 'f') => E.newMine({ scenario: 'kingdom', seed, preset: 'delver', toggles });

test('a mode of its own: fantasy, its trades, machines, products, liquid and gas; Massa offers none of them', () => {
  const st = mine();
  assert.equal(st.fantasy, true); assert.equal(E.liquid(st).id, 'mana'); assert.equal(E.gas(st).effect, 'sleep');
  assert.ok(st.staff.dwarf > 0 && !st.staff.miner);
  assert.equal(E.act(st, { t: 'hire', role: 'miner' }).why, 'role');
  assert.equal(E.act(st, { t: 'build', id: 'cupel' }).why, 'building');
  const h = E.newMine({ scenario: 'massa', seed: 'f', preset: 'master' });
  assert.equal(h.fantasy, undefined);
  assert.equal(E.act(h, { t: 'hire', role: 'dwarf' }).why, 'role');
  assert.ok(!E.offered(h, 'machines', 'golem') && E.offered(st, 'machines', 'golem'));
  assert.ok(K.rule.every((r) => r.cite.startsWith('charter-')), 'the charter, not the Ordinamenta');
});

test('its earth: a fire layer, living rock, a ley line, a fallen star, halls, caverns and a sea of mana', () => {
  for (const seed of ['a', 'b', 'c']) {
    const M = E.massif.generate(K.massif, seed, { fantasy: true });
    const vol = E.massif.oreVolume(M);
    assert.ok(vol.moonsilver > 100 && vol.starmetal > 0 && vol.adamant > 0 && vol.crystal > 0, seed);
    assert.ok(M.leys?.length === 1 && M.leys[0].cells > 0);
    assert.ok(M.impact && M.impact.radius > 0);
    const kinds = M.olds.map((o) => o.kind);
    assert.ok(kinds.includes('hall') && kinds.includes('cavern'));
    assert.ok(M.olds.some((o) => o.kind === 'cavern' && o.flooded), 'the sea of mana');
    assert.ok(M.rock.includes(M.rockIds.indexOf('emberstone')) && M.rock.includes(M.rockIds.indexOf('livingrock')));
  }
});

test('heat: a face against the fire layer stops, frost runes let it go on, heat off ignores it', () => {
  const run = (toggles, rune) => {
    const st = mine({ water: false, collapses: false, bad_air: false, regrowth: false, awakening: false, rules: false, shares: false, ...toggles }, 'heat');
    st.treasury = 5000;
    E.act(st, { t: 'hire', role: 'dwarf', n: 6 });
    const x = 20; const top = E.topAt(st, x);
    E.act(st, { t: 'plan', kind: 'shaft', from: [x, top - 1], to: [x, 1], crew: 8, timber: true });
    const p = st.plans.at(-1);
    let placed = 0;
    for (let k = 0; k < 140 && p.state === 'active'; k++) { if (rune && p.why === 'hot' && placed < 4) { if (E.act(st, { t: 'machine', type: 'frostrune', cell: p.cells[p.i - 1] }).ok) placed++; } months(st, 1); }
    return p;
  };
  const hot = run({}, false);
  assert.equal(hot.why, 'hot');
  assert.ok(run({}, true).i > hot.i, 'frost runes cool it');
  assert.ok(run({ heat: false }, false).i > hot.i);
});

test('living rock grows back into workings without runes; runes hold it; regrowth off, none', () => {
  const run = (timber, toggles = {}) => {
    const st = mine({ water: false, collapses: false, bad_air: false, awakening: false, rules: false, shares: false, ...toggles }, 'grow');
    st.treasury = 5000;
    // A drift into the living rock's side, then left alone.
    const M = st.massif; const L = M.rockIds.indexOf('livingrock');
    let x0 = -1; let z0 = -1;
    for (let z = 2; z < st.g.nz && x0 < 0; z++) for (let x = 2; x < st.g.nx - 2; x++) { const i = x + M.nx * (st.Y + M.ny * z); if (M.rock[i] === L && x + 1 < st.g.nx && M.rock[i + 1] !== L && M.rock[i + 1]) { x0 = x + 1; z0 = z; break; } }
    assert.ok(x0 > 0);
    const x = x0; let top = E.topAt(st, x);
    E.act(st, { t: 'plan', kind: 'shaft', from: [x, top - 1], to: [x, z0], crew: 8, timber });
    months(st, 60);
    return st.totals.regrown || 0;
  };
  const bare = run(false); assert.ok(bare > 0, 'it grew back');
  assert.ok(run(true) < bare);
  assert.equal(run(false, { regrowth: false }), 0);
});

test('the waking deep: rises with depth and greed, falls with offerings, and ends the venture at 100', () => {
  const st = mine({ water: false, bad_air: false, collapses: false, heat: false, regrowth: false, rules: false, shares: false }, 'awake');
  st.treasury = 100000;
  st.totals.deepest = 200; st.monthCells = 0;
  const x = 30; E.act(st, { t: 'plan', kind: 'shaft', from: [x, E.topAt(st, x) - 1], to: [x, 3], crew: 4 });
  months(st, 6);
  assert.ok(st.awake > 0);
  const before = st.awake;
  assert.ok(E.act(st, { t: 'offering' }).ok);
  assert.ok(st.awake < before);
  months(st, 400);
  assert.equal(st.ended?.why, 'awakened');
  assert.ok(st.log.some((e) => e.k === 'awake.tremor') && st.log.some((e) => e.k === 'awake.stir'));
  const off = mine({ awakening: false }, 'awake');
  assert.equal(E.act(off, { t: 'offering' }).why, 'no-awakening');
});

test('the guild: dwarves dig hard rock faster than kobolds; kobolds pass creatures; trolls carry as three', () => {
  const dig = (role) => {
    const st = mine({ water: false, bad_air: false, collapses: false, heat: false, regrowth: false, rules: false, shares: false, awakening: false }, 'guild');
    for (const id of Object.keys(st.staff)) st.staff[id] = 0;
    st.roster = []; E.act(st, { t: 'hire', role, n: 6 });
    const x = 40; E.act(st, { t: 'plan', kind: 'shaft', from: [x, E.topAt(st, x) - 1], to: [x, 3], crew: 6 });
    months(st, 12);
    return st.plans.at(-1).i;
  };
  assert.ok(dig('dwarf') > dig('kobold'));
  assert.ok(E.M.roles.kobold.fearless && E.M.roles.troll.skill === 3);
  const st = mine();
  assert.ok(E.staffOf(st, 'carry') === 1);
});

test('the charter: the tithe, the oath, the feast; the lantern shows ore', () => {
  const st = mine({ water: false, collapses: false, heat: false, regrowth: false }, 'charter');
  st.treasury = 5000;
  assert.ok(E.rule(st, 'tithe') && E.rule(st, 'oath_depth') && E.rule(st, 'feast'));
  const x = 30; E.act(st, { t: 'plan', kind: 'shaft', from: [x, E.topAt(st, x) - 1], to: [x, 3], crew: 4 });
  months(st, 12);
  assert.ok(st.log.some((e) => e.k === 'rule.feast'));
  st.totals.deepest = 100; months(st, 1);
  assert.ok(st.flags.oathBroken && st.log.some((e) => e.k === 'rule.oath_broken'));
  st.stock.surface = { t: 50, metals: { moonsilver: 2 } }; E.act(st, { t: 'build', id: 'furnace' }); E.act(st, { t: 'hire', role: 'smith', n: 4 });
  months(st, 1);
  assert.ok(st.totals.tithe > 0, 'the Mountain King took his tenth');
  const known = st.known.reduce((a, b) => a + (b ? 1 : 0), 0);
  assert.ok(E.act(st, { t: 'prospect', kind: 'lantern' }).ok);
  assert.ok(st.known.reduce((a, b) => a + (b ? 1 : 0), 0) > known);
});

test('a fantasy mine replays to the same fingerprint', () => {
  const st = mine({}, 'fp');
  const x = 30; E.act(st, { t: 'plan', kind: 'shaft', from: [x, E.topAt(st, x) - 1], to: [x, 3], crew: 4, timber: true });
  months(st, 24);
  assert.equal(E.fingerprint(E.load(JSON.parse(JSON.stringify(E.save(st))))), E.fingerprint(st));
});
