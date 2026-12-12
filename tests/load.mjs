// Shared by the tests: the game on its vendored engine.
import { fileURLToPath } from 'node:url';
import { mineEngineFromDir } from '../vendor/openstrata/src/node.js';
export const root = fileURLToPath(new URL('..', import.meta.url));
export const engine = () => mineEngineFromDir(`${root}game`);
/** A Storage-like object in memory (for the save slots), which can be told to refuse writes. */
export function memoryStorage(limit = Infinity) {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { const size = [...m.entries()].reduce((s, [a, b]) => s + (a === k ? 0 : b.length), 0) + String(v).length; if (size > limit) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
  };
}
