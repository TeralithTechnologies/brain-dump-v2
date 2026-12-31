// Offline copy of the app's code. Never touches notes.
'use strict';

const PREFIX = 'brain-dump-';
const SUFFIX = '-v2';
const CACHE = PREFIX + 'code-2' + SUFFIX;
const FILES = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon.png'];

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

// Saved copy first, so the app opens at once. Raise the code number on every release.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    caches.open(CACHE)
      .then(cache => cache.match(request, { ignoreSearch: true }))
      .then(saved => saved || fetch(request))
  );
});
