const CACHE = 'chizai-biyori-v1';
const ROOT = self.registration.scope;
const assets = [
  'manifest.webmanifest',
  'owl-180.png',
  'owl-192.png',
  'owl-512.png',
  'owl-maskable.png',
].map((file) => ROOT + file);
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll([ROOT, ...assets]);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  url.search = '';
  url.hash = '';
  const page = url.href === ROOT || url.href === ROOT + 'index.html';
  if (!page && !assets.includes(url.href)) return;
  const key = page ? ROOT : url.href;
  // Network first for new questions. Keep one canonical offline copy across version links.
  const updated = (async () => {
    const response = await fetch(req, { cache: 'no-cache' });
    if (!response.ok || response.redirected) return { response };
    if (page && !response.headers.get('content-type')?.includes('text/html')) return { response };
    const copy = response.clone();
    const write = caches
      .open(CACHE)
      .then((cache) => cache.put(key, copy))
      .catch(() => {});
    return { response, write };
  })();
  event.waitUntil(updated.then((result) => result.write).catch(() => {}));
  event.respondWith(
    (async () => {
      const cached = await caches.match(key, { cacheName: CACHE }).catch(() => null);
      const remote = updated.then((r) => r.response).catch(() => null);
      const response = cached
        ? await Promise.race([
            remote,
            new Promise((resolve) => setTimeout(() => resolve(null), 3000)),
          ])
        : await remote;
      return response?.ok ? response : cached || response || Response.error();
    })(),
  );
});
