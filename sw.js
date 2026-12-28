'use strict';

// Keeps the app's own files for offline use. Online, the server's version always wins.
const CACHE = 'rueckwaerts';
const FILES = ['./', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request.mode === 'navigate' ? './' : request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const isOwnFile = new URL(event.request.url).origin === self.location.origin;
  if (event.request.method === 'GET' && isOwnFile) event.respondWith(networkFirst(event.request));
});
