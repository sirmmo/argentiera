// Service worker: makes Argentiera installable and playable offline. (After ArchaeoDig's.)
//
// The page, its code, the engine, the game folder, the block textures, the codex's woodcuts, the
// fantasy models, the fonts and the icons are kept when the worker installs, and fetched from the
// network first afterwards, so a new deploy shows up on the next load (and the copy is used when
// offline); images, models and fonts are served from the cache. Only caches whose names start with
// this game's prefix are ever deleted. Other sites and non-GET requests are never touched. The Pages
// workflow stamps __BUILD__ with the commit; the Wavedash and itch.io builds have no service worker.

const BUILD = '__BUILD__';            // replaced with the commit id when deploying
const PREFIX = 'argentiera-';
const CACHE = `${PREFIX}${BUILD}`;
const ENGINE = ['air.js', 'browser.js', 'colour.js', 'coop.js', 'dating.js', 'draw.js', 'engine.js', 'export.js', 'fieldwork.js', 'fingerprint.js', 'fluids.js', 'formation.js', 'game.js', 'geophysics.js', 'glassbox.js', 'heat.js', 'i18n.js', 'index.js', 'machines.js', 'matrix.js', 'mine.js', 'minegame.js', 'mining.js', 'missions.js', 'models.js', 'osm.js', 'params.js', 'realtime.js', 'record.js', 'render.js', 'report.js', 'rng.js', 'rock.js', 'score.js', 'script.js', 'support.js', 'toml.js', 'workings.js'].map((f) => `vendor/openstrata/src/${f}`);
const GAME = ['i18n/de.toml', 'i18n/en.toml', 'i18n/it.toml', 'mine.toml', 'params.toml', 'scenarios/kingdom.toml', 'scenarios/massa.toml'].map((f) => `game/${f}`);
const CODEX = ['book2-divining-rod-prospecting.jpg', 'book5-fire-setting.jpg', 'book5-timbering-shaft.jpg', 'book5-timbering-tunnel-with-drains.jpg', 'book5-vertical-shafts-and-tunnel.jpg', 'book6-horse-whim.jpg', 'book6-rag-and-chain-pump-hand-cranked.jpg', 'book6-rag-and-chain-pump-horse-driven.jpg', 'book6-suction-pumps-three-stage-water-wheel.jpg', 'book6-ventilation-bellows.jpg', 'book6-ventilation-fan.jpg', 'book6-windlass.jpg', 'book7-assay-balances.jpg', 'book7-assay-furnace.jpg', 'book8-ore-sorting-table.jpg', 'book8-ore-washing-buddles.jpg', 'book9-smelting-blast-furnaces.jpg'].map((f) => `codex/${f}`);
const ACHIEVEMENTS = ['agricola.png', 'codex.png', 'deep.png', 'dowser.png', 'drain.png', 'first-ore.png', 'first-silver.png', 'from-delve.png', 'from-realm.png', 'knockers.png', 'partner.png', 'safe.png', 'to-1335.png'].map((a) => `icons/achievements/${a}`);
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'achievements.json',
  'js/achievements.js', 'js/codex.js', 'js/gauges.js', 'js/install.js', 'js/links.js', 'js/main.js', 'js/view.js', 'js/wavedash.js', 'js/foundry.js', 'js/ofm-scene.js',
  'textures/atlas.png', 'fonts/newsreader.woff2', 'fonts/newsreader-italic.woff2',
  'fonts/barlow-condensed-500.woff2', 'fonts/barlow-condensed-600.woff2', 'fonts/barlow-condensed-700.woff2',
  'vendor/three/three.module.min.js', 'vendor/jsm/loaders/GLTFLoader.js', 'vendor/jsm/utils/BufferGeometryUtils.js',
  'vendor/openachievements/openachievements.js', 'vendor/openachievements/openachievements.wasm',
  'models/crystal/detail-crystal.glb', 'models/crystal/Textures/colormap.png', 'models/graveyard/character-ghost.glb', 'models/graveyard/Textures/colormap.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  ...ENGINE, ...GAME, ...CODEX, ...ACHIEVEMENTS,
];
const STATIC = /\.(png|jpg|glb|woff2?|wasm)$/;
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

const inScope = (url) => {
  const scope = new URL(self.registration.scope);
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !inScope(url)) return;
  event.respondWith(STATIC.test(url.pathname) ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  return hit || refresh(req);
}

async function networkFirst(req) {
  try {
    return await refresh(req);
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    throw err;
  }
}

async function refresh(req) {
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}
