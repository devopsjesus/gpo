// Keeps a published copy of the game, so that it plays with no signal.
// tools/publish.py fills in what this copy is made of.
const BUILD = '8baf06d8b42b';
const FILES = ["index.html", "artkit.js?v=ef9ae73a", "assets/app.webmanifest?v=920399e3", "assets/apple-touch-icon.png?v=ac504b69", "assets/art-evening.js?v=4bd471b3", "assets/art-morning.js?v=1425a145", "assets/art-noon.js?v=6aaeb9b1", "assets/art.js?v=013bf9d1", "assets/chapter-backyard.png?v=ef0abb94", "assets/chapter-junkyard.png?v=9d517815", "assets/chapter-woods.png?v=8fd9ff32", "assets/egg.js?v=1649d2a0", "assets/fallen.js?v=ad362426", "assets/favicon-32.png?v=ef6764d6", "assets/hoist.js?v=8316c3ba", "assets/splash.js?v=23d21555", "assets/voices.js?v=fc77929e", "baker.js?v=bdfb746f", "bedart.js?v=c4ac53c2", "builder.js?v=4a063d6a", "campaign.js?v=2e49cee9", "casualties.js?v=c71629fe", "daylight.js?v=f0b4feb8", "figures.js?v=abef4535", "fog.js?v=57be8d53", "gametoy.js?v=a291e86d", "ground.js?v=8bb79591", "intro.js?v=1232c678", "kinds.js?v=63d8c981", "kitemodels.js?v=70b31d13", "ladder.js?v=40eb21f3", "lesson.js?v=5d618c54", "lettering.js?v=12576c4f", "levels.js?v=48d0e458", "logo.js?v=d007a2dc", "main.js?v=4300525d", "maps.js?v=d7fe62ca", "menu.js?v=67c4afb6", "mission1.js?v=7f10ed3d", "mission2.js?v=53d2510e", "missions.js?v=71035acd", "models.js?v=15dcd049", "notebook.js?v=00d5b704", "occlusion.js?v=e032714c", "offline.js?v=c1f0dad2", "palette.js?v=08f9b015", "perf.js?v=7e2a9fda", "sim.js?v=8f2e8395", "soldiers.js?v=ecff9c61", "sounds.js?v=bd52deb2", "stats.js?v=a2b5a48e", "story.js?v=91598163", "tutorial.js?v=a9ade10e", "vehiclemodels.js?v=c953168e", "vehicles.js?v=18adb4a1", "vendor/three.min.js?v=170c6789", "view.js?v=5e3755d2", "yard.js?v=460851b6", "yardart.js?v=a92ebcab", "yardbits.js?v=45a2a40f", "yardmodels.js?v=eea70896", "assets/icon-192.png", "assets/icon-512.png", "assets/icon-maskable-512.png"];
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
