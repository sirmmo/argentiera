// OpenDorf (https://ingmmo.com/opendorf/) and OpenDelve (https://ingmmo.com/opendelve/), sibling
// games on the same origin, send their players here to work a mine of their own world:
//
//   ?from=opendorf&seed=<realm>-<q>-<r>&name=<name>&realm=<realm seed>&realmName=<name>&mountains=<0-6>&peaks=<0-6>&back=<url>
//   ?from=opendelve&seed=<dungeon>-<x>-<y>&name=<name>&depth=<n>&back=<url>
//
// OpenDorf's mine building gives a mountain seeded by the realm and the tile, its size and
// hardness from the mountains and snowy peaks around it; OpenDelve's mine room gives a deeper
// shift in the fantasy mode (the Hollow Mountain), deeper the deeper the room. This
// module is the rules of both, with no page in it, so the tests run it in Node: reading the link
// (what is accepted, what is ignored), the mine it opens, and the save slots. Copied in its shape
// from ArchaeoDig's js/opendorf.js: the player's own mine (`argentiera.save`) is never written by a
// link, and each linked mine has a slot of its own.

export const SOURCES = Object.freeze(['opendorf', 'opendelve']);
export const TEXT_MAX = 60;
export const SEED_MAX = 120;
const URL_MAX = 2000;

/** A line of plain text from a link: no control characters, spaces collapsed, at most `n` characters. */
export function cleanText(s, n = TEXT_MAX) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
}

/** The way back: an http(s) URL (normalised), or '' for anything else. */
export function safeBack(s) {
  if (typeof s !== 'string' || !s || s.length > URL_MAX) return '';
  try {
    const u = new URL(s);
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return '';
    return u.href;
  } catch { return ''; }
}

/** A whole number from a link, within [a, b] (else the default). */
const intIn = (v, a, b, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, Math.round(n))) : d; };

/**
 * The link, read: null when it is not one (no known `from`, or no seed), else { from, seed, name,
 * back, realm, realmName, mountains, peaks, depth }. Names are plain text, cut; numbers clamped;
 * `back` only an http(s) URL. The seed is kept whole (it may hold dashes, even two in a row).
 */
export function parseLink(search) {
  const q = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  const from = q.get('from');
  if (!SOURCES.includes(from)) return null;
  const seed = cleanText(q.get('seed'), SEED_MAX);
  if (!seed) return null;
  const link = { from, seed, name: cleanText(q.get('name')), back: safeBack(q.get('back')), realm: '', realmName: '', mountains: 0, peaks: 0, depth: 0 };
  if (from === 'opendorf') {
    link.realm = cleanText(q.get('realm'), SEED_MAX); link.realmName = cleanText(q.get('realmName'));
    link.mountains = intIn(q.get('mountains'), 0, 6); link.peaks = intIn(q.get('peaks'), 0, 6);
  } else {
    link.depth = intIn(q.get('depth'), 0, 30);
  }
  return link;
}

/** FNV-1a over a string, as 8 hex digits. */
export function hash(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/**
 * What a link opens: the engine's newMine options. The seed is prefixed by where it came from, so
 * a realm's mine and a dungeon's never share a mountain. OpenDorf opens the historical mode (Massa);
 * OpenDelve the fantasy mode (the Hollow Mountain).
 */
export function mineOptions(link, preset) {
  const fantasy = link.from === 'opendelve';
  const opts = link.from === 'opendorf' ? { mountains: link.mountains, peaks: link.peaks } : { depth: link.depth };
  return { scenario: fantasy ? 'kingdom' : 'massa', seed: `${link.from}:${link.seed}`, preset: preset || (fantasy ? 'delver' : 'master'), toggles: {}, opts, meta: metaOf(link) };
}

/** The mine's metadata (kept in the save): where it came from, its name, the way back. */
export function metaOf(link) {
  return { from: link.from, id: `${link.from}-${hash(link.seed)}`, seed: link.seed, name: link.name || (link.from === 'opendorf' ? 'Mine' : 'Deep mine'), realm: link.realm, realmName: link.realmName, back: link.back, mountains: link.mountains, peaks: link.peaks, depth: link.depth };
}

// ---------------------------------------------------------------------------------------------
// Save slots. The player's own mine is `argentiera.save`, which nothing here writes. Each source
// has an index, `<source>.mines`: { v: 1, mines: { <link seed>: { seed, name, back, realm,
// realmName, updated } } }, and each mine's save under `<source>.mine.<hash of the seed>`. At
// most MINE_SLOTS mines a source, the oldest dropped.

export const OWN_SAVE_KEY = 'argentiera.save';
export const MINE_SLOTS = 6;
export const indexKey = (from) => `${from}.mines`;
export const dataKey = (from, seed) => `${from}.mine.${hash(seed)}`;
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const newest = (a, b) => String(b[1]?.updated || '').localeCompare(String(a[1]?.updated || ''));

export function readIndex(storage, from) {
  try { const d = JSON.parse(storage?.getItem(indexKey(from)) || 'null'); if (d && d.v === 1 && isObj(d.mines)) return d; } catch { /* start afresh */ }
  return { v: 1, mines: {} };
}

/** Every linked mine kept, newest first: [{ from, seed, name, back, realm, realmName, updated }]. */
export function listMines(storage = globalThis.localStorage) {
  const out = [];
  for (const from of SOURCES) for (const [seed, d] of Object.entries(readIndex(storage, from).mines)) if (isObj(d)) out.push({ from, seed, ...d, back: safeBack(d.back) });
  return out.sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
}

/** A linked mine's save, or null. */
export function loadMineSave(storage, from, seed) {
  try { return JSON.parse(storage?.getItem(dataKey(from, seed)) || 'null'); } catch { return null; }
}

function forget(storage, from, index, seed) {
  try { storage.removeItem(dataKey(from, seed)); } catch { /* nothing */ }
  return { v: 1, mines: Object.fromEntries(Object.entries(index.mines).filter(([k]) => k !== seed)) };
}

/**
 * Keeps a linked mine's save (E.save(st), its meta from the link) in its own slot, never the
 * player's: the index updated, the oldest beyond MINE_SLOTS dropped. When the browser refuses (its
 * storage is full), the oldest other mine of that source is dropped and it tries once more.
 * Returns { ok, dropped: [seeds] } or { ok: false, error }.
 */
export function saveMine(storage, save, now = new Date().toISOString(), slots = MINE_SLOTS) {
  const m = save?.meta;
  if (!save || !m || !SOURCES.includes(m.from) || !m.seed) return { ok: false, error: 'not-linked' };
  const from = m.from; const seed = m.seed;
  let index = readIndex(storage, from);
  const entry = { seed, name: m.name || '', back: m.back || '', realm: m.realm || '', realmName: m.realmName || '', updated: now };
  const dropped = [];
  const others = () => Object.entries(index.mines).filter(([k]) => k !== seed).sort(newest);
  while (others().length > slots - 1) { const [k] = others().pop(); index = forget(storage, from, index, k); dropped.push(k); }
  const text = JSON.stringify(save);
  for (let attempt = 0; ; attempt++) {
    try {
      storage.setItem(dataKey(from, seed), text);
      index = { v: 1, mines: Object.fromEntries([[seed, entry], ...others()]) };
      storage.setItem(indexKey(from), JSON.stringify(index));
      return { ok: true, dropped };
    } catch {
      const rest = others();
      if (attempt >= 1 || !rest.length) return { ok: false, error: 'quota' };
      const [k] = rest.pop();
      index = forget(storage, from, index, k);
      try { storage.setItem(indexKey(from), JSON.stringify(index)); } catch { /* the next write says */ }
      dropped.push(k);
    }
  }
}

/** Removes a linked mine's slot (an unreadable save). */
export function dropMine(storage, from, seed) {
  const index = forget(storage, from, readIndex(storage, from), seed);
  try { storage.setItem(indexKey(from), JSON.stringify(index)); } catch { /* nothing */ }
}

/** Whether a save is this link's mine. */
export const sameMine = (save, link) => !!(save && link && save.meta?.from === link.from && save.meta?.seed === link.seed);
