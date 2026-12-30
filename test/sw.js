// Keeps a published copy of the game, so that it plays with no signal.
// tools/publish.py fills in what this copy is made of.
const BUILD = '04d61011a14d';
const FILES = ["index.html", "assets/app.webmanifest?v=920399e3", "assets/apple-touch-icon.png?v=ac504b69", "assets/art-evening.js?v=92a92695", "assets/art-morning.js?v=29df7a3b", "assets/art-noon.js?v=4efefdb4", "assets/art.js?v=a90ae16d", "assets/fallen.js?v=ad362426", "assets/favicon-32.png?v=ef6764d6", "assets/splash.js?v=aa48b5f4", "baker.js?v=77dd2201", "builder.js?v=4a063d6a", "casualties.js?v=0e5a4a58", "daylight.js?v=7fee0139", "figures.js?v=abef4535", "ground.js?v=470bd337", "intro.js?v=ab56a340", "kinds.js?v=a92f1d90", "logo.js?v=4140b158", "main.js?v=a1bafce5", "maps.js?v=112334a7", "missions.js?v=f254ebbf", "models.js?v=15dcd049", "offline.js?v=c1f0dad2", "palette.js?v=b168a90e", "perf.js?v=f1670522", "sim.js?v=2467f2e3", "soldiers.js?v=191b2a23", "sounds.js?v=85bbb3da", "stats.js?v=ab0a75f0", "vehiclemodels.js?v=c953168e", "vehicles.js?v=1e7fa03c", "vendor/three.min.js?v=170c6789", "view.js?v=768d22bb", "yard.js?v=460851b6", "yardmodels.js?v=eea70896", "assets/icon-192.png", "assets/icon-512.png", "assets/icon-maskable-512.png"];
// Each copy (the default one, test/) keeps its own, apart from the others.
const SCOPE = new URL('./', self.location).pathname;
const OWN = `gpo ${SCOPE} `, CACHE = OWN + BUILD;

self.addEventListener('install', (event) => {
  // The page has no version in its address, so it is fetched past the browser's
  // own cache, which may hold an older one.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(
    FILES.map((name) => new Request(name, name === 'index.html' ? { cache: 'reload' } : {})))));
});

// This runs once no page is left using an older build.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(
    names.filter((name) => name.startsWith(OWN) && name !== CACHE).map((name) => caches.delete(name)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event, url = new URL(request.url);
  // Parts of the movie are asked for by range, which is left to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    // The newest page when there is a signal, the kept one when there is not.
    if (url.pathname === SCOPE || url.pathname === `${SCOPE}index.html`) {
      event.respondWith(fetch(request).catch(() => caches.match('index.html', { cacheName: CACHE })));
    }
    return;
  }
  // Every other address carries its file's version, so what is kept is right.
  event.respondWith(caches.match(request, { cacheName: CACHE }).then((kept) => kept || fetch(request)));
});
