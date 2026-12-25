// The game without a network.
//
// Everything it is made of is fetched once and kept. The network is always
// asked first, so a new version is played as soon as there is one; the kept
// copy is what answers when the network does not. The gallery, the seeds and
// the saved game are not here: they never leave the browser (src/store.js).

const CACHE = 'flower.offline.v1';

// written by tools/offline.js
const FILES = [
  'assets/looks/3d.jpg',
  'assets/looks/ascii.jpg',
  'assets/looks/aura.jpg',
  'assets/looks/clay.jpg',
  'assets/looks/collage.jpg',
  'assets/looks/crochet.jpg',
  'assets/looks/iron.jpg',
  'assets/looks/oil.jpg',
  'assets/looks/pencil.jpg',
  'assets/looks/pixel.jpg',
  'assets/looks/print.jpg',
  'assets/looks/riso.jpg',
  'index.html',
  'src/bloom.js',
  'src/clay/clay.js',
  'src/collage/collage.js',
  'src/collage/paperflower.js',
  'src/engine.js',
  'src/environment.js',
  'src/flat/crafted.js',
  'src/flat/ink.js',
  'src/flat/moving2d.js',
  'src/flat/paint.js',
  'src/flat/palette.js',
  'src/flat/plant2d.js',
  'src/flat/renderer2d.js',
  'src/flat/shapes.js',
  'src/flat/swatch.js',
  'src/flat/world2d.js',
  'src/gl/glutil.js',
  'src/gl/meshes.js',
  'src/gl/renderer3d.js',
  'src/gl/scene.js',
  'src/gl/sketchpass.js',
  'src/gl/still.js',
  'src/gl/toon.js',
  'src/gradient/gradient.js',
  'src/growth.js',
  'src/iron/iron.js',
  'src/journey.js',
  'src/looks.js',
  'src/main.js',
  'src/materials.js',
  'src/names.js',
  'src/oil/oil.js',
  'src/pencil/pencil.js',
  'src/pixel/pixel.js',
  'src/prompts.js',
  'src/riso/press.js',
  'src/rng.js',
  'src/store.js',
  'src/ui.js',
  'src/values.js',
  'src/vitality.js',
  'src/yarn/fabric.js',
  'styles.css',
  'switch.js',
  'v4/index.html',
  'versions/v1/src/bloom.js',
  'versions/v1/src/environment.js',
  'versions/v1/src/gl/glutil.js',
  'versions/v1/src/gl/meshes.js',
  'versions/v1/src/gl/renderer3d.js',
  'versions/v1/src/gl/scene.js',
  'versions/v1/src/materials.js',
  'versions/v1/src/rng.js',
];

const urls = new Set(FILES.map((f) => new URL(f, self.registration.scope).href));
const plain = (url) => {
  const u = new URL(url);
  u.search = u.hash = '';
  if (u.pathname.endsWith('/')) u.pathname += 'index.html';
  return u.href;
};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...urls])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const key = plain(e.request.url);
  if (e.request.method !== 'GET' || !urls.has(key)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) e.waitUntil(cache.put(key, fresh.clone()));
      return fresh;
    } catch (err) {
      const kept = await cache.match(key);
      if (kept) return kept;
      throw err;
    }
  })());
});
