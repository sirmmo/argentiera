// Plays a whole venture through the page, as a person would: reads the welcome, surveys the
// hillside, taps the outcrop and assays it, plans a shaft with the Dig tool and two taps, lets the
// months pass, sets a windlass from the cell card, builds the works, sells; then runs on to the
// scenario's end (or the pit's), with js/bot.js choosing what a careful player would, every order
// still going through the engine as the page's own do. It takes screenshots on the way and fails
// on page errors, on any dialog without a visible way out, on a page that scrolls sideways, on
// text that is a code's junk, and (with BLOCKLIST=<file> from tools/blocklists.sh) on any element
// an ad blocker's generic rules would hide. (After Plenipotentiaries' and Not As Advertised's.)
// Run in the Playwright image, with the game served at URL:
//   node tools/playthrough.mjs <phone|desktop> [it|en|de] [outdir] [preset] [link query]
// (a fantasy preset, wanderer, delver or deepking, plays the Hollow Mountain)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const require = createRequire(`${process.env.NODE_PATH || process.cwd()}/`);
const { chromium } = require('playwright');
const [tag = 'desktop', lang = 'en', outRoot = 'shots', preset = 'master', link = ''] = process.argv.slice(2);
const phone = tag === 'phone';
const base = process.env.URL || 'http://127.0.0.1:8961/';
const out = `${outRoot}/${preset}-${tag}-${lang}${link ? '-linked' : ''}`;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, hasTouch: phone, isMobile: phone, locale: lang });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
p.on('response', (r) => { if (r.status() >= 400 && !/favicon|sw\.js/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
const blockRules = process.env.BLOCKLIST ? readFileSync(process.env.BLOCKLIST, 'utf8').split('\n').filter(Boolean) : null;
await p.goto(base);
await p.evaluate((l) => { localStorage.clear(); localStorage.setItem('argentiera.lang', JSON.stringify(l)); }, lang);
await p.goto(`${base}${link}`);
await p.waitForSelector(link ? '[data-act="start"]:visible' : '[data-act="new"]:visible', { timeout: 60000 });
if (blockRules) {
  const n = await p.evaluate((rules) => {
    const ok = rules.filter((r) => { try { document.querySelector(r); return true; } catch { return false; } });
    const groups = []; for (let i = 0; i < ok.length; i += 400) groups.push(ok.slice(i, i + 400));
    window.__blockCheck = () => {
      const found = [];
      for (const el of document.querySelectorAll('body *')) for (const g of groups) { if (!el.matches(g.join(','))) continue; found.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}.${[...el.classList].join('.')} hidden by "${g.find((r) => el.matches(r))}"`); }
      return found;
    };
    return ok.length;
  }, blockRules);
  console.log(`blocklist: ${n} rules`);
}
const blocked = new Set();
async function check(label, full = true) {
  if (blockRules && full) for (const b of await p.evaluate(() => window.__blockCheck())) blocked.add(`${label}: ${b}`);
  const trapped = await p.evaluate(() => [...document.querySelectorAll('.veil')].filter((v) => {
    const c = v.querySelector('.sheet-head .close'); if (!c) return true;
    const r = c.getBoundingClientRect();
    return !(r.width > 20 && r.height > 20 && r.right <= innerWidth + 1 && r.left >= -1 && r.top >= -1 && r.bottom <= innerHeight + 1);
  }).map((v) => v.querySelector('h2')?.textContent || '?'));
  for (const t of trapped) errors.push(`${label}: dialog "${t}" has no visible way out`);
  const card = await p.evaluate(() => { const c = document.getElementById('cellcard'); if (!c || c.hidden) return true; const x = c.querySelector('.close'); const r = x?.getBoundingClientRect(); return !!r && r.width > 20 && r.bottom <= innerHeight && r.top >= 0; });
  if (!card) errors.push(`${label}: the cell card's close is not visible`);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 2) errors.push(`${label}: the page scrolls sideways by ${wide}px`);
  const junk = await p.evaluate(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let x;
    while ((x = w.nextNode())) { const t = x.textContent; if (x.parentElement?.closest('script, style, textarea, pre.fatal')) continue; if (/\[object |\bundefined\b|\bNaN\b|\{[a-z_]+\}|\b[a-z]+\.[a-z_]+\.(name|text|desc|title|unit)\b|^\s*(ev|ui|g|guide|why|tool|hint|err|ok|act|cell|works|shares|book|news|report|menu|codex)\.[a-z_.-]+\s*$/.test(t)) out.push(t.trim().slice(0, 80)); }
    return out; });
  for (const j of junk) errors.push(`${label}: shows "${j}"`);
}
let n = 0;
const shot = async (name) => { await p.waitForTimeout(350); await check(name); await p.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const closeVeils = async (label) => { for (let k = 0; k < 6 && await p.$('.veil'); k++) { await check(label, false); await p.click('.veil:last-child .sheet-head .close'); await p.waitForTimeout(120); } };
// Where a cell is on the screen, if the canvas shows it there (not under a panel, a card or a bar).
const seen = (x, z) => p.evaluate(([x, z]) => { const s = window.__argentiera.mv.cellScreen(x, z); if (!s) return null; const e = document.elementFromPoint(s[0], s[1]); return e && e.id === 'scene' ? s : null; }, [x, z]);
const tapCell = async (x, z) => { const s = await seen(x, z) || await p.evaluate(([x, z]) => window.__argentiera.mv.cellScreen(x, z), [x, z]); if (phone) await p.touchscreen.tap(s[0], s[1]); else await p.mouse.click(s[0], s[1]); await p.waitForTimeout(250); };
const tool = async (id) => { const b = await p.$(`[data-tool="${id}"]`); await b.scrollIntoViewIfNeeded(); await b.click(); await p.waitForTimeout(200); };
const state = () => p.evaluate(() => { const a = window.__argentiera; const st = a.st; let flooded = 0; for (let c = 0; c < st.open.length; c++) if (st.open[c] && st.water[c] > 0.5) flooded++; return { month: st.month, ended: st.ended, flooded, pumps: st.machines.filter((m) => a.E.M.machines[m.type].kind === 'pump').length, timber: st.timber.some((t) => t > 0), shares: st.toggles.shares, silver: st.totals.produced.silver }; });

const FANTASY = ['wanderer', 'delver', 'deepking'].includes(preset);
if (!link) { await shot('title'); await p.click(`[data-act="new"][data-scenario="${FANTASY ? 'kingdom' : 'massa'}"]`); }
await p.click(`[data-preset="${preset}"]`);
await shot('setup');
await p.click('[data-act="start"]');
await p.waitForSelector('#mine:not([hidden])', { timeout: 60000 });
await p.waitForTimeout(1500);
if (await p.$('.veil')) { await shot('welcome'); await p.click('.veil .sheet-foot button.primary'); }
await shot('mine');

// 1. Prospect: survey the hillside, then assay the outcrop from its card.
await tool('prospect');
await shot('prospect-panel');
await p.click('.veil .option:first-of-type button.primary');
await p.waitForTimeout(300);
// The outcrop to start on: a known ore cell at the surface that the screen shows (else the peak's).
const cands = await p.evaluate(() => { const a = window.__argentiera; const st = a.st; const E = a.E; const out = []; for (let x = 2; x < st.g.nx - 2; x++) { const z = E.topAt(st, x) - 1; const c = x + st.g.nx * z; if (st.known[c] && E.cell(st, x, z).ore && !st.open[c]) out.push([x, z]); } let pk = 0; for (let x = 0; x < st.g.nx; x++) if (E.topAt(st, x) > E.topAt(st, pk)) pk = x; out.push([pk, E.topAt(st, pk) - 1]); return out; });
let outcrop = cands[cands.length - 1];
for (const c of cands) if (await seen(c[0], c[1] - 1)) { outcrop = c; break; }
await tapCell(...outcrop);
for (let k = 0; k < 3 && !await p.waitForSelector('#cellcard:not([hidden])', { timeout: 3000 }).catch(() => null); k++) await tapCell(outcrop[0], outcrop[1] - 1 - k);
await p.waitForSelector('#cellcard:not([hidden])', { timeout: 5000 });
await shot('cell-card');
const assay = await p.$('#cellcard .card-acts button');
if (assay) { await assay.click(); await p.waitForTimeout(250); }
await shot('assayed');
await p.click('#cellcard .close');
// 2. Plan a shaft on the outcrop with the Dig tool: two taps.
await tool('dig');
await shot('dig-panel');
await p.click('.kind[data-kind="shaft"]');
await tapCell(outcrop[0], outcrop[1]);
let depth = 9; for (const d of [9, 7, 11, 5, 13]) if (await seen(outcrop[0], outcrop[1] - d)) { depth = d; break; }
await tapCell(outcrop[0], outcrop[1] - depth);
// A tap that did not land (software WebGL can be slow to answer) is tapped again, as a person would.
for (let k = 0; k < 3 && !await p.waitForSelector('.veil .sheet-foot button.primary', { timeout: 3000 }).catch(() => null); k++) await tapCell(outcrop[0], outcrop[1] - depth - k);
if (!await p.waitForSelector('.veil .sheet-foot button.primary', { timeout: 3000 }).catch(() => null)) {
  const why = await p.evaluate(() => [document.getElementById('toast').textContent, document.getElementById('hint').textContent, JSON.stringify(window.__argentiera.pick)]);
  await shot('plan-failed');
  throw new Error(`no plan sheet after two taps: ${why.join(' | ')}`);
}
await shot('plan-sheet');
await p.click('.veil .sheet-foot button.primary');
// 3. The months: Next month, three times.
for (let k = 0; k < 3; k++) { await p.click('#btn-month'); await p.waitForTimeout(200); if (await p.$('.veil')) { if (k === 0) await shot('news'); await closeVeils('news'); } }
await tool('focus');
await shot('shaft-dug');
// 4. A windlass from the collar's card, then the works and the market.
const collar = await p.evaluate(() => { const a = window.__argentiera; const st = a.st; const c = a.E.portals(st).find((q) => ['shaft', 'air'].includes(a.E.KIND_OF[st.kind[q]])); return c === undefined ? null : a.E.xzOf(st, c); });
if (collar) {
  await tapCell(...collar);
  const wl = await p.$('#cellcard .card-acts button.ghost');
  if (wl) { await wl.click(); await p.waitForTimeout(250); }
  await shot('windlass');
  await p.click('#cellcard .close').catch(() => {});
}
await tool('works');
await shot('works-panel');
await p.click('.veil .option button.primary').catch(() => {});   // the first work there: the house or sorting
await closeVeils('works');
await tool('people');
await shot('people-panel');
await closeVeils('people');

// 5. Run on to the end, the bot choosing, the page showing; screenshots of what happens.
await p.evaluate(async () => { const { makeBot } = await import('./js/bot.js'); const a = window.__argentiera; a.bot = makeBot(a.E, a.st); a.bot.S.phase = 1; a.bot.S.x0 = 0; });
const done = new Set();
const BATCH = Number(process.env.BATCH || 5);
for (let guard = 0; guard < 420; guard++) {
  const s = await state();
  if (s.ended) break;
  // The bot's orders for a few months (software WebGL is slow: the page is redrawn once a batch),
  // then the month button, as a person presses it, which shows the news of the batch.
  await p.evaluate((k) => { const a = window.__argentiera; for (let j = 0; j < k && !a.st.ended; j++) { a.bot.turn(); a.E.act(a.st, { t: 'month' }); } if (!a.st.ended) a.bot.turn(); }, BATCH);
  if (await p.$('.veil')) await closeVeils(`month ${s.month}`);
  if ((await state()).ended) { await p.evaluate(() => window.__argentiera.refresh()); break; }
  await p.click('#btn-month');
  await p.waitForTimeout(phone ? 40 : 25);
  if (await p.$('.veil')) {
    const title = await p.$eval('.veil .sheet-head h2', (e) => e.textContent).catch(() => '');
    const grave = await p.$('.veil .news-line.grave');
    if (grave && !done.has('grave')) { done.add('grave'); await shot('news-grave'); }
    else if (!done.has('news2') && s.month > 6) { done.add('news2'); await shot('news-later'); }
    await closeVeils(title);
  }
  const t = await state();
  if (t.flooded >= 2 && !done.has('flood')) { done.add('flood'); await tool('focus'); await shot('flooded'); }
  if (t.pumps >= 1 && t.flooded < 2 && !done.has('pumps') && t.month > 10) { done.add('pumps'); await tool('focus'); await shot('water-pumps'); }
  if (t.timber && !done.has('timber') && t.month > 18) { done.add('timber'); await tool('focus'); await shot('timbering'); }
  if (t.month >= 60 && !done.has('y5')) { done.add('y5'); await tool('home'); await shot('year-5'); await tool('book'); await shot('book'); await closeVeils('book'); await tool('machines'); await shot('machines'); await closeVeils('machines'); }
  if (t.shares && t.month >= 36 && !done.has('shares')) { done.add('shares'); await tool('shares'); await shot('shares'); await closeVeils('shares'); }
  if (t.month >= 24 && !done.has('market')) { done.add('market'); await tool('works'); await shot('market'); await closeVeils('market'); }
}
// The codex, with a woodcut.
if (await p.$('#mine:not([hidden])')) { await tool('codex'); await shot('codex'); const card = await p.$('.codex-card'); if (card) { await card.click(); await shot('codex-woodcut'); } await closeVeils('codex'); }
await p.waitForSelector('#report:not([hidden])', { timeout: 30000 }).catch(() => errors.push('no end report'));
await p.waitForTimeout(500);
await shot('report');
await p.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-report-full.png`, fullPage: true });
const res = await state();
console.log(`${preset} ${tag} ${lang}: ${res.ended?.why} at month ${res.ended?.month}, silver ${res.silver}; ${n} screenshots in ${out}`);
for (const b of blocked) console.log(`BLOCKED ${b}`);
for (const e of errors) console.log(`ERROR ${e}`);
await browser.close();
process.exit(errors.length || blocked.size ? 1 : 0);
