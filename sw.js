const scope = self.registration.scope;
const prefix = 'rounds-pwa:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + "c622e99a8d38a6a91f24";
const paths = ["index.html","style.css","catalog.js","model.js","voice.js","track.js","playback.js","technique.js","player.js","app.js","kettlebells.jpg","coach-ru.json","coach-ru.pcm","icon.svg","manifest.webmanifest","apple-touch-icon.png","icon-192.png","icon-512.png","technique/march.mp4","technique/march.jpg","technique/boxer-step.mp4","technique/boxer-step.jpg","technique/side-step.mp4","technique/side-step.jpg","technique/line-step.mp4","technique/line-step.jpg","technique/lateral-shuffle.mp4","technique/lateral-shuffle.jpg","technique/shadow-rope.mp4","technique/shadow-rope.jpg","technique/shadow-boxing.mp4","technique/shadow-boxing.jpg","technique/cross-march.mp4","technique/cross-march.jpg","technique/goblet-squat.mp4","technique/goblet-squat.jpg","technique/deadlift.mp4","technique/deadlift.jpg","technique/double-deadlift.mp4","technique/double-deadlift.jpg","technique/row.mp4","technique/row.jpg","technique/knee-pushup.mp4","technique/knee-pushup.jpg","technique/pushup.mp4","technique/pushup.jpg","technique/lateral-raise.mp4","technique/lateral-raise.jpg","technique/split-squat.mp4","technique/split-squat.jpg","technique/suitcase-march.mp4","technique/suitcase-march.jpg","technique/floor-press.mp4","technique/floor-press.jpg","technique/hammer-curl.mp4","technique/hammer-curl.jpg","technique/stance-rock.mp4","technique/stance-rock.jpg","technique/stance-slide.mp4","technique/stance-slide.jpg","technique/weight-shift.mp4","technique/weight-shift.jpg","technique/turn-shift.mp4","technique/turn-shift.jpg","technique/quick-squat.mp4","technique/quick-squat.jpg","technique/loose-march.mp4","technique/loose-march.jpg","technique/dumbbell-squat.mp4","technique/dumbbell-squat.jpg","technique/calf-raise.mp4","technique/calf-raise.jpg","technique/bell-row.mp4","technique/bell-row.jpg","technique/pair-squat.mp4","technique/pair-squat.jpg","pwa-register.js"];
const integrity = {"index.html":"sha256-1NGtiyvloM6E2SmHcPlqMATTxN6AT9AcA0p1Ah0+vRI=","style.css":"sha256-7F9hflCQonZ1uMlUeuIBFbdllIQ7x37oCFBj+JQAE1A=","catalog.js":"sha256-7hWihYZOAUxRACgWKApP0aAZ1dnxHSVBx2dZ5+dtqCI=","model.js":"sha256-sffrzkniwY/4dIQULy6bzezPpT3lsKUknCVNLy2rBKI=","voice.js":"sha256-ffbV2HAyv1xzDrRDe/V/9v6nTowW+TExhnEAdb1lSYE=","track.js":"sha256-MD+tisRY0xnbQoI3xOVo9FzRmfHscnXtPMNeO5H36r0=","playback.js":"sha256-c+EE1TZrd5p01l4g9BdMUkiILw9EwVbzLDyi5iTBSTw=","technique.js":"sha256-e4TsMa1cX7pSYBI7E8KVYFyQW7p+Gs38PNSPyRcCIzo=","player.js":"sha256-lODnLxM3r1tNNVzn9twCf+5grnapWL+r9mvOJgnrpnM=","app.js":"sha256-qX7SLZQ3NPDSZKmOTIrcV3eR3AuMr9o+Hnb6JKdXyA0=","kettlebells.jpg":"sha256-BZKfMDPhlzESk9w4iVORNei3H5jv1mU6pzrkMbkPWiw=","coach-ru.json":"sha256-rlNmWJtMDiCpadpDybDDhxX5dD+l69m9NFMIl3eu0p4=","coach-ru.pcm":"sha256-bremf3f3V8uvleh20TJZ5l9mHM9pBl6IQFXuRLElbjU=","icon.svg":"sha256-QWWFerYLMYp3BpEgben2pC1wejFgjQaWE8ktgWkHaiI=","manifest.webmanifest":"sha256-0uRy8ARiBQFA0b7r5tBCI2vIrv1tcc/pk399BNY3hrA=","apple-touch-icon.png":"sha256-RUT7R3IY6rUbX+Bijp07CFqfjKyIFRxOKmKHrUH5ppY=","icon-192.png":"sha256-VLHfrzwQ6mFqzZkDgSoULSCfBXFTj6WdatN4VbxwNVM=","icon-512.png":"sha256-ijstDBEtv6Md2x3Yr6bqe7u+urQPOCgnonQPquTz9+E=","technique/march.mp4":"sha256-IksLssqy30jE4jMzU+nZ1RTtgfDBo+9uboWDZXAPMkk=","technique/march.jpg":"sha256-fWNTtqhy9kFLgy1DzT9uoeTxWFAi0XsY+hdY68voS/E=","technique/boxer-step.mp4":"sha256-eJT5uOzvL0q4ihO52osatytV19byhh6+O8IBQNuwMys=","technique/boxer-step.jpg":"sha256-/k0VWot5uCKn+WayveodyRyBDLuDSBOJsJjL3Ot/AD0=","technique/side-step.mp4":"sha256-g+zC0c9nZYJjIgGM4w1OgoLN9vOVIfxIjcvqSkctqpk=","technique/side-step.jpg":"sha256-dIrF3ccPLi510zldC/wWmvc7GVKEACrestw1RkxjGX4=","technique/line-step.mp4":"sha256-SJFjgKegXLgqVLlJ+h01zd5id5X9DdnADbMS/MM9PzY=","technique/line-step.jpg":"sha256-CMRPkA4U537k74jfJEuXSllTV2uXlcLwZM/pm0W8TjA=","technique/lateral-shuffle.mp4":"sha256-5MS3iayuFeg8Kwm2VwNvq6tx+lgZXFtgke6zhl+kngQ=","technique/lateral-shuffle.jpg":"sha256-kH9+vDuu2IaM6QD4/Fp6eX8j8Tule8++jmRFiCRUur4=","technique/shadow-rope.mp4":"sha256-Z5LhzfH7vNxyiSfoB6AE5WlFQru3zziU2Hi2TaQ16T4=","technique/shadow-rope.jpg":"sha256-pZCrAvFn3vxzP19hdZzHYl9+GAQt9FGVsowBZ2o/WqQ=","technique/shadow-boxing.mp4":"sha256-NWBmpp4xKSpXm3ETvkcQS33suKXT4o8rBQ5oN55yRg4=","technique/shadow-boxing.jpg":"sha256-NbSHp1go5OeQHWwxiBwQmFGfyK5J+Esz+uDJne3YVWQ=","technique/cross-march.mp4":"sha256-XZKmUd/oFT7D+wNVxxKgkMMuQxV1Rs7vfCGZNMgt4kU=","technique/cross-march.jpg":"sha256-pyvC0Ww5kYOS84M/s0Kv5NSDi4mTN5/XhPnIXJ/Heok=","technique/goblet-squat.mp4":"sha256-MFAF8WTC6FzyRN982tjrcv/4BOUcapqS/n+uKw+l6HE=","technique/goblet-squat.jpg":"sha256-Y2tNSqgf7Cn9EPcv4IQeLoy/ov6mYvhk1hjR0Q3Y6K4=","technique/deadlift.mp4":"sha256-F56pHzvRoRpkX3LjcKjSYUXZXoWZiIUGJYbP4ESpLlc=","technique/deadlift.jpg":"sha256-QBTIqyXo6AYHHdv88Ooj7hkiFt7EHNk61lObJh4cngk=","technique/double-deadlift.mp4":"sha256-OTSaG5GvTet1Ex/mKms62qBIUh1beLr/c59HRb7cSPA=","technique/double-deadlift.jpg":"sha256-/1G7GsHkT+Gob+CbPbgGYfOpkE8309SNze1Vf7b3XRs=","technique/row.mp4":"sha256-sOmRRZ+OqGZHk3kVlyViYANvLMvTE26t0mFhFWAO8yU=","technique/row.jpg":"sha256-od7ne8KnMTLCBboBxMrvin61QATVDC1RSS5DL5Poa9Y=","technique/knee-pushup.mp4":"sha256-wFjmQxcwKvyZlCNLt1dpeiPFllI4uwBr7avwO0xYmrA=","technique/knee-pushup.jpg":"sha256-+m8lOPv5rtVwMpiwGV845JFmu3Y7grWk/D3e1bopNss=","technique/pushup.mp4":"sha256-1mAhMuELSHLasKgpxB49XxNJN38Qqqj2qiR8X2mX5GY=","technique/pushup.jpg":"sha256-iZ6G8rUIpMm/24KvNE1sG6CQFxvlsioJZcB85JcsjFM=","technique/lateral-raise.mp4":"sha256-nWUiwEC7XAVSY1sxdoyhh2C2hjNbxTNUe8J6HTWoAX4=","technique/lateral-raise.jpg":"sha256-cUaF4r4sqgosNHtEwnGjQp446Ol5262l75YHsitIj2Q=","technique/split-squat.mp4":"sha256-T9jKDrcAUYkahxGiiLyPeTYwYEopQnx3RvZTcjFvxqo=","technique/split-squat.jpg":"sha256-fQVcVVoKJF+srcguv+xRvWKFD38Dyw2a96MI5mEsbHE=","technique/suitcase-march.mp4":"sha256-a0lAH07wyyVw59Hfbe4CyFC9WN6hdwlYE+ctTleFc9I=","technique/suitcase-march.jpg":"sha256-3E2Gaa7uiovVXCnasldZ3TyTdjLeVsegNhXqvBDf+8g=","technique/floor-press.mp4":"sha256-AGDsOOCg6sUitBNBJYejIRHUSExU9/Lcry2CkweeZhQ=","technique/floor-press.jpg":"sha256-2MsZ/08lJjXg4473vyNaQM8X5j4bBH5hnqLDnbzBMnU=","technique/hammer-curl.mp4":"sha256-a4ptkpSRYYB7Kj2R6QFqhb6aFj2toA3xLJI2DxsTMUk=","technique/hammer-curl.jpg":"sha256-SRmWyQXCGQrH9eECOzcy7f1/ITRou3Tge0SKWm3a4/Q=","technique/stance-rock.mp4":"sha256-6//VnYnLfOrk4ZK0zv8eUaF/epbG1kTrBKJeVsdguIk=","technique/stance-rock.jpg":"sha256-apoVq+nM60fO3PmE2bPctkuEFwg+W4L1C8EKSRd/kqA=","technique/stance-slide.mp4":"sha256-mHEGIApL/FcPyw35CG0v8VozNDL2HS3zjol25O+wGjw=","technique/stance-slide.jpg":"sha256-/eHk90J3TzfdoLDd8cNCTeymcIJI0hlt7w0zSzl0Xxs=","technique/weight-shift.mp4":"sha256-y+OQZhRkuUvhZdOTHaYGjwZGOsmLnGDI+RsagW+U1zU=","technique/weight-shift.jpg":"sha256-Fttlss9SW8NJIO55dJ8krYqkmz85Smz04+RaP9/oG/4=","technique/turn-shift.mp4":"sha256-8pQS6aKATu+Npbz2kBkVkGbQQl+MgSdei5v5pdstemk=","technique/turn-shift.jpg":"sha256-ap6YxkLh+Cl9FhxrJvNiVP68vSl1dHxLOgNLmg9UkPQ=","technique/quick-squat.mp4":"sha256-vwN5i5b7wjWPGDDUP45JtrIPNHYgHq8ctFc4ihNYmKc=","technique/quick-squat.jpg":"sha256-4EB1qFT4sNFVQph90umiitgmGTXAeWLU0Zhjmk7WnY0=","technique/loose-march.mp4":"sha256-6jzLYHxNER1ZmXGCOy6v/P+EEd+oCC7MyACP324zI6U=","technique/loose-march.jpg":"sha256-bQYihhy7C11TJsjqHoseEPsPLz9A4iefmIwZwhSuKzY=","technique/dumbbell-squat.mp4":"sha256-pbp4v/A0UJpQYaJzgCRrmCozLMU822hQR8+DDGUe3zQ=","technique/dumbbell-squat.jpg":"sha256-EnO4MU5voDnbIE/46EMzOIPVA/IRfg9av0SOrmk2Tl4=","technique/calf-raise.mp4":"sha256-e9cQjWk0JX7JEa2ZoASlAE7NsOaOQKdE0diyq/AB2sk=","technique/calf-raise.jpg":"sha256-1cUaYMBegEL/OymKXrz797JyKcUiIWb8dt7a7MH6O18=","technique/bell-row.mp4":"sha256-a2XaW1EL2OJ01uUqsxAGcvW41ZQUdpUcKHqmotKvgao=","technique/bell-row.jpg":"sha256-8Ql1WMQ3mjkGK7gdH43h35mC15f4SNvAmnO8QdjD2o4=","technique/pair-squat.mp4":"sha256-9p4Rn9Nfsk5aRW5K2mJbuG+RD7+Fs5UvGHi4n9N8kMw=","technique/pair-squat.jpg":"sha256-87bcn3ujaH3m6JPNWk+GmlG8iKcj3BH+atOLhxnIcoI=","pwa-register.js":"sha256-vwM/kOaOMiJkWIf1vrEmkbUV/6BDfwV7nv2jXYZTYig="};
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
