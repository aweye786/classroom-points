/*
 * Service worker: makes the app work offline. The build fills in VERSION and
 * FILES. It only ever caches the app's own files, never anything you record.
 */
const VERSION = '__VERSION__';
const FILES = __FILES__;
// Other sites on the same host share Cache Storage, so only touch our own caches.
const PREFIX = 'classroom-points-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const wanted = request.mode === 'navigate' ? './' : request;
      // ignoreVary: some servers send "Vary: Origin", which would otherwise stop the
      // cached scripts and styles from matching, and the app would fail offline.
      const saved = await cache.match(wanted, { ignoreSearch: true, ignoreVary: true });
      return saved ?? fetch(request);
    }),
  );
});
