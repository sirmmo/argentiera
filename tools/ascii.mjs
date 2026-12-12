// Prints a mine's section as text (for checking a massif): node tools/ascii.mjs [seed] [fantasy] [engine dir]
const dir = process.argv[4] || '../vendor/openstrata/src/node.js';
// node tools/ascii.mjs <seed> [kingdom]
const { mineEngineFromDir } = await import(new URL(dir, import.meta.url));
const E = await mineEngineFromDir(new URL('../game/', import.meta.url).pathname);
const kingdom = process.argv[3] === 'kingdom';
const st = E.newMine({ scenario: kingdom ? 'kingdom' : 'massa', seed: process.argv[2] || 'a', preset: kingdom ? 'delver' : 'master' });
const MS = st.massif;
const ch = { soil: '.', flysch: '-', cavernoso: 'o', limestone: '=', phyllite: '~', porphyry: 'P', quartz: 'q', skarn: 'k', rubble: 'r', hallstone: 'H', deeprock: 'd', loam: '.', greystone: '-', blackslate: '~', moonlime: 'o', livingrock: 'L', emberstone: 'E', impactite: 'i' };
const oc = { galena: 'G', cerussite: 'C', mixed: 'M', chalcopyrite: 'K', malachite: 'm', crystal: '*', moonsilver: 'S', adamant: 'A', starmetal: '$', bloodgold: 'B' };
for (let z = MS.nz - 1; z >= 0; z--) {
  let s = '';
  for (let x = 0; x < MS.nx; x++) {
    const c = E.cell(st, x, z);
    const old = st.oldOpen[x + st.g.nx * z];
    s += old ? 'O' : !c.rock ? ' ' : c.ore ? oc[c.ore] : (z < E.tableAt(st, x) && z === Math.floor(E.tableAt(st, x))) ? 'w' : ch[c.rock] || '?';
  }
  console.log(String(z).padStart(2), s);
}
console.log(MS.nx, MS.ny, MS.nz, 'events', MS.events.join(','), 'olds', MS.olds.length, 'veins', MS.veins.map((v) => v.cells));
