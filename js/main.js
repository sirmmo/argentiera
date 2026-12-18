// Argentiera: the page. The mine itself is OpenStrata's (vendor/openstrata/src/mining.js), its data
// the game folder (game/); this module shows it and turns taps into the engine's commands: the
// title and the setup, the mine with its gauges, guide, objectives and log, the tools (look,
// prospect, dig, machines, people, works and market, shares, the pit's book, the codex), the months
// going by, the news, the end report. Links from OpenDorf and OpenDelve: js/links.js.
import * as THREE from 'three';
import { mineEngineFromUrl } from '../vendor/openstrata/src/browser.js';
import { createMineView } from './view.js';
import * as L from './links.js';
import { CODEX, MACHINE_CODEX } from './codex.js';
import { trackAchievements } from './achievements.js';
import { floodState } from './gauges.js';
import { toFoundryScene, FOUNDRY_EXPORT } from './foundry.js';
import { sceneCode, sceneFile, sceneFileName, sceneSummary } from './ofm-scene.js';

const $ = (id) => document.getElementById(id);
const store = (() => { try { const k = '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch { return null; } })();
const LANGS = ['it', 'en', 'de'];
const app = { E: null, st: null, mv: null, t: null, lang: 'it', link: null, tool: 'look', pick: null, running: false, timer: null, seen: 0, sel: null, ach: null, codexSeen: new Set() };
window.__argentiera = app;
// For the play-through tool and the tests in a browser: redraw after a command sent from outside.
app.refresh = () => { saveNow(); afterEvents(); renderAll(); };

// ---------------------------------------------------------------------------------------------
// Words.
function pickLang() {
  try { const l = JSON.parse(store?.getItem('argentiera.lang') || 'null'); if (LANGS.includes(l)) return l; } catch { /* none */ }
  const n = (navigator.language || 'it').slice(0, 2);
  return LANGS.includes(n) ? n : 'en';
}
function setLang(l) {
  app.lang = l; document.documentElement.lang = l;
  const base = app.E.texts(l);
  const en = app.E.texts('en');
  // German falls back to English, not to the game's own Italian.
  const own = app.E.M.texts[l] || {};
  const raw = (k, a, s) => (l !== 'de' || k in own ? base(k, a, s) : en(k, a, s));
  // In the fantasy mode the money is crowns, wherever a text says lire.
  const money = { it: [/\blire\b/g, 'corone'], en: [/\blire\b/g, 'crowns'], de: [/\bLire\b/g, 'Kronen'] }[l];
  app.t = (k, a, s) => { const v = raw(k, a, s); return app.st?.fantasy && money && typeof v === 'string' ? v.replace(money[0], money[1]) : v; };
  app.t.has = (k) => base.has(k) || en.has(k);
  try { store?.setItem('argentiera.lang', JSON.stringify(l)); } catch { /* none */ }
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = app.t(el.dataset.t);
  window.achText = (v) => (v && app.t.has(`ach.${v.id}.title`) ? { title: app.t(`ach.${v.id}.title`), description: app.t(`ach.${v.id}.desc`) } : null);
}
const T = (k, a) => app.t(k, a);
/** A text for the mine's scenario: `scn.<scenario>.<key>` when it has its own, else the common one. */
const TS = (k, a, scn = app.st?.scenario || setupScenario) => (app.t.has(`scn.${scn}.${k}`) ? app.t(`scn.${scn}.${k}`, a) : app.t(k, a));
const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toLocaleString(app.lang, { maximumFractionDigits: d, minimumFractionDigits: 0 }) : '—');
const lire = (n) => `${fmt(n, Math.abs(n) >= 100 ? 0 : 1)} ${TS('unit.lire')}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
function dateOf(m) {
  const S = app.E.M.scenarios[app.st.scenario];
  const y = S.start_year + Math.floor(m / 12); const mo = m % 12;
  return app.st?.fantasy ? T('date.fantasy', { month: T(`month.${mo}`), n: y }) : `${T(`month.${mo}`)} ${y}`;
}
const depthOf = (c) => { const [x, z] = app.E.xzOf(app.st, c); return (app.E.topAt(app.st, x) - z) * app.E.M.game.voxel; };
const eastOf = (c) => (c % app.st.g.nx) * app.E.M.game.voxel;
const placeText = (c) => T('cell.place', { east: fmt(eastOf(c), 0), depth: fmt(depthOf(c), 0) });

/** An event's words: its key, with its arguments named. */
function eventText(e) {
  const a = { ...e.a };
  if (a.ore) a.ore = T(`ore.${a.ore}.name`);
  if (a.metres !== undefined) a.metres = fmt(a.metres, 0);
  if (a.role) a.role = T(`role.${a.role}.name`);
  if (a.product) { a.unit = T(`product.${a.product}.unit`); a.product = T(`product.${a.product}.name`); }
  if (a.kind) a.kind = T(`working.${a.kind}.name`);
  if (a.where !== undefined && a.where !== null) a.where = placeText(a.where);
  if (a.lire !== undefined) a.lire = fmt(a.lire);
  if (a.id && e.k === 'goal.met') a.id = T(`goal.${a.id}`);
  return TS(`ev.${e.k}`, a);
}

// ---------------------------------------------------------------------------------------------
// Screens and sheets.
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  if (id === 'mine') { app.mv?.resize(); app.mv?.start(); } else { stopRun(); app.mv?.stop(); }
}
/** A sheet over the page: { title, body (element), foot: [buttons], cls }; returns its close(). Every sheet has a visible close. */
function sheet(o) {
  const v = el('div', `veil ${o.cls || ''}`);
  const s = el('div', 'sheet');
  const head = el('header', 'sheet-head');
  head.append(el('h2', '', o.title));
  const x = el('button', 'close', '✕'); x.setAttribute('aria-label', T('ui.close')); head.append(x);
  const body = el('div', 'sheet-body'); if (o.body) body.append(o.body);
  s.append(head, body);
  if (o.foot?.length) { const f = el('footer', 'sheet-foot'); f.append(...o.foot); s.append(f); }
  v.append(s); $('veils').append(v);
  const close = () => { v.remove(); o.onClose?.(); };
  x.onclick = close;
  // A tap that opened the sheet must not close it: on a touch screen its click lands on the backdrop just made.
  const born = performance.now();
  v.addEventListener('click', (e) => { if (e.target === v && performance.now() - born > 450) close(); });
  return close;
}
const closeAll = () => { for (const v of [...$('veils').children]) v.remove(); };
function toast(msg, ms = 2600) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, ms);
}
function hint(msg) { const h = $('hint'); if (!msg) { h.hidden = true; return; } h.textContent = msg; h.hidden = false; }
function button(text, cls, on) { const b = el('button', cls || '', text); b.type = 'button'; b.onclick = on; return b; }

// ---------------------------------------------------------------------------------------------
// Saves.
function saveNow() {
  const st = app.st; if (!st || !store) return;
  const s = app.E.save(st);
  try {
    if (st.meta?.from) L.saveMine(store, s);
    else store.setItem(L.OWN_SAVE_KEY, JSON.stringify(s));
  } catch (e) { console.warn('save:', e); }
}
function ownSave() { try { return JSON.parse(store?.getItem(L.OWN_SAVE_KEY) || 'null'); } catch { return null; } }

// ---------------------------------------------------------------------------------------------
// Title and setup.
function renderTitle() {
  const own = ownSave();
  $('btn-resume').hidden = !(own && !app.E.canLoad(own));
  const list = store ? L.listMines(store) : [];
  $('linked').hidden = !list.length;
  const box = $('linked-list'); box.replaceChildren();
  for (const m of list) {
    const b = button(`${m.name || m.seed} · ${T(`link.${m.from}.short`)}`, 'ghost', () => openLinked(m.from, m.seed));
    box.append(b);
  }
  show('title');
}
function openLinked(from, seed) {
  const s = L.loadMineSave(store, from, seed);
  if (!s || app.E.canLoad(s)) { L.dropMine(store, from, seed); toast(T('ui.save_unreadable')); renderTitle(); return; }
  enterMine(app.E.load(s));
}
let setupScenario = 'massa'; let setupPreset = 'master'; let setupToggles = {};
const DEFAULT_PRESET = { massa: 'master', kingdom: 'delver' };
function renderSetup() {
  const M = app.E.M;
  const link = app.link;
  if (link) { const sc = link.from === 'opendelve' ? 'kingdom' : 'massa'; if (setupScenario !== sc) { setupScenario = sc; setupPreset = DEFAULT_PRESET[sc]; } }
  const scn = setupScenario;
  document.querySelector('#setup .sub').textContent = TS('ui.choose_preset', {}, scn);
  document.body.classList.toggle('fantasy-mode', scn === 'kingdom');
  $('scenario-name').textContent = T(`scenario.${scn}.name`); $('scenario-dates').textContent = T(`scenario.${scn}.dates`); $('scenario-intro').textContent = T(`scenario.${scn}.intro`);
  $('scenario-img').hidden = scn !== 'massa'; $('scenario-badge').hidden = scn !== 'kingdom';
  const note = $('link-note');
  note.hidden = !link;
  if (link) note.textContent = link.from === 'opendorf' ? T('link.opendorf.note', { name: link.name || '—', realm: link.realmName || link.realm, mountains: link.mountains, peaks: link.peaks }) : T('link.opendelve.note', { name: link.name || '—', depth: link.depth });
  const pr = $('presets'); pr.replaceChildren();
  for (const id of Object.keys(M.presets).filter((p) => (M.presets[p].scenario || 'massa') === scn)) {
    const b = el('button', `preset${id === setupPreset ? ' on' : ''}`); b.type = 'button'; b.dataset.preset = id;
    b.append(el('b', '', T(`preset.${id}.name`)), el('span', '', T(`preset.${id}.desc`)));
    b.onclick = () => { setupPreset = id; setupToggles = {}; renderSetup(); };
    pr.append(b);
  }
  const res = app.E.toggles(setupPreset, setupToggles);
  const tg = $('toggles'); tg.replaceChildren();
  for (const id of Object.keys(M.toggles)) {
    if (M.toggles[id].scenarios && !M.toggles[id].scenarios.includes(scn)) continue;
    const lab = el('label', 'toggle');
    const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!res.toggles[id]; cb.dataset.toggle = id;
    cb.onchange = () => { setupToggles[id] = cb.checked; };
    lab.append(cb, el('span', '', T(`toggle.${id}.name`)), el('small', '', T(`toggle.${id}.desc`)));
    tg.append(lab);
  }
  if (!$('seed').value) $('seed').value = link ? link.seed : randomSeed();
  $('seed').disabled = !!link;
  show('setup');
}
const randomSeed = () => `fossa-${Math.floor(Math.random() * 1e6).toString(36)}`;
function startMine() {
  const link = app.link;
  const over = { ...setupToggles };
  let opts;
  if (link) { opts = L.mineOptions(link, setupPreset); opts.preset = setupPreset; opts.toggles = { ...opts.toggles, ...over }; } else opts = { scenario: setupScenario, seed: $('seed').value.trim() || randomSeed(), preset: setupPreset, toggles: over };
  const st = app.E.newMine(opts);
  enterMine(st, true);
  saveNow();
  if (link) app.ach?.unlockOnce(link.from === 'opendorf' ? 'FROM_REALM' : 'FROM_DELVE');
}

// ---------------------------------------------------------------------------------------------
// The mine.
async function atlas() { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'textures/atlas.png'; }); }
async function enterMine(st, fresh = false) {
  app.st = st; app.seen = st.log.length; app.tool = 'look'; app.pick = null; app.sel = null;
  if (!app.mv) {
    app.mv = createMineView(THREE, $('scene'), app.E, { atlas: await atlas(), labels: $('labels') });
    app.mv.onTap(onTap);
    // Labels follow the camera.
    setInterval(() => { if (app.st && !$('mine').hidden) labels(); }, 120);
  }
  show('mine');
  fitPad();
  app.mv.setMine(st);
  $('mine-name').textContent = st.meta?.name ? `${T(`scenario.${st.scenario}.name`)} · ${st.meta.name}` : T(`scenario.${st.scenario}.name`);
  document.body.classList.toggle('fantasy-mode', !!st.fantasy);
  const back = st.meta?.back ? L.safeBack(st.meta.back) : '';
  const rl = $('realm-link'); rl.hidden = !back; if (back) { rl.href = back; rl.textContent = T(`link.${st.meta.from}.back`); }
  renderTools(); renderAll();
  if (fresh && st.toggles.guide !== false) welcome();
  if (st.ended) showReport();
}
/** The room the panels take over the canvas, for framing the hill. */
function fitPad() {
  const r = $('scene').getBoundingClientRect(); const side = $('side').getBoundingClientRect(); const tb = $('topbar').getBoundingClientRect(); const dock = document.querySelector('.dock').getBoundingClientRect();
  const wide = getComputedStyle($('side')).display !== 'none';
  app.mv.setPad({ left: wide ? side.right - r.left + 8 : 8, top: tb.bottom - r.top + 4, bottom: r.bottom - dock.top + (wide ? 4 : 44), right: 8 });
}
function welcome() {
  const b = el('div', 'welcome');
  const narrow = matchMedia('(max-width: 900px)').matches;
  b.append(el('p', 'first', TS('welcome.p3')));
  for (const k of ['welcome.p1', narrow ? 'welcome.p2_phone' : 'welcome.p2']) b.append(el('p', '', TS(k)));
  if (!app.st.fantasy) { const img = el('img', 'woodcut'); img.src = 'codex/book5-vertical-shafts-and-tunnel.jpg'; img.alt = T('codex.shafts.title'); b.prepend(img); b.append(el('p', 'credit', T('codex.credit'))); } else b.prepend(el('p', 'fantasy-badge', T('ui.fantasy_badge')));
  sheet({ title: TS('welcome.title'), body: b, foot: [button(T('welcome.go'), 'primary', () => closeAll())] });
}

/** The water gauge's words: workings stopped by it first, then flooded cells, else dry. */
function waterText(fl, st) {
  if (st.toggles.water === false) return T('g.off');
  if (fl.workings) return T(fl.workings === 1 ? 'g.workings_flooded_1' : 'g.workings_flooded', { n: fl.workings });
  return fl.cells ? T('g.flooded', { n: fl.cells }) : T('g.dry');
}
// Gauges: labelled numbers, always shown.
function gauges() {
  const st = app.st; const E = app.E; const g = $('gauges'); g.replaceChildren();
  let flooded = 0; let open = 0; let airMin = 1; let tim = 0; let timSum = 0; let weakBare = 0;
  // Water: the same facts as the guide's "what needs you" (js/gauges.js).
  const fl = floodState(E, st); flooded = fl.cells; open = fl.open;
  for (let c = 0; c < st.open.length; c++) { if (!st.open[c] || E.KIND_OF[st.kind[c]] === 'old') continue; if (st.timber[c] > 0) { tim++; timSum += st.timber[c]; } }
  for (const p of st.plans) if (p.state === 'active' && p.i > 0) airMin = Math.min(airMin, st.air[p.cells[p.i - 1]]);
  for (let c = 0; c < st.open.length; c++) { if (!st.open[c] || st.timber[c]) continue; const [x, z] = E.xzOf(st, c); const r = E.M.rocks[E.cell(st, x, z).rock]; if (r && r.strength < 0.5) weakBare++; }
  const main = st.fantasy ? 'moonsilver' : 'silver';
  const base = E.M.products[main].price * (st.scales.price || 1);
  const trend = st.priceLog.length > 1 ? st.prices[main] - st.priceLog[st.priceLog.length - 2][main] : 0;
  const items = [
    ['treasury', TS('g.treasury'), lire(st.treasury), st.treasury < 0 ? 'bad' : st.treasury < 60 ? 'warn' : ''],
    ['purse', T('g.purse'), st.toggles.shares ? `${lire(st.purse)} · ${st.shares.mine}/${st.shares.total} ${TS('g.trente')}` : lire(st.purse), st.purse < 30 ? 'warn' : ''],
    ['silver', T(`product.${main}.name`), `${fmt(st.prices[main], 1)} ${TS('unit.per_mark')} ${trend > 0.01 ? '▲' : trend < -0.01 ? '▼' : ''}`, st.prices[main] < base * 0.85 ? 'warn' : st.prices[main] > base * 1.1 ? 'good' : ''],
    ['water', TS('g.water'), waterText(fl, st), fl.workings ? 'bad' : flooded ? (flooded > 4 ? 'bad' : 'warn') : '', open ? 1 - flooded / open : 1],
    ['air', TS('g.air'), st.toggles.bad_air === false ? T('g.off') : `${Math.round(airMin * 100)}%`, airMin < 0.4 ? 'bad' : airMin < 0.7 ? 'warn' : '', airMin],
    ['timber', TS('g.timber'), tim ? `${tim} · ${Math.round(timSum / tim)}%` : T('g.none'), weakBare > 3 && st.toggles.collapses !== false ? 'warn' : '', tim ? timSum / tim / 100 : 0],
    ['people', T('g.people'), `${st.roster.length} · ${T('g.morale')} ${Math.round(st.morale * 100)}%`, st.morale < 0.35 ? 'bad' : st.morale < 0.5 ? 'warn' : ''],
  ];
  const S = E.M.scenarios[st.scenario];
  if (S.awakening && st.toggles.awakening !== false) items.push(['awake', T('g.awake'), `${Math.round(st.awake)}/100`, st.awake > 70 ? 'bad' : st.awake > 40 ? 'warn' : '', 1 - st.awake / 100]);
  if (st.fantasy && st.toggles.heat !== false) { let hm = 0; for (const p of st.plans) if (p.state === 'active' && p.i > 0) hm = Math.max(hm, st.heat[p.cells[p.i - 1]]); items.push(['heat', T('g.heat'), `${Math.round(hm * 100)}%`, hm > 0.5 ? 'bad' : hm > 0.3 ? 'warn' : '', 1 - hm]); }
  for (const [id, label, value, cls, bar] of items) {
    const d = el('div', `gauge ${cls}`); d.dataset.gauge = id;
    d.append(el('span', 'g-label', label), el('b', 'g-value', value));
    if (bar !== undefined) { const m = el('i', 'g-bar'); m.style.setProperty('--v', `${Math.max(0, Math.min(1, bar)) * 100}%`); d.append(m); }
    d.title = TS(`g.${id}_help`);
    g.append(d);
  }
  $('date').textContent = `${dateOf(st.month)} · ${TS('g.month_of', { n: st.month + 1, of: (E.M.scenarios[st.scenario].end - E.M.scenarios[st.scenario].start_year) * 12 })}`;
}

// The guide: the step the player is on, in words, and what to do next.
const STEPS = [
  ['prospect', (f) => f.assayed],
  ['open', (f) => f.planned],
  ['months', (f) => f.opened],
  ['ore', (f) => f.ore],
  ['haul', (f) => f.winder || app.st.stock.surface.t > 0.5 || f.produced],
  ['smelt', (f) => f.furnace],
  ['sell', (f) => f.sold],
  ['keep', () => false],
];
function guide() {
  const st = app.st; const f = app.E.facts(st);
  const k = STEPS.findIndex(([, done]) => !done(f));
  const id = STEPS[k][0];
  const box = $('guide'); box.replaceChildren();
  const on = st.toggles.guide !== false;
  box.append(el('h3', '', T('guide.title', { n: k + 1, of: STEPS.length })));
  const ol = el('ol', 'steps');
  STEPS.forEach(([sid], i) => { const li = el('li', i < k ? 'done' : i === k ? 'now' : '', TS(`guide.${sid}.name`)); ol.append(li); });
  box.append(ol);
  box.append(el('p', 'now-text', TS(`guide.${id}.text`)));
  // What stops the work now, plainly.
  const why = [];
  for (const p of st.plans) if (p.state === 'active' && p.why) why.push(TS(`why.${p.why}`, { kind: T(`working.${p.kind}.name`), id: p.id }));
  if (E0().M.scenarios[st.scenario].awakening && st.toggles.awakening !== false && st.awake > 40) why.push(T('why.awake', { n: Math.round(st.awake) }));
  if (st.haulLast?.limit) why.push(T(`why.haul_${st.haulLast.limit}`));
  if (!st.plans.some((p) => p.state === 'active') && f.planned) why.push(T('why.no_plans'));
  if (st.toggles.shares && st.purse < st.shares.price * 2) why.push(T('why.purse'));
  if (st.owed?.length) why.push(T('why.owed'));
  if (why.length) { const ul = el('ul', 'whys'); for (const w of why.slice(0, 4)) ul.append(el('li', '', w)); box.append(el('h4', '', T('guide.attention')), ul); }
  box.hidden = !on && !why.length;
  $('guide-chip').textContent = `${document.body.classList.contains('guide-open') ? '▼' : '▲'} ${T('guide.chip', { n: k + 1 })} ${TS(`guide.${id}.name`)} · ${T('guide.chip_more')}`;
  const lg = el('details', 'legend'); lg.append(el('summary', '', T('legend.title')));
  const ul = el('ul'); for (const k2 of ['known', 'unknown', 'ore', 'table', 'claim', 'water', 'timber', 'plan', 'flag']) { const li = el('li'); li.append(el('i', `sw sw-${k2}${st.fantasy ? ' f' : ''}`), document.createTextNode(TS(`legend.${k2}`))); ul.append(li); }
  lg.append(ul); box.append(lg);
}
const E0 = () => app.E;
function goals() {
  const st = app.st; const ul = $('goals'); ul.replaceChildren();
  const sc = app.E.score(st);
  for (const g of st.goals) {
    let prog = '';
    if (g.kind === 'silver') prog = `${fmt(st.totals.produced.silver || 0, 0)}/${g.target}`;
    else if (g.kind === 'drain_adit') prog = `${fmt(st.totals.drainCells * app.E.M.game.voxel, 0)}/${g.target} m`;
    else if (g.kind === 'years') prog = `${fmt(Math.floor(sc.years), 0)}/${g.target}`;
    else if (g.kind === 'no_deaths') prog = st.totals.deaths ? T('goal.failed') : `${fmt(st.month / 12, 1)}/${g.target}`;
    else if (g.kind === 'shares') prog = st.toggles.shares ? `${st.shares.mine}/${Math.ceil(st.shares.total * g.target)}` : T('g.off');
    else if (g.kind === 'product') { const P = app.E.M.scenarios[st.scenario].goal.find((x) => x.id === g.id)?.product; prog = `${fmt(st.totals.produced[P] || 0, 0)}/${g.target}`; }
    else if (g.kind === 'halls') prog = `${st.massif.olds.filter((o) => o.kind === 'hall' && o.cells.some(([x, z]) => st.open[x + st.g.nx * z])).length}/${g.target}`;
    else if (g.kind === 'calm') prog = T('goal.limit', { n: Math.round(st.awakeMax), max: g.target });
    const li = el('li', g.met ? 'met' : '', `${g.met ? '✓ ' : ''}${T(`goal.${g.id}`)}`);
    li.append(el('small', '', prog));
    ul.append(li);
  }
}
function log() {
  const ol = $('log'); ol.replaceChildren();
  for (const e of app.st.log.slice(-40).reverse()) { const li = el('li', e.level, eventText(e)); li.prepend(el('small', '', dateOf(Math.max(0, e.m - 1)))); ol.append(li); }
}
function labels() {
  const st = app.st; const E = app.E; const list = [];
  const nx = st.g.nx;
  if (st.toggles.water !== false) { let x = nx - 4; while (x > 0 && E.tableAt(st, x) > E.topAt(st, x) - 1) x--; list.push({ key: 'table', text: TS('label.table'), x, z: E.tableAt(st, x) + 0.3, cls: 'water' }); }
  for (const cl of E.claims(st)) list.push({ key: `claim-${cl.name}`, text: T('label.claim', { name: cl.name }), x: Math.max(1, Math.min(nx - 2, Math.round((cl.from + cl.to) / 2))), z: E.topAt(st, Math.max(0, Math.min(nx - 1, cl.from))) + 1.5, cls: 'claim' });
  for (const p of st.plans) if (p.state === 'active') { const c = p.cells[Math.min(p.i, p.cells.length - 1)]; list.push({ key: `plan-${p.id}`, text: `${T(`working.${p.kind}.name`)} ${p.id}${p.why ? ' · ' + T(`whyshort.${p.why}`) : ''}`, x: c % nx, z: Math.floor(c / nx) + 1.1, cls: p.why ? 'stopped' : 'plan' }); }
  // A few of the survey's flags named, so the reader knows what the flags are.
  const outs = []; for (let x = 1; x < nx - 1; x++) { const z = E.topAt(st, x) - 1; const c = x + nx * z; if (st.known[c] && E.cell(st, x, z).ore && !st.open[c]) outs.push(x); }
  if (st.totals.cellsDug < 12) (st.flags.surveySigns || []).forEach((x, k) => { if (k % 4 === 0 && !outs.some((o) => Math.abs(o - x) < 5)) list.push({ key: `sign-${x}`, text: T('label.sign'), x, z: E.topAt(st, x) + 2.2, cls: 'sign' }); });
  // The outcrops (ore seen at the surface) and the old pits' mouths, named once each.
  let lastOut = -9;
  for (let x = 1; x < nx - 1; x++) { const z = E.topAt(st, x) - 1; const c = x + nx * z; if (st.known[c] && E.cell(st, x, z).ore && !st.open[c] && x - lastOut > 4) { list.push({ key: `out-${x}`, text: TS('label2.outcrop'), x, z: z + 3.2, cls: 'sign' }); lastOut = x; } }
  for (const o of st.massif.olds) if (o.seen) { const [x, z] = o.cells[0]; list.push({ key: `old-${o.id}`, text: T('label2.old'), x, z: z + 4.3, cls: 'claim' }); }
  app.mv.placeLabels(list);
}
function renderAll() {
  if (!app.st) return;
  document.querySelector('.aim p').textContent = TS('ui.aim');
  // The side panel starts below the gauges, however many rows they take.
  const tb = $('topbar').getBoundingClientRect(); if (tb.height) $('side').style.top = `${tb.bottom + 6}px`;
  gauges(); guide(); goals(); log();
  app.mv?.refresh();
  labels();
  $('btn-month').textContent = T('ui.next_month');
  // Time is not the first thing to reach for: the month button glows once there is work planned.
  $('btn-month').classList.toggle('primary', app.st.plans.length > 0);
  $('btn-run').textContent = app.running ? T('ui.pause') : T('ui.run');
  $('btn-run').classList.toggle('on', app.running);
  app.ach?.check(app.st, { codex: app.codexSeen.size });
}

// ---------------------------------------------------------------------------------------------
// Tools.
const TOOLS = ['look', 'prospect', 'dig', 'machines', 'people', 'works', 'shares', 'book', 'codex', 'focus', 'home'];
function renderTools() {
  const nav = $('tools'); nav.replaceChildren();
  for (const id of TOOLS) {
    if (id === 'shares' && !app.st.toggles.shares) continue;
    const b = button(T(`tool.${id}`), `tool${app.tool === id ? ' on' : ''}`, () => useTool(id));
    b.dataset.tool = id; nav.append(b);
  }
}
function setMode(tool, extra = {}) { app.tool = tool; app.pick = extra.pick ? { ...extra.pick } : null; renderTools(); }
function useTool(id) {
  closeAll(); app.mv.setPreview(null);
  if (id === 'home') { fitPad(); app.mv.home(); return; }
  if (id === 'focus') { fitPad(); app.mv.focus(); return; }
  if (id === 'look') { setMode('look'); hint(T('hint.look')); return; }
  setMode(id);
  ({ prospect: prospectPanel, dig: digPanel, machines: machinePanel, people: peoplePanel, works: worksPanel, shares: sharesPanel, book: bookPanel, codex: codexPanel })[id]?.();
}
function act(c, quiet) {
  const r = app.E.act(app.st, c);
  if (!r.ok && !quiet) toast(T(`err.${r.why}`, { need: r.need, have: r.have, neighbour: r.neighbour, needs: r.needs ? T(`building.${r.needs}.name`) : '' }));
  if (r.ok) { saveNow(); afterEvents(); renderAll(); }
  return r;
}

// Tapping the section.
function onTap(cx, cy) {
  if (!app.st || app.st.ended) return;
  const hit = app.mv.pickCell(cx, cy);
  if (!hit) { if (app.tool === 'look') { $('cellcard').hidden = true; app.mv.select(null); } else if (app.pick) toast(T('hint.inside')); return; }
  const st = app.st; const E = app.E;
  const P = app.pick;
  if (app.tool === 'dig' && P) {
    if (!P.from) {
      P.from = P.kind === 'shaft' || P.kind === 'air' ? [hit.x, E.topAt(st, hit.x) - 1] : [hit.x, hit.z];
      if (P.kind === 'shaft' || P.kind === 'air') hint(T('hint.dig_to_shaft')); else hint(T(`hint.dig_to_${P.kind === 'stope' ? 'stope' : 'other'}`));
      app.mv.setPreview({ cells: [hit.cell] });
      return;
    }
    const to = [hit.x, hit.z];
    const r = E.plan(st, P.kind, P.from, to);
    if (r.error) { toast(T(`err.${r.error}`, { neighbour: r.neighbour })); app.mv.setPreview(null); P.from = null; hint(T(`hint.dig_from_${P.kind}`)); return; }
    app.mv.setPreview({ cells: r.cells });
    planSheet(P.kind, P.from, to, r.cells);
    return;
  }
  if (app.tool === 'machine' && P?.type) {
    const r = act({ t: 'machine', type: P.type, cell: hit.cell });
    if (r.ok) { toast(T('ok.machine', { name: T(`machine.${P.type}.name`) })); setMode('look'); hint(null); }
    return;
  }
  if (app.tool === 'prospect' && P?.kind === 'pit') {
    const r = act({ t: 'prospect', kind: 'pit', x: hit.x });
    if (r.ok) { toast(T('ok.pit', { n: r.found })); setMode('look'); hint(null); }
    return;
  }
  if (app.tool === 'prospect' && P?.kind === 'assay') {
    const r = act({ t: 'prospect', kind: 'assay', x: hit.x, z: hit.z });
    if (r.ok) { setMode('look'); hint(null); cellCard(hit.cell); }
    return;
  }
  cellCard(hit.cell);
}

function cellCard(c) {
  closeAll();
  const st = app.st; const E = app.E; const M = E.M;
  const [x, z] = E.xzOf(st, c);
  app.sel = c; app.mv.select(c);
  const card = $('cellcard'); card.replaceChildren();
  const head = el('header', 'card-head'); head.append(el('h3', '', placeText(c)));
  const x2 = button('✕', 'close', () => { card.hidden = true; app.mv.select(null); }); x2.setAttribute('aria-label', T('ui.close')); head.append(x2);
  card.append(head);
  const dl = el('dl', 'facts');
  const add = (k, v) => { dl.append(el('dt', '', k), el('dd', '', v)); };
  const cr = E.cell(st, x, z);
  if (!st.known[c]) add(T('cell.rock'), T('cell.unknown', { rock: T(`rock.${cr.rock}.name`) }));
  else {
    add(T('cell.rock'), T(`rock.${cr.rock}.name`));
    if (cr.ore && st.taken[c] < 0.99) add(T('cell.ore'), `${T(`ore.${cr.ore}.name`)}${st.known[c] === 2 ? '' : ' · ' + T('cell.not_assayed')}`);
    else add(T('cell.ore'), st.taken[c] >= 0.99 ? T('cell.taken') : T('cell.barren'));
    if (cr.ore && st.known[c] === 2) {
      const od = M.ores[cr.ore];
      // Silver (and the fantasy's metals) in grams a tonne; lead and copper as a share of the ore.
      const parts = Object.entries(od.yield).map(([p, g]) => (p === 'lead' || p === 'copper' ? `${T(`product.${p}.name`)} ${fmt((g * cr.grade) / 10000, 1)}%` : `${T(`product.${p}.name`)} ${fmt(g * cr.grade, 0)} ${T('unit.g_t')}`));
      add(T('cell.assay'), parts.join(' · '));
    }
  }
  const rd = M.rocks[cr.rock];
  if (rd && st.known[c]) add(T('cell.ground'), T('cell.ground_v', { hard: fmt(rd.hardness, 1), stand: T(rd.strength < 0.4 ? 'cell.weak' : rd.strength < 0.7 ? 'cell.fair' : 'cell.sound'), wet: T(rd.permeability > 0.5 ? 'cell.wet' : rd.permeability > 0.2 ? 'cell.damp' : 'cell.tight') }));
  if (z < E.tableAt(st, x)) add(TS('cell.table'), TS('cell.below_table', { m: fmt((E.tableAt(st, x) - z) * M.game.voxel, 0) }));
  if (st.open[c]) {
    add(T('cell.working'), T(`working.${E.KIND_OF[st.kind[c]]}.name`));
    add(TS('g.water'), `${Math.round(st.water[c] * 100)}%`);
    if (st.fantasy && st.heat[c] > 0.05) add(T('g.heat'), `${Math.round(st.heat[c] * 100)}%`);
    add(TS('g.air'), `${Math.round(st.air[c] * 100)}%`);
    add(TS('g.timber'), st.timber[c] ? `${st.timber[c]}%` : T('g.none'));
    const ms = st.machines.filter((m) => m.cell === c);
    if (ms.length) add(T('cell.machines'), ms.map((m) => T(`machine.${m.type}.name`)).join(', '));
  }
  card.append(dl);
  const acts = el('div', 'card-acts');
  if (st.known[c] && st.known[c] < 2 && cr.rock) acts.append(button(T('act.assay', { cost: fmt(E.economy(st).prospect.assay) }), '', () => { act({ t: 'prospect', kind: 'assay', x, z }); cellCard(c); }));
  if (z >= E.topAt(st, x) - 1 && !st.open[c]) acts.append(button(T('act.pit', { cost: fmt(E.economy(st).prospect.pit) }), '', () => { const r = act({ t: 'prospect', kind: 'pit', x }); if (r.ok) toast(T('ok.pit', { n: r.found })); cellCard(c); }));
  if (st.open[c] && st.timber[c] < 60 && E.KIND_OF[st.kind[c]] !== 'old') acts.append(button(TS('act.timber', { cost: fmt(E.economy(st).timber_cost) }), '', () => { act({ t: 'timber', cells: [c] }); cellCard(c); }));
  if (st.open[c]) {
    for (const [id, d] of Object.entries(M.machines)) {
      if (!E.offered(st, 'machines', id)) continue;
      if (d.toggle && st.toggles[d.toggle] === false) continue;
      if (E.placeProblem(st, id, c)) continue;
      acts.append(button(T('act.machine', { name: T(`machine.${id}.name`), cost: fmt(d.cost) }), 'ghost', () => { const r = act({ t: 'machine', type: id, cell: c }); if (r.ok) toast(T('ok.machine', { name: T(`machine.${id}.name`) })); cellCard(c); }));
    }
    for (const m of st.machines.filter((q) => q.cell === c)) acts.append(button(T('act.unmachine', { name: T(`machine.${m.type}.name`) }), 'ghost', () => { act({ t: 'unmachine', n: m.n }); cellCard(c); }));
    if ((st.toggles.fantasy || st.fantasy) && st.massif.creature[x + st.massif.nx * (st.Y + st.massif.ny * z)] && !st.warded[c]) acts.append(button(T('act.ward', { cost: fmt(E.economy(st).ward) }), 'primary', () => { act({ t: 'ward', cell: c }); cellCard(c); }));
  }
  if (acts.children.length) card.append(acts);
  card.hidden = false;
}

// Prospecting.
function prospectPanel() {
  const st = app.st; const P = app.E.economy(st).prospect;
  const b = el('div', 'panel');
  b.append(el('p', '', TS('prospect.intro')));
  const row = (title, text, label, on, done) => { const d = el('div', 'option'); d.append(el('h4', '', title), el('p', '', text)); const bt = button(label, 'primary', on); bt.disabled = !!done; d.append(bt); b.append(d); };
  const kinds = app.E.M.scenarios[st.scenario].prospect || ['survey', 'dowse', 'pit', 'assay'];
  for (const k of kinds) {
    if (k === 'survey') row(TS('prospect.survey.name'), TS('prospect.survey.text'), T('act.do', { cost: fmt(P.survey) }), () => { const r = act({ t: 'prospect', kind: 'survey' }); if (r.ok) { closeAll(); toast(T('ok.survey', { n: r.signs.length })); } }, st.flags.survey);
    if (k === 'dowse') row(T('prospect.dowse.name'), T('prospect.dowse.text'), T('act.do', { cost: fmt(P.dowse) }), () => { const r = act({ t: 'prospect', kind: 'dowse' }); if (r.ok) { closeAll(); toast(T('ok.dowse', { n: r.signs.length })); app.ach?.unlockOnce('DOWSER'); } }, st.flags.dowse);
    if (k === 'lantern') row(T('prospect.lantern.name'), T('prospect.lantern.text'), T('act.do', { cost: fmt(P.lantern) }), () => { const r = act({ t: 'prospect', kind: 'lantern' }); if (r.ok) { closeAll(); toast(T('ok.lantern', { n: r.found })); } }, !st.totals.cellsDug);
    if (k === 'pit') row(T('prospect.pit.name'), T('prospect.pit.text'), T('act.choose_place', { cost: fmt(P.pit) }), () => { closeAll(); setMode('prospect', { pick: { kind: 'pit' } }); hint(T('hint.pit')); });
    if (k === 'assay') row(TS('prospect.assay.name'), TS('prospect.assay.text'), T('act.choose_place', { cost: fmt(P.assay) }), () => { closeAll(); setMode('prospect', { pick: { kind: 'assay' } }); hint(T('hint.assay')); });
  }
  if (!st.fantasy) b.append(woodcut('dowsing'));
  sheet({ title: T('tool.prospect'), body: b, onClose: () => { if (!app.pick) setMode('look'); } });
}

// Digging: the kinds, and the plans in hand.
const KINDS = ['shaft', 'adit', 'drain', 'drift', 'raise', 'stope', 'air'];
function digPanel() {
  const st = app.st;
  const b = el('div', 'panel');
  b.append(el('p', '', T('dig.intro')));
  const grid = el('div', 'kinds');
  for (const k of KINDS) {
    const d = button('', 'kind', () => { closeAll(); setMode('dig', { pick: { kind: k, from: null } }); hint(T(`hint.dig_from_${k}`)); });
    d.dataset.kind = k;
    d.append(el('b', '', T(`working.${k}.name`)), el('span', '', T(`working.${k}.text`)));
    grid.append(d);
  }
  b.append(grid);
  const plans = st.plans.filter((p) => p.state === 'active');
  b.append(el('h4', '', T('dig.plans', { n: plans.length })));
  if (!plans.length) b.append(el('p', 'muted', T('dig.none')));
  for (const p of plans) b.append(planRow(p));
  b.append(el('p', 'muted', T('dig.miners', { n: app.E.staffOf(st, 'dig'), want: plans.reduce((s, p) => s + p.crew, 0) })));
  sheet({ title: T('tool.dig'), body: b, onClose: () => { if (!app.pick) setMode('look'); } });
}
function planRow(p) {
  const st = app.st;
  const d = el('div', 'plan-row');
  const left = p.cells.length - p.i;
  d.append(el('b', '', `${T(`working.${p.kind}.name`)} ${p.id}`), el('span', '', T('dig.left', { n: left, of: p.cells.length })));
  if (p.why) d.append(el('em', 'why', T(`why.${p.why}`, { kind: T(`working.${p.kind}.name`), id: p.id })));
  const crew = el('span', 'stepper');
  crew.append(button('−', 'small', () => { act({ t: 'crew', plan: p.id, n: p.crew - 1 }); refreshPanel(); }), el('span', '', T('dig.crew', { n: p.crew })), button('+', 'small', () => { act({ t: 'crew', plan: p.id, n: p.crew + 1 }); refreshPanel(); }));
  d.append(crew);
  const tl = el('label', 'check'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = p.timber; cb.onchange = () => act({ t: 'autotimber', plan: p.id, on: cb.checked }); tl.append(cb, el('span', '', TS('dig.timber'))); d.append(tl);
  const fl = el('label', 'check'); const fb = el('input'); fb.type = 'checkbox'; fb.checked = !!p.fire; fb.onchange = () => act({ t: 'fire', plan: p.id, on: fb.checked }); fl.append(fb, el('span', '', T('dig.fire'))); d.append(fl);
  d.append(button(T('dig.cancel'), 'ghost small', () => { act({ t: 'cancel', plan: p.id }); refreshPanel(); }));
  return d;
}
function refreshPanel() { const t = app.tool; closeAll(); ({ dig: digPanel, machines: machinePanel, people: peoplePanel, works: worksPanel, shares: sharesPanel })[t]?.(); }
function planSheet(kind, from, to, cells) {
  const st = app.st; const E = app.E;
  let crew = 3; let timber = true; let fire = false;
  const b = el('div', 'panel');
  const info = el('p', 'estimate');
  const upd = () => { const e = E.estimate(st, cells, crew, kind); info.textContent = T('plan.estimate', { cells: e.cells, m: fmt(e.cells * E.M.game.voxel, 0), months: fmt(e.months, 1), timber: fmt(timber ? e.timber : 0) }); cv.textContent = T('dig.crew', { n: crew }); };
  b.append(el('p', '', T(`working.${kind}.text`)), info);
  const st2 = el('div', 'stepper'); const cv = el('span');
  st2.append(button('−', 'small', () => { crew = Math.max(1, crew - 1); upd(); }), cv, button('+', 'small', () => { crew = Math.min(12, crew + 1); upd(); }));
  b.append(st2);
  const tl = el('label', 'check'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = true; cb.onchange = () => { timber = cb.checked; upd(); }; tl.append(cb, el('span', '', TS('plan.timber'))); b.append(tl);
  const fl = el('label', 'check'); const fb = el('input'); fb.type = 'checkbox'; fb.onchange = () => { fire = fb.checked; }; fl.append(fb, el('span', '', T(E.rule(st, 'fire_setting') ? 'plan.fire_code' : 'plan.fire'))); b.append(fl);
  if (E.staffOf(st, 'dig') < crew + st.plans.filter((p) => p.state === 'active').reduce((s, p) => s + p.crew, 0)) b.append(el('p', 'warnline', T('plan.few_miners')));
  upd();
  const close = sheet({
    title: T('plan.title', { kind: T(`working.${kind}.name`) }), body: b, cls: 'side-sheet',
    foot: [button(T('ui.cancel'), 'ghost', () => close()), button(T('plan.start'), 'primary', () => { const r = act({ t: 'plan', kind, from, to, crew, timber, fire }); if (r.ok) { close(); toast(T('ok.plan')); } })],
    onClose: () => { app.mv.setPreview(null); setMode('look'); hint(null); },
  });
}

// Machines.
function machinePanel() {
  const st = app.st; const M = app.E.M;
  const b = el('div', 'panel');
  b.append(el('p', '', TS('machines.intro')));
  for (const [id, d] of Object.entries(M.machines)) {
    if (!app.E.offered(st, 'machines', id)) continue;
    const off = d.toggle && st.toggles[d.toggle] === false;
    const o = el('div', `option${off ? ' off' : ''}`);
    const h = el('h4', '', T(`machine.${id}.name`)); h.append(el('small', `era e${d.era}`, T(d.era === 1310 ? 'machines.era_1310' : d.era === 'fantasy' ? 'machines.era_fantasy' : 'machines.era_1556')));
    o.append(h, el('p', '', T(`machine.${id}.text`)));
    const nums = d.kind === 'winder' ? T('machines.winder_nums', { cap: d.capacity, depth: d.depth }) : d.kind === 'pump' ? T('machines.pump_nums', { rate: d.rate, lift: d.lift }) : d.kind === 'cooler' ? T('machines.cooler_nums', { reach: d.reach }) : T('machines.fan_nums', { reach: d.reach });
    o.append(el('p', 'nums', `${nums} · ${T('machines.cost', { cost: d.cost, staff: d.staff, horses: d.horses, upkeep: d.upkeep })} · ${T(`machines.at_${d.at}`)}`));
    const bt = button(T('machines.place'), 'primary', () => { closeAll(); setMode('machine', { pick: { type: id } }); hint(T('hint.machine', { name: T(`machine.${id}.name`), at: T(`machines.at_${d.at}`) })); });
    bt.disabled = off; o.append(bt);
    if (MACHINE_CODEX[id]) o.append(woodcut(MACHINE_CODEX[id], true));
    b.append(o);
  }
  const run = app.E.running(st);
  b.append(el('h4', '', T('machines.have', { n: st.machines.length })));
  for (const m of st.machines) { const on = run.some((q) => q.n === m.n); b.append(el('p', on ? '' : 'warnline', `${T(`machine.${m.type}.name`)} · ${placeText(m.cell)} · ${on ? T('machines.running') : T('machines.idle')}`)); }
  sheet({ title: T('tool.machines'), body: b, onClose: () => { if (!app.pick) setMode('look'); } });
}

// People.
function peoplePanel() {
  const st = app.st; const M = app.E.M;
  const b = el('div', 'panel');
  b.append(el('p', '', TS('people.intro')));
  for (const [id, d] of Object.entries(M.roles)) {
    if (!app.E.offered(st, 'roles', id)) continue;
    const r = el('div', 'role-row');
    r.append(el('b', '', T(`role.${id}.name`)), el('span', '', T('people.wage', { w: fmt(d.wage * st.pay), n: st.staff[id] || 0 })));
    const s = el('span', 'stepper');
    s.append(button('−', 'small', () => { act({ t: 'fire', role: id, n: 1 }); refreshPanel(); }), el('span', '', String(st.staff[id] || 0)), button('+', 'small', () => { act({ t: 'hire', role: id, n: 1 }); refreshPanel(); }));
    r.append(s, el('small', 'muted', T(`role.${id}.text`)));
    b.append(r);
  }
  if (!st.fantasy) { const hr = el('div', 'role-row'); hr.append(el('b', '', T('people.horses')), el('span', '', T('people.horse_cost', { cost: M.economy.horse, fodder: M.economy.fodder })));
  const hs = el('span', 'stepper'); hs.append(button('−', 'small', () => { act({ t: 'horses', n: st.horses - 1 }); refreshPanel(); }), el('span', '', String(st.horses)), button('+', 'small', () => { act({ t: 'horses', n: st.horses + 1 }); refreshPanel(); })); hr.append(hs); b.append(hr); }
  const choice = (title, cur, opts, cmd) => { const d = el('div', 'choice'); d.append(el('h4', '', title)); for (const [v, label] of opts) { const bt = button(label, v === cur ? 'on' : '', () => { act(cmd(v)); refreshPanel(); }); d.append(bt); } b.append(d); };
  choice(T('people.pay'), st.pay, [[0.8, T('people.pay_low')], [1, T('people.pay_std')], [1.25, T('people.pay_high')]], (v) => ({ t: 'pay', level: v }));
  choice(T('people.food'), st.food, [[0, T('people.food_0')], [1, T('people.food_1')], [2, TS('people.food_2')]], (v) => ({ t: 'food', level: v }));
  choice(T('people.shifts'), st.shifts, [[1, T('people.shift_1')], [2, T('people.shift_2')]], (v) => ({ t: 'shifts', n: v }));
  if (app.E.rule(st, 'two_shifts')) b.append(el('p', 'muted', T('people.shifts_code')));
  b.append(el('p', '', T('people.morale', { m: Math.round(st.morale * 100) })));
  const ro = el('details'); ro.append(el('summary', '', T('people.roster', { n: st.roster.length })));
  const ul = el('ul', 'roster'); for (const p of st.roster) ul.append(el('li', '', `${p.name} · ${T(`role.${p.role}.name`)}`)); ro.append(ul); b.append(ro);
  if (st.memorial.length) {
    const me = el('section', 'memorial'); me.append(el('h4', '', T('people.memorial')));
    for (const m of st.memorial) me.append(el('p', '', T('people.memorial_line', { name: m.name, role: T(`role.${m.role}.name`), date: dateOf(Math.max(0, m.month - 1)), cause: T(`cause.${m.cause}`) })));
    b.append(me);
  }
  sheet({ title: T('tool.people'), body: b, onClose: () => setMode('look') });
}

// Works and market.
function sparkline(series, w = 220, h = 40) {
  const cv = el('canvas', 'spark'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); if (!g || series.length < 2) return cv;
  const lo = Math.min(...series); const hi = Math.max(...series); const span = hi - lo || 1;
  g.strokeStyle = '#c99a3b'; g.lineWidth = 2; g.beginPath();
  series.forEach((v, i) => { const x = (i / (series.length - 1)) * (w - 4) + 2; const y = h - 3 - ((v - lo) / span) * (h - 6); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.stroke(); return cv;
}
function worksPanel() {
  const st = app.st; const M = app.E.M;
  const b = el('div', 'panel');
  b.append(el('p', '', TS('works.intro')));
  for (const [id, d] of Object.entries(M.buildings)) {
    if (!app.E.offered(st, 'buildings', id)) continue;
    if (id === 'house' && !(st.toggles.shares && app.E.rule(st, 'pit_house') && (st.flags.houseOrdered || st.buildings.house))) continue;
    const o = el('div', 'option');
    o.append(el('h4', '', T(`building.${id}.name`)), el('p', '', T(`building.${id}.text`)));
    if (st.buildings[id]) o.append(el('p', 'okline', T('works.built')));
    else { const bt = button(T(d.staff === 1 ? 'works.build_1' : 'works.build', { cost: d.cost, staff: d.staff }), 'primary', () => { const r = act({ t: 'build', id }); if (r.ok) refreshPanel(); }); o.append(bt); }
    b.append(o);
  }
  const s = st.stock;
  b.append(el('h4', '', T('works.stock')));
  b.append(el('p', '', T('works.ore_line', { under: fmt(s.under.t, 0), surface: fmt(s.surface.t, 0), smelted: fmt(st.smeltLast?.smelted || 0, 0) })));
  if (st.haulLast?.limit) b.append(el('p', 'warnline', T(`why.haul_${st.haulLast.limit}`)));
  if (s.surface.t > 0.5) b.append(button(T('works.sell_ore'), 'ghost', () => { act({ t: 'sell', product: 'ore' }); refreshPanel(); }));
  b.append(el('h4', '', T('works.market')));
  for (const [p, d] of Object.entries(M.products)) {
    if (!app.E.offered(st, 'products', p)) continue;
    const r = el('div', 'market-row');
    const series = st.priceLog.slice(-36).map((x) => x[p]);
    r.append(el('b', '', T(`product.${p}.name`)), el('span', '', T('works.price', { p: fmt(st.prices[p], 2), unit: T(`product.${p}.unit`), have: fmt(st.stock.products[p], 1) })), sparkline(series));
    const bt = button(T('works.sell', { v: fmt(st.stock.products[p] * st.prices[p]) }), 'primary small', () => { act({ t: 'sell', product: p, qty: 'all' }); refreshPanel(); });
    bt.disabled = !(st.stock.products[p] > 0.001); r.append(bt);
    b.append(r);
  }
  const al = el('label', 'check'); const ab = el('input'); ab.type = 'checkbox'; ab.checked = !!st.flags.autosell; ab.onchange = () => act({ t: 'autosell', on: ab.checked }); al.append(ab, el('span', '', T('works.autosell'))); b.append(al);
  b.append(el('p', 'muted', TS('works.units')));
  const A = app.E.M.scenarios[st.scenario].awakening;
  if (A && st.toggles.awakening !== false) {
    const o = el('div', 'option'); o.append(el('h4', '', T('works.offering')), el('p', '', T('works.offering_text', { n: A.offering, now: Math.round(st.awake) })));
    o.append(button(T('works.offer', { cost: A.offering_cost }), 'primary', () => { act({ t: 'offering' }); refreshPanel(); })); b.append(o);
  }
  if (!st.fantasy) b.append(woodcut('smelting'));
  sheet({ title: T('tool.works'), body: b, onClose: () => setMode('look') });
}

// The partnership.
function sharesPanel() {
  const st = app.st; const E = app.E; const S = E.M.scenarios[st.scenario].shares;
  const b = el('div', 'panel');
  b.append(el('p', '', TS('shares.intro', { total: st.shares.total })));
  b.append(el('p', 'big', TS('shares.mine', { n: st.shares.mine, total: st.shares.total, purse: fmt(st.purse) })));
  b.append(el('p', '', TS('shares.how', { period: S.period, reserve: S.reserve, days: E.rule(st, 'call_deadline')?.days ?? 8 })));
  const tb = el('table', 'partners'); const hd = el('tr'); for (const k of ['shares.name', 'shares.held', 'shares.trust']) hd.append(el('th', '', TS(k))); tb.append(hd);
  tb.append((() => { const r = el('tr', 'me'); r.append(el('td', '', T('shares.you')), el('td', '', String(st.shares.mine)), el('td', '', '—')); return r; })());
  for (const p of st.shares.partners) { const r = el('tr', p.shares ? '' : 'gone'); r.append(el('td', '', p.name), el('td', '', String(p.shares)), el('td', '', p.shares ? `${Math.round(p.reliability * 100)}%` : T('shares.forfeited'))); tb.append(r); }
  b.append(tb);
  if (st.shares.forfeited > 0) {
    b.append(el('p', '', TS('shares.offer', { n: st.shares.forfeited, price: fmt(st.shares.price) })));
    const bt = button(TS('shares.buy', { price: fmt(st.shares.price) }), 'primary', () => { act({ t: 'buyshare' }); refreshPanel(); });
    bt.disabled = st.purse < st.shares.price; b.append(bt);
  }
  const calls = st.shares.calls.slice(-5).reverse();
  if (calls.length) { b.append(el('h4', '', T('shares.calls'))); for (const c of calls) b.append(el('p', '', TS('shares.call_line', { date: dateOf(Math.max(0, c.m - 1)), per: c.per, failed: c.failed.map((f) => f.name).join(', ') || '—' }))); }
  b.append(el('p', 'muted', TS('shares.code')));
  sheet({ title: T('tool.shares'), body: b, onClose: () => setMode('look') });
}

// The pit's book: the accounts and every event.
function bookPanel() {
  const st = app.st; const t = st.totals; const c = st.costLast || {};
  const b = el('div', 'panel');
  b.append(el('p', 'muted', TS('book.intro')));
  const dl = el('dl', 'facts');
  const add = (k, v) => dl.append(el('dt', '', TS(k)), el('dd', '', v));
  add('book.month', T('book.month_v', { wages: fmt(c.wages), food: fmt(c.food), fodder: fmt(c.fodder), upkeep: fmt(c.upkeep), charcoal: fmt(st.smeltLast?.charcoal || 0) }));
  add('book.revenue', lire(t.revenue)); add('book.costs', lire(t.costs)); add('book.wages', lire(t.wages));
  add('book.dividends', lire(t.dividends)); add('book.calls', lire(t.calls)); add('book.fines', lire(t.fines || 0));
  add('book.produced', Object.entries(t.produced).filter(([, v]) => v > 0).map(([p, v]) => `${T(`product.${p}.name`)} ${fmt(v, 1)}`).join(' · ') || '—');
  add('book.dug', T('book.dug_v', { n: t.cellsDug, deep: fmt(t.deepest, 0) }));
  add('book.water', st.waterLast ? TS('book.water_v', { inflow: fmt(st.waterLast.inflow, 0), pumped: fmt(st.waterLast.pumped, 0), drained: fmt(st.waterLast.drained, 0) }) : '—');
  add('book.people', T('book.people_v', { deaths: t.deaths, injuries: t.injuries }));
  b.append(dl);
  const ol = el('ol', 'log full'); for (const e of [...st.log].reverse()) { const li = el('li', e.level, eventText(e)); li.prepend(el('small', '', dateOf(Math.max(0, e.m - 1)))); ol.append(li); }
  b.append(el('h4', '', T('ui.log_title')), ol);
  sheet({ title: T('tool.book'), body: b, onClose: () => setMode('look') });
}

// The codex: Agricola's woodcuts, the code's rubrics, the human cost.
function woodcut(id, small = false) {
  const e = CODEX.find((x) => x.id === id); const f = el('figure', `woodcut-fig${small ? ' small' : ''}`);
  if (!e) return f;
  const img = el('img'); img.src = `codex/${e.file}`; img.alt = T(`codex.${id}.title`); img.loading = 'lazy';
  f.append(img, el('figcaption', '', `${T(`codex.${id}.title`)} — ${T('codex.credit_short', { book: e.book })}`));
  f.onclick = () => openCodexEntry(id);
  return f;
}
function codexPanel() {
  const b = el('div', 'panel codex');
  if (app.st?.fantasy) b.append(el('p', 'fantasy-badge', T('codex.fantasy_note')));
  b.append(el('p', '', T('codex.intro')));
  const grid = el('div', 'codex-grid');
  for (const e of CODEX) { const c = button('', 'codex-card', () => openCodexEntry(e.id)); c.dataset.codex = e.id; const img = el('img'); img.src = `codex/${e.file}`; img.alt = ''; img.loading = 'lazy'; c.append(img, el('span', '', T(`codex.${e.id}.title`))); grid.append(c); }
  b.append(grid);
  for (const k of ['ordinamenta', 'cost']) { const s = el('section', 'codex-text'); s.append(el('h4', '', T(`codex.${k}.title`))); for (const p of String(T(`codex.${k}.text`)).split('\n\n')) s.append(el('p', '', p)); b.append(s); }
  b.append(el('p', 'credit', T('codex.credit')));
  sheet({ title: T('tool.codex'), body: b, cls: 'wide', onClose: () => { if (app.st) setMode('look'); } });
}
function openCodexEntry(id) {
  const e = CODEX.find((x) => x.id === id); if (!e) return;
  app.codexSeen.add(id);
  const b = el('div', 'panel codex-entry');
  const img = el('img', 'woodcut'); img.src = `codex/${e.file}`; img.alt = T(`codex.${id}.title`); b.append(img);
  b.append(el('p', 'caption', T(`codex.${id}.caption`)));
  if (e.quote) { const q = el('blockquote', '', `“${e.quote}”`); q.lang = 'en'; b.append(q, el('p', 'cite', T('codex.quote_cite', { book: e.book }))); }
  b.append(el('p', '', T(`codex.${id}.text`)));
  b.append(el('p', 'credit', `${T('codex.credit')} ${e.commons}`));
  sheet({ title: T(`codex.${id}.title`), body: b, cls: 'wide' });
  app.ach?.check(app.st, { codex: app.codexSeen.size });
}

// ---------------------------------------------------------------------------------------------
// Time.
function afterEvents() {
  const st = app.st;
  const fresh = st.log.slice(app.seen); app.seen = st.log.length;
  const pause = fresh.filter((e) => e.pause);
  if (pause.length && !st.ended) { stopRun(); news(pause); }
  if (st.ended) { stopRun(); setTimeout(showReport, pause.length ? 0 : 300); }
}
function news(list) {
  const b = el('div', 'panel news');
  for (const e of list) b.append(el('p', `news-line ${e.level}`, eventText(e)));
  if (list.some((e) => e.k.startsWith('death.'))) b.append(el('p', 'muted', T('news.death_note')));
  if (list.some((e) => e.k === 'water.rising' || e.k === 'old.found' || e.k === 'old.sea')) b.append(el('p', 'muted', TS('news.water_note')));
  sheet({ title: T('news.title', { date: dateOf(Math.max(0, app.st.month - 1)) }), body: b, foot: [button(T('ui.ok'), 'primary', () => closeAll())] });
}
function month() {
  if (!app.st || app.st.ended) return;
  app.E.act(app.st, { t: 'month' });
  saveNow(); afterEvents(); renderAll();
}
function stopRun() { app.running = false; clearInterval(app.timer); app.timer = null; if ($('btn-run')) { $('btn-run').textContent = T('ui.run'); $('btn-run').classList.remove('on'); } }
function toggleRun() {
  if (app.running) { stopRun(); return; }
  app.running = true; $('btn-run').textContent = T('ui.pause'); $('btn-run').classList.add('on');
  app.timer = setInterval(() => { if (!app.running || $('veils').children.length) { stopRun(); return; } month(); }, app.speed || 450);
}

// ---------------------------------------------------------------------------------------------
// The end.
function showReport() {
  const st = app.st; const E = app.E; const sc = E.score(st);
  const b = $('report-body'); b.replaceChildren();
  b.append(el('p', 'kicker', T(`scenario.${st.scenario}.name`)));
  b.append(el('h1', '', T(`report.end.${st.ended?.why || 'closed'}`)));
  const verdict = st.ended?.why === 'time' ? 'full' : sc.profit > 0 ? 'profit' : 'loss';
  b.append(el('p', `verdict v-${verdict}`, TS(`report.verdict_${verdict}`, { why: TS(`report.why.${st.ended?.why || 'closed'}`), goals: sc.goalsMet, of: sc.goals.length })));
  b.append(el('p', 'lede', T('report.lede', { from: dateOf(0), to: dateOf(Math.max(0, st.month - 1)), years: fmt(st.month / 12, 1) })));
  const dl = el('dl', 'facts big');
  const add = (k, v) => dl.append(el('dt', '', T(k)), el('dd', '', v));
  const mainP = st.fantasy ? 'moonsilver' : 'silver';
  add(st.fantasy ? 'report.moonsilver' : 'report.silver', `${fmt(sc.products[mainP] || 0, 1)} ${T(`product.${mainP}.units`)}`);
  if (st.fantasy) add('report.awake', `${Math.round(st.awakeMax)}/100`);
  add('report.products', Object.entries(sc.products).filter(([p, v]) => p !== mainP && v > 0).map(([p, v]) => `${T(`product.${p}.name`)} ${fmt(v, 1)} ${T(`product.${p}.units`)}`).join(' · ') || '—');
  add('report.profit', lire(sc.profit));
  add('report.years', fmt(sc.years, 1));
  add('report.deaths', String(sc.deaths)); add('report.injuries', String(sc.injuries));
  add('report.score', String(sc.total));
  b.append(dl);
  const gl = el('ul', 'goals'); for (const g of sc.goals) gl.append(el('li', g.met ? 'met' : '', `${g.met ? '✓' : '—'} ${T(`goal.${g.id}`)}`)); b.append(el('h3', '', T('report.goals')), gl);
  const parts = el('p', 'muted', T('report.parts', Object.fromEntries(Object.entries(sc.parts).map(([k, v]) => [k, fmt(v, 0)])))); b.append(parts);
  b.append(el('h3', '', T('report.memorial')));
  if (st.memorial.length) for (const m of st.memorial) b.append(el('p', 'memorial-line', T('people.memorial_line', { name: m.name, role: T(`role.${m.role}.name`), date: dateOf(Math.max(0, m.month - 1)), cause: T(`cause.${m.cause}`) })));
  else b.append(el('p', '', T(st.toggles.deaths === false ? 'report.deaths_off' : 'report.no_deaths')));
  b.append(el('p', 'muted', TS('report.cost_note')));
  const acts = el('div', 'report-acts');
  acts.append(button(T('report.new'), 'primary', () => { app.link = null; $('seed').value = ''; renderSetup(); }), button(T('report.title'), '', () => renderTitle()), button(T('tool.codex'), 'ghost', () => codexPanel()));
  const back = st.meta?.back ? L.safeBack(st.meta.back) : '';
  if (back) { const a = el('a', 'button-link', T(`link.${st.meta.from}.back`)); a.href = back; a.target = '_blank'; a.rel = 'noopener'; acts.append(a); }
  b.append(acts);
  if (!st.meta?.from) { try { store?.removeItem(L.OWN_SAVE_KEY); } catch { /* none */ } } else saveNow();
  app.ach?.check(st, { ended: true, score: sc, codex: app.codexSeen.size });
  show('report');
}

// ---------------------------------------------------------------------------------------------
// Menus.
function menu() {
  const b = el('div', 'panel menu-list');
  const st = app.st;
  b.append(el('p', 'muted', T('menu.saved')));
  b.append(button(T('menu.home_cam'), '', () => { closeAll(); app.mv.home(); }));
  b.append(button(T('ui.help'), '', () => { closeAll(); help(); }));
  b.append(button(T('ui.lang'), '', () => { closeAll(); cycleLang(); }));
  const sp = el('div', 'choice'); sp.append(el('h4', '', T('menu.speed'))); for (const [v, k] of [[900, 'menu.slow'], [450, 'menu.normal'], [150, 'menu.fast']]) sp.append(button(T(k), (app.speed || 450) === v ? 'on' : '', () => { app.speed = v; closeAll(); })); b.append(sp);
  if (FOUNDRY_EXPORT && new URLSearchParams(location.search).get('foundry') !== 'off') b.append(button(T('foundry.menu'), '', () => { closeAll(); foundryPanel(); }));
  b.append(button(T('menu.close_mine'), 'danger', () => { closeAll(); const close = sheet({ title: T('menu.close_mine'), body: el('p', '', T('menu.close_confirm')), foot: [button(T('ui.cancel'), 'ghost', () => close()), button(T('menu.close_yes'), 'danger', () => { close(); act({ t: 'close' }); })] }); }));
  b.append(button(T('menu.to_title'), 'ghost', () => { closeAll(); saveNow(); renderTitle(); }));
  b.append(el('p', 'muted', T('menu.preset', { preset: T(`preset.${st.preset || 'master'}.name`), seed: st.seed })));
  sheet({ title: T('menu.title'), body: b });
}
// ---------------------------------------------------------------------------------------------
// Export to Foundry: the section as a Foundry VTT scene (js/foundry.js). Can be switched off:
// FOUNDRY_EXPORT in js/foundry.js, or ?foundry=off.
function foundryLabel(kind, id) {
  if (kind === 'machine') return T(`machine.${id}.name`);
  if (kind === 'portal') return T(id === 'shaft' ? 'foundry.collar' : 'foundry.mouth');
  return id;
}
/** The section as the game draws it, seen straight on (no perspective), framed as the scene. */
function sectionPicture(desc, px = 40) {
  const V = app.mv.view;
  const v = app.E.M.game.voxel || 2;
  const [cols, rows] = desc.size;
  const k = Math.max(4, Math.min(px, 4096 / cols, 4096 / rows));
  const w = Math.round(cols * k);
  const h = Math.round(rows * k);
  const top = desc.frame.zMax * v;
  const cx = (cols * v) / 2;
  const cy = top - (rows * v) / 2;
  const face = -app.st.Y * v; // the section's face (three's z is south)
  const cam = new THREE.OrthographicCamera((-cols * v) / 2, (cols * v) / 2, (rows * v) / 2, (-rows * v) / 2, 1, 4000);
  cam.position.set(cx, cy, face + 600);
  cam.lookAt(cx, cy, face);
  const fog = V.scene.fog;
  const ratio = V.renderer.getPixelRatio();
  try {
    V.scene.fog = null;
    V.renderer.setPixelRatio(1);
    V.renderer.setSize(w, h, false);
    V.renderer.render(V.scene, cam);
    return V.renderer.domElement.toDataURL('image/jpeg', 0.86);
  } catch (err) {
    console.warn('section picture', err);
    return null;
  } finally {
    V.scene.fog = fog;
    V.renderer.setPixelRatio(ratio);
    V.resize();
  }
}
async function foundryPanel() {
  const st = app.st;
  let d;
  try {
    d = toFoundryScene(app.E, st, { title: st.meta?.name || `Argentiera ${st.seed}`, link: location.origin + location.pathname, label: foundryLabel });
  } catch (err) { toast(String(err.message || err)); return; }
  const n = sceneSummary(d);
  const b = el('div', 'panel');
  b.append(el('p', '', T('foundry.intro')));
  b.append(el('p', 'muted', T('foundry.summary', { size: n.size, walls: n.walls, lights: n.lights })));
  const code = el('textarea', 'scene-code'); code.readOnly = true; code.rows = 3; code.value = '…'; code.setAttribute('aria-label', T('foundry.code_label'));
  const file = button(T('foundry.file'), '', () => {
    const picture = sectionPicture(d);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([sceneFile(d, picture)], { type: 'application/json' }));
    a.download = sceneFileName(d);
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  file.id = 'foundryFile';
  const copy = button(T('foundry.copy'), 'ghost', async () => {
    try { await navigator.clipboard.writeText(code.value); toast(T('foundry.copied')); } catch { code.select(); toast(T('foundry.select')); }
  });
  copy.id = 'foundryCopy';
  code.id = 'foundryCode';
  b.append(file, copy, code, el('p', 'muted', T('foundry.how')));
  sheet({ title: T('foundry.title'), body: b });
  code.value = await sceneCode(d);
}
function help() {
  const b = el('div', 'panel');
  for (const k of ['help.p1', 'help.p2', 'help.p3', 'help.p4', 'help.p5']) b.append(el('p', '', TS(k)));
  sheet({ title: T('ui.help'), body: b });
}
function cycleLang() { setLang(LANGS[(LANGS.indexOf(app.lang) + 1) % LANGS.length]); if (app.st && !$('mine').hidden) { renderTools(); renderAll(); } else if (!$('setup').hidden) renderSetup(); else if (!$('title').hidden) renderTitle(); }

// ---------------------------------------------------------------------------------------------
// Boot.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'new') { app.link = null; $('seed').value = ''; setupScenario = b.dataset.scenario || 'massa'; setupPreset = DEFAULT_PRESET[setupScenario]; setupToggles = {}; renderSetup(); }
  else if (a === 'resume') { const s = ownSave(); if (s && !app.E.canLoad(s)) enterMine(app.E.load(s)); }
  else if (a === 'codex') codexPanel();
  else if (a === 'achievements') window.openachievements?.showList?.() ?? window.OpenAchievements?.showList?.() ?? toast(T('ui.no_achievements'));
  else if (a === 'help') help();
  else if (a === 'lang') cycleLang();
  else if (a === 'title') renderTitle();
  else if (a === 'start') startMine();
  else if (a === 'menu') menu();
  else if (a === 'month') month();
  else if (a === 'run') toggleRun();
  else if (a === 'guide-toggle') { document.body.classList.toggle('guide-open'); renderAll(); }
});
$('reseed').onclick = () => { $('seed').value = randomSeed(); };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if ($('veils').children.length) { $('veils').lastElementChild.querySelector('.close')?.click(); } else { app.mv?.setPreview(null); setMode('look'); hint(null); $('cellcard').hidden = true; } }
  if (e.key === ' ' && !$('mine').hidden && !$('veils').children.length && e.target === document.body) { e.preventDefault(); month(); }
});
addEventListener('resize', () => { app.mv?.resize(); if (app.st && !$('mine').hidden) { fitPad(); labels(); } });

async function boot() {
  $('loading').hidden = false;
  window.WavedashHook?.progress(0.2);
  app.E = await mineEngineFromUrl(new URL('game/', location.href));
  window.WavedashHook?.progress(0.7);
  setLang(pickLang());
  app.ach = trackAchievements(() => window.openachievements || null);
  app.link = L.parseLink(location.search);
  $('loading').hidden = true;
  window.WavedashHook?.ready();
  if (app.link) {
    const s = store ? L.loadMineSave(store, app.link.from, app.link.seed) : null;
    if (s && !app.E.canLoad(s)) { await enterMine(app.E.load(s)); toast(T('link.resumed')); return; }
    renderSetup(); return;
  }
  renderTitle();
}
boot().catch((e) => { console.error(e); $('loading').hidden = true; document.body.append(el('pre', 'fatal', String(e?.stack || e))); window.WavedashHook?.ready(); });
