// Links from OpenDorf and OpenDelve: what is read from them, the mine they open, and the save
// slots: the player's own mine is never written by a link, and each linked mine has its own slot.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/links.js';
import { engine, memoryStorage } from './load.mjs';

const E = await engine();

test('the OpenDorf link', () => {
  const l = L.parseLink('?from=opendorf&seed=realm1--3-4&name=Mine%20(-3,%204)&realm=realm1&realmName=Realm%20realm1&mountains=4&peaks=2&back=https%3A%2F%2Fingmmo.com%2Fopendorf%2F%3Fseed%3Drealm1');
  assert.equal(l.from, 'opendorf'); assert.equal(l.seed, 'realm1--3-4', 'the seed is kept whole');
  assert.equal(l.mountains, 4); assert.equal(l.peaks, 2); assert.equal(l.realmName, 'Realm realm1');
  assert.equal(l.back, 'https://ingmmo.com/opendorf/?seed=realm1');
  const o = L.mineOptions(l);
  assert.equal(o.seed, 'opendorf:realm1--3-4'); assert.deepEqual(o.opts, { mountains: 4, peaks: 2 }); assert.equal(o.meta.from, 'opendorf');
  assert.equal(o.scenario, 'massa', 'OpenDorf opens the historical mode');
  assert.equal(L.parseLink('?from=opendorf&seed=x&mountains=99&peaks=-3').mountains, 6);
  assert.equal(L.parseLink('?from=opendorf&seed=x&mountains=99&peaks=-3').peaks, 0);
});

test('the OpenDelve link: the fantasy mode, deeper', () => {
  const l = L.parseLink(new URLSearchParams({ from: 'opendelve', seed: 'dun-5-7', name: 'Mine (5, 7)', depth: '9', back: 'https://ingmmo.com/opendelve/?seed=dun' }));
  assert.equal(l.from, 'opendelve'); assert.equal(l.depth, 9);
  const o = L.mineOptions(l);
  assert.equal(o.scenario, 'kingdom'); assert.equal(o.preset, 'delver');
  const st = E.newMine(o);
  assert.equal(st.fantasy, true);
  assert.equal(st.meta.from, 'opendelve');
});

test('what is refused: other sources, no seed, unsafe ways back, control characters', () => {
  assert.equal(L.parseLink('?from=elsewhere&seed=x'), null);
  assert.equal(L.parseLink('?from=opendorf'), null);
  assert.equal(L.parseLink('?from=opendorf&seed=x&back=javascript:alert(1)').back, '');
  assert.equal(L.parseLink('?from=opendorf&seed=x&back=https://u:p@evil.example/').back, '');
  assert.equal(L.parseLink('?from=opendorf&seed=x&name=a%00b%0Ac').name, 'a b c');
  assert.equal(L.parseLink(`?from=opendorf&seed=${'s'.repeat(500)}`).seed.length, L.SEED_MAX);
});

test("save slots: a linked mine never touches the player's own save; each has its slot; the oldest go", () => {
  const store = memoryStorage();
  store.setItem(L.OWN_SAVE_KEY, '{"mine":"own"}');
  const make = (i, from = 'opendorf') => { const l = L.parseLink(`?from=${from}&seed=s${i}&name=M${i}`); return E.save(E.newMine(L.mineOptions(l))); };
  for (let i = 0; i < L.MINE_SLOTS + 2; i++) assert.ok(L.saveMine(store, make(i), `2026-01-0${i + 1}T00:00:00Z`).ok);
  assert.equal(store.getItem(L.OWN_SAVE_KEY), '{"mine":"own"}');
  const list = L.listMines(store);
  assert.equal(list.length, L.MINE_SLOTS);
  assert.ok(!list.some((m) => m.seed === 's0' || m.seed === 's1'), 'the oldest dropped');
  assert.equal(store.getItem(L.dataKey('opendorf', 's0')), null);
  const back = L.loadMineSave(store, 'opendorf', 's7');
  assert.equal(E.fingerprint(E.load(back)), E.fingerprint(E.load(make(7))));
  // OpenDelve's mines are a list of their own.
  L.saveMine(store, make(1, 'opendelve'));
  assert.equal(L.listMines(store).filter((m) => m.from === 'opendelve').length, 1);
  assert.equal(L.saveMine(store, E.save(E.newMine({ seed: 'own' }))).error, 'not-linked', 'an own mine never goes to a slot');
  L.dropMine(store, 'opendorf', 's7');
  assert.equal(L.loadMineSave(store, 'opendorf', 's7'), null);
});

test('a full storage drops another linked mine, never the own one', () => {
  const store = memoryStorage(60000);
  store.setItem(L.OWN_SAVE_KEY, 'x'.repeat(20000));
  const big = (i) => { const s = E.save(E.newMine(L.mineOptions(L.parseLink(`?from=opendorf&seed=q${i}`)))); s.pad = 'y'.repeat(15000); return s; };
  L.saveMine(store, big(1), '2026-01-01'); L.saveMine(store, big(2), '2026-01-02');
  const r = L.saveMine(store, big(3), '2026-01-03');
  assert.ok(r.ok && r.dropped.length >= 1);
  assert.equal(store.getItem(L.OWN_SAVE_KEY).length, 20000);
});
