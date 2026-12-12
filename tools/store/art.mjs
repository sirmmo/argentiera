// Store art: the cover, the itch.io cover and header image, and screenshots, made with Playwright against a
// local server of the game (python3 -m http.server 8000), in the Playwright image:
//   URL=http://127.0.0.1:8000/ OUT=store node tools/store/art.mjs
// A venture is played by the bot (js/bot.js) in the page for some years, then shot. (After
// ArchaeoDig's tools/store/art.mjs.)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(`${process.env.NODE_PATH || process.cwd()}/`);
const { chromium } = require('playwright');
const base = process.env.URL || 'http://127.0.0.1:8000/';
const out = process.env.OUT || 'store';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open(width, height, o = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: o.scale || 1, locale: o.lang || 'en', hasTouch: !!o.phone, isMobile: !!o.phone });
  const p = await ctx.newPage();
  await p.goto(base);
  await p.evaluate((l) => { localStorage.clear(); localStorage.setItem('argentiera.lang', JSON.stringify(l)); }, o.lang || 'en');
  await p.goto(base);
  await p.waitForSelector('[data-act="new"]:visible', { timeout: 60000 });
  return p;
}
/** A mine played by the bot for `months`, shown. */
async function mine(p, preset, seed, months) {
  await p.click(`[data-act="new"][data-scenario="${['wanderer', 'delver', 'deepking'].includes(preset) ? 'kingdom' : 'massa'}"]`);
  await p.fill('#seed', seed);
  await p.click(`[data-preset="${preset}"]`);
  await p.click('[data-act="start"]');
  await p.waitForSelector('#mine:not([hidden])');
  await p.waitForTimeout(1200);
  for (let k = 0; k < 4 && await p.$('.veil'); k++) await p.click('.veil:last-child .sheet-head .close');
  await p.evaluate(async (n) => {
    const { makeBot } = await import('./js/bot.js');
    const a = window.__argentiera; const bot = makeBot(a.E, a.st, { stubborn: true });
    for (let k = 0; k < n && !a.st.ended; k++) { bot.turn(); a.E.act(a.st, { t: 'month' }); }
    a.seen = a.st.log.length; a.refresh();
    for (const v of [...document.querySelectorAll('.veil')]) v.remove();
  }, months);
  await p.waitForTimeout(800);
}
const tool = async (p, id) => { await p.click(`[data-tool="${id}"]`); await p.waitForTimeout(500); };
const close = async (p) => { for (let k = 0; k < 4 && await p.$('.veil'); k++) await p.click('.veil:last-child .sheet-head .close'); };
const titleOver = (p, sub) => p.evaluate((sub) => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:0;right:0;top:0;padding:4vh 4vw;background:linear-gradient(#1d1712f2,#1d171200);z-index:50;pointer-events:none';
  d.innerHTML = `<div style="font-family:Newsreader,serif;font-weight:700;font-size:min(10vh,9vw);color:#c9ced4;text-shadow:0 3px 0 #000">Argentiera</div><div style="font-family:Newsreader,serif;font-style:italic;font-size:min(3.6vh,3.2vw);color:#f3ead6">${sub}</div>`;
  document.body.append(d);
  for (const s of ['#side', '#topbar', '.dock', '#guide-chip', '#labels', '#cellcard', '#hint', '#toast']) document.querySelectorAll(s).forEach((e) => { e.style.visibility = 'hidden'; });
}, sub);

// Screenshots at 1920 x 1080.
{
  const p = await open(1920, 1080);
  await p.screenshot({ path: `${out}/screenshot-1-title.png` });
  await mine(p, 'master', 'store-1', 30);
  await tool(p, 'home');
  await p.screenshot({ path: `${out}/screenshot-2-hill.png` });
  await tool(p, 'focus');
  await p.screenshot({ path: `${out}/screenshot-3-workings.png` });
  await tool(p, 'works'); await p.screenshot({ path: `${out}/screenshot-4-market.png` }); await close(p);
  await tool(p, 'shares'); await p.screenshot({ path: `${out}/screenshot-5-shares.png` }); await close(p);
  await tool(p, 'codex'); await p.click('[data-codex="ragchain_horse"]'); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/screenshot-6-codex.png` }); await close(p);
  // The cover: the workings under the title.
  await tool(p, 'focus');
  await titleOver(p, 'A silver mine of 1310, under the mining code of Massa');
  await p.screenshot({ path: `${out}/cover.png` });
  await p.close();
}
{
  const p = await open(1920, 1080);
  await mine(p, 'delver', 'store-deep', 30);
  await tool(p, 'focus');
  await p.screenshot({ path: `${out}/screenshot-7-deep-halls.png` });
  await p.close();
}
{
  // Three phone screens side by side.
  const shots = [];
  for (const [preset, seed, months, t] of [['master', 'store-1', 20, 'focus'], ['master', 'store-2', 8, 'dig'], ['apprentice', 'store-3', 14, 'home']]) {
    const p = await open(390, 844, { phone: true, scale: 2, lang: 'it' });
    await mine(p, preset, seed, months);
    if (t === 'dig') { await tool(p, 'dig'); } else await tool(p, t);
    shots.push((await p.screenshot()).toString('base64'));
    await p.close();
  }
  const p = await open(1920, 1080);
  await p.setContent(`<body style="margin:0;background:#231c17;display:flex;gap:40px;justify-content:center;align-items:center;height:1080px">${shots.map((b) => `<img src="data:image/png;base64,${b}" style="height:1000px;border-radius:24px;box-shadow:0 10px 40px #000">`).join('')}</body>`);
  await p.screenshot({ path: `${out}/screenshot-8-phone.png` });
  await p.close();
}
{
  for (const [w, h, name] of [[630, 500, 'itch-cover.png'], [1920, 600, 'itch-header.png'], [960, 300, 'itch-header-960.png']]) {
    const p = await open(w, h);
    await mine(p, 'master', 'store-1', 30);
    await tool(p, 'focus');
    await titleOver(p, w < 700 ? 'A silver mine of 1310' : 'A silver mine of 1310, under the mining code of Massa');
    await p.screenshot({ path: `${out}/${name}` });
    await p.close();
  }
}
await browser.close();
console.log('store art in', out);
