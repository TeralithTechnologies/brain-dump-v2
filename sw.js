// Offline copy of the app's code. Never touches notes.
'use strict';

const PREFIX = 'brain-dump-';
const SUFFIX = '-v2';
const CACHE = PREFIX + 'code-1' + SUFFIX;
const FILES = ['./', 'index.html', 'facetest.js', 'manifest.webmanifest', 'icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  // Only remove this app's own old caches: other apps share this web address's storage.
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(k => k !== CACHE && k.startsWith(PREFIX) && k.endsWith(SUFFIX))
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first so updates arrive; the cached copy serves when offline.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.open(CACHE).then(cache => cache.match(request, { ignoreSearch: true })))
  );
});
