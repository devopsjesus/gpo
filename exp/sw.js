// Keeps a published copy of the game, so that it plays with no signal.
// tools/publish.py fills in what this copy is made of.
const BUILD = '36ba25af9c46';
const FILES = ["index.html", "artkit.js?v=fb02537b", "assets/app.webmanifest?v=49fad072", "assets/apple-touch-icon.png?v=ac504b69", "assets/art-evening.js?v=92a92695", "assets/art-morning.js?v=29df7a3b", "assets/art-noon.js?v=4efefdb4", "assets/art.js?v=a90ae16d", "assets/fallen.js?v=ad362426", "assets/favicon-32.png?v=ef6764d6", "assets/hoist.js?v=8316c3ba", "assets/splash.js?v=aa48b5f4", "assets/voices.js?v=fc77929e", "baker.js?v=6f8ecc48", "builder.js?v=4a063d6a", "campaign.js?v=141a4e69", "casualties.js?v=c71629fe", "daylight.js?v=f0b4feb8", "figures.js?v=abef4535", "fog.js?v=57be8d53", "ground.js?v=35023112", "intro.js?v=8d6c8aff", "kinds.js?v=a92f1d90", "kitemodels.js?v=70b31d13", "ladder.js?v=40eb21f3", "lesson.js?v=5d618c54", "levels.js?v=98e52030", "logo.js?v=4140b158", "main.js?v=194de11b", "maps.js?v=35fb17af", "mission1.js?v=d6081259", "missions.js?v=12c76d66", "models.js?v=15dcd049", "notebook.js?v=99b507cc", "occlusion.js?v=f9a65dc5", "offline.js?v=c1f0dad2", "palette.js?v=08f9b015", "perf.js?v=7e2a9fda", "sim.js?v=bc8ac310", "soldiers.js?v=6e0b5141", "sounds.js?v=bd52deb2", "stats.js?v=2280f4b6", "story.js?v=71164af9", "tutorial.js?v=a9ade10e", "vehiclemodels.js?v=c953168e", "vehicles.js?v=18adb4a1", "vendor/three.min.js?v=170c6789", "view.js?v=c4606988", "yard.js?v=460851b6", "yardart.js?v=30e1a153", "yardbits.js?v=7b35dc4f", "yardmodels.js?v=eea70896", "assets/icon-192.png", "assets/icon-512.png", "assets/icon-maskable-512.png"];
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
