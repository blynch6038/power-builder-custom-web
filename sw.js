const CACHE = 'pb-custom-catalog-v2';
const SHELL = ['./', './index.html', './styles.css', './app.js', './catalog-client.mjs', './manifest.webmanifest'];
const AUTH_BUNDLE = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...SHELL, AUTH_BUNDLE]))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const isAppFile = url.origin === self.location.origin;
  const isAuthBundle = event.request.url.startsWith(AUTH_BUNDLE);
  if (event.request.method !== 'GET' || (!isAppFile && !isAuthBundle)) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); return response;
  }).catch(() => caches.match('./index.html'))));
});

