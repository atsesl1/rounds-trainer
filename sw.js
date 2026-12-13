const scope = self.registration.scope;
const prefix = 'rounds-pwa:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + "c6b57cfeaaa005708820";
const paths = ["index.html","style.css","catalog.js","model.js","voice.js","track.js","playback.js","technique.js","player.js","app.js","kettlebells.jpg","coach-ru.json","coach-ru.pcm","icon.svg","manifest.webmanifest","apple-touch-icon.png","icon-192.png","icon-512.png","technique/march.mp4","technique/march.jpg","technique/boxer-step.mp4","technique/boxer-step.jpg","technique/side-step.mp4","technique/side-step.jpg","technique/line-step.mp4","technique/line-step.jpg","technique/lateral-shuffle.mp4","technique/lateral-shuffle.jpg","technique/shadow-rope.mp4","technique/shadow-rope.jpg","technique/shadow-boxing.mp4","technique/shadow-boxing.jpg","technique/cross-march.mp4","technique/cross-march.jpg","technique/goblet-squat.mp4","technique/goblet-squat.jpg","technique/deadlift.mp4","technique/deadlift.jpg","technique/double-deadlift.mp4","technique/double-deadlift.jpg","technique/row.mp4","technique/row.jpg","technique/knee-pushup.mp4","technique/knee-pushup.jpg","technique/pushup.mp4","technique/pushup.jpg","technique/lateral-raise.mp4","technique/lateral-raise.jpg","technique/split-squat.mp4","technique/split-squat.jpg","technique/suitcase-march.mp4","technique/suitcase-march.jpg","technique/floor-press.mp4","technique/floor-press.jpg","technique/hammer-curl.mp4","technique/hammer-curl.jpg","pwa-register.js"];
const integrity = {"index.html":"sha256-YqcFN7aDsl9oS6tmsVKqgaAlz77DYusLkV3976vaOOY=","style.css":"sha256-X35kB4NksIMBuX7FLeOJBkyz7eST5X+CEF78ZFFvUQo=","catalog.js":"sha256-SpRr/9//e75Qo3vWw+CP6hiM8ATpwQUiC073GEZutB8=","model.js":"sha256-UrCUMEZMy5LX6XklTjGHZE0NHx7A4hqvGntBKvTnPHA=","voice.js":"sha256-ffbV2HAyv1xzDrRDe/V/9v6nTowW+TExhnEAdb1lSYE=","track.js":"sha256-agdPAkeTb+mJGJZCirkX9kn2LztiajU1wtURTgiKz6s=","playback.js":"sha256-W1gyXVv/QPOdWsn9pG3UbyfFhwMmMjQMTYrM//HaGXY=","technique.js":"sha256-DEpqCHnKSZPvd2Eoizq5sISscFpTodm4BNuH+zQejmE=","player.js":"sha256-12cJEAS+P0B8l7NTxDSOHPU+Xb3d3USQ6aMMc5oYHi0=","app.js":"sha256-uzwMNqx6kcP+EaG9QLE5ZiTn6Lx0RqHXq03SxjzXZvk=","kettlebells.jpg":"sha256-BZKfMDPhlzESk9w4iVORNei3H5jv1mU6pzrkMbkPWiw=","coach-ru.json":"sha256-C4lMvfWZqk82+5RGCZA8+nVA+Mnp9zct2GJkPsD4OmI=","coach-ru.pcm":"sha256-tZbzG1UBkuIBdUjUcsWHBtSJ/3ie5Af6uKwvgA+OVIA=","icon.svg":"sha256-QWWFerYLMYp3BpEgben2pC1wejFgjQaWE8ktgWkHaiI=","manifest.webmanifest":"sha256-WxtSn9FQbS1/ABucIlUZ6yh54ytckTNV69SEoBFvVNc=","apple-touch-icon.png":"sha256-RUT7R3IY6rUbX+Bijp07CFqfjKyIFRxOKmKHrUH5ppY=","icon-192.png":"sha256-VLHfrzwQ6mFqzZkDgSoULSCfBXFTj6WdatN4VbxwNVM=","icon-512.png":"sha256-ijstDBEtv6Md2x3Yr6bqe7u+urQPOCgnonQPquTz9+E=","technique/march.mp4":"sha256-IksLssqy30jE4jMzU+nZ1RTtgfDBo+9uboWDZXAPMkk=","technique/march.jpg":"sha256-fWNTtqhy9kFLgy1DzT9uoeTxWFAi0XsY+hdY68voS/E=","technique/boxer-step.mp4":"sha256-eJT5uOzvL0q4ihO52osatytV19byhh6+O8IBQNuwMys=","technique/boxer-step.jpg":"sha256-/k0VWot5uCKn+WayveodyRyBDLuDSBOJsJjL3Ot/AD0=","technique/side-step.mp4":"sha256-g+zC0c9nZYJjIgGM4w1OgoLN9vOVIfxIjcvqSkctqpk=","technique/side-step.jpg":"sha256-dIrF3ccPLi510zldC/wWmvc7GVKEACrestw1RkxjGX4=","technique/line-step.mp4":"sha256-SJFjgKegXLgqVLlJ+h01zd5id5X9DdnADbMS/MM9PzY=","technique/line-step.jpg":"sha256-CMRPkA4U537k74jfJEuXSllTV2uXlcLwZM/pm0W8TjA=","technique/lateral-shuffle.mp4":"sha256-5MS3iayuFeg8Kwm2VwNvq6tx+lgZXFtgke6zhl+kngQ=","technique/lateral-shuffle.jpg":"sha256-kH9+vDuu2IaM6QD4/Fp6eX8j8Tule8++jmRFiCRUur4=","technique/shadow-rope.mp4":"sha256-Z5LhzfH7vNxyiSfoB6AE5WlFQru3zziU2Hi2TaQ16T4=","technique/shadow-rope.jpg":"sha256-pZCrAvFn3vxzP19hdZzHYl9+GAQt9FGVsowBZ2o/WqQ=","technique/shadow-boxing.mp4":"sha256-NWBmpp4xKSpXm3ETvkcQS33suKXT4o8rBQ5oN55yRg4=","technique/shadow-boxing.jpg":"sha256-NbSHp1go5OeQHWwxiBwQmFGfyK5J+Esz+uDJne3YVWQ=","technique/cross-march.mp4":"sha256-XZKmUd/oFT7D+wNVxxKgkMMuQxV1Rs7vfCGZNMgt4kU=","technique/cross-march.jpg":"sha256-pyvC0Ww5kYOS84M/s0Kv5NSDi4mTN5/XhPnIXJ/Heok=","technique/goblet-squat.mp4":"sha256-MFAF8WTC6FzyRN982tjrcv/4BOUcapqS/n+uKw+l6HE=","technique/goblet-squat.jpg":"sha256-Y2tNSqgf7Cn9EPcv4IQeLoy/ov6mYvhk1hjR0Q3Y6K4=","technique/deadlift.mp4":"sha256-F56pHzvRoRpkX3LjcKjSYUXZXoWZiIUGJYbP4ESpLlc=","technique/deadlift.jpg":"sha256-QBTIqyXo6AYHHdv88Ooj7hkiFt7EHNk61lObJh4cngk=","technique/double-deadlift.mp4":"sha256-OTSaG5GvTet1Ex/mKms62qBIUh1beLr/c59HRb7cSPA=","technique/double-deadlift.jpg":"sha256-/1G7GsHkT+Gob+CbPbgGYfOpkE8309SNze1Vf7b3XRs=","technique/row.mp4":"sha256-sOmRRZ+OqGZHk3kVlyViYANvLMvTE26t0mFhFWAO8yU=","technique/row.jpg":"sha256-od7ne8KnMTLCBboBxMrvin61QATVDC1RSS5DL5Poa9Y=","technique/knee-pushup.mp4":"sha256-wFjmQxcwKvyZlCNLt1dpeiPFllI4uwBr7avwO0xYmrA=","technique/knee-pushup.jpg":"sha256-+m8lOPv5rtVwMpiwGV845JFmu3Y7grWk/D3e1bopNss=","technique/pushup.mp4":"sha256-1mAhMuELSHLasKgpxB49XxNJN38Qqqj2qiR8X2mX5GY=","technique/pushup.jpg":"sha256-iZ6G8rUIpMm/24KvNE1sG6CQFxvlsioJZcB85JcsjFM=","technique/lateral-raise.mp4":"sha256-nWUiwEC7XAVSY1sxdoyhh2C2hjNbxTNUe8J6HTWoAX4=","technique/lateral-raise.jpg":"sha256-cUaF4r4sqgosNHtEwnGjQp446Ol5262l75YHsitIj2Q=","technique/split-squat.mp4":"sha256-T9jKDrcAUYkahxGiiLyPeTYwYEopQnx3RvZTcjFvxqo=","technique/split-squat.jpg":"sha256-fQVcVVoKJF+srcguv+xRvWKFD38Dyw2a96MI5mEsbHE=","technique/suitcase-march.mp4":"sha256-a0lAH07wyyVw59Hfbe4CyFC9WN6hdwlYE+ctTleFc9I=","technique/suitcase-march.jpg":"sha256-3E2Gaa7uiovVXCnasldZ3TyTdjLeVsegNhXqvBDf+8g=","technique/floor-press.mp4":"sha256-AGDsOOCg6sUitBNBJYejIRHUSExU9/Lcry2CkweeZhQ=","technique/floor-press.jpg":"sha256-2MsZ/08lJjXg4473vyNaQM8X5j4bBH5hnqLDnbzBMnU=","technique/hammer-curl.mp4":"sha256-a4ptkpSRYYB7Kj2R6QFqhb6aFj2toA3xLJI2DxsTMUk=","technique/hammer-curl.jpg":"sha256-SRmWyQXCGQrH9eECOzcy7f1/ITRou3Tge0SKWm3a4/Q=","pwa-register.js":"sha256-vwM/kOaOMiJkWIf1vrEmkbUV/6BDfwV7nv2jXYZTYig="};
const urls = new Set(paths.map(path => new URL(path, scope).href));
const index = new URL('index.html', scope).href;

// Safari requests ranges even for short inline videos. Serve them from the offline copy.
async function videoRange(response, range) {
  const match = /^bytes=([0-9]*)-([0-9]*)$/i.exec(range);
  if (!match || (!match[1] && !match[2])) return response;
  const file = await response.blob();
  const start = match[1] ? Number(match[1]) : Math.max(0, file.size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
  if (start > end || start >= file.size) {
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + file.size}});
  }
  return new Response(file.slice(start, end + 1), {status:206, headers:{
    'Content-Type':'video/mp4', 'Accept-Ranges':'bytes', 'Content-Length':String(end - start + 1),
    'Content-Range':'bytes ' + start + '-' + end + '/' + file.size
  }});
}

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
    const stored = await cache.match(key);
    if (!stored) return fetch(request);
    const range = request.headers.get('Range');
    return range && key.endsWith('.mp4') ? videoRange(stored, range) : stored;
  })());
});
