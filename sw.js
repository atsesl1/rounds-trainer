const scope = self.registration.scope;
const prefix = 'rounds-pwa:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + "14981acbb54173464047";
const paths = ["index.html","style.css","catalog.js","model.js","voice.js","track.js","playback.js","player.js","app.js","kettlebells.jpg","coach-ru.json","coach-ru.pcm","icon.svg","manifest.webmanifest","apple-touch-icon.png","icon-192.png","icon-512.png","pwa-register.js"];
const integrity = {"index.html":"sha256-Im13ubPf7r25c+8LNTjvyk3HlmdtSfpxGSAMiTe1/nk=","style.css":"sha256-fZ7AeU1T6q75nPv5CPTU2M1jvoG0hEvLXUO0mqhw1RI=","catalog.js":"sha256-SpRr/9//e75Qo3vWw+CP6hiM8ATpwQUiC073GEZutB8=","model.js":"sha256-UrCUMEZMy5LX6XklTjGHZE0NHx7A4hqvGntBKvTnPHA=","voice.js":"sha256-ffbV2HAyv1xzDrRDe/V/9v6nTowW+TExhnEAdb1lSYE=","track.js":"sha256-agdPAkeTb+mJGJZCirkX9kn2LztiajU1wtURTgiKz6s=","playback.js":"sha256-W1gyXVv/QPOdWsn9pG3UbyfFhwMmMjQMTYrM//HaGXY=","player.js":"sha256-9u0U9WhmtPl4yJ0gtmcGOQjRrw0Rj2WqDrxj5uGq+1o=","app.js":"sha256-+dNybmxbJaI93SpxWaSClmad5rG0YSgMMt4VpmNMPLI=","kettlebells.jpg":"sha256-BZKfMDPhlzESk9w4iVORNei3H5jv1mU6pzrkMbkPWiw=","coach-ru.json":"sha256-C4lMvfWZqk82+5RGCZA8+nVA+Mnp9zct2GJkPsD4OmI=","coach-ru.pcm":"sha256-tZbzG1UBkuIBdUjUcsWHBtSJ/3ie5Af6uKwvgA+OVIA=","icon.svg":"sha256-QWWFerYLMYp3BpEgben2pC1wejFgjQaWE8ktgWkHaiI=","manifest.webmanifest":"sha256-WxtSn9FQbS1/ABucIlUZ6yh54ytckTNV69SEoBFvVNc=","apple-touch-icon.png":"sha256-RUT7R3IY6rUbX+Bijp07CFqfjKyIFRxOKmKHrUH5ppY=","icon-192.png":"sha256-VLHfrzwQ6mFqzZkDgSoULSCfBXFTj6WdatN4VbxwNVM=","icon-512.png":"sha256-ijstDBEtv6Md2x3Yr6bqe7u+urQPOCgnonQPquTz9+E=","pwa-register.js":"sha256-vwM/kOaOMiJkWIf1vrEmkbUV/6BDfwV7nv2jXYZTYig="};
const urls = new Set(paths.map(path => new URL(path, scope).href));
const index = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(paths.map(path => new Request(new URL(path, scope), {
      cache: 'reload', integrity: integrity[path] || ''
    })));
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'rounds:use-installed-update') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const owned = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(owned.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.hash = '';
  if (request.mode === 'navigate') url.search = '';
  const key = url.href === scope ? index : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || fetch(request);
  })());
});
