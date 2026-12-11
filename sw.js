const scope = self.registration.scope;
const prefix = 'rounds-pwa:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + "af5fc49e73fbfc0ca3cf";
const paths = ["index.html","style.css","catalog.js","model.js","app.js","kettlebells.jpg","icon.svg","manifest.webmanifest","apple-touch-icon.png","icon-192.png","icon-512.png","pwa-register.js"];
const integrity = {"index.html":"sha256-90HW1M3lh0RER5g6nZroD0daf39mPHWIUCKUOyAhemc=","style.css":"sha256-vMtT4GulrOSWVWjJMQWgnE8XmcbL4c5eIyzJEkeVdlw=","catalog.js":"sha256-tTAzfr2oHWBDfEX94snBjfC/QCq10MdCH2f+U+1wa/M=","model.js":"sha256-VfWExiEZ8oeHjwl52N+VTo4EawwsSIUxxyK4cO/TYBA=","app.js":"sha256-MuL4fzcJSlxl8TXBgriBTTRiT1qhgGedk4Dy2IXc7ZM=","kettlebells.jpg":"sha256-BZKfMDPhlzESk9w4iVORNei3H5jv1mU6pzrkMbkPWiw=","icon.svg":"sha256-QWWFerYLMYp3BpEgben2pC1wejFgjQaWE8ktgWkHaiI=","manifest.webmanifest":"sha256-WxtSn9FQbS1/ABucIlUZ6yh54ytckTNV69SEoBFvVNc=","apple-touch-icon.png":"sha256-RUT7R3IY6rUbX+Bijp07CFqfjKyIFRxOKmKHrUH5ppY=","icon-192.png":"sha256-VLHfrzwQ6mFqzZkDgSoULSCfBXFTj6WdatN4VbxwNVM=","icon-512.png":"sha256-ijstDBEtv6Md2x3Yr6bqe7u+urQPOCgnonQPquTz9+E=","pwa-register.js":"sha256-vwM/kOaOMiJkWIf1vrEmkbUV/6BDfwV7nv2jXYZTYig="};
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
