// Export to Foundry: the mine's section as a scene description (js/foundry.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';
import { playOut } from '../js/bot.js';
import { toFoundryScene, SKY_ROWS } from '../js/foundry.js';
import { sceneCode, readSceneCode } from '../js/ofm-scene.js';

const E = await engine();
const st = playOut(E, E.newMine({ scenario: 'massa', seed: 'foundry', preset: 'master' }));
const d = toFoundryScene(E, st, { title: 'Test pit' });

test('the section as a scene: 2-metre squares, side-on, the whole width of the hill', () => {
  assert.equal(d.format, 'ofm-scene/1');
  assert.equal(d.source, 'argentiera');
  assert.equal(d.view, 'section');
  assert.deepEqual(d.grid, { type: 'square', distance: E.M.game.voxel, units: 'm' });
  assert.equal(d.size[0], st.g.nx);
  let high = 0;
  for (let x = 0; x < st.g.nx; x++) high = Math.max(high, E.topAt(st, x));
  assert.equal(d.frame.zMax, Math.min(st.g.nz + SKY_ROWS, high + SKY_ROWS));
});

test('every working is walled off from the rock, and nothing walls a working inside', () => {
  const { nx } = st.g;
  const Y = (z) => d.frame.zMax - 1 - z;
  const wallAt = (x1, y1, x2, y2) => d.walls.some((w) => {
    const [a, b, c, e] = w.c;
    if (x1 === x2) return a === x1 && c === x1 && Math.min(b, e) <= Math.min(y1, y2) && Math.max(b, e) >= Math.max(y1, y2);
    return b === y1 && e === y1 && Math.min(a, c) <= Math.min(x1, x2) && Math.max(a, c) >= Math.max(x1, x2);
  });
  const open = (x, z) => x >= 0 && x < nx && z >= 0 && (z >= E.topAt(st, x) || (st.open[x + nx * z] && !st.rubble[x + nx * z]));
  let checked = 0;
  for (let i = 0; i < st.open.length; i++) {
    if (!st.open[i] || st.rubble[i]) continue;
    const x = i % nx; const z = Math.floor(i / nx);
    if (z < d.frame.zMin) continue;
    if (x + 1 < nx) assert.equal(wallAt(x + 1, Y(z), x + 1, Y(z) + 1), !open(x + 1, z), `east of ${x},${z}`);
    assert.equal(wallAt(x, Y(z), x + 1, Y(z)), !open(x, z + 1), `above ${x},${z}`);
    checked++;
  }
  assert.ok(checked > 20, `${checked} working cells checked`);
});

test('lights at the machines and the openings, machines named in notes', () => {
  assert.ok(d.lights.some((l) => l.kind === 'torch'), 'a torch at an adit mouth or a shaft collar');
  if (st.machines.length) assert.ok(d.lights.some((l) => l.kind === 'lantern'));
  for (const l of d.lights) assert.ok(l.x >= 0 && l.x <= d.size[0] && l.y >= 0 && l.y <= d.size[1]);
  assert.ok(d.floors.some((f) => f.role === 'earth'), 'the workings');
  assert.ok(d.floors.some((f) => /^#[0-9a-f]{6}$/.test(f.color)), 'rock in its colours');
});

test('the share code goes there and back', async () => {
  const back = await readSceneCode(await sceneCode(d));
  assert.deepEqual(back, JSON.parse(JSON.stringify(d)));
});
